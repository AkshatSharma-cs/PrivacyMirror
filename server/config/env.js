import crypto from 'node:crypto'

const DEFAULT_TRUSTED_ORIGINS = [
  'https://privacy-mirror.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]

export function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development'
  const port = Number(process.env.PORT || 3001)
  const geminiApiKey = process.env.GEMINI_API_KEY || ''
  const configuredOrigins = (process.env.TRUSTED_ORIGINS || '')
    .split(',').map(origin => origin.trim()).filter(Boolean)
  const trustedOrigins = [...new Set([...DEFAULT_TRUSTED_ORIGINS, ...configuredOrigins].map(origin => {
    try { return new URL(origin).origin } catch { return origin }
  }))]
  const emailVerificationEnabled = process.env.ENABLE_EMAIL_VERIFICATION === 'true'
  const emailVerificationSecret = process.env.EMAIL_VERIFICATION_SECRET ||
    (nodeEnv !== 'production' && emailVerificationEnabled ? crypto.randomBytes(32).toString('hex') : '')

  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid TCP port.')
  if (emailVerificationEnabled && !emailVerificationSecret) {
    throw new Error('EMAIL_VERIFICATION_SECRET is required when email verification is enabled in production.')
  }

  return {
    nodeEnv, port, geminiApiKey, trustedOrigins,
    aiModel: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    emailVerificationEnabled, emailVerificationSecret,
    publicAppUrl: process.env.PUBLIC_APP_URL || '',
  }
}
