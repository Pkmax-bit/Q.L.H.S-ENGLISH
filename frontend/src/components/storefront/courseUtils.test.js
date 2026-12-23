// Chạy: node --test src/components/storefront/courseUtils.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { discountPercent, filterCourses, isSoldOut, optionsOf } from './courseUtils.js'

const courses = [
  { slug: 'a', title: 'Giao tiếp tự tin', level: 'Cơ bản', category: 'Giao tiếp', price: 900000 },
  { slug: 'b', title: 'TOEIC 650+', level: 'Trung cấp', category: 'Luyện thi', price: 2500000 },
  { slug: 'c', title: 'Đọc hiểu', level: null, category: null, price: 0 },
]
const slugs = (filters) => filterCourses(courses, filters).map((c) => c.slug).join('')

test('tìm không cần dấu, mọi từ phải khớp', () => {
  assert.equal(slugs({ q: 'GIAO tiep' }), 'a')
  assert.equal(slugs({ q: 'doc' }), 'c')
  assert.equal(slugs({ q: 'toeic giao' }), '')
})

test('lọc và sắp xếp, không đổi mảng gốc', () => {
  assert.equal(slugs({ level: 'Trung cấp' }), 'b')
  assert.equal(slugs({ sort: 'gia-tang' }), 'cab')
  assert.equal(slugs({ sort: 'gia-giam' }), 'bac')
  assert.equal(slugs(), 'abc')
  assert.deepEqual(optionsOf(courses, 'level'), ['Cơ bản', 'Trung cấp'])
})

test('giảm giá và chỗ còn lại', () => {
  assert.equal(discountPercent(2500000, 3200000), 21)
  assert.equal(discountPercent(100, null), 0)
  assert.equal(discountPercent(100, 100), 0)
  assert.equal(isSoldOut({ seats_left: null }), false)
  assert.equal(isSoldOut({ seats_left: 0 }), true)
})
