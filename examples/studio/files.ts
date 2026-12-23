// The one place where a study comes in and work goes out: opening, saving, sharing, weather files and exports.
import { isShell, compare } from '../../dist/index.js'
import { h, download } from './dom.ts'
import { L, setLanguage } from './i18n.ts'
import { state, add, show, change, go, emit, useFiles, observation, shown } from './store.ts'
import { declare, defaults, isExpanded, siteOfDeclaration, siteText } from './model.ts'
import { contentOf, exportNotes, openStudy, writeStudy } from './rsee.ts'
import { plain } from './messages.ts'
import { readStudy, readLink, linkOf, snapshot, shareable, maxBytes } from './studies.ts'
import type { Study } from './studies.ts'
import type { DesignInput, Report } from '../../dist/index.js'
import type { Inputs, Site, WeatherFiles } from './types.ts'

/** Where the page is published, for a link made from a copy on disk. */
const online = 'https://bartcortooms.github.io/libthbce2020/'

function restore(name: string, study: Study, files: { current?: WeatherFiles; reference?: WeatherFiles } = {}) {
  Object.assign(state, {
    fig: study.figure,
    near: study.near,
    hour: study.hour ?? undefined,
    period: 'year',
    layer: '',
    panel: '',
    sheet: ''
  })
  if (study.figure === 'what') state.rank = 'bbio'
  show(
    add({
      name,
      origin: 'saved',
      content: JSON.stringify([study.current, study.reference]),
      inputs: study.current,
      files: files.current ?? {},
      from: study.reference ? { inputs: study.reference, files: files.reference ?? {} } : undefined
    })
  )
}
/** Opens the study the address carries. False when there is none, or when it cannot be read. */
export function restoreFromLink() {
  try {
    const study = readLink(location.hash)
    if (study) {
      setLanguage(study.language)
      restore(L('La maison du lien', 'The house of the link'), study)
      emit('language')
    }
    return Boolean(study)
  } catch {
    // An unreadable fragment changes no setting and starts no calculation.
    state.warning = L(
      'Ce lien d’étude est illisible. La maison d’exemple est affichée.',
      'This study link could not be read. The example house is shown.'
    )
    return false
  }
}

/** Recognises a file by what it holds, so that one button serves every kind. Returns a form when files are missing. */
async function openText(text: string, name: string) {
  if (/^\uFEFF?\s*</.test(text)) {
    const study = await openStudy(text, async buildings => buildings.find(item => item.importable)!.position)
    if (!study) return
    go({ fig: 'bbio', near: 0, panel: '', sheet: '' })
    show(
      add({
        name,
        origin: 'study',
        content: contentOf(study),
        study,
        inputs: { ...defaults, example: 'custom', json: study.json },
        files: {}
      })
    )
    return
  }
  if (text.length > maxBytes) throw new Error(L('La taille maximale est de 2 Mio.', 'The size limit is 2 MiB.'))
  let value
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error(
      L(
        'Ce fichier n’est ni une étude RE2020 (XML), ni un fichier JSON lisible, ni une année météo (CSV).',
        'This file is neither an RE2020 study (XML), nor readable JSON, nor a weather year (CSV).'
      )
    )
  }
  if (typeof value?.format === 'string') {
    const study = readStudy(value, false)
    if (study.current.climate === 'csv' || study.reference?.climate === 'csv') return again(name, study)
    return restore(name, study)
  }
  const inputs: Inputs = { ...defaults, example: 'custom', json: text }
  try {
    declare(inputs)
  } catch (error) {
    throw new Error(plain((error as Error).message), { cause: error })
  }
  go({ sheet: '', panel: '', near: 0 })
  show(add({ name, origin: 'declaration', content: text, inputs, files: {} }))
}

const needsBoth = (inputs: Inputs) => {
  const house = declare(inputs)
  return !(isShell(house as DesignInput) || isExpanded(house))
}
const picker = (label: string, act: (file: File | undefined) => void, required?: boolean) =>
  h(
    'label',
    label,
    h('input', { type: 'file', required, accept: '.csv,text/csv', onchange: event => act(event.target.files![0]) })
  )
/** A saved study names no weather file: those it was calculated with are chosen again. */
function again(name: string, study: Study) {
  const files: { current?: WeatherFiles; reference?: WeatherFiles } = {}
  const form = h(
    'form.weatherForm',
    {
      onsubmit: event => {
        event.preventDefault()
        restore(name, study, files)
      }
    },
    h(
      'p',
      L(
        'Cette étude a été calculée avec vos fichiers météo, qui ne sont pas enregistrés avec elle. Choisissez-les de nouveau.',
        'This study was calculated with your weather files, which are not saved with it. Choose them again.'
      )
    )
  )
  for (const [key, title] of [
    ['reference', L('Avant', 'Before')],
    ['current', L('Après', 'After')]
  ] as const) {
    const input = study[key]
    if (input?.climate !== 'csv') continue
    files[key] = {}
    for (const mode of needsBoth(input) ? (['bc', 'd'] as const) : (['bc'] as const))
      form.append(
        picker(
          (study.reference ? title + ' · ' : '') + 'Th-' + mode.toUpperCase(),
          file => {
            files[key]![mode] = file
          },
          true
        )
      )
  }
  form.append(h('button.primary', { type: 'submit' }, L('Recalculer', 'Recalculate')))
  return form
}

/** The visitor's own weather, for the house on screen. */
function weatherForm() {
  const files = { ...state.files }
  let both = true,
    place = ''
  try {
    both = needsBoth(state.inputs)
    const site = siteOfDeclaration(declare(state.inputs)) as Site | undefined
    if (site?.zone) place = siteText(site)
  } catch {
    /* the page already says why this house is not calculated */
  }
  const button = h(
    'button.primary',
    { type: 'submit', disabled: true },
    L('Calculer avec ces fichiers', 'Calculate with these files')
  )
  const ready = () => {
    button.disabled = !files.bc || (both && !files.d)
  }
  const pick = (key: keyof WeatherFiles, label: string) =>
    h(
      'div',
      picker(label, file => {
        files[key] = file
        ready()
      }),
      files[key] ? h('small', files[key].name) : null
    )
  ready()
  return h(
    'form.weatherForm',
    {
      onsubmit: event => {
        event.preventDefault()
        go({ sheet: '' })
        useFiles(files)
      }
    },
    h(
      'p',
      L(
        'Deux années de 8 760 heures, en .csv, pour le lieu de cette maison',
        'Two years of 8,760 hours, as .csv, for the place of this house'
      ) +
        (place && L(' : ', ': ') + place) +
        '. ' +
        L('Ces fichiers restent sur votre appareil.', 'These files stay on your device.')
    ),
    pick('bc', L('Année Th-BC : besoins et consommations', 'Th-BC year: needs and consumption')),
    both ? pick('d', L('Année Th-D : confort d’été', 'Th-D year: summer comfort')) : null,
    button
  )
}

export function filesSheet() {
  const status = h('p.status', { role: 'status' }),
    more = h('div'),
    say = (text: string, bad?: boolean) => {
      status.textContent = text
      status.classList.toggle('bad', Boolean(bad))
    }
  const attempt = (act: () => unknown) => async () => {
    say('')
    try {
      await act()
    } catch (error) {
      say((error as Error).message, true)
    }
  }
  const saved = (act: () => unknown) =>
    attempt(() => {
      act()
      say(L('Fichier préparé dans vos téléchargements.', 'File prepared in your downloads.'))
    })
  const showWeather = () => {
    more.replaceChildren(h('h3', L('Vos fichiers météo', 'Your weather files')), weatherForm())
    more.querySelector('input')!.focus()
  }
  const read = attempt(async () => {
    const [file] = input.files!
    if (!file) return
    more.replaceChildren()
    if (/\.csv$/i.test(file.name)) {
      showWeather()
      return say(
        L('Une année météo : indiquez ci-dessous laquelle c’est.', 'A weather year: say below which one it is.')
      )
    }
    say(L('Lecture du fichier…', 'Reading the file…'))
    let form
    try {
      form = await openText(await file.text(), file.name)
    } finally {
      input.value = ''
    }
    say('')
    if (form) more.replaceChildren(form)
  })
  const input: HTMLInputElement = h('input#open-file', {
    type: 'file',
    class: 'unseen',
    accept: '.xml,.json,.csv,application/json,text/xml,text/csv',
    onchange: () => read()
  })
  const zone: HTMLElement = h(
    'div.drop',
    {
      ondragover: event => {
        event.preventDefault()
        zone.classList.add('over')
      },
      ondragleave: () => zone.classList.remove('over'),
      ondrop: event => {
        event.preventDefault()
        zone.classList.remove('over')
        input.files = event.dataTransfer!.files
        read()
      }
    },
    h(
      'p',
      h('label.primary', { for: 'open-file' }, L('Choisir un fichier…', 'Choose a file…')),
      ' ',
      L('ou déposez-le ici.', 'or drop it here.')
    ),
    input,
    h(
      'ul',
      h(
        'li',
        h('b', '.xml'),
        L(
          'étude RE2020 d’un logiciel (RSEE) : l’enveloppe d’une maison, pour le Bbio',
          'RE2020 study from a tool (RSEE): the envelope of a house, for Bbio'
        )
      ),
      h(
        'li',
        h('b', '.json'),
        L('étude enregistrée ici, ou votre déclaration', 'study saved here, or your declaration')
      ),
      h('li', h('b', '.csv'), L('vos années météo Th-BC et Th-D', 'your Th-BC and Th-D weather years'))
    ),
    h(
      'p.note',
      L(
        'Rien ne quitte votre appareil. La maison affichée est gardée de côté.',
        'Nothing leaves your device. The house on screen is kept aside.'
      )
    )
  )
  // A file address holds a private local path: opened from disk, the page links to its online version instead.
  const local = location.protocol === 'file:',
    linkable = shareable(state.inputs) && (!state.before || shareable(state.before.inputs))
  const link = h('textarea', {
    rows: 3,
    readOnly: true,
    hidden: true,
    'aria-label': L('Lien de partage', 'Study link')
  })
  const share = attempt(async () => {
    link.value = (local ? online : location.origin + location.pathname) + linkOf()
    link.hidden = false
    try {
      await navigator.clipboard.writeText(link.value)
    } catch {
      link.select()
      return say(L('Copiez le texte sélectionné.', 'Copy the selected text.'))
    }
    say(
      local
        ? L(
            'Lien copié. Il ouvre la version en ligne de l’Atelier.',
            'Link copied. It opens the online version of the Atelier.'
          )
        : L('Lien copié.', 'Link copied.')
    )
  })
  const row = (title: string, note: string, label: string, act: () => unknown, off?: boolean) =>
    h(
      'li',
      h('div', h('b', title), h('small', note)),
      h('button.second', { type: 'button', disabled: off, 'aria-label': label + ' · ' + title, onclick: act }, label)
    )
  // The full record of an hour can still be on its way when the sheet opens.
  const record = () => (state.near === 2 ? observation() : undefined),
    hourName = L('L’heure choisie', 'The selected hour')
  const run = shown(),
    save = L('Enregistrer', 'Save'),
    done = Boolean(run) && !state.busy
  const hourLine = () =>
    row(
      hourName,
      record()
        ? '.json'
        : state.near === 2
          ? L('en préparation…', 'being prepared…')
          : L('ouvrez d’abord une image à « Une heure »', 'first open a picture at “One hour”'),
      save,
      saved(() =>
        download('utc-hour-' + state.hour, { study: run!.report.id, climate: run!.report.climate, ...record() })
      ),
      !record()
    )
  // The note stands under its own row, away from the status line at the top of the sheet.
  const told = h('div.exportNotes', { role: 'status' })
  const study = () => {
    try {
      const { xml, report } = writeStudy(declare(state.inputs))
      download('atelier-rsee.xml', xml, 'application/xml')
      told.replaceChildren(...exportNotes(report))
    } catch (error) {
      told.replaceChildren(h('p.bad', (error as Error).message))
    }
  }
  let hourRow = hourLine()
  const update = () => {
    const next = hourLine()
    hourRow.replaceWith(next)
    hourRow = next
  }
  const body = [
    h('h3', L('Ouvrir', 'Open')),
    zone,
    status,
    more,
    h(
      'ul.actions',
      row(
        L('Vos fichiers météo', 'Your weather files'),
        state.inputs.climate === 'csv'
          ? L('en service', 'in use')
          : L('à la place de la météo fournie', 'in place of the bundled weather'),
        L('Choisir', 'Choose'),
        showWeather
      ),
      row(
        L('La déclaration de cette maison', 'The declaration of this house'),
        L(
          'tout ce que le calcul sait d’elle, en texte modifiable',
          'everything the calculation knows about it, as editable text'
        ),
        L('Lire', 'Read'),
        () => go({ sheet: 'json' })
      )
    ),
    h('h3', L('Garder et partager', 'Keep and share')),
    h(
      'ul.actions',
      row(
        L('Cette étude', 'This study'),
        L(
          'réglages, maison de départ et image ; pas la météo',
          'settings, starting house and picture; not the weather'
        ),
        save,
        saved(() => download('atelier-thbce', snapshot(false)))
      ),
      row(
        L('Un lien vers cette étude', 'A link to this study'),
        linkable
          ? L('recalculée à l’ouverture', 'recalculated when opened')
          : L(
              'indisponible : elle vient d’un fichier. Enregistrez-la.',
              'unavailable: it comes from a file. Save it instead.'
            ),
        L('Copier', 'Copy'),
        share,
        !linkable
      )
    ),
    link,
    h('h3', L('Exporter les données', 'Export the data')),
    h(
      'ul.actions',
      row(
        L('Le rapport annuel', 'The annual report'),
        L('tous les résultats, non arrondis (.json)', 'every result, unrounded (.json)'),
        save,
        saved(() =>
          download('annual-study', {
            house: run!.house,
            report: run!.report,
            ...(state.before && state.before !== run
              ? {
                  reference: { house: state.before.house, report: state.before.report },
                  changes: compare(state.before.report as Report, run!.report as Report)
                }
              : {})
          })
        ),
        !done
      ),
      row(
        L('La déclaration', 'The declaration'),
        '.json',
        save,
        saved(() => download('house', declare(state.inputs)))
      ),
      hourRow,
      row(
        L('L’enveloppe en RSEE', 'The envelope as an RSEE'),
        L(
          'le format des logiciels RE2020 (.xml), pour le Bbio ; sans équipements ni résultats',
          'the format of RE2020 tools (.xml), for Bbio; no equipment, no results'
        ),
        save,
        study
      )
    ),
    told
  ]
  return { body, update }
}

/** The declaration of the house on screen, as text that can be changed. */
export function jsonSheet() {
  let text = state.inputs.json
  if (state.inputs.example !== 'custom') text = JSON.stringify(declare(state.inputs), null, 2)
  const area = h('textarea.code', {
      rows: 20,
      spellcheck: false,
      value: text,
      'aria-label': L('Déclaration modifiable', 'Editable declaration')
    }),
    status = h('p.bad', { role: 'alert' })
  const use = () => {
    const next = { example: 'custom' as const, json: area.value }
    try {
      declare({ ...state.inputs, ...next })
    } catch (error) {
      status.textContent =
        error instanceof SyntaxError
          ? L('Ce texte n’est pas du JSON valide : ', 'This text is not valid JSON: ') + (error as Error).message
          : plain((error as Error).message)
      return
    }
    if (area.value !== text) change(next)
    go({ sheet: '' })
  }
  return {
    body: [
      h(
        'p',
        L(
          'Voici tout ce que le calcul sait de cette maison, avec la source de chaque valeur. Modifiez ce texte ou collez le vôtre : House, Drawing, Shell ou ShellDrawing. L’ancienne maison reste celle à laquelle on compare.',
          'This is everything the calculation knows about this house, with the source of each value. Edit this text or paste your own: House, Drawing, Shell or ShellDrawing. The previous house stays the one to compare with.'
        )
      ),
      area,
      status,
      h('button.primary', { type: 'button', onclick: use }, L('Calculer cette maison', 'Calculate this house'))
    ]
  }
}

/** A file dropped anywhere on the page opens as one dropped in the sheet. Uncaught, the browser would replace the page. */
export function catchDrops() {
  const holdsFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files')
  document.addEventListener('dragover', event => {
    if (holdsFiles(event)) event.preventDefault()
  })
  document.addEventListener('drop', event => {
    if (event.defaultPrevented || !holdsFiles(event)) return
    event.preventDefault()
    const { files } = event.dataTransfer!
    go({ sheet: 'open' })
    // The sheet is drawn with the rest of the page, after this event.
    setTimeout(() => {
      const input = document.getElementById('open-file') as HTMLInputElement | null
      if (!input) return
      input.files = files
      input.dispatchEvent(new Event('change'))
    })
  })
}
