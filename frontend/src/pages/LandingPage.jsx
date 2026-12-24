import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import coursesService from '../services/courses.service'
import EmptyState from '../components/common/EmptyState'
import Foliage from '../components/storefront/Foliage'
import Reveal from '../components/storefront/Reveal'
import StorefrontLayout from '../components/storefront/StorefrontLayout'
import {
  CourseCover, CourseFacts, CourseGrid, CourseGridSkeleton, CoursePrice, LoadError, Ticket,
} from '../components/storefront/CourseBits'
import { useLoad } from '../components/storefront/useLoad'

/** Ảnh minh họa, có thể thay bằng ảnh thật của trung tâm */
const STUDY_IMAGE =
  'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=1000&q=75&auto=format&fit=crop'

const STEPS = [
  { title: 'Chọn khóa hợp với bạn', text: 'Lọc theo trình độ hoặc chủ đề, xem trước lộ trình từng bài.' },
  { title: 'Điền phiếu đăng ký', text: 'Chỉ cần họ tên, số điện thoại và email. Không phải tạo tài khoản trước.' },
  { title: 'Chuyển khoản bằng mã QR', text: 'Số tiền và nội dung đã điền sẵn trong mã, bạn chỉ việc quét.' },
  { title: 'Vào học', text: 'Trung tâm xác nhận xong, bạn đăng nhập và bắt đầu bài đầu tiên.' },
]

const METHODS = [
  { title: 'Biết trước mình sẽ học gì', text: 'Mỗi khóa chia thành từng bài rõ ràng, học đến đâu thấy tiến độ đến đó.' },
  { title: 'Luyện TOEIC sát phòng thi', text: 'Làm đề nghe, đọc mô phỏng ngay trên hệ thống để quen áp lực thời gian.' },
  { title: 'Phụ huynh cùng theo dõi', text: 'Bài tập và điểm số luôn có trên cổng học tập, xem được bằng điện thoại.' },
]

const FAQS = [
  {
    q: 'Tôi chưa biết trình độ của mình thì chọn khóa nào?',
    a: 'Xem phần trình độ và lộ trình trên trang khóa học, rồi thử một bài học thử nếu có. Vẫn phân vân, bạn cứ ghi vào ô ghi chú khi đăng ký để trung tâm tư vấn.',
  },
  {
    q: 'Có được học thử không?',
    a: 'Khóa nào có bài học thử sẽ có nhãn "Học thử" ngay trong lộ trình. Bạn mở xem được liền, không cần đăng nhập.',
  },
  {
    q: 'Thanh toán bằng cách nào?',
    a: 'Sau khi gửi phiếu đăng ký, bạn nhận mã QR để chuyển khoản bằng ứng dụng ngân hàng. Nếu không quét được, trang có sẵn số tài khoản và nội dung để sao chép.',
  },
  {
    q: 'Chuyển khoản xong bao lâu thì được học?',
    a: 'Trung tâm kiểm tra từng khoản rồi xác nhận. Trang đơn hàng tự cập nhật khi có kết quả, bạn không phải gửi lại đơn.',
  },
  {
    q: 'Học trên điện thoại được không?',
    a: 'Được. Bạn mở bằng trình duyệt trên điện thoại, máy tính bảng hoặc máy tính, không cần cài thêm gì.',
  },
]

function HeroTicket({ course }) {
  if (!course) {
    return (
      <Ticket
        stub={
          <Link to="/khoa-hoc" className="sf-btn sf-btn--primary w-full">
            Xem khóa học
          </Link>
        }
      >
        <p className="font-display text-2xl font-semibold text-primary-900">Phiếu ghi danh</p>
        <p className="mt-2">Đăng ký chỉ cần ba thông tin:</p>
        <ul className="mt-4 space-y-3 text-lg font-medium text-primary-900">
          {['Họ và tên', 'Số điện thoại', 'Email'].map((label) => (
            <li key={label} className="border-b border-slate-300 pb-2">
              {label}
            </li>
          ))}
        </ul>
      </Ticket>
    )
  }
  return (
    <Ticket
      stub={
        <>
          <CoursePrice course={course} large />
          <Link to={`/khoa-hoc/${course.slug}`} className="sf-btn sf-btn--primary mt-4 w-full">
            Xem khóa này
          </Link>
        </>
      }
    >
      <CourseCover course={course} className="aspect-[2/1] rounded-xl" />
      {course.level && <p className="mt-4 text-sm font-semibold text-primary-700">{course.level}</p>}
      <h2 className="mt-1 text-2xl font-semibold leading-snug">{course.title}</h2>
      <CourseFacts course={course} className="mt-3" />
    </Ticket>
  )
}

export default function LandingPage() {
  const { data, loading, error, reload } = useLoad(coursesService.getAll)
  const courses = data || []
  const more = courses.slice(1, 4)

  return (
    <StorefrontLayout>
      <section className="sf-meadow relative">
        <Foliage layers={['trees', 'branch-left', 'branch-right', 'shrub-left', 'shrub-right', 'grass']} falling />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-24 pt-12 sm:px-6 lg:grid-cols-[1.25fr_1fr] lg:gap-16 lg:pb-32 lg:pt-20">
          <div>
            <h1 className="sf-rise text-4xl font-bold leading-[1.22] sm:text-5xl sm:leading-[1.2] lg:text-[3.5rem] lg:leading-[1.2]">
              Học tiếng Anh từ nền tảng đến TOEIC, có giáo viên theo sát từng bài
            </h1>
            <p className="sf-rise mt-5 max-w-xl text-lg leading-relaxed text-slate-800" style={{ '--delay': '110ms' }}>
              Xem trước lộ trình, học thử rồi mới quyết định. Thấy hợp thì đăng ký ngay trên trang này.
            </p>
            <div className="sf-rise mt-8 flex flex-wrap gap-3" style={{ '--delay': '220ms' }}>
              <Link to="/khoa-hoc" className="sf-btn sf-btn--primary">
                Xem khóa học
              </Link>
              <a href="#cach-dang-ky" className="sf-btn sf-btn--outline">
                Cách đăng ký
              </a>
            </div>
          </div>
          {loading ? (
            <div className="h-[28rem] rounded-2xl bg-white/70 motion-safe:animate-pulse" aria-hidden />
          ) : (
            <div className="sf-rise">
              <HeroTicket course={courses[0]} />
            </div>
          )}
        </div>
      </section>

      {(loading || error || courses.length !== 1) && (
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="mb-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <h2 className="text-3xl font-semibold">{more.length ? 'Các khóa khác đang mở' : 'Khóa học đang mở'}</h2>
            {more.length > 0 && (
              <Link to="/khoa-hoc" className="sf-link">
                Xem tất cả {courses.length} khóa
              </Link>
            )}
          </div>
          {loading ? (
            <CourseGridSkeleton />
          ) : error ? (
            <LoadError error={error} onRetry={reload} />
          ) : more.length ? (
            <CourseGrid courses={more} headingLevel="h3" />
          ) : (
            <EmptyState message="Trung tâm đang chuẩn bị khóa mới. Bạn quay lại xem sau ít hôm nhé." />
          )}
        </section>
      )}

      <section className="sf-band relative">
        <Foliage layers={['edge-right']} />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-28">
          <Reveal>
            <img
              src={STUDY_IMAGE}
              alt="Nhóm học viên cùng làm bài quanh một chiếc bàn"
              width="1000"
              height="667"
              loading="lazy"
              className="aspect-[3/2] w-full rounded-2xl bg-primary-100 object-cover"
            />
          </Reveal>
          <Reveal delay={120}>
            <h2 className="text-3xl font-semibold">Học ở đây khác gì tự học?</h2>
            <dl className="mt-6 space-y-6">
              {METHODS.map(({ title, text }) => (
                <div key={title}>
                  <dt className="text-lg font-semibold text-primary-900">{title}</dt>
                  <dd className="mt-1 leading-relaxed">{text}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>

      <section id="cach-dang-ky" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 className="text-3xl font-semibold">Từ chọn khóa đến bài học đầu tiên</h2>
        <ol className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ title, text }, i) => (
            <Reveal as="li" key={title} delay={i * 90} className="flex gap-4 lg:block">
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-600 font-semibold text-white"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="text-lg font-semibold lg:mt-4">{title}</h3>
                <p className="mt-1 leading-relaxed">{text}</p>
              </div>
            </Reveal>
          ))}
        </ol>
      </section>

      <section id="hoi-dap" className="sf-band relative">
        <Foliage layers={['edge-left']} />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_2fr] lg:gap-16 lg:py-28">
          <h2 className="text-3xl font-semibold">Hỏi đáp trước khi đăng ký</h2>
          <div className="divide-y divide-slate-200 border-y border-slate-200">
            {FAQS.map(({ q, a }) => (
              <details key={q} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-semibold text-primary-900 [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown className="h-5 w-5 shrink-0 text-primary-600 group-open:rotate-180" aria-hidden />
                </summary>
                <p className="max-w-prose pb-5 leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section>
        <Reveal className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 pb-10 pt-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <h2 className="max-w-xl text-3xl font-semibold leading-snug">Tìm một khóa vừa sức và bắt đầu từ bài đầu tiên</h2>
          <Link to="/khoa-hoc" className="sf-btn sf-btn--primary">
            Xem khóa học
          </Link>
        </Reveal>
      </section>
    </StorefrontLayout>
  )
}
