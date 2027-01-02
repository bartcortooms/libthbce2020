// The one list of settings. Each row gives its value and how far it can take the figure on screen; the settings that
// can still help come first. The order belongs to a house and a figure, and never changes under a finger.
import { h } from './live.ts'
import { fold } from './controls.ts'
import { L, lower, n } from './i18n.ts'
import { state, go, draw, reference, yearBefore } from './store.ts'
import { changesBetween, relevant, type Change } from './changes.ts'
import { context, effectOf, lacking, lackingProbes, levers, orderOf, slight } from './effects.ts'
import { chosenFigures, comesSoon } from './results.ts'
import type { Probe } from './results.ts'
import { knownOf, phraseOf } from './kinds.ts'
import { endLine } from './ends.ts'
import { asOne, digits, incomparable, mains, names, tightest, tooLowWords } from './figures.ts'
import { choices, placeOf, possible, settingsOf, titles, wordsFor } from './options.ts'
import { touch } from './screen.ts'
import { isOfficeKey, officeWords } from './office-house.ts'
import { totalWords } from './junctions.ts'
import { panesOf } from './pane-words.ts'
import { askedInForm, decisions, describedBy } from './own.ts'
import type { Child } from './dom.ts'
import type { Decision } from './own.ts'
import type { Effect, Home, Order, Point } from './effects.ts'
import type { Offered } from './options.ts'
import { isDescribed, isOffices } from './house-kind.ts'
import type { Figure, Inputs } from './types.ts'

/** The settings that are set in the panel of another one. */
const within: Partial<Record<Change['key'], Offered>> = {
  ...{ side: 'open', protectedU: 'shutters', psi: 'joint' },
  ...{ glassB: 'glass', glassC: 'glass' }
}
/** The value the calculation uses, short enough to stand beside its word. Its unit is with the choices. */
function valueBeside(key: Offered, inputs: Inputs) {
  if (key === 'inertia') return L(`classe ${inputs.inertia} sur 5`, `class ${inputs.inertia} of 5`)
  if (key === 'joint') return totalWords(inputs)
  if (isOfficeKey(key)) return officeWords(key, inputs)[2] ?? ''
  if (!['wall', 'roof', 'glass', 'q4', 'slab'].includes(key)) return ''
  const [, name, value] = /^(Uw?|Q4|R)\S* [=≈] ([\d.,]+)/.exec(wordsFor(key, inputs)[1]) ?? []
  return value ? name + (key === 'wall' || key === 'roof' ? ' ≈ ' : ' = ') + value : ''
}
/** Nothing at all was said of it: the kind is assumed as well. */
const assumedWhole = (key: Offered, inputs: Inputs) => !knownOf(key, inputs).includes(0)
const nowIn = (key: Offered, inputs: Inputs) => {
  const value = valueBeside(key, inputs),
    phrase = phraseOf(key, inputs)
  if (phrase) {
    const { kind, said, assumed } = phrase,
      whole = assumedWhole(key, inputs)
    return [
      whole ? assumedMark(key, inputs) : null,
      kind,
      said ? ' · ' + said : '',
      assumed ? [' · ', whole ? null : h('i.guessed', L('supposé : ', 'assumed: ')), assumed] : null
    ]
  }
  // A narrow row cuts its end: the total of the junctions is what a word cannot say.
  if (key === 'joint') return [assumedMark(key, inputs), value, h('small', ' · ' + wordsFor(key, inputs)[0])]
  return [
    // The other kinds are in the panel of this setting.
    key === 'glass' && panesOf(inputs) ? 'A · ' : null,
    assumedMark(key, inputs),
    wordsFor(key, inputs)[0],
    value ? h('small', ' · ' + value) : null
  ]
}
/** How many settings are in sight at first: those that can change the figure most. */
const inSight = 5
const open = (key: Offered) => () => go({ panel: key })
/** On the visitor's own house a value that nobody confirmed says so. */
export const assumedMark = (key: Offered, inputs: Inputs) =>
  isDescribed(inputs) &&
  relevant(key, inputs) &&
  decisions.includes(key as Decision) &&
  !describedBy(inputs).own.decided?.includes(key as Decision)
    ? h('i.guessed', L('supposé : ', 'assumed: '))
    : null

/** The settings of the list. Two of them are asked in the form while the visitor's house is described. */
const listed = (inputs: Inputs) =>
  levers(inputs).filter(key => !(state.describing && askedInForm.includes(key as Decision)))

/** No choice to order by its effect: such a setting stands by itself, after the others. */
const onlyExact = (key: Offered, inputs: Inputs) => !choices(key, inputs).length

/** The order on screen for each figure, and the effects drawn last: a row keeps its bar until the new one is known. */
const shown = new Map<Figure, Order>(),
  drawn = new Map<string, Effect>()
let onScreen: Figure | undefined,
  moved = false
/** Someone is on the list: a pointer over it, the keyboard in it, or a finger on its sheet. */
function held(root: HTMLElement) {
  return !root.hidden && (touch() || root.matches(':hover') || root.contains(document.activeElement))
}
const text = (order: Order) => JSON.stringify(order)
/** The list was left for one setting: it may come back in another order. */
export const leaveList = () => {
  onScreen = undefined
}
/** The settings as they stand on screen, for the calculation of what is seen first. */
export const inOrder = (fig: Figure): Offered[] => {
  const order = shown.get(fig)
  return order ? [...order.better, ...order.best, ...order.still] : []
}
function orderFor(fig: Figure, home: Home, effects: Effect[], complete: boolean, root: HTMLElement): [Order, boolean] {
  const all = listed(home.inputs).filter(key => !onlyExact(key, home.inputs)),
    now = shown.get(fig),
    // Before anything is known the settings stand as the house is described: walls first, then its shape and machines.
    plain: Order = { better: all, best: [], still: [] }
  const next = complete ? orderOf(effects) : undefined,
    fresh = onScreen !== fig || moved
  onScreen = fig
  moved = false
  // A setting that only this type of house has joins the list, and one that it has not leaves it.
  const fits = (order: Order): Order => {
    const present = [...order.better, ...order.best, ...order.still],
      keep = (keys: Offered[]) => keys.filter(key => all.includes(key))
    return {
      better: [...keep(order.better), ...all.filter(key => !present.includes(key))],
      best: keep(order.best),
      still: keep(order.still)
    }
  }
  const order = next && (!now || fresh || !held(root)) ? next : fits(now ?? plain)
  // An order that rests on nothing yet is not kept: the first real one takes its place.
  if (next || now) shown.set(fig, order)
  return [order, Boolean(next) && text(next!) !== text(order)]
}

/** The bars share one scale. One that would leave the others no room is cut, and shows it. */
function reach(values: number[]) {
  const [first = 0, second = 0] = values.toSorted((a, b) => b - a)
  return second > 0 && first > 2.5 * second ? 1.6 * second : first
}
const valueAt = (point: Pick<Point, 'figures'>, fig: Figure) => {
  const { key } = tightest(point.figures, fig)
  // With wood the two values of Cep part ways, and the one that is judged is given.
  return key === 'cepNr' && !asOne(point.figures)
    ? names().cepNr.short + ' ' + n(point.figures.values.cepNr, digits.cepNr)
    : n(point.figures.values[fig], digits[fig])
}

/** What is known of the settings of a house. The page remembers it for the list of the next house. */
function known(home: Home, fig: Figure) {
  // The bars of a change stay until the new ones are known. Those of another house do not.
  if (!state.run) drawn.clear()
  const effects = new Map(
    levers(home.inputs)
      .map(key => effectOf(key, fig, home))
      .filter(item => item?.whole)
      .map(item => [item!.key, item!])
  )
  for (const [key, item] of effects) drawn.set(fig + key, item)
  return effects
}
/** Keeps the order of a house on every figure while one of its settings is open: the next house starts from it. */
export function keepOrder(home: Home) {
  for (const fig of mains) {
    const effects = known(home, fig)
    if (effects.size && !lacking(home, fig)) shown.set(fig, orderOf([...effects.values()]))
  }
}
/** The settings after the first ones, each group under its own words. */
function putAway(
  { better, best, still }: Order,
  loose: Offered[],
  short: string,
  row: (key: Offered, group: keyof Order) => Child,
  quiet: (key: Offered) => Child
) {
  const count = better.length + best.length + still.length + loose.length
  const group = (name: string, keys: Offered[], one: (key: Offered) => Child) =>
    keys.length ? [name ? h('h3', name) : null, h('div.leverRows', keys.map(one))] : null
  return fold(
    'unmoved',
    L(`Les ${count} autres réglages`, `The ${count} other settings`),
    () => [
      group('', better, key => row(key, 'better')),
      group(L('Par valeur exacte', 'By exact value'), loose, quiet),
      group(L('Déjà au mieux, ou presque', 'Already at their best, or nearly'), best, key => row(key, 'best')),
      group(L('Presque sans effet sur le ', 'Hardly any effect on ') + short, still, quiet)
    ],
    { open: state.describing }
  )
}
/** A count that is over before one can read it says nothing. */
const toGo = (probes: readonly Probe[], home: Home, fig: Figure) =>
  comesSoon(probes, home, fig)
    ? L('Calcul en cours… ', 'Calculating… ')
    : L(
        `Encore ${probes.length} calcul${probes.length > 1 ? 's' : ''}. `,
        `${probes.length} calculation${probes.length > 1 ? 's' : ''} to go. `
      )
export function leverList(root: HTMLElement) {
  const { fig } = state,
    home: Home = state,
    { inputs } = home,
    all = listed(inputs),
    name = titles(inputs),
    { short } = names()[fig],
    probes = lackingProbes(home, fig),
    missing = probes.length
  const effects = known(home, fig),
    [order, waits] = orderFor(fig, home, [...effects.values()], !missing && effects.size > 0, root)
  const first = reference()?.inputs ?? yearBefore()?.inputs,
    changed = new Set(first ? changesBetween(first, state.inputs).map(({ key }) => within[key] ?? key) : [])

  const bars = [...order.better, ...order.best]
      .map(key => effects.get(key) ?? drawn.get(fig + key))
      .filter(Boolean) as Effect[],
    left = reach(bars.map(({ gain }) => gain)),
    right = reach(bars.map(({ loss }) => loss)),
    room = left + right || 1,
    own = 3 + (94 * left) / room,
    long = (size: number, most: number) => (94 * Math.min(size, most)) / room
  const here = bars[0]?.own,
    limit =
      here !== undefined &&
      tightest(bars[0].best.figures, fig).limit !== undefined &&
      here - left < 1 &&
      1 < here + right
        ? own + (94 * (1 - here)) / room
        : undefined
  const track = (item: Effect | undefined) =>
    h(
      'span.leverTrack',
      { 'aria-hidden': 'true' },
      limit === undefined ? null : h('i.leverLimit', { style: { left: limit + '%' } }),
      item && item.gain > 0
        ? h('i.less', {
            class: item.gain > left ? 'torn' : '',
            style: { left: own - long(item.gain, left) + '%', width: long(item.gain, left) + '%' }
          })
        : null,
      item && item.loss > 0
        ? h('i.more', {
            class: item.loss > right ? 'torn' : '',
            style: { left: own + '%', width: long(item.loss, right) + '%' }
          })
        : null,
      h('i.leverHome', { style: { left: own + '%' } })
    )
  const row = (key: Offered, group: keyof Order) => {
    const known = effects.get(key),
      helps = known && (known.gain > slight || (group === 'better' && known.gain >= known.loss)),
      end = known && (helps ? known.best : known.worst),
      far =
        // The DH of a choice waits for the library here too: what is known already draws the bar.
        !end || (fig === 'dh' && end.figures.fast)
          ? '…'
          : helps
            ? [L('jusqu’à ', 'down to '), h('b.less', valueAt(known.gain ? end : { figures: known.home }, fig))]
            : [L('au pire ', 'at worst '), h('b.more', valueAt(known!.loss ? end : { figures: known!.home }, fig))]
    return h(
      'button.lever',
      {
        type: 'button',
        'data-key': 'set-' + key,
        class: [known ? '' : 'waits', changed.has(key) ? 'changed' : ''].filter(Boolean).join(' '),
        onclick: open(key)
      },
      h('b', name[key]),
      h('span.leverNow', nowIn(key, inputs)),
      track(known ?? drawn.get(fig + key)),
      h('small', far)
    )
  }
  const quiet = (key: Offered) =>
    h(
      'button.lever.plain',
      {
        type: 'button',
        'data-key': 'set-' + key,
        class: changed.has(key) ? 'changed' : '',
        onclick: open(key)
      },
      h('b', name[key]),
      h(
        'span.leverNow',
        nowIn(key, inputs),
        !onlyExact(key, inputs) && possible(key, inputs).length < 2 ? h('small', L(' · imposé', ' · no other')) : null
      )
    )
  if (!all.length) return null
  // No setting can be called better or worse than a Cep that is counted too low.
  if (incomparable(fig, chosenFigures(inputs, home.files, fig)))
    return [
      h(
        'p.leverState',
        { role: 'status' },
        tooLowWords() +
          L(' L’effet des réglages ne s’y compare pas.', ' The effect of the settings cannot be measured against it.')
      ),
      h('div.leverRows', all.map(quiet))
    ]
  // While a house is described every setting is a question to answer, and offices have only nine: none is put away.
  const top = state.describing || isOffices(inputs) ? order.better : order.better.slice(0, inSight),
    more = order.better.slice(top.length),
    loose = all.filter(key => onlyExact(key, inputs))
  return [
    h(
      'div.leverHead',
      h('span', L('Effet sur le ', 'Effect on ') + short),
      h(
        'div',
        { 'aria-hidden': 'true' },
        h('em.toLess', L('mieux', 'better')),
        h('em.toMore', L('moins bien', 'worse'))
      )
    ),
    h(
      'p.leverState',
      { role: 'status' },
      missing
        ? toGo(probes, home, fig) +
            (shown.has(fig)
              ? L('L’ordre est celui d’avant.', 'The order is the previous one.')
              : L('L’ordre viendra ensuite.', 'The order comes next.'))
        : waits
          ? h(
              'button.link',
              {
                type: 'button',
                'data-key': 'reorder',
                onclick: () => {
                  moved = true
                  draw()
                }
              },
              L('Reclasser pour cette maison', 'Sort again for this house')
            )
          : null
    ),
    endLine(inputs),
    h(
      'div.leverRows',
      top.map(key => row(key, 'better'))
    ),
    more.length + order.best.length + order.still.length + loose.length
      ? putAway({ ...order, better: more }, loose, short, row, quiet)
      : null
  ]
}

/** Where the house stands, which house it is and how large: they move the ceilings too, so they are not on the list. */
export function contextRow(inputs: Inputs, leave: readonly Offered[] = []) {
  const has = settingsOf(inputs),
    name = titles(inputs)
  const words = (key: Offered) =>
    key === 'zone'
      ? placeOf(inputs)
      : key === 'future' && inputs.climate !== 'csv' && inputs.future === 'now'
        ? L('climat d’aujourd’hui', 'today’s climate')
        : key === 'filing' && !inputs.filing
          ? L('date de permis', 'permit date')
          : lower(wordsFor(key, inputs)[0])
  const chips = context.filter(key => has.includes(key) && !leave.includes(key))
  return chips.length
    ? h(
        'div.context',
        { role: 'group', 'aria-label': L('Lieu, climat et bâtiment', 'Place, climate and building') },
        chips.map(key =>
          h(
            'button.setting',
            {
              type: 'button',
              'data-key': 'set-' + key,
              'aria-label': name[key] + L(' : ', ': ') + words(key),
              onclick: open(key)
            },
            words(key)
          )
        )
      )
    : null
}
