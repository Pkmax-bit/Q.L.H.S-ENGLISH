import clsx from 'clsx'
import { Link } from 'react-router-dom'
import { CloudOff, RotateCcw } from 'lucide-react'

const VARIANTS = {
  // Hổ phách là nút chính: mỗi màn chỉ một nút.
  primary: 'bg-amber-500 text-primary-900 hover:bg-amber-400',
  soft: 'bg-primary-100 text-primary-800 hover:bg-primary-200',
  outline: 'border border-primary-200 bg-white text-primary-700 hover:bg-primary-50',
}

export function buttonClass(variant = 'primary', className) {
  return clsx(
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    className
  )
}

/** Nút cao tối thiểu 44px; có `to` thì là link thật (mở tab mới được). */
export function ActionButton({ to, variant, className, children, ...props }) {
  const Tag = to ? Link : 'button'
  return (
    <Tag {...(to ? { to } : { type: 'button' })} className={buttonClass(variant, className)} {...props}>
      {children}
    </Tag>
  )
}

/**
 * Nút chính của bước đang học. Trên điện thoại dính đáy: trong trang (`data-docked`) thì
 * cố định theo màn hình, trong cửa sổ xem bài thì dính đáy vùng cuộn của cửa sổ.
 * Đừng đặt trong .app-card: backdrop-filter làm `fixed` bám theo thẻ.
 */
export function ActionBar({ note, children }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1.5 max-sm:sticky max-sm:bottom-0 max-sm:z-10 max-sm:border-t max-sm:border-primary-100 max-sm:bg-white/95 max-sm:px-4 max-sm:pt-2.5 max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom))] max-sm:group-data-[docked=true]/panel:fixed max-sm:group-data-[docked=true]/panel:inset-x-0 max-sm:group-data-[docked=true]/panel:mb-0">
      {note && (
        <p role="status" className="text-sm font-semibold tabular-nums text-gray-700 max-sm:w-full max-sm:text-center sm:mr-auto sm:rounded-full sm:bg-white/90 sm:px-4 sm:py-2">
          {note}
        </p>
      )}
      <div className="flex gap-2.5 max-sm:w-full max-sm:[&>*]:px-4 max-sm:[&>*:last-child]:flex-1 [&>*]:min-h-12 [&>*]:text-base">
        {children}
      </div>
    </div>
  )
}

export function LearningProgressBar({ done, total, label }) {
  const percent = total ? Math.round((done / total) * 100) : 0
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-gray-700">Đã xong {done}/{total} bài</span>
        <span className="font-semibold tabular-nums text-primary-700">{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-primary-100"
      >
        <div className="h-full rounded-full bg-primary-600" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

export function LoadError({ message, onRetry }) {
  return (
    <div role="alert" className="app-card flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center">
      <CloudOff className="h-6 w-6 shrink-0 text-amber-700" aria-hidden />
      <p className="flex-1 text-sm text-gray-700">{message}</p>
      <ActionButton variant="outline" onClick={onRetry}>
        <RotateCcw className="h-4 w-4" aria-hidden /> Thử lại
      </ActionButton>
    </div>
  )
}
