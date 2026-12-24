import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigationType } from 'react-router-dom'
import { GraduationCap, Menu, X } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { accountPath } from './courseUtils'
import Foliage from './Foliage'

const SITE_NAME = 'Q.L.H.S English'
const NAV = [
  { to: '/khoa-hoc', label: 'Khóa học' },
  { to: '/#cach-dang-ky', label: 'Cách đăng ký' },
  { to: '/#hoi-dap', label: 'Hỏi đáp' },
]

function Logo({ light = false }) {
  return (
    <Link to="/" className="flex min-h-11 items-center gap-2.5 rounded-lg">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-600" aria-hidden>
        <GraduationCap className="h-5 w-5 text-white" />
      </span>
      <span className={`font-display whitespace-nowrap text-lg font-semibold leading-none sm:text-xl ${light ? 'text-white' : 'text-primary-900'}`}>{SITE_NAME}</span>
    </Link>
  )
}

function AccountLink({ className = '' }) {
  const { user } = useAuth()
  return (
    <Link to={accountPath(user)} className={`sf-btn sf-btn--primary !min-h-11 !px-3.5 ${className}`}>
      {user ? 'Vào học' : 'Đăng nhập'}
    </Link>
  )
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname, hash } = useLocation()

  useEffect(() => setMenuOpen(false), [pathname, hash])

  const linkClass = ({ isActive }) =>
    `flex min-h-11 items-center rounded-lg px-3 font-medium hover:bg-primary-50 hover:text-primary-800 ${
      isActive ? 'text-primary-700' : 'text-slate-700'
    }`
  const links = NAV.map(({ to, label }) =>
    to.includes('#') ? (
      <Link key={to} to={to} className={linkClass({ isActive: false })}>
        {label}
      </Link>
    ) : (
      <NavLink key={to} to={to} className={linkClass}>
        {label}
      </NavLink>
    )
  )

  return (
    <header
      className="sticky top-0 z-40 border-b border-slate-200 bg-white"
      onKeyDown={(e) => e.key === 'Escape' && setMenuOpen(false)}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 md:flex">
          {links}
          <AccountLink className="ml-3" />
        </nav>
        <div className="flex items-center gap-1 md:hidden">
          <AccountLink className="text-sm" />
          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-700"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="menu-di-dong"
            aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
          >
            {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav id="menu-di-dong" aria-label="Menu" className="border-t border-slate-200 px-2 py-2 md:hidden">
          {links}
        </nav>
      )}
    </header>
  )
}

function Footer({ still }) {
  return (
    <footer>
      <div className="sf-grassline">
        <Foliage layers={['ground-back', 'ground']} still={still} />
      </div>
      <div className="sf-ground">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <Logo light />
            <p className="mt-2 text-sm">
              © {new Date().getFullYear()} {SITE_NAME}, trung tâm Anh ngữ.
            </p>
          </div>
          <nav aria-label="Liên kết cuối trang" className="-mx-3 flex flex-wrap">
            {NAV.map(({ to, label }) => (
              <Link key={to} to={to} className="flex min-h-11 items-center px-3 hover:text-white">
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  )
}

/**
 * Khung chung của các trang công khai: tiêu đề tab, vị trí cuộn, đầu trang và cuối trang.
 * `calm` cho trang điền phiếu và quét QR: cây cỏ đứng yên để khách tập trung.
 */
export default function StorefrontLayout({ title, calm = false, children }) {
  const { pathname, hash } = useLocation()
  const navigationType = useNavigationType()

  useEffect(() => {
    const previous = document.title
    if (title) document.title = `${title} | ${SITE_NAME}`
    return () => {
      document.title = previous
    }
  }, [title])

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else if (navigationType !== 'POP') window.scrollTo(0, 0)
  }, [pathname, hash, navigationType])

  return (
    <div className="storefront flex min-h-screen flex-col">
      <a
        href="#noi-dung"
        className="sr-only z-50 rounded-lg bg-white px-4 py-3 font-semibold text-primary-800 focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Đến nội dung chính
      </a>
      <Header />
      {/* Không dùng thẻ <main>: index.css phủ kính mờ lên mọi .bg-white và ô nhập nằm trong main */}
      <div role="main" id="noi-dung" tabIndex={-1} className="sf-page-in relative flex-1 outline-none">
        {children}
      </div>
      <Footer still={calm} />
    </div>
  )
}
