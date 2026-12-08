<script setup>
import { RouterLink } from 'vue-router'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { Pencil, Trash2, Users, ShieldCheck, ExternalLink } from 'lucide-vue-next'

const store = useEventWorkspaceStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

async function removeOrg(org) {
  const ok = await confirmStore.open({
    title: 'Hapus Organisasi',
    message: `Hapus organisasi "${org.name}"? Tindakan ini tidak dapat dibatalkan.`,
    confirmText: 'Ya, Hapus Organisasi',
    variant: 'danger'
  })
  if (!ok) return
  try {
    await store.deleteOrganization(org.id)
    toast.success(`Organisasi "${org.name}" dihapus.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus organisasi.')
  }
}

async function submitVerification(org) {
  try {
    await store.requestOrgVerification(org.id)
    toast.success(`Pengajuan verifikasi "${org.name}" dikirim ke Admin.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal mengajukan verifikasi.')
  }
}
</script>

<template>
  <div class="space-y-8 min-h-[calc(100vh-6rem)]">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="space-y-1">
        <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-black font-editorial">
          <strong class="font-sans font-black">My</strong> Organizations
        </h1>
        <p class="text-xs sm:text-sm text-slate-600">
          Kelola organisasi penyelenggara event dan keanggotaan tim.
        </p>
      </div>

      <RouterLink
        to="/dashboard/organizations/create"
        class="inline-flex items-center justify-center rounded-full border border-black bg-[#72a5e4] px-6 py-2.5 text-xs font-bold text-black hover:bg-[#5c93d9] transition-colors shrink-0"
      >
        + Buat Organisasi
      </RouterLink>
    </div>

    <!-- 2-Column Organization Cards -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div
        v-for="org in store.organizations"
        :key="org.id"
        class="rounded-2xl border border-black bg-white p-5 sm:p-6 space-y-4 flex flex-col justify-between hover:shadow-xs transition-shadow overflow-hidden min-w-0"
      >
        <div class="space-y-3 min-w-0">
          <div class="flex items-start gap-4">
            <RouterLink
              :to="`/dashboard/organizations/${org.id}`"
              class="h-14 w-14 rounded-xl border border-black overflow-hidden shrink-0 bg-slate-100 flex items-center justify-center font-bold text-slate-500"
            >
              <img v-if="org.logo_url" :src="org.logo_url" :alt="org.name" class="h-full w-full object-cover" />
              <span v-else>{{ org.name?.slice(0, 2)?.toUpperCase() || 'OR' }}</span>
            </RouterLink>
            <div class="space-y-1 flex-1 min-w-0">
              <div class="flex items-start justify-between gap-2">
                <RouterLink
                  :to="`/dashboard/organizations/${org.id}`"
                  class="text-lg font-bold text-black leading-snug truncate hover:underline"
                >
                  {{ org.name }}
                </RouterLink>
                <div class="flex items-center gap-1.5 shrink-0">
                  <RouterLink
                    :to="`/dashboard/organizations/${org.id}`"
                    title="Edit Profil Organisasi"
                    class="rounded-full border border-black bg-white p-1.5 text-black hover:bg-slate-100"
                  >
                    <Pencil class="h-3.5 w-3.5" />
                  </RouterLink>
                  <button
                    @click="removeOrg(org)"
                    title="Hapus Organisasi"
                    class="rounded-full border border-black bg-white p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p class="text-xs font-mono text-slate-400 truncate break-all">/{{ org.slug }}</p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <span
              class="rounded-full border border-black px-3 py-0.5 text-[10px] font-bold"
              :class="org.verification_status === 'verified' ? 'bg-[#72a5e4] text-black' : 'bg-white text-slate-700'"
            >
              {{ org.verification_status || 'unverified' }}
            </span>
            <button
              v-if="org.verification_status !== 'verified' && org.verification_status !== 'pending'"
              @click="submitVerification(org)"
              class="inline-flex items-center gap-1 rounded-full border border-black bg-[#fafaf9] px-2.5 py-0.5 text-[10px] font-bold text-black hover:bg-slate-100 cursor-pointer"
            >
              <ShieldCheck class="h-3 w-3" /> Ajukan Verifikasi
            </button>
            <RouterLink
              v-if="org.slug"
              :to="`/organizers/${org.slug}`"
              target="_blank"
              class="inline-flex items-center gap-1 rounded-full border border-black/30 bg-white px-2.5 py-0.5 text-[10px] font-bold text-slate-700 hover:border-black hover:text-black"
            >
              <ExternalLink class="h-3 w-3" /> Halaman Publik
            </RouterLink>
          </div>

          <p class="text-xs text-slate-600 leading-relaxed pt-1 break-words line-clamp-3">
            {{ org.description }}
          </p>
        </div>

        <div class="pt-4 border-t border-black/10 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-black">
          <div class="flex items-center gap-3">
            <span>{{ org.member_count ?? org.members?.length ?? 0 }} Anggota</span>
            <span>&bull;</span>
            <span>{{ org.event_count ?? 0 }} Event</span>
          </div>
          <RouterLink
            :to="`/dashboard/organizations/${org.id}`"
            class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#fafaf9] px-3.5 py-1.5 text-[11px] font-bold hover:bg-[#72a5e4] transition-colors"
          >
            <Users class="h-3 w-3" /> Buka Profil &amp; Anggota
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>
