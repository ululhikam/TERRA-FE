import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'

/**
 * Build canonical TERRA ticket QR payload string.
 * Format: TERRA:<ticketCode>:<eventId>[:<token>]
 */
export function generateTicketQrPayload({ ticketCode, eventId, token = '' }) {
  const code = String(ticketCode || '').trim().toUpperCase()
  const evt = String(eventId || '').trim()
  const suffix = String(token || '').trim()
  return suffix ? `TERRA:${code}:${evt}:${suffix}` : `TERRA:${code}:${evt}`
}

/**
 * Generate a PNG Data URL from a ticket QR payload or code.
 */
export async function generateTicketQrDataUrl(qrValue, options = {}) {
  const value = String(qrValue || '').trim()
  if (!value) return ''
  return QRCode.toDataURL(value, {
    width: options.width || 280,
    margin: options.margin ?? 4,
    errorCorrectionLevel: options.errorCorrectionLevel || 'H',
    color: {
      dark: options.dark || '#000000',
      light: options.light || '#ffffff'
    }
  })
}

/**
 * Render a QR code directly onto a <canvas> element.
 */
export async function generateTicketQrCanvas(canvasEl, qrValue, options = {}) {
  const value = String(qrValue || '').trim()
  if (!canvasEl || !value) return
  await QRCode.toCanvas(canvasEl, value, {
    width: options.width || 280,
    margin: options.margin ?? 4,
    errorCorrectionLevel: options.errorCorrectionLevel || 'H',
    color: {
      dark: options.dark || '#000000',
      light: options.light || '#ffffff'
    }
  })
}

/**
 * Download the generated ticket QR code as a crisp PNG file.
 */
export async function downloadTicketQrPng(ticket, options = {}) {
  const qrValue =
    ticket?.qr_payload ||
    generateTicketQrPayload({
      ticketCode: ticket?.ticket_code,
      eventId: ticket?.event_id
    })
  const dataUrl =
    ticket?.qr_data_url ||
    (await generateTicketQrDataUrl(qrValue, {
      width: options.width || 512,
      margin: options.margin ?? 4
    }))

  if (!dataUrl) {
    throw new Error('Payload QR tiket kosong.')
  }

  const link = document.createElement('a')
  link.href = dataUrl
  link.download = `tiket-${ticket?.ticket_code || 'qr'}.png`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  return dataUrl
}

/**
 * Parse a decoded QR string or manually entered ticket code.
 */
export function parseScannedQrPayload(decodedText) {
  const raw = String(decodedText || '').trim()
  if (!raw) {
    return { raw: '', ticketCode: '', eventId: null, token: null, isTerraQr: false }
  }

  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw)
      const code = String(parsed.ticket_code || parsed.ticketCode || parsed.code || '').trim()
      const eventId = parsed.event_id || parsed.eventId || null
      return {
        raw: parsed.qr_payload || raw,
        ticketCode: code.toUpperCase(),
        eventId: eventId ? String(eventId) : null,
        token: parsed.token ? String(parsed.token) : null,
        isTerraQr: Boolean(parsed.qr_payload?.startsWith('TERRA:') || code)
      }
    } catch {
      // Fallback to string parsing
    }
  }

  if (raw.toUpperCase().startsWith('TERRA:')) {
    const parts = raw.split(':')
    return {
      raw,
      ticketCode: String(parts[1] || '').trim().toUpperCase(),
      eventId: parts[2] ? String(parts[2]).trim() : null,
      token: parts[3] ? String(parts[3]).trim() : null,
      isTerraQr: true
    }
  }

  return {
    raw,
    ticketCode: raw.toUpperCase(),
    eventId: null,
    token: null,
    isTerraQr: false
  }
}

function createNativeBarcodeDetector() {
  try {
    if (typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function') {
      return new window.BarcodeDetector({ formats: ['qr_code'] })
    }
  } catch {
    // Native BarcodeDetector unavailable or format rejected
  }
  return null
}

function decodeCanvasWithJsQr(canvas, ctx, source, sx, sy, sw, sh, targetW, targetH) {
  if (sw <= 0 || sh <= 0 || targetW <= 0 || targetH <= 0) return ''
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetW, targetH)
  const imageData = ctx.getImageData(0, 0, targetW, targetH)
  const res = jsQR(imageData.data, targetW, targetH, {
    inversionAttempts: 'attemptBoth'
  })
  return res?.data ? String(res.data).trim() : ''
}

function loadImageElementFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(url)
      reject(err || new Error('Gagal membaca gambar QR.'))
    }
    img.src = url
  })
}

/**
 * Scan and decode a QR code from an uploaded image file (PNG/JPG/WebP),
 * including full-screen phone screenshots and PDF boarding-pass captures.
 */
export async function scanTicketQrFromFile(file) {
  if (!file) {
    throw new Error('Pilih file gambar QR Code terlebih dahulu.')
  }

  // Pass 1: Hardware-accelerated BarcodeDetector + multi-crop jsQR
  try {
    const img = await loadImageElementFromFile(file)
    const iw = img.naturalWidth || img.width
    const ih = img.naturalHeight || img.height

    if (iw > 0 && ih > 0) {
      const detector = createNativeBarcodeDetector()
      if (detector) {
        try {
          const hits = await detector.detect(img)
          const first = hits?.find((h) => h?.rawValue)
          if (first?.rawValue) {
            const decodedText = String(first.rawValue).trim()
            return { decodedText, parsed: parseScannedQrPayload(decodedText) }
          }
        } catch {
          // Continue to jsQR passes
        }
      }

      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (ctx) {
        const minSide = Math.min(iw, ih)
        const maxSide = Math.max(iw, ih)
        const fullScale = maxSide > 1400 ? 1400 / maxSide : 1
        const fullW = Math.max(1, Math.round(iw * fullScale))
        const fullH = Math.max(1, Math.round(ih * fullScale))

        const crops = [
          // Full image (scaled proportionally)
          [0, 0, iw, ih, fullW, fullH],
          // Center square (phone screenshot with centered QR)
          [
            Math.round((iw - minSide * 0.8) / 2),
            Math.round((ih - minSide * 0.8) / 2),
            Math.round(minSide * 0.8),
            Math.round(minSide * 0.8),
            Math.min(800, Math.round(minSide * 0.8)),
            Math.min(800, Math.round(minSide * 0.8))
          ],
          // Bottom half (PDF boarding-pass QR placement)
          [
            0,
            Math.round(ih * 0.35),
            iw,
            Math.round(ih * 0.65),
            Math.min(1000, iw),
            Math.min(1000, Math.round((Math.round(ih * 0.65) * Math.min(1000, iw)) / iw))
          ],
          // Top half
          [
            0,
            0,
            iw,
            Math.round(ih * 0.6),
            Math.min(1000, iw),
            Math.min(1000, Math.round((Math.round(ih * 0.6) * Math.min(1000, iw)) / iw))
          ],
          // Right half (desktop MyTickets card layout)
          [
            Math.round(iw * 0.45),
            0,
            Math.round(iw * 0.55),
            ih,
            Math.min(900, Math.round(iw * 0.55)),
            Math.min(900, Math.round((ih * Math.min(900, Math.round(iw * 0.55))) / Math.round(iw * 0.55)))
          ]
        ]

        for (const [sx, sy, sw, sh, tw, th] of crops) {
          const decodedText = decodeCanvasWithJsQr(canvas, ctx, img, sx, sy, sw, sh, tw, th)
          if (decodedText) {
            return { decodedText, parsed: parseScannedQrPayload(decodedText) }
          }
        }
      }
    }
  } catch {
    // Fall through to html5-qrcode file decoder
  }

  // Pass 2: Final fallback via html5-qrcode ZXing file scanner
  const tempId = `terra-qr-file-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
  const tempEl = document.createElement('div')
  tempEl.id = tempId
  tempEl.style.display = 'none'
  document.body.appendChild(tempEl)

  const scanner = new Html5Qrcode(tempId, {
    formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
    useBarCodeDetectorIfSupported: true,
    verbose: false
  })
  try {
    const decodedText = await scanner.scanFile(file, false)
    return {
      decodedText,
      parsed: parseScannedQrPayload(decodedText)
    }
  } finally {
    try {
      scanner.clear()
    } catch {
      // Ignore cleanup errors
    }
    tempEl.remove()
  }
}

/**
 * Create a managed camera QR scanner controller using undistorted native video frames
 * (hardware BarcodeDetector primary + aspect-preserving jsQR multi-pass fallback),
 * continuous autofocus, torch toggle, and per-code cooldown deduplication.
 */
export function createCameraQrScanner(
  elementId,
  { onDecode, onError, fps = 12, cooldownMs = 3000 } = {}
) {
  let stream = null
  let videoEl = null
  let containerEl = null
  let offscreenCanvas = null
  let offscreenCtx = null
  let detector = null
  let active = false
  let processing = false
  let loopTimer = null
  let tickCount = 0
  let torchOn = false
  let lastDecoded = ''
  let lastDecodedAt = 0

  function getVideoTrack() {
    return stream?.getVideoTracks?.()?.[0] || null
  }

  function hasTorch() {
    try {
      const caps = getVideoTrack()?.getCapabilities?.()
      return Boolean(caps && caps.torch)
    } catch {
      return false
    }
  }

  async function toggleTorch() {
    const track = getVideoTrack()
    if (!track || !hasTorch()) return false
    const next = !torchOn
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] })
      torchOn = next
    } catch {
      // Device rejected torch constraint
    }
    return torchOn
  }

  async function handleDecoded(decodedText) {
    const now = Date.now()
    const normalized = String(decodedText || '').trim()
    if (!normalized || processing) return
    if (normalized === lastDecoded && now - lastDecodedAt < cooldownMs) {
      return
    }

    processing = true
    lastDecoded = normalized
    lastDecodedAt = now
    try {
      await onDecode?.(normalized, parseScannedQrPayload(normalized))
    } finally {
      processing = false
    }
  }

  function decodeFrameWithJsQr() {
    if (!videoEl || videoEl.readyState < 2) return ''
    const vw = videoEl.videoWidth
    const vh = videoEl.videoHeight
    if (!vw || !vh) return ''

    if (!offscreenCanvas) {
      offscreenCanvas = document.createElement('canvas')
      offscreenCtx = offscreenCanvas.getContext('2d', { willReadFrequently: true })
    }
    if (!offscreenCtx) return ''

    tickCount += 1
    // Alternate between undistorted center square crop (even) and proportional full frame (odd)
    if (tickCount % 2 === 0) {
      const cropSize = Math.max(120, Math.round(Math.min(vw, vh) * 0.78))
      const sx = Math.max(0, Math.round((vw - cropSize) / 2))
      const sy = Math.max(0, Math.round((vh - cropSize) / 2))
      const target = Math.min(720, cropSize)
      return decodeCanvasWithJsQr(offscreenCanvas, offscreenCtx, videoEl, sx, sy, cropSize, cropSize, target, target)
    }

    const maxSide = Math.max(vw, vh)
    const scale = maxSide > 800 ? 800 / maxSide : 1
    const tw = Math.max(1, Math.round(vw * scale))
    const th = Math.max(1, Math.round(vh * scale))
    return decodeCanvasWithJsQr(offscreenCanvas, offscreenCtx, videoEl, 0, 0, vw, vh, tw, th)
  }

  async function scanLoop() {
    if (!active) return
    try {
      if (!processing && videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
        let decoded = ''
        if (detector) {
          try {
            const hits = await detector.detect(videoEl)
            const first = hits?.find((h) => h?.rawValue)
            if (first?.rawValue) decoded = String(first.rawValue).trim()
          } catch {
            detector = null
          }
        }
        if (!decoded) {
          decoded = decodeFrameWithJsQr()
        }
        if (decoded) {
          await handleDecoded(decoded)
        }
      }
    } catch {
      // Ignore transient frame decode errors
    } finally {
      if (active) {
        loopTimer = setTimeout(scanLoop, Math.max(40, Math.round(1000 / Math.max(1, fps))))
      }
    }
  }

  async function openCameraStream(facingMode) {
    const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : null
    if (!media?.getUserMedia) {
      throw new Error('Browser tidak mendukung akses kamera (getUserMedia).')
    }

    const attempts = [
      {
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      },
      { video: { facingMode }, audio: false },
      { video: true, audio: false }
    ]

    let lastErr = null
    for (const constraints of attempts) {
      try {
        return await media.getUserMedia(constraints)
      } catch (err) {
        lastErr = err
      }
    }
    throw lastErr || new Error('Kamera tidak dapat diakses.')
  }

  async function start(cameraConfig = { facingMode: 'environment' }) {
    if (active) return
    const targetEl = document.getElementById(elementId)
    if (!targetEl) {
      throw new Error(`Element #${elementId} tidak ditemukan.`)
    }
    containerEl = targetEl
    const facingMode =
      typeof cameraConfig === 'object' && cameraConfig?.facingMode
        ? typeof cameraConfig.facingMode === 'string'
          ? cameraConfig.facingMode
          : cameraConfig.facingMode.ideal || cameraConfig.facingMode.exact || 'environment'
        : 'environment'

    try {
      stream = await openCameraStream(facingMode)
      const track = getVideoTrack()
      try {
        const caps = track?.getCapabilities?.()
        if (caps?.focusMode?.includes?.('continuous')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] })
        }
      } catch {
        // Autofocus hint is optional
      }

      containerEl.innerHTML = ''
      videoEl = document.createElement('video')
      videoEl.autoplay = true
      videoEl.playsInline = true
      videoEl.muted = true
      videoEl.setAttribute('playsinline', 'true')
      videoEl.style.width = '100%'
      videoEl.style.height = '100%'
      videoEl.style.objectFit = 'cover'
      videoEl.srcObject = stream
      containerEl.appendChild(videoEl)
      await videoEl.play().catch(() => {})

      detector = createNativeBarcodeDetector()
      active = true
      torchOn = false
      tickCount = 0
      scanLoop()
    } catch (err) {
      await stop()
      onError?.(err)
      throw err
    }
  }

  async function stop() {
    active = false
    processing = false
    torchOn = false
    if (loopTimer) {
      clearTimeout(loopTimer)
      loopTimer = null
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop()
        } catch {
          // Ignore track stop errors
        }
      }
      stream = null
    }
    if (videoEl) {
      try {
        videoEl.pause()
        videoEl.srcObject = null
      } catch {
        // Ignore cleanup errors
      }
      videoEl = null
    }
    if (containerEl) {
      containerEl.innerHTML = ''
      containerEl = null
    }
    offscreenCanvas = null
    offscreenCtx = null
  }

  function resetCooldown() {
    lastDecoded = ''
    lastDecodedAt = 0
  }

  return {
    start,
    stop,
    resetCooldown,
    hasTorch,
    toggleTorch,
    getTorchState: () => torchOn,
    isActive: () => active
  }
}
