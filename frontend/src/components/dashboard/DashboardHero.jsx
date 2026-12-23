import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import UserAvatar from '../common/UserAvatar'
import StreakBadge from './StreakBadge'
import { RankEmblem } from './RankBadgeCard'
import { buildRankProfileFromEarned } from '../../lib/rankUtils'

const SUBTITLES = {
  admin: 'Tình hình học sinh, lớp học và tài chính của trung tâm.',
  teacher: 'Theo dõi lớp dạy, chấm bài và giữ chuỗi giảng dạy.',
  student: 'Làm bài tập để kiếm sao, lên cấp và mở game.',
}

export default function DashboardHero({ user, streak, wallet }) {
  const role = user?.role || 'student'
  const isStudent = role === 'student'
  const displayName = user?.full_name || user?.name || 'bạn'
  const firstName = displayName.trim().split(/\s+/).slice(-1)[0] || 'bạn'
  const today = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' })
  const rank = isStudent ? buildRankProfileFromEarned(wallet?.earned ?? 0, streak) : null
  const profileHref = user?.id ? `/social/u/${user.id}` : '/profile'

  return (
    <header className="app-card animate-rise-in flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        <Link
          to={profileHref}
          className="shrink-0 rounded-full ring-4 ring-primary-100 transition hover:ring-primary-200"
          aria-label="Xem trang cá nhân"
        >
          <UserAvatar name={displayName} avatarUrl={user?.avatar_url || user?.avatar || null} size="lg" />
        </Link>
        <div className="min-w-0">
          <p className="text-sm text-slate-600 first-letter:uppercase">{today}</p>
          <h1 className="font-display text-2xl font-semibold leading-tight text-primary-900 sm:text-3xl">
            Xin chào, <Link to={profileHref} className="text-primary-600 hover:underline">{firstName}</Link>
          </h1>
          <p className="mt-0.5 text-slate-600">{SUBTITLES[role] || SUBTITLES.student}</p>
        </div>
      </div>

      {role !== 'admin' && (
        <div className="border-t border-primary-100 pt-4 lg:w-80 lg:shrink-0 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          {rank && (
            <div className="flex items-center gap-3 px-3 pb-2">
              <RankEmblem tierId={rank.tier.id} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-primary-900">{rank.tier.name} · Cấp {rank.level}</p>
                  <Link
                    to="/shop"
                    title="Cửa hàng game"
                    className="-my-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-50"
                  >
                    <Star className="h-4 w-4 text-amber-600" fill="#fcd34d" aria-hidden />
                    {Number(wallet?.balance) || 0} sao
                  </Link>
                </div>
                <div
                  role="progressbar"
                  aria-label={`Điểm sao đến cấp ${rank.level + 1}`}
                  aria-valuenow={rank.progressPct}
                  className="mt-1.5 h-2 overflow-hidden rounded-full bg-primary-100"
                >
                  <div className="h-full rounded-full bg-primary-600 transition-all duration-500" style={{ width: `${rank.progressPct}%` }} />
                </div>
                <p className="mt-1 text-sm text-slate-600 tabular-nums">
                  {rank.xpIntoLevel}/{rank.xpNeedThisLevel} sao để lên cấp {rank.level + 1}
                </p>
              </div>
            </div>
          )}
          <StreakBadge streak={streak} to={isStudent ? '/my-assignments' : undefined} />
        </div>
      )}
    </header>
  )
}
