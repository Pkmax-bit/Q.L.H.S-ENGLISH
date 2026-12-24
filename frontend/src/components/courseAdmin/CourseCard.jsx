import { useState } from 'react'
import { ImageOff } from 'lucide-react'
import { formatCurrency } from '../../utils/formatCurrency'
import { publicUploadUrl } from '../../utils/mediaUrl'

/** Thẻ khóa học dùng chung cho danh sách quản trị và phần xem trước trong form. */
export default function CourseCard({ course, badge, children }) {
  const price = Number(course.price) || 0
  const compareAt = Number(course.compare_at_price) || 0
  const tags = [course.level, course.category].filter(Boolean).join(' · ')

  return (
    <article className="app-card flex h-full flex-col overflow-hidden">
      <div className="relative aspect-video bg-primary-50">
        <Cover key={course.cover_url} url={course.cover_url} />
        {badge && <div className="absolute left-3 top-3">{badge}</div>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        {tags && <p className="text-xs font-medium text-primary-700">{tags}</p>}
        <h3 className="break-words text-lg font-semibold leading-snug">{course.title || 'Tên khóa học'}</h3>
        {course.subtitle && <p className="line-clamp-2 text-sm text-slate-600">{course.subtitle}</p>}
        <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
          <span className="text-lg font-semibold text-primary-800">
            {course.price === '' ? 'Chưa có giá' : price > 0 ? formatCurrency(price) : 'Miễn phí'}
          </span>
          {compareAt > price && <s className="text-sm text-slate-500">{formatCurrency(compareAt)}</s>}
        </p>
        {children}
      </div>
    </article>
  )
}

function Cover({ url }) {
  const [failed, setFailed] = useState(false)
  if (url && !failed) {
    return (
      <img src={publicUploadUrl(url)} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
    )
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-primary-700">
      <ImageOff className="h-6 w-6" />
      {failed ? 'Không mở được ảnh này' : 'Chưa có ảnh bìa'}
    </div>
  )
}
