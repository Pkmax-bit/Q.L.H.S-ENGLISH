import { useState, useContext, useCallback } from 'react'
import { Plus, Copy } from 'lucide-react'
import Button from '../../common/Button'
import ConfirmDialog from '../../common/ConfirmDialog'
import LessonDetail from '../../lessons/LessonDetail'
import LessonForm from '../../lessons/LessonForm'
import LessonUnitSections from '../../lessons/LessonUnitSections'
import ApplyTemplatesModal from '../ApplyTemplatesModal'
import { ToastContext } from '../../../context/ToastContext'
import { useAuth } from '../../../hooks/useAuth'
import { useFetch } from '../../../hooks/useFetch'
import lessonsService from '../../../services/lessons.service'
import lessonProgressService from '../../../services/lessonProgress.service'

export default function ClassLessonsTab({ lessons: initialLessons, classId, onReload }) {
  const [showForm, setShowForm] = useState(false)
  const [showDetail, setShowDetail] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const [showApply, setShowApply] = useState(false)
  const [selected, setSelected] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const { success, error: showError } = useContext(ToastContext)
  const { user } = useAuth()

  const isAdmin = user?.role === 'admin'
  const isTeacher = user?.role === 'teacher'
  const canManage = isAdmin || isTeacher

  // Fetch lessons for this class (live data)
  const fetchLessons = useCallback(
    () => lessonsService.getAll({ class_id: classId, limit: 300, sortBy: 'order_index', sortOrder: 'ASC' }),
    [classId]
  )
  const { data: lessonsData, execute: reloadLessons } = useFetch(fetchLessons)
  const fetchProgress = useCallback(
    () => lessonProgressService.getMine({ class_id: classId }),
    [classId]
  )
  const { data: progressData } = useFetch(fetchProgress)
  const lessons = Array.isArray(lessonsData) ? lessonsData : lessonsData?.lessons || initialLessons || []
  const progressMap = (Array.isArray(progressData) ? progressData : []).reduce((map, row) => {
    map[row.lesson_id] = row
    return map
  }, {})

  const handleAdd = () => {
    setSelected(null)
    setShowForm(true)
  }

  const handleEdit = (lesson) => {
    setSelected(lesson)
    setShowForm(true)
  }

  const handleView = (lesson) => {
    // Fetch full lesson detail for view
    lessonsService.getById(lesson.id).then(res => {
      const data = res.data?.data ?? res.data ?? res
      setSelected(data)
      setShowDetail(true)
    }).catch(() => {
      setSelected(lesson)
      setShowDetail(true)
    })
  }

  const handleDeleteClick = (lesson) => {
    setSelected(lesson)
    setShowDelete(true)
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await lessonsService.delete(selected.id)
      success('Xóa bài học thành công')
      reloadLessons()
      if (onReload) onReload()
    } catch (err) {
      showError(err.response?.data?.message || 'Xóa bài học thất bại')
    } finally {
      setDeleting(false)
      setShowDelete(false)
      setSelected(null)
    }
  }

  const handleFormSuccess = () => {
    setShowForm(false)
    setSelected(null)
    reloadLessons()
    if (onReload) onReload()
  }

  return (
    <div className="space-y-4">
      {/* Header with Add button */}
      {canManage && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold">Bài học ({lessons.length})</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" icon={Copy} className="min-h-11" onClick={() => setShowApply(true)}>
              Áp dụng từ mẫu
            </Button>
            <Button icon={Plus} className="min-h-11" onClick={handleAdd}>
              Thêm bài học
            </Button>
          </div>
        </div>
      )}

      <LessonUnitSections
        lessons={lessons}
        progressMap={progressMap}
        onItemClick={handleView}
        onEdit={canManage ? handleEdit : undefined}
        onDelete={isAdmin ? handleDeleteClick : undefined}
        emptyMessage={
          canManage
            ? 'Chưa có bài học nào. Bấm «Thêm bài học» để soạn bài đầu tiên.'
            : 'Chưa có bài học nào. Bài học sẽ hiện ở đây khi được tạo.'
        }
      />

      {/* Lesson Form Modal */}
      {canManage && (
        <LessonForm
          isOpen={showForm}
          onClose={() => { setShowForm(false); setSelected(null) }}
          lesson={selected}
          defaultClassId={classId}
          onSuccess={handleFormSuccess}
        />
      )}

      {/* Lesson Detail Modal */}
      <LessonDetail
        isOpen={showDetail}
        onClose={() => { setShowDetail(false); setSelected(null) }}
        lesson={selected}
      />

      {/* Apply templates */}
      {canManage && (
        <ApplyTemplatesModal
          isOpen={showApply}
          onClose={() => setShowApply(false)}
          type="lesson"
          classId={classId}
          onApplied={() => {
            reloadLessons()
            if (onReload) onReload()
          }}
        />
      )}

      {/* Delete Confirm */}
      {isAdmin && (
        <ConfirmDialog
          isOpen={showDelete}
          onClose={() => { setShowDelete(false); setSelected(null) }}
          onConfirm={confirmDelete}
          loading={deleting}
          title="Xóa bài học"
          message={`Bạn có chắc chắn muốn xóa bài học "${selected?.title}"? Hành động này không thể hoàn tác.`}
        />
      )}
    </div>
  )
}
