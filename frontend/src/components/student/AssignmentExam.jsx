import LoadingSpinner from '../common/LoadingSpinner'
import assignmentsService from '../../services/assignments.service'
import { shouldUseTakeToeicListeningShell } from '../../utils/toeicListening'
import { ActionButton, LoadError } from './LearningUi'
import TakeAssignment from './TakeAssignment'
import TakeToeicListening from './TakeToeicListening'
import { useLoad } from './useLoad'

/** Mở đúng màn làm bài: bài nghe TOEIC dùng màn thi nghe, còn lại dùng màn thường. */
export default function AssignmentExam({ assignmentId, onBack, onComplete }) {
  const { data, error, loading, retry } = useLoad(
    () => assignmentsService.getById(assignmentId).then((res) => res.data.data),
    assignmentId
  )
  if (loading) return <LoadingSpinner message="Đang tải bài tập..." />
  if (error) {
    return (
      <div className="mx-auto max-w-xl space-y-3 text-center">
        <LoadError message="Chưa mở được bài tập. Bạn kiểm tra mạng rồi thử lại nhé." onRetry={retry} />
        <ActionButton variant="outline" onClick={onBack}>Quay lại</ActionButton>
      </div>
    )
  }
  const Exam = shouldUseTakeToeicListeningShell(data) ? TakeToeicListening : TakeAssignment
  return <Exam assignmentId={assignmentId} onBack={onBack} onComplete={onComplete} />
}
