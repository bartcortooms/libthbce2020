// Beside the plan: the glazing of the chosen window, and the list of the glazing of the house.
import type { Child } from './dom.ts'
import { steps } from './changes.ts'
import { field as typeIn, typed } from './field.ts'
import { rangeOf } from './ranges.ts'
import { h } from './live.ts'
import { fixed, inFull, L, n } from './i18n.ts'
import { typicalGlazing } from './own.ts'
import { countsOf, countWords, paneNames } from './pane-words.ts'
import { paneKeys, shareRange } from './panes.ts'
import { openingsOf } from './plan-house.ts'
import { button, choice, field, refusedAt } from './plan-panel.ts'
import { attemptOwn, desk, goTo, levelNow, seen, tried } from './plan-state.ts'
import { state } from './store.ts'
import type { Floor, Opening, Pane, PaneKey, Plan } from './plan-house.ts'

const uw = (value: number) => 'Uw ' + inFull(value, 2)
const nameOf = (u: number) => paneNames(steps().glass).find(([value]) => Math.abs(value - u) < 1e-9)?.[1]
const isGlazed = ({ kind }: Opening) => kind === 'window' || kind === 'bay'
/** The windows that have a letter on the plan: all of them, once there are two kinds. */
export const letterOf = (plan: Plan, opening: Opening) =>
  plan.panes && isGlazed(opening) ? (opening.pane ?? 'A') : undefined
const nextOf = ({ panes }: Plan) => paneKeys.find(key => !panes?.[key])

/** A new kind starts as the one that all windows have. What it is comes next, so the cursor goes there. */
function begin(plan: Plan) {
  const key = nextOf(plan)!
  plan.panes = { ...plan.panes, [key]: { u: state.inputs.glass } }
}
function open(key: PaneKey) {
  goTo({ pane: key })
  setTimeout(() => document.getElementById('plan-pane-name-' + key)?.focus())
}
/** Gives these openings another kind. What was assumed of their sizes stays assumed. */
const give = (ids: readonly string[], value: string) => (floor: Floor, plan: Plan) => {
  const key = (value === 'new' ? nextOf(plan) : value) as PaneKey | 'A' | ''
  if (value === 'new') begin(plan)
  for (const opening of floor.openings)
    if (ids.includes(opening.id)) {
      if (key && key !== 'A') opening.pane = key
      else delete opening.pane
    }
}
const kindsFor = (plan: Plan) => paneKeys.flatMap(key => (plan.panes?.[key] ? [[key, plan.panes[key]] as const] : []))
const optionOf = (key: string, u: number) => [key, [key, nameOf(u), uw(u)].filter(Boolean).join(' · ')] as const
/** The glazing of one window: as the others, one that the house has already, or another one. */
export function paneChoice(opening: Opening): Child {
  if (!isGlazed(opening)) return null
  const { plan } = seen(),
    next = nextOf(plan)
  return choice(
    'pane-' + opening.id,
    L('Vitrage de cette fenêtre', 'Glazing of this window'),
    [
      ['', `${L('comme les autres', 'like the others')}, ${uw(state.inputs.glass)}`],
      ...kindsFor(plan).map(([key, { u }]) => optionOf(key, u)),
      ...(next ? [['new', L('un autre vitrage…', 'another glazing…')] as const] : [])
    ],
    opening.pane ?? '',
    (value, place) => {
      if (attemptOwn(() => tried(give([opening.id], value), true), place) && value === 'new') open(next!)
    }
  )
}
/** All windows of a wall at once, where there is something to choose. */
export function wallPanes(here: readonly Opening[]): Child {
  const { plan } = seen(),
    windows = here.filter(isGlazed),
    kinds = [...new Set(windows.map(({ pane }) => pane ?? 'A'))]
  if (!plan.panes || windows.length < 2) return null
  return choice(
    'panes-wall',
    L('Toutes les fenêtres de ce mur', 'All windows of this wall'),
    [
      ...(kinds.length > 1 ? [['', L('plusieurs vitrages', 'several kinds')] as const] : []),
      optionOf('A', state.inputs.glass),
      ...kindsFor(plan).map(([key, { u }]) => optionOf(key, u))
    ],
    kinds.length > 1 ? '' : kinds[0],
    (value, place) => value && attemptOwn(() => tried(give(windows.map(({ id }) => id), value), true), place) // prettier-ignore
  )
}

const change = (key: PaneKey, patch: { [Name in keyof Pane]?: Pane[Name] | undefined }, place: string) =>
  attemptOwn(
    () =>
      tried((_, plan) => {
        const pane = { ...plan.panes![key]!, ...patch }
        for (const name of ['solar', 'light'] as const) if (pane[name] === undefined) delete pane[name]
        plan.panes![key] = pane as Pane
      }),
    place
  )
/** Its windows are like the others again. */
const removeKind = (key: PaneKey) =>
  attemptOwn(() =>
    tried((_, plan) => {
      for (const { opening } of openingsOf(plan)) if (opening.pane === key) delete opening.pane
      delete plan.panes![key]
      if (!Object.keys(plan.panes!).length) delete plan.panes
    })
  )
/** Sw or TLw, which may stay empty: then that of A counts, and stands in the field in grey. */
const share = (key: PaneKey, name: 'solar' | 'light', label: string, value: number | undefined) => {
  const id = `pane-${name}-${key}`,
    [min, max] = shareRange
  return [
    h(
      'label.planField',
      h('span', label),
      h(
        'span.planIn',
        typeIn(
          'plan-' + id,
          {
            type: 'text',
            inputmode: 'decimal',
            autocomplete: 'off',
            placeholder: fixed(typicalGlazing[name], 2),
            'aria-invalid': desk.refused && desk.field === id ? 'true' : undefined,
            onkeydown: (event: KeyboardEvent) => {
              if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
            }
          },
          {
            value: value === undefined ? '' : inFull(value, 2),
            take(text) {
              const given = typed(text)
              if (!text.trim()) return change(key, { [name]: undefined }, id)
              if (given === undefined || given < min || given > max)
                return goTo({
                  refused: L(
                    `De ${n(min, 1)} à ${n(max, 1)}, ou rien.`,
                    `From ${n(min, 1)} to ${n(max, 1)}, or nothing.`
                  ),
                  field: id
                })
              return change(key, { [name]: given }, id)
            }
          }
        )
      )
    ),
    refusedAt(id)
  ]
}
function kindFields(key: PaneKey, { u, solar, light }: Pane): Child[] {
  const { min, max } = rangeOf('glass'),
    names = paneNames(steps().glass),
    known = names.some(([value]) => Math.abs(value - u) < 1e-9),
    missing = [
      ...(solar ? [] : ['Sw ' + n(typicalGlazing.solar, 2)]),
      ...(light ? [] : ['TLw ' + n(typicalGlazing.light, 2)])
    ]
  return [
    choice(
      'pane-name-' + key,
      L('Fenêtre', 'Window'),
      [
        ...(known ? [] : [['', L('autre', 'other')] as const]),
        ...names.map(([value, name]) => [String(value), `${name}, ${uw(value)}`] as const)
      ],
      known ? String(names.find(([value]) => Math.abs(value - u) < 1e-9)![0]) : '',
      (value, place) => value && change(key, { u: Number(value) }, place)
    ),
    field('pane-u-' + key, 'Uw', u, 'W/(m²·K)', (value, place) =>
      value < min || value > max
        ? goTo({ refused: L(`De ${n(min, 1)} à ${n(max, 1)}.`, `From ${n(min, 1)} to ${n(max, 1)}.`), field: place })
        : change(key, { u: value }, place)
    ),
    share(key, 'solar', L('Sw, le soleil, si vous le connaissez', 'Sw, the sun, if you know it'), solar),
    share(key, 'light', L('TLw, la lumière, si vous la connaissez', 'TLw, the light, if you know it'), light),
    missing.length
      ? h(
          'p.planNote',
          L('Sans valeur, celle de A reste : ', 'Without a value that of A stays: ') + missing.join(', ') + '.'
        )
      : null,
    h(
      'div.planActs',
      button(L('Enlever ce vitrage', 'Remove this glazing'), 'pane-gone-' + key, () => removeKind(key), 'link')
    )
  ]
}
/** Every kind with its Uw and how many windows of the whole house have it. */
export function paneList(): Child {
  const { plan, described } = seen(),
    { glass } = state.inputs,
    counts = countsOf(state.inputs),
    kinds = kindsFor(plan),
    words = (key: string, u: number) => h('b', key, nameOf(u) ? h('span.paneName', ' · ' + nameOf(u)!) : null)
  if (!levelNow() || (!kinds.length && !described.shape.levels.some(({ openings }) => openings.length))) return null
  return h(
    'div.panes',
    h('h4', L('Les vitrages de la maison', 'The glazing of the house')),
    h(
      'ul.planList',
      h('li', h('div.planRow', words('A', glass), h('span', `${uw(glass)} · ${countWords(counts.A)}`))),
      kinds.map(([key, pane]) =>
        h(
          'li',
          { class: desk.pane === key ? 'on' : '' },
          h(
            'button.planRow',
            {
              type: 'button',
              'data-key': 'plan-pane-' + key,
              'aria-expanded': String(desk.pane === key),
              onclick: () => goTo({ pane: desk.pane === key ? undefined : key })
            },
            words(key, pane.u),
            h('span', `${uw(pane.u)} · ${countWords(counts[key])}`)
          ),
          desk.pane === key ? h('div', kindFields(key, pane)) : null
        )
      )
    ),
    kinds.length
      ? h(
          'p.planNote',
          L(
            'A se change avec le réglage « Vitrage », à côté des images. Les fenêtres de toit ont leur propre vitrage.',
            'A is changed with the setting “Glazing”, beside the pictures. Roof windows have a glazing of their own.'
          )
        )
      : null,
    nextOf(plan)
      ? h(
          'div.planActs',
          button(
            L('Ajouter un vitrage', 'Add a glazing'),
            'pane-add',
            () => {
              const next = nextOf(plan)!
              if (attemptOwn(() => tried((_, whole) => begin(whole)))) open(next)
            },
            'link'
          )
        )
      : null
  )
}
/** Whether the letters stand on the plan. */
export const hasLetters = () => Boolean(seen().plan.panes)
export const paneWords = (opening: Opening) => {
  const key = letterOf(seen().plan, opening)
  return key ? L(', vitrage ', ', glazing ') + key : ''
}
