import { useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Award, CalendarDays, CheckCircle2, Clock, HelpCircle, History, PlayCircle, RotateCcw } from 'lucide-react'
import LoadingSpinner from '../components/common/LoadingSpinner'
import RichContentViewer from '../components/common/RichContentViewer'
import { ActionBar, ActionButton, LoadError } from '../components/student/LearningUi'
import { TYPE_LABELS } from '../components/student/AssignmentRow'
import { getDueInfo } from '../components/student/learning'
import SubmissionResult from '../components/student/SubmissionResult'
import TakeAssignment from '../components/student/TakeAssignment'
import TakeToeicListening from '../components/student/TakeToeicListening'
import { useLoad } from '../components/student/useLoad'
import assignmentsService from '../services/assignments.service'
import submissionsService from '../services/submissions.service'
import { formatDate, formatDateTime } from '../utils/formatDate'
import { shouldUseTakeToeicListeningShell } from '../utils/toeicListening'

const STATUS_LABELS = { graded: 'Đã chấm', submitted: 'Chờ chấm', in_progress: 'Đang làm' }

/** Trạng thái nằm trên URL: lam=1 (đang làm), ketqua (bài nộp đang xem). */
export default function MyAssignmentDetailPage() {
  const { assignmentId } = useParams()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { data, error, loading, retry } = useLoad(async () => {
    const [assignment, mine] = await Promise.all([
      assignmentsService.getById(assignmentId).catch((err) => {
        if (err.response?.status === 404) return null
        throw err
      }),
      submissionsService.getMyForAssignment(assignmentId),
    ])
    return { assignment: assignment?.data.data, ...mine.data.data }
  }, assignmentId)

  // Rời màn làm bài bằng nút Back của trình duyệt: tải lại để nút hiện "Làm tiếp"
  const working = params.get('lam')
  const wasWorking = useRef(working)
  useEffect(() => {
    if (wasWorking.current && !working) retry()
    wasWorking.current = working
  }, [working, retry])

  // Quay lại đúng mục lịch sử trước đó để nút Back sau này không mở lại bài đang làm.
  const closeTask = () => {
    if (location.key !== 'default') navigate(-1)
    else setParams({}, { replace: true })
  }

  const resultId = params.get('ketqua')
  const canRetake = data?.stats.allow_retake && !data.stats.has_in_progress && data.stats.completed_count > 0
    && (data.stats.unlimited || data.stats.remaining_slots > 0)
    && !getDueInfo(data.assignment?.due_date)?.overdue
  if (resultId) {
    return (
      <SubmissionResult
        key={resultId}
        submissionId={resultId}
        onBack={closeTask}
        onRetake={canRetake ? () => setParams({ lam: '1' }, { replace: true }) : undefined}
      />
    )
  }

  if (loading) return <LoadingSpinner message="Đang tải bài tập..." />
  if (error) return <LoadError message="Chưa tải được bài tập. Bạn kiểm tra mạng rồi thử lại nhé." onRetry={retry} />

  const { assignment, submission, attempts, stats } = data
  if (!assignment) {
    return (
      <section className="app-card mx-auto max-w-xl px-6 py-10 text-center">
        <h1 className="text-xl font-semibold">Không tìm thấy bài tập này</h1>
        <p className="mt-2 text-gray-700">Bài có thể đã được gỡ, hoặc bạn không còn trong lớp.</p>
        <ActionButton to="/my-assignments" variant="outline" className="mt-5">Về bài tập của tôi</ActionButton>
      </section>
    )
  }

  if (working) {
    const Exam = shouldUseTakeToeicListeningShell(assignment) ? TakeToeicListening : TakeAssignment
    return (
      <Exam
        assignmentId={assignmentId}
        onBack={closeTask}
        // Thay mục "đang làm" trong lịch sử: Back sau khi nộp không được bắt đầu lượt làm mới.
        onComplete={(result) => {
          setParams({ ketqua: result.id }, { replace: true })
        }}
      />
    )
  }

  const inProgress = submission?.status === 'in_progress'
  const done = submission && !inProgress
  const due = !done && getDueInfo(assignment.due_date)
  const canStart = done ? canRetake : inProgress || !due?.overdue
  const facts = [
    { icon: HelpCircle, label: 'Số câu', value: `${assignment.questions.length} câu` },
    { icon: Clock, label: 'Thời gian', value: assignment.time_limit_minutes ? `${assignment.time_limit_minutes} phút` : 'Không giới hạn' },
    { icon: Award, label: 'Điểm tối đa', value: `${assignment.total_points ?? '—'} điểm` },
    { icon: CalendarDays, label: 'Hạn nộp', value: assignment.due_date ? formatDate(assignment.due_date) : 'Không có hạn' },
  ]

  return (
    <div className="group/panel mx-auto max-w-3xl space-y-5 max-sm:pb-24" data-docked="true">
      <Link to="/my-assignments" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Bài tập của tôi
      </Link>

      <header>
        <p className="text-sm font-semibold text-gray-700">
          {[assignment.class_name, TYPE_LABELS[assignment.assignment_type]].filter(Boolean).join(' · ')}
        </p>
        <h1 className="mt-1 text-2xl font-semibold break-words sm:text-3xl">{assignment.title}</h1>
        {due && (due.overdue || due.soon) && (
          <p className={`mt-2 w-fit rounded-full px-3 py-1 text-sm font-semibold ${due.overdue ? 'bg-red-50 text-red-700' : 'bg-amber-100 text-amber-900'}`}>
            {due.text}{due.overdue && (inProgress ? ', bạn làm nốt và nộp nhé' : ', bạn hỏi giáo viên nếu cần làm bù')}
          </p>
        )}
      </header>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {facts.map(({ icon: Icon, label, value }) => (
          <div key={label} className="app-card flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700 max-sm:hidden">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <dt className="text-sm text-gray-700">{label}</dt>
              <dd className="font-semibold text-gray-900">{value}</dd>
            </div>
          </div>
        ))}
      </dl>

      {assignment.description?.trim() && (
        <section className="app-card p-5 sm:p-6">
          <h2 className="mb-2 text-lg font-semibold">Hướng dẫn</h2>
          <RichContentViewer content={assignment.description} />
        </section>
      )}

      {canStart && (
        <section className="app-card p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Trước khi bắt đầu</h2>
          <ul className="mt-3 space-y-2.5 text-gray-700">
            {[
              'Câu trả lời được tự lưu. Mất mạng vẫn làm tiếp được, có mạng lại thì tự lưu và tự nộp.',
              assignment.time_limit_minutes && 'Đồng hồ vẫn chạy khi bạn thoát ra. Hết giờ lúc đang làm, bài tự nộp. Nộp trễ thì phải chờ giáo viên xem.',
              assignment.allow_retake
                ? stats.unlimited ? 'Bài này được làm lại nhiều lần.' : `Bài này được nộp tối đa ${stats.max_attempts} lần, bạn còn ${stats.remaining_slots} lần.`
                : 'Bài này chỉ nộp được một lần, kiểm tra kỹ trước khi nộp nhé.',
            ].filter(Boolean).map((tip) => (
              <li key={tip} className="flex gap-2.5"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-green-700" aria-hidden /> {tip}</li>
            ))}
          </ul>
        </section>
      )}

      {attempts.length > 0 && (
        <section className="app-card px-5 py-2 sm:px-6">
          <h2 className="flex items-center gap-2 pt-3 text-lg font-semibold"><History className="h-5 w-5 text-primary-600" aria-hidden /> Các lần làm</h2>
          <ul className="divide-y divide-primary-100">
            {attempts.map((attempt) => (
              <li key={attempt.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-gray-900">
                    Lần {attempt.attempt_number}: {attempt.status === 'graded' ? `${attempt.score ?? '—'}/${attempt.total_points ?? assignment.total_points} điểm` : STATUS_LABELS[attempt.status]}
                  </p>
                  <p className="text-sm text-gray-700">{formatDateTime(attempt.submitted_at || attempt.started_at || attempt.created_at)}</p>
                </div>
                {attempt.status !== 'in_progress' && (
                  <ActionButton variant="outline" to={`?ketqua=${attempt.id}`} aria-label={`Xem lại lần ${attempt.attempt_number}`}>Xem lại</ActionButton>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {canStart && (
        <ActionBar>
          <ActionButton to="?lam=1">
            {done ? <RotateCcw className="h-5 w-5" aria-hidden /> : <PlayCircle className="h-5 w-5" aria-hidden />}
            {done ? 'Làm lại bài' : inProgress ? 'Làm tiếp' : 'Bắt đầu làm bài'}
          </ActionButton>
        </ActionBar>
      )}
    </div>
  )
}
