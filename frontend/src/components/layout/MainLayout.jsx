import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'
import AppScene from './AppScene'
import Toast from '../common/Toast'
import MessengerDock from '../messenger/presentation/MessengerDock'
import { TourProvider } from '../../context/TourContext'
import { useAuth } from '../../hooks/useAuth'
import clsx from 'clsx'

export default function MainLayout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <TourProvider>
      <div className="app-scene-host relative min-h-screen bg-[var(--color-page-bg)]">
        {/* Hình nền / gradient */}
        <div
          className="fixed inset-0 pointer-events-none z-0"
          style={{
            backgroundImage: 'var(--bg-image, none)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundAttachment: 'fixed',
          }}
        />
        {/* Lớp phủ mờ */}
        <div
          className="fixed inset-0 pointer-events-none z-0"
          style={{ backgroundColor: 'var(--bg-overlay, rgba(0,0,0,0))' }}
        />
        {/* Cảnh theo vai trò khi không có hình nền. Chừa thanh bên để kính mờ ở đó khỏi vẽ lại từng khung hình */}
        <AppScene role={user?.role} className={collapsed ? 'lg:left-20' : 'lg:left-64'} />

        <div className="app-scene-text relative z-10 flex min-h-screen">
          <Sidebar
            collapsed={collapsed}
            setCollapsed={setCollapsed}
            mobileOpen={mobileOpen}
            setMobileOpen={setMobileOpen}
          />

          <div className={clsx('flex-1 flex flex-col min-w-0 transition-all duration-300', collapsed ? 'lg:ml-20' : 'lg:ml-64')}>
            <Header onMenuClick={() => setMobileOpen(true)} />
            <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
              <Outlet />
            </main>
          </div>
        </div>

        <Toast />
        {/* Đang chơi game thì khung chat che mất đáp án ở mép phải */}
        {!pathname.startsWith('/shop/play/') && <MessengerDock />}
      </div>
    </TourProvider>
  )
}
