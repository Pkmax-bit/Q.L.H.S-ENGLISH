import { useMemo, useState } from 'react'
import { BookCopy, BookOpen, CheckCircle2, ChevronDown, CirclePlay, FileText, Paperclip, Pencil, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import Button from '../common/Button'
import EmptyState from '../common/EmptyState'
import SearchBar from '../common/SearchBar'
import Select from '../common/Select'
import LessonRowMenu from './LessonRowMenu'
import {
  CURRICULUM_TRACKS, filterCurriculumUnits, groupLessonsIntoUnits, hasTcoCurriculum,
} from '../../utils/lessonCurriculum'

const VIDEO = { icon: CirclePlay, label: 'Video' }
const FILE = { icon: Paperclip, label: 'Tài liệu' }
const TEXT = { icon: FileText, label: 'Bài đọc' }
const CONTENT_TYPES = { text: TEXT, video: VIDEO, youtube: VIDEO, file: FILE, drive: FILE }

const STATUS_OPTIONS = [
  { value: 'published', label: 'Đã xuất bản' },
  { value: 'draft', label: 'Nháp' },
]

const lessonClassName = (lesson) => lesson.class?.name || lesson.class_name || ''
const lessonClassId = (lesson) => lesson.class_id || lesson.class?.id || ''

/** Bài ngoài giáo trình: nhiều lớp thì gom theo lớp, một lớp thì gom chung. */
function buildUnits(lessons, byClass) {
  return groupLessonsIntoUnits(lessons).flatMap((unit) => {
    if (unit.key !== 'other') return [unit]
    if (!byClass) return [{ ...unit, topic: 'Bài học khác' }]
    const groups = new Map()
    unit.items.forEach((item) => {
      const id = lessonClassId(item.lesson)
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id).push(item)
    })
    return [...groups].map(([id, items]) => {
      const name = lessonClassName(items[0].lesson) || 'Chưa gắn lớp'
      return { ...unit, key: `class-${id}`, title: name, topic: name, items }
    })
  })
}

/**
 * Danh sách bài học gom theo unit.
 * Truyền `onEdit` thì hiện phần quản lý: lọc trạng thái, nhãn, nút Sửa.
 * `onDelete` và `onToggleTemplate` chỉ truyền khi người dùng có quyền.
 */
export default function LessonUnitSections({
  lessons = [],
  onItemClick,
  onEdit,
  onDelete,
  onToggleTemplate,
  busy = false,
  renderExtra,
  showClassName = false,
  progressMap = {},
  searchPlaceholder = 'Tìm bài học, unit, kỹ năng',
  emptyMessage = 'Chưa có bài học nào',
  emptyAction,
}) {
  const [filters, setFilters] = useState({ search: '', track: 'all', classId: '', status: '' })
  const [toggled, setToggled] = useState({}) // nhóm người dùng đã tự đóng/mở

  const { search, track, classId, status } = filters
  const isFiltering = Boolean(search.trim() || classId || status) || track !== 'all'
  const canManage = Boolean(onEdit)
  const hasCurriculum = useMemo(() => hasTcoCurriculum(lessons), [lessons])

  const classOptions = useMemo(() => {
    const names = new Map(lessons.map((lesson) => [lessonClassId(lesson), lessonClassName(lesson)]))
    return [...names]
      .filter(([id, name]) => id && name)
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi'))
  }, [lessons])

  const units = useMemo(() => {
    const matching = lessons.filter(
      (lesson) =>
        (!classId || lessonClassId(lesson) === classId) &&
        (!status || Boolean(lesson.is_published) === (status === 'published'))
    )
    return filterCurriculumUnits(buildUnits(matching, showClassName), { search, track })
  }, [lessons, showClassName, search, track, classId, status])

  const isOpen = (unit, index) => toggled[unit.key] ?? (isFiltering || index === 0)
  const allOpen = units.length > 0 && units.every(isOpen)

  const setFilter = (name, value) => {
    setFilters((prev) => ({ ...prev, [name]: value }))
    setToggled({}) // lọc mới thì mở sẵn mọi nhóm có kết quả
  }

  if (lessons.length === 0) {
    return (
      <div className="app-card">
        <EmptyState icon={BookOpen} message={emptyMessage} action={emptyAction} />
      </div>
    )
  }

  const menuItems = (lesson) =>
    [
      onToggleTemplate && {
        label: lesson.is_template ? 'Bỏ đánh dấu mẫu' : 'Đánh dấu làm mẫu',
        icon: BookCopy,
        disabled: busy,
        onClick: () => onToggleTemplate(lesson),
      },
      onDelete && { label: 'Xóa bài học', icon: Trash2, danger: true, onClick: () => onDelete(lesson) },
    ].filter(Boolean)

  return (
    <div className="space-y-4">
      <div className="app-card space-y-3 p-3">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="flex-1 [&>div]:max-w-none [&_svg]:z-10 [&_input]:min-h-11 [&_input]:rounded-xl">
            <SearchBar value={search} onChange={(value) => setFilter('search', value)} placeholder={searchPlaceholder} />
          </div>
          {(canManage || showClassName) && (
            <div className="flex gap-3">
              {showClassName && classOptions.length > 1 && (
                <div className="min-w-0 flex-1 md:w-52 md:flex-none">
                  <Select
                    aria-label="Lọc theo lớp"
                    placeholder="Tất cả lớp"
                    options={classOptions}
                    value={classId}
                    onChange={(e) => setFilter('classId', e.target.value)}
                    className="min-h-11 truncate rounded-xl"
                  />
                </div>
              )}
              {canManage && (
                <div className="min-w-0 flex-1 md:w-48 md:flex-none">
                  <Select
                    aria-label="Lọc theo trạng thái"
                    placeholder="Tất cả trạng thái"
                    options={STATUS_OPTIONS}
                    value={status}
                    onChange={(e) => setFilter('status', e.target.value)}
                    className="min-h-11 truncate rounded-xl"
                  />
                </div>
              )}
            </div>
          )}
        </div>
        {(hasCurriculum || units.length > 1) && (
          <div className="flex flex-wrap items-center gap-2">
            {hasCurriculum && CURRICULUM_TRACKS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={track === item.id}
                onClick={() => setFilter('track', item.id)}
                className={clsx(
                  'min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                  track === item.id
                    ? 'border-primary-600 bg-primary-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-primary-300'
                )}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setToggled(Object.fromEntries(units.map((unit) => [unit.key, !allOpen])))}
              className="ml-auto min-h-11 rounded-xl px-3 text-sm font-semibold text-primary-700 hover:bg-primary-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
            >
              {allOpen ? 'Thu gọn tất cả' : 'Mở tất cả'}
            </button>
          </div>
        )}
      </div>

      {units.length === 0 ? (
        <div className="app-card">
          <EmptyState
            message="Không có bài học khớp bộ lọc."
            action={
              <Button
                variant="outline"
                className="min-h-11"
                onClick={() => {
                  setFilters({ search: '', track: 'all', classId: '', status: '' })
                  setToggled({})
                }}
              >
                Bỏ bộ lọc
              </Button>
            }
          />
        </div>
      ) : (
        units.map((unit, index) => {
          const open = isOpen(unit, index)
          return (
            // z-10 khi menu mở: thẻ có backdrop-filter nên thẻ sau sẽ đè lên menu
            <section key={unit.key} className="app-card relative has-[[role=menu]]:z-10">
              <h2>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setToggled((prev) => ({ ...prev, [unit.key]: !open }))}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left hover:bg-primary-50/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:px-5"
                >
                  <ChevronDown
                    className={clsx(
                      'h-5 w-5 shrink-0 text-primary-600 transition-transform motion-reduce:transition-none',
                      !open && '-rotate-90'
                    )}
                  />
                  <span className="min-w-0 break-words text-lg font-semibold">
                    {unit.unit != null && `${unit.title} – `}
                    {unit.topic}
                  </span>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 font-sans text-sm font-medium tracking-normal text-slate-600">
                    {unit.items.length} bài
                  </span>
                  {unit.unit != null && (
                    <span className="ml-auto hidden shrink-0 font-sans text-sm font-medium tracking-normal text-slate-600 sm:inline">
                      {unit.skill}
                    </span>
                  )}
                </button>
              </h2>

              {open && (
                <ul className="divide-y divide-slate-100 px-4 pb-2 sm:px-5">
                  {unit.items.map((item, idx) => {
                    const { lesson } = item
                    const menu = menuItems(lesson)
                    return (
                      <li key={lesson.id} className="flex flex-wrap items-center gap-x-3 py-3">
                        <button
                          type="button"
                          onClick={() => onItemClick?.(lesson)}
                          className="group flex min-h-11 min-w-0 flex-1 basis-60 items-center gap-3 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                        >
                          <LessonSummary
                            item={item}
                            number={lesson.order_index ?? idx + 1}
                            className={showClassName ? lessonClassName(lesson) : ''}
                            progress={progressMap[lesson.id]?.status}
                            extra={renderExtra?.(lesson)}
                          />
                        </button>
                        {canManage && (
                          <div className="ml-auto flex items-center gap-2">
                            {lesson.is_template && <Pill>Mẫu</Pill>}
                            <Pill active={lesson.is_published}>{lesson.is_published ? 'Đã xuất bản' : 'Nháp'}</Pill>
                            <Button
                              variant="secondary"
                              icon={Pencil}
                              className="min-h-11"
                              aria-label={`Sửa ${lesson.title}`}
                              onClick={() => onEdit(lesson)}
                            >
                              Sửa
                            </Button>
                            {menu.length > 0 && <LessonRowMenu label={`Việc khác với ${lesson.title}`} items={menu} />}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })
      )}
    </div>
  )
}

function LessonSummary({ item, number, className, progress, extra }) {
  const { icon: Icon, label } = CONTENT_TYPES[item.lesson.content_type] || TEXT
  const details = [item.unit != null && item.kind, className, label].filter(Boolean).join(' · ')
  return (
    <>
      <span className="w-6 shrink-0 text-center text-sm font-semibold tabular-nums text-slate-600">{number}</span>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-semibold text-slate-900 group-hover:text-primary-700">
          {item.shortTitle}
        </span>
        <span className="flex flex-wrap items-center gap-x-2 text-sm text-slate-600">
          {details}
          {progress === 'completed' && (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" /> Xong
            </span>
          )}
          {progress === 'in_progress' && <span className="font-semibold text-primary-700">Đang học</span>}
        </span>
        {extra}
      </span>
    </>
  )
}

function Pill({ active = false, children }) {
  return (
    <span
      className={clsx(
        'whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold',
        active ? 'bg-primary-50 text-primary-700' : 'bg-slate-100 text-slate-700'
      )}
    >
      {children}
    </span>
  )
}
