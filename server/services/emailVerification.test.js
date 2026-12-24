import test from 'node:test'
import assert from 'node:assert/strict'
import { signVerificationToken, verifyVerificationToken } from './emailVerification.js'

test('verification tokens are signed, email-bound, and expire after 15 minutes', () => {
  const now = Date.now(), secret = 'test-only-secret'
  const token = signVerificationToken('Person@example.com', secret, now)
  assert.equal(verifyVerificationToken(token, 'person@example.com', secret, now + 1), true)
  assert.equal(verifyVerificationToken(token, 'other@example.com', secret, now + 1), false)
  assert.equal(verifyVerificationToken(token, 'person@example.com', secret, now + 15 * 60 * 1000), false)
  assert.equal(verifyVerificationToken(`${token}x`, 'person@example.com', secret, now), false)
})
