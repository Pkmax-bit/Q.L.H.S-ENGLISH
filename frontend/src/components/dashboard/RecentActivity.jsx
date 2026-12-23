import {
  Clock, UserPlus, School, Wallet, ArrowDownCircle, ArrowUpCircle,
} from 'lucide-react'
import { formatDateTime } from '../../utils/formatDate'

const TYPE_META = {
  student_enrolled: { icon: UserPlus, color: 'text-primary-600 bg-primary-50' },
  teacher_added: { icon: UserPlus, color: 'text-primary-600 bg-primary-50' },
  class_created: { icon: School, color: 'text-primary-600 bg-primary-50' },
  finance_income: { icon: ArrowUpCircle, color: 'text-primary-600 bg-primary-50' },
  finance_expense: { icon: ArrowDownCircle, color: 'text-amber-800 bg-amber-50' },
}

function getMeta(type) {
  return TYPE_META[type] || { icon: Clock, color: 'text-primary-600 bg-primary-50' }
}

export default function RecentActivity({ activities = [] }) {
  return (
    <div className="app-card h-full p-5 sm:p-6">
      <h2 className="mb-4 font-display text-lg font-semibold text-primary-900">Hoạt động gần đây</h2>

      {activities.length === 0 ? (
        <p className="py-10 text-center text-slate-600">Chưa có hoạt động nào</p>
      ) : (
        <div className="space-y-3 max-h-[22rem] overflow-y-auto pr-1">
          {activities.slice(0, 12).map((activity, index) => {
            const meta = getMeta(activity.type)
            const Icon = meta.icon
            return (
              <div key={activity.id || activity._id || index} className="flex items-start gap-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${meta.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0 pt-0.5">
                  <p className="leading-snug text-slate-800">
                    {activity.description || activity.message || activity.title}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-600">
                    {formatDateTime(activity.createdAt || activity.created_at || activity.date)}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
