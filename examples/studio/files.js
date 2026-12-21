// Everything that enters or leaves the page, in one menu: studies, sheets, declarations, weather and data.
import { isShell, compare } from '../../dist/index.js'
import { h, el, fill, download } from './dom.js'
import { L, language, setLanguage } from './i18n.js'
import { state, emit, houses, openSheet, setFocus, setFiles, addColumn, changeColumn, say, observation, full } from './store.js'
import { declare, defaults, isExpanded, siteOfDeclaration, siteText } from './model.js'
import { settings } from './settings.js'
import { figures, valueIn } from './rows.js'
import { nameOf } from './sheet.js'
import { openStudy } from './rsee.js'
import { readStudy, snapshot, linkOf, readLink, shareable, maxBytes } from './studies.js'

// ---- Opening ----------------------------------------------------------------------------------

function restore(study, label) {
  setLanguage(study.language)
  openSheet(study.columns.map(inputs => ({ inputs })), { label, hour: study.hour })
  state.focus = { row: study.row, col: state.columns[study.selected].id }
  if (state.figure !== study.row && figures().some(item => item.id === study.row)) state.figure = study.row
  emit('language')
}

export function restoreFromLink() {
  try {
    const study = readLink(location.hash)
    if (study) restore(study)
    return Boolean(study)
  } catch {
    // Invalid fragments cannot change the sheet or trigger a custom calculation.
    say(L('Ce lien d’étude est illisible : la maison d’exemple est affichée.', 'This study link could not be read: showing the example house.'))
    return false
  }
}

/** Recognise a file by what it holds, so the reader has one button for every kind. */
function openText(text, name) {
  const label = L('« ', '“') + name + L(' » a remplacé la feuille précédente.', '” replaced the previous sheet.')
  if (/^\s*</.test(text)) {
    const study = openStudy(text)
    openSheet([{ inputs: { ...defaults, example: 'custom', json: study.json } }], { label, study })
    // On a narrow page the report would push the figures out of sight: its link stands in the column's heading.
    if (innerWidth >= 1000) setFocus('@study', state.columns[0].id)
    return
  }
  if (text.length > maxBytes) throw new Error(L('La taille maximale est de 2 Mio.', 'The size limit is 2 MiB.'))
  let value
  try { value = JSON.parse(text) } catch { throw new Error(L('Ce fichier n’est ni une étude RE2020 (XML) ni un fichier JSON lisible.', 'This file is neither an RE2020 study (XML) nor readable JSON.')) }
  if (typeof value?.format === 'string') return restore(readStudy(value, false), label)
  const inputs = { ...defaults, example: 'custom', json: text }
  declare(inputs)
  openSheet([{ inputs }], { label })
}

/** Your own declaration: the text the engine reads, with every value it holds. */
export function jsonPanel(item) {
  const inputs = item.kind === 'house' ? item.inputs : state.base.inputs, target = item.kind === 'house' ? item : state.base
  const current = inputs.example === 'custom' && !inputs.edits ? inputs.json : JSON.stringify(declare(inputs), null, 2)
  const area = h('textarea', { rows: 18, spellcheck: false, value: current, 'aria-label': L('Déclaration modifiable', 'Editable declaration') })
  const status = h('p.warn', { role: 'alert' })
  const take = use => () => {
    const next = { ...inputs, example: 'custom', json: area.value, edits: undefined }
    try { declare(next) } catch (error) { status.textContent = error instanceof SyntaxError ? L('JSON invalide : ', 'Invalid JSON: ') + error.message : error.message; return }
    use(next)
  }
  return h('div', h('h2', L('La déclaration, en texte', 'The declaration, as text')),
    h('p', L('Voici tout ce que le calcul sait de cette maison, avec la source de chaque valeur. Vous pouvez la modifier ou coller la vôtre : House, Drawing, Shell ou ShellDrawing.', 'This is everything the calculation knows about this house, with the source of each value. Edit it, or paste your own: House, Drawing, Shell or ShellDrawing.')),
    area, status,
    h('div.commit', h('button.primary', { type: 'button', disabled: full(), onclick: take(next => addColumn(next, { files: item.files })) }, L('Ajouter une colonne avec ce texte', 'Add a column with this text')),
      h('button.ghost', { type: 'button', onclick: take(next => changeColumn(target, next, L('Déclaration remplacée.', 'Declaration replaced.'))) }, L('Changer cette colonne elle-même', 'Change this column itself'))))
}

/** Your own weather files, for one column or for all of them. */
export function weatherPanel(item) {
  const column = item.kind === 'house' ? item : state.base, files = { ...column.files }
  let shell = false, site = ''
  try { const house = declare(column.inputs); shell = isShell(house) || isExpanded(house); site = siteText(siteOfDeclaration(house)) } catch { /* the column says why */ }
  const all = h('input', { type: 'checkbox', checked: true }), button = h('button.primary', { type: 'button' }, L('Calculer avec ces fichiers', 'Calculate with these files'))
  const ready = () => { button.disabled = !files.bc || !shell && !files.d }
  const pick = (key, label) => h('label.field', label, h('input', { type: 'file', accept: '.csv,text/csv', onchange: event => { files[key] = event.target.files[0]; ready() } }), files[key] ? h('small', files[key].name) : null)
  button.onclick = () => {
    setFiles(all.checked && houses().length > 1 ? houses() : [column], files, L('Vos fichiers météo sont utilisés.', 'Your weather files are in use.'))
    // The figure shows the run, and why it fails when a file does not suit.
    setFocus(state.figure, column.id)
  }
  ready()
  return h('div', h('h2', L('Vos fichiers météo', 'Your weather files')),
    h('p', L('Des fichiers .csv de 8 760 heures, pour le lieu de la maison : ', 'CSV files of 8,760 hours, for the place of the house: ') + site + '. ' + L('Ils restent sur cet appareil et ne sont pas enregistrés avec la feuille.', 'They stay on this device and are not saved with the sheet.')),
    pick('bc', L('Année Th-BC : besoins et consommations', 'Th-BC year: needs and consumption')), shell ? null : pick('d', L('Année Th-D : confort d’été', 'Th-D year: summer comfort')),
    houses().length > 1 ? h('label.check', all, L('pour toutes les colonnes calculées', 'for every calculated column')) : null,
    h('div.commit', button), h('p.ui', L('Pour revenir à la météo fournie, choisissez un climat à la ligne « Climat ».', 'To return to the bundled weather, choose a climate on the “Climate” line.')))
}

// ---- Keeping and sending ----------------------------------------------------------------------

/** The sheet as a table, unrounded, with the separators a spreadsheet in this language expects. */
export function table() {
  const french = language() === 'fr', separator = french ? ';' : ','
  const cell = value => {
    const text = typeof value === 'number' ? french ? String(value).replace('.', ',') : String(value) : String(value ?? '')
    // A leading sign that a spreadsheet would run as a formula is kept as text.
    return '"' + (typeof value === 'string' && /^[=+@-]/.test(value) ? ' ' : '') + text.replaceAll('"', '""') + '"'
  }
  const { columns } = state
  const lines = [['', L('Unité', 'Unit'), ...columns.map(nameOf)],
    ...figures().map(row => [row.label + (row.short ? ' (' + row.short + ')' : ''), row.unit, ...columns.map(item => valueIn(row, item))]).filter(line => line.slice(2).some(value => value !== undefined)),
    ...settings().map(setting => [setting.label, '', ...columns.map(item => {
      const read = item.kind === 'house' && setting.applies(item.inputs) ? setting.read(item.inputs) : undefined
      return read ? [read.text, read.real].filter(Boolean).join(' · ') : ''
    })]),
    [L('Résultats non certifiés, météo et moteur non réglementaires.', 'Results not certified, weather and engine not regulatory.')]]
  return lines.map(line => line.map(cell).join(separator)).join('\r\n')
}

let close
export function closeMenu() { const was = Boolean(close); close?.(); return was }

export function toggleMenu(button) {
  if (close) return close()
  const menu = el('menu'), outside = event => { if (!menu.contains(event.target) && !button.contains(event.target)) close() }
  close = () => {
    menu.hidden = true
    menu.replaceChildren()
    button.setAttribute('aria-expanded', 'false')
    document.removeEventListener('pointerdown', outside)
    close = undefined
    if (menu.contains(document.activeElement) || document.activeElement === document.body) button.focus({ preventScroll: true })
  }
  document.addEventListener('pointerdown', outside)
  button.setAttribute('aria-expanded', 'true')
  const status = h('p.warn', { role: 'alert' }), link = h('textarea', { rows: 3, readOnly: true, hidden: true, 'aria-label': L('Lien de la feuille', 'Link to the sheet') })
  const { studied } = state, { run } = studied, imported = state.columns.some(item => item.kind === 'file')
  const local = location.protocol === 'file:', canShare = houses().every(item => shareable(item.inputs))
  const act = (title, note, onclick, off) => h('button.item', { type: 'button', disabled: off, onclick: () => { try { onclick() } catch (error) { status.textContent = error.message } } }, h('strong', title), h('small', note))
  const done = (text, action) => () => { action(); close(); say(text) }
  const picker = h('input', { type: 'file', hidden: true, id: 'openFile', accept: '.xml,.json,application/json,text/xml', onchange: async event => {
    const file = event.target.files[0]
    if (!file) return
    status.textContent = ''
    try {
      const text = await file.text()
      openText(text, file.name)
      close?.()
    } catch (error) { status.textContent = error.message }
    event.target.value = ''
  } })
  const share = async () => {
    // A file address holds a private local path. Copy only the fragment when the page is opened from disk.
    link.value = (local ? '' : location.origin + location.pathname) + linkOf(state)
    link.hidden = false
    try {
      await navigator.clipboard.writeText(link.value)
      status.textContent = local ? L('Copié. Ajoutez ce texte à la fin de l’adresse de l’atelier, puis rechargez la page.', 'Copied. Append this text to the address of the studio, then reload the page.') : L('Lien copié.', 'Link copied.')
    } catch {
      link.select()
      status.textContent = L('Copiez le texte sélectionné.', 'Copy the selected text.')
    }
  }
  const panel = row => () => { close(); state.detail = undefined; emit('detail'); setFocus(row, studied.id) }
  const saved = L('Fichier préparé dans vos téléchargements.', 'File prepared in your downloads.')
  const record = observation()
  fill(menu,
    h('section', h('h3', L('Ouvrir', 'Open')), picker,
      act(L('Ouvrir un fichier…', 'Open a file…'), L('étude RE2020 (.xml), feuille enregistrée ou déclaration (.json)', 'RE2020 study (.xml), saved sheet or declaration (.json)'), () => picker.click()),
      act(L('Écrire une déclaration', 'Write a declaration'), L('tout ce que le calcul lit, en texte modifiable', 'everything the calculation reads, as editable text'), panel('@json')),
      act(L('Utiliser vos fichiers météo', 'Use your weather files'), L('deux années horaires en .csv', 'two hourly years in .csv'), panel('@weather'))),
    h('section', h('h3', L('Garder ou envoyer', 'Keep or send')),
      act(L('Copier le lien de cette feuille', 'Copy the link to this sheet'), canShare ? L('toutes les colonnes, recalculées à l’ouverture', 'every column, recalculated when opened') : L('indisponible : une colonne vient d’un fichier. Enregistrez la feuille.', 'unavailable: a column comes from a file. Save the sheet instead.'), share, !canShare),
      link,
      act(L('Enregistrer la feuille (.json)', 'Save the sheet (.json)'), imported ? L('la maison recalculée, sans les chiffres du fichier d’étude', 'the recalculated house, without the figures of the study file') : L('à rouvrir ici, sans vos fichiers météo', 'to reopen here, without your weather files'), done(saved, () => download('atelier-thbce', snapshot(state, false))))),
    h('section', h('h3', L('Exporter les chiffres', 'Export the figures')),
      act(L('Le tableau comparatif (.csv)', 'The comparison table (.csv)'), L('toutes les lignes, valeurs non arrondies', 'every line, unrounded values'), done(saved, () => download('atelier-thbce', table()))),
      act(L('La déclaration de la colonne (.json)', 'The declaration of the column (.json)'), nameOf(studied), done(saved, () => download('house', declare(studied.inputs)))),
      act(L('Le rapport annuel de la colonne (.json)', 'The annual report of the column (.json)'), run ? nameOf(studied) : L('après son calcul', 'once it is calculated'), done(saved, () => download('annual-study', { house: run.house, report: run.report,
        ...(state.reference ? { reference: { house: state.reference.house, report: state.reference.report }, changes: compare(state.reference.report, run.report) } : {}) })), !run),
      act(L('L’heure choisie (.json)', 'The selected hour (.json)'), record ? nameOf(studied) : L('ouvrez d’abord la vue « Une heure »', 'open the “One hour” view first'), done(saved, () => download('utc-hour-' + state.hour, { study: run.report.id, climate: run.report.climate, ...record })), !record)),
    status)
  menu.hidden = false
  menu.querySelector('.item').focus({ preventScroll: true })
}
