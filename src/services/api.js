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
    const rawPayload = error?.response?.data?.error
    const payload = rawPayload
      ? { ...rawPayload }
      : {
          code: 'NETWORK_ERROR',
          message: error.message || 'Gagal terhubung ke server API.'
        }
    if (Array.isArray(payload.details) && payload.details.length > 0) {
      const detailMessages = payload.details
        .map((d) => {
          if (typeof d === 'string') return d
          const fieldLabel = d?.path || d?.field || ''
          const msg = d?.message || (fieldLabel ? `${fieldLabel} tidak valid` : '')
          return fieldLabel && msg && !msg.toLowerCase().includes(fieldLabel.toLowerCase())
            ? `${fieldLabel}: ${msg}`
            : msg
        })
        .filter(Boolean)
      if (detailMessages.length > 0) {
        payload.message = detailMessages.join(' • ')
      }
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
