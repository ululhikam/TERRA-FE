<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { formatRupiah as formatCurrency } from '@/utils/formatters'
import {
  normalizeCheckoutFormConfig,
  createCustomFieldKey,
  CHECKOUT_FORM_PRESETS
} from '@/utils/checkoutForm'
import { Power, X, Pencil, Trash2, ExternalLink, Globe, Plus, ClipboardList, Check } from 'lucide-vue-next'

const route = useRoute()
const store = useEventWorkspaceStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

const event = computed(() => store.events.find((e) => e.id === route.params.eventId) || store.activeEvent)

const name = ref('')
const price = ref(0)
const quantity = ref(100)
const description = ref('')
const status = ref('On Sale')
const editingTicketId = ref(null)
const showForm = ref(false)
const saving = ref(false)
const publishing = ref(false)

async function publishCurrentEvent() {
  if (!event.value || publishing.value) return
  publishing.value = true
  try {
    await store.publishEvent(event.value.id)
    toast.success(`Event "${event.value.title}" & tiket langsung dipublikasikan ke Marketplace.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal mempublikasikan event ke Marketplace.')
  } finally {
    publishing.value = false
  }
}

function openCreateTicket() {
  editingTicketId.value = null
  name.value = ''
  price.value = 0
  quantity.value = 100
  description.value = ''
  status.value = 'On Sale'
  showForm.value = true
}

function openEditTicket(tkt) {
  editingTicketId.value = tkt.id
  name.value = tkt.name || ''
  price.value = Number(tkt.price || 0)
  quantity.value = Number(tkt.quantity || 1)
  description.value = tkt.description || ''
  status.value = tkt.status || 'On Sale'
  showForm.value = true
}

async function saveTicketType() {
  if (!event.value) return
  if (!name.value.trim()) {
    toast.error('Nama jenis tiket wajib diisi.')
    return
  }
  const numPrice = Number(price.value || 0)
  const numQty = Number(quantity.value || 0)
  if (Number.isNaN(numPrice) || numPrice < 0) {
    toast.error('Harga tiket tidak boleh bernilai negatif.')
    return
  }
  if (numPrice > 0 && numPrice < 1000) {
    toast.error('Harga tiket berbayar minimal Rp 1.000 (atau isi 0 untuk tiket gratis).')
    return
  }
  if (Number.isNaN(numQty) || numQty < 1) {
    toast.error('Kuota tiket minimal 1.')
    return
  }
  saving.value = true
  try {
    const payload = {
      name: name.value.trim(),
      description: description.value || 'Tiket masuk resmi event.',
      price: Number(price.value || 0),
      quantity: Number(quantity.value || 1),
      status: status.value
    }
    if (editingTicketId.value) {
      await store.updateTicketType(editingTicketId.value, payload)
      toast.success(`Tiket "${payload.name}" diperbarui.`)
    } else {
      await store.addTicketType(event.value.id, payload)
      toast.success('Jenis tiket baru berhasil ditambahkan.')
    }
    showForm.value = false
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan jenis tiket.')
  } finally {
    saving.value = false
  }
}

async function removeTicket(tkt) {
  const ok = await confirmStore.open({
    title: 'Hapus Jenis Tiket',
    message: `Hapus jenis tiket "${tkt.name}"? Tiket yang sudah dibeli tidak akan terhapus, tetapi jenis tiket ini tidak lagi dijual.`,
    confirmText: 'Ya, Hapus',
    variant: 'danger'
  })
  if (!ok) return
  try {
    await store.deleteTicketType(tkt.id)
    toast.success(`Jenis tiket "${tkt.name}" dihapus.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus jenis tiket.')
  }
}

async function toggleTicketStatus(tkt) {
  try {
    await store.toggleTicketTypeStatus(tkt)
    toast.info(`Status tiket ${tkt.name} diubah menjadi ${tkt.status}.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal mengubah status tiket.')
  }
}

function getRevenue(tkt) {
  const sold = Number(tkt.sold_quantity) || 0
  const cost = Number(tkt.price) || 0
  if (cost === 0) return 'Gratis'
  return formatCurrency(sold * cost)
}

// ---------------- CHECKOUT FORM CONFIGURATOR ----------------
const checkoutForm = ref(normalizeCheckoutFormConfig(null))
const savingCheckoutForm = ref(false)
const newFieldLabel = ref('')
const newFieldType = ref('text')
const newFieldRequired = ref(false)
const newFieldPlaceholder = ref('')
const newFieldOptionsText = ref('')

watch(
  () => [event.value?.id, event.value?.checkout_form_config],
  ([, cfg]) => {
    checkoutForm.value = normalizeCheckoutFormConfig(cfg)
  },
  { immediate: true, deep: true }
)

function applyCheckoutPreset(presetKey) {
  const preset = CHECKOUT_FORM_PRESETS[presetKey]
  if (!preset) return
  checkoutForm.value = {
    ...checkoutForm.value,
    institution_mode: preset.config.institution_mode,
    institution_label: preset.config.institution_label,
    member_id_mode: preset.config.member_id_mode,
    member_id_label: preset.config.member_id_label
  }
  toast.info(`${preset.label} diterapkan. Klik "Simpan Form Checkout" untuk menyimpan.`)
}

function addCustomField() {
  const label = newFieldLabel.value.trim()
  if (!label) {
    toast.error('Nama/label field tambahan wajib diisi.')
    return
  }
  if (checkoutForm.value.custom_fields.length >= 15) {
    toast.error('Maksimal 15 field tambahan per event.')
    return
  }
  const options =
    newFieldType.value === 'select'
      ? newFieldOptionsText.value
          .split(/[,\n]/)
          .map((o) => o.trim())
          .filter(Boolean)
      : []
  if (newFieldType.value === 'select' && options.length < 2) {
    toast.error('Field dropdown minimal memiliki 2 pilihan (pisahkan dengan koma atau baris baru).')
    return
  }
  const existingKeys = checkoutForm.value.custom_fields.map((f) => f.key)
  const key = createCustomFieldKey(label, existingKeys)
  checkoutForm.value.custom_fields.push({
    id: key,
    key,
    label,
    type: newFieldType.value,
    required: Boolean(newFieldRequired.value),
    placeholder: newFieldPlaceholder.value.trim(),
    options
  })
  newFieldLabel.value = ''
  newFieldType.value = 'text'
  newFieldRequired.value = false
  newFieldPlaceholder.value = ''
  newFieldOptionsText.value = ''
}

function removeCustomField(index) {
  checkoutForm.value.custom_fields.splice(index, 1)
}

async function saveCheckoutFormConfig() {
  if (!event.value || savingCheckoutForm.value) return
  savingCheckoutForm.value = true
  try {
    const payload = normalizeCheckoutFormConfig(checkoutForm.value)
    await store.updateEventCheckoutForm(event.value.id, payload)
    toast.success('Pengaturan form checkout peserta berhasil disimpan.')
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan pengaturan form checkout.')
  } finally {
    savingCheckoutForm.value = false
  }
}
</script>

<template>
  <div v-if="event" class="space-y-6 min-h-[calc(100vh-6rem)]">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="space-y-1">
        <div class="flex items-center gap-2">
          <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            INVENTORY &amp; PRICING
          </span>
          <span class="rounded-full border border-black bg-[#72a5e4] px-3 py-0.5 text-xs font-bold text-black">
            {{ event.ticket_types.length }} Tipe Tiket
          </span>
        </div>
        <h1 class="text-3xl font-bold tracking-tight text-black font-editorial">
          Ticketing Management
        </h1>
        <p class="text-xs text-slate-600">
          Konfigurasi kuota tiket gratis maupun berbayar. Penjualan tiket berbayar otomatis tercatat di modul Finance.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <RouterLink
          v-if="event.publication_status === 'Published'"
          :to="`/events/${event.slug || event.id}`"
          target="_blank"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-white px-4 py-2.5 text-xs font-bold text-black hover:bg-slate-100 transition-colors"
        >
          <ExternalLink class="h-3.5 w-3.5" />
          <span>Lihat di Marketplace</span>
        </RouterLink>
        <button
          v-else-if="event.publication_status !== 'Suspended'"
          type="button"
          :disabled="publishing"
          @click="publishCurrentEvent"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-5 py-2.5 text-xs font-bold text-black hover:bg-[#5c93d9] transition-colors cursor-pointer disabled:opacity-50"
        >
          <Globe class="h-3.5 w-3.5" />
          <span>{{ publishing ? 'Mempublikasikan...' : 'Publish Event & Tiket' }}</span>
        </button>
        <button
          @click="openCreateTicket"
          class="rounded-full bg-black px-6 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
        >
          + Buat Jenis Tiket
        </button>
      </div>
    </div>

    <!-- Ticket Cards Grid -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div
        v-for="tkt in event.ticket_types"
        :key="tkt.id"
        class="rounded-2xl border border-black bg-white p-5 sm:p-6 space-y-5 transition-all overflow-hidden min-w-0"
      >
        <!-- Top Title & Badge -->
        <div class="space-y-1 min-w-0">
          <div class="flex items-start justify-between gap-2">
            <h3 class="text-lg font-bold text-black min-w-0 break-words">{{ tkt.name }}</h3>
            <span
              class="rounded-full border border-black px-3 py-0.5 text-[10px] font-bold uppercase shrink-0"
              :class="Number(tkt.price) > 0 ? 'bg-[#72a5e4] text-black' : 'bg-white text-black'"
            >
              {{ Number(tkt.price) > 0 ? 'PAID' : 'FREE' }}
            </span>
          </div>
          <p class="text-xs text-slate-500 line-clamp-2 break-words">{{ tkt.description }}</p>
        </div>

        <!-- Quota Progress -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-xs font-semibold">
            <span class="text-slate-800">
              Kuota Terjual: {{ tkt.sold_quantity }} / {{ tkt.quantity }}
            </span>
            <span class="text-slate-500 font-mono">
              {{ tkt.quantity ? Math.round((tkt.sold_quantity / tkt.quantity) * 100) : 0 }}%
            </span>
          </div>
          <div class="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              class="h-full bg-[#72a5e4] transition-all"
              :style="{ width: `${tkt.quantity ? Math.min(100, Math.round((tkt.sold_quantity / tkt.quantity) * 100)) : 0}%` }"
            />
          </div>
        </div>

        <!-- Financial Breakdown -->
        <div class="grid grid-cols-2 gap-3 sm:gap-4 pt-2 border-t border-black/10">
          <div class="min-w-0">
            <span class="text-[10px] uppercase font-bold text-slate-400 block">HARGA SATUAN</span>
            <span class="text-sm sm:text-base font-bold font-mono text-black break-words block">
              {{ Number(tkt.price) > 0 ? formatCurrency(tkt.price) : 'Gratis' }}
            </span>
          </div>
          <div class="min-w-0">
            <span class="text-[10px] uppercase font-bold text-slate-400 block">AKUMULASI REVENUE</span>
            <span class="text-sm sm:text-base font-bold font-mono text-black break-words block">
              {{ getRevenue(tkt) }}
            </span>
          </div>
        </div>

        <!-- Status & Actions -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/10">
          <span
            class="rounded-full border border-black px-3 py-1 text-xs font-semibold flex items-center gap-1.5"
            :class="tkt.status === 'On Sale' ? 'bg-[#72a5e4] text-black font-bold' : 'bg-slate-100 text-slate-600'"
          >
            <span class="h-2 w-2 rounded-full" :class="tkt.status === 'On Sale' ? 'bg-black' : 'bg-slate-400'" />
            <span>{{ tkt.status }}</span>
          </span>

          <div class="flex items-center gap-1.5">
            <button
              @click="openEditTicket(tkt)"
              class="p-2 rounded-full border border-black text-black hover:bg-slate-100 transition-colors"
              title="Edit Jenis Tiket"
            >
              <Pencil class="h-4 w-4" />
            </button>
            <button
              @click="toggleTicketStatus(tkt)"
              class="p-2 rounded-full border border-black text-black hover:bg-slate-100 transition-colors"
              title="Ubah Status On Sale / Nonaktif"
            >
              <Power class="h-4 w-4" />
            </button>
            <button
              @click="removeTicket(tkt)"
              class="p-2 rounded-full border border-black text-red-600 hover:bg-red-50 transition-colors"
              title="Hapus Jenis Tiket"
            >
              <Trash2 class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Pengaturan Form Checkout Peserta (EO Configurator) -->
    <section class="rounded-2xl border-2 border-black bg-white p-5 sm:p-6 space-y-5 shadow-[4px_4px_0_#000]">
      <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-black/15 pb-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <ClipboardList class="h-4 w-4 text-black" />
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              FORM CHECKOUT PESERTA
            </span>
          </div>
          <h2 class="text-xl font-bold text-black font-editorial">
            Pengaturan Identitas &amp; Field Tambahan
          </h2>
          <p class="text-xs text-slate-600 max-w-2xl">
            Sesuaikan data yang wajib diisi peserta saat membeli tiket (misalnya wajib NIM &amp; Asal Institusi untuk Workshop/Seminar, atau tetap opsional untuk Konser). Nama Lengkap, Email, dan No. WhatsApp selalu wajib &amp; unik per tiket.
          </p>
        </div>

        <button
          type="button"
          :disabled="savingCheckoutForm"
          @click="saveCheckoutFormConfig"
          class="inline-flex items-center justify-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-5 py-2.5 text-xs font-bold text-black hover:bg-[#5c93d9] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Check class="h-3.5 w-3.5" />
          <span>{{ savingCheckoutForm ? 'Menyimpan...' : 'Simpan Form Checkout' }}</span>
        </button>
      </div>

      <!-- Quick Presets -->
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <span class="font-bold text-slate-600 mr-1">Preset Cepat:</span>
        <button
          type="button"
          @click="applyCheckoutPreset('workshop_seminar')"
          class="rounded-full border border-black bg-[#fafaf9] px-3.5 py-1.5 font-semibold text-black hover:bg-[#72a5e4] transition-colors cursor-pointer"
        >
          Workshop &amp; Seminar (NIM &amp; Institusi Wajib)
        </button>
        <button
          type="button"
          @click="applyCheckoutPreset('concert')"
          class="rounded-full border border-black bg-[#fafaf9] px-3.5 py-1.5 font-semibold text-black hover:bg-[#72a5e4] transition-colors cursor-pointer"
        >
          Konser &amp; Hiburan (NIM &amp; Institusi Opsional)
        </button>
      </div>

      <!-- Built-in Configurable Fields -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div class="rounded-xl border border-black bg-[#fafaf9] p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-black">Asal Institusi / Fakultas</span>
            <span
              class="rounded-full border border-black px-2.5 py-0.5 text-[10px] font-bold uppercase"
              :class="
                checkoutForm.institution_mode === 'required'
                  ? 'bg-black text-white'
                  : checkoutForm.institution_mode === 'hidden'
                    ? 'bg-slate-200 text-slate-600'
                    : 'bg-white text-black'
              "
            >
              {{
                checkoutForm.institution_mode === 'required'
                  ? 'Wajib'
                  : checkoutForm.institution_mode === 'hidden'
                    ? 'Disembunyikan'
                    : 'Opsional'
              }}
            </span>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-for="opt in [
                { key: 'required', label: 'Wajib' },
                { key: 'optional', label: 'Opsional' },
                { key: 'hidden', label: 'Sembunyikan' }
              ]"
              :key="`inst-${opt.key}`"
              type="button"
              @click="checkoutForm.institution_mode = opt.key"
              class="rounded-lg border border-black py-1.5 font-bold transition-colors cursor-pointer"
              :class="
                checkoutForm.institution_mode === opt.key
                  ? 'bg-[#72a5e4] text-black'
                  : 'bg-white text-slate-600 hover:bg-slate-100'
              "
            >
              {{ opt.label }}
            </button>
          </div>
          <div class="space-y-1">
            <label class="text-[11px] font-semibold text-slate-600 block">Label di Form Checkout</label>
            <input
              v-model="checkoutForm.institution_label"
              type="text"
              placeholder="Asal Institusi / Fakultas"
              class="w-full rounded-lg border border-black bg-white px-3 py-2 text-xs text-black focus:outline-hidden"
            />
          </div>
        </div>

        <div class="rounded-xl border border-black bg-[#fafaf9] p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-black">NIM / ID Anggota</span>
            <span
              class="rounded-full border border-black px-2.5 py-0.5 text-[10px] font-bold uppercase"
              :class="
                checkoutForm.member_id_mode === 'required'
                  ? 'bg-black text-white'
                  : checkoutForm.member_id_mode === 'hidden'
                    ? 'bg-slate-200 text-slate-600'
                    : 'bg-white text-black'
              "
            >
              {{
                checkoutForm.member_id_mode === 'required'
                  ? 'Wajib'
                  : checkoutForm.member_id_mode === 'hidden'
                    ? 'Disembunyikan'
                    : 'Opsional'
              }}
            </span>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-for="opt in [
                { key: 'required', label: 'Wajib' },
                { key: 'optional', label: 'Opsional' },
                { key: 'hidden', label: 'Sembunyikan' }
              ]"
              :key="`nim-${opt.key}`"
              type="button"
              @click="checkoutForm.member_id_mode = opt.key"
              class="rounded-lg border border-black py-1.5 font-bold transition-colors cursor-pointer"
              :class="
                checkoutForm.member_id_mode === opt.key
                  ? 'bg-[#72a5e4] text-black'
                  : 'bg-white text-slate-600 hover:bg-slate-100'
              "
            >
              {{ opt.label }}
            </button>
          </div>
          <div class="space-y-1">
            <label class="text-[11px] font-semibold text-slate-600 block">Label di Form Checkout</label>
            <input
              v-model="checkoutForm.member_id_label"
              type="text"
              placeholder="NIM / ID Anggota"
              class="w-full rounded-lg border border-black bg-white px-3 py-2 text-xs text-black focus:outline-hidden"
            />
          </div>
        </div>
      </div>

      <!-- Custom Fields Builder -->
      <div class="space-y-3 pt-2 border-t border-black/15 text-xs">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-black">Field Tambahan Custom ({{ checkoutForm.custom_fields.length }}/15)</h3>
          <span class="text-[11px] text-slate-500">Contoh: Program Studi, Ukuran Kaos, Username Instagram</span>
        </div>

        <div v-if="checkoutForm.custom_fields.length" class="space-y-2">
          <div
            v-for="(field, idx) in checkoutForm.custom_fields"
            :key="field.id"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black bg-[#fafaf9] px-3.5 py-2.5"
          >
            <div class="space-y-0.5 min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-bold text-black">{{ field.label }}</span>
                <span class="rounded-full border border-black/30 bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                  {{
                    field.type === 'text'
                      ? 'Teks'
                      : field.type === 'select'
                        ? 'Dropdown'
                        : field.type === 'number'
                          ? 'Angka'
                          : 'Checkbox'
                  }}
                </span>
                <span
                  class="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  :class="field.required ? 'bg-black text-white' : 'bg-slate-200 text-slate-700'"
                >
                  {{ field.required ? 'Wajib' : 'Opsional' }}
                </span>
              </div>
              <p v-if="field.type === 'select' && field.options?.length" class="text-[11px] text-slate-600">
                Pilihan: {{ field.options.join(', ') }}
              </p>
              <p v-else-if="field.placeholder" class="text-[11px] text-slate-500">
                Placeholder: {{ field.placeholder }}
              </p>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <button
                type="button"
                @click="field.required = !field.required"
                class="rounded-full border border-black bg-white px-2.5 py-1 text-[10px] font-bold text-black hover:bg-[#72a5e4] cursor-pointer"
              >
                {{ field.required ? 'Jadikan Opsional' : 'Jadikan Wajib' }}
              </button>
              <button
                type="button"
                @click="removeCustomField(idx)"
                class="p-1.5 rounded-full border border-black text-red-600 hover:bg-red-50 cursor-pointer"
                title="Hapus Field"
              >
                <Trash2 class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <!-- Add New Custom Field Form -->
        <div class="rounded-xl border border-dashed border-black/50 bg-[#fafaf9] p-4 space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="space-y-1">
              <label class="font-bold text-black block">Nama Field</label>
              <input
                v-model="newFieldLabel"
                type="text"
                placeholder="Contoh: Program Studi"
                class="w-full rounded-lg border border-black bg-white px-3 py-2 text-xs text-black focus:outline-hidden"
              />
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black block">Tipe Input</label>
              <select
                v-model="newFieldType"
                class="w-full rounded-lg border border-black bg-white px-3 py-2 text-xs text-black focus:outline-hidden"
              >
                <option value="text">Teks Singkat</option>
                <option value="select">Dropdown Pilihan</option>
                <option value="number">Angka</option>
                <option value="checkbox">Checkbox / Persetujuan</option>
              </select>
            </div>
            <div class="space-y-1">
              <label class="font-bold text-black block">Status</label>
              <label class="flex items-center gap-2 rounded-lg border border-black bg-white px-3 py-2 cursor-pointer">
                <input v-model="newFieldRequired" type="checkbox" class="accent-black" />
                <span class="font-semibold text-black">Wajib diisi peserta</span>
              </label>
            </div>
          </div>

          <div v-if="newFieldType === 'select'" class="space-y-1">
            <label class="font-bold text-black block">Pilihan Dropdown (pisahkan dengan koma)</label>
            <input
              v-model="newFieldOptionsText"
              type="text"
              placeholder="Contoh: S, M, L, XL, XXL"
              class="w-full rounded-lg border border-black bg-white px-3 py-2 text-xs text-black focus:outline-hidden"
            />
          </div>
          <div v-else-if="newFieldType !== 'checkbox'" class="space-y-1">
            <label class="font-bold text-black block">Placeholder (Opsional)</label>
            <input
              v-model="newFieldPlaceholder"
              type="text"
              placeholder="Contoh: Masukkan nama prodi Anda"
              class="w-full rounded-lg border border-black bg-white px-3 py-2 text-xs text-black focus:outline-hidden"
            />
          </div>

          <div class="flex justify-end">
            <button
              type="button"
              @click="addCustomField"
              class="inline-flex items-center gap-1.5 rounded-full border border-black bg-black px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Plus class="h-3.5 w-3.5" />
              <span>Tambah Field</span>
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- Modal Buat / Edit Tiket -->
    <div
      v-if="showForm"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-2xs"
    >
      <div class="w-full max-w-md rounded-3xl border-2 border-black bg-white p-6 sm:p-8 space-y-6">
        <div class="flex items-center justify-between border-b border-black/20 pb-3">
          <h3 class="text-xl font-bold text-black font-editorial">
            {{ editingTicketId ? 'Edit Jenis Tiket' : 'Buat Jenis Tiket Baru' }}
          </h3>
          <button @click="showForm = false" class="p-1 rounded-full border border-black hover:bg-slate-100">
            <X class="h-4 w-4" />
          </button>
        </div>

        <form @submit.prevent="saveTicketType" class="space-y-4 text-xs">
          <div class="flex items-center justify-between gap-2 rounded-xl border border-black bg-[#fafaf9] p-2.5">
            <span class="font-bold text-black">Tipe Harga</span>
            <div class="inline-flex rounded-full border border-black bg-white p-0.5 text-[11px] font-bold">
              <button
                type="button"
                @click="price = Number(price) > 0 ? price : 50000"
                class="rounded-full px-3 py-1 cursor-pointer"
                :class="Number(price) > 0 ? 'bg-[#72a5e4] text-black border border-black' : 'text-slate-600'"
              >
                Berbayar (Midtrans)
              </button>
              <button
                type="button"
                @click="price = 0"
                class="rounded-full px-3 py-1 cursor-pointer"
                :class="Number(price) === 0 ? 'bg-black text-white' : 'text-slate-600'"
              >
                Gratis
              </button>
            </div>
          </div>

          <div class="space-y-1">
            <label class="font-bold text-black">Nama Tiket</label>
            <input
              v-model="name"
              type="text"
              required
              placeholder="Contoh: Early Bird Pass"
              class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
            />
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div class="space-y-1">
              <label class="font-bold text-black">Harga (Rp)</label>
              <input
                v-model="price"
                type="number"
                min="0"
                step="1000"
                required
                class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
              />
              <span class="text-[10px] text-slate-500">Isi 0 untuk tiket Gratis</span>
            </div>

            <div class="space-y-1">
              <label class="font-bold text-black">Kuota Maksimal</label>
              <input
                v-model="quantity"
                type="number"
                min="1"
                required
                class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden"
              />
            </div>
          </div>

          <div v-if="editingTicketId" class="space-y-1">
            <label class="font-bold text-black">Status Penjualan</label>
            <select
              v-model="status"
              class="w-full rounded-xl border border-black p-2.5 text-black bg-white focus:outline-hidden"
            >
              <option value="On Sale">On Sale</option>
              <option value="Draft">Draft</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Sold Out">Sold Out</option>
              <option value="Sales Ended">Sales Ended</option>
              <option value="Disabled">Disabled</option>
            </select>
          </div>

          <div class="space-y-1">
            <label class="font-bold text-black">Deskripsi &amp; Fasilitas Tiket</label>
            <textarea
              v-model="description"
              rows="3"
              placeholder="Jelajahi sesi seminar, snack, merchandise..."
              class="w-full rounded-xl border border-black p-2.5 text-black focus:outline-hidden resize-none"
            />
          </div>

          <div class="pt-4 flex justify-end gap-3 border-t border-black/20">
            <button
              type="button"
              @click="showForm = false"
              class="rounded-full border border-black bg-white px-5 py-2 font-semibold text-black hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              :disabled="saving"
              class="rounded-full bg-black px-6 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {{ saving ? 'Menyimpan...' : editingTicketId ? 'Simpan Perubahan' : 'Simpan Tiket' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
