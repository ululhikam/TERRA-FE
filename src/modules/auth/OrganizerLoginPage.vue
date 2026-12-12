<script setup>
import { onMounted, ref } from 'vue'
import { useRouter, useRoute, RouterLink } from 'vue-router'
import { z } from 'zod'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toast'
import { sanitizeRedirectPath } from '@/utils/formatters'
import BubbleGraffiti from '@/components/common/BubbleGraffiti.vue'
import TerraLogo from '@/components/common/TerraLogo.vue'
import { Mail, Lock, ArrowLeft } from 'lucide-vue-next'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()
const toast = useToastStore()

const email = ref('')
const password = ref('')
const loading = ref(false)
const errorMsg = ref('')

onMounted(() => {
  if (route.query.oauth_error) {
    errorMsg.value = String(route.query.oauth_error)
  }
})

function handleGoogleOrganizerLogin() {
  const redirect = sanitizeRedirectPath(route.query.redirect, '/dashboard/billing')
  authStore.startGoogleAuth(redirect, { role: 'organizer' })
}

const schema = z.object({
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter')
})

async function handleSubmit() {
  errorMsg.value = ''
  const parsed = schema.safeParse({ email: email.value, password: password.value })
  if (!parsed.success) {
    errorMsg.value = parsed.error.issues[0].message
    return
  }
  loading.value = true
  try {
    const user = await authStore.login({
      email: email.value,
      password: password.value,
      portalRole: 'organizer'
    })
    await authStore.fetchCurrentUser().catch(() => {})
    toast.success(`Selamat datang di Studio, ${user.full_name}!`)
    if (!authStore.hasActiveSubscription) {
      router.push('/dashboard/billing')
      return
    }
    const redirect = sanitizeRedirectPath(route.query.redirect, '/dashboard')
    router.push(redirect)
  } catch (err) {
    if (err?.code === 'EMAIL_NOT_VERIFIED' && err?.details?.[0]?.otp_session_token) {
      const ctx = err.details[0]
      authStore.setPendingOtp({
        email: ctx.email,
        otp_session_token: ctx.otp_session_token,
        portal: 'organizer'
      })
      toast.info('Email Organizer belum diverifikasi OTP.')
      router.push({ name: 'verify-otp', query: { email: ctx.email, portal: 'organizer' } })
      return
    }
    errorMsg.value = err.message || 'Gagal masuk ke dashboard organizer.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center px-4 py-6 sm:py-10 bg-[#fafaf9] bg-grid-paper">
    <div class="w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-10 items-center">
      <!-- Left Branding Frame (Desktop only so mobile opens directly on the form) -->
      <div class="hidden md:flex md:col-span-6 relative border border-black bg-[#fafaf9] p-8 sm:p-10 flex-col justify-between overflow-hidden min-h-[500px]">
        <div class="absolute top-0 left-0 flex flex-col">
          <div class="h-3.5 w-7 bg-black" />
          <div class="h-3.5 w-3.5 bg-black" />
        </div>
        <div class="absolute bottom-0 right-0 flex flex-col items-end">
          <div class="h-4 w-5 bg-black" />
          <div class="h-4 w-10 bg-black" />
        </div>

        <div class="space-y-4 pt-2">
          <TerraLogo size="lg" />
          <p class="text-2xl sm:text-[28px] font-editorial text-black leading-[1.25]">
            Kelola organisasi,<br />
            13 modul event, tiket QR,<br />
            dan peserta.
          </p>
        </div>

        <div class="-mx-8 sm:-mx-10 my-4 bg-white/60 py-1">
          <BubbleGraffiti />
        </div>

        <div class="pt-2 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-bold uppercase tracking-widest text-black block">
              ORGANIZER PORTAL • RP 50.000 / BULAN
            </span>
            <span class="inline-flex items-center gap-1.5 rounded-full border border-black/20 bg-white px-2.5 py-0.5 text-[10px] font-bold text-black shrink-0">
              <span class="text-slate-500 font-medium">by</span>
              <img src="/concern-logo.png" alt="Concern" class="h-3.5 w-3.5 rounded-xs object-contain" />
              <span>Concern</span>
            </span>
          </div>
          <p class="text-[11px] text-slate-600">
            Langganan bulanan Rp 50.000 via Midtrans membuka seluruh fitur TERRA Studio tanpa batas jumlah event.
          </p>
        </div>
      </div>

      <!-- Right Form -->
      <div class="md:col-span-6 flex flex-col justify-center space-y-5 px-2 sm:px-6">
        <div class="space-y-4">
          <RouterLink
            to="/"
            class="inline-flex items-center gap-1.5 text-xs font-medium text-black hover:underline transition-colors"
          >
            <ArrowLeft class="h-3.5 w-3.5" />
            <span>Kembali ke Marketplace</span>
          </RouterLink>

          <div>
            <span class="inline-block rounded-full border border-black bg-white px-5 py-1 text-xs font-semibold text-black">
              Organizer Portal
            </span>
            <h1 class="mt-4 text-3xl sm:text-4xl tracking-tight text-black leading-tight">
              <strong class="font-sans font-black block">Masuk Organizer</strong>
              <span class="font-editorial font-normal block">Studio</span>
            </h1>
          </div>
        </div>

        <!-- Google OAuth Organizer Login / Register -->
        <button
          type="button"
          @click="handleGoogleOrganizerLogin"
          class="w-full flex items-center justify-center gap-2.5 rounded-full border-2 border-black bg-white py-3 text-xs sm:text-sm font-bold text-black hover:bg-slate-100 shadow-[3px_3px_0_#000] transition-colors cursor-pointer"
        >
          <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
          </svg>
          <span>Masuk / Daftar dengan Google</span>
        </button>

        <div class="relative flex items-center py-0.5">
          <div class="flex-grow border-t border-black/15" />
          <span class="mx-3 shrink text-[11px] font-semibold uppercase tracking-wider text-slate-400">atau masuk dengan email</span>
          <div class="flex-grow border-t border-black/15" />
        </div>

        <form @submit.prevent="handleSubmit" class="space-y-4">
          <div v-if="errorMsg" class="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700">
            {{ errorMsg }}
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs font-semibold text-black">Email Organizer</label>
            <div class="relative">
              <Mail class="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
              <input
                v-model="email"
                type="email"
                required
                class="w-full rounded-xl border border-black bg-white pl-10 pr-4 py-3 text-xs sm:text-sm text-black placeholder:text-slate-400 focus:outline-hidden"
                placeholder="organizer@organisasi.id"
              />
            </div>
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label class="block text-xs font-semibold text-black">Password</label>
              <RouterLink to="/forgot-password" class="text-[11px] font-bold text-black hover:underline">
                Lupa Password?
              </RouterLink>
            </div>
            <div class="relative">
              <Lock class="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
              <input
                v-model="password"
                type="password"
                required
                class="w-full rounded-xl border border-black bg-white pl-10 pr-4 py-3 text-xs sm:text-sm text-black placeholder:text-slate-400 focus:outline-hidden"
                placeholder="••••••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            :disabled="loading"
            class="w-full rounded-full border border-black bg-[#72a5e4] py-3.5 text-xs sm:text-sm font-bold text-black hover:bg-[#5c93d9] transition-colors disabled:opacity-50 mt-2 cursor-pointer"
          >
            {{ loading ? 'Memproses...' : 'Masuk ke Dashboard Organizer' }}
          </button>
        </form>

        <div class="space-y-3 pt-1 text-xs text-slate-500">
          <p>
            Belum memiliki akun Organizer?
            <RouterLink to="/organizer/register" class="font-bold text-black hover:underline">
              Daftar &amp; Subscribe Rp 50.000/bulan &rarr;
            </RouterLink>
          </p>

          <div class="pt-3 border-t border-black/10 space-y-1">
            <p class="text-slate-400 text-[11px]">Ingin membeli tiket atau melihat e-ticket?</p>
            <RouterLink to="/login" class="font-bold text-black hover:underline inline-block">
              Masuk ke Portal Peserta &rarr;
            </RouterLink>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
