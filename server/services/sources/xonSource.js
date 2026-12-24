import { fetchJson, normalizeTypes, severityFor, RateLimitError } from './common.js'

let lastRequestAt = 0
let dailyCount = 0
let countDay = ''

function reserveXonRequest() {
  const today = new Date().toISOString().slice(0, 10)
  if (today !== countDay) { countDay = today; dailyCount = 0 }
  if (dailyCount >= 100 || Date.now() - lastRequestAt < 800) throw new RateLimitError('xposedornot')
  lastRequestAt = Date.now()
  dailyCount += 1
}

export async function lookupXon(email, timeoutMs = 5000) {
  const url = new URL('https://api.xposedornot.com/v1/breach-analytics')
  url.searchParams.set('email', email)
  const payload = await fetchJson(url, { sourceName: 'xposedornot' }, timeoutMs)
  if (payload?.notFound || payload?.Error === 'Not found') return []
  if (payload?.ExposedBreaches === null) return []
  // TODO: XON has multiple documented analytics variants; tolerate their documented wrappers and log shape only once.
  const details = payload?.ExposedBreaches?.breaches_details ?? payload?.ExposedBreaches?.breachesDetails ?? payload?.breaches_details
  if (!Array.isArray(details)) {
    if (!lookupXon.warnedShape) { console.debug('[XON] unexpected response shape'); lookupXon.warnedShape = true }
    throw new Error('XON response shape was not recognized')
  }
  return details.map(item => {
    const types = normalizeTypes(item?.xposed_data ?? item?.data_classes ?? item?.dataClasses)
    const date = item?.xposed_date ?? item?.breachedDate ?? item?.breach_date
    const year = Number.parseInt(String(date || '').slice(0, 4), 10) || null
    return { name: String(item?.breach ?? item?.name ?? item?.domain ?? 'Unknown breach'), year, records: item?.xposed_records ?? item?.records ?? 'unknown', types, severity: severityFor(types), source: 'xposedornot' }
  })
}

export async function lookupXonRateLimited(email, timeoutMs = 5000) {
  reserveXonRequest()
  return lookupXon(email, timeoutMs)
}
