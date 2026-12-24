import crypto from 'node:crypto'

export function signVerificationToken(email, secret, now = Date.now()) {
  const emailHash = crypto.createHash('sha256').update(email.toLowerCase()).digest('hex')
  const payload = Buffer.from(JSON.stringify({ emailHash, exp: now + 15 * 60 * 1000 })).toString('base64url')
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url')
  return `${payload}.${signature}`
}

export function verifyVerificationToken(token, email, secret, now = Date.now()) {
  if (!token || !secret) return false
  const [payload, signature, extra] = String(token).split('.')
  if (!payload || !signature || extra) return false
  const expected = crypto.createHmac('sha256', secret).update(payload).digest()
  let actual
  try { actual = Buffer.from(signature, 'base64url') } catch { return false }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return false
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    const emailHash = crypto.createHash('sha256').update(email.toLowerCase()).digest('hex')
    return claims.emailHash === emailHash && Number.isFinite(claims.exp) && claims.exp > now
  } catch { return false }
}

export async function deliverVerificationLink(env, token) {
  const link = `${env.publicAppUrl || 'http://localhost:5173'}/?verification=${encodeURIComponent(token)}`
  if (env.nodeEnv === 'production') throw new Error('Email delivery provider is not configured.')
  console.info(`[email-verification-dev] ${link}`)
}
