// The one place where a house or a study comes in, and where work goes out.
import { compare, isShell } from '../../dist/index.js'
import { h, download } from './dom.js'
import { L } from './i18n.js'
import { state, on, change, open, observation, needDay, reference } from './store.js'
import { declare, isExpanded, siteOfDeclaration } from './model.js'
import { readStudy, snapshot, linkFragment, canShare, needsWeather, restore, maxBytes } from './studies.js'
import { openRsee, rseePanel, forgetRseeMessage } from './rsee.js'
import { fold } from './parts.js'

/** A file chooser whose words are the page's, with the name of the file once there is one. */
function chooser(attrs) {
  const name = h('small', L('aucun fichier choisi', 'no file chosen'))
  const input = h('input', { type: 'file', ...attrs, onchange: event => {
    const file = event.target.files[0]
    if (!file) return
    name.textContent = file.name
    attrs.onchange(file)
  } })
  return h('span.file', h('span.button', L('Choisir un fichier', 'Choose a file')), name, input)
}

// Kept while the sheet is written again: a text being edited, files being chosen, a study waiting for its weather.
let draft, chosen = {}, pendingStudy

const needsSummer = inputs => { try { const house = declare(inputs); return !(isShell(house) || isExpanded(house)) } catch { return true } }

/** Open any file the page knows, told apart by its content. */
async function openAny(file, close, say) {
  forgetRseeMessage()
  pendingStudy = undefined
  const text = await file.text()
  if (/^\uFEFF?\s*</.test(text)) return openRsee(text)
  let value
  try { value = JSON.parse(text) } catch { return say(L('Ce fichier n’est ni une étude RSEE (XML), ni un fichier JSON lisible.', 'This file is neither an RSEE study (XML) nor a readable JSON file.')) }
  if (typeof value?.format === 'string' && value.format.startsWith('atelier-thbce')) {
    if (file.size > maxBytes) return say(L('La taille maximale d’une étude est de 2 Mio.', 'The size limit of a study is 2 MiB.'))
    let study
    try { study = readStudy(value, false) } catch (error) { return say(error.message) }
    if (needsWeather(study)) { pendingStudy = study; return openWeather() }
    close()
    return restore(study)
  }
  const inputs = { ...state.inputs, example: 'custom', json: JSON.stringify(value, null, 2) }
  try { siteOfDeclaration(declare(inputs)) } catch (error) {
    return say(L('Ce JSON n’est pas une déclaration de maison que la bibliothèque accepte. ', 'This JSON is not a house declaration the library accepts. '), error.message)
  }
  close()
  open({ inputs })
}
/** Closing the sheet drops a study that was waiting for its weather, and the files chosen so far. */
export function leaveFiles() {
  pendingStudy = undefined
  chosen = {}
}
let refresh = () => {}
const openWeather = () => refresh()

function weather(close) {
  const study = pendingStudy, csv = state.inputs.climate === 'csv' && !study
  const summer = study ? [study.current, study.reference, ...study.versions].some(input => input?.climate === 'csv' && needsSummer(input)) : needsSummer(state.inputs)
  const use = h('button.button', { type: 'button', onclick: () => {
    const files = { ...chosen }
    chosen = {}
    pendingStudy = undefined
    close()
    if (study) restore(study, files)
    else change({ climate: 'csv', files })
  } }, study ? L('Ouvrir l’étude avec ces fichiers', 'Open the study with these files') : L('Calculer avec ces fichiers', 'Calculate with these files'))
  const ready = () => { use.disabled = !chosen.bc || (summer && !chosen.d) }
  const pick = (mode, text) => h('label.pick', h('span', text), chooser({ accept: '.csv,text/csv', onchange: file => { chosen[mode] = file; ready() } }))
  ready()
  return [csv ? h('p', L('En usage : ', 'In use: '), ['bc', 'd'].map(mode => state.inputs.files?.[mode]?.name).filter(Boolean).join(' · ') || '–') : null,
    study ? h('p.warn', { role: 'status' }, L('Cette étude a été calculée avec des fichiers météo qu’elle ne contient pas. Choisissez-les : ils servent à toutes ses maisons.', 'This study was calculated with weather files it does not contain. Choose them: they serve all its houses.')) : null,
    h('p.small', L('Les fichiers conventionnels de 8 760 heures de votre zone, au format CSV. Ils ne quittent pas cet appareil et ne sont jamais enregistrés avec l’étude.', 'The conventional 8,760-hour files of your zone, in CSV. They never leave this device and are never saved with the study.')),
    pick('bc', L('Th-BC (besoins et énergie)', 'Th-BC (needs and energy)')), summer ? pick('d', L('Th-D (confort d’été)', 'Th-D (summer comfort)')) : null,
    h('div.acts', use, csv ? h('button.button', { type: 'button', onclick: () => { close(); change({ climate: 'open' }) } }, L('Revenir aux années fournies', 'Back to the bundled years')) : null)]
}

function editor(close) {
  if (draft === undefined) {
    try { draft = state.inputs.example === 'custom' ? state.inputs.json : JSON.stringify(declare(state.inputs), null, 2) } catch { draft = state.inputs.json }
  }
  const said = h('p.warn', { role: 'alert', hidden: true })
  const area = h('textarea', { rows: 14, spellcheck: false, value: draft, 'aria-label': L('Déclaration modifiable', 'Editable declaration'), oninput: event => { draft = event.target.value } })
  return [h('p.small', L('Tout ce que le calcul sait de la maison. Une valeur changée ici remplace la fiche : la page n’affiche plus que la déclaration.', 'Everything the calculation knows about the house. A value changed here replaces the sheet of lines: the page then only shows the declaration.')), area, said,
    h('div.acts', h('button.button', { type: 'button', onclick: () => {
      try { siteOfDeclaration(declare({ ...state.inputs, example: 'custom', json: draft })) } catch (error) {
        said.hidden = false
        said.textContent = L('Déclaration refusée : ', 'Declaration refused: ') + error.message
        return
      }
      const json = draft
      close()
      change({ example: 'custom', json })
    } }, L('Calculer cette déclaration', 'Calculate this declaration')))]
}
on('inputs', () => { draft = undefined })

/** The hourly record may not have come back from the worker yet: ask for it, then save it. */
function saveHour(status) {
  const save = () => { const { run } = state; download('utc-hour-' + state.hour, { study: run.report.id, climate: run.report.climate, ...observation() }) }
  if (observation()) return save()
  status.textContent = L('Calcul de cette heure…', 'Calculating this hour…')
  waitingHour = () => { save(); status.textContent = L('Fichier préparé.', 'File prepared.') }
  needDay()
}
let waitingHour
on('day', () => {
  if (waitingHour && observation()) { const go = waitingHour; waitingHour = undefined; go() } else if (waitingHour) needDay()
})
on('inputs', () => { waitingHour = undefined })

export function filesContent(close, again) {
  refresh = again
  const { run } = state, local = location.protocol === 'file:', shareable = canShare(), was = reference()
  const problem = h('div', { role: 'alert' }), status = h('p.small', { role: 'status' })
  const say = (text, detail) => problem.replaceChildren(h('p.warn', text), detail ? h('p.small', detail) : '')
  const done = () => { status.textContent = L('Fichier préparé.', 'File prepared.') }
  const attempt = task => () => { try { task() } catch (error) { status.textContent = error.message } }
  const link = h('textarea', { rows: 3, readOnly: true, hidden: true, 'aria-label': L('Lien de partage', 'Study link') })
  const share = async () => {
    // A file address contains a private local path. From disk, only the end of the address is copied.
    link.value = (local ? '' : location.origin + location.pathname) + linkFragment()
    link.hidden = false
    try {
      await navigator.clipboard.writeText(link.value)
      status.textContent = local ? L('Fin d’adresse copiée. Ajoutez-la à l’adresse où l’Atelier est ouvert.', 'End of address copied. Add it to the address where the Atelier is open.') : L('Lien copié.', 'Link copied.')
    } catch {
      link.select()
      status.textContent = L('Copiez le texte sélectionné.', 'Copy the selected text.')
    }
  }
  const out = (title, text, label, onclick, disabled) => h('li', h('div', h('strong', title), h('p.small', text)), h('button.button', { type: 'button', disabled, onclick }, label))
  return h('div.sheetBody', h('div.two',
    h('section', h('h3', L('Ouvrir', 'Open')),
      h('label.pick.main', h('span', L('Un fichier de votre appareil', 'A file from your device')), chooser({ accept: '.xml,.json,text/xml,application/xml,application/json', 'data-focus': 'open-file', onchange: async file => {
        problem.replaceChildren(h('p.small', L('Lecture du fichier…', 'Reading the file…')))
        try { await openAny(file, close, say) } catch (error) { say(L('Ce fichier n’a pas pu être lu. ', 'This file could not be read. '), error.message) }
      } })),
      h('ul.plain.small', h('li', h('b', L('Étude RE2020 (RSEE, .xml)', 'RE2020 study (RSEE, .xml)')), L(' : l’export de votre bureau d’études. L’enveloppe d’une maison individuelle est reprise, pour le Bbio. Ni nom ni adresse.', ': the export from your energy consultant. The envelope of a single-family house is read, for Bbio. No name or address.')),
        h('li', h('b', L('Étude de l’Atelier (.json)', 'Atelier study (.json)')), L(' : une étude enregistrée ici.', ': a study saved here.')),
        h('li', h('b', L('Déclaration de maison (.json)', 'House declaration (.json)')), L(' : au format de la bibliothèque.', ': in the format of the library.'))),
      problem, h('p.small', L('Rien n’est envoyé : tout est lu et calculé sur cet appareil.', 'Nothing is sent: everything is read and calculated on this device.')),
      pendingStudy ? h('section.report', h('h3', L('Météo de cette étude', 'Weather of this study')), weather(close)) : fold('sheet-weather', L('Vos fichiers météo', 'Your weather files'), state.inputs.climate === 'csv' ? L('en usage', 'in use') : '', () => weather(close)),
      fold('sheet-editor', L('Modifier la déclaration de la maison', 'Edit the declaration of the house'), 'JSON', () => editor(close))),
    h('section', h('h3', L('Garder et envoyer', 'Keep and send')),
      h('ul.outs', out(L('Enregistrer l’étude', 'Save the study'), L('Un fichier avec la maison, son point de départ et les versions comparées. Il se rouvre ici.', 'A file with the house, its starting point and the versions compared. It opens here again.'), L('Télécharger', 'Download'), attempt(() => { download('atelier-thbce', snapshot(false)); done() })),
        out(L('Copier un lien', 'Copy a link'), shareable ? L('La même étude dans une adresse, à envoyer par message.', 'The same study in an address, to send in a message.') : L('Indisponible : cette étude contient votre propre maison ou vos fichiers météo. Enregistrez-la en fichier.', 'Unavailable: this study contains your own house or your weather files. Save it as a file.'), L('Copier', 'Copy'), attempt(share), !shareable),
        out(L('Imprimer', 'Print'), L('Le document tel qu’il est ouvert, en PDF ou sur papier.', 'The document as it is open, as a PDF or on paper.'), L('Imprimer', 'Print'), () => { close(); setTimeout(() => print(), 100) })),
      link, status,
      fold('sheet-data', L('Exporter les données du calcul', 'Export the data of the calculation'), L('JSON, valeurs non arrondies', 'JSON, unrounded values'), () => h('ul.outs',
        out(L('Déclaration', 'Declaration'), L('la maison, au format de la bibliothèque', 'the house, in the format of the library'), L('Télécharger', 'Download'), attempt(() => { download('house', declare(state.inputs)); done() })),
        out(L('Rapport annuel', 'Annual report'), was ? L('les résultats, avec ceux de la maison de départ', 'the results, with those of the starting house') : L('tous les résultats de l’année', 'all the results of the year'), L('Télécharger', 'Download'), attempt(() => {
          download('annual-study', { house: run.house, report: run.report, ...(was ? { reference: { house: was.house, report: was.report }, changes: compare(was.report, run.report) } : {}) })
          done()
        }), !run),
        out(L('L’heure choisie', 'The selected hour'), L('tout ce que le calcul sait de l’heure ouverte en annexe A', 'everything the calculation knows of the hour open in annexe A'), L('Télécharger', 'Download'), () => saveHour(status), !run))))),
  rseePanel())
}
