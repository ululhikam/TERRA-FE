<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { slugify, resolveLineupMeta } from '@/utils/formatters'
import { Trash2, Pencil, Plus, RotateCcw, Globe, EyeOff, X } from 'lucide-vue-next'

const route = useRoute()
const router = useRouter()
const store = useEventWorkspaceStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

const event = computed(() => store.events.find((e) => e.id === route.params.eventId) || store.activeEvent)

function toLocalDatetimeInput(isoStr) {
  if (!isoStr) return ''
  const date = new Date(isoStr)
  if (Number.isNaN(date.getTime())) return String(isoStr).slice(0, 16)
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

const form = reactive({
  title: '',
  slug: '',
  category: '',
  description: '',
  terms: '',
  contact_email: '',
  contact_phone: '',
  poster_url: '',
  banner_url: '',
  gallery: [],
  location_type: 'hybrid',
  location_name: '',
  address: '',
  online_url: '',
  start_at: '',
  end_at: '',
  capacity: 600,
  visibility: 'public',
  status: 'Draft',
  theme_color: '#1e3a8a',
  speakers: [],
  schedules: [],
  faq: []
})

const saving = ref(false)
const togglingPub = ref(false)
const newGalleryUrl = ref('')

const editingSpeakerIdx = ref(-1)
const newSpeaker = reactive({
  name: '',
  type: 'Auto',
  role_title: '',
  topic: '',
  avatar_url: ''
})

const editingScheduleIdx = ref(-1)
const newSchedule = reactive({
  date: '',
  track: '',
  title: '',
  description: '',
  start_time: '09:00',
  end_time: '10:30',
  location: 'Main Stage',
  pic: '',
  visibility: 'public'
})

const editingFaqIdx = ref(-1)
const newFaq = reactive({
  q: '',
  a: ''
})

function loadEventIntoForm(evt) {
  if (!evt) return
  form.title = evt.title || ''
  form.slug = evt.slug || ''
  form.category = evt.category || store.categories[0]?.name || ''
  form.description = evt.description || ''
  form.terms = evt.terms || ''
  form.contact_email = evt.contact_email || ''
  form.contact_phone = evt.contact_phone || ''
  form.poster_url = evt.poster_url || ''
  form.banner_url = evt.banner_url || ''
  form.gallery = [...(evt.gallery || [])]
  form.location_type = evt.location_type || 'hybrid'
  form.location_name = evt.location_name || evt.venue_name || ''
  form.address = evt.address || ''
  form.online_url = evt.online_url || ''
  form.start_at = toLocalDatetimeInput(evt.start_at || evt.start_date)
  form.end_at = toLocalDatetimeInput(evt.end_at || evt.end_date)
  form.capacity = evt.capacity ?? 600
  form.visibility = evt.visibility || 'public'
  form.status = evt.status || 'Draft'
  form.theme_color = evt.theme_color || '#1e3a8a'
  form.speakers = (evt.speakers || []).map((s) => ({ ...s }))
  form.schedules = (evt.schedules || []).map((s) => ({ ...s }))
  form.faq = (evt.faq || []).map((f) => ({ q: f.q || '', a: f.a || '' }))
  if (!newSchedule.date && evt.start_at) newSchedule.date = evt.start_at.slice(0, 10)
  editingSpeakerIdx.value = -1
  editingScheduleIdx.value = -1
  editingFaqIdx.value = -1
}

watch(event, loadEventIntoForm, { immediate: true })

const uploadingField = ref('')

async function handleImageUpload(e, targetField, folder = 'events') {
  const file = e.target.files?.[0]
  if (!file) return
  uploadingField.value = targetField
  try {
    const uploaded = await store.uploadMedia(file, { folder, bucketType: 'media' })
    if (uploaded?.public_url) {
      form[targetField] = uploaded.public_url
      toast.success('Gambar berhasil diunggah ke Supabase Storage.')
    }
  } catch (err) {
    toast.error(err?.message || 'Gagal mengunggah gambar ke Supabase.')
  } finally {
    uploadingField.value = ''
    e.target.value = ''
  }
}

async function handleGalleryUpload(e) {
  const file = e.target.files?.[0]
  if (!file) return
  uploadingField.value = 'gallery'
  try {
    const uploaded = await store.uploadMedia(file, { folder: 'gallery', bucketType: 'media' })
    if (uploaded?.public_url) {
      form.gallery.push(uploaded.public_url)
      toast.success('Foto galeri diunggah ke Supabase Storage.')
    }
  } catch (err) {
    toast.error(err?.message || 'Gagal mengunggah foto galeri.')
  } finally {
    uploadingField.value = ''
    e.target.value = ''
  }
}

async function handleSpeakerAvatarUpload(e) {
  const file = e.target.files?.[0]
  if (!file) return
  uploadingField.value = 'speaker_avatar'
  try {
    const uploaded = await store.uploadMedia(file, { folder: 'speakers', bucketType: 'media' })
    if (uploaded?.public_url) {
      newSpeaker.avatar_url = uploaded.public_url
      toast.success('Foto lineup diunggah ke Supabase Storage.')
    }
  } catch (err) {
    toast.error(err?.message || 'Gagal mengunggah foto lineup.')
  } finally {
    uploadingField.value = ''
    e.target.value = ''
  }
}

function addGalleryItem() {
  const url = newGalleryUrl.value.trim()
  if (!url) {
    toast.error('Masukkan URL gambar galeri terlebih dahulu.')
    return
  }
  if (!/^https?:\/\//i.test(url)) {
    toast.error('URL gambar galeri harus diawali http:// atau https://.')
    return
  }
  form.gallery.push(url)
  newGalleryUrl.value = ''
  toast.success('Gambar galeri ditambahkan.')
}

async function removeGalleryItem(idx) {
  const ok = await confirmStore.open({
    title: 'Hapus Foto Galeri?',
    message: 'Foto ini akan dihapus dari galeri acara setelah Anda menyimpan perubahan.',
    confirmText: 'Hapus Foto',
    cancelText: 'Batal',
    variant: 'danger'
  })
  if (!ok) return
  form.gallery.splice(idx, 1)
  toast.info('Foto dihapus dari galeri.')
}

function resetSpeakerForm() {
  editingSpeakerIdx.value = -1
  newSpeaker.name = ''
  newSpeaker.type = 'Auto'
  newSpeaker.role_title = ''
  newSpeaker.topic = ''
  newSpeaker.avatar_url = ''
}

function startEditSpeaker(idx) {
  const sp = form.speakers[idx]
  if (!sp) return
  editingSpeakerIdx.value = idx
  newSpeaker.name = sp.name || ''
  newSpeaker.type = sp.type || 'Auto'
  newSpeaker.role_title = sp.role_title || ''
  newSpeaker.topic = sp.topic || ''
  newSpeaker.avatar_url = sp.avatar_url || ''
}

function saveSpeaker() {
  if (!newSpeaker.name.trim()) {
    toast.error('Nama guest star / pemateri wajib diisi.')
    return
  }
  const savedType = !newSpeaker.type || newSpeaker.type === 'Auto' ? 'Auto' : newSpeaker.type
  const resolvedLabel = savedType === 'Auto' ? resolveLineupMeta(form).defaultRole : savedType
  const payload = {
    id: editingSpeakerIdx.value >= 0 ? form.speakers[editingSpeakerIdx.value]?.id || 'sp-' + Date.now() : 'sp-' + Date.now(),
    name: newSpeaker.name.trim(),
    type: savedType,
    role_title: newSpeaker.role_title.trim(),
    topic: newSpeaker.topic.trim(),
    avatar_url: newSpeaker.avatar_url || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80'
  }
  if (editingSpeakerIdx.value >= 0) {
    form.speakers.splice(editingSpeakerIdx.value, 1, payload)
    toast.success(`${resolvedLabel} "${payload.name}" diperbarui.`)
  } else {
    form.speakers.push(payload)
    toast.success(`${resolvedLabel} "${payload.name}" ditambahkan.`)
  }
  resetSpeakerForm()
}

async function removeSpeaker(idx) {
  const sp = form.speakers[idx]
  const ok = await confirmStore.open({
    title: 'Hapus Lineup?',
    message: `"${sp?.name || 'Item ini'}" akan dihapus dari daftar Guest Star & Pemateri.`,
    confirmText: 'Hapus',
    cancelText: 'Batal',
    variant: 'danger'
  })
  if (!ok) return
  form.speakers.splice(idx, 1)
  if (editingSpeakerIdx.value === idx) resetSpeakerForm()
}

function resetScheduleForm() {
  editingScheduleIdx.value = -1
  newSchedule.track = ''
  newSchedule.title = ''
  newSchedule.description = ''
  newSchedule.start_time = '09:00'
  newSchedule.end_time = '10:30'
  newSchedule.location = 'Main Stage'
  newSchedule.pic = ''
  newSchedule.visibility = 'public'
}

function startEditSchedule(idx) {
  const sc = form.schedules[idx]
  if (!sc) return
  editingScheduleIdx.value = idx
  newSchedule.date = sc.date || (form.start_at ? form.start_at.slice(0, 10) : '')
  newSchedule.track = sc.track || ''
  newSchedule.title = sc.title || ''
  newSchedule.description = sc.description || ''
  newSchedule.start_time = sc.start_time || '09:00'
  newSchedule.end_time = sc.end_time || '10:30'
  newSchedule.location = sc.location || 'Main Stage'
  newSchedule.pic = sc.pic || ''
  newSchedule.visibility = sc.visibility || 'public'
}

function saveSchedule() {
  if (newSchedule.title.trim().length < 2) {
    toast.error('Judul sesi rundown minimal 2 karakter.')
    return
  }
  if (!newSchedule.start_time.trim() || !newSchedule.end_time.trim()) {
    toast.error('Jam mulai dan jam selesai sesi wajib diisi.')
    return
  }
  const payload = {
    id: editingScheduleIdx.value >= 0 ? form.schedules[editingScheduleIdx.value]?.id || 'sc-' + Date.now() : 'sc-' + Date.now(),
    date: newSchedule.date || (form.start_at ? form.start_at.slice(0, 10) : ''),
    track: newSchedule.track.trim(),
    title: newSchedule.title.trim(),
    description: newSchedule.description.trim(),
    start_time: newSchedule.start_time.trim(),
    end_time: newSchedule.end_time.trim(),
    location: newSchedule.location.trim() || 'Main Stage',
    pic: newSchedule.pic.trim(),
    visibility: newSchedule.visibility || 'public'
  }
  if (editingScheduleIdx.value >= 0) {
    form.schedules.splice(editingScheduleIdx.value, 1, payload)
    toast.success(`Sesi "${payload.title}" diperbarui.`)
  } else {
    form.schedules.push(payload)
    toast.success(`Sesi "${payload.title}" ditambahkan.`)
  }
  resetScheduleForm()
}

async function removeSchedule(idx) {
  const sc = form.schedules[idx]
  const ok = await confirmStore.open({
    title: 'Hapus Sesi Rundown?',
    message: `Sesi "${sc?.title || 'Rundown'}" akan dihapus dari jadwal acara.`,
    confirmText: 'Hapus Sesi',
    cancelText: 'Batal',
    variant: 'danger'
  })
  if (!ok) return
  form.schedules.splice(idx, 1)
  if (editingScheduleIdx.value === idx) resetScheduleForm()
}

function resetFaqForm() {
  editingFaqIdx.value = -1
  newFaq.q = ''
  newFaq.a = ''
}

function startEditFaq(idx) {
  const item = form.faq[idx]
  if (!item) return
  editingFaqIdx.value = idx
  newFaq.q = item.q || ''
  newFaq.a = item.a || ''
}

function saveFaq() {
  if (newFaq.q.trim().length < 2) {
    toast.error('Pertanyaan FAQ minimal 2 karakter.')
    return
  }
  if (newFaq.a.trim().length < 2) {
    toast.error('Jawaban FAQ minimal 2 karakter.')
    return
  }
  const payload = { q: newFaq.q.trim(), a: newFaq.a.trim() }
  if (editingFaqIdx.value >= 0) {
    form.faq.splice(editingFaqIdx.value, 1, payload)
    toast.success('Item FAQ diperbarui.')
  } else {
    form.faq.push(payload)
    toast.success('Item FAQ ditambahkan.')
  }
  resetFaqForm()
}

async function removeFaq(idx) {
  const item = form.faq[idx]
  const ok = await confirmStore.open({
    title: 'Hapus FAQ?',
    message: `Pertanyaan "${item?.q || 'FAQ'}" akan dihapus.`,
    confirmText: 'Hapus FAQ',
    cancelText: 'Batal',
    variant: 'danger'
  })
  if (!ok) return
  form.faq.splice(idx, 1)
  if (editingFaqIdx.value === idx) resetFaqForm()
}

async function saveChanges() {
  if (!event.value) return
  if (form.title.trim().length < 3) {
    toast.error('Judul event minimal 3 karakter.')
    return
  }
  if (!form.start_at || !form.end_at) {
    toast.error('Waktu mulai dan selesai event wajib diisi.')
    return
  }
  if (new Date(form.end_at) < new Date(form.start_at)) {
    toast.error('Waktu selesai event tidak boleh lebih awal dari waktu mulai.')
    return
  }
  if (Number(form.capacity) < 1) {
    toast.error('Kapasitas peserta minimal 1.')
    return
  }
  if (form.contact_email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact_email.trim())) {
    toast.error('Format email kontak resmi tidak valid.')
    return
  }
  if (form.online_url?.trim() && !/^https?:\/\//i.test(form.online_url.trim())) {
    toast.error('URL meeting online harus diawali http:// atau https://.')
    return
  }
  if (form.poster_url?.trim() && !/^https?:\/\//i.test(form.poster_url.trim())) {
    toast.error('URL poster event harus diawali http:// atau https://.')
    return
  }
  if (form.banner_url?.trim() && !/^https?:\/\//i.test(form.banner_url.trim())) {
    toast.error('URL banner cover harus diawali http:// atau https://.')
    return
  }

  saving.value = true
  try {
    await store.updateEventProfile(event.value.id, {
      title: form.title.trim(),
      slug: form.slug?.trim() || undefined,
      category: form.category || undefined,
      description: form.description || '',
      terms: form.terms || '',
      contact_email: form.contact_email?.trim() || '',
      contact_phone: form.contact_phone?.trim() || '',
      poster_url: form.poster_url?.trim() || '',
      banner_url: form.banner_url?.trim() || '',
      gallery: (form.gallery || []).filter((u) => typeof u === 'string' && u.trim()),
      location_type: form.location_type || 'offline',
      location_name: form.location_name || '',
      address: form.address || '',
      online_url: form.online_url?.trim() || '',
      start_at: form.start_at,
      end_at: form.end_at,
      capacity: Math.max(1, Number(form.capacity) || 100),
      visibility: form.visibility || 'public',
      status: form.status || undefined,
      theme_color: form.theme_color || undefined,
      speakers: (form.speakers || []).map((s) => ({
        ...s,
        name: (s.name || '').trim() || resolveLineupMeta(form).defaultRole,
        type: s.type || resolveLineupMeta(form).defaultRole,
        role_title: s.role_title || '',
        topic: s.topic || '',
        avatar_url: s.avatar_url || ''
      })),
      schedules: (form.schedules || []).map((sc) => ({
        ...sc,
        title: (sc.title || '').trim() || 'Sesi Acara',
        description: sc.description || '',
        date: sc.date || '',
        start_time: sc.start_time || '09:00',
        end_time: sc.end_time || '10:00',
        location: sc.location || 'Main Stage',
        pic: sc.pic || '',
        track: sc.track || '',
        visibility: sc.visibility || 'public'
      })),
      faq: (form.faq || [])
        .filter((f) => f.q?.trim() && f.a?.trim())
        .map((f) => ({ q: f.q.trim(), a: f.a.trim() }))
    })
    toast.success('Perubahan profil & info acara berhasil disimpan!')
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan perubahan event.')
  } finally {
    saving.value = false
  }
}

async function handleTogglePublication() {
  if (!event.value) return
  const isPublished = event.value.publication_status === 'Published'
  const ok = await confirmStore.open({
    title: isPublished ? 'Tarik Publikasi Acara?' : 'Publikasikan Acara ke Marketplace?',
    message: isPublished
      ? `Acara "${event.value.title}" akan disembunyikan dari halaman publik TERRA.`
      : `Acara "${event.value.title}" akan tampil di marketplace publik TERRA.`,
    confirmText: isPublished ? 'Ya, Tarik Publikasi' : 'Ya, Publikasikan',
    cancelText: 'Batal',
    variant: isPublished ? 'danger' : 'primary'
  })
  if (!ok) return
  togglingPub.value = true
  try {
    if (isPublished) {
      await store.unpublishEvent(event.value.id)
      toast.success('Publikasi acara berhasil ditarik.')
    } else {
      await store.publishEvent(event.value.id)
      toast.success('Acara berhasil dipublikasikan!')
    }
  } catch (err) {
    toast.error(err?.message || 'Gagal mengubah status publikasi acara.')
  } finally {
    togglingPub.value = false
  }
}

async function handleDeleteEvent() {
  if (!event.value) return
  const ok = await confirmStore.open({
    title: 'Hapus Acara Ini?',
    message: `Acara "${event.value.title}" akan dihapus dari workspace Anda. Pastikan tidak ada transaksi aktif yang masih berlangsung.`,
    confirmText: 'Ya, Hapus Acara',
    cancelText: 'Batal',
    variant: 'danger'
  })
  if (!ok) return
  try {
    await store.deleteEvent(event.value.id)
    toast.success(`Acara "${event.value.title}" berhasil dihapus.`)
    router.push('/dashboard')
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus acara.')
  }
}
</script>

<template>
  <div v-if="event" class="space-y-6 min-h-[calc(100vh-6rem)]">
    <!-- Top Header -->
    <div class="space-y-4">
      <div class="space-y-1">
        <div class="flex flex-wrap items-center gap-2.5">
          <span class="text-[9px] font-bold uppercase tracking-wider text-slate-500">
            CORE EVENT
          </span>
          <span
            class="rounded-full border border-black px-3.5 py-0.5 text-[10px] font-bold text-black"
            :class="event.publication_status === 'Published' ? 'bg-[#72a5e4]' : 'bg-amber-100'"
          >
            {{ event.publication_status || 'Unpublished' }}
          </span>
          <span class="rounded-full border border-black bg-white px-3.5 py-0.5 text-[10px] font-bold text-black">
            {{ event.status || 'Draft' }}
          </span>
        </div>
        <h1 class="text-3xl font-bold tracking-tight text-black font-sans pt-1">
          Profil &amp; Info Acara
        </h1>
        <p class="text-xs text-slate-500">
          Kelola penuh profil acara, branding poster/banner, galeri, Guest Star &amp; Pemateri, rundown, FAQ, serta status publikasi.
        </p>
      </div>

      <div class="flex flex-wrap justify-between items-center gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <RouterLink
            to="/dashboard/events/create"
            class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-4 py-2 text-xs font-bold text-black hover:bg-[#5c93d9] transition-colors"
          >
            <Plus class="h-3.5 w-3.5" /> Buat Acara Baru
          </RouterLink>
          <button
            type="button"
            @click="handleTogglePublication"
            :disabled="togglingPub"
            class="inline-flex items-center gap-1.5 rounded-full border border-black bg-white px-4 py-2 text-xs font-bold text-black hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            <EyeOff v-if="event.publication_status === 'Published'" class="h-3.5 w-3.5" />
            <Globe v-else class="h-3.5 w-3.5" />
            <span>{{ event.publication_status === 'Published' ? 'Tarik Publikasi' : 'Publikasikan Acara' }}</span>
          </button>
          <button
            type="button"
            @click="handleDeleteEvent"
            class="inline-flex items-center gap-1.5 rounded-full border border-black bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 class="h-3.5 w-3.5" /> Hapus Acara
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            @click="loadEventIntoForm(event)"
            class="inline-flex items-center gap-1.5 rounded-full border border-black bg-white px-4 py-2 text-xs font-bold text-black hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw class="h-3.5 w-3.5" /> Reset Form
          </button>
          <RouterLink
            :to="`/events/${event.slug || event.id}`"
            class="rounded-full border border-black bg-[#fafaf9] px-5 py-2 text-xs font-bold text-black hover:bg-white transition-colors"
          >
            Preview Publik ↗
          </RouterLink>
          <button
            @click="saveChanges"
            :disabled="saving"
            class="rounded-full bg-black px-7 py-2 text-xs font-bold text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            {{ saving ? 'Menyimpan...' : 'Simpan Perubahan' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Section 0: Informasi Dasar, Jadwal, Lokasi, Kontak & Syarat -->
    <div class="rounded-xl border border-black bg-[#fafaf9] p-6 space-y-5">
      <div class="border-b border-black/15 pb-3 space-y-1">
        <h3 class="text-lg font-bold text-black font-sans">Informasi Dasar, Lokasi, Jadwal &amp; Kontak</h3>
        <p class="text-xs text-slate-500">Kelola judul, slug URL publik, deskripsi, waktu acara, lokasi, kapasitas, kontak resmi, dan syarat ketentuan.</p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div class="space-y-1">
          <label class="font-bold text-black">Judul Event *</label>
          <input v-model="form.title" type="text" class="w-full rounded-lg border border-black bg-white p-2.5 text-black" />
        </div>
        <div class="space-y-1">
          <label class="font-bold text-black">Slug URL Publik</label>
          <div class="flex gap-2">
            <input v-model="form.slug" type="text" class="w-full rounded-lg border border-black bg-white p-2.5 font-mono text-black" />
            <button
              type="button"
              @click="form.slug = slugify(form.title)"
              class="rounded-lg border border-black bg-white px-3 text-[11px] font-bold hover:bg-slate-100 shrink-0 cursor-pointer"
            >
              Auto
            </button>
          </div>
        </div>
        <div class="space-y-1">
          <label class="font-bold text-black">Kategori</label>
          <select v-model="form.category" class="w-full rounded-lg border border-black bg-white p-2.5 text-black">
            <option v-for="c in store.categories" :key="c.id" :value="c.name">{{ c.name }}</option>
            <option v-if="form.category && !store.categories.some((c) => c.name === form.category)" :value="form.category">{{ form.category }}</option>
          </select>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="space-y-1">
            <label class="font-bold text-black">Status Operasional</label>
            <select v-model="form.status" class="w-full rounded-lg border border-black bg-white p-2.5 text-black">
              <option value="Draft">Draft</option>
              <option value="Preparation">Preparation</option>
              <option value="Published">Published</option>
              <option value="Ongoing">Ongoing</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="font-bold text-black">Visibilitas</label>
            <select v-model="form.visibility" class="w-full rounded-lg border border-black bg-white p-2.5 text-black">
              <option value="public">Public Marketplace</option>
              <option value="private">Private Link</option>
            </select>
          </div>
        </div>
      </div>

      <div class="space-y-1 text-xs">
        <label class="font-bold text-black">Deskripsi Lengkap Event</label>
        <textarea v-model="form.description" rows="4" class="w-full rounded-lg border border-black bg-white p-3 text-black" />
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div class="space-y-1">
          <label class="font-bold text-black">Format Venue</label>
          <select v-model="form.location_type" class="w-full rounded-lg border border-black bg-white p-2.5 text-black">
            <option value="offline">Offline</option>
            <option value="online">Online</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </div>
        <div class="space-y-1">
          <label class="font-bold text-black">Nama Venue / Platform</label>
          <input v-model="form.location_name" type="text" placeholder="Contoh: Stadion Kridosono, Yogyakarta" class="w-full rounded-lg border border-black bg-white p-2.5 text-black" />
        </div>
        <div class="space-y-1">
          <label class="font-bold text-black">Kapasitas Peserta</label>
          <input v-model.number="form.capacity" type="number" min="1" class="w-full rounded-lg border border-black bg-white p-2.5 text-black" />
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div class="space-y-1">
          <label class="font-bold text-black">Alamat Lengkap (Cantumkan Kota)</label>
          <input v-model="form.address" type="text" placeholder="Jl. Yos Sudarso, Kota Yogyakarta, DIY" class="w-full rounded-lg border border-black bg-white p-2.5 text-black" />
        </div>
        <div class="space-y-1">
          <label class="font-bold text-black">Tautan Online / Meeting (Opsional)</label>
          <input v-model="form.online_url" type="text" placeholder="https://..." class="w-full rounded-lg border border-black bg-white p-2.5 text-black" />
        </div>
        <div class="space-y-1">
          <label class="font-bold text-black">Waktu Mulai *</label>
          <input v-model="form.start_at" type="datetime-local" class="w-full rounded-lg border border-black bg-white p-2.5 text-black" />
        </div>
        <div class="space-y-1">
          <label class="font-bold text-black">Waktu Selesai *</label>
          <input v-model="form.end_at" type="datetime-local" class="w-full rounded-lg border border-black bg-white p-2.5 text-black" />
        </div>
        <div class="space-y-1">
          <label class="font-bold text-black">Email Kontak Resmi Panitia</label>
          <input v-model="form.contact_email" type="email" placeholder="panitia@event.id" class="w-full rounded-lg border border-black bg-white p-2.5 text-black" />
        </div>
        <div class="space-y-1">
          <label class="font-bold text-black">Nomor WhatsApp / Narahubung</label>
          <input v-model="form.contact_phone" type="text" placeholder="0812xxxxxxxx" class="w-full rounded-lg border border-black bg-white p-2.5 text-black" />
        </div>
      </div>

      <div class="space-y-1 text-xs">
        <label class="font-bold text-black">Syarat &amp; Ketentuan Acara (Opsional)</label>
        <textarea v-model="form.terms" rows="3" placeholder="Contoh: Tiket yang sudah dibeli tidak dapat dikembalikan. Peserta wajib membawa identitas resmi." class="w-full rounded-lg border border-black bg-white p-3 text-black" />
      </div>
    </div>

    <!-- Section 1: Foto Profil (Poster) & Banner Cover -->
    <div class="rounded-xl border border-black bg-[#fafaf9] p-6 space-y-5">
      <div class="border-b border-black/15 pb-3 space-y-1">
        <h3 class="text-lg font-bold text-black font-sans">Foto Profil (Poster) &amp; Banner Cover</h3>
        <p class="text-xs text-slate-500">Foto ini tampil di kartu marketplace, halaman detail event, dan di sidebar workspace.</p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <div class="md:col-span-4 space-y-2.5">
          <label class="block text-xs font-bold text-black">Foto Profil / Poster Event</label>
          <div class="aspect-[4/5] w-full rounded-xl overflow-hidden bg-black relative">
            <img :src="form.poster_url" alt="Poster" class="w-full h-full object-cover" />
            <label class="absolute bottom-3 left-4 right-4 text-center rounded-full bg-black/80 py-2 text-xs font-bold text-white hover:bg-black cursor-pointer">
              <span>{{ uploadingField === 'poster_url' ? 'Mengunggah ke Supabase...' : '↑ Unggah Foto Profil' }}</span>
              <input type="file" accept="image/*" class="hidden" :disabled="Boolean(uploadingField)" @change="handleImageUpload($event, 'poster_url', 'posters')" />
            </label>
          </div>
          <input
            v-model="form.poster_url"
            type="text"
            placeholder="https://..."
            class="w-full rounded-lg border border-black bg-white p-2.5 text-[11px] text-slate-700 focus:outline-hidden"
          />
        </div>

        <div class="md:col-span-8 space-y-2.5">
          <label class="block text-xs font-bold text-black">Banner Cover Event (16:9)</label>
          <div class="aspect-[16/9] w-full rounded-xl overflow-hidden bg-black relative">
            <img :src="form.banner_url || form.poster_url" alt="Banner" class="w-full h-full object-cover" />
            <label class="absolute bottom-3 right-4 rounded-full bg-black/80 px-5 py-2 text-xs font-bold text-white hover:bg-black cursor-pointer">
              <span>{{ uploadingField === 'banner_url' ? 'Mengunggah ke Supabase...' : '↑ Ganti Banner Cover' }}</span>
              <input type="file" accept="image/*" class="hidden" :disabled="Boolean(uploadingField)" @change="handleImageUpload($event, 'banner_url', 'banners')" />
            </label>
          </div>
          <input
            v-model="form.banner_url"
            type="text"
            placeholder="https://..."
            class="w-full rounded-lg border border-black bg-white p-2.5 text-[11px] text-slate-700 focus:outline-hidden"
          />
        </div>
      </div>

      <!-- Galeri Foto Tambahan -->
      <div class="pt-4 border-t border-black/15 space-y-2.5">
        <label class="block text-xs font-bold text-black">Galeri Foto Tambahan ({{ form.gallery.length }})</label>
        <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <input
            v-model="newGalleryUrl"
            type="text"
            placeholder="Tempel URL gambar galeri atau unggah file..."
            class="flex-1 rounded-lg border border-black bg-white p-3 text-xs text-black placeholder:text-slate-400 focus:outline-hidden"
          />
          <label class="rounded-full border border-black bg-white px-5 py-3 text-xs font-bold text-black hover:bg-slate-100 shrink-0 text-center cursor-pointer">
            <span>{{ uploadingField === 'gallery' ? 'Mengunggah...' : '↑ Unggah File' }}</span>
            <input type="file" accept="image/*" class="hidden" :disabled="Boolean(uploadingField)" @change="handleGalleryUpload" />
          </label>
          <button
            @click="addGalleryItem"
            type="button"
            class="rounded-full border border-black bg-[#72a5e4] px-8 py-3 text-xs font-bold text-black hover:bg-[#5c93d9] shrink-0 cursor-pointer"
          >
            + Tambah
          </button>
        </div>

        <div v-if="form.gallery.length" class="flex flex-wrap gap-3 pt-2">
          <div
            v-for="(img, idx) in form.gallery"
            :key="idx"
            class="w-36 rounded-xl border border-black overflow-hidden bg-white shrink-0"
          >
            <div class="h-24 w-full bg-black relative">
              <img :src="img" alt="Gallery" class="h-full w-full object-cover" />
              <button
                type="button"
                @click="removeGalleryItem(idx)"
                title="Hapus Foto"
                class="absolute top-1.5 right-1.5 p-1 rounded-full bg-black text-white hover:bg-rose-600 cursor-pointer"
              >
                <Trash2 class="h-3 w-3" />
              </button>
            </div>
            <div class="grid grid-cols-2 divide-x divide-black/15 border-t border-black text-[10px] font-bold">
              <button type="button" @click="form.poster_url = img; toast.info('Dijadikan poster event.')" class="py-1.5 hover:bg-[#72a5e4] cursor-pointer">
                Poster
              </button>
              <button type="button" @click="form.banner_url = img; toast.info('Dijadikan banner cover.')" class="py-1.5 hover:bg-[#72a5e4] cursor-pointer">
                Banner
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Section 2: Guest Star & Pemateri (Full CRUD) -->
    <div class="rounded-xl border border-black bg-[#fafaf9] p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-black/15 pb-3">
        <div class="space-y-1">
          <h3 class="text-lg font-bold text-black font-sans">Guest Star &amp; Pemateri ({{ form.speakers.length }})</h3>
          <p class="text-xs text-slate-500">Daftar pembicara, keynote speaker, atau bintang tamu. Label otomatis mengikuti kategori acara ({{ resolveLineupMeta(form).defaultRole }}).</p>
        </div>
        <button
          v-if="editingSpeakerIdx >= 0"
          type="button"
          @click="resetSpeakerForm"
          class="inline-flex items-center gap-1 rounded-full border border-black bg-white px-3 py-1 text-[11px] font-bold cursor-pointer"
        >
          <X class="h-3 w-3" /> Batal Edit Lineup
        </button>
      </div>

      <div v-if="form.speakers.length" class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          v-for="(sp, idx) in form.speakers"
          :key="sp.id || idx"
          class="rounded-xl border bg-white p-4 space-y-2.5 relative"
          :class="editingSpeakerIdx === idx ? 'border-2 border-[#72a5e4] shadow-[3px_3px_0_#000]' : 'border-black'"
        >
          <div class="flex items-center gap-3 pr-12">
            <img :src="sp.avatar_url" :alt="sp.name" class="h-10 w-10 rounded-lg border border-black object-cover shrink-0" />
            <div class="min-w-0">
              <span class="text-[9px] font-bold uppercase text-slate-500 block truncate">{{ resolveLineupMeta(form, sp).displayBadge }}</span>
              <h4 class="text-xs font-bold text-black truncate">{{ sp.name }}</h4>
              <p class="text-[10px] text-slate-500 truncate">{{ sp.role_title }}</p>
            </div>
          </div>
          <p v-if="sp.topic" class="text-xs font-bold text-black pt-2 border-t border-black/10">{{ sp.topic }}</p>
          <div class="absolute top-2.5 right-2.5 flex items-center gap-1">
            <button
              type="button"
              @click="startEditSpeaker(idx)"
              title="Edit Lineup"
              class="rounded-md border border-black/20 p-1 text-slate-600 hover:bg-[#72a5e4] hover:text-black cursor-pointer"
            >
              <Pencil class="h-3 w-3" />
            </button>
            <button
              type="button"
              @click="removeSpeaker(idx)"
              title="Hapus Lineup"
              class="rounded-md border border-black/20 p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 class="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs pt-2 items-center">
        <select v-model="newSpeaker.type" class="rounded-lg border border-black p-2.5 bg-white font-semibold">
          <option value="Auto">Otomatis ({{ resolveLineupMeta(form).defaultRole }})</option>
          <option value="Guest Star">Guest Star</option>
          <option value="Pemateri">Pemateri</option>
          <option value="Keynote Speaker">Keynote Speaker</option>
          <option value="Moderator">Moderator</option>
          <option value="Penampil">Penampil</option>
        </select>
        <input v-model="newSpeaker.name" :placeholder="`Nama ${resolveLineupMeta(form).defaultRole}...`" class="rounded-lg border border-black p-2.5 bg-white" />
        <input v-model="newSpeaker.role_title" placeholder="Jabatan / Band / Instansi..." class="rounded-lg border border-black p-2.5 bg-white" />
        <input v-model="newSpeaker.topic" placeholder="Topik / Sesi..." class="rounded-lg border border-black p-2.5 bg-white" />
        <label class="rounded-lg border border-black p-2.5 bg-white text-center font-semibold cursor-pointer hover:bg-slate-50 truncate">
          <span>{{ uploadingField === 'speaker_avatar' ? 'Mengunggah...' : newSpeaker.avatar_url ? '✓ Foto Siap' : '↑ Foto' }}</span>
          <input type="file" accept="image/*" class="hidden" :disabled="Boolean(uploadingField)" @change="handleSpeakerAvatarUpload" />
        </label>
        <button @click="saveSpeaker" type="button" class="rounded-full bg-black text-white font-bold py-2.5 cursor-pointer hover:bg-slate-800">
          {{ editingSpeakerIdx >= 0 ? 'Simpan Lineup' : `+ Tambah ${resolveLineupMeta(form).defaultRole}` }}
        </button>
      </div>
    </div>

    <!-- Section 3: Rundown Acara (Full CRUD) -->
    <div class="rounded-xl border border-black bg-[#fafaf9] p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-black/15 pb-3">
        <div class="space-y-1">
          <h3 class="text-lg font-bold text-black font-sans">Rundown Acara ({{ form.schedules.length }})</h3>
          <p class="text-xs text-slate-500">Susunan jadwal sesi acara yang tampil di halaman detail event publik.</p>
        </div>
        <button
          v-if="editingScheduleIdx >= 0"
          type="button"
          @click="resetScheduleForm"
          class="inline-flex items-center gap-1 rounded-full border border-black bg-white px-3 py-1 text-[11px] font-bold cursor-pointer"
        >
          <X class="h-3 w-3" /> Batal Edit Sesi
        </button>
      </div>

      <div v-if="form.schedules.length" class="space-y-2.5">
        <div
          v-for="(sc, idx) in form.schedules"
          :key="sc.id || idx"
          class="rounded-xl border bg-white p-4 flex items-center justify-between gap-3 text-xs"
          :class="editingScheduleIdx === idx ? 'border-2 border-[#72a5e4] shadow-[3px_3px_0_#000]' : 'border-black'"
        >
          <div class="flex flex-wrap items-center gap-3">
            <span v-if="sc.date" class="rounded-full border border-black bg-white px-2.5 py-0.5 text-[10px] font-mono font-bold text-black">
              {{ sc.date }}
            </span>
            <span class="rounded-full border border-black bg-[#72a5e4] px-3.5 py-1 font-bold text-black font-mono">
              {{ sc.start_time }} – {{ sc.end_time }}
            </span>
            <span v-if="sc.track" class="rounded-full border border-black bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-black">
              {{ sc.track }}
            </span>
            <div>
              <p class="font-bold text-black">{{ sc.title }}</p>
              <p class="text-slate-500 text-[11px]">{{ sc.location }} • PIC: {{ sc.pic || '-' }} • {{ sc.visibility || 'public' }}</p>
              <p v-if="sc.description" class="text-slate-600 text-[11px] mt-0.5">{{ sc.description }}</p>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              @click="startEditSchedule(idx)"
              title="Edit Sesi"
              class="rounded-lg border border-black/20 p-1.5 text-slate-600 hover:bg-[#72a5e4] hover:text-black cursor-pointer"
            >
              <Pencil class="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              @click="removeSchedule(idx)"
              title="Hapus Sesi"
              class="rounded-lg border border-black/20 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-6 gap-2.5 text-xs pt-2">
        <input v-model="newSchedule.date" type="date" class="rounded-lg border border-black p-2.5 bg-white" />
        <input v-model="newSchedule.title" placeholder="Nama Sesi..." class="sm:col-span-2 rounded-lg border border-black p-2.5 bg-white" />
        <input v-model="newSchedule.track" placeholder="Zona / Track (opsional)" class="rounded-lg border border-black p-2.5 bg-white" />
        <input v-model="newSchedule.start_time" placeholder="09:00" class="rounded-lg border border-black p-2.5 bg-white" />
        <input v-model="newSchedule.end_time" placeholder="10:30" class="rounded-lg border border-black p-2.5 bg-white" />
        <input v-model="newSchedule.location" placeholder="Lokasi Zona..." class="sm:col-span-2 rounded-lg border border-black p-2.5 bg-white" />
        <input v-model="newSchedule.pic" placeholder="Pengisi / PIC..." class="rounded-lg border border-black p-2.5 bg-white" />
        <select v-model="newSchedule.visibility" class="rounded-lg border border-black p-2.5 bg-white">
          <option value="public">Publik</option>
          <option value="internal">Internal</option>
        </select>
        <input v-model="newSchedule.description" placeholder="Deskripsi sesi..." class="sm:col-span-2 rounded-lg border border-black p-2.5 bg-white" />
        <button @click="saveSchedule" type="button" class="sm:col-span-6 rounded-full bg-black text-white font-bold py-2.5 cursor-pointer hover:bg-slate-800">
          {{ editingScheduleIdx >= 0 ? 'Simpan Perubahan Sesi' : '+ Tambah Sesi Rundown' }}
        </button>
      </div>
    </div>

    <!-- Section 4: FAQ Acara (Full CRUD) -->
    <div class="rounded-xl border border-black bg-[#fafaf9] p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-black/15 pb-3">
        <div class="space-y-1">
          <h3 class="text-lg font-bold text-black font-sans">FAQ &amp; Pertanyaan Umum ({{ form.faq.length }})</h3>
          <p class="text-xs text-slate-500">Daftar pertanyaan dan jawaban yang sering diajukan calon peserta acara.</p>
        </div>
        <button
          v-if="editingFaqIdx >= 0"
          type="button"
          @click="resetFaqForm"
          class="inline-flex items-center gap-1 rounded-full border border-black bg-white px-3 py-1 text-[11px] font-bold cursor-pointer"
        >
          <X class="h-3 w-3" /> Batal Edit FAQ
        </button>
      </div>

      <div v-if="form.faq.length" class="space-y-2.5">
        <div
          v-for="(item, idx) in form.faq"
          :key="idx"
          class="rounded-xl border bg-white p-4 flex items-start justify-between gap-3 text-xs"
          :class="editingFaqIdx === idx ? 'border-2 border-[#72a5e4] shadow-[3px_3px_0_#000]' : 'border-black'"
        >
          <div class="space-y-1">
            <p class="font-bold text-black">{{ item.q }}</p>
            <p class="text-slate-600 leading-relaxed">{{ item.a }}</p>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              @click="startEditFaq(idx)"
              title="Edit FAQ"
              class="rounded-lg border border-black/20 p-1.5 text-slate-600 hover:bg-[#72a5e4] hover:text-black cursor-pointer"
            >
              <Pencil class="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              @click="removeFaq(idx)"
              title="Hapus FAQ"
              class="rounded-lg border border-black/20 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
        <input v-model="newFaq.q" placeholder="Pertanyaan (mis: Apakah tiket bisa di-refund?)" class="rounded-lg border border-black p-2.5 bg-white" />
        <input v-model="newFaq.a" placeholder="Jawaban singkat dan jelas..." class="rounded-lg border border-black p-2.5 bg-white" />
        <button @click="saveFaq" type="button" class="sm:col-span-2 rounded-full bg-black text-white font-bold py-2.5 cursor-pointer hover:bg-slate-800">
          {{ editingFaqIdx >= 0 ? 'Simpan Perubahan FAQ' : '+ Tambah Item FAQ' }}
        </button>
      </div>
    </div>
  </div>
</template>
