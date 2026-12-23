import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Circle, Mic, Pause, Volume2 } from 'lucide-react'
import RichContentViewer from '../common/RichContentViewer'
import { buildLessonStudy, isStepComplete, scorePractice, scoreVocab } from '../../utils/lessonStudy'
import { resolveUploadUrl } from '../../utils/uploadUrl'
import { speakEnglish, stopSpeech } from '../../utils/speech'

const PRIMARY_BUTTON = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-40'
const OUTLINE_BUTTON = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-40'

/**
 * @param {(state: {completed: boolean, onResultStep: boolean, complete: () => Promise<boolean>}) => React.ReactNode} [footer]
 *   Khi có, nơi gọi tự đặt nút hoàn thành; complete() trả false nếu lưu lỗi.
 * @param {boolean} [autoStart] Mở bài vài giây thì ghi nhận "đang học".
 */
export default function LessonStudyPanel({
  lesson,
  progress,
  onSave,
  footer,
  autoStart = false,
}) {
  const study = useMemo(() => buildLessonStudy(lesson), [lesson])
  const [stepId, setStepId] = useState(progress?.current_step || 'learn')
  const [answers, setAnswers] = useState(() => progress?.answers || {})
  const [saveState, setSaveState] = useState('idle') // idle | saving | error
  const latest = useRef({ stepId, answers })
  const touched = useRef(false)
  const pending = useRef(null) // { timer, run }
  const saveQueue = useRef(Promise.resolve())
  const stepsRef = useRef(null)

  const flush = () => {
    if (!pending.current) return
    clearTimeout(pending.current.timer)
    const { run } = pending.current
    pending.current = null
    run()
  }

  useEffect(() => {
    touched.current = false
    return () => {
      flush()
      stopSpeech()
    }
  }, [lesson?.id])

  // Tiến độ có thể về sau khi panel đã hiện; chỉ nhận khi học viên chưa sửa gì.
  useEffect(() => {
    if (touched.current) return
    const own = progress?.lesson_id === lesson?.id ? progress : null
    latest.current = { stepId: own?.current_step || 'learn', answers: own?.answers || {} }
    setStepId(latest.current.stepId)
    setAnswers(latest.current.answers)
  }, [lesson?.id, progress])

  // Lưu lần lượt để lần lưu cũ về chậm không đè lần mới.
  const save = () => {
    if (!onSave) return Promise.resolve(true)
    touched.current = true
    const { stepId: currentStep, answers: currentAnswers } = latest.current
    const practice = scorePractice(study.questions, currentAnswers.practice)
    const payload = {
      current_step: currentStep,
      answers: currentAnswers,
      completed_steps: study.steps
        .filter((step) => step.id !== 'result' && isStepComplete(step.id, study, currentAnswers))
        .map((step) => step.id),
      practice_score: practice.total ? practice.correct : null,
      practice_total: practice.total || null,
      status: currentAnswers.completed || progress?.status === 'completed' ? 'completed' : 'in_progress',
    }
    setSaveState('saving')
    const result = saveQueue.current.then(() => onSave(payload)).then(
      () => { setSaveState('idle'); return true },
      () => { setSaveState('error'); return false }
    )
    saveQueue.current = result
    return result
  }

  const saveSoon = () => {
    touched.current = true
    clearTimeout(pending.current?.timer)
    pending.current = { run: save, timer: setTimeout(flush, 250) }
  }

  const applyAnswers = (patch) => {
    latest.current = { ...latest.current, answers: { ...latest.current.answers, ...patch } }
    setAnswers(latest.current.answers)
  }

  const updateAnswers = (patch) => {
    applyAnswers(patch)
    saveSoon()
  }

  const goTo = (id) => {
    stopSpeech()
    latest.current = { ...latest.current, stepId: id }
    setStepId(id)
    saveSoon()
    stepsRef.current?.scrollIntoView({ block: 'nearest' })
  }

  const complete = async () => {
    clearTimeout(pending.current?.timer)
    pending.current = null
    const before = latest.current.answers
    applyAnswers({ completed: true, learnDone: true })
    const saved = await save()
    if (!saved) {
      latest.current = { ...latest.current, answers: { ...latest.current.answers, completed: before.completed, learnDone: before.learnDone } }
      setAnswers(latest.current.answers)
    }
    return saved
  }

  const completed = Boolean(answers.completed) || progress?.status === 'completed'

  useEffect(() => {
    if (!autoStart || completed) return
    const timer = setTimeout(() => { if (!touched.current) save() }, 3000)
    return () => clearTimeout(timer)
  }, [autoStart, lesson?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const currentIndex = Math.max(0, study.steps.findIndex((step) => step.id === stepId))
  const current = study.steps[currentIndex] || study.steps[0]
  const goNext = () => goTo(study.steps[currentIndex + 1]?.id || 'result')
  const nextLabel = study.steps[currentIndex + 1]?.label
  const media = study.media

  return (
    <div className="space-y-5">
      <nav ref={stepsRef} aria-label="Các bước trong bài" className="scroll-mt-20">
        <ol className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
          {study.steps.map((step, idx) => {
            const active = step.id === current.id
            const done = isStepComplete(step.id, study, answers)
            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => goTo(step.id)}
                  aria-current={active ? 'step' : undefined}
                  title={`Kỹ năng: ${step.skill}`}
                  className={`flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border px-2 text-sm font-semibold transition-colors motion-reduce:transition-none sm:px-3 ${
                    active
                      ? 'border-primary-600 bg-primary-600 text-white'
                      : done
                        ? 'border-primary-200 bg-primary-50 text-primary-700'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-primary-300'
                  }`}
                >
                  {done && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />}
                  {idx + 1}. {step.label}
                  {done && <span className="sr-only">(đã xong)</span>}
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <div role="status" className="text-sm">
        {saveState === 'saving' && <span className="text-gray-500">Đang lưu tiến độ…</span>}
        {saveState === 'error' && (
          <span className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-2 text-amber-900">
            Chưa lưu được tiến độ. Đừng đóng trang vội nhé.
            <button type="button" onClick={save} className="min-h-11 font-semibold underline">Lưu lại</button>
          </span>
        )}
      </div>

      {current.id === 'learn' && (
        <section className="space-y-4">
          {study.unitMeta && (
            <div className="rounded-xl bg-primary-50 px-4 py-3 text-sm text-primary-800">
              <p className="font-semibold">{study.parsed?.kind} · {study.unitMeta.topic}</p>
              <p className="mt-0.5">Kỹ năng chính: {study.unitMeta.skill}. Làm lần lượt từng bước ở trên.</p>
            </div>
          )}
          <LessonMediaBlock
            media={media}
            title={lesson.title}
            sampleAudio={study.sampleAudio || media.sampleAudio}
            isListening={study.isListening}
            isPhoto={study.isPhoto}
          />
          {lesson.content && (
            <RichContentViewer content={lesson.content} className="max-w-[72ch] overflow-x-auto" />
          )}
          <button
            type="button"
            onClick={() => { updateAnswers({ learnDone: true }); goNext() }}
            className={completed ? OUTLINE_BUTTON : PRIMARY_BUTTON}
          >
            Đã học xong, sang bước {nextLabel}
          </button>
        </section>
      )}

      {current.id === 'vocab' && (
        <VocabStep
          vocab={study.vocab}
          values={answers.vocab || {}}
          image={media.images[0]?.url}
          onChange={(vocab) => updateAnswers({ vocab })}
          nextLabel={nextLabel}
          onFinish={goNext}
        />
      )}

      {current.id === 'practice' && (
        <PracticeStep
          questions={study.questions}
          values={answers.practice || {}}
          checked={Boolean(answers.practiceChecked)}
          isListening={study.isListening}
          onChange={(practice) => updateAnswers({ practice, practiceChecked: false })}
          onCheck={() => updateAnswers({ practiceChecked: true })}
          nextLabel={nextLabel}
          onFinish={goNext}
        />
      )}

      {current.id === 'speak' && (
        <SpeakStep
          prompt={study.speak}
          done={Boolean(answers.speakDone)}
          onDone={() => updateAnswers({ speakDone: true })}
          nextLabel={nextLabel}
          onFinish={goNext}
        />
      )}

      {current.id === 'write' && (
        <WriteStep
          prompt={study.write}
          value={answers.write || ''}
          onChange={(write) => updateAnswers({ write })}
          nextLabel={nextLabel}
          onFinish={goNext}
        />
      )}

      {current.id === 'result' && (
        <ResultStep
          study={study}
          answers={answers}
          completed={completed}
          onComplete={footer ? null : complete}
        />
      )}

      {footer?.({ completed, onResultStep: current.id === 'result', complete })}
    </div>
  )
}

function mediaSrc(url) {
  if (!url) return ''
  if (url.startsWith('/lesson-media/')) return url
  return resolveUploadUrl(url)
}

function AudioPlayButton({ text, label = 'Phát âm thanh', className = '' }) {
  const [playing, setPlaying] = useState(false)
  if (!text) return null

  const toggle = () => {
    if (playing) {
      stopSpeech()
      setPlaying(false)
      return
    }
    setPlaying(true)
    const ok = speakEnglish(text, {
      onend: () => setPlaying(false),
      onerror: () => setPlaying(false),
    })
    if (!ok) setPlaying(false)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
        playing ? 'bg-red-700 text-white' : 'bg-primary-600 text-white hover:bg-primary-700'
      } ${className}`}
    >
      {playing ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      {playing ? 'Dừng' : label}
    </button>
  )
}

function isHomemadeMedia(url) {
  return /\/lesson-media\/(scenes\/|unit-\d+)/i.test(String(url || ''))
}

function LessonMediaBlock({ media, title, sampleAudio, isListening, isPhoto }) {
  if (!media) return null
  const showImages = (media.images || []).filter((img) => !isHomemadeMedia(img.url))

  return (
    <div className="space-y-3">
      {isListening && sampleAudio && (
        <div className="rounded-xl bg-primary-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-primary-800">Audio bài nghe</p>
            <p className="text-sm text-primary-800 mt-0.5">Bấm phát để nghe giọng tiếng Anh của bài (loa máy phải bật).</p>
          </div>
          <AudioPlayButton text={sampleAudio} label="Nghe mẫu" />
        </div>
      )}
      {showImages.map((img) => (
        <figure key={img.url} className="rounded-2xl overflow-hidden border border-gray-200 bg-white">
          <img src={mediaSrc(img.url)} alt={img.caption || title} className="w-full max-h-[380px] object-contain bg-white" />
          {img.caption && <figcaption className="px-4 py-2 text-sm text-gray-700">{img.caption}</figcaption>}
        </figure>
      ))}
      {(media.youtubeId || media.videoFile || media.extraVideos?.length > 0) && (
        <div>
          <p className="text-sm font-semibold text-gray-700 mb-2">Video bài giảng</p>
          {media.youtubeId && (
            <div className="relative w-full rounded-xl overflow-hidden bg-black" style={{ aspectRatio: '16/9' }}>
              <iframe
                src={`https://www.youtube.com/embed/${media.youtubeId}`}
                title={title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="absolute inset-0 w-full h-full"
              />
            </div>
          )}
          {media.videoFile && (
            <video controls src={mediaSrc(media.videoFile)} className="w-full rounded-xl bg-black mt-2" />
          )}
          {(media.extraVideos || []).map((url, idx) => (
            <video
              key={url}
              controls
              src={mediaSrc(url)}
              className="w-full rounded-xl bg-black mt-2"
              aria-label={`Video bài giảng phần ${idx + 2}`}
            />
          ))}
        </div>
      )}
      {media.audioFile && (
        <audio controls src={mediaSrc(media.audioFile)} className="w-full" />
      )}
      <div className="flex flex-wrap gap-2">
        {media.driveUrl && (
          <a href={media.driveUrl} target="_blank" rel="noreferrer" className={OUTLINE_BUTTON}>
            Google Drive
          </a>
        )}
        {media.fileUrl && !media.videoFile && !media.audioFile && !media.images.some((img) => img.url === media.fileUrl) && (
          <a href={mediaSrc(media.fileUrl)} target="_blank" rel="noreferrer" className={OUTLINE_BUTTON}>
            Tệp đính kèm
          </a>
        )}
      </div>
    </div>
  )
}

function VocabStep({ vocab, values, image, onChange, onFinish, nextLabel }) {
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const item = vocab[index]
  const { correct, total } = scoreVocab(vocab, values)

  if (!item) return null

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">Lật thẻ, nghe phát âm — nói theo — rồi gõ lại từ tiếng Anh.</p>
      {image && (
        <img src={mediaSrc(image)} alt="" className="w-full max-h-40 object-contain rounded-xl border border-gray-200 bg-white" />
      )}
      <AudioPlayButton text={`${item.word}. ${item.example || item.meaning || ''}`} label="Nghe phát âm" />
      <button
        type="button"
        onClick={() => setFlipped((v) => !v)}
        className="w-full min-h-[160px] rounded-2xl border border-primary-200 bg-primary-50 px-6 py-8 text-center"
      >
        {!flipped ? (
          <>
            <p className="text-2xl font-bold text-gray-900">{item.word}</p>
            <p className="text-sm text-gray-500 mt-2">Bấm để xem nghĩa</p>
          </>
        ) : (
          <>
            <p className="text-lg font-semibold text-primary-800">{item.meaning}</p>
            <p className="text-sm text-gray-600 mt-2 italic">{item.example}</p>
          </>
        )}
      </button>
      <input
        value={values[item.word] || ''}
        onChange={(e) => onChange({ ...values, [item.word]: e.target.value })}
        placeholder="Gõ lại từ tiếng Anh"
        aria-label="Gõ lại từ tiếng Anh"
        autoCapitalize="none"
        autoComplete="off"
        className="min-h-11 w-full rounded-xl border border-gray-400 px-3 py-2 text-base"
      />
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <button type="button" disabled={index === 0} onClick={() => { setIndex((i) => i - 1); setFlipped(false) }} className={OUTLINE_BUTTON}>Từ trước</button>
        <span className="text-gray-500">{index + 1}/{vocab.length} · Đúng {correct}/{total}</span>
        {index < vocab.length - 1 ? (
          <button type="button" onClick={() => { setIndex((i) => i + 1); setFlipped(false) }} className={PRIMARY_BUTTON}>Từ tiếp</button>
        ) : (
          <button type="button" onClick={onFinish} className={PRIMARY_BUTTON}>Sang bước {nextLabel}</button>
        )}
      </div>
    </div>
  )
}

function PracticeStep({ questions, values, checked, isListening, onChange, onCheck, onFinish, nextLabel }) {
  const { correct, total } = scorePractice(questions, values)
  const answered = questions.every((_, idx) => values[idx] != null)
  const [showScript, setShowScript] = useState({})

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        {isListening
          ? 'Bài nghe: bấm Phát âm thanh, nghe rồi chọn đáp án. Có tranh thì xem tranh trước khi nghe.'
          : 'Luyện theo dạng bài của unit. Có hình thì nhìn hình rồi trả lời.'}
      </p>
      {questions.map((item, idx) => {
        const chosen = values[idx]
        const hasAudio = Boolean(item.audio)
        const revealed = checked || showScript[idx]
        return (
          <div key={idx} className="rounded-xl border border-gray-200 p-4 bg-white space-y-3">
            {item.image && !isHomemadeMedia(item.image) && (
              <img src={mediaSrc(item.image)} alt={`Câu ${idx + 1}`} className="w-full max-h-64 object-contain rounded-lg border border-gray-100 bg-slate-50" />
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-gray-900">{idx + 1}.</span>
              {hasAudio ? (
                <AudioPlayButton text={item.audio} label="Phát âm thanh" />
              ) : null}
              {hasAudio && !checked && (
                <button
                  type="button"
                  onClick={() => setShowScript((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                  className={OUTLINE_BUTTON}
                >
                  {revealed ? 'Ẩn lời thoại' : 'Hiện lời thoại'}
                </button>
              )}
            </div>
            {(!hasAudio || revealed) && (
              <p className="text-sm font-semibold text-gray-900">{item.prompt}</p>
            )}
            {hasAudio && !revealed && (
              <p className="text-sm text-primary-800">Nghe audio rồi chọn A–D. Bấm “Hiện lời thoại” nếu cần đọc lại.</p>
            )}
            <div className="space-y-2">
              {item.options.map((option, optIdx) => {
                const selected = Number(chosen) === optIdx
                const isCorrect = optIdx === item.answer
                let tone = 'border-gray-300 hover:border-primary-400'
                if (selected) tone = 'border-primary-600 bg-primary-50'
                if (checked && isCorrect) tone = 'border-emerald-600 bg-emerald-50'
                if (checked && selected && !isCorrect) tone = 'border-red-500 bg-red-50'
                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() => onChange({ ...values, [idx]: optIdx })}
                    aria-pressed={selected}
                    className={`min-h-11 w-full rounded-xl border px-3 py-2 text-left text-sm ${tone}`}
                  >
                    {String.fromCharCode(65 + optIdx)}. {option}
                    {checked && isCorrect && <strong className="ml-2 text-emerald-800">Đáp án đúng</strong>}
                    {checked && selected && !isCorrect && <strong className="ml-2 text-red-700">Bạn chọn</strong>}
                  </button>
                )
              })}
            </div>
            {checked && <p className="mt-2 text-sm text-gray-700">{item.explain}</p>}
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!answered} onClick={onCheck} className={checked ? OUTLINE_BUTTON : PRIMARY_BUTTON}>
          Chấm bài
        </button>
        {!answered && <p className="text-sm text-gray-700">Trả lời hết các câu để chấm bài.</p>}
        {checked && <p role="status" className="text-sm font-semibold text-gray-900">Đúng {correct}/{total} câu</p>}
        {checked && (
          <button type="button" onClick={onFinish} className={PRIMARY_BUTTON}>
            Sang bước {nextLabel}
          </button>
        )}
      </div>
    </div>
  )
}

function SpeakStep({ prompt, done, onDone, onFinish, nextLabel }) {
  const [recording, setRecording] = useState(false)
  const [url, setUrl] = useState('')
  const recorderRef = useRef(null)
  const chunksRef = useRef([])

  // Rời bước khi đang thu thì tắt micro.
  useEffect(() => () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [])

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onDone()
      return
    }
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      onDone()
      return
    }
    const recorder = new MediaRecorder(stream)
    chunksRef.current = []
    recorder.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data) }
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop())
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
      setUrl(URL.createObjectURL(blob))
      onDone()
    }
    recorderRef.current = recorder
    recorder.start()
    setRecording(true)
  }

  const stop = () => {
    recorderRef.current?.stop()
    setRecording(false)
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-primary-50 p-4 text-sm text-primary-800">
        <p className="font-semibold mb-1">Đề nói</p>
        <p>{prompt}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!recording ? (
          <button type="button" onClick={start} className={done ? OUTLINE_BUTTON : PRIMARY_BUTTON}>
            <Mic className="h-4 w-4" /> Thu âm
          </button>
        ) : (
          <button type="button" onClick={stop} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white">
            <Pause className="h-4 w-4" /> Dừng
          </button>
        )}
        <button type="button" onClick={onDone} className={OUTLINE_BUTTON}>
          Tôi đã nói xong (không thu)
        </button>
      </div>
      {url && (
        <audio controls src={url} className="w-full" />
      )}
      {done && (
        <button type="button" onClick={onFinish} className={PRIMARY_BUTTON}>
          Sang bước {nextLabel}
        </button>
      )}
    </div>
  )
}

function WriteStep({ prompt, value, onChange, onFinish, nextLabel }) {
  const ready = value.trim().length >= 12
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-primary-50 p-4 text-sm text-primary-800">
        <p className="font-semibold mb-1">Đề viết</p>
        <p>{prompt}</p>
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={7}
        aria-label="Bài viết của bạn"
        placeholder="Viết câu trả lời tại đây (tối thiểu vài câu)..."
        className="w-full rounded-xl border border-gray-400 px-3 py-2 text-base"
      />
      <div className="flex items-center justify-between text-sm text-gray-700">
        <span>{value.trim().length} ký tự</span>
        <button type="button" disabled={!ready} onClick={onFinish} className={PRIMARY_BUTTON}>
          Xem {nextLabel?.toLowerCase()}
        </button>
      </div>
    </div>
  )
}

function ResultStep({ study, answers, completed, onComplete }) {
  const vocab = scoreVocab(study.vocab, answers.vocab)
  const practice = scorePractice(study.questions, answers.practice)
  const items = [
    { label: 'Học lý thuyết', ok: Boolean(answers.learnDone) },
    study.vocab.length ? { label: `Từ vựng (${vocab.correct}/${vocab.total})`, ok: vocab.total > 0 && vocab.correct === vocab.total } : null,
    study.questions.length ? { label: `Luyện (${practice.correct}/${practice.total})`, ok: Boolean(answers.practiceChecked) } : null,
    { label: 'Nói', ok: Boolean(answers.speakDone) },
    { label: 'Viết', ok: String(answers.write || '').trim().length >= 12 },
  ].filter(Boolean)
  const doneCount = items.filter((item) => item.ok).length

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-primary-50 p-5">
        <p className="font-semibold text-primary-800">Bạn đã làm {doneCount}/{items.length} phần</p>
        <ul className="mt-3 space-y-2">
          {items.map((item) => (
            <li key={item.label} className="flex items-center gap-2 text-sm text-primary-800">
              {item.ok ? <CheckCircle2 className="h-4 w-4 text-primary-600" aria-label="Đã xong:" /> : <Circle className="h-4 w-4 text-gray-500" aria-label="Chưa xong:" />}
              {item.label}
            </li>
          ))}
        </ul>
      </div>
      {answers.write && (
        <div className="rounded-xl border border-gray-200 p-4 text-sm text-gray-700 whitespace-pre-wrap">{answers.write}</div>
      )}
      {completed ? (
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-primary-700">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Bạn đã hoàn thành bài học này
        </p>
      ) : onComplete && (
        <button type="button" onClick={onComplete} className={PRIMARY_BUTTON}>Đánh dấu hoàn thành bài</button>
      )}
    </div>
  )
}
