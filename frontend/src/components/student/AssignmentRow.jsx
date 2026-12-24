import { CheckCircle2, Clock, PencilLine } from 'lucide-react'
import { formatDate } from '../../utils/formatDate'
import { ActionButton } from './LearningUi'
import { getDueInfo } from './learning'

export const TYPE_LABELS = {
  multiple_choice: 'Trắc nghiệm',
  essay: 'Tự luận',
  mixed: 'Kết hợp',
  toeic_listening: 'TOEIC Listening',
  toeic_lr: 'TOEIC Nghe và Đọc',
  toeic_four_skills: 'TOEIC 4 kỹ năng',
}

export default function AssignmentRow({ assignment, submission, taskUrl, highlight = false, showClass = false, children }) {
  const due = !submission && getDueInfo(assignment.due_date)
  // Mô tả soạn bằng trình soạn thảo nên là HTML; ở đây chỉ cần chữ
  const description = new DOMParser().parseFromString(assignment.description || '', 'text/html').body.textContent.trim()
  const meta = [
    showClass && assignment.class_name,
    TYPE_LABELS[assignment.assignment_type],
    assignment.question_count > 0 && `${assignment.question_count} câu`,
    assignment.time_limit_minutes && `${assignment.time_limit_minutes} phút`,
    assignment.total_points && `${assignment.total_points} điểm`,
  ].filter(Boolean).join(' · ')

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <h3 className="font-sans! text-base font-semibold break-words">{assignment.title}</h3>
        {meta && <p className="mt-0.5 text-sm text-gray-500">{meta}</p>}
        {due && (
          <p className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${
            due.overdue ? 'text-red-700' : due.soon ? 'text-amber-800' : 'text-gray-700'
          }`}
          >
            <Clock className="h-4 w-4 shrink-0" aria-hidden />
            {due.text} ({formatDate(assignment.due_date)})
          </p>
        )}
        {description && <p className="mt-1 line-clamp-2 text-sm text-gray-700">{description}</p>}
        {children}
      </div>
      {submission ? (
        <ActionButton
          to={taskUrl({ ketqua: submission.id })}
          variant="outline"
          aria-label={`Xem kết quả: ${assignment.title}`}
        >
          {submission.status === 'graded' ? (
            <><CheckCircle2 className="h-4 w-4" aria-hidden /> {submission.score ?? '—'}/{assignment.total_points} điểm</>
          ) : (
            <><Clock className="h-4 w-4" aria-hidden /> Chờ chấm</>
          )}
        </ActionButton>
      ) : (
        <ActionButton to={taskUrl({ lam: assignment.id })} variant={highlight ? 'primary' : 'outline'} aria-label={`Làm bài: ${assignment.title}`}>
          <PencilLine className="h-4 w-4" aria-hidden /> Làm bài
        </ActionButton>
      )}
    </li>
  )
}
