// What opens over the page: the glossary, the origin and limits of the results, files, a declaration, an import report.
import { closest as counted } from './compared.ts'
import { heldWithoutHomes } from './offices.ts'
import { comparedOf } from './use-words.ts'
import { rules } from './rules.ts'
import { wholeOf } from './home-words.ts'
import { el } from './dom.ts'
import { described, h, made, part, show } from './live.ts'
import { cross } from './controls.ts'
import { L, n, longDate, language } from './i18n.ts'
import { state, go } from './store.ts'
import { stationOf, figuresOf } from './weather.ts'
import { loweredNote } from './lowered-weather.ts'
import { climateNames } from './climates.ts'
import { mains } from './figures.ts'
import { define, termKeys } from './glossary.ts'
import { entrySheet } from './houses.ts'
import { openSheet, whichSheet } from './open.ts'
import { saveSheet } from './save.ts'
import { jsonSheet, pasteSheet } from './declaration.ts'
import { weatherSheet } from './weather-sheet.ts'
import { readTitle } from './rsee.ts'
import { studySheet } from './study-step.ts'
import type { Child } from './dom.ts'
import type { Computed, Run, Sheet } from './types.ts'
import type { PreparedClimateSource } from '../../dist/index.js'

/** The credit of the bundled weather as its file holds it, in French, and the same in English. */
const creditOf = (words: string) =>
  L(
    words,
    words
      .replace('Données Météo-France', 'Data from Météo-France')
      .replace(/relevées le (\d+) septembre (\d+)/, 'retrieved on $1 September $2')
      .replace(' et PVGIS (c) Union européenne', ' and PVGIS (c) European Union')
      .replace(
        'Données modifiées. Estimation, pas un calcul réglementaire RE2020.',
        'Modified data. An estimate, not a regulatory RE2020 calculation.'
      )
  )

/** What a sheet holds: it is described again when the state changes while it is open, and can have a memory of its own. */
type Panel = () => Child
const glossary: Panel = () => [
  h(
    'dl.glossary',
    termKeys.map(term => {
      const entry = define(term, heldWithoutHomes(state.inputs))!
      return [h('dt#term-' + term, entry.title), h('dd', entry.body)]
    })
  )
]

/** The hours above the limit of the method are only counted for the years that have some. */
type Warmer = NonNullable<ReturnType<typeof figuresOf>> & { cappedHours?: { heatwave: { hot: number } } }
/** The edition of the Cep rules, by the dates of the permits it applies to. The library knows it by a name. */
const permits = (edition: string | undefined) => {
  const dates: Record<string, [string, string]> = {
    BEFORE_RETEX_2024: ['de janvier 2022 à décembre 2024', 'from January 2022 to December 2024'],
    RETEX_2024: ['de janvier 2025 à avril 2026', 'from January 2025 to April 2026'],
    GTM_2026: ['en mai ou juin 2026', 'in May or June 2026'],
    RIVATON_2026: ['à partir de juillet 2026', 'from July 2026']
  }
  const when = edition && dates[edition]
  return when ? L(` Règles du Cep pour un permis déposé ${when[0]}.`, ` Cep rules for a permit filed ${when[1]}.`) : ''
}
/** What the figures rest on, in a sentence. The list names the inputs of the library, so it stays with the exported results. */
function basis({ report: { assumptions }, house }: Run) {
  const of = (kind: string) => n(assumptions.filter(item => item.basis === kind).length, 0)
  return [
    L(
      `Pour ${wholeOf(house).this}, le calcul repose sur ${of('SOURCE_DECLARATION')} valeurs déclarées et ${of('CALLER_ASSUMPTION')} hypothèses, comme son état au début de l’année. Leur liste technique, en anglais, est dans les résultats de l’année : `,
      `For ${wholeOf(house).this} the calculation rests on ${of('SOURCE_DECLARATION')} declared values and ${of('CALLER_ASSUMPTION')} assumptions, such as its state at the start of the year. Their technical list is in the results of the year: `
    ),
    h('button.link', { type: 'button', onclick: () => go({ sheet: 'save' }) }, L('Enregistrer', 'Save')),
    '.'
  ]
}
/** Which of the two calculations the page makes. */
const whichRules = () =>
  rules() === 'closest'
    ? L(
        'Quelques règles s’écartent du texte, parce que les résultats officiels que nous avons comparés semblent les suivre. « Ce qui change », sous les chiffres, les nomme. Ce sont nos hypothèses.',
        'A few rules depart from the text, because the official results that we compared seem to follow them. “What changes”, under the figures, names them. They are our own hypotheses.'
      )
    : L(
        'Le calcul suit le texte publié, aussi là où les résultats officiels semblent s’en écarter.',
        'The calculation follows the published text, also where official results seem to depart from it.'
      )
/** The comparisons over it are of homes. */
function aboutThisUse() {
  const house = heldWithoutHomes(state.inputs)
  if (!house) return null
  const told = mains.flatMap(fig => comparedOf(house, fig) ?? [])
  return h(
    'p',
    [
      L('Ces comparaisons portent sur des logements.', 'Those comparisons are of homes.'),
      // Of offices in groups the same is said of two figures.
      ...new Set(told.flatMap(({ few, far }) => [few, far ?? []].flat()))
    ].join(' ')
  )
}
function origin() {
  const { run } = state,
    { report }: Partial<Run> = run ?? {},
    future = run?.inputs.future ?? 'now',
    local = run?.inputs.climate === 'csv',
    station = report && !local ? stationOf(report.climate.location.zone) : undefined
  const warmer =
    station && future !== 'now' ? (figuresOf(report!.climate.location.zone, future, run!.rules) as Warmer) : undefined
  return [
    h(
      'p',
      L(
        'Un outil d’étude indépendant, pour comprendre le calcul. Aucun résultat affiché ici n’atteste une conformité à la RE2020.',
        'An independent study tool, made to understand the calculation. No result shown here certifies RE2020 compliance.'
      )
    ),
    h(
      'p',
      L(
        `Des écarts connus subsistent avec les résultats officiels, en particulier pour le confort d’été. Nous avons comparé des études réelles avec notre calcul proche de l’officiel. Le Bbio est à 1 % près celui du fichier pour ${counted.bbio.within1} bâtiments sur ${counted.bbio.of}, et le Cep pour ${counted.cep.within1} sur ${counted.cep.of}. Le DH est à 3 % près pour ${counted.dh.within3} valeurs sur ${counted.dh.of}.`,
        `Known differences from official results remain, particularly for summer comfort. We compared real studies with our calculation close to official. Bbio is within 1 % of the file for ${counted.bbio.within1} of ${counted.bbio.of} buildings, and Cep for ${counted.cep.within1} of ${counted.cep.of}. DH is within 3 % for ${counted.dh.within3} of ${counted.dh.of} values.`
      )
    ),
    aboutThisUse(),
    !report
      ? null
      : [
          h('h3', L('La météo', 'The weather')),
          h(
            'p',
            local
              ? L(
                  'Vos fichiers. Leur origine et leur zone restent à vérifier par vous.',
                  'Your files. Their source and region are for you to check.'
                )
              : warmer
                ? L(
                    `${climateNames()[future]}. Fichiers « Données climatiques prospectives pour le bâtiment » de l’ADEME, Météo-France, le CSTB et la DHUP, station ${station!.station} : année type (moyenne ${n(warmer.meanC, 1)} °C, maximum ${n(warmer.maxC, 1)} °C) et année avec canicule (maximum ${n(warmer.heatwaveMaxC, 1)} °C). Un seul modèle climatique ; certaines canicules atteignent des températures peu vraisemblables. Colonnes converties, eau froide et position du soleil recalculées. Ce ne sont pas les fichiers réglementaires.`,
                    `${climateNames()[future]}. Files “Données climatiques prospectives pour le bâtiment” by ADEME, Météo-France, CSTB and DHUP, ${station!.station} station: typical year (mean ${n(warmer.meanC, 1)} °C, peak ${n(warmer.maxC, 1)} °C) and year with a heatwave (peak ${n(warmer.heatwaveMaxC, 1)} °C). A single climate model; some heatwaves reach temperatures that are hard to believe. Columns converted, cold water and sun position recomputed. These are not the regulatory files.`
                  )
                : L(
                    `Année type de la station ${station!.station}, mois retenus : ${station!.months.join(', ')}. Année de confort d’été : la même, avec ${station!.heatwaveHours} heures de la canicule relevée à partir du ${longDate(station!.heatwaveFrom)}. Ce ne sont pas les fichiers réglementaires.`,
                    `Typical year of the ${station!.station} station, months taken from: ${station!.months.join(', ')}. Summer-comfort year: the same, with ${station!.heatwaveHours} hours of the heatwave recorded from ${longDate(station!.heatwaveFrom)}. These are not the regulatory files.`
                  )
          ),
          loweredNote(run!, run!.rules),
          warmer?.cappedHours?.heatwave.hot
            ? h(
                'p',
                L(
                  `${warmer.cappedHours.heatwave.hot} heures de cette canicule dépassent 50 °C, limite de la méthode : elles sont calculées à 50 °C.`,
                  `${warmer.cappedHours.heatwave.hot} hours of this heatwave exceed 50 °C, the limit of the method: they are calculated at 50 °C.`
                )
              )
            : null,
          warmer
            ? h(
                'p.note',
                L(
                  'Données ADEME, Météo-France, CSTB, DHUP (Licence Ouverte 2.0), modifiées.',
                  'Data ADEME, Météo-France, CSTB, DHUP (Licence Ouverte 2.0), modified.'
                )
              )
            : station
              ? h('p.note', creditOf(station.attribution))
              : null,
          (
            [
              ['Th-BC', report.climate.sources.thBC],
              ['Th-D', report.climate.sources.thD]
            ] as [string, PreparedClimateSource][]
          ).map(([mode, source]) =>
            source
              ? h(
                  'p.note',
                  h('b', mode + ' · '),
                  source.id,
                  ' ',
                  source.csvSha256 ? h('code', 'SHA-256 ' + source.csvSha256) : null
                )
              : null
          ),
          h('h3', L('La méthode', 'The method')),
          h(
            'p',
            L(
              'Annexe III de l’arrêté du 4 août 2021, calculée par ',
              'Annexe III of the order of 4 August 2021, calculated by '
            ),
            'libthbce2020 ' + report.version + '.' + permits((report.cep as Computed<'cep'>)?.detail?.edition?.id)
          ),
          h('p', whichRules()),
          h('p', basis(run!))
        ]
  ]
}

const sheets: Partial<Record<Sheet, [title: () => string, panel: Panel]>> = {
  glossary: [() => L('Glossaire', 'Glossary'), glossary],
  origin: [() => L('Origine et limites', 'Origin and limits'), origin],
  own: [() => L('Votre maison', 'Your house'), entrySheet],
  open: [() => L('Ouvrir un fichier', 'Open a file'), openSheet],
  which: [() => L('Quel bâtiment ouvrir ?', 'Which building to open?'), whichSheet],
  paste: [() => L('Coller une déclaration', 'Paste a declaration'), pasteSheet],
  save: [() => L('Enregistrer', 'Save'), saveSheet],
  weather: [() => L('Vos années météo', 'Your weather years'), weatherSheet],
  json: [() => L('La déclaration, en texte', 'The declaration, as text'), jsonSheet],
  study: [readTitle, studySheet]
}
/** A sheet that cannot be made says why. */
const Body = ({ panel }: { panel: Panel }) => {
  try {
    return described(panel())
  } catch (error) {
    return h('p.bad', (error as Error).message)
  }
}
let current = ''
/** Shows the sheet that the state names. What the reader typed in it stays while the page is drawn again. */
export function renderSheet() {
  const dialog = el('sheet') as HTMLDialogElement,
    entry = sheets[state.sheet],
    key = entry ? state.sheet + language() : '',
    opens = key !== current
  current = key
  if (opens) closeTerm()
  if (!entry) {
    if (opens) show(dialog)
    if (dialog.open) dialog.close()
    return
  }
  const [title, panel] = entry
  show(
    dialog,
    h(
      'div.sheetHead',
      h('h2#sheet-title', { tabindex: -1 }, title()),
      cross(() => go({ sheet: '' }))
    ),
    part(Body, { key, panel })
  )
  if (!opens) return
  if (!dialog.open) dialog.showModal()
  el('sheet-title').focus({ preventScroll: true })
  dialog.scrollTop = 0
}
export function bindSheet() {
  const dialog = el('sheet') as HTMLDialogElement
  dialog.addEventListener('close', () => {
    if (sheets[state.sheet]) go({ sheet: '' })
    // The keyboard goes back to what opened the sheet. Where that is gone, as after a file, it goes to the headline.
    setTimeout(() => {
      if (!dialog.open && document.activeElement === document.body) el('headline')?.focus({ preventScroll: true })
    })
  })
  // A click beside the sheet closes it. The margin of the sheet is the dialog too, and a selection of its text can end
  // outside: neither is a click beside it.
  const beside = ({ target, clientX: x, clientY: y }: MouseEvent) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect()
    return target === dialog && (x < left || x > right || y < top || y > bottom)
  }
  let began = false
  dialog.addEventListener('pointerdown', event => (began = beside(event)))
  dialog.addEventListener('click', event => {
    if (began && beside(event)) dialog.close()
  })
}

// ---- A word of the method explains itself where it stands
let bubble: HTMLElement | undefined, opener: HTMLElement | undefined
export function closeTerm(back?: boolean) {
  if (!bubble) return
  bubble.remove()
  bubble = undefined
  if (back) opener?.focus()
}
function showTerm(button: HTMLElement) {
  const entry = define(button.dataset.term!, heldWithoutHomes(state.inputs)),
    again = bubble && opener === button
  closeTerm()
  if (!entry || again) return
  opener = button
  ;[bubble] = made(
    h(
      'div.bubble',
      { role: 'dialog', 'aria-label': entry.title, tabindex: -1 },
      cross(() => closeTerm(true)),
      h('b', entry.title),
      h('p', entry.body)
    )
  ) as [HTMLElement]
  // Inside a sheet the bubble belongs to the sheet: anything outside it is out of reach.
  const host = button.closest('dialog') ?? document.body,
    box = button.getBoundingClientRect(),
    base =
      host === document.body
        ? { left: -scrollX, top: -scrollY }
        : {
            left: host.getBoundingClientRect().left - host.scrollLeft,
            top: host.getBoundingClientRect().top - host.scrollTop
          }
  host.append(bubble)
  const { width, height } = bubble.getBoundingClientRect(),
    x = Math.max(8, Math.min(innerWidth - width - 8, box.left)),
    y = box.bottom + 6 + height > innerHeight && box.top > height + 10 ? box.top - height - 6 : box.bottom + 6
  bubble.style.left = x - base.left + 'px'
  bubble.style.top = y - base.top + 'px'
  bubble.focus({ preventScroll: true })
}
export function bindTerms() {
  document.addEventListener('click', event => {
    const term = (event.target as Element).closest?.<HTMLElement>('.term[data-term]')
    if (term) return showTerm(term)
    if (bubble && !bubble.contains(event.target as Node)) closeTerm()
  })
  document.addEventListener(
    'keydown',
    event => {
      if (event.key === 'Escape' && bubble) {
        event.preventDefault()
        event.stopPropagation()
        closeTerm(true)
      }
    },
    true
  )
}
