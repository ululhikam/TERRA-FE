<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import { useToastStore } from '@/stores/toast'
import { useConfirmStore } from '@/stores/confirm'
import { formatRupiah as formatCurrency, formatDateTime, safeHttpUrl, sanitizeCsvCell } from '@/utils/formatters'
import { CheckCircle2, XCircle, Sliders, Tag, Layers, Receipt, Percent, Plus, Pencil, Trash2, X, Search, Download, BarChart3 } from 'lucide-vue-next'

const store = useEventWorkspaceStore()
const toast = useToastStore()
const confirmStore = useConfirmStore()

const activeTab = ref('transactions') // 'transactions' | 'platform_fees' | 'plans' | 'promos' | 'audit'
const overview = ref({
  plans: [],
  bundles: [],
  promos: [],
  transactions: [],
  subscriptions: [],
  audit_logs: [],
  platform_fee_config: { ticketing_admin_fee_percent: 5 },
  platform_fee_by_event: [],
  platform_fee_transactions: [],
  stats: {
    total_paid_revenue_idr: 0,
    paid_transactions_count: 0,
    waiting_verification_count: 0,
    total_platform_fee_idr: 0,
    paid_ticket_orders_count: 0
  }
})
const feeEventFilter = ref('all')
const feeSearchQuery = ref('')
const loading = ref(true)
const savingPlan = ref('')
const feePercentInput = ref(5)
const savingFee = ref(false)
const feePresets = [0, 2.5, 3, 5, 7.5, 10]

const simulatedFeeAmount = computed(() => {
  const pct = Math.min(50, Math.max(0, Number(feePercentInput.value || 0)))
  return Math.round((100000 * pct) / 100)
})

const filteredFeeByEvent = computed(() => {
  const q = feeSearchQuery.value.trim().toLowerCase()
  return (overview.value.platform_fee_by_event || []).filter((item) => {
    if (feeEventFilter.value !== 'all' && item.event_id !== feeEventFilter.value) return false
    if (!q) return true
    return [item.event_title, item.organization_name, item.event_id]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q))
  })
})

const filteredFeeTransactions = computed(() => {
  const q = feeSearchQuery.value.trim().toLowerCase()
  return (overview.value.platform_fee_transactions || []).filter((tx) => {
    if (feeEventFilter.value !== 'all' && tx.event_id !== feeEventFilter.value) return false
    if (!q) return true
    return [
      tx.order_number,
      tx.user_name,
      tx.user_email,
      tx.user_phone,
      tx.event_title,
      tx.organization_name,
      tx.ticket_name
    ]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q))
  })
})

function exportPlatformFeeCsv() {
  const list = filteredFeeTransactions.value
  if (!list.length) {
    toast.info('Tidak ada transaksi biaya admin yang sesuai filter.')
    return
  }
  const rows = [
    [
      'No Order',
      'Waktu Transaksi',
      'Event',
      'Organisasi',
      'Nama Pembeli',
      'Email Pembeli',
      'No HP',
      'Jenis Tiket',
      'Qty',
      'Subtotal Tiket (IDR)',
      'Biaya Admin (%)',
      'Biaya Admin (IDR)',
      'Total Dibayar (IDR)',
      'Metode',
      'Status'
    ],
    ...list.map((tx) => [
      tx.order_number,
      tx.paid_at || tx.created_at,
      tx.event_title,
      tx.organization_name,
      tx.user_name,
      tx.user_email,
      tx.user_phone,
      tx.ticket_name,
      tx.quantity,
      tx.subtotal,
      tx.platform_fee_percent,
      tx.platform_fee,
      tx.total,
      tx.payment_method,
      tx.payment_status
    ])
  ]
  const csv = rows.map((row) => row.map(sanitizeCsvCell).join(',')).join('\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `terra-biaya-admin-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
  toast.success(`${list.length} transaksi biaya admin diekspor ke CSV.`)
}

const newPromo = reactive({
  id: '',
  code: '',
  name: '',
  promo_type: 'promo',
  discount_type: 'percent',
  discount_value: 20,
  requires_verification: false,
  max_redemptions: '',
  is_active: true
})

const newBundle = reactive({
  id: '',
  code: '',
  name: '',
  plan_code: 'pro',
  event_quota: 3,
  bundle_price_idr: 299000,
  description: '',
  is_active: true
})

const showInvoiceModal = ref(false)
const savingInvoice = ref(false)
const invoiceForm = reactive({
  organization_id: '',
  plan_code: 'monthly_50k',
  plan_name: 'TERRA Studio Subscribe',
  final_amount_idr: 50000,
  status: 'Paid',
  admin_notes: ''
})

const showPlanModal = ref(false)
const savingNewPlan = ref(false)
const planForm = reactive({
  code: '',
  name: '',
  tagline: '',
  description: '',
  price_idr: 50000,
  max_active_events: 10,
  max_participants: 1000,
  max_team_members: 10,
  max_storage_mb: 500,
  trial_days: 0,
  community_discount_pct: 0,
  is_active: true
})

async function loadOverview() {
  loading.value = true
  try {
    const res = await store.fetchAdminPricingOverview()
    if (res) {
      overview.value = res
      if (res.platform_fee_config?.ticketing_admin_fee_percent !== undefined) {
        feePercentInput.value = Number(res.platform_fee_config.ticketing_admin_fee_percent)
      }
    }
  } catch (err) {
    toast.error(err?.message || 'Gagal memuat konsol pricing admin.')
  } finally {
    loading.value = false
  }
}

async function savePlatformFee() {
  const pct = Number(feePercentInput.value)
  if (!Number.isFinite(pct) || pct < 0 || pct > 50) {
    toast.error('Persentase biaya admin platform harus berada di antara 0% sampai 50%.')
    return
  }
  const ok = await confirmStore.open({
    title: 'Ubah Biaya Admin Platform?',
    message: `Biaya admin tiketing untuk checkout baru akan diatur menjadi ${pct}%. Pesanan lama tidak berubah.`,
    confirmText: 'Ya, Simpan Fee',
    cancelText: 'Batal'
  })
  if (!ok) return
  savingFee.value = true
  try {
    const updated = await store.adminUpdatePlatformFee(pct)
    toast.success(`Biaya admin platform tiketing diubah menjadi ${updated?.ticketing_admin_fee_percent ?? pct}%.`)
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan biaya admin platform.')
  } finally {
    savingFee.value = false
  }
}

onMounted(loadOverview)

async function verifyTx(tx, status) {
  let adminNotes = 'Pembayaran valid & paket diaktifkan Admin.'
  if (status === 'Paid') {
    const ok = await confirmStore.open({
      title: 'Verifikasi Pembayaran Valid?',
      message: `Tandai invoice ${tx.invoice_number} sebagai Paid dan aktifkan entitlement organisasi terkait?`,
      confirmText: 'Ya, Valid (Paid)',
      cancelText: 'Batal'
    })
    if (!ok) return
  } else if (status === 'Rejected') {
    const reason = await confirmStore.prompt({
      title: 'Tolak Bukti Pembayaran?',
      message: `Masukkan alasan penolakan untuk invoice ${tx.invoice_number}.`,
      inputLabel: 'Alasan Penolakan',
      inputPlaceholder: 'Contoh: Nominal transfer tidak sesuai atau bukti transaksi tidak terbaca.',
      inputRequired: true,
      tone: 'danger',
      confirmText: 'Tolak Transaksi',
      cancelText: 'Batal'
    })
    if (reason === null) return
    adminNotes = reason
  }
  try {
    await store.adminVerifyBillingTransaction(tx.id, {
      status,
      admin_notes: adminNotes
    })
    toast.success(`Invoice ${tx.invoice_number} diperbarui ke ${status}.`)
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal memverifikasi transaksi.')
  }
}

function openCreateInvoice() {
  invoiceForm.organization_id = store.organizations?.[0]?.id || ''
  const defaultPlan = overview.value.plans?.[0]
  invoiceForm.plan_code = defaultPlan?.code || 'monthly_50k'
  invoiceForm.plan_name = defaultPlan?.name || 'TERRA Studio Subscribe'
  invoiceForm.final_amount_idr = Number(defaultPlan?.price_idr ?? 50000)
  invoiceForm.status = 'Paid'
  invoiceForm.admin_notes = 'Dicatat manual oleh Superadmin'
  showInvoiceModal.value = true
}

function onInvoicePlanChange() {
  const matched = (overview.value.plans || []).find((p) => p.code === invoiceForm.plan_code)
  if (matched) {
    invoiceForm.plan_name = matched.name
    invoiceForm.final_amount_idr = Number(matched.price_idr || 0)
  }
}

async function handleCreateInvoice() {
  if (!invoiceForm.organization_id) {
    toast.error('Organisasi wajib dipilih.')
    return
  }
  if (Number(invoiceForm.final_amount_idr) < 0 || !Number.isFinite(Number(invoiceForm.final_amount_idr))) {
    toast.error('Nominal transaksi tidak boleh negatif.')
    return
  }
  savingInvoice.value = true
  try {
    const org = (store.organizations || []).find((o) => o.id === invoiceForm.organization_id)
    await store.adminCreateBillingTransaction({
      organization_id: invoiceForm.organization_id,
      organizer_id: org?.created_by || undefined,
      plan_code: invoiceForm.plan_code.trim() || 'monthly_50k',
      plan_name: invoiceForm.plan_name.trim() || 'TERRA Studio Subscribe',
      final_amount_idr: Number(invoiceForm.final_amount_idr),
      status: invoiceForm.status,
      admin_notes: invoiceForm.admin_notes.trim() || undefined
    })
    toast.success('Transaksi billing manual berhasil dibuat.')
    showInvoiceModal.value = false
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal membuat transaksi billing.')
  } finally {
    savingInvoice.value = false
  }
}

async function handleDeleteTx(tx) {
  const ok = await confirmStore.open({
    title: 'Hapus Transaksi Billing?',
    message: `Invoice ${tx.invoice_number} akan dihapus permanen dari riwayat billing admin.`,
    confirmText: 'Hapus Transaksi',
    cancelText: 'Batal',
    tone: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeleteBillingTransaction(tx.id)
    toast.success(`Invoice ${tx.invoice_number} berhasil dihapus.`)
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus transaksi.')
  }
}

async function savePlanConfig(plan) {
  const ok = await confirmStore.open({
    title: 'Simpan Konfigurasi Paket?',
    message: `Perubahan harga dan kuota paket "${plan.name}" akan langsung berlaku untuk paket ini.`,
    confirmText: 'Ya, Simpan',
    cancelText: 'Batal'
  })
  if (!ok) return
  savingPlan.value = plan.code
  try {
    await store.adminUpdatePricingPlan(plan.code, {
      price_idr: Number(plan.price_idr),
      max_active_events: Number(plan.max_active_events),
      max_participants: Number(plan.max_participants),
      max_team_members: Number(plan.max_team_members),
      max_storage_mb: Number(plan.max_storage_mb),
      trial_days: Number(plan.trial_days || 0),
      early_access_price_idr: plan.early_access_price_idr === '' || plan.early_access_price_idr === null ? null : Number(plan.early_access_price_idr),
      community_discount_pct: Number(plan.community_discount_pct || 0),
      is_active: Boolean(plan.is_active)
    })
    toast.success(`Konfigurasi paket ${plan.name} berhasil disimpan.`)
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan konfigurasi paket.')
  } finally {
    savingPlan.value = ''
  }
}

function openCreatePlan() {
  planForm.code = ''
  planForm.name = ''
  planForm.tagline = ''
  planForm.description = ''
  planForm.price_idr = 50000
  planForm.max_active_events = 10
  planForm.max_participants = 1000
  planForm.max_team_members = 10
  planForm.max_storage_mb = 500
  planForm.trial_days = 0
  planForm.community_discount_pct = 0
  planForm.is_active = true
  showPlanModal.value = true
}

async function handleCreatePlan() {
  if (planForm.code.trim().length < 2) {
    toast.error('Kode paket minimal 2 karakter.')
    return
  }
  if (planForm.name.trim().length < 2) {
    toast.error('Nama paket minimal 2 karakter.')
    return
  }
  if (Number(planForm.price_idr) < 0) {
    toast.error('Harga paket tidak boleh negatif.')
    return
  }
  savingNewPlan.value = true
  try {
    await store.adminCreatePricingPlan({
      code: planForm.code.trim().toLowerCase().replace(/\s+/g, '_'),
      name: planForm.name.trim(),
      tagline: planForm.tagline.trim() || undefined,
      description: planForm.description.trim() || undefined,
      price_idr: Number(planForm.price_idr),
      max_active_events: Number(planForm.max_active_events),
      max_participants: Number(planForm.max_participants),
      max_team_members: Number(planForm.max_team_members),
      max_storage_mb: Number(planForm.max_storage_mb),
      trial_days: Number(planForm.trial_days || 0),
      community_discount_pct: Number(planForm.community_discount_pct || 0),
      is_active: Boolean(planForm.is_active)
    })
    toast.success(`Paket "${planForm.name.trim()}" berhasil ditambahkan.`)
    showPlanModal.value = false
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal membuat paket baru.')
  } finally {
    savingNewPlan.value = false
  }
}

async function handleDeletePlan(plan) {
  if (plan.code === 'monthly_50k') {
    toast.error('Paket default monthly_50k tidak dapat dihapus.')
    return
  }
  const ok = await confirmStore.open({
    title: 'Hapus Paket Langganan?',
    message: `Paket "${plan.name}" (${plan.code}) akan dihapus permanen. Lanjutkan?`,
    confirmText: 'Hapus Paket',
    cancelText: 'Batal',
    tone: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeletePricingPlan(plan.code)
    toast.success(`Paket "${plan.name}" berhasil dihapus.`)
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus paket.')
  }
}

function resetPromoForm() {
  newPromo.id = ''
  newPromo.code = ''
  newPromo.name = ''
  newPromo.promo_type = 'promo'
  newPromo.discount_type = 'percent'
  newPromo.discount_value = 20
  newPromo.requires_verification = false
  newPromo.max_redemptions = ''
  newPromo.is_active = true
}

function startEditPromo(prm) {
  newPromo.id = prm.id
  newPromo.code = prm.code || ''
  newPromo.name = prm.name || ''
  newPromo.promo_type = prm.promo_type || 'promo'
  newPromo.discount_type = prm.discount_type || 'percent'
  newPromo.discount_value = Number(prm.discount_value || 1)
  newPromo.requires_verification = Boolean(prm.requires_verification)
  newPromo.max_redemptions = prm.max_redemptions ?? ''
  newPromo.is_active = prm.is_active !== false
}

async function handleCreatePromo() {
  if (newPromo.code.trim().length < 2) {
    toast.error('Kode promo minimal 2 karakter.')
    return
  }
  if (newPromo.name.trim().length < 2) {
    toast.error('Nama program promo minimal 2 karakter.')
    return
  }
  if (Number(newPromo.discount_value) < 1) {
    toast.error('Nilai diskon minimal 1.')
    return
  }
  try {
    const payload = {
      code: newPromo.code.trim().toUpperCase(),
      name: newPromo.name.trim(),
      promo_type: newPromo.promo_type,
      discount_type: newPromo.discount_type,
      discount_value: Number(newPromo.discount_value),
      requires_verification: Boolean(newPromo.requires_verification),
      max_redemptions: newPromo.max_redemptions ? Number(newPromo.max_redemptions) : null,
      is_active: Boolean(newPromo.is_active)
    }
    if (newPromo.id) {
      await store.adminUpdatePromo(newPromo.id, payload)
      toast.success(`Kode promo ${payload.code} diperbarui.`)
    } else {
      await store.adminSavePromo(payload)
      toast.success(`Kode promo ${payload.code} disimpan.`)
    }
    resetPromoForm()
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan kode promo.')
  }
}

async function handleDeletePromo(prm) {
  const ok = await confirmStore.open({
    title: 'Hapus Kode Promo?',
    message: `Kode promo "${prm.code}" (${prm.name}) akan dihapus permanen.`,
    confirmText: 'Hapus Promo',
    cancelText: 'Batal',
    tone: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeletePromo(prm.id)
    toast.success(`Kode promo ${prm.code} dihapus.`)
    if (newPromo.id === prm.id) resetPromoForm()
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus kode promo.')
  }
}

function resetBundleForm() {
  newBundle.id = ''
  newBundle.code = ''
  newBundle.name = ''
  newBundle.plan_code = 'pro'
  newBundle.event_quota = 3
  newBundle.bundle_price_idr = 299000
  newBundle.description = ''
  newBundle.is_active = true
}

function startEditBundle(bnd) {
  newBundle.id = bnd.id
  newBundle.code = bnd.code || ''
  newBundle.name = bnd.name || ''
  newBundle.plan_code = bnd.plan_code || 'pro'
  newBundle.event_quota = Number(bnd.event_quota || 2)
  newBundle.bundle_price_idr = Number(bnd.bundle_price_idr || 0)
  newBundle.description = bnd.description || ''
  newBundle.is_active = bnd.is_active !== false
}

async function handleCreateBundle() {
  if (newBundle.code.trim().length < 2) {
    toast.error('Kode bundle minimal 2 karakter.')
    return
  }
  if (newBundle.name.trim().length < 2) {
    toast.error('Nama bundle minimal 2 karakter.')
    return
  }
  if (Number(newBundle.event_quota) < 2) {
    toast.error('Kuota event bundle minimal 2.')
    return
  }
  try {
    const payload = {
      code: newBundle.code.trim(),
      name: newBundle.name.trim(),
      plan_code: newBundle.plan_code,
      event_quota: Number(newBundle.event_quota),
      bundle_price_idr: Number(newBundle.bundle_price_idr),
      description: newBundle.description.trim() || undefined,
      is_active: Boolean(newBundle.is_active)
    }
    if (newBundle.id) {
      await store.adminUpdateBundle(newBundle.id, payload)
      toast.success(`Paket bundle ${payload.name} diperbarui.`)
    } else {
      await store.adminSaveBundle(payload)
      toast.success(`Paket bundle ${payload.name} disimpan.`)
    }
    resetBundleForm()
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal menyimpan bundle.')
  }
}

async function handleDeleteBundle(bnd) {
  const ok = await confirmStore.open({
    title: 'Hapus Paket Bundle?',
    message: `Bundle "${bnd.name}" (${bnd.code}) akan dihapus permanen.`,
    confirmText: 'Hapus Bundle',
    cancelText: 'Batal',
    tone: 'danger'
  })
  if (!ok) return
  try {
    await store.adminDeleteBundle(bnd.id)
    toast.success(`Paket bundle ${bnd.name} dihapus.`)
    if (newBundle.id === bnd.id) resetBundleForm()
    await loadOverview()
  } catch (err) {
    toast.error(err?.message || 'Gagal menghapus bundle.')
  }
}
</script>

<template>
  <div class="space-y-6 min-h-[calc(100vh-6rem)]">
    <div class="space-y-1">
      <span class="text-[9px] font-bold uppercase tracking-widest text-slate-500 block">
        REVENUE &amp; ENTITLEMENTS
      </span>
      <h1 class="text-3xl font-bold text-black font-sans">Pricing, Billing &amp; Verifikasi Pembayaran</h1>
      <p class="text-xs text-slate-500">
        Atur harga, kuota, modul, promo, bundle, serta verifikasi bukti pembayaran manual Organizer secara dinamis tanpa ubah kode.
      </p>
    </div>

    <!-- Stats Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="rounded-2xl border border-black bg-[#72a5e4] p-5 space-y-1">
        <span class="text-[10px] font-bold uppercase tracking-wider text-black">PENDAPATAN LANGGANAN PAID</span>
        <p class="text-2xl font-black text-black">{{ formatCurrency(overview.stats.total_paid_revenue_idr) }}</p>
      </div>
      <button
        type="button"
        @click="activeTab = 'platform_fees'"
        class="text-left rounded-2xl border-2 border-black bg-[#fafaf9] p-5 space-y-1 shadow-[3px_3px_0_#000] hover:-translate-y-0.5 transition-transform cursor-pointer"
      >
        <span class="text-[10px] font-bold uppercase tracking-wider text-black">BIAYA ADMIN TIKET TERKUMPUL</span>
        <p class="text-2xl font-black text-black">{{ formatCurrency(overview.stats.total_platform_fee_idr || 0) }}</p>
        <p class="text-[11px] text-slate-600">
          {{ overview.stats.paid_ticket_orders_count || 0 }} order berbayar • <span class="font-bold underline">Lihat Rincian &rarr;</span>
        </p>
      </button>
      <div class="rounded-2xl border border-black bg-white p-5 space-y-1">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">MENUNGGU VERIFIKASI</span>
        <p class="text-2xl font-black text-black">{{ overview.stats.waiting_verification_count }} transaksi</p>
      </div>
      <div class="rounded-2xl border border-black bg-white p-5 space-y-1">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400">EVENT TERDAFTAR ENTITLEMENT</span>
        <p class="text-2xl font-black text-black">{{ overview.subscriptions.length }} event</p>
      </div>
    </div>

    <!-- Ticketing Platform Admin Fee Control -->
    <div class="rounded-2xl border-2 border-black bg-white p-5 sm:p-6 shadow-[4px_4px_0_#000] grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
      <div class="lg:col-span-7 space-y-2.5">
        <div class="flex items-center gap-2">
          <span class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-black bg-[#72a5e4]">
            <Percent class="h-4 w-4 text-black" />
          </span>
          <div>
            <span class="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">MONETISASI TIKETING</span>
            <h2 class="text-base font-black text-black">Biaya Admin Platform Tiketing (%)</h2>
          </div>
        </div>
        <p class="text-xs text-slate-600 leading-relaxed">
          Biaya admin otomatis ditambahkan pada checkout tiket berbayar (tiket gratis tetap Rp 0) dan dicatat terpisah dari pendapatan bersih Organizer. Pesanan lama tetap menggunakan persentase saat checkout dibuat.
        </p>
        <div class="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            v-for="preset in feePresets"
            :key="preset"
            type="button"
            @click="feePercentInput = preset"
            class="rounded-full border border-black px-3 py-1 text-[11px] font-bold cursor-pointer transition-colors"
            :class="Number(feePercentInput) === preset ? 'bg-[#72a5e4] text-black' : 'bg-[#fafaf9] text-slate-700 hover:bg-slate-100'"
          >
            {{ preset === 0 ? '0% (Gratis Fee)' : `${preset}%` }}
          </button>
        </div>
      </div>

      <div class="lg:col-span-5 rounded-xl border border-black bg-[#fafaf9] p-4 space-y-3">
        <div class="flex items-end gap-2.5">
          <div class="flex-1">
            <label class="block text-[11px] font-bold text-black mb-1">Persentase Biaya Admin (%)</label>
            <input
              v-model.number="feePercentInput"
              type="number"
              min="0"
              max="50"
              step="0.1"
              class="w-full rounded-xl border border-black bg-white px-3 py-2 font-mono text-sm font-black text-black"
            />
          </div>
          <button
            type="button"
            :disabled="savingFee"
            @click="savePlatformFee"
            class="rounded-xl border-2 border-black bg-black px-4 py-2 text-xs font-black text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {{ savingFee ? 'Menyimpan...' : 'Simpan Fee' }}
          </button>
        </div>
        <div class="rounded-lg border border-black/20 bg-white px-3 py-2 text-[11px] space-y-1">
          <div class="flex justify-between text-slate-600">
            <span>Simulasi Tiket Organizer</span>
            <span class="font-mono font-bold text-black">Rp 100.000</span>
          </div>
          <div class="flex justify-between text-slate-600">
            <span>Biaya Admin Platform ({{ Number(feePercentInput || 0) }}%)</span>
            <span class="font-mono font-bold text-black">+ {{ formatCurrency(simulatedFeeAmount) }}</span>
          </div>
          <div class="flex justify-between border-t border-black/15 pt-1 font-black text-black">
            <span>Total Dibayar Pembeli</span>
            <span class="font-mono">{{ formatCurrency(100000 + simulatedFeeAmount) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Navigation Tabs -->
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        @click="activeTab = 'transactions'"
        class="rounded-full border border-black px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        :class="activeTab === 'transactions' ? 'bg-black text-white' : 'bg-white text-black'"
      >
        <Receipt class="h-3.5 w-3.5" /> Transaksi &amp; Verifikasi ({{ overview.transactions.length }})
      </button>
      <button
        type="button"
        @click="activeTab = 'platform_fees'"
        class="rounded-full border border-black px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        :class="activeTab === 'platform_fees' ? 'bg-black text-white' : 'bg-[#72a5e4]/25 text-black'"
      >
        <BarChart3 class="h-3.5 w-3.5" /> Rincian Biaya Admin ({{ (overview.platform_fee_transactions || []).length }})
      </button>
      <button
        type="button"
        @click="activeTab = 'plans'"
        class="rounded-full border border-black px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        :class="activeTab === 'plans' ? 'bg-black text-white' : 'bg-white text-black'"
      >
        <Sliders class="h-3.5 w-3.5" /> Paket &amp; Kuota ({{ overview.plans.length }})
      </button>
      <button
        type="button"
        @click="activeTab = 'promos'"
        class="rounded-full border border-black px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        :class="activeTab === 'promos' ? 'bg-black text-white' : 'bg-white text-black'"
      >
        <Tag class="h-3.5 w-3.5" /> Promo &amp; Bundle
      </button>
      <button
        type="button"
        @click="activeTab = 'audit'"
        class="rounded-full border border-black px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        :class="activeTab === 'audit' ? 'bg-black text-white' : 'bg-white text-black'"
      >
        <Layers class="h-3.5 w-3.5" /> Audit &amp; Distribusi Event
      </button>
    </div>

    <!-- TAB 1: TRANSACTIONS & VERIFICATION -->
    <div v-if="activeTab === 'transactions'" class="rounded-2xl border border-black bg-white overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-black/15 px-5 py-3.5 bg-[#fafaf9]">
        <div>
          <h3 class="text-sm font-black text-black">Transaksi &amp; Verifikasi Billing</h3>
          <p class="text-[11px] text-slate-500">Verifikasi bukti transfer manual Organizer atau catat invoice billing langsung dari konsol admin.</p>
        </div>
        <button
          type="button"
          @click="openCreateInvoice"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-4 py-1.5 text-xs font-bold text-black hover:bg-[#5c93d9] cursor-pointer"
        >
          <Plus class="h-3.5 w-3.5" /> Buat Invoice Manual
        </button>
      </div>
      <div class="overflow-x-auto">
        <table class="min-w-full text-left text-xs">
          <thead class="bg-[#72a5e4]/25 border-b border-black text-[10px] font-bold uppercase text-black">
            <tr>
              <th class="px-5 py-3">INVOICE</th>
              <th class="px-5 py-3">ORGANISASI / EVENT</th>
              <th class="px-5 py-3">PAKET &amp; PROMO</th>
              <th class="px-5 py-3">NOMINAL</th>
              <th class="px-5 py-3">STATUS</th>
              <th class="px-5 py-3 text-right">VERIFIKASI</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-black/10">
            <tr v-for="tx in overview.transactions" :key="tx.id" class="hover:bg-[#fafaf9]">
              <td class="px-5 py-3.5 font-mono font-bold text-black">
                {{ tx.invoice_number }}
                <div class="text-[10px] font-sans font-normal text-slate-500">{{ formatDateTime(tx.created_at) }}</div>
              </td>
              <td class="px-5 py-3.5">
                <div class="font-bold text-black">{{ tx.organization?.name || tx.organization_id }}</div>
                <div class="text-[11px] text-slate-500">{{ tx.event?.title || tx.target_type }}</div>
                <div v-if="tx.community_org_proof" class="text-[10px] text-blue-700 font-semibold">
                  Komunitas: {{ tx.community_org_proof }}
                </div>
              </td>
              <td class="px-5 py-3.5">
                <span class="font-bold text-black">{{ tx.plan_name }}</span>
                <div v-if="tx.promo_code" class="text-[10px] font-mono text-emerald-700">Promo: {{ tx.promo_code }}</div>
                <a
                  v-if="safeHttpUrl(tx.payment_proof_url)"
                  :href="safeHttpUrl(tx.payment_proof_url)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-[10px] font-bold underline text-black block mt-0.5"
                >
                  Lihat Bukti Transfer ↗
                </a>
              </td>
              <td class="px-5 py-3.5 font-bold text-black">{{ formatCurrency(tx.final_amount_idr) }}</td>
              <td class="px-5 py-3.5">
                <span
                  class="rounded-full border border-black px-2.5 py-0.5 text-[10px] font-bold"
                  :class="tx.status === 'Paid' ? 'bg-[#72a5e4] text-black' : tx.status === 'Rejected' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'"
                >
                  {{ tx.status }}
                </span>
              </td>
              <td class="px-5 py-3.5 text-right">
                <div class="inline-flex gap-1.5">
                  <button
                    v-if="tx.status !== 'Paid'"
                    type="button"
                    @click="verifyTx(tx, 'Paid')"
                    class="rounded-full border border-black bg-[#72a5e4] px-3 py-1 text-[11px] font-bold text-black hover:bg-[#5c93d9] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 class="h-3 w-3" /> Valid (Paid)
                  </button>
                  <button
                    v-if="['Pending', 'Waiting Verification'].includes(tx.status)"
                    type="button"
                    @click="verifyTx(tx, 'Rejected')"
                    class="rounded-full border border-black bg-white px-3 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle class="h-3 w-3" /> Tolak
                  </button>
                  <button
                    type="button"
                    @click="handleDeleteTx(tx)"
                    title="Hapus Transaksi"
                    class="rounded-full border border-black bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 class="h-3 w-3" />
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!overview.transactions.length">
              <td colspan="6" class="px-5 py-8 text-center text-slate-500">Belum ada transaksi masuk.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- TAB 2: PLANS CONFIGURATION -->
    <div v-else-if="activeTab === 'plans'" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black bg-white px-5 py-3.5">
        <div>
          <h3 class="text-sm font-black text-black">Paket &amp; Kuota Langganan</h3>
          <p class="text-[11px] text-slate-500">Buat paket baru, ubah kuota/harga, atau hapus paket kustom.</p>
        </div>
        <button
          type="button"
          @click="openCreatePlan"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-4 py-1.5 text-xs font-bold text-black hover:bg-[#5c93d9] cursor-pointer"
        >
          <Plus class="h-3.5 w-3.5" /> Tambah Paket
        </button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
      <div
        v-for="plan in overview.plans"
        :key="plan.code"
        class="rounded-2xl border-2 border-black bg-white p-5 space-y-4 text-xs"
      >
        <div class="flex items-center justify-between border-b border-black/15 pb-3">
          <div>
            <span class="font-mono text-[10px] font-bold uppercase text-slate-400">{{ plan.code }}</span>
            <h3 class="text-lg font-black text-black">{{ plan.name }}</h3>
          </div>
          <div class="flex items-center gap-3">
            <label class="inline-flex items-center gap-2 font-bold cursor-pointer">
              <input v-model="plan.is_active" type="checkbox" />
              <span>Aktif</span>
            </label>
            <button
              v-if="plan.code !== 'monthly_50k'"
              type="button"
              @click="handleDeletePlan(plan)"
              title="Hapus Paket"
              class="rounded-full border border-black bg-white p-1.5 text-rose-700 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="font-bold text-black block mb-1">Harga Normal (IDR)</label>
            <input v-model.number="plan.price_idr" type="number" min="0" class="w-full rounded-lg border border-black p-2" />
          </div>
          <div>
            <label class="font-bold text-black block mb-1">Harga Early Access (IDR)</label>
            <input v-model="plan.early_access_price_idr" type="number" min="0" placeholder="Kosongkan jika nonaktif" class="w-full rounded-lg border border-black p-2" />
          </div>
          <div>
            <label class="font-bold text-black block mb-1">Maks. Peserta / Event</label>
            <input v-model.number="plan.max_participants" type="number" min="1" class="w-full rounded-lg border border-black p-2" />
          </div>
          <div>
            <label class="font-bold text-black block mb-1">Maks. Panitia / Tim</label>
            <input v-model.number="plan.max_team_members" type="number" min="1" class="w-full rounded-lg border border-black p-2" />
          </div>
          <div>
            <label class="font-bold text-black block mb-1">Maks. Event Aktif Org</label>
            <input v-model.number="plan.max_active_events" type="number" min="1" class="w-full rounded-lg border border-black p-2" />
          </div>
          <div>
            <label class="font-bold text-black block mb-1">Storage (MB) &amp; Diskon Komunitas (%)</label>
            <div class="grid grid-cols-2 gap-2">
              <input v-model.number="plan.max_storage_mb" type="number" min="10" class="w-full rounded-lg border border-black p-2" />
              <input v-model.number="plan.community_discount_pct" type="number" min="0" max="90" class="w-full rounded-lg border border-black p-2" />
            </div>
          </div>
          <div>
            <label class="font-bold text-black block mb-1">Masa Free Trial (Hari)</label>
            <input v-model.number="plan.trial_days" type="number" min="0" max="90" class="w-full rounded-lg border border-black p-2" />
          </div>
          <div class="flex items-end">
            <button
              type="button"
              @click="savePlanConfig(plan)"
              :disabled="savingPlan === plan.code"
              class="w-full rounded-full bg-black py-2.5 font-bold text-white hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              {{ savingPlan === plan.code ? 'Menyimpan...' : 'Simpan Konfigurasi' }}
            </button>
          </div>
        </div>
      </div>
      </div>
    </div>

    <!-- TAB 3: PROMOS & BUNDLES -->
    <div v-else-if="activeTab === 'promos'" class="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
      <div class="rounded-2xl border border-black bg-white p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-black">
            {{ newPromo.id ? `Edit Promo: ${newPromo.code}` : 'Kelola Kode Promo & Komunitas' }}
          </h3>
          <button
            v-if="newPromo.id"
            type="button"
            @click="resetPromoForm"
            class="rounded-full border border-black px-3 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Batal Edit
          </button>
        </div>
        <form @submit.prevent="handleCreatePromo" class="grid grid-cols-2 gap-2.5">
          <input v-model="newPromo.code" required placeholder="KODE (mis: HIMATEK30)" class="rounded-lg border border-black p-2 uppercase" />
          <input v-model="newPromo.name" required placeholder="Nama Program Promo" class="rounded-lg border border-black p-2" />
          <select v-model="newPromo.promo_type" class="rounded-lg border border-black p-2 bg-white">
            <option value="promo">Promo Umum</option>
            <option value="community">Community / BEM / UKM</option>
            <option value="early_access">Early Access</option>
          </select>
          <div class="grid grid-cols-2 gap-2">
            <select v-model="newPromo.discount_type" class="rounded-lg border border-black p-2 bg-white">
              <option value="percent">% Diskon</option>
              <option value="fixed">Rp Tetap</option>
            </select>
            <input v-model.number="newPromo.discount_value" type="number" min="1" required class="rounded-lg border border-black p-2" />
          </div>
          <input
            v-model.number="newPromo.max_redemptions"
            type="number"
            min="1"
            placeholder="Maks. pemakaian (opsional)"
            class="rounded-lg border border-black p-2"
          />
          <div class="flex items-center gap-4 px-1">
            <label class="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input v-model="newPromo.is_active" type="checkbox" />
              <span>Aktif</span>
            </label>
            <label class="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
              <input v-model="newPromo.requires_verification" type="checkbox" />
              <span>Verifikasi Org</span>
            </label>
          </div>
          <button type="submit" class="col-span-2 rounded-full bg-black py-2.5 font-bold text-white hover:bg-slate-800 cursor-pointer">
            {{ newPromo.id ? 'Simpan Perubahan Promo' : '+ Simpan Kode Promo' }}
          </button>
        </form>

        <div class="space-y-2 pt-2">
          <div v-for="prm in overview.promos" :key="prm.id" class="rounded-xl border border-black/20 bg-[#fafaf9] p-3 flex flex-wrap justify-between items-center gap-2">
            <div>
              <span class="font-mono font-bold text-black">{{ prm.code }}</span>
              <span class="ml-2 text-slate-600">{{ prm.name }}</span>
              <span
                class="ml-2 rounded-full border border-black px-2 py-0.5 text-[10px] font-bold"
                :class="prm.is_active !== false ? 'bg-[#72a5e4] text-black' : 'bg-slate-200 text-slate-600'"
              >
                {{ prm.is_active !== false ? 'Aktif' : 'Nonaktif' }}
              </span>
            </div>
            <div class="flex items-center gap-2">
              <span class="font-bold text-black">
                {{ prm.discount_type === 'percent' ? `${prm.discount_value}%` : formatCurrency(prm.discount_value) }} • Dipakai {{ prm.used_count }}x
              </span>
              <button
                type="button"
                @click="startEditPromo(prm)"
                title="Edit Promo"
                class="rounded-full border border-black bg-white p-1.5 text-black hover:bg-[#72a5e4] cursor-pointer"
              >
                <Pencil class="h-3 w-3" />
              </button>
              <button
                type="button"
                @click="handleDeletePromo(prm)"
                title="Hapus Promo"
                class="rounded-full border border-black bg-white p-1.5 text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 class="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="rounded-2xl border border-black bg-white p-5 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-black">
            {{ newBundle.id ? `Edit Bundle: ${newBundle.name}` : 'Kelola Multi-Event Bundle' }}
          </h3>
          <button
            v-if="newBundle.id"
            type="button"
            @click="resetBundleForm"
            class="rounded-full border border-black px-3 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Batal Edit
          </button>
        </div>
        <form @submit.prevent="handleCreateBundle" class="grid grid-cols-2 gap-2.5">
          <input v-model="newBundle.code" required placeholder="kode-bundle" class="rounded-lg border border-black p-2" />
          <input v-model="newBundle.name" required placeholder="Nama Bundle" class="rounded-lg border border-black p-2" />
          <select v-model="newBundle.plan_code" class="rounded-lg border border-black p-2 bg-white">
            <option value="starter">STARTER</option>
            <option value="pro">PRO</option>
            <option value="ultimate">ULTIMATE</option>
          </select>
          <input v-model.number="newBundle.event_quota" type="number" min="2" required placeholder="Jumlah Event" class="rounded-lg border border-black p-2" />
          <input v-model.number="newBundle.bundle_price_idr" type="number" min="0" required placeholder="Harga Bundle IDR" class="rounded-lg border border-black p-2" />
          <input v-model="newBundle.description" placeholder="Deskripsi singkat" class="rounded-lg border border-black p-2" />
          <label class="col-span-2 inline-flex items-center gap-2 font-semibold cursor-pointer px-1">
            <input v-model="newBundle.is_active" type="checkbox" />
            <span>Bundle Aktif</span>
          </label>
          <button type="submit" class="col-span-2 rounded-full bg-[#72a5e4] border border-black py-2.5 font-bold text-black hover:bg-[#5c93d9] cursor-pointer">
            {{ newBundle.id ? 'Simpan Perubahan Bundle' : '+ Simpan Paket Bundle' }}
          </button>
        </form>

        <div class="space-y-2 pt-2">
          <div v-for="bnd in overview.bundles" :key="bnd.id" class="rounded-xl border border-black/20 bg-[#fafaf9] p-3 flex flex-wrap justify-between items-center gap-2">
            <div>
              <p class="font-bold text-black">
                {{ bnd.name }}
                <span
                  class="ml-1.5 rounded-full border border-black px-2 py-0.5 text-[10px] font-bold"
                  :class="bnd.is_active !== false ? 'bg-[#72a5e4] text-black' : 'bg-slate-200 text-slate-600'"
                >
                  {{ bnd.is_active !== false ? 'Aktif' : 'Nonaktif' }}
                </span>
              </p>
              <p class="text-[11px] text-slate-500">{{ bnd.event_quota }} Event {{ String(bnd.plan_code || '').toUpperCase() }}</p>
            </div>
            <div class="flex items-center gap-2">
              <span class="font-black text-black">{{ formatCurrency(bnd.bundle_price_idr) }}</span>
              <button
                type="button"
                @click="startEditBundle(bnd)"
                title="Edit Bundle"
                class="rounded-full border border-black bg-white p-1.5 text-black hover:bg-[#72a5e4] cursor-pointer"
              >
                <Pencil class="h-3 w-3" />
              </button>
              <button
                type="button"
                @click="handleDeleteBundle(bnd)"
                title="Hapus Bundle"
                class="rounded-full border border-black bg-white p-1.5 text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 class="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 1B: RINCIAN PENDAPATAN BIAYA ADMIN (PER EVENT & PER USER) -->
    <div v-else-if="activeTab === 'platform_fees'" class="space-y-6">
      <!-- Filter & Export Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black bg-white p-4">
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="relative w-full sm:w-auto">
            <Search class="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              v-model="feeSearchQuery"
              type="text"
              placeholder="Cari nama/email pembeli, no. order, atau event..."
              class="rounded-full border border-black bg-[#fafaf9] pl-8 pr-4 py-1.5 text-xs w-full sm:w-72"
            />
          </div>
          <select
            v-model="feeEventFilter"
            class="rounded-full border border-black bg-[#fafaf9] px-3.5 py-1.5 text-xs font-semibold max-w-xs"
          >
            <option value="all">Semua Event ({{ (overview.platform_fee_by_event || []).length }})</option>
            <option v-for="ev in overview.platform_fee_by_event || []" :key="ev.event_id" :value="ev.event_id">
              {{ ev.event_title }}
            </option>
          </select>
          <button
            v-if="feeEventFilter !== 'all' || feeSearchQuery"
            type="button"
            @click="feeEventFilter = 'all'; feeSearchQuery = ''"
            class="rounded-full border border-black bg-white px-3 py-1.5 text-[11px] font-bold hover:bg-slate-100 cursor-pointer"
          >
            Reset Filter
          </button>
        </div>
        <button
          type="button"
          @click="exportPlatformFeeCsv"
          class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-4 py-1.5 text-xs font-bold text-black hover:bg-[#5c93d9] cursor-pointer"
        >
          <Download class="h-3.5 w-3.5" /> Export Rincian CSV
        </button>
      </div>

      <!-- Section A: Rincian Pendapatan Biaya Admin per Event -->
      <div class="rounded-2xl border border-black bg-white overflow-hidden">
        <div class="border-b border-black/15 px-5 py-3.5 bg-[#fafaf9] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-black text-black">Pendapatan Biaya Admin per Event</h3>
            <p class="text-[11px] text-slate-500">Rekap total kontribusi biaya admin tiketing dari masing-masing event dan organizer.</p>
          </div>
          <span class="rounded-full border border-black bg-white px-3 py-0.5 text-[11px] font-bold">
            {{ filteredFeeByEvent.length }} Event
          </span>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full text-left text-xs">
            <thead class="bg-[#72a5e4]/25 border-b border-black text-[10px] font-bold uppercase text-black">
              <tr>
                <th class="px-5 py-3">EVENT &amp; ORGANIZER</th>
                <th class="px-5 py-3">ORDER PAID</th>
                <th class="px-5 py-3">TIKET TERJUAL</th>
                <th class="px-5 py-3">NETT ORGANIZER (SUBTOTAL)</th>
                <th class="px-5 py-3">BIAYA ADMIN TERRA</th>
                <th class="px-5 py-3">TOTAL GROSS</th>
                <th class="px-5 py-3 text-right">TRACK</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-black/10">
              <tr v-for="ev in filteredFeeByEvent" :key="ev.event_id" class="hover:bg-[#fafaf9]">
                <td class="px-5 py-3.5">
                  <div class="font-bold text-black">{{ ev.event_title }}</div>
                  <div class="text-[11px] text-slate-500">{{ ev.organization_name }}</div>
                </td>
                <td class="px-5 py-3.5 font-mono font-bold text-black">{{ ev.paid_orders_count }} order</td>
                <td class="px-5 py-3.5 font-mono text-slate-700">{{ ev.total_tickets_qty }} tiket</td>
                <td class="px-5 py-3.5 font-mono text-slate-700">{{ formatCurrency(ev.total_subtotal_idr) }}</td>
                <td class="px-5 py-3.5">
                  <span class="inline-flex items-center gap-1 rounded-full border border-black bg-[#72a5e4] px-2.5 py-0.5 font-mono font-black text-black">
                    {{ formatCurrency(ev.total_platform_fee_idr) }}
                  </span>
                  <span class="ml-1.5 text-[10px] text-slate-500">({{ ev.avg_fee_percent }}%)</span>
                </td>
                <td class="px-5 py-3.5 font-mono font-bold text-black">{{ formatCurrency(ev.total_gross_idr) }}</td>
                <td class="px-5 py-3.5 text-right">
                  <button
                    type="button"
                    @click="feeEventFilter = feeEventFilter === ev.event_id ? 'all' : ev.event_id"
                    class="rounded-full border border-black px-3 py-1 text-[11px] font-bold cursor-pointer"
                    :class="feeEventFilter === ev.event_id ? 'bg-black text-white' : 'bg-white text-black hover:bg-[#72a5e4]'"
                  >
                    {{ feeEventFilter === ev.event_id ? 'Tampilkan Semua' : 'Lihat User' }}
                  </button>
                </td>
              </tr>
              <tr v-if="!filteredFeeByEvent.length">
                <td colspan="7" class="px-5 py-8 text-center text-slate-500">Belum ada pendapatan biaya admin tiket pada filter ini.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Section B: Rincian User yang Melakukan Transaksi -->
      <div class="rounded-2xl border border-black bg-white overflow-hidden">
        <div class="border-b border-black/15 px-5 py-3.5 bg-[#fafaf9] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-black text-black">Rincian User &amp; Transaksi Pembeli Tiket</h3>
            <p class="text-[11px] text-slate-500">Daftar detail pengguna yang membayar tiket beserta potongan biaya admin per order.</p>
          </div>
          <span class="rounded-full border border-black bg-[#72a5e4] px-3 py-0.5 text-[11px] font-bold text-black">
            {{ filteredFeeTransactions.length }} Transaksi
          </span>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full text-left text-xs">
            <thead class="bg-[#72a5e4]/25 border-b border-black text-[10px] font-bold uppercase text-black">
              <tr>
                <th class="px-5 py-3">NO. ORDER &amp; WAKTU</th>
                <th class="px-5 py-3">USER / PEMBELI</th>
                <th class="px-5 py-3">EVENT &amp; TIKET</th>
                <th class="px-5 py-3">SUBTOTAL TIKET</th>
                <th class="px-5 py-3">BIAYA ADMIN</th>
                <th class="px-5 py-3">TOTAL DIBAYAR</th>
                <th class="px-5 py-3">STATUS</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-black/10">
              <tr v-for="tx in filteredFeeTransactions" :key="tx.id" class="hover:bg-[#fafaf9]">
                <td class="px-5 py-3.5">
                  <div class="font-mono font-bold text-black">{{ tx.order_number }}</div>
                  <div class="text-[10px] text-slate-500">{{ formatDateTime(tx.paid_at || tx.created_at) }}</div>
                </td>
                <td class="px-5 py-3.5">
                  <div class="font-bold text-black">{{ tx.user_name }}</div>
                  <div class="text-[11px] text-slate-600">{{ tx.user_email }}</div>
                  <div v-if="tx.user_phone && tx.user_phone !== '-'" class="text-[10px] font-mono text-slate-400">{{ tx.user_phone }}</div>
                </td>
                <td class="px-5 py-3.5">
                  <div class="font-bold text-black">{{ tx.event_title }}</div>
                  <div class="text-[11px] text-slate-500">{{ tx.ticket_name }} • {{ tx.quantity }}x</div>
                </td>
                <td class="px-5 py-3.5 font-mono text-slate-700">{{ formatCurrency(tx.subtotal) }}</td>
                <td class="px-5 py-3.5">
                  <div class="font-mono font-black text-black">{{ formatCurrency(tx.platform_fee) }}</div>
                  <div class="text-[10px] text-slate-500">Tarif {{ tx.platform_fee_percent }}%</div>
                </td>
                <td class="px-5 py-3.5 font-mono font-bold text-black">{{ formatCurrency(tx.total) }}</td>
                <td class="px-5 py-3.5">
                  <span class="rounded-full border border-black bg-[#72a5e4] px-2.5 py-0.5 text-[10px] font-bold text-black">
                    {{ tx.payment_status }}
                  </span>
                  <div class="text-[10px] text-slate-400 mt-0.5">{{ tx.payment_provider || tx.payment_method }}</div>
                </td>
              </tr>
              <tr v-if="!filteredFeeTransactions.length">
                <td colspan="7" class="px-5 py-8 text-center text-slate-500">Tidak ada transaksi user yang cocok dengan filter.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- TAB 4: AUDIT LOGS & EVENT PLAN DISTRIBUTION -->
    <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
      <div class="rounded-2xl border border-black bg-white p-5 space-y-3">
        <h3 class="text-sm font-bold text-black">Penggunaan Paket per Event</h3>
        <div v-for="sub in overview.subscriptions" :key="sub.id" class="rounded-xl border border-black/15 bg-[#fafaf9] p-3 flex justify-between items-center">
          <div>
            <p class="font-bold text-black">{{ sub.event?.title || sub.event_id }}</p>
            <p class="text-[10px] text-slate-500">{{ sub.organization?.name || sub.organization_id }}</p>
          </div>
          <span class="rounded-full border border-black bg-[#72a5e4] px-3 py-0.5 text-[10px] font-bold text-black">
            {{ sub.plan_name }} ({{ sub.status }})
          </span>
        </div>
      </div>

      <div class="rounded-2xl border border-black bg-white p-5 space-y-3">
        <h3 class="text-sm font-bold text-black">Audit Log Billing &amp; Perubahan Paket</h3>
        <div v-for="log in overview.audit_logs" :key="log.id" class="rounded-xl border border-black/15 bg-[#fafaf9] p-3 flex justify-between items-center">
          <div>
            <span class="font-mono font-bold text-black">{{ log.action }}</span>
            <p class="text-[10px] text-slate-500">{{ log.from_plan || '-' }} &rarr; {{ log.to_plan || '-' }}</p>
          </div>
          <span class="text-[10px] text-slate-400">{{ formatDateTime(log.created_at) }}</span>
        </div>
      </div>
    </div>

    <!-- Modal: Buat Invoice Manual -->
    <Teleport to="body">
      <div
        v-if="showInvoiceModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        @click.self="showInvoiceModal = false"
      >
        <div class="w-full max-w-md rounded-2xl border-2 border-black bg-[#fafaf9] p-6 shadow-[6px_6px_0_#000] space-y-4">
          <div class="flex items-center justify-between border-b border-black/15 pb-3">
            <h3 class="text-base font-black text-black">Buat Invoice Billing Manual</h3>
            <button type="button" @click="showInvoiceModal = false" class="rounded-lg border border-black bg-white p-1">
              <X class="h-4 w-4" />
            </button>
          </div>
          <form @submit.prevent="handleCreateInvoice" class="space-y-3 text-xs">
            <div>
              <label class="block font-bold text-black mb-1">Organisasi *</label>
              <select v-model="invoiceForm.organization_id" required class="w-full rounded-xl border border-black bg-white px-3 py-2 font-semibold">
                <option value="" disabled>Pilih Organisasi</option>
                <option v-for="org in store.organizations" :key="org.id" :value="org.id">
                  {{ org.name }} ({{ org.email }})
                </option>
              </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block font-bold text-black mb-1">Paket *</label>
                <select v-model="invoiceForm.plan_code" @change="onInvoicePlanChange" class="w-full rounded-xl border border-black bg-white px-3 py-2 font-semibold">
                  <option v-for="p in overview.plans" :key="p.code" :value="p.code">{{ p.name }}</option>
                </select>
              </div>
              <div>
                <label class="block font-bold text-black mb-1">Status Awal</label>
                <select v-model="invoiceForm.status" class="w-full rounded-xl border border-black bg-white px-3 py-2 font-semibold">
                  <option value="Paid">Paid (Langsung Aktif)</option>
                  <option value="Waiting Verification">Waiting Verification</option>
                  <option value="Pending">Pending</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Nominal (IDR) *</label>
              <input v-model.number="invoiceForm.final_amount_idr" type="number" min="0" required class="w-full rounded-xl border border-black bg-white px-3 py-2 font-mono font-bold" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Catatan Admin</label>
              <textarea v-model="invoiceForm.admin_notes" rows="2" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div class="flex justify-end gap-2 pt-2">
              <button type="button" @click="showInvoiceModal = false" class="rounded-full border border-black bg-white px-4 py-2 font-bold">Batal</button>
              <button type="submit" :disabled="savingInvoice" class="rounded-full border-2 border-black bg-[#72a5e4] px-5 py-2 font-black text-black">
                {{ savingInvoice ? 'Menyimpan...' : 'Buat Invoice' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>

    <!-- Modal: Tambah Paket -->
    <Teleport to="body">
      <div
        v-if="showPlanModal"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        @click.self="showPlanModal = false"
      >
        <div class="w-full max-w-lg rounded-2xl border-2 border-black bg-[#fafaf9] p-6 shadow-[6px_6px_0_#000] space-y-4 max-h-[90vh] overflow-y-auto">
          <div class="flex items-center justify-between border-b border-black/15 pb-3">
            <h3 class="text-base font-black text-black">Tambah Paket Langganan Baru</h3>
            <button type="button" @click="showPlanModal = false" class="rounded-lg border border-black bg-white p-1">
              <X class="h-4 w-4" />
            </button>
          </div>
          <form @submit.prevent="handleCreatePlan" class="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label class="block font-bold text-black mb-1">Kode Paket *</label>
              <input v-model="planForm.code" required placeholder="enterprise_100k" class="w-full rounded-xl border border-black bg-white px-3 py-2 font-mono" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Nama Paket *</label>
              <input v-model="planForm.name" required placeholder="Enterprise Studio" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-black mb-1">Tagline</label>
              <input v-model="planForm.tagline" placeholder="Untuk EO skala besar" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Harga (IDR) *</label>
              <input v-model.number="planForm.price_idr" type="number" min="0" required class="w-full rounded-xl border border-black bg-white px-3 py-2 font-mono font-bold" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Maks. Event Aktif</label>
              <input v-model.number="planForm.max_active_events" type="number" min="1" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Maks. Peserta / Event</label>
              <input v-model.number="planForm.max_participants" type="number" min="1" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Maks. Panitia / Tim</label>
              <input v-model.number="planForm.max_team_members" type="number" min="1" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Storage (MB)</label>
              <input v-model.number="planForm.max_storage_mb" type="number" min="10" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div>
              <label class="block font-bold text-black mb-1">Diskon Komunitas (%)</label>
              <input v-model.number="planForm.community_discount_pct" type="number" min="0" max="90" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-black mb-1">Deskripsi</label>
              <textarea v-model="planForm.description" rows="2" class="w-full rounded-xl border border-black bg-white px-3 py-2" />
            </div>
            <div class="col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" @click="showPlanModal = false" class="rounded-full border border-black bg-white px-4 py-2 font-bold">Batal</button>
              <button type="submit" :disabled="savingNewPlan" class="rounded-full border-2 border-black bg-[#72a5e4] px-5 py-2 font-black text-black">
                {{ savingNewPlan ? 'Menyimpan...' : 'Buat Paket' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </div>
</template>
