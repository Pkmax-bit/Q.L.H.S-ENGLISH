import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { ArrowLeft, Check, Clock, Flag, FlaskConical, WifiOff, X } from 'lucide-react'
import { mcqLetter } from '../../utils/assignmentHelpers'
import { ActionButton } from './LearningUi'
import { isAnswered } from './learning'

/** Phủ kín màn hình khi làm bài: trên khung chat (z 130) và Modal (z 180), dưới thông báo (z 190). */
export function ExamScreen({ children }) {
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-[185] overflow-y-auto overscroll-contain bg-linear-to-b from-[#e3f4ec] via-[#f5fbf8] to-white">
      {children}
    </div>,
    document.body
  )
}

const formatTimer = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`

export function ExamTopBar({ title, onExit, current, answered, total, timeLeft }) {
  return (
    <header className="sticky top-0 z-20 border-b border-primary-100 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-3 sm:gap-5 sm:px-6">
        <button
          type="button"
          onClick={onExit}
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-semibold text-gray-700 hover:bg-primary-50 sm:px-3"
        >
          <X className="h-5 w-5 sm:hidden" aria-hidden />
          <ArrowLeft className="h-4 w-4 max-sm:hidden" aria-hidden />
          <span className="max-sm:sr-only">Thoát</span>
        </button>
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold max-sm:sr-only">{title}</h1>
        <p className="font-display text-lg font-semibold sm:hidden max-sm:flex-1 max-sm:text-center">Câu {current}/{total}</p>
        <p className="shrink-0 text-sm tabular-nums text-gray-700 max-sm:hidden">Đã trả lời {answered}/{total} câu</p>
        {timeLeft !== null ? (
          <p
            role="timer"
            aria-label="Thời gian còn lại"
            className={clsx(
              'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold tabular-nums',
              timeLeft <= 300 ? 'bg-red-50 text-red-700' : 'bg-primary-50 text-primary-700'
            )}
          >
            <Clock className="h-4 w-4" aria-hidden /> {formatTimer(timeLeft)}
          </p>
        ) : <span className="w-11 sm:hidden" />}
      </div>
      <div className="h-1 bg-primary-100" aria-hidden>
        <div className="h-full bg-primary-600 transition-[width] motion-reduce:transition-none" style={{ width: `${total ? (answered / total) * 100 : 0}%` }} />
      </div>
    </header>
  )
}

export function PreviewNote() {
  return (
    <p className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span><strong>Xem trước của giáo viên.</strong> Bài làm không được lưu, chỉ tự chấm phần trắc nghiệm.</span>
    </p>
  )
}

export function ConnectionNote({ offline, submitState, onSubmit, onKeepWorking }) {
  if (submitState === 'waiting') {
    return (
      <div role="alert" className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
        <p className="flex items-start gap-2.5 font-semibold">
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          Chưa nộp được vì mất kết nối. Có mạng lại là bài tự nộp, bạn đừng đóng trang này.
        </p>
        <div className="mt-3 flex flex-wrap gap-2.5">
          <ActionButton onClick={onSubmit}>Nộp lại ngay</ActionButton>
          {onKeepWorking && <ActionButton variant="outline" onClick={onKeepWorking}>Làm tiếp</ActionButton>}
        </div>
      </div>
    )
  }
  if (!offline) return null
  return (
    <p role="status" className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
      <WifiOff className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      Mất kết nối. Bạn cứ làm tiếp, câu trả lời vẫn được giữ trên máy này.
    </p>
  )
}

/** Mỗi đáp án là một radio thật nên dùng được bàn phím và trình đọc màn hình. */
export function AnswerOptions({ questionId, options, selected, onSelect, hideText = false, disabled = false }) {
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="mb-3 text-sm font-semibold text-primary-700">Chọn đáp án đúng</legend>
      {options.map((option, index) => {
        const letter = mcqLetter(index)
        const checked = selected === index
        return (
          <label
            key={index}
            className={clsx(
              'flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 transition-colors motion-reduce:transition-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-600',
              checked ? 'border-primary-600 bg-primary-50' : 'border-primary-100 bg-white hover:border-primary-300',
              disabled && 'cursor-not-allowed opacity-60'
            )}
          >
            <input
              type="radio"
              name={`cau-${questionId}`}
              checked={checked}
              onChange={() => onSelect(index)}
              className="sr-only"
            />
            <span className={clsx(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold',
              checked ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700'
            )}
            >
              {letter}
            </span>
            <span className={clsx('min-w-0 flex-1 text-base break-words text-gray-900', checked && 'font-semibold')}>
              {hideText ? <span className="sr-only">Đáp án {letter}</span> : option.text || `Đáp án ${letter}`}
            </span>
            {checked && <Check className="h-5 w-5 shrink-0 text-primary-600" aria-hidden />}
          </label>
        )
      })}
    </fieldset>
  )
}

/** Không có onPick thì chỉ để xem (đề nghe không cho nhảy câu). */
export function QuestionGrid({ questions, answers, current, groups, onPick }) {
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.key}>
          {groups.length > 1 && <p className="mb-2 text-sm font-semibold text-gray-700">{group.label}</p>}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-2">
            {group.indices.map((index) => {
              const question = questions[index]
              const answered = isAnswered(question, answers[question.id])
              const flagged = !!answers[question.id]?.flagged
              const Tag = onPick ? 'button' : 'span'
              return (
                <Tag
                  key={question.id}
                  {...(onPick && { type: 'button', onClick: () => onPick(index) })}
                  aria-label={`Câu ${index + 1}, ${answered ? 'đã' : 'chưa'} trả lời${flagged ? ', cần xem lại' : ''}`}
                  aria-current={index === current ? 'step' : undefined}
                  className={clsx(
                    'relative flex h-11 items-center justify-center rounded-xl border text-sm font-semibold tabular-nums',
                    index === current
                      ? 'border-primary-700 bg-primary-600 text-white'
                      : answered
                        ? 'border-primary-200 bg-primary-100 text-primary-800'
                        : 'border-gray-200 bg-white text-gray-700',
                    onPick && index !== current && 'hover:border-primary-400'
                  )}
                >
                  {index + 1}
                  {flagged && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-primary-900">
                      <Flag className="h-3 w-3" aria-hidden />
                    </span>
                  )}
                </Tag>
              )
            })}
          </div>
        </div>
      ))}
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-gray-700">
        <li className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full bg-primary-600" /> Đang làm</li>
        <li className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full border border-primary-200 bg-primary-100" /> Đã trả lời</li>
        <li className="flex items-center gap-1.5"><i className="h-3 w-3 rounded-full border border-gray-300 bg-white" /> Chưa trả lời</li>
        {onPick && <li className="flex items-center gap-1.5"><Flag className="h-3 w-3 text-amber-700" aria-hidden /> Xem lại</li>}
      </ul>
    </div>
  )
}

/** Trượt từ đáy lên trên điện thoại, nằm giữa trên máy tính. <dialog> lo sẵn giữ focus và phím Esc. */
export function ExamDialog({ title, onClose, busy = false, cancelLabel, confirmLabel, onConfirm, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
      onClick={(event) => {
        if (event.target === ref.current && !busy) onClose()
      }}
      className="m-auto w-full max-w-lg overflow-hidden rounded-3xl bg-white p-0 text-gray-900 backdrop:bg-primary-900/50 max-sm:mb-0 max-sm:max-w-none max-sm:rounded-b-none"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <h2 className="px-5 pt-6 text-center text-xl font-semibold">{title}</h2>
        <div className="min-h-0 overflow-y-auto px-5 py-4">{children}</div>
        <div className="flex gap-3 border-t border-primary-100 px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] [&>*]:min-h-12 [&>*]:flex-1 [&>*]:text-base">
          <ActionButton variant="outline" onClick={onClose} disabled={busy}>{cancelLabel}</ActionButton>
          <ActionButton onClick={onConfirm} disabled={busy}>{confirmLabel}</ActionButton>
        </div>
      </div>
    </dialog>
  )
}
