import api from './api'

const courseAdminService = {
  getSummary: () => api.get('/course-admin/summary'),
  getCourses: () => api.get('/course-admin/courses'),
  createCourse: (data) => api.post('/course-admin/courses', data),
  updateCourse: (id, data) => api.put(`/course-admin/courses/${id}`, data),
  deleteCourse: (id) => api.delete(`/course-admin/courses/${id}`),
  getOrders: (params) => api.get('/course-admin/orders', { params }),
  confirmOrder: (id, data) => api.post(`/course-admin/orders/${id}/confirm`, data),
  cancelOrder: (id, data) => api.post(`/course-admin/orders/${id}/cancel`, data),
}

export default courseAdminService
