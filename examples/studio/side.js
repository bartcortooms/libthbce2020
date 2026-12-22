// Beside the picture: an experiment, then the house itself. On a phone each opens as a sheet from the bottom bar.
import { h, el, fill } from './dom.js'
import { L, n } from './i18n.js'
import { state, go, change, replace, keepAside, takeBack, reference } from './store.js'
import { groups, titles, shorts, choices, exacts, wordsFor } from './options.js'
import { figuresOf, mains, names, digits, tightest, ceilingOn } from './figures.js'
import { figuresFor, series } from './results.js'
import { calculate, seriesProgress } from './rank.js'
import { experiments, explain, moved } from './experiments.js'
import { importedBox } from './rsee.js'
import { phone, jumps } from './stage.js'

// ---- Experiments: predict, calculate, then see why
const testOf = id => experiments().find(item => item.id === id)
function begin(test) {
  keepAside()
  state.trial = { id: test.id, stage: 'ask' }
  go({ fig: test.fig, near: 0, side: 'after', delta: false, panel: '', sheet: phone() ? 'trial' : '' })
  replace(test.base)
}
function compute(test, guess) {
  state.trial = { id: test.id, stage: 'run', guess }
  replace({ ...test.base, ...test.change }, test.base)
}
const known = inputs => figuresFor(inputs)
/** The scale of a prediction: it reaches well past both the house and its ceiling, and never hints at the answer. */
function reach(from, limit) { const top = Math.max(from, limit ?? 0) * 1.45, size = 10 ** Math.floor(Math.log10(top)) / 2; return Math.ceil(top / size) * size }

let collapsed = false
try { collapsed = localStorage.getItem('studio.collapse') === 'yes' } catch { /* optional */ }
function experiment() {
  const { trial } = state, fig = state.fig === 'what' ? state.rank : state.fig
  const list = experiments(), test = trial ? testOf(trial.id) : list.find(item => item.fig === fig)
  const all = h('details.others', h('summary', L(`Les ${list.length} expériences`, `The ${list.length} experiments`)), h('div', mains.map(key => [h('h3', names()[key].short + ' · ' + names()[key].name), h('ul', list.filter(item => item.fig === key).map(item => h('li', h('button.link', { type: 'button', disabled: trial?.id === item.id, onclick: () => begin(item) }, item.title))))])))
  if (!trial) {
    const toggle = h('button.kind', { type: 'button', 'aria-expanded': String(!collapsed), onclick: () => {
      collapsed = !collapsed
      try { localStorage.setItem('studio.collapse', collapsed ? 'yes' : 'no') } catch { /* optional */ }
      renderSide()
      document.querySelector('#aside button.kind')?.focus({ preventScroll: true })
    } }, h('i', { 'aria-hidden': 'true' }, collapsed ? '▸ ' : '▾ '), L('Une expérience', 'An experiment'))
    return h('section.trial', phone() ? null : toggle, collapsed && !phone() ? null : [
      h('h2', test.title), h('p', test.ask), h('button.primary', { type: 'button', onclick: () => begin(test) }, L('Prédire, puis calculer', 'Predict, then calculate')), all])
  }
  const { metric } = test, meta = names()[metric], d = digits[metric], start = known(test.base), from = start?.values[metric], bound = start && ceilingOn(start, metric), limit = bound?.limit
  if (from === undefined) return h('section.trial', h('small.kind', L('Une expérience', 'An experiment')), h('h2', test.title), h('p', test.ask), h('p', L('La maison de départ se calcule…', 'The starting house is being calculated…')), all)
  const top = reach(from, limit), at = x => 100 * Math.min(1, x / top) + '%'
  if (trial.stage === 'done') {
    const { run, before } = state, guess = trial.guess, value = run.report[metric]?.value, { limit: max, over } = ceilingOn(figuresOf(run.report), metric), jump = test.look[1].jump
    // The scale of the question, unless the answer went past it.
    const wide = Math.max(top, value * 1.06), at = x => 100 * x / wide + '%'
    if (trial.touched || !before) return h('section.trial', h('h2', test.title), h('p', L('Vous avez changé la maison depuis : ce n’est plus le résultat de l’expérience. ', 'You have changed the house since: this is no longer the result of the experiment. '), state.busy || !before ? '' : moved(before, run)), h('button.primary', { type: 'button', onclick: () => begin(test) }, L('Refaire l’expérience', 'Run the experiment again')), all)
    const target = { near: 0, delta: false, ...test.look[1] }, there = state.fig === target.fig && state.near === target.near && state.delta === target.delta && (!target.period || state.period === target.period)
    const view = { ...target, jump: undefined }
    return h('section.trial.done', h('h2', test.title),
      h('div.answer', h('div.rule', { 'aria-hidden': 'true' }, h('i.value', { class: over ? 'over' : max === undefined ? 'plain' : '', style: { width: at(value) } }), max === undefined ? null : h('i.limit', { style: { left: at(max) } }), h('span.start', { style: { left: at(from) } }), guess === undefined ? null : h('span.guess', { style: { left: at(guess) } })),
        h('p', guess === undefined ? '' : [h('span.yours', L('Vous aviez dit ', 'You said ')), h('b', n(guess, d)), '. '], meta.short[0].toUpperCase() + meta.short.slice(1) + (metric === 'finalEnergy' ? L(' calculée : ', ' calculated: ') : L(' calculé : ', ' calculated: ')), h('b', n(value, d) + ' ' + meta.unit), n(from, d) === n(value, d) ? L(', comme avant.', ', as before.') : L(', au lieu de ', ', instead of ') + n(from, d) + '.')),
      h('p.why', explain(test, before, run)),
      there ? null : h('button.primary', { type: 'button', onclick: () => { go({ side: 'after', layer: '', sheet: '', ...view, hour: jump === undefined ? undefined : jumps(before, view.fig).at(jump === 'last' ? -1 : 0)[1] }) } }, test.look[0]),
      h('button.link.block', { type: 'button', onclick: takeBack }, state.aside ? L('Revenir à ma maison', 'Back to my house') : L('Revenir à la maison d’exemple', 'Back to the example house')), all)
  }
  if (trial.stage === 'run') return h('section.trial', h('h2', test.title), h('p', test.ask), h('button.primary', { type: 'button', disabled: true }, L('Calcul de l’année…', 'Calculating the year…')))
  const { guess } = trial, output = h('output', guess === undefined ? '?' : n(guess, d)), step = top > 5000 ? 100 : top > 500 ? 10 : 1
  const run = h('button.primary', { type: 'button', disabled: guess === undefined || state.busy, onclick: () => compute(test, trial.guess) }, L('Calculer l’année', 'Calculate the year'))
  const range = h('input#prediction', { type: 'range', class: guess === undefined ? 'untouched' : '', min: 0, max: top, step, value: guess ?? Math.round(from / step) * step, 'aria-label': L('Votre prédiction : ', 'Your prediction: ') + meta.name + ', ' + meta.unit, oninput: event => { trial.guess = event.target.valueAsNumber; range.className = ''; output.textContent = n(trial.guess, d); run.disabled = state.busy } })
  return h('section.trial', h('small.kind', L('Une expérience', 'An experiment')), h('h2', test.title), h('p', test.ask),
    h('div.bet', h('label', { for: 'prediction' }, metric === 'finalEnergy' ? L('Combien achètera-t-elle ? Faites glisser.', 'How much will it buy? Drag.') : L(`Où sera le ${meta.short} ? Faites glisser.`, `Where will ${meta.short} land? Drag.`)), output,
      h('div.rule.empty', h('i.value', { style: { width: at(from) } }), limit === undefined ? null : h('i.limit', { style: { left: at(limit) } }), range),
      h('div.landmarks', h('span', { class: from / top < 0.4 ? 'l' : '', style: { left: at(from) } }, L('aujourd’hui ', 'now ') + n(from, d)), limit === undefined ? null : h('span.l', { class: Math.abs(limit - from) / top < 0.45 && from < limit || limit / top > 0.6 ? 'below' : '', style: { left: at(limit) } }, bound.key === metric ? L('plafond ', 'ceiling ') : L('Cep,nr max ', 'Cep,nr limit '), n(limit, d)))),
    run, h('button.link.block', { type: 'button', disabled: state.busy, onclick: () => compute(test) }, L('Je ne sais pas, montrez-moi', 'I don’t know, show me')), all)
}

// ---- The house: every setting with its value, then one setting with its choices
function row(key, names, inputs) {
  const [words, value] = wordsFor(key, inputs), was = reference()?.inputs ?? state.before?.inputs, changed = was && JSON.stringify(wordsFor(key, was)) !== JSON.stringify([words, value])
  return h('button.setting', { type: 'button', 'data-key': 'set-' + key, class: changed ? 'changed' : '', onclick: () => go({ panel: key }) }, h('span', shorts()[key] ?? names[key]), h('b', words), h('small', key === 'system' ? '' : key === 'future' ? value.split(', ')[0] : value))
}
function house() {
  const { inputs } = state, names = titles(inputs), custom = inputs.example === 'custom'
  return h('section.house', h('h2', L('La maison', 'The house')), h('p', custom ? L('Cette maison vient d’une déclaration : ses valeurs se changent dans le texte.', 'This house comes from a declaration: its values are changed in the text.') : L('Changez un réglage : l’année est recalculée.', 'Change a setting: the year is calculated again.')),
    custom ? [importedBox(), h('button.second', { type: 'button', onclick: () => go({ sheet: 'json' }) }, L('Voir et modifier la déclaration', 'See and edit the declaration'))] : null,
    inputs.climate === 'csv' ? h('p.fileNote', L('Météo : vos fichiers. ', 'Weather: your files. '), h('button.link', { type: 'button', onclick: () => change({ climate: 'open' }) }, L('Reprendre la météo fournie', 'Use the bundled weather again'))) : null,
    groups(inputs).map(([title, list]) => h('div', h('h3', title), list.map(key => row(key, names, inputs)))))
}
function panel(key) {
  const { inputs, files } = state, name = titles(inputs)[key], list = choices(key, inputs), shown = ['example', 'filing'].includes(key) ? [] : mains
  const figures = list.map(item => figuresFor({ ...inputs, ...item.patch }, files)), missing = figures.filter(item => !item).length, fig = state.fig === 'what' ? state.rank : state.fig
  const known = shown.length > 0 && figures.some(Boolean), running = series.busy && series.name === key
  const cell = (item, k) => { const value = item?.values[k]; return h('span.cell', { class: (item && tightest(item, k).over ? 'over ' : '') + (k === fig ? 'on' : ''), title: !item || !tightest(item, k).over ? '' : tightest(item, k).key === 'cepNr' ? L('au-dessus du plafond Cep,nr', 'above the Cep,nr ceiling') : L('au-dessus du plafond', 'above the ceiling') }, value === undefined ? '–' : n(value, digits[k])) }
  const exact = exacts(key, inputs)
  return h('section.house.choose', h('button.back', { type: 'button', onclick: () => go({ panel: '' }) }, '‹ ' + L('La maison', 'The house')), h('h2', name),
    key === 'example' ? h('p', L('Une autre maison apporte ses équipements : ses chiffres ne se comparent pas à un seul réglage près.', 'Another house brings its own equipment: its figures do not differ by one setting only.')) : null,
    key === 'future' ? h('p', L('Le climat change la météo du calcul. Les plafonds restent ceux d’aujourd’hui.', 'The climate changes the weather of the calculation. The ceilings stay those of today.')) : null,
    key === 'turn' ? h('p', L('La maison tourne sur son terrain, plan et fenêtres compris.', 'The house turns on its plot, plan and windows included.')) : null,
    key === 'filing' ? h('p', L('Une enveloppe seule n’a pas de plafond sans la date du permis de construire.', 'A shell has no ceiling without the date of its building permit.')) : null,
    known ? [h('p', L('À droite, ce que chaque choix donne pour cette maison.', 'On the right, what each choice gives for this house.')), h('div.cellHead', { 'aria-hidden': 'true' }, shown.map(k => h('span', { class: k === fig ? 'on' : '' }, names()[k].short)))] : null,
    list.length ? h('div', { role: 'radiogroup', 'aria-label': name }, list.map((item, i) => { const [words, value] = item.words, data = figures[i]
      return h('button.option', { type: 'button', role: 'radio', 'data-key': key + item.id, class: known ? '' : 'bare', 'aria-checked': String(item.now), 'aria-label': [words, value, ...known && data ? shown.filter(k => data.values[k] !== undefined).map(k => names()[k].short + ' ' + n(data.values[k], digits[k])) : []].join(', '), onclick: () => { if (!item.now) change(item.patch) } },
        h('span.optionWords', h('b', words), h('small', value)), known ? shown.map(k => cell(data, k)) : null) })) : null,
    known && figures.some(item => item && shown.some(k => tightest(item, k).over)) ? h('small.foot', h('span.over', L('En rouge', 'In red')), L(' : au-dessus du plafond', ': above the ceiling'), figures.some(item => item?.over.cepNr) ? L(' (pour le Cep, le sien ou celui du Cep,nr).', ' (for Cep, its own or that of Cep,nr).') : '.') : null,
    shown.length && missing ? running ? seriesProgress() : h('button.second.wide', { type: 'button', disabled: state.busy, onclick: () => calculate(key, inputs, files) }, L(`Calculer l’effet de chaque choix (${missing} calcul${missing > 1 ? 's' : ''})`, `Calculate the effect of each choice (${missing} calculation${missing > 1 ? 's' : ''})`)) : null,
    exact.length ? h('div.exact', h('h3', L('Valeur exacte', 'Exact value')), exact.map(([field, min, max, step, unit, places, label]) => { const id = 'exact-' + field, output = h('output', { for: id }, n(inputs[field], places) + ' ' + unit)
      return h('div', h('label', { for: id }, label), output, h('input', { id, type: 'range', min, max, step, value: inputs[field], oninput: event => { output.textContent = n(event.target.valueAsNumber, places) + ' ' + unit }, onchange: event => change({ [field]: event.target.valueAsNumber }) })) })) : null,
    key === 'filing' ? h('div.exact', h('label', { for: 'exact-filing' }, L('Dépôt du permis', 'Permit filed on')), h('input#exact-filing', { type: 'date', min: '2022-01-01', value: inputs.filing, onchange: event => { const { value } = event.target; if (value === '' || value >= '2022-01-01') change({ filing: value }) } }), inputs.filing ? h('button.link', { type: 'button', onclick: () => change({ filing: '' }) }, L('Retirer la date', 'Remove the date')) : null) : null)
}

let last = '', lastOpen = '', cameFrom = 0, listAt = 0
export function renderSide() {
  const small = phone(), sheet = ['trial', 'house'].includes(state.sheet) ? state.sheet : '', open = small ? sheet : '', root = el('aside')
  document.body.dataset.sheet = open
  if (state.panel && ![...groups(state.inputs).flatMap(([, keys]) => keys), 'example'].includes(state.panel)) state.panel = ''
  const wasOpen = root.querySelector('details.others')?.open, at = root.scrollTop
  root.hidden = small && !open
  root.setAttribute('aria-label', L('Expérience et réglages', 'Experiment and settings'))
  fill(root, h('button.close', { type: 'button', onclick: () => go({ sheet: '', panel: '' }) }, L('Fermer', 'Close')),
    open === 'house' || state.panel && !small ? null : experiment(), open === 'trial' ? null : state.panel ? panel(state.panel) : house())
  const others = root.querySelector('details.others')
  if (others && wasOpen) others.open = true
  // A setting opens at its top, and the list comes back where it was left.
  if (!last && state.panel) listAt = at
  root.scrollTop = last === open + state.panel ? at : last && !state.panel && !open ? listAt : 0
  if (open && open !== last.slice(0, open.length)) requestAnimationFrame(() => (root.querySelector('.close') ?? root).focus({ preventScroll: true }))
  // The house stays in sight above the settings, and the page comes back to where it was.
  if (open && !lastOpen) { cameFrom = scrollY; requestAnimationFrame(() => open === 'house' ? scrollTo(0, 0) : el('tabs').scrollIntoView({ block: 'start' })) }
  if (!open && lastOpen && small) requestAnimationFrame(() => scrollTo(0, cameFrom))
  lastOpen = open
  last = open + state.panel
  const bar = (text, act) => h('button', { type: 'button', onclick: act }, text)
  fill(el('foot'), bar(L('Une expérience', 'An experiment'), () => go({ sheet: 'trial', panel: '' })), bar(L('Changer la maison', 'Change the house'), () => go({ sheet: 'house' })),
    state.fig === 'what' ? bar(L('Les images', 'The pictures'), () => go({ fig: state.rank })) : bar(L('Ce qui compte', 'What matters'), () => go({ fig: 'what', rank: state.fig })))
}
