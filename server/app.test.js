import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createApp } from './app.js'
import { getEnv } from './config/env.js'

const waitForXonSlot = () => new Promise(resolve => setTimeout(resolve, 850))

test('/api/scan works for allowed CORS origin and rejects a disallowed origin', async () => {
  await waitForXonSlot()
  const original = global.fetch
  let hudsonCalls = 0
  global.fetch = async (url, options) => String(url).includes('xposedornot')
    ? { ok: true, status: 200, json: async () => ({ ExposedBreaches: { breaches_details: [] } }) }
    : String(url).includes('hudsonrock')
      ? (++hudsonCalls === 1
        ? { ok: true, status: 200, json: async () => ({ stealer_info: [] }) }
        : { ok: false, status: 503 })
      : original(url, options)
  const app = createApp({ trustedOrigins: ['https://app.example.com'], aiModel: 'test-model', geminiApiKey: '' })
  const server = createServer(app)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  try {
    const allowed = await fetch(`${base}/api/scan`, { method: 'POST', headers: { Origin: 'https://app.example.com', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'cors-check@example.com' }) })
    assert.equal(allowed.status, 200)
    const payload = await allowed.json()
    assert.equal(payload.data.dataMode, 'live'); assert.ok(Array.isArray(payload.data.sourcesChecked))
    assert.equal(payload.data.breaches.length, 0)
    assert.equal(payload.data.sourcesChecked.every(source => source.ok), true)
    const limited = await fetch(`${base}/api/scan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'rate-limited-check@example.com' }) })
    assert.equal(limited.status, 429)
    const limitedBody = await limited.json()
    assert.equal(limitedBody.code, 'provider_rate_limited')
    assert.ok(limitedBody.sourcesChecked.every(source => !source.ok))
    const invalid = await fetch(`${base}/api/scan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'invalid' }) })
    assert.equal(invalid.status, 400)
    const denied = await fetch(`${base}/api/scan`, { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'denied@example.com' }) })
    assert.equal(denied.status, 403)
  } finally { await new Promise(resolve => server.close(resolve)); global.fetch = original }
})

test('/api/scan reports total provider outage without returning simulated records', async () => {
  await waitForXonSlot()
  const original = global.fetch
  global.fetch = async (url, options) => {
    if (String(url).includes('xposedornot') || String(url).includes('hudsonrock')) throw new Error('simulated network outage')
    return original(url, options)
  }
  const server = createServer(createApp({ trustedOrigins: [], aiModel: 'test-model', geminiApiKey: '' }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/scan`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'provider-outage-check@example.com' }) })
    assert.equal(response.status, 503)
    const payload = await response.json()
    assert.equal(payload.code, 'provider_unavailable')
    assert.equal(payload.sourcesChecked.every(source => !source.ok), true)
    assert.equal(Object.hasOwn(payload, 'data'), false)
  } finally { await new Promise(resolve => server.close(resolve)); global.fetch = original }
})

test('default deployment CORS allows the verified Vercel origin alongside configured origins', async () => {
  const previous = process.env.TRUSTED_ORIGINS
  process.env.TRUSTED_ORIGINS = 'https://custom.example/path'
  const server = createServer(createApp(getEnv()))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/health`, { headers: { Origin: 'https://privacy-mirror.vercel.app' } })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://privacy-mirror.vercel.app')
    assert.ok(getEnv().trustedOrigins.includes('https://custom.example'))
  } finally {
    await new Promise(resolve => server.close(resolve))
    if (previous === undefined) delete process.env.TRUSTED_ORIGINS
    else process.env.TRUSTED_ORIGINS = previous
  }
})
