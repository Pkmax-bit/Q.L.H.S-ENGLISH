import { useEffect, useRef, useState } from 'react'
import { MoreVertical } from 'lucide-react'
import clsx from 'clsx'

/** Nút "..." mở menu các việc ít dùng của một bài học. */
export default function LessonRowMenu({ label, items }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    rootRef.current.querySelector('[role=menuitem]')?.focus()
    const onPointerDown = (e) => {
      if (!rootRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const close = () => {
    setOpen(false)
    buttonRef.current.focus()
  }

  const onKeyDown = (e) => {
    if (!open) return
    if (e.key === 'Escape') close()
    if (e.key === 'Tab') setOpen(false)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const options = [...rootRef.current.querySelectorAll('[role=menuitem]')]
      const step = e.key === 'ArrowDown' ? 1 : -1
      options.at((options.indexOf(document.activeElement) + step) % options.length).focus()
    }
  }

  return (
    <div ref={rootRef} className="relative" onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title="Việc khác"
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-primary-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        <MoreVertical className="h-5 w-5" />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className="absolute right-0 top-full z-10 mt-1 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
          style={{ backgroundColor: '#fff' }} // nền .bg-white trong main bị làm trong suốt
        >
          {items.map(({ label: itemLabel, icon: Icon, onClick, danger, disabled }) => (
            <button
              key={itemLabel}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={disabled}
              onClick={() => {
                close()
                onClick()
              }}
              className={clsx(
                'flex min-h-11 w-full items-center gap-2.5 px-4 text-left text-sm font-medium focus:outline-none disabled:opacity-50',
                danger
                  ? 'text-red-700 hover:bg-red-50 focus:bg-red-50'
                  : 'text-slate-700 hover:bg-primary-50 focus:bg-primary-50'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {itemLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
