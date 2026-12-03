import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useConfirmStore = defineStore('confirm', () => {
  const isOpen = ref(false)
  const title = ref('Konfirmasi Tindakan')
  const message = ref('')
  const confirmText = ref('Ya, Lanjutkan')
  const cancelText = ref('Batal')
  const variant = ref('danger') // 'danger' | 'primary'

  let resolver = null

  function open(options = {}) {
    if (typeof options === 'string') {
      options = { message: options }
    }
    title.value = options.title || 'Konfirmasi Tindakan'
    message.value = options.message || 'Apakah Anda yakin ingin melanjutkan tindakan ini?'
    confirmText.value = options.confirmText || 'Ya, Lanjutkan'
    cancelText.value = options.cancelText || 'Batal'
    variant.value = options.variant || 'danger'
    isOpen.value = true

    return new Promise((resolve) => {
      resolver = resolve
    })
  }

  function resolveConfirm(accepted) {
    isOpen.value = false
    if (resolver) {
      const done = resolver
      resolver = null
      done(Boolean(accepted))
    }
  }

  return {
    isOpen,
    title,
    message,
    confirmText,
    cancelText,
    variant,
    open,
    confirm: () => resolveConfirm(true),
    cancel: () => resolveConfirm(false)
  }
})
