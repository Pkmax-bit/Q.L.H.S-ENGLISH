import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import coursesService from '../services/courses.service'
import Button from '../components/common/Button'
import EmptyState from '../components/common/EmptyState'
import LoadingSpinner from '../components/common/LoadingSpinner'
import CourseNotFound from '../components/storefront/CourseNotFound'
import FormField from '../components/storefront/FormField'
import StorefrontLayout from '../components/storefront/StorefrontLayout'
import { CourseFacts, CoursePrice, Ticket } from '../components/storefront/CourseBits'
import { isFree, isSoldOut, loadErrorMessage } from '../components/storefront/courseUtils'
import { useLoad } from '../components/storefront/useLoad'
import { useAuth } from '../hooks/useAuth'
import { email as checkEmail, phone as checkPhone } from '../utils/validators'

const FIELDS = ['full_name', 'phone', 'email', 'note']
const cleanPhone = (value) => value.replace(/[\s.\-()]/g, '')

const VALIDATORS = {
  full_name: (v) => (v.trim().length < 2 ? 'Bạn nhập họ và tên nhé.' : null),
  phone: (v) =>
    !v.trim()
      ? 'Bạn nhập số điện thoại để trung tâm liên hệ.'
      : checkPhone(cleanPhone(v)) && 'Số điện thoại gồm 10 số, bắt đầu bằng 0. Bạn kiểm tra lại nhé.',
  email: (v) =>
    !v.trim()
      ? 'Bạn nhập email để nhận thông tin vào học.'
      : checkEmail(v.trim()) && 'Email chưa đúng, ví dụ đúng: ten@gmail.com',
  note: () => null,
}

/** Backend trả lỗi dạng "phone must be ...": gắn về đúng ô, bỏ phần tiếng Anh. */
function serverFieldErrors(err) {
  const list = err.response?.data?.data?.errors
  if (!Array.isArray(list)) return {}
  const messages = {
    full_name: 'Họ và tên chưa hợp lệ.',
    phone: 'Số điện thoại chưa hợp lệ.',
    email: 'Email chưa hợp lệ.',
    note: 'Ghi chú quá dài hoặc chưa hợp lệ.',
  }
  return Object.fromEntries(
    list.map((text) => String(text).split(' ')[0]).filter((f) => messages[f]).map((f) => [f, messages[f]])
  )
}

function submitErrorMessage(err) {
  if (err.response?.status === 409) {
    return err.response.data?.message || 'Khóa này vừa hết chỗ hoặc bạn đã đăng ký trước đó.'
  }
  if (err.response?.status === 404) return 'Khóa học này vừa đóng đăng ký.'
  return loadErrorMessage(err, 'Chưa gửi được phiếu đăng ký. Thông tin bạn điền vẫn còn, bạn bấm gửi lại nhé.')
}

function CheckoutForm({ course }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const formRef = useRef(null)
  const sending = useRef(false)
  const [edits, setEdits] = useState({})
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [loading, setLoading] = useState(false)

  const valueOf = (field) => edits[field] ?? user?.[field] ?? ''

  const field = (name) => ({
    id: name,
    name,
    value: valueOf(name),
    error: errors[name],
    onChange: (e) => {
      const { value } = e.target
      setEdits((prev) => ({ ...prev, [name]: value }))
      if (errors[name]) setErrors((prev) => ({ ...prev, [name]: VALIDATORS[name](value) }))
    },
    onBlur: () => {
      if (valueOf(name)) setErrors((prev) => ({ ...prev, [name]: VALIDATORS[name](valueOf(name)) }))
    },
  })

  const showErrors = (found) => {
    setErrors(found)
    const first = FIELDS.find((name) => found[name])
    if (first) formRef.current?.elements[first]?.focus()
    return Boolean(first)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    // ref chứ không phải state: hai cú bấm liền nhau chạy trước khi React kịp vẽ lại
    if (sending.current) return
    setSubmitError('')
    if (showErrors(Object.fromEntries(FIELDS.map((name) => [name, VALIDATORS[name](valueOf(name))])))) return

    sending.current = true
    setLoading(true)
    try {
      const note = valueOf('note').trim()
      const res = await coursesService.createOrder(course.slug, {
        full_name: valueOf('full_name').trim(),
        phone: cleanPhone(valueOf('phone')),
        email: valueOf('email').trim(),
        ...(note && { note }),
      })
      const order = res.data.data
      coursesService.saveOrderToken(order.code, order.access_token)
      navigate(`/don-hang/${encodeURIComponent(order.code)}`, { replace: true })
    } catch (err) {
      sending.current = false
      setLoading(false)
      if (!showErrors(serverFieldErrors(err))) setSubmitError(submitErrorMessage(err))
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-5">
      <FormField label="Họ và tên học viên" type="text" autoComplete="name" maxLength={100} {...field('full_name')} />
      <FormField label="Số điện thoại" type="tel" autoComplete="tel" maxLength={20} {...field('phone')} />
      <FormField
        label="Email"
        hint="Dùng để vào học, bạn nhập email hay dùng nhất."
        type="email"
        autoComplete="email"
        maxLength={150}
        {...field('email')}
      />
      <FormField
        label="Ghi chú (không bắt buộc)"
        hint="Ví dụ: mục tiêu điểm, khung giờ rảnh, điều muốn được tư vấn."
        as="textarea"
        rows={3}
        maxLength={500}
        {...field('note')}
      />
      {submitError && (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 font-medium text-red-800">
          {submitError}
        </p>
      )}
      <Button type="submit" size="lg" loading={loading} className="min-h-12 w-full sm:w-auto">
        {loading ? 'Đang gửi…' : isFree(course.price) ? 'Gửi phiếu đăng ký' : 'Gửi phiếu và nhận mã thanh toán'}
      </Button>
    </form>
  )
}

function Checkout({ course }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-10">
      <Link to={`/khoa-hoc/${course.slug}`} className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2 text-primary-700">
        <ChevronLeft className="h-5 w-5" aria-hidden /> Về trang khóa học
      </Link>
      <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Đăng ký khóa học</h1>
      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_22rem] lg:gap-12">
        <aside aria-label="Khóa bạn chọn" className="lg:order-2">
          <Ticket
            stub={
              <>
                <p className="mb-1 font-semibold text-slate-800">Học phí</p>
                <CoursePrice course={course} large />
              </>
            }
          >
            <p className="text-sm font-semibold text-primary-700">Khóa bạn chọn</p>
            <h2 className="mt-1 text-xl font-semibold leading-snug">{course.title}</h2>
            <CourseFacts course={course} className="mt-3" />
          </Ticket>
        </aside>
        {isSoldOut(course) ? (
          <EmptyState
            message="Khóa này đã đủ học viên. Bạn chọn khóa khác giúp trung tâm nhé."
            action={
              <Link to="/khoa-hoc" className="sf-btn sf-btn--primary">
                Xem các khóa đang mở
              </Link>
            }
          />
        ) : (
          <CheckoutForm course={course} />
        )}
      </div>
    </div>
  )
}

export default function CourseCheckoutPage() {
  const { slug } = useParams()
  const { data: course, loading, error, reload } = useLoad(() => coursesService.getBySlug(slug), [slug])

  return (
    <StorefrontLayout calm title={course ? `Đăng ký ${course.title}` : 'Đăng ký khóa học'}>
      {loading ? (
        <div className="min-h-svh">
          <LoadingSpinner message="Đang mở phiếu đăng ký…" />
        </div>
      ) : course ? (
        <Checkout course={course} />
      ) : (
        <CourseNotFound error={error} onRetry={reload} />
      )}
    </StorefrontLayout>
  )
}
