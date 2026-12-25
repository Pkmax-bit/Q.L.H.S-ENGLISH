import api, { getList } from './api'

const lessonsService = {
  getAll: (params) => getList('/lessons', params),
  getById: (id) => api.get(`/lessons/${id}`),
  create: (data) => api.post('/lessons', data),
  update: (id, data) => api.put(`/lessons/${id}`, data),
  delete: (id) => api.delete(`/lessons/${id}`),
}

export default lessonsService
