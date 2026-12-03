<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { formatDate, sanitizeCsvCell } from '@/utils/formatters'
import {
  Bug,
  Search,
  RefreshCw,
  Download,
  Copy,
  Check,
  CheckCheck,
  Eye,
  X,
  User,
  Terminal,
  Clock,
  ShieldAlert,
  Plus,
  Trash2
} from 'lucide-vue-next'

const store = useEventWorkspaceStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

const loading = ref(false)
const items = ref([])
const pagination = ref({ page: 1, limit: 25, total: 0, total_pages: 1 })
const summary = ref({
  total_all: 0,
  open_count: 0,
  investigating_count: 0,
  critical_24h_count: 0,
  last_24h_count: 0,
  affected_users_24h: 0
})

const searchQuery = ref('')
const statusFilter = ref('')
const severityFilter = ref('')
const sourceFilter = ref('')
const roleFilter = ref('')

const selectedIds = ref([])
const copiedKey = ref('')

const activeDetail = ref(null)
const recentUserLogs = ref([])
const loadingDetail = ref(false)
const showStackTrace = ref(false)
const editStatus = ref('open')
const editAdminNotes = ref('')
const savingTriage = ref(false)

const showCreateLogModal = ref(false)
const savingCreateLog = ref(false)
const createLogForm = reactive({
  severity: 'error',
  source: 'backend',
  http_method: 'MANUAL',
  path: '/manual-incident',
  status_code: 500,
  error_code: 'MANUAL_REPORTED_INCIDENT',
  message: '',
  user_name: '',
  user_email: '',
  user_role: 'customer',
  admin_notes: ''
})

let searchDebounce = null

const allChecked = computed(() => {
  if (!items.value.length) return false
  return items.value.every((item) => selectedIds.value.includes(item.id))
})

function formatTimestamp(iso) {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${formatDate(iso)} ${hh}:${mm}:${ss}`
}

async function loadLogs(page = pagination.value.page) {
  loading.value = true
  try {
    const res = await store.fetchAdminSystemLogs({
      q: searchQuery.value.trim() || undefined,
      status: statusFilter.value || undefined,
      severity: severityFilter.value || undefined,
      source: sourceFilter.value || undefined,
      user_role: roleFilter.value || undefined,
      page,
      limit: pagination.value.limit
    })
    items.value = res.items || []
    pagination.value = res.pagination || { page: 1, limit: 25, total: 0, total_pages: 1 }
    summary.value = res.summary || summary.value
    selectedIds.value = []
  } catch (err) {
    toast.error(err?.message || 'Gagal memuat system error logs.')
  } finally {
    loading.value = false
  }
}

watch([statusFilter, severityFilter, sourceFilter, roleFilter], () => {
  loadLogs(1)
})

watch(searchQuery, () => {
  if (searchDebounce) clearTimeout(searchDebounce)
  searchDebounce = setTimeout(() => {
    loadLogs(1)
  }, 300)
})

onMounted(() => {
  loadLogs(1)
})

function toggleSelectAll() {
  if (allChecked.value) {
    selectedIds.value = []
  } else {
    selectedIds.value = items.value.map((x) => x.id)
  }
}

function toggleSelectOne(id) {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter((x) => x !== id)
  } else {
    selectedIds.value = [...selectedIds.value, id]
  }
}

async function copyText(value, key) {
  if (!value) return
  try {
    await navigator.clipboard.writeText(String(value))
    copiedKey.value = key
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = ''
    }, 1800)
  } catch {
    toast.info('Salin teks secara manual.')
  }
}

async function openTicketDetail(itemOrCode) {
  const key = typeof itemOrCode === 'string' ? itemOrCode : itemOrCode?.ticket_code || itemOrCode?.id
  if (!key) return
  loadingDetail.value = true
  showStackTrace.value = false
  try {
    const data = await store.fetchAdminSystemLogDetail(key)
    if (data?.log) {
      activeDetail.value = data.log
      recentUserLogs.value = data.recent_user_logs || []
      editStatus.value = data.log.status || 'open'
      editAdminNotes.value = data.log.admin_notes || ''
    }
  } catch (err) {
    toast.error(err?.message || 'Gagal memuat detail tiket error.')
  } finally {
    loadingDetail.value = false
  }
}

async function saveTriage() {
  if (!activeDetail.value) return
  savingTriage.value = true
  try {
    const updated = await store.updateAdminSystemLog(activeDetail.value.id, {
      status: editStatus.value,
      admin_notes: editAdminNotes.value.trim() || null
    })
    if (updated) {
      activeDetail.value = updated
    }
    toast.success(`Tiket ${activeDetail.value.ticket_code} diperbarui menjadi ${editStatus.value}.`)
    await loadLogs(pagination.value.page)
  } catch (err) {
    toast.error(err?.message || 'Gagal memperbarui status tiket.')
  } finally {
    savingTriage.value = false
  }
}

async function handleBulkResolve() {
  if (!selectedIds.value.length) return
  const ok = await confirmStore.open({
    title: 'Selesaikan Tiket Terpilih',
    message: `Tandai ${selectedIds.value.length} tiket error terpilih sebagai "resolved"?`,
    confirmText: 'Ya, Tandai Resolved',
    variant: 'primary'
  })
  if (!ok) return
  try {
    const res = await store.bulkUpdateAdminSystemLogs({
      ids: selectedIds.value,
      status: 'resolved',
      admin_notes: 'Diselesaikan massal via Admin System Logs.'
    })
    toast.success(`${res?.updated_count || selectedIds.value.length} tiket ditandai resolved.`)
    await loadLogs(pagination.value.page)
  } catch (err) {
    toast.error(err?.message || 'Gagal memproses bulk update.')
  }
}

function openCreateLogModal() {
  createLogForm.severity = 'error'
  createLogForm.source = 'backend'
  createLogForm.http_method = 'MANUAL'
  createLogForm.path = '/manual-incident'
  createLogForm.status_code = 500
  createLogForm.error_code = 'MANUAL_REPORTED_INCIDENT'
  createLogForm.message = ''
  createLogForm.user_name = ''
  createLogForm.user_email = ''
  createLogForm.user_role = 'customer'
  createLogForm.admin_notes = ''
  showCreateLogModal.value = true
}

async function handleCreateManualLog() {
  if (createLogForm.path.trim().length < 1) {
    toast.error('Path / endpoint insiden wajib diisi.')
    return
  }
  if (createLogForm.error_code.trim().length < 2) {
    toast.error('Error code minimal 2 karakter.')
    return
  }
  if (createLogForm.message.trim().length < 2) {
    toast.error('Pesan insiden minimal 2 karakter.')
    return
  }
  savingCreateLog.value = true
  try {
    const created = await store.adminCreateSystemLog({
      severity: createLogForm.severity,
      source: createLogForm.source,
      http_method: createLogForm.http_method.trim() || 'MANUAL',
      path: createLogForm.path.trim(),
      status_code: createLogForm.status_code === '' || createLogForm.status_code === null ? null : Number(createLogForm.status_code),
      error_code: createLogForm.error_code.trim().toUpperCase(),
      message: createLogForm.message.trim(),
      user_name: createLogForm.user_name.trim() || undefined,
      user_email: createLogForm.user_email.trim() || undefined,
      user_role: createLogForm.user_role || 'customer',
      admin_notes: createLogForm.admin_notes.trim() || undefined
    })
    toast.success(`Tiket error manual ${created?.ticket_code || ''} berhasil dicatat.`)
    showCreateLogModal.value = false
    await loadLogs(1)
  } catch (err) {
    toast.error(err?.message || 'Gagal mencatat insiden manual.')
  } finally {
    savingCreateLog.value = false
  }
}

async function handleDeleteLog(item) {
  if (!item?.id) return
  const ok = await confirmStore.open({
    title: 'Hapus Tiket Error?',
    message: `Tiket ${item.ticket_code} (${item.error_code}) akan dihapus permanen dari database log.`,
    confirmText: 'Hapus Tiket',
    cancelText: 'Batal',
    variant: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeleteSystemLog(item.id)
    toast.success(`Tiket ${item.ticket_code} berhasil dihapus.`)
    if (activeDetail.value?.id === item.id) {
      activeDetail.value = null
    }
    await loadLogs(pagination.value.page)
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus tiket log.')
  }
}

async function handlePurgeResolved() {
  const ok = await confirmStore.open({
    title: 'Bersihkan Log Resolved & Ignored?',
    message: 'Semua tiket error dengan status "resolved" dan "ignored" akan dihapus permanen untuk merapikan penyimpanan.',
    confirmText: 'Ya, Bersihkan',
    cancelText: 'Batal',
    variant: 'danger'
  })
  if (!ok) return
  try {
    const res = await store.adminPurgeResolvedSystemLogs()
    toast.success(`${res?.deleted_count ?? 0} log resolved/ignored berhasil dibersihkan.`)
    await loadLogs(1)
  } catch (err) {
    toast.error(err?.message || 'Gagal membersihkan log resolved.')
  }
}

function exportCsv() {
  if (!items.value.length) {
    toast.info('Tidak ada data log untuk diekspor.')
    return
  }
  const rows = [
    ['Kode Tiket', 'Waktu', 'Severity', 'Source', 'Status', 'Method', 'Endpoint', 'HTTP Status', 'Error Code', 'Pesan', 'User', 'Email', 'Role', 'Request ID'],
    ...items.value.map((x) => [
      x.ticket_code,
      x.created_at,
      x.severity,
      x.source,
      x.status,
      x.http_method || '',
      x.path,
      x.status_code ?? '',
      x.error_code,
      x.message,
      x.user_name || 'Guest',
      x.user_email || '',
      x.user_role || 'guest',
      x.request_id || ''
    ])
  ]
  const csv = rows.map((r) => r.map(sanitizeCsvCell).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', `terra-system-logs-${new Date().toISOString().slice(0, 10)}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function severityBadgeClass(sev) {
  if (sev === 'critical') return 'bg-rose-500 text-white border-black'
  if (sev === 'error') return 'bg-amber-300 text-black border-black'
  return 'bg-slate-200 text-slate-900 border-black'
}

function statusBadgeClass(st) {
  if (st === 'resolved') return 'bg-emerald-300 text-black border-black'
  if (st === 'investigating') return 'bg-[#72a5e4] text-black border-black'
  if (st === 'ignored') return 'bg-slate-200 text-slate-600 border-black/50'
  return 'bg-rose-100 text-rose-900 border-rose-700'
}
</script>

<template>
  <div class="space-y-6 min-h-[calc(100vh-6rem)]">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div class="space-y-1">
        <span class="text-[10px] font-bold uppercase tracking-widest text-slate-500 block">
          OBSERVABILITY &amp; SUPPORT
        </span>
        <h1 class="text-3xl font-bold text-black font-sans flex items-center gap-2.5">
          <Bug class="h-7 w-7 text-black" />
          <span>System Logs &amp; Error Tickets</span>
        </h1>
        <p class="text-xs text-slate-600">
          Lacak error API backend &amp; runtime frontend per user menggunakan Kode Tiket (<span class="font-mono font-bold">ERR-...</span> / <span class="font-mono font-bold">CLI-...</span>) saat ada komplain.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          v-if="selectedIds.length > 0"
          type="button"
          @click="handleBulkResolve"
          class="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-[#72a5e4] px-3.5 py-2 text-xs font-black text-black shadow-[3px_3px_0_#000] hover:-translate-y-0.5 transition-all"
        >
          <CheckCheck class="h-4 w-4" />
          <span>Tandai Resolved ({{ selectedIds.length }})</span>
        </button>
        <button
          type="button"
          @click="openCreateLogModal"
          class="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-[#72a5e4] px-3.5 py-2 text-xs font-black text-black shadow-[3px_3px_0_#000] hover:-translate-y-0.5 transition-all"
        >
          <Plus class="h-4 w-4" />
          <span>Catat Insiden</span>
        </button>
        <button
          type="button"
          @click="handlePurgeResolved"
          class="inline-flex items-center gap-1.5 rounded-xl border border-black bg-white px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
        >
          <Trash2 class="h-4 w-4" />
          <span>Bersihkan Resolved</span>
        </button>
        <button
          type="button"
          @click="exportCsv"
          class="inline-flex items-center gap-1.5 rounded-xl border border-black bg-white px-3.5 py-2 text-xs font-bold text-black hover:bg-slate-100 transition-colors"
        >
          <Download class="h-3.5 w-3.5" />
          <span>Export CSV</span>
        </button>
        <button
          type="button"
          @click="loadLogs(pagination.page)"
          :disabled="loading"
          class="inline-flex items-center gap-1.5 rounded-xl border-2 border-black bg-black px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors"
        >
          <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': loading }" />
          <span>Refresh</span>
        </button>
      </div>
    </div>

    <!-- KPI Summary Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="rounded-2xl border-2 border-black bg-[#72a5e4] p-5 shadow-[4px_4px_0_#000] space-y-1.5">
        <span class="text-[10px] font-bold uppercase tracking-wider text-black block">TIKET OPEN / INVESTIGASI</span>
        <span class="text-3xl font-black text-black leading-none block">
          {{ (summary.open_count || 0) + (summary.investigating_count || 0) }}
        </span>
        <p class="text-[11px] text-slate-900 pt-1.5 border-t border-black/20">
          {{ summary.open_count || 0 }} open • {{ summary.investigating_count || 0 }} investigasi
        </p>
      </div>

      <div class="rounded-2xl border-2 border-black bg-[#fafaf9] p-5 shadow-[4px_4px_0_#000] space-y-1.5">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">ERROR KRITIS (24 JAM)</span>
        <span class="text-3xl font-black text-rose-600 leading-none block">{{ summary.critical_24h_count || 0 }}</span>
        <p class="text-[11px] text-slate-500 pt-1.5 border-t border-black/10">HTTP 5xx &amp; crash UI</p>
      </div>

      <div class="rounded-2xl border-2 border-black bg-[#fafaf9] p-5 shadow-[4px_4px_0_#000] space-y-1.5">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">USER TERDAMPAK (24 JAM)</span>
        <span class="text-3xl font-black text-black leading-none block">{{ summary.affected_users_24h || 0 }}</span>
        <p class="text-[11px] text-slate-500 pt-1.5 border-t border-black/10">Akun unik tercatat</p>
      </div>

      <div class="rounded-2xl border-2 border-black bg-[#fafaf9] p-5 shadow-[4px_4px_0_#000] space-y-1.5">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">TOTAL LOG TERSIMPAN</span>
        <span class="text-3xl font-black text-black leading-none block">{{ summary.total_all || 0 }}</span>
        <p class="text-[11px] text-slate-500 pt-1.5 border-t border-black/10">{{ summary.last_24h_count || 0 }} dalam 24 jam terakhir</p>
      </div>
    </div>

    <!-- Search & Filter Toolbar -->
    <div class="rounded-2xl border-2 border-black bg-white p-4 shadow-[4px_4px_0_#000] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
      <div class="lg:col-span-2 relative">
        <Search class="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Cari Kode Tiket (ERR-...), Email User, Endpoint, Error Code..."
          class="w-full rounded-xl border border-black bg-[#fafaf9] pl-9 pr-3 py-2 text-xs text-black placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#72a5e4]"
        />
      </div>

      <select v-model="statusFilter" class="rounded-xl border border-black bg-[#fafaf9] px-3 py-2 text-xs font-semibold text-black">
        <option value="">Semua Status</option>
        <option value="open">Open</option>
        <option value="investigating">Investigating</option>
        <option value="resolved">Resolved</option>
        <option value="ignored">Ignored</option>
      </select>

      <select v-model="severityFilter" class="rounded-xl border border-black bg-[#fafaf9] px-3 py-2 text-xs font-semibold text-black">
        <option value="">Semua Severity</option>
        <option value="critical">Critical</option>
        <option value="error">Error</option>
        <option value="warning">Warning</option>
      </select>

      <select v-model="sourceFilter" class="rounded-xl border border-black bg-[#fafaf9] px-3 py-2 text-xs font-semibold text-black">
        <option value="">Semua Source</option>
        <option value="backend">Backend API</option>
        <option value="frontend">Frontend Client</option>
      </select>

      <select v-model="roleFilter" class="rounded-xl border border-black bg-[#fafaf9] px-3 py-2 text-xs font-semibold text-black">
        <option value="">Semua Role</option>
        <option value="customer">Customer</option>
        <option value="organizer">Organizer</option>
        <option value="admin">Admin</option>
        <option value="guest">Guest</option>
      </select>
    </div>

    <!-- Logs Table -->
    <div class="rounded-2xl border-2 border-black bg-white overflow-hidden shadow-[4px_4px_0_#000]">
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b-2 border-black bg-[#fafaf9] text-[10px] font-black uppercase tracking-wider text-slate-600">
              <th class="p-3 w-9">
                <input type="checkbox" :checked="allChecked" @change="toggleSelectAll" class="rounded border-black" />
              </th>
              <th class="p-3">Tiket &amp; Waktu</th>
              <th class="p-3">Severity</th>
              <th class="p-3">User / Pelapor</th>
              <th class="p-3">Endpoint &amp; Error</th>
              <th class="p-3">Status</th>
              <th class="p-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/10 text-xs">
            <tr v-if="loading && !items.length">
              <td colspan="7" class="p-10 text-center text-slate-500">Memuat data system logs...</td>
            </tr>
            <tr v-else-if="!items.length">
              <td colspan="7" class="p-10 text-center text-slate-500">
                Belum ada log error yang sesuai filter.
              </td>
            </tr>
            <tr
              v-for="item in items"
              :key="item.id"
              class="hover:bg-[#72a5e4]/10 transition-colors align-top"
            >
              <td class="p-3">
                <input
                  type="checkbox"
                  :checked="selectedIds.includes(item.id)"
                  @change="toggleSelectOne(item.id)"
                  class="rounded border-black mt-1"
                />
              </td>
              <td class="p-3 whitespace-nowrap space-y-1">
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    @click="openTicketDetail(item)"
                    class="font-mono font-black text-xs text-black underline decoration-black/40 hover:text-[#2a65b0]"
                  >
                    {{ item.ticket_code }}
                  </button>
                  <button
                    type="button"
                    @click="copyText(item.ticket_code, item.id)"
                    class="rounded border border-black/20 p-0.5 hover:bg-black hover:text-white transition-colors"
                    title="Salin kode tiket"
                  >
                    <Check v-if="copiedKey === item.id" class="h-3 w-3 text-emerald-600" />
                    <Copy v-else class="h-3 w-3" />
                  </button>
                </div>
                <div class="text-[10px] text-slate-500 font-mono">{{ formatTimestamp(item.created_at) }}</div>
              </td>
              <td class="p-3 whitespace-nowrap space-y-1">
                <span
                  class="inline-block rounded-full border px-2 py-0.5 text-[10px] font-black uppercase"
                  :class="severityBadgeClass(item.severity)"
                >
                  {{ item.severity }}
                </span>
                <div class="text-[10px] font-mono text-slate-500 uppercase">{{ item.source }}</div>
              </td>
              <td class="p-3 min-w-[170px]">
                <div class="font-bold text-black">{{ item.user_name || (item.user_id ? 'User Terdaftar' : 'Guest') }}</div>
                <div class="text-[11px] text-slate-600 truncate max-w-[200px]">
                  {{ item.user_email || item.ip_address || '-' }}
                </div>
                <span class="inline-block mt-0.5 rounded border border-black/20 bg-slate-100 px-1.5 py-0.2 text-[9px] font-bold uppercase text-slate-700">
                  {{ item.user_role || 'guest' }}
                </span>
              </td>
              <td class="p-3 max-w-md space-y-1">
                <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  <span class="rounded bg-black text-white px-1.5 py-0.2 text-[10px] font-bold">
                    {{ item.http_method || 'API' }} {{ item.status_code ?? '' }}
                  </span>
                  <span class="text-slate-700 truncate max-w-[260px]" :title="item.path">{{ item.path }}</span>
                </div>
                <div class="font-mono text-[11px] font-bold text-rose-700">{{ item.error_code }}</div>
                <p class="text-xs text-slate-800 line-clamp-2">{{ item.message }}</p>
              </td>
              <td class="p-3 whitespace-nowrap">
                <span
                  class="inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase"
                  :class="statusBadgeClass(item.status)"
                >
                  {{ item.status }}
                </span>
              </td>
              <td class="p-3 text-right whitespace-nowrap">
                <div class="inline-flex items-center gap-1">
                  <button
                    type="button"
                    @click="openTicketDetail(item)"
                    class="inline-flex items-center gap-1 rounded-lg border border-black bg-white px-2.5 py-1 text-[11px] font-bold text-black hover:bg-[#72a5e4] transition-colors"
                  >
                    <Eye class="h-3.5 w-3.5" />
                    <span>Detail</span>
                  </button>
                  <button
                    type="button"
                    @click="handleDeleteLog(item)"
                    title="Hapus Tiket Log"
                    class="inline-flex items-center justify-center rounded-lg border border-black bg-white p-1.5 text-rose-700 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div class="flex items-center justify-between border-t border-black/15 bg-[#fafaf9] px-4 py-3 text-xs">
        <span class="text-slate-600">
          Menampilkan {{ items.length }} dari {{ pagination.total }} tiket (Halaman {{ pagination.page }} / {{ pagination.total_pages }})
        </span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="pagination.page <= 1"
            @click="loadLogs(pagination.page - 1)"
            class="rounded-lg border border-black bg-white px-3 py-1 font-bold disabled:opacity-40"
          >
            Sebelumnya
          </button>
          <button
            type="button"
            :disabled="pagination.page >= pagination.total_pages"
            @click="loadLogs(pagination.page + 1)"
            class="rounded-lg border border-black bg-white px-3 py-1 font-bold disabled:opacity-40"
          >
            Berikutnya
          </button>
        </div>
      </div>
    </div>

    <!-- Ticket Inspector Modal -->
    <Teleport to="body">
      <div
        v-if="activeDetail || loadingDetail"
        class="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
        @click.self="activeDetail = null"
      >
        <div class="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-black bg-[#fafaf9] p-5 sm:p-6 shadow-[8px_8px_0_#000] space-y-5">
          <div v-if="loadingDetail && !activeDetail" class="py-12 text-center text-sm text-slate-600">
            Memuat detail tiket error...
          </div>

          <template v-else-if="activeDetail">
            <!-- Modal Header -->
            <div class="flex items-start justify-between gap-3 border-b border-black/15 pb-4">
              <div class="space-y-1.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="rounded-full border border-black bg-[#72a5e4] px-3 py-0.5 font-mono text-xs font-black text-black">
                    {{ activeDetail.ticket_code }}
                  </span>
                  <button
                    type="button"
                    @click="copyText(activeDetail.ticket_code, 'modal-ticket')"
                    class="inline-flex items-center gap-1 rounded-lg border border-black bg-white px-2 py-0.5 text-[11px] font-bold"
                  >
                    <Check v-if="copiedKey === 'modal-ticket'" class="h-3 w-3 text-emerald-600" />
                    <Copy v-else class="h-3 w-3" />
                    <span>Salin Kode</span>
                  </button>
                  <span
                    class="rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase"
                    :class="severityBadgeClass(activeDetail.severity)"
                  >
                    {{ activeDetail.severity }}
                  </span>
                  <span
                    class="rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase"
                    :class="statusBadgeClass(activeDetail.status)"
                  >
                    {{ activeDetail.status }}
                  </span>
                </div>
                <h2 class="text-lg font-black text-black">{{ activeDetail.error_code }}</h2>
                <p class="text-xs text-slate-600 font-mono">
                  Request ID: {{ activeDetail.request_id || '-' }} • Fingerprint: {{ activeDetail.fingerprint || '-' }} • {{ formatTimestamp(activeDetail.created_at) }}
                </p>
              </div>
              <button
                type="button"
                @click="activeDetail = null"
                class="rounded-lg border border-black bg-white p-1.5 hover:bg-black hover:text-white transition-colors"
              >
                <X class="h-4 w-4" />
              </button>
            </div>

            <!-- User & Technical Grid -->
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div class="rounded-xl border border-black bg-white p-4 space-y-2">
                <h3 class="text-xs font-black uppercase tracking-wider text-black flex items-center gap-1.5">
                  <User class="h-3.5 w-3.5" />
                  <span>Identitas User Terdampak</span>
                </h3>
                <div class="text-xs space-y-1 text-slate-700">
                  <div><strong>Nama:</strong> {{ activeDetail.user_name || 'Guest / Anonim' }}</div>
                  <div><strong>Email:</strong> {{ activeDetail.user_email || '-' }}</div>
                  <div><strong>User ID:</strong> <span class="font-mono">{{ activeDetail.user_id || '-' }}</span></div>
                  <div><strong>Role:</strong> {{ activeDetail.user_role || 'guest' }}</div>
                  <div><strong>IP Address:</strong> <span class="font-mono">{{ activeDetail.ip_address || '-' }}</span></div>
                  <div class="break-all"><strong>User-Agent:</strong> {{ activeDetail.user_agent || '-' }}</div>
                </div>
              </div>

              <div class="rounded-xl border border-black bg-white p-4 space-y-2">
                <h3 class="text-xs font-black uppercase tracking-wider text-black flex items-center gap-1.5">
                  <ShieldAlert class="h-3.5 w-3.5" />
                  <span>Ringkasan Endpoint &amp; Pesan</span>
                </h3>
                <div class="text-xs space-y-1.5 text-slate-700">
                  <div>
                    <strong>Source:</strong> {{ activeDetail.source }} •
                    <span class="font-mono">{{ activeDetail.http_method || '-' }} {{ activeDetail.status_code ?? '' }}</span>
                  </div>
                  <div class="break-all"><strong>Path:</strong> <span class="font-mono">{{ activeDetail.path }}</span></div>
                  <div class="rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-rose-950 font-medium">
                    {{ activeDetail.message }}
                  </div>
                </div>
              </div>
            </div>

            <!-- Validation Details -->
            <div v-if="Array.isArray(activeDetail.details) && activeDetail.details.length" class="rounded-xl border border-black bg-white p-4 space-y-2">
              <h3 class="text-xs font-black uppercase tracking-wider text-black">Detail Validasi / Error Field</h3>
              <pre class="overflow-x-auto rounded-lg bg-slate-900 text-slate-100 p-3 text-[11px] font-mono">{{ JSON.stringify(activeDetail.details, null, 2) }}</pre>
            </div>

            <!-- Request Context & Stack Trace -->
            <div class="rounded-xl border border-black bg-white p-4 space-y-2">
              <div class="flex items-center justify-between">
                <h3 class="text-xs font-black uppercase tracking-wider text-black flex items-center gap-1.5">
                  <Terminal class="h-3.5 w-3.5" />
                  <span>Konteks Request (Tersanitasi)</span>
                </h3>
                <button
                  v-if="activeDetail.context?.stack"
                  type="button"
                  @click="showStackTrace = !showStackTrace"
                  class="rounded-lg border border-black bg-[#fafaf9] px-2.5 py-1 text-[11px] font-bold hover:bg-[#72a5e4]"
                >
                  {{ showStackTrace ? 'Sembunyikan Stack Trace' : 'Lihat Stack Trace' }}
                </button>
              </div>
              <pre v-if="showStackTrace && activeDetail.context?.stack" class="overflow-x-auto rounded-lg bg-black text-rose-300 p-3 text-[11px] font-mono whitespace-pre-wrap">{{ activeDetail.context.stack }}</pre>
              <pre class="overflow-x-auto rounded-lg bg-slate-900 text-slate-100 p-3 text-[11px] font-mono">{{ JSON.stringify({ ...activeDetail.context, stack: activeDetail.context?.stack ? '[Lihat tombol Stack Trace]' : undefined }, null, 2) }}</pre>
            </div>

            <!-- Recent Logs by Same User -->
            <div v-if="recentUserLogs.length" class="rounded-xl border border-black bg-white p-4 space-y-2">
              <h3 class="text-xs font-black uppercase tracking-wider text-black flex items-center gap-1.5">
                <Clock class="h-3.5 w-3.5" />
                <span>Riwayat Error Lain dari User Ini</span>
              </h3>
              <div class="divide-y divide-black/10">
                <button
                  v-for="rel in recentUserLogs"
                  :key="rel.id"
                  type="button"
                  @click="openTicketDetail(rel.ticket_code)"
                  class="w-full py-2 text-left flex items-center justify-between gap-3 hover:bg-slate-50 px-1 rounded"
                >
                  <div class="min-w-0">
                    <span class="font-mono font-bold text-xs text-black">{{ rel.ticket_code }}</span>
                    <span class="mx-2 text-[11px] text-rose-700 font-mono">{{ rel.error_code }}</span>
                    <p class="text-[11px] text-slate-600 truncate">{{ rel.message }}</p>
                  </div>
                  <span class="text-[10px] font-mono text-slate-500 shrink-0">{{ formatTimestamp(rel.created_at) }}</span>
                </button>
              </div>
            </div>

            <!-- Admin Triage Form -->
            <div class="rounded-xl border-2 border-black bg-white p-4 space-y-3">
              <h3 class="text-xs font-black uppercase tracking-wider text-black">Tindak Lanjut Superadmin</h3>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label class="block text-[11px] font-bold text-slate-700 mb-1">Status Tiket</label>
                  <select v-model="editStatus" class="w-full rounded-xl border border-black bg-[#fafaf9] px-3 py-2 text-xs font-bold">
                    <option value="open">Open</option>
                    <option value="investigating">Investigating</option>
                    <option value="resolved">Resolved</option>
                    <option value="ignored">Ignored</option>
                  </select>
                </div>
                <div class="sm:col-span-2">
                  <label class="block text-[11px] font-bold text-slate-700 mb-1">Catatan Penanganan Admin</label>
                  <textarea
                    v-model="editAdminNotes"
                    rows="2"
                    placeholder="Catat akar masalah atau langkah penyelesaian untuk komplain user ini..."
                    class="w-full rounded-xl border border-black bg-[#fafaf9] px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  @click="handleDeleteLog(activeDetail)"
                  class="inline-flex items-center gap-1.5 rounded-xl border border-black bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 class="h-3.5 w-3.5" /> Hapus Tiket
                </button>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    @click="activeDetail = null"
                    class="rounded-xl border border-black bg-white px-4 py-2 text-xs font-bold"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    :disabled="savingTriage"
                    @click="saveTriage"
                    class="rounded-xl border-2 border-black bg-[#72a5e4] px-4 py-2 text-xs font-black text-black shadow-[3px_3px_0_#000] disabled:opacity-50"
                  >
                    {{ savingTriage ? 'Menyimpan...' : 'Simpan Status Tiket' }}
                  </button>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </Teleport>

    <!-- Modal: Catat Insiden Manual -->
    <Teleport to="body">
      <div
        v-if="showCreateLogModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        @click.self="showCreateLogModal = false"
      >
        <div class="w-full max-w-lg rounded-2xl border-2 border-black bg-[#fafaf9] p-6 shadow-[6px_6px_0_#000] space-y-4 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between border-b border-black/15 pb-3">
            <h3 class="text-base font-black text-black">Catat Insiden / Error Tiket Manual</h3>
            <button type="button" @click="showCreateLogModal = false" class="rounded-lg border border-black bg-white p-1">
              <X class="h-4 w-4" />
            </button>
          </div>
          <form @submit.prevent="handleCreateManualLog" class="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label class="block font-bold text-black mb-1">Severity</label>
              <select v-model="createLogForm.severity" class="w-full rounded-xl border border-black bg-white px-3 py-2 font-semibold">
                <option value="critical">Critical</option>
                <option value="error">Error</option>
                <option value="warning">Warning</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Source</label>
              <select v-model="createLogForm.source" class="w-full rounded-xl border border-black bg-white px-3 py-2 font-semibold">
                <option value="backend">Backend</option>
                <option value="frontend">Frontend</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Error Code *</label>
              <input v-model="createLogForm.error_code" required class="w-full rounded-xl border border-black bg-white px-3 py-2 font-mono uppercase" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">HTTP Status / Method</label>
              <div class="grid grid-cols-2 gap-2">
                <input v-model="createLogForm.http_method" placeholder="MANUAL" class="w-full rounded-xl border border-black bg-white px-2.5 py-2 font-mono" />
                <input v-model.number="createLogForm.status_code" type="number" min="0" max="999" class="w-full rounded-xl border border-black bg-white px-2.5 py-2 font-mono" />
              </div>
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-black mb-1">Path / Halaman *</label>
              <input v-model="createLogForm.path" required placeholder="/checkout/event-x" class="w-full rounded-xl border border-black bg-white px-3 py-2 font-mono" />
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-black mb-1">Pesan Insiden *</label>
              <textarea v-model="createLogForm.message" rows="2" required placeholder="Ringkasan keluhan user atau kendala teknis..." class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Nama User (Opsional)</label>
              <input v-model="createLogForm.user_name" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Email User (Opsional)</label>
              <input v-model="createLogForm.user_email" type="email" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-black mb-1">Role User &amp; Catatan Admin</label>
              <div class="grid grid-cols-3 gap-2">
                <select v-model="createLogForm.user_role" class="rounded-xl border border-black bg-white px-3 py-2 font-semibold">
                  <option value="customer">Customer</option>
                  <option value="organizer">Organizer</option>
                  <option value="admin">Admin</option>
                </select>
                <input v-model="createLogForm.admin_notes" placeholder="Catatan awal investigasi..." class="col-span-2 rounded-xl border border-black bg-white px-3 py-2" />
              </div>
            </div>
            <div class="col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" @click="showCreateLogModal = false" class="rounded-full border border-black bg-white px-4 py-2 font-bold">Batal</button>
              <button type="submit" :disabled="savingCreateLog" class="rounded-full border-2 border-black bg-[#72a5e4] px-5 py-2 font-black text-black">
                {{ savingCreateLog ? 'Menyimpan...' : 'Buat Tiket Error' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </div>
</template>
