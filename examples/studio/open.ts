// « Ouvrir »: a file becomes one more open house. It is chosen in the sheet or dropped anywhere on the page. What it
// holds is recognised, and when it cannot be opened the sheet says why and what to do.
import { h, el, fill, named } from './dom.ts'
import { L, setLanguage } from './i18n.ts'
import { openMine } from './own-form.ts'
import { state, add, draw, show, go, emit, onScreen } from './store.ts'
import { declare, defaults, exampleStudy } from './model.ts'
import { buildingName, contentOf, openStudy, readTitle, whyNot, withResults, writeStudy } from './rsee.ts'
import { recognise, refuseBinary } from './recognise.ts'
import { toHeadline } from './screen.ts'
import { readLink } from './studies.ts'
import { untouched } from './houses.ts'
import { askWeather, offerYears } from './weather-sheet.ts'
import { isWorkbook } from './workbook.ts'
import type { Opened } from './sheets.ts'
import type { Study } from './studies.ts'
import type { Origin, View, WeatherFiles } from './types.ts'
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
  layer: ''
})
/** Adds a saved house to the list. Its weather files come beside it: they are never in the file. */
const addSaved = (
  name: string,
  origin: Origin,
  { current, reference }: Pick<Study, 'current' | 'reference'>,
  files: { current?: WeatherFiles; reference?: WeatherFiles } = {}
) =>
  add({
    name,
    origin,
    content: JSON.stringify([current, reference]),
    inputs: current,
    files: files.current ?? {},
    from: reference ? { inputs: reference, files: files.reference ?? {} } : undefined
  })

/** Text that was chosen, dropped or pasted, as an open house. Nothing when the visitor gives up on the way. */
async function take(
  name: string,
  text: string,
  years: File[] = [],
  example?: boolean
): Promise<{ id: number; view: Partial<View> } | 'weather' | undefined> {
  const found = recognise(name, text)
  if (found.kind === 'weather') return 'weather'
  if (found.kind === 'rsee') {
    const study = await openStudy(text, buildings => askBuilding(name, buildings))
    if (!study) return
    study.example = example
    const id = add({
      name,
      origin: 'study',
      content: contentOf(study),
      study,
      inputs: { ...defaults, example: 'custom', json: study.json },
      files: {}
    })
    return { id, view: { fig: 'bbio', near: 0, period: 'year', layer: '' } }
  }
  const saved =
      found.kind === 'saved' ? found.study : { current: found.inputs, reference: null, figure: undefined, near: 0 },
    origin = found.kind,
    view = found.kind === 'saved' ? viewOf(found.study) : { near: 0 as const }
  if (saved.current.climate !== 'csv' && saved.reference?.climate !== 'csv')
    return { id: addSaved(name, origin, saved), view }
  quiet()
  const answer = await askWeather(name, saved.current, saved.reference, years.splice(0))
  return answer && { id: addSaved(name, origin, answer.pair, answer.files), view }
}

/** The first bytes as letters, one for one. */
const startOf = async (file: File) => String.fromCharCode(...new Uint8Array(await file.slice(0, 8).arrayBuffer()))
const painted = () => new Promise(done => setTimeout(done, 40))

export async function openFiles(files: File[]) {
  const mine = ++turn,
    years: File[] = []
  let last: { id: number; view: Partial<View> } | undefined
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
      refuseBinary(file.name, await startOf(file))
      // A long file holds the page while it is read: the page says so first.
      if (file.size > 3e6) {
        say()
        await painted()
      }
      const text = await file.text()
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
function enter({ id, view }: { id: number; view: Partial<View> }) {
  go({ ...view, panel: '', sheet: '' })
  show(id)
  toHeadline()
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
export function whichSheet(): Opened {
  if (!choice) return { body: [] }
  const { name, buildings, done } = choice
  let given = false
  const give = (position?: number) => {
    if (given) return
    given = true
    choice = undefined
    // This sheet closes before the next file can ask its own question.
    setTimeout(() => done(position))
  }
  return {
    body: [
      h(
        'p',
        named(
          L(
            `{} décrit ${buildings.length} bâtiments. Les autres resteront à portée, dans « ${readTitle()} ».`,
            `{} describes ${buildings.length} buildings. The others stay within reach, under “${readTitle()}”.`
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
                  item.importable
                    ? L('maison individuelle', 'single-family house')
                    : L('ne s’ouvre pas ici : ', 'cannot be opened here: ') + whyNot(item)
                )
              )
            )
          )
      )
    ],
    leave: () => give()
  }
}

// ---- The sheet
export function openSheet(): Opened {
  const status = h('div'),
    label = h('label.primary', { for: 'open-file' }),
    input: HTMLInputElement = h('input#open-file', {
      type: 'file',
      class: 'unseen',
      multiple: true,
      onchange: () => {
        const files = [...input.files!]
        // The same file can be chosen again.
        input.value = ''
        if (files.length) openFiles(files)
      }
    })
  const update = () => {
    label.textContent = refused.length
      ? L('Choisir un autre fichier…', 'Choose another file…')
      : L('Choisir un fichier…', 'Choose a file…')
    input.disabled = Boolean(reading)
    label.classList.toggle('off', Boolean(reading))
    fill(
      status,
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
    )
  }
  update()
  return {
    body: [
      h(
        'p',
        L('Ouvrez le ', 'Open the '),
        h('b', L('fichier RSEE', 'RSEE file')),
        L(
          ' de votre étude RE2020 (.xml) : ses trois chiffres, de quoi la maison est faite et par où passe sa chaleur.',
          ' of your RE2020 study (.xml): its three figures, what the house is made of and where its heat goes.'
        )
      ),
      h(
        'div.drop',
        h(
          'p',
          label,
          h('span.mouse', L('ou déposez-le n’importe où sur la page.', 'or drop it anywhere on the page.'))
        ),
        input,
        h(
          'p.private',
          L(
            'Il est lu ici, dans votre navigateur, et n’est envoyé nulle part.',
            'It is read here, in your browser, and is sent nowhere.'
          )
        ),
        status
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
      ),
      h(
        'p.noFile',
        h('b', L('Pas d’étude ?', 'No study?')),
        ' ',
        L(
          'Trois questions suffisent pour voir une première estimation, avant ou après les travaux. ',
          'Three questions are enough for a first estimate, before or after it is built. '
        ),
        h('button.link', { type: 'button', onclick: openMine }, L('Décrire ma maison', 'Describe my house'))
      )
    ],
    update,
    leave() {
      // Closing the sheet gives up the file being read.
      if (reading) {
        turn++
        working = false
      }
      reading = ''
      if (!working) refused = []
    }
  }
}
/**
 * A house of the page, written as a study file with the results that the page has for it, and opened like one. They were
 * calculated when the page was built.
 */
async function openExample() {
  const results = JSON.parse(el('example-study')?.textContent ?? '{}') as RseeFileResults,
    { xml } = writeStudy(declare(exampleStudy))
  const made = await take(L('Exemple d’étude', 'Example study') + '.xml', withResults(xml, results), [], true)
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
  const over = h('div#over', { popover: 'manual', 'aria-hidden': 'true' })
  let covered = false
  document.body.append(over)
  const cover = (on: boolean) => {
    if (covered === on) return
    covered = on
    if (!on) return over.hidePopover?.()
    const own = onScreen().origin === 'own'
    fill(
      over,
      h(
        'div',
        h('b', L('Déposez le fichier pour l’ouvrir', 'Drop the file to open it')),
        h(
          'span',
          own
            ? L('Votre maison reste ouverte à côté.', 'Your house stays open beside it.')
            : L('Les maisons ouvertes le restent.', 'The open houses stay open.')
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
    enter({ id: addSaved(L('La maison du lien', 'The house of the link'), 'link', study), view: viewOf(study) })
    emit('language')
    return true
  } catch {
    // An unreadable address changes no setting and starts no calculation.
    state.warning =
      L('Ce lien est incomplet ou abîmé. ', 'This link is incomplete or damaged. ') +
      (state.houses.length === 1 && untouched({ ...onScreen(), inputs: state.inputs, before: state.before })
        ? L('La maison d’exemple est affichée.', 'The example house is shown.')
        : L('La maison affichée n’a pas changé.', 'The house on screen has not changed.'))
    emit('draw')
    return false
  }
}
