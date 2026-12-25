import api, { getList } from './api'

const studentsService = {
  getAll: (params) => getList('/students', params),
  getById: (id) => api.get(`/students/${id}`),
  create: (data) => api.post('/students', data),
  update: (id, data) => api.put(`/students/${id}`, data),
  delete: (id) => api.delete(`/students/${id}`),
}

export default studentsService
