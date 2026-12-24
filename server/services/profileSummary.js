const SOURCE_LABELS = {
  xposedornot: 'XposedOrNot',
  hibp: 'Have I Been Pwned',
  hudsonrock: 'Hudson Rock',
}

function labelsForSources(sources) {
  return sources.map(source => SOURCE_LABELS[source] || source)
}

export function buildProfileSummary({ breaches = [], infostealer = null, sourcesChecked = [], dataMode = 'live' }) {
  const successfulSources = sourcesChecked.filter(source => source.ok).map(source => source.name)
  const unavailableSources = sourcesChecked.filter(source => !source.ok).map(source => source.name)
  const coverage = dataMode === 'partial' && unavailableSources.length
    ? ` ${labelsForSources(unavailableSources).join(', ')} could not be checked, so the result is incomplete.`
    : ''

  if (!breaches.length && infostealer?.compromised) {
    return `Hudson Rock reported infostealer-related exposure, but the lookup returned no breach records from ${labelsForSources(successfulSources).join(', ') || 'the checked sources'}.${coverage} Review the reported indicators without treating them as confirmation of current account or device activity.`
  }

  if (!breaches.length) {
    return `No breach records were returned by ${labelsForSources(successfulSources).join(', ') || 'the checked sources'}.${coverage} This describes the sources checked; it does not establish that an address has never appeared in a breach.`
  }

  const names = [...new Set(breaches.map(breach => breach.name).filter(Boolean))]
  const dataTypes = [...new Set(breaches.flatMap(breach => breach.types || []))]
  const sources = [...new Set(breaches.flatMap(breach => breach.sources || (breach.source ? [breach.source] : [])))]
  const years = breaches.map(breach => Number(breach.year)).filter(Number.isFinite)
  const mostRecentYear = years.length ? Math.max(...years) : null
  const breachText = names.length
    ? `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`
    : `${breaches.length} breach records`
  const typeText = dataTypes.length ? dataTypes.join(', ') : 'unspecified data types'
  const sourceText = labelsForSources(sources.length ? sources : successfulSources).join(', ') || 'the checked sources'
  const yearText = mostRecentYear ? ` The most recent listed breach year is ${mostRecentYear}.` : ''

  return `The scan returned ${breaches.length} distinct breach record${breaches.length === 1 ? '' : 's'} from ${sourceText}, including ${breachText}. Reported exposed data types include ${typeText}.${yearText}${coverage} These historical records describe exposed fields, not confirmed personal traits or current account activity.`
}
