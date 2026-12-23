import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, ChevronLeft } from 'lucide-react'
import coursesService from '../services/courses.service'
import LoadingSpinner from '../components/common/LoadingSpinner'
import RichContentViewer from '../components/common/RichContentViewer'
import CourseNotFound from '../components/storefront/CourseNotFound'
import Foliage from '../components/storefront/Foliage'
import LessonList from '../components/storefront/LessonList'
import StorefrontLayout from '../components/storefront/StorefrontLayout'
import { CourseCover, CourseFacts, CoursePrice, Ticket } from '../components/storefront/CourseBits'
import { isFree, isSoldOut } from '../components/storefront/courseUtils'
import { safeHtml } from '../components/storefront/safeHtml'
import { useLoad } from '../components/storefront/useLoad'

function BuyAction({ course, className = '' }) {
  if (isSoldOut(course)) {
    return (
      <Link to="/khoa-hoc" className={`sf-btn sf-btn--outline ${className}`}>
        Hết chỗ, xem khóa khác
      </Link>
    )
  }
  return (
    <Link to={`/khoa-hoc/${course.slug}/dang-ky`} className={`sf-btn sf-btn--primary ${className}`}>
      {isFree(course.price) ? 'Đăng ký miễn phí' : 'Đăng ký học'}
    </Link>
  )
}

function CourseDetail({ course }) {
  const [openLesson, setOpenLesson] = useState(null)
  const lessons = course.lessons || []
  const outcomes = course.outcomes || []
  const firstPreview = lessons.find((l) => l.is_preview)
  const description = useMemo(() => safeHtml(course.description), [course.description])

  // Nút "Học thử" ở đầu trang: mở bài rồi cuộn tới, kể cả khi bài đang nằm trong phần thu gọn
  const [jumpTo, setJumpTo] = useState(null)
  useEffect(() => {
    if (!jumpTo) return
    const row = document.getElementById(`bai-${jumpTo}`)
    row?.scrollIntoView()
    row?.querySelector('button')?.focus({ preventScroll: true })
    setJumpTo(null)
  }, [jumpTo])

  return (
    <>
      <div className="sf-meadow relative">
        <Foliage layers={['trees', 'branch-right', 'shrub-right', 'grass']} falling="edges" />
        <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-4 sm:px-6 lg:min-h-80 lg:pb-16">
          <Link to="/khoa-hoc" className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2 font-medium text-primary-800">
            <ChevronLeft className="h-5 w-5" aria-hidden /> Tất cả khóa học
          </Link>
          <div className="mt-2 lg:max-w-[calc(100%-25rem)]">
            {(course.level || course.category) && (
              <ul className="mb-3 flex flex-wrap gap-2 text-sm font-semibold">
                {[course.level, course.category].filter(Boolean).map((tag) => (
                  <li key={tag} className="rounded-md bg-white px-2.5 py-1 text-primary-800">
                    {tag}
                  </li>
                ))}
              </ul>
            )}
            <h1 className="sf-rise text-3xl font-bold leading-[1.22] sm:text-4xl sm:leading-[1.2] lg:text-5xl lg:leading-[1.2]">{course.title}</h1>
            {course.subtitle && (
              <p className="sf-rise mt-4 text-lg leading-relaxed text-slate-800" style={{ '--delay': '110ms' }}>
                {course.subtitle}
              </p>
            )}
            {firstPreview && (
              <button
                type="button"
                className="sf-btn sf-btn--outline mt-6"
                onClick={() => {
                  setOpenLesson(firstPreview.id)
                  setJumpTo(firstPreview.id)
                }}
              >
                Học thử một bài
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 sm:px-6 lg:grid-cols-[1fr_22rem] lg:gap-12">
        <aside aria-label="Đăng ký khóa học" className="relative -mt-4 lg:order-2 lg:-mt-64">
          <Ticket
            className="lg:sticky lg:top-24"
            stub={
              <>
                <CoursePrice course={course} large />
                <BuyAction course={course} className="mt-4 w-full" />
                {!isFree(course.price) && !isSoldOut(course) && (
                  <p className="mt-3 text-sm text-slate-600">
                    Thanh toán bằng chuyển khoản sau khi gửi phiếu đăng ký.
                  </p>
                )}
              </>
            }
          >
            <CourseCover course={course} className="aspect-[5/2] rounded-xl" />
            <CourseFacts course={course} className="mt-5 flex-col text-base" />
            {course.teacher_name && (
              <p className="mt-4 border-t border-slate-200 pt-4">
                Giáo viên: <span className="font-semibold text-primary-900">{course.teacher_name}</span>
              </p>
            )}
          </Ticket>
        </aside>

        <div className="min-w-0 space-y-12 lg:order-1 lg:pt-10">
          {outcomes.length > 0 && (
            <section>
              <h2 className="text-2xl font-semibold">Học xong bạn làm được gì</h2>
              <ul className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                {outcomes.map((outcome) => (
                  <li key={outcome} className="flex gap-3">
                    <Check className="mt-1 h-5 w-5 shrink-0 text-primary-600" aria-hidden />
                    <span className="leading-relaxed">{outcome}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {description && (
            <section>
              <h2 className="mb-3 text-2xl font-semibold">Khóa học này dành cho ai, học những gì</h2>
              <RichContentViewer content={description} className="max-w-prose !text-[1.0625rem]" />
            </section>
          )}
          <section>
            <h2 className="mb-5 text-2xl font-semibold">Lộ trình {lessons.length > 0 && `${lessons.length} bài`}</h2>
            {lessons.length > 0 ? (
              <LessonList slug={course.slug} lessons={lessons} openId={openLesson} onToggle={setOpenLesson} />
            ) : (
              <p>Lộ trình chi tiết đang được hoàn thiện.</p>
            )}
          </section>
        </div>
      </div>

      {/* sticky trong khung nội dung nên tới cuối trang thanh tự nhường chỗ cho footer */}
      <div className="sticky bottom-0 z-30 flex items-center justify-between gap-4 border-t border-slate-300 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:hidden">
        <CoursePrice course={{ price: course.price }} />
        <BuyAction course={course} className="!px-5" />
      </div>
    </>
  )
}

export default function CourseDetailPage() {
  const { slug } = useParams()
  const { data: course, loading, error, reload } = useLoad(() => coursesService.getBySlug(slug), [slug])

  return (
    <StorefrontLayout title={course?.title || 'Khóa học'}>
      {loading ? (
        <div className="min-h-svh">
          <LoadingSpinner message="Đang mở khóa học…" />
        </div>
      ) : course ? (
        <CourseDetail key={course.slug} course={course} />
      ) : (
        <CourseNotFound error={error} onRetry={reload} />
      )}
    </StorefrontLayout>
  )
}
