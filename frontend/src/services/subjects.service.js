import api, { getList } from './api'

const subjectsService = {
  getAll: (params) => getList('/subjects', params),
  getById: (id) => api.get(`/subjects/${id}`),
  create: (data) => api.post('/subjects', data),
  update: (id, data) => api.put(`/subjects/${id}`, data),
  delete: (id) => api.delete(`/subjects/${id}`),
}

export default subjectsService
