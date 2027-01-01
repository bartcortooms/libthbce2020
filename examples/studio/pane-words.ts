// The kinds of glazing of a described house in words: what each is, how many windows have it, and what a change did to them.
import { inFull, L, n } from './i18n.ts'
import { oldWindows } from './glazing.ts'
import { isDescribed } from './house-kind.ts'
import { describedBy, paneOf, read, write } from './own.ts'
import { bare, kindsIn, lettersIn, paneKeys, paneText, readPane, withKinds } from './panes.ts'
import type { Inputs, Patch } from './types.ts'
import type { PaneKey } from './plan-house.ts'

/** What differs in the glazing of the plan: one kind, or which windows have which. */
export type PaneSetting = `glass${PaneKey}` | 'panes'
export const paneSettings: readonly PaneSetting[] = ['glassB', 'glassC', 'panes']
export const isPaneSetting = (key: string): key is PaneSetting => (paneSettings as readonly string[]).includes(key)
const settingOf = (key: PaneKey): PaneSetting => `glass${key}`
const unit = 'W/(m²·K)'

/** The other kinds of this house, or nothing where all its windows are alike. */
export const panesOf = (inputs: Inputs) => (isDescribed(inputs) ? describedBy(inputs).plan?.panes : undefined)
/** How many windows have each kind. Those in the roof have a product of their own. */
export function countsOf(inputs: Pick<Inputs, 'own'>) {
  const counts = { A: 0, B: 0, C: 0 }
  for (const { typeId } of describedBy(inputs).shape.levels.flatMap(({ openings }) => openings))
    counts[paneOf(typeId) ?? 'A']++
  return counts
}
export const countWords = (count: number) =>
  count
    ? L(`${count} fenêtre${count > 1 ? 's' : ''}`, `${count} window${count > 1 ? 's' : ''}`)
    : L('aucune fenêtre', 'no window')
/** The names that a Uw can have: the steps of the setting, and the usual windows of before. */
export const paneNames = (steps: readonly (readonly [value: number, name: string])[]) => [
  ...steps.toReversed(),
  ...oldWindows()
    .toReversed()
    .map(({ glass, name }) => [glass, name] as const)
]

// ---- What a change did
const labelOf = (key: PaneSetting) =>
  key === 'panes' ? L('Vitrage par fenêtre', 'Glazing by window') : L('Vitrage ', 'Glazing ') + key.at(-1)!
/** What stands under this name for one house. */
export function paneReading(key: PaneSetting, inputs: Inputs) {
  const panes = panesOf(inputs)
  if (key === 'panes') {
    if (!isDescribed(inputs)) return '–'
    const counts = countsOf(inputs)
    return (['A', 'B', 'C'] as const)
      .filter(kind => counts[kind])
      .map(kind => `${counts[kind]} ${kind}`)
      .join(' · ')
  }
  const pane = panes?.[key.at(-1) as PaneKey]
  if (!pane) return '–'
  const { u, solar, light } = pane
  return [
    'Uw ' + inFull(u, 2),
    ...(solar ? ['Sw ' + inFull(solar, 2)] : []),
    ...(light ? ['TLw ' + inFull(light, 2)] : [])
  ].join(', ')
}
const steps = (key: PaneKey, before: string, after: string) => {
  const [a, b] = [readPane(key, before)!, readPane(key, after)!],
    share = (name: string, was: number | undefined, is: number | undefined) =>
      was === is ? [] : [`${name} ${[was, is].map(value => (value ? n(value, 2) : L('comme A', 'as A'))).join(' → ')}`]
  return [
    ...(a.u === b.u ? [] : [`Uw ${inFull(a.u, 2)} → ${inFull(b.u, 2)} ${unit}`]),
    ...share('Sw', a.solar, b.solar),
    ...share('TLw', a.light, b.light)
  ].join(', ')
}
/** The windows that have another kind, by the way they went: « 2 fenêtres A → B ». */
function moves(before: string, after: string) {
  const [from, to] = [before, after].map(lettersIn),
    ways = new Map<string, number>()
  from.forEach((kind, i) => {
    if (kind !== to[i]) ways.set(`${kind} → ${to[i]}`, (ways.get(`${kind} → ${to[i]}`) ?? 0) + 1)
  })
  return [...ways].map(([way, count]) => `${countWords(count)} ${way}`).join(', ')
}
export const withPlanText = (text: string, plan: string): Patch => ({ own: write({ ...read(text), plan }) })
/** The description with another Uw for one kind. */
export function withPaneU({ own }: Inputs, key: PaneKey, u: number) {
  const { plan = '' } = read(own),
    kinds = kindsIn(plan)
  return withPlanText(own, withKinds(plan, { ...kinds, [key]: paneText({ ...readPane(key, kinds[key]!)!, u }) })).own!
}
interface PaneChange {
  key: PaneSetting
  label: string
  text: string
  back: Patch
}
/** What differs between two houses in the glazing of their plans, one entry for each kind and one for the windows. */
export function paneChanges(before: Inputs, after: Inputs): PaneChange[] {
  if (!isDescribed(before) || !isDescribed(after) || before.own === after.own) return []
  const [a = '', b = ''] = [before, after].map(({ own }) => read(own).plan)
  if (a === b) return []
  const [from, to] = [kindsIn(a), kindsIn(b)],
    kinds = paneKeys.flatMap((key): PaneChange[] => {
      const [was, is] = [from[key], to[key]]
      if (was === is) return []
      return [
        {
          key: settingOf(key),
          label: labelOf(settingOf(key)),
          text: !is
            ? L('enlevé', 'removed')
            : was
              ? steps(key, was, is)
              : L('ajouté, ', 'added, ') + paneReading(settingOf(key), after),
          back: b ? withPlanText(after.own, withKinds(b, { ...to, [key]: was })) : { own: before.own }
        }
      ]
    }),
    moved = a && b && bare(a) === bare(b) ? moves(a, b) : ''
  if (!moved) return kinds
  // The windows take their letters back, also those of a kind that is gone. What each kind is stays.
  return [
    ...kinds,
    {
      key: 'panes',
      label: labelOf('panes'),
      text: moved,
      back: withPlanText(after.own, withKinds(a, { ...from, ...to }))
    }
  ]
}
/** The description of before, with the kinds of glazing as they are after: taking the walls back leaves those alone. */
export function ownBack(before: Inputs, after: Inputs): Patch {
  const [a, b] = [before, after].map(({ own }) => (own ? read(own).plan : undefined)),
    [from, to] = [kindsIn(a), kindsIn(b)],
    both = paneKeys.filter(key => from[key] && to[key] && from[key] !== to[key])
  if (!a || !both.length) return { own: before.own }
  return withPlanText(before.own, withKinds(a, { ...from, ...Object.fromEntries(both.map(key => [key, to[key]])) }))
}
/** Whether the kinds in both houses insulate better or less than before: -1, 1, or 0 where they do not go one way. */
function paneWay(before: Inputs, after: Inputs) {
  const [a, b] = [before, after].map(inputs => ({ A: { u: inputs.glass }, ...panesOf(inputs) })),
    ways = (['A', ...paneKeys] as const).flatMap(key => {
      const [was, is] = [a[key]?.u, b[key]?.u]
      return was === undefined || is === undefined || was === is ? [] : [Math.sign(is - was)]
    })
  return ways.length && ways.every(way => way === ways[0]) ? ways[0] : 0
}
/** What a change of the setting « Vitrage » did, in words: to one kind by its letter, or to all. */
export function glazingChanged(before: Inputs, after: Inputs) {
  const way = paneWay(before, after),
    made = [...(before.glass === after.glass ? [] : ['A']), ...paneChanges(before, after).map(({ key }) => key.at(-1))]
  if (!way) return L('Avec ces vitrages', 'With this glazing')
  if (panesOf(after) && made.length === 1)
    return way < 0
      ? L(`Avec un vitrage ${made[0]} qui isole mieux`, `With glazing ${made[0]} that insulates better`)
      : L(`Avec un vitrage ${made[0]} qui isole moins bien`, `With glazing ${made[0]} that insulates less`)
  return way < 0
    ? L('Avec des vitrages qui isolent mieux', 'With glazing that insulates better')
    : L('Avec des vitrages qui isolent moins bien', 'With glazing that insulates less')
}
/** The kinds whose Uw differs, for the title of a change: « A : Uw 4,5 → 1,3 ». */
export function panesTitle(before: Inputs, after: Inputs): [from: string, to: string] | undefined {
  const [a, b] = [before, after].map(inputs => ({ A: { u: inputs.glass }, ...panesOf(inputs) })),
    keys = (['A', ...paneKeys] as const).filter(key => a[key] && b[key] && a[key].u !== b[key].u)
  if (!panesOf(after) || !keys.length) return
  return [a, b].map(kinds => keys.map(key => `${key} Uw ${inFull(kinds[key]!.u, 2)}`).join(', ')) as [string, string]
}
