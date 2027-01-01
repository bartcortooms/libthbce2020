// The top of the page: what the house achieves, and the three figures that open the pictures.
import { buildingWords, heldWithoutHomes, holdsNoHomes, lacksCepHere } from './offices.ts'
import { useWords } from './use-words.ts'
import { notCalculated, wholeOf } from './home-words.ts'
import { el } from './dom.ts'
import { h, part, show } from './live.ts'
import { Adding } from './so-far.ts'
import type { SoFar } from './so-far.ts'
import { cross, fold, menu, popover } from './controls.ts'
import { L, n, p, signed, fixed, language, monthNames, months, setLanguage } from './i18n.ts'
import { look, setLook } from './look.ts'
import { onScreen } from './house-list.ts'
import { canUndo, undo, undoWords } from './history.ts'
import { state, ahead, estimateOf, houseOf, go, shown, reference, draw, emit, waits, yearBefore } from './store.ts'
import { phone } from './screen.ts'
import {
  figuresOf,
  figuresOfRun,
  mains,
  names,
  digits,
  visible,
  tightest,
  asOne,
  verdict,
  allowanceFrom,
  handMargin,
  staysLow
} from './figures.ts'
import { chosenFigures } from './results.ts'
import { between, bothEnds, drawnEnd, endsFor } from './ends.ts'
import { distancesToMaxima, type Report } from '../../dist/index.js'
import { balance } from './losses.ts'
import { periods } from './budget.ts'
import { climateShort } from './climates.ts'
import { isStudy, ofStudy } from './rsee.ts'
import { nearestPart } from './study-parts.ts'
import { studyTitle } from './study.ts'
import { hasFigures, printed } from './study-figures.ts'
import { houseSwitch } from './houses.ts'
import { underHand } from './hand.ts'
import { marginsOfEstimate, standInHand, standOf, standsOf, type Stand } from './estimate.ts'
import { compared } from './own.ts'
import { assumedWords, isEstimate, openMargins, openMine } from './own-form.ts'
import { undecided, yearsOf } from './own-range.ts'
import { canAnswer, openNext } from './next-question.ts'
import { hoursOpen } from './own-water.ts'
import { isDeclaration } from './house-kind.ts'
import type { Figure, Figures, Judged, Nearest, NeedRun, Run } from './types.ts'
import type { Path } from './budget.ts'
import type { Child } from './dom.ts'

const link = (text: string, act: () => void, title?: string) =>
  h('button.link', { type: 'button', onclick: act, title }, text)
/** One step back, whatever it was. What it takes back is said where the pointer stands, and to who listens. */
const undoButton = () =>
  h(
    'button.undo',
    {
      type: 'button',
      'data-key': 'undo',
      disabled: !canUndo(),
      'aria-label': undoWords(),
      title: undoWords(),
      onclick: undo
    },
    h(
      'svg',
      { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true' },
      h('path', { d: 'M6 3L2.5 6.5L6 10M3 6.5h6.2a3.6 3.6 0 0 1 0 7.2H6.5' })
    )
  )
/** A phone has room for the way to the other language, and for one word that holds the rest. */
const smallNav = () => {
  const other = language() === 'fr' ? 'en' : 'fr'
  return h(
    'nav',
    { 'aria-label': L('Aide et fichiers', 'Help and files') },
    undoButton(),
    link(other === 'fr' ? 'Français' : 'English', () => {
      setLanguage(other)
      emit('language')
    }),
    menu('more', 'more', L('Menu', 'Menu'), [
      {
        key: 'glossary',
        name: L('Glossaire', 'Glossary'),
        words: L('Chaque mot de la méthode, expliqué', 'Every word of the method, explained'),
        act: () => go({ sheet: 'glossary' })
      },
      {
        key: 'save',
        name: L('Enregistrer', 'Save'),
        words: L('Un lien, ou un fichier', 'A link, or a file'),
        act: () => go({ sheet: 'save' })
      },
      {
        key: 'look',
        name: lookName(),
        words: L('Sur cet appareil', 'On this device'),
        act: changeLook
      },
      {
        key: 'origin',
        name: L('Origine et limites', 'Origin and limits'),
        words: L('Ce que cet outil n’est pas', 'What this tool is not'),
        act: () => go({ sheet: 'origin' })
      }
    ])
  )
}
const otherLook = () => (look() === 'night' ? 'day' : 'night')
const lookName = () =>
  otherLook() === 'night' ? L('Couleurs du soir', 'Evening colours') : L('Couleurs du jour', 'Daytime colours')
function changeLook() {
  setLook(otherLook())
  emit('language')
}
/** A disc of which half is dark: the other half of the day is one click away. */
const lookButton = () =>
  h(
    'button.lookButton',
    { type: 'button', 'data-key': 'look', 'aria-label': lookName(), title: lookName(), onclick: changeLook },
    h('i')
  )
const wideNav = () =>
  h(
    'nav',
    { 'aria-label': L('Aide et fichiers', 'Help and files') },
    undoButton(),
    link(L('Glossaire', 'Glossary'), () => go({ sheet: 'glossary' })),
    link(L('Enregistrer', 'Save'), () => go({ sheet: 'save' })),
    h(
      'div.seg',
      { role: 'group', 'aria-label': 'Langue · Language' },
      ['fr', 'en'].map(code =>
        h(
          'button',
          {
            type: 'button',
            lang: code,
            'aria-pressed': String(language() === code),
            title: code === 'fr' ? 'Français' : 'English',
            onclick: () => {
              setLanguage(code)
              emit('language')
            }
          },
          code.toUpperCase()
        )
      )
    ),
    lookButton()
  )
export function renderTop() {
  show(
    el('top'),
    h(
      'p.brand',
      h('b', 'Atelier', h('i', ' Th-BCE')),
      // What the tool is not comes with what it is, and leads to its origin and limits.
      h(
        'button.unofficial',
        {
          type: 'button',
          title: L('Outil non officiel, sans valeur d’attestation', 'Unofficial tool, certifies nothing'),
          onclick: () => go({ sheet: 'origin' })
        },
        L('non officiel', 'unofficial')
      )
    ),
    phone() ? smallNav() : wideNav()
  )
}

/** What is judged here is the whole building, also while the picture is of one of its parts. */
const homeOf = (run: Run | undefined) => wholeOf((run?.whole ?? run)?.house)
/** The figures that the file of a study prints. They are known as soon as it is opened, and no setting moves them. */
const ofFile = () => {
  const file = ofStudy(state.inputs)
  return hasFigures(file) ? printed(file!) : undefined
}
/** Figures of the house on screen. Before the first year is there, those calculated with the page, if this is that house. */
const current = (fig?: Figure) => {
  // Nothing is said with the figures of the house while a variant without a calculation is looked at.
  if (state.broken !== undefined) return
  const run = shown()
  return ahead(fig) ?? (run ? figuresOfRun(run) : chosenFigures(state.inputs, state.files, fig))
}
/** The house that the figures belong to. With `fig` this one alone: a tab can be ahead of the others. */
const house = houseOf
const subject = (fig?: Figure) => house(fig).inputs
/** The same figures at both ends, for a house with automatic shutters. The second can still be on its way. */
const currentEnds = (item: Figures, fig: Figure) => endsFor(subject(fig), house(fig).files, fig, item)
const listed = (words: string[]) =>
  words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + L(' et ', ' and ') + words.at(-1)

/** What can be said of each ceiling of a described house, whose figures are an estimate. Nothing for any other house. */
const estimated = (item: Figures, fig?: Figure) =>
  isEstimate(subject(fig))
    ? standsOf(
        item,
        key => yearsOf({ inputs: subject(fig), files: house(fig).files }, key === 'cepNr' ? 'cep' : key),
        key => canAnswer(house(fig), key)
      )
    : undefined
/** The headline of an estimate concludes only what no gap seen so far would turn around. */
function estimate(stands: NonNullable<ReturnType<typeof estimated>>, under: string) {
  const { inputs, files } = house(),
    named = (stand: Stand) => stands.filter(item => item.stand === stand).map(({ key }) => names()[key].short),
    [over, open, near] = [named('over'), named('open'), named('near')]
  if (over.length) return exceeds(over)
  if (open.length) {
    if (undecided(inputs).length)
      return L(
        'trop tôt pour dire si la maison respecte ses plafonds',
        'too early to say if the house stays under its ceilings'
      )
    if (hoursOpen(inputs)) return L('dépend des heures de chauffe du ballon', 'depends on when the tank heats')
    // Only the shutters are left, and their other year may still be on its way.
    return endsFor(inputs, files).includes(undefined)
      ? L('calcul à deux réglages des volets…', 'calculating at two shutter settings…')
      : L(
          `selon le réglage des volets, au-dessus ou non ${ceilingsOf(open)}`,
          `depending on the shutter setting, over ${ceilingsOf(open)} or not`
        )
  }
  if (named('low').length) return countedLow()
  if (!near.length) return under
  return near.length === stands.length
    ? L(
        `trop proche ${near.length > 1 ? 'des plafonds' : 'du plafond'} pour conclure`,
        `too close to the ceiling${near.length > 1 ? 's' : ''} to conclude`
      )
    : L(
        `trop proche ${listed(near.map(name => 'du plafond de ' + name))} pour conclure`,
        `too close to the ${listed(near)} ceiling${near.length > 1 ? 's' : ''} to conclude`
      )
}
/** The figures that an answer can still take off both sides of their ceiling. None once the headline concludes. */
function answerable(item: Figures | undefined): Figure[] {
  const stands = (item && estimated(item)) ?? []
  if (stands.some(({ stand }) => stand === 'over') || !canAnswer(house())) return []
  return stands.filter(({ stand }) => stand === 'open').map(({ key }) => (key === 'cepNr' ? 'cep' : key))
}
const ceilingsOf = (keys: string[]) =>
  L(
    `${keys.length > 1 ? 'des plafonds' : 'du plafond'} ${listed(keys.map(name => 'de ' + name))}`,
    `the ${listed(keys)} ceiling${keys.length > 1 ? 's' : ''}`
  )
const exceeds = (over: string[]) => L('au-dessus ', 'over ') + ceilingsOf(over)
const countedLow = () => L('Cep compté trop bas pour conclure', 'Cep counted too low to conclude')
/** Under every ceiling. A summer above the first threshold of the method is told there: its tab is no longer green. */
function staysUnder(item: Figures) {
  const { judged } = verdict(item),
    { short } = names()[judged[0]]
  if (judged.length === 1) return L(`sous son plafond de ${short}`, `under its ${short} ceiling`)
  return warm('dh', tightest(item, 'dh'))
    ? L(
        `sous ses plafonds, mais parfois trop chaud${homeOf(shown()).e} l’été`,
        'under its ceilings, but sometimes too hot in summer'
      )
    : L('sous ses plafonds thermiques', 'under its thermal ceilings')
}
const sentence = (words: string) => words[0].toUpperCase() + words.slice(1)
/** Without figures there is nothing to judge. */
const waiting = () =>
  state.error
    ? notCalculated(buildingWords(state.inputs))
    : state.notice
      ? L('Il manque un fichier météo', 'A weather file is missing')
      : L('Calcul de la première année…', 'Calculating the first year…')
/** Three tabs stand under the headline and there can be four ceilings, so those it counts are named. */
function judgement(item: Figures) {
  const { judged, over: above } = verdict(item),
    over = above.map(key => names()[key].short),
    count = L(['deux', 'trois', 'quatre'], ['two', 'three', 'four'])
  if (!over.length) return judged.some(key => staysLow(item, key)) ? countedLow() : staysUnder(item)
  if (over.length < 3) return exceeds(over)
  return (
    (over.length === judged.length
      ? L(`au-dessus de ses ${count[over.length - 2]} plafonds`, `over its ${count[over.length - 2]} ceilings`)
      : L(
          `au-dessus de ${count[over.length - 2]} de ses ${count[judged.length - 2]} plafonds`,
          `over ${count[over.length - 2]} of its ${count[judged.length - 2]} ceilings`
        )) +
    L(' : ', ': ') +
    listed(over)
  )
}
function title(item: Figures | undefined) {
  // What the study says does not wait for the calculation.
  const study = studyTitle()
  if (study) return study
  if (state.broken !== undefined)
    return L('Cette variante ne se calcule plus', 'This variant can no longer be calculated')
  if (!item) return waiting()
  if (!verdict(item).judged.length)
    return L('L’Atelier ne connaît pas de plafond pour ', 'The Atelier knows no ceiling for ') + homeOf(shown()).this
  // Whose verdict it is stands right over it, in the switch between the houses.
  const inputs = subject(),
    stands = estimated(item),
    future = inputs.climate === 'csv' || inputs.future === 'now' ? '' : climateShort()[inputs.future],
    words =
      (future ? L(`avec le ${future}, `, `with the ${future}, `) : '') +
      (stands ? estimate(stands, staysUnder(item)) : judgement(item))
  // Nothing is estimated yet where it is too early to say.
  const early = stands && answerable(item).length && undecided(inputs).length
  return sentence((stands && !early ? L('estimation : ', 'estimate: ') : '') + words)
}
/** The one next step under a headline that cannot conclude yet. Beside the questions it is the quieter of two buttons. */
function toNext(figs: Figure[]) {
  return h(
    state.describing ? 'button.second' : 'button.primary',
    { type: 'button', 'data-key': 'next', onclick: () => openNext(figs) },
    L('Préciser l’estimation', 'Improve the estimate')
  )
}
function about() {
  if (state.broken !== undefined) return null
  const inputs = subject(),
    open = answerable(current())
  if (open.length) return toNext(open)
  // What is assumed leads to where it is answered.
  if (isEstimate(inputs))
    return state.describing
      ? assumedWords(inputs)
      : h('button.link', { type: 'button', 'data-key': 'assumed', onclick: openMine }, assumedWords(inputs))
  if (isDeclaration(inputs) && onScreen().name) return onScreen().name
  return isDeclaration(inputs) ? L('Votre déclaration', 'Your declaration') : null
}
// Compare shares of the ceilings because the four quantities have different units.
type Distance = NonNullable<ReturnType<typeof distancesToMaxima>[Judged]>
/** Of a study the headline over them is that of its file, so they say that they are ours. */
export function margins(run: Run | undefined) {
  if (!run) return
  const meta = names(),
    figures = figuresOf(run.report),
    entries = (Object.entries(distancesToMaxima(run.report as Report)) as [Judged, Distance][])
      .filter(([key, item]) => item?.maximum > 0 && !staysLow(figures, key))
      .sort(([, a], [, b]) => a.headroom / a.maximum - b.headroom / b.maximum)
  if (!entries.length) return
  const [key, first] = entries[0]
  const amount = (value: number, precision: number) =>
    value && Math.abs(value) < 0.5 * 10 ** -precision
      ? '< ' + n(10 ** -precision, precision)
      : n(Math.abs(value), precision)
  const share = amount((100 * first.headroom) / first.maximum, 1) + L(' %', '%')
  const label = isStudy(run.inputs)
    ? first.above
      ? L('Notre calcul, dépassement', 'Our calculation, excess')
      : L('Notre calcul, marge', 'Our calculation, headroom')
    : first.above
      ? L('Dépassement', 'Excess')
      : entries.length > 1 && !phone()
        ? L('Marge minimale', 'Least headroom')
        : L('Marge', 'Headroom')
  return {
    // A phone has room for the share only. The amounts are in the list it opens.
    label: phone()
      ? [label + ' · ' + meta[key].short + ' ' + share]
      : [
          label + ' · ' + meta[key].short + ' ',
          h('b', amount(first.headroom, key === 'dh' ? 0 : 2) + ' ' + meta[key].unit),
          ' (' + share,
          first.above ? null : h('span.ofCeiling', L(' du plafond', ' of the ceiling')),
          ')'
        ],
    lines: entries.map(([id, item]) =>
      h(
        'span',
        h('b', meta[id].short),
        ' ',
        item.above ? L('dépassement ', 'over by ') : L('marge ', 'headroom '),
        amount(item.headroom, id === 'dh' ? 0 : 2) +
          ' ' +
          meta[id].unit +
          ' (' +
          amount((100 * item.headroom) / item.maximum, 1) +
          L(' %)', '%)')
      )
    )
  }
}

function differences(before: NeedRun, after: NeedRun) {
  const a = before.report.bbio.detail?.components,
    b = after.report.bbio.detail?.components
  if (!a || !b || !before.report.heatBudget || !after.report.heatBudget) return
  const months = periods().find(([key]) => key === 'year')![2]
  const old = balance(before, months),
    now = balance(after, months)
  const heating = b.heatingNeeds - a.heatingNeeds
  const dh = figuresOf(after.report).values.dh! - figuresOf(before.report).values.dh!
  const summary = []
  if (Math.abs(heating) >= 0.05)
    summary.push(
      heating > 0
        ? L('Plus de chauffage nécessaire', 'More heating needed')
        : L('Moins de chauffage nécessaire', 'Less heating needed')
    )
  if (visible('dh', dh))
    summary.push(
      dh > 0
        ? L('plus d’inconfort en été', 'more summer discomfort')
        : L('moins d’inconfort en été', 'less summer discomfort')
    )
  const line = (name: string, value: number, unit = ' kWh/m²') => h('span', name + ' ', h('b', signed(value, 2) + unit))
  const losses = (paths: Path[]) => paths.reduce((total, key) => total + old[key]! - now[key]!, 0)
  return [
    summary.length ? h('b.lead', summary.join(' · ')) : null,
    line(L('Chauffage', 'Heating'), heating),
    line(L('Froid', 'Cooling'), b.coolingNeeds - a.coolingNeeds),
    line(L('Éclairage', 'Lighting'), b.lightingNeeds - a.lightingNeeds),
    line(L('Soleil par les fenêtres', 'Sun through the windows'), now.sun! - old.sun!, ' kWh'),
    line(
      L('Pertes par transmission', 'Transmission losses'),
      losses(['walls', 'roof', 'floor', 'windows', 'bridges']),
      ' kWh'
    ),
    h(
      'button.link',
      { type: 'button', onclick: () => go({ fig: 'bbio', near: 0, period: 'year' }) },
      L('Voir le bilan', 'See heat balance')
    )
  ]
}

/** How far an estimate can be from a study, in one line for each figure. How that was found stands with the description. */
const marginLines = (hours: boolean) => [
  h(
    'span',
    L(
      `Écart avec l’étude, mesuré sur ${compared.buildings} bâtiments neufs réels :`,
      `Difference from the study, measured on ${compared.buildings} real new buildings:`
    )
  ),
  ...marginsOfEstimate().map(([name, words]) => h('span', h('b', name), ' ', words)),
  hours
    ? h(
        'span',
        L(
          'Heures du ballon non données : la nuit et l’après-midi sont calculées aussi.',
          'Tank hours not given: the night and the afternoon are calculated too.'
        )
      )
    : null,
  h(
    'button.link',
    { type: 'button', 'data-key': 'margins-more', onclick: openMargins },
    L('D’où viennent ces écarts', 'Where these margins come from')
  )
]
/** The exact figures behind the headline: the headroom under each ceiling and, after a change, what moved. */
function exact(before: Run | undefined, run: Run | undefined) {
  // The headroom of an estimate would say more than is known: how far it can be stands in its place.
  const guess = run && isEstimate(run.inputs),
    room = guess
      ? {
          label: L('Fiabilité', 'How reliable'),
          lines: marginLines(hoursOpen(run.inputs))
        }
      : margins(run),
    moved = before && differences(before as NeedRun, run as NeedRun)
  if (!room && !moved) return
  return {
    label: moved ? L('Écarts et marges', 'Changes and headroom') : room!.label,
    inside: h(
      'div.readings',
      moved && run && drawnEnd(run.inputs) ? h('span', drawnEnd(run.inputs)) : null,
      moved,
      moved && room
        ? h(
            'b.lead',
            guess
              ? room.label
              : isStudy(run!.inputs)
                ? L('Marge de notre calcul sous chaque plafond', 'Headroom of our calculation under each ceiling')
                : L('Marge sous chaque plafond', 'Headroom under each ceiling')
          )
        : null,
      room?.lines
    )
  }
}
const exactNow = () => exact(state.busy ? undefined : reference(), shown())
/** They open from the headline. That of a phone has no room for them, unless it already says how much is assumed. */
function details() {
  const found = state.broken !== undefined || (phone() && !isEstimate(shown()?.inputs)) ? undefined : exactNow()
  return found ? popover('exactly', 'exactly', found.label, found.inside) : null
}
/** On a phone they stand under the picture, after the sum they are about. */
export function detailsUnder() {
  const found = state.broken !== undefined || isEstimate(shown()?.inputs) ? undefined : exactNow()
  return found ? fold('amounts', found.label, () => found.inside) : null
}

const headline = () => {
  const words = title(current())
  return part(Adding, { draw: sum => h('h1#headline', { tabindex: -1 }, sum?.dates ?? words) })
}
/**
 * A house under its ceilings here can still be over those for carbon. That is said wherever a ceiling is judged: under the
 * verdict, and on a phone under the picture, which it would push off the screen.
 */
export const uncounted = () => {
  const item = current()
  return item && verdict(item).judged.length
    ? p(
        'Le carbone des matériaux, aussi limité par la [[re2020|RE2020]], n’est pas calculé ici.',
        'The carbon of the materials, which [[re2020|RE2020]] also limits, is not calculated here.',
        'uncounted'
      )
    : null
}
export function renderVerdict() {
  const words = about()
  show(
    el('verdict'),
    state.warning
      ? h(
          'p.warning',
          h('span', state.warning),
          cross(() => {
            state.warning = ''
            draw()
          })
        )
      : null,
    // One height, before and after a change, with room for two lines and a button: whatever it says, the picture under it does not move.
    h(
      'div.verdictLine',
      { class: isEstimate(subject()) ? 'ofMine' : '' },
      // Which house, then what is said of it.
      houseSwitch(),
      headline(),
      words ? h('p', words) : null,
      details(),
      phone() ? null : uncounted()
    )
  )
}

/** Under its ceiling, a summer above the first threshold of the method is no good news either: the tab says both. That threshold is one of homes. */
const warm = (key: Judged, { value, limit, over, fast }: Nearest) =>
  key === 'dh' &&
  !over &&
  limit !== undefined &&
  value! > allowanceFrom + (fast ? handMargin.dh : 0) &&
  !holdsNoHomes(state.inputs)
type Known = Nearest & { value: number }
/** The ends of a figure from the lowest up, on the ceiling that decides for the first. */
const ranked = (key: Figure, ends: Figures[]) => {
  const { key: by } = tightest(ends[0], key)
  return ends
    .map(
      item =>
        ({
          ...{ key: by, value: item.values[by], limit: item.limits[by], over: Boolean(item.over[by]), fast: item.fast },
          tooLow: staysLow(item, by)
        }) as Known
    )
    .toSorted((a, b) => a.value - b.value)
}
/** The figure at the end of a gauge: that of the ceiling, of the house and of the one before all have room. */
const endOf = (limit: number | undefined, value: number, was = 0) =>
  Math.max((limit ?? value) * 1.25, value * 1.04, was * 1.04, 1e-9)
/**
 * The gauge while the library calculates: pale up to the estimate, and filled as far as its year is. It has no colour of a
 * verdict. Without an estimate nothing says where it will end: then it fills over its whole length.
 */
function filling(key: Figure, estimate: Figures | undefined, before: Figures | undefined) {
  const attributes = { 'aria-hidden': 'true' }
  if (!estimate) return h('span.gauge.fills', attributes, h('i.fill.plain', { key: 'whole', style: { width: '100%' } }))
  const [{ key: by, value, limit }] = ranked(key, [estimate]),
    top = endOf(limit, value, before?.values[by]),
    style = { width: (100 * value) / top + '%' }
  return h(
    'span.gauge.fills',
    attributes,
    h('i.fill', { key: 'bar', style }),
    h('i.pale', { style }),
    limit === undefined ? null : h('i.limit', { style: { left: (100 * limit) / top + '%' } })
  )
}
function gauge(key: Figure, ends: Figures[], before: Figures | undefined, stand: Stand | undefined, share = 1) {
  const [low, high = low] = ranked(key, ends),
    { key: by, value, limit } = low,
    was = before?.values[by],
    top = endOf(limit, high.value, was),
    at = (x: number) => (100 * x) / top + '%',
    tone = (near: Known) =>
      limit === undefined || near.tooLow || stand === 'near' || stand === 'open'
        ? 'plain'
        : near.over
          ? 'over'
          : warm(key, near)
            ? 'warm'
            : ''
  return h(
    'span.gauge',
    { 'aria-hidden': 'true' },
    h('i', { key: 'bar', class: tone(low), style: { width: at(value * share) } }),
    high.value > value
      ? h('i.upTo', { class: tone(high), style: { left: at(value), width: at(high.value - value) } })
      : null,
    was !== undefined && Math.abs(was - value) / top > 0.004 ? h('i.was', { style: { left: at(was) } }) : null,
    limit === undefined ? null : h('i.limit', { style: { left: at(limit) } })
  )
}
/** An estimate is rounded: whole points, and tens of degree-hours. The exact figure is within one such step of it. */
const roughly = (key: Figure, value: number) => {
  const step = key === 'dh' ? 10 : 1
  return '≈\u00a0' + n(Math.round(value / step) * step, 0)
}
const ofMonth = (month: string) => L(/^[ao]/.test(month) ? 'd’' : 'de ', '') + month
/** Under a figure that is on its way: the month that is being calculated, or what comes first. A phone has room for a word. */
function waitingFor(key: Figure) {
  const { done, doing } = state,
    row = mains.filter(fig => done[fig] !== undefined),
    at = row.indexOf(key),
    short = (fig: Figure) => names()[fig].short,
    after = (fig: Figure) => L('Après le ', 'After the ') + short(fig)
  if (doing?.fig === key)
    return phone()
      ? L('calcul ', 'calculating ') + ofMonth(months()[doing.month])
      : L('Calcul ', 'Calculating ') + ofMonth(monthNames()[doing.month])
  if (done[key] === 1) return L('Avec les autres parties', 'With the other parts')
  if (!doing && at === 0) return L('Début du calcul', 'Starting')
  // A second year begins again with the first figure.
  return after(row.at(at - 1)!)
}
/** What a figure is judged. While the figures are old it gives its place to why they are pale. */
const say = (cls: string, ...inside: Child[]) =>
  h(
    'span.standing',
    { class: cls },
    inside,
    // Without a new year nothing is on its way: the figure is that of the house before.
    h(
      'span.again',
      state.error || state.notice ? L('Chiffre d’avant', 'Previous figure') : L('Calcul en cours…', 'Calculating…')
    )
  )
/** The DH of a building in parts is that of one of them, which is named. */
function ofOnePart(near: NonNullable<ReturnType<typeof nearestPart>>) {
  const { words, limit, over } = near
  return say(
    over ? 'over' : '',
    words,
    limit === undefined
      ? L('Sans plafond ici', 'No ceiling here')
      : over
        ? [h('b', L('Dépasse ', 'Exceeds ')), L('le plafond de ', 'the ceiling of ') + n(limit, digits.dh)]
        : L('Plafond de ', 'Ceiling of ') + n(limit, digits.dh)
  )
}
function standing(key: Figure, ends: Figures[], stand: Stand | undefined) {
  const part = key === 'dh' ? nearestPart(shown()) : undefined
  return part ? ofOnePart(part) : judgedBy(key, ends, stand)
}
/** What the words beside a figure conclude, and of which ceiling. */
function concluded(key: Figure, ends: Figures[], stand: Stand | undefined) {
  const [near, high = near] = ranked(key, ends)
  if (near.limit === undefined) return 'none'
  if (near.tooLow || high.tooLow || stand === 'low') return 'low'
  if (stand === 'near') return 'near'
  // What is not decided can still move the house across. As it stands it is on one side, unless that is too close to say.
  if (stand === 'open') {
    const now = standOf(near.key, ends)
    return now === 'over' ? 'overNow' : now === 'under' ? 'underNow' : 'open'
  }
  if (near.over !== high.over) return 'open'
  if (warm(key, near) && warm(key, high)) return 'warm'
  return near.over ? 'over' : 'under'
}
function judgedBy(key: Figure, ends: Figures[], stand: Stand | undefined) {
  const says = concluded(key, ends, stand),
    [item] = ends,
    [{ key: by, limit, over }] = ranked(key, ends),
    { unit } = names()[key],
    shell = subject(key).example === 'shell'
  if (limit === undefined)
    return say(
      '',
      shell
        ? L('Plafond : donnez une date de permis', 'Ceiling: give a permit date')
        : L('Sans plafond ici', 'No ceiling here')
    )
  if (says === 'low')
    return say(
      '',
      h('b.either', L('Compté trop bas', 'Counted too low')),
      h('span.spare', L(', plafond ', ', ceiling ') + n(limit, digits[by]))
    )
  if (says === 'near')
    return say(
      '',
      h('b.either', L('Trop proche ', 'Too close ')),
      L('', 'to '),
      h('span.spare', L('du plafond ', 'the ceiling of ')),
      L('de ', '') + n(limit, digits[by])
    )
  if (says === 'open')
    return say(
      '',
      h('b.either', L('Sous ou au-dessus ', 'Under or above ')),
      h('span.spare', L('du plafond ', 'the ceiling of ')),
      L('de ', '') + n(limit, digits[by])
    )
  if (says === 'overNow' || says === 'underNow')
    return say(
      '',
      L('Pour l’instant ', 'For now '),
      h('b.either', says === 'overNow' ? L('au-dessus ', 'above ') : L('sous ', 'under ')),
      h(
        'span.spare',
        says === 'overNow' ? L('du plafond de ', 'the ceiling of ') : L('le plafond de ', 'the ceiling of ')
      ),
      n(limit, digits[by])
    )
  if (says === 'warm')
    return say(
      '',
      L('Entre ', 'Between ') + n(allowanceFrom, 0) + L(' et ', ' and '),
      h('span.spare', L('le plafond de ', 'the ceiling of ')),
      n(limit, 0)
    )
  // Cep has a second ceiling, for its non-renewable part. With wood the two values differ, so that value is given too.
  const second = by !== key,
    apart = second && !asOne(item)
  return say(
    over ? 'over' : '',
    h('b', over ? L('Dépasse ', 'Exceeds ') : L('Sous ', 'Under ')),
    second
      ? [
          L('le plafond ', 'the '),
          // Where there is little room the name of the tab is enough, unless the two values differ.
          h('span', { class: apart ? '' : 'spare' }, 'Cep,nr '),
          L('de ', 'ceiling of ') + n(limit, 1)
        ]
      : L('le plafond de ', 'the ceiling of ') + n(limit, digits[key]),
    apart ? L(' avec ', ' with ') + between(ends, by) : '',
    h('small', { class: second ? 'nrUnit' : '' }, ' ' + unit)
  )
}
/** The ceiling in two words, for a phone: without it a figure cannot be judged. The whole sentence is for who listens. */
const ceiling = (key: Figure, ends: Figures[]) => {
  const [item] = ends,
    [{ key: by, limit, tooLow }] = ranked(key, ends),
    // The tab shows Cep where wood or the file sets it apart from Cep,nr. The ceiling then says which value it judges.
    apart = by !== key && !asOne(item)
  return h(
    'span.max',
    { 'aria-hidden': 'true' },
    limit === undefined
      ? L('sans plafond', 'no ceiling')
      : tooLow
        ? L('compté trop bas', 'counted too low')
        : (apart ? `Cep,nr ${between(ends, by)} ` + L('sur ', 'of ') : L('plafond ', 'ceiling ')) + n(limit, digits[by])
  )
}
/** On a phone there is no room for more than the name of the part, beside that of the figure. */
const partOfTab = () => {
  const near = nearestPart(shown())
  return near ? h('span', { 'aria-hidden': 'true' }, ' ' + near.short) : null
}
/** Why a tab has no figure. */
const missingWords = (key: Figure, study: boolean, run: Run | undefined, item: Figures | undefined) =>
  state.busy && !study
    ? L('Pas calculé ici', 'Not calculated here')
    : study
      ? key === 'cep' && lacksCepHere(state.inputs)
        ? L('Pas dans ce fichier, ni calculé pour ', 'Not in this file, nor calculated for ') +
          useWords(heldWithoutHomes(state.inputs))!.this
        : L('Pas dans ce fichier', 'Not in this file')
      : state.broken !== undefined
        ? L('Pas de chiffre', 'No figure')
        : key === 'cep' && useWords(run?.house)
          ? L('Pas calculé pour ', 'Not calculated for ') + useWords(run?.house)!.this
          : run?.shell
            ? L('Pas dans l’enveloppe seule', 'Not from the envelope alone')
            : item || run
              ? L('Pas calculé pour ', 'Not calculated for ') + homeOf(run).this
              : '…'
interface InTab {
  item: Figures | undefined
  /** At both ends of automatic shutters. */
  ends: (Figures | undefined)[]
  /** Those that are known. */
  whole: Figures[]
  stand?: Stand | undefined
  before?: Figures | undefined
  /** It is that of the house under a slider. */
  hand?: true
  /** The library is still calculating it: `item` is an estimate, where there is one. */
  waits?: true
}
/** What a tab shows: its figure for the new house as soon as that is known, and until then that of the house before. */
function inTab(key: Figure, file: Figures | undefined): InTab {
  if (file) return { item: file, ends: [file], whole: [file] }
  const item = current(key),
    ends = item ? currentEnds(item, key) : [item],
    hand = underHand(key, ends)
  if (hand?.held) return inHand(key, hand)
  if (waits(key)) return { item: estimateOf(key), ends: [], whole: [], before: beforeOf(yearBefore()), waits: true }
  // This figure of the house before has no successor.
  if (state.busy && state.done[key] === undefined && !ahead(key)) return { item: undefined, ends: [], whole: [] }
  if (hand) return inHand(key, hand)
  return {
    item,
    ends,
    whole: ends.filter(end => end !== undefined),
    stand: item && standHere(item, key),
    before: beforeOf(ahead(key) ? yearBefore() : reference())
  }
}
const standHere = (item: Figures, key: Figure) =>
  estimated(item, key)?.find(found => found.key === tightest(item, key).key)?.stand
/** A range that the house started from has no one mark: the trial gives it. */
const beforeOf = (from: Run | undefined) => (from && bothEnds(from.inputs).length < 2 ? figuresOfRun(from) : undefined)
/** The same while a slider is in the hand, and after that until the library has the figure. */
function inHand(key: Figure, { inputs, ends, before, held }: NonNullable<ReturnType<typeof underHand>>): InTab {
  const whole = ends.filter(end => end !== undefined),
    item = ends[0]
  return {
    item,
    ends,
    whole,
    stand: standInHand(tightest(item!, key).key, whole, {
      estimate: isEstimate(inputs),
      open: canAnswer({ inputs }, key)
    }),
    before: beforeOf(held ? before : yearBefore()),
    hand: true
  }
}
/** Whether the words beside a figure under the hand conclude something else than those of the house that the headline is about. */
function saysOther(key: Figure, { whole, stand }: InTab) {
  const item = current()
  if (item?.values[key] === undefined) return false
  const ends = endsFor(subject(), house().files, key, item).filter(end => end !== undefined)
  return concluded(key, ends, standHere(item, key)) !== concluded(key, whole, stand)
}
/** The headroom under the headline is of the house before, and so is the headline where the words beside a figure say something else. */
function markHand(tabs: Map<Figure, InTab>) {
  const moving = [...tabs.values()].some(({ hand, item }) => hand && item?.fast),
    other =
      moving && [...tabs].some(([key, tab]) => !tab.waits && tab.item?.values[key] !== undefined && saysOther(key, tab))
  document.body.dataset.hand = other ? 'other' : moving ? 'moves' : ''
}
/** The words under the figures change with the month, and not with every step of the calculation. */
let wordsNow = ''
export function renderWait() {
  const words = state.busy ? mains.map(key => (waits(key) ? waitingFor(key) : '')).join('|') : ''
  if (words === wordsNow) return
  wordsNow = words
  if (words) renderTabs()
}
export function renderTabs() {
  const file = ofFile(),
    study = ofStudy(state.inputs) !== undefined,
    run = shown(),
    meta = names()
  const seen = new Map(mains.map(key => [key, inTab(key, file)]))
  markHand(seen)
  const tab = (key: Figure, ...inside: Child[]) =>
    h(
      'button#tab-' + key + '.tab' + (ahead(key) || seen.get(key)!.hand || seen.get(key)!.waits ? '.ahead' : ''),
      {
        type: 'button',
        role: 'tab',
        'aria-selected': String(state.fig === key),
        'aria-controls': 'stage',
        tabindex: state.fig === key ? 0 : -1,
        onclick: () => {
          go({ fig: key })
          if (phone()) el('tabs').scrollIntoView({ block: 'start' })
        },
        onkeydown: event => {
          // On a computer they stand under each other. On a phone up and down scroll the page.
          const down = phone() ? {} : { ArrowDown: 1, ArrowUp: -1 },
            by = { ArrowRight: 1, ArrowLeft: -1, ...down }[event.key as 'ArrowLeft']
          if (!by) return
          event.preventDefault()
          const next = mains[(mains.indexOf(key) + by + mains.length) % mains.length]
          el('tab-' + next).click()
          el('tab-' + next).focus()
        }
      },
      inside
    )
  el('tabs').classList.toggle('ofFile', Boolean(file))
  el('tabs').setAttribute('aria-orientation', phone() ? 'horizontal' : 'vertical')
  show(
    el('tabs'),
    mains.map(key => {
      const { item, ends, whole, stand, before, hand, waits: waiting } = seen.get(key)!
      // Judged by the ceiling of Cep,nr, the figure takes its name, unless wood sets the two values apart.
      const one = (figures: Figures | undefined) => !figures || figures.values.cep === undefined || asOne(figures),
        named =
          key === 'cep' && item && tightest(item, key).key === 'cepNr' && one(item) && one(before) ? 'cepNr' : key,
        { short, unit } = meta[named],
        value = item?.values[named],
        was = before?.values[named],
        // A range leaves no room for the figure before: the trial has both.
        moved = ends.length < 2 && value !== undefined && was !== undefined && visible(key, value - was)
      const label = h(
        'span.tabName',
        { title: meta[named].name },
        phone() && key === 'cep' ? L('Énergie', 'Energy') : meta[key].name,
        ' ',
        h('small', short, phone() && key === 'dh' ? partOfTab() : null)
      )
      const ours = study ? h('em.whose', file ? L('étude', 'study') : L('notre calcul', 'our calculation')) : null
      // It has the lines of a figure that is there, so nothing moves when that comes. Who listens hears of that one alone.
      const wait = () =>
        tab(
          key,
          label,
          h(
            'span.tabValue',
            ours,
            h('span.unseen', L('en cours de calcul', 'being calculated')),
            h(
              `b#value-${key}.estimate`,
              { 'aria-hidden': 'true' },
              value === undefined ? '\u00a0' : roughly(key, value)
            )
          ),
          filling(key, item, before),
          h('span.standing', { 'aria-hidden': 'true' }, waitingFor(key)),
          phone() ? h('span.max', { 'aria-hidden': 'true' }, waitingFor(key)) : null
        )
      if (waiting) return part(Adding, { key, fig: key, draw: wait })
      if (value === undefined) return tab(key, label, h('span.standing', missingWords(key, study, run, item)))
      const face = (adding: SoFar | undefined) => {
        // A year that adds up in the picture is that of the house before.
        const sum = hand ? undefined : adding
        return tab(
          key,
          label,
          h(
            'span.tabValue',
            // With a study on screen each figure says whose it is.
            ours,
            // The figure before stands first: a difference written after a figure was read as a part of it.
            moved
              ? h(
                  'em',
                  { title: homeOf(run).before + L(', en ', ', in ') + unit },
                  h('span.unseen', L('avant ', 'before ')),
                  fixed(was, digits[key]),
                  h('span', { 'aria-hidden': 'true' }, ' → '),
                  h('span.unseen', L(', maintenant ', ', now '))
                )
              : null,
            h('b#value-' + key, sum?.value ?? (ends.length > 1 ? between(ends, named) : fixed(value, digits[key])))
          ),
          gauge(key, whole, before, stand, sum?.share),
          sum ? h('span.standing', sum.until) : standing(key, whole, stand),
          phone() ? ceiling(key, whole) : null
        )
      }
      return part(Adding, { key, fig: key, draw: face })
    })
  )
}
