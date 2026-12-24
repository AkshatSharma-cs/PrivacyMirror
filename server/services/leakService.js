import crypto from 'node:crypto'
import { TtlCache } from '../utils/cache.js'
import { lookupXonRateLimited } from './sources/xonSource.js'
import { lookupHibp } from './sources/hibpSource.js'
import { lookupHudsonRock } from './sources/hudsonRockSource.js'
import { RateLimitError } from './sources/common.js'

const cache = new TtlCache(15 * 60 * 1000, 500)
export function emailCacheKey(email) { return crypto.createHash('sha256').update(email.toLowerCase()).digest('hex') }

export class ProviderLookupError extends Error {
  constructor(rateLimited, sourcesChecked) {
    super(rateLimited ? 'External provider rate limit exceeded.' : 'External providers are unavailable.')
    this.name = 'ProviderLookupError'
    this.statusCode = rateLimited ? 429 : 503
    this.publicMessage = this.message
    this.sourcesChecked = sourcesChecked
  }
}
const sources = [
  { name: 'xposedornot', run: lookupXonRateLimited, enabled: () => true },
  { name: 'hibp', run: email => lookupHibp(email), enabled: () => Boolean(process.env.HIBP_API_KEY) },
  { name: 'hudsonrock', run: email => lookupHudsonRock(email), enabled: () => true },
]

export async function lookupAll(email) {
  const key = emailCacheKey(email)
  const cached = cache.get(key)
  if (cached) return cached
  const enabled = sources.filter(source => source.enabled())
  const settled = await Promise.allSettled(enabled.map(async source => {
    return source.run(email)
  }))
  const breaches = new Map()
  let infostealer = { compromised: false, infections: [] }
  const sourcesChecked = settled.map((result, index) => {
    const source = enabled[index]
    if (result.status === 'rejected') return { name: source.name, ok: false, error: result.reason instanceof RateLimitError ? 'rate_limited' : 'unavailable' }
    if (source.name === 'hudsonrock') { infostealer = result.value || infostealer; return { name: source.name, ok: true } }
    for (const breach of result.value || []) {
      const key = `${String(breach.name).toLowerCase()}-${breach.year || 'unknown'}`
      const current = breaches.get(key)
      if (current) {
        current.sources = [...new Set([...current.sources, source.name])]
        current.confidence = current.sources.length > 1 ? 'high' : 'single'
      } else breaches.set(key, { ...breach, sources: [source.name], confidence: 'single' })
    }
    return { name: source.name, ok: true }
  })
  const good = sourcesChecked.filter(item => item.ok).length
  const rateLimited = settled.some(item => item.status === 'rejected' && item.reason instanceof RateLimitError)
  if (good === 0) throw new ProviderLookupError(rateLimited, sourcesChecked)
  const dataMode = good < sourcesChecked.length ? 'partial' : 'live'
  const result = { breaches: [...breaches.values()], infostealer, sourcesChecked, dataMode }
  cache.set(key, result)
  return result
}
