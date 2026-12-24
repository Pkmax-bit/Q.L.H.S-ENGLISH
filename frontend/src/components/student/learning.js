import { groupLessonsIntoUnits } from '../../utils/lessonCurriculum.js'

const DAY_MS = 24 * 60 * 60 * 1000

export function rowsOf(res) {
  const rows = res?.data?.data ?? res?.data
  return Array.isArray(rows) ? rows : []
}

/** Thứ tự học duy nhất cho cả lộ trình lẫn nút bài trước/bài tiếp. */
export function orderLessons(lessons) {
  return groupLessonsIntoUnits(lessons).flatMap((unit) => unit.items.map((item) => item.lesson))
}

export function toProgressMap(rows) {
  return Object.fromEntries(rows.map((row) => [row.lesson_id, row]))
}

/** API trả bài nộp mới nhất trước; làm lại nhiều lần thì giữ lần mới nhất. */
export function toSubmissionMap(rows) {
  const map = {}
  rows.forEach((row) => { map[row.assignment_id] ??= row })
  return map
}

export function countCompleted(lessons, progressMap) {
  return lessons.filter((lesson) => progressMap[lesson.id]?.status === 'completed').length
}

/** Bài đang dở gần nhất, không có thì bài đầu tiên chưa xong; null khi đã xong hết. */
export function findResumeLesson(lessons, progressMap) {
  const updatedAt = (lesson) => new Date(progressMap[lesson.id].updated_at || 0).getTime()
  const started = lessons
    .filter((lesson) => progressMap[lesson.id]?.status === 'in_progress')
    .sort((a, b) => updatedAt(b) - updatedAt(a))
  return started[0] || lessons.find((lesson) => progressMap[lesson.id]?.status !== 'completed') || null
}

/** Chỉ chọn ngày thì hạn được lưu là 0h UTC: tính tới hết ngày đó theo giờ Việt Nam, giống máy chủ. */
function parseDue(dueDate) {
  const due = new Date(dueDate)
  return due.getTime() % DAY_MS === 0 ? new Date(due.getTime() + DAY_MS - 7 * 60 * 60 * 1000 - 1) : due
}

/** Tính theo ngày trên lịch để "hôm nay" và "ngày mai" đúng nghĩa. */
export function getDueInfo(dueDate, now = new Date()) {
  const due = dueDate ? parseDue(dueDate) : null
  if (!due || Number.isNaN(due.getTime())) return null
  if (due < now) return { overdue: true, soon: false, text: 'Đã quá hạn' }
  const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const days = Math.round((startOfDay(due) - startOfDay(now)) / DAY_MS)
  const text = days === 0 ? 'Hết hạn hôm nay' : days === 1 ? 'Hết hạn ngày mai' : `Còn ${days} ngày`
  return { overdue: false, soon: days <= 7, text }
}

const dueTime = (assignment) => (assignment.due_date ? new Date(assignment.due_date).getTime() : Infinity)

/** Bài chưa nộp, hạn gần nhất trước, bài không có hạn ở cuối. */
export function getTodoAssignments(assignments, submissionMap) {
  return assignments
    .filter((assignment) => !submissionMap[assignment.id])
    .sort((a, b) => (dueTime(a) === dueTime(b) ? 0 : dueTime(a) - dueTime(b)))
}

export function learningUrl(params) {
  return `/learning?${new URLSearchParams(params)}`
}

/** Câu trắc nghiệm tính theo lựa chọn, câu tự luận tính theo chữ đã gõ. */
/** Câu chưa kịp lưu trên máy này thắng bản ở máy chủ, còn lại lấy theo máy chủ. */
export function mergeAnswers(local, saved = []) {
  const merged = Object.fromEntries(
    Object.entries(local).map(([id, answer]) => [id, { ...answer, pending: answer.pending !== false }])
  )
  for (const { question_id: id, answer_text, selected_option_index } of saved) {
    if (local[id]?.pending) continue
    merged[id] = { ...local[id], answer_text, selected_option_index, pending: false }
  }
  return merged
}

export function isAnswered(question, answer) {
  return question.question_type === 'multiple_choice'
    ? answer?.selected_option_index != null
    : !!answer?.answer_text?.trim()
}

const RESULT_PRAISE = [[90, 'Xuất sắc!'], [75, 'Làm tốt lắm!'], [50, 'Khá ổn, cố thêm chút nữa nhé!']]

export function getResultPraise(percent) {
  return RESULT_PRAISE.find(([min]) => percent >= min)?.[1] ?? 'Xem lại câu sai rồi thử lại nhé!'
}
