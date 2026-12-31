// « Vos années météo »: one form for the visitor's own weather. Each file is checked in its place before anything is
// calculated. It serves the house on screen, and a saved house whose years have to be chosen again.
import { buildingWords } from './offices.ts'
import { download } from './dom.ts'
import { useLayoutEffect, useState } from 'preact/hooks'
import { h, named } from './live.ts'
import { fold } from './controls.ts'
import { L, n, upper } from './i18n.ts'
import { openHouses } from './house-list.ts'
import { state, go, replace, useFiles } from './store.ts'
import { isExpanded } from './compile.ts'
import { declare, siteOfDeclaration } from './model.ts'
import { cityOf, openYears } from './weather.ts'
import { isWorkbook, yearsOf } from './workbook.ts'
import { checkYear, modeOf } from './weather-file.ts'
import { isShell, type DesignInput } from '../../dist/index.js'
import type { Checked, Mode } from './weather-file.ts'
import { isDeclaration } from './house-kind.ts'
import type { Inputs, Site, WeatherFiles } from './types.ts'

type Slot = { file: File; result: Checked | undefined }
/** The files of one house. A house that starts from other weather has a second set. */
type Slots = Partial<Record<Mode, Slot>>
interface Pair {
  current: Inputs
  reference: Inputs | null
}
interface Answer {
  pair: Pair
  files: { current: WeatherFiles; reference: WeatherFiles }
}
/** A saved house that waits for its years. */
let task: (Pair & { name: string; done: (answer?: Answer) => void }) | undefined,
  /** Dropped on the page, for the sheet that is about to open. */
  arrived: File[] = []
/** The years used since the page was opened, for another house of the same zone. */
const used: Record<Mode, File[]> = { bc: [], d: [] }

/** Opens the sheet on files that were dropped or chosen elsewhere. */
export function offerYears(files: File[]) {
  arrived = files
  go({ sheet: 'weather', panel: '' })
}
/** Asks for the years of a saved house. Nothing comes back when the visitor closes the sheet. */
export const askWeather = (name: string, current: Inputs, reference: Inputs | null, files: File[]) =>
  new Promise<Answer | undefined>(done => {
    arrived = files
    task = { name, current, reference, done }
    go({ sheet: 'weather', panel: '' })
  })

/** A house with equipment needs both years. An envelope has no summer comfort. */
const equipped = (inputs: Inputs) => {
  const house = declare(inputs)
  return !(isExpanded(house) || isShell(house as DesignInput))
}
const zoneOf = (inputs: Inputs) => {
  const site = siteOfDeclaration(declare(inputs)) as Site
  return (site.climateZone ?? site.zone)!
}
const placeOf = (inputs: Inputs) => {
  const zone = zoneOf(inputs)
  return (isDeclaration(inputs) ? L('la ', '') : cityOf(zone) + ', ') + 'zone ' + zone
}
const open = (inputs: Inputs): Inputs => ({ ...inputs, climate: 'open' })
const yearName = { bc: 'Th-BC', d: 'Th-D' }
const uses = (mode: Mode) =>
  mode === 'bc' ? L('besoins et consommations', 'needs and consumption') : L('confort d’été', 'summer comfort')

const workbookPage = 'https://rt-re-batiment.developpement-durable.gouv.fr/documents-complementaires-a706.html'
/** The page's own year of a zone as it was built, never lowered, as an example of the format. The official years may not be passed on. */
async function giveModel(inputs: Inputs, mode: Mode) {
  const zone = zoneOf(inputs),
    years = await openYears(zone, 'now', 'text')
  download(
    `${L('modele', 'example')}-${zone}-Th-${mode === 'bc' ? 'BC' : 'D'}.csv`,
    years[mode === 'bc' ? 'thBC' : 'thD'].csv,
    'text/csv'
  )
}

/** What the visitor chose so far. `redraw` is called when an answer about a file comes in. */
function yearsForm(redraw: () => void) {
  const saved = task,
    // After a reload the house on screen has lost its years.
    lost = !saved && Boolean(state.notice),
    here = openHouses().find(house => house.id === state.house)!,
    shown = lost ? { inputs: state.inputs, start: state.start } : { inputs: here.inputs, start: undefined },
    pair: Pair = saved ?? { current: shown.inputs, reference: shown.start?.inputs ?? null },
    again = Boolean(saved) || lost,
    // The houses that these years are for.
    own = again
      ? [pair.current, pair.reference].filter(inputs => inputs?.climate === 'csv').map(inputs => inputs!)
      : [pair.current],
    both = again && own.length > 1,
    modes: Mode[] = own.some(equipped) ? ['bc', 'd'] : ['bc'],
    slots: Slots = {},
    start: Slots = {}
  let unsorted: File[] = [],
    /** Years of summer comfort, for an envelope that has none. */
    idle: File[] = [],
    apart = false,
    given = false,
    /** Why there is no example to download. */
    noModel = ''

  /** The workbook of the ministry holds every zone: the sheets of this house fill both places at once. */
  const unfold = async (set: Slots, asked: Mode, book: File) => {
    const slot: Slot = { file: book, result: undefined },
      house = set === start ? pair.reference! : (own[0] ?? pair.current)
    set[asked] = slot
    redraw()
    try {
      const years = await yearsOf(book, zoneOf(house), modes)
      if (set[asked] === slot) for (const mode of modes) place(set, mode, years[mode])
    } catch (error) {
      slot.result = { bad: (error as Error).message }
      redraw()
    }
  }
  const place = async (set: Slots, mode: Mode, file: File) => {
    if (isWorkbook(file.name)) return unfold(set, mode, file)
    const slot: Slot = { file, result: undefined }
    set[mode] = slot
    redraw()
    let text = ''
    try {
      text = await file.text()
    } catch {
      /* an empty text is refused with the others */
    }
    slot.result = await checkYear(text, mode, modes.length > 1)
    redraw()
  }
  const sort = (dropped: File[]) => {
    const book = dropped.find(file => isWorkbook(file.name)),
      files = dropped.filter(file => !isWorkbook(file.name))
    if (book) unfold(slots, 'bc', book)
    idle = modes.length > 1 ? [] : files.filter(file => modeOf(file.name) === 'd')
    const wanted = files.filter(file => !idle.includes(file)),
      modeFor = (file: File) => modeOf(file.name) ?? (modes.length > 1 ? undefined : 'bc')
    for (const file of wanted) {
      const mode = modeFor(file)
      // Two files for one place: the visitor says which.
      if (mode && wanted.filter(other => modeFor(other) === mode).length === 1) place(slots, mode, file)
      else unsorted.push(file)
    }
    redraw()
  }
  const ready = (set: Slots) => modes.every(mode => set[mode]?.result && !set[mode].result.bad)
  const filesOf = (set: Slots): WeatherFiles => Object.fromEntries(modes.map(mode => [mode, set[mode]!.file]))

  const leave = (answer?: Answer) => {
    if (given) return
    given = true
    if (!saved) return
    task = undefined
    // This sheet closes before the next file can ask its own question.
    setTimeout(() => saved.done(answer))
  }
  const finish = () => {
    const current = filesOf(slots),
      reference = apart ? filesOf(start) : current
    for (const set of apart ? [slots, start] : [slots])
      for (const mode of modes) {
        const { file } = set[mode]!
        used[mode] = [file, ...used[mode].filter(other => other !== file)]
      }
    settle(pair, { current, reference })
  }
  const settle = (pair: Pair, files: Answer['files']) => {
    leave({ pair, files })
    go({ sheet: '' })
    if (saved) return
    if (lost)
      replace(pair.current, pair.reference ?? undefined, {
        files: pair.current.climate === 'csv' ? files.current : {},
        fromFiles: pair.reference?.climate === 'csv' ? files.reference : {}
      })
    else useFiles(files.current)
  }

  const chooser = (set: Slots, mode: Mode) => {
    const slot = set[mode],
      result = slot?.result,
      id = 'year-' + mode + (set === start ? '-start' : ''),
      recent = used[mode].find(file => file !== slot?.file)
    return h(
      'div.slot',
      { class: result?.bad ? 'wrong' : '' },
      h('b', yearName[mode]),
      h('small', uses(mode)),
      slot
        ? [
            h('span.fileName', slot.file.name),
            h(
              'small',
              { class: result?.bad ? 'bad' : '', role: 'status' },
              !result
                ? L('Lecture…', 'Reading…')
                : (result.bad ??
                    L(
                      `8 760 heures · de ${n(result.min, 1)} à ${n(result.max, 1)} °C`,
                      `8,760 hours · ${n(result.min, 1)} to ${n(result.max, 1)} °C`
                    ))
            )
          ]
        : null,
      h('input', {
        id,
        type: 'file',
        class: 'unseen',
        'aria-label': yearName[mode] + ' · ' + uses(mode),
        onchange: event => {
          const [file] = event.target.files!
          if (file) place(set, mode, file)
        }
      }),
      h('label.link', { for: id }, slot ? L('Changer…', 'Change…') : L('Choisir…', 'Choose…')),
      slot && !result?.bad
        ? null
        : h(
            'button.link.quiet',
            {
              type: 'button',
              'aria-label': L('Télécharger un modèle, ', 'Download an example, ') + yearName[mode],
              onclick: async () => {
                noModel = ''
                await giveModel(set === start ? pair.reference! : own[0], mode).catch(error => {
                  noModel = (error as Error).message
                })
                redraw()
              }
            },
            L('Modèle à télécharger (.csv)', 'Example to download (.csv)')
          ),
      recent && !slot
        ? h(
            'button.link',
            { type: 'button', onclick: () => place(set, mode, recent) },
            named(L('Reprendre {}', 'Use {} again'), recent.name)
          )
        : null
    )
  }
  const places = (set: Slots) =>
    h(
      'div.slots',
      { class: modes.length > 1 ? '' : 'one' },
      modes.map(mode => chooser(set, mode))
    )
  const missing = () => {
    const sets = apart ? [slots, start] : [slots],
      mode = modes.find(mode => sets.some(set => !set[mode]))
    return mode && sets.some(set => modes.some(other => set[other]))
      ? L(`Il manque l’année ${yearName[mode]}.`, `The ${yearName[mode]} year is missing.`)
      : ''
  }
  const form = () => [
    unsorted.map(file =>
      h(
        'div.whichYear',
        { role: 'group', 'aria-label': file.name },
        h('p', named(L('{} : laquelle est-ce ?', '{}: which one is it?'), file.name)),
        modes.map(mode =>
          h(
            'button.second',
            {
              type: 'button',
              onclick: () => {
                unsorted = unsorted.filter(other => other !== file)
                place(slots, mode, file)
              }
            },
            yearName[mode],
            h('small', uses(mode))
          )
        )
      )
    ),
    idle.map(file =>
      h(
        'p.note',
        named(
          L(
            '{} n’est pas utilisé : une enveloppe seule n’a pas de confort d’été à calculer.',
            '{} is not used: an envelope alone has no summer comfort to calculate.'
          ),
          file.name
        )
      )
    ),
    both && apart ? h('h3', L('La maison avec ses changements', 'The house with its changes')) : null,
    places(slots),
    noModel ? h('p.bad', { role: 'status' }, noModel) : null,
    both
      ? fold(
          'start',
          L('La maison de départ utilisait d’autres fichiers', 'The starting house used other files'),
          () => places(start),
          {
            open: apart,
            turned(open) {
              apart = open
              redraw()
            }
          }
        )
      : null,
    h(
      'div.sheetActions',
      h(
        'button.primary',
        { type: 'button', 'data-key': 'use', disabled: !ready(slots) || (apart && !ready(start)), onclick: finish },
        modes.length > 1
          ? L('Calculer avec ces années', 'Calculate with these years')
          : L('Calculer avec cette année', 'Calculate with this year')
      ),
      slots.bc && slots.d
        ? h(
            'button.link',
            {
              type: 'button',
              onclick: () => {
                const { bc, d } = slots
                place(slots, 'bc', d!.file)
                place(slots, 'd', bc!.file)
              }
            },
            L('Échanger les deux', 'Swap the two')
          )
        : null,
      again
        ? h(
            'button.link',
            {
              type: 'button',
              onclick: () =>
                settle(
                  { current: open(pair.current), reference: pair.reference && open(pair.reference) },
                  { current: {}, reference: {} }
                )
            },
            L('Ouvrir avec la météo fournie', 'Open with the bundled weather')
          )
        : null,
      h('span', { role: 'status' }, missing())
    )
  ]

  if (!again)
    for (const mode of modes) {
      const file = here.inputs.climate === 'csv' ? here.files[mode] : undefined
      if (file) place(slots, mode, file)
    }
  sort(arrived)
  arrived = []
  return {
    body: (home = buildingWords(state.inputs)) => [
      saved
        ? h(
            'p',
            named(
              L(
                '{} a été calculé avec vos années météo, qui ne sont pas dans le fichier. Choisissez-les de nouveau.',
                '{} was calculated with your weather years, which are not in the file. Choose them again.'
              ),
              saved.name
            )
          )
        : lost
          ? h(
              'p',
              L(
                `${upper(home.this)} est calculé${home.e} avec vos années météo, que la page ne garde pas quand elle est rechargée. Choisissez-les de nouveau.`,
                `${upper(home.this)} is calculated with your weather years, which the page does not keep when it is reloaded. Choose them again.`
              )
            )
          : null,
      h(
        'p',
        named(
          L(
            'Pour {}. Les années officielles de la RE2020 sont dans un classeur Excel du ministère : choisissez-le tel quel. ',
            'For {}. The official RE2020 years are in an Excel workbook of the ministry: choose it as it is. '
          ),
          placeOf(own[0])
        ),
        h('a.link', { href: workbookPage, target: '_blank', rel: 'noopener' }, L('Où le trouver', 'Where to find it')),
        L(
          '. Une autre année s’ouvre en .csv, à la forme du modèle.',
          '. Any other year opens as .csv, in the form of the example.'
        )
      ),
      form(),
      h(
        'p.note',
        again
          ? ''
          : L(
              'Sans fichier, la page calcule déjà avec une météo ouverte pour chaque lieu. ',
              'Without a file the page already calculates with open weather for each place. '
            ),
        L(
          'Un .csv ne dit pas sa zone : à vous de la vérifier. ',
          'A .csv does not state its zone: that is for you to check. '
        ),
        again ? L('Avec une autre météo, les résultats changent. ', 'With other weather the results change. ') : '',
        L(
          `Les fichiers restent sur votre appareil et ne sont pas enregistrés avec ${home.the}.`,
          `The files stay on your device and are not saved with ${home.the}.`
        )
      )
    ],
    leave: () => leave(),
    /** Files dropped while the sheet is open go to their place as well. */
    update() {
      if (!arrived.length) return
      sort(arrived)
      arrived = []
    }
  }
}
export function weatherSheet() {
  const [, drawn] = useState({}),
    [years] = useState(() => yearsForm(() => drawn({})))
  useLayoutEffect(() => years.update())
  useLayoutEffect(() => years.leave, [])
  return years.body()
}
