import { ArrowRight, Calendar, Clock, Compass, GraduationCap, Trophy, UserRound } from 'lucide-react'
import LoadingSpinner from '../common/LoadingSpinner'
import classesService from '../../services/classes.service'
import lessonsService from '../../services/lessons.service'
import lessonProgressService from '../../services/lessonProgress.service'
import assignmentsService from '../../services/assignments.service'
import submissionsService from '../../services/submissions.service'
import { formatDate } from '../../utils/formatDate'
import { ActionButton, LearningProgressBar, LoadError } from './LearningUi'
import { useLoad } from './useLoad'
import {
  countCompleted, findResumeLesson, getDueInfo, getTodoAssignments, learningUrl,
  orderLessons, rowsOf, toProgressMap, toSubmissionMap,
} from './learning'

const CLASSES_PER_BATCH = 3
const STATUS_LABELS = { upcoming: 'Sắp khai giảng', completed: 'Đã kết thúc' }

const loadClasses = async () => rowsOf(await classesService.getAll({ limit: 100 }))

async function loadCourseDetails(classes) {
  const [progressRes, submissionsRes] = await Promise.all([
    lessonProgressService.getMine(),
    submissionsService.getMy({ limit: 100 }),
  ])
  const progressMap = toProgressMap(rowsOf(progressRes))
  const submissionMap = toSubmissionMap(rowsOf(submissionsRes))

  const loadOne = async (cls) => {
    const [lessonsRes, assignmentsRes] = await Promise.all([
      lessonsService.getAll({ class_id: cls.id, is_published: 'true', limit: 500, sortBy: 'order_index', sortOrder: 'ASC' }),
      assignmentsService.getAll({ class_id: cls.id, is_published: 'true', limit: 100 }),
    ])
    const lessons = orderLessons(rowsOf(lessonsRes))
    const resume = findResumeLesson(lessons, progressMap)
    const todo = getTodoAssignments(rowsOf(assignmentsRes), submissionMap)
    return {
      total: lessons.length,
      done: countCompleted(lessons, progressMap),
      resume,
      resumePosition: lessons.indexOf(resume) + 1,
      resumeProgress: resume && progressMap[resume.id],
      lastStudiedAt: Math.max(0, ...lessons.map((lesson) => new Date(progressMap[lesson.id]?.updated_at || 0).getTime())),
      dueSoon: todo.filter((item) => getDueInfo(item.due_date)?.soon),
      overdueCount: todo.filter((item) => getDueInfo(item.due_date)?.overdue).length,
    }
  }

  // API chưa có tổng hợp nhiều lớp: gọi theo từng lô nhỏ để không dồn dập.
  const details = {}
  for (let i = 0; i < classes.length; i += CLASSES_PER_BATCH) {
    const batch = classes.slice(i, i + CLASSES_PER_BATCH)
    const results = await Promise.all(batch.map(loadOne))
    batch.forEach((cls, index) => { details[cls.id] = results[index] })
  }
  return details
}

/** Khóa có bài dở gần nhất, rồi khóa vừa học gần nhất, rồi khóa đầu tiên còn bài. */
function pickNextCourse(classes, details) {
  const open = classes.filter((cls) => details[cls.id].resume)
  const unfinishedAt = (cls) => new Date(details[cls.id].resumeProgress?.updated_at || 0).getTime()
  return open.sort((a, b) => unfinishedAt(b) - unfinishedAt(a)
    || details[b.id].lastStudiedAt - details[a.id].lastStudiedAt)[0]
}

export default function StudentClassGrid() {
  const { data: classes, error, loading, retry } = useLoad(loadClasses, 'classes')

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="app-page-title">Khóa học của tôi</h1>
        {classes?.length > 0 && (
          <p className="app-page-subtitle">Học tiếp từ chỗ bạn đang dở, hoặc chọn một khóa bên dưới.</p>
        )}
      </div>
      {loading && <LoadingSpinner message="Đang tải khóa học của bạn..." />}
      {error && <LoadError message="Chưa tải được khóa học. Bạn kiểm tra mạng rồi thử lại nhé." onRetry={retry} />}
      {classes?.length === 0 && <NoCourses />}
      {classes?.length > 0 && <CourseList classes={classes} />}
    </div>
  )
}

function NoCourses() {
  return (
    <section className="app-card rounded-3xl! flex flex-col items-center px-6 py-14 text-center">
      <GraduationCap className="h-12 w-12 text-primary-600" aria-hidden />
      <h2 className="mt-4 text-xl font-semibold">Bạn chưa có khóa học nào</h2>
      <p className="mt-2 max-w-md text-sm text-gray-700">
        Chọn một khóa phù hợp để bắt đầu. Nếu bạn đã đăng ký rồi, hãy nhắn trung tâm để được xếp lớp.
      </p>
      <ActionButton to="/khoa-hoc" className="mt-6">
        <Compass className="h-4 w-4" aria-hidden /> Khám phá khóa học
      </ActionButton>
    </section>
  )
}

function CourseList({ classes }) {
  const { data: details, error, loading, retry } = useLoad(
    () => loadCourseDetails(classes),
    classes.map((cls) => cls.id).join(',')
  )

  return (
    <>
      {loading && (
        <div role="status" className="h-52 animate-pulse rounded-3xl bg-primary-100 motion-reduce:animate-none sm:h-44">
          <span className="sr-only">Đang tìm bài học tiếp theo của bạn</span>
        </div>
      )}
      {error && (
        <LoadError message="Chưa tải được tiến độ và bài tập. Bạn vẫn có thể vào học từng khóa." onRetry={retry} />
      )}
      {details && <NextLesson classes={classes} details={details} />}
      <section aria-label="Danh sách khóa học">
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((cls) => (
            <li key={cls.id}>
              <CourseCard cls={cls} detail={details?.[cls.id]} loading={loading} />
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function NextLesson({ classes, details }) {
  const cls = pickNextCourse(classes, details)
  if (!cls) {
    if (!classes.some((item) => details[item.id].total > 0)) return null
    return (
      <section className="app-card rounded-3xl! flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center">
        <Trophy className="h-9 w-9 shrink-0 text-amber-600" aria-hidden />
        <div className="flex-1">
          <h2 className="text-xl font-semibold">Bạn đã học xong tất cả bài hiện có</h2>
          <p className="mt-1 text-sm text-gray-700">Ôn lại trong từng khóa, hoặc chọn một khóa mới để học tiếp.</p>
        </div>
        <ActionButton to="/khoa-hoc" variant="outline">
          <Compass className="h-4 w-4" aria-hidden /> Khám phá khóa học
        </ActionButton>
      </section>
    )
  }

  const { resume, resumePosition, resumeProgress, total, lastStudiedAt } = details[cls.id]
  return (
    <section
      aria-labelledby="next-lesson-title"
      className="flex flex-col gap-5 rounded-3xl bg-primary-800 p-6 sm:flex-row sm:items-center sm:p-8"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm text-primary-100">{cls.name}</p>
        <h2 id="next-lesson-title" className="mt-1 text-2xl font-semibold leading-snug break-words text-white!">
          {resume.title}
        </h2>
        <p className="mt-2 text-sm text-primary-100">
          Bài {resumePosition} trong {total}{resumeProgress ? ', bạn đang học dở' : ''}
        </p>
      </div>
      <ActionButton
        to={learningUrl({ lop: cls.id, bai: resume.id })}
        className="min-h-12 w-full px-6 text-base sm:w-auto"
      >
        {lastStudiedAt ? 'Học tiếp' : 'Bắt đầu học'} <ArrowRight className="h-5 w-5" aria-hidden />
      </ActionButton>
    </section>
  )
}

function CourseCard({ cls, detail, loading }) {
  const url = learningUrl({ lop: cls.id })
  const action = !detail?.total ? 'Vào khóa học' : !detail.resume ? 'Xem lại bài' : detail.lastStudiedAt ? 'Học tiếp' : 'Bắt đầu học'
  const meta = [cls.subject_name, STATUS_LABELS[cls.status]].filter(Boolean).join(' · ')

  return (
    <article className="app-card rounded-3xl! flex h-full flex-col gap-4 p-5">
      <div>
        {meta && <p className="text-sm text-gray-500">{meta}</p>}
        <h3 className="text-lg font-semibold leading-snug break-words">{cls.name}</h3>
        <p className="mt-2 flex items-center gap-2 text-sm text-gray-700">
          <UserRound className="h-4 w-4 shrink-0 text-primary-600" aria-hidden />
          {cls.teacher_name ? `Giáo viên: ${cls.teacher_name}` : 'Chưa xếp giáo viên'}
        </p>
        {cls.start_date && (
          <p className="mt-1 flex items-center gap-2 text-sm text-gray-700">
            <Calendar className="h-4 w-4 shrink-0 text-primary-600" aria-hidden />
            {formatDate(cls.start_date)}{cls.end_date && ` đến ${formatDate(cls.end_date)}`}
          </p>
        )}
      </div>

      {loading && <div className="h-7 animate-pulse rounded-lg bg-primary-50 motion-reduce:animate-none" aria-hidden />}
      {detail && (detail.total > 0
        ? <LearningProgressBar done={detail.done} total={detail.total} label={`Tiến độ ${cls.name}`} />
        : <p className="text-sm text-gray-700">Giáo viên chưa đăng bài học.</p>)}

      {detail && (detail.dueSoon.length > 0 || detail.overdueCount > 0) && (
        <div className="rounded-2xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          <ul className="space-y-1.5">
            {detail.dueSoon.slice(0, 2).map((item) => (
              <li key={item.id} className="flex items-start gap-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">
                  {item.title}: <strong className="font-semibold">{getDueInfo(item.due_date).text.toLowerCase()}</strong>
                </span>
              </li>
            ))}
            {detail.dueSoon.length > 2 && <li className="pl-6">và {detail.dueSoon.length - 2} bài khác sắp hết hạn</li>}
            {detail.overdueCount > 0 && <li className="pl-6">{detail.overdueCount} bài tập đã quá hạn</li>}
          </ul>
          <ActionButton
            to={learningUrl({ lop: cls.id, tab: 'bai-tap' })}
            variant="outline"
            className="mt-2 w-full"
            aria-label={`Xem bài tập của ${cls.name}`}
          >
            Xem bài tập
          </ActionButton>
        </div>
      )}

      <ActionButton to={url} variant="outline" className="mt-auto w-full" aria-label={`${action}: ${cls.name}`}>
        {action} <ArrowRight className="h-4 w-4" aria-hidden />
      </ActionButton>
    </article>
  )
}
