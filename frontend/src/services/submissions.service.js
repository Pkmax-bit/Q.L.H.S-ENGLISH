import api, { getList } from './api'

const submissionsService = {
  // Student
  start: (data) => api.post('/submissions/start', data),
  // Wifi treo có thể giữ yêu cầu rất lâu: hết giờ chờ thì coi như mất mạng và thử lại
  saveDraft: (id, answers) => api.put(`/submissions/${id}/draft`, { answers }, { timeout: 10000 }),
  submit: (id, data) => api.post(`/submissions/${id}/submit`, data, { timeout: 30000 }),
  getMy: (params) => getList('/submissions/my', params),
  getMyForAssignment: (assignmentId) => api.get(`/submissions/my/${assignmentId}`),

  // Teacher/Admin
  getByAssignment: (assignmentId, params) => getList(`/submissions/assignment/${assignmentId}`, params),
  grade: (id, data) => api.post(`/submissions/${id}/grade`, data),
  getGradeBook: (classId) => api.get(`/submissions/gradebook/${classId}`),

  // Common
  getById: (id) => api.get(`/submissions/${id}`),
}

export default submissionsService
