import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001/api',
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor: attach token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

// Trang ai cũng xem được: phiên cũ hết hạn thì xem tiếp như khách, không đẩy về /login
const isPublicPage = () => /^\/($|login|dk\/|khoa-hoc|don-hang)/.test(window.location.pathname)

// Response interceptor: auto refresh on 401
let isRefreshing = false
let failedQueue = []

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error)
    } else {
      prom.resolve(token)
    }
  })
  failedQueue = []
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config

    // Don't intercept login/refresh requests
    if (
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/refresh')
    ) {
      return Promise.reject(error)
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        })
          .then((token) => {
            originalRequest._retry = true
            if (token) originalRequest.headers.Authorization = `Bearer ${token}`
            else delete originalRequest.headers.Authorization
            return api(originalRequest)
          })
          .catch((err) => Promise.reject(err))
      }

      originalRequest._retry = true
      isRefreshing = true

      try {
        const refreshToken = localStorage.getItem('refreshToken')
        if (!refreshToken) {
          throw new Error('No refresh token')
        }

        const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api'
        const { data } = await axios.post(`${baseURL}/auth/refresh`, { refreshToken })

        const result = data.data || data
        const newAccessToken = result.accessToken
        const newRefreshToken = result.refreshToken

        if (newAccessToken) {
          localStorage.setItem('accessToken', newAccessToken)
        }
        if (newRefreshToken) {
          localStorage.setItem('refreshToken', newRefreshToken)
        }

        api.defaults.headers.common.Authorization = `Bearer ${newAccessToken}`
        processQueue(null, newAccessToken)

        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
        return api(originalRequest)
      } catch (refreshError) {
        // Mất mạng hay máy chủ bận thì giữ phiên, lần gọi sau thử lại
        if (![400, 401, 403].includes(refreshError.response?.status) && localStorage.getItem('refreshToken')) {
          processQueue(refreshError, null)
          return Promise.reject(refreshError)
        }

        // Only redirect to login if refresh truly failed
        // Clear tokens but don't force redirect — let ProtectedRoute handle it
        localStorage.removeItem('accessToken')
        localStorage.removeItem('refreshToken')
        localStorage.removeItem('user')
        delete api.defaults.headers.common.Authorization

        if (isPublicPage()) {
          processQueue(null, null)
          delete originalRequest.headers.Authorization
          return api(originalRequest)
        }
        processQueue(refreshError, null)
        window.location.href = '/login'
        return Promise.reject(refreshError)
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject(error)
  }
)

/**
 * Danh sách đầy đủ: máy chủ mặc định trả 20 dòng, nhiều nhất 100, nên lấy nốt các trang sau.
 * Nơi gọi xin `page` hay `limit` dưới 100 là chỉ cần đúng một trang.
 */
export const getList = async (url, params) => {
  if (params?.page || params?.limit < 100) return api.get(url, { params })
  const getPage = (page) => api.get(url, { params: { limit: 100, ...params, page } })
  const first = await getPage(1)
  const count = first.data.pagination?.totalPages || 1
  const rest = await Promise.all(Array.from({ length: count - 1 }, (_, i) => getPage(i + 2)))
  first.data.data = first.data.data.concat(...rest.map((res) => res.data.data))
  return first
}

export default api
