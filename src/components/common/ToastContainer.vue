<script setup>
import { ref } from 'vue'
import { useToastStore } from '@/stores/toast'
import { CheckCircle2, AlertCircle, Info, X, Copy, Check } from 'lucide-vue-next'

const toastStore = useToastStore()
const copiedId = ref(null)

async function copyTicket(t) {
  if (!t?.ticketCode) return
  try {
    await navigator.clipboard.writeText(t.ticketCode)
    copiedId.value = t.id
    setTimeout(() => {
      if (copiedId.value === t.id) copiedId.value = null
    }, 2000)
  } catch {
    // ignore clipboard fallback
  }
}
</script>

<template>
  <div class="fixed right-4 bottom-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
    <TransitionGroup name="toast">
      <div
        v-for="t in toastStore.toasts"
        :key="t.id"
        class="pointer-events-auto flex items-start gap-3 rounded-xl border-2 px-4 py-3 shadow-[4px_4px_0_#000] bg-white"
        :class="{
          'border-emerald-700 text-emerald-950': t.type === 'success',
          'border-black text-rose-950': t.type === 'error',
          'border-amber-600 text-amber-950': t.type === 'warning',
          'border-slate-700 text-slate-900': t.type === 'info'
        }"
      >
        <CheckCircle2 v-if="t.type === 'success'" class="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
        <AlertCircle v-else-if="t.type === 'error' || t.type === 'warning'" class="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
        <Info v-else class="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" />
        <div class="flex-1 min-w-0">
          <p class="text-sm font-semibold leading-snug">{{ t.message }}</p>
          <div
            v-if="t.ticketCode"
            class="mt-2 flex items-center justify-between gap-2 rounded-lg border border-black/30 bg-[#fafaf9] px-2.5 py-1 text-[11px] text-black"
          >
            <span class="truncate">
              Kode Tiket: <strong class="font-mono font-bold">{{ t.ticketCode }}</strong>
            </span>
            <button
              type="button"
              @click="copyTicket(t)"
              class="inline-flex items-center gap-1 rounded border border-black bg-white px-2 py-0.5 text-[10px] font-bold hover:bg-[#72a5e4] transition-colors shrink-0"
            >
              <Check v-if="copiedId === t.id" class="h-3 w-3 text-emerald-700" />
              <Copy v-else class="h-3 w-3" />
              <span>{{ copiedId === t.id ? 'Tersalin' : 'Salin' }}</span>
            </button>
          </div>
        </div>
        <button @click="toastStore.remove(t.id)" class="text-slate-400 hover:text-black shrink-0">
          <X class="h-4 w-4" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
