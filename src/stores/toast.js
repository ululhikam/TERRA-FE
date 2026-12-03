import { defineStore } from 'pinia'
import { ref } from 'vue'

function consumeRecentErrorTicket() {
  if (typeof window === 'undefined') return null
  const recent = window.__terraLastErrorTicket
  if (!recent?.code) return null
  if (Date.now() - (recent.at || 0) > 2000) return null
  window.__terraLastErrorTicket = null
  return recent.code
}

export const useToastStore = defineStore('toast', () => {
  const toasts = ref([])

  function show(message, type = 'info', duration = 3500, options = {}) {
    const id = Date.now() + Math.random()
    const ticketCode =
      type === 'error' ? options?.ticketCode || consumeRecentErrorTicket() || null : options?.ticketCode || null
    const finalDuration = ticketCode && duration === 4500 ? 6500 : duration
    toasts.value.push({ id, message, type, ticketCode })
    setTimeout(() => {
      remove(id)
    }, finalDuration)
  }

  function success(message, options) {
    show(message, 'success', 3500, options)
  }

  function error(message, options) {
    show(message, 'error', 4500, options)
  }

  function warning(message, options) {
    show(message, 'warning', 3500, options)
  }

  function info(message, options) {
    show(message, 'info', 3500, options)
  }

  function remove(id) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  return { toasts, show, success, error, warning, info, remove }
})
