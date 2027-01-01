import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { embedUrl, parseEmbed } from '../src/embed'
import { checkKey, resetLicense, websiteKey } from '../src/license'
import { fetchPlaceNames } from '../src/places'

const PUBLIC = 'dzl_0123456789abcdef'
const WHOLE = `${PUBLIC}_${'a'.repeat(40)}`

const fetchMock = vi.fn()
let warnings: string[]

beforeEach(() => {
  resetLicense()
  warnings = []
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'warn').mockImplementation((message: string) => void warnings.push(message))
})

afterEach(() => {
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const answer = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { headers })

it('keeps the secret part of a key in the page and says so', () => {
  expect(websiteKey(WHOLE)).toBe(PUBLIC)
  expect(warnings).toHaveLength(1)
  expect(warnings[0]).not.toContain('aaaa')
  expect(websiteKey(PUBLIC)).toBe(PUBLIC)
  expect(warnings).toHaveLength(1)
})

it('sends the key along and repeats the deadline once', async () => {
  fetchMock.mockImplementation(async () => answer({ places: [] }, { 'Dzbot-License-Accept-By': '2027-03-01' }))
  await fetchPlaceNames('https://api.example', 'livonia', undefined, PUBLIC)
  await fetchPlaceNames('https://api.example', 'livonia')
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    `https://api.example/api/public/map/livonia/places?key=${PUBLIC}`,
    'https://api.example/api/public/map/livonia/places',
  ])
  expect(warnings).toHaveLength(1)
  expect(warnings[0]).toContain('2027-03-01')
})

it('asks once per page whether the key works, and a failure stays quiet', async () => {
  fetchMock.mockImplementationOnce(async () => answer({ status: 'unknown' })).mockRejectedValueOnce(new TypeError('CSP'))
  await checkKey('https://api.example/', PUBLIC)
  await checkKey('https://api.example/', PUBLIC)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(warnings[0]).toContain('unknown')
  await checkKey('https://api.example/', 'dzl_other')
  expect(warnings).toHaveLength(1)
})

it('carries the key through an embed URL, without its secret part', () => {
  expect(parseEmbed(new URL(embedUrl({ map: 'sakhal', apiKey: WHOLE })).search).apiKey).toBe(PUBLIC)
})
