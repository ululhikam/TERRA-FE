<script setup>
import { onMounted, onUnmounted } from 'vue'
import { AlertTriangle, HelpCircle, X } from 'lucide-vue-next'
import { useConfirmStore } from '@/stores/confirm'

const confirmStore = useConfirmStore()

function onKeyDown(e) {
  if (e.key === 'Escape' && confirmStore.isOpen) {
    confirmStore.cancel()
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown))
onUnmounted(() => window.removeEventListener('keydown', onKeyDown))
</script>

<template>
  <Teleport to="body">
    <Transition name="terra-confirm">
      <div
        v-if="confirmStore.isOpen"
        class="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        @click.self="confirmStore.cancel()"
      >
        <div
          class="w-full max-w-md rounded-2xl border-2 border-black bg-[#fafaf9] p-5 sm:p-6 shadow-[6px_6px_0_#000] space-y-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-3">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-black shadow-[2px_2px_0_#000]"
                :class="confirmStore.variant === 'danger' ? 'bg-rose-400 text-black' : 'bg-[#72a5e4] text-black'"
              >
                <AlertTriangle v-if="confirmStore.variant === 'danger'" class="h-5 w-5" />
                <HelpCircle v-else class="h-5 w-5" />
              </div>
              <div class="space-y-1">
                <h3 class="text-base sm:text-lg font-black text-black leading-snug">
                  {{ confirmStore.title }}
                </h3>
                <p class="text-sm text-slate-700 leading-relaxed">
                  {{ confirmStore.message }}
                </p>
              </div>
            </div>

            <button
              type="button"
              @click="confirmStore.cancel()"
              class="rounded-lg border border-black/20 p-1 text-slate-500 hover:bg-black hover:text-white transition-colors shrink-0"
              aria-label="Tutup dialog"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <div v-if="confirmStore.mode === 'prompt'" class="space-y-1.5">
            <label class="block text-xs font-bold text-black">
              {{ confirmStore.inputLabel }}
              <span v-if="confirmStore.inputRequired" class="text-rose-600">*</span>
            </label>
            <textarea
              v-model="confirmStore.inputValue"
              @input="confirmStore.inputError = ''"
              rows="3"
              :placeholder="confirmStore.inputPlaceholder"
              class="w-full rounded-xl border-2 border-black bg-white p-2.5 text-xs text-black placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#72a5e4]"
            />
            <p v-if="confirmStore.inputError" class="text-[11px] font-bold text-rose-600">
              {{ confirmStore.inputError }}
            </p>
          </div>

          <div class="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              @click="confirmStore.cancel()"
              class="rounded-xl border-2 border-black bg-white px-4 py-2 text-xs sm:text-sm font-bold text-black hover:bg-slate-100 transition-colors"
            >
              {{ confirmStore.cancelText }}
            </button>
            <button
              type="button"
              @click="confirmStore.confirm()"
              class="rounded-xl border-2 border-black px-4 py-2 text-xs sm:text-sm font-black text-black shadow-[3px_3px_0_#000] hover:-translate-y-0.5 active:translate-y-0 transition-all"
              :class="
                confirmStore.variant === 'danger'
                  ? 'bg-rose-500 text-white hover:bg-rose-600'
                  : 'bg-[#72a5e4] text-black hover:bg-[#5c94d8]'
              "
            >
              {{ confirmStore.confirmText }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.terra-confirm-enter-active,
.terra-confirm-leave-active {
  transition: opacity 0.16s ease;
}
.terra-confirm-enter-from,
.terra-confirm-leave-to {
  opacity: 0;
}
</style>
