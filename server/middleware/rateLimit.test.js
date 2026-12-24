import test from 'node:test'
import assert from 'node:assert/strict'
import { createRateLimiter } from './rateLimit.js'

test('rate limiter evicts expired buckets', async () => {
  const limiter = createRateLimiter({ windowMs: 10, max: 2 })
  limiter({ ip: 'test' }, { setHeader() {}, status() { return this }, json() {} }, () => {})
  assert.equal(limiter.buckets.size, 1)
  await new Promise(resolve => setTimeout(resolve, 30))
  assert.equal(limiter.buckets.size, 0)
})
