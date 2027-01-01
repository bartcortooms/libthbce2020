// A study on screen: what its file says of the three figures, our calculation of the same house beside it, what the
// house is made of, and why a figure of ours is not there. The two sources are named wherever a figure of theirs stands.
import { wholeOf } from './home-words.ts'
import { comparedOf, withoutHomes } from './use-words.ts'
import { example } from './example-house.ts'
import { bioclimaticDeclaration, siteOf, teachingClimate } from '../../dist/index.js'
import { h, show } from './live.ts'
import { fold } from './controls.ts'
import { L, fixed, n, upper } from './i18n.ts'
import { palette } from './color.ts'
import { prepare } from './compile.ts'
import { asOne, computed, digits, figuresOf, figuresOfRun, names, roughly, tightest } from './figures.ts'
import { declare } from './model.ts'
import {
  buildingChoice,
  averageInPicture,
  homesTogether,
  comparison,
  isStudy,
  linkOfWeather,
  ofStudy,
  ownWeather,
  readFrom,
  readTitle,
  reasonOfWeather,
  takeBuilding
} from './rsee.ts'
import { phone } from './screen.ts'
import { onScreen } from './house-list.ts'
import { knownFor } from './results.ts'
import { estimateOf, go, shown, state } from './store.ts'
import { headlineOf, meaningOf, pointsOf, printed, titleOf, titleOfParts } from './study-figures.ts'
import { inView, partShown, plantWords, sizeOfPart, partsWords } from './study-parts.ts'
import { divisionOf, numbersOf, partNames, partOfStudy, printedParts } from './parts.ts'
import type { PartNames } from './parts.ts'
import { areaOfPart, useNames, useOf } from './uses.ts'
import { listed, otherwise, reasonsFor } from './study-notes.ts'
import { hasNews, questionsOf, standingOf, supposes } from './study-read.ts'
import { directionOf, drawUnfolded, unfold } from './unfolded.ts'
import type { RseeFileResults } from '../../dist/index.js'
import type { Colour } from './color.ts'
import type { Child } from './dom.ts'
import type { Figure, Judged, OpenedStudy, Run } from './types.ts'
import type { Surface, Unfolded } from './unfolded.ts'
import type { Use } from './uses.ts'

/** The study on screen with what its file says, or nothing when another house is there. */
export function studyOnScreen(): { study: OpenedStudy; file: RseeFileResults } | undefined {
  const file = ofStudy(state.inputs),
    { study } = onScreen()
  return file && study && { study, file }
}
export const studyTitle = () => {
  const now = studyOnScreen()
  if (!now) return
  const { declaration } = now.study.last
  return headlineOf(now.file, printedParts(now.study), divisionOf(declaration), useOf(declaration))
}
const button = (words: string, act: () => void, kind = 'link', key?: string) =>
  h('button', { type: 'button', class: kind, 'data-key': key, onclick: act }, words)

// ---- The two calculations of Bbio, one above the other
const needs = (): [Colour, string][] => [
  ['heating', L('chauffage', 'heating')],
  ['cooling', L('froid', 'cooling')],
  ['sun', L('éclairage', 'lighting')]
]
interface Bar {
  /** What this bar and the next are of, where that is not the same for all. */
  over?: Child
  name: string
  value: number | undefined
  /** Said in the place of a value that is not there. */
  none?: string
  /** Its year is being calculated: the bar fills, up to the estimate where there is one. */
  waits?: { estimate: string; to: number } | 'long'
  parts?: number[] | undefined
  limit?: number | undefined
  digits: number
}
const estimateIn = (waits: Bar['waits']) => (waits === 'long' ? undefined : waits)
/** Who listens hears of the exact figure alone. */
const roughlyIn = (estimate: string) => [
  h('span.unseen', L('en cours de calcul', 'being calculated')),
  h('b.estimate', { 'aria-hidden': 'true' }, estimate)
]
/** The bar of a figure that is being calculated, as the gauge of its tab: stage.ts says how far it is. */
const filling = (width: string, pale: boolean) =>
  h('div.twoWait', { class: pale ? '' : 'long', style: { width } }, h('i.fill'), pale ? h('i.pale') : null)
/** Figures of one kind on one scale. A ceiling only stands on the bar it was printed with. */
function bars(list: Bar[], tones: [Colour, string][] = []) {
  const top =
      1.06 *
      Math.max(1e-9, ...list.flatMap(({ value = 0, limit = 0, waits }) => [value, limit, estimateIn(waits)?.to ?? 0])),
    at = (value: number) => (100 * value) / top + '%',
    longest = Math.max(
      ...list.map(({ value, digits, waits }) => {
        const known = value ?? estimateIn(waits)?.to
        return known === undefined ? 1 : fixed(known, digits).length
      })
    )
  return h(
    'div.twoBars',
    // The bars leave room for the longest figure, and end at one place.
    { style: { '--longest': longest } },
    list.map(({ over, name, value, none, waits, parts, limit, digits }) => {
      const sum = parts?.reduce((acc, part) => acc + part, 0) ?? 0
      const bar = h(
        'div.twoBar',
        h('span', name),
        h(
          'div.twoTrack',
          { 'aria-hidden': 'true' },
          value === undefined
            ? waits && filling(waits === 'long' ? '100%' : at(waits.to), waits !== 'long')
            : h(
                'div.twoValue',
                { style: { width: at(value) } },
                parts && sum > 0
                  ? parts.map((part, i) =>
                      h('i', {
                        title: tones[i][1],
                        style: { width: (100 * part) / sum + '%', background: palette[tones[i][0]] }
                      })
                    )
                  : h('i', { style: { width: '100%', background: palette.mark } })
              ),
          limit === undefined ? null : h('i.twoLimit', { style: { left: at(limit) } })
        ),
        value === undefined && estimateIn(waits)
          ? roughlyIn(estimateIn(waits)!.estimate)
          : h('b', value === undefined ? (none ?? '–') : fixed(value, digits)),
        h('small', limit === undefined ? '' : L(`plafond ${n(limit, digits)}`, `ceiling ${n(limit, digits)}`))
      )
      return over ? [h('p.twoOver', over), bar] : bar
    })
  )
}
/** The figures of our own year, while the house on screen is that of the study. */
const ours = (run: Run | undefined) => (run && isStudy(run.inputs) ? run : undefined)
/** Whether the library is calculating the year that this figure waits for. */
const isMade = (fig: Figure) => state.busy && state.done[fig] !== undefined
/**
 * Our figure of the study while its year is not there: the exact one as soon as the worker has told it, and until then how
 * far it is, with what the fast calculation says of it.
 */
function onItsWay(key: Judged): Pick<Bar, 'value' | 'waits'> {
  const fig = key === 'cepNr' ? 'cep' : key
  if (!isMade(fig)) return { value: undefined }
  const value = knownFor(state.inputs, state.files, fig)?.values[key],
    about = estimateOf(fig)?.values[key]
  return { value, waits: waitsFor(key, about) }
}
/** How far our figure is, and about what it will be. */
const waitsFor = (key: Judged, about: number | undefined): NonNullable<Bar['waits']> =>
  about === undefined ? 'long' : { estimate: roughly(key, about), to: about }
/** On a phone the explanation is in the sheet of the house. Beside the picture it is already there. */
function toWhy() {
  if (phone()) go({ sheet: 'house', panel: '' })
  setTimeout(() => document.getElementById('why-two')?.scrollIntoView({ block: 'start', behavior: 'instant' }), 60)
}
/** The names of the parts of a study. */
const namesIn = ({ last, parts }: OpenedStudy) =>
  numbersOf(parts).map(part => partNames(part, divisionOf(last.declaration)))
/** The DH of each part: that of the study, then ours. More than two would take the place of the picture, so then only the chosen one has bars. */
function barsOfParts(study: OpenedStudy, alone: boolean): Bar[] {
  const run = ours(shown()),
    years = (run?.whole ?? run)?.parts,
    told = isMade('dh') ? knownFor(state.inputs, state.files, 'dh')?.dhOf : undefined,
    given = printedParts(study),
    chosen = alone || given.length <= 2 ? undefined : partShown()
  return given.flatMap(({ value, limit }, part) => {
    if (chosen !== undefined && part !== chosen) return []
    const measure = years?.[part]?.report.dh,
      late = !run && !state.error && standingOf(partOfStudy(study, part), 'dh') === 'ready',
      own: Bar = {
        name: L('Notre calcul', 'Our calculation'),
        value: computed(measure) ? measure.value : run ? undefined : told?.[part],
        ...(late && isMade('dh') ? { waits: waitsFor('dh', estimateOf('dh')?.dhOf?.[part]) } : {}),
        none: late ? '…' : '–',
        digits: digits.dh
      },
      theirs: Bar = { name: L('L’étude', 'The study'), value, limit, digits: digits.dh },
      [first, ...rest] = value === undefined && !alone ? [own] : alone ? [theirs] : [theirs, own]
    return [{ ...first, over: [h('b', namesIn(study)[part].title), ' ', sizeOfPart(study, part)] }, ...rest]
  })
}
const points = ({ heating, cooling, lighting }: Record<'heating' | 'cooling' | 'lighting', number>) => [
  heating,
  cooling,
  lighting
]
/** What the page knows of one figure of a building with several uses, for the bars of the building and of the part on screen. */
interface OfUse {
  key: Judged
  /** After the name of each bar, where there are two figures. */
  unit: string
  building?: { value: number; parts?: number[] } | undefined
  part?: { value: number; parts?: number[] } | undefined
}
function ofUses(fig: Figure, file: RseeFileResults, run: Run | undefined): OfUse[] {
  const { ofBuilding, cepOfBuilding, bbio } = run?.report ?? {}
  if (fig === 'bbio')
    return [
      {
        key: 'bbio',
        unit: '',
        building: ofBuilding && { value: ofBuilding.value, parts: points(ofBuilding.points) },
        part: computed(bbio) ? { value: bbio.value, parts: points(bbio.detail.weightedComponents) } : undefined
      }
    ]
  const its = printed(file),
    given = its.values.cep !== undefined && its.values.cepNr !== undefined,
    keys: readonly ('cep' | 'cepNr')[] =
      (!given || asOne(its)) && (!run || asOne(figuresOfRun(run)))
        ? [tightest(its, 'cep').key as 'cep' | 'cepNr']
        : ['cep', 'cepNr']
  return keys.map(key => {
    const measure = run?.report[key]
    return {
      key,
      unit: keys.length > 1 ? (key === 'cep' ? ' · Cep' : ' · Cep,nr') : '',
      building: cepOfBuilding && { value: cepOfBuilding[key] },
      part: computed(measure) ? { value: measure.value } : undefined
    }
  })
}
/** The Bbio or the Cep of a building with several uses: that of the study, ours, and then our own of the part on screen, which no ceiling judges. */
function barsOfUse(
  fig: 'bbio' | 'cep',
  { study: { last }, use, file }: { study: OpenedStudy; use: Use; file: RseeFileResults },
  run: Run | undefined,
  late: string
): Bar[] {
  const { values, limits } = printed(file),
    list = ofUses(fig, file, run),
    about = estimateOf(fig),
    own = ({ key, unit }: OfUse, from: OfUse['part'], estimate: number | undefined): Bar => ({
      name: L('Notre calcul', 'Our calculation') + unit,
      value: from?.value,
      ...(!run && isMade(fig) ? { waits: waitsFor(key, estimate) } : {}),
      none: run ? '–' : late,
      parts: from?.parts,
      digits: digits[key]
    }),
    [first, ...rest] = list.flatMap(item => [
      ...(values[item.key] === undefined
        ? []
        : [
            {
              name: L('L’étude', 'The study') + item.unit,
              value: values[item.key],
              parts: fig === 'bbio' ? pointsOf(file) : undefined,
              limit: limits[item.key],
              digits: digits[item.key]
            }
          ]),
      own(item, item.building, about?.values[item.key])
    ]),
    [chosen, ...others] = list.map(item => own(item, item.part, about?.ofPart?.[item.key]))
  return [
    { ...first, over: h('b', L('Le bâtiment entier', 'The whole building')) },
    ...rest,
    { ...chosen, over: [h('b', useNames(use).title), ' ', n(areaOfPart(last.declaration), 0) + '\u00a0m²'] },
    ...others
  ]
}
/** The bars of a figure: that of the study, then ours. A ceiling is only drawn on the bar that it was printed with. */
function barsOf(fig: Figure, file: RseeFileResults, alone = false): [Bar[], [Colour, string][]] {
  const run = ours(shown()),
    late = state.error ? '–' : '…',
    study = L('L’étude', 'The study'),
    mine = L('Notre calcul', 'Our calculation'),
    pair = (
      key: Judged,
      unit = '',
      more: { theirs?: number[] | undefined; own?: number[] | undefined } = {}
    ): Bar[] => {
      const { values, limits } = printed(file),
        measure = run?.report[key]
      return [
        ...(values[key] === undefined
          ? []
          : [{ name: study + unit, value: values[key], parts: more.theirs, limit: limits[key], digits: digits[key] }]),
        ...(alone
          ? []
          : [
              {
                name: mine + unit,
                ...(run ? { value: computed(measure) ? measure.value : undefined } : onItsWay(key)),
                none: run ? '–' : late,
                parts: more.own,
                digits: digits[key]
              }
            ])
      ]
    }
  if (fig === 'dh') return [pair('dh'), []]
  const { study: opened } = onScreen(),
    use = useOf(opened?.last.declaration)
  // A study alone has nothing of one part.
  if (use && !alone) return [barsOfUse(fig, { study: opened!, use, file }, run, late), fig === 'bbio' ? needs() : []]
  if (fig === 'bbio') {
    const weights = run && computed(run.report.bbio) ? run.report.bbio.detail.weightedComponents : undefined
    return [
      pair('bbio', '', {
        theirs: pointsOf(file),
        own: weights && [weights.heating, weights.cooling, weights.lighting]
      }),
      needs()
    ]
  }
  // Cep and Cep,nr are one value unless wood is bought: then one pair says it, on the ceiling that comes first.
  const its = printed(file),
    none = its.values.cep === undefined && its.values.cepNr === undefined,
    one = (none || asOne(its)) && (alone || !run || asOne(figuresOf(run.report)))
  if (one) return [pair(none ? 'cep' : tightest(its, 'cep').key), []]
  return [[...pair('cep', ' · Cep'), ...pair('cepNr', ' · Cep,nr')], []]
}
/** The figure that the file prints. Some print Cep,nr alone. */
const printedOf = (fig: Figure, file: RseeFileResults) => file[fig] ?? (fig === 'cep' ? file.cepNr : undefined)
/** Our Cep beside one without hot water would look like a difference between the calculations: the words say both, and no bar does. */
function apartFrom(file: RseeFileResults) {
  const run = ours(shown()),
    own = run && figuresOfRun(run).values.cep,
    value = own === undefined ? undefined : n(own, digits.cep)
  return h(
    'div.beside',
    bars(barsOf('cep', file, true)[0]),
    h(
      'p.besideKeys',
      L(
        'L’étude ne compte pas l’eau chaude, alors que le fichier décrit des robinets. ',
        'The study does not count hot water, although the file describes taps. '
      ),
      value === undefined
        ? L('Notre calcul la compte.', 'Our calculation counts it.')
        : L(
            `Notre Cep, ${value}, la compte : les deux ne se comparent pas.`,
            `Our Cep, ${value}, counts it: the two are not comparable.`
          ),
      button(L('Pourquoi deux chiffres ?', 'Why two figures?'), toWhy, 'link', 'why-two')
    )
  )
}
function twoOf(fig: Figure, { study, file }: { study: OpenedStudy; file: RseeFileResults }) {
  if (fig === 'cep' && file.withoutHotWater && printedOf(fig, file) !== undefined) return apartFrom(file)
  const [list, tones] = fig === 'dh' && study.parts ? [barsOfParts(study, false), []] : barsOf(fig, file)
  return h(
    'div.beside',
    bars(list, tones),
    h(
      'p.besideKeys',
      tones.map(([tone, name]) => h('span', h('i', { style: { background: palette[tone] } }), name)),
      printedOf(fig, file) === undefined
        ? null
        : button(L('Pourquoi deux chiffres ?', 'Why two figures?'), toWhy, 'link', 'why-two')
    )
  )
}

const titleHere = (fig: Figure, { study, file }: { study: OpenedStudy; file: RseeFileResults }) =>
  fig === 'dh' && study.parts ? titleOfParts(printedParts(study), namesIn(study)) : titleOf(fig, file)
/** Whether the picture of Cep is of one year alone. The groups of a building without homes are described as one too. */
const isOneYear = (study: OpenedStudy, drawn: boolean) =>
  drawn && (!study.parts || withoutHomes(study.last.declaration)) && !plantWords(study)
/** What the figures are of, where that is not one home. */
const whoseFigures = (study: OpenedStudy, fig: Figure, drawn: boolean) =>
  fig === 'dh' && study.parts
    ? [useOf(study.last.declaration) ? homesTogether(study, fig, false) : null, h('p.homes', partsWords(study))]
    : fig === 'cep'
      ? [
          homesTogether(study, fig, useOf(study.last.declaration) ? drawn : isOneYear(study, drawn)),
          ofCommonPlant(study)
        ]
      : homesTogether(study, fig, drawn)
const ofCommonPlant = (study: OpenedStudy) => {
  const words = plantWords(study)
  return words ? h('p.homes', words) : null
}
/** The part whose DH we cannot calculate, while that of another is there. */
function withoutPart(study: OpenedStudy) {
  const now = partShown(),
    none = numbersOf(study.parts).find(part => standingOf(partOfStudy(study, part), 'dh') !== 'ready')
  if (now === undefined || none === undefined) return null
  return h(
    'p.homes',
    L('Notre calcul ne donne pas le DH ', 'Our calculation gives no DH ') + namesIn(study)[none].of + '. ',
    now === none ? null : button(L('Voir pourquoi', 'See why'), () => go({ part: none }), 'link', 'why-no-part')
  )
}
/** How far figures like this one were from those of other studies of the same use, where any were compared. */
function amountsOf({ last }: OpenedStudy, fig: Figure) {
  const told = comparedOf(last.declaration, fig)
  return told && (told.far ?? told.few) + ' '
}
/** The bars stay the same elements while figures come, so that one that fills goes on. */
let besides: HTMLElement | undefined
/** What came for the bars of the study meanwhile: an estimate, or the first exact figures. */
export function renderBesides() {
  const now = studyOnScreen()
  if (now && besides?.isConnected) show(besides, twoOf(state.fig, now))
}
function keptBesides(now: { study: OpenedStudy; file: RseeFileResults }) {
  besides = document.createElement('div')
  besides.className = 'besides'
  show(besides, twoOf(state.fig, now))
  return besides
}
/** Over the picture of a figure: what the study says, and our calculation of it. */
export function studyLead() {
  const now = studyOnScreen(),
    { fig } = state
  return (
    now &&
    h(
      'section.studyLead',
      h(
        'div.studySays',
        h('h2', titleHere(fig, now)),
        h('p', meaningOf(fig, now.file, withoutHomes(now.study.last.declaration))),
        whoseFigures(now.study, fig, isOurs(fig)),
        fig === 'dh' ? withoutPart(now.study) : null
      ),
      keptBesides(now)
    )
  )
}
const toRead = (words: string, kind = 'link', key = 'report') => button(words, () => go({ sheet: 'study' }), kind, key)
/** Whose picture it is, beside its title, and what it rests on that nobody declared. */
export const whosePicture = () => {
  const { study } = studyOnScreen()!
  return h(
    'p.ours',
    L('Selon ', 'By '),
    h('b', L('notre calcul', 'our calculation')),
    state.fig === 'bbio' ? L(', même enveloppe', ', same envelope') : L(', à partir du fichier', ', from the file'),
    study.settings || supposes(study) ? [', ', toRead(settingsWords(study), 'link', 'supposed')] : null,
    averageInPicture(study, state.fig)
  )
}

// ---- A figure that we cannot calculate: the study alone, and precisely what is missing
/** Whether our year can have this figure. */
export const isOurs = (fig: Figure) => {
  const now = studyOnScreen()
  return !now || standingOf(now.study, fig) === 'ready'
}
/** Whether the picture has nothing to show: the other part has its DH, and the chosen one has not. */
export const lacksPart = () => {
  const now = studyOnScreen()
  return Boolean(now) && partShown() !== undefined && standingOf(inView(now!.study), 'dh') !== 'ready'
}
/** In the place of its picture: why. */
export const partPicture = () =>
  h(
    'section.studyOnly.ofPart',
    missing(inView(studyOnScreen()!.study), 'dh', namesIn(studyOnScreen()!.study)[partShown()!])
  )
/** The settings that our figure rests on: of shutters, or of Venetian blinds alone. */
function settingsWords(study: OpenedStudy) {
  // Without an answer only the limits of Venetian blinds are supposed.
  const warmth = questionsOf(study).warmth && Boolean(study.settings)
  if (supposes(study))
    return warmth
      ? L('réglages des volets supposés', 'shutter settings assumed')
      : L('réglages des stores supposés', 'blind settings assumed')
  return warmth
    ? L('réglages des volets donnés ici', 'shutter settings given here')
    : L('réglages des stores donnés ici', 'blind settings given here')
}
/** What stands in the way of our own figure, and the way to answer where the visitor can. */
function missing(study: OpenedStudy, fig: Exclude<Figure, 'bbio'>, part?: PartNames) {
  const name = names()[fig].short,
    reasons = reasonsFor(study, fig),
    { pending, permit } = questionsOf(study),
    questions = [
      pending ? L('les réglages des volets automatiques', 'the settings of the automatic shutters') : '',
      permit && fig === 'cep' && !study.permit ? L('la date du permis', 'the date of the permit') : ''
    ].filter(Boolean)
  return [
    h(
      'h3',
      part === undefined
        ? L(`Notre calcul ne donne pas de ${name}`, `Our calculation gives no ${name}`)
        : L('Notre calcul ne donne pas le DH ', 'Our calculation gives no DH ') + part.of
    ),
    h(
      'ul.reasons',
      reasons.map(({ long }) => h('li', long)),
      questions.length
        ? h(
            'li',
            L(
              `Le fichier ne contient pas ${listed(questions)}. Vous pouvez donner ce qui manque, ou garder ce que nous supposons.`,
              `The file does not hold ${listed(questions)}. You can give what is missing, or keep what we assume.`
            )
          )
        : null
    ),
    questions.length && !reasons.length
      ? toRead(L('Donner ces valeurs…', 'Give these values…'), 'primary', 'to-answer')
      : toRead(readTitle(), 'second', 'to-report')
  ]
}
/** In the place of a picture that cannot be drawn. */
export function studyPicture(fig: Exclude<Figure, 'bbio'>) {
  const { study, file } = studyOnScreen()!,
    { values } = printed(file),
    printedHere = values[fig] !== undefined || (fig === 'cep' && values.cepNr !== undefined)
  return h(
    'section.studyOnly',
    h('h2', titleHere(fig, { study, file })),
    h('p', meaningOf(fig, file, withoutHomes(study.last.declaration))),
    whoseFigures(study, fig, false),
    printedHere
      ? bars(fig === 'dh' && study.parts ? barsOfParts(study, true) : barsOf(fig, file, true)[0])
      : h(
          'p',
          withoutHomes(study.last.declaration) && study.last.report.fileResults?.[fig] === 0
            ? L(
                'Le fichier écrit 0, sans plafond. Nous ne le montrons pas comme un résultat.',
                'The file has 0, without a ceiling. We do not show that as a result.'
              )
            : L(
                'Nous ne l’avons pas trouvé là où ces fichiers l’écrivent d’habitude. Le bureau d’études peut vous le donner.',
                'We did not find it where these files usually write it. The engineering office can give it to you.'
              )
        ),
    missing(study, fig)
  )
}

// ---- Beside the picture: what the house is made of, and why two figures
let exampleSurfaces: Unfolded | undefined
/** The surfaces of the example house, to have something to compare a U-value with. */
function ofExample() {
  const house = declare(example)
  return (exampleSurfaces ??= unfold(bioclimaticDeclaration(prepare(house, teachingClimate(siteOf(house)))))!)
}
const together = (surfaces: Surface[]): Surface => {
  const area = surfaces.reduce((acc, item) => acc + item.area, 0)
  return { area, u: area ? surfaces.reduce((acc, item) => acc + item.area * item.u, 0) / area : 0 }
}
const windowsOf = ({ sides, skylight }: Unfolded) => together([...sides.map(({ glass }) => glass), skylight])

function madeOf({ last }: OpenedStudy) {
  const { building } = last.declaration,
    net = unfold(last.declaration),
    leaks = [...new Set(building.zones.map(zone => fixed(zone.effectiveQ4PaSurf, 2)))]
  if (!net) return null
  // The example is a home: a building without homes is not set beside it.
  const its = withoutHomes(last.declaration) ? undefined : ofExample(),
    home = wholeOf(last.declaration),
    walls = (item: Unfolded) => together(item.sides.map(({ wall }) => wall)),
    glass = windowsOf(net),
    towards = net.sides
      .filter(side => side.glass.area > 0)
      .map(side => directionOf(side.bearing, true) + '\u00a0' + n(side.glass.area, 1))
  if (net.skylight.area > 0) towards.push(L('toit ', 'roof ') + n(net.skylight.area, 1))
  // The heat budget counts them with the walls, and so does the picture.
  const behind =
    net.behind.area > 0
      ? L(
          `dont ${n(net.behind.area, 1)} m² de portes ou fenêtres vers un local non chauffé`,
          `including ${n(net.behind.area, 1)} m² of doors or windows to an unheated space`
        )
      : undefined
  const beside = (value: number) => (its ? h('td.its', fixed(value, 2)) : null)
  const row = (name: string, mine: Surface, that = mine, note?: string) =>
    mine.area > 0
      ? h(
          'tr',
          h('th', { scope: 'row' }, name, note ? h('small', note) : null),
          h('td', n(mine.area, 0) + '\u00a0m²'),
          h('td', h('b', fixed(mine.u, 2))),
          beside(that.u)
        )
      : null
  return [
    h('h3', L(`De quoi ${home.the} est fait${home.e}`, `What ${home.the} is made of`)),
    h(
      'figure.net',
      drawUnfolded(net, {
        size: [300, 190],
        paint: id => (id.startsWith('window') ? palette.opening : palette.raised),
        label: L(`Les surfaces ${home.of}, dépliées`, `The surfaces ${home.of}, unfolded`)
      }),
      h(
        'figcaption',
        L(
          `${upper(home.the)} déplié${home.e} : murs, fenêtres, toit et sol à la même échelle. Le fichier ne contient pas de plan.`,
          `${upper(home.the)} unfolded: walls, windows, roof and floor on one scale. The file holds no plan.`
        )
      )
    ),
    h(
      'table.made',
      h('thead', h('tr', h('th'), h('th', 'm²'), h('th', 'U'), its ? h('th', L('exemple', 'example')) : null)),
      h(
        'tbody',
        row(L('Murs', 'Walls'), walls(net), its && walls(its), behind),
        row(L('Toit ou plafond', 'Roof or ceiling'), net.roof, its?.roof),
        row(L('Sol', 'Floor'), net.floor, its?.floor),
        row(L('Fenêtres', 'Windows'), glass, its && windowsOf(its), towards.join(' · ')),
        h(
          'tr',
          h('th', { scope: 'row' }, L('Fuites d’air', 'Air leaks'), h('small', 'Q4Pa-surf, m³/(h·m²)')),
          h('td'),
          h('td', h('b', leaks.join(' · '))),
          beside(example.q4)
        )
      )
    ),
    h(
      'p.note',
      L(
        'U, en W/(m²·K) : la chaleur qui passe. Plus il est petit, mieux la paroi isole.',
        'U, in W/(m²·K): the heat that gets through. The smaller it is, the better the insulation.'
      ) + (its ? L(' À droite, la maison d’exemple.', ' On the right, the example house.') : '')
    )
  ]
}

function whyTwo(study: OpenedStudy, file: RseeFileResults) {
  const { fig } = state,
    { short } = names()[fig],
    count = otherwise(study).filter(({ figures }) => figures.includes(fig)).length
  if (!isOurs(fig)) return null
  if (printedOf(fig, file) === undefined)
    return [
      h('h3#why-two', L(`D’où vient ce ${short} ?`, `Where does this ${short} come from?`)),
      h(
        'p',
        L(
          `De notre calcul. Ce fichier décrit ${wholeOf(study.last.declaration).the}, mais ne donne pas le ${short} que l’étude a trouvé. `,
          `From our calculation. This file describes ${wholeOf(study.last.declaration).the} but does not give the ${short} that the study found. `
        ),
        toRead(readTitle())
      )
    ]
  return [
    h(
      'h3#why-two',
      partShown() === undefined
        ? L(`Pourquoi deux ${short} ?`, `Why two ${short} figures?`)
        : L('Pourquoi deux chiffres pour chaque partie ?', 'Why two figures for each part?')
    ),
    h(
      'ul.reasons',
      fig === 'cep' && file.withoutHotWater
        ? h(
            'li',
            h('b', L('L’eau chaude. ', 'Hot water. ')),
            L(
              'L’étude ne la compte pas, notre calcul la compte. ',
              'The study leaves it out, our calculation counts it. '
            )
          )
        : null,
      h('li', h('b', L('La météo. ', 'The weather. ')), reasonOfWeather(study, fig), linkOfWeather(study, fig)),
      h(
        'li',
        h('b', L('La lecture du fichier. ', 'Reading the file. ')),
        count
          ? L(
              `${count > 1 ? count + ' éléments sont supposés ou calculés' : 'Un élément est supposé ou calculé'} autrement ici. `,
              `${count > 1 ? count + ' things are' : 'One thing is'} assumed or calculated differently here. `
            )
          : L(`Tout ce qui sert au ${short} a été lu. `, `Everything that ${short} needs was read. `),
        toRead(count ? L('Voir lesquels', 'See which') : L('Voir le détail', 'See the details'))
      ),
      study.example
        ? null
        : h(
            'li',
            h('b', L('Le calcul. ', 'The calculation. ')),
            L(
              'Le nôtre est indépendant et non officiel, avec des écarts connus. ',
              'Ours is independent and unofficial, with known differences. '
            ),
            useOf(study.last.declaration) ? null : amountsOf(study, fig),
            button(L('Origine et limites', 'Origin and limits'), () => go({ sheet: 'origin' }))
          )
    ),
    h(
      'p',
      L(
        'Notre chiffre ne vérifie pas l’étude, et un écart ne dit pas lequel des deux a raison.',
        'Our figure does not check the study, and a difference does not say which of the two is right.'
      )
    ),
    fig === 'bbio' ? fold('by-need', L('Besoin par besoin', 'Need by need'), () => comparison(study)) : null
  ]
}
/** Another building takes the answers that were given, and has the step before it only where that has something new. */
function toBuilding(position: number) {
  takeBuilding(position)
  if (hasNews(onScreen().study!)) go({ sheet: 'study' })
}
/** The house of the study in the place of the settings. */
export function studySide(context: Child, more: Child) {
  const now = studyOnScreen()
  if (!now) return null
  const { study, file } = now
  return [
    h('p', readFrom(onScreen().name, study)),
    buildingChoice(study, toBuilding),
    madeOf(study),
    whyTwo(study, file),
    context,
    h('h3', L('Ce que cette page ne dit pas', 'What this page does not say')),
    h(
      'ul.reasons',
      (['dh', 'cep'] as const)
        .filter(fig => !isOurs(fig))
        .map(fig =>
          h(
            'li',
            L(`Un ${names()[fig].short} de notre calcul. `, `A ${names()[fig].short} of our own. `),
            fig === state.fig
              ? null
              : button(L('Voir pourquoi', 'See why'), () => go({ fig, sheet: '' }), 'link', 'why-no-' + fig)
          )
        ),
      h(
        'li',
        L(
          'Le carbone de la construction : cette partie n’est pas lue.',
          'The carbon of the construction: that part is not read.'
        )
      )
    ),
    h(
      'div.nextSteps',
      // With a file of the visitor, the way to another year stands beside its name.
      ownWeather()
        ? null
        : button(
            L('J’ai l’année météo réglementaire…', 'I have the regulatory weather year…'),
            () => go({ sheet: 'weather' }),
            'second'
          ),
      button(readTitle(), () => go({ sheet: 'study' }), 'second')
    ),
    more
  ]
}
