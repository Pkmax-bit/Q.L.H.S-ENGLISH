import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { email as checkEmail } from '../../utils/validators'
import Button from '../common/Button'
import Foliage from '../storefront/Foliage'
import FormField from '../storefront/FormField'
import StorefrontLayout from '../storefront/StorefrontLayout'
import { loadErrorMessage } from '../storefront/courseUtils'

// Chỉ có khi chạy dev: bản build thật bỏ hẳn cả danh sách lẫn mật khẩu mẫu
const QUICK_ACCOUNTS = import.meta.env.DEV
  ? [
      { label: 'Admin', email: 'admin@edu.com', password: 'admin123' },
      { label: 'Giáo viên', email: 'teacher1@edu.com', password: 'Test@123' },
      { label: 'Học sinh', email: 'student1@edu.com', password: 'Test@123' },
    ]
  : []

function loginErrorMessage(err) {
  const status = err.response?.status
  if (status === 401) return 'Email hoặc mật khẩu chưa đúng. Bạn kiểm tra lại nhé.'
  if (status === 403) return 'Tài khoản đang bị khóa. Bạn liên hệ trung tâm để được mở lại.'
  return loadErrorMessage(err)
}

export default function LoginForm() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()

  const signIn = async (credentials) => {
    setSubmitError('')
    setLoading(true)
    try {
      await login(credentials)
      navigate('/dashboard')
    } catch (err) {
      setSubmitError(loginErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    const email = form.email.trim()
    const found = {
      email: !email ? 'Bạn nhập email nhé.' : checkEmail(email) && 'Email chưa đúng, ví dụ đúng: ten@gmail.com',
      password: !form.password && 'Bạn nhập mật khẩu nhé.',
    }
    setErrors(found)
    const first = ['email', 'password'].find((name) => found[name])
    if (first) e.currentTarget.elements[first].focus()
    else signIn({ email, password: form.password })
  }

  const field = (name) => ({
    id: name,
    name,
    value: form[name],
    error: errors[name],
    onChange: (e) => {
      setForm({ ...form, [name]: e.target.value })
      setErrors({ ...errors, [name]: null })
    },
  })

  return (
    <StorefrontLayout title="Đăng nhập">
      <Foliage layers={['branch-right', 'shrub-left']} faint />
      <div className="relative mx-auto w-full max-w-md px-4 py-10 sm:py-16">
        <h1 className="text-3xl font-semibold">Đăng nhập</h1>
        <p className="mt-2 text-lg">Dùng tài khoản trung tâm đã cấp để vào lớp.</p>

        <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
          <FormField label="Email" type="email" autoComplete="username" {...field('email')} />
          <FormField
            label="Mật khẩu"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            className="pr-13"
            {...field('password')}
          >
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:text-slate-900"
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </FormField>
          {submitError && (
            <p role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 font-medium text-red-800">
              {submitError}
            </p>
          )}
          <Button type="submit" size="lg" loading={loading} className="min-h-12 w-full">
            Đăng nhập
          </Button>
        </form>

        <p className="mt-6">Quên mật khẩu? Bạn liên hệ trung tâm để được cấp lại.</p>
        <p>
          Chưa học ở đây?{' '}
          <Link to="/khoa-hoc" className="sf-link">
            Xem các khóa đang mở
          </Link>
        </p>

        {QUICK_ACCOUNTS.length > 0 && (
          <div className="mt-6 border-t border-slate-300 pt-5">
            <p className="mb-3 text-sm">Đăng nhập nhanh (Demo), chỉ hiện khi chạy dev</p>
            <div className="grid grid-cols-3 gap-2">
              {QUICK_ACCOUNTS.map(({ label, email, password }) => (
                <Button
                  key={label}
                  variant="outline"
                  disabled={loading}
                  className="min-h-11"
                  onClick={() => signIn({ email, password })}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </StorefrontLayout>
  )
}
