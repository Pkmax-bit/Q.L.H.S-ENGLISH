import { useCallback } from 'react'
import {
  School, GraduationCap, BookOpen, ClipboardList, Clock, AlertTriangle,
  CheckCircle2, BarChart3, Trophy, FileCheck, UserPlus, ChevronRight,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import DashboardHero from '../components/dashboard/DashboardHero'
import DashboardStats from '../components/dashboard/DashboardStats'
import StatStrip from '../components/dashboard/StatStrip'
import RevenueChart from '../components/dashboard/RevenueChart'
import RecentActivity from '../components/dashboard/RecentActivity'
import LoadingSpinner from '../components/common/LoadingSpinner'
import { useFetch } from '../hooks/useFetch'
import { useAuth } from '../hooks/useAuth'
import api from '../services/api'
import shopService from '../services/shop.service'

function DashboardSection({ title, icon: Icon, children, action }) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg sm:text-xl font-semibold flex items-center gap-2">
          {Icon && <Icon className="h-5 w-5 text-primary-600" />}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function AlertBanner({ icon: Icon, title, subtitle, onClick }) {
  return (
    <button type="button" onClick={onClick} className="app-card-hover group flex w-full cursor-pointer items-center gap-4 p-4 text-left">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-primary-900">{title}</span>
        <span className="block text-sm text-slate-600">{subtitle}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-primary-600 transition-transform group-hover:translate-x-1" aria-hidden />
    </button>
  )
}

function ClassGrid({ classes, onSelect }) {
  if (!classes?.length) return <p className="app-card p-6 text-center text-slate-600">Chưa có lớp nào.</p>
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {classes.map((cls) => (
        <button
          key={cls.id}
          type="button"
          onClick={() => onSelect(cls.id)}
          className="app-card-hover group flex flex-col p-5 text-left"
        >
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-semibold leading-snug text-primary-900 transition-colors group-hover:text-primary-600">
              {cls.name}
            </h3>
            <ChevronRight className="mt-0.5 h-5 w-5 shrink-0 text-primary-600 transition-transform group-hover:translate-x-1" />
          </div>
          {cls.teacher_name && (
            <p className="mt-2 text-sm text-slate-600">GV: {cls.teacher_name}</p>
          )}
          {cls.max_students != null && (
            <p className="mt-1 text-sm text-slate-600">Sĩ số tối đa: {cls.max_students}</p>
          )}
        </button>
      ))}
    </div>
  )
}

function DeadlineList({ deadlines }) {
  if (!deadlines?.length) return null
  return (
    <div className="space-y-2">
      {deadlines.map((d) => {
        const daysLeft = Math.ceil((new Date(d.due_date) - new Date()) / (1000 * 60 * 60 * 24))
        const urgent = daysLeft <= 1
        const soon = daysLeft <= 3
        return (
          <div
            key={d.id}
            className="app-card flex items-center justify-between gap-3 p-4"
          >
            <div className="flex items-center gap-3 min-w-0">
              <ClipboardList className="h-5 w-5 shrink-0 text-primary-600" />
              <span className="truncate font-medium text-primary-900">{d.title}</span>
            </div>
            <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${
              urgent ? 'bg-red-50 text-red-700' : soon ? 'bg-amber-100 text-amber-800' : 'bg-primary-50 text-primary-700'
            }`}>
              {daysLeft <= 0 ? 'Hôm nay!' :
               daysLeft === 1 ? 'Ngày mai' :
               `Còn ${daysLeft} ngày`}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'admin'
  const isTeacher = user?.role === 'teacher'
  const isStudent = user?.role === 'student'

  const fetchAdminDash = useCallback(
    () => (isAdmin ? api.get('/dashboard/stats') : Promise.resolve({ data: null })),
    [isAdmin]
  )
  const { data: adminStats, loading: adminLoading } = useFetch(fetchAdminDash)

  const fetchActivity = useCallback(
    () => (isAdmin ? api.get('/dashboard/recent-activity') : Promise.resolve({ data: null })),
    [isAdmin]
  )
  const { data: activityData } = useFetch(fetchActivity)

  const fetchTeacherDash = useCallback(
    () => (isTeacher ? api.get('/dashboard/teacher') : Promise.resolve({ data: null })),
    [isTeacher]
  )
  const { data: teacherData, loading: teacherLoading } = useFetch(fetchTeacherDash)

  const fetchStudentDash = useCallback(
    () => (isStudent ? api.get('/dashboard/student') : Promise.resolve({ data: null })),
    [isStudent]
  )
  const { data: studentData, loading: studentLoading } = useFetch(fetchStudentDash)

  const fetchWallet = useCallback(
    () => (isStudent ? shopService.getWallet() : Promise.resolve({ data: null })),
    [isStudent]
  )
  const { data: wallet } = useFetch(fetchWallet)

  const loading = adminLoading || teacherLoading || studentLoading
  if (loading) return <LoadingSpinner message="Đang tải tổng quan..." />

  const streak = isStudent ? studentData?.streak : isTeacher ? teacherData?.streak : null

  return (
    <div className="max-w-[1280px] mx-auto space-y-6 animate-fade-in">
      <DashboardHero user={user} streak={streak} wallet={wallet} />

      {/* ===== ADMIN ===== */}
      {isAdmin && (
        <>
          {(adminStats?.pending_enrollments || 0) > 0 && (
            <AlertBanner
              icon={UserPlus}
              title={`${adminStats.pending_enrollments} yêu cầu nhập học chờ duyệt`}
              subtitle="Nhấn để xem và phê duyệt"
              onClick={() => navigate('/enrollment-requests')}
            />
          )}

          <DashboardSection title="Chỉ số tổng quan" icon={BarChart3}>
            <DashboardStats stats={adminStats || {}} onNavigate={navigate} />
          </DashboardSection>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <RevenueChart
              data={adminStats?.revenueChart || []}
              income={adminStats?.revenue ?? adminStats?.monthly_income ?? 0}
              net={adminStats?.monthly_net ?? 0}
            />
            <RecentActivity activities={activityData || []} />
          </div>
        </>
      )}

      {/* ===== TEACHER ===== */}
      {isTeacher && teacherData && (
        <>
          {teacherData.stats?.pending_grading > 0 && (
            <AlertBanner
              icon={AlertTriangle}
              title={`Có ${teacherData.stats.pending_grading} bài nộp chờ chấm điểm`}
              subtitle="Nhấn để vào trang chấm bài"
              onClick={() => navigate('/submissions')}
            />
          )}

          <StatStrip
            items={[
              { label: 'Lớp đang dạy', value: teacherData.stats?.classes || 0, icon: School, onClick: () => navigate('/classes') },
              { label: 'Học sinh', value: teacherData.stats?.students || 0, icon: GraduationCap },
              { label: 'Bài học', value: teacherData.stats?.lessons || 0, icon: BookOpen },
              { label: 'Bài tập', value: teacherData.stats?.assignments || 0, icon: ClipboardList },
              {
                label: 'Chờ chấm',
                value: teacherData.stats?.pending_grading || 0,
                icon: FileCheck,
                attention: teacherData.stats?.pending_grading > 0,
                onClick: () => navigate('/submissions'),
              },
              {
                label: 'Yêu cầu thêm HS',
                value: teacherData.stats?.pending_requests || 0,
                icon: UserPlus,
                attention: teacherData.stats?.pending_requests > 0,
                onClick: () => navigate('/enrollment-requests'),
              },
            ]}
          />

          <DashboardSection title="Lớp đang dạy" icon={School}>
            <ClassGrid classes={teacherData.classes} onSelect={(id) => navigate(`/classes/${id}`)} />
          </DashboardSection>
        </>
      )}

      {/* ===== STUDENT ===== */}
      {isStudent && studentData && (
        <>
          {studentData.stats?.todo_assignments > 0 && (
            <AlertBanner
              icon={Clock}
              title={`Bạn còn ${studentData.stats.todo_assignments} bài tập chưa làm`}
              subtitle="Nhấn để xem danh sách bài tập"
              onClick={() => navigate('/my-assignments')}
            />
          )}

          <StatStrip
            items={[
              { label: 'Lớp tham gia', value: studentData.stats?.classes || 0, icon: School, onClick: () => navigate('/learning') },
              { label: 'Tổng bài tập', value: studentData.stats?.total_assignments || 0, icon: ClipboardList },
              {
                label: 'Chưa làm',
                value: studentData.stats?.todo_assignments || 0,
                icon: Clock,
                attention: studentData.stats?.todo_assignments > 0,
                onClick: () => navigate('/my-assignments'),
              },
              { label: 'Đã nộp', value: studentData.stats?.completed_assignments || 0, icon: CheckCircle2, onClick: () => navigate('/my-grades') },
              { label: 'Đã chấm', value: studentData.stats?.graded_count || 0, icon: Trophy },
              { label: 'Điểm trung bình', value: studentData.stats?.avg_score ?? '—', icon: BarChart3 },
            ]}
          />

          {studentData.upcoming_deadlines?.length > 0 && (
            <DashboardSection title="Sắp hết hạn" icon={Clock}>
              <DeadlineList deadlines={studentData.upcoming_deadlines} />
            </DashboardSection>
          )}

          <DashboardSection title="Lớp của tôi" icon={BookOpen}>
            <ClassGrid classes={studentData.classes} onSelect={(id) => navigate(`/classes/${id}`)} />
          </DashboardSection>
        </>
      )}
    </div>
  )
}
