import test from 'node:test'
import assert from 'node:assert/strict'
import { buildFetchOptions } from './requestOptions.js'

test('request headers retain JSON content type alongside scan-specific headers', () => {
  const controllerSignal = new AbortController().signal
  const callerSignal = new AbortController().signal
  const options = buildFetchOptions({
    method: 'POST',
    body: '{"email":"scan-check@example.com"}',
    timeoutMs: 25000,
    signal: callerSignal,
    headers: { 'x-verification-token': 'test-token' },
  }, controllerSignal)

  assert.equal(options.headers['Content-Type'], 'application/json')
  assert.equal(options.headers['x-verification-token'], 'test-token')
  assert.equal(options.signal, controllerSignal)
  assert.equal(Object.hasOwn(options, 'timeoutMs'), false)
})
