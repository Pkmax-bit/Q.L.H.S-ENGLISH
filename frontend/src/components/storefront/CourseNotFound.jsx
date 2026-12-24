import { Link } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import EmptyState from '../common/EmptyState'
import { LoadError } from './CourseBits'

/** Trạng thái không mở được khóa: phân biệt khóa không còn với lỗi mạng. */
export default function CourseNotFound({ error, onRetry }) {
  if (error && error.response?.status !== 404) return <LoadError error={error} onRetry={onRetry} />
  return (
    <EmptyState
      icon={SearchX}
      message="Khóa học này không còn mở hoặc đường dẫn chưa đúng."
      action={
        <Link to="/khoa-hoc" className="sf-btn sf-btn--primary">
          Xem các khóa đang mở
        </Link>
      }
    />
  )
}
