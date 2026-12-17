import axios from 'axios'

function resolveApiBaseUrl() {
  const configured = (import.meta.env.VITE_API_URL || '').trim()
  if (typeof window !== 'undefined') {
    const isLocalHost = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost'
    const pointsLocalBackend = !configured || /^https?:\/\/(localhost|127\.0\.0\.1):8000\/?$/i.test(configured)
    // Use same-origin /api proxy when running locally through Vite to avoid IPv6 localhost vs 127.0.0.1 issues
    if (isLocalHost && pointsLocalBackend) {
      return ''
    }
  }
  return configured || 'http://127.0.0.1:8000'
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sign_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('sign_token')
      localStorage.removeItem('sign_user')
    }
    return Promise.reject(error)
  },
)

export default api
