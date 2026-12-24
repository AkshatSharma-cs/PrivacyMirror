import { PROFILES, generateFallback } from '../data/profiles.js'
import { lookupAll } from './leakService.js'
import { DATA_TYPE_WEIGHT } from './riskWeights.js'

const SEVERITY_WEIGHT = {
  clean: 0,
  low: 6,
  medium: 12,
  high: 18,
  critical: 26,
}

export { DATA_TYPE_WEIGHT } from './riskWeights.js'

export function calculateExposureScore(breaches, infostealer = null, dataMode = 'live') {
  if (dataMode === 'live' && !breaches?.length && !infostealer?.compromised) return 0
  if (!breaches?.length) {
    const infectionWeight = infostealer?.compromised
      ? 35 + Number((infostealer.infections || []).some(item => Date.now() - new Date(item.dateCompromised).getTime() < 365 * 86400000)) * 20
      : 0
    return Math.min(100, infectionWeight)
  }

  const raw = breaches.reduce((total, breach) => {
    const severity = SEVERITY_WEIGHT[breach.severity] || 8
    const dataTypes = breach.types.reduce((sum, type) => {
      return sum + (DATA_TYPE_WEIGHT[String(type).toLowerCase()] || 3)
    }, 0)
    return total + severity + Math.min(dataTypes, 42)
  }, 0)

  const breadth = Math.min(breaches.length * 4, 18)
  const infostealerWeight = infostealer?.compromised
    ? 35 + (infostealer.infections || []).some(item => Date.now() - new Date(item.dateCompromised).getTime() < 365 * 86400000) * 20
    : 0
  return Math.min(100, Math.round(raw * 0.72 + breadth + infostealerWeight))
}

export function scoreMetadata(score) {
  if (score === 0) {
    return {
      scoreLabel: 'CLEAN',
      scoreColor: 'var(--green)',
      headline: 'No simulated breach exposure detected.',
    }
  }
  if (score < 35) {
    return {
      scoreLabel: 'LOW EXPOSURE',
      scoreColor: 'var(--green)',
      headline: 'Limited exposure detected.',
    }
  }
  if (score < 65) {
    return {
      scoreLabel: 'MODERATE RISK',
      scoreColor: 'var(--yellow)',
      headline: 'Moderate footprint across platforms.',
    }
  }
  if (score < 85) {
    return {
      scoreLabel: 'HIGH RISK',
      scoreColor: 'var(--orange)',
      headline: 'Significant exposure. Action recommended.',
    }
  }
  return {
    scoreLabel: 'CRITICAL EXPOSURE',
    scoreColor: 'var(--red)',
    headline: 'Severely compromised across the web.',
  }
}

export async function buildScanProfile(email) {
  const lookup = await lookupAll(email)
  const demo = lookup.dataMode === 'demo'
  const base = demo ? (PROFILES[email] || generateFallback(email)) : { timeline: [], actions: [], profile: '' }
  const breaches = lookup.breaches || []
  const creepyScore = calculateExposureScore(breaches, lookup.infostealer, lookup.dataMode)
  const metadata = scoreMetadata(creepyScore)
  if (creepyScore === 0) metadata.headline = lookup.dataMode === 'demo'
    ? 'No simulated breach exposure detected.'
    : 'No breach matches found in checked sources.'
  if (lookup.dataMode === 'demo' && creepyScore > 0) metadata.headline = `Demo data: ${metadata.headline}`
  const timeline = breaches.map(b => ({ year: b.year || new Date().getFullYear(), event: b.name, detail: `${b.types?.join(', ') || 'Exposed data'}${b.sources?.length ? ` · Sources: ${b.sources.join(', ')}` : ''}`, type: 'breach' }))
  return {
    ...base, ...metadata, creepyScore, breaches, infostealer: lookup.infostealer,
    dataMode: lookup.dataMode, sourcesChecked: lookup.sourcesChecked,
    lookupTimestamp: new Date().toISOString(),
    timeline: timeline.length ? timeline : base.timeline || [],
    profile: demo ? `Simulated demo profile for ${email}. No live results were available for this lookup.` : 'No confirmed personal traits can be inferred from breach metadata alone. Review the exposed data types and prioritize account security.',
    actions: base.actions?.length ? base.actions : [
      { title: 'Change exposed passwords', detail: 'Use unique passwords for affected services and change them from a trusted device.' },
      { title: 'Enable stronger sign-in', detail: 'Use passkeys or app-based two-factor authentication where available.' },
    ],
  }
}
