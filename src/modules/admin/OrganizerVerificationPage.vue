<script setup>
import { computed, reactive, ref } from 'vue'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { Plus, Pencil, Trash2, Search, X } from 'lucide-vue-next'

const store = useEventWorkspaceStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

const searchQuery = ref('')
const statusFilter = ref('all')

const showOrgModal = ref(false)
const editingOrgId = ref('')
const savingOrg = ref(false)
const orgForm = reactive({
  name: '',
  email: '',
  phone: '',
  website: '',
  description: '',
  verification_status: 'verified'
})

const filteredOrgs = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (store.organizations || []).filter((o) => {
    if (statusFilter.value !== 'all' && o.verification_status !== statusFilter.value) return false
    if (!q) return true
    return [o.name, o.email, o.slug, o.website]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q))
  })
})

function openCreateOrg() {
  editingOrgId.value = ''
  orgForm.name = ''
  orgForm.email = ''
  orgForm.phone = ''
  orgForm.website = ''
  orgForm.description = ''
  orgForm.verification_status = 'verified'
  showOrgModal.value = true
}

function openEditOrg(org) {
  editingOrgId.value = org.id
  orgForm.name = org.name || ''
  orgForm.email = org.email || ''
  orgForm.phone = org.phone || ''
  orgForm.website = org.website || ''
  orgForm.description = org.description || ''
  orgForm.verification_status = org.verification_status || 'pending'
  showOrgModal.value = true
}

async function saveOrg() {
  if (orgForm.name.trim().length < 2) {
    toast.error('Nama organisasi minimal 2 karakter.')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(orgForm.email.trim())) {
    toast.error('Format email organisasi tidak valid.')
    return
  }
  if (orgForm.website.trim() && !/^https?:\/\//i.test(orgForm.website.trim())) {
    toast.error('URL website harus diawali http:// atau https://.')
    return
  }

  savingOrg.value = true
  try {
    const payload = {
      name: orgForm.name.trim(),
      email: orgForm.email.trim(),
      phone: orgForm.phone.trim() || undefined,
      website: orgForm.website.trim() || undefined,
      description: orgForm.description.trim() || undefined,
      verification_status: orgForm.verification_status
    }
    if (editingOrgId.value) {
      await store.adminUpdateOrganization(editingOrgId.value, payload)
      toast.success(`Organisasi "${payload.name}" berhasil diperbarui.`)
    } else {
      await store.adminCreateOrganization(payload)
      toast.success(`Organisasi "${payload.name}" berhasil dibuat.`)
    }
    showOrgModal.value = false
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan organisasi.')
  } finally {
    savingOrg.value = false
  }
}

async function setStatus(org, status) {
  let notes = ''
  if (status === 'verified') {
    const ok = await confirmStore.open({
      title: 'Verifikasi Organisasi',
      message: `Tandai organisasi "${org.name}" sebagai terverifikasi (Verified)?`,
      confirmText: 'Ya, Verify Organisasi',
      variant: 'primary'
    })
    if (!ok) return
  } else if (status === 'request_documents' || status === 'rejected') {
    const input = await confirmStore.prompt({
      title: status === 'request_documents' ? 'Minta Dokumen Tambahan' : 'Tolak Verifikasi Organisasi',
      message:
        status === 'request_documents'
          ? `Masukkan rincian dokumen legalitas/profil yang dibutuhkan dari "${org.name}".`
          : `Masukkan alasan penolakan verifikasi untuk "${org.name}".`,
      inputLabel: status === 'request_documents' ? 'Dokumen yang Diminta' : 'Alasan Penolakan',
      inputPlaceholder: status === 'request_documents' ? 'Misal: Surat keterangan aktif ormawa / NPWP' : 'Misal: Data kontak tidak valid',
      inputRequired: true,
      confirmText: status === 'request_documents' ? 'Kirim Permintaan' : 'Tolak Verifikasi',
      variant: status === 'rejected' ? 'danger' : 'primary'
    })
    if (input === null) return
    notes = input
  }

  try {
    await store.reviewVerification(org.id, status, notes)
    toast.success(`Status verifikasi ${org.name} diubah menjadi ${status}.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal memperbarui status verifikasi.')
  }
}

async function removeOrg(org) {
  const ok = await confirmStore.open({
    title: 'Hapus Organisasi',
    message: `Hapus organisasi "${org.name}" beserta seluruh event aktifnya? Tindakan ini tidak dapat dibatalkan.`,
    confirmText: 'Ya, Hapus Organisasi',
    variant: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeleteOrganization(org.id)
    toast.success(`Organisasi "${org.name}" berhasil dihapus.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus organisasi.')
  }
}
</script>

<template>
  <div class="space-y-6 min-h-[calc(100vh-6rem)]">
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div class="space-y-1">
        <span class="text-[9px] font-bold uppercase tracking-widest text-slate-500 block">
          TRUST &amp; SAFETY
        </span>
        <h1 class="text-3xl font-bold text-black font-sans">Organizations &amp; Verification</h1>
        <p class="text-xs text-slate-500">
          Kelola seluruh organisasi penyelenggara (CRUD), verifikasi legalitas, dan tindak lanjuti pengajuan.
        </p>
      </div>

      <button
        type="button"
        @click="openCreateOrg"
        class="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-[#72a5e4] px-5 py-2.5 text-xs font-black text-black shadow-[3px_3px_0_#000] hover:-translate-y-0.5 transition-all cursor-pointer shrink-0"
      >
        <Plus class="h-4 w-4" />
        <span>Tambah Organisasi</span>
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-black bg-white p-4 shadow-[4px_4px_0_#000]">
      <div class="relative flex-1 min-w-[220px]">
        <Search class="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Cari nama organisasi, email, website..."
          class="w-full rounded-xl border border-black bg-[#fafaf9] pl-9 pr-3 py-2 text-xs text-black"
        />
      </div>
      <select v-model="statusFilter" class="rounded-xl border border-black bg-[#fafaf9] px-3 py-2 text-xs font-semibold text-black">
        <option value="all">Semua Status ({{ store.organizations.length }})</option>
        <option value="verified">Verified</option>
        <option value="pending">Pending</option>
        <option value="unverified">Unverified</option>
        <option value="rejected">Rejected</option>
      </select>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div
        v-for="org in filteredOrgs"
        :key="org.id"
        class="rounded-2xl border-2 border-black bg-[#fafaf9] p-6 space-y-4 shadow-[4px_4px_0_#000] flex flex-col justify-between"
      >
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="text-base font-black text-black">{{ org.name }}</h3>
              <p class="text-xs text-slate-500">{{ org.email }} {{ org.website ? `• ${org.website}` : '' }}</p>
            </div>
            <span
              class="rounded-full border border-black px-3 py-0.5 text-[10px] font-bold uppercase"
              :class="org.verification_status === 'verified' ? 'bg-[#72a5e4] text-black' : org.verification_status === 'rejected' ? 'bg-rose-100 text-rose-800' : 'bg-white text-black'"
            >
              {{ org.verification_status }}
            </span>
          </div>
          <p class="text-xs text-slate-600 leading-relaxed">{{ org.description || 'Belum ada deskripsi.' }}</p>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/15">
          <div class="flex flex-wrap gap-1.5">
            <button
              @click="setStatus(org, 'verified')"
              class="rounded-full border border-black bg-[#72a5e4] px-3.5 py-1.5 text-xs font-bold text-black hover:bg-[#5c93d9] cursor-pointer"
            >
              ✓ Verify
            </button>
            <button
              @click="setStatus(org, 'request_documents')"
              class="rounded-full border border-black bg-amber-100 px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-amber-200 cursor-pointer"
            >
              Minta Dokumen
            </button>
            <button
              @click="setStatus(org, 'rejected')"
              class="rounded-full border border-black bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-rose-50 cursor-pointer"
            >
              Reject
            </button>
          </div>

          <div class="flex items-center gap-1.5">
            <button
              type="button"
              @click="openEditOrg(org)"
              class="inline-flex items-center gap-1 rounded-full border border-black bg-white px-3 py-1.5 text-xs font-bold hover:bg-slate-100 cursor-pointer"
            >
              <Pencil class="h-3 w-3" /> Edit
            </button>
            <button
              type="button"
              @click="removeOrg(org)"
              class="inline-flex items-center gap-1 rounded-full border border-black bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
              title="Hapus organisasi"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div v-if="!filteredOrgs.length" class="md:col-span-2 rounded-2xl border-2 border-black bg-white p-10 text-center text-xs text-slate-500">
        Belum ada organisasi yang sesuai filter.
      </div>
    </div>

    <!-- Modal Tambah / Edit Organisasi -->
    <div v-if="showOrgModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-2xs">
      <div class="w-full max-w-lg rounded-2xl border-2 border-black bg-white p-6 space-y-4 shadow-[6px_6px_0_#000]">
        <div class="flex items-center justify-between border-b border-black/15 pb-3">
          <h3 class="text-lg font-black text-black">
            {{ editingOrgId ? 'Edit Profil Organisasi' : 'Tambah Organisasi Baru' }}
          </h3>
          <button @click="showOrgModal = false" class="p-1 rounded-full border border-black hover:bg-slate-100">
            <X class="h-4 w-4" />
          </button>
        </div>
        <form @submit.prevent="saveOrg" class="space-y-3 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="font-bold text-black">Nama Organisasi</label>
              <input v-model="orgForm.name" type="text" required class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black">Email Resmi</label>
              <input v-model="orgForm.email" type="email" required class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="space-y-1">
              <label class="font-bold text-black">No. Telepon</label>
              <input v-model="orgForm.phone" type="text" class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black">Website</label>
              <input v-model="orgForm.website" type="text" placeholder="https://..." class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black">Status Verifikasi</label>
              <select v-model="orgForm.verification_status" class="w-full rounded-xl border border-black p-2.5 bg-white text-black">
                <option value="verified">verified</option>
                <option value="pending">pending</option>
                <option value="unverified">unverified</option>
                <option value="rejected">rejected</option>
              </select>
            </div>
          </div>
          <div class="space-y-1">
            <label class="font-bold text-black">Deskripsi</label>
            <textarea v-model="orgForm.description" rows="3" class="w-full rounded-xl border border-black p-2.5 text-black" />
          </div>
          <div class="flex justify-end gap-2 pt-2 border-t border-black/15">
            <button type="button" @click="showOrgModal = false" class="rounded-full border border-black bg-white px-4 py-2 font-bold">
              Batal
            </button>
            <button type="submit" :disabled="savingOrg" class="rounded-full border border-black bg-[#72a5e4] px-5 py-2 font-black text-black">
              {{ savingOrg ? 'Menyimpan...' : editingOrgId ? 'Simpan Perubahan' : 'Buat Organisasi' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
