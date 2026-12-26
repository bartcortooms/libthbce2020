// A study on screen: what its file says of the three figures, our calculation of the same envelope beside it, what the
// house is made of, and what this page cannot say of it. The two sources are named wherever a figure of theirs stands.
import { example } from './example-house.ts'
import { bioclimaticDeclaration, siteOf, teachingClimate } from '../../dist/index.js'
import { h } from './live.ts'
import { fold } from './controls.ts'
import { L, fixed, n } from './i18n.ts'
import { palette } from './color.ts'
import { prepare } from './compile.ts'
import { allowanceFrom, computed } from './figures.ts'
import { figuresFor } from './results.ts'
import { declare } from './model.ts'
import {
  buildingChoice,
  homesTogether,
  comparison,
  isStudy,
  ofStudy,
  ownWeather,
  readFrom,
  readTitle,
  reasonOfWeather,
  takeBuilding
} from './rsee.ts'
import { isNarrow, phone, toHeadline } from './screen.ts'
import { onScreen, show } from './house-list.ts'
import { go, shown, state } from './store.ts'
import { headlineOf, meaningOf, pointsOf, printed, titleOf } from './study-figures.ts'
import { directionOf, drawUnfolded, unfold } from './unfolded.ts'
import type { RseeFileResults } from '../../dist/index.js'
import type { Colour } from './color.ts'
import type { Child } from './dom.ts'
import type { Figure, OpenedStudy, Run } from './types.ts'
import type { Surface, Unfolded } from './unfolded.ts'

/** The study on screen with what its file says, or nothing when another house is there. */
export function studyOnScreen(): { study: OpenedStudy; file: RseeFileResults } | undefined {
  const file = ofStudy(state.inputs),
    { study } = onScreen()
  return file && study && { study, file }
}
export const studyTitle = () => {
  const now = studyOnScreen()
  return now && headlineOf(now.file)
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
  name: string
  value: number | undefined
  /** Said in the place of a value that is not there. */
  none?: string
  parts?: number[] | undefined
  limit?: number | undefined
  digits: number
}
/** Figures of one kind on one scale. A ceiling only stands on the bar it was printed with. */
function bars(list: Bar[], tones: [Colour, string][] = []) {
  const top = 1.06 * Math.max(1e-9, ...list.flatMap(({ value = 0, limit = 0 }) => [value, limit])),
    at = (value: number) => (100 * value) / top + '%'
  return h(
    'div.twoBars',
    list.map(({ name, value, none, parts, limit, digits }) => {
      const sum = parts?.reduce((acc, part) => acc + part, 0) ?? 0
      return h(
        'div.twoBar',
        h('span', name),
        h(
          'div.twoTrack',
          { 'aria-hidden': 'true' },
          value === undefined
            ? null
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
        h('b', value === undefined ? (none ?? '–') : fixed(value, digits)),
        h('small', limit === undefined ? '' : L(`plafond ${n(limit, digits)}`, `ceiling ${n(limit, digits)}`))
      )
    })
  )
}
const ourBbio = (run: Run | undefined) =>
  run && isStudy(run.inputs) && computed(run.report.bbio) ? run.report.bbio : undefined
/** On a phone the explanation is in the sheet of the house. Beside the picture it is already there. */
function toWhy() {
  if (phone()) go({ sheet: 'house', panel: '' })
  setTimeout(() => document.getElementById('why-two')?.scrollIntoView({ block: 'start', behavior: 'instant' }), 60)
}
function twoOfBbio(file: RseeFileResults) {
  const ours = ourBbio(shown()),
    weights = ours?.detail.weightedComponents,
    points = pointsOf(file),
    late = state.error ? '–' : '…'
  return h(
    'div.beside',
    bars(
      [
        ...(file.bbio === undefined
          ? []
          : [{ name: L('L’étude', 'The study'), value: file.bbio, parts: points, limit: file.bbioMax, digits: 1 }]),
        {
          name: L('Notre calcul', 'Our calculation'),
          value: ours?.value,
          none: late,
          parts: weights && [weights.heating, weights.cooling, weights.lighting],
          digits: 1
        }
      ],
      needs()
    ),
    h(
      'p.besideKeys',
      needs().map(([tone, name]) => h('span', h('i', { style: { background: palette[tone] } }), name)),
      file.bbio === undefined
        ? null
        : button(L('Pourquoi deux chiffres ?', 'Why two figures?'), toWhy, 'link', 'why-two')
    )
  )
}

/** Over the picture of Bbio: what the study says, and our calculation of it. */
export function studyLead() {
  const now = studyOnScreen()
  return (
    now &&
    h(
      'section.studyLead',
      h(
        'div.studySays',
        h('h2', titleOf('bbio', now.file)),
        h('p', meaningOf('bbio', now.file)),
        homesTogether(now.study)
      ),
      twoOfBbio(now.file)
    )
  )
}
/** Whose picture it is, beside its title. */
export const whosePicture = () =>
  h(
    'p.ours',
    L('Selon ', 'By '),
    h('b', L('notre calcul', 'our calculation')),
    L(', même enveloppe', ', same envelope')
  )

// ---- DH and Cep: the study alone, because its equipment is not read
/** DH on its scale. The first threshold of the method is the same for every house. */
function heatScale({ dh, dhMax }: RseeFileResults) {
  const its = figuresFor(example, {})?.values.dh,
    top = 1.12 * Math.max(dh!, dhMax ?? 0, its ?? 0, 2 * allowanceFrom),
    at = (value: number) => (100 * value) / top + '%',
    end = dhMax ?? top,
    // A name near the right edge stands before its mark.
    side = (value: number) => (value > (isNarrow() ? 0.6 : 0.72) * top ? 'before' : '')
  return h(
    'div.heatScale',
    {
      role: 'img',
      'aria-label':
        L(`L’étude : ${n(dh, 0)} °C·h`, `The study: ${n(dh, 0)} °C·h`) +
        (dhMax === undefined ? '' : L(`, plafond ${n(dhMax, 0)}`, `, ceiling ${n(dhMax, 0)}`)) +
        (its === undefined ? '' : L(`, la maison d’exemple ${n(its, 0)}`, `, the example house ${n(its, 0)}`))
    },
    h('span.mine', { class: side(dh!), style: { left: at(dh!) } }, h('b', L('L’étude ', 'The study ') + n(dh, 0))),
    h(
      'div.heatZones',
      h('i.calm', { style: { width: at(Math.min(allowanceFrom, end)) } }),
      h('i.warm', { style: { width: at(Math.max(0, end - allowanceFrom)) } })
    ),
    h(
      'span.threshold',
      { style: { left: at(allowanceFrom) } },
      L(`premier seuil ${allowanceFrom}`, `first threshold ${allowanceFrom}`)
    ),
    dhMax === undefined
      ? null
      : h(
          'span.threshold.top',
          { class: side(dhMax), style: { left: at(dhMax) } },
          L(`plafond ${n(dhMax, 0)}`, `ceiling ${n(dhMax, 0)}`)
        ),
    its === undefined
      ? null
      : h(
          'span.example',
          { class: side(its), style: { left: at(its) } },
          isNarrow()
            ? L(`l’exemple, à Tours : ${n(its, 0)}`, `the example, in Tours: ${n(its, 0)}`)
            : L(`la maison d’exemple, à Tours : ${n(its, 0)}`, `the example house, in Tours: ${n(its, 0)}`)
        )
  )
}
/** The same total in several ways: every block has the same area, a length times a height. None is said to be the study's. */
function sameTotal(title: string, tone: Colour, step: number, rows: Row[], note: string) {
  const longest = Math.max(...rows.map(({ long }) => long))
  return h(
    'figure.sameTotal',
    h('figcaption', h('h3', title), h('p', note)),
    rows.map(({ name, long, high, words }) =>
      h(
        'div.sameRow',
        h('b', name),
        h(
          'div.sameBlock',
          h('i', {
            'aria-hidden': 'true',
            style: { width: (64 * long) / longest + '%', height: step * high + 'px', background: palette[tone] }
          }),
          h('span', words)
        )
      )
    )
  )
}
interface Row {
  name: string
  long: number
  high: number
  words: string
}
/** A DH as three summers of the same total. Too small, it holds no hours to compare. */
function threeSummers({ dh }: RseeFileResults) {
  if (!(dh! >= 24)) return null
  return sameTotal(
    L(`Trois étés qui font ${n(dh, 0)} °C·h`, `Three summers that make ${n(dh, 0)} °C·h`),
    'excess-pale',
    18,
    [1, 2, 4].map(degrees => ({
      name: L(`${degrees} °C de trop`, `${degrees} °C too many`),
      long: dh! / degrees,
      high: degrees,
      words:
        L(`pendant ${n(dh! / degrees, 0)} heures`, `for ${n(dh! / degrees, 0)} hours`) +
        // Whole days are only said where there are some.
        (dh! / degrees >= 36
          ? L(`, soit ${n(dh! / degrees / 24, 0)} jours et nuits`, `, or ${n(dh! / degrees / 24, 0)} days and nights`)
          : '')
    })),
    L(
      'La même surface à chaque fois. Le DH ne retient que le total : il ne dit pas si la maison a un peu chaud longtemps ou très chaud quelques jours.',
      'The same area each time. DH only keeps the total: it does not say whether the house is a little too hot for long or very hot for a few days.'
    )
  )
}
/** A Cep as what is bought, by the energy that is bought. The factors are those of the method. */
function twoEnergies({ cep, referenceSurfaceM2: area }: RseeFileResults) {
  if (!(cep! > 0)) return null
  const bought = (perM2: number) =>
    L(`${n(perM2, 0)} kWh achetés par m²`, `${n(perM2, 0)} kWh bought per m²`) +
    (area! > 0
      ? L(`, soit ${n(perM2 * area!, 0)} kWh par an`, `, or ${n(perM2 * area!, 0)} kWh a year`)
      : L(' et par an', ' and year'))
  return sameTotal(
    L(`Un même Cep de ${n(cep, 1)}, deux énergies`, `One Cep of ${n(cep, 1)}, two energies`),
    'edge',
    30,
    [
      { name: L('Tout électrique', 'All electric'), long: cep! / 2.3, high: 2.3, words: bought(cep! / 2.3) },
      { name: L('Tout au gaz', 'All gas'), long: cep!, high: 1, words: bought(cep!) }
    ],
    L(
      'La même surface à chaque fois : un kWh d’électricité compte pour 2,3, un kWh de gaz pour 1. Ce sont les kWh du calcul, pour des occupants types, et non ceux d’une facture.',
      'The same area each time: a kWh of electricity counts as 2.3, a kWh of gas as 1. These are the kWh of the calculation, for typical occupants, and not those of a bill.'
    )
  )
}
const pictures: Record<Exclude<Figure, 'bbio'>, (file: RseeFileResults) => Child> = {
  dh: file => (file.dh === undefined ? null : heatScale(file)),
  cep: ({ cep, cepMax, cepNr, cepNrMax }) =>
    bars(
      [
        { name: 'Cep', value: cep, limit: cepMax, digits: 1 },
        { name: 'Cep,nr', value: cepNr, limit: cepNrMax, digits: 1 }
      ].filter(({ value }) => value !== undefined)
    )
}
function cannot(fig: Exclude<Figure, 'bbio'>, missing: boolean) {
  if (missing)
    return L(
      'Nous ne l’avons pas trouvé là où ces fichiers l’écrivent d’habitude. Le bureau d’études peut vous le donner.',
      'We did not find it where these files usually write it. The engineering office can give it to you.'
    )
  return fig === 'dh'
    ? L(
        'Nous ne le calculons pas pour cette maison. Il dépend aussi de ses équipements, que l’Atelier ne lit pas dans le fichier. Pour voir comment un DH se forme, jour après jour, regardez celui de la maison d’exemple.',
        'We do not calculate it for this house. It also depends on its equipment, which the Atelier does not read from the file. To see how a DH builds up, day after day, look at that of the example house.'
      )
    : L(
        'Nous ne le calculons pas pour cette maison : l’Atelier ne lit pas ses équipements dans le fichier. Pour voir où va l’énergie, du compteur aux pièces, regardez la maison d’exemple.',
        'We do not calculate it for this house: the Atelier does not read its equipment from the file. To see where the energy goes, from the meter to the rooms, look at the example house.'
      )
}
/** In the place of the picture of DH or Cep. */
export function studyPicture(fig: Exclude<Figure, 'bbio'>) {
  const { study, file } = studyOnScreen()!,
    { values } = printed(file),
    missing = values[fig] === undefined && !(fig === 'cep' && values.cepNr !== undefined)
  return h(
    'section.studyOnly',
    h('h2', titleOf(fig, file)),
    h('p', meaningOf(fig, file)),
    homesTogether(study),
    pictures[fig](file),
    fig === 'dh' ? threeSummers(file) : twoEnergies(file),
    h('p.cannot', cannot(fig, missing)),
    button(
      fig === 'dh'
        ? L('Voir le DH de la maison d’exemple', 'See the DH of the example house')
        : L('Voir l’énergie de la maison d’exemple', 'See the energy of the example house'),
      () => {
        show(0)
        go({ fig, near: 0, period: 'year' })
        toHeadline()
      },
      'second',
      'to-example'
    )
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
    [zone] = building.zones
  if (!net) return null
  const home = ofExample(),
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
  const row = (name: string, mine: Surface, its: Surface, note?: string) =>
    mine.area > 0
      ? h(
          'tr',
          h('th', { scope: 'row' }, name, note ? h('small', note) : null),
          h('td', n(mine.area, 0) + '\u00a0m²'),
          h('td', h('b', fixed(mine.u, 2))),
          h('td', fixed(its.u, 2))
        )
      : null
  return [
    h('h3', L('De quoi elle est faite', 'What it is made of')),
    h(
      'figure.net',
      drawUnfolded(net, {
        size: [300, 190],
        paint: id => (id.startsWith('window') ? palette.opening : palette.raised),
        label: L('Les surfaces de la maison, dépliées', 'The surfaces of the house, unfolded')
      }),
      h(
        'figcaption',
        L(
          'La maison dépliée : murs, fenêtres, toit et sol à la même échelle. Le fichier ne contient pas de plan.',
          'The house unfolded: walls, windows, roof and floor on one scale. The file holds no plan.'
        )
      )
    ),
    h(
      'table.made',
      h('thead', h('tr', h('th'), h('th', 'm²'), h('th', 'U'), h('th', L('exemple', 'example')))),
      h(
        'tbody',
        row(L('Murs', 'Walls'), walls(net), walls(home), behind),
        row(L('Toit ou plafond', 'Roof or ceiling'), net.roof, home.roof),
        row(L('Sol', 'Floor'), net.floor, home.floor),
        row(L('Fenêtres', 'Windows'), glass, windowsOf(home), towards.join(' · ')),
        h(
          'tr',
          h('th', { scope: 'row' }, L('Fuites d’air', 'Air leaks'), h('small', 'Q4Pa-surf, m³/(h·m²)')),
          h('td'),
          h('td', h('b', fixed(zone.effectiveQ4PaSurf, 2))),
          h('td', fixed(example.q4, 2))
        )
      )
    ),
    h(
      'p.note',
      L(
        'U, en W/(m²·K) : la chaleur qui passe. Plus il est petit, mieux la paroi isole. À droite, la maison d’exemple.',
        'U, in W/(m²·K): the heat that gets through. The smaller it is, the better the insulation. On the right, the example house.'
      )
    )
  ]
}

function whyTwo(study: OpenedStudy, file: RseeFileResults) {
  const { report } = study.last,
    count = report.verdict.differences.length,
    toReport = (words: string) => button(words, () => go({ sheet: 'study' }), 'link', 'report')
  if (file.bbio === undefined)
    return [
      h('h3#why-two', L('D’où vient ce Bbio ?', 'Where does this Bbio come from?')),
      h(
        'p',
        L(
          'De notre calcul. Ce fichier décrit la maison, mais ne donne pas le Bbio que l’étude a trouvé. ',
          'From our calculation. This file describes the house but does not give the Bbio that the study found. '
        ),
        toReport(readTitle())
      )
    ]
  return [
    h('h3#why-two', L('Pourquoi deux Bbio ?', 'Why two Bbio figures?')),
    h(
      'ul.reasons',
      h('li', h('b', L('La météo. ', 'The weather. ')), reasonOfWeather(study)),
      h(
        'li',
        h('b', L('La lecture du fichier. ', 'Reading the file. ')),
        count
          ? L(
              `${count > 1 ? count + ' éléments sont calculés' : 'Un élément est calculé'} autrement ici. `,
              `${count > 1 ? count + ' things are' : 'One thing is'} calculated differently here. `
            )
          : L('Tout ce qui sert au Bbio a été lu. ', 'Everything that Bbio needs was read. '),
        toReport(count ? L('Voir lesquels', 'See which') : L('Voir le détail', 'See the details'))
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
    fold('by-need', L('Besoin par besoin', 'Need by need'), () => comparison(study))
  ]
}
/** The house of the study in the place of the settings. */
export function studySide(context: Child, more: Child) {
  const now = studyOnScreen()
  if (!now) return null
  const { study, file } = now
  return [
    h('p', readFrom(onScreen().name, study)),
    buildingChoice(study, position => takeBuilding(position)),
    madeOf(study),
    whyTwo(study, file),
    context,
    h('h3', L('Ce que cette page ne dit pas', 'What this page does not say')),
    h(
      'ul.reasons',
      h(
        'li',
        L(
          'Un DH et un Cep de notre calcul : l’Atelier ne lit pas les équipements du fichier.',
          'A DH and a Cep of our own: the Atelier does not read the equipment in the file.'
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
