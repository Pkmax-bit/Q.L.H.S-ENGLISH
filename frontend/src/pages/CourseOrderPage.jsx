import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, Copy, KeyRound, RefreshCw } from 'lucide-react'
import coursesService from '../services/courses.service'
import Button from '../components/common/Button'
import EmptyState from '../components/common/EmptyState'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { LeafBurst } from '../components/storefront/Foliage'
import StorefrontLayout from '../components/storefront/StorefrontLayout'
import { LoadError, Ticket } from '../components/storefront/CourseBits'
import { accountPath, priceLabel } from '../components/storefront/courseUtils'
import { useAuth } from '../hooks/useAuth'
import { formatTime } from '../utils/formatDate'

const POLL_MS = 15000
// Khoảng 15 phút tự kiểm tra; sau đó khách bấm nút hoặc quay lại tab để kiểm tra tiếp
const MAX_POLLS = 60

function useOrder(code) {
  const token = coursesService.getOrderToken(code)
  const [state, setState] = useState({ order: null, error: null, checkedAt: null })
  const [checking, setChecking] = useState(false)

  // Chỉ nút bấm tay mới hiện đang tải: khóa nút theo nhịp tự làm mới sẽ làm mất tiêu điểm bàn phím
  const check = useCallback(async () => {
    try {
      const res = await coursesService.trackOrder(code, token)
      setState({ order: res.data.data, error: null, checkedAt: new Date() })
    } catch (error) {
      // Mất mạng giữa chừng vẫn giữ thông tin chuyển khoản trên màn hình
      setState((prev) => ({ ...prev, error }))
    }
  }, [code, token])

  const checkNow = async () => {
    setChecking(true)
    await check()
    setChecking(false)
  }

  useEffect(() => {
    if (token) check()
  }, [token, check])

  const pending = state.order?.status === 'pending'
  useEffect(() => {
    if (!pending) return undefined
    let polls = 0
    const timer = setInterval(() => {
      if (document.hidden) return
      polls += 1
      if (polls >= MAX_POLLS) clearInterval(timer)
      check()
    }, POLL_MS)
    const onVisible = () => !document.hidden && check()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [pending, check])

  return { ...state, token, checking, checkNow }
}

function CopyRow({ label, value, copyValue = value, strong = false }) {
  const [result, setResult] = useState('')

  useEffect(() => {
    if (!result) return undefined
    const timer = setTimeout(() => setResult(''), 2500)
    return () => clearTimeout(timer)
  }, [result])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(String(copyValue))
      setResult('Đã chép')
    } catch {
      setResult('Nhấn giữ để chép')
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-200 py-2.5 last:border-b-0">
      <div className="min-w-0">
        <dt className="text-sm text-slate-600">{label}</dt>
        <dd className={`break-words text-lg font-semibold ${strong ? 'text-amber-700' : 'text-slate-900'}`}>{value}</dd>
      </div>
      <dd className="shrink-0">
        <Button
          variant="outline"
          icon={result === 'Đã chép' ? Check : Copy}
          className="min-h-11"
          onClick={copy}
          aria-label={result ? undefined : `Sao chép ${label.toLowerCase()}`}
        >
          <span aria-live="polite">{result || 'Sao chép'}</span>
        </Button>
      </dd>
    </div>
  )
}

function Payment({ payment }) {
  const [qrFailed, setQrFailed] = useState(false)
  return (
    <section>
      <h2 className="text-2xl font-semibold">Chuyển khoản học phí</h2>
      <p className="mt-2 leading-relaxed">
        Mở ứng dụng ngân hàng và quét mã. Nếu đang dùng chính điện thoại này, bạn sao chép từng dòng bên dưới.
      </p>
      <div className="mt-5 grid gap-6 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-[15rem_1fr] sm:items-center sm:p-6">
        {payment.qr_url && !qrFailed ? (
          <img
            src={payment.qr_url}
            alt={`Mã QR chuyển ${priceLabel(payment.amount)} với nội dung ${payment.content}`}
            onError={() => setQrFailed(true)}
            className="mx-auto w-full max-w-60"
          />
        ) : (
          <p className="rounded-xl bg-slate-100 p-5 text-center">
            Chưa tải được mã QR. Bạn chuyển khoản theo thông tin bên cạnh, kết quả như nhau.
          </p>
        )}
        <dl className="min-w-0">
          <div className="border-b border-slate-200 pb-2.5">
            <dt className="text-sm text-slate-600">Ngân hàng và chủ tài khoản</dt>
            <dd className="text-lg font-semibold text-slate-900">{payment.bank_id}</dd>
            <dd className="font-medium text-slate-900">{payment.account_name}</dd>
          </div>
          <CopyRow label="Số tài khoản" value={payment.account_no} />
          <CopyRow label="Số tiền" value={priceLabel(payment.amount)} copyValue={payment.amount} strong />
          <CopyRow label="Nội dung" value={payment.content} />
        </dl>
      </div>
      <p className="mt-3 text-slate-700">Giữ nguyên nội dung chuyển khoản để trung tâm tìm đúng đơn của bạn.</p>
    </section>
  )
}

function OrderSteps({ status }) {
  const paid = status === 'paid'
  const steps = [
    { label: 'Đã nhận phiếu đăng ký', done: true },
    { label: paid ? 'Trung tâm đã xác nhận' : 'Chờ trung tâm xác nhận', done: paid },
    { label: 'Vào học', done: false },
  ]
  const current = steps.findIndex((s) => !s.done)
  return (
    <ol className="space-y-4">
      {steps.map(({ label, done }, i) => (
        <li key={label} aria-current={i === current ? 'step' : undefined} className="flex items-center gap-3">
          <span
            aria-hidden
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
              done
                ? 'sf-pop bg-primary-600 text-white'
                : i === current
                  ? 'border-2 border-primary-600 text-primary-700'
                  : 'border-2 border-slate-300 text-slate-600'
            }`}
          >
            {done ? <Check className="h-4 w-4" /> : i + 1}
          </span>
          <span className={i === current ? 'font-semibold text-slate-900' : 'text-slate-700'}>
            {label}
            {done && <span className="sr-only"> (xong)</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

const HEADINGS = {
  pending: 'Trung tâm đã nhận phiếu đăng ký',
  paid: 'Đăng ký thành công, vào học thôi!',
  cancelled: 'Đơn này đã được hủy',
}

function OrderBody({ order }) {
  const { user } = useAuth()
  if (order.status === 'paid') {
    return (
      <section>
        <p className="text-lg leading-relaxed">
          {user
            ? 'Bạn vào khu học tập để bắt đầu bài đầu tiên nhé.'
            : 'Đăng nhập bằng email bạn đã điền trong phiếu. Nếu chưa có mật khẩu, trung tâm sẽ gửi thông tin đăng nhập qua số điện thoại hoặc email của bạn.'}
        </p>
        <Link to={accountPath(user)} className="sf-btn sf-btn--primary mt-5">
          {user ? 'Vào học' : 'Đăng nhập để vào học'}
        </Link>
      </section>
    )
  }
  if (order.status === 'cancelled') {
    return (
      <section>
        <p className="text-lg leading-relaxed">
          Bạn đừng chuyển khoản cho đơn này nữa. Muốn học tiếp, bạn đăng ký lại từ trang khóa học.
        </p>
        <Link to={`/khoa-hoc/${order.course.slug}`} className="sf-btn sf-btn--primary mt-5">
          Mở lại trang khóa học
        </Link>
      </section>
    )
  }
  if (order.payment) return <Payment payment={order.payment} />
  return (
    <p className="text-lg leading-relaxed">
      Bạn chưa cần làm gì thêm. Trung tâm sẽ liên hệ qua số điện thoại bạn để lại để hướng dẫn bước tiếp theo.
    </p>
  )
}

function OrderView({ code }) {
  const { order, error, checkedAt, token, checking, checkNow } = useOrder(code)
  const status = error?.response?.status

  // Chỉ ăn mừng khi đơn đổi sang đã thanh toán ngay trước mắt khách, không lặp lại mỗi lần mở trang
  const [celebrating, setCelebrating] = useState(false)
  const lastStatus = useRef(null)
  useEffect(() => {
    if (lastStatus.current === 'pending' && order?.status === 'paid') setCelebrating(true)
    if (order) lastStatus.current = order.status
  }, [order])

  if (!token || (!order && [401, 403, 404].includes(status))) {
    return (
      <EmptyState
        icon={KeyRound}
        message="Không mở được đơn này. Đơn chỉ xem được trên trình duyệt bạn đã dùng để đăng ký."
        action={
          <Link to="/khoa-hoc" className="sf-btn sf-btn--primary">
            Xem khóa học
          </Link>
        }
      />
    )
  }
  if (!order) {
    return (
      <div className="min-h-svh">
        {error ? <LoadError error={error} onRetry={checkNow} /> : <LoadingSpinner message="Đang mở đơn…" />}
      </div>
    )
  }

  const pending = order.status === 'pending'
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
      {celebrating && <LeafBurst />}
      <div role="status">
        <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{HEADINGS[order.status]}</h1>
      </div>
      <div className="mt-7 grid items-start gap-9 lg:grid-cols-[1fr_20rem] lg:gap-12">
        <div className="min-w-0">
          <OrderBody order={order} />
        </div>
        <aside aria-label="Tình trạng đơn">
          <Ticket
            stub={
              <>
                <p>Học phí</p>
                <p className="text-2xl font-bold tabular-nums text-amber-700">{priceLabel(order.amount)}</p>
              </>
            }
          >
            <p className="text-sm text-slate-600">
              Mã đơn <span className="font-semibold text-slate-900">{order.code}</span>
            </p>
            <h2 className="mt-1 text-xl font-semibold leading-snug">{order.course.title}</h2>
            {order.status !== 'cancelled' && (
              <div className="mt-5 border-t border-slate-200 pt-5">
                <OrderSteps status={order.status} />
              </div>
            )}
          </Ticket>
          {pending && (
            <div className="mt-5">
              <Button variant="outline" icon={RefreshCw} loading={checking} className="min-h-12 w-full" onClick={checkNow}>
                Kiểm tra lại
              </Button>
              <p className="mt-2 text-sm text-slate-700">
                {error
                  ? 'Chưa cập nhật được, có thể do mạng. Thông tin trên trang vẫn đúng.'
                  : `Trang tự cập nhật, lần gần nhất lúc ${formatTime(checkedAt)}.`}{' '}
                Muốn xem lại sau, bạn lưu trang này và mở bằng đúng trình duyệt đang dùng.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

export default function CourseOrderPage() {
  const { code } = useParams()
  return (
    <StorefrontLayout calm title={`Đơn ${code}`}>
      <OrderView key={code} code={code} />
    </StorefrontLayout>
  )
}
