import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'

import { MODULE_CATALOG } from '../src/constants/modules.js'
import {
  formatDate,
  formatDateTime,
  formatCurrency,
  formatRupiah,
  slugify,
  formatCsvPhone,
  buildCleanCsv,
  resolveLineupMeta,
  buildEventSearchRecommendations,
  getEventMediaCandidates,
  resolveEventMedia,
  sortMarketplaceEvents
} from '../src/utils/formatters.js'
import { useToastStore } from '../src/stores/toast.js'
import { useConfirmStore } from '../src/stores/confirm.js'
import {
  SITE_URL,
  buildCanonicalUrl,
  cleanSeoDescription,
  buildBreadcrumbJsonLd,
  buildEventJsonLd,
  buildOrganizerJsonLd
} from '../src/utils/seo.js'

if (!globalThis.window) globalThis.window = globalThis
if (!globalThis.document) globalThis.document = {}
const { generateTicketQrPayload, parseScannedQrPayload } = await import('../src/utils/qrCode.js')

describe('MODULE_CATALOG validation', () => {
  it('contains all 13 PRD modules with isCore and dependsOn arrays', () => {
    assert.equal(MODULE_CATALOG.length, 13)
    const keys = MODULE_CATALOG.map((m) => m.key)
    const expectedKeys = [
      'event_profile',
      'timeline',
      'tasks',
      'team',
      'ticketing',
      'participants',
      'check_in',
      'finance',
      'vendors',
      'sponsors',
      'documents',
      'reports',
      'feedback'
    ]
    assert.deepEqual(keys, expectedKeys)

    for (const mod of MODULE_CATALOG) {
      assert.equal(typeof mod.isCore, 'boolean')
      assert.ok(Array.isArray(mod.dependsOn))
      if (mod.key === 'event_profile') {
        assert.equal(mod.isCore, true)
        assert.deepEqual(mod.dependsOn, [])
      } else {
        assert.equal(mod.isCore, false)
        assert.ok(mod.dependsOn.length > 0)
      }
    }

    const participants = MODULE_CATALOG.find((m) => m.key === 'participants')
    const checkIn = MODULE_CATALOG.find((m) => m.key === 'check_in')
    assert.deepEqual(participants.dependsOn, ['ticketing'])
    assert.deepEqual(checkIn.dependsOn, ['ticketing'])
  })
})

describe('formatters utilities', () => {
  it('formats dates safely and handles empty or invalid input', () => {
    assert.equal(formatDate(''), '-')
    assert.equal(formatDate(null), '-')
    assert.equal(formatDate('not-a-valid-date'), '-')
    assert.ok(formatDate('2026-08-29T10:00:00Z').includes('2026'))

    assert.equal(formatDateTime(''), '-')
    assert.equal(formatDateTime('invalid-date'), '-')
    assert.ok(formatDateTime('2026-08-29T10:00:00Z').includes('2026'))
  })

  it('formats IDR currency, formatRupiah zero as Rp 0, and gratis zero values', () => {
    assert.equal(formatCurrency(0), 'Gratis')
    assert.equal(formatCurrency(null), 'Gratis')
    const formatted = formatCurrency(50000)
    assert.ok(formatted.includes('50.000'))
    assert.ok(formatRupiah(0).includes('0'))
    assert.ok(!formatRupiah(0).includes('Gratis'))
    assert.ok(formatRupiah(null).includes('0'))
  })

  it('slugifies titles cleanly', () => {
    assert.equal(slugify('DEMAFEST 2026: Resonansi Dewantara!'), 'demafest-2026-resonansi-dewantara')
    assert.equal(slugify('  Multiple   Spaces & Symbols  '), 'multiple-spaces-symbols')
  })

  it('formats CSV phones and builds clean BOM-prefixed RFC4180 CSV', () => {
    assert.equal(formatCsvPhone('+62 812-3456-7890'), '0812-3456-7890')
    assert.equal(formatCsvPhone(''), '-')

    const csv = buildCleanCsv(
      ['No', 'Nama', 'Asal Institusi'],
      [[1, 'Budi\nSantoso', '=HYPERLINK("bad")']],
      { delimiter: ',' }
    )
    assert.ok(csv.startsWith('\uFEFF"No","Nama","Asal Institusi"\r\n'))
    assert.ok(csv.includes('"1","Budi Santoso","\'=HYPERLINK(""bad"")"'))
  })
})

describe('useToastStore (Pinia)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('adds info, success, error, warning toasts and removes by id', () => {
    const toast = useToastStore()
    assert.deepEqual(toast.toasts, [])

    toast.info('Info notice')
    toast.success('Saved')
    toast.error('Failed')
    toast.warning('Careful')

    assert.equal(toast.toasts.length, 4)
    assert.equal(toast.toasts[0].type, 'info')
    assert.equal(toast.toasts[1].type, 'success')
    assert.equal(toast.toasts[2].type, 'error')
    assert.equal(toast.toasts[3].type, 'warning')

    const firstId = toast.toasts[0].id
    toast.remove(firstId)
    assert.equal(toast.toasts.length, 3)
    assert.ok(!toast.toasts.some((t) => t.id === firstId))
  })

  it('attaches and consumes window.__terraLastErrorTicket on error toasts', () => {
    const toast = useToastStore()
    const prevWindow = globalThis.window
    try {
      globalThis.window = {
        __terraLastErrorTicket: { code: 'ERR-261203-ABC123', at: Date.now() }
      }
      toast.error('Permintaan gagal diproses.')
      assert.equal(toast.toasts.length, 1)
      assert.equal(toast.toasts[0].ticketCode, 'ERR-261203-ABC123')
      assert.equal(globalThis.window.__terraLastErrorTicket, null)
    } finally {
      if (prevWindow === undefined) {
        delete globalThis.window
      } else {
        globalThis.window = prevWindow
      }
    }
  })
})

describe('QR payload generation and parsing', () => {
  it('generates canonical TERRA QR payload with optional token', () => {
    assert.equal(
      generateTicketQrPayload({ ticketCode: 'tkt-001', eventId: 'evt-1' }),
      'TERRA:TKT-001:evt-1'
    )
    assert.equal(
      generateTicketQrPayload({ ticketCode: ' tkt-abc ', eventId: 'evt-demafest-2026', token: 'sig123' }),
      'TERRA:TKT-ABC:evt-demafest-2026:sig123'
    )
  })

  it('parses TERRA:, JSON, and raw ticket codes accurately', () => {
    assert.deepEqual(parseScannedQrPayload(''), {
      raw: '',
      ticketCode: '',
      eventId: null,
      token: null,
      isTerraQr: false
    })

    const terraParsed = parseScannedQrPayload('TERRA:tkt-999:evt-1:tok-xyz')
    assert.equal(terraParsed.isTerraQr, true)
    assert.equal(terraParsed.ticketCode, 'TKT-999')
    assert.equal(terraParsed.eventId, 'evt-1')
    assert.equal(terraParsed.token, 'tok-xyz')

    const jsonParsed = parseScannedQrPayload(
      JSON.stringify({ ticket_code: 'tkt-json', event_id: 'evt-2', token: 'abc' })
    )
    assert.equal(jsonParsed.isTerraQr, true)
    assert.equal(jsonParsed.ticketCode, 'TKT-JSON')
    assert.equal(jsonParsed.eventId, 'evt-2')
    assert.equal(jsonParsed.token, 'abc')

    const manualParsed = parseScannedQrPayload('dmf-pass-01')
    assert.equal(manualParsed.isTerraQr, false)
    assert.equal(manualParsed.ticketCode, 'DMF-PASS-01')
    assert.equal(manualParsed.eventId, null)
  })
})

describe('SEO helpers & JSON-LD builders', () => {
  it('builds canonical URLs cleanly on terra.concern.web.id', () => {
    assert.equal(SITE_URL, 'https://terra.concern.web.id')
    assert.equal(buildCanonicalUrl('/'), 'https://terra.concern.web.id/')
    assert.equal(buildCanonicalUrl('events/demafest-2026/'), 'https://terra.concern.web.id/events/demafest-2026')
    assert.equal(buildCanonicalUrl('/pricing#plans'), 'https://terra.concern.web.id/pricing')
  })

  it('cleans HTML and truncates descriptions cleanly', () => {
    const cleaned = cleanSeoDescription('<p>Konser <strong>terbesar</strong> di kampus tahun ini!</p>', 40)
    assert.ok(!cleaned.includes('<p>'))
    assert.ok(cleaned.length <= 40)
  })

  it('builds Event, Organizer, and Breadcrumb Schema.org JSON-LD', () => {
    const eventLd = buildEventJsonLd({
      id: 'evt-1',
      slug: 'demafest-2026',
      title: 'DEMAFEST 2026',
      description: 'Festival musik dan teknologi kampus.',
      poster_url: 'https://cdn.example.com/poster.jpg',
      start_at: '2026-08-29T18:00:00+07:00',
      end_at: '2026-08-29T22:00:00+07:00',
      location_type: 'offline',
      location_name: 'Lapangan Utama UST',
      address: 'Jl. Batikan, Yogyakarta',
      organization: { name: 'DEMA FT UST', slug: 'dema-ft-ust' },
      ticket_types: [{ name: 'Presale', price: 75000, quantity: 100, sold_quantity: 20 }]
    })
    assert.equal(eventLd['@type'], 'Event')
    assert.equal(eventLd.url, 'https://terra.concern.web.id/events/demafest-2026')
    assert.equal(eventLd.eventAttendanceMode, 'https://schema.org/OfflineEventAttendanceMode')
    assert.equal(eventLd.offers[0].priceCurrency, 'IDR')
    assert.equal(eventLd.offers[0].availability, 'https://schema.org/InStock')

    const orgLd = buildOrganizerJsonLd({ name: 'DEMA FT UST', slug: 'dema-ft-ust' }, [
      { id: 'evt-1', slug: 'demafest-2026', title: 'DEMAFEST 2026', start_at: '2026-08-29T18:00:00+07:00' }
    ])
    assert.equal(orgLd['@type'], 'Organization')
    assert.equal(orgLd.url, 'https://terra.concern.web.id/organizers/dema-ft-ust')
    assert.equal(orgLd.event.length, 1)

    const breadcrumb = buildBreadcrumbJsonLd([
      { name: 'Beranda', path: '/' },
      { name: 'Jelajahi Event', path: '/events' }
    ])
    assert.equal(breadcrumb['@type'], 'BreadcrumbList')
    assert.equal(breadcrumb.itemListElement.length, 2)
  })
})

describe('ConfirmModal store (confirm & prompt modes)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('handles confirm mode resolve true/false and tone alias', async () => {
    const confirmStore = useConfirmStore()

    const pAccept = confirmStore.open({ title: 'Hapus Item?', message: 'Yakin?', tone: 'danger' })
    assert.equal(confirmStore.isOpen, true)
    assert.equal(confirmStore.mode, 'confirm')
    assert.equal(confirmStore.variant, 'danger')
    confirmStore.confirm()
    assert.equal(await pAccept, true)
    assert.equal(confirmStore.isOpen, false)

    const pCancel = confirmStore.open({ title: 'Lanjut?' })
    assert.equal(confirmStore.isOpen, true)
    confirmStore.cancel()
    assert.equal(await pCancel, false)
    assert.equal(confirmStore.isOpen, false)
  })

  it('validates required prompt input and resolves text or null', async () => {
    const confirmStore = useConfirmStore()

    const pPrompt = confirmStore.prompt({
      title: 'Alasan Penolakan',
      inputRequired: true,
      inputValue: 'initial'
    })
    assert.equal(confirmStore.isOpen, true)
    assert.equal(confirmStore.mode, 'prompt')
    assert.equal(confirmStore.inputValue, 'initial')

    confirmStore.inputValue = '   '
    confirmStore.confirm()
    assert.equal(confirmStore.isOpen, true)
    assert.ok(confirmStore.inputError.length > 0)

    confirmStore.inputValue = '  Alasan valid  '
    confirmStore.confirm()
    assert.equal(await pPrompt, 'Alasan valid')
    assert.equal(confirmStore.isOpen, false)

    const pCancel = confirmStore.prompt({ title: 'Isi catatan' })
    confirmStore.cancel()
    assert.equal(await pCancel, null)
    assert.equal(confirmStore.isOpen, false)
  })
})

describe('Lineup category resolver & dynamic search recommendations', () => {
  it('resolves Guest Star vs Pemateri label automatically when Auto, and respects explicit setting', () => {
    const concertAutoMeta = resolveLineupMeta(
      { category: 'Musik & Konser', title: 'DEMAFEST 2026' },
      { name: 'Reality Club', type: 'Auto' }
    )
    assert.equal(concertAutoMeta.isEntertainment, true)
    assert.equal(concertAutoMeta.badgeLabel, 'Guest Star')
    assert.equal(concertAutoMeta.displayBadge, 'GUEST STAR • Musik & Konser')
    assert.equal(concertAutoMeta.isGuestStar, true)

    const concertExplicitSpeaker = resolveLineupMeta(
      { category: 'Musik & Konser', title: 'DEMAFEST 2026' },
      { name: 'MC / Pembicara', type: 'Pemateri' }
    )
    assert.equal(concertExplicitSpeaker.badgeLabel, 'Pemateri')
    assert.equal(concertExplicitSpeaker.displayBadge, 'PEMATERI • Musik & Konser')
    assert.equal(concertExplicitSpeaker.isGuestStar, false)

    const workshopMeta = resolveLineupMeta(
      { category: 'Teknologi & Startup', title: 'AI Summit' },
      { name: 'Dr. Budi', type: 'Auto' }
    )
    assert.equal(workshopMeta.isEntertainment, false)
    assert.equal(workshopMeta.badgeLabel, 'Pemateri')
    assert.equal(workshopMeta.displayBadge, 'PEMATERI • Teknologi & Startup')
    assert.equal(workshopMeta.isGuestStar, false)

    const customRoleMeta = resolveLineupMeta(
      { category: 'Workshop & Edukasi', title: 'UI/UX Bootcamp' },
      { name: 'Sari', type: 'Keynote Speaker' }
    )
    assert.equal(customRoleMeta.badgeLabel, 'Keynote Speaker')
  })

  it('builds search recommendations and locations from available published events', () => {
    const rec = buildEventSearchRecommendations([
      {
        title: 'Soundscape Jogja 2026 — Live Concert',
        category: 'Musik & Konser',
        location_type: 'offline',
        location_name: 'Stadion Kridosono, Yogyakarta',
        publication_status: 'Published',
        ticket_types: [{ price: 120000 }]
      },
      {
        title: 'AI Builder Meetup',
        category: 'Teknologi & Startup',
        location_type: 'online',
        location_name: 'Zoom',
        publication_status: 'Published',
        ticket_types: [{ price: 0 }]
      },
      {
        title: 'Draft Rahasia',
        category: 'Bisnis & Karir',
        publication_status: 'Draft',
        ticket_types: [{ price: 50000 }]
      }
    ])

    assert.ok(rec.pills.some((p) => p.label === 'Soundscape Jogja 2026'))
    assert.ok(rec.pills.some((p) => p.label === 'AI Builder Meetup'))
    assert.ok(!rec.pills.some((p) => p.label === 'Draft Rahasia'))
    assert.ok(rec.pills.some((p) => p.label === 'Tiket Gratis'))
    assert.ok(rec.locations.includes('Yogyakarta'))
    assert.ok(rec.locations.includes('Online'))
    assert.ok(rec.placeholder.includes('Soundscape Jogja 2026'))
  })
})

import {
  normalizeCheckoutFormConfig,
  normalizePhoneForUniqueness,
  createCustomFieldKey
} from '../src/utils/checkoutForm.js'
import { shouldIgnoreClientError } from '../src/services/errorTracker.js'

describe('Orientation-aware event media helpers', () => {
  it('prefers banner_url for horizontal cards and poster_url for vertical cards with fallback & deduplication', () => {
    const fullEvent = {
      poster_url: 'https://cdn.example.com/poster-vertical.jpg',
      banner_url: 'https://cdn.example.com/banner-horizontal.jpg'
    }
    assert.deepEqual(getEventMediaCandidates(fullEvent, 'horizontal'), [
      'https://cdn.example.com/banner-horizontal.jpg',
      'https://cdn.example.com/poster-vertical.jpg'
    ])
    assert.equal(
      resolveEventMedia(fullEvent, 'horizontal'),
      'https://cdn.example.com/banner-horizontal.jpg'
    )

    assert.deepEqual(getEventMediaCandidates(fullEvent, 'vertical'), [
      'https://cdn.example.com/poster-vertical.jpg',
      'https://cdn.example.com/banner-horizontal.jpg'
    ])
    assert.equal(
      resolveEventMedia(fullEvent, 'vertical'),
      'https://cdn.example.com/poster-vertical.jpg'
    )

    // Fallbacks when primary orientation asset is missing or whitespace
    assert.equal(
      resolveEventMedia({ poster_url: 'https://cdn.example.com/poster.jpg', banner_url: '   ' }, 'horizontal'),
      'https://cdn.example.com/poster.jpg'
    )
    assert.equal(
      resolveEventMedia({ poster_url: '', banner_url: 'https://cdn.example.com/banner.jpg' }, 'vertical'),
      'https://cdn.example.com/banner.jpg'
    )

    // Deduplicates identical URLs
    assert.deepEqual(
      getEventMediaCandidates(
        { poster_url: 'https://cdn.example.com/same.jpg', banner_url: 'https://cdn.example.com/same.jpg' },
        'horizontal'
      ),
      ['https://cdn.example.com/same.jpg']
    )

    // Handles null/empty event with fallback
    assert.deepEqual(getEventMediaCandidates(null, 'horizontal'), [])
    assert.equal(resolveEventMedia({}, 'horizontal', 'https://cdn.example.com/fallback.jpg'), 'https://cdn.example.com/fallback.jpg')
    assert.equal(resolveEventMedia(null, 'vertical'), '')
  })
})

describe('Checkout form configuration & attendee uniqueness helpers', () => {
  it('normalizes checkout form config, phone numbers, and generates unique custom field keys', () => {
    const def = normalizeCheckoutFormConfig(null)
    assert.equal(def.institution_mode, 'optional')
    assert.equal(def.member_id_mode, 'optional')
    assert.deepEqual(def.custom_fields, [])

    const custom = normalizeCheckoutFormConfig({
      institution_mode: 'required',
      member_id_mode: 'hidden',
      custom_fields: [
        { id: 'f1', key: 'prodi', label: 'Program Studi', type: 'select', required: true, options: ['IF', 'SI'] },
        { id: 'f2', key: 'prodi', label: 'Duplikat Key', type: 'text', required: false }
      ]
    })
    assert.equal(custom.institution_mode, 'required')
    assert.equal(custom.member_id_mode, 'hidden')
    assert.equal(custom.custom_fields.length, 1)

    assert.equal(normalizePhoneForUniqueness('+62 812-3456-7890'), '081234567890')
    assert.equal(normalizePhoneForUniqueness('0812 3456 7890'), '081234567890')
    assert.equal(createCustomFieldKey('Ukuran Kaos', ['ukuran_kaos']), 'ukuran_kaos_2')
  })
})

describe('Client error tracker noise filtering', () => {
  it('ignores aborted requests and ResizeObserver noise', () => {
    assert.equal(shouldIgnoreClientError({ message: 'Request aborted', error_code: 'NETWORK_ERROR' }), true)
    assert.equal(shouldIgnoreClientError({ message: 'ResizeObserver loop limit exceeded', error_code: 'VUE_RUNTIME_ERROR' }), true)
    assert.equal(shouldIgnoreClientError({ message: 'Cannot read properties of undefined', error_code: 'VUE_RUNTIME_ERROR' }), false)
  })
})

describe('Marketplace event sorting', () => {
  it('places past events behind upcoming events and sorts upcoming by most participants first', () => {
    const now = new Date('2026-12-13T00:00:00Z')
    const sorted = sortMarketplaceEvents(
      [
        { id: 'past-popular', start_at: '2026-12-05T09:00:00Z', end_at: '2026-12-05T12:00:00Z', ticket_types: [{ sold_quantity: 500 }] },
        { id: 'up-low', start_at: '2026-12-14T09:00:00Z', end_at: '2026-12-14T12:00:00Z', ticket_types: [{ sold_quantity: 10 }] },
        { id: 'up-high', start_at: '2026-12-20T09:00:00Z', end_at: '2026-12-20T12:00:00Z', ticket_types: [{ sold_quantity: 120 }] }
      ],
      now
    )
    assert.deepEqual(
      sorted.map((e) => e.id),
      ['up-high', 'up-low', 'past-popular']
    )
  })
})

describe('Event naive datetime WIB normalization', () => {
  it('formats naive datetime strings as Asia/Jakarta WIB without +7h server shift', () => {
    const formatted = formatDateTime('2026-12-15T07:30')
    assert.ok(formatted.includes('07.30') || formatted.includes('07:30'), `Expected 07:30 in "${formatted}"`)
    assert.ok(!formatted.includes('14.30') && !formatted.includes('14:30'))
  })
})
