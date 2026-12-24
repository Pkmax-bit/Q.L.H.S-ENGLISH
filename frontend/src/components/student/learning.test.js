// Chạy: node --test src/components/student/learning.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  findResumeLesson, getDueInfo, getResultPraise, isAnswered, getTodoAssignments, mergeAnswers, orderLessons, toProgressMap, toSubmissionMap,
} from './learning.js'

const lessons = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }]
const progress = (...rows) => toProgressMap(rows.map(([lesson_id, status, updated_at]) => ({ lesson_id, status, updated_at })))

test('học tiếp: bài dở gần nhất, rồi bài chưa học, rồi null', () => {
  assert.equal(findResumeLesson(lessons, {}).id, 'a')
  assert.equal(findResumeLesson(lessons, progress(['a', 'completed'])).id, 'b')
  assert.equal(findResumeLesson(lessons, progress(['a', 'in_progress', '2026-01-01'], ['c', 'in_progress', '2026-01-02'])).id, 'c')
  assert.equal(findResumeLesson(lessons, progress(['a', 'completed'], ['b', 'completed'], ['c', 'completed'])), null)
  assert.equal(findResumeLesson([], {}), null)
})

test('thứ tự học đi theo unit rồi tới order_index', () => {
  const ordered = orderLessons([
    { id: 'other', title: 'Bài tự do', order_index: 0 },
    { id: 'u2', title: 'TCO 550+ · Unit 02 · Lesson 1 — X', order_index: 1 },
    { id: 'u1b', title: 'TCO 550+ · Unit 01 · Lesson 2 — X', order_index: 9 },
    { id: 'u1a', title: 'TCO 550+ · Unit 01 · Lesson 1 — X', order_index: 8 },
  ])
  assert.deepEqual(ordered.map((lesson) => lesson.id), ['u1a', 'u1b', 'u2', 'other'])
})

test('hạn nộp tính theo ngày trên lịch', () => {
  const now = new Date(2026, 0, 10, 20, 0)
  assert.equal(getDueInfo(null, now), null)
  assert.equal(getDueInfo(new Date(2026, 0, 10, 19), now).overdue, true)
  assert.equal(getDueInfo(new Date(2026, 0, 10, 23), now).text, 'Hết hạn hôm nay')
  assert.equal(getDueInfo(new Date(2026, 0, 11, 1), now).text, 'Hết hạn ngày mai')
  assert.equal(getDueInfo(new Date(2026, 0, 18, 1), now).soon, false)
  const dateOnly = '2026-01-10T00:00:00+00:00'
  assert.equal(getDueInfo(dateOnly, new Date('2026-01-10T23:59:00+07:00')).overdue, false)
  assert.equal(getDueInfo(dateOnly, new Date('2026-01-11T00:00:00+07:00')).overdue, true)
})

test('bài cần làm bỏ bài đã nộp và xếp theo hạn; bài nộp giữ lần mới nhất', () => {
  const subs = toSubmissionMap([{ id: 's2', assignment_id: 1 }, { id: 's1', assignment_id: 1 }])
  assert.equal(subs[1].id, 's2')
  const todo = getTodoAssignments([{ id: 1 }, { id: 2 }, { id: 3, due_date: '2026-02-01' }, { id: 4, due_date: '2026-01-01' }], subs)
  assert.deepEqual(todo.map((a) => a.id), [4, 3, 2])
})

test('câu đã trả lời: đáp án A (0) vẫn tính, chữ trống và chỉ đánh dấu thì không', () => {
  const mcq = { question_type: 'multiple_choice' }
  assert.equal(isAnswered(mcq, { selected_option_index: 0 }), true)
  assert.equal(isAnswered(mcq, { flagged: true }), false)
  assert.equal(isAnswered({ question_type: 'essay' }, { answer_text: '  ' }), false)
  assert.equal(isAnswered({ question_type: 'essay' }, { answer_text: 'Hi' }), true)
  assert.equal(isAnswered(mcq, undefined), false)
})

test('gộp câu trả lời: câu chưa lưu ở máy này thắng, còn lại theo máy chủ', () => {
  const merged = mergeAnswers(
    { moi: { selected_option_index: 2, pending: true }, cu: { selected_option_index: 0, flagged: true, pending: false }, banCu: { answer_text: 'x' } },
    [{ question_id: 'moi', selected_option_index: 1 }, { question_id: 'cu', selected_option_index: 1 }, { question_id: 'mayKhac', answer_text: 'hi' }]
  )
  assert.equal(merged.moi.selected_option_index, 2)
  assert.equal(merged.moi.pending, true)
  assert.equal(merged.cu.selected_option_index, 1)
  assert.equal(merged.cu.flagged, true)
  assert.equal(merged.banCu.pending, true)
  assert.equal(merged.mayKhac.answer_text, 'hi')
  assert.deepEqual(mergeAnswers({}), {})
})

test('lời khen theo phần trăm điểm', () => {
  assert.deepEqual([100, 75, 50, 0].map(getResultPraise), ['Xuất sắc!', 'Làm tốt lắm!', 'Khá ổn, cố thêm chút nữa nhé!', 'Xem lại câu sai rồi thử lại nhé!'])
})
