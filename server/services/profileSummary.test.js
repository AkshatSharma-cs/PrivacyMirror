import test from 'node:test'
import assert from 'node:assert/strict'
import { buildProfileSummary } from './profileSummary.js'

test('profile fallback summarizes actual breach metadata and differs when evidence differs', () => {
  const common = { dataMode: 'live', sourcesChecked: [{ name: 'xposedornot', ok: true }] }
  const first = buildProfileSummary({
    ...common,
    breaches: [{ name: 'Example Forum', year: 2021, types: ['Email', 'Password hash'], sources: ['xposedornot'] }],
  })
  const second = buildProfileSummary({
    ...common,
    breaches: [{ name: 'Example Shop', year: 2023, types: ['Email', 'Phone'], sources: ['xposedornot'] }],
  })

  assert.match(first, /Example Forum/)
  assert.match(second, /Example Shop/)
  assert.notEqual(first, second)
  assert.match(first, /not confirmed personal traits/)
})

test('partial no-match summary identifies the provider that could not be checked', () => {
  const summary = buildProfileSummary({
    dataMode: 'partial',
    breaches: [],
    sourcesChecked: [
      { name: 'xposedornot', ok: true },
      { name: 'hudsonrock', ok: false, error: 'unavailable' },
    ],
  })

  assert.match(summary, /No breach records were returned by XposedOrNot/)
  assert.match(summary, /Hudson Rock could not be checked/)
  assert.match(summary, /result is incomplete/)
})
