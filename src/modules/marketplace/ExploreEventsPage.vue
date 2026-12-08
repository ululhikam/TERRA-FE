<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { useEventWorkspaceStore } from '@/stores/eventWorkspace'
import api from '@/services/api'
import { formatDate, formatCurrency } from '@/utils/formatters'
import { updatePageSeo, buildBreadcrumbJsonLd } from '@/utils/seo'
import ExploreEventCard from './components/ExploreEventCard.vue'
import {
  Search,
  SearchX,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
  Sparkles,
  TrendingUp,
  Flame,
  Calendar,
  CalendarDays,
  CalendarRange,
  Clock,
  MapPin,
  Compass,
  Music,
  Mic2,
  Wrench,
  Presentation,
  Cpu,
  Trophy,
  Dumbbell,
  Palette,
  LayoutGrid,
  Clapperboard,
  Zap,
  Ticket,
  ShieldCheck,
  QrCode,
  ArrowRight,
  ArrowUpRight,
  Info,
  Share2,
  Layers
} from 'lucide-vue-next'

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=1200&q=80'

const route = useRoute()
const store = useEventWorkspaceStore()

// ---------------- FILTER & SEARCH STATE (100% PRESERVED) ----------------
const search = ref(String(route.query.q || ''))
const selectedCategory = ref(String(route.query.category || ''))
const selectedFormat = ref(String(route.query.format || ''))
const selectedPriceType = ref(String(route.query.price_type || ''))
const locationQuery = ref(String(route.query.location || ''))
const dateFrom = ref('')
const dateTo = ref('')
const sortBy = ref('upcoming')
const currentPage = ref(1)
const limit = 12
const advancedFiltersOpen = ref(false)
const showAllCatalog = ref(false)

watch(
  () => route.query,
  (q) => {
    if (q.q !== undefined) search.value = String(q.q || '')
    if (q.category !== undefined) selectedCategory.value = String(q.category || '')
    if (q.format !== undefined) selectedFormat.value = String(q.format || '')
    if (q.price_type !== undefined) selectedPriceType.value = String(q.price_type || '')
    if (q.location !== undefined) locationQuery.value = String(q.location || '')
  }
)

const activeFilterCount = computed(() =>
  [
    selectedCategory.value,
    selectedFormat.value,
    selectedPriceType.value,
    locationQuery.value.trim(),
    dateFrom.value,
    dateTo.value,
    sortBy.value !== 'upcoming' ? sortBy.value : ''
  ].filter(Boolean).length
)

const isFilterActive = computed(() =>
  Boolean(
    search.value.trim() ||
      selectedCategory.value ||
      selectedFormat.value ||
      selectedPriceType.value ||
      locationQuery.value.trim() ||
      dateFrom.value ||
      dateTo.value ||
      sortBy.value !== 'upcoming' ||
      currentPage.value > 1 ||
      showAllCatalog.value
  )
)

const activeFilterChips = computed(() => {
  const chips = []
  if (search.value.trim()) chips.push({ key: 'q', label: `Cari: "${search.value.trim()}"` })
  if (selectedCategory.value) chips.push({ key: 'category', label: selectedCategory.value })
  if (selectedFormat.value) chips.push({ key: 'format', label: `Format: ${selectedFormat.value}` })
  if (selectedPriceType.value) {
    chips.push({ key: 'price', label: selectedPriceType.value === 'free' ? 'Gratis' : 'Berbayar' })
  }
  if (locationQuery.value.trim()) {
    chips.push({ key: 'location', label: `Lokasi: ${locationQuery.value.trim()}` })
  }
  if (dateFrom.value || dateTo.value) {
    chips.push({ key: 'dates', label: `${dateFrom.value || '...'} - ${dateTo.value || '...'}` })
  }
  if (sortBy.value !== 'upcoming') {
    chips.push({ key: 'sort', label: sortBy.value === 'popular' ? 'Urut: Populer' : 'Urut: Terbaru' })
  }
  return chips
})

function clearFilterChip(key) {
  if (key === 'q') search.value = ''
  if (key === 'category') selectedCategory.value = ''
  if (key === 'format') selectedFormat.value = ''
  if (key === 'price') selectedPriceType.value = ''
  if (key === 'location') locationQuery.value = ''
  if (key === 'dates') {
    dateFrom.value = ''
    dateTo.value = ''
  }
  if (key === 'sort') sortBy.value = 'upcoming'
}

// ---------------- PAGINATED RESULTS STATE ----------------
const items = ref([])
const totalPages = ref(1)
const totalCount = ref(0)
const loading = ref(false)
let debounceTimer = null

watch(
  [search, selectedCategory, () => items.value.length],
  ([q, cat]) => {
    const trimmedQ = String(q || '').trim()
    let title = 'Jelajahi Event, Konser, Seminar & Festival Kampus | TERRA'
    let description =
      'Cari dan beli tiket resmi konser, festival kampus, seminar teknologi, dan workshop terbaru di seluruh Indonesia lewat TERRA.'

    if (trimmedQ && cat) {
      title = `Hasil "${trimmedQ}" (${cat}) — Jelajahi Event | TERRA`
    } else if (cat) {
      title = `Event ${cat} — Jelajahi Tiket Resmi | TERRA`
      description = `Temukan jadwal dan tiket resmi event kategori ${cat} dengan e-ticket QR instan di TERRA.`
    } else if (trimmedQ) {
      title = `Cari "${trimmedQ}" — Tiket Event Resmi | TERRA`
    }

    updatePageSeo({
      title,
      description,
      path: '/events',
      jsonLd: [
        buildBreadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: 'Jelajahi Event', path: '/events' }
        ])
      ]
    })
  },
  { immediate: true }
)

async function fetchMarketplaceEvents() {
  loading.value = true
  try {
    const params = {
      page: currentPage.value,
      limit,
      sort: sortBy.value
    }
    if (search.value.trim()) params.q = search.value.trim()
    if (selectedCategory.value) params.category = selectedCategory.value
    if (selectedFormat.value) params.format = selectedFormat.value
    if (selectedPriceType.value) params.price_type = selectedPriceType.value
    if (locationQuery.value.trim()) params.location = locationQuery.value.trim()
    if (dateFrom.value) params.date_from = dateFrom.value
    if (dateTo.value) params.date_to = dateTo.value

    const res = await api.get('/marketplace/events', { params })
    items.value = Array.isArray(res?.data) ? res.data : []
    totalPages.value = Math.max(1, Number(res?.meta?.total_pages || 1))
    totalCount.value = Number(res?.meta?.total ?? items.value.length)
  } catch {
    const fallbackSource = store.marketplaceEvents.length ? store.marketplaceEvents : store.events
    items.value = fallbackSource.filter((e) => e.publication_status === 'Published')
    totalPages.value = 1
    totalCount.value = items.value.length
  } finally {
    loading.value = false
  }
}

function submitSearch() {
  clearTimeout(debounceTimer)
  currentPage.value = 1
  fetchMarketplaceEvents()
}

// ---------------- DISCOVERY SHELVES HYDRATION ----------------
const discoveryPool = ref([])
const featuredList = ref([])
const discoveryLoading = ref(true)

async function loadDiscoveryData() {
  discoveryLoading.value = true
  try {
    const jobs = [
      api.get('/marketplace/events', { params: { page: 1, limit: 50, sort: 'upcoming' } }),
      api.get('/marketplace/featured')
    ]
    if (!store.categories.length || !store.marketplaceOrganizers.length || !store.marketplaceEvents.length) {
      jobs.push(store.fetchMarketplace().catch(() => {}))
    }
    const [poolRes, featRes] = await Promise.all(jobs)
    const fallbackSource = store.marketplaceEvents.length ? store.marketplaceEvents : store.events
    discoveryPool.value = Array.isArray(poolRes?.data)
      ? poolRes.data
      : fallbackSource.filter((e) => e.publication_status === 'Published')
    featuredList.value = Array.isArray(featRes?.data) ? featRes.data : []
  } catch {
    const fallbackSource = store.marketplaceEvents.length ? store.marketplaceEvents : store.events
    discoveryPool.value = fallbackSource.filter((e) => e.publication_status === 'Published')
    featuredList.value = discoveryPool.value.filter((e) => e.is_featured)
  } finally {
    discoveryLoading.value = false
    ensureValidScheduleTab()
  }
}

onMounted(() => {
  fetchMarketplaceEvents()
  loadDiscoveryData()
  startHeroTimer()
})

onBeforeUnmount(() => {
  stopHeroTimer()
  clearTimeout(debounceTimer)
})

watch([selectedCategory, selectedFormat, selectedPriceType, dateFrom, dateTo, sortBy], () => {
  currentPage.value = 1
  fetchMarketplaceEvents()
})

watch([search, locationQuery], () => {
  currentPage.value = 1
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(fetchMarketplaceEvents, 250)
})

watch(currentPage, () => {
  fetchMarketplaceEvents()
})

function resetFilters() {
  search.value = ''
  selectedCategory.value = ''
  selectedFormat.value = ''
  selectedPriceType.value = ''
  locationQuery.value = ''
  dateFrom.value = ''
  dateTo.value = ''
  sortBy.value = 'upcoming'
  currentPage.value = 1
  showAllCatalog.value = false
}

function applyQuickFilter(patch = {}) {
  if (patch.resetFirst) {
    search.value = ''
    selectedCategory.value = ''
    selectedFormat.value = ''
    selectedPriceType.value = ''
    locationQuery.value = ''
    dateFrom.value = ''
    dateTo.value = ''
    sortBy.value = 'upcoming'
  }
  if (patch.q !== undefined) search.value = patch.q
  if (patch.category !== undefined) selectedCategory.value = patch.category
  if (patch.format !== undefined) selectedFormat.value = patch.format
  if (patch.price_type !== undefined) selectedPriceType.value = patch.price_type
  if (patch.location !== undefined) locationQuery.value = patch.location
  if (patch.date_from !== undefined) dateFrom.value = patch.date_from
  if (patch.date_to !== undefined) dateTo.value = patch.date_to
  if (patch.sort !== undefined) sortBy.value = patch.sort
  if (patch.showAll) showAllCatalog.value = true
  currentPage.value = 1

  nextTick(() => {
    document
      .getElementById('explore-catalog-anchor')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

function getPriceDisplay(evt) {
  const types = evt?.ticket_types || []
  if (!types.length) return 'Gratis'
  const prices = types.map((t) => Number(t.price || 0))
  const minPrice = Math.min(...prices)
  return minPrice === 0 ? 'Gratis' : formatCurrency(minPrice)
}

function getSoldCount(evt) {
  return (evt?.ticket_types || []).reduce((sum, t) => sum + Number(t.sold_quantity || 0), 0)
}

// ---------------- HERO CAROUSEL ----------------
const activeSlide = ref(0)
const heroPaused = ref(false)
let heroInterval = null

const allDiscoveryEvents = computed(() =>
  discoveryPool.value.length ? discoveryPool.value : items.value
)

const heroSlides = computed(() => {
  const merged = [...featuredList.value, ...allDiscoveryEvents.value]
  const seen = new Set()
  const unique = []
  for (const evt of merged) {
    if (!evt?.id || seen.has(evt.id)) continue
    seen.add(evt.id)
    unique.push(evt)
    if (unique.length >= 5) break
  }
  return unique
})

const currentHeroSlide = computed(() => heroSlides.value[activeSlide.value] || null)

function getHeroDateParts(dateStr) {
  const d = dateStr ? new Date(dateStr) : null
  if (!d || Number.isNaN(d.getTime())) {
    return {
      weekday: 'SEGERA HADIR',
      fullDate: 'JADWAL TERBARU',
      day: '01',
      month: 'TERRA'
    }
  }
  try {
    const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(d).toUpperCase()
    const fullDate = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })
      .format(d)
      .toUpperCase()
    const day = new Intl.DateTimeFormat('id-ID', { day: '2-digit' }).format(d)
    const month = new Intl.DateTimeFormat('id-ID', { month: 'short' })
      .format(d)
      .toUpperCase()
      .replace('.', '')
    return { weekday, fullDate, day, month }
  } catch {
    return {
      weekday: 'EVENT',
      fullDate: formatDate(dateStr).toUpperCase(),
      day: String(d.getDate()).padStart(2, '0'),
      month: 'EVT'
    }
  }
}

const currentHeroDate = computed(() =>
  getHeroDateParts(currentHeroSlide.value?.start_at || currentHeroSlide.value?.start_date)
)

function nextSlide() {
  if (!heroSlides.value.length) return
  activeSlide.value = (activeSlide.value + 1) % heroSlides.value.length
  startHeroTimer()
}

function prevSlide() {
  if (!heroSlides.value.length) return
  activeSlide.value = (activeSlide.value - 1 + heroSlides.value.length) % heroSlides.value.length
  startHeroTimer()
}

function goToSlide(idx) {
  activeSlide.value = idx
  startHeroTimer()
}

const heroTouchStartX = ref(0)
const heroTouchStartY = ref(0)
const heroJustSwiped = ref(false)

function onHeroTouchStart(e) {
  const touch = e.touches?.[0]
  if (!touch) return
  heroTouchStartX.value = touch.clientX
  heroTouchStartY.value = touch.clientY
  heroJustSwiped.value = false
  heroPaused.value = true
}

function onHeroTouchEnd(e) {
  const touch = e.changedTouches?.[0]
  heroPaused.value = false
  if (!touch || heroSlides.value.length <= 1) return
  const dx = touch.clientX - heroTouchStartX.value
  const dy = touch.clientY - heroTouchStartY.value
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
    heroJustSwiped.value = true
    if (dx < 0) {
      nextSlide()
    } else {
      prevSlide()
    }
    setTimeout(() => {
      heroJustSwiped.value = false
    }, 250)
  }
}

function onHeroTouchCancel() {
  heroPaused.value = false
}

function onHeroCardClick(e) {
  if (heroJustSwiped.value) {
    e.preventDefault()
    e.stopPropagation()
  }
}

// Autoplay: advances every 5s, paused while hovering; manual navigation resets the timer.
function startHeroTimer() {
  stopHeroTimer()
  heroInterval = setInterval(() => {
    if (!heroPaused.value && heroSlides.value.length > 1) {
      activeSlide.value = (activeSlide.value + 1) % heroSlides.value.length
    }
  }, 5000)
}

// Coverflow geometry: signed circular distance from the focused slide.
function coverflowOffset(idx) {
  const n = heroSlides.value.length
  let d = idx - activeSlide.value
  if (d > n / 2) d -= n
  if (d < -n / 2) d += n
  return d
}

function coverflowStyle(idx) {
  const d = coverflowOffset(idx)
  const abs = Math.abs(d)
  const dir = Math.sign(d)
  if (abs === 0) {
    return { transform: 'translateX(-50%) translateZ(0) rotateY(0deg) scale(1)', zIndex: 30, opacity: 1 }
  }
  if (abs === 1) {
    return {
      transform: `translateX(calc(-50% + var(--spread) * ${dir})) translateZ(-140px) rotateY(${-dir * 38}deg) scale(0.82)`,
      zIndex: 20,
      opacity: 1
    }
  }
  if (abs === 2) {
    return {
      transform: `translateX(calc(-50% + var(--spread) * ${dir * 1.55})) translateZ(-260px) rotateY(${-dir * 44}deg) scale(0.7)`,
      zIndex: 10,
      opacity: 0.95
    }
  }
  return {
    transform: `translateX(calc(-50% + var(--spread) * ${dir * 2})) translateZ(-400px) scale(0.6)`,
    zIndex: 0,
    opacity: 0,
    pointerEvents: 'none'
  }
}

const heroShareCopied = ref(false)
async function shareHeroEvent(evt) {
  if (!evt) return
  const url = `${window.location.origin}/events/${evt.slug || evt.id}`
  try {
    if (navigator.share) {
      await navigator.share({ title: evt.title, url })
      return
    }
    await navigator.clipboard.writeText(url)
    heroShareCopied.value = true
    setTimeout(() => {
      heroShareCopied.value = false
    }, 1800)
  } catch {
    // user cancelled share sheet or clipboard unavailable
  }
}

function stopHeroTimer() {
  if (heroInterval) {
    clearInterval(heroInterval)
    heroInterval = null
  }
}

watch(heroSlides, (slides) => {
  if (activeSlide.value >= slides.length) {
    activeSlide.value = 0
  }
})

// ---------------- CURATED SHELVES ----------------
const recommendedEvents = computed(() => allDiscoveryEvents.value.slice(0, 4))

const trendingEvents = computed(() => {
  const sorted = [...allDiscoveryEvents.value].sort((a, b) => {
    const diff = getSoldCount(b) - getSoldCount(a)
    if (diff !== 0) return diff
    return Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured))
  })
  return sorted.slice(0, 3)
})

// ---------------- EVENT2GO SCHEDULE WIDGET ----------------
const scheduleTab = ref('all')

const scheduleTabs = [
  { key: 'all', label: 'Semua', icon: Layers },
  { key: 'today', label: 'Hari Ini', icon: Clock },
  { key: 'this_week', label: 'Minggu Ini', icon: CalendarRange },
  { key: 'this_month', label: 'Bulan Ini', icon: Calendar }
]

function parseEventDate(evt) {
  const raw = evt?.start_at || evt?.start_date
  if (!raw) return null
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

function parseEventEndDate(evt) {
  const raw = evt?.end_at || evt?.end_date
  if (!raw) return parseEventDate(evt)
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? parseEventDate(evt) : d
}

function isEventInRange(evt, rangeStart, rangeEnd) {
  const start = parseEventDate(evt)
  if (!start) return false
  const rawEnd = parseEventEndDate(evt) || start
  const end = rawEnd < start ? start : rawEnd
  return start <= rangeEnd && end >= rangeStart
}

const scheduleFilteredBuckets = computed(() => {
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  const weekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 6, 23, 59, 59, 999)
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)

  const sorted = [...allDiscoveryEvents.value].sort((a, b) => {
    const endA = parseEventEndDate(a) || parseEventDate(a)
    const endB = parseEventEndDate(b) || parseEventDate(b)
    const upcomingA = endA ? endA >= todayStart : false
    const upcomingB = endB ? endB >= todayStart : false
    if (upcomingA !== upcomingB) return upcomingA ? -1 : 1
    const da = parseEventDate(a)?.getTime() || Number.MAX_SAFE_INTEGER
    const db = parseEventDate(b)?.getTime() || Number.MAX_SAFE_INTEGER
    return da - db
  })

  return {
    all: sorted,
    today: sorted.filter((e) => isEventInRange(e, todayStart, todayEnd)),
    this_week: sorted.filter((e) => isEventInRange(e, todayStart, weekEnd)),
    this_month: sorted.filter((e) => isEventInRange(e, todayStart, monthEnd))
  }
})

const scheduleEventsByTab = computed(() => {
  const b = scheduleFilteredBuckets.value
  return {
    all: b.all.slice(0, 5),
    today: b.today.slice(0, 5),
    this_week: b.this_week.slice(0, 5),
    this_month: b.this_month.slice(0, 5)
  }
})

const scheduleTabCounts = computed(() => {
  const b = scheduleFilteredBuckets.value
  return {
    all: b.all.length,
    today: b.today.length,
    this_week: b.this_week.length,
    this_month: b.this_month.length
  }
})

const activeScheduleTabLabel = computed(() => {
  const tab = scheduleTabs.find((t) => t.key === scheduleTab.value)
  return tab ? tab.label.toLowerCase() : 'periode ini'
})

function ensureValidScheduleTab() {
  scheduleTab.value = 'all'
}

const activeScheduleEvents = computed(() => {
  const buckets = scheduleEventsByTab.value
  return buckets[scheduleTab.value] || buckets.all
})

function getCalendarParts(dateStr) {
  const d = dateStr ? new Date(dateStr) : null
  if (!d || Number.isNaN(d.getTime())) {
    return { month: 'TBD', day: '--' }
  }
  try {
    const month = new Intl.DateTimeFormat('id-ID', { month: 'short' })
      .format(d)
      .toUpperCase()
      .replace('.', '')
    const day = new Intl.DateTimeFormat('id-ID', { day: '2-digit' }).format(d)
    return { month, day }
  } catch {
    return { month: 'EVT', day: String(d.getDate()) }
  }
}

// ---------------- CATEGORY ICON STRIP (TERRA THEME, ZERO EMOJIS) ----------------
const terraCategories = [
  { label: 'Musik', icon: Music, filter: { category: 'Musik & Konser' } },
  { label: 'Konser', icon: Mic2, filter: { category: 'Musik & Konser' } },
  { label: 'Workshop', icon: Wrench, filter: { category: 'Workshop & Edukasi' } },
  { label: 'Seminar', icon: Presentation, filter: { category: 'Bisnis & Karir' } },
  { label: 'Teknologi', icon: Cpu, filter: { category: 'Teknologi & Startup' } },
  { label: 'Festival', icon: Sparkles, filter: { category: 'Musik & Konser' } },
  { label: 'Kompetisi', icon: Trophy, filter: { category: 'Komunitas & Sosial' } },
  { label: 'Olahraga', icon: Dumbbell, filter: { category: 'Komunitas & Sosial' } },
  { label: 'Seni & Budaya', icon: Palette, filter: { category: 'Seni & Desain' } },
  { label: 'Lainnya', icon: LayoutGrid, filter: { showAll: true } }
]

// ---------------- TERRA SCREEN (3 VERTICAL POSTERS + 1 ANGLED CTA CARD) ----------------
const screenPosters = computed(() => {
  const merged = [...featuredList.value, ...allDiscoveryEvents.value]
  const seen = new Set()
  const out = []
  for (const evt of merged) {
    if (!evt?.id || seen.has(evt.id)) continue
    seen.add(evt.id)
    out.push(evt)
    if (out.length >= 3) break
  }
  return out
})

const concertEvents = computed(() => {
  const matched = allDiscoveryEvents.value.filter((e) =>
    /musik|konser|seni|desain|festival|demafest/i.test(`${e.category || ''} ${e.title || ''}`)
  )
  return (matched.length ? matched : allDiscoveryEvents.value).slice(0, 4)
})

const funEvents = computed(() => {
  const matched = allDiscoveryEvents.value.filter((e) =>
    /atraksi|hiburan|wisata|game|expo|komunitas|workshop|teknologi/i.test(
      `${e.category || ''} ${e.title || ''}`
    )
  )
  if (matched.length >= 2) return matched.slice(0, 4)
  return allDiscoveryEvents.value.slice(0, 4)
})
</script>

<template>
  <div class="min-h-screen text-slate-900">
    <!-- =================================================================== -->
    <!-- 1. COMPACT STICKY SEARCH & FILTER BAR                               -->
    <!-- =================================================================== -->
    <div class="sticky top-16 z-30 border-b border-black bg-[#fafaf9]/95 backdrop-blur-md">
      <div id="explore-catalog-anchor" class="mx-auto max-w-[1080px] px-4 sm:px-6 lg:px-8 py-2.5">
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <!-- Search Pill -->
          <form @submit.prevent="submitSearch" class="relative flex-1 flex items-center">
            <Search class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              v-model="search"
              type="text"
              placeholder="Cari event, artis / guest star, pemateri, atau kota (mis. Jogja)..."
              class="w-full rounded-full border-[1.5px] border-black bg-white pl-10 pr-24 py-2 sm:py-1.5 text-sm sm:text-[13px] text-black placeholder:text-slate-400 focus:border-black focus:bg-white focus:outline-hidden"
            />
            <button
              v-if="search"
              type="button"
              @click="search = ''"
              aria-label="Hapus pencarian"
              class="absolute right-16 top-1/2 -translate-y-1/2 text-slate-400 hover:text-black cursor-pointer"
            >
              <X class="h-3.5 w-3.5" />
            </button>
            <button
              type="submit"
              class="absolute right-1 top-1/2 -translate-y-1/2 rounded-full border border-black bg-black px-3 py-1 text-[11px] font-bold text-white hover:bg-[#72a5e4] hover:text-black transition-colors cursor-pointer"
            >
              Cari
            </button>
          </form>

          <!-- Quick Filters -->
          <div class="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0 [scrollbar-width:none]">
            <div class="relative shrink-0">
              <select
                v-model="selectedCategory"
                aria-label="Filter Kategori"
                class="terra-select rounded-full border-[1.5px] border-black bg-white px-3.5 py-1.5 pr-7 text-xs font-bold text-black hover:bg-[#72a5e4]/15 focus:outline-hidden appearance-none cursor-pointer"
              >
                <option value="">Semua Kategori</option>
                <option v-for="c in store.categories" :key="c.id" :value="c.name">{{ c.name }}</option>
              </select>
              <ChevronDown class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-black" />
            </div>

            <div class="relative shrink-0">
              <select
                v-model="sortBy"
                aria-label="Urutkan"
                class="terra-select rounded-full border-[1.5px] border-black bg-white px-3.5 py-1.5 pr-7 text-xs font-bold text-black hover:bg-[#72a5e4]/15 focus:outline-hidden appearance-none cursor-pointer"
              >
                <option value="upcoming">Terdekat</option>
                <option value="popular">Populer</option>
                <option value="newest">Terbaru</option>
              </select>
              <ChevronDown class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-black" />
            </div>

            <button
              type="button"
              @click="advancedFiltersOpen = !advancedFiltersOpen"
              class="luxury-pill inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-black px-3.5 py-1.5 text-xs font-bold cursor-pointer shrink-0"
              :class="
                advancedFiltersOpen || activeFilterCount > 0
                  ? 'bg-[#72a5e4] text-black shadow-[2px_2px_0_#000]'
                  : 'bg-white text-black hover:bg-[#72a5e4]/20'
              "
            >
              <SlidersHorizontal class="h-3 w-3" />
              <span>Filter</span>
              <span
                v-if="activeFilterCount > 0"
                class="inline-flex h-4 w-4 items-center justify-center rounded-full border border-black bg-black text-[9px] font-bold text-[#72a5e4]"
              >
                {{ activeFilterCount }}
              </span>
            </button>
          </div>
        </div>

        <!-- Expandable Advanced Filter Tray -->
        <div
          v-if="advancedFiltersOpen"
          class="pt-3 mt-2.5 border-t border-black/15 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-center"
        >
          <div class="relative">
            <select
              v-model="selectedFormat"
              aria-label="Filter Format"
              class="terra-select w-full rounded-full border border-black bg-white px-3.5 py-1.5 pr-7 text-xs font-semibold text-black focus:outline-hidden appearance-none cursor-pointer"
            >
              <option value="">Semua Format</option>
              <option value="offline">Offline</option>
              <option value="online">Online</option>
              <option value="hybrid">Hybrid</option>
            </select>
            <ChevronDown class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-black" />
          </div>

          <div class="relative">
            <select
              v-model="selectedPriceType"
              aria-label="Filter Harga"
              class="terra-select w-full rounded-full border border-black bg-white px-3.5 py-1.5 pr-7 text-xs font-semibold text-black focus:outline-hidden appearance-none cursor-pointer"
            >
              <option value="">Semua Harga</option>
              <option value="free">Gratis</option>
              <option value="paid">Berbayar</option>
            </select>
            <ChevronDown class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-black" />
          </div>

          <input
            v-model="locationQuery"
            type="text"
            placeholder="Kota / Lokasi..."
            class="w-full rounded-full border border-black bg-white px-3.5 py-1.5 text-xs text-black placeholder:text-slate-400 focus:outline-hidden"
          />

          <label class="flex items-center gap-1.5 rounded-full border border-black bg-white px-3 py-1 text-xs text-black">
            <span class="text-[10px] font-bold text-slate-500">Dari:</span>
            <input v-model="dateFrom" type="date" class="w-full bg-transparent text-xs text-black focus:outline-hidden" />
          </label>

          <label class="flex items-center gap-1.5 rounded-full border border-black bg-white px-3 py-1 text-xs text-black">
            <span class="text-[10px] font-bold text-slate-500">Sampai:</span>
            <input v-model="dateTo" type="date" class="w-full bg-transparent text-xs text-black focus:outline-hidden" />
          </label>

          <button
            type="button"
            @click="resetFilters"
            class="rounded-full border border-black bg-black hover:bg-[#72a5e4] hover:text-black px-4 py-1.5 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            Reset Filter
          </button>
        </div>

        <!-- Active Filter Chips -->
        <div v-if="activeFilterChips.length" class="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span class="text-slate-500 font-semibold text-[11px]">Filter aktif:</span>
          <button
            v-for="chip in activeFilterChips"
            :key="chip.key"
            type="button"
            @click="clearFilterChip(chip.key)"
            class="inline-flex items-center gap-1 rounded-full border border-black bg-[#72a5e4]/25 px-2.5 py-0.5 text-[11px] font-bold text-black hover:bg-[#72a5e4]/45 cursor-pointer"
          >
            <span>{{ chip.label }}</span>
            <X class="h-3 w-3" />
          </button>
          <button
            type="button"
            @click="resetFilters"
            class="text-[11px] font-bold text-black hover:text-[#3b77c2] underline ml-1 cursor-pointer"
          >
            Hapus Semua
          </button>
        </div>
      </div>
    </div>

    <!-- =================================================================== -->
    <!-- 2. HERO COVERFLOW CAROUSEL (GLASS STAGE, REFERENCE-MATCHED)         -->
    <!-- =================================================================== -->
    <section
      v-if="!isFilterActive"
      class="hero-stage relative w-full overflow-hidden border-b-2 border-black"
      @mouseenter="heroPaused = true"
      @mouseleave="heroPaused = false"
    >
      <!-- Soft cobalt atmosphere -->
      <div class="absolute inset-0 bg-gradient-to-b from-[#9dbde6] via-[#86abdb] to-[#7aa2d6]" />
      <div
        class="pointer-events-none absolute inset-0"
        style="background: radial-gradient(ellipse at 50% 45%, rgba(255, 255, 255, 0.35), transparent 62%);"
      />

      <div class="relative z-10 w-full px-0 pt-4 sm:pt-6 pb-5">
        <template v-if="heroSlides.length">
          <!-- 3D coverflow stage -->
          <div
            class="relative mx-auto w-full h-[235px] sm:h-[345px] lg:h-[430px] xl:h-[470px] [--card-w:calc(100vw-20px)] sm:[--card-w:calc(100vw-48px)] lg:[--card-w:min(94vw,1480px)] [--spread:85vw] sm:[--spread:72vw] lg:[--spread:68vw] touch-pan-y select-none"
            style="perspective: 1400px;"
            @touchstart.passive="onHeroTouchStart"
            @touchend.passive="onHeroTouchEnd"
            @touchcancel.passive="onHeroTouchCancel"
            @click.capture="onHeroCardClick"
          >
            <!-- Cards (Full Image Only) -->
            <div
              v-for="(slide, idx) in heroSlides"
              :key="`cf-${slide.id}`"
              class="hero-card absolute left-1/2 top-[12px] sm:top-[18px]"
              :style="coverflowStyle(idx)"
            >
              <!-- Focused ticket/event card -->
              <RouterLink
                v-if="idx === activeSlide"
                :to="`/events/${slide.slug || slide.id}`"
                :aria-label="slide.title"
                class="group/card relative block h-[210px] sm:h-[310px] lg:h-[390px] xl:h-[430px] w-full overflow-hidden rounded-[20px] border-2 border-black bg-black shadow-[5px_5px_0_#000]"
              >
                <img
                  :src="slide.banner_url || slide.poster_url || FALLBACK_POSTER"
                  :alt="slide.title"
                  class="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover/card:scale-[1.03]"
                />
              </RouterLink>

              <!-- Side cards -->
              <button
                v-else
                type="button"
                :aria-label="`Lihat ${slide.title}`"
                @click="goToSlide(idx)"
                class="relative block h-[210px] sm:h-[310px] lg:h-[390px] xl:h-[430px] w-full overflow-hidden rounded-[20px] border-2 border-black/70 bg-black cursor-pointer"
              >
                <img
                  :src="slide.banner_url || slide.poster_url || FALLBACK_POSTER"
                  :alt="slide.title"
                  class="absolute inset-0 h-full w-full object-cover"
                />
              </button>
            </div>
          </div>

          <!-- Dots -->
          <div v-if="heroSlides.length > 1" class="mt-2 flex items-center justify-center gap-1.5">
            <button
              v-for="(slide, idx) in heroSlides"
              :key="`dot-${slide.id}`"
              type="button"
              :aria-label="`Pilih slide ${idx + 1}`"
              @click="goToSlide(idx)"
              class="h-1.5 rounded-full transition-all cursor-pointer"
              :class="idx === activeSlide ? 'w-6 bg-black' : 'w-1.5 bg-black/30 hover:bg-black/60'"
            />
          </div>
        </template>

        <!-- Loading skeleton -->
        <div v-else class="relative mx-auto flex h-[235px] sm:h-[345px] lg:h-[430px] xl:h-[470px] items-center justify-center">
          <div class="h-[210px] sm:h-[310px] lg:h-[390px] xl:h-[430px] w-[calc(100vw-20px)] sm:w-[calc(100vw-48px)] lg:w-[min(94vw,1480px)] animate-pulse rounded-[20px] border-2 border-black/20 bg-white/30" />
        </div>
      </div>
    </section>

    <!-- =================================================================== -->
    <!-- 3. MAIN CONTENT CONTAINER                                           -->
    <!-- =================================================================== -->
    <div class="mx-auto max-w-[1080px] px-4 sm:px-6 lg:px-8 pt-8 pb-16">
      <!-- ----------------------------------------------------------------- -->
      <!-- A. FILTERED CATALOG VIEW                                          -->
      <!-- ----------------------------------------------------------------- -->
      <div v-if="isFilterActive" class="space-y-6">
        <div class="flex items-center justify-between border-b border-black/15 pb-3">
          <div>
            <h1 class="text-xl font-black text-black">
              Hasil Pencarian Acara
            </h1>
            <p class="text-xs text-slate-500 mt-0.5">
              Menampilkan <span class="font-bold text-black">{{ totalCount }}</span> event
            </p>
          </div>
          <button
            type="button"
            @click="resetFilters"
            class="inline-flex items-center gap-1 rounded-full border border-black bg-white px-3.5 py-1.5 text-xs font-bold text-black hover:bg-[#72a5e4] transition-colors cursor-pointer"
          >
            <ChevronLeft class="h-3.5 w-3.5" />
            <span>Kembali ke Jelajah</span>
          </button>
        </div>

        <!-- Skeleton Grid -->
        <div v-if="loading && !items.length" class="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          <div v-for="n in 8" :key="n" class="space-y-2 animate-pulse">
            <div class="aspect-[16/9] rounded-xl border border-black/20 bg-slate-200" />
            <div class="h-3 w-1/3 bg-slate-200 rounded" />
            <div class="h-4 w-full bg-slate-200 rounded" />
            <div class="h-3 w-1/2 bg-slate-200 rounded" />
          </div>
        </div>

        <!-- Results Grid -->
        <div v-else-if="items.length" class="space-y-8">
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <ExploreEventCard v-for="evt in items" :key="evt.id" :event="evt" :search-query="search" />
          </div>

          <!-- TERRA Pagination -->
          <div v-if="totalPages > 1" class="flex items-center justify-center gap-3 pt-4 text-xs">
            <button
              type="button"
              :disabled="currentPage <= 1"
              @click="currentPage--"
              class="rounded-full border-[1.5px] border-black bg-white px-4 py-1.5 font-bold text-black disabled:opacity-40 cursor-pointer hover:bg-[#72a5e4] transition-colors"
            >
              Sebelumnya
            </button>
            <span class="font-mono font-bold text-black">
              Halaman {{ currentPage }} / {{ totalPages }}
            </span>
            <button
              type="button"
              :disabled="currentPage >= totalPages"
              @click="currentPage++"
              class="rounded-full border-[1.5px] border-black bg-white px-4 py-1.5 font-bold text-black disabled:opacity-40 cursor-pointer hover:bg-[#72a5e4] transition-colors"
            >
              Berikutnya
            </button>
          </div>
        </div>

        <!-- Empty Filtered State (No Emoji) -->
        <div
          v-else
          class="rounded-2xl border-2 border-black bg-white p-10 text-center shadow-[4px_4px_0_#000] max-w-lg mx-auto"
        >
          <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-black bg-[#72a5e4] text-black shadow-[2px_2px_0_#000]">
            <SearchX class="h-6 w-6" />
          </div>
          <h3 class="mt-4 text-lg font-black text-black">
            Tidak ada event ditemukan
          </h3>
          <p class="mt-1 text-xs text-slate-600">
            Coba ubah kata kunci pencarian atau bersihkan filter yang aktif.
          </p>
          <button
            type="button"
            @click="resetFilters"
            class="luxury-pill mt-5 inline-flex items-center gap-1.5 rounded-full border border-black bg-black px-5 py-2 text-xs font-bold text-white hover:bg-[#72a5e4] hover:text-black cursor-pointer"
          >
            <span>Reset Semua Filter</span>
          </button>
        </div>
      </div>

      <!-- ----------------------------------------------------------------- -->
      <!-- B. DISCOVERY MODE (REFERENCE SECTION ORDER, TERRA THEME)          -->
      <!-- ----------------------------------------------------------------- -->
      <div v-else class="space-y-12">
        <!-- SECTION 1: EVENT SERU UNTUKMU -->
        <section class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <h2 class="flex items-center gap-2.5 text-base sm:text-lg font-black text-black">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg border border-black bg-[#72a5e4] text-black shadow-[2px_2px_0_#000]">
                <Compass class="h-4 w-4" />
              </span>
              <span>Event Seru Untukmu</span>
            </h2>
            <button
              type="button"
              @click="applyQuickFilter({ resetFirst: true, showAll: true })"
              class="inline-flex items-center gap-1 text-xs font-bold text-black hover:text-[#3b77c2] cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>

          <div v-if="discoveryLoading && !recommendedEvents.length" class="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <div v-for="n in 4" :key="n" class="space-y-2 animate-pulse">
              <div class="aspect-[16/9] rounded-xl border border-black/20 bg-slate-200" />
              <div class="h-3 w-1/3 bg-slate-200 rounded" />
              <div class="h-4 w-full bg-slate-200 rounded" />
            </div>
          </div>

          <div v-else class="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <ExploreEventCard
              v-for="evt in recommendedEvents"
              :key="`rec-${evt.id}`"
              :event="evt"
            />
          </div>
        </section>

        <!-- SECTION 2: LAGI TRENDING (3 WIDE 16:9 BANNERS) -->
        <section v-if="trendingEvents.length" class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <h2 class="flex items-center gap-2.5 text-base sm:text-lg font-black text-black">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg border border-black bg-black text-[#72a5e4] shadow-[2px_2px_0_#72a5e4]">
                <TrendingUp class="h-4 w-4" />
              </span>
              <span>Lagi Trending</span>
            </h2>
            <button
              type="button"
              @click="applyQuickFilter({ resetFirst: true, sort: 'popular' })"
              class="inline-flex items-center gap-1 text-xs font-bold text-black hover:text-[#3b77c2] cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5">
            <RouterLink
              v-for="(evt, idx) in trendingEvents"
              :key="`trend-${evt.id}`"
              :to="`/events/${evt.slug || evt.id}`"
              class="group cursor-pointer space-y-2.5"
            >
              <div class="relative aspect-[16/9] w-full overflow-hidden rounded-xl border-[1.5px] border-black bg-[#0f172a] transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-[4px_4px_0_#000]">
                <img
                  :src="evt.banner_url || evt.poster_url || FALLBACK_POSTER"
                  :alt="evt.title"
                  loading="lazy"
                  class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span class="absolute top-2.5 left-2.5 rounded-md border border-black bg-[#72a5e4] px-2 py-0.5 font-mono text-[10px] font-black text-black shadow-[2px_2px_0_#000]">
                  #0{{ idx + 1 }}
                </span>
              </div>

              <div class="space-y-1">
                <h3 class="text-sm font-extrabold text-black line-clamp-1 group-hover:text-[#3b77c2] transition-colors">
                  {{ evt.title }}
                </h3>
                <div class="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Flame class="h-3.5 w-3.5 text-[#3b77c2]" />
                  <span>Trending #{{ idx + 1 }}</span>
                  <span class="text-slate-400 font-normal">•</span>
                  <span class="font-mono text-black">{{ getPriceDisplay(evt) }}</span>
                </div>
              </div>
            </RouterLink>
          </div>
        </section>

        <!-- SECTION 3: EVENT2GO (SPLIT GRAPHIC WIDGET + 5-ROW SCHEDULE TIMELINE) -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <!-- Left Isometric TERRA Ticket Kiosk SVG Card -->
          <div class="lg:col-span-4 rounded-2xl border-2 border-black bg-[#0f172a] p-5 text-white shadow-[5px_5px_0_#000] flex flex-col justify-between relative overflow-hidden min-h-[300px]">
            <div
              class="pointer-events-none absolute inset-0 opacity-15"
              style="
                background-image:
                  linear-gradient(to right, rgba(114, 165, 228, 0.35) 1px, transparent 1px),
                  linear-gradient(to bottom, rgba(114, 165, 228, 0.35) 1px, transparent 1px);
                background-size: 22px 22px;
              "
            />

            <div class="relative z-10 flex items-center justify-between">
              <span class="inline-flex items-center gap-1.5 rounded-md border border-black bg-[#72a5e4] px-2.5 py-1 font-mono text-[10px] font-black uppercase tracking-wider text-black">
                <Ticket class="h-3.5 w-3.5" />
                <span>TERRA • 2GO</span>
              </span>
              <span class="font-mono text-[10px] uppercase tracking-widest text-slate-400">
                LIVE AGENDA
              </span>
            </div>

            <!-- Custom Architectural Isometric Ticket Kiosk SVG -->
            <div class="relative z-10 my-4 flex items-center justify-center">
              <svg viewBox="0 0 240 165" class="w-full max-w-[210px] h-auto" fill="none" aria-hidden="true">
                <!-- Base Shadow Platform -->
                <polygon points="48,136 124,104 202,130 126,160" fill="#000000" fill-opacity="0.55" />
                <polygon points="40,128 118,96 196,122 118,152" fill="#72a5e4" stroke="#000000" stroke-width="2.5" stroke-linejoin="round" />

                <!-- Kiosk Monitor Body (Isometric) -->
                <polygon points="64,34 148,12 182,30 172,116 90,138 56,118" fill="#fafaf9" stroke="#000000" stroke-width="2.5" stroke-linejoin="round" />
                <!-- Side Depth -->
                <polygon points="56,118 64,34 90,50 90,138" fill="#1e293b" stroke="#000000" stroke-width="2.5" stroke-linejoin="round" />
                <!-- Screen Window -->
                <polygon points="98,52 172,34 166,104 96,124" fill="#0f172a" stroke="#000000" stroke-width="2" stroke-linejoin="round" />
                <!-- Screen UI Bars -->
                <polygon points="106,62 162,48 160,64 104,78" fill="#72a5e4" />
                <line x1="104" y1="88" x2="156" y2="75" stroke="#fafaf9" stroke-width="2.5" stroke-linecap="round" />
                <line x1="103" y1="98" x2="142" y2="88" stroke="#72a5e4" stroke-width="2.5" stroke-linecap="round" />
                <line x1="102" y1="108" x2="132" y2="100" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" />

                <!-- Floating Ticket Stub -->
                <g transform="translate(24 44) rotate(-8)">
                  <rect x="0" y="0" width="54" height="30" rx="5" fill="#72a5e4" stroke="#000000" stroke-width="2.2" />
                  <line x1="16" y1="0" x2="16" y2="30" stroke="#000000" stroke-width="1.5" stroke-dasharray="3 2" />
                  <line x1="23" y1="10" x2="46" y2="10" stroke="#000000" stroke-width="2" stroke-linecap="round" />
                  <line x1="23" y1="18" x2="39" y2="18" stroke="#000000" stroke-width="2" stroke-linecap="round" />
                </g>
              </svg>
            </div>

            <div class="relative z-10 space-y-3">
              <div>
                <h3 class="text-base font-black leading-snug text-white">
                  Semua agenda event dalam genggaman.
                </h3>
                <p class="mt-0.5 text-[11px] text-slate-300">
                  Pantau jadwal terdekat dan amankan tiket QR instan tanpa antre.
                </p>
              </div>
              <button
                type="button"
                @click="applyQuickFilter({ resetFirst: true, showAll: true })"
                class="luxury-pill w-full rounded-xl border border-black bg-[#72a5e4] py-2 text-xs font-black text-black hover:bg-white transition-colors cursor-pointer"
              >
                Lihat Jadwal
              </button>
            </div>
          </div>

          <!-- Right Schedule Timeline List -->
          <div class="lg:col-span-8 rounded-2xl border-[1.5px] border-black bg-white p-5 sm:p-6 shadow-[4px_4px_0_#000] flex flex-col justify-between">
            <div>
              <!-- Header + Tabs -->
              <div class="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 pb-3.5">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="flex items-center gap-2 font-black text-base text-black mr-1">
                    <span class="flex h-7 w-7 items-center justify-center rounded-lg border border-black bg-[#72a5e4] text-black">
                      <CalendarDays class="h-4 w-4" />
                    </span>
                    <span>Event2Go</span>
                  </span>

                  <button
                    v-for="t in scheduleTabs"
                    :key="t.key"
                    type="button"
                    @click="scheduleTab = t.key"
                    class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition-all cursor-pointer"
                    :class="
                      scheduleTab === t.key
                        ? 'border-black bg-[#72a5e4] text-black shadow-[2px_2px_0_#000]'
                        : 'border-black/25 bg-white text-slate-700 hover:border-black'
                    "
                  >
                    <component :is="t.icon" class="h-3 w-3" />
                    <span>{{ t.label }}</span>
                    <span
                      class="rounded-full px-1.5 py-0.2 text-[10px] font-mono leading-tight"
                      :class="
                        scheduleTab === t.key
                          ? 'bg-black/15 text-black'
                          : 'bg-slate-100 text-slate-600'
                      "
                    >
                      {{ scheduleTabCounts[t.key] ?? 0 }}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  @click="applyQuickFilter({ resetFirst: true, showAll: true })"
                  class="inline-flex items-center gap-1 text-xs font-bold text-black hover:text-[#3b77c2] cursor-pointer"
                >
                  <span>Lihat Semua Event</span>
                  <ChevronRight class="h-3.5 w-3.5" />
                </button>
              </div>

              <!-- 5 Stacked Timeline Rows -->
              <div v-if="activeScheduleEvents.length > 0" class="mt-4 relative">
                <RouterLink
                  v-for="(evt, idx) in activeScheduleEvents"
                  :key="`sched-${evt.id}`"
                  :to="`/events/${evt.slug || evt.id}`"
                  class="group relative flex items-center gap-3.5 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-[#fafaf9]"
                >
                  <!-- Timeline Vertical Rail connecting Date Boxes -->
                  <div class="relative flex flex-col items-center shrink-0">
                    <div
                      v-if="idx < activeScheduleEvents.length - 1"
                      class="pointer-events-none absolute top-11 bottom-[-18px] left-1/2 -translate-x-1/2 border-l border-dashed border-black/30"
                    />
                    <div class="relative z-10 flex h-11 w-11 flex-col items-center justify-center rounded-xl border border-black bg-white group-hover:bg-[#72a5e4] transition-colors shadow-[2px_2px_0_#000]">
                      <span class="font-mono text-sm font-black leading-none text-black">
                        {{ getCalendarParts(evt.start_at || evt.start_date).day }}
                      </span>
                      <span class="font-mono text-[9px] font-bold uppercase text-slate-600 mt-0.5">
                        {{ getCalendarParts(evt.start_at || evt.start_date).month }}
                      </span>
                    </div>
                  </div>

                  <!-- Event Info -->
                  <div class="flex-1 min-w-0 space-y-0.5">
                    <h4 class="text-[13px] font-extrabold text-black truncate group-hover:text-[#3b77c2] transition-colors">
                      {{ evt.title }}
                    </h4>
                    <p class="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                      <span>{{ formatDate(evt.start_at || evt.start_date) }}</span>
                      <span>•</span>
                      <MapPin class="h-3 w-3 shrink-0 text-slate-400" />
                      <span class="truncate">{{ evt.venue_name || evt.location_name || 'Online' }}</span>
                    </p>
                  </div>

                  <!-- Mini 16:9 Thumbnail -->
                  <div class="w-24 sm:w-28 aspect-[16/9] rounded-lg border border-black overflow-hidden bg-slate-100 shrink-0">
                    <img
                      :src="evt.banner_url || evt.poster_url || FALLBACK_POSTER"
                      :alt="evt.title"
                      loading="lazy"
                      class="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                </RouterLink>
              </div>
              <div
                v-else
                class="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-black/25 bg-[#fafaf9] px-4 py-10 text-center"
              >
                <div class="flex h-10 w-10 items-center justify-center rounded-xl border border-black bg-white text-slate-700 shadow-[2px_2px_0_#000]">
                  <CalendarDays class="h-5 w-5" />
                </div>
                <p class="mt-3 text-sm font-bold text-black">
                  Belum ada event terjadwal untuk {{ activeScheduleTabLabel }}.
                </p>
                <p class="mt-1 text-xs text-slate-500">
                  Coba cek rentang waktu lain atau lihat seluruh agenda event yang tersedia.
                </p>
                <button
                  type="button"
                  @click="scheduleTab = 'all'"
                  class="mt-3 rounded-full border border-black bg-[#72a5e4] px-4 py-1.5 text-xs font-bold text-black shadow-[2px_2px_0_#000] hover:bg-white transition-colors cursor-pointer"
                >
                  Lihat Semua Jadwal
                </button>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 4: TERRA SPOTLIGHT BANNER + 10-ICON CATEGORY STRIP -->
        <section class="space-y-5">
          <!-- Horizontal TERRA Spotlight Promo Banner -->
          <div class="relative overflow-hidden rounded-2xl border-2 border-black bg-[#0f172a] p-5 sm:p-6 text-white shadow-[4px_4px_0_#000]">
            <!-- Subtle Cobalt Geometric Backdrop -->
            <div
              class="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-[#72a5e4]/20 blur-2xl"
            />
            <div
              class="pointer-events-none absolute inset-0 opacity-15"
              style="
                background-image:
                  linear-gradient(to right, rgba(114, 165, 228, 0.35) 1px, transparent 1px),
                  linear-gradient(to bottom, rgba(114, 165, 228, 0.35) 1px, transparent 1px);
                background-size: 24px 24px;
              "
            />

            <div class="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <!-- Left Title Block -->
              <div class="space-y-1.5 max-w-md">
                <div class="flex items-center gap-2">
                  <span class="inline-block -rotate-2 rounded-md border border-black bg-[#72a5e4] px-2 py-0.5 font-mono text-[10px] font-black uppercase text-black">
                    BARU
                  </span>
                  <span class="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#72a5e4]">
                    SISTEM TIKET TERVERIFIKASI
                  </span>
                </div>
                <h3 class="text-xl sm:text-2xl font-black tracking-tight text-white">
                  TERRA SPOTLIGHT
                </h3>
                <p class="text-xs text-slate-300">
                  Pembayaran QRIS, Virtual Account, &amp; e-ticket instan langsung masuk ke akun kamu.
                </p>
              </div>

              <!-- Center 3 Angled Feature Mini-Cards -->
              <div class="grid grid-cols-3 gap-2.5 sm:gap-3">
                <div class="rounded-xl border border-black bg-[#72a5e4] p-2.5 text-black shadow-[2px_2px_0_#000] -rotate-1">
                  <QrCode class="h-4 w-4 mb-1" />
                  <p class="text-[11px] font-black leading-tight">QR Instan</p>
                  <p class="text-[9px] font-semibold text-black/75 mt-0.5">Langsung terbit</p>
                </div>
                <div class="rounded-xl border border-black bg-white p-2.5 text-black shadow-[2px_2px_0_#000] rotate-1">
                  <ShieldCheck class="h-4 w-4 mb-1 text-[#3b77c2]" />
                  <p class="text-[11px] font-black leading-tight">Midtrans Resmi</p>
                  <p class="text-[9px] font-semibold text-slate-600 mt-0.5">Transaksi aman</p>
                </div>
                <div class="rounded-xl border border-black bg-[#1e293b] p-2.5 text-white shadow-[2px_2px_0_#000] -rotate-1">
                  <Zap class="h-4 w-4 mb-1 text-[#72a5e4]" />
                  <p class="text-[11px] font-black leading-tight">Tanpa Antre</p>
                  <p class="text-[9px] font-semibold text-slate-300 mt-0.5">Fast-lane gate</p>
                </div>
              </div>

              <!-- Right CTA -->
              <div class="shrink-0">
                <button
                  type="button"
                  @click="applyQuickFilter({ resetFirst: true, showAll: true })"
                  class="luxury-pill inline-flex items-center gap-1.5 rounded-full border border-black bg-[#72a5e4] px-5 py-2 text-xs font-black text-black shadow-[3px_3px_0_#000] hover:bg-white cursor-pointer"
                >
                  <span>Eksplor Event</span>
                  <ArrowRight class="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <!-- 10-Icon TERRA Category Strip -->
          <div class="grid grid-cols-5 lg:grid-cols-10 gap-2.5 sm:gap-3 pt-1">
            <button
              v-for="cat in terraCategories"
              :key="cat.label"
              type="button"
              @click="applyQuickFilter({ resetFirst: true, ...cat.filter })"
              class="group flex flex-col items-center gap-1.5 cursor-pointer"
            >
              <div class="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-xl border-[1.5px] border-black bg-white text-black transition-all duration-200 group-hover:-translate-y-0.5 group-hover:bg-[#72a5e4] group-hover:shadow-[2px_2px_0_#000]">
                <component :is="cat.icon" class="h-5 w-5" />
              </div>
              <span class="text-[10px] sm:text-[11px] font-bold text-slate-800 text-center leading-tight line-clamp-2 group-hover:text-black">
                {{ cat.label }}
              </span>
            </button>
          </div>
        </section>

        <!-- SECTION 5: TERRA SCREEN (3 VERTICAL 2:3 POSTERS + 1 ANGLED CTA CARD) -->
        <section v-if="screenPosters.length" class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <h2 class="flex items-center gap-2.5 text-base sm:text-lg font-black text-black">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg border border-black bg-[#72a5e4] text-black shadow-[2px_2px_0_#000]">
                <Clapperboard class="h-4 w-4" />
              </span>
              <span>TERRA Screen</span>
            </h2>
            <button
              type="button"
              @click="applyQuickFilter({ resetFirst: true, showAll: true })"
              class="inline-flex items-center gap-1 text-xs font-bold text-black hover:text-[#3b77c2] cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            <!-- 3 Vertical 2:3 Poster Cards -->
            <RouterLink
              v-for="evt in screenPosters"
              :key="`screen-${evt.id}`"
              :to="`/events/${evt.slug || evt.id}`"
              class="luxury-card group relative aspect-[2/3] overflow-hidden rounded-2xl border-[1.5px] border-black bg-[#0f172a]"
            >
              <img
                :src="evt.poster_url || evt.banner_url || FALLBACK_POSTER"
                :alt="evt.title"
                loading="lazy"
                class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div class="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
              <div class="absolute inset-x-0 bottom-0 p-2.5 sm:p-3.5 text-white space-y-1">
                <span class="inline-block rounded-md border border-black bg-[#72a5e4] px-2 py-0.5 text-[9px] font-black uppercase text-black">
                  {{ evt.category || 'Spotlight' }}
                </span>
                <h4 class="text-xs sm:text-sm font-extrabold leading-snug line-clamp-2">
                  {{ evt.title }}
                </h4>
                <div class="flex items-center justify-between gap-1 text-[10px] text-slate-300 pt-0.5">
                  <span class="truncate">{{ formatDate(evt.start_at || evt.start_date) }}</span>
                  <span class="font-mono font-bold text-[#72a5e4] shrink-0">{{ getPriceDisplay(evt) }}</span>
                </div>
              </div>
            </RouterLink>

            <!-- 4th Card: Angled Diagonal TERRA Showcase Card -->
            <div class="relative aspect-[2/3] overflow-hidden rounded-2xl border-2 border-black bg-[#0f172a] p-3 sm:p-5 text-white shadow-[4px_4px_0_#000] flex flex-col justify-between">
              <!-- Angled Cobalt Geometric Overlay Cut -->
              <div
                class="pointer-events-none absolute inset-y-0 right-0 w-[86%] bg-[#16233b] border-l-2 border-[#72a5e4]"
                style="clip-path: polygon(18% 0, 100% 0, 100% 100%, 0% 100%)"
              />

              <div class="relative z-10 space-y-1.5 sm:space-y-2.5 sm:pt-2">
                <span class="inline-block rounded-md border border-black bg-[#72a5e4] px-1.5 sm:px-2 py-0.5 font-mono text-[8px] sm:text-[10px] font-black uppercase text-black">
                  TERRA SCREEN
                </span>
                <h3 class="text-sm sm:text-xl font-black leading-tight text-white">
                  Temukan panggung berikutnya di TERRA.
                </h3>
                <p class="text-[10px] sm:text-xs text-slate-300 leading-snug sm:leading-relaxed line-clamp-3 sm:line-clamp-none">
                  Jelajahi festival musik, konferensi teknologi, dan pertunjukan pilihan.
                </p>
              </div>

              <div class="relative z-10 space-y-2 sm:space-y-4 pt-2">
                <button
                  type="button"
                  @click="applyQuickFilter({ resetFirst: true, showAll: true })"
                  class="luxury-pill w-full rounded-xl border border-black bg-[#72a5e4] py-1.5 sm:py-2 text-[11px] sm:text-xs font-black text-black shadow-[2px_2px_0_#000] hover:bg-white cursor-pointer"
                >
                  Lihat Jadwal
                </button>

                <!-- Custom Minimal Geometric Ticket SVG -->
                <div class="hidden sm:flex justify-end">
                  <svg viewBox="0 0 92 48" class="h-10 w-auto" fill="none" aria-hidden="true">
                    <rect x="4" y="6" width="82" height="36" rx="7" fill="#72a5e4" stroke="#000000" stroke-width="2.5" />
                    <circle cx="4" cy="24" r="5" fill="#16233b" stroke="#000000" stroke-width="2" />
                    <circle cx="86" cy="24" r="5" fill="#16233b" stroke="#000000" stroke-width="2" />
                    <line x1="28" y1="7" x2="28" y2="41" stroke="#000000" stroke-width="2" stroke-dasharray="4 3" />
                    <line x1="38" y1="18" x2="72" y2="18" stroke="#000000" stroke-width="2.5" stroke-linecap="round" />
                    <line x1="38" y1="28" x2="60" y2="28" stroke="#000000" stroke-width="2.5" stroke-linecap="round" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 6: KONSER SPESIAL UNTUKMU -->
        <section v-if="concertEvents.length" class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <h2 class="flex items-center gap-2.5 text-base sm:text-lg font-black text-black">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg border border-black bg-black text-[#72a5e4] shadow-[2px_2px_0_#72a5e4]">
                <Music class="h-4 w-4" />
              </span>
              <span>Konser Spesial Untukmu</span>
            </h2>
            <button
              type="button"
              @click="applyQuickFilter({ resetFirst: true, category: 'Musik & Konser' })"
              class="inline-flex items-center gap-1 text-xs font-bold text-black hover:text-[#3b77c2] cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <ExploreEventCard
              v-for="evt in concertEvents"
              :key="`concert-${evt.id}`"
              :event="evt"
            />
          </div>
        </section>

        <!-- SECTION 7: SIAP SERU-SERUAN? -->
        <section v-if="funEvents.length" class="space-y-4">
          <div class="flex items-center justify-between gap-3">
            <h2 class="flex items-center gap-2.5 text-base sm:text-lg font-black text-black">
              <span class="flex h-7 w-7 items-center justify-center rounded-lg border border-black bg-[#72a5e4] text-black shadow-[2px_2px_0_#000]">
                <Zap class="h-4 w-4" />
              </span>
              <span>Siap Seru-seruan?</span>
            </h2>
            <button
              type="button"
              @click="applyQuickFilter({ resetFirst: true, showAll: true })"
              class="inline-flex items-center gap-1 text-xs font-bold text-black hover:text-[#3b77c2] cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <ExploreEventCard
              v-for="evt in funEvents"
              :key="`fun-${evt.id}`"
              :event="evt"
            />
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hero-card {
  width: var(--card-w);
  transform-style: preserve-3d;
  transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.6s ease, filter 0.6s ease;
  will-change: transform;
}
@media (prefers-reduced-motion: reduce) {
  .hero-card { transition: none; }
}
</style>
