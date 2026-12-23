import { useState } from 'react'
import { BookOpen, CalendarDays, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatCurrency } from '../../utils/formatCurrency'
import { normalizeMediaUrl } from '../../utils/googleDrive'
import { publicUploadUrl } from '../../utils/mediaUrl'
import { formatDate } from '../../lib/bookingUtils'
import EmptyState from '../common/EmptyState'
import Button from '../common/Button'
import Reveal from './Reveal'
import { discountPercent, isSoldOut, loadErrorMessage, priceLabel } from './courseUtils'

const COVER_TONES = ['bg-primary-700', 'bg-primary-800', 'bg-primary-600']

export function CourseCover({ course, className = '' }) {
  const [failedUrl, setFailedUrl] = useState(null)
  const src = publicUploadUrl(normalizeMediaUrl(course.cover_url, 'image'))
  if (src && failedUrl !== src) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setFailedUrl(src)}
        className={`w-full bg-primary-100 object-cover ${className}`}
      />
    )
  }
  return (
    <div aria-hidden className={`flex w-full items-end overflow-hidden p-5 ${COVER_TONES[course.title.length % 3]} ${className}`}>
      <span className="font-display text-3xl font-semibold leading-tight text-primary-100">
        {course.category || course.level || 'Tiếng Anh'}
      </span>
    </div>
  )
}

export function CoursePrice({ course, large = false }) {
  const percent = discountPercent(course.price, course.compare_at_price)
  return (
    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span className={`font-bold tabular-nums text-amber-700 ${large ? 'text-3xl' : 'text-xl'}`}>
        {priceLabel(course.price)}
      </span>
      {percent > 0 && (
        <>
          <span className="text-slate-600">
            <span className="sr-only">Giá gốc </span>
            <s className="tabular-nums">{formatCurrency(course.compare_at_price)}</s>
          </span>
          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-sm font-semibold text-amber-900">
            Giảm {percent}%
          </span>
        </>
      )}
    </div>
  )
}

export function CourseFacts({ course, className = '' }) {
  const few = course.seats_left != null && course.seats_left <= 5
  return (
    <ul className={`flex flex-wrap gap-x-5 gap-y-1.5 text-sm ${className}`}>
      {course.lesson_count > 0 && (
        <li className="flex items-center gap-1.5">
          <BookOpen className="h-4 w-4 shrink-0" aria-hidden />
          {course.lesson_count} bài học
        </li>
      )}
      {course.start_date && (
        <li className="flex items-center gap-1.5">
          <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
          Khai giảng {formatDate(course.start_date)}
        </li>
      )}
      {course.seats_left != null && (
        <li className={`flex items-center gap-1.5 ${few ? 'font-semibold' : ''}`}>
          <Users className="h-4 w-4 shrink-0" aria-hidden />
          {isSoldOut(course) ? 'Đã hết chỗ' : `Còn ${course.seats_left} chỗ`}
        </li>
      )}
    </ul>
  )
}

export function CourseCard({ course, headingLevel: Heading = 'h2' }) {
  return (
    <article className="sf-card relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white hover:border-primary-400">
      <div className="overflow-hidden">
        <CourseCover course={course} className="sf-cover aspect-[16/9]" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        {course.level && <p className="mb-1 text-sm font-semibold text-primary-700">{course.level}</p>}
        <Heading className="text-xl font-semibold leading-snug">
          <Link to={`/khoa-hoc/${course.slug}`} className="after:absolute after:inset-0 after:rounded-2xl">
            {course.title}
          </Link>
        </Heading>
        {course.subtitle && <p className="mt-1.5 line-clamp-2 text-slate-600">{course.subtitle}</p>}
        <CourseFacts course={course} className="mb-5 mt-4 text-slate-600" />
        <div className="mt-auto border-t border-slate-200 pt-4">
          <CoursePrice course={course} />
        </div>
      </div>
    </article>
  )
}

export function CourseGrid({ courses, headingLevel }) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {courses.map((course, i) => (
        <Reveal as="li" key={course.id} delay={(i % 3) * 80}>
          <CourseCard course={course} headingLevel={headingLevel} />
        </Reveal>
      ))}
    </ul>
  )
}

export function CourseGridSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Đang tải khóa học</span>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-96 rounded-2xl bg-slate-200 motion-safe:animate-pulse" />
        ))}
      </div>
    </div>
  )
}

export function LoadError({ error, onRetry }) {
  return (
    <div role="alert">
      <EmptyState
        message={loadErrorMessage(error)}
        action={
          <Button variant="outline" className="min-h-11" onClick={onRetry}>
            Thử lại
          </Button>
        }
      />
    </div>
  )
}

/** Phiếu ghi danh: thân phiếu là khóa học, cuống phiếu là giá và nút hành động. */
export function Ticket({ children, stub, className = '' }) {
  return (
    <div className={`sf-ticket ${className}`}>
      <div className="sf-ticket__body p-6">{children}</div>
      <div className="sf-ticket__stub p-6">{stub}</div>
    </div>
  )
}
