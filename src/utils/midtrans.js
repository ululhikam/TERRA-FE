let snapScriptPromise = null
let loadedScriptKey = ''

/**
 * Dynamically load Midtrans Snap.js once using server-provided snapJsUrl & clientKey.
 */
export function loadMidtransSnapScript({ clientKey, snapJsUrl } = {}) {
  const resolvedKey =
    String(clientKey || import.meta.env.VITE_MIDTRANS_CLIENT_KEY || '').trim()
  const resolvedUrl =
    String(snapJsUrl || '').trim() ||
    (import.meta.env.VITE_MIDTRANS_IS_PRODUCTION === 'true'
      ? 'https://app.midtrans.com/snap/snap.js'
      : 'https://app.sandbox.midtrans.com/snap/snap.js')

  if (!resolvedKey) {
    return Promise.reject(
      new Error('MIDTRANS_CLIENT_KEY belum dikonfigurasi pada server atau environment.')
    )
  }

  if (typeof window !== 'undefined' && window.snap && loadedScriptKey === `${resolvedUrl}::${resolvedKey}`) {
    return Promise.resolve(window.snap)
  }

  if (snapScriptPromise && loadedScriptKey === `${resolvedUrl}::${resolvedKey}`) {
    return snapScriptPromise
  }

  loadedScriptKey = `${resolvedUrl}::${resolvedKey}`
  snapScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-terra-midtrans="snap"]')
    if (existing) {
      existing.remove()
    }

    const script = document.createElement('script')
    script.src = resolvedUrl
    script.type = 'text/javascript'
    script.async = true
    script.setAttribute('data-client-key', resolvedKey)
    script.setAttribute('data-terra-midtrans', 'snap')
    script.onload = () => {
      if (window.snap) {
        resolve(window.snap)
      } else {
        snapScriptPromise = null
        reject(new Error('Midtrans Snap gagal diinisialisasi di browser.'))
      }
    }
    script.onerror = () => {
      snapScriptPromise = null
      reject(new Error('Gagal memuat script pembayaran Midtrans Snap. Periksa koneksi internet Anda.'))
    }
    document.head.appendChild(script)
  })

  return snapScriptPromise
}

/**
 * Open Midtrans Snap popup and resolve with the user's completion status.
 */
export async function openMidtransSnap(snapToken, config = {}) {
  if (!snapToken) {
    throw new Error('Token pembayaran Midtrans Snap tidak tersedia.')
  }
  const snap = await loadMidtransSnapScript(config)
  return new Promise((resolve, reject) => {
    snap.pay(snapToken, {
      onSuccess(result) {
        resolve({ status: 'success', result })
      },
      onPending(result) {
        resolve({ status: 'pending', result })
      },
      onError(result) {
        reject(new Error(result?.status_message || 'Pembayaran gagal diproses oleh Midtrans.'))
      },
      onClose() {
        resolve({ status: 'closed', result: null })
      }
    })
  })
}

const MIDTRANS_SETTLED_ERROR_CODES = new Set([
  'PAYMENT_ALREADY_SETTLED',
  'PAYMENT_ALREADY_CAPTURED',
  'ORDER_ALREADY_PAID',
  'TX_ALREADY_PAID'
])

const MIDTRANS_GATEWAY_ERROR_CODES = new Set([
  'PAYMENT_GATEWAY_UNREACHABLE',
  'PAYMENT_GATEWAY_ERROR',
  'PAYMENT_GATEWAY_NOT_CONFIGURED',
  'NETWORK_ERROR',
  'ECONNABORTED',
  'ETIMEDOUT'
])

const MIDTRANS_CANCEL_FAILED_CODES = new Set([
  'PAYMENT_CANCEL_FAILED',
  'PAYMENT_CANCELLATION_FAILED',
  'CANCEL_FAILED'
])

function normalizeMidtransErrorText(err) {
  return `${err?.code || ''} ${err?.message || ''}`.toLowerCase()
}

export function isMidtransSettledError(err) {
  if (MIDTRANS_SETTLED_ERROR_CODES.has(String(err?.code || '').toUpperCase())) return true
  const text = normalizeMidtransErrorText(err)
  return (
    text.includes('payment_already_settled') ||
    text.includes('already settled') ||
    text.includes('sudah berhasil diselesaikan') ||
    text.includes('sudah lunas')
  )
}

export function isMidtransGatewayUnavailableError(err) {
  if (MIDTRANS_GATEWAY_ERROR_CODES.has(String(err?.code || '').toUpperCase())) return true
  const text = normalizeMidtransErrorText(err)
  return (
    text.includes('payment_gateway_unreachable') ||
    text.includes('tidak dapat dihubungi') ||
    text.includes('gagal menghubungi server midtrans') ||
    text.includes('timeout') ||
    text.includes('network error')
  )
}

export function isMidtransCancelFailedError(err) {
  if (MIDTRANS_CANCEL_FAILED_CODES.has(String(err?.code || '').toUpperCase())) return true
  const text = normalizeMidtransErrorText(err)
  return (
    text.includes('payment_cancel_failed') ||
    text.includes('payment_cancellation_failed') ||
    text.includes('cancel_failed') ||
    text.includes('gagal membatalkan sesi pembayaran') ||
    text.includes('pembatalan sesi pembayaran gagal')
  )
}

export function classifyMidtransError(err) {
  if (isMidtransSettledError(err)) return 'settled'
  if (isMidtransCancelFailedError(err)) return 'cancel_failed'
  if (isMidtransGatewayUnavailableError(err)) return 'gateway_unavailable'
  return 'unknown'
}

export function describeMidtransActionError(err, fallback = 'Terjadi kesalahan pada pembayaran Midtrans.') {
  const kind = classifyMidtransError(err)
  if (kind === 'settled') {
    return 'Pembayaran sudah diterima Midtrans. Status terbaru sedang dimuat; pembatalan tidak dilakukan.'
  }
  if (kind === 'cancel_failed') {
    return 'Sesi pembayaran sebelumnya gagal dibatalkan di Midtrans. Status terbaru sedang dimuat; silakan coba lagi.'
  }
  if (kind === 'gateway_unavailable') {
    return 'Gateway Midtrans tidak dapat dihubungi. Pembatalan/pembayaran belum diproses; status terbaru sedang dimuat.'
  }
  return err?.message || fallback
}

export function isMidtransCancelFailurePayload(payload) {
  if (!payload || typeof payload !== 'object') return false
  if (payload.cancel_failed === true || payload.cancellation_failed === true) return true
  if (payload.cancelled === false) return true
  return [payload.cancel, payload.cancel_result, payload.midtrans, payload.gateway].some(
    (result) =>
      result &&
      typeof result === 'object' &&
      (result.cancelled === false || result.unreachable === true)
  )
}

export const SETTLED_ORDER_PAYMENT_STATUSES = ['Paid', 'Verified', 'Not Required']
export const INACTIVE_ORDER_STATUSES = ['Cancelled', 'Expired', 'Denied', 'Refunded']

export function isOrderPaidState(order) {
  if (!order) return false
  return (
    order.order_status === 'Confirmed' ||
    SETTLED_ORDER_PAYMENT_STATUSES.includes(order.payment_status)
  )
}

export function isOrderInactiveState(order) {
  if (!order) return false
  return (
    INACTIVE_ORDER_STATUSES.includes(order.order_status) ||
    INACTIVE_ORDER_STATUSES.includes(order.payment_status)
  )
}

export function isOrderPendingPayment(order) {
  if (!order) return false
  return (
    !isOrderInactiveState(order) &&
    !isOrderPaidState(order) &&
    Number(order.total || 0) > 0
  )
}
