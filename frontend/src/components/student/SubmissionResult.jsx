import { useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, CircleDashed, Clock, Eye, FileText, MessageSquare, RotateCcw, XCircle } from 'lucide-react'
import LoadingSpinner from '../common/LoadingSpinner'
import RichContentViewer from '../common/RichContentViewer'
import YoutubeEmbed from '../common/YoutubeEmbed'
import submissionsService from '../../services/submissions.service'
import { mediaFileNameFromUrl } from '../../utils/mediaUrl'
import { mcqLetter, normalizeMcqOptions } from '../../utils/assignmentHelpers'
import { isDirectAudioUrl } from '../../utils/toeicListening'
import { normalizeMediaUrl, isGoogleDriveUrl } from '../../utils/googleDrive'
import { ActionButton, LoadError } from './LearningUi'
import { getResultPraise } from './learning'
import { useLoad } from './useLoad'

function isLikelyImageUrl(url) {
  if (!url || typeof url !== 'string') return false
  const t = url.trim()
  if (/\.(jpe?g|png|gif|webp|svg|bmp)(\?|#|$)/i.test(t)) return true
  // Drive URL trong file_url thường là ảnh khi đặt vào Part 1 / Reading P7
  if (isGoogleDriveUrl(t)) return true
  return false
}

function formatDuration(seconds) {
  const minutes = Math.floor(seconds / 60)
  return minutes ? `${minutes} phút ${seconds % 60} giây` : `${seconds} giây`
}

export default function SubmissionResult({ submissionId, onBack, onRetake }) {
  const { data: submission, error, loading, retry } = useLoad(
    () => submissionsService.getById(submissionId).then((res) => res.data.data),
    submissionId
  )
  const [filter, setFilter] = useState('all')
  const reviewRef = useRef(null)

  const back = (
    <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary-700 hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Quay lại
    </button>
  )

  if (loading) return <LoadingSpinner message="Đang tải kết quả..." />
  if (error) {
    return (
      <div className="mx-auto max-w-3xl space-y-3">
        {back}
        <LoadError message="Chưa tải được kết quả. Bạn kiểm tra mạng rồi thử lại nhé." onRetry={retry} />
      </div>
    )
  }

  const answers = submission.answers || []
  const total = submission.total_points || submission.assignments?.total_points || 100
  const graded = submission.status === 'graded' && submission.score != null
  const percent = graded ? Math.min(100, Math.round((submission.score / total) * 100)) : 0
  const count = (value) => answers.filter((answer) => answer.is_correct === value).length
  const correct = count(true)
  const wrong = count(false)
  const waiting = answers.length - correct - wrong

  const filters = [
    { id: 'all', label: 'Tất cả', count: answers.length, match: () => true },
    { id: 'wrong', label: 'Câu sai', count: wrong, match: (answer) => answer.is_correct === false },
    { id: 'correct', label: 'Câu đúng', count: correct, match: (answer) => answer.is_correct === true },
  ]
  const shown = answers
    .map((answer, index) => ({ answer, number: index + 1 }))
    .filter(({ answer }) => filters.find((item) => item.id === filter).match(answer))

  const showWrong = () => {
    setFilter('wrong')
    reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {back}

      <section className="app-card p-5 text-center sm:p-8">
        <p className="text-sm font-semibold text-primary-700">Kết quả bài tập</p>
        <h1 className="mt-1 text-2xl font-semibold break-words">{submission.assignment_title || 'Bài tập'}</h1>

        {graded ? (
          <>
            <ScoreRing score={submission.score} total={total} percent={percent} />
            <p className="font-display text-xl font-semibold text-primary-700">{getResultPraise(percent)}</p>
          </>
        ) : (
          <div className="my-6 rounded-2xl bg-amber-50 px-4 py-5 text-amber-900">
            <Clock className="mx-auto h-8 w-8" aria-hidden />
            <p className="mt-2 text-lg font-semibold">{submission.is_late ? 'Bạn nộp trễ, đang chờ giáo viên xem' : 'Đã nộp, đang chờ giáo viên chấm'}</p>
            {submission.auto_score > 0 && <p className="mt-1">Phần trắc nghiệm được {submission.auto_score} điểm.</p>}
          </div>
        )}

        <ul className="mt-5 flex flex-wrap justify-center gap-2.5 text-sm font-semibold [&>li]:flex [&>li]:items-center [&>li]:gap-1.5 [&>li]:rounded-full [&>li]:px-3.5 [&>li]:py-2">
          <li className="bg-green-50 text-green-800"><CheckCircle2 className="h-4 w-4" aria-hidden /> {correct} câu đúng</li>
          <li className="bg-red-50 text-red-800"><XCircle className="h-4 w-4" aria-hidden /> {wrong} câu sai</li>
          {waiting > 0 && <li className="bg-amber-50 text-amber-900"><CircleDashed className="h-4 w-4" aria-hidden /> {waiting} câu chờ chấm</li>}
          {submission.time_spent_seconds > 0 && (
            <li className="bg-gray-100 text-gray-800"><Clock className="h-4 w-4" aria-hidden /> {formatDuration(submission.time_spent_seconds)}</li>
          )}
        </ul>

        {submission.feedback && <TeacherNote className="mt-5">{submission.feedback}</TeacherNote>}

        {(wrong > 0 || onRetake) && (
          <div className="mt-6 flex flex-wrap justify-center gap-3 max-sm:flex-col">
            {wrong > 0 && <ActionButton onClick={showWrong}><Eye className="h-4 w-4" aria-hidden /> Xem lại câu sai</ActionButton>}
            {onRetake && <ActionButton variant="outline" onClick={onRetake}><RotateCcw className="h-4 w-4" aria-hidden /> Làm lại bài</ActionButton>}
          </div>
        )}
      </section>

      {answers.length > 0 && (
        <section ref={reviewRef} className="scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Chi tiết bài làm</h2>
            <div role="group" aria-label="Lọc câu" className="app-card flex gap-1 rounded-full! p-1 max-sm:w-full">
              {filters.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                  className={`min-h-11 rounded-full px-3 text-sm font-semibold max-sm:flex-1 sm:px-4 ${
                    filter === item.id ? 'bg-primary-600 text-white' : 'text-gray-700 hover:bg-primary-50'
                  }`}
                >
                  {item.label} {item.count}
                </button>
              ))}
            </div>
          </div>
          <ol className="mt-4 space-y-4">
            {shown.map(({ answer, number }) => <AnswerReview key={answer.id || number} answer={answer} number={number} graded={graded} />)}
          </ol>
          {shown.length === 0 && (
            <p className="app-card p-6 text-center text-gray-700">{filter === 'wrong' ? 'Không có câu nào sai.' : 'Chưa có câu nào đúng.'}</p>
          )}
        </section>
      )}
    </div>
  )
}

function ScoreRing({ score, total, percent }) {
  return (
    <div className="relative mx-auto my-5 h-40 w-40">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r="43" fill="none" strokeWidth="9" className="stroke-primary-100" />
        {percent > 0 && (
          <circle cx="50" cy="50" r="43" fill="none" strokeWidth="9" strokeLinecap="round" pathLength="100" strokeDasharray={`${percent} 100`} className="stroke-primary-600" />
        )}
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-bold tabular-nums">{score}/{total}</span>
        <span className="text-sm text-gray-700">điểm</span>
      </p>
    </div>
  )
}

function TeacherNote({ className = '', children }) {
  return (
    <div className={`rounded-2xl bg-primary-50 p-4 text-left ${className}`}>
      <p className="flex items-center gap-2 text-sm font-semibold text-primary-800">
        <MessageSquare className="h-4 w-4" aria-hidden /> Nhận xét của giáo viên
      </p>
      <p className="mt-1 whitespace-pre-wrap text-gray-900">{children}</p>
    </div>
  )
}

function AnswerReview({ answer, number, graded }) {
  const question = answer.question || {}
  const isMcq = question.question_type === 'multiple_choice'
  const text = question.question_text || ''
  const [Icon, label, tone] = !isMcq
    ? answer.score != null
      ? [CheckCircle2, `${answer.score}/${question.points || 0} điểm`, 'bg-primary-50 text-primary-800']
      : [CircleDashed, 'Chờ chấm', 'bg-amber-50 text-amber-900']
    : answer.is_correct
      ? [CheckCircle2, 'Đúng', 'bg-green-50 text-green-800']
      : [XCircle, 'Chưa đúng', 'bg-red-50 text-red-800']

  return (
    <li className="app-card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 text-sm font-semibold">
        <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-800">Câu {number}</span>
        <span className={`flex items-center gap-1.5 rounded-full px-3 py-1 ${tone}`}><Icon className="h-4 w-4" aria-hidden /> {label}</span>
      </div>
      <div className="mt-3 text-lg leading-relaxed text-gray-900">
        {text.includes('<') ? <RichContentViewer content={text} /> : <p className="font-semibold break-words whitespace-pre-wrap">{text || 'Câu nghe, không có đề chữ'}</p>}
      </div>
      <QuestionMedia question={question} number={number} />

      {isMcq ? (
        <>
          <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {normalizeMcqOptions(question.options).map((option, index) => (
              <OptionReview key={index} letter={mcqLetter(index)} text={option.text} chosen={answer.selected_option_index === index} right={option.is_correct === true} />
            ))}
          </ul>
          {answer.selected_option_index == null && <p className="mt-3 text-sm font-semibold text-amber-900">Bạn chưa trả lời câu này.</p>}
        </>
      ) : (
        <div className="mt-4 rounded-2xl bg-gray-50 p-4">
          <p className="text-sm font-semibold text-gray-700">Câu trả lời của bạn</p>
          <p className="mt-1 break-words whitespace-pre-wrap text-gray-900">{answer.answer_text || 'Bạn chưa trả lời câu này.'}</p>
        </div>
      )}
      {!isMcq && graded && question.correct_answer && (
        <div className="mt-3 rounded-2xl bg-green-50 p-4">
          <p className="text-sm font-semibold text-green-800">Đáp án tham khảo</p>
          <p className="mt-1 break-words whitespace-pre-wrap text-gray-900">{question.correct_answer}</p>
        </div>
      )}
      {answer.feedback && <TeacherNote className="mt-3">{answer.feedback}</TeacherNote>}
    </li>
  )
}

function OptionReview({ letter, text, chosen, right }) {
  const tone = right
    ? 'border-green-300 bg-green-50'
    : chosen ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-white'
  const badge = right ? 'bg-green-700 text-white' : chosen ? 'bg-red-700 text-white' : 'bg-gray-100 text-gray-700'
  const note = right ? (chosen ? 'Bạn chọn đúng' : 'Đáp án đúng') : chosen && 'Bạn chọn'
  return (
    <li className={`flex min-h-12 items-center gap-3 rounded-2xl border px-3.5 py-2.5 ${tone}`}>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${badge}`}>{letter}</span>
      <span className="min-w-0 flex-1 break-words text-gray-900">{text}</span>
      {note && (
        <span className={`flex shrink-0 items-center gap-1 text-sm font-semibold ${right ? 'text-green-800' : 'text-red-800'}`}>
          {right ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <XCircle className="h-4 w-4" aria-hidden />} {note}
        </span>
      )}
    </li>
  )
}

function QuestionMedia({ question, number }) {
  const mediaUrl = question.youtube_url?.trim()
  const fileUrl = question.file_url?.trim()
  if (!mediaUrl && !fileUrl) return null
  return (
    <div className="mt-4 space-y-3">
      {mediaUrl && (isDirectAudioUrl(mediaUrl)
        ? <audio controls className="w-full" preload="metadata" src={normalizeMediaUrl(mediaUrl, 'audio')} />
        : <YoutubeEmbed url={mediaUrl} title={`Câu ${number}`} className="w-full" />)}
      {fileUrl && (isLikelyImageUrl(fileUrl) ? (
        <img src={normalizeMediaUrl(fileUrl, 'image')} alt={`Hình của câu ${number}`} className="mx-auto max-h-96 w-full rounded-2xl bg-gray-50 object-contain" />
      ) : (
        <a href={normalizeMediaUrl(fileUrl, 'file')} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-primary-50 px-4 text-sm font-semibold break-all text-primary-700">
          <FileText className="h-4 w-4 shrink-0" aria-hidden /> Mở tệp: {mediaFileNameFromUrl(fileUrl)}
        </a>
      ))}
    </div>
  )
}
