const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_BASE_API_URL ||
  'http://localhost:3000/api/v1'

const recentFingerprints = new Map()
let sessionReportCount = 0
let lastNetworkErrorAt = 0
const MAX_SESSION_REPORTS = 15

export function shouldIgnoreClientError({ message = '', error_code = '' } = {}) {
  const cleanMsg = String(message || '').trim()
  if (!cleanMsg) return true
  if (cleanMsg.includes('ResizeObserver loop')) return true
  if (/request aborted|aborterror|err_canceled/i.test(cleanMsg)) return true
  if (typeof navigator !== 'undefined' && navigator.onLine === false && error_code === 'NETWORK_ERROR') {
    return true
  }
  return false
}

export function generateClientTicketCode() {
  const now = new Date()
  const yy = String(now.getUTCFullYear()).slice(-2)
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(now.getUTCDate()).padStart(2, '0')
  const bytes = new Uint8Array(3)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < 3; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  const rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
  return `CLI-${yy}${mm}${dd}-${rand}`
}

export function rememberErrorTicket(ticketCode) {
  if (!ticketCode || typeof window === 'undefined') return
  window.__terraLastErrorTicket = { code: ticketCode, at: Date.now() }
}

export function reportClientError({
  message,
  error_code = 'FRONTEND_RUNTIME_ERROR',
  severity = 'error',
  path,
  http_method = 'CLIENT',
  status_code = null,
  stack = null,
  component = null,
  metadata = {}
} = {}) {
  try {
    if (typeof window === 'undefined') return null
    const cleanMsg = String(message || 'Unhandled frontend error').trim().slice(0, 1000)
    if (shouldIgnoreClientError({ message: cleanMsg, error_code })) return null

    const now = Date.now()
    if (error_code === 'NETWORK_ERROR') {
      if (now - lastNetworkErrorAt < 30_000) {
        return window.__terraLastErrorTicket?.code || null
      }
      lastNetworkErrorAt = now
    }

    const routePath = String(path || `${window.location.pathname}${window.location.search}` || '/').slice(0, 500)
    const fp = `${error_code}|${routePath}|${cleanMsg.slice(0, 120)}`
    const prevAt = recentFingerprints.get(fp)
    if (prevAt && now - prevAt < 60_000) {
      return window.__terraLastErrorTicket?.code || null
    }
    if (sessionReportCount >= MAX_SESSION_REPORTS) {
      return null
    }

    recentFingerprints.set(fp, now)
    sessionReportCount += 1

    const ticketCode = generateClientTicketCode()
    rememberErrorTicket(ticketCode)

    const token = localStorage.getItem('terra_access_token')
    const headers = { 'Content-Type': 'application/json' }
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }

    fetch(`${API_BASE_URL}/system-logs/client`, {
      method: 'POST',
      headers,
      keepalive: true,
      body: JSON.stringify({
        ticket_code: ticketCode,
        severity,
        error_code: String(error_code).slice(0, 80),
        message: cleanMsg,
        path: routePath,
        http_method: String(http_method || 'CLIENT').slice(0, 16),
        status_code,
        stack: stack ? String(stack).slice(0, 4000) : null,
        component: component ? String(component).slice(0, 200) : null,
        metadata: {
          ...metadata,
          route_path: routePath,
          viewport: `${window.innerWidth}x${window.innerHeight}`
        }
      })
    }).catch(() => {})

    return ticketCode
  } catch {
    return null
  }
}

export function installGlobalErrorTracker(app, router) {
  if (typeof window === 'undefined' || window.__terraErrorTrackerInstalled) return
  window.__terraErrorTrackerInstalled = true

  app.config.errorHandler = (err, instance, info) => {
    const componentName = instance?.$options?.name || instance?.$options?.__name || 'VueComponent'
    const currentPath = router?.currentRoute?.value?.fullPath || window.location.pathname
    reportClientError({
      message: err?.message || String(err || 'Vue render error'),
      error_code: 'VUE_RUNTIME_ERROR',
      severity: 'critical',
      path: currentPath,
      stack: err?.stack || null,
      component: `${componentName} (${info || 'unknown hook'})`
    })
    if (import.meta.env.DEV) {
      console.error('[TERRA ErrorTracker]', err, info)
    }
  }

  window.addEventListener('error', (event) => {
    if (!event?.message && !event?.error) return
    const currentPath = router?.currentRoute?.value?.fullPath || window.location.pathname
    reportClientError({
      message: event?.error?.message || event?.message || 'Window runtime error',
      error_code: 'WINDOW_RUNTIME_ERROR',
      severity: 'critical',
      path: currentPath,
      stack: event?.error?.stack || `${event.filename || ''}:${event.lineno || 0}:${event.colno || 0}`,
      component: event.filename || 'window'
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason
    // Axios API rejections handled by our API interceptor have .code and no .stack from JS runtime crash
    if (reason && typeof reason === 'object' && reason.code && !reason.stack && reason.ticket_code) {
      return
    }
    const currentPath = router?.currentRoute?.value?.fullPath || window.location.pathname
    reportClientError({
      message: reason?.message || (typeof reason === 'string' ? reason : 'Unhandled promise rejection'),
      error_code: reason?.code || 'UNHANDLED_PROMISE_REJECTION',
      severity: 'error',
      path: currentPath,
      stack: reason?.stack || null,
      component: 'PromiseRejection'
    })
  })
}
