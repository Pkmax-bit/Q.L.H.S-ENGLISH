import { formatCurrency } from '../../utils/formatCurrency.js'

/** Bỏ dấu và hoa thường để gõ "giao tiep" vẫn ra "Giao tiếp". */
export const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()

export const optionsOf = (courses, key) =>
  [...new Set(courses.map((c) => c[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'))

export function filterCourses(courses, { q = '', level = '', category = '', sort = '' } = {}) {
  const words = fold(q).split(/\s+/).filter(Boolean)
  const result = courses.filter((c) => {
    if (level && c.level !== level) return false
    if (category && c.category !== category) return false
    const haystack = fold([c.title, c.subtitle, c.level, c.category].join(' '))
    return words.every((word) => haystack.includes(word))
  })
  if (sort === 'gia-tang') result.sort((a, b) => Number(a.price) - Number(b.price))
  if (sort === 'gia-giam') result.sort((a, b) => Number(b.price) - Number(a.price))
  return result
}

export const isFree = (price) => Number(price) === 0
export const priceLabel = (price) => (isFree(price) ? 'Miễn phí' : formatCurrency(price))

export function discountPercent(price, compareAt) {
  if (!compareAt || Number(compareAt) <= Number(price)) return 0
  // Làm tròn xuống để không quảng cáo quá mức giảm thật
  return Math.floor((1 - Number(price) / Number(compareAt)) * 100)
}

/** null = không giới hạn chỗ */
export const isSoldOut = (course) => course.seats_left != null && course.seats_left <= 0

/** Nơi người dùng bắt đầu sau khi có tài khoản */
export const accountPath = (user) => (!user ? '/login' : user.role === 'student' ? '/learning' : '/dashboard')

export function loadErrorMessage(err, fallback = 'Máy chủ đang bận. Bạn thử lại sau ít phút nhé.') {
  if (!err?.response) return 'Chưa kết nối được máy chủ. Bạn kiểm tra mạng rồi thử lại nhé.'
  if (err.response.status === 429) return 'Bạn thao tác hơi nhanh. Chờ khoảng một phút rồi thử lại nhé.'
  return fallback
}
