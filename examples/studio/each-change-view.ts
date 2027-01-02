// The table that takes the place of the picture: each change by itself, with what it does to the three figures, and those
// that are ticked together. This file comes when the table is first asked for: each-change-door.ts.
import { isOffices } from './house-kind.ts'
import { asOne, digits, incomparable, mains, names, tightest, tooLowWords } from './figures.ts'
import {
  everyOption,
  isKnown,
  isStepped,
  isWide,
  joined,
  moveOf,
  options,
  quickProbes,
  rowsOf,
  sorted,
  totals,
  wholeProbes
} from './each-change.ts'
import { equipmentKeys } from './equipment.ts'
import type { EquipmentKey } from './equipment.ts'
import { levers } from './effects.ts'
import { oldWindows } from './glazing.ts'
import { fixed, inFull, L } from './i18n.ts'
import { assumedMark } from './levers.ts'
import { h, show } from './live.ts'
import { isDrawn } from './model.ts'
import { choices, signature, titles, wordsFor } from './options.ts'
import { countsOf, countWords, panesOf } from './pane-words.ts'
import { canBeQuick, quickOf } from './quick.ts'
import { chosenFigures } from './results.ts'
import { phone } from './screen.ts'
import { sideProbes, sideReason } from './side-reason.ts'
import { draw, go, state } from './store.ts'
import { houseItself, varyTo } from './variant-acts.ts'
import { toView } from './view.ts'
import type { Child } from './dom.ts'
import type { Joined, Move, Row, Total } from './each-change.ts'
import type { Offered } from './options.ts'
import type { Probe } from './results.ts'
import type { Figure, Inputs, Judged } from './types.ts'

// ---- What a change is called
/** A name that holds for this house and this choice: what comes after it says from what to what. */
function nameOf({ key, inputs: after, pane }: Row, home: Inputs): string {
  if (key === 'glass' && panesOf(home)) {
    const kind = pane?.kind ?? 'A'
    return L('Vitrage ', 'Glazing ') + `${kind} (${countWords(countsOf(home)[kind])})`
  }
  const by = Number(after[key]) - Number(home[key])
  const said: Partial<Record<Offered, () => string>> = {
    wall: () => L('Isoler davantage les murs', 'Insulate the walls more'),
    wallSide: () =>
      after.wallSide === 'outside'
        ? L('Isoler les murs par l’extérieur', 'Insulate the walls on the outside')
        : L('Isoler les murs par l’intérieur', 'Insulate the walls on the inside'),
    roof: () =>
      home.example === 'attic'
        ? L('Isoler davantage le plafond', 'Insulate the ceiling more')
        : L('Isoler davantage le toit', 'Insulate the roof more'),
    slab: () =>
      // The least resistance is that of the bare concrete.
      home.slab <= 0.1
        ? L('Isoler le sol', 'Insulate the ground floor')
        : L('Isoler davantage le sol', 'Insulate the ground floor more'),
    glass: () =>
      after.glass <= 0.9
        ? L('Passer au triple vitrage', 'Move to triple glazing')
        : L('Prendre un meilleur vitrage', 'Take better glazing'),
    q4: () => L('Rendre la maison plus étanche', 'Make the house more airtight'),
    joint: () => L('Poser des rupteurs', 'Add thermal breaks'),
    inertia: () => L('Construire plus lourd', 'Build heavier'),
    wallColour: () => L('Changer la couleur des murs', 'Change the colour of the walls'),
    roofColour: () => L('Changer la couleur du toit', 'Change the colour of the roof'),
    open: () =>
      by > 0
        ? L('Des fenêtres qui s’ouvrent en grand', 'Windows that open wider')
        : L('Changer l’ouverture des fenêtres', 'Change how the windows open'),
    shutters: () =>
      home.shutters === false
        ? L('Ajouter des volets roulants', 'Add roller shutters')
        : after.shutters === false
          ? L('Retirer les volets roulants', 'Remove the roller shutters')
          : L('Changer la commande des volets', 'Change how the shutters are worked'),
    bay: () =>
      by > 0
        ? L('Agrandir la grande baie', 'Enlarge the large window')
        : L('Réduire la grande baie', 'Make the large window smaller'),
    turn: () =>
      isDrawn(home.example)
        ? L('Tourner la maison', 'Turn the house')
        : L('Tourner la grande baie', 'Turn the large window'),
    officeSize: () => L('Changer la surface', 'Change the area'),
    storeys: () => L('Changer le nombre de niveaux', 'Change the number of storeys'),
    bays: () =>
      by > 0
        ? L('Agrandir les fenêtres', 'Enlarge the windows')
        : L('Réduire les fenêtres', 'Make the windows smaller'),
    officeGlass: () => L('Changer le vitrage', 'Change the glazing'),
    blinds: () =>
      home.blinds === 'none'
        ? L('Ajouter des stores extérieurs', 'Add outside blinds')
        : after.blinds === 'none'
          ? L('Retirer les stores', 'Remove the blinds')
          : L('Changer la commande des stores', 'Change how the blinds are worked'),
    fabric: () => L('Changer l’isolation', 'Change the insulation'),
    air: () => L('Changer la ventilation', 'Change the ventilation'),
    plant: () => L('Changer le chauffage et le froid', 'Change the heating and cooling'),
    lamps: () => L('Changer l’éclairage', 'Change the lighting'),
    width: () => L('Changer la largeur de la maison', 'Change the width of the house'),
    heat: () => L('Changer de chauffage', 'Change the heating'),
    water: () => L('Changer l’eau chaude', 'Change the hot water'),
    vent: () => L('Changer la ventilation', 'Change the ventilation'),
    cooling: () =>
      after.cooling
        ? L('Ajouter une climatisation', 'Add air conditioning')
        : L('Retirer la climatisation', 'Remove the air conditioning'),
    fans: () =>
      home.fans === 'none'
        ? L('Des ventilateurs de plafond', 'Ceiling fans')
        : L('Changer les ventilateurs de plafond', 'Change the ceiling fans'),
    solar: () =>
      after.solar
        ? L('Des panneaux solaires', 'Solar panels')
        : L('Retirer les panneaux solaires', 'Remove the solar panels')
  }
  return said[key]?.() ?? titles(home)[key]
}
/** A Uw by its name in the list, or that of an old window, or as it is. */
function glassWords(u: number, home: Inputs) {
  const old = oldWindows().find(({ glass }) => glass === u)?.name,
    { own, words } = choices('glass', { ...home, glass: u }).find(({ now }) => now)!
  return old ?? (own ? 'Uw ' + inFull(u, 2) : words[0])
}
/** « double → triple », and whether the first of them is only assumed. */
function wayOf({ key, inputs: after, pane }: Row, home: Inputs) {
  if (pane) return glassWords(panesOf(home)![pane.kind]!.u, home) + ' → ' + glassWords(pane.u, home)
  if (key === 'glass')
    return [assumedMark(key, home), glassWords(home.glass, home) + ' → ' + glassWords(after.glass, home)]
  const [from, to] = [home, after].map(inputs => wordsFor(key, inputs)),
    at = from[0] === to[0] ? 1 : 0
  return [assumedMark(key, home), from[at] + ' → ' + to[at]]
}

// ---- What is on screen
interface Table {
  name: string
  rows: Row[]
  /** The order for each figure stays once it is there: the library corrects a last digit and moves no row. */
  orders: Partial<Record<Figure, Row[]>>
}
let table: Table | undefined,
  house: number | undefined,
  unfolded = false
const ticked = new Set<string>()
const inSight = () => (phone() ? 6 : 7)
/** The table of the house on screen, once every figure in it is known. */
function tableNow(): Table | undefined {
  if (house !== state.house) {
    house = state.house
    table = undefined
    unfolded = false
    ticked.clear()
  }
  const name = signature(state.inputs, state.files)
  if (table?.name === name) return table
  if (!everyOption(state.inputs).every(row => isKnown(state, row))) return
  return (table = { name, rows: rowsOf(state, ticked), orders: {} })
}
const inOrder = (now: Table) => (now.orders[state.fig] ??= sorted(state, now.rows, state.fig))
/** The first ones. What is ticked further down stays in sight. */
const seen = (rows: Row[]) => (unfolded ? rows : rows.filter((row, i) => i < inSight() || ticked.has(row.id)))
const chosen = (now: Table | undefined) => now?.rows.filter(({ id }) => ticked.has(id)) ?? []
/** The fast calculation does not take this house, or there is none here: one by one its changes would take minutes. */
const isTooSlow = () => {
  const name = signature(state.inputs, state.files)
  return (
    !canBeQuick(name) &&
    mains.some(fig => !quickOf(name, fig)) &&
    everyOption(state.inputs).some(row => mains.some(fig => !chosenFigures(row.inputs, state.files, fig)))
  )
}
export function tableProbes(): Probe[] {
  if (isTooSlow()) return []
  const { inputs, files } = state,
    now = tableNow(),
    quick = (house: Inputs) => quickProbes(house, files),
    own = quick(inputs).map(probe => ({ ...probe, quick: 'beside' as const }))
  if (!now) return [...own, ...everyOption(inputs).flatMap(row => quick(row.inputs))]
  const picked = chosen(now),
    all = picked.length > 1 ? joined(inputs, picked).inputs : undefined
  return [
    ...(all ? [...own, ...quick(all)] : []),
    ...(now.rows.some(({ key }) => key === 'wallSide') ? sideProbes(inputs, files) : []),
    ...wholeProbes(inputs, files),
    ...(all ? wholeProbes(all, files) : []),
    ...seen(inOrder(now)).flatMap(row => wholeProbes(row.inputs, files))
  ]
}

// ---- The figures
const number = (by: number, key: Judged) =>
  by
    ? h('b', { class: by < 0 ? 'less' : 'more' }, fixed(by, digits[key], true))
    : h('span.nil', h('span', { 'aria-hidden': 'true' }, '–'), h('span.unseen', L('presque rien', 'hardly anything')))
/** One effect, or both ends of it where automatic shutters give two years. */
const amount = (move: Move, key: Judged) =>
  isWide(move, key)
    ? [number(move.least, key), h('small', L('à ', 'to '), number(move.most, key))]
    : number(move.most, key)
function saidOf(to: Inputs, fig: Figure): Child {
  const move = moveOf(state, to, fig)
  if (!move) return h('span.nil', '…')
  if (incomparable(fig, chosenFigures(to, state.files, fig)))
    return h('span.nil', L('compté trop bas', 'counted too low'))
  // With wood the two values of Cep part ways, and both have a ceiling.
  const nr = fig === 'cep' && !together(to) ? moveOf(state, to, 'cepNr') : undefined
  return [amount(move, fig), nr ? h('small', names().cepNr.short + ' ', number(nr.most, 'cepNr')) : null]
}
const together = (to: Inputs) =>
  [state.inputs, to].every(inputs => {
    const figures = chosenFigures(inputs, state.files, 'cep') ?? quickOf(signature(inputs, state.files), 'cep')
    return !figures || asOne(figures)
  })
/** The bars of a figure share one scale. Small effects on a figure stay small: it is at least an eighth of the ceiling. */
function scaleOf(rows: Row[], fig: Figure) {
  const own = chosenFigures(state.inputs, state.files, fig),
    limit = own ? (tightest(own, fig).limit ?? 0) : 0
  return Math.max(limit / 8, ...rows.map(row => Math.abs(moveOf(state, row.inputs, fig)?.most ?? 0))) || 1
}
const bar = (by: number, scale: number) =>
  h(
    'span.eachBar',
    { 'aria-hidden': 'true' },
    by
      ? h('i', { class: by < 0 ? 'less' : 'more', style: { width: Math.max(3, (100 * Math.abs(by)) / scale) + '%' } })
      : null
  )

// ---- The rows
const tick = (id: string) => () => {
  if (!ticked.delete(id)) ticked.add(id)
  draw()
}
const line = (key: string, box: Child, name: Child, way: Child, cells: Child[], on = false) =>
  h(
    'tr',
    { key, class: on ? 'on' : '' },
    h('th', { scope: 'row' }, h('label', box, h('span', name, h('small', way)))),
    mains.map((fig, i) => h('td', { key: fig, class: fig === state.fig ? 'by' : '' }, h('div', cells[i])))
  )
const rowOf = (row: Row, scales: number[]) =>
  line(
    row.id,
    h('input', {
      type: 'checkbox',
      'data-key': 'tick-' + row.id,
      checked: ticked.has(row.id),
      onchange: tick(row.id)
    }),
    nameOf(row, state.inputs),
    wayOf(row, state.inputs),
    mains.map((fig, i) => [
      bar(moveOf(state, row.inputs, fig)?.most ?? 0, scales[i]),
      h('span.eachBy', saidOf(row.inputs, fig))
    ]),
    ticked.has(row.id)
  )
/** While the years come each row keeps its place. A setting with a next step says it at once, and its figures as they come. */
function waitingRows() {
  const { inputs } = state,
    fresh = (key: Offered) => (isStepped(key) ? options(key, inputs) : []),
    waiting: { key: Offered; row?: Row | undefined }[] = table
      ? seen(inOrderBefore(table)).map(({ key, pane }) => ({
          key,
          row: fresh(key).find(row => row.pane?.kind === pane?.kind)
        }))
      : levers(inputs)
          .flatMap(key =>
            isStepped(key) ? fresh(key).map(row => ({ key, row })) : options(key, inputs).length ? [{ key }] : []
          )
          .slice(0, inSight())
  return waiting.map(({ key, row }, i) =>
    line(
      key + i,
      h('input', { type: 'checkbox', disabled: true }),
      row ? nameOf(row, inputs) : titles(inputs)[key],
      row ? wayOf(row, inputs) : '…',
      mains.map(fig => [bar(0, 1), h('span.eachBy', row ? saidOf(row.inputs, fig) : h('span.nil', '…'))])
    )
  )
}
const inOrderBefore = ({ rows, orders }: Table) => orders[state.fig] ?? Object.values(orders)[0] ?? rows
const headOf = (fig: Figure) =>
  h(
    'th',
    { key: fig, scope: 'col', 'aria-sort': fig === state.fig ? 'ascending' : 'none' },
    h(
      'button',
      {
        type: 'button',
        'data-key': 'sort-' + fig,
        title: L('Classer par effet sur le ', 'Sort by effect on ') + names()[fig].short,
        onclick: () => go({ fig })
      },
      names()[fig].short,
      fig === state.fig ? h('i', { 'aria-hidden': 'true' }, '▾') : null
    )
  )

// ---- Several together
const titleOf = (rows: Row[]) =>
  rows.length === 1 ? nameOf(rows[0], state.inputs) : L(`Les ${rows.length} ensemble`, `The ${rows.length} together`)
const signed = (by: number, fig: Figure) => (by ? fixed(by, digits[fig], true) : '0')
const apartWords = ({ fig, all, sum }: Total) => {
  const { short } = names()[fig],
    [a, b] = [all, sum].map(by => fixed(-by, digits[fig]))
  return all < 0 && sum < 0
    ? L(`${short} : ${a} de moins ensemble, et non ${b}. `, `${short}: ${a} less together, not ${b}. `)
    : L(
        `${short} : ${signed(all, fig)} ensemble, et non ${signed(sum, fig)}. `,
        `${short}: ${signed(all, fig)} together, not ${signed(sum, fig)}. `
      )
}
/** What the calculated values say of the ticked changes together, or why there is nothing to calculate. */
function togetherWords(rows: Row[], { inputs, twice, why }: Joined): string {
  if (twice) {
    const name = titles(state.inputs)[twice[0].key]
    return L(
      `Deux choix sont cochés pour « ${name} ». Une maison ne peut avoir que l’un des deux.`,
      `Two choices are ticked for “${name}”. A house can only have one of them.`
    )
  }
  if (!inputs) return L('Impossible ensemble. ', 'Not possible together. ') + why
  if (rows.length < 2) return ''
  const found = totals(state, rows, inputs)
  if (!found) return L('Calcul en cours…', 'Calculating…')
  const apart = found.filter(item => item.apart)
  return apart.length
    ? apart.map(apartWords).join('') + L('Les effets ne s’ajoutent pas toujours.', 'Effects do not always add up.')
    : L('Ensemble, ils font à peu près la somme de leurs effets.', 'Together they do about the sum of their effects.')
}
const toVariant = (inputs: Inputs) =>
  h(
    'button.primary',
    {
      type: 'button',
      'data-key': 'vary-ticked',
      onclick: () => {
        // As many variants as a house can have: the page says so, and what is ticked stays.
        if (!varyTo(inputs)) return
        ticked.clear()
        toView('image')
      }
    },
    L('En faire une variante', 'Make it a variant')
  )
function card(rows: Row[]) {
  if (!rows.length) return null
  const all = joined(state.inputs, rows)
  return h(
    'section.eachTogether',
    { 'aria-labelledby': 'each-together' },
    h('h3#each-together', titleOf(rows)),
    all.inputs
      ? h(
          'dl',
          mains.map(fig => h('div', { key: fig }, h('dt', names()[fig].short), h('dd', saidOf(all.inputs!, fig))))
        )
      : null,
    h('p', { role: 'status' }, togetherWords(rows, all)),
    // On a phone it stands at the foot of the screen.
    all.inputs && !phone() ? toVariant(all.inputs) : null
  )
}
export function footOfTable() {
  const rows = chosen(tableNow())
  if (!rows.length) return null
  const all = joined(state.inputs, rows)
  return h(
    'div.eachFoot',
    h(
      'p',
      h('b', titleOf(rows)),
      all.inputs
        ? h(
            'span',
            mains.map(fig => {
              const move = moveOf(state, all.inputs!, fig)
              return h('span', { key: fig }, names()[fig].short + ' ', move ? number(move.most, fig) : '…')
            })
          )
        : h('span', L('Impossible : voir sous le tableau', 'Not possible: see under the table'))
    ),
    all.inputs ? toVariant(all.inputs) : null
  )
}

// ---- The whole
function notes(rows: Row[]) {
  const auto = [state.inputs, ...rows.map(({ inputs }) => inputs)].some(({ shutters }) => shutters === 'auto')
  if (isOffices(state.inputs))
    return h(
      'p.note',
      L(
        'Pour chaque réglage, le choix qui aide le plus l’un des trois chiffres, sauf s’il nuit bien plus à un autre. Les prix n’y sont pas.',
        'For each setting, the choice that helps one of the three figures most, unless it harms another far more. Prices are not in it.'
      )
    )
  return h(
    'p.note',
    L(
      'Isolation, vitrage, étanchéité et poids passent au cran suivant de la liste. Ailleurs, c’est le choix qui aide le plus l’un des trois chiffres, sauf s’il nuit bien plus à un autre. Les prix et ce que votre terrain permet n’y sont pas.',
      'Insulation, glazing, airtightness and weight take the next step of the list. Elsewhere it is the choice that helps one of the three figures most, unless it harms another far more. Prices and what your plot allows are not in it.'
    ),
    rows.some(({ key }) => equipmentKeys.includes(key as EquipmentKey))
      ? L(' Les appareils sont des exemples.', ' The equipment is an example.')
      : null,
    auto
      ? L(
          ' Les volets automatiques sont classés d’après le moins favorable de leurs deux réglages.',
          ' Automatic shutters are ranked by the less favourable of their two settings.'
        )
      : null
  )
}
/** Insulation outside surprises most readers where it makes the winter worse. */
function sideNote(rows: Row[]) {
  const said = rows.some(({ key, inputs }) => key === 'wallSide' && inputs.wallSide === 'outside')
    ? sideReason(state.inputs, state.files)
    : []
  return said.length ? h('p.note', said.join(' ')) : null
}
function rest(count: number) {
  if (!unfolded && count < 1) return null
  return h(
    'button.link.eachRest',
    {
      type: 'button',
      'data-key': 'each-rest',
      'aria-expanded': String(unfolded),
      onclick: () => {
        unfolded = !unfolded
        draw()
      }
    },
    unfolded
      ? L('Moins de changements', 'Fewer changes')
      : count === 1
        ? L('+ 1 autre changement', '+ 1 other change')
        : L(`+ Les ${count} autres changements`, `+ The ${count} other changes`)
  )
}
const plainly = (words: string) => h('p.eachNone', words)
export function renderTable(root: Element) {
  const now = tableNow(),
    head = h('h2#each-change', { tabindex: -1 }, L('Effet de chaque changement', 'Effect of each change'))
  if (incomparable('cep', chosenFigures(state.inputs, state.files, 'cep')))
    return show(
      root,
      head,
      plainly(
        tooLowWords() +
          L(' L’effet des réglages ne s’y compare pas.', ' The effect of the settings cannot be measured against it.')
      )
    )
  if (!now && isTooSlow())
    return show(
      root,
      head,
      plainly(
        L(
          'Le calcul rapide ne prend pas ce bâtiment ici, et ce tableau en a besoin. Dans la liste des réglages, chaque changement s’essaie à part.',
          'The fast calculation does not take this building here, and this table needs it. In the list of settings each change can be tried by itself.'
        )
      )
    )
  if (now && !now.rows.length)
    return show(
      root,
      head,
      plainly(
        L(
          'Aucun réglage de la liste n’améliore encore nettement l’un des trois chiffres.',
          'No setting of the list still clearly improves one of the three figures.'
        )
      )
    )
  const rows = now ? seen(inOrder(now)) : [],
    scales = now ? mains.map(fig => scaleOf(now.rows, fig)) : []
  show(
    root,
    head,
    h(
      'p.eachLead',
      isOffices(houseItself().inputs)
        ? L(
            'Sur les trois chiffres de ces bureaux, chacun à part. Cochez-en plusieurs pour les voir ensemble.',
            'On the three figures of these offices, each by itself. Tick several to see them together.'
          )
        : L(
            'Sur les trois chiffres de cette maison, chacun à part. Cochez-en plusieurs pour les voir ensemble.',
            'On the three figures of this house, each by itself. Tick several to see them together.'
          )
    ),
    h(
      'table',
      { 'aria-labelledby': 'each-change', 'aria-busy': String(!now) },
      h(
        'thead',
        h(
          'tr',
          h(
            'th',
            { scope: 'col' },
            h('span.unseen', L('Changement', 'Change')),
            h('span', { role: 'status' }, now ? '' : L('Calcul en cours…', 'Calculating…'))
          ),
          mains.map(headOf)
        )
      ),
      h('tbody', now ? rows.map(row => rowOf(row, scales)) : waitingRows())
    ),
    now ? rest(now.rows.length - rows.length) : null,
    card(chosen(now)),
    now ? [sideNote(now.rows), notes(now.rows)] : null
  )
}
