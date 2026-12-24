import test from 'node:test'
import assert from 'node:assert/strict'
import { lookupXon, lookupXonRateLimited } from './xonSource.js'
import { lookupHibp } from './hibpSource.js'
import { lookupHudsonRock } from './hudsonRockSource.js'
import { RateLimitError } from './common.js'

const response = (status, payload) => ({ status, ok: status >= 200 && status < 300, json: async () => payload })

test('XON adapts found records and clean 404', async () => {
  const original = global.fetch
  global.fetch = async () => response(200, { ExposedBreaches: { breaches_details: [{ breach: 'Sample', xposed_date: '2022-01-01', xposed_records: '10k', xposed_data: 'Email addresses, Passwords' }] } })
  try {
    const [item] = await lookupXon('xon-adapter@example.com')
    assert.equal(item.name, 'Sample'); assert.deepEqual(item.types, ['Email', 'Password hash']); assert.equal(item.severity, 'high')
    global.fetch = async () => response(404, {})
    assert.deepEqual(await lookupXon('clean-xon@example.com'), [])
    global.fetch = async () => response(200, { ExposedBreaches: null, BreachMetrics: null })
    assert.deepEqual(await lookupXon('empty-xon@example.com'), [])
  } finally { global.fetch = original }
})

test('HIBP adapts results and clean 404; disabled without a key', async () => {
  const original = global.fetch
  try {
    assert.equal(await lookupHibp('disabled@example.com', ''), null)
    global.fetch = async () => response(200, [{ Title: 'Demo', BreachDate: '2020-01-01', PwnCount: 3, DataClasses: ['Email addresses', 'Passwords'] }])
    assert.equal((await lookupHibp('hibp-test@example.com', 'key'))[0].source, 'hibp')
    global.fetch = async () => response(404, {})
    assert.deepEqual(await lookupHibp('hibp-clean@example.com', 'key'), [])
  } finally { global.fetch = original }
})

test('Hudson Rock masks sensitive values and supports clean 404', async () => {
  const original = global.fetch
  try {
    global.fetch = async () => response(200, { data: [{ date_compromised: '2025-01-01', stealer_family: 'Redline', computer_name: 'Alice-PC', antiviruses: 'Defender', top_logins: ['person@example.com', 'secret-login'] }] })
    const result = await lookupHudsonRock('hr-test@example.com')
    assert.equal(result.compromised, true); assert.equal(result.infections[0].computerName, 'A***'); assert.equal(result.infections[0].antivirus, 'Defender')
    assert.ok(!JSON.stringify(result).includes('secret-login'))
    global.fetch = async () => response(404, {})
    assert.deepEqual(await lookupHudsonRock('hr-clean@example.com'), { compromised: false, infections: [] })
  } finally { global.fetch = original }
})

test('source adapters report 429 and malformed payloads', async () => {
  const original = global.fetch
  try {
    global.fetch = async () => response(429, {})
    await assert.rejects(lookupXon('rl@example.com'), RateLimitError)
    await assert.rejects(lookupHibp('hibp-rl@example.com', 'key'), RateLimitError)
    await assert.rejects(lookupHudsonRock('hr-rl@example.com', '', 5), RateLimitError)
    global.fetch = async () => response(200, { nonsense: true })
    await assert.rejects(lookupXon('bad-shape@example.com'), /shape/)
    await assert.rejects(lookupHibp('hibp-bad@example.com', 'key'), /shape/)
    await assert.rejects(lookupHudsonRock('hr-bad@example.com', '', 5), /shape/)
  } finally { global.fetch = original }
})

test('provider authentication failures reject without exposing provider response bodies', async () => {
  const original = global.fetch
  global.fetch = async () => ({ status: 401, ok: false, json: async () => ({ error: 'private provider detail' }) })
  try {
    await assert.rejects(lookupHibp('hibp-auth@example.com', 'invalid-key'), error => {
      assert.match(error.message, /HTTP 401/)
      assert.equal(error.message.includes('private provider detail'), false)
      return true
    })
  } finally { global.fetch = original }
})

test('XON client limiter prevents burst calls', async () => {
  const original = global.fetch
  global.fetch = async () => response(200, { ExposedBreaches: { breaches_details: [] } })
  try {
    await lookupXonRateLimited('limited-one@example.com')
    await assert.rejects(lookupXonRateLimited('limited-two@example.com'), RateLimitError)
  } finally { global.fetch = original }
})

test('each source adapter aborts on timeout', async () => {
  const original = global.fetch
  global.fetch = (_, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
  try {
    await assert.rejects(lookupXon('slow@example.com', 5), { name: 'AbortError' })
    await assert.rejects(lookupHibp('hibp-slow@example.com', 'key', 5), { name: 'AbortError' })
    await assert.rejects(lookupHudsonRock('hr-slow@example.com', '', 5), { name: 'AbortError' })
  }
  finally { global.fetch = original }
})
