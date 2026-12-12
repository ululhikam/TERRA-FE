<script setup>
import { ref, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { updatePageSeo, buildBreadcrumbJsonLd } from '@/utils/seo'
import {
  QrCode,
  ShieldCheck,
  Layers,
  Ticket,
  CreditCard,
  Mail,
  Users,
  Wallet,
  Calendar,
  ArrowRight
} from 'lucide-vue-next'

const activeRole = ref('customer')

const flows = {
  customer: {
    badge: 'Alur Pembeli Tiket',
    title: 'Daftar akun terlebih dahulu, pilih acara, hingga scan QR di gerbang lokasi',
    subtitle: 'Pembeli wajib registrasi/login akun TERRA sebelum checkout agar e-ticket QR & PDF tersimpan aman di akun Anda.',
    primaryCta: { label: 'Daftar Akun Peserta', to: '/register' },
    secondaryCta: { label: 'Jelajahi Event', to: '/events' },
    steps: [
      {
        num: '01',
        title: 'Daftar & Verifikasi Akun Dulu',
        desc: 'Wajib register akun peserta terlebih dahulu (isi nama, email & verifikasi OTP, atau langsung masuk dengan Google) sebelum membeli tiket.'
      },
      {
        num: '02',
        title: 'Pilih Event & Kategori Tiket',
        desc: 'Telusuri konser, seminar, workshop, atau festival kampus resmi di halaman Jelajahi Event dan pilih tier tiket yang tersedia.'
      },
      {
        num: '03',
        title: 'Isi Identitas Unik & Bayar',
        desc: 'Masukkan data pemegang tiket secara unik per tiket. Tiket gratis langsung aktif; tiket berbayar dibayar aman via Midtrans Snap.'
      },
      {
        num: '04',
        title: 'Terima E-Ticket QR & PDF',
        desc: 'E-ticket berisi QR Code unik dan file PDF siap cetak otomatis dikirim ke email Anda serta tersimpan di menu Tiket Saya.'
      }
    ]
  },
  organizer: {
    badge: 'Alur Penyelenggara (EO)',
    title: 'Register akun Organizer dulu, kelola operasional, hingga gate check-in',
    subtitle: 'Penyelenggara wajib membuat akun Organizer terlebih dahulu sebelum mengelola organisasi dan 13 modul studio.',
    primaryCta: { label: 'Daftar Organizer Baru', to: '/organizer/register' },
    secondaryCta: { label: 'Lihat Skema Harga', to: '/pricing' },
    steps: [
      {
        num: '01',
        title: 'Register Akun Organizer Dulu',
        desc: 'Wajib mendaftar akun Organizer terlebih dahulu (via email + OTP atau Google), lalu buat profil organisasi penyelenggara.'
      },
      {
        num: '02',
        title: 'Aktivasi Studio & Atur Tiket',
        desc: 'Aktifkan langganan TERRA Studio Rp 50.000/bulan, buat event & jenis tiket, atur form checkout, lalu publikasikan ke marketplace.'
      },
      {
        num: '03',
        title: 'Undang Panitia & Kelola Modul',
        desc: 'Undang tim panitia per event dengan hak akses granular (RBAC), kelola Timeline WBS, Kanban, RAB Keuangan, Vendor, dan Sponsor.'
      },
      {
        num: '04',
        title: 'Validasi Gate Anti-Duplikasi',
        desc: 'Pindai QR peserta di lokasi dengan Live Gate Scanner (kamera langsung atau input manual cadangan) dengan pencatatan kehadiran real-time.'
      }
    ]
  }
}

const moduleGroups = [
  {
    icon: Calendar,
    phase: 'Perencanaan & Tim',
    desc: 'Rancang struktur kerja panitia dan jadwal acara secara terpusat.',
    items: ['Profil Acara & Publikasi', 'Timeline & Rundown WBS', 'Tugas Kanban & Sub-task', 'Tim & Hak Akses RBAC']
  },
  {
    icon: Ticket,
    phase: 'Tiket, Peserta & Gate',
    desc: 'Kendalikan penjualan tiket hingga check-in di pintu masuk.',
    items: ['Ticketing & Form Checkout', 'Direktori Peserta & Export CSV', 'Gate Check-in Scanner', 'E-Ticket QR & PDF Otomatis']
  },
  {
    icon: Wallet,
    phase: 'Keuangan & Relasi',
    desc: 'Pantau pemasukan tiket otomatis dan kelola mitra acara.',
    items: ['Keuangan & RAB Otomatis', 'Manajemen Vendor', 'Manajemen Sponsor', 'Dokumen, Laporan & Survei']
  }
]

onMounted(() => {
  updatePageSeo({
    title: 'Cara Kerja TERRA — Alur Tiket QR & Studio Kepanitiaan',
    description:
      'Pelajari cara kerja platform TERRA untuk pembeli tiket (checkout Midtrans, e-ticket QR & PDF) dan Event Organizer (13 modul manajemen acara & gate scanner).',
    path: '/cara-kerja',
    jsonLd: [
      buildBreadcrumbJsonLd([
        { name: 'Beranda', path: '/' },
        { name: 'Cara Kerja', path: '/cara-kerja' }
      ])
    ]
  })
})
</script>

<template>
  <div class="min-h-screen text-slate-900">
    <!-- Hero Header -->
    <section class="border-b border-black bg-[#fafaf9]">
      <div class="mx-auto max-w-[1080px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-6">
        <div class="inline-flex items-center gap-2 rounded-full border border-black bg-[#72a5e4] px-3.5 py-1 text-[11px] font-bold text-black">
          <Layers class="h-3.5 w-3.5" />
          <span>PANDUAN PLATFORM</span>
        </div>

        <div class="max-w-3xl space-y-3">
          <h1 class="text-3xl sm:text-5xl font-extrabold tracking-tight text-black leading-[1.1]">
            Cara kerja TERRA dari persiapan acara hingga gerbang check-in.
          </h1>
          <p class="text-sm sm:text-base text-slate-600 leading-relaxed">
            Dirancang oleh <strong class="text-black">Concern</strong> agar peserta mendapatkan pengalaman beli tiket yang cepat dan aman, sementara panitia mengelola seluruh operasional acara dalam satu ruang kerja.
          </p>
        </div>

        <!-- Role Switcher -->
        <div class="inline-grid grid-cols-2 rounded-full border-2 border-black bg-white p-1 shadow-[3px_3px_0_#000]">
          <button
            type="button"
            @click="activeRole = 'customer'"
            class="rounded-full px-5 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            :class="activeRole === 'customer' ? 'bg-[#72a5e4] border border-black text-black' : 'text-slate-600 hover:text-black'"
          >
            Untuk Pembeli Tiket
          </button>
          <button
            type="button"
            @click="activeRole = 'organizer'"
            class="rounded-full px-5 py-2 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
            :class="activeRole === 'organizer' ? 'bg-black text-white' : 'text-slate-600 hover:text-black'"
          >
            Untuk Organizer (EO)
          </button>
        </div>
      </div>
    </section>

    <!-- Step-by-step Workflow -->
    <section class="mx-auto max-w-[1080px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
      <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div class="space-y-1.5 max-w-2xl">
          <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {{ flows[activeRole].badge }}
          </span>
          <h2 class="text-2xl sm:text-3xl font-extrabold text-black tracking-tight">
            {{ flows[activeRole].title }}
          </h2>
          <p class="text-xs sm:text-sm text-slate-600">
            {{ flows[activeRole].subtitle }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5 shrink-0">
          <RouterLink
            :to="flows[activeRole].secondaryCta.to"
            class="luxury-pill rounded-full border border-black bg-white px-4 py-2 text-xs font-bold text-black"
          >
            {{ flows[activeRole].secondaryCta.label }}
          </RouterLink>
          <RouterLink
            :to="flows[activeRole].primaryCta.to"
            class="luxury-pill inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-5 py-2 text-xs font-bold text-black"
          >
            <span>{{ flows[activeRole].primaryCta.label }}</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div
          v-for="step in flows[activeRole].steps"
          :key="step.num"
          class="rounded-2xl border-2 border-black bg-white p-5 flex flex-col justify-between space-y-4 shadow-[4px_4px_0_#000]"
        >
          <div class="space-y-3">
            <span class="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-black bg-[#72a5e4] font-mono text-xs font-black text-black">
              {{ step.num }}
            </span>
            <h3 class="text-base font-bold text-black leading-snug">{{ step.title }}</h3>
            <p class="text-xs text-slate-600 leading-relaxed">{{ step.desc }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- Security & Payment Highlights -->
    <section class="border-y border-black bg-white">
      <div class="mx-auto max-w-[1080px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div class="rounded-2xl border border-black bg-[#fafaf9] p-6 space-y-3">
          <div class="h-10 w-10 rounded-xl border border-black bg-[#72a5e4] flex items-center justify-center">
            <CreditCard class="h-5 w-5 text-black" />
          </div>
          <h3 class="text-base font-bold text-black">Pembayaran Terverifikasi</h3>
          <p class="text-xs text-slate-600 leading-relaxed">
            Seluruh transaksi berbayar diproses otomatis via Midtrans Snap dengan validasi webhook dan pembaruan kuota tiket real-time.
          </p>
        </div>

        <div class="rounded-2xl border border-black bg-[#fafaf9] p-6 space-y-3">
          <div class="h-10 w-10 rounded-xl border border-black bg-[#72a5e4] flex items-center justify-center">
            <Mail class="h-5 w-5 text-black" />
          </div>
          <h3 class="text-base font-bold text-black">E-Ticket QR &amp; PDF Instan</h3>
          <p class="text-xs text-slate-600 leading-relaxed">
            Setiap tiket memiliki kode unik, payload QR bertanda tangan digital, dan lampiran PDF siap cetak yang dikirim otomatis ke email peserta.
          </p>
        </div>

        <div class="rounded-2xl border border-black bg-[#fafaf9] p-6 space-y-3">
          <div class="h-10 w-10 rounded-xl border border-black bg-[#72a5e4] flex items-center justify-center">
            <ShieldCheck class="h-5 w-5 text-black" />
          </div>
          <h3 class="text-base font-bold text-black">Gate Check-in Anti-Duplikasi</h3>
          <p class="text-xs text-slate-600 leading-relaxed">
            Validasi QR memastikan tiket hanya dapat dipakai satu kali pada event yang sesuai, lengkap dengan mode input manual bila kamera bermasalah.
          </p>
        </div>
      </div>
    </section>

    <!-- 13 Modular Engines Overview -->
    <section class="mx-auto max-w-[1080px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
      <div class="space-y-1.5 max-w-2xl">
        <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          EKOSISTEM MODULAR
        </span>
        <h2 class="text-2xl sm:text-3xl font-extrabold text-black tracking-tight">
          13 Modul Ruang Kerja Kepanitiaan
        </h2>
        <p class="text-xs sm:text-sm text-slate-600">
          Panitia dapat menyalakan atau menonaktifkan modul per acara sesuai kebutuhan tim tanpa kehilangan data historis.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div
          v-for="group in moduleGroups"
          :key="group.phase"
          class="rounded-2xl border-2 border-black bg-white p-6 space-y-4 shadow-[4px_4px_0_#000]"
        >
          <div class="flex items-center gap-2.5">
            <div class="h-9 w-9 rounded-xl border border-black bg-[#72a5e4] flex items-center justify-center">
              <component :is="group.icon" class="h-4 w-4 text-black" />
            </div>
            <h3 class="text-base font-bold text-black">{{ group.phase }}</h3>
          </div>
          <p class="text-xs text-slate-600">{{ group.desc }}</p>
          <ul class="space-y-1.5 pt-2 border-t border-black/10 text-xs font-medium text-black">
            <li v-for="item in group.items" :key="item">• {{ item }}</li>
          </ul>
        </div>
      </div>
    </section>
  </div>
</template>
