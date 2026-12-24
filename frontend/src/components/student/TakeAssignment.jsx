import { useState, useEffect, useContext, useMemo, useRef, useCallback } from 'react'
import {
  ArrowLeft, AlertTriangle, Bookmark, ChevronLeft, ChevronRight, FileText, HelpCircle, Headphones, LayoutGrid, Send,
} from 'lucide-react'
import LoadingSpinner from '../common/LoadingSpinner'
import RichContentViewer from '../common/RichContentViewer'
import YoutubeEmbed from '../common/YoutubeEmbed'
import { ToastContext } from '../../context/ToastContext'
import submissionsService from '../../services/submissions.service'
import assignmentsService from '../../services/assignments.service'
import {
  getToeicListeningMeta,
  isDirectAudioUrl,
  TOEIC_PART_RANGES,
} from '../../utils/toeicListening'
import {
  resolveQuestionAudioUrl,
  hasMultiQuestionAudioGroup,
} from '../../utils/toeicAudioGroups'
import { getToeicReadingMeta, READING_PART_RANGES } from '../../utils/toeicReading'
import {
  ASSIGNMENT_TYPE_TOEIC_LR,
  ASSIGNMENT_TYPE_TOEIC_FOUR_SKILLS,
  TOEIC_LISTENING_COUNT,
  TOEIC_LR_TOTAL,
  TOEIC_SPEAKING_COUNT,
  TOEIC_WRITING_COUNT,
} from '../../utils/toeicExamConfig'
import { normalizeMcqOptions } from '../../utils/assignmentHelpers'
import { mediaFileNameFromUrl } from '../../utils/mediaUrl'
import { normalizeMediaUrl } from '../../utils/googleDrive'
import { ActionButton } from './LearningUi'
import { AnswerOptions, ExamDialog, ExamScreen, ExamTopBar, PreviewNote, QuestionGrid } from './ExamUi'
import { isAnswered } from './learning'

function rangeInclusive(start, end) {
  if (start > end) return []
  const out = []
  for (let i = start; i <= end; i++) out.push(i)
  return out
}

/** Nhóm chỉ số câu (0-based) theo Part TOEIC để hiển thị trong sidebar */
function buildQuestionPartGroups(assignmentType, total) {
  if (total === 0) return []
  if (assignmentType === 'toeic_listening') {
    return TOEIC_PART_RANGES.map((r) => {
      const end = Math.min(r.end, total - 1)
      if (r.start > end) return null
      return {
        key: `L${r.part}`,
        label: r.label,
        indices: rangeInclusive(r.start, end),
      }
    }).filter(Boolean)
  }
  if (assignmentType === ASSIGNMENT_TYPE_TOEIC_LR || assignmentType === ASSIGNMENT_TYPE_TOEIC_FOUR_SKILLS) {
    const groups = []
    const L = Math.min(TOEIC_LISTENING_COUNT, total)
    for (const r of TOEIC_PART_RANGES) {
      const end = Math.min(r.end, L - 1)
      if (r.start >= L) continue
      groups.push({
        key: `Lp${r.part}`,
        label: `Nghe — ${r.label}`,
        indices: rangeInclusive(r.start, end),
      })
    }
    if (total > TOEIC_LISTENING_COUNT) {
      for (const r of READING_PART_RANGES) {
        const absStart = TOEIC_LISTENING_COUNT + r.start
        const absEnd = Math.min(TOEIC_LISTENING_COUNT + r.end, total - 1)
        if (absStart > absEnd || absStart >= total) continue
        groups.push({
          key: `Rp${r.part}`,
          label: `Đọc — ${r.label}`,
          indices: rangeInclusive(absStart, absEnd),
        })
      }
    }
    if (assignmentType === ASSIGNMENT_TYPE_TOEIC_FOUR_SKILLS && total > TOEIC_LR_TOTAL) {
      const spEnd = Math.min(TOEIC_LR_TOTAL + TOEIC_SPEAKING_COUNT - 1, total - 1)
      if (TOEIC_LR_TOTAL <= spEnd) {
        groups.push({
          key: 'speaking',
          label: `Speaking (${TOEIC_SPEAKING_COUNT} bài)`,
          indices: rangeInclusive(TOEIC_LR_TOTAL, spEnd),
        })
      }
      const wStart = TOEIC_LR_TOTAL + TOEIC_SPEAKING_COUNT
      if (total > wStart) {
        groups.push({
          key: 'writing',
          label: `Writing (${TOEIC_WRITING_COUNT} bài)`,
          indices: rangeInclusive(wStart, total - 1),
        })
      }
    }
    return groups.length > 0
      ? groups
      : [{ key: 'all', label: 'Tất cả câu', indices: rangeInclusive(0, total - 1) }]
  }
  return [{ key: 'all', label: 'Tất cả câu', indices: rangeInclusive(0, total - 1) }]
}

/**
 * @param {object} [previewAssignment] — Khi có, component chạy ở chế độ XEM TRƯỚC
 *   cho giáo viên: không gọi API start/submit, không lưu localStorage; auto‑chấm trắc
 *   nghiệm cục bộ và hiển thị banner cảnh báo "không lưu kết quả".
 *   Cấu trúc giống `assignment` (có `questions` đã được map sẵn từ form).
 */
export default function TakeAssignment({ assignmentId, onBack, onComplete, previewAssignment }) {
  const isPreview = !!previewAssignment
  const [assignment, setAssignment] = useState(null)
  const [submission, setSubmission] = useState(null)
  const [questions, setQuestions] = useState([])
  const [answers, setAnswers] = useState({}) // { questionId: { answer_text, selected_option_index } }
  const [currentQ, setCurrentQ] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [timeLeft, setTimeLeft] = useState(null)
  const [error, setError] = useState(null)
  const { success, error: showError } = useContext(ToastContext)

  const assignmentType = assignment?.assignment_type
  const currentQuestionLive = questions[currentQ] ?? null

  const listeningMeta = useMemo(() => {
    if (!currentQuestionLive || questions.length === 0) return null
    const at = assignmentType
    if (
      at === 'toeic_listening' ||
      ((at === ASSIGNMENT_TYPE_TOEIC_LR || at === ASSIGNMENT_TYPE_TOEIC_FOUR_SKILLS) &&
        currentQ < TOEIC_LISTENING_COUNT)
    ) {
      return getToeicListeningMeta(currentQ)
    }
    return null
  }, [assignmentType, currentQuestionLive, questions.length, currentQ])

  const readingMeta = useMemo(() => {
    if (!currentQuestionLive) return null
    const at = assignmentType
    if (
      (at === ASSIGNMENT_TYPE_TOEIC_LR || at === ASSIGNMENT_TYPE_TOEIC_FOUR_SKILLS) &&
      currentQ >= TOEIC_LISTENING_COUNT &&
      currentQ < TOEIC_LR_TOTAL
    ) {
      return getToeicReadingMeta(currentQ - TOEIC_LISTENING_COUNT)
    }
    return null
  }, [assignmentType, currentQuestionLive, currentQ])

  const sharedListeningAudioGroup = useMemo(() => {
    if (!listeningMeta) return false
    return hasMultiQuestionAudioGroup(questions, currentQ)
  }, [listeningMeta, questions, currentQ])

  const groupAudioUrl = useMemo(() => {
    if (!listeningMeta || !sharedListeningAudioGroup) return null
    return resolveQuestionAudioUrl(questions, currentQ)
  }, [listeningMeta, questions, currentQ, sharedListeningAudioGroup])

  // Load assignment + start submission
  useEffect(() => {
    let cancelled = false
    const init = async () => {
      setLoading(true)
      setError(null)
      try {
        // 1. Lấy đề bài: ở chế độ xem trước, dùng dữ liệu truyền vào (không gọi API).
        let assignmentData
        if (isPreview) {
          assignmentData = previewAssignment
        } else {
          const aRes = await assignmentsService.getById(assignmentId)
          assignmentData = aRes.data?.data ?? aRes.data ?? aRes
        }
        if (cancelled) return

        setAssignment(assignmentData)
        const qs = assignmentData?.questions || assignmentData?.assignment_questions || []
        const sortedQs = [...qs].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
        setQuestions(sortedQs)

        if (sortedQs.length === 0) {
          setError('Bài tập này chưa có câu hỏi nào.')
          setLoading(false)
          return
        }

        if (assignmentData?.time_limit_minutes) {
          setTimeLeft(assignmentData.time_limit_minutes * 60)
        }

        if (isPreview) {
          // Chế độ xem trước: dùng submission ảo, bỏ qua localStorage để tránh dính state cũ.
          setSubmission({ id: `preview_${assignmentId || 'new'}`, started_at: new Date().toISOString() })
          return
        }

        const sRes = await submissionsService.start({ assignment_id: assignmentId })
        const subData = sRes.data?.data ?? sRes.data ?? sRes
        if (cancelled) return
        setSubmission(subData)

        const draftKey = `draft_answers_${subData.id}`
        try {
          const saved = localStorage.getItem(draftKey)
          if (saved) setAnswers(JSON.parse(saved))
        } catch {}

        if (assignmentData.time_limit_minutes) {
          const remaining = assignmentData.time_limit_minutes * 60 - (subData.elapsed_seconds ?? 0)
          setTimeLeft(Math.max(0, remaining))
        }
      } catch (err) {
        if (cancelled) return
        const msg = err.response?.data?.message || 'Không thể bắt đầu bài tập'
        if (err.response?.status === 409) {
          setError('Bạn đã nộp bài này rồi.')
        } else {
          setError(msg)
          showError(msg)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => { cancelled = true }
  }, [assignmentId, isPreview, previewAssignment])

  // Save answers to localStorage on change (bỏ qua trong chế độ xem trước)
  useEffect(() => {
    if (isPreview) return
    if (!submission?.id || Object.keys(answers).length === 0) return
    try {
      localStorage.setItem(`draft_answers_${submission.id}`, JSON.stringify(answers))
    } catch {}
  }, [answers, submission?.id, isPreview])

  // Scroll to top when switching questions
  const questionRef = useRef(null)
  useEffect(() => {
    questionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [currentQ])

  const updateAnswer = (questionId, field, value) => {
    setAnswers(prev => ({
      ...prev,
      [questionId]: { ...(prev[questionId] || {}), [field]: value },
    }))
  }

  const answeredCount = questions.filter((q) => isAnswered(q, answers[q.id])).length

  const questionPartGroups = useMemo(
    () => buildQuestionPartGroups(assignmentType, questions.length),
    [assignmentType, questions.length]
  )

  const handleSubmitRef = useRef(async () => {})

  const handleSubmit = useCallback(async () => {
    if (!submission) return

    setSubmitting(true)
    try {
      const answerPayload = questions.map(q => ({
        question_id: q.id,
        answer_text: answers[q.id]?.answer_text || null,
        selected_option_index: answers[q.id]?.selected_option_index ?? null,
      }))

      if (isPreview) {
        // Tự chấm trắc nghiệm cục bộ — không gọi API.
        let mcqTotal = 0
        let mcqCorrect = 0
        for (const q of questions) {
          if (q.question_type !== 'multiple_choice') continue
          mcqTotal += 1
          const opts = q.options || []
          const correctIdx = opts.findIndex((o) => o?.is_correct === true)
          const picked = answers[q.id]?.selected_option_index
          if (correctIdx >= 0 && picked === correctIdx) mcqCorrect += 1
        }
        const summary = mcqTotal > 0
          ? `Xem trước: TN đúng ${mcqCorrect}/${mcqTotal}. Tự luận chưa chấm.`
          : 'Đã hoàn tất xem trước (bài không có câu trắc nghiệm để tự chấm).'
        success(summary)
        onComplete?.({ id: null, preview: true, mcq_correct: mcqCorrect, mcq_total: mcqTotal })
        return
      }

      const result = await submissionsService.submit(submission.id, { answers: answerPayload })
      const resultData = result.data?.data ?? result.data ?? result
      try { localStorage.removeItem(`draft_answers_${submission.id}`) } catch {}
      success('🎉 Nộp bài thành công!')
      onComplete?.({ id: resultData.id || submission.id, ...resultData })
    } catch (err) {
      showError(err.response?.data?.message || 'Nộp bài thất bại')
    } finally {
      setSubmitting(false)
      setShowConfirm(false)
    }
  }, [submission, questions, answers, success, showError, onComplete, isPreview])

  useEffect(() => {
    handleSubmitRef.current = handleSubmit
  }, [handleSubmit])

  // Đếm ngược tổng — luôn gọi bản submit mới nhất khi hết giờ (tránh nộp thiếu đáp án do closure cũ)
  useEffect(() => {
    if (timeLeft === null || timeLeft <= 0) return
    // Tab ẩn hoặc máy khoá làm interval chạy thưa, nên trừ theo thời gian thật
    let last = Date.now()
    const interval = setInterval(() => {
      const passed = Math.round((Date.now() - last) / 1000)
      last += passed * 1000
      setTimeLeft((prev) => {
        if (prev <= passed) {
          clearInterval(interval)
          void handleSubmitRef.current?.()
          return 0
        }
        return prev - passed
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [timeLeft !== null])

  if (loading) return <LoadingSpinner message="Đang tải bài tập..." />

  if (error || questions.length === 0) {
    const Icon = error ? AlertTriangle : HelpCircle
    return (
      <div className="app-card mx-auto max-w-xl px-6 py-10 text-center">
        <Icon className="mx-auto h-12 w-12 text-amber-600" aria-hidden />
        <h2 className="mt-3 text-xl font-semibold">{error || 'Bài tập chưa có câu hỏi'}</h2>
        <ActionButton variant="outline" onClick={onBack} className="mt-5">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Quay lại
        </ActionButton>
      </div>
    )
  }

  const question = questions[currentQ]
  const answer = answers[question.id]
  const total = questions.length
  const isLast = currentQ === total - 1
  const isMcq = question.question_type === 'multiple_choice'
  const isImage = listeningMeta?.part === 1 || (!listeningMeta && readingMeta?.part === 7)
  const audioUrl = sharedListeningAudioGroup
    ? groupAudioUrl
    : listeningMeta && listeningMeta.part <= 2 && question.youtube_url?.trim()
  const part = listeningMeta
    ? TOEIC_PART_RANGES.find((r) => r.part === listeningMeta.part) || listeningMeta
    : readingMeta && (READING_PART_RANGES.find((r) => r.part === readingMeta.part) || readingMeta)
  const mediaTitle = `${assignment?.title || 'Bài tập'}, câu ${currentQ + 1}`
  const missing = total - answeredCount
  const openReview = () => setShowConfirm(true)

  const grid = (onPick) => (
    <QuestionGrid questions={questions} answers={answers} current={currentQ} groups={questionPartGroups} onPick={onPick} />
  )

  return (
    <ExamScreen>
      <ExamTopBar
        title={assignment?.title}
        onExit={onBack}
        current={currentQ + 1}
        answered={answeredCount}
        total={total}
        timeLeft={timeLeft}
      />

      <div className="mx-auto max-w-6xl px-4 pt-5 pb-28 sm:px-6 sm:pt-8 sm:pb-12">
        {isPreview && <PreviewNote />}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
          <main className="min-w-0">
            <section ref={questionRef} className="scroll-mt-24 rounded-3xl border border-primary-100 bg-white p-5 shadow-sm sm:p-8">
              <div className="flex items-center justify-between gap-3 text-sm font-semibold">
                <h2 className="rounded-full bg-primary-50 px-3 py-1 font-sans! text-sm text-primary-700!">Câu {currentQ + 1}</h2>
                <span className="text-gray-700">{question.points || 0} điểm</span>
              </div>

              {part && (
                <div className="mt-4 rounded-2xl bg-primary-50 px-4 py-3">
                  <p className="font-semibold text-primary-800">{part.label}</p>
                  {part.note && <p className="mt-0.5 text-sm text-gray-700">{part.note}</p>}
                </div>
              )}

              {audioUrl && (
                <div className="mt-4 rounded-2xl border border-primary-100 p-4">
                  <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <Headphones className="h-4 w-4 text-primary-600" aria-hidden />
                    {sharedListeningAudioGroup ? 'Nghe đoạn này' : 'Nghe câu này'}
                  </p>
                  {isDirectAudioUrl(audioUrl)
                    ? <audio key={audioUrl} controls className="w-full" preload="metadata" src={normalizeMediaUrl(audioUrl, 'audio')} />
                    : sharedListeningAudioGroup
                      ? <a href={audioUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-700 underline">Mở âm thanh</a>
                      : <YoutubeEmbed url={audioUrl} title={mediaTitle} />}
                </div>
              )}

              <div className="mt-4 text-lg leading-relaxed text-gray-900 sm:text-xl">
                {listeningMeta?.part === 2 ? (
                  <p className="text-base text-gray-700">Nghe rồi chọn A, B hoặc C. Phần này không hiện chữ, giống đề thi thật.</p>
                ) : question.question_text?.includes('<') ? (
                  <RichContentViewer content={question.question_text} />
                ) : (
                  <p className="font-semibold break-words whitespace-pre-wrap">{question.question_text || question.text || '(Câu hỏi)'}</p>
                )}
              </div>

              {question.file_url && (isImage ? (
                <img
                  src={normalizeMediaUrl(question.file_url, 'image')}
                  alt={`Hình của câu ${currentQ + 1}`}
                  className="mx-auto mt-4 max-h-96 w-full rounded-2xl bg-gray-50 object-contain"
                />
              ) : (
                <a
                  href={normalizeMediaUrl(question.file_url, 'file')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-11 max-w-full items-center gap-2 rounded-2xl bg-primary-50 px-4 py-2 text-sm font-semibold break-all text-primary-700 hover:bg-primary-100"
                >
                  <FileText className="h-4 w-4 shrink-0" aria-hidden />
                  Xem tệp đính kèm: {mediaFileNameFromUrl(question.file_url)}
                </a>
              ))}

              {question.youtube_url && !listeningMeta && (
                <YoutubeEmbed url={question.youtube_url} title={mediaTitle} className="mt-4" />
              )}

              <div className="mt-6">
                {isMcq ? (
                  <AnswerOptions
                    key={question.id}
                    questionId={question.id}
                    options={normalizeMcqOptions(question.options)}
                    selected={answer?.selected_option_index}
                    onSelect={(index) => updateAnswer(question.id, 'selected_option_index', index)}
                    hideText={listeningMeta?.part === 2}
                  />
                ) : (
                  <WrittenAnswer
                    question={question}
                    value={answer?.answer_text || ''}
                    onChange={(text) => updateAnswer(question.id, 'answer_text', text)}
                  />
                )}
              </div>
            </section>

            <button
              type="button"
              aria-pressed={!!answer?.flagged}
              onClick={() => updateAnswer(question.id, 'flagged', !answer?.flagged)}
              className={`mt-3 flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ${
                answer?.flagged ? 'bg-amber-100 text-amber-900' : 'text-gray-700 hover:bg-white'
              }`}
            >
              <Bookmark className={`h-4 w-4 ${answer?.flagged ? 'fill-current' : ''}`} aria-hidden />
              {answer?.flagged ? 'Đã đánh dấu xem lại' : 'Đánh dấu xem lại'}
            </button>

            <nav
              aria-label="Chuyển câu"
              className="z-10 flex items-center gap-2.5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:border-t max-lg:border-primary-100 max-lg:bg-white max-lg:px-4 max-lg:pt-3 max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:mt-4 lg:justify-between [&>*]:min-h-12"
            >
              <ActionButton variant="outline" onClick={() => setCurrentQ(currentQ - 1)} disabled={currentQ === 0} className="max-sm:w-12 max-sm:px-0">
                <ChevronLeft className="h-5 w-5" aria-hidden /> <span className="max-sm:sr-only">Câu trước</span>
              </ActionButton>
              <ActionButton variant="soft" onClick={openReview} aria-label={`Danh sách câu, đã trả lời ${answeredCount}/${total}`} className="lg:hidden">
                <LayoutGrid className="h-4 w-4" aria-hidden /> {answeredCount}/{total}
              </ActionButton>
              <ActionButton
                onClick={isLast ? openReview : () => setCurrentQ(currentQ + 1)}
                disabled={submitting}
                className="max-lg:flex-1 lg:px-8 lg:text-base"
              >
                {isLast
                  ? <><Send className="h-4 w-4" aria-hidden /> Nộp bài</>
                  : <>Câu tiếp theo <ChevronRight className="h-5 w-5" aria-hidden /></>}
              </ActionButton>
            </nav>
          </main>

          <aside className="sticky top-24 rounded-3xl border border-primary-100 bg-white p-5 shadow-sm max-lg:hidden">
            <h2 className="mb-3 text-lg font-semibold">Danh sách câu</h2>
            <div className="-m-2 max-h-[50vh] overflow-y-auto p-2">{grid(setCurrentQ)}</div>
            <ActionButton variant="soft" onClick={openReview} disabled={submitting} className="mt-5 w-full">Nộp bài</ActionButton>
            {!isPreview && <p className="mt-3 text-center text-sm text-gray-700">Câu trả lời được lưu trên máy này</p>}
          </aside>
        </div>
      </div>

      {showConfirm && (
        <ExamDialog
          title="Kiểm tra trước khi nộp"
          onClose={() => setShowConfirm(false)}
          busy={submitting}
          cancelLabel="Làm tiếp"
          confirmLabel={submitting ? 'Đang nộp…' : 'Nộp bài'}
          onConfirm={handleSubmit}
        >
          <p className="mb-4 text-center text-gray-700">Đã trả lời {answeredCount}/{total} câu. Bấm số câu để quay lại.</p>
          {grid((index) => { setCurrentQ(index); setShowConfirm(false) })}
          <p className={`mt-4 rounded-2xl px-4 py-3 text-center font-semibold ${missing ? 'bg-amber-50 text-amber-900' : 'bg-green-50 text-green-800'}`}>
            {missing ? `Còn ${missing} câu chưa trả lời` : 'Bạn đã trả lời hết các câu'}
          </p>
        </ExamDialog>
      )}
    </ExamScreen>
  )
}

function WrittenAnswer({ question, value, onChange }) {
  const meta = question.toeic_meta
  const speaking = question.question_type === 'toeic_speaking'
  const writing = question.question_type === 'toeic_writing'
  const words = value.trim() ? value.trim().split(/\s+/).length : 0

  return (
    <div>
      {meta && speaking && (
        <p className="mb-3 rounded-2xl bg-primary-50 px-4 py-3 text-sm text-gray-900">
          Chuẩn bị <strong>{meta.prep_seconds} giây</strong>, trả lời <strong>{meta.answer_seconds} giây</strong>.
          {meta.shared_stimulus && ' Câu này dùng chung tài liệu với các câu Speaking xung quanh.'}
        </p>
      )}
      {meta && writing && (
        <p className="mb-3 rounded-2xl bg-primary-50 px-4 py-3 text-sm text-gray-900">
          Nên làm trong <strong>{meta.time_minutes} phút</strong>.
          {meta.keywords?.length > 0 && <> Từ bắt buộc: <strong>{[].concat(meta.keywords).join(', ')}</strong></>}
        </p>
      )}
      <label className="block">
        <span className="mb-2 block text-sm font-semibold text-primary-700">
          {speaking ? 'Dán link bản ghi âm hoặc ghi chú câu trả lời' : 'Câu trả lời của bạn'}
        </span>
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={writing ? 12 : 8}
          className="w-full resize-y rounded-2xl border-2 border-primary-100 bg-white px-4 py-3 text-base leading-relaxed text-gray-900 focus:border-primary-600 focus:outline-none"
        />
      </label>
      <p className="mt-1 text-sm tabular-nums text-gray-700">{words} từ</p>
    </div>
  )
}
