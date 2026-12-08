export const DEFAULT_CHECKOUT_FORM_CONFIG = {
  institution_mode: 'optional',
  institution_label: 'Instansi / Fakultas',
  member_id_mode: 'optional',
  member_id_label: 'NIM / ID Anggota',
  custom_fields: []
}

export function normalizeCheckoutFormConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_CHECKOUT_FORM_CONFIG, custom_fields: [] }
  }
  const modeOrDefault = (val) =>
    ['required', 'optional', 'hidden'].includes(val) ? val : 'optional'
  const rawFields = Array.isArray(raw.custom_fields) ? raw.custom_fields : []
  const seen = new Set()
  const custom_fields = []
  for (let i = 0; i < rawFields.length && custom_fields.length < 15; i++) {
    const f = rawFields[i]
    if (!f || typeof f !== 'object') continue
    const label = String(f.label || '').trim().slice(0, 120)
    const key = String(f.key || f.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64)
    if (!label || !key || seen.has(key)) continue
    seen.add(key)
    const type = ['text', 'select', 'number', 'checkbox'].includes(f.type) ? f.type : 'text'
    const options = Array.isArray(f.options)
      ? f.options.map((o) => String(o || '').trim()).filter(Boolean).slice(0, 30)
      : []
    custom_fields.push({
      id: String(f.id || key).slice(0, 64),
      key,
      label,
      type,
      required: Boolean(f.required),
      placeholder: String(f.placeholder || '').trim().slice(0, 160),
      options
    })
  }
  return {
    institution_mode: modeOrDefault(raw.institution_mode),
    institution_label:
      String(raw.institution_label || DEFAULT_CHECKOUT_FORM_CONFIG.institution_label).trim() ||
      DEFAULT_CHECKOUT_FORM_CONFIG.institution_label,
    member_id_mode: modeOrDefault(raw.member_id_mode),
    member_id_label:
      String(raw.member_id_label || DEFAULT_CHECKOUT_FORM_CONFIG.member_id_label).trim() ||
      DEFAULT_CHECKOUT_FORM_CONFIG.member_id_label,
    custom_fields
  }
}

export function normalizePhoneForUniqueness(phone) {
  const digits = String(phone || '').replace(/\D+/g, '')
  if (!digits) return ''
  if (digits.startsWith('62')) return `0${digits.slice(2)}`
  return digits
}

export function createCustomFieldKey(label, existingKeys = []) {
  const base =
    String(label || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'field'
  const set = new Set(existingKeys)
  if (!set.has(base)) return base
  let n = 2
  while (set.has(`${base}_${n}`)) n++
  return `${base}_${n}`
}

export const CHECKOUT_FORM_PRESETS = {
  workshop_seminar: {
    label: 'Preset Workshop & Seminar',
    description: 'Asal Institusi & NIM/ID wajib diisi, cocok untuk seminar kampus, kuliah umum, dan sertifikat.',
    config: {
      institution_mode: 'required',
      institution_label: 'Asal Institusi / Fakultas',
      member_id_mode: 'required',
      member_id_label: 'NIM / ID Anggota',
      custom_fields: []
    }
  },
  concert: {
    label: 'Preset Konser & Hiburan',
    description: 'Asal Institusi & NIM/ID tetap opsional agar pembelian tiket konser lebih cepat.',
    config: {
      institution_mode: 'optional',
      institution_label: 'Instansi / Fakultas',
      member_id_mode: 'optional',
      member_id_label: 'NIM / ID Anggota',
      custom_fields: []
    }
  }
}
