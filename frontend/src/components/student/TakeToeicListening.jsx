import { useState, useEffect, useContext, useMemo, useRef, useCallback } from 'react'
import {
  AlertTriangle, ArrowLeft, CheckCircle2, Headphones, Hourglass, PlayCircle, Volume2,
} from 'lucide-react'
import LoadingSpinner from '../common/LoadingSpinner'
import RichContentViewer from '../common/RichContentViewer'
import { ToastContext } from '../../context/ToastContext'
import submissionsService from '../../services/submissions.service'
import assignmentsService from '../../services/assignments.service'
import { unwrapApiPayload, normalizeMcqOptions } from '../../utils/assignmentHelpers'
import {
  getToeicListeningMeta,
  isDirectAudioUrl,
  TOEIC_PART_RANGES,
} from '../../utils/toeicListening'
import {
  resolveQuestionAudioUrl,
  isAudioGroupLeader,
  hasMultiQuestionAudioGroup,
} from '../../utils/toeicAudioGroups'
import { normalizeMediaUrl } from '../../utils/googleDrive'
import { ActionButton } from './LearningUi'
import { AnswerOptions, ExamDialog, ExamScreen, ExamTopBar, PreviewNote, QuestionGrid } from './ExamUi'
import { isAnswered } from './learning'

/** Sau khi bấm "Bắt đầu thi": đếm ngược chuẩn bị trước khi vào audio câu 1 */
const LISTENING_PREP_SECONDS = 10

/** Khoảng nghỉ cố định giữa hai câu (sau khi audio kết thúc) — dùng cho mọi Part */
const LISTENING_GAP_SECONDS = 5

/** Phase trong chế độ thi mô phỏng */
const PHASE = {
  IDLE: 'idle',                 // chưa bắt đầu (chờ HS bấm "Bắt đầu thi")
  AUDIO: 'audio',               // audio đang phát (chờ onEnded)
  ANSWER: 'answer',             // hết audio — nghỉ 5s để chọn đáp án
  FINISHED: 'finished',         // đã hết câu cuối, đang nộp
}

/**
 * @param {object} [previewAssignment] — Khi có, component chạy ở chế độ XEM TRƯỚC
 *   cho giáo viên (không gọi API start/submit, không lưu localStorage).
 */
export default function TakeToeicListening({ assignmentId, onBack, onComplete, previewAssignment }) {
  const isPreview = !!previewAssignment
  const [assignment, setAssignment] = useState(null)
  const [submission, setSubmission] = useState(null)
  const [questions, setQuestions] = useState([])
  const [answers, setAnswers] = useState({})
  const [currentQ, setCurrentQ] = useState(0)
  const [loading, setLoading] = useState(true)
  const [showExit, setShowExit] = useState(false)
  const [submitFailed, setSubmitFailed] = useState(false)
  const [timeLeft, setTimeLeft] = useState(null)
  const [error, setError] = useState(null)
  const { success, error: showError } = useContext(ToastContext)

  // === Exam-mode state ===
  const [phase, setPhase] = useState(PHASE.IDLE)
  const [phaseLeft, setPhaseLeft] = useState(0)   // giây còn lại của phase hiện tại
  const [examStarted, setExamStarted] = useState(false)
  /** Chế độ thi: sau "Bắt đầu thi" đếm ngược LISTENING_PREP_SECONDS giây; null = không trong giai đoạn chờ */
  const [listeningPrepRemaining, setListeningPrepRemaining] = useState(null)
  const audioRef = useRef(null)
  const autoNextScheduledRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    const init = async () => {
      setLoading(true)
      setError(null)
      try {
        let assignmentData
        if (isPreview) {
          assignmentData = previewAssignment
        } else {
          const aRes = await assignmentsService.getById(assignmentId)
          assignmentData = unwrapApiPayload(aRes)
        }
        if (cancelled) return

        if (!isPreview && !assignmentData?.id) {
          setError('Không tải được nội dung bài tập. Hãy đăng nhập lại hoặc tải lại trang.')
          return
        }

        setAssignment(assignmentData)
        const qs = assignmentData?.questions || assignmentData?.assignment_questions || []
        const sortedQs = [...qs].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
        setQuestions(sortedQs)

        if (sortedQs.length === 0) {
          setError('Bài thi chưa có câu hỏi nào.')
          setLoading(false)
          return
        }

        if (assignmentData?.time_limit_minutes) {
          setTimeLeft(assignmentData.time_limit_minutes * 60)
        }

        if (isPreview) {
          setSubmission({ id: `preview_${assignmentId || 'new'}`, started_at: new Date().toISOString() })
          return
        }

        const sRes = await submissionsService.start({ assignment_id: assignmentId })
        const subData = unwrapApiPayload(sRes)
        if (cancelled) return
        if (!subData?.id) {
          setError('Không thể bắt đầu bài làm. Thử lại sau.')
          return
        }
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
        const msg = err.response?.data?.message || 'Không thể bắt đầu bài thi'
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

  useEffect(() => {
    if (isPreview) return
    if (!submission?.id || Object.keys(answers).length === 0) return
    try {
      localStorage.setItem(`draft_answers_${submission.id}`, JSON.stringify(answers))
    } catch {}
  }, [answers, submission?.id, isPreview])

  const questionRef = useRef(null)
  useEffect(() => {
    questionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [currentQ])

  const handleSubmit = useCallback(async () => {
    if (!submission) return
    setSubmitFailed(false)

    try {
      const answerPayload = questions.map(q => ({
        question_id: q.id,
        answer_text: answers[q.id]?.answer_text || null,
        selected_option_index: answers[q.id]?.selected_option_index ?? null,
      }))

      if (isPreview) {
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
          ? `Xem trước: TN đúng ${mcqCorrect}/${mcqTotal}.`
          : 'Đã hoàn tất xem trước.'
        success(summary)
        onComplete?.({ id: null, preview: true, mcq_correct: mcqCorrect, mcq_total: mcqTotal })
        return
      }

      const result = await submissionsService.submit(submission.id, { answers: answerPayload })
      const resultData = result.data?.data ?? result.data ?? result
      try { localStorage.removeItem(`draft_answers_${submission.id}`) } catch {}
      success('Đã nộp bài thành công!')
      onComplete?.({ id: resultData.id || submission.id, ...resultData })
    } catch (err) {
      showError(err.response?.data?.message || 'Nộp bài thất bại')
      setSubmitFailed(true)
    }
  }, [submission, questions, answers, success, showError, onComplete, isPreview])

  const handleSubmitRef = useRef(async () => {})

  useEffect(() => {
    handleSubmitRef.current = handleSubmit
  }, [handleSubmit])

  // === Đếm ngược chuẩn bị 10s (chỉ chế độ thi mô phỏng) ===
  useEffect(() => {
    if (listeningPrepRemaining === null || listeningPrepRemaining <= 0) return
    const t = setInterval(() => {
      setListeningPrepRemaining((c) => {
        if (c === null || c <= 1) return null
        return c - 1
      })
    }, 1000)
    return () => clearInterval(t)
  }, [listeningPrepRemaining])

  // === Đồng hồ tổng cho cả bài (giới hạn phút) — tạm dừng trong lúc đếm ngược chuẩn bị ===
  useEffect(() => {
    if (timeLeft === null || timeLeft <= 0) return
    // Tạm dừng đồng hồ tổng trong 10s chuẩn bị (không phụ thuộc cột listening_exam_mode trong DB)
    if (listeningPrepRemaining !== null && listeningPrepRemaining > 0) return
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
  }, [timeLeft !== null, listeningPrepRemaining])

  const updateAnswer = (questionId, field, value) => {
    setAnswers(prev => ({
      ...prev,
      [questionId]: { ...(prev[questionId] || {}), [field]: value },
    }))
  }

  const answeredCount = questions.filter((q) => isAnswered(q, answers[q.id])).length

  const currentQuestion = questions[currentQ]
  const meta = useMemo(() => getToeicListeningMeta(currentQ), [currentQ])

  const sharedAudioGroup = hasMultiQuestionAudioGroup(questions, currentQ)

  const groupAudioUrl = useMemo(() => {
    if (!sharedAudioGroup) return null
    return resolveQuestionAudioUrl(questions, currentQ)
  }, [questions, currentQ, sharedAudioGroup])

  const singleAudioUrl = useMemo(() => {
    if (sharedAudioGroup) return null
    return currentQuestion?.youtube_url?.trim() || null
  }, [sharedAudioGroup, currentQuestion?.youtube_url])

  // Chuyển link Google Drive sang URL có thể dùng trực tiếp ở thẻ <audio>/<img>
  const groupAudioPlay = useMemo(() => normalizeMediaUrl(groupAudioUrl, 'audio'), [groupAudioUrl])
  const singleAudioPlay = useMemo(() => normalizeMediaUrl(singleAudioUrl, 'audio'), [singleAudioUrl])
  const part1ImagePlay = useMemo(
    () => normalizeMediaUrl(currentQuestion?.file_url || '', 'image'),
    [currentQuestion?.file_url]
  )

  // Luồng: 10s chuẩn bị → tự phát audio câu 1 → hết audio nghỉ 5s → câu kế tiếp → … → câu cuối → nộp.

  // === beforeunload: cảnh báo khi đang trong chế độ exam (bỏ qua khi xem trước) ===
  useEffect(() => {
    if (!examStarted || isPreview) return
    const handler = (e) => {
      e.preventDefault()
      e.returnValue = ''
      return ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [examStarted, isPreview])

  // === Phase machine: chạy khi exam mode + đã start, mỗi khi currentQ thay đổi ===
  useEffect(() => {
    if (!examStarted || questions.length === 0) return
    if (phase === PHASE.FINISHED) return
    // Chưa hết 10s chuẩn bị → chưa vào audio
    if (listeningPrepRemaining !== null && listeningPrepRemaining > 0) return

    autoNextScheduledRef.current = false

    // Câu 2+ trong nhóm audio chung: đoạn đã phát ở câu đầu → nghỉ 5s rồi chuyển câu
    if (sharedAudioGroup && !isAudioGroupLeader(questions, currentQ)) {
      setPhase(PHASE.ANSWER)
      setPhaseLeft(LISTENING_GAP_SECONDS)
      return
    }

    // Câu thường: chờ audio tự phát rồi nghỉ 5s
    setPhase(PHASE.AUDIO)
    setPhaseLeft(0)
  }, [currentQ, examStarted, questions, sharedAudioGroup, questions.length, listeningPrepRemaining])

  // === Đồng hồ phase ANSWER (nghỉ 5s) ===
  useEffect(() => {
    if (!examStarted) return
    if (phase !== PHASE.ANSWER) return
    if (phaseLeft <= 0) return
    const t = setInterval(() => {
      setPhaseLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(t)
  }, [phase, phaseLeft > 0, examStarted])

  // === Hết phase ANSWER → tự chuyển câu kế tiếp (hoặc nộp bài nếu là câu cuối) ===
  useEffect(() => {
    if (!examStarted) return
    if (phase !== PHASE.ANSWER) return
    if (phaseLeft !== 0) return
    if (autoNextScheduledRef.current) return
    autoNextScheduledRef.current = true

    if (currentQ < questions.length - 1) {
      setCurrentQ((q) => q + 1)
    } else {
      setPhase(PHASE.FINISHED)
      void handleSubmitRef.current?.()
    }
  }, [phase, phaseLeft, currentQ, questions.length, examStarted])

  // === Audio onEnded handler — luôn nghỉ 5s ===
  const handleAudioEnded = useCallback(() => {
    if (!examStarted) return
    setPhase(PHASE.ANSWER)
    setPhaseLeft(LISTENING_GAP_SECONDS)
  }, [examStarted])

  // === Bắt buộc đăng ký user gesture qua nút "Bắt đầu thi" để autoplay không bị block ===
  const handleStartExam = useCallback(() => {
    setExamStarted(true)
    setListeningPrepRemaining(LISTENING_PREP_SECONDS)
  }, [])

  // === Khi không có audio cho câu hiện tại trong exam mode → bỏ qua sang ANSWER ngay
  // (tránh kẹt mãi ở phase AUDIO nếu giáo viên chưa upload audio cho câu đó)
  useEffect(() => {
    if (!examStarted) return
    if (phase !== PHASE.AUDIO) return
    let url = null
    if (sharedAudioGroup) {
      if (isAudioGroupLeader(questions, currentQ)) url = groupAudioUrl
    } else if (meta.part === 1 || meta.part === 2) {
      url = singleAudioUrl
    }
    if (!url || !isDirectAudioUrl(url)) {
      // Không có audio playable → nghỉ 5s rồi sang câu kế
      setPhase(PHASE.ANSWER)
      setPhaseLeft(LISTENING_GAP_SECONDS)
    }
  }, [phase, examStarted, meta.part, sharedAudioGroup, questions, currentQ, singleAudioUrl, groupAudioUrl])

  if (loading) return <LoadingSpinner message="Đang tải nội dung bài thi..." />

  if (error || questions.length === 0) {
    const Icon = error ? AlertTriangle : Headphones
    return (
      <div className="app-card mx-auto max-w-xl px-6 py-10 text-center">
        <Icon className="mx-auto h-12 w-12 text-amber-600" aria-hidden />
        <h2 className="mt-3 text-xl font-semibold">{error || 'Bài thi chưa có câu hỏi'}</h2>
        <ActionButton variant="outline" onClick={onBack} className="mt-5">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Quay lại
        </ActionButton>
      </div>
    )
  }

  // Phải có một cú bấm của học sinh thì trình duyệt mới cho tự phát âm thanh.
  if (!examStarted) {
    return (
      <section className="app-card mx-auto max-w-2xl p-6 sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-100 text-primary-700">
          <Headphones className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-semibold">{assignment?.title}</h1>
        <p className="mt-1 text-gray-700">Thi nghe TOEIC, {questions.length} câu. Đeo tai nghe và thử âm lượng trước nhé.</p>
        {assignment?.description?.trim() && (
          <div className="mt-4 rounded-2xl bg-primary-50 p-4"><RichContentViewer content={assignment.description} /></div>
        )}
        <h2 className="mt-6 text-lg font-semibold">Bài thi chạy như thật</h2>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-gray-700 marker:text-primary-600">
          <li>Có <strong>{LISTENING_PREP_SECONDS} giây</strong> chuẩn bị, rồi câu 1 tự phát.</li>
          <li>Mỗi câu chỉ nghe một lần, không tua lại được.</li>
          <li>Chọn đáp án ngay khi đang nghe. Nghe xong còn <strong>{LISTENING_GAP_SECONDS} giây</strong> rồi tự sang câu sau.</li>
          <li>Không quay lại câu trước được. Hết câu cuối, bài tự nộp.</li>
          <li>Thoát giữa chừng thì phải nghe lại từ câu 1.</li>
        </ul>
        <div className="mt-6 flex gap-3 [&>*]:min-h-12 [&>*]:text-base">
          <ActionButton variant="outline" onClick={onBack}>Để sau</ActionButton>
          <ActionButton onClick={handleStartExam} className="flex-1 sm:flex-none sm:px-8">
            <PlayCircle className="h-5 w-5" aria-hidden /> Bắt đầu thi
          </ActionButton>
        </div>
      </section>
    )
  }

  const exitDialog = showExit && (
    <ExamDialog
      title="Thoát bài thi?"
      onClose={() => setShowExit(false)}
      cancelLabel="Thi tiếp"
      confirmLabel="Thoát"
      onConfirm={onBack}
    >
      <p className="text-center text-gray-700">Bài chưa được nộp. Lần sau vào lại, bạn phải nghe từ câu 1. Âm thanh vẫn đang chạy.</p>
    </ExamDialog>
  )

  const topBar = (
    <ExamTopBar
      title={assignment?.title}
      onExit={isPreview ? onBack : () => setShowExit(true)}
      current={currentQ + 1}
      answered={answeredCount}
      total={questions.length}
      timeLeft={timeLeft}
    />
  )

  if (listeningPrepRemaining > 0) {
    return (
      <ExamScreen>
        {topBar}
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <p className="text-lg font-semibold text-primary-700">Chuẩn bị nghe câu 1</p>
          <p role="timer" className="my-4 font-display text-8xl font-bold text-primary-600 tabular-nums">{listeningPrepRemaining}</p>
          <p className="text-gray-700">Kiểm tra tai nghe và tập trung nhé.</p>
        </div>
        {exitDialog}
      </ExamScreen>
    )
  }

  const qText = currentQuestion?.question_text || currentQuestion?.text || ''
  const part = TOEIC_PART_RANGES.find((r) => r.part === meta.part) || meta
  const isGroupLeader = sharedAudioGroup && isAudioGroupLeader(questions, currentQ)
  const audioUrl = sharedAudioGroup ? isGroupLeader && groupAudioUrl : meta.part <= 2 && singleAudioUrl
  const audioSrc = sharedAudioGroup ? groupAudioPlay : singleAudioPlay

  return (
    <ExamScreen>
      {topBar}
      <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
        {isPreview && <PreviewNote />}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
          <main className="min-w-0">
            {submitFailed ? (
              <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
                <p className="font-semibold">Chưa nộp được. Câu trả lời vẫn còn trên máy này.</p>
                <ActionButton onClick={handleSubmit}>Nộp lại</ActionButton>
              </div>
            ) : <PhaseBanner phase={phase} phaseLeft={phaseLeft} />}
            <section ref={questionRef} className="scroll-mt-40 rounded-3xl border border-primary-100 bg-white p-5 shadow-sm sm:p-8">
              <h2 className="w-fit rounded-full bg-primary-50 px-3 py-1 font-sans! text-sm font-semibold text-primary-700!">Câu {currentQ + 1}</h2>
              <div className="mt-4 rounded-2xl bg-primary-50 px-4 py-3">
                <p className="font-semibold text-primary-800">{part.label}</p>
                {part.note && <p className="mt-0.5 text-sm text-gray-700">{part.note}</p>}
              </div>

              {/* Không có controls: đề nghe không cho tua */}
              {audioUrl && isDirectAudioUrl(audioUrl) && (
                <audio
                  ref={audioRef}
                  key={`${audioSrc}_${currentQ}`}
                  src={audioSrc}
                  autoPlay
                  onEnded={handleAudioEnded}
                  onCanPlay={() => { audioRef.current?.play().catch(() => {}) }}
                />
              )}
              {sharedAudioGroup && !isGroupLeader && (
                <p className="mt-4 flex items-center gap-2 text-sm text-gray-700">
                  <Volume2 className="h-4 w-4 text-primary-600" aria-hidden /> Câu này dùng đoạn vừa nghe.
                </p>
              )}

              {meta.part === 1 && currentQuestion.file_url && (
                <img
                  src={part1ImagePlay}
                  alt={`Hình của câu ${currentQ + 1}`}
                  className="mx-auto mt-4 max-h-96 w-full rounded-2xl bg-gray-50 object-contain"
                />
              )}

              {qText && (
                <div className="mt-4 text-lg leading-relaxed text-gray-900 sm:text-xl">
                  {qText.includes('<')
                    ? <RichContentViewer content={qText} />
                    : <p className="font-semibold break-words whitespace-pre-wrap">{qText}</p>}
                </div>
              )}

              <div className="mt-6">
                <AnswerOptions
                  key={currentQuestion.id}
                  questionId={currentQuestion.id}
                  options={normalizeMcqOptions(currentQuestion.options)}
                  selected={answers[currentQuestion.id]?.selected_option_index}
                  onSelect={(index) => updateAnswer(currentQuestion.id, 'selected_option_index', index)}
                  disabled={phase === PHASE.IDLE || phase === PHASE.FINISHED}
                />
              </div>
            </section>
          </main>

          <aside className="sticky top-24 rounded-3xl border border-primary-100 bg-white p-5 shadow-sm max-lg:hidden">
            <h2 className="mb-3 text-lg font-semibold">Danh sách câu</h2>
            <div className="-m-2 max-h-[60vh] overflow-y-auto p-2">
              <QuestionGrid
                questions={questions}
                answers={answers}
                current={currentQ}
                groups={[{ key: 'all', indices: questions.map((_, index) => index) }]}
              />
            </div>
          </aside>
        </div>
      </div>
      {exitDialog}
    </ExamScreen>
  )
}

function PhaseBanner({ phase, phaseLeft }) {
  if (phase === PHASE.IDLE) return null
  const [Icon, text, tone] = {
    [PHASE.AUDIO]: [Volume2, 'Đang phát. Chọn đáp án ngay khi nghe được.', 'bg-primary-600 text-white'],
    [PHASE.ANSWER]: [Hourglass, `Chốt đáp án: còn ${phaseLeft} giây`, 'bg-amber-400 text-primary-900'],
    [PHASE.FINISHED]: [CheckCircle2, 'Đã hết bài, đang nộp…', 'bg-green-700 text-white'],
  }[phase]
  return (
    <p className={`sticky top-[4.75rem] z-10 mb-4 flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-center font-semibold tabular-nums shadow-sm ${tone}`}>
      <Icon className="h-5 w-5 shrink-0" aria-hidden /> {text}
    </p>
  )
}
