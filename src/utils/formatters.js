export function parseEventDateAssumingWib(dateStr) {
  if (!dateStr) return null
  if (dateStr instanceof Date) {
    return Number.isNaN(dateStr.getTime()) ? null : dateStr
  }
  const raw = String(dateStr).trim()
  if (!raw) return null
  const hasExplicitTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
  const isNaiveDateTime = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(raw)
  const normalized = !hasExplicitTz && isNaiveDateTime
    ? `${raw.replace(' ', 'T')}+07:00`
    : raw
  const date = new Date(normalized)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(dateStr, options = {}) {
  const date = parseEventDateAssumingWib(dateStr)
  if (!date) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
    ...options
  }).format(date)
}

export function formatDateTime(dateStr) {
  const date = parseEventDateAssumingWib(dateStr)
  if (!date) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  }).format(date)
}

export function formatCurrency(amount, currency = 'IDR') {
  if (!amount || Number(amount) === 0) return 'Gratis'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(amount)
}

export function formatRupiah(amount, currency = 'IDR') {
  const num = Number(amount)
  const safe = Number.isFinite(num) ? num : 0
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(safe)
}

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

export function sanitizeCsvCell(val) {
  let str = String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
  if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(\.\d+)?$/.test(str)) {
    str = `'${str}`
  }
  return `"${str.replace(/"/g, '""')}"`
}

export function formatCsvPhone(phone) {
  const raw = String(phone ?? '').trim()
  if (!raw) return '-'
  return raw.replace(/^\+62\s*/, '0').replace(/\s+/g, ' ').trim()
}

export function buildCleanCsv(headers = [], rows = [], options = {}) {
  const delimiter =
    options.delimiter ||
    ((1.1).toLocaleString().includes(',') ? ';' : ',')
  const lines = [
    headers.map((h) => sanitizeCsvCell(h)).join(delimiter),
    ...rows.map((r) => r.map((v) => sanitizeCsvCell(v)).join(delimiter))
  ]
  return `\uFEFF${lines.join('\r\n')}`
}

export function safeHttpUrl(url) {
  const raw = String(url ?? '').trim()
  if (!raw) return ''
  return /^https?:\/\//i.test(raw) ? raw : ''
}

export function sanitizeRedirectPath(path, fallback = '/') {
  if (typeof path !== 'string') return fallback
  const trimmed = path.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback
  }
  return trimmed
}

const ENTERTAINMENT_CATEGORY_REGEX =
  /\b(musik|konser|festival|hiburan|pensi|live\s*music|gig|band|dj|party|show|showcase|pentas|bazar|bazaar|ekspo|expo|olahraga|turnamen|esports)\b/i

export function resolveLineupMeta(event, speaker = null) {
  const categoryLabel = String(event?.category || event?.category_name || '').trim()
  const haystack = `${categoryLabel} ${event?.title || ''}`.toLowerCase()
  const isEntertainment = ENTERTAINMENT_CATEGORY_REGEX.test(haystack)

  const defaultRole = isEntertainment ? 'Guest Star' : 'Pemateri'
  const sectionTitle = categoryLabel
    ? `${isEntertainment ? 'Guest Star & Penampil' : 'Pemateri & Pembicara'} • ${categoryLabel}`
    : isEntertainment
      ? 'Guest Star & Penampil'
      : 'Pemateri & Pembicara'

  const rawType = String(speaker?.type || '').trim()
  const badgeLabel = !rawType || /^(auto|otomatis)$/i.test(rawType) ? defaultRole : rawType

  const isGuestStar =
    badgeLabel.toLowerCase().includes('guest') ||
    badgeLabel.toLowerCase().includes('penampil') ||
    (isEntertainment && !/moderator|mc|pemateri|speaker/i.test(badgeLabel))

  return {
    categoryLabel,
    isEntertainment,
    defaultRole,
    sectionTitle,
    badgeLabel,
    displayBadge: categoryLabel ? `${badgeLabel.toUpperCase()} • ${categoryLabel}` : badgeLabel.toUpperCase(),
    isGuestStar
  }
}

export function buildEventSearchRecommendations(events = []) {
  const list = Array.isArray(events) ? events : []
  const available = list.filter((e) => !e?.deleted_at && (!e?.publication_status || e.publication_status === 'Published'))
  const source = available.length ? available : list

  const pills = []
  const seen = new Set()
  const pushPill = (label, query) => {
    const cleanLabel = String(label || '').trim()
    const cleanQuery = String(query || cleanLabel).trim()
    if (!cleanLabel || seen.has(cleanLabel.toLowerCase())) return
    seen.add(cleanLabel.toLowerCase())
    pills.push({ label: cleanLabel, query: cleanQuery })
  }

  const sampleTitles = []
  source.slice(0, 3).forEach((evt) => {
    const rawTitle = String(evt?.title || '').trim()
    if (!rawTitle) return
    const shortTitle = rawTitle.split(/\s*[—–|:]\s*/)[0].trim()
    const label = shortTitle.length > 26 ? `${shortTitle.slice(0, 24).trim()}…` : shortTitle
    sampleTitles.push(label)
    pushPill(label, shortTitle)
  })

  source.forEach((evt) => {
    if (pills.length >= 4) return
    const cat = String(evt?.category || evt?.category_name || '').trim()
    if (cat) pushPill(cat, cat)
  })

  const hasFreeEvent = source.some((evt) => {
    const types = Array.isArray(evt?.ticket_types) ? evt.ticket_types : []
    return !types.length || types.some((t) => Number(t?.price) === 0)
  })
  if (hasFreeEvent && pills.length < 5) {
    pushPill('Tiket Gratis', 'Gratis')
  }

  if (!pills.length) {
    pushPill('Konser', 'Konser')
    pushPill('Workshop', 'Workshop')
    pushPill('Seminar', 'Seminar')
  }

  const locationSet = new Set()
  source.forEach((evt) => {
    if (['online', 'hybrid'].includes(evt?.location_type)) {
      locationSet.add('Online')
    }
    const rawLoc = String(evt?.location_name || '').trim()
    if (rawLoc && !/^online$/i.test(rawLoc)) {
      const cityPart = rawLoc.includes(',') ? rawLoc.split(',').pop().trim() : rawLoc
      if (cityPart && cityPart.length <= 32) locationSet.add(cityPart)
    }
  })

  const placeholder = sampleTitles.length
    ? `Cari ${sampleTitles.slice(0, 2).join(', ')}...`
    : 'Cari nama acara, kategori, atau lokasi...'

  return {
    pills: pills.slice(0, 5),
    placeholder,
    locations: Array.from(locationSet)
  }
}

export function getEventMediaCandidates(event, orientation = 'horizontal') {
  if (!event) return []
  const raw =
    orientation === 'vertical'
      ? [event.poster_url, event.banner_url]
      : [event.banner_url, event.poster_url]
  const seen = new Set()
  const candidates = []
  for (const url of raw) {
    const clean = typeof url === 'string' ? url.trim() : ''
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    candidates.push(clean)
  }
  return candidates
}

export function resolveEventMedia(event, orientation = 'horizontal', fallback = '') {
  return getEventMediaCandidates(event, orientation)[0] || fallback
}

export function sortMarketplaceEvents(list = [], now = new Date()) {
  const nowMs = now instanceof Date ? now.getTime() : Date.now()
  const getTime = (raw) => {
    const d = parseEventDateAssumingWib(raw)
    return d ? d.getTime() : null
  }
  const isPast = (evt) => {
    const endMs = getTime(evt?.end_at || evt?.end_date) ?? getTime(evt?.start_at || evt?.start_date)
    return endMs !== null && endMs < nowMs
  }
  const getSold = (evt) =>
    (evt?.ticket_types || evt?.ticketTypes || []).reduce(
      (sum, t) => sum + (Number(t?.sold_quantity) || 0),
      0
    )

  return [...(list || [])].sort((a, b) => {
    const pastA = isPast(a)
    const pastB = isPast(b)
    if (pastA !== pastB) return pastA ? 1 : -1
    const soldDiff = getSold(b) - getSold(a)
    if (soldDiff !== 0) return soldDiff
    const startA = getTime(a?.start_at || a?.start_date) ?? Number.MAX_SAFE_INTEGER
    const startB = getTime(b?.start_at || b?.start_date) ?? Number.MAX_SAFE_INTEGER
    return pastA ? startB - startA : startA - startB
  })
}
