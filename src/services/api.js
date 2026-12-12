import axios from 'axios'
import { rememberErrorTicket, reportClientError } from './errorTracker'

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
    let ticketCode = error?.response?.data?.ticketCode || rawPayload?.ticket_code || null
    const requestId = error?.response?.data?.requestId || null
    const payload = rawPayload
      ? { ...rawPayload }
      : {
          code: 'NETWORK_ERROR',
          message: error.message || 'Gagal terhubung ke server API.'
        }
    const isAbortedRequest =
      axios.isCancel(error) ||
      error?.code === 'ERR_CANCELED' ||
      error?.name === 'AbortError' ||
      /request aborted|aborted/i.test(String(error?.message || ''))
    const isBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false

    if (
      !error?.response &&
      !isAbortedRequest &&
      !isBrowserOffline &&
      !String(error?.config?.url || '').includes('/system-logs/client')
    ) {
      ticketCode =
        reportClientError({
          message: payload.message,
          error_code: payload.code || 'NETWORK_ERROR',
          severity: 'error',
          path: String(error?.config?.url || window.location.pathname),
          http_method: String(error?.config?.method || 'GET').toUpperCase(),
          status_code: 0,
          component: 'AxiosClient'
        }) || ticketCode
    }
    if (ticketCode) {
      payload.ticket_code = ticketCode
      rememberErrorTicket(ticketCode)
    }
    if (requestId) {
      payload.request_id = requestId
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
