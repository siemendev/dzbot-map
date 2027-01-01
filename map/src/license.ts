import { MAPS } from './maps'

// Whoever shows dzbot's maps on a site of their own needs a free key. The map service decides from when a map says so
// and from when it stops; both reach every version of the SDK through its answers, no date is written down here.

const KEY_PAGE = 'https://dzbot.de/account/keys?area=map'
// The short key for websites, and behind it the secret
const PRIVATE_KEY = /^\s*dzl_[0-9a-f]+_/i
const REFUSAL = /^map_key_/

export type KeyStatus = 'valid' | 'missing' | 'unknown' | 'not_accepted' | 'outdated' | 'blocked' | 'private_key'

/** What the map has to tell about its key: a reminder above it, or that it does not show without one. */
export interface KeyProblem {
  /** `valid` never gets here; a status this version does not know is kept as it came. */
  status: KeyStatus | (string & {})
  refused: boolean
  /** The service's own words, in English. */
  message: string
  /** Where to get or fix the key. */
  url: string
  /** The last day without a key (`YYYY-MM-DD`), while it is still ahead. */
  until?: string
}

interface AccessAnswer {
  status: string
  enforced: boolean
  showNotice?: boolean
  newLicense: { acceptBy: string; acceptAt: string; message: string } | null
}

const warned = new Set<string>()
const answers = new Map<string, Promise<KeyProblem | null>>()
let own: boolean | null = null

/** dzbot's own sites need no key, and some run under a customer's domain. */
export function setOwnSite(value: boolean | null): void {
  own = value
}

export function isOwnSite(): boolean {
  return own ?? (typeof location !== 'undefined' && /(^|\.)dzbot(-local)?\.de$/.test(location.hostname))
}

export function needsKey(tileUrl: string): boolean {
  return !isOwnSite() && MAPS.some((map) => map.tiles.url === tileUrl)
}

function warn(message: string): void {
  if (isOwnSite() || warned.has(message)) return
  warned.add(message)
  console.warn(`DzMap: ${message}`)
}

/** Only https, so that an answer cannot put a script behind the link. */
function link(url: unknown): string {
  return typeof url === 'string' && url.startsWith('https://') ? url : KEY_PAGE
}

/** The problem with a key that is a secret and must not stand in a website; null for every other. Never sent anywhere. */
export function privateKeyProblem(key: string): KeyProblem | null {
  if (!PRIVATE_KEY.test(key)) return null
  const message = 'This is your private key, which everybody can read in this page. Use the short key for websites, and make a new private one.'
  warn(`${message} ${KEY_PAGE}`)
  return { status: 'private_key', refused: true, message, url: KEY_PAGE }
}

/** Reads from an answer of the map service whether the map terms still have to be accepted. */
export function readLicense(response: Response): void {
  const acceptBy = response.headers.get('Dzbot-License-Accept-By')
  if (acceptBy) warn(`accept the map terms and get your free key by ${acceptBy}: ${link(response.headers.get('Dzbot-License-Accept-At'))}`)
}

/** The problem behind an answer that refuses the key, null for every other error. */
export async function readRefusal(response: Response): Promise<KeyProblem | null> {
  if (response.status !== 401 && response.status !== 403) return null
  const body = (await response.clone().json().catch(() => null)) as { error?: unknown; message?: unknown; url?: unknown } | null
  if (typeof body?.error !== 'string' || !REFUSAL.test(body.error)) return null
  const problem = {
    status: body.error.replace(REFUSAL, ''),
    refused: true,
    message: typeof body.message === 'string' ? body.message : 'The map needs a key.',
    url: link(body.url),
  }
  warn(problem.message)
  return problem
}

async function ask(apiUrl: string, key: string | undefined): Promise<KeyProblem | null> {
  try {
    const response = await fetch(`${apiUrl.replace(/\/$/, '')}/api/public/map/access${key ? `?key=${encodeURIComponent(key)}` : ''}`)
    if (!response.ok) return await readRefusal(response)
    const { status, enforced, showNotice, newLicense } = (await response.json()) as AccessAnswer
    readLicense(response)
    if (status === 'valid') return null
    const message = enforced ? 'The map needs a key whose holder accepted the map terms.' : (newLicense?.message ?? 'This map has no valid key.')
    if (key || enforced) warn(`${key ? `the key ${key} does not work (${status})` : message} ${KEY_PAGE}`)
    if (!enforced && !showNotice) return null
    const until = newLicense && !enforced && Date.now() < Date.parse(`${newLicense.acceptBy}T23:59:59`) ? newLicense.acceptBy : undefined
    return { status, refused: enforced, message, url: link(newLicense?.acceptAt), until }
  } catch {
    // Offline, or a CSP that forbids the request: a visitor does not lose the map over that
    return null
  }
}

/** Asks once per page and key what the map has to tell about it. */
export function checkKey(apiUrl: string, key?: string): Promise<KeyProblem | null> {
  const id = `${apiUrl}|${key ?? ''}`
  let answer = answers.get(id)
  if (!answer) {
    answer = ask(apiUrl, key)
    answers.set(id, answer)
  }
  return answer
}

/** Test seam: forgets what this page already asked and said. */
export function resetLicense(): void {
  warned.clear()
  answers.clear()
  own = null
}
