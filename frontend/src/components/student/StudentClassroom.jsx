import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { Link } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, Trophy,
} from 'lucide-react'
import LoadingSpinner from '../common/LoadingSpinner'
import LessonStudyPanel from '../lessons/LessonStudyPanel'
import classesService from '../../services/classes.service'
import lessonsService from '../../services/lessons.service'
import lessonProgressService from '../../services/lessonProgress.service'
import assignmentsService from '../../services/assignments.service'
import submissionsService from '../../services/submissions.service'
import AssignmentRow from './AssignmentRow'
import LessonRoadmap from './LessonRoadmap'
import { ActionButton, LearningProgressBar, LoadError } from './LearningUi'
import { useLoad } from './useLoad'
import {
  countCompleted, findResumeLesson, getTodoAssignments, learningUrl,
  orderLessons, rowsOf, toProgressMap, toSubmissionMap,
} from './learning'

// Tiến độ lỗi thì coi như cả phòng học lỗi: học trên tiến độ rỗng sẽ ghi đè bài làm cũ.
async function loadCourse(classId) {
  // Danh sách lớp chỉ gồm lớp học viên đã ghi danh, GET /classes/:id thì không lọc.
  const classes = rowsOf(await classesService.getAll({ limit: 100 }))
  const cls = classes.find((item) => String(item.id) === classId)
  if (!cls) return { cls: null }
  const [lessonsRes, progressRes] = await Promise.all([
    lessonsService.getAll({ class_id: classId, is_published: 'true', limit: 500, sortBy: 'order_index', sortOrder: 'ASC' }),
    lessonProgressService.getMine({ class_id: classId }),
  ])
  return { cls, lessons: orderLessons(rowsOf(lessonsRes)), progress: toProgressMap(rowsOf(progressRes)) }
}

async function loadHomework(classId) {
  const [assignmentsRes, submissionsRes] = await Promise.all([
    assignmentsService.getAll({ class_id: classId, is_published: 'true', limit: 100 }),
    submissionsService.getMy({ class_id: classId, limit: 100 }),
  ])
  return { assignments: rowsOf(assignmentsRes), submissionMap: toSubmissionMap(rowsOf(submissionsRes)) }
}

function BackToCourses() {
  return (
    <Link to="/learning" className="-ml-1 inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-semibold text-primary-700 hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Khóa học của tôi
    </Link>
  )
}

export default function StudentClassroom({ classId, lessonId, tab, updateParams }) {
  const course = useLoad(() => loadCourse(classId), classId)
  const homework = useLoad(() => loadHomework(classId), classId)

  if (!course.data?.cls) {
    return (
      <div className="mx-auto max-w-6xl space-y-4">
        <BackToCourses />
        {course.loading && <LoadingSpinner message="Đang mở phòng học..." />}
        {course.error && <LoadError message="Chưa mở được phòng học. Bạn kiểm tra mạng rồi thử lại nhé." onRetry={course.retry} />}
        {course.data && (
          <section className="app-card p-6">
            <h1 className="text-xl font-semibold">Không tìm thấy khóa học này</h1>
            <p className="mt-2 text-sm text-gray-700">Có thể bạn không còn trong lớp, hoặc đường link đã cũ.</p>
          </section>
        )}
      </div>
    )
  }

  return (
    <Classroom
      course={course.data}
      homework={homework}
      lessonId={lessonId}
      tab={tab}
      updateParams={updateParams}
    />
  )
}

function Classroom({ course, homework, lessonId, tab, updateParams }) {
  const { cls, lessons } = course
  const [progressMap, setProgressMap] = useState(course.progress)
  const lesson = lessons.find((item) => String(item.id) === lessonId)
  const resume = findResumeLesson(lessons, progressMap)
  const showLessons = tab === 'bai-hoc'
  const assignments = homework.data?.assignments || []
  const submissionMap = homework.data?.submissionMap || {}
  const todoCount = getTodoAssignments(assignments, submissionMap).length

  const lessonUrl = (id) => learningUrl({ lop: cls.id, bai: id })
  const taskUrl = (task) => learningUrl({
    lop: cls.id, ...(lesson && { bai: lesson.id }), ...(!showLessons && { tab }), ...task,
  })

  // Vào khóa mà URL chưa chỉ rõ bài: ghim bài đang dở lên URL.
  const pinId = showLessons && !lesson ? resume?.id : null
  useEffect(() => {
    if (pinId) updateParams({ bai: pinId }, { replace: true })
  }, [pinId, updateParams])

  const saveProgress = async (payload) => {
    const res = await lessonProgressService.save(lesson.id, payload)
    const row = res.data?.data ?? res.data
    setProgressMap((prev) => ({ ...prev, [row.lesson_id]: row }))
  }

  const tabs = [
    { id: 'bai-hoc', label: 'Bài học', icon: BookOpen },
    { id: 'bai-tap', label: 'Bài tập', icon: ClipboardList, count: todoCount },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <header>
        <BackToCourses />
        <div className="mt-1 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="app-page-title break-words">{cls.name}</h1>
            {cls.teacher_name && <p className="app-page-subtitle">Giáo viên: {cls.teacher_name}</p>}
          </div>
          {lessons.length > 0 && (
            <div className="w-full sm:w-64">
              <LearningProgressBar done={countCompleted(lessons, progressMap)} total={lessons.length} label="Tiến độ khóa học" />
            </div>
          )}
        </div>
      </header>

      <nav aria-label="Nội dung khóa học" className="flex border-b border-primary-200">
        {tabs.map(({ id, label, icon: Icon, count }) => (
          <Link
            key={id}
            to={learningUrl({ lop: cls.id, ...(lesson && { bai: lesson.id }), ...(id === 'bai-tap' && { tab: id }) })}
            aria-current={tab === id ? 'page' : undefined}
            className={clsx(
              '-mb-px flex min-h-12 flex-1 items-center justify-center gap-2 border-b-2 px-5 text-sm font-semibold sm:flex-none',
              tab === id ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-700 hover:text-primary-700'
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {label}
            {count > 0 && (
              <span className="rounded-full bg-amber-100 px-2 text-xs leading-5 text-amber-900">
                {count}<span className="sr-only"> bài cần làm</span>
              </span>
            )}
          </Link>
        ))}
      </nav>

      {!showLessons && (
        <HomeworkTab homework={homework} lessons={lessons} lessonUrl={lessonUrl} taskUrl={taskUrl} />
      )}

      {showLessons && lessons.length === 0 && (
        <section className="app-card px-6 py-12 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-primary-600" aria-hidden />
          <h2 className="mt-3 text-xl font-semibold">Khóa này chưa có bài học</h2>
          <p className="mt-2 text-sm text-gray-700">Khi giáo viên đăng bài, bài học sẽ hiện ở đây.</p>
        </section>
      )}

      {showLessons && lessons.length > 0 && (
        <div className="grid items-start gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <LessonRoadmap lessons={lessons} progressMap={progressMap} currentId={lesson?.id} lessonUrl={lessonUrl} />
          {lesson && (
            <LessonView
              key={lesson.id}
              lesson={lesson}
              lessons={lessons}
              progressMap={progressMap}
              onSave={saveProgress}
              homework={homework}
              assignments={assignments.filter((item) => item.lesson_id === lesson.id)}
              submissionMap={submissionMap}
              lessonUrl={lessonUrl}
              taskUrl={taskUrl}
              goToLesson={(id) => updateParams({ bai: id })}
            />
          )}
          {!lesson && !resume && (
            <section className="app-card p-6 sm:p-10">
              <Trophy className="h-10 w-10 text-amber-600" aria-hidden />
              <h2 className="mt-3 text-2xl font-semibold">Bạn đã học xong cả khóa!</h2>
              <p className="mt-2 text-gray-700">
                {todoCount > 0
                  ? `Bạn còn ${todoCount} bài tập chưa nộp. Làm nốt để hoàn tất khóa học nhé.`
                  : 'Bạn có thể chọn bất kỳ bài nào trong lộ trình để ôn lại.'}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                {todoCount > 0 && <ActionButton to={learningUrl({ lop: cls.id, tab: 'bai-tap' })}>Làm bài tập</ActionButton>}
                <ActionButton to={lessonUrl(lessons[0].id)} variant="outline">Ôn lại từ bài 1</ActionButton>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

function LessonView({
  lesson, lessons, progressMap, onSave, homework, assignments, submissionMap, lessonUrl, taskUrl, goToLesson,
}) {
  const headingRef = useRef(null)
  const [completing, setCompleting] = useState(false)
  const index = lessons.indexOf(lesson)
  const previous = lessons[index - 1]
  const next = lessons[index + 1]
  const mounted = useRef(true)

  // Đổi bài: đưa người học và trình đọc màn hình về đầu bài mới.
  useEffect(() => {
    mounted.current = true
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
    return () => { mounted.current = false }
  }, [])

  // Hết bài cuối thì quay về bài còn bỏ sót; không còn thì bỏ `bai` để hiện màn chúc mừng.
  const afterThis = useMemo(
    () => next || findResumeLesson(lessons.filter((item) => item.id !== lesson.id), progressMap),
    [next, lessons, lesson.id, progressMap]
  )

  const completeAndContinue = async (complete) => {
    setCompleting(true)
    const saved = await complete()
    if (!mounted.current) return
    setCompleting(false)
    if (saved) goToLesson(afterThis?.id)
  }

  return (
    <article className="app-card min-w-0 p-4 sm:p-6">
      <p className="text-sm text-gray-500">Bài {index + 1} trong {lessons.length}</p>
      <h2 ref={headingRef} tabIndex={-1} className="mt-1 mb-5 text-2xl font-semibold leading-snug break-words outline-none">
        {lesson.title}
      </h2>
      <LessonStudyPanel
        lesson={lesson}
        progress={progressMap[lesson.id]}
        onSave={onSave}
        autoStart
        footer={({ completed, onResultStep, complete }) => (
          <div className="space-y-5 border-t border-primary-100 pt-5">
            {homework.error && <LoadError message="Chưa tải được bài tập của bài này." onRetry={homework.retry} />}
            {assignments.length > 0 && (
              <section aria-labelledby="lesson-homework">
                <h3 id="lesson-homework" className="text-lg font-semibold">Bài tập của bài này</h3>
                <ul className="divide-y divide-primary-100">
                  {assignments.map((item) => (
                    <AssignmentRow key={item.id} assignment={item} submission={submissionMap[item.id]} taskUrl={taskUrl} />
                  ))}
                </ul>
              </section>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              {!completed ? (
                <ActionButton
                  variant={onResultStep ? 'primary' : 'outline'}
                  disabled={completing}
                  onClick={() => completeAndContinue(complete)}
                  className="sm:order-last sm:ml-auto"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                  {completing ? 'Đang lưu…' : afterThis ? 'Hoàn thành và học tiếp' : 'Hoàn thành bài học'}
                </ActionButton>
              ) : afterThis && afterThis !== next && (
                <ActionButton to={lessonUrl(afterThis.id)} className="sm:order-last sm:ml-auto">
                  Học bài còn lại <ArrowRight className="h-4 w-4" aria-hidden />
                </ActionButton>
              )}
              <div className="grid grid-cols-2 gap-3 sm:contents">
                {previous ? (
                  <ActionButton to={lessonUrl(previous.id)} variant="outline">
                    <ChevronLeft className="h-4 w-4" aria-hidden /> Bài trước
                  </ActionButton>
                ) : <span className="sm:hidden" />}
                {next && (
                  <ActionButton to={lessonUrl(next.id)} variant={completed ? 'primary' : 'outline'}>
                    Bài tiếp <ChevronRight className="h-4 w-4" aria-hidden />
                  </ActionButton>
                )}
              </div>
            </div>
          </div>
        )}
      />
    </article>
  )
}

function HomeworkTab({ homework, lessons, lessonUrl, taskUrl }) {
  if (homework.loading) return <LoadingSpinner message="Đang tải bài tập..." />
  if (homework.error) return <LoadError message="Chưa tải được bài tập. Bạn thử lại nhé." onRetry={homework.retry} />

  const { assignments, submissionMap } = homework.data
  if (assignments.length === 0) {
    return (
      <section className="app-card px-6 py-12 text-center">
        <ClipboardList className="mx-auto h-10 w-10 text-primary-600" aria-hidden />
        <h2 className="mt-3 text-xl font-semibold">Chưa có bài tập nào</h2>
        <p className="mt-2 text-sm text-gray-700">Bạn cứ học bài trước, bài tập mới sẽ hiện ở đây.</p>
      </section>
    )
  }

  const todo = getTodoAssignments(assignments, submissionMap)
  const submitted = assignments.filter((item) => submissionMap[item.id])
  const graded = submitted.filter((item) => submissionMap[item.id].status === 'graded')
  const score = graded.reduce((sum, item) => sum + Number(submissionMap[item.id].score || 0), 0)
  const maxScore = graded.reduce((sum, item) => sum + Number(item.total_points || 0), 0)

  const stats = [
    { label: 'Đã nộp', value: `${submitted.length}/${assignments.length}` },
    { label: 'Tổng điểm', value: graded.length ? `${score}/${maxScore}` : '—' },
    { label: 'Trung bình', value: maxScore ? `${Math.round((score / maxScore) * 100)}%` : '—' },
  ]
  const groups = [
    { title: 'Cần làm', items: todo, empty: 'Bạn đã nộp hết bài tập. Giỏi lắm!' },
    { title: 'Đã nộp', items: submitted },
  ]

  return (
    <div className="space-y-5">
      <dl className="app-card grid grid-cols-3 divide-x divide-primary-100 py-4 text-center">
        {stats.map(({ label, value }) => (
          <div key={label} className="flex flex-col-reverse px-2">
            <dt className="text-sm text-gray-500">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums text-gray-900 sm:text-xl">{value}</dd>
          </div>
        ))}
      </dl>
      {groups.map(({ title, items, empty }) => (items.length > 0 || empty) && (
        <section key={title} className="app-card px-4 pt-4 sm:px-6">
          <h2 className="text-lg font-semibold">{title}</h2>
          {items.length === 0 && <p className="py-4 text-sm text-gray-700">{empty}</p>}
          <ul className="divide-y divide-primary-100">
            {items.map((item) => {
              const linked = lessons.find((lesson) => lesson.id === item.lesson_id)
              return (
                <AssignmentRow key={item.id} assignment={item} submission={submissionMap[item.id]} taskUrl={taskUrl}>
                  {linked && (
                    <Link to={lessonUrl(linked.id)} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-primary-700 underline underline-offset-2">
                      <BookOpen className="h-4 w-4 shrink-0" aria-hidden /> Xem bài học: {linked.title}
                    </Link>
                  )}
                </AssignmentRow>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
