<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import TerraLogo from '@/components/common/TerraLogo.vue'
import { ShieldCheck, Lock, User, AlertTriangle } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const workspaceStore = useEventWorkspaceStore()
const toast = useToastStore()

const token = ref(route.query.token ? String(route.query.token) : '')
const loadingInvite = ref(true)
const submitting = ref(false)
const invite = ref(null)
const errorMsg = ref('')

const fullName = ref('')
const password = ref('')
const confirmSwitchSession = ref(false)

const currentLoggedEmail = computed(() => String(authStore.user?.email || '').trim())
const invitedEmail = computed(() => String(invite.value?.email || '').trim())

const isSameLoggedInUser = computed(
  () =>
    authStore.isAuthenticated &&
    Boolean(currentLoggedEmail.value) &&
    currentLoggedEmail.value.toLowerCase() === invitedEmail.value.toLowerCase()
)

const isDifferentLoggedInUser = computed(
  () =>
    authStore.isAuthenticated &&
    Boolean(currentLoggedEmail.value) &&
    Boolean(invitedEmail.value) &&
    currentLoggedEmail.value.toLowerCase() !== invitedEmail.value.toLowerCase()
)

onMounted(async () => {
  if (!token.value) {
    errorMsg.value = 'Tautan undangan tidak memiliki token yang valid.'
    loadingInvite.value = false
    return
  }

  try {
    const data = await authStore.fetchInvite(token.value)
    invite.value = data
    fullName.value = data.name || (isSameLoggedInUser.value ? authStore.user?.full_name || '' : '')
  } catch (err) {
    errorMsg.value = err?.message || 'Undangan tidak ditemukan atau sudah kedaluwarsa.'
  } finally {
    loadingInvite.value = false
  }
})

async function handleAccept() {
  errorMsg.value = ''
  if (isDifferentLoggedInUser.value && !confirmSwitchSession.value) {
    errorMsg.value =
      'Centang konfirmasi pergantian sesi terlebih dahulu, atau buka tautan ini di jendela Incognito agar akun sebelumnya tidak keluar.'
    return
  }
  if (!isSameLoggedInUser.value && password.value.length < 6) {
    errorMsg.value = 'Kata sandi minimal 6 karakter.'
    return
  }
  submitting.value = true
  try {
    const result = await authStore.acceptInvite({
      token: token.value,
      full_name: fullName.value.trim(),
      ...(isSameLoggedInUser.value ? {} : { password: password.value })
    })
    await workspaceStore.fetchOrganizerWorkspace()
    toast.success(`Bergabung sebagai panitia ${invite.value?.event_title || ''}!`)
    router.replace(`/dashboard/events/${result.event_id}`)
  } catch (err) {
    errorMsg.value = err?.message || 'Gagal menerima undangan kepanitiaan.'
  } finally {
    submitting.value = false
  }
}

function loginWithGoogleForInvite() {
  authStore.startGoogleAuth({
    portalRole: 'organizer',
    redirect: route.fullPath
  })
}
</script>

<template>
  <div class="min-h-screen bg-[#fafaf9] flex items-center justify-center px-4 py-12">
    <div class="w-full max-w-lg rounded-3xl border-2 border-black bg-white p-6 sm:p-8 space-y-6 shadow-[6px_6px_0_#000]">
      <div class="flex items-center justify-between border-b border-black/15 pb-4">
        <TerraLogo size="md" />
        <span class="rounded-full border border-black bg-[#72a5e4] px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-black">
          Undangan Panitia
        </span>
      </div>

      <div v-if="loadingInvite" class="py-10 text-center space-y-3">
        <div class="mx-auto h-8 w-8 rounded-full border-2 border-black border-t-[#72a5e4] animate-spin" />
        <p class="text-xs font-medium text-slate-600">Memuat detail undangan...</p>
      </div>

      <div v-else-if="!invite" class="py-6 text-center space-y-4">
        <h1 class="text-2xl font-bold font-editorial text-black">Undangan Tidak Valid</h1>
        <p class="text-xs text-rose-700 bg-rose-50 border border-rose-300 rounded-xl p-3">
          {{ errorMsg }}
        </p>
        <RouterLink
          to="/organizer/login"
          class="inline-block rounded-full border border-black bg-black px-6 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
        >
          Ke Login Organizer
        </RouterLink>
      </div>

      <template v-else>
        <!-- Warning when another account is currently logged in on this browser -->
        <div
          v-if="isDifferentLoggedInUser"
          class="rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 space-y-2.5 text-xs text-amber-950"
        >
          <div class="flex items-start gap-2">
            <AlertTriangle class="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div class="space-y-1">
              <p class="font-bold">Anda sedang login sebagai {{ currentLoggedEmail }}</p>
              <p class="leading-relaxed">
                Undangan ini ditujukan untuk <strong>{{ invitedEmail }}</strong>. Jika Anda menerima undangan di browser ini, sesi akun <strong>{{ currentLoggedEmail }}</strong> akan keluar dan digantikan oleh akun yang diundang.
              </p>
              <p class="text-[11px] text-amber-900">
                Jika Anda hanya ingin membagikan tautan ke anggota tim, tutup halaman ini atau minta anggota membukanya di browser/Incognito mereka sendiri.
              </p>
            </div>
          </div>
          <label class="flex items-center gap-2 pt-1 font-semibold cursor-pointer">
            <input v-model="confirmSwitchSession" type="checkbox" class="accent-black" />
            <span>Saya mengerti, ganti sesi ke {{ invitedEmail }}</span>
          </label>
        </div>

        <div class="space-y-3">
          <p class="text-xs text-slate-600">
            <strong>{{ invite.inviter_name }}</strong> mengundang Anda bergabung ke tim pengelola event:
          </p>
          <div class="rounded-2xl border border-black bg-[#fafaf9] p-4 space-y-2.5">
            <h1 class="text-xl font-bold font-editorial text-black">{{ invite.event_title }}</h1>
            <p class="text-xs text-slate-700">
              Email: <strong>{{ invite.email }}</strong> • Peran: <strong>{{ invite.role }}</strong> • Divisi: <strong>{{ invite.department }}</strong>
            </p>
            <div class="pt-1 space-y-1.5">
              <div class="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <ShieldCheck class="h-3.5 w-3.5 text-black" />
                <span>Hak Akses yang Diberikan Organizer</span>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="perm in invite.permissions"
                  :key="perm"
                  class="rounded-full border border-black bg-[#72a5e4] px-3 py-0.5 text-[11px] font-bold text-black"
                >
                  {{ perm }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <form @submit.prevent="handleAccept" class="space-y-4">
          <div v-if="errorMsg" class="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700">
            {{ errorMsg }}
          </div>

          <div
            v-if="isSameLoggedInUser"
            class="rounded-xl border border-black bg-[#72a5e4]/20 p-3 text-xs text-black font-medium"
          >
            Anda sudah masuk sebagai <strong>{{ currentLoggedEmail }}</strong>. Klik tombol di bawah untuk langsung mengaktifkan akses ke event ini.
          </div>

          <div class="space-y-1">
            <label class="block text-xs font-bold text-black">Nama Lengkap Anda</label>
            <div class="relative">
              <User class="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                v-model="fullName"
                type="text"
                required
                class="w-full rounded-xl border border-black bg-white pl-10 pr-4 py-2.5 text-xs sm:text-sm text-black focus:outline-hidden"
                placeholder="Nama lengkap"
              />
            </div>
          </div>

          <div v-if="!isSameLoggedInUser" class="space-y-1">
            <label class="block text-xs font-bold text-black">Buat / Masukkan Kata Sandi Akun</label>
            <div class="relative">
              <Lock class="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
              <input
                v-model="password"
                type="password"
                required
                minlength="6"
                class="w-full rounded-xl border border-black bg-white pl-10 pr-4 py-2.5 text-xs sm:text-sm text-black focus:outline-hidden"
                placeholder="Minimal 6 karakter"
              />
            </div>
          </div>

          <button
            type="submit"
            :disabled="submitting"
            class="w-full rounded-full border border-black bg-black py-3 text-xs sm:text-sm font-bold text-white hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {{ submitting ? 'Memproses...' : 'Terima Undangan & Masuk ke Event' }}
          </button>

          <button
            v-if="!isSameLoggedInUser"
            type="button"
            @click="loginWithGoogleForInvite"
            class="w-full rounded-full border border-black bg-white py-2.5 text-xs font-bold text-black hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Atau Masuk dengan Google ({{ invite.email }})
          </button>
        </form>
      </template>
    </div>
  </div>
</template>
