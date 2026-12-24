import { useState, useContext, useCallback } from 'react'
import { Plus, Download } from 'lucide-react'
import Button from '../common/Button'
import PageTourButton from '../tour/PageTourButton'
import ConfirmDialog from '../common/ConfirmDialog'
import LoadingSpinner from '../common/LoadingSpinner'
import { ErrorNote } from '../courseAdmin/ActionDialog'
import LessonForm from './LessonForm'
import LessonDetail from './LessonDetail'
import LessonUnitSections from './LessonUnitSections'
import { useFetch } from '../../hooks/useFetch'
import { useExcelExport } from '../../hooks/useExcelExport'
import { useAuth } from '../../hooks/useAuth'
import { ToastContext } from '../../context/ToastContext'
import lessonsService from '../../services/lessons.service'
import lessonProgressService from '../../services/lessonProgress.service'
import templatesService from '../../services/templates.service'

const contentTypeMap = {
  text: 'Văn bản',
  video: 'Video',
  file: 'Tệp tin',
}

export default function LessonList() {
  const [showForm, setShowForm] = useState(false)
  const [showDetail, setShowDetail] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [selected, setSelected] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [toggling, setToggling] = useState(false)
  const { success, error: showError } = useContext(ToastContext)
  const { exportToExcel } = useExcelExport()
  const { user } = useAuth()

  const isAdmin = user?.role === 'admin'
  const isTeacher = user?.role === 'teacher'

  const fetchLessons = useCallback(
    () => lessonsService.getAll({ limit: 300, sortBy: 'order_index', sortOrder: 'ASC' }),
    []
  )
  const { data: lessons, error, execute: reload } = useFetch(fetchLessons)
  const fetchProgress = useCallback(() => lessonProgressService.getMine(), [])
  const { data: progressData } = useFetch(fetchProgress)

  const lessonList = Array.isArray(lessons) ? lessons : lessons?.lessons || []
  const progressList = Array.isArray(progressData) ? progressData : []
  const progressMap = progressList.reduce((map, row) => {
    map[row.lesson_id] = row
    return map
  }, {})

  const handleEdit = (lesson) => { setSelected(lesson); setShowForm(true) }
  const handleDelete = (lesson) => { setSelected(lesson); setShowDelete(true) }
  const handleView = (lesson) => { setSelected(lesson); setShowDetail(true) }

  const toggleTemplate = async (lesson) => {
    setToggling(true)
    try {
      const fn = lesson.is_template ? templatesService.unmarkTemplate : templatesService.markAsTemplate
      await fn({ type: 'lesson', ids: [lesson.id] })
      success(lesson.is_template ? 'Đã bỏ đánh dấu mẫu' : 'Đã đánh dấu làm mẫu')
      reload()
    } catch (err) {
      showError(err.response?.data?.message || 'Có lỗi xảy ra')
    } finally { setToggling(false) }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await lessonsService.delete(selected.id)
      success('Xóa bài học thành công')
      reload()
    } catch (err) {
      showError(err.response?.data?.message || 'Xóa bài học thất bại')
    } finally {
      setDeleting(false)
      setShowDelete(false)
      setSelected(null)
    }
  }

  const handleExport = () => {
    const exportCols = [
      { key: 'title', header: 'Tiêu đề' },
      { key: 'class', header: 'Lớp học', accessor: (r) => r.class?.name || r.class_name || '' },
      { key: 'content_type', header: 'Loại nội dung', accessor: (r) => contentTypeMap[r.content_type] || '' },
      { key: 'order_index', header: 'Thứ tự' },
      { key: 'is_published', header: 'Xuất bản', accessor: (r) => r.is_published ? 'Có' : 'Không' },
    ]
    exportToExcel(lessonList, exportCols, 'danh-sach-bai-hoc')
  }

  const handleAdd = () => { setSelected(null); setShowForm(true) }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="app-page-title">Bài học</h1>
            <PageTourButton />
          </div>
          <p className="app-page-subtitle">
            {isTeacher ? 'Bài học các lớp bạn phụ trách' : 'Soạn, xuất bản và sắp xếp bài học của các lớp'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon={Download} className="min-h-11" onClick={handleExport}>
            Xuất Excel
          </Button>
          <Button icon={Plus} className="min-h-11" data-tour="lessons-add" onClick={handleAdd}>
            Thêm bài học
          </Button>
        </div>
      </div>

      {error ? (
        <div className="space-y-3">
          <ErrorNote>Chưa tải được bài học: {error}</ErrorNote>
          <Button variant="outline" className="min-h-11" onClick={() => reload().catch(() => {})}>
            Tải lại
          </Button>
        </div>
      ) : !lessons ? (
        <LoadingSpinner />
      ) : (
        <LessonUnitSections
          lessons={lessonList}
          showClassName
          progressMap={progressMap}
          onItemClick={handleView}
          onEdit={handleEdit}
          onDelete={isAdmin ? handleDelete : undefined}
          onToggleTemplate={isAdmin ? toggleTemplate : undefined}
          busy={toggling}
          emptyMessage="Chưa có bài học nào. Bấm «Thêm bài học» để soạn bài đầu tiên."
        />
      )}

      <LessonForm
        isOpen={showForm}
        onClose={() => { setShowForm(false); setSelected(null) }}
        lesson={selected}
        onSuccess={() => { setShowForm(false); setSelected(null); reload() }}
      />

      <LessonDetail
        isOpen={showDetail}
        onClose={() => { setShowDetail(false); setSelected(null) }}
        lesson={selected}
      />

      {isAdmin && (
        <ConfirmDialog
          isOpen={showDelete}
          onClose={() => { setShowDelete(false); setSelected(null) }}
          onConfirm={confirmDelete}
          loading={deleting}
          title="Xóa bài học"
          message={`Bạn có chắc chắn muốn xóa bài học "${selected?.title}"?`}
        />
      )}
    </div>
  )
}
