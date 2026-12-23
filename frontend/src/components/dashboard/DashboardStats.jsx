import { Users, GraduationCap, School, BookOpen, ClipboardList, Building2 } from 'lucide-react'
import StatStrip from './StatStrip'

export default function DashboardStats({ stats = {}, onNavigate }) {
  const pending = stats.pending_enrollments || 0
  return (
    <StatStrip
      items={[
        { label: 'Giáo viên', icon: Users, value: stats.teachers ?? stats.active_teachers ?? 0 },
        { label: 'Học sinh', icon: GraduationCap, value: stats.students ?? stats.active_students ?? 0 },
        { label: 'Lớp đang mở', icon: School, value: stats.classes ?? stats.active_classes ?? 0 },
        { label: 'Môn học', icon: BookOpen, value: stats.active_subjects ?? 0 },
        { label: 'Phòng học', icon: Building2, value: stats.total_facilities ?? 0 },
        {
          label: 'Yêu cầu nhập học',
          icon: ClipboardList,
          value: pending,
          attention: pending > 0,
          onClick: onNavigate && (() => onNavigate('/enrollment-requests')),
        },
      ]}
    />
  )
}
