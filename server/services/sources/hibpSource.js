import { fetchJson, normalizeTypes, severityFor, reportUnexpectedShape } from './common.js'

export async function lookupHibp(email, apiKey = process.env.HIBP_API_KEY, timeoutMs = 5000) {
  if (!apiKey) return null
  const url = `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`
  const payload = await fetchJson(url, { sourceName: 'hibp', headers: { 'hibp-api-key': apiKey, 'user-agent': 'Privacy-Mirror' } }, timeoutMs)
  if (payload?.notFound) return []
  if (!Array.isArray(payload)) {
    // TODO: HIBP can evolve its response; report only the source and validate defensively.
    reportUnexpectedShape('HIBP')
    throw new Error('HIBP response shape was not recognized')
  }
  return payload.map(item => {
    const types = normalizeTypes(item?.DataClasses)
    const year = Number.parseInt(String(item?.BreachDate || '').slice(0, 4), 10) || null
    return { name: item?.Title || 'Unknown breach', year, records: item?.PwnCount ?? 'unknown', types, severity: severityFor(types), source: 'hibp' }
  })
}
