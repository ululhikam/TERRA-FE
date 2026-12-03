import axios from 'axios'

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_BASE_URL ||
    import.meta.env.VITE_BASE_API_URL ||
    'http://localhost:3000/api/v1',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json'
  }
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('terra_access_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  if (config.data instanceof FormData) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type')
    } else {
      delete config.headers['Content-Type']
    }
  }
  return config
})

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error?.response?.status
    const payload = error?.response?.data?.error || {
      code: 'NETWORK_ERROR',
      message: error.message || 'Gagal terhubung ke server API.'
    }
    if (status === 401 && ['INVALID_TOKEN', 'UNAUTHORIZED'].includes(payload?.code)) {
      try {
        localStorage.removeItem('terra_access_token')
        localStorage.removeItem('terra_user')
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('terra:auth-expired'))
        }
      } catch {
        // ignore storage errors
      }
    }
    return Promise.reject(payload)
  }
)

export default api
