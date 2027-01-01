import { format, type Strings } from './i18n'
import type { KeyProblem } from './license'
import type { Locale } from './types'

const KNOWN = ['missing', 'unknown', 'not_accepted', 'outdated', 'blocked', 'private_key'] as const

function reason(problem: KeyProblem, strings: Strings): string {
  const status = KNOWN.find((known) => known === problem.status)
  // A reason newer than this version of the SDK comes in the service's own words
  return status ? strings[`key_${status}`] : problem.message
}

/**
 * What is wrong with the map's key: a line above the map that a visitor can close, or, once the map service refuses
 * the key, a panel in the map's place.
 */
export function keyNotice(doc: Document, problem: KeyProblem, strings: Strings, locale: Locale | undefined, onClose: () => void): HTMLElement {
  const root = doc.createElement('div')
  root.className = problem.refused ? 'dzmap-key-lock' : 'dzmap-key-notice'
  root.setAttribute('data-dzmap-ui', '')
  root.setAttribute('role', problem.refused ? 'alert' : 'status')

  const body = doc.createElement('div')
  const title = doc.createElement('strong')
  title.textContent = problem.refused ? strings.keyRefused : reason(problem, strings)
  const text = doc.createElement('span')
  const day = problem.until && new Intl.DateTimeFormat(locale ?? 'en', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${problem.until}T12:00:00`))
  text.textContent = problem.refused ? reason(problem, strings) : day ? format(strings.keyUntil, { day }) : strings.keySoon
  const link = doc.createElement('a')
  link.href = problem.url
  link.target = '_blank'
  link.rel = 'noopener'
  link.textContent = strings.keyGet
  body.append(title, ' ', text, ' ', link)
  root.append(body)

  if (!problem.refused) {
    const close = doc.createElement('button')
    close.type = 'button'
    close.className = 'dzmap-icon-button'
    close.setAttribute('aria-label', strings.close)
    close.textContent = '×'
    close.addEventListener('click', onClose)
    root.append(close)
  }
  return root
}
