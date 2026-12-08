<script setup>
import { onMounted, onBeforeUnmount, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import ToastContainer from '@/components/common/ToastContainer.vue'
import ConfirmModal from '@/components/common/ConfirmModal.vue'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useAuthStore } from '@/stores/auth'

const store = useEventWorkspaceStore()
const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

async function hydrateData() {
  const isWorkspaceRoute = route.path.startsWith('/dashboard') || route.path.startsWith('/admin')
  try {
    const jobs = [store.checkBackendHealth()]
    if (!isWorkspaceRoute) {
      jobs.push(store.fetchMarketplace())
    }
    await Promise.all(jobs)
  } catch {
    // Handled via apiConnected state
  }

  if (authStore.isAdmin) {
    await store.fetchAdminWorkspace().catch(() => {})
  } else if (authStore.isOrganizer) {
    await store.fetchOrganizerWorkspace().catch(() => {})
  }

  if (authStore.isAuthenticated) {
    await store.fetchMyTickets().catch(() => {})
  }
}

function handleAuthExpired() {
  const current = router.currentRoute.value
  if (current?.meta?.requiresAuth) {
    router.replace({
      name: current.meta.loginRoute || 'login',
      query: { redirect: current.fullPath }
    })
  }
}

onMounted(() => {
  hydrateData()
  if (typeof window !== 'undefined') {
    window.addEventListener('terra:auth-expired', handleAuthExpired)
  }
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('terra:auth-expired', handleAuthExpired)
  }
})

watch(
  () => authStore.isAuthenticated,
  (authed) => {
    if (authed) {
      hydrateData()
    } else {
      store.myTickets = []
      if (!route.path.startsWith('/dashboard') && !route.path.startsWith('/admin')) {
        store.fetchMarketplace().catch(() => {})
      }
    }
  }
)
</script>

<template>
  <RouterView />
  <ToastContainer />
  <ConfirmModal />
</template>
