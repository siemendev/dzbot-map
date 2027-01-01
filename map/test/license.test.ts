import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { embedUrl, parseEmbed } from '../src/embed'
import { checkKey, needsKey, privateKeyProblem, readRefusal, resetLicense, setOwnSite } from '../src/license'
import { MAPS } from '../src/maps'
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

it('rejects a private key without repeating it', () => {
  expect(privateKeyProblem(WHOLE)).toMatchObject({ status: 'private_key', refused: true })
  expect(privateKeyProblem(` ${WHOLE.slice(0, -5)}`)).not.toBeNull()
  expect(warnings).toHaveLength(1)
  expect(warnings[0]).not.toContain(PUBLIC)
  expect(privateKeyProblem(PUBLIC)).toBeNull()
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

const access = (body: object) => answer({ status: 'missing', enforced: false, showNotice: false, newLicense: null, ...body })
const until = { acceptBy: '2999-03-01', acceptAt: 'https://dzbot.de/account/keys?area=map', message: 'Accept' }

it('stays quiet until the service wants the reminder', async () => {
  fetchMock.mockResolvedValueOnce(access({ newLicense: until }))
  expect(await checkKey('https://api.example/')).toBeNull()
  fetchMock.mockResolvedValueOnce(access({ showNotice: true, newLicense: until }))
  expect(await checkKey('https://api.example/', PUBLIC)).toMatchObject({ status: 'missing', refused: false, until: '2999-03-01' })
  fetchMock.mockResolvedValueOnce(access({ showNotice: true, newLicense: { ...until, acceptBy: '2020-03-01' } }))
  expect((await checkKey('https://api.example/', 'dzl_past'))?.until).toBeUndefined()
})

it('asks once per page and key', async () => {
  fetchMock.mockImplementation(async () => access({ status: 'valid', enforced: true }))
  expect(await Promise.all([checkKey('https://api.example', PUBLIC), checkKey('https://api.example', PUBLIC)])).toEqual([null, null])
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('tells a refused key from a service that is out of reach', async () => {
  fetchMock.mockResolvedValueOnce(access({ status: 'outdated', enforced: true }))
  expect(await checkKey('https://api.example', 'dzl_a')).toMatchObject({ status: 'outdated', refused: true })
  fetchMock.mockRejectedValueOnce(new TypeError('CSP'))
  expect(await checkKey('https://api.example', 'dzl_b')).toBeNull()
  fetchMock.mockResolvedValueOnce(new Response('down', { status: 503 }))
  expect(await checkKey('https://api.example', 'dzl_c')).toBeNull()
})

it('reads a refusal only from an answer about the key', async () => {
  const refused = (body: string) => readRefusal(new Response(body, { status: 403 }))
  expect(await refused('{"error":"map_key_missing","message":"Get a key","url":"javascript:alert(1)"}')).toEqual({
    status: 'missing', refused: true, message: 'Get a key', url: 'https://dzbot.de/account/keys?area=map',
  })
  expect(await refused('<Error>AccessDenied</Error>')).toBeNull()
  expect(await refused('{"error":"rate_limited"}')).toBeNull()
})

it('hands the refusal of the place names on', async () => {
  fetchMock.mockResolvedValueOnce(new Response('{"error":"map_key_blocked","message":"Blocked"}', { status: 403 }))
  await expect(fetchPlaceNames('https://api.example', 'livonia')).rejects.toMatchObject({ name: 'KeyRefused', problem: { status: 'blocked' } })
})

it('asks for no key on dzbot and for none on tiles of somebody else', () => {
  const ours = MAPS[0].tiles.url
  expect(needsKey(ours)).toBe(true)
  expect(needsKey('https://example.com/{z}/{x}/{y}.png')).toBe(false)
  setOwnSite(true)
  expect(needsKey(ours)).toBe(false)
})

it('carries the key for websites through an embed URL and refuses a private one', () => {
  expect(parseEmbed(new URL(embedUrl({ map: 'sakhal', apiKey: PUBLIC })).search).apiKey).toBe(PUBLIC)
  expect(() => embedUrl({ map: 'sakhal', apiKey: WHOLE })).toThrow('private key')
})
