<script setup>
import { onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { updatePageSeo, buildBreadcrumbJsonLd } from '@/utils/seo'
import TerraLogo from '@/components/common/TerraLogo.vue'
import { Sparkles, ShieldCheck, Layers, QrCode, ArrowRight, Compass } from 'lucide-vue-next'

const pillars = [
  {
    icon: Layers,
    title: 'Operasional Panitia Terpadu',
    desc: 'Menyatukan timeline WBS, Kanban tugas, RBAC tim, RAB keuangan, vendor, sponsor, hingga laporan pasca-acara dalam satu dashboard.'
  },
  {
    icon: QrCode,
    title: 'Ticketing & Gate Instan',
    desc: 'Penjualan tiket gratis maupun berbayar terhubung langsung ke penerbitan e-ticket QR & PDF otomatis serta validasi gate anti-duplikasi.'
  },
  {
    icon: ShieldCheck,
    title: 'Transparan & Terverifikasi',
    desc: 'Organisasi penyelenggara dapat mengajukan verifikasi resmi sehingga pembeli tiket merasa aman bertransaksi.'
  }
]

onMounted(() => {
  updatePageSeo({
    title: 'Tentang TERRA & Concern — Platform Event & Ticketing Resmi',
    description:
      'Kenali TERRA dan Concern — tim pengembang di balik platform ticketing QR instan dan studio manajemen kepanitiaan terpadu di Indonesia.',
    path: '/tentang',
    jsonLd: [
      buildBreadcrumbJsonLd([
        { name: 'Beranda', path: '/' },
        { name: 'Tentang TERRA & Concern', path: '/tentang' }
      ])
    ]
  })
})
</script>

<template>
  <div class="min-h-screen text-slate-900">
    <!-- Hero Section: About TERRA -->
    <section class="border-b border-black bg-[#fafaf9]">
      <div class="mx-auto max-w-[1080px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-6">
        <div class="flex flex-wrap items-center gap-2.5">
          <span class="inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-3.5 py-1 text-[11px] font-bold text-black">
            <Sparkles class="h-3.5 w-3.5" />
            <span>TENTANG PLATFORM</span>
          </span>
          <span class="inline-flex items-center gap-1.5 rounded-full border border-black bg-white px-3 py-1 text-[11px] font-bold text-black">
            <span class="text-slate-500 font-semibold">Built by</span>
            <img src="/concern-logo.png" alt="Concern" class="h-4 w-4 rounded-sm object-contain" />
            <span>Concern</span>
          </span>
        </div>

        <div class="max-w-3xl space-y-4">
          <h1 class="text-3xl sm:text-5xl font-extrabold tracking-tight text-black leading-[1.1]">
            Membangun standar baru pengelolaan acara &amp; tiket digital di Indonesia.
          </h1>
          <p class="text-sm sm:text-base text-slate-600 leading-relaxed">
            <strong class="text-black">TERRA</strong> lahir dari kebutuhan nyata kepanitiaan kampus, komunitas, dan penyelenggara acara yang sering terpecah antara spreadsheet, formulir manual, dan pencatatan tiket yang rawan duplikasi.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <RouterLink
            to="/events"
            class="luxury-pill inline-flex items-center gap-2 rounded-full border border-black bg-black px-5 py-2.5 text-xs font-bold text-white"
          >
            <Compass class="h-3.5 w-3.5" />
            <span>Jelajahi Event</span>
          </RouterLink>
          <RouterLink
            to="/cara-kerja"
            class="luxury-pill inline-flex items-center gap-2 rounded-full border border-black bg-white px-5 py-2.5 text-xs font-bold text-black"
          >
            <span>Lihat Cara Kerja</span>
            <ArrowRight class="h-3.5 w-3.5" />
          </RouterLink>
        </div>
      </div>
    </section>

    <!-- 3 Pillars of TERRA -->
    <section class="mx-auto max-w-[1080px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
      <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div
          v-for="p in pillars"
          :key="p.title"
          class="rounded-2xl border-2 border-black bg-white p-6 space-y-3 shadow-[4px_4px_0_#000]"
        >
          <div class="h-10 w-10 rounded-xl border border-black bg-[#72a5e4] flex items-center justify-center">
            <component :is="p.icon" class="h-5 w-5 text-black" />
          </div>
          <h2 class="text-lg font-bold text-black">{{ p.title }}</h2>
          <p class="text-xs text-slate-600 leading-relaxed">{{ p.desc }}</p>
        </div>
      </div>
    </section>

    <!-- About Concern Section -->
    <section class="border-t border-black bg-white">
      <div class="mx-auto max-w-[1080px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div class="rounded-3xl border-2 border-black bg-[#fafaf9] p-6 sm:p-10 shadow-[6px_6px_0_#000] grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div class="md:col-span-5 flex flex-col items-start space-y-4">
            <div class="flex items-center gap-3.5">
              <div class="h-16 w-16 rounded-2xl border-2 border-black bg-white p-1.5 shadow-[3px_3px_0_#000] shrink-0 flex items-center justify-center">
                <img src="/concern-logo.png" alt="Logo Concern" class="h-full w-full rounded-xl object-contain" />
              </div>
              <div>
                <span class="text-[10px] font-bold uppercase tracking-widest text-slate-500 block">
                  DEVELOPER &amp; CREATOR
                </span>
                <h2 class="text-2xl sm:text-3xl font-black tracking-tight text-black">
                  Concern
                </h2>
              </div>
            </div>

            <div class="flex items-center gap-2 pt-1">
              <TerraLogo size="sm" />
              <span class="text-xs font-bold text-slate-500">×</span>
              <span class="rounded-full border border-black bg-[#72a5e4] px-3 py-0.5 text-[11px] font-bold text-black">
                Concern Ecosystem
              </span>
            </div>
          </div>

          <div class="md:col-span-7 space-y-4">
            <h3 class="text-xl sm:text-2xl font-extrabold text-black leading-snug">
              Dikembangkan oleh Concern untuk mendukung ekosistem acara, komunitas, dan organisasi modern.
            </h3>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
              <strong class="text-black">Concern</strong> adalah tim pengembang produk digital yang berfokus membangun perangkat lunak praktis, cepat, dan terstruktur untuk kebutuhan organisasi, kampus, dan pelaku acara di Indonesia.
            </p>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Melalui TERRA (<span class="font-mono font-semibold text-black">terra.concern.web.id</span>), Concern menghadirkan platform yang menghubungkan penyelenggara acara dan peserta dalam satu sistem yang transparan—mulai dari perencanaan panitia, checkout pembayaran otomatis, hingga validasi tiket di pintu masuk.
            </p>
            <div class="pt-2 flex flex-wrap items-center gap-3">
              <RouterLink
                to="/organizer/register"
                class="luxury-pill rounded-full border border-black bg-black px-5 py-2.5 text-xs font-bold text-white"
              >
                Mulai Gunakan TERRA Studio
              </RouterLink>
              <RouterLink
                to="/pricing"
                class="luxury-pill rounded-full border border-black bg-white px-5 py-2.5 text-xs font-bold text-black"
              >
                Lihat Paket Langganan
              </RouterLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
