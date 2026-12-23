import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, Map as MapIcon, Play } from 'lucide-react'
import SearchBar from '../common/SearchBar'
import {
  CURRICULUM_TRACKS, filterCurriculumUnits, groupLessonsIntoUnits, hasTcoCurriculum,
} from '../../utils/lessonCurriculum'

const SEARCH_FROM = 9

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
    <div className="app-card rounded-3xl! p-3">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        aria-controls="lesson-roadmap"
        className="flex min-h-11 w-full items-center gap-2 px-2 text-left font-semibold text-gray-900 lg:hidden"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700">
          <MapIcon className="h-5 w-5" aria-hidden />
        </span>
        <span className="flex-1">
          Lộ trình{currentPosition > 0 && `: bài ${currentPosition}/${lessons.length}`}
        </span>
        <ChevronDown className={clsx('h-5 w-5 shrink-0', expanded && 'rotate-180')} aria-hidden />
      </button>
      <div className="hidden px-2 pt-1 lg:block">
        <h2 className="text-xl font-semibold text-primary-700!">Lộ trình bài học</h2>
        <p className="text-sm text-gray-700">{lessons.length} bài</p>
      </div>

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
                      'rounded-full px-2.5 text-sm font-medium',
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
                    {unit.items.map((item, index) => (
                      <RoadmapItem
                        key={item.lesson.id}
                        item={item}
                        index={index}
                        isLast={index === unit.items.length - 1}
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

// Con đường uốn: mỗi chấm lệch ngang theo nhịp này (px), chấm đầu cách mép 8px và rộng 40px.
const BENDS = [0, 14, 20, 12]
const nodeCenter = (index) => BENDS[index % BENDS.length] + 28

function RoadmapItem({ item, index, isLast, position, status, current, to, onOpen }) {
  const done = status === 'completed'
  const learning = current || status === 'in_progress'
  const from = nodeCenter(index)
  const next = nodeCenter(index + 1)
  const bow = index % 2 ? -10 : 10

  return (
    <li className="relative pb-3">
      <Link
        to={to}
        onClick={onOpen}
        aria-current={current ? 'page' : undefined}
        style={{ paddingLeft: from - 20 }}
        className={clsx(
          'flex min-h-14 items-start gap-3 rounded-3xl py-2 pr-3 text-sm',
          current ? 'bg-primary-100 ring-2 ring-primary-200 ring-inset' : 'hover:bg-primary-50'
        )}
      >
        <span
          aria-hidden
          className={clsx(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-semibold tabular-nums',
            done && 'bg-emerald-100 text-emerald-800',
            !done && current && 'bg-primary-600 text-white',
            !done && !current && learning && 'bg-primary-100 text-primary-700',
            !done && !learning && 'border-2 border-slate-300 text-gray-600'
          )}
        >
          {done ? <Check className="h-5 w-5" /> : learning ? <Play className="ml-0.5 h-4 w-4 fill-current" /> : position}
        </span>
        <span className="min-w-0 flex-1">
          <span className={clsx('block text-xs font-semibold', done ? 'text-emerald-800' : learning ? 'text-primary-700' : 'text-gray-600')}>
            Bài {position} · {done ? 'Đã xong' : learning ? 'Đang học' : 'Chưa học'}
          </span>
          <span className={clsx('block break-words text-gray-900', current && 'font-semibold')}>
            {item.unit != null && `${item.kind}: `}{item.shortTitle}
          </span>
        </span>
      </Link>
      {!isLast && (
        <svg
          aria-hidden
          viewBox="0 0 72 100"
          preserveAspectRatio="none"
          className={clsx(
            'pointer-events-none absolute top-[50px] left-0 h-[calc(100%-44px)] w-[72px] fill-none',
            done ? 'stroke-emerald-600' : 'stroke-primary-300'
          )}
        >
          <path
            d={`M${from} 0 C${from + bow} 35 ${next + bow} 65 ${next} 100`}
            strokeWidth="3"
            strokeDasharray="5 6"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </li>
  )
}
