// The glazing of a described house. Kind A is that of the settings, and most windows have it. A plan can hold two more, B and
// C, with the windows that have them. In the text of a plan they stand right after the walls:
//   kB2800-540-670.C1300      Uw in thousandths, then Sw and TLw where they are known. Without them those of A count
// and a window that has one ends with its letter: b0-480-240-215-0B. See plan-text.ts.
import { L } from './i18n.ts'
import { rangeOf } from './ranges.ts'
import { checkNumber } from './wrong-setting.ts'
import type { Pane, PaneKey } from './plan-house.ts'

export const paneKeys = ['B', 'C'] as const
/** The share of the sun or of the light that a whole window can let through, its frame included. These limits are ours. */
export const shareRange = [0.1, 0.9] as const
const thousand = (value: number) => Math.round(value * 1000)
/** One kind as text, without its letter. */
export const paneText = ({ u, solar, light }: Pane) =>
  [thousand(u), ...(solar || light ? [solar ? thousand(solar) : ''] : []), ...(light ? [thousand(light)] : [])].join(
    '-'
  )
/** Reads it. Nothing where it is no such text, and a value that no window has is refused by its name. */
export function readPane(key: PaneKey, text: string): Pane | undefined {
  const [found, u, solar, light] = /^(\d{1,5})(?:-(\d{0,4})(?:-(\d{1,4}))?)?$/.exec(text) ?? []
  if (!found) return
  const pane: Pane = {
      u: Number(u) / 1000,
      ...(solar ? { solar: Number(solar) / 1000 } : {}),
      ...(light ? { light: Number(light) / 1000 } : {})
    },
    of = L(' du vitrage ', ' of glazing ') + key,
    [min, max] = shareRange
  checkNumber('Uw' + of, 'plan', pane.u, rangeOf('glass'))
  if (pane.solar) checkNumber('Sw' + of, 'plan', pane.solar, { min, max })
  if (pane.light) checkNumber('TLw' + of, 'plan', pane.light, { min, max })
  return pane
}

// ---- The kinds in the text of a whole plan. No other part of that text has a capital letter.
type Texts = Partial<Record<PaneKey, string>>
/** The kinds that a plan has, each as text. */
export function kindsIn(plan = ''): Texts {
  const [, list = ''] = /_k([^_]+)/.exec(plan) ?? []
  return Object.fromEntries(list.split('.').flatMap(item => (item ? [[item[0], item.slice(1)]] : [])))
}
/** The plan without what its kinds are. The windows keep their letters. */
export const withoutKinds = (plan: string) => plan.replace(/_k[^_]+/, '')
/** The walls and the windows alone. */
export const bare = (plan: string) => withoutKinds(plan).replace(/[BC]/g, '')
/** The same plan with these kinds. A window whose kind is not among them has A again. */
export function withKinds(plan: string, kinds: Texts) {
  const keys = paneKeys.filter(key => kinds[key] !== undefined),
    rest = withoutKinds(plan).replace(/[BC]/g, key => (keys.includes(key as PaneKey) ? key : ''))
  return keys.length ? rest.replace(/^[^_]+/, '$&_k' + keys.map(key => key + kinds[key]).join('.')) : rest
}
/** The kind of each window of a plan, in the order of its text. */
export const lettersIn = (plan: string) =>
  [...withoutKinds(plan).matchAll(/(?:_[gts]|\.)([wb]\d[^._]*)/g)].map(([, text]) => /[BC]/.exec(text)?.[0] ?? 'A')

/** What a variant keeps of a plan that differs from that of its house: a kind by itself, so that the walls stay those of the house. */
export function planDifference(before: string | undefined, after: string | undefined) {
  if (before === after) return {}
  const [from, to] = [kindsIn(before), kindsIn(after)],
    alike = Boolean(before && after) && withoutKinds(before!) === withoutKinds(after!),
    keys = paneKeys.filter(key => from[key] !== to[key] && (alike || to[key] !== undefined))
  return {
    ...(alike ? {} : { plan: after ?? null }),
    ...(keys.length ? { panes: Object.fromEntries(keys.map(key => [key, to[key] ?? null])) } : {})
  }
}
/** The plan of the house with what a variant keeps. A kind that the variant leaves alone is that of the house. */
export function planWith(
  house: string | undefined,
  { plan, panes }: { plan?: string | null | undefined; panes?: Partial<Record<PaneKey, string | null>> | undefined }
) {
  const next = plan === undefined ? house : (plan ?? undefined)
  if (!next || (!panes && !plan)) return next
  const own = kindsIn(next),
    now = kindsIn(house),
    kinds: Texts = plan
      ? Object.fromEntries(paneKeys.flatMap(key => (own[key] === undefined ? [] : [[key, now[key] ?? own[key]]])))
      : own
  for (const key of paneKeys)
    if (panes?.[key]) kinds[key] = panes[key]
    else if (panes?.[key] === null) delete kinds[key]
  return withKinds(next, kinds)
}
