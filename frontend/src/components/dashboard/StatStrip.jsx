import clsx from 'clsx'

/** Các con số gom trong một thẻ. `attention` là việc cần xử lý, chỗ duy nhất dùng màu ấm. */
export default function StatStrip({ items }) {
  return (
    <div className="app-card grid grid-cols-2 gap-1 p-2 sm:grid-cols-3 xl:grid-cols-6">
      {items.map(({ label, value, icon: Icon, onClick, attention }) => {
        const Cell = onClick ? 'button' : 'div'
        return (
          <Cell
            key={label}
            {...(onClick && { type: 'button', onClick })}
            className={clsx('flex flex-col justify-between gap-2 rounded-xl p-3 text-left sm:p-4', onClick && 'transition-colors hover:bg-primary-50')}
          >
            <span className="flex items-center gap-2 text-sm leading-tight text-slate-600">
              <span
                className={clsx(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                  attention ? 'bg-amber-100 text-amber-800' : 'bg-primary-50 text-primary-600'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              {label}
            </span>
            <span className={clsx('font-display text-3xl font-semibold leading-none tabular-nums', attention ? 'text-amber-800' : 'text-primary-900')}>
              {value ?? '—'}
            </span>
          </Cell>
        )
      })}
    </div>
  )
}
