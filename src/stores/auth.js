import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import api from '@/services/api'
import { useEventWorkspaceStore } from './eventWorkspace'

export const useAuthStore = defineStore('auth', () => {
  let initialUser = null
  const initialToken = localStorage.getItem('terra_access_token') || ''
  try {
    const savedUser = localStorage.getItem('terra_user')
    if (savedUser && initialToken) {
      initialUser = JSON.parse(savedUser)
    } else if (savedUser && !initialToken) {
      localStorage.removeItem('terra_user')
    }
  } catch {
    localStorage.removeItem('terra_user')
  }
  const user = ref(initialUser)
  const accessToken = ref(initialToken)

  if (typeof window !== 'undefined' && !window.__terraAuthExpiredListenerBound) {
    window.__terraAuthExpiredListenerBound = true
    window.addEventListener('terra:auth-expired', () => {
      user.value = null
      accessToken.value = ''
    })
  }

  const isAuthenticated = computed(() => Boolean(user.value && accessToken.value))
  const isAdmin = computed(() => isAuthenticated.value && user.value?.role === 'admin')
  const isOrganizer = computed(() => isAuthenticated.value && user.value?.role === 'organizer')
  const isCustomer = computed(() => isAuthenticated.value && user.value?.role === 'customer')
  const hasActiveSubscription = computed(() => {
    if (!user.value) return false
    if (user.value.role !== 'organizer') return true
    return Boolean(user.value.subscription?.is_active || user.value.subscription?.has_invited_event_access)
  })
  const isDirectSubscribed = computed(() => {
    if (!user.value) return false
    if (user.value.role !== 'organizer') return true
    return Boolean(user.value.subscription?.is_active)
  })

  function persistSession(nextUser, token) {
    if (user.value?.id && nextUser?.id && user.value.id !== nextUser.id) {
      useEventWorkspaceStore().resetWorkspace()
    }
    user.value = nextUser
    localStorage.setItem('terra_user', JSON.stringify(nextUser))
    if (token) {
      accessToken.value = token
      localStorage.setItem('terra_access_token', token)
    }
  }

  async function login({ email, password, portalRole = 'customer' }) {
    const res = await api.post('/auth/login', {
      email,
      password,
      portal_role: portalRole
    })
    const payload = res?.data
    if (!payload?.user || !payload?.access_token) {
      throw new Error('Respons autentikasi dari server tidak lengkap.')
    }
    persistSession(payload.user, payload.access_token)
    return payload.user
  }

  function setPendingOtp(ctx) {
    if (!ctx) {
      sessionStorage.removeItem('terra_pending_otp')
      return
    }
    sessionStorage.setItem('terra_pending_otp', JSON.stringify(ctx))
  }

  function getPendingOtp() {
    try {
      const raw = sessionStorage.getItem('terra_pending_otp')
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }

  async function register({ full_name, email, password, role = 'customer', organization_name = '', plan = 'free_trial' }) {
    const res = await api.post('/auth/register', {
      full_name,
      email,
      password,
      role,
      organization_name,
      plan
    })
    const payload = res?.data
    if (payload?.requires_otp) {
      setPendingOtp({
        email: payload.user?.email || email,
        otp_session_token: payload.otp_session_token,
        portal: role,
        email_status: payload.email_status || null
      })
      return payload
    }
    if (payload?.access_token && payload?.user) {
      persistSession(payload.user, payload.access_token)
    }
    return payload
  }

  async function verifyOtp({ email, otp_code, otp_session_token }) {
    const res = await api.post('/auth/verify-otp', {
      email,
      otp_code,
      otp_session_token
    })
    const payload = res?.data
    if (!payload?.user || !payload?.access_token) {
      throw new Error('Verifikasi OTP tidak menghasilkan sesi valid.')
    }
    setPendingOtp(null)
    persistSession(payload.user, payload.access_token)
    return payload
  }

  async function resendOtp({ email, otp_session_token }) {
    const res = await api.post('/auth/resend-otp', { email, otp_session_token })
    const payload = res?.data
    if (payload) {
      const prev = getPendingOtp() || {}
      setPendingOtp({
        ...prev,
        email: payload.email || email,
        otp_session_token: payload.otp_session_token || otp_session_token,
        email_status: payload.email_status || null
      })
    }
    return payload
  }

  async function changeUnverifiedEmail({ current_email, new_email, otp_session_token }) {
    const res = await api.post('/auth/change-unverified-email', {
      current_email,
      new_email,
      otp_session_token
    })
    const payload = res?.data
    if (payload) {
      const prev = getPendingOtp() || {}
      setPendingOtp({
        ...prev,
        email: payload.email || new_email,
        otp_session_token: payload.otp_session_token || otp_session_token,
        email_status: payload.email_status || null
      })
    }
    return payload
  }

  async function fetchCurrentUser() {
    const res = await api.get('/auth/me')
    if (res?.data?.user) {
      user.value = res.data.user
      localStorage.setItem('terra_user', JSON.stringify(res.data.user))
    }
    return res?.data?.user || null
  }

  async function updateProfile(patch) {
    const res = await api.patch('/auth/profile', patch)
    if (res?.data) {
      user.value = { ...(user.value || {}), ...res.data }
      localStorage.setItem('terra_user', JSON.stringify(user.value))
    }
    return user.value
  }

  function getGoogleAuthUrl(redirectAfter = '/my-tickets', { role = 'customer', organizationName = '' } = {}) {
    const base = String(api.defaults.baseURL || 'http://localhost:3000/api/v1').replace(/\/+$/, '')
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const params = new URLSearchParams({
      origin,
      next: redirectAfter,
      role: role === 'organizer' ? 'organizer' : 'customer'
    })
    if (organizationName && String(organizationName).trim()) {
      params.set('organization_name', String(organizationName).trim())
    }
    return `${base}/auth/google?${params.toString()}`
  }

  function startGoogleAuth(redirectAfter = '/my-tickets', options = {}) {
    if (typeof window !== 'undefined') {
      window.location.href = getGoogleAuthUrl(redirectAfter, options)
    }
  }

  async function fetchOAuthStatus() {
    const res = await api.get('/auth/oauth/status')
    return res?.data || { google_enabled: false }
  }

  async function loginWithToken(token) {
    if (!token) throw new Error('Token OAuth tidak ditemukan.')
    accessToken.value = token
    localStorage.setItem('terra_access_token', token)
    const me = await fetchCurrentUser()
    if (!me) {
      accessToken.value = ''
      localStorage.removeItem('terra_access_token')
      throw new Error('Gagal memuat profil akun Google.')
    }
    persistSession(me, token)
    return me
  }

  async function fetchInvite(token) {
    const res = await api.get(`/auth/invite/${encodeURIComponent(token)}`)
    return res?.data
  }

  async function acceptInvite({ token, full_name, password }) {
    const body = { token, full_name }
    if (password) body.password = password
    const res = await api.post('/auth/accept-invite', body)
    const payload = res?.data
    if (!payload?.user || !payload?.access_token) {
      throw new Error('Gagal memproses penerimaan undangan.')
    }
    persistSession(payload.user, payload.access_token)
    return payload
  }

  async function logout() {
    try {
      await api.post('/auth/logout')
    } catch {
      // Ignore network errors on stateless logout
    }
    user.value = null
    accessToken.value = ''
    localStorage.removeItem('terra_user')
    localStorage.removeItem('terra_access_token')
    localStorage.removeItem('terra_demo_token')
    useEventWorkspaceStore().resetWorkspace()
  }

  if (typeof window !== 'undefined' && !window.__terraAuthStorageBound) {
    window.__terraAuthStorageBound = true
    window.addEventListener('storage', (event) => {
      if (event.key === 'terra_user' || event.key === 'terra_access_token') {
        user.value = readStoredUser()
        accessToken.value = localStorage.getItem('terra_access_token') || ''
      }
    })
  }

  return {
    user,
    isAuthenticated,
    isAdmin,
    isOrganizer,
    isCustomer,
    hasActiveSubscription,
    isDirectSubscribed,
    login,
    register,
    verifyOtp,
    resendOtp,
    changeUnverifiedEmail,
    setPendingOtp,
    getPendingOtp,
    getGoogleAuthUrl,
    startGoogleAuth,
    fetchOAuthStatus,
    loginWithToken,
    fetchInvite,
    acceptInvite,
    fetchCurrentUser,
    updateProfile,
    logout
  }
})
