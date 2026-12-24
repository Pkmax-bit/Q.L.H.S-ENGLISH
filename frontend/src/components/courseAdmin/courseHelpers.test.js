// Chạy: node --test src/components/courseAdmin/courseHelpers.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { publishChecklist, slugify, studentMessage, toForm, toPayload, validateCourse } from './courseHelpers.js'

test('form trống gửi lên thành giá trị hợp lệ cho server', () => {
  const payload = toPayload({ ...toForm(null), title: ' IELTS ', slug: 'giao tiếp Đi làm', description: '<p><br></p>', outcomes: [' a ', ' '] })
  assert.equal(payload.title, 'IELTS')
  assert.equal(payload.slug, 'giao-tiep-di-lam')
  assert.equal(payload.description, null)
  assert.equal(payload.price, 0)
  assert.equal(payload.compare_at_price, null)
  assert.equal(payload.class_id, null)
  assert.deepEqual(payload.outcomes, ['a'])
})

test('mô tả chỉ có ảnh vẫn được giữ', () => {
  const html = '<p><img src="/uploads/a.png"></p>'
  assert.equal(toPayload({ ...toForm(null), description: html }).description, html)
})

test('bản nháp chỉ cần tên, đăng bán cần giá và lớp', () => {
  const form = { ...toForm(null), title: 'IELTS' }
  assert.deepEqual(validateCourse(form, false), {})
  assert.deepEqual(Object.keys(validateCourse(form, true)), ['price', 'class_id'])
  assert.deepEqual(validateCourse({ ...form, price: '0', class_id: 'c1' }, true), {})
})

test('giá gốc phải lớn hơn giá bán', () => {
  const form = { ...toForm(null), title: 'IELTS', price: '900000' }
  assert.ok(validateCourse({ ...form, compare_at_price: '900000' }, false).compare_at_price)
  assert.deepEqual(validateCourse({ ...form, compare_at_price: '1000000' }, false), {})
})

test('giá 0đ được nhắc nhưng không chặn', () => {
  const missing = publishChecklist({ ...toForm({ price: 0, title: 'A', class_id: 'c' }) }).filter((i) => !i.done)
  assert.ok(missing.some((i) => i.label.includes('miễn phí')))
  assert.ok(missing.every((i) => !i.required))
})

test('slug bỏ dấu tiếng Việt', () => {
  assert.equal(slugify(' Tiếng Anh cho người đi làm! '), 'tieng-anh-cho-nguoi-di-lam')
})

test('không có mật khẩu tạm thì nhắc dùng tài khoản sẵn có', () => {
  const base = { student: { full_name: 'An', email: 'an@x.vn' }, courseTitle: 'A', loginUrl: 'u' }
  assert.match(studentMessage({ ...base, tempPassword: null }), /tài khoản sẵn có/)
  assert.match(studentMessage({ ...base, tempPassword: 'P@1' }), /Mật khẩu tạm: P@1/)
})
