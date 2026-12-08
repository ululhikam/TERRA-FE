<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import api from '@/services/api'
import { formatRupiah as formatCurrency, formatDateTime } from '@/utils/formatters'
import { Plus, Pencil, Trash2, Search, CheckCircle2, XCircle, RotateCcw, FileText, X } from 'lucide-vue-next'

const store = useEventWorkspaceStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

const activeTab = ref('reports')
const reportSearch = ref('')
const reportStatusFilter = ref('all')

const orderSearch = ref('')
const orderStatusFilter = ref('all')

// Report Create/Edit Modal
const showReportModal = ref(false)
const editingReportId = ref('')
const savingReport = ref(false)
const reportForm = reactive({
  event_id: '',
  reason: '',
  description: '',
  status: 'open'
})

// Order Create Modal
const showOrderModal = ref(false)
const savingOrder = ref(false)
const eventTicketOptions = ref([])
const loadingEventTickets = ref(false)
const orderForm = reactive({
  event_id: '',
  ticket_type_id: '',
  quantity: 1,
  full_name: '',
  email: '',
  phone: '',
  mark_paid: true
})

onMounted(async () => {
  await store.fetchAdminOrders().catch(() => {})
})

const filteredReports = computed(() => {
  const q = reportSearch.value.trim().toLowerCase()
  return (store.adminReports || []).filter((rep) => {
    if (reportStatusFilter.value !== 'all' && rep.status !== reportStatusFilter.value) return false
    if (!q) return true
    return [rep.event_title, rep.event_id, rep.reason, rep.description, rep.status]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q))
  })
})

const filteredOrders = computed(() => {
  const q = orderSearch.value.trim().toLowerCase()
  return (store.adminOrders || []).filter((ord) => {
    const isPaid = ['Paid', 'Verified'].includes(ord.payment_status)
    const isRefunded = ord.order_status === 'Refunded' || ord.payment_status === 'Refunded'
    const isCancelled = ord.order_status === 'Cancelled' && !isRefunded
    if (orderStatusFilter.value === 'paid' && !isPaid) return false
    if (orderStatusFilter.value === 'pending' && (isPaid || isCancelled || isRefunded)) return false
    if (orderStatusFilter.value === 'cancelled' && !isCancelled) return false
    if (orderStatusFilter.value === 'refunded' && !isRefunded) return false
    if (!q) return true
    return [
      ord.order_number,
      ord.event_title,
      ord.event_id,
      ord.attendee?.full_name,
      ord.attendee?.email,
      ord.payment_notes
    ]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q))
  })
})

function openCreateReport() {
  editingReportId.value = ''
  reportForm.event_id = store.events?.[0]?.id || ''
  reportForm.reason = ''
  reportForm.description = ''
  reportForm.status = 'open'
  showReportModal.value = true
}

function openEditReport(rep) {
  editingReportId.value = rep.id
  reportForm.event_id = rep.event_id || ''
  reportForm.reason = rep.reason || ''
  reportForm.description = rep.description || ''
  reportForm.status = rep.status || 'open'
  showReportModal.value = true
}

async function saveReport() {
  if (!editingReportId.value && !reportForm.event_id) {
    toast.error('Event wajib dipilih.')
    return
  }
  if (reportForm.reason.trim().length < 2) {
    toast.error('Alasan laporan minimal 2 karakter.')
    return
  }
  savingReport.value = true
  try {
    if (editingReportId.value) {
      await store.updateAdminReportStatus(editingReportId.value, {
        reason: reportForm.reason.trim(),
        description: reportForm.description.trim() || undefined,
        status: reportForm.status
      })
      toast.success('Laporan event berhasil diperbarui.')
    } else {
      await store.adminCreateReport({
        event_id: reportForm.event_id,
        reason: reportForm.reason.trim(),
        description: reportForm.description.trim() || undefined,
        status: reportForm.status
      })
      toast.success('Laporan event berhasil dicatat.')
    }
    showReportModal.value = false
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan laporan event.')
  } finally {
    savingReport.value = false
  }
}

async function setReportStatus(rep, status) {
  if (status === 'dismissed') {
    const ok = await confirmStore.open({
      title: 'Abaikan / Dismiss Laporan?',
      message: `Tandai laporan "${rep.reason}" pada event "${rep.event_title || rep.event_id}" sebagai dismissed?`,
      confirmText: 'Ya, Dismiss',
      cancelText: 'Batal',
      tone: 'warning'
    })
    if (!ok) return
  }
  try {
    await store.updateAdminReportStatus(rep.id, status)
    toast.success(`Laporan diperbarui menjadi "${status}".`)
  } catch (err) {
    toast.error(err?.message || 'Gagal memperbarui status laporan.')
  }
}

async function deleteReport(rep) {
  const ok = await confirmStore.open({
    title: 'Hapus Laporan Event?',
    message: `Laporan "${rep.reason}" akan dihapus permanen dari daftar moderasi.`,
    confirmText: 'Hapus Laporan',
    cancelText: 'Batal',
    tone: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeleteReport(rep.id)
    toast.success('Laporan event berhasil dihapus.')
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus laporan.')
  }
}

async function loadTicketsForSelectedEvent(eventId) {
  eventTicketOptions.value = []
  orderForm.ticket_type_id = ''
  if (!eventId) return
  const cachedEvent = (store.events || []).find((e) => e.id === eventId)
  if (Array.isArray(cachedEvent?.ticket_types) && cachedEvent.ticket_types.length > 0) {
    eventTicketOptions.value = cachedEvent.ticket_types
    orderForm.ticket_type_id = cachedEvent.ticket_types[0].id
    return
  }
  loadingEventTickets.value = true
  try {
    const res = await api.get(`/events/${eventId}`)
    const tickets = Array.isArray(res?.data?.ticket_types) ? res.data.ticket_types : []
    eventTicketOptions.value = tickets
    orderForm.ticket_type_id = tickets[0]?.id || ''
  } catch {
    eventTicketOptions.value = []
  } finally {
    loadingEventTickets.value = false
  }
}

async function openCreateOrder() {
  const firstEventId = store.events?.[0]?.id || ''
  orderForm.event_id = firstEventId
  orderForm.quantity = 1
  orderForm.full_name = ''
  orderForm.email = ''
  orderForm.phone = ''
  orderForm.mark_paid = true
  showOrderModal.value = true
  await loadTicketsForSelectedEvent(firstEventId)
}

async function handleCreateOrder() {
  if (!orderForm.event_id) {
    toast.error('Event wajib dipilih.')
    return
  }
  if (!orderForm.ticket_type_id) {
    toast.error('Jenis tiket event wajib dipilih.')
    return
  }
  if (orderForm.full_name.trim().length < 2) {
    toast.error('Nama lengkap peserta minimal 2 karakter.')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(orderForm.email.trim())) {
    toast.error('Format email peserta tidak valid.')
    return
  }
  if (orderForm.phone.trim().length < 6) {
    toast.error('Nomor HP peserta minimal 6 karakter.')
    return
  }
  const qty = Number(orderForm.quantity)
  if (!Number.isInteger(qty) || qty < 1 || qty > 20) {
    toast.error('Jumlah tiket harus antara 1 sampai 20.')
    return
  }

  savingOrder.value = true
  try {
    await store.adminCreateOrder({
      event_id: orderForm.event_id,
      ticket_type_id: orderForm.ticket_type_id,
      quantity: qty,
      attendee: {
        full_name: orderForm.full_name.trim(),
        email: orderForm.email.trim(),
        phone: orderForm.phone.trim()
      },
      mark_paid: Boolean(orderForm.mark_paid)
    })
    toast.success('Order tiket manual berhasil dibuat.')
    showOrderModal.value = false
  } catch (err) {
    toast.error(err?.message || 'Gagal membuat order manual.')
  } finally {
    savingOrder.value = false
  }
}

async function handleOrderAction(ord, action) {
  if (action === 'mark_paid') {
    const ok = await confirmStore.open({
      title: 'Konfirmasi Pembayaran Order?',
      message: `Tandai order ${ord.order_number} sebagai Paid? Tiket peserta akan aktif secara otomatis.`,
      confirmText: 'Ya, Tandai Paid',
      cancelText: 'Batal'
    })
    if (!ok) return
    try {
      await store.adminUpdateOrder(ord.id, {
        action: 'mark_paid',
        payment_notes: 'Diverifikasi Paid oleh Superadmin'
      })
      toast.success(`Order ${ord.order_number} ditandai Paid.`)
    } catch (err) {
      toast.error(err?.message || 'Gagal memperbarui order.')
    }
    return
  }

  if (action === 'update_notes') {
    const notes = await confirmStore.prompt({
      title: 'Ubah Catatan Pembayaran Order',
      message: `Perbarui catatan admin untuk order ${ord.order_number}.`,
      inputLabel: 'Catatan Order / Pembayaran',
      inputValue: ord.payment_notes || '',
      inputPlaceholder: 'Contoh: Transfer BCA terverifikasi oleh admin...',
      inputRequired: false,
      confirmText: 'Simpan Catatan',
      cancelText: 'Batal'
    })
    if (notes === null) return
    try {
      await store.adminUpdateOrder(ord.id, {
        action: 'update_notes',
        payment_notes: notes
      })
      toast.success(`Catatan order ${ord.order_number} diperbarui.`)
    } catch (err) {
      toast.error(err?.message || 'Gagal memperbarui catatan order.')
    }
    return
  }

  if (action === 'cancel' || action === 'refund') {
    const isRefund = action === 'refund'
    const reason = await confirmStore.prompt({
      title: isRefund ? 'Proses Refund Order?' : 'Batalkan Order Tiket?',
      message: `Masukkan alasan ${isRefund ? 'refund' : 'pembatalan'} untuk order ${ord.order_number}.`,
      inputLabel: isRefund ? 'Alasan Refund' : 'Alasan Pembatalan',
      inputPlaceholder: 'Contoh: Permintaan peserta / pembayaran kadaluwarsa...',
      inputRequired: true,
      tone: 'danger',
      confirmText: isRefund ? 'Ya, Refund Order' : 'Ya, Batalkan Order',
      cancelText: 'Batal'
    })
    if (reason === null) return
    try {
      await store.adminUpdateOrder(ord.id, {
        action,
        payment_notes: reason
      })
      toast.success(`Order ${ord.order_number} berhasil di-${isRefund ? 'refund' : 'batalkan'}.`)
    } catch (err) {
      toast.error(err?.message || 'Gagal memperbarui status order.')
    }
  }
}

async function handleDeleteOrder(ord) {
  const ok = await confirmStore.open({
    title: 'Hapus Order Permanen?',
    message: `Order ${ord.order_number} akan dihapus permanen dan kuota tiket terjual akan dikembalikan secara otomatis.`,
    confirmText: 'Hapus Order',
    cancelText: 'Batal',
    tone: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeleteOrder(ord.id)
    toast.success(`Order ${ord.order_number} berhasil dihapus.`)
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus order.')
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="space-y-1">
      <span class="text-[9px] font-bold uppercase tracking-widest text-slate-500 block">
        TRUST, SAFETY &amp; GLOBAL TRANSACTIONS
      </span>
      <h1 class="text-3xl font-bold text-black font-sans">Laporan Event &amp; Order Global</h1>
    </div>

    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        @click="activeTab = 'reports'"
        class="rounded-full border border-black px-5 py-2 text-xs font-bold cursor-pointer"
        :class="activeTab === 'reports' ? 'bg-black text-white' : 'bg-white text-black'"
      >
        Laporan Penyalahgunaan Event ({{ store.adminReports.length }})
      </button>
      <button
        type="button"
        @click="activeTab = 'orders'"
        class="rounded-full border border-black px-5 py-2 text-xs font-bold cursor-pointer"
        :class="activeTab === 'orders' ? 'bg-black text-white' : 'bg-white text-black'"
      >
        Monitor Transaksi Tiket Global ({{ store.adminOrders.length }})
      </button>
    </div>

    <!-- TAB 1: EVENT REPORTS CRUD -->
    <div v-if="activeTab === 'reports'" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative w-full sm:w-auto">
            <Search class="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              v-model="reportSearch"
              type="text"
              placeholder="Cari alasan / nama event..."
              class="rounded-full border border-black bg-white pl-8 pr-4 py-1.5 text-xs w-full sm:w-60"
            />
          </div>
          <select v-model="reportStatusFilter" class="rounded-full border border-black bg-white px-3.5 py-1.5 text-xs font-semibold">
            <option value="all">Semua Status</option>
            <option value="open">Open</option>
            <option value="in_review">In Review</option>
            <option value="resolved">Resolved</option>
            <option value="dismissed">Dismissed</option>
          </select>
        </div>
        <button
          type="button"
          @click="openCreateReport"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-4 py-2 text-xs font-bold text-black hover:bg-[#5c93d9] cursor-pointer"
        >
          <Plus class="h-3.5 w-3.5" /> Catat Laporan
        </button>
      </div>

      <div class="rounded-2xl border border-black bg-[#fafaf9] overflow-hidden">
        <div class="overflow-x-auto">
          <table class="min-w-full text-left text-xs">
            <thead class="bg-[#72a5e4]/25 border-b border-black text-[10px] font-bold uppercase text-black">
              <tr>
                <th class="px-5 py-3">EVENT &amp; ALASAN</th>
                <th class="px-5 py-3">CATATAN</th>
                <th class="px-5 py-3">STATUS</th>
                <th class="px-5 py-3 text-right">AKSI</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-black/10">
              <tr v-for="rep in filteredReports" :key="rep.id" class="hover:bg-white">
                <td class="px-5 py-4">
                  <div class="font-bold text-black">{{ rep.event_title || rep.event_id }}</div>
                  <div class="text-slate-600 font-semibold">{{ rep.reason }}</div>
                </td>
                <td class="px-5 py-4 text-slate-600 max-w-xs">{{ rep.description || '-' }}</td>
                <td class="px-5 py-4">
                  <span
                    class="rounded-full border border-black px-2.5 py-0.5 text-[10px] font-bold uppercase"
                    :class="rep.status === 'resolved' ? 'bg-[#72a5e4] text-black' : rep.status === 'dismissed' ? 'bg-slate-200 text-slate-700' : 'bg-amber-100 text-amber-900'"
                  >
                    {{ rep.status }}
                  </span>
                </td>
                <td class="px-5 py-4 text-right">
                  <div class="inline-flex flex-wrap justify-end gap-1.5">
                    <button
                      type="button"
                      @click="setReportStatus(rep, 'in_review')"
                      class="rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-bold hover:bg-slate-100 cursor-pointer"
                    >
                      Review
                    </button>
                    <button
                      type="button"
                      @click="setReportStatus(rep, 'resolved')"
                      class="rounded-full border border-black bg-[#72a5e4] px-2.5 py-1 text-[11px] font-bold text-black hover:bg-[#5c93d9] cursor-pointer"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      @click="setReportStatus(rep, 'dismissed')"
                      class="rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      @click="openEditReport(rep)"
                      title="Edit Laporan"
                      class="rounded-full border border-black bg-white p-1.5 text-black hover:bg-[#72a5e4] cursor-pointer"
                    >
                      <Pencil class="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      @click="deleteReport(rep)"
                      title="Hapus Laporan"
                      class="rounded-full border border-black bg-white p-1.5 text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 class="h-3 w-3" />
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredReports.length">
                <td colspan="4" class="px-5 py-8 text-center text-slate-500">Tidak ada laporan event yang sesuai filter.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- TAB 2: GLOBAL ORDERS CRUD -->
    <div v-else class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative w-full sm:w-auto">
            <Search class="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              v-model="orderSearch"
              type="text"
              placeholder="Cari no. order / event / pembeli..."
              class="rounded-full border border-black bg-white pl-8 pr-4 py-1.5 text-xs w-full sm:w-64"
            />
          </div>
          <select v-model="orderStatusFilter" class="rounded-full border border-black bg-white px-3.5 py-1.5 text-xs font-semibold">
            <option value="all">Semua Status Order</option>
            <option value="paid">Paid</option>
            <option value="pending">Belum Paid</option>
            <option value="cancelled">Cancelled</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>
        <button
          type="button"
          @click="openCreateOrder"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-4 py-2 text-xs font-bold text-black hover:bg-[#5c93d9] cursor-pointer"
        >
          <Plus class="h-3.5 w-3.5" /> Buat Order Manual
        </button>
      </div>

      <div class="rounded-2xl border border-black bg-[#fafaf9] overflow-hidden">
        <div class="overflow-x-auto">
          <table class="min-w-full text-left text-xs">
            <thead class="bg-[#72a5e4]/25 border-b border-black text-[10px] font-bold uppercase text-black">
              <tr>
                <th class="px-5 py-3">NO. ORDER</th>
                <th class="px-5 py-3">EVENT &amp; PESERTA</th>
                <th class="px-5 py-3">QTY &amp; TOTAL</th>
                <th class="px-5 py-3">STATUS</th>
                <th class="px-5 py-3">WAKTU</th>
                <th class="px-5 py-3 text-right">AKSI</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-black/10">
              <tr v-for="ord in filteredOrders" :key="ord.id" class="hover:bg-white">
                <td class="px-5 py-4 font-mono font-bold text-black">
                  {{ ord.order_number }}
                  <div v-if="ord.payment_notes" class="text-[10px] font-sans font-normal text-slate-500 max-w-[180px] truncate" :title="ord.payment_notes">
                    {{ ord.payment_notes }}
                  </div>
                </td>
                <td class="px-5 py-4">
                  <div class="font-semibold text-black">{{ ord.event_title || ord.event_id }}</div>
                  <div v-if="ord.attendee?.full_name || ord.attendee?.email" class="text-[10px] text-slate-500">
                    {{ ord.attendee?.full_name }} • {{ ord.attendee?.email }}
                  </div>
                </td>
                <td class="px-5 py-4">
                  <div>{{ ord.quantity }}x • {{ Number(ord.total) === 0 ? 'Gratis' : formatCurrency(ord.total) }}</div>
                  <div v-if="Number(ord.platform_fee || 0) > 0" class="text-[10px] text-slate-500">
                    Tiket: {{ formatCurrency(ord.subtotal) }} • Admin ({{ ord.platform_fee_percent }}%): {{ formatCurrency(ord.platform_fee) }}
                  </div>
                </td>
                <td class="px-5 py-4">
                  <span
                    class="rounded-full border border-black px-2.5 py-0.5 text-[10px] font-bold"
                    :class="['Cancelled', 'Refunded', 'Expired'].includes(ord.order_status) || ord.payment_status === 'Refunded' ? 'bg-rose-100 text-rose-800' : ['Paid', 'Verified'].includes(ord.payment_status) ? 'bg-[#72a5e4] text-black' : 'bg-white text-black'"
                  >
                    {{ ord.order_status }} / {{ ord.payment_status }}
                  </span>
                </td>
                <td class="px-5 py-4 text-slate-500">{{ formatDateTime(ord.created_at) }}</td>
                <td class="px-5 py-4 text-right">
                  <div class="inline-flex flex-wrap justify-end gap-1">
                    <button
                      v-if="ord.payment_status === 'Pending' && !['Cancelled', 'Refunded', 'Expired'].includes(ord.order_status)"
                      type="button"
                      @click="handleOrderAction(ord, 'mark_paid')"
                      title="Tandai Paid"
                      class="rounded-full border border-black bg-[#72a5e4] px-2.5 py-1 text-[11px] font-bold text-black hover:bg-[#5c93d9] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 class="h-3 w-3" /> Paid
                    </button>
                    <button
                      type="button"
                      @click="handleOrderAction(ord, 'update_notes')"
                      title="Edit Catatan Pembayaran"
                      class="rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-bold text-black hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FileText class="h-3 w-3" /> Catatan
                    </button>
                    <button
                      v-if="ord.payment_status === 'Pending' && !['Cancelled', 'Refunded', 'Expired'].includes(ord.order_status)"
                      type="button"
                      @click="handleOrderAction(ord, 'cancel')"
                      title="Batalkan Order"
                      class="rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle class="h-3 w-3" /> Cancel
                    </button>
                    <button
                      v-if="['Paid', 'Verified'].includes(ord.payment_status) && ord.order_status !== 'Refunded'"
                      type="button"
                      @click="handleOrderAction(ord, 'refund')"
                      title="Refund Order"
                      class="rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw class="h-3 w-3" /> Refund
                    </button>
                    <button
                      type="button"
                      @click="handleDeleteOrder(ord)"
                      title="Hapus Order Permanen"
                      class="rounded-full border border-black bg-white p-1.5 text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 class="h-3 w-3" />
                    </button>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredOrders.length">
                <td colspan="6" class="px-5 py-8 text-center text-slate-500">Tidak ada order tiket yang sesuai filter.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Modal: Create / Edit Report -->
    <Teleport to="body">
      <div
        v-if="showReportModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        @click.self="showReportModal = false"
      >
        <div class="w-full max-w-md rounded-2xl border-2 border-black bg-[#fafaf9] p-6 shadow-[6px_6px_0_#000] space-y-4">
          <div class="flex items-center justify-between border-b border-black/15 pb-3">
            <h3 class="text-base font-black text-black">
              {{ editingReportId ? 'Edit Laporan Event' : 'Catat Laporan Event Baru' }}
            </h3>
            <button type="button" @click="showReportModal = false" class="rounded-lg border border-black bg-white p-1">
              <X class="h-4 w-4" />
            </button>
          </div>
          <form @submit.prevent="saveReport" class="space-y-3 text-xs">
            <div v-if="!editingReportId">
              <label class="block font-bold text-black mb-1">Event *</label>
              <select v-model="reportForm.event_id" required class="w-full rounded-xl border border-black bg-white px-3 py-2 font-semibold">
                <option value="" disabled>Pilih Event</option>
                <option v-for="evt in store.events" :key="evt.id" :value="evt.id">{{ evt.title }}</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Alasan Laporan *</label>
              <input v-model="reportForm.reason" required placeholder="Contoh: Konten menyesatkan / duplikasi event" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Detail / Catatan</label>
              <textarea v-model="reportForm.description" rows="3" placeholder="Rincian laporan atau bukti pendukung..." class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Status Penanganan</label>
              <select v-model="reportForm.status" class="w-full rounded-xl border border-black bg-white px-3 py-2 font-semibold">
                <option value="open">Open</option>
                <option value="in_review">In Review</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" @click="showReportModal = false" class="rounded-full border border-black bg-white px-4 py-2 font-bold">Batal</button>
              <button type="submit" :disabled="savingReport" class="rounded-full border-2 border-black bg-[#72a5e4] px-5 py-2 font-black text-black">
                {{ savingReport ? 'Menyimpan...' : editingReportId ? 'Simpan Perubahan' : 'Catat Laporan' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- Modal: Create Manual Order -->
    <Teleport to="body">
      <div
        v-if="showOrderModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        @click.self="showOrderModal = false"
      >
        <div class="w-full max-w-md rounded-2xl border-2 border-black bg-[#fafaf9] p-6 shadow-[6px_6px_0_#000] space-y-4 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between border-b border-black/15 pb-3">
            <h3 class="text-base font-black text-black">Buat Order Tiket Manual</h3>
            <button type="button" @click="showOrderModal = false" class="rounded-lg border border-black bg-white p-1">
              <X class="h-4 w-4" />
            </button>
          </div>
          <form @submit.prevent="handleCreateOrder" class="space-y-3 text-xs">
            <div>
              <label class="block font-bold text-black mb-1">Pilih Event *</label>
              <select
                v-model="orderForm.event_id"
                @change="loadTicketsForSelectedEvent(orderForm.event_id)"
                required
                class="w-full rounded-xl border border-black bg-white px-3 py-2 font-semibold"
              >
                <option value="" disabled>Pilih Event</option>
                <option v-for="evt in store.events" :key="evt.id" :value="evt.id">{{ evt.title }}</option>
              </select>
            </div>
            <div class="grid grid-cols-3 gap-3">
              <div class="col-span-2">
                <label class="block font-bold text-black mb-1">Jenis Tiket *</label>
                <select
                  v-model="orderForm.ticket_type_id"
                  :disabled="loadingEventTickets || !eventTicketOptions.length"
                  required
                  class="w-full rounded-xl border border-black bg-white px-3 py-2 font-semibold disabled:opacity-50"
                >
                  <option value="" disabled>
                    {{ loadingEventTickets ? 'Memuat tiket...' : eventTicketOptions.length ? 'Pilih Tiket' : 'Event belum punya tiket' }}
                  </option>
                  <option v-for="t in eventTicketOptions" :key="t.id" :value="t.id">
                    {{ t.name }} ({{ Number(t.price) === 0 ? 'Gratis' : formatCurrency(t.price) }})
                  </option>
                </select>
              </div>
              <div>
                <label class="block font-bold text-black mb-1">Jumlah *</label>
                <input v-model.number="orderForm.quantity" type="number" min="1" max="20" required class="w-full rounded-xl border border-black bg-white px-3 py-2 font-mono font-bold" />
              </div>
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Nama Lengkap Peserta *</label>
              <input v-model="orderForm.full_name" required placeholder="Nama sesuai identitas" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-black mb-1">Email Peserta *</label>
                <input v-model="orderForm.email" type="email" required placeholder="peserta@email.com" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
              </div>
              <div>
                <label class="block font-bold text-black mb-1">Nomor HP / WA *</label>
                <input v-model="orderForm.phone" required placeholder="0812xxxxxxxx" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
              </div>
            </div>
            <label class="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input v-model="orderForm.mark_paid" type="checkbox" />
              <span>Langsung tandai Paid &amp; terbitkan e-tiket</span>
            </label>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" @click="showOrderModal = false" class="rounded-full border border-black bg-white px-4 py-2 font-bold">Batal</button>
              <button type="submit" :disabled="savingOrder || !eventTicketOptions.length" class="rounded-full border-2 border-black bg-[#72a5e4] px-5 py-2 font-black text-black disabled:opacity-50">
                {{ savingOrder ? 'Membuat Order...' : 'Buat Order Manual' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </div>
</template>
