import { DATA_TYPE_WEIGHT } from '../riskWeights.js'

const warnedShapes = new Set()
export function reportUnexpectedShape(source) {
  if (warnedShapes.has(source)) return
  warnedShapes.add(source)
  console.debug(`[${source}] unexpected response shape`)
}

export class RateLimitError extends Error {
  constructor(source) { super(`${source} rate limit reached`); this.name = 'RateLimitError'; this.source = source }
}

export function normalizeTypes(values = []) {
  const raw = (Array.isArray(values) ? values : [values]).filter(Boolean).map(String)
  const text = raw.join(' ').toLowerCase()
  const types = []
  const add = (name, re) => { if (re.test(text) && !types.includes(name)) types.push(name) }
  add('Email', /\bemail\b/); add('Password plaintext', /plaintext|clear.?text password/)
  add('Password hash', /password|passphrase|credential/); add('Username', /user.?name|login/)
  add('Phone', /phone|mobile/); add('Name', /\bname\b/); add('DOB', /birth|\bdob\b/)
  add('Address', /\b(postal|home|street) address\b|^address$/); add('SSN', /ssn|social security|tax id/); add('Card', /credit.?card|payment.?card|\bcard\b/)
  add('Health data', /health|medical/); add('Passport', /passport/); add('IP address', /ip address/)
  return types
}

export function severityFor(types) {
  const weight = types.reduce((sum, type) => sum + (DATA_TYPE_WEIGHT[type.toLowerCase()] || 3), 0)
  if (weight >= 20) return 'critical'
  if (weight >= 10) return 'high'
  if (weight >= 5) return 'medium'
  return 'low'
}

export async function fetchJson(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { ...options, signal: controller.signal })
    if (response.status === 429) throw new RateLimitError(options.sourceName || 'source')
    if (response.status === 404) return { notFound: true }
    if (!response.ok) throw new Error(`Source returned HTTP ${response.status}`)
    try { return await response.json() } catch {
      // TODO: Provider error bodies can vary; log only the provider name, never response content.
      reportUnexpectedShape(String(options.sourceName || 'source').toUpperCase())
      throw new Error('Source returned malformed JSON')
    }
  } finally { clearTimeout(timer) }
}
