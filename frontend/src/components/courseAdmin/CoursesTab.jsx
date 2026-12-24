import { useState } from 'react'
import { BookOpen, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import Button from '../common/Button'
import ConfirmDialog from '../common/ConfirmDialog'
import EmptyState from '../common/EmptyState'
import LoadingSpinner from '../common/LoadingSpinner'
import StatusBadge from '../common/StatusBadge'
import { useToast } from '../../context/ToastContext'
import { useFetch } from '../../hooks/useFetch'
import { formatCurrency } from '../../utils/formatCurrency'
import courseAdminService from '../../services/courseAdmin.service'
import ActionDialog, { ErrorNote } from './ActionDialog'
import CourseCard from './CourseCard'
import CourseForm from './CourseForm'
import PublishChecklist from './PublishChecklist'
import { errorMessage, publishChecklist, toForm, toPayload, validateCourse } from './courseHelpers'

export default function CoursesTab({ onChanged }) {
  const { success } = useToast()
  const { data: courses, error, execute } = useFetch(courseAdminService.getCourses)
  const [dialog, setDialog] = useState(null) // { type: 'form' | 'publish' | 'unpublish' | 'delete' | 'deleteFailed', course }
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')

  const refresh = () => {
    execute().catch(() => {}) // lỗi đã hiện qua `error`
    onChanged().catch(() => {})
  }

  const open = (type, course) => {
    setActionError('')
    setDialog({ type, course })
  }
  const close = () => setDialog(null)

  const setStatus = async (course, status) => {
    setBusy(true)
    setActionError('')
    try {
      await courseAdminService.updateCourse(course.id, toPayload({ ...toForm(course), status }))
      success(status === 'published' ? `Đã đăng bán "${course.title}"` : `Đã ngừng bán "${course.title}"`)
      close()
      refresh()
    } catch (err) {
      setActionError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (course) => {
    setBusy(true)
    try {
      await courseAdminService.deleteCourse(course.id)
      success(`Đã xóa "${course.title}"`)
      close()
      refresh()
    } catch (err) {
      open('deleteFailed', course)
      setActionError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const startPublish = (course) => {
    // Thiếu mục bắt buộc thì mở form để điền luôn, form tự chỉ ra chỗ thiếu.
    const blocked = Object.keys(validateCourse(toForm(course), true)).length > 0
    open(blocked ? 'form' : 'publish', course)
  }

  const newCourseButton = (
    <Button icon={Plus} className="min-h-10" onClick={() => open('form', null)}>
      Tạo khóa học
    </Button>
  )

  const course = dialog?.course
  const isPublished = course?.status === 'published'

  return (
    <div className="space-y-4">
      {error && (
        <div className="space-y-3">
          <ErrorNote>Chưa tải được danh sách khóa học: {error}</ErrorNote>
          <Button variant="outline" onClick={refresh}>
            Tải lại
          </Button>
        </div>
      )}
      {!courses && !error && <LoadingSpinner message="Đang tải khóa học..." />}
      {courses?.length === 0 && (
        <div className="app-card">
          <EmptyState
            icon={BookOpen}
            message="Chưa có khóa học nào. Tạo khóa đầu tiên từ một lớp sẵn có."
            action={newCourseButton}
          />
        </div>
      )}
      {courses?.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-slate-600">{courses.length} khóa học</p>
            {newCourseButton}
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {courses.map((item) => (
              <li key={item.id}>
                <CourseItem course={item} onOpen={open} onPublish={startPublish} />
              </li>
            ))}
          </ul>
        </>
      )}

      {dialog?.type === 'form' && (
        <CourseForm
          course={course}
          courses={courses ?? []}
          onClose={close}
          onSaved={(message) => {
            success(message)
            close()
            refresh()
          }}
        />
      )}

      {dialog?.type === 'publish' && (
        <ActionDialog
          title="Đăng bán khóa học?"
          confirmLabel="Đăng bán"
          onClose={close}
          onConfirm={() => setStatus(course, 'published')}
          loading={busy}
          error={actionError}
        >
          <p>
            Mọi người sẽ xem và đặt mua được <strong>{course.title}</strong> với giá{' '}
            <strong>{Number(course.price) > 0 ? formatCurrency(course.price) : 'miễn phí'}</strong>.
          </p>
          {publishChecklist(toForm(course)).some((item) => !item.done) && (
            <div className="space-y-2 rounded-xl bg-amber-50 p-4">
              <p className="font-medium text-amber-900">Vẫn đăng bán được, nhưng trang bán đang thiếu:</p>
              <PublishChecklist form={toForm(course)} missingOnly />
            </div>
          )}
        </ActionDialog>
      )}

      {dialog?.type === 'unpublish' && (
        <ActionDialog
          title="Ngừng bán khóa học?"
          confirmLabel="Ngừng bán"
          cancelLabel="Tiếp tục bán"
          onClose={close}
          onConfirm={() => setStatus(course, 'draft')}
          loading={busy}
          error={actionError}
        >
          <p>
            Khách sẽ không còn thấy <strong>{course.title}</strong>. Học viên đã mua vẫn học bình thường, và bạn có thể
            đăng bán lại bất cứ lúc nào.
          </p>
        </ActionDialog>
      )}

      <ConfirmDialog
        isOpen={dialog?.type === 'delete'}
        onClose={() => !busy && close()}
        onConfirm={() => remove(course)}
        title="Xóa khóa học?"
        message={`Xóa hẳn "${course?.title}" và trang bán của khóa. Lớp học và bài học không bị ảnh hưởng. Không khôi phục lại được.`}
        loading={busy}
      />

      {dialog?.type === 'deleteFailed' && (
        <ActionDialog
          title="Chưa xóa được khóa học"
          confirmLabel="Ngừng bán"
          cancelLabel="Đóng"
          onClose={close}
          onConfirm={isPublished ? () => setStatus(course, 'draft') : undefined}
          loading={busy}
        >
          <ErrorNote>{actionError}</ErrorNote>
          <p>
            {isPublished
              ? 'Nếu không muốn bán nữa, bạn có thể ngừng bán. Khách sẽ không thấy khóa này, còn đơn hàng cũ vẫn được giữ.'
              : 'Khóa này đang là bản nháp nên khách không nhìn thấy. Bạn có thể để nguyên.'}
          </p>
        </ActionDialog>
      )}
    </div>
  )
}

function CourseItem({ course, onOpen, onPublish }) {
  const isPublished = course.status === 'published'
  return (
    <CourseCard
      course={course}
      badge={<StatusBadge status={isPublished ? 'open' : 'inactive'} label={isPublished ? 'Đang bán' : 'Bản nháp'} />}
    >
      <dl className="space-y-1 text-sm text-slate-600">
        <div className="flex justify-between gap-3">
          <dt>Lớp</dt>
          <dd className="min-w-0 break-words text-right text-slate-900">{course.class_name || 'Chưa chọn'}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Bài học</dt>
          <dd className="tabular-nums text-slate-900">{course.lesson_count ?? 0}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Học viên đã mua</dt>
          <dd className="tabular-nums text-slate-900">{course.paid_count ?? 0}</dd>
        </div>
      </dl>
      {isPublished && (
        <a
          href={`/khoa-hoc/${course.slug}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-medium text-primary-700 hover:underline"
        >
          <ExternalLink className="h-4 w-4" />
          Xem trang bán
        </a>
      )}
      <div className="mt-auto flex items-center gap-2 pt-2">
        <Button
          size="sm"
          variant={isPublished ? 'outline' : 'primary'}
          className="min-h-10 flex-1"
          onClick={() => (isPublished ? onOpen('unpublish', course) : onPublish(course))}
        >
          {isPublished ? 'Ngừng bán' : 'Đăng bán'}
        </Button>
        <Button size="sm" variant="outline" icon={Pencil} className="min-h-10" onClick={() => onOpen('form', course)}>
          Sửa
        </Button>
        <Button
          size="sm"
          variant="ghost"
          icon={Trash2}
          className="min-h-10 text-red-600"
          aria-label={`Xóa ${course.title}`}
          title="Xóa"
          onClick={() => onOpen('delete', course)}
        />
      </div>
    </CourseCard>
  )
}
