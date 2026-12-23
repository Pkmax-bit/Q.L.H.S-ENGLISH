import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import {
  ArrowRight, Check, CheckCircle2, Circle, FileText, Mic, Play, RefreshCw, Square, Volume2, X, XCircle,
} from 'lucide-react'
import { ActionBar, ActionButton, buttonClass } from '../student/LearningUi'
import RichContentViewer from '../common/RichContentViewer'
import { buildLessonStudy, isStepComplete, scorePractice, scoreVocab } from '../../utils/lessonStudy'
import { resolveUploadUrl } from '../../utils/uploadUrl'
import { speakEnglish, stopSpeech } from '../../utils/speech'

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
    // Điện thoại: đưa thanh bước lên đầu, nếu không nội dung bước mới bị nút dính đáy che.
    stepsRef.current?.scrollIntoView({ block: window.innerWidth < 640 ? 'start' : 'nearest' })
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
    <div data-docked={Boolean(footer)} className="group/panel space-y-4 max-sm:data-[docked=true]:pb-32 sm:space-y-5">
      <header className="app-card p-4 sm:p-6">
        <div className="flex min-h-6 flex-wrap items-center justify-between gap-2 text-sm">
          <span className="rounded-full bg-primary-50 px-3 py-0.5 font-semibold text-primary-700">
            Bước {currentIndex + 1}/{study.steps.length}
          </span>
          <span role="status" className="text-gray-500">{saveState === 'saving' && 'Đang lưu tiến độ…'}</span>
        </div>
        <h2 tabIndex={-1} className="mt-2 text-2xl font-semibold leading-snug break-words outline-none sm:text-3xl">
          {lesson.title}
        </h2>
        <StepNav
          ref={stepsRef}
          steps={study.steps}
          currentId={current.id}
          isDone={(id) => isStepComplete(id, study, answers)}
          onSelect={goTo}
        />
      </header>

      {saveState === 'error' && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Chưa lưu được tiến độ. Đừng đóng trang vội nhé.
          <ActionButton variant="outline" onClick={save}>Lưu lại</ActionButton>
        </div>
      )}

      {current.id === 'learn' && (
        <section aria-label="Học" className="space-y-4 sm:space-y-5">
          {study.unitMeta && (
            <div className="app-card px-5 py-4 text-sm text-gray-700">
              <p className="font-semibold text-primary-700">{study.parsed?.kind} · {study.unitMeta.topic}</p>
              <p className="mt-0.5">Kỹ năng chính: {study.unitMeta.skill}. Làm lần lượt từng bước ở trên.</p>
            </div>
          )}
          <LessonMediaBlock
            media={media}
            title={lesson.title}
            sampleAudio={study.sampleAudio || media.sampleAudio}
            isListening={study.isListening}
          />
          {lesson.content && (
            <div className="app-card p-5 sm:p-7">
              <RichContentViewer content={lesson.content} className={CONTENT_STYLE} />
            </div>
          )}
          <ActionBar>
            <ActionButton onClick={() => { updateAnswers({ learnDone: true }); goNext() }}>
              Đã học xong, sang bước {nextLabel} <ArrowRight className="h-5 w-5 shrink-0" aria-hidden />
            </ActionButton>
          </ActionBar>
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

// Style gốc của RichContentViewer nằm ngoài layer nên phải dùng `!` để đè.
const CONTENT_STYLE = [
  'max-w-[70ch] overflow-x-auto text-base! leading-relaxed!',
  '[&_ul]:list-disc [&_ol]:list-decimal [&_a]:text-primary-700!',
  '[&_blockquote]:rounded-2xl! [&_blockquote]:border-0! [&_blockquote]:bg-primary-50! [&_blockquote]:text-primary-800!',
].join(' ')

function StepNav({ ref, steps, currentId, isDone, onSelect }) {
  return (
    <nav ref={ref} aria-label="Các bước trong bài" className="mt-4 scroll-mt-20 sm:mt-5">
      <ol className="flex justify-between sm:flex-wrap sm:justify-start sm:gap-1.5">
        {steps.map((step, idx) => {
          const active = step.id === currentId
          const done = isDone(step.id)
          return (
            <li key={step.id} className="relative min-w-0 flex-1 sm:flex-none">
              {idx > 0 && (
                <span aria-hidden className="absolute top-4 right-1/2 left-[-50%] mx-5 h-0.5 bg-primary-100 sm:hidden" />
              )}
              <button
                type="button"
                onClick={() => onSelect(step.id)}
                aria-current={active ? 'step' : undefined}
                title={`Kỹ năng: ${step.skill}`}
                className={clsx(
                  'flex min-h-11 w-full flex-col items-center gap-1 text-xs font-semibold transition-colors motion-reduce:transition-none sm:flex-row sm:whitespace-nowrap sm:gap-1.5 sm:rounded-full sm:py-1.5 sm:pr-3 sm:pl-1 sm:text-sm',
                  active && 'text-primary-700 sm:bg-primary-600 sm:text-white',
                  !active && done && 'text-emerald-800 sm:bg-emerald-50 sm:hover:bg-emerald-100',
                  !active && !done && 'text-gray-600 sm:bg-slate-100 sm:hover:bg-primary-50'
                )}
              >
                <span
                  className={clsx(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full tabular-nums',
                    active && 'bg-primary-600 text-white ring-4 ring-primary-100 sm:bg-primary-800 sm:ring-0',
                    !active && done && 'bg-emerald-700 text-white',
                    !active && !done && 'bg-slate-200 text-gray-600 sm:bg-[#fff]'
                  )}
                >
                  {done ? <Check className="h-4 w-4" aria-hidden /> : idx + 1}
                </span>
                {step.label}
                {done && <span className="sr-only">(đã xong)</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

function mediaSrc(url) {
  if (!url) return ''
  if (url.startsWith('/lesson-media/')) return url
  return resolveUploadUrl(url)
}

function useSpeech(text) {
  const [playing, setPlaying] = useState(false)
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
  return { playing, toggle }
}

function AudioPlayButton({ text, label = 'Phát âm thanh' }) {
  const { playing, toggle } = useSpeech(text)
  if (!text) return null
  return (
    <ActionButton variant="soft" onClick={toggle}>
      {playing ? <Square className="h-4 w-4 fill-current" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}
      {playing ? 'Dừng' : label}
    </ActionButton>
  )
}

function SampleAudioCard({ text }) {
  const { playing, toggle } = useSpeech(text)
  return (
    <div className="app-card flex items-center gap-4 p-4 sm:p-5">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Dừng nghe mẫu' : 'Nghe mẫu'}
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-600 text-white transition-colors hover:bg-primary-700 motion-reduce:transition-none"
      >
        {playing ? <Square className="h-5 w-5 fill-current" aria-hidden /> : <Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden />}
      </button>
      <div className="min-w-0">
        <h3 className="text-lg font-semibold text-primary-700!">Nghe mẫu</h3>
        <p className="text-sm text-gray-700">
          {playing ? 'Đang đọc, bạn nghe và nói theo nhé.' : 'Bấm để nghe giọng tiếng Anh của bài. Nhớ bật loa.'}
        </p>
      </div>
    </div>
  )
}

function isHomemadeMedia(url) {
  return /\/lesson-media\/(scenes\/|unit-\d+)/i.test(String(url || ''))
}

function LessonMediaBlock({ media, title, sampleAudio, isListening }) {
  if (!media) return null
  const showImages = (media.images || []).filter((img) => !isHomemadeMedia(img.url))
  const extraVideos = media.extraVideos || []
  const hasVideo = media.youtubeId || media.videoFile || extraVideos.length > 0
  const showFile = media.fileUrl && !media.videoFile && !media.audioFile
    && !media.images.some((img) => img.url === media.fileUrl)

  return (
    <>
      {hasVideo && (
        <div className="app-card space-y-3 p-3 sm:p-5">
          <h3 className="px-1 text-lg font-semibold text-primary-700!">Video bài giảng</h3>
          {media.youtubeId && (
            <div className="aspect-video overflow-hidden rounded-2xl bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${media.youtubeId}`}
                title={title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full"
              />
            </div>
          )}
          {media.videoFile && <video controls src={mediaSrc(media.videoFile)} className="w-full rounded-2xl bg-black" />}
          {extraVideos.map((url, idx) => (
            <video
              key={url}
              controls
              src={mediaSrc(url)}
              className="w-full rounded-2xl bg-black"
              aria-label={`Video bài giảng phần ${idx + 2}`}
            />
          ))}
        </div>
      )}
      {showImages.map((img) => (
        <figure key={img.url} className="app-card overflow-hidden">
          <img src={mediaSrc(img.url)} alt={img.caption || title} className="max-h-[380px] w-full object-contain" />
          {img.caption && <figcaption className="px-5 py-3 text-sm text-gray-700">{img.caption}</figcaption>}
        </figure>
      ))}
      {isListening && sampleAudio && <SampleAudioCard text={sampleAudio} />}
      {media.audioFile && (
        <div className="app-card p-4"><audio controls src={mediaSrc(media.audioFile)} className="w-full" /></div>
      )}
      {(media.driveUrl || showFile) && (
        <div className="flex flex-wrap gap-2">
          {media.driveUrl && (
            <a href={media.driveUrl} target="_blank" rel="noreferrer" className={buttonClass('outline')}>Mở trên Google Drive</a>
          )}
          {showFile && (
            <a href={mediaSrc(media.fileUrl)} target="_blank" rel="noreferrer" className={buttonClass('outline')}>Tệp đính kèm</a>
          )}
        </div>
      )}
    </>
  )
}

/** So khớp cùng quy tắc với scoreVocab: bỏ khoảng trắng thừa, không phân biệt hoa thường. */
function getSpellingState(word, value) {
  const typed = String(value || '').trim().toLowerCase()
  if (!typed) return 'empty'
  if (typed === word.toLowerCase()) return 'correct'
  return word.toLowerCase().startsWith(typed) ? 'partial' : 'wrong'
}

function VocabStep({ vocab, values, image, onChange, onFinish, nextLabel }) {
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const item = vocab[index]
  const { correct } = scoreVocab(vocab, values)

  if (!item) return null

  const spelling = getSpellingState(item.word, values[item.word])
  const move = (step) => {
    stopSpeech()
    setIndex(index + step)
    setFlipped(false)
  }

  return (
    <section aria-label="Từ vựng" className="space-y-4 sm:space-y-5">
      <div className="app-card px-5 py-7 text-center sm:py-10">
        {image && <img src={mediaSrc(image)} alt="" className="mx-auto mb-5 max-h-36 rounded-2xl object-contain" />}
        <p lang="en" className="font-display text-4xl font-semibold break-words text-gray-900 sm:text-5xl">{item.word}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <AudioPlayButton key={item.word} text={`${item.word}. ${item.example || item.meaning || ''}`} label="Nghe phát âm" />
          <ActionButton variant="outline" onClick={() => setFlipped(!flipped)} aria-expanded={flipped}>
            <RefreshCw className="h-4 w-4" aria-hidden /> {flipped ? 'Úp thẻ lại' : 'Lật thẻ xem nghĩa'}
          </ActionButton>
        </div>
        <div aria-live="polite">
          {flipped && (
            <div className="mx-auto mt-6 max-w-lg animate-fade-in border-t border-primary-100 pt-5 motion-reduce:animate-none">
              <p className="font-display text-2xl font-semibold text-primary-700">{item.meaning}</p>
              {item.example && <p lang="en" className="mt-2 text-gray-700">“{item.example}”</p>}
            </div>
          )}
        </div>
      </div>

      <div className="app-card p-5">
        <label htmlFor="vocab-spelling" className="text-sm font-semibold text-gray-900">Gõ lại từ tiếng Anh</label>
        <input
          id="vocab-spelling"
          lang="en"
          value={values[item.word] || ''}
          onChange={(e) => onChange({ ...values, [item.word]: e.target.value })}
          aria-describedby="vocab-feedback"
          aria-invalid={spelling === 'wrong'}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className={clsx(
            'mt-2 min-h-12 w-full rounded-2xl border-2 px-4 text-lg text-gray-900',
            spelling === 'correct' && 'border-emerald-600',
            spelling === 'wrong' && 'border-red-600',
            (spelling === 'empty' || spelling === 'partial') && 'border-slate-400'
          )}
        />
        <p id="vocab-feedback" role="status" className="mt-2 min-h-6 text-sm font-semibold">
          {spelling === 'correct' && (
            <span className="flex items-center gap-1.5 text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden /> Chính xác! Bạn đã gõ đúng từ “{item.word}”.
            </span>
          )}
          {spelling === 'wrong' && (
            <span className="flex items-center gap-1.5 text-red-700">
              <XCircle className="h-5 w-5 shrink-0" aria-hidden /> Chưa đúng. Nhìn lại từ trên thẻ rồi thử lại nhé.
            </span>
          )}
          {spelling === 'partial' && <span className="text-gray-700">Đúng hướng rồi, gõ tiếp nhé.</span>}
        </p>
      </div>

      <ActionBar note={`Từ ${index + 1}/${vocab.length} · Đúng ${correct}`}>
        <ActionButton variant="outline" disabled={index === 0} onClick={() => move(-1)}>Từ trước</ActionButton>
        {index < vocab.length - 1 ? (
          <ActionButton onClick={() => move(1)}>Từ tiếp <ArrowRight className="h-5 w-5" aria-hidden /></ActionButton>
        ) : (
          <ActionButton onClick={onFinish}>Sang bước {nextLabel} <ArrowRight className="h-5 w-5" aria-hidden /></ActionButton>
        )}
      </ActionBar>
    </section>
  )
}

function AnswerTag({ correct }) {
  const Icon = correct ? Check : X
  return (
    <span className={clsx(
      'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-white',
      correct ? 'bg-emerald-700' : 'bg-red-700'
    )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden /> {correct ? 'Đáp án đúng' : 'Bạn chọn'}
    </span>
  )
}

function PracticeStep({ questions, values, checked, isListening, onChange, onCheck, onFinish, nextLabel }) {
  const { correct, total } = scorePractice(questions, values)
  const answeredCount = questions.filter((_, idx) => values[idx] != null).length
  const [showScript, setShowScript] = useState({})

  return (
    <section aria-label="Luyện tập" className="space-y-4 sm:space-y-5">
      <p className="app-card px-5 py-4 text-sm text-gray-700">
        {isListening
          ? 'Bấm Phát âm thanh, nghe rồi chọn đáp án. Có tranh thì xem tranh trước khi nghe.'
          : 'Đọc câu hỏi rồi chọn một đáp án. Có hình thì nhìn hình trước nhé.'}
      </p>
      {questions.map((item, idx) => {
        const chosen = values[idx]
        const hasAudio = Boolean(item.audio)
        const revealed = checked || showScript[idx]
        return (
          <fieldset key={idx} className="app-card min-w-0 p-4 sm:p-6">
            <legend className="float-left mb-3 w-full text-sm font-semibold text-gray-500">Câu {idx + 1}/{questions.length}</legend>
            <div className="clear-both space-y-4">
              {item.image && !isHomemadeMedia(item.image) && (
                <img src={mediaSrc(item.image)} alt={`Hình câu ${idx + 1}`} className="max-h-64 w-full rounded-2xl object-contain" />
              )}
              {hasAudio && (
                <div className="flex flex-wrap gap-2">
                  <AudioPlayButton text={item.audio} />
                  {!checked && (
                    <ActionButton
                      variant="outline"
                      onClick={() => setShowScript((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                      aria-expanded={Boolean(revealed)}
                    >
                      <FileText className="h-4 w-4" aria-hidden /> {revealed ? 'Ẩn lời thoại' : 'Hiện lời thoại'}
                    </ActionButton>
                  )}
                </div>
              )}
              {!hasAudio || revealed
                ? <p className="text-lg font-semibold text-gray-900">{item.prompt}</p>
                : <p className="text-sm text-gray-700">Nghe rồi chọn đáp án. Cần đọc lại thì bấm “Hiện lời thoại”.</p>}
              <div className="space-y-2.5">
                {item.options.map((option, optIdx) => {
                  const selected = chosen != null && Number(chosen) === optIdx
                  const isCorrect = checked && optIdx === item.answer
                  const isWrong = checked && selected && !isCorrect
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => onChange({ ...values, [idx]: optIdx })}
                      aria-pressed={selected}
                      className={clsx(
                        'flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-left text-gray-900 transition-colors motion-reduce:transition-none',
                        isCorrect && 'border-emerald-600 bg-emerald-50',
                        isWrong && 'border-red-500 bg-red-50',
                        !isCorrect && !isWrong && (selected
                          ? 'border-primary-600 bg-primary-50'
                          : 'border-slate-300 hover:border-primary-400 hover:bg-primary-50')
                      )}
                    >
                      <span className="font-semibold">{String.fromCharCode(65 + optIdx)}.</span>
                      <span className="min-w-0 flex-1 break-words">{option}</span>
                      {(isCorrect || isWrong) && <AnswerTag correct={isCorrect} />}
                    </button>
                  )
                })}
              </div>
              {checked && item.explain && (
                <p className="rounded-2xl bg-primary-50 px-4 py-3 text-gray-700">
                  <strong className="text-primary-700">Giải thích:</strong> {item.explain}
                </p>
              )}
            </div>
          </fieldset>
        )
      })}
      <ActionBar note={checked ? `Đúng ${correct}/${total} câu` : `Đã trả lời ${answeredCount}/${total} câu`}>
        {checked ? (
          <ActionButton onClick={onFinish}>Sang bước {nextLabel} <ArrowRight className="h-5 w-5" aria-hidden /></ActionButton>
        ) : (
          <ActionButton disabled={answeredCount < questions.length} onClick={onCheck}>Chấm bài</ActionButton>
        )}
      </ActionBar>
    </section>
  )
}

function PromptCard({ title, children }) {
  return (
    <div className="app-card p-5 sm:p-7">
      <h3 className="text-lg font-semibold text-primary-700!">{title}</h3>
      <p className="mt-2 text-lg text-gray-900">{children}</p>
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
    <section aria-label="Nói" className="space-y-4 sm:space-y-5">
      <PromptCard title="Đề nói">{prompt}</PromptCard>
      <div className="app-card flex flex-col items-center gap-4 px-5 py-7 text-center">
        <span className={clsx(
          'flex h-20 w-20 items-center justify-center rounded-full',
          recording ? 'bg-red-700 text-white' : done ? 'bg-emerald-100 text-emerald-800' : 'bg-primary-50 text-primary-700'
        )}
        >
          {done && !recording ? <Check className="h-9 w-9" aria-hidden /> : <Mic className="h-9 w-9" aria-hidden />}
        </span>
        <p role="status" className="text-gray-700">
          {recording
            ? 'Đang thu âm. Nói xong thì bấm Dừng thu.'
            : done ? 'Bạn đã xong phần nói. Có thể nghe lại hoặc thu thêm lần nữa.' : 'Thu âm để nghe lại giọng mình, hoặc nói to rồi bấm đã nói xong.'}
        </p>
        {url && <audio controls src={url} className="w-full max-w-md" />}
        {done && !recording && (
          <ActionButton variant="outline" onClick={start}><Mic className="h-4 w-4" aria-hidden /> Thu âm lại</ActionButton>
        )}
        {!done && !recording && (
          <ActionButton variant="outline" onClick={onDone}>Tôi đã nói xong (không thu)</ActionButton>
        )}
      </div>
      <ActionBar>
        {recording ? (
          <ActionButton onClick={stop}><Square className="h-4 w-4 fill-current" aria-hidden /> Dừng thu</ActionButton>
        ) : done ? (
          <ActionButton onClick={onFinish}>Sang bước {nextLabel} <ArrowRight className="h-5 w-5" aria-hidden /></ActionButton>
        ) : (
          <ActionButton onClick={start}><Mic className="h-5 w-5" aria-hidden /> Thu âm</ActionButton>
        )}
      </ActionBar>
    </section>
  )
}

function WriteStep({ prompt, value, onChange, onFinish, nextLabel }) {
  const length = value.trim().length
  return (
    <section aria-label="Viết" className="space-y-4 sm:space-y-5">
      <PromptCard title="Đề viết">{prompt}</PromptCard>
      <div className="app-card p-5">
        <label htmlFor="lesson-writing" className="text-sm font-semibold text-gray-900">Bài viết của bạn</label>
        <textarea
          id="lesson-writing"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={8}
          placeholder="Viết câu trả lời tại đây, vài câu là đủ."
          className="mt-2 w-full rounded-2xl border-2 border-slate-400 px-4 py-3 text-base leading-relaxed text-gray-900"
        />
      </div>
      <ActionBar note={length < 12 ? `${length} ký tự, viết thêm chút nữa nhé` : `${length} ký tự`}>
        <ActionButton disabled={length < 12} onClick={onFinish}>
          Xem {nextLabel?.toLowerCase()} <ArrowRight className="h-5 w-5" aria-hidden />
        </ActionButton>
      </ActionBar>
    </section>
  )
}

function ResultStep({ study, answers, completed, onComplete }) {
  const vocab = scoreVocab(study.vocab, answers.vocab)
  const practice = scorePractice(study.questions, answers.practice)
  const items = [
    { label: 'Học lý thuyết', ok: Boolean(answers.learnDone) },
    study.vocab.length ? { label: 'Từ vựng', score: `${vocab.correct}/${vocab.total} từ`, ok: vocab.total > 0 && vocab.correct === vocab.total } : null,
    study.questions.length ? { label: 'Luyện tập', score: `${practice.correct}/${practice.total} câu`, ok: Boolean(answers.practiceChecked) } : null,
    { label: 'Nói', ok: Boolean(answers.speakDone) },
    { label: 'Viết', ok: String(answers.write || '').trim().length >= 12 },
  ].filter(Boolean)
  const doneCount = items.filter((item) => item.ok).length

  return (
    <section aria-label="Kết quả" className="space-y-4 sm:space-y-5">
      <div className="app-card p-5 sm:p-7">
        <h3 className="text-xl font-semibold">Bạn đã làm {doneCount}/{items.length} phần</h3>
        {completed && (
          <p className="mt-2 flex items-center gap-2 font-semibold text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden /> Bạn đã hoàn thành bài học này
          </p>
        )}
        <ul className="mt-4 divide-y divide-primary-100">
          {items.map((item) => (
            <li key={item.label} className="flex min-h-12 items-center gap-3 text-gray-900">
              {item.ok
                ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden />
                : <Circle className="h-5 w-5 shrink-0 text-gray-500" aria-hidden />}
              <span className="flex-1">{item.label}</span>
              <span className={clsx('text-sm font-semibold', item.ok ? 'text-emerald-800' : 'text-gray-500')}>
                {item.score || (item.ok ? 'Đã xong' : 'Chưa làm')}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {answers.write && (
        <div className="app-card p-5 sm:p-7">
          <h3 className="text-lg font-semibold">Bài viết của bạn</h3>
          <p className="mt-2 break-words whitespace-pre-wrap text-gray-700">{answers.write}</p>
        </div>
      )}
      {!completed && onComplete && (
        <ActionBar><ActionButton onClick={onComplete}>Đánh dấu hoàn thành bài</ActionButton></ActionBar>
      )}
    </section>
  )
}
