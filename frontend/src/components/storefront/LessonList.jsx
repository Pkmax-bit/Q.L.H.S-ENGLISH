import { useState } from 'react'
import { ChevronDown, FileText, FolderOpen, Lock } from 'lucide-react'
import coursesService from '../../services/courses.service'
import RichContentViewer from '../common/RichContentViewer'
import YoutubeEmbed from '../common/YoutubeEmbed'
import { publicUploadUrl } from '../../utils/mediaUrl'
import { LoadError } from './CourseBits'
import { safeHtml } from './safeHtml'
import { useLoad } from './useLoad'

const COLLAPSED_COUNT = 10
const isWebUrl = (url) => /^https?:\/\//i.test(url || '')

function LessonPreview({ slug, lesson }) {
  const { data, loading, error, reload } = useLoad(
    () => coursesService.getPreview(slug, lesson.id),
    [slug, lesson.id]
  )
  if (loading) return <p role="status" className="py-4">Đang mở bài học thử…</p>
  if (error) return <LoadError error={error} onRetry={reload} />

  const fileUrl = publicUploadUrl(data?.file_url)
  const content = data?.content || ''
  const hasTags = /<[a-z][^>]*>/i.test(content)
  if (!content && !data?.youtube_url && !data?.drive_url && !fileUrl) {
    return <p className="py-4">Bài học thử này chưa có nội dung. Bạn quay lại sau nhé.</p>
  }

  return (
    <div className="space-y-4">
      <YoutubeEmbed url={isWebUrl(data.youtube_url) ? data.youtube_url : ''} title={`Video: ${lesson.title}`} />
      {hasTags ? (
        <RichContentViewer content={safeHtml(content)} className="!text-base" />
      ) : (
        content && <p className="whitespace-pre-line leading-relaxed">{content}</p>
      )}
      <div className="flex flex-wrap gap-3 empty:hidden">
        {isWebUrl(data.drive_url) && (
          <a href={data.drive_url} target="_blank" rel="noopener noreferrer" className="sf-btn sf-btn--outline">
            <FolderOpen className="h-5 w-5" aria-hidden /> Mở tài liệu trên Drive
          </a>
        )}
        {isWebUrl(fileUrl) && (
          <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="sf-btn sf-btn--outline">
            <FileText className="h-5 w-5" aria-hidden /> Mở tệp bài học
          </a>
        )}
      </div>
    </div>
  )
}

export default function LessonList({ slug, lessons, openId, onToggle }) {
  const [expanded, setExpanded] = useState(false)
  const openIndex = lessons.findIndex((l) => l.id === openId)
  const showAll = expanded || openIndex >= COLLAPSED_COUNT || lessons.length <= COLLAPSED_COUNT + 2
  const visible = showAll ? lessons : lessons.slice(0, COLLAPSED_COUNT)

  return (
    <>
      <ol className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
        {visible.map((lesson, i) => {
          const open = lesson.id === openId
          const label = (
            <>
              <span className="w-7 shrink-0 tabular-nums text-slate-600">{i + 1}</span>
              <span className="min-w-0 flex-1 font-medium text-slate-900">{lesson.title}</span>
            </>
          )
          return (
            <li key={lesson.id} id={`bai-${lesson.id}`}>
              {lesson.is_preview ? (
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={open ? `xem-${lesson.id}` : undefined}
                  onClick={() => onToggle(open ? null : lesson.id)}
                  className="flex min-h-14 w-full items-center gap-2 rounded-2xl px-4 py-3 text-left hover:bg-primary-50 sm:px-5"
                >
                  {label}
                  <span className="flex shrink-0 items-center gap-1 font-semibold text-primary-700">
                    {open ? 'Thu gọn' : 'Học thử'}
                    <ChevronDown className={`h-5 w-5 ${open ? 'rotate-180' : ''}`} aria-hidden />
                  </span>
                </button>
              ) : (
                <div className="flex min-h-14 items-center gap-2 px-4 py-3 sm:px-5">
                  {label}
                  <Lock className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
                  <span className="sr-only">Mở khi đã đăng ký</span>
                </div>
              )}
              {open && (
                <div id={`xem-${lesson.id}`} className="border-t border-slate-200 px-4 py-5 sm:px-5">
                  <LessonPreview slug={slug} lesson={lesson} />
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {!showAll && (
        <button type="button" onClick={() => setExpanded(true)} className="sf-btn sf-btn--outline mt-4 w-full">
          Xem tất cả {lessons.length} bài
        </button>
      )}
    </>
  )
}
