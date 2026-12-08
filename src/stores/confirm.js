import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useConfirmStore = defineStore('confirm', () => {
  const isOpen = ref(false)
  const mode = ref('confirm') // 'confirm' | 'prompt'
  const title = ref('Konfirmasi Tindakan')
  const message = ref('')
  const confirmText = ref('Ya, Lanjutkan')
  const cancelText = ref('Batal')
  const variant = ref('danger') // 'danger' | 'primary'

  const inputLabel = ref('Catatan / Alasan')
  const inputPlaceholder = ref('')
  const inputValue = ref('')
  const inputRequired = ref(false)
  const inputError = ref('')

  let resolver = null

  function resetInputFields(options = {}) {
    inputLabel.value = options.inputLabel || 'Catatan / Alasan'
    inputPlaceholder.value = options.inputPlaceholder || ''
    inputValue.value = options.defaultValue ?? options.inputValue ?? ''
    inputRequired.value = Boolean(options.inputRequired)
    inputError.value = ''
  }

  function settlePending(fallbackValue) {
    if (resolver) {
      const done = resolver
      resolver = null
      done(fallbackValue)
    }
  }

  function open(options = {}) {
    settlePending(mode.value === 'prompt' ? null : false)
    if (typeof options === 'string') {
      options = { message: options }
    }
    mode.value = 'confirm'
    title.value = options.title || 'Konfirmasi Tindakan'
    message.value = options.message || 'Apakah Anda yakin ingin melanjutkan tindakan ini?'
    confirmText.value = options.confirmText || 'Ya, Lanjutkan'
    cancelText.value = options.cancelText || 'Batal'
    variant.value = options.variant || options.tone || 'danger'
    resetInputFields()
    isOpen.value = true

    return new Promise((resolve) => {
      resolver = resolve
    })
  }

  function prompt(options = {}) {
    settlePending(mode.value === 'prompt' ? null : false)
    if (typeof options === 'string') {
      options = { message: options }
    }
    mode.value = 'prompt'
    title.value = options.title || 'Masukkan Catatan'
    message.value = options.message || 'Silakan isi catatan sebelum melanjutkan tindakan ini.'
    confirmText.value = options.confirmText || 'Kirim'
    cancelText.value = options.cancelText || 'Batal'
    variant.value = options.variant || options.tone || 'primary'
    resetInputFields(options)
    isOpen.value = true

    return new Promise((resolve) => {
      resolver = resolve
    })
  }

  function resolveConfirm(accepted) {
    if (accepted && mode.value === 'prompt') {
      const trimmed = String(inputValue.value || '').trim()
      if (inputRequired.value && !trimmed) {
        inputError.value = 'Catatan/alasan wajib diisi.'
        return
      }
      isOpen.value = false
      if (resolver) {
        const done = resolver
        resolver = null
        done(trimmed)
      }
      return
    }

    isOpen.value = false
    if (resolver) {
      const done = resolver
      resolver = null
      done(mode.value === 'prompt' ? null : Boolean(accepted))
    }
  }

  return {
    isOpen,
    mode,
    title,
    message,
    confirmText,
    cancelText,
    variant,
    inputLabel,
    inputPlaceholder,
    inputValue,
    inputRequired,
    inputError,
    open,
    prompt,
    confirm: () => resolveConfirm(true),
    cancel: () => resolveConfirm(false)
  }
})
