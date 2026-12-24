import { Flame } from 'lucide-react'
import clsx from 'clsx'
import { Link } from 'react-router-dom'
import { getStreakFireCount, getStreakLabel } from '../../lib/streakUtils'

/** `to`: nơi học để giữ chuỗi, chỉ thành liên kết khi hôm nay chưa học. */
export default function StreakBadge({ streak, to }) {
  const days = streak?.current ?? 0
  const fires = streak?.fires ?? getStreakFireCount(days)
  const longest = streak?.longest ?? 0
  const activeToday = streak?.active_today ?? false
  const linked = to && !activeToday
  const Wrapper = linked ? Link : 'div'

  let note = getStreakLabel(days)
  if (days > 0) note = activeToday ? 'Hôm nay đã học' : 'Học hôm nay để giữ chuỗi'

  return (
    <Wrapper
      {...(linked && { to })}
      className={clsx(
        'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2',
        linked && 'transition-colors hover:bg-primary-50'
      )}
    >
      <span className="flex shrink-0 -space-x-2" role="img" aria-label={`${fires} lửa chuỗi`}>
        {Array.from({ length: Math.max(fires, 1) }).map((_, i) => (
          <Flame key={i} className={clsx('h-7 w-7', days > 0 ? 'text-amber-600' : 'text-slate-400')} fill={days > 0 ? '#fcd34d' : 'none'} />
        ))}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-primary-900 tabular-nums">
          {days > 0 ? `${days} ngày liên tiếp` : 'Chưa có chuỗi ngày học'}
        </span>
        <span className="block text-sm text-slate-600">
          {note}
          {longest > days && ` · Kỷ lục ${longest} ngày`}
        </span>
      </span>
    </Wrapper>
  )
}
