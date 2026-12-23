import { useCallback } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import StudentClassGrid from '../components/student/StudentClassGrid'
import StudentClassroom from '../components/student/StudentClassroom'
import TakeAssignment from '../components/student/TakeAssignment'
import SubmissionResult from '../components/student/SubmissionResult'

/**
 * Trạng thái nằm trên URL: lop (khóa), bai (bài học), tab=bai-tap,
 * lam (bài tập đang làm), ketqua (bài nộp đang xem).
 */
export default function StudentLearningPage() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()

  const updateParams = useCallback((changes, options) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)))
      return next
    }, options)
  }, [setParams])

  // Quay lại đúng mục lịch sử trước đó để nút Back sau này không mở lại bài đang làm.
  const closeTask = () => {
    if (location.key !== 'default') navigate(-1)
    else updateParams({ lam: null, ketqua: null }, { replace: true })
  }

  const submissionId = params.get('ketqua')
  if (submissionId) return <SubmissionResult key={submissionId} submissionId={submissionId} onBack={closeTask} />

  const assignmentId = params.get('lam')
  if (assignmentId) {
    return (
      <TakeAssignment
        key={assignmentId}
        assignmentId={assignmentId}
        onBack={closeTask}
        // Thay mục "đang làm" trong lịch sử: Back sau khi nộp không được bắt đầu lượt làm mới.
        onComplete={(submission) => updateParams({ lam: null, ketqua: submission.id }, { replace: true })}
      />
    )
  }

  const classId = params.get('lop')
  if (classId) {
    return (
      <StudentClassroom
        key={classId}
        classId={classId}
        lessonId={params.get('bai')}
        tab={params.get('tab') === 'bai-tap' ? 'bai-tap' : 'bai-hoc'}
        updateParams={updateParams}
      />
    )
  }

  return <StudentClassGrid />
}
