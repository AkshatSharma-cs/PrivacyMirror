import express from 'express'
import { validateScan, validateUrl } from '../middleware/validate.js'
import { buildScanProfile } from '../services/breachService.js'
import { generateProfileInference, generateThreatIntel, analysePhishingUrl } from '../services/aiService.js'
import { PROFILES } from '../data/profiles.js'
import { deliverVerificationLink, signVerificationToken, verifyVerificationToken } from '../services/emailVerification.js'

export function createApiRouter(env) {
  const router = express.Router()

  router.post('/verify/start', validateScan, async (req, res, next) => {
    if (!env.emailVerificationEnabled) return res.status(404).json({ error: 'Email verification is disabled.' })
    try {
      const token = signVerificationToken(req.validated.email, env.emailVerificationSecret)
      await deliverVerificationLink(env, token)
      res.status(202).json({ message: 'If email verification is available, a link has been sent.' })
    } catch (error) { next(error) }
  })

  router.post('/scan', validateScan, async (req, res, next) => {
    try {
      if (env.emailVerificationEnabled && !Object.hasOwn(PROFILES, req.validated.email) &&
          !verifyVerificationToken(req.get('x-verification-token'), req.validated.email, env.emailVerificationSecret)) {
        return res.status(403).json({ error: 'Verify this email address before scanning.' })
      }
      const baseProfile = await buildScanProfile(req.validated.email)
      const [profileInference, threatIntel] = await Promise.all([
        generateProfileInference(env, {
          breaches: baseProfile.breaches,
          infostealer: baseProfile.infostealer,
          dataMode: baseProfile.dataMode,
          creepyScore: baseProfile.creepyScore,
          fallbackProfile: baseProfile.profile,
        }),
        generateThreatIntel(env, {
          breaches: baseProfile.breaches,
          infostealer: baseProfile.infostealer,
          dataMode: baseProfile.dataMode,
        }),
      ])

      res.json({
        email: req.validated.email,
        data: {
          ...baseProfile,
          dataMode: baseProfile.dataMode,
          sourcesChecked: baseProfile.sourcesChecked,
          infostealer: baseProfile.infostealer,
          profile: profileInference.text,
          ai: {
            profile: profileInference,
            threatIntel: {
              model: threatIntel.model,
              cached: threatIntel.cached,
              promptVersion: threatIntel.promptVersion,
            },
          },
          threatIntel: threatIntel.data,
        },
      })
    } catch (error) {
      if (error.name === 'ProviderLookupError') {
        return res.status(error.statusCode).json({ error: error.publicMessage, code: error.statusCode === 429 ? 'provider_rate_limited' : 'provider_unavailable', sourcesChecked: error.sourcesChecked })
      }
      next(error)
    }
  })

  router.post('/phishing', validateUrl, async (req, res, next) => {
    try {
      const result = await analysePhishingUrl(env, req.validated)
      res.json(result)
    } catch (error) {
      next(error)
    }
  })

  return router
}
