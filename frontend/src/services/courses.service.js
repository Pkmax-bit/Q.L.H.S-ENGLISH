import api from './api'

const tokenKey = (code) => `courseOrder:${code}`

const coursesService = {
  getAll: () => api.get('/courses'),
  getBySlug: (slug) => api.get(`/courses/${encodeURIComponent(slug)}`),
  getPreview: (slug, lessonId) =>
    api.get(`/courses/${encodeURIComponent(slug)}/preview/${encodeURIComponent(lessonId)}`),
  createOrder: (slug, data) => api.post(`/courses/${encodeURIComponent(slug)}/orders`, data),
  trackOrder: (code, token) =>
    api.get(`/course-orders/track/${encodeURIComponent(code)}`, { headers: { 'X-Order-Token': token } }),

  // Mã truy cập đơn chỉ nằm ở localStorage và header, không đưa lên URL.
  saveOrderToken: (code, token) => localStorage.setItem(tokenKey(code), token),
  getOrderToken: (code) => localStorage.getItem(tokenKey(code)),
}

export default coursesService
