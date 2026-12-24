import { Check, Circle, CircleAlert } from 'lucide-react'
import { publishChecklist } from './courseHelpers'

export default function PublishChecklist({ form, missingOnly = false }) {
  const items = publishChecklist(form).filter((item) => !missingOnly || !item.done)
  return (
    <ul className="space-y-1.5 text-sm">
      {items.map(({ label, required, done }) => {
        const Icon = done ? Check : required ? CircleAlert : Circle
        return (
          <li key={label} className="flex items-start gap-2">
            <Icon
              className={`mt-0.5 h-4 w-4 shrink-0 ${done ? 'text-emerald-600' : required ? 'text-red-600' : 'text-slate-400'}`}
            />
            <span className={done ? 'text-slate-600' : 'text-slate-900'}>
              {label}
              {!done && <span className="text-slate-500">{required ? ' (bắt buộc)' : ' (nên có)'}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
