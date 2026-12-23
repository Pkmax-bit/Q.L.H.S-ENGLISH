import { useSearchParams } from 'react-router-dom'
import { BookOpen, Receipt } from 'lucide-react'
import clsx from 'clsx'
import { useFetch } from '../hooks/useFetch'
import { formatCurrency } from '../utils/formatCurrency'
import courseAdminService from '../services/courseAdmin.service'
import OrdersTab from '../components/courseAdmin/OrdersTab'
import CoursesTab from '../components/courseAdmin/CoursesTab'

const TABS = [
  { key: 'orders', label: 'Đơn hàng', icon: Receipt },
  { key: 'courses', label: 'Khóa học', icon: BookOpen },
]

export default function CourseAdminPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'courses' ? 'courses' : 'orders'
  const { data: summary, execute: reloadSummary } = useFetch(courseAdminService.getSummary)
  const pending = summary?.pending_orders ?? 0

  const stats = [
    { label: 'Đơn chờ xác nhận', value: summary ? pending : '—', highlight: pending > 0 },
    {
      label: 'Doanh thu tháng này',
      value: summary ? formatCurrency(summary.revenue_month) : '—',
      hint: summary && `Tổng từ trước đến nay: ${formatCurrency(summary.revenue_total)}`,
    },
    { label: 'Khóa đang bán', value: summary?.published_courses ?? '—' },
  ]

  return (
    <div className="space-y-5">
      <div>
        <h1 className="app-page-title">Bán khóa học</h1>
        <p className="app-page-subtitle">Xác nhận tiền chuyển khoản, tạo khóa học và đăng bán.</p>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {stats.map((stat, index) => (
          <div
            key={stat.label}
            className={clsx(
              'app-card p-4',
              index === 1 && 'order-last col-span-2 lg:order-none lg:col-span-1',
              stat.highlight && 'outline-2 outline-amber-400'
            )}
          >
            <dt className="text-sm text-slate-600">{stat.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-primary-900">{stat.value}</dd>
            {stat.hint && <dd className="mt-1 text-xs text-slate-500">{stat.hint}</dd>}
          </div>
        ))}
      </dl>

      <div role="tablist" aria-label="Bán khóa học" className="flex border-b border-slate-200">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setParams({ tab: key })}
            className={clsx(
              '-mb-px flex flex-1 items-center justify-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors sm:flex-none sm:px-6',
              'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
              tab === key
                ? 'border-primary-600 text-primary-700'
                : 'border-transparent text-slate-600 hover:text-primary-700'
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
            {key === 'orders' && pending > 0 && (
              <span className="rounded-full bg-amber-100 px-2 text-xs text-amber-900">{pending}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'orders' ? (
        <OrdersTab onChanged={reloadSummary} />
      ) : (
        <CoursesTab onChanged={reloadSummary} />
      )}
    </div>
  )
}
