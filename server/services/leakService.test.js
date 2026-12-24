import test from 'node:test'
import assert from 'node:assert/strict'
import { lookupAll, emailCacheKey } from './leakService.js'
import { calculateExposureScore } from './breachService.js'

const json = payload => ({ ok: true, status: 200, json: async () => payload })
const waitForXonSlot = () => new Promise(resolve => setTimeout(resolve, 810))
const restoreHibpKey = value => value === undefined ? delete process.env.HIBP_API_KEY : (process.env.HIBP_API_KEY = value)
test('lookupAll merges sources, deduplicates, and uses hashed cache keys', async () => {
  const original = global.fetch, hibp = process.env.HIBP_API_KEY
  process.env.HIBP_API_KEY = 'test-key'
  global.fetch = async url => String(url).includes('xposedornot')
    ? json({ ExposedBreaches: { breaches_details: [{ breach: 'Same', xposed_date: '2020', xposed_records: 10, xposed_data: 'Email' }] } })
    : String(url).includes('haveibeenpwned')
      ? json([{ Title: 'Same', BreachDate: '2020-01-01', PwnCount: 10, DataClasses: ['Email addresses'] }])
      : json({ stealer_info: [] })
  try {
    const result = await lookupAll('merge-case@example.com')
    assert.equal(result.breaches.length, 1); assert.deepEqual(result.breaches[0].sources, ['xposedornot', 'hibp'])
    assert.equal(result.breaches[0].confidence, 'high')
    assert.equal(result.dataMode, 'live'); assert.equal(emailCacheKey('merge-case@example.com').includes('@'), false)
  } finally { global.fetch = original; restoreHibpKey(hibp) }
})

test('lookupAll rejects safely when every source fails', async () => {
  await waitForXonSlot()
  const original = global.fetch, hibp = process.env.HIBP_API_KEY
  delete process.env.HIBP_API_KEY
  global.fetch = async () => { throw new Error('network unavailable') }
  try {
    await assert.rejects(lookupAll('all-fail-case@example.com'), error => {
      assert.equal(error.statusCode, 503)
      assert.equal(error.publicMessage, 'External providers are unavailable.')
      assert.ok(error.sourcesChecked.every(s => !s.ok))
      return true
    })
  } finally { global.fetch = original; restoreHibpKey(hibp) }
})

test('lookupAll preserves successful records on partial source failure', async () => {
  await waitForXonSlot()
  const original = global.fetch, hibp = process.env.HIBP_API_KEY
  delete process.env.HIBP_API_KEY
  global.fetch = async url => String(url).includes('xposedornot')
    ? json({ ExposedBreaches: { breaches_details: [{ breach: 'Partial', xposed_date: '2021', xposed_data: 'Email' }] } })
    : { ok: false, status: 503 }
  try {
    const result = await lookupAll('partial-fail-case@example.com')
    assert.equal(result.dataMode, 'partial'); assert.equal(result.breaches[0].name, 'Partial')
    assert.ok(result.sourcesChecked.some(source => !source.ok))
  } finally { global.fetch = original; restoreHibpKey(hibp) }
})

test('lookupAll returns a rate-limit error when XON and all other sources fail', async () => {
  await waitForXonSlot()
  const original = global.fetch, hibp = process.env.HIBP_API_KEY
  delete process.env.HIBP_API_KEY
  global.fetch = async url => String(url).includes('xposedornot')
    ? json({ ExposedBreaches: { breaches_details: [] } })
    : json({ stealer_info: [] })
  try {
    await lookupAll('rate-first@example.com')
    global.fetch = async url => String(url).includes('hudsonrock') ? { ok: false, status: 503 } : json({ ExposedBreaches: { breaches_details: [] } })
    await assert.rejects(lookupAll('rate-second@example.com'), error => {
      assert.equal(error.statusCode, 429)
      assert.ok(error.sourcesChecked.some(source => source.error === 'rate_limited'))
      return true
    })
  } finally { global.fetch = original; restoreHibpKey(hibp) }
})

test('exposure score includes infostealer risk and a verified clean live scan scores zero', () => {
  assert.equal(calculateExposureScore([], null, 'live'), 0)
  const clean = calculateExposureScore([], { compromised: false, infections: [] }, 'live')
  const hit = calculateExposureScore([], { compromised: true, infections: [{ dateCompromised: new Date().toISOString() }] }, 'live')
  assert.equal(clean, 0); assert.ok(hit >= 55)
})
