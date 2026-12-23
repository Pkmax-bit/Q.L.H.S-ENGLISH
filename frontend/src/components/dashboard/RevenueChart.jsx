import { formatCurrency } from '../../utils/formatCurrency'

const SERIES = [
  { key: 'income', label: 'Thu', bar: 'bg-primary-700' },
  { key: 'expense', label: 'Chi', bar: 'bg-primary-400' },
]

export default function RevenueChart({ data = [], income = 0, net = 0 }) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const found = data.find((d) => d.month === i + 1)
    return { label: `T${i + 1}`, income: found?.income || 0, expense: found?.expense || 0 }
  })
  const max = Math.max(...months.flatMap((m) => [m.income, m.expense]))

  return (
    <section className="app-card flex h-full flex-col p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-primary-900">Thu chi năm {new Date().getFullYear()}</h2>
      <dl className="mt-3 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-sm text-slate-600">Doanh thu tháng này</dt>
          <dd className="font-display text-xl font-semibold tabular-nums text-primary-900 sm:text-2xl">{formatCurrency(income)}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">{net < 0 ? 'Lỗ' : 'Lãi'} tháng này</dt>
          <dd className={`font-display text-xl font-semibold tabular-nums sm:text-2xl ${net < 0 ? 'text-red-700' : 'text-primary-900'}`}>
            {formatCurrency(Math.abs(net))}
          </dd>
        </div>
      </dl>

      {max === 0 ? (
        <p className="flex min-h-48 flex-1 items-center justify-center text-center text-slate-600">
          Chưa có khoản thu chi nào trong năm nay.
        </p>
      ) : (
        <>
          <ul className="mt-4 flex gap-4 text-sm text-slate-600">
            {SERIES.map(({ key, label, bar }) => (
              <li key={key} className="flex items-center gap-1.5"><span className={`h-3 w-3 rounded ${bar}`} />{label}</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-1 items-end gap-1 sm:gap-2">
            {months.map((m) => (
              <div key={m.label} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-40 w-full items-end gap-0.5">
                  {SERIES.map(({ key, label, bar }) => (
                    <div
                      key={key}
                      title={`${m.label} · ${label}: ${formatCurrency(m[key])}`}
                      className={`flex-1 rounded-t ${bar}`}
                      style={{ height: `${(m[key] / max) * 100}%`, minHeight: m[key] > 0 ? 4 : 0 }}
                    />
                  ))}
                </div>
                <span className="text-xs text-slate-600">{m.label}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
