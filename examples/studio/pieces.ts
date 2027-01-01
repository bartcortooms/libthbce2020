// The parts of the page that a visit may not need, by name. The website has them as files beside the page, and the file for
// use offline carries them itself. This is the only place that knows the difference: build.js writes both.
import { L } from './i18n.ts'
import { whole } from './whole.ts'

/** Where each part stands that is not in the page, and the digest of its bytes. The offline file has no such list. */
type Beside = Partial<Record<string, { at: string; integrity?: string }>>
let list: Beside | undefined
const beside = () => (list ??= JSON.parse(document.getElementById('parts')?.textContent || '{}') as Beside)
/** The address of what stands beside the page, for a link. */
export const addressOf = (name: string) => beside()[name]?.at

/** A part that did not come. `gone`: the site has no such file any more, because it was updated since the page was opened. */
export class NotLoaded extends Error {
  readonly gone: boolean
  constructor(what: string, gone: boolean) {
    super(
      gone
        ? L(
            `L’Atelier en ligne a changé depuis que cette page est ouverte, et ${what} n’y est plus sous cette forme. Rechargez la page.`,
            `The online Atelier has changed since this page was opened, and ${what} is no longer there in this form. Reload the page.`
          )
        : L(
            `L’Atelier n’a pas pu charger ${what}. Vérifiez votre connexion, puis réessayez.`,
            `The Atelier could not load ${what}. Check your connection, then try again.`
          )
    )
    this.gone = gone
  }
}

const came = new Map<string, Promise<string>>()
/** The text of a part. `what` names it in the sentence that says that it did not come. It may take so many seconds. */
export function part(name: string, what: () => string, seconds = 60): Promise<string> {
  const file = beside()[name]
  if (!file) return whole().then(() => document.getElementById(name)?.textContent ?? '')
  if (!came.has(name)) {
    const coming = load(file.at, file.integrity, what, seconds)
    came.set(name, coming)
    // A failure is not kept, so that it can be tried again.
    coming.catch(() => came.delete(name))
  }
  return came.get(name)!
}
/**
 * The name of a file changes with its content, so one that the browser still has is good whatever its age. The second try goes
 * past the browser's own copy: that can be the answer of a network that wanted a password first. Bytes that are not those
 * of the build are refused by the browser.
 */
async function load(at: string, integrity = '', what: () => string, seconds: number) {
  const signal = AbortSignal.timeout(seconds * 1000)
  for (const cache of ['force-cache', 'reload'] as const)
    try {
      const answer = await fetch(at, { cache, integrity, signal })
      if (answer.ok) return await answer.text()
    } catch {
      // The line, or other bytes. The browser does not say which: with a digest even a missing file is only a failure.
    }
  const status = await fetch(at, { method: 'HEAD', cache: 'reload', signal }).then(
    answer => answer.status,
    () => 0
  )
  throw new NotLoaded(what(), status === 404 || status === 410)
}
/** Code that is a part of the page. It is a plain script, because a page from disk may load no module. */
export async function code(name: string): Promise<unknown> {
  const text = await part(name, () => L('ce tableau', 'this table')),
    script = document.createElement('script')
  script.textContent = text
  document.head.append(script)
  script.remove()
  return (globalThis as { AtelierPart?: unknown }).AtelierPart
}
/** The visitor asked the browser to save data. */
export const savesData = () =>
  Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
/** Fetches a part before it is needed, unless the visitor saves data. Without it nothing is lost. */
export function fetchAhead(name: string) {
  if (beside()[name] && !savesData()) part(name, () => '').catch(() => undefined)
}
