// The map works without a key for now. What the service says about the key goes to the console, where whoever
// builds the page sees it and a visitor does not.

const WHOLE_KEY = /^(dzl_[0-9a-f]{16})_[0-9a-f]{40}$/

const warned = new Set<string>()
const checked = new Set<string>()

function warn(message: string): void {
  if (typeof location !== 'undefined' && /(^|\.)dzbot(-local)?\.de$/.test(location.hostname)) return
  if (warned.has(message)) return
  warned.add(message)
  console.warn(`DzMap: ${message}`)
}

/** The part of a key that may stand in a website. The rest is a secret and never leaves the page. */
export function websiteKey(key: string): string {
  const publicPart = WHOLE_KEY.exec(key)?.[1]
  if (!publicPart) return key
  warn(`your whole key is in this page, where everybody can read it. Use ${publicPart} here and make a new key at https://dzbot.de/account/keys`)
  return publicPart
}

/** Reads from an answer of the map service whether the map terms still have to be accepted. */
export function readLicense(response: Response): void {
  const acceptBy = response.headers.get('Dzbot-License-Accept-By')
  if (!acceptBy) return
  warn(`accept the map terms and get your free key by ${acceptBy}: ${response.headers.get('Dzbot-License-Accept-At') ?? 'https://dzbot.de/account/keys'}`)
}

/** Asks once per page what the key is to the map. */
export async function checkKey(apiUrl: string, key: string): Promise<void> {
  if (checked.has(key)) return
  checked.add(key)
  try {
    const response = await fetch(`${apiUrl.replace(/\/$/, '')}/api/public/map/access?key=${encodeURIComponent(key)}`)
    if (!response.ok) return
    const { status } = (await response.json()) as { status: string }
    if (status === 'valid') readLicense(response)
    else warn(`the key ${key} does not work (${status}). Check it at https://dzbot.de/account/keys`)
  } catch {
    // A page whose CSP forbids the request shows its map all the same
  }
}

/** Test seam: forgets what this page already asked and said. */
export function resetLicense(): void {
  warned.clear()
  checked.clear()
}
