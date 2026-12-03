<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'

const store = useEventWorkspaceStore()
const pendingCount = computed(() =>
  store.adminDashboard?.pending_events ??
  store.events.filter((e) => e.publication_status === 'Pending Review').length
)
const totalOrganizations = computed(() => store.adminDashboard?.total_organizations ?? store.organizations.length)
const totalEvents = computed(() => store.adminDashboard?.total_events ?? store.events.length)
const totalIssuedTickets = computed(() => store.adminDashboard?.total_issued_tickets ?? store.myTickets.length)
const openSystemLogs = computed(() => store.adminDashboard?.open_system_logs ?? 0)
const criticalLogs24h = computed(() => store.adminDashboard?.critical_system_logs_24h ?? 0)
</script>

<template>
  <div class="space-y-6 min-h-[calc(100vh-6rem)]">
    <div class="space-y-1">
      <span class="text-[9px] font-bold uppercase tracking-widest text-slate-500 block">
        SUPERVISION CONSOLE
      </span>
      <h1 class="text-3xl font-bold text-black font-sans">Platform Admin Dashboard</h1>
      <p class="text-xs text-slate-500">Monitoring ekosistem TERRA secara keseluruhan.</p>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="rounded-xl border border-black bg-[#72a5e4] p-6 space-y-2">
        <span class="text-[10px] font-bold uppercase tracking-wider text-black block">TOTAL ORGANISASI</span>
        <span class="text-3xl font-black text-black leading-none block">{{ totalOrganizations }}</span>
        <p class="text-[11px] text-slate-900 pt-2 border-t border-black/20">Terdaftar di platform</p>
      </div>

      <div class="rounded-xl border border-black bg-[#fafaf9] p-6 space-y-2">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">TOTAL EVENT</span>
        <span class="text-3xl font-black text-black leading-none block">{{ totalEvents }}</span>
        <p class="text-[11px] text-slate-500 pt-2 border-t border-black/10">Seluruh status</p>
      </div>

      <div class="rounded-xl border border-black bg-[#fafaf9] p-6 space-y-2">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">MENUNGGU MODERASI</span>
        <span class="text-3xl font-black text-black leading-none block">{{ pendingCount }}</span>
        <p class="text-[11px] text-slate-500 pt-2 border-t border-black/10">Antrian review admin</p>
      </div>

      <div class="rounded-xl border border-black bg-[#fafaf9] p-6 space-y-2">
        <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">TOTAL TIKET TERBIT</span>
        <span class="text-3xl font-black text-black leading-none block">{{ totalIssuedTickets }}</span>
        <p class="text-[11px] text-slate-500 pt-2 border-t border-black/10">Tiket QR aktif</p>
      </div>
    </div>

    <div class="rounded-2xl border-2 border-black bg-white p-5 shadow-[4px_4px_0_#000] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="space-y-1">
        <span class="text-[10px] font-bold uppercase tracking-widest text-slate-500 block">MONITORING ERROR &amp; KOMPLAIN USER</span>
        <h2 class="text-lg font-black text-black">
          {{ openSystemLogs }} Tiket Error Aktif • {{ criticalLogs24h }} Error Kritis (24 Jam)
        </h2>
        <p class="text-xs text-slate-600">
          Lacak error API maupun runtime frontend berdasarkan Kode Tiket (<span class="font-mono font-bold">ERR-...</span> / <span class="font-mono font-bold">CLI-...</span>) dan email user.
        </p>
      </div>
      <RouterLink
        to="/admin/system-logs"
        class="inline-flex items-center justify-center rounded-xl border-2 border-black bg-[#72a5e4] px-4 py-2.5 text-xs font-black text-black shadow-[3px_3px_0_#000] hover:-translate-y-0.5 transition-all shrink-0"
      >
        Buka System Logs ↗
      </RouterLink>
    </div>
  </div>
</template>
