import { useState } from 'react'
import { ClipboardList, PartyPopper, PencilLine, Search } from 'lucide-react'
import LoadingSpinner from '../components/common/LoadingSpinner'
import AssignmentRow from '../components/student/AssignmentRow'
import { ActionButton, LoadError } from '../components/student/LearningUi'
import { getDueInfo, getTodoAssignments, rowsOf, toSubmissionMap } from '../components/student/learning'
import { useLoad } from '../components/student/useLoad'
import assignmentsService from '../services/assignments.service'
import submissionsService from '../services/submissions.service'

const taskUrl = (assignment) => ({ ketqua } = {}) =>
  `/my-assignments/${assignment.id}${ketqua ? `?ketqua=${ketqua}` : ''}`

// shortcut: API trả tối đa 100 bài mới nhất, khi học sinh có hơn 100 bài thì phải phân trang
const loadHomework = async () => {
  const [assignments, submissions] = await Promise.all([
    assignmentsService.getAll({ is_published: 'true', limit: 100 }),
    submissionsService.getMy({ limit: 100 }),
  ])
  return { assignments: rowsOf(assignments), submissionMap: toSubmissionMap(rowsOf(submissions)) }
}

export default function MyAssignmentsPage() {
  const { data, error, loading, retry } = useLoad(loadHomework, 'my-assignments')
  const [tab, setTab] = useState('todo')
  const [search, setSearch] = useState('')

  if (loading) return <LoadingSpinner message="Đang tải bài tập..." />
  if (error) return <LoadError message="Chưa tải được bài tập. Bạn kiểm tra mạng rồi thử lại nhé." onRetry={retry} />

  const { assignments, submissionMap } = data
  const todo = getTodoAssignments(assignments, submissionMap)
  const done = assignments.filter((item) => submissionMap[item.id])
  const next = todo.find((item) => !getDueInfo(item.due_date)?.overdue) || todo[0]
  const nextDue = next && getDueInfo(next.due_date)

  const tabs = [
    { id: 'todo', label: 'Cần làm', items: todo },
    { id: 'done', label: 'Đã nộp', items: done },
    { id: 'all', label: 'Tất cả', items: assignments },
  ]
  const query = search.trim().toLowerCase()
  const items = tabs.find((item) => item.id === tab).items.filter((item) =>
    `${item.title} ${item.class_name || ''}`.toLowerCase().includes(query)
  )

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <h1 className="app-page-title">Bài tập của tôi</h1>

      {next && (
        <section className="app-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="min-w-0 flex-1">
            <p className="w-fit rounded-full bg-primary-100 px-3 py-1 text-sm font-semibold text-primary-800">Nên làm bài này trước</p>
            <h2 className="mt-2 text-xl font-semibold break-words">{next.title}</h2>
            <p className="mt-1 text-gray-700">
              {[next.class_name, next.question_count > 0 && `${next.question_count} câu`, next.time_limit_minutes && `${next.time_limit_minutes} phút`].filter(Boolean).join(' · ')}
            </p>
            {nextDue && <p className={`mt-1 text-sm font-semibold ${nextDue.overdue ? 'text-red-700' : 'text-amber-800'}`}>{nextDue.text}</p>}
          </div>
          <ActionButton to={taskUrl(next)()} className="min-h-12 px-7 text-base">
            <PencilLine className="h-4 w-4" aria-hidden /> Làm bài
          </ActionButton>
        </section>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Lọc bài tập" className="app-card flex gap-1 rounded-full! p-1">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-11 rounded-full px-3 text-sm font-semibold max-sm:flex-1 sm:px-5 ${
                tab === item.id ? 'bg-primary-600 text-white' : 'text-gray-700 hover:bg-primary-50'
              }`}
            >
              {item.label} {item.items.length}
            </button>
          ))}
        </div>
        <label className="relative block sm:w-64">
          <span className="sr-only">Tìm bài tập</span>
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm bài tập"
            className="min-h-11 w-full rounded-full border border-primary-200 bg-white pr-4 pl-11 text-base focus:border-primary-600 focus:outline-none"
          />
        </label>
      </div>

      {items.length > 0 ? (
        <ul className="app-card divide-y divide-primary-100 px-5 py-1 sm:px-6">
          {items.map((item) => (
            <AssignmentRow key={item.id} assignment={item} submission={submissionMap[item.id]} taskUrl={taskUrl(item)} showClass />
          ))}
        </ul>
      ) : (
        <EmptyList query={query} tab={tab} hasAny={assignments.length > 0} />
      )}
    </div>
  )
}

function EmptyList({ query, tab, hasAny }) {
  const allDone = !query && tab === 'todo' && hasAny
  const Icon = allDone ? PartyPopper : ClipboardList
  const text = query
    ? 'Không tìm thấy bài nào khớp.'
    : allDone
      ? 'Bạn đã làm hết bài tập rồi.'
      : tab === 'done' ? 'Bạn chưa nộp bài nào.' : 'Chưa có bài tập nào được giao.'
  return (
    <div className="app-card px-6 py-12 text-center">
      <Icon className="mx-auto h-10 w-10 text-primary-600" aria-hidden />
      <p className="mt-3 text-gray-700">{text}</p>
    </div>
  )
}
