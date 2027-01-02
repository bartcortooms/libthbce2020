// « Ouvrir »: a file becomes one more open house. It is chosen in the sheet or dropped anywhere on the page. What it
// holds is recognised, and when it cannot be opened the sheet says why and what to do.
import { isOffices } from './house-kind.ts'
import { el } from './dom.ts'
import { useLayoutEffect } from 'preact/hooks'
import { h, show, named } from './live.ts'
import { L, setLanguage } from './i18n.ts'
import { adopt, onScreen, variantsOf } from './house-list.ts'
import { state, draw, go, emit } from './store.ts'
import { exampleFile } from './example-file.ts'
import { defaults } from './model.ts'
import { buildingName, contentOf, kindOf, openStudy, whyNot, withResults } from './rsee.ts'
import { isGbxml, readShape } from './gbxml-file.ts'
import { houseOfHome, houseOfShape } from './plan-import-brief.ts'
import { holdsHome, homeXmlOf } from './plan-import-zip.ts'
import { canBeHome, recognise, refuseBinary } from './recognise.ts'
import { toHeadline } from './screen.ts'
import { hasToTell } from './study-read.ts'
import { Refused } from './plan-house.ts'
import { readLink } from './studies.ts'
import { WrongSetting } from './wrong-setting.ts'
import { untouched } from './houses.ts'
import { askWeather, offerYears } from './weather-sheet.ts'
import { isWorkbook } from './workbook.ts'
import type { Child } from './dom.ts'
import type { Study } from './studies.ts'
import type { House, Origin, Part, View, WeatherFiles } from './types.ts'
import type { RseeBuilding, RseeFileResults } from '../../dist/index.js'

// ---- One file, or several at once
/** Each new choice of files makes the one before it void. */
let turn = 0,
  /** The name of the file being read, once it takes long enough to say so. */
  reading = '',
  /** Files are still to be read, or a question about one waits for its answer. */
  working = false,
  refused: { name: string; why: string }[] = [],
  /** Something else takes the place of « Reading… ». */
  quiet = () => {}

const viewOf = (study: Study): Partial<View> => ({
  fig: study.figure,
  near: study.near,
  hour: study.hour ?? undefined,
  period: study.period ?? 'year',
  layers: ['']
})
type Made = Omit<House, 'id'>
interface Entered {
  made: Made
  view: Partial<View>
}
/** A saved house. Its weather files come beside it: they are never in the file. */
const savedHouse = (
  name: string,
  origin: Origin,
  { current, reference, part, ...more }: Pick<Study, 'current' | 'reference' | 'variants' | 'variant' | 'part'>,
  files: { current?: WeatherFiles; reference?: WeatherFiles } = {}
) => ({
  name,
  origin,
  content: JSON.stringify([current, reference, ...(more.variants ? [more.variants] : [])]),
  inputs: current,
  part,
  files: files.current ?? {},
  start: reference ? { inputs: reference, files: files.reference ?? {} } : undefined,
  ...variantsOf(more)
})

/** A house drawn in another program. It becomes the visitor's described house, and opens on its plan. */
function drawnHouse({ brief, content, inputs }: ReturnType<typeof houseOfHome>): Entered {
  return {
    made: { origin: 'described', name: '', content, inputs, files: {}, brief },
    view: { drawing: true }
  }
}
/** A gbXML file as an open house, from its bytes: it can be in UTF-16. Nothing when the file is something else. */
async function shapeIn(file: File) {
  if (!isGbxml(new Uint8Array(await file.slice(0, 20_000).arrayBuffer()))) return
  return drawnHouse(houseOfShape(await readShape(new Uint8Array(await file.arrayBuffer()))))
}
/** The text of a Sweet Home 3D file, or nothing when the file is something else. */
async function homeIn(file: File, start: string) {
  if (!canBeHome(file.name, start)) return
  const bytes = new Uint8Array(await file.arrayBuffer())
  return /\.sh3d$/i.test(file.name) || holdsHome(bytes) ? homeXmlOf(bytes) : undefined
}

/** Text that was chosen, dropped or pasted, as an open house. Nothing when the visitor gives up on the way. */
async function take(
  name: string,
  text: string,
  years: File[] = [],
  example?: boolean
): Promise<Entered | 'weather' | undefined> {
  const found = recognise(name, text)
  if (found.kind === 'weather') return 'weather'
  if (found.kind === 'home') return drawnHouse(houseOfHome(text))
  if (found.kind === 'gbxml') return drawnHouse(houseOfShape(await readShape(text)))
  if (found.kind === 'rsee') {
    const study = await openStudy(text, buildings => askBuilding(name, buildings))
    if (!study) return
    study.example = example
    const made: Made = {
      name,
      origin: 'study',
      content: contentOf(study),
      study,
      inputs: { ...defaults, example: 'custom', json: study.json },
      files: {}
    }
    return { made, view: { fig: 'bbio', near: 0, period: 'year', layers: [''] } }
  }
  const saved =
      found.kind === 'saved' ? found.study : { current: found.inputs, reference: null, figure: undefined, near: 0 },
    origin = found.kind,
    view = found.kind === 'saved' ? viewOf(found.study) : { near: 0 as const }
  if (saved.current.climate !== 'csv' && saved.reference?.climate !== 'csv')
    return { made: savedHouse(name, origin, saved), view }
  quiet()
  const answer = await askWeather(name, saved.current, saved.reference, years.splice(0))
  const part: Part | undefined = found.kind === 'saved' ? found.study.part : undefined
  return answer && { made: savedHouse(name, origin, { ...answer.pair, part }, answer.files), view }
}

/** The first bytes as letters, one for one. */
const startOf = async (file: File) => String.fromCharCode(...new Uint8Array(await file.slice(0, 8).arrayBuffer()))
const painted = () => new Promise(done => setTimeout(done, 40))

export async function openFiles(files: File[]) {
  const mine = ++turn,
    years: File[] = []
  let last: Entered | undefined
  // What was said of the files before no longer stands.
  if (refused.length) draw()
  refused = []
  working = true
  // Weather years first: a saved house that comes with them finds them.
  const weather = (file: File) => Number(/\.(csv|xlsx)$/i.test(file.name))
  for (const file of files.toSorted((a, b) => weather(b) - weather(a))) {
    const say = () => {
      reading = file.name
      go({ sheet: 'open', panel: '' })
    }
    const slow = setTimeout(say, 300)
    try {
      // The only workbook that means something here holds weather years: their sheet reads it.
      if (isWorkbook(file.name)) {
        years.push(file)
        continue
      }
      const start = await startOf(file)
      // A long file holds the page while it is read: the page says so first.
      if (file.size > 3e6) {
        say()
        await painted()
      }
      const shape = await shapeIn(file)
      if (mine !== turn) return
      if (shape) {
        last = shape
        continue
      }
      const drawn = await homeIn(file, start)
      if (drawn === undefined) refuseBinary(file.name, start)
      const text = drawn ?? (await file.text())
      if (mine !== turn) return
      quiet = () => {
        clearTimeout(slow)
        reading = ''
      }
      const made = await take(file.name, text, years)
      if (mine !== turn) return
      if (made === 'weather') years.push(file)
      else if (made) last = made
    } catch (error) {
      if (mine !== turn) return
      refused.push({ name: file.name, why: (error as Error).message })
    } finally {
      clearTimeout(slow)
    }
  }
  reading = ''
  working = false
  if (last) enter(last)
  if (years.length) return offerYears(years)
  if (!refused.length) return
  go({ sheet: 'open', panel: '' })
  setTimeout(() => document.getElementById('open-file')?.focus())
}
function enter({ made, view }: Entered) {
  // The editor of a plan belongs to the house: it opens once that house is on screen.
  const { drawing, ...rest } = view
  go({ ...rest, panel: '', sheet: '' })
  adopt(made)
  if (!drawing) {
    toHeadline()
    // What was read comes before the figures, where there is something to say of it.
    if (made.study && hasToTell(made.study)) go({ sheet: 'study' })
    return
  }
  go({ describing: true, drawing })
  scrollTo(0, 0)
  // A sheet that was open gives the keyboard back to where it was, after this.
  setTimeout(() => document.querySelector<HTMLElement>('.planEditor h2')?.focus({ preventScroll: true }))
}

// ---- The question of a file with several buildings
let choice: { name: string; buildings: readonly RseeBuilding[]; done: (position?: number) => void } | undefined
function askBuilding(name: string, buildings: readonly RseeBuilding[]) {
  quiet()
  return new Promise<number | undefined>(done => {
    choice = { name, buildings, done }
    go({ sheet: 'which', panel: '' })
  })
}
/** Answers the question, once. */
function give(position?: number) {
  const asked = choice
  choice = undefined
  // This sheet closes before the next file can ask its own question.
  if (asked) setTimeout(() => asked.done(position))
}
export function whichSheet(): Child {
  // Closed without an answer, it gives none.
  useLayoutEffect(() => () => give(), [])
  if (!choice) return null
  const { name, buildings } = choice
  return [
    h(
      'p',
      named(
        L(
          `{} décrit ${buildings.length} bâtiments. Les autres resteront à portée, à côté de l’image.`,
          `{} describes ${buildings.length} buildings. The others stay within reach, beside the picture.`
        ),
        name
      )
    ),
    h(
      'ul.choices',
      [...buildings]
        .sort((a, b) => Number(b.importable) - Number(a.importable))
        .map(item =>
          h(
            'li',
            h(
              'button',
              {
                type: 'button',
                disabled: !item.importable,
                onclick: () => {
                  give(item.position)
                  go({ sheet: '' })
                }
              },
              h('b', buildingName(item)),
              h(
                'small',
                item.importable ? kindOf(item) : L('ne s’ouvre pas ici : ', 'cannot be opened here: ') + whyNot(item)
              )
            )
          )
        )
    )
  ]
}

// ---- The sheet
/** Closing the sheet gives up the file being read. */
function giveUp() {
  if (reading) {
    turn++
    working = false
  }
  reading = ''
  if (!working) refused = []
}
const progress = () =>
  reading
    ? h('p.status', { role: 'status' }, named(L('Lecture de {}…', 'Reading {}…'), reading), h('progress'))
    : refused.length
      ? h(
          'div.failed',
          { role: 'alert' },
          refused.map(({ name, why }) =>
            h('p', h('b', named(L('{} n’a pas été ouvert.', '{} was not opened.'), name)), ' ', why)
          )
        )
      : null
export function openSheet(): Child {
  useLayoutEffect(() => giveUp, [])
  return [
    h(
      'p',
      L('Ouvrez le ', 'Open the '),
      h('b', L('fichier RSEE', 'RSEE file')),
      L(
        ' de votre étude RE2020 (.xml) : ses trois chiffres, de quoi le bâtiment est fait et par où passe sa chaleur. Une maison, un immeuble de logements, des bureaux, une école ou un bâtiment d’enseignement supérieur.',
        ' of your RE2020 study (.xml): its three figures, what the building is made of and where its heat goes. A house, a block of flats, offices, a school or a building for higher education.'
      )
    ),
    h(
      'div.drop',
      h(
        'p',
        h(
          'label.primary',
          { for: 'open-file', class: reading ? 'off' : '' },
          refused.length
            ? L('Choisir un autre fichier…', 'Choose another file…')
            : L('Choisir un fichier…', 'Choose a file…')
        ),
        h('span.mouse', L('ou déposez-le n’importe où sur la page.', 'or drop it anywhere on the page.'))
      ),
      h('input#open-file', {
        type: 'file',
        class: 'unseen',
        multiple: true,
        disabled: Boolean(reading),
        onchange: ({ target }) => {
          const files = [...target.files!]
          // The same file can be chosen again.
          target.value = ''
          if (files.length) openFiles(files)
        }
      }),
      h(
        'p.private',
        L(
          'Il est lu ici, dans votre navigateur, et n’est envoyé nulle part.',
          'It is read here, in your browser, and is sent nowhere.'
        )
      ),
      h('div', progress())
    ),
    h(
      'p',
      h('b', L('Pas ce fichier ? ', 'Not that file? ')),
      L(
        'Demandez au bureau d’études ou au constructeur « le fichier RSEE de l’étude, en .xml ». Le PDF ne suffit pas. ',
        'Ask the engineering office or the builder for “the RSEE file of the study, in .xml”. The PDF is not enough. '
      ),
      h(
        'button.link',
        { type: 'button', 'data-key': 'example', onclick: openExample },
        L('Voir une étude d’exemple', 'See an example study')
      )
    ),
    h('h3', L('S’ouvrent aussi', 'These open too')),
    h(
      'ul.plainList',
      h('li', L('un plan de maison dessiné dans Sweet Home 3D (.sh3d)', 'a house plan drawn in Sweet Home 3D (.sh3d)')),
      h(
        'li',
        L(
          'une maison dessinée dans Revit ou un autre programme, exportée en gbXML (.xml)',
          'a house drawn in Revit or another program, exported as gbXML (.xml)'
        )
      ),
      h('li', L('une maison enregistrée depuis l’Atelier (.json)', 'a house saved from the Atelier (.json)')),
      h(
        'li',
        L(
          'vos années météo Th-BC et Th-D (.csv, ou le classeur .xlsx du ministère)',
          'your Th-BC and Th-D weather years (.csv, or the .xlsx workbook of the ministry)'
        )
      ),
      h(
        'li',
        L(
          'une déclaration House, Drawing, Shell ou ShellDrawing (.json), ou ',
          'a House, Drawing, Shell or ShellDrawing declaration (.json), or '
        ),
        h(
          'button.link',
          { type: 'button', onclick: () => go({ sheet: 'paste' }) },
          L('collez son texte', 'paste its text')
        )
      )
    )
  ]
}
/**
 * A house of the page, written as a study file with the results that the page has for it, and opened like one. They were
 * calculated when the page was built.
 */
async function openExample() {
  const results = JSON.parse(el('example-study')?.textContent ?? '{}') as RseeFileResults
  const made = await take(L('Exemple d’étude', 'Example study') + '.xml', withResults(exampleFile(), results), [], true)
  if (made && made !== 'weather') enter(made)
}
/** Reads what was pasted, as if it came from a file. */
export async function openText(text: string) {
  const made = await take(L('Texte collé', 'Pasted text'), text)
  if (made === 'weather')
    throw new Error(
      L('Une année météo s’ouvre depuis son fichier .csv.', 'A weather year is opened from its .csv file.')
    )
  if (made) enter(made)
}

// ---- A file held over the page, and links
/** A file dropped anywhere opens. Uncaught, the browser would show it in place of the page. */
export function catchDrops() {
  const holdsFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files')
  // Above an open sheet too, where only a popover can stand.
  const over = Object.assign(document.createElement('div'), { id: 'over', popover: 'manual', ariaHidden: 'true' })
  let covered = false
  document.body.append(over)
  const cover = (on: boolean) => {
    if (covered === on) return
    covered = on
    if (!on) return over.hidePopover?.()
    const own = state.houses.length === 1
    show(
      over,
      h(
        'div',
        h('b', L('Déposez le fichier pour l’ouvrir', 'Drop the file to open it')),
        h(
          'span',
          own
            ? L('L’exemple reste à côté.', 'The example stays beside it.')
            : L('Vos autres maisons restent dans la liste.', 'Your other houses stay on the list.')
        )
      )
    )
    over.showPopover?.()
  }
  document.addEventListener('dragover', event => {
    if (!holdsFiles(event)) return
    event.preventDefault()
    cover(true)
  })
  document.addEventListener('dragleave', event => {
    if (!event.relatedTarget) cover(false)
  })
  document.addEventListener('drop', event => {
    if (!holdsFiles(event)) return
    event.preventDefault()
    cover(false)
    openFiles([...event.dataTransfer!.files])
  })
}

/** Opens the house that the address carries. False when there is none, or when it cannot be read. */
export function restoreFromLink() {
  try {
    const study = readLink(location.hash)
    if (!study) return false
    // The sender chose the language of a link.
    setLanguage(study.language)
    const name = isOffices(study.current)
      ? L('Les bureaux du lien', 'The offices of the link')
      : L('La maison du lien', 'The house of the link')
    enter({ made: savedHouse(name, 'link', study), view: viewOf(study) })
    emit('language')
    return true
  } catch (error) {
    // An unreadable address changes no setting and starts no calculation.
    state.warning =
      (error instanceof WrongSetting || error instanceof Refused
        ? L('Ce lien n’a pas été ouvert. ', 'This link was not opened. ') + error.message + ' '
        : L('Ce lien est incomplet ou abîmé. ', 'This link is incomplete or damaged. ')) +
      (state.houses.length === 1 && untouched({ ...onScreen(), inputs: state.inputs, start: state.start })
        ? L('La maison d’exemple est affichée.', 'The example house is shown.')
        : L('La maison affichée n’a pas changé.', 'The house on screen has not changed.'))
    emit('draw')
    return false
  }
}
