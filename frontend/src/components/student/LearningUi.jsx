import clsx from 'clsx'
import { Link } from 'react-router-dom'
import { CloudOff, RotateCcw } from 'lucide-react'

const VARIANTS = {
  primary: 'bg-primary-600 text-white hover:bg-primary-700',
  accent: 'bg-amber-400 text-primary-900 hover:bg-amber-300',
  outline: 'border border-primary-200 bg-white text-primary-700 hover:bg-primary-50',
}

/** Nút cao tối thiểu 44px; có `to` thì là link thật (mở tab mới được). */
export function ActionButton({ to, variant = 'primary', className, children, ...props }) {
  const Tag = to ? Link : 'button'
  return (
    <Tag
      {...(to ? { to } : { type: 'button' })}
      className={clsx(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant],
        className
      )}
      {...props}
    >
      {children}
    </Tag>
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
