<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { formatDate } from '@/utils/formatters'
import { Plus, Pencil, Trash2, Search, X } from 'lucide-vue-next'

const store = useEventWorkspaceStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

const searchQuery = ref('')
const statusFilter = ref('all')

const showEventModal = ref(false)
const editingEventId = ref('')
const savingEvent = ref(false)
const evtForm = reactive({
  organization_id: '',
  title: '',
  category: 'Seminar',
  location_type: 'offline',
  location_name: '',
  address: '',
  start_at: '',
  end_at: '',
  capacity: 100,
  status: 'Published',
  publication_status: 'Published',
  is_featured: false,
  description: ''
})

watch(
  () => evtForm.publication_status,
  (nextPub) => {
    if (nextPub === 'Published' && ['Draft', 'Preparation'].includes(evtForm.status)) {
      evtForm.status = 'Published'
    }
  }
)

const filteredEvents = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (store.events || []).filter((evt) => {
    if (statusFilter.value !== 'all' && evt.publication_status !== statusFilter.value) return false
    if (!q) return true
    return [evt.title, evt.organization?.name, evt.organization_name, evt.category, evt.location_name]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q))
  })
})

function toLocalDateInput(iso) {
  if (!iso) return ''
  return String(iso).slice(0, 16)
}

function openCreateEvent() {
  editingEventId.value = ''
  evtForm.organization_id = store.organizations?.[0]?.id || ''
  evtForm.title = ''
  evtForm.category = store.categories?.[0]?.name || 'Seminar'
  evtForm.location_type = 'offline'
  evtForm.location_name = ''
  evtForm.address = ''
  evtForm.start_at = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 16)
  evtForm.end_at = new Date(Date.now() + 7 * 86400 * 1000 + 3 * 3600 * 1000).toISOString().slice(0, 16)
  evtForm.capacity = 100
  evtForm.status = 'Published'
  evtForm.publication_status = 'Published'
  evtForm.is_featured = false
  evtForm.description = ''
  showEventModal.value = true
}

function openEditEvent(evt) {
  editingEventId.value = evt.id
  evtForm.organization_id = evt.organization_id || ''
  evtForm.title = evt.title || ''
  evtForm.category = evt.category || 'Seminar'
  evtForm.location_type = evt.location_type || 'offline'
  evtForm.location_name = evt.location_name || ''
  evtForm.address = evt.address || ''
  evtForm.start_at = toLocalDateInput(evt.start_at || evt.start_date)
  evtForm.end_at = toLocalDateInput(evt.end_at || evt.end_date)
  evtForm.capacity = Number(evt.capacity || 100)
  evtForm.status = evt.status || 'Draft'
  evtForm.publication_status = evt.publication_status || 'Unpublished'
  evtForm.is_featured = Boolean(evt.is_featured)
  evtForm.description = evt.description || ''
  showEventModal.value = true
}

async function saveEvent() {
  if (evtForm.title.trim().length < 3) {
    toast.error('Judul event minimal 3 karakter.')
    return
  }
  if (!editingEventId.value && !evtForm.organization_id) {
    toast.error('Organisasi penyelenggara wajib dipilih.')
    return
  }
  if (!evtForm.start_at || !evtForm.end_at) {
    toast.error('Tanggal mulai dan selesai wajib diisi.')
    return
  }
  if (new Date(evtForm.end_at) < new Date(evtForm.start_at)) {
    toast.error('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.')
    return
  }

  savingEvent.value = true
  try {
    const payload = {
      ...(editingEventId.value ? {} : { organization_id: evtForm.organization_id }),
      title: evtForm.title.trim(),
      category: evtForm.category,
      location_type: evtForm.location_type,
      location_name: evtForm.location_name.trim() || undefined,
      address: evtForm.address.trim() || undefined,
      start_at: evtForm.start_at,
      end_at: evtForm.end_at,
      capacity: Math.max(1, Number(evtForm.capacity) || 100),
      status: evtForm.status,
      publication_status: evtForm.publication_status,
      is_featured: Boolean(evtForm.is_featured),
      description: evtForm.description.trim() || ''
    }
    if (editingEventId.value) {
      await store.adminUpdateEvent(editingEventId.value, payload)
      toast.success(`Event "${payload.title}" diperbarui.`)
    } else {
      await store.adminCreateEvent(payload)
      toast.success(`Event "${payload.title}" berhasil dibuat.`)
    }
    showEventModal.value = false
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan event.')
  } finally {
    savingEvent.value = false
  }
}

async function moderate(evt, action) {
  try {
    if (action === 'request-revision') {
      const notes = await confirmStore.prompt({
        title: 'Minta Revisi Event',
        message: `Masukkan catatan revisi untuk event "${evt.title}".`,
        inputLabel: 'Catatan Revisi',
        defaultValue: 'Lengkapi detail acara dan jadwal.',
        inputRequired: true,
        confirmText: 'Kirim Revisi',
        variant: 'primary'
      })
      if (notes === null) return
      await store.adminRequestRevision(evt.id, notes)
      toast.success(`Permintaan revisi dikirim untuk "${evt.title}".`)
      return
    }

    if (action === 'reject' || action === 'suspend') {
      const notes = await confirmStore.prompt({
        title: action === 'suspend' ? 'Suspend Event' : 'Tolak (Reject) Event',
        message:
          action === 'suspend'
            ? `Tangguhkan event "${evt.title}"? Event tidak lagi tayang di marketplace dan tidak dapat dipublikasikan ulang oleh organizer.`
            : `Tolak publikasi event "${evt.title}"?`,
        inputLabel: 'Alasan / Catatan Admin',
        inputPlaceholder: 'Tuliskan alasan tindakan moderasi...',
        inputRequired: true,
        confirmText: action === 'suspend' ? 'Ya, Suspend Event' : 'Ya, Reject Event',
        variant: 'danger'
      })
      if (notes === null) return
      await store.updateModeration(evt.id, action, notes)
      toast.success(`Event "${evt.title}" berhasil di-${action}.`)
      return
    }

    if (action === 'publish') {
      const ok = await confirmStore.open({
        title: 'Publikasikan Event',
        message: `Publikasikan event "${evt.title}" langsung ke marketplace?`,
        confirmText: 'Ya, Publish',
        variant: 'primary'
      })
      if (!ok) return
      await store.adminPublishEvent(evt.id)
      toast.success(`Event "${evt.title}" berhasil dipublikasikan ke marketplace.`)
      return
    }

    if (action === 'unpublish') {
      const ok = await confirmStore.open({
        title: 'Tarik Publikasi Event',
        message: `Tarik publikasi event "${evt.title}" menjadi Unpublished?`,
        confirmText: 'Ya, Unpublish',
        variant: 'danger'
      })
      if (!ok) return
      await store.adminUnpublishEvent(evt.id)
      toast.success(`Publikasi event "${evt.title}" ditarik.`)
      return
    }

    const ok = await confirmStore.open({
      title: 'Approve Event',
      message: `Setujui (Approve) event "${evt.title}"?`,
      confirmText: 'Ya, Approve',
      variant: 'primary'
    })
    if (!ok) return
    await store.updateModeration(evt.id, action)
    toast.success(`Event "${evt.title}" berhasil di-${action}.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal melakukan moderasi event.')
  }
}

async function removeEvent(evt) {
  const ok = await confirmStore.open({
    title: 'Hapus Event',
    message: `Hapus event "${evt.title}" dari platform? Tindakan ini tidak dapat dibatalkan.`,
    confirmText: 'Ya, Hapus Event',
    variant: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeleteEvent(evt.id)
    toast.success(`Event "${evt.title}" berhasil dihapus.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus event.')
  }
}
</script>

<template>
  <div class="space-y-6 min-h-[calc(100vh-6rem)]">
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div class="space-y-1">
        <span class="text-[9px] font-bold uppercase tracking-widest text-slate-500 block">
          QUALITY CONTROL
        </span>
        <h1 class="text-3xl font-bold text-black font-sans">Events &amp; Moderation Management</h1>
        <p class="text-xs text-slate-500">Buat, edit, moderasi, tarik publikasi, atau hapus event lintas marketplace.</p>
      </div>

      <button
        type="button"
        @click="openCreateEvent"
        class="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-[#72a5e4] px-5 py-2.5 text-xs font-black text-black shadow-[3px_3px_0_#000] hover:-translate-y-0.5 transition-all cursor-pointer shrink-0"
      >
        <Plus class="h-4 w-4" />
        <span>Buat Event Baru</span>
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-black bg-white p-4 shadow-[4px_4px_0_#000]">
      <div class="relative flex-1 min-w-[220px]">
        <Search class="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Cari judul event, organizer, kategori, lokasi..."
          class="w-full rounded-xl border border-black bg-[#fafaf9] pl-9 pr-3 py-2 text-xs text-black"
        />
      </div>
      <select v-model="statusFilter" class="rounded-xl border border-black bg-[#fafaf9] px-3 py-2 text-xs font-semibold text-black">
        <option value="all">Semua Status ({{ store.events.length }})</option>
        <option value="Published">Published</option>
        <option value="Pending Review">Pending Review</option>
        <option value="Approved">Approved</option>
        <option value="Unpublished">Unpublished</option>
        <option value="Revision Requested">Revision Requested</option>
        <option value="Suspended">Suspended</option>
        <option value="Rejected">Rejected</option>
      </select>
    </div>

    <div class="overflow-hidden rounded-2xl border-2 border-black bg-[#fafaf9] shadow-[4px_4px_0_#000]">
      <div class="overflow-x-auto">
        <table class="min-w-full text-left text-xs">
          <thead class="bg-[#72a5e4]/30 border-b border-black text-[10px] font-bold uppercase text-black">
            <tr>
              <th class="px-6 py-3.5">EVENT</th>
              <th class="px-6 py-3.5">ORGANIZER</th>
              <th class="px-6 py-3.5">TANGGAL</th>
              <th class="px-6 py-3.5">STATUS PUBLIKASI</th>
              <th class="px-6 py-3.5 text-right">AKSI CRUD &amp; MODERASI</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/10">
            <tr v-for="evt in filteredEvents" :key="evt.id" class="hover:bg-white">
              <td class="px-6 py-4">
                <div class="font-bold text-black">{{ evt.title }}</div>
                <div class="text-[11px] text-slate-500">{{ evt.category || '-' }} • {{ evt.status }}</div>
              </td>
              <td class="px-6 py-4 text-slate-600">{{ evt.organization?.name || evt.organization_name || '-' }}</td>
              <td class="px-6 py-4 text-slate-600">{{ formatDate(evt.start_at || evt.start_date) }}</td>
              <td class="px-6 py-4">
                <span
                  class="rounded-full border border-black px-3 py-0.5 text-[10px] font-bold"
                  :class="evt.publication_status === 'Published' ? 'bg-[#72a5e4] text-black' : evt.publication_status === 'Suspended' ? 'bg-rose-100 text-rose-800' : 'bg-white text-black'"
                >
                  {{ evt.publication_status }}
                </span>
              </td>
              <td class="px-6 py-4 text-right space-x-1 whitespace-nowrap">
                <button
                  @click="openEditEvent(evt)"
                  class="inline-flex items-center gap-1 rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-bold text-black hover:bg-slate-100 cursor-pointer"
                >
                  <Pencil class="h-3 w-3" /> Edit
                </button>
                <button
                  v-if="evt.publication_status !== 'Published'"
                  @click="moderate(evt, 'publish')"
                  class="rounded-full border border-black bg-emerald-300 px-2.5 py-1 text-[11px] font-bold text-black hover:bg-emerald-400 cursor-pointer"
                >
                  Publish
                </button>
                <button
                  v-if="!['Published', 'Approved'].includes(evt.publication_status)"
                  @click="moderate(evt, 'approve')"
                  class="rounded-full border border-black bg-[#72a5e4] px-2.5 py-1 text-[11px] font-bold text-black hover:bg-[#5c93d9] cursor-pointer"
                >
                  ✓ Approve
                </button>
                <button
                  v-if="evt.publication_status === 'Published'"
                  @click="moderate(evt, 'unpublish')"
                  class="rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-slate-100 cursor-pointer"
                >
                  Unpublish
                </button>
                <button
                  @click="moderate(evt, 'request-revision')"
                  class="rounded-full border border-black bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-amber-200 cursor-pointer"
                >
                  Revisi
                </button>
                <button
                  @click="moderate(evt, 'reject')"
                  class="rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-rose-50 cursor-pointer"
                >
                  ✕ Reject
                </button>
                <button
                  @click="moderate(evt, 'suspend')"
                  class="rounded-full bg-black px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Suspend
                </button>
                <button
                  @click="removeEvent(evt)"
                  class="inline-flex items-center rounded-full border border-black bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  title="Hapus event"
                >
                  <Trash2 class="h-3 w-3" />
                </button>
              </td>
            </tr>
            <tr v-if="!filteredEvents.length">
              <td colspan="5" class="px-6 py-8 text-center text-slate-500">Belum ada event yang cocok.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Modal Buat / Edit Event -->
    <div v-if="showEventModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-2xs">
      <div class="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-black bg-white p-6 space-y-4 shadow-[6px_6px_0_#000]">
        <div class="flex items-center justify-between border-b border-black/15 pb-3">
          <h3 class="text-lg font-black text-black">
            {{ editingEventId ? 'Edit Detail Event (Admin)' : 'Buat Event Baru (Admin)' }}
          </h3>
          <button @click="showEventModal = false" class="p-1 rounded-full border border-black hover:bg-slate-100">
            <X class="h-4 w-4" />
          </button>
        </div>

        <form @submit.prevent="saveEvent" class="space-y-3 text-xs">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div v-if="!editingEventId" class="space-y-1">
              <label class="font-bold text-black">Organisasi Penyelenggara</label>
              <select v-model="evtForm.organization_id" required class="w-full rounded-xl border border-black p-2.5 bg-white text-black">
                <option v-for="org in store.organizations" :key="org.id" :value="org.id">{{ org.name }}</option>
              </select>
            </div>
            <div class="space-y-1" :class="{ 'sm:col-span-2': editingEventId }">
              <label class="font-bold text-black">Judul Event</label>
              <input v-model="evtForm.title" type="text" required class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="space-y-1">
              <label class="font-bold text-black">Kategori</label>
              <select v-model="evtForm.category" class="w-full rounded-xl border border-black p-2.5 bg-white text-black">
                <option v-for="c in store.categories" :key="c.id" :value="c.name">{{ c.name }}</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black">Format Lokasi</label>
              <select v-model="evtForm.location_type" class="w-full rounded-xl border border-black p-2.5 bg-white text-black">
                <option value="offline">Offline</option>
                <option value="online">Online</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black">Kapasitas</label>
              <input v-model.number="evtForm.capacity" type="number" min="1" class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="font-bold text-black">Nama Venue / Platform</label>
              <input v-model="evtForm.location_name" type="text" placeholder="Auditorium / Zoom" class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black">Alamat Lengkap</label>
              <input v-model="evtForm.address" type="text" class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="font-bold text-black">Waktu Mulai</label>
              <input v-model="evtForm.start_at" type="datetime-local" required class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black">Waktu Selesai</label>
              <input v-model="evtForm.end_at" type="datetime-local" required class="w-full rounded-xl border border-black p-2.5 text-black" />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <div class="space-y-1">
              <label class="font-bold text-black">Status Event</label>
              <select v-model="evtForm.status" class="w-full rounded-xl border border-black p-2.5 bg-white text-black">
                <option value="Draft">Draft</option>
                <option value="Preparation">Preparation</option>
                <option value="Published">Published</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black">Status Publikasi</label>
              <select v-model="evtForm.publication_status" class="w-full rounded-xl border border-black p-2.5 bg-white text-black">
                <option value="Published">Published</option>
                <option value="Approved">Approved</option>
                <option value="Pending Review">Pending Review</option>
                <option value="Unpublished">Unpublished</option>
                <option value="Revision Requested">Revision Requested</option>
                <option value="Suspended">Suspended</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
            <label class="inline-flex items-center gap-2 font-bold text-black pt-4 cursor-pointer">
              <input v-model="evtForm.is_featured" type="checkbox" />
              <span>Tampilkan di Featured</span>
            </label>
          </div>

          <div class="space-y-1">
            <label class="font-bold text-black">Deskripsi</label>
            <textarea v-model="evtForm.description" rows="3" class="w-full rounded-xl border border-black p-2.5 text-black" />
          </div>

          <div class="flex justify-end gap-2 pt-2 border-t border-black/15">
            <button type="button" @click="showEventModal = false" class="rounded-full border border-black bg-white px-4 py-2 font-bold">
              Batal
            </button>
            <button type="submit" :disabled="savingEvent" class="rounded-full border border-black bg-[#72a5e4] px-5 py-2 font-black text-black">
              {{ savingEvent ? 'Menyimpan...' : editingEventId ? 'Simpan Perubahan' : 'Buat Event' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
