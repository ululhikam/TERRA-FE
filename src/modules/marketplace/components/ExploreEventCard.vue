<script setup>
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Ticket } from 'lucide-vue-next'
import { formatDate, formatCurrency, getEventMediaCandidates } from '@/utils/formatters'

const props = defineProps({
  event: {
    type: Object,
    required: true
  },
  badge: {
    type: String,
    default: ''
  },
  searchQuery: {
    type: String,
    default: ''
  },
  orientation: {
    type: String,
    default: 'horizontal'
  }
})

const candidateIdx = ref(0)

const imageCandidates = computed(() => getEventMediaCandidates(props.event, props.orientation))

const imageSrc = computed(() => imageCandidates.value[candidateIdx.value] || '')

watch(
  () => [props.event?.id, props.event?.banner_url, props.event?.poster_url, props.orientation],
  () => {
    candidateIdx.value = 0
  }
)

function handleImageError() {
  candidateIdx.value += 1
}

const priceDisplay = computed(() => {
  const types = props.event?.ticket_types || []
  if (!types.length) return 'Gratis'
  const prices = types.map((t) => Number(t.price || 0))
  const minPrice = Math.min(...prices)
  return minPrice === 0 ? 'Gratis' : formatCurrency(minPrice)
})

const badgeLabel = computed(() => {
  if (props.badge) return props.badge
  const type = String(props.event?.location_type || '').toLowerCase()
  if (type === 'online') return 'Online'
  if (type === 'hybrid') return 'Hybrid'
  return ''
})

const dateDisplay = computed(() => {
  const raw = props.event?.start_date || props.event?.start_at
  if (!raw) return 'Segera Hadir'
  try {
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) return formatDate(raw)
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(d)
  } catch {
    return formatDate(raw)
  }
})

const venueDisplay = computed(() => {
  return props.event?.venue_name || props.event?.location_name || 'Online Event'
})

const matchedSpeaker = computed(() => {
  const q = String(props.searchQuery || '').trim().toLowerCase()
  if (!q) return null
  const speakers = Array.isArray(props.event?.speakers) ? props.event.speakers : []
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2)
  return (
    speakers.find((sp) => {
      const hay = `${sp?.name || ''} ${sp?.role_title || ''} ${sp?.topic || ''}`.toLowerCase()
      return hay.includes(q) || (tokens.length > 0 && tokens.every((t) => hay.includes(t)))
    }) || null
  )
})
</script>

<template>
  <RouterLink
    :to="`/events/${event.slug || event.id}`"
    class="group flex flex-col cursor-pointer"
  >
    <!-- 16:9 Thumbnail with TERRA Neo-Brutalist Border & Hover Lift -->
    <div
      class="relative aspect-[16/9] w-full overflow-hidden rounded-xl border-[1.5px] border-black bg-[#fafaf9] transition-all duration-200 group-hover:-translate-y-0.5 group-hover:shadow-[4px_4px_0_#000]"
    >
      <img
        v-if="imageSrc"
        :src="imageSrc"
        :alt="event.title"
        loading="lazy"
        @error="handleImageError"
        class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />

      <!-- Clean Geometric TERRA Fallback when no banner/poster -->
      <div
        v-else
        class="relative flex h-full w-full items-center justify-center bg-[#0f172a] overflow-hidden"
      >
        <div
          class="absolute inset-0 opacity-20"
          style="
            background-image:
              linear-gradient(to right, rgba(114, 165, 228, 0.35) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(114, 165, 228, 0.35) 1px, transparent 1px);
            background-size: 18px 18px;
          "
        />
        <div class="relative z-10 flex h-11 w-11 items-center justify-center rounded-xl border border-black bg-[#72a5e4] text-black shadow-[2px_2px_0_#000]">
          <Ticket class="h-5 w-5" />
        </div>
      </div>

      <!-- Optional Online / Hybrid Format Badge -->
      <span
        v-if="badgeLabel"
        class="absolute top-2 right-2 rounded-md border border-white/20 bg-black/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white"
      >
        {{ badgeLabel }}
      </span>
    </div>

    <!-- Borderless Editorial Metadata Below Poster -->
    <div class="pt-2.5 flex flex-col flex-1">
      <p class="text-[11px] font-mono font-medium text-slate-500 truncate">
        {{ dateDisplay }}
      </p>

      <h3 class="mt-0.5 text-[13px] sm:text-sm font-extrabold text-black leading-snug line-clamp-2 group-hover:text-[#3b77c2] transition-colors min-h-[2.4rem]">
        {{ event.title }}
      </h3>

      <p class="mt-1 text-[11px] text-slate-500 truncate">
        {{ venueDisplay }}
      </p>

      <p
        v-if="matchedSpeaker"
        class="mt-1 inline-flex w-fit max-w-full items-center rounded-full border border-black/25 bg-[#72a5e4]/25 px-2 py-0.5 text-[10px] font-bold text-black truncate"
      >
        Lineup: {{ matchedSpeaker.name }}
      </p>

      <div class="mt-auto pt-2.5">
        <p class="text-[10px] font-semibold text-slate-400 leading-none">Mulai dari</p>
        <p
          class="mt-1 text-[13px] sm:text-sm font-black font-mono leading-none"
          :class="priceDisplay === 'Gratis' ? 'inline-block rounded border border-black/20 bg-[#72a5e4]/25 px-1.5 py-0.5 text-black' : 'text-black'"
        >
          {{ priceDisplay }}
        </p>
      </div>
    </div>
  </RouterLink>
</template>
