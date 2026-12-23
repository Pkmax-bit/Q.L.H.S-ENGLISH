import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, ListTree } from 'lucide-react'
import SearchBar from '../common/SearchBar'
import {
  CURRICULUM_TRACKS, filterCurriculumUnits, groupLessonsIntoUnits, hasTcoCurriculum,
} from '../../utils/lessonCurriculum'

const SEARCH_FROM = 9
const STATUS_TEXT = { completed: 'Đã xong', in_progress: 'Đang học' }

/** Lộ trình bài học; trên điện thoại gập lại sau một nút. */
export default function LessonRoadmap({ lessons, progressMap, currentId, lessonUrl }) {
  const [expanded, setExpanded] = useState(false)
  const [search, setSearch] = useState('')
  const [track, setTrack] = useState('all')
  const [openUnits, setOpenUnits] = useState({})
  const listRef = useRef(null)

  const units = useMemo(() => groupLessonsIntoUnits(lessons), [lessons])
  const visibleUnits = filterCurriculumUnits(units, { search, track })
  const filtering = Boolean(search.trim()) || track !== 'all'
  const currentUnitKey = units.find((unit) => unit.items.some((item) => item.lesson.id === currentId))?.key
  const currentPosition = lessons.findIndex((lesson) => lesson.id === currentId) + 1
  const hasUnits = hasTcoCurriculum(lessons)

  // Đưa bài đang mở vào khung nhìn của danh sách, không cuộn cả trang.
  useEffect(() => {
    const list = listRef.current
    const item = list?.querySelector('[aria-current]')
    if (item) list.scrollTop += item.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 3
  }, [currentId, expanded])

  return (
    <div className="app-card p-3">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        aria-controls="lesson-roadmap"
        className="flex min-h-11 w-full items-center gap-2 px-2 text-left font-semibold text-gray-900 lg:hidden"
      >
        <ListTree className="h-5 w-5 shrink-0 text-primary-600" aria-hidden />
        <span className="flex-1">
          Lộ trình bài học{currentPosition > 0 && `: bài ${currentPosition}/${lessons.length}`}
        </span>
        <ChevronDown className={clsx('h-5 w-5 shrink-0', expanded && 'rotate-180')} aria-hidden />
      </button>
      <h2 className="hidden px-2 py-1 text-lg font-semibold lg:block">Lộ trình bài học</h2>

      <nav id="lesson-roadmap" aria-label="Lộ trình bài học" className={clsx('mt-2 lg:block', !expanded && 'hidden')}>
        {lessons.length >= SEARCH_FROM && (
          <div className="mb-3 space-y-2 [&_button]:min-h-11 [&_button]:min-w-11 [&_input]:min-h-11">
            <SearchBar value={search} onChange={setSearch} placeholder="Tìm bài học" />
            {hasUnits && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo kỹ năng">
                {CURRICULUM_TRACKS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTrack(item.id)}
                    aria-pressed={track === item.id}
                    className={clsx(
                      'rounded-lg px-2.5 text-sm font-medium',
                      track === item.id ? 'bg-primary-600 text-white' : 'text-gray-700 hover:bg-primary-50'
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div ref={listRef} className="max-h-[65vh] overflow-y-auto">
          {visibleUnits.length === 0 && <p className="px-2 py-4 text-sm text-gray-700">Không có bài nào khớp.</p>}
          {visibleUnits.map((unit) => {
            const open = !hasUnits || filtering || (openUnits[unit.key] ?? unit.key === currentUnitKey)
            const done = unit.items.filter((item) => progressMap[item.lesson.id]?.status === 'completed').length
            return (
              <section key={unit.key}>
                {hasUnits && (
                  <button
                    type="button"
                    onClick={() => setOpenUnits((prev) => ({ ...prev, [unit.key]: !open }))}
                    aria-expanded={open}
                    className="flex min-h-12 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-primary-50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-gray-900">{unit.title}</span>
                      {unit.unit != null && <span className="block text-sm text-gray-500">{unit.topic}</span>}
                    </span>
                    <span className="text-sm tabular-nums text-gray-500" aria-label={`Xong ${done} trên ${unit.items.length} bài`}>
                      {done}/{unit.items.length}
                    </span>
                    <ChevronDown className={clsx('h-4 w-4 shrink-0 text-gray-500', open && 'rotate-180')} aria-hidden />
                  </button>
                )}
                {open && (
                  <ol>
                    {unit.items.map((item) => (
                      <RoadmapItem
                        key={item.lesson.id}
                        item={item}
                        position={lessons.indexOf(item.lesson) + 1}
                        status={progressMap[item.lesson.id]?.status}
                        current={item.lesson.id === currentId}
                        to={lessonUrl(item.lesson.id)}
                        onOpen={() => setExpanded(false)}
                      />
                    ))}
                  </ol>
                )}
              </section>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

function RoadmapItem({ item, position, status, current, to, onOpen }) {
  return (
    <li className="relative before:absolute before:inset-y-0 before:left-[1.4375rem] before:w-0.5 before:bg-primary-100 first:before:top-1/2 last:before:bottom-1/2 only:before:hidden">
      <Link
        to={to}
        onClick={onOpen}
        aria-current={current ? 'page' : undefined}
        className={clsx(
          'relative flex min-h-12 items-center gap-3 rounded-lg px-2 py-1.5 text-sm',
          current ? 'bg-primary-100/70 font-semibold text-primary-900' : 'text-gray-700 hover:bg-primary-50'
        )}
      >
        <span
          aria-hidden
          className={clsx(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold tabular-nums',
            status === 'completed' && 'border-primary-600 bg-primary-600 text-white',
            status === 'in_progress' && 'border-amber-500 bg-amber-50 text-amber-900',
            !status && 'border-primary-200 bg-[#fff] text-gray-700'
          )}
        >
          {status === 'completed' ? <Check className="h-4 w-4" /> : position}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words">{item.unit != null && `${item.kind}: `}{item.shortTitle}</span>
          <span className={clsx('text-sm font-normal', status === 'in_progress' ? 'text-amber-800' : 'text-gray-500')}>
            {STATUS_TEXT[status] || 'Chưa học'}
          </span>
        </span>
      </Link>
    </li>
  )
}
