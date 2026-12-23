import { useCallback, useContext, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, FileAudio, ImagePlus, Loader2, Save, Smartphone, Upload } from 'lucide-react'
import clsx from 'clsx'
import Input from '../common/Input'
import Select from '../common/Select'
import Button from '../common/Button'
import RichTextEditor from '../common/RichTextEditor'
import Toast from '../common/Toast'
import ActionDialog from '../courseAdmin/ActionDialog'
import LessonStudyPanel from './LessonStudyPanel'
import { ToastContext } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import lessonsService from '../../services/lessons.service'
import uploadsService from '../../services/uploads.service'
import classesService from '../../services/classes.service'
import { validateForm, required } from '../../utils/validators'

const MAX_UPLOAD_MB = 300 // khớp giới hạn trong backend/src/middleware/upload.js

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), audio, video, iframe, [contenteditable="true"], [tabindex]:not([tabindex="-1"])'

const TABS = [
  { key: 'edit', label: 'Soạn' },
  { key: 'preview', label: 'Xem trước' },
]

function toForm(lesson, defaultClassId) {
  return {
    title: lesson?.title || '',
    class_id: lesson?.class_id || lesson?.class?.id || defaultClassId || '',
    content: lesson?.content || '',
    file_url: lesson?.file_url || '',
    youtube_url: lesson?.youtube_url || '',
    drive_url: lesson?.drive_url || '',
    order_index: lesson?.order_index != null && lesson.order_index !== '' ? Number(lesson.order_index) : 1,
  }
}

function resolveContentType(form) {
  if (form.youtube_url?.trim()) return 'video'
  if (form.file_url?.trim()) return 'file'
  return 'text'
}

/** Trình soạn bài học toàn màn hình. */
export default function LessonForm({ isOpen, onClose, lesson, onSuccess, defaultClassId }) {
  if (!isOpen) return null
  // Đưa ra body: tổ tiên có backdrop-filter sẽ nhốt phần tử fixed bên trong nó.
  return createPortal(
    <LessonEditor
      key={lesson?.id ?? 'new'}
      lesson={lesson}
      defaultClassId={defaultClassId}
      onClose={onClose}
      onSuccess={onSuccess}
    />,
    document.body
  )
}

function LessonEditor({ lesson, defaultClassId, onClose, onSuccess }) {
  const [initial, setInitial] = useState(() => toForm(lesson, defaultClassId))
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState('') // '' | 'draft' | 'published'
  const [uploading, setUploading] = useState('') // '' | 'image' | 'media'
  const [tab, setTab] = useState('edit')
  const [dialog, setDialog] = useState('') // '' | 'discard' | 'unpublish'
  const { success, error: showError } = useContext(ToastContext)
  const rootRef = useRef(null)
  const dialogRef = useRef(null)

  const isEdit = Boolean(lesson?.id)
  const isPublished = isEdit && Boolean(lesson.is_published)
  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const locked = Boolean(saving || uploading)

  // shortcut: API trả tối đa 100 lớp mỗi trang, cần phân trang khi trung tâm có hơn 100 lớp
  const fetchClasses = useCallback(() => classesService.getAll({ limit: 100, sortBy: 'name', sortOrder: 'ASC' }), [])
  const { data: classesData, loading: classesLoading, error: classesError } = useFetch(fetchClasses)
  const classOptions = useMemo(() => {
    const classes = Array.isArray(classesData) ? classesData : classesData?.classes || []
    const options = classes.map((c) => ({ value: c.id, label: c.name }))
    if (initial.class_id && !options.some((option) => option.value === initial.class_id)) {
      options.unshift({ value: initial.class_id, label: lesson?.class?.name || lesson?.class_name || 'Lớp đang chọn' })
    }
    return options
  }, [classesData, initial.class_id, lesson])
  const className = classOptions.find((c) => c.value === form.class_id)?.label

  const deferredForm = useDeferredValue(form)
  const previewLesson = useMemo(
    () => ({ ...lesson, ...deferredForm, content_type: resolveContentType(deferredForm) }),
    [lesson, deferredForm]
  )

  const set = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: null }))
  }

  const field = (name, label) => ({
    label,
    name,
    'aria-label': label,
    'aria-invalid': Boolean(errors[name]),
    error: errors[name],
    value: form[name],
    onChange: (e) => set(name, e.target.value),
    className: 'min-h-11',
  })

  // Quill chuẩn hóa HTML ngay khi mở; thay đổi đó không phải của người dùng nên tính vào bản gốc.
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const setContent = (content) => {
    set('content', content)
    if (!mounted.current) setInitial((prev) => ({ ...prev, content }))
  }

  useEffect(() => {
    const opener = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    rootRef.current.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      opener?.focus?.()
    }
  }, [])

  // Hộp hỏi lại mở ra thì đưa con trỏ vào nút an toàn, đóng thì trả về trình soạn.
  useEffect(() => {
    if (!dialog) return undefined
    const before = document.activeElement
    const buttons = [...dialogRef.current.querySelectorAll('button')]
    buttons.at(-2).focus()
    return () => before?.focus?.()
  }, [dialog])

  useEffect(() => {
    if (!dirty) return undefined
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const requestClose = () => {
    if (saving) return
    if (dirty || uploading) setDialog('discard')
    else onClose()
  }

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || dialog) return
      // Hộp chèn ảnh/bảng của khung soạn thảo và hướng dẫn thao tác nằm ngoài trình soạn, tự xử lý Esc.
      const inside = e.target === document.body || rootRef.current.contains(e.target)
      if (inside && !e.target.closest('.ql-tooltip')) requestClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  const trapFocus = (e) => {
    if (e.key !== 'Tab') return
    const scope = dialogRef.current ?? rootRef.current
    const items = [...scope.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
    const first = items[0]
    const last = items.at(-1)
    const active = document.activeElement
    const outside = active === rootRef.current || !scope.contains(active)
    if (e.shiftKey && (active === first || outside)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (active === last || (outside && scope === dialogRef.current))) {
      e.preventDefault()
      first.focus()
    }
  }

  const handleUpload = async (file, kind) => {
    if (!file) return
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      showError(`Tệp lớn hơn ${MAX_UPLOAD_MB}MB. Hãy chọn tệp nhỏ hơn.`)
      return
    }
    setUploading(kind)
    try {
      const res = await uploadsService.uploadMany([file])
      const url = res.data?.data?.urls?.[0] || res.data?.urls?.[0]
      if (!url) throw new Error('Upload failed')
      setForm((prev) =>
        kind === 'image'
          ? {
              ...prev,
              file_url: prev.file_url || url,
              content: `${prev.content || ''}<p><img src="${url}" alt="Minh họa bài học" /></p>`,
            }
          : { ...prev, file_url: url }
      )
      success('Đã tải tệp lên bài học')
    } catch (err) {
      showError(err.response?.data?.message || 'Tải tệp thất bại')
    } finally {
      setUploading('')
    }
  }

  const save = async (publish) => {
    const errs = validateForm({
      title: [() => required(form.title, 'Tiêu đề')],
      class_id: [() => required(form.class_id, 'Lớp học')],
    })
    setErrors(errs)
    if (Object.keys(errs).length > 0) {
      setDialog('')
      setTab('edit')
      // Chờ ô lỗi được đánh dấu rồi mới đưa con trỏ tới.
      requestAnimationFrame(() => rootRef.current?.querySelector('[aria-invalid="true"]')?.focus())
      return
    }

    setSaving(publish ? 'published' : 'draft')
    try {
      const orderNum = Number(form.order_index)
      const payload = {
        title: form.title.trim(),
        class_id: form.class_id,
        content: form.content || '',
        content_type: resolveContentType(form),
        is_published: publish,
        file_url: form.file_url?.trim() || '',
        youtube_url: form.youtube_url?.trim() || '',
        drive_url: form.drive_url?.trim() || '',
        order_index: Number.isFinite(orderNum) && orderNum >= 0 ? orderNum : 1,
      }
      if (isEdit) await lessonsService.update(lesson.id, payload)
      else await lessonsService.create(payload)

      if (publish) success(isPublished ? 'Đã lưu thay đổi' : 'Đã xuất bản, học sinh trong lớp thấy được bài này')
      else success(isPublished ? 'Đã chuyển bài về nháp' : 'Đã lưu nháp, học sinh chưa thấy bài này')
      onSuccess()
    } catch (err) {
      showError(err.response?.data?.message || 'Có lỗi xảy ra')
      setSaving('')
    }
  }

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lesson-editor-title"
      tabIndex={-1}
      data-tour="lesson-form"
      onKeyDown={trapFocus}
      // z-[140]: trên các khung chat (98–130), dưới hướng dẫn thao tác (200)
      className="fixed inset-0 z-[140] grid grid-rows-[auto_auto_minmax(0,1fr)_auto] bg-[var(--color-page-bg)] text-[var(--color-text-body)] focus:outline-none lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-rows-[auto_minmax(0,1fr)]"
    >
      <header className="flex min-w-0 items-center gap-2 border-b border-slate-200 bg-white px-2 py-2 sm:gap-3 sm:px-4 lg:py-3">
        <button
          type="button"
          onClick={requestClose}
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold text-slate-700 hover:bg-primary-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="sr-only sm:not-sr-only">Đóng</span>
        </button>
        <h2 id="lesson-editor-title" className="truncate text-lg font-semibold sm:text-xl">
          {isEdit ? 'Sửa bài học' : 'Soạn bài học'}
        </h2>
        <span
          className={clsx(
            'shrink-0 rounded-full px-3 py-1 text-xs font-semibold',
            isPublished ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-700'
          )}
        >
          {isPublished ? 'Đã xuất bản' : 'Nháp'}
        </span>
      </header>

      <div role="tablist" aria-label="Chế độ xem" className="flex border-b border-slate-200 bg-white lg:hidden">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={clsx(
              'min-h-11 flex-1 border-b-2 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500',
              tab === key ? 'border-primary-600 text-primary-700' : 'border-transparent text-slate-600'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="overflow-y-auto overscroll-contain lg:col-span-2 lg:row-start-2">
        <div className="mx-auto grid max-w-7xl gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:p-6">
          {/* Ẩn bằng CSS để khung soạn thảo không bị dựng lại khi đổi tab */}
          <div className={clsx('min-w-0 space-y-5 lg:block', tab !== 'edit' && 'hidden')}>
            <Block number={1} title="Thông tin">
              <Input
                {...field('title', 'Tiêu đề bài học')}
                placeholder="VD: Unit 1 — Chào hỏi"
                required
                dataTour="lesson-field-title"
              />
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
                <Select
                  {...field('class_id', 'Lớp học')}
                  options={classOptions}
                  placeholder={classesLoading ? 'Đang tải danh sách lớp...' : 'Chọn lớp'}
                  error={errors.class_id || (classesError && 'Chưa tải được danh sách lớp')}
                  required
                  dataTour="lesson-field-class"
                />
                <Input {...field('order_index', 'Thứ tự')} type="number" min={0} helperText="Số nhỏ hiện trước" />
              </div>
              {isPublished && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-primary-50 px-4 py-3">
                  <p className="text-sm text-primary-900">Học sinh trong lớp đang thấy bài này.</p>
                  <Button
                    variant="outline"
                    className="min-h-11"
                    data-tour="lesson-field-publish"
                    disabled={locked}
                    onClick={() => setDialog('unpublish')}
                  >
                    Chuyển về nháp
                  </Button>
                </div>
              )}
            </Block>

            <Block number={2} title="Nội dung">
              <div data-tour="lesson-field-content">
                <RichTextEditor
                  value={form.content}
                  onChange={setContent}
                  placeholder="Gõ nội dung bài học tại đây…"
                  minHeight="260px"
                  showPreview={false}
                />
              </div>
            </Block>

            <Block number={3} title="Video và tài liệu" hint="Không bắt buộc. Có gì điền nấy.">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input {...field('youtube_url', 'Link YouTube')} placeholder="https://youtube.com/watch?v=..." />
                <Input {...field('drive_url', 'Link Google Drive')} placeholder="https://drive.google.com/..." />
              </div>
              <Input
                {...field('file_url', 'Link tệp, ảnh hoặc video')}
                placeholder="https://…/file.pdf hoặc /uploads/..."
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <UploadTile
                  icon={ImagePlus}
                  title="Tải ảnh vào bài"
                  hint={`JPG, PNG, GIF, WEBP, tối đa ${MAX_UPLOAD_MB}MB`}
                  accept="image/*"
                  busy={uploading === 'image'}
                  disabled={locked}
                  onSelect={(file) => handleUpload(file, 'image')}
                />
                <UploadTile
                  icon={FileAudio}
                  title="Tải video hoặc âm thanh"
                  hint={`MP4, WEBM, MP3, tối đa ${MAX_UPLOAD_MB}MB`}
                  accept="video/mp4,video/webm,audio/*"
                  busy={uploading === 'media'}
                  disabled={locked}
                  onSelect={(file) => handleUpload(file, 'media')}
                />
              </div>
            </Block>
          </div>

          <aside
            aria-label="Học sinh sẽ thấy"
            className={clsx('min-w-0 lg:sticky lg:top-6 lg:block lg:self-start', tab !== 'preview' && 'hidden')}
          >
            <h3 className="mb-3 flex items-center gap-2 text-lg font-semibold">
              <Smartphone className="h-5 w-5 text-primary-600" /> Học sinh sẽ thấy
            </h3>
            <div className="mx-auto max-w-sm rounded-[2.25rem] bg-primary-900 p-2.5 shadow-xl">
              <div className="h-[min(38rem,calc(100dvh-14rem))] overflow-y-auto overscroll-contain rounded-[1.75rem] bg-white">
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-sm font-semibold text-primary-700">
                  <span className="min-w-0 truncate">{className || 'Chưa chọn lớp'}</span>
                  <span className="shrink-0 rounded-full bg-primary-50 px-2.5 py-0.5">Bài {form.order_index}</span>
                </div>
                <div className="space-y-4 p-4">
                  <h4 className="break-words text-xl font-semibold">{form.title || 'Chưa có tiêu đề'}</h4>
                  <LessonStudyPanel lesson={previewLesson} />
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3 lg:col-start-2 lg:row-start-1 lg:border-b lg:border-t-0">
        {isPublished ? (
          <Button
            icon={Save}
            className="min-h-11 flex-1 lg:flex-none"
            data-tour="lesson-form-save"
            onClick={() => save(true)}
            loading={saving === 'published'}
            disabled={locked}
          >
            Lưu thay đổi
          </Button>
        ) : (
          <>
            <Button
              variant="outline"
              icon={Save}
              className="min-h-11 flex-1 lg:flex-none"
              data-tour="lesson-form-save"
              onClick={() => save(false)}
              loading={saving === 'draft'}
              disabled={locked}
            >
              Lưu nháp
            </Button>
            <Button
              icon={Upload}
              className="min-h-11 flex-1 lg:flex-none"
              data-tour="lesson-field-publish"
              onClick={() => save(true)}
              loading={saving === 'published'}
              disabled={locked}
            >
              Xuất bản
            </Button>
          </>
        )}
      </div>

      {/* Thông báo của MainLayout nằm dưới trình soạn nên hiện lại ở đây */}
      <Toast />

      {dialog && (
        <div ref={dialogRef}>
          {dialog === 'discard' ? (
            <ActionDialog
              title="Bỏ các thay đổi chưa lưu?"
              confirmLabel="Bỏ thay đổi"
              cancelLabel="Soạn tiếp"
              variant="danger"
              onClose={() => setDialog('')}
              onConfirm={onClose}
            >
              <p>Những gì bạn vừa soạn sẽ mất nếu đóng bây giờ.</p>
            </ActionDialog>
          ) : (
            <ActionDialog
              title="Chuyển bài về nháp?"
              confirmLabel="Chuyển về nháp"
              cancelLabel="Giữ xuất bản"
              variant="danger"
              onClose={() => setDialog('')}
              onConfirm={() => save(false)}
              loading={saving === 'draft'}
            >
              <p>
                Học sinh sẽ không còn thấy bài này cho đến khi bạn xuất bản lại.
                {dirty && ' Các thay đổi vừa soạn cũng được lưu.'}
              </p>
            </ActionDialog>
          )}
        </div>
      )}
    </div>
  )
}

function Block({ number, title, hint, children }) {
  return (
    <section className="app-card space-y-4 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-600 font-semibold text-white">
          {number}
        </span>
        <div>
          <h3 className="text-lg font-semibold">{title}</h3>
          {hint && <p className="text-sm text-slate-600">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

function UploadTile({ icon: Icon, title, hint, accept, busy, disabled, onSelect }) {
  return (
    <label
      className={clsx(
        'flex flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-slate-300 px-4 py-6 text-center focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500/40',
        disabled ? 'opacity-60' : 'cursor-pointer hover:border-primary-400 hover:bg-primary-50/50'
      )}
    >
      {busy ? (
        <Loader2 className="h-6 w-6 animate-spin text-primary-600" />
      ) : (
        <Icon className="h-6 w-6 text-primary-600" />
      )}
      <span className="font-semibold text-slate-900">{busy ? 'Đang tải…' : title}</span>
      <span className="text-sm text-slate-600">{hint}</span>
      <input
        type="file"
        accept={accept}
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          onSelect(e.target.files[0])
          e.target.value = '' // cho phép chọn lại đúng tệp vừa lỗi
        }}
      />
    </label>
  )
}
