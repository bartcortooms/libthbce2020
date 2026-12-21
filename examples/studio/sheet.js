// The comparison sheet: one column per house, one line per figure and per characteristic of the house.
import { h, el, clamp, fill } from './dom.js'
import { L, n, signed, rich } from './i18n.js'
import { state, houses, against, addColumn, removeColumn, makeBase, openSheet, setFocus, setFrom, toggleRow, full, undo, MAX_COLUMNS } from './store.js'
import { defaults, sameHouse, massing } from './model.js'
import { settings, same, differences, columnName, houseLine, isExample } from './settings.js'
import { figures, valueIn, show } from './rows.js'
import { verdict, indicators } from './indicators.js'
import { questions } from './questions.js'
import { why } from './reasons.js'
import { drawHouse } from './house3d.js'
import { statement } from './rsee.js'
import { openOrigin } from './drawer.js'

export const nameOf = item => item.kind === 'file' ? L('Votre étude, chiffres du fichier', 'Your study, figures from the file')
  : columnName(item.inputs, item === state.base ? undefined : state.base.inputs)

// The figures of a study file are another engine's: a difference from them is neither good nor bad.
const way = (row, delta, from) => Math.abs(delta) < 0.5 * 10 ** -row.digits ? 'same' : !row.lower || from?.kind === 'file' ? 'plain' : delta < 0 ? 'down' : 'up'
const list = names => names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + L(' et ', ' and ') + names.at(-1)

// ---- The headline -----------------------------------------------------------------------------

/** The verdict in one sentence, counted from the runs. It never says more than the ceilings do. */
export function headline() {
  const study = state.columns.find(item => item.kind === 'file')
  if (study) return L('Votre étude, à côté de ce calcul', 'Your study, beside this calculation')
  const all = houses(), base = state.base, meta = indicators()
  if (all.length === 1 || !base.run) {
    if (base.status === 'error') return L('Cette maison n’a pas pu être calculée', 'This house could not be calculated')
    if (base.status === 'files') return L('Il manque les fichiers météo de cette maison', 'The weather files for this house are missing')
    if (!base.run) return L('Une maison, une année, heure par heure…', 'One house, one year, hour by hour…')
    const { judged, over } = verdict(base.run)
    const house = isExample(base.inputs) ? L('Cette maison d’exemple', 'This example house') : L('Cette maison', 'This house')
    if (!judged.length) return house + L(' n’a pas de plafond à comparer', ' has no ceiling to compare with')
    if (!over.length) return house + (judged.length === 1 ? L(' passe sous son plafond RE2020', ' stays under its RE2020 ceiling') : L(' passe sous ses plafonds RE2020', ' stays under its RE2020 ceilings'))
    const names = over.map(key => meta[key].short)
    return house + (names.length === 1 ? L(' dépasse son plafond RE2020 de ', ' exceeds its RE2020 ceiling for ') : L(' dépasse ses plafonds RE2020 de ', ' exceeds its RE2020 ceilings for ')) + list(names)
  }
  const runs = all.filter(item => item.run), judged = runs.filter(item => verdict(item.run).judged.length)
  const under = judged.filter(item => !verdict(item.run).over.length).length
  if (runs.length < all.length || judged.length < runs.length) return L(`${all.length} maisons côte à côte`, `${all.length} houses side by side`)
  return under === judged.length ? L(`Les ${under} maisons comparées passent sous leurs plafonds RE2020`, `All ${under} houses compared stay under their RE2020 ceilings`)
    : under === 0 ? L(`Les ${judged.length} maisons comparées dépassent au moins un plafond RE2020`, `All ${judged.length} houses compared exceed at least one RE2020 ceiling`)
      : under === 1 ? L(`Une des ${judged.length} maisons comparées passe sous ses plafonds RE2020`, `One of the ${judged.length} houses compared stays under its RE2020 ceilings`)
        : L(`${under} des ${judged.length} maisons comparées passent sous leurs plafonds RE2020`, `${under} of the ${judged.length} houses compared stay under their RE2020 ceilings`)
}

export function renderHead() {
  const study = state.columns.find(item => item.kind === 'file')
  const base = state.base, local = houses().some(item => item.inputs.climate === 'csv')
  fill(el('head'),
    h('h1', headline()),
    h('p.caveat', study ? h('span.studyLine', statement(study.study, base.inputs.climate === 'csv'), ' ') : null,
      h('span', rich(study ? L('Rien ici n’atteste d’une conformité. ', 'Nothing here certifies compliance. ')
        : local ? L('Vos fichiers météo, un moteur non officiel : rien ici n’atteste d’une conformité. ', 'Your weather files, an unofficial engine: nothing here certifies compliance. ')
          : isExample(base.inputs) ? L('La maison est un exemple, la [[teaching|météo]] n’est pas le fichier réglementaire, le moteur n’est pas officiel : rien ici n’atteste d’une conformité. ', 'The house is an example, the [[teaching|weather]] is not the regulatory file, the engine is not official: nothing here certifies compliance. ')
            : L('La [[teaching|météo]] n’est pas le fichier réglementaire, le moteur n’est pas officiel : rien ici n’atteste d’une conformité. ', 'The [[teaching|weather]] is not the regulatory file, the engine is not official: nothing here certifies compliance. '))),
      h('button.link', { type: 'button', onclick: openOrigin }, L('Origine et limites', 'Origin and limits'))))
}

export function renderNotice() {
  const { undo: last, notice } = state
  fill(el('notice'), notice ? h('span', notice) : null,
    last ? [h('span', last.label), h('button.ghost', { type: 'button', onclick: undo }, L('Annuler', 'Undo'))] : null)
}

// ---- Cells ------------------------------------------------------------------------------------

const focused = (row, item) => state.focus.row === row && state.focus.col === item.id

/** A cell is a button: choosing it explains it beside the sheet. */
function cell(row, item, cls, label, ...content) {
  const on = focused(row.id, item)
  return h('div', { role: 'cell', class: 'cell ' + cls.replaceAll('.', ' ') + (on ? ' focus' : ''), 'data-kind': item.kind },
    h('button', { type: 'button', 'data-key': row.id + '|' + item.id, 'aria-pressed': String(on), 'aria-label': nameOf(item) + L(' : ', ': ') + label, onclick: () => setFocus(row.id, item.id) },
      h('span.who', nameOf(item)), content))
}

function status(item) {
  if (item.status === 'busy') return h('span.state', { 'data-progress': item.id }, L('calcul… ', 'running… ') + n(100 * item.progress, 0) + ' %')
  if (item.status === 'files') return h('span.state', L('fichiers météo à choisir', 'choose the weather files'))
  if (item.status === 'error') return h('span.state.bad', L('calcul impossible', 'cannot be calculated'))
  return h('span.state', L('en attente', 'waiting'))
}

/** A figure against its ceiling. Every column of a line shares one scale, so the bars compare by eye. */
function gauge(value, limit, before, top, key) {
  const at = amount => clamp(100 * amount / top, 0, 100) + '%'
  return h('span.gauge', { 'aria-hidden': 'true', 'data-tone': limit ? limit.above ? 'over' : 'good' : 'plain' },
    h('i.fill', { style: { width: at(value) } }), key === 'dh' && limit ? h('i.low', { style: { left: at(350) } }) : null,
    limit ? h('i.max', { style: { left: at(limit.maximum) } }) : null, before !== undefined ? h('i.before', { style: { left: at(before) } }) : null)
}

function figureCell(row, item, scale) {
  const value = valueIn(row, item), reference = against(item)
  if (item.kind === 'house' && !item.run) return cell(row, item, 'figure', row.label, h('span.amount', '–'), status(item))
  if (value === undefined) {
    if (item.kind === 'file') return cell(row, item, 'figure.empty', L('non lu', 'not read'), h('span.state', L('non lu', 'not read')))
    const text = item.run.shell ? L('sans équipement, pas de calcul', 'no equipment, not calculated') : L('non calculable', 'not computable')
    return cell(row, item, 'figure.empty', why(item.run.report[row.id], item.run.shell).text, h('span.state', text))
  }
  const before = reference ? valueIn(row, reference) : undefined, delta = before === undefined ? undefined : value - before
  const limit = item.kind === 'file' ? item.study.last.report.fileResults.bbioMax && { maximum: item.study.last.report.fileResults.bbioMax, headroom: item.study.last.report.fileResults.bbioMax - value, above: value > item.study.last.report.fileResults.bbioMax }
    : scale.maxima.get(item)[row.id]
  const words = !limit ? L('sans plafond ici', 'no ceiling here') : limit.above ? L('dépasse de ', 'exceeds by ') + n(-limit.headroom, row.digits) + L(' le plafond de ', ' the ceiling of ') + n(limit.maximum, row.digits)
    : L('sous le plafond de ', 'under the ceiling of ') + n(limit.maximum, row.digits)
  return cell(row, item, 'figure', n(value, row.digits) + ' ' + row.unit + ', ' + words + (delta === undefined ? '' : ', ' + signed(delta, row.digits)),
    h('span.amount', n(value, row.digits), delta === undefined ? null : h('em', { 'data-way': way(row, delta, reference) }, way(row, delta, reference) === 'same' ? reference.kind === 'file' ? L('même valeur', 'same value') : L('inchangé', 'unchanged') : signed(delta, row.digits))),
    gauge(value, limit, before, scale.top, row.id),
    h('span.words', { 'data-tone': limit?.above ? 'over' : limit ? 'good' : 'plain' }, words),
    row.id === 'dh' && limit && !limit.above && value > 350 ? h('span.words', L('au-dessus du seuil de confort de 350', 'above the comfort threshold of 350')) : null)
}

function partCell(row, item) {
  const value = valueIn(row, item), reference = against(item), before = reference && valueIn(row, reference)
  if (value === undefined) return cell(row, item, 'part', item.kind === 'house' && !item.run ? L('en attente', 'waiting') : L('sans valeur', 'no value'), h('span.none', item.kind === 'house' && !item.run ? '…' : '–'))
  const delta = before === undefined ? undefined : value - before, kind = delta === undefined ? undefined : way(row, delta, reference)
  return cell(row, item, 'part', show(row, value) + ' ' + row.unit + (kind && kind !== 'same' ? ', ' + signed(delta, row.digits) : ''),
    h('b', show(row, value)), kind && kind !== 'same' ? h('em', { 'data-way': kind }, signed(delta, row.digits)) : null)
}

function settingCell(setting, item) {
  if (item.kind === 'file') return h('div.cell.setting.none', { role: 'cell' }, '')
  const read = setting.applies(item.inputs) ? setting.read(item.inputs) : undefined
  const equal = item !== state.base && same(setting, state.base.inputs, item.inputs)
  if (!read) return cell(setting, item, 'setting.none' + (equal ? '.equal' : ''), L('sans objet', 'not applicable'), h('span', '–'))
  if (equal) return cell(setting, item, 'setting.equal', L('identique', 'the same'), h('span', { title: L('comme la première maison', 'as in the first house') }, '='))
  return cell(setting, item, 'setting' + (item === state.base ? '' : '.differs'), read.text + ', ' + read.real, h('strong', read.text), read.real ? h('small', read.real) : null)
}

// ---- Lines ------------------------------------------------------------------------------------

function rowLabel(row, children) {
  const open = state.open.has(row.id)
  const text = [h('strong', row.label), row.figure && row.short ? h('abbr', row.short) : null,
    h('small', row.figure && row.judges ? row.judges + ' · ' + row.unit : row.unit)]
  return h('div.label', { role: 'rowheader' }, children.length
    ? h('button.expand', { type: 'button', 'aria-expanded': String(open), 'data-key': 'open|' + row.id, onclick: () => toggleRow(row.id) },
      h('i.chevron', { 'aria-hidden': 'true' }), h('span', text, row.level ? null : h('span.hint', open ? L('replier', 'fold') : L('ouvrir le détail', 'open the detail'))))
    : h('span', text))
}

function figureLines() {
  const rows = figures(), columns = state.columns, runs = houses().filter(item => item.run)
  const maxima = new Map(runs.map(item => [item, verdict(item.run).maxima]))
  const visible = row => {
    if (row.optional && !columns.some(item => Math.abs(valueIn(row, item) ?? 0) >= 0.5 * 10 ** -row.digits)) return false
    // The second primary-energy ceiling counts too: it shows itself as soon as a house exceeds it.
    if (row.id === 'cepNr' && runs.some(item => maxima.get(item).cepNr?.above)) return true
    for (let parent = row.parent; parent; parent = rows.find(item => item.id === parent).parent) if (!state.open.has(parent)) return false
    return true
  }
  return rows.filter(visible).map(row => {
    const children = rows.filter(item => item.parent === row.id)
    let cells
    if (row.figure) {
      const amounts = columns.flatMap(item => [valueIn(row, item), maxima.get(item)?.[row.id]?.maximum, item.kind === 'file' && row.id === 'bbio' ? item.study.last.report.fileResults.bbioMax : undefined]).filter(Number.isFinite)
      const scale = { top: Math.max(1e-9, ...amounts) * 1.12, maxima }
      cells = columns.map(item => figureCell(row, item, scale))
    } else cells = columns.map(item => partCell(row, item))
    return h('div.tr', { role: 'row', 'data-row': row.id, class: 'tr ' + (row.figure ? 'figures' : 'parts') + ' l' + row.level + (state.focus.row === row.id ? ' chosen' : '') }, rowLabel(row, children), cells)
  })
}

function settingLines() {
  const all = houses()
  return settings().filter(setting => all.some(item => setting.applies(item.inputs))).map(setting =>
    h('div', { role: 'row', 'data-row': setting.id, class: 'tr settings' + (state.focus.row === setting.id ? ' chosen' : '') },
      h('div.label', { role: 'rowheader' }, h('strong', setting.label)), state.columns.map(item => settingCell(setting, item))))
}

const hasPortrait = () => Boolean(state.base.run && massing(state.base.run.house))
/** The house itself at the head of its column: its shape and its windows, as declared. */
function portrait(item) {
  // A variant is drawn only when its drawing would differ.
  if (item !== state.base && ['example', 'bay', 'width', 'turn'].every(key => item.inputs[key] === state.base.inputs[key])) return hasPortrait() && h('div.portrait')
  const shape = massing(item.run?.house)
  if (!shape) return null
  try {
    const { svg } = drawHouse(shape, { azimuth: -34, label: '', paint: id => ({ label: '', selected: false, colour: id.startsWith('window') ? '#a9c6e6' : id.startsWith('roof') ? '#e3ded6' : '#f6f4f0' }), onHover() {}, onSelect() {}, onTurn() {} })
    svg.querySelector('.compass')?.remove()
    for (const node of [svg, ...svg.querySelectorAll('[tabindex]')]) for (const name of ['tabindex', 'role', 'aria-label', 'aria-pressed']) node.removeAttribute(name)
    svg.setAttribute('aria-hidden', 'true')
    return h('div.portrait', { inert: true }, svg)
  } catch { return null }
}

function heading(item) {
  const base = item === state.base, name = nameOf(item)
  const act = (text, action, label) => h('button.link', { type: 'button', 'data-key': label + '|' + item.id, 'aria-label': text + L(' : ', ': ') + name, onclick: action }, text)
  if (item.kind === 'file') return h('div.heading.file', { role: 'columnheader' }, h('strong', name),
    h('p', L('écrits par le logiciel du bureau d’études', 'written by the design office’s software')),
    h('div.acts', act(L('ce qui a été lu', 'what was read'), () => setFocus('@study', item.id), 'study')))
  const all = base ? [] : differences(state.base.inputs, item.inputs)
  // The closed-window value follows the glazing: it is the same change.
  const changes = all.some(change => change.id === 'glass') ? all.filter(change => change.id !== 'protectedU') : all
  // An imported study states its value in the text; the teaching houses state it under a plain word.
  const value = read => /\d/.test(read.text) && item.inputs.example === 'custom' ? read.text : read.real || read.text
  // Words both values share are said once: U = 0,22 → 0,15 W/(m²·K).
  const step = ({ from, to }) => {
    const before = value(from).split(' '), after = value(to).split(' ')
    const least = Math.min(before.length, after.length) - 1
    let first = 0, last = 0
    while (first < least && before[first] === after[first]) first++
    while (last < least - first && before.at(-1 - last) === after.at(-1 - last)) last++
    return before.slice(0, before.length - last).join(' ') + ' → ' + after.slice(first).join(' ')
  }
  const moved = changes.filter(change => change.from).map(change => change.label + L(' : ', ': ') + step(change))
  return h('div.heading', { role: 'columnheader', class: 'heading ' + (base ? 'base' : 'variant') },
    portrait(item), h('strong', name),
    h('p', base ? houseLine(item.inputs) : changes.length === 1 ? (changes[0].from && ['system', 'example', 'zone', 'future'].includes(changes[0].id) ? changes[0].to.real : changes[0].from ? step(changes[0]) : '')
      : h('span', { title: moved.join('\n') }, L(`${changes.length} lignes changées : `, `${changes.length} lines changed: `) + changes.map(change => change.label.toLowerCase()).join(', '))),
    h('div.acts', base ? [
      isExample(item.inputs) && state.columns.length === 1 ? null : act(isExample(item.inputs) ? L('tout recommencer', 'start again') : L('revenir à l’exemple', 'back to the example'), () => openSheet([{ inputs: defaults }], { label: L('Retour à la maison d’exemple.', 'Back to the example house.') }), 'reset')
    ] : [act(L('retirer', 'remove'), () => removeColumn(item, L('Colonne retirée.', 'Column removed.')), 'remove'),
      state.columns.some(other => other.kind === 'file') ? null : act(L('en faire la référence', 'compare from this one'), () => makeBase(item, L('Les écarts se lisent maintenant depuis cette maison.', 'Differences are now read from this house.')), 'base')]))
}

// ---- "What if…?" -------------------------------------------------------------------------------

function whatIf() {
  const { asked } = state, others = houses(), room = !full()
  const present = change => others.some(item => sameHouse(item.inputs, { ...asked.inputs, ...change }))
  const list = questions(asked.inputs).filter(item => !present(item.change)).slice(0, 6)
  const card = (key, title, detail, onclick) => h('li', h('button', { type: 'button', 'data-key': 'ask|' + key, onclick },
    h('span', title), h('small', detail)))
  return h('div.tr.band.ask', { role: 'row', 'data-row': '@ask' }, h('div', { role: 'cell' },
    h('div.askHead', h('h2', L('Et si… ?', 'What if…?')),
      h('p', room ? L('Chaque question ajoute une colonne : la même maison, une seule chose changée, l’année recalculée.', 'Each question adds a column: the same house, one thing changed, the year recalculated.')
        : L(`La feuille est pleine (${MAX_COLUMNS} colonnes). Retirez une colonne pour poser une autre question.`, `The sheet is full (${MAX_COLUMNS} columns). Remove a column to ask another question.`))),
    others.length > 1 && room ? h('div.askFrom', h('span', { id: 'askFrom' }, L('À partir de', 'Starting from')), h('div.segment', { role: 'group', 'aria-labelledby': 'askFrom' }, others.map(item =>
      h('button', { type: 'button', 'data-key': 'from|' + item.id, 'aria-pressed': String(item === asked), onclick: () => setFrom(item.id) }, nameOf(item))))) : null,
    room ? h('ul.askList', list.map(item => card(item.id, item.ask, item.detail, () => addColumn({ ...asked.inputs, ...item.change }, { files: asked.inputs.climate === 'csv' && !item.change.zone ? asked.files : undefined })))) : null,
    h('div.askMore',
      h('button.ghost', { type: 'button', 'data-key': 'ask|levers', onclick: () => setFocus('@levers', asked.id) }, L('Chercher ce qui compte le plus', 'Find what matters most')),
      h('span', L('ou choisissez une ligne de la maison, plus bas, pour la changer vous-même', 'or choose a line of the house, below, to change it yourself')),
      h('button.link', { type: 'button', 'data-key': 'ask|pairs', onclick: () => setFocus('@pairs', asked.id) }, L('Comparaisons toutes prêtes', 'Ready-made comparisons')))))
}

// ---- The whole sheet --------------------------------------------------------------------------

const band = (id, title, note) => h('div.tr.band', { role: 'row', 'data-row': id }, h('div', { role: 'cell' }, h('h2', title), note ? h('p', note) : null))

export function renderSheet() {
  const root = el('sheet'), count = state.columns.length
  const key = root.contains(document.activeElement) ? document.activeElement.dataset.key : undefined
  // The panel may live between two lines on a narrow page: take it out before the lines are replaced.
  const panel = el('panel')
  if (root.contains(panel)) el('work').append(panel)
  root.style.setProperty('--n', count)
  root.dataset.count = count
  root.toggleAttribute('data-portrait', hasPortrait())
  root.setAttribute('aria-label', L('Feuille de comparaison', 'Comparison sheet'))
  fill(root,
    h('div.tr.heads', { role: 'row', 'data-row': '@heads' }, h('div.corner', { role: 'columnheader' }, h('span', L('Une colonne par maison', 'One column per house'))), state.columns.map(heading)),
    band('@figures', L('Ce que la RE2020 juge', 'What RE2020 judges')),
    figureLines(), whatIf(),
    band('@house', L('La maison', 'The house'), L('Choisissez une ligne pour la changer.', 'Choose a line to change it.')),
    settingLines())
  // A question that became a column is gone: the reader goes on from the chosen cell of that column.
  const named = value => [...root.querySelectorAll('[data-key]')].find(node => node.dataset.key === value)
  if (key) (named(key) ?? named(state.focus.row + '|' + state.focus.col))?.focus({ preventScroll: true })
}

/** Follow a running column without redrawing the sheet. */
export function renderProgress(item) {
  for (const node of el('sheet').querySelectorAll('[data-progress]')) if (node.dataset.progress === item.id) node.textContent = L('calcul… ', 'running… ') + n(100 * item.progress, 0) + ' %'
}

/** Arrow keys walk the cells, as in any table of figures. */
export function walk(event) {
  const step = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[event.key]
  const button = event.target.closest?.('.cell > button')
  if (!step || !button) return
  const rows = [...el('sheet').querySelectorAll('.tr')].map(line => [...line.querySelectorAll('.cell > button')]).filter(line => line.length)
  const at = rows.findIndex(line => line.includes(button)), across = rows[at].indexOf(button)
  const line = rows[at + step[0]]
  const target = line?.[Math.min(line.length - 1, across + step[1])]
  if (!target) return
  event.preventDefault()
  target.focus()
}
