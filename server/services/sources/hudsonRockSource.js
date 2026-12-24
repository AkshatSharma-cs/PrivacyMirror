import { fetchJson } from './common.js'

function mask(value) {
  if (typeof value !== 'string' || !value) return undefined
  if (value.includes('@')) { const [user, domain] = value.split('@'); return `${user.slice(0,1)}***@${domain}` }
  return `${value.slice(0,1)}***`
}

export async function lookupHudsonRock(email, apiKey = process.env.HUDSONROCK_API_KEY, timeoutMs = 5000) {
  const url = new URL('https://cavalier.hudsonrock.com/api/json/v2/osint-tools/search-by-email')
  url.searchParams.set('email', email)
  const payload = await fetchJson(url, { sourceName: 'hudsonrock', headers: apiKey ? { 'api-key': apiKey } : {} }, timeoutMs)
  if (payload?.notFound) return { compromised: false, infections: [] }
  // TODO: Hudson Rock's community endpoint schema may evolve; reject unknown shapes without exposing returned values.
  const rows = payload?.stealer_info ?? payload?.infections ?? payload?.data?.stealer_info ?? (Array.isArray(payload?.data) ? payload.data : undefined)
  const compromised = payload?.compromised ?? payload?.data?.compromised
  if (rows === undefined && compromised === undefined) {
    if (!lookupHudsonRock.warnedShape) { console.debug('[HudsonRock] unexpected response shape'); lookupHudsonRock.warnedShape = true }
    throw new Error('Hudson Rock response shape was not recognized')
  }
  const list = Array.isArray(rows) ? rows : rows ? [rows] : []
  return { compromised: Boolean(compromised ?? list.length), infections: list.map(x => ({ dateCompromised: x?.date_compromised ?? x?.dateCompromised, stealerFamily: x?.stealer ?? x?.stealer_family, operatingSystem: x?.operating_system, computerName: mask(x?.computer_name), antivirus: x?.antivirus ?? x?.antiviruses, topLogins: Array.isArray(x?.top_logins) ? x.top_logins.slice(0,5).map(mask).filter(Boolean) : [] })) }
}
