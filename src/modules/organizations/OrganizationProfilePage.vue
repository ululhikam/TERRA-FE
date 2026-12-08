<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { formatDate, slugify } from '@/utils/formatters'
import {
  ArrowLeft,
  Building2,
  Check,
  ExternalLink,
  Image as ImageIcon,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Calendar
} from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const store = useEventWorkspaceStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

const isCreateMode = computed(() => route.name === 'dashboard-organization-create' || !route.params.orgId)
const orgId = computed(() => (isCreateMode.value ? '' : String(route.params.orgId || '')))
const org = computed(() =>
  orgId.value ? store.organizations.find((o) => o.id === orgId.value) || null : null
)

const orgName = ref('')
const orgEmail = ref('')
const orgPhone = ref('')
const orgWebsite = ref('')
const orgDesc = ref('')
const orgLogoUrl = ref('')
const orgCoverUrl = ref('')
const uploadingOrgMedia = ref('')
const savingOrg = ref(false)
const submittingVerification = ref(false)

// Organization Members state
const orgMembers = ref([])
const loadingMembers = ref(false)
const memberEmail = ref('')
const memberRole = ref('Staff')
const addingMember = ref(false)

const orgEvents = computed(() => {
  if (!org.value) return []
  return store.events.filter((e) => e.organization_id === org.value.id)
})

function syncFormFromOrg(target) {
  if (!target) {
    orgName.value = ''
    orgEmail.value = ''
    orgPhone.value = ''
    orgWebsite.value = ''
    orgDesc.value = ''
    orgLogoUrl.value = ''
    orgCoverUrl.value = ''
    orgMembers.value = []
    return
  }
  orgName.value = target.name || ''
  orgEmail.value = target.email || ''
  orgPhone.value = target.phone || ''
  orgWebsite.value = target.website || ''
  orgDesc.value = target.description || ''
  orgLogoUrl.value = target.logo_url || ''
  orgCoverUrl.value = target.cover_url || ''
}

async function loadMembers() {
  if (!org.value) {
    orgMembers.value = []
    return
  }
  loadingMembers.value = true
  try {
    orgMembers.value = await store.fetchOrgMembers(org.value.id)
  } catch (err) {
    orgMembers.value = org.value.members || []
    toast.error(err?.message || 'Gagal memuat anggota organisasi.')
  } finally {
    loadingMembers.value = false
  }
}

watch(
  () => [isCreateMode.value, org.value?.id],
  ([creating]) => {
    if (creating) {
      syncFormFromOrg(null)
    } else if (org.value) {
      syncFormFromOrg(org.value)
      loadMembers()
    }
  },
  { immediate: true }
)

onMounted(async () => {
  if (!store.organizations.length) {
    await store.fetchOrganizerWorkspace().catch(() => {})
  }
  if (!isCreateMode.value && org.value) {
    syncFormFromOrg(org.value)
    loadMembers()
  }
})

async function handleOrgMediaUpload(e, target) {
  const file = e.target.files?.[0]
  if (!file) return
  uploadingOrgMedia.value = target
  try {
    const uploaded = await store.uploadMedia(file, { folder: 'organizations', bucketType: 'media' })
    if (uploaded?.public_url) {
      if (target === 'logo') orgLogoUrl.value = uploaded.public_url
      else orgCoverUrl.value = uploaded.public_url
      toast.success('Media organisasi diunggah ke Supabase Storage.')
    }
  } catch (err) {
    toast.error(err?.message || 'Gagal mengunggah media organisasi.')
  } finally {
    uploadingOrgMedia.value = ''
    e.target.value = ''
  }
}

async function saveOrg() {
  if (!orgName.value.trim()) {
    toast.error('Nama organisasi wajib diisi.')
    return
  }
  if (orgEmail.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(orgEmail.value.trim())) {
    toast.error('Format email organisasi tidak valid.')
    return
  }
  if (orgWebsite.value.trim() && !/^https?:\/\//i.test(orgWebsite.value.trim())) {
    toast.error('URL website harus diawali http:// atau https://.')
    return
  }
  savingOrg.value = true
  try {
    const name = orgName.value.trim()
    const payload = {
      name,
      description: orgDesc.value || 'Organisasi penyelenggara event.',
      email: orgEmail.value || 'contact@org.id',
      phone: orgPhone.value || undefined,
      website: orgWebsite.value || 'https://terra.id',
      logo_url: orgLogoUrl.value || undefined,
      cover_url: orgCoverUrl.value || undefined
    }
    if (isCreateMode.value) {
      const created = await store.createOrganization({ ...payload, slug: slugify(name) })
      toast.success(`Organisasi "${name}" berhasil dibuat.`)
      if (created?.id) {
        router.replace(`/dashboard/organizations/${created.id}`)
      } else {
        router.push('/dashboard/organizations')
      }
    } else if (org.value) {
      await store.updateOrganization(org.value.id, payload)
      toast.success(`Profil organisasi "${name}" diperbarui.`)
    }
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan data organisasi.')
  } finally {
    savingOrg.value = false
  }
}

async function submitVerification() {
  if (!org.value || submittingVerification.value) return
  submittingVerification.value = true
  try {
    await store.requestOrgVerification(org.value.id)
    toast.success(`Pengajuan verifikasi "${org.value.name}" dikirim ke Admin.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal mengajukan verifikasi.')
  } finally {
    submittingVerification.value = false
  }
}

async function removeOrg() {
  if (!org.value) return
  const ok = await confirmStore.open({
    title: 'Hapus Organisasi',
    message: `Hapus organisasi "${org.value.name}"? Tindakan ini tidak dapat dibatalkan.`,
    confirmText: 'Ya, Hapus Organisasi',
    variant: 'danger'
  })
  if (!ok) return
  try {
    await store.deleteOrganization(org.value.id)
    toast.success(`Organisasi "${org.value.name}" dihapus.`)
    router.replace('/dashboard/organizations')
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus organisasi.')
  }
}

async function addMember() {
  if (!org.value || !memberEmail.value.trim()) return
  addingMember.value = true
  try {
    const added = await store.addOrgMember(org.value.id, {
      email: memberEmail.value.trim(),
      role: memberRole.value
    })
    if (added) {
      orgMembers.value = await store.fetchOrgMembers(org.value.id)
      toast.success(`Anggota ${memberEmail.value.trim()} ditambahkan.`)
      memberEmail.value = ''
    }
  } catch (err) {
    toast.error(err?.message || 'Gagal menambahkan anggota.')
  } finally {
    addingMember.value = false
  }
}

async function changeMemberRole(member, role) {
  if (!org.value) return
  try {
    await store.updateOrgMember(org.value.id, member.id, { role })
    member.role = role
    toast.success(`Role ${member.name || member.email} diubah ke ${role}.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal memperbarui role anggota.')
  }
}

async function deleteOrgMember(member) {
  if (!org.value) return
  try {
    await store.removeOrgMember(org.value.id, member.id)
    orgMembers.value = orgMembers.value.filter((m) => m.id !== member.id)
    toast.success('Anggota dihapus dari organisasi.')
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus anggota.')
  }
}
</script>

<template>
  <div class="space-y-8 min-h-[calc(100vh-6rem)]">
    <!-- Top Bar -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="space-y-1.5">
        <RouterLink
          to="/dashboard/organizations"
          class="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-black"
        >
          <ArrowLeft class="h-3.5 w-3.5" />
          <span>Kembali ke Daftar Organisasi</span>
        </RouterLink>

        <div class="flex flex-wrap items-center gap-2.5">
          <h1 class="text-3xl font-bold tracking-tight text-black font-editorial">
            {{ isCreateMode ? 'Buat Organisasi Baru' : org?.name || 'Profil Organisasi' }}
          </h1>
          <span
            v-if="!isCreateMode && org"
            class="rounded-full border border-black px-3 py-0.5 text-[10px] font-bold uppercase"
            :class="org.verification_status === 'verified' ? 'bg-[#72a5e4] text-black' : 'bg-white text-slate-700'"
          >
            {{ org.verification_status || 'unverified' }}
          </span>
        </div>
        <p class="text-xs text-slate-600">
          {{
            isCreateMode
              ? 'Lengkapi identitas resmi organisasi penyelenggara sebelum membuat event.'
              : 'Kelola profil publik, media branding, verifikasi, dan anggota organisasi dalam satu halaman.'
          }}
        </p>
      </div>

      <div v-if="!isCreateMode && org" class="flex flex-wrap items-center gap-2 shrink-0">
        <RouterLink
          v-if="org.slug"
          :to="`/organizers/${org.slug}`"
          target="_blank"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-white px-4 py-2 text-xs font-bold text-black hover:bg-slate-100"
        >
          <ExternalLink class="h-3.5 w-3.5" />
          <span>Lihat Profil Publik</span>
        </RouterLink>
        <button
          v-if="org.verification_status !== 'verified' && org.verification_status !== 'pending'"
          type="button"
          :disabled="submittingVerification"
          @click="submitVerification"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-4 py-2 text-xs font-bold text-black hover:bg-[#5c93d9] cursor-pointer disabled:opacity-50"
        >
          <ShieldCheck class="h-3.5 w-3.5" />
          <span>{{ submittingVerification ? 'Mengajukan...' : 'Ajukan Verifikasi' }}</span>
        </button>
        <button
          type="button"
          @click="removeOrg"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-white px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer"
        >
          <Trash2 class="h-3.5 w-3.5" />
          <span>Hapus</span>
        </button>
      </div>
    </div>

    <!-- Not Found State -->
    <div
      v-if="!isCreateMode && !org"
      class="rounded-2xl border border-dashed border-black/40 bg-white p-8 text-center space-y-3"
    >
      <Building2 class="h-8 w-8 mx-auto text-slate-400" />
      <p class="text-sm font-bold text-black">Organisasi tidak ditemukan atau belum dimuat.</p>
      <RouterLink
        to="/dashboard/organizations"
        class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-5 py-2 text-xs font-bold text-black"
      >
        Kembali ke My Organizations
      </RouterLink>
    </div>

    <template v-else>
      <!-- Cover & Logo Preview Banner -->
      <section class="rounded-2xl border-2 border-black bg-white overflow-hidden shadow-[4px_4px_0_#000]">
        <div class="relative h-36 sm:h-48 bg-gradient-to-r from-[#72a5e4]/40 via-[#fafaf9] to-[#72a5e4]/25 border-b border-black">
          <img
            v-if="orgCoverUrl"
            :src="orgCoverUrl"
            alt="Cover Organisasi"
            class="h-full w-full object-cover"
          />
          <div
            v-else
            class="h-full w-full flex items-center justify-center text-xs font-semibold text-slate-500 gap-1.5"
          >
            <ImageIcon class="h-4 w-4" />
            <span>Belum ada cover banner</span>
          </div>
        </div>

        <div class="px-5 sm:px-7 pb-6 pt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div class="flex items-center gap-4">
            <div class="-mt-12 sm:-mt-14 h-20 w-20 sm:h-24 sm:w-24 rounded-2xl border-2 border-black bg-white overflow-hidden shrink-0 flex items-center justify-center font-black text-xl text-slate-500 shadow-[3px_3px_0_#000]">
              <img v-if="orgLogoUrl" :src="orgLogoUrl" alt="Logo Organisasi" class="h-full w-full object-cover" />
              <span v-else>{{ orgName?.slice(0, 2)?.toUpperCase() || 'OR' }}</span>
            </div>
            <div class="space-y-0.5 min-w-0">
              <h2 class="text-lg sm:text-xl font-bold text-black truncate">
                {{ orgName || 'Nama Organisasi' }}
              </h2>
              <p class="text-xs font-mono text-slate-500 truncate">
                /{{ org?.slug || slugify(orgName || 'organisasi') }}
              </p>
            </div>
          </div>

          <div v-if="!isCreateMode && org" class="flex items-center gap-4 text-xs font-bold text-black">
            <span>{{ orgMembers.length || org.member_count || 0 }} Anggota</span>
            <span>&bull;</span>
            <span>{{ orgEvents.length || org.event_count || 0 }} Event</span>
          </div>
        </div>
      </section>

      <!-- Main Profile Form -->
      <form
        @submit.prevent="saveOrg"
        class="rounded-2xl border border-black bg-white p-5 sm:p-7 space-y-5 text-xs"
      >
        <div class="flex items-center justify-between border-b border-black/15 pb-3">
          <h2 class="text-lg font-bold text-black font-editorial">Informasi &amp; Branding Organisasi</h2>
          <button
            type="submit"
            :disabled="savingOrg || Boolean(uploadingOrgMedia)"
            class="inline-flex items-center gap-1.5 rounded-full border border-black bg-black px-5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            <Check class="h-3.5 w-3.5" />
            <span>{{ savingOrg ? 'Menyimpan...' : isCreateMode ? 'Buat Organisasi' : 'Simpan Profil' }}</span>
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="space-y-1.5">
            <label class="font-bold text-black block">Nama Organisasi *</label>
            <input
              v-model="orgName"
              type="text"
              required
              placeholder="Contoh: Himpunan Mahasiswa Informatika"
              class="w-full rounded-xl border border-black p-3 text-black focus:outline-hidden"
            />
          </div>

          <div class="space-y-1.5">
            <label class="font-bold text-black block">Email Resmi</label>
            <input
              v-model="orgEmail"
              type="email"
              placeholder="contact@hima-if.id"
              class="w-full rounded-xl border border-black p-3 text-black focus:outline-hidden"
            />
          </div>

          <div class="space-y-1.5">
            <label class="font-bold text-black block">Nomor Telepon / WhatsApp</label>
            <input
              v-model="orgPhone"
              type="text"
              placeholder="+6281234567890"
              class="w-full rounded-xl border border-black p-3 text-black focus:outline-hidden"
            />
          </div>

          <div class="space-y-1.5">
            <label class="font-bold text-black block">Website / Media Sosial</label>
            <input
              v-model="orgWebsite"
              type="url"
              placeholder="https://instagram.com/organisasi"
              class="w-full rounded-xl border border-black p-3 text-black focus:outline-hidden"
            />
          </div>
        </div>

        <div class="space-y-1.5">
          <label class="font-bold text-black block">Deskripsi Organisasi</label>
          <textarea
            v-model="orgDesc"
            rows="4"
            placeholder="Profil singkat, visi misi, dan jenis event yang rutin diselenggarakan organisasi..."
            class="w-full rounded-xl border border-black p-3 text-black focus:outline-hidden resize-y"
          />
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="space-y-1.5 rounded-xl border border-black/30 bg-[#fafaf9] p-4">
            <label class="font-bold text-black block">Logo Organisasi (Persegi 1:1)</label>
            <div class="flex flex-wrap items-center gap-2">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                @change="(e) => handleOrgMediaUpload(e, 'logo')"
                class="text-[11px] file:mr-2 file:rounded-full file:border file:border-black file:bg-white file:px-3 file:py-1 file:text-[11px] file:font-bold"
              />
              <span v-if="uploadingOrgMedia === 'logo'" class="text-[11px] text-slate-600 font-semibold">
                Mengunggah...
              </span>
            </div>
            <input
              v-model="orgLogoUrl"
              type="url"
              placeholder="Atau tempel URL logo (https://...)"
              class="w-full rounded-lg border border-black bg-white p-2.5 text-[11px] text-black focus:outline-hidden"
            />
          </div>

          <div class="space-y-1.5 rounded-xl border border-black/30 bg-[#fafaf9] p-4">
            <label class="font-bold text-black block">Cover Banner Organisasi (Horizontal 16:9)</label>
            <div class="flex flex-wrap items-center gap-2">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                @change="(e) => handleOrgMediaUpload(e, 'cover')"
                class="text-[11px] file:mr-2 file:rounded-full file:border file:border-black file:bg-white file:px-3 file:py-1 file:text-[11px] file:font-bold"
              />
              <span v-if="uploadingOrgMedia === 'cover'" class="text-[11px] text-slate-600 font-semibold">
                Mengunggah...
              </span>
            </div>
            <input
              v-model="orgCoverUrl"
              type="url"
              placeholder="Atau tempel URL cover (https://...)"
              class="w-full rounded-lg border border-black bg-white p-2.5 text-[11px] text-black focus:outline-hidden"
            />
          </div>
        </div>
      </form>

      <!-- Members & Events Sections (only for existing organizations) -->
      <div v-if="!isCreateMode && org" class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <!-- Members Management -->
        <section class="lg:col-span-7 rounded-2xl border border-black bg-white p-5 sm:p-6 space-y-4 text-xs">
          <div class="flex items-center justify-between border-b border-black/15 pb-3">
            <div class="flex items-center gap-2">
              <Users class="h-4 w-4 text-black" />
              <h2 class="text-lg font-bold text-black font-editorial">Anggota Tim Organisasi</h2>
            </div>
            <span class="rounded-full border border-black bg-[#72a5e4] px-2.5 py-0.5 text-[10px] font-bold text-black">
              {{ orgMembers.length }} Anggota
            </span>
          </div>

          <form @submit.prevent="addMember" class="flex flex-col sm:flex-row gap-2">
            <input
              v-model="memberEmail"
              type="email"
              required
              placeholder="Email anggota panitia..."
              class="flex-1 rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
            />
            <select
              v-model="memberRole"
              class="rounded-xl border border-black p-2.5 text-black bg-white focus:outline-hidden"
            >
              <option value="Admin">Admin</option>
              <option value="Manager">Manager</option>
              <option value="Staff">Staff</option>
              <option value="Viewer">Viewer</option>
            </select>
            <button
              type="submit"
              :disabled="addingMember"
              class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-black bg-black px-4 py-2.5 font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <UserPlus class="h-3.5 w-3.5" />
              <span>{{ addingMember ? '...' : 'Tambah' }}</span>
            </button>
          </form>

          <div v-if="loadingMembers" class="py-6 text-center text-slate-500">
            Memuat daftar anggota...
          </div>
          <div v-else class="space-y-2 max-h-96 overflow-y-auto">
            <div
              v-for="m in orgMembers"
              :key="m.id"
              class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/20 bg-[#fafaf9] p-3"
            >
              <div class="min-w-0">
                <p class="font-bold text-black truncate">{{ m.name || m.email }}</p>
                <p class="text-[11px] text-slate-500 font-mono truncate">{{ m.email }}</p>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span
                  v-if="m.role === 'Owner'"
                  class="rounded-full border border-black bg-[#72a5e4] px-3 py-1 text-[10px] font-bold text-black"
                >
                  Owner
                </span>
                <template v-else>
                  <select
                    :value="m.role"
                    @change="(e) => changeMemberRole(m, e.target.value)"
                    class="rounded-lg border border-black bg-white px-2.5 py-1 text-[11px] font-bold text-black"
                  >
                    <option value="Admin">Admin</option>
                    <option value="Manager">Manager</option>
                    <option value="Staff">Staff</option>
                    <option value="Viewer">Viewer</option>
                  </select>
                  <button
                    type="button"
                    @click="deleteOrgMember(m)"
                    class="rounded-full border border-black p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                    title="Hapus Anggota"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </template>
              </div>
            </div>
            <p v-if="!orgMembers.length" class="py-6 text-center text-slate-500">
              Belum ada anggota tambahan pada organisasi ini.
            </p>
          </div>
        </section>

        <!-- Events Under This Organization -->
        <section class="lg:col-span-5 rounded-2xl border border-black bg-white p-5 sm:p-6 space-y-4 text-xs">
          <div class="flex items-center justify-between border-b border-black/15 pb-3">
            <div class="flex items-center gap-2">
              <Calendar class="h-4 w-4 text-black" />
              <h2 class="text-lg font-bold text-black font-editorial">Event Organisasi</h2>
            </div>
            <RouterLink
              to="/dashboard/events/create"
              class="rounded-full border border-black bg-[#fafaf9] px-3 py-1 text-[11px] font-bold text-black hover:bg-[#72a5e4]"
            >
              + Buat Event
            </RouterLink>
          </div>

          <div v-if="orgEvents.length" class="space-y-2.5 max-h-96 overflow-y-auto">
            <RouterLink
              v-for="evt in orgEvents"
              :key="evt.id"
              :to="`/dashboard/events/${evt.id}`"
              class="block rounded-xl border border-black/25 bg-[#fafaf9] p-3 hover:border-black hover:bg-[#72a5e4]/15 transition-colors"
            >
              <div class="flex items-start justify-between gap-2">
                <p class="font-bold text-black line-clamp-2">{{ evt.title }}</p>
                <span class="rounded-full border border-black bg-white px-2 py-0.5 text-[10px] font-bold shrink-0">
                  {{ evt.publication_status || evt.status }}
                </span>
              </div>
              <p class="text-[11px] text-slate-500 mt-1">
                {{ formatDate(evt.start_at || evt.start_date) }} • {{ evt.location_name || 'Online' }}
              </p>
            </RouterLink>
          </div>
          <div v-else class="py-8 text-center text-slate-500 space-y-2">
            <p>Organisasi ini belum memiliki event.</p>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
