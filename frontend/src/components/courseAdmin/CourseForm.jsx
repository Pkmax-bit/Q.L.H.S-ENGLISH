import { useEffect, useRef, useState } from 'react'
import { Loader2, Plus, Upload, X } from 'lucide-react'
import Button from '../common/Button'
import Input from '../common/Input'
import Modal from '../common/Modal'
import RichTextEditor from '../common/RichTextEditor'
import Select from '../common/Select'
import { useFetch } from '../../hooks/useFetch'
import { formatCurrency } from '../../utils/formatCurrency'
import classesService from '../../services/classes.service'
import courseAdminService from '../../services/courseAdmin.service'
import lessonsService from '../../services/lessons.service'
import uploadsService from '../../services/uploads.service'
import ActionDialog, { ErrorNote } from './ActionDialog'
import CourseCard from './CourseCard'
import PublishChecklist from './PublishChecklist'
import { errorMessage, slugify, toForm, toPayload, validateCourse } from './courseHelpers'

const MAX_COVER_MB = 5
const LEVELS = ['Mất gốc', 'Cơ bản', 'Trung cấp', 'Nâng cao']
const CATEGORIES = ['Giao tiếp', 'TOEIC', 'IELTS', 'Tiếng Anh trẻ em']

// GET /classes trả tối đa 100 lớp mỗi trang.
async function fetchAllClasses() {
  const getPage = (page) => classesService.getAll({ page, limit: 100, sortBy: 'name', sortOrder: 'ASC' })
  const { data: first } = await getPage(1)
  const rest = Array.from({ length: (first.pagination?.totalPages ?? 1) - 1 }, (_, i) => getPage(i + 2))
  const others = await Promise.all(rest)
  return { data: { data: [first, ...others.map((res) => res.data)].flatMap((body) => body.data) } }
}

export default function CourseForm({ course, courses, onClose, onSaved }) {
  const [initial, setInitial] = useState(() => toForm(course))
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState('') // '' | 'draft' | 'published'
  const [saveError, setSaveError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [askDiscard, setAskDiscard] = useState(false)
  const rootRef = useRef(null)

  const dirty = JSON.stringify(form) !== JSON.stringify(initial)
  const isPublished = course?.status === 'published'

  const classes = useFetch(fetchAllClasses)
  const lessonsFetch = useFetch(
    () =>
      form.class_id
        ? lessonsService.getAll({ class_id: form.class_id, limit: 500, sortBy: 'order_index', sortOrder: 'ASC' })
        : Promise.resolve({ data: [] }),
    [form.class_id]
  )
  // Lọc lại theo lớp vì phản hồi của lớp chọn trước có thể về muộn.
  const lessons = (lessonsFetch.data ?? []).filter((lesson) => lesson.class_id === form.class_id)
  // Bỏ bài đã bị xóa khỏi lớp; chưa tải được danh sách thì giữ nguyên lựa chọn cũ.
  const previewIds =
    lessons.length > 0
      ? form.preview_lesson_ids.filter((id) => lessons.some((lesson) => lesson.id === id))
      : form.preview_lesson_ids

  const set = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  const field = (name, label) => ({
    label,
    'aria-label': label,
    'aria-invalid': !!errors[name],
    error: errors[name],
    value: form[name],
    onChange: (e) => set(name, e.target.value),
  })

  const numberField = (name, label) => ({
    ...field(name, label),
    inputMode: 'numeric',
    onChange: (e) => set(name, e.target.value.replace(/\D/g, '')),
  })

  // Quill chuẩn hóa HTML ngay khi mở; thay đổi đó không phải của người dùng nên tính vào bản gốc.
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const setDescription = (value) => {
    set('description', value)
    if (!mounted.current) setInitial((prev) => ({ ...prev, description: value }))
  }

  useEffect(() => {
    if (!dirty) return
    const warn = (e) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const requestClose = () => {
    if (saving || askDiscard) return
    if (dirty) setAskDiscard(true)
    else onClose()
  }

  const uploadCover = async (file) => {
    if (!file) return
    setUploadError('')
    if (!file.type.startsWith('image/')) return setUploadError('Hãy chọn một file ảnh (JPG, PNG, WEBP).')
    if (file.size > MAX_COVER_MB * 1024 * 1024) return setUploadError(`Ảnh lớn hơn ${MAX_COVER_MB}MB. Hãy chọn ảnh nhỏ hơn.`)
    setUploading(true)
    try {
      const { data: body } = await uploadsService.uploadMany([file])
      set('cover_url', body.data.urls[0])
    } catch (err) {
      setUploadError(errorMessage(err))
    } finally {
      setUploading(false)
    }
  }

  const togglePreview = (id) =>
    set(
      'preview_lesson_ids',
      previewIds.includes(id) ? previewIds.filter((item) => item !== id) : [...previewIds, id]
    )

  const save = async (status) => {
    const found = validateCourse(form, status === 'published')
    setErrors(found)
    if (Object.keys(found).length > 0) {
      setSaveError(`${status === 'published' ? 'Chưa đăng bán được' : 'Chưa lưu được'}. ${Object.values(found).join('. ')}.`)
      // Chờ ô lỗi được đánh dấu rồi mới đưa con trỏ tới.
      requestAnimationFrame(() => rootRef.current?.querySelector('[aria-invalid="true"]')?.focus())
      return
    }
    setSaving(status)
    setSaveError('')
    const payload = toPayload({ ...form, preview_lesson_ids: previewIds, status })
    try {
      if (course) await courseAdminService.updateCourse(course.id, payload)
      else await courseAdminService.createCourse(payload)
      onSaved(
        status === 'draft'
          ? `Đã lưu nháp "${payload.title}"`
          : isPublished
            ? `Đã lưu "${payload.title}"`
            : `Đã đăng bán "${payload.title}"`
      )
    } catch (err) {
      setSaveError(errorMessage(err))
      setSaving('')
    }
  }

  const classOptions = (classes.data ?? []).map((item) => ({ value: item.id, label: item.name }))
  if (form.class_id && !classOptions.some((option) => option.value === form.class_id)) {
    classOptions.unshift({ value: form.class_id, label: course?.class_name || 'Lớp đang chọn' })
  }
  const suggest = (name, defaults) => [...new Set([...defaults, ...courses.map((item) => item[name]).filter(Boolean)])]

  return (
    <>
      <Modal isOpen onClose={requestClose} title={course ? 'Sửa khóa học' : 'Tạo khóa học'} size="2xl">
        <div ref={rootRef} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="min-w-0 space-y-8">
            <Section title="Thông tin cơ bản">
              <Input {...field('title', 'Tên khóa học')} required placeholder="Ví dụ: Tiếng Anh giao tiếp cho người đi làm" />
              <Input
                {...field('subtitle', 'Mô tả ngắn')}
                placeholder="Một câu nói rõ khóa học dành cho ai và giúp được gì"
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input {...field('level', 'Trình độ')} list="course-levels" placeholder="Chọn hoặc tự nhập" />
                <Input {...field('category', 'Chủ đề')} list="course-categories" placeholder="Chọn hoặc tự nhập" />
              </div>
              <Suggestions id="course-levels" values={suggest('level', LEVELS)} />
              <Suggestions id="course-categories" values={suggest('category', CATEGORIES)} />
              <RichTextEditor
                label="Giới thiệu chi tiết"
                value={form.description}
                onChange={setDescription}
                minHeight="160px"
                placeholder="Học những gì, học như thế nào, phù hợp với ai..."
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  {...field('slug', 'Đường dẫn trang bán')}
                  onBlur={() => set('slug', slugify(form.slug))}
                  placeholder="Để trống để tự tạo từ tên"
                  helperText={form.slug ? `/khoa-hoc/${slugify(form.slug)}` : undefined}
                />
                <Input
                  {...numberField('sort_order', 'Thứ tự hiển thị')}
                  helperText="Số nhỏ đứng trước"
                />
              </div>
            </Section>

            <Section title="Giá">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  {...numberField('price', 'Giá bán (đồng)')}
                  required
                  placeholder="1500000"
                  helperText={priceHint(form.price)}
                />
                <Input
                  {...numberField('compare_at_price', 'Giá gốc (đồng)')}
                  placeholder="Để trống nếu không giảm giá"
                  helperText={
                    form.compare_at_price ? `${formatCurrency(form.compare_at_price)}, hiện gạch ngang` : undefined
                  }
                />
              </div>
            </Section>

            <Section title="Lớp và bài học thử" hint="Học viên mua khóa sẽ được thêm vào lớp này và học các bài của lớp.">
              <Select
                {...field('class_id', 'Lớp học')}
                required
                placeholder={classes.loading ? 'Đang tải danh sách lớp...' : 'Chọn một lớp'}
                options={classOptions}
                onChange={(e) => {
                  set('class_id', e.target.value)
                  set('preview_lesson_ids', []) // bài học thử thuộc về lớp cũ
                }}
              />
              {classes.error && <RetryNote onRetry={classes.execute}>Chưa tải được danh sách lớp.</RetryNote>}
              {course?.paid_count > 0 && form.class_id !== initial.class_id && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {course.paid_count} học viên đã mua vẫn ở lớp cũ. Chỉ người mua sau này vào lớp mới.
                </p>
              )}
              {form.class_id && (
                <fieldset>
                  <legend className="mb-1 text-sm font-medium text-slate-700">
                    Bài cho học thử miễn phí ({previewIds.length} bài)
                  </legend>
                  {lessonsFetch.error ? (
                    <RetryNote onRetry={lessonsFetch.execute}>Chưa tải được bài học của lớp.</RetryNote>
                  ) : lessons.length > 0 ? (
                    <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                      {lessons.map((lesson) => (
                        <label
                          key={lesson.id}
                          className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-primary-50"
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 shrink-0 accent-primary-600"
                            checked={previewIds.includes(lesson.id)}
                            onChange={() => togglePreview(lesson.id)}
                          />
                          <span className="min-w-0 break-words">
                            {lesson.title}
                            {lesson.is_published === false && (
                              <span className="text-slate-500"> (chưa xuất bản)</span>
                            )}
                          </span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">
                      {lessonsFetch.loading ? 'Đang tải bài học...' : 'Lớp này chưa có bài học nào.'}
                    </p>
                  )}
                </fieldset>
              )}
            </Section>

            <Section title="Kết quả đạt được" hint="Mỗi dòng là một điều học viên làm được sau khóa học.">
              {form.outcomes.map((line, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Input
                    aria-label={`Kết quả ${index + 1}`}
                    placeholder="Ví dụ: Tự tin giới thiệu bản thân trong 3 phút"
                    value={line}
                    autoFocus={line === '' && index === form.outcomes.length - 1}
                    onChange={(e) => set('outcomes', form.outcomes.with(index, e.target.value))}
                    onKeyDown={(e) => {
                      // isComposing: Enter đang dùng để chốt dấu của bộ gõ tiếng Việt
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing && line.trim()) {
                        set('outcomes', form.outcomes.toSpliced(index + 1, 0, ''))
                      }
                    }}
                  />
                  <Button
                    variant="ghost"
                    icon={X}
                    className="min-h-10"
                    aria-label={`Bỏ kết quả ${index + 1}`}
                    onClick={() => set('outcomes', form.outcomes.toSpliced(index, 1))}
                  />
                </div>
              ))}
              <Button variant="outline" icon={Plus} onClick={() => set('outcomes', [...form.outcomes, ''])}>
                Thêm một kết quả
              </Button>
            </Section>

            <Section title="Ảnh bìa" hint={`Nên dùng ảnh ngang, tối đa ${MAX_COVER_MB}MB.`}>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:border-primary-200 hover:bg-primary-50 focus-within:ring-2 focus-within:ring-primary-500">
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {uploading ? 'Đang tải ảnh lên...' : 'Chọn ảnh từ máy'}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      uploadCover(e.target.files[0])
                      e.target.value = '' // cho phép chọn lại đúng file vừa lỗi
                    }}
                  />
                </label>
                {form.cover_url && (
                  <Button variant="ghost" onClick={() => set('cover_url', '')}>
                    Bỏ ảnh
                  </Button>
                )}
              </div>
              {uploadError && <ErrorNote>{uploadError}</ErrorNote>}
              <Input {...field('cover_url', 'Hoặc dán link ảnh')} placeholder="https://..." />
            </Section>
          </div>

          <aside className="space-y-6 lg:sticky lg:top-0 lg:self-start">
            <div>
              <h3 className="mb-2 text-base font-semibold">Khách sẽ thấy</h3>
              <CourseCard course={form} />
            </div>
            <div>
              <h3 className="mb-2 text-base font-semibold">Trước khi đăng bán</h3>
              <PublishChecklist form={form} />
            </div>
          </aside>
        </div>

        {/* Thanh lưu nằm trong phần cuộn để tiêu đề không bị đẩy khỏi màn hình trên điện thoại thấp */}
        <div className="sticky -bottom-4 z-20 -mx-6 -mb-4 mt-6 space-y-2 rounded-b-2xl border-t border-slate-200 bg-white px-6 py-3">
          {saveError && <ErrorNote>{saveError}</ErrorNote>}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" className="min-h-10" onClick={requestClose} disabled={!!saving}>
              Đóng
            </Button>
            {!isPublished && (
              <Button
                variant="outline"
                className="min-h-10 flex-1 sm:flex-none"
                onClick={() => save('draft')}
                loading={saving === 'draft'}
                disabled={!!saving || uploading}
              >
                Lưu nháp
              </Button>
            )}
            <Button
              className="min-h-10 flex-1 sm:flex-none"
              onClick={() => save('published')}
              loading={saving === 'published'}
              disabled={!!saving || uploading}
            >
              {isPublished ? 'Lưu thay đổi' : 'Lưu và đăng bán'}
            </Button>
          </div>
        </div>
      </Modal>

      {askDiscard && (
        <ActionDialog
          title="Bỏ các thay đổi chưa lưu?"
          confirmLabel="Bỏ thay đổi"
          cancelLabel="Sửa tiếp"
          variant="danger"
          onClose={() => setAskDiscard(false)}
          onConfirm={onClose}
        >
          <p>Những gì bạn vừa nhập sẽ mất nếu đóng bây giờ.</p>
        </ActionDialog>
      )}
    </>
  )
}

function priceHint(price) {
  if (price === '') return undefined
  return Number(price) > 0 ? formatCurrency(price) : 'Khóa học miễn phí'
}

function Section({ title, hint, children }) {
  return (
    <section className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h3 className="text-lg font-semibold">{title}</h3>
        {hint && <p className="mt-0.5 text-sm text-slate-600">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

function Suggestions({ id, values }) {
  return (
    <datalist id={id}>
      {values.map((value) => (
        <option key={value} value={value} />
      ))}
    </datalist>
  )
}

function RetryNote({ children, onRetry }) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-red-700">
      {children}
      <Button size="sm" variant="outline" onClick={() => onRetry().catch(() => {})}>
        Tải lại
      </Button>
    </div>
  )
}
