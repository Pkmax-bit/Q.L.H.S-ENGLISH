import api, { getList } from './api'

const facilitiesService = {
  getAll: (params) => getList('/facilities', params),
  getById: (id) => api.get(`/facilities/${id}`),
  create: (data) => api.post('/facilities', data),
  update: (id, data) => api.put(`/facilities/${id}`, data),
  delete: (id) => api.delete(`/facilities/${id}`),
}

export default facilitiesService
