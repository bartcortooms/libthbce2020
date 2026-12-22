// The top of the page: what the house achieves, what the visitor changed, and the three figures that open the pictures.
import { h, el, fill } from './dom.js'
import { L, n, signed, language, setLanguage } from './i18n.js'
import { state, go, change, undoAll, fromHere, takeBack, shown, reference, changes, draw, emit } from './store.js'
import { figuresOf, mains, names, digits, visible } from './figures.js'
import { figuresFor } from './results.js'
import { rows } from './rank.js'
import { ranked, choices } from './options.js'
import { caveats } from './changes.js'
import { climateShort } from './climates.js'
import { cityOf } from './weather.js'
import { houses } from './model.js'
import { experiments, houseOf } from './experiments.js'

const link = (text, act, title) => h('button.link', { type: 'button', onclick: act, title }, text)
export function renderTop() {
  fill(el('top'), h('p.brand', h('b', 'Atelier Th-BCE'), h('span', L('comprendre le calcul RE2020 sur une maison', 'understand the RE2020 calculation on one house'))),
    h('nav', { 'aria-label': L('Aide et fichiers', 'Help and files') }, link(L('Glossaire', 'Glossary'), () => go({ sheet: 'glossary' })), link(L('Fichiers', 'Files'), () => go({ sheet: 'files' })),
      h('div.seg', { role: 'group', 'aria-label': 'Langue · Language' }, ['fr', 'en'].map(code => h('button', { type: 'button', lang: code, 'aria-pressed': String(language() === code), title: code === 'fr' ? 'Français' : 'English', onclick: () => { setLanguage(code); emit('language') } }, code.toUpperCase())))))
}

/** Figures of the house on screen. Before the first year is there, those calculated with the page, if this is that house. */
const current = () => { const run = shown(); return run ? figuresOf(run.report) : figuresFor(state.inputs, state.files) }
const listed = words => words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + L(' et ', ' and ') + words.at(-1)

function title(item) {
  if (!item) return state.error ? L('Cette maison n’a pas pu être calculée', 'This house could not be calculated') : L('Calcul de la première année…', 'Calculating the first year…')
  const meta = names(), judged = [...mains, 'cepNr'].filter(key => item.limits[key] !== undefined), over = judged.filter(key => item.over[key]).map(key => meta[key].short)
  if (!judged.length) return L('Cette maison n’a pas de plafond à respecter ici', 'This house has no ceiling to respect here')
  const inputs = (shown() ?? state).inputs, future = inputs.climate === 'csv' || inputs.future === 'now' ? '' : climateShort()[inputs.future]
  const words = over.length ? L(`cette maison dépasse ${over.length > 1 ? 'ses plafonds' : 'son plafond'} ${listed(over.map(name => 'de ' + name))}`, `this house exceeds its ${listed(over)} ceiling${over.length > 1 ? 's' : ''}`)
    : judged.length === 1 ? L('cette maison passe sous son plafond de ', 'this house stays under its ceiling for ') + meta[judged[0]].short : L('cette maison passe sous ses plafonds thermiques', 'this house stays under its thermal ceilings')
  return future ? L(`Avec le ${future}, ${words}`, `With the ${future}, ${words}`) : words[0].toUpperCase() + words.slice(1)
}
function about() {
  const { inputs } = shown() ?? state, house = houses().find(([id]) => id === inputs.example)[1]
  return inputs.example === 'custom' ? L('Votre déclaration', 'Your declaration') : house + L(' à ', ' in ') + cityOf(inputs.zone)
}
export function renderVerdict() {
  const list = state.trial ? [] : changes(), before = state.before, comparing = before && state.run && before !== state.run
  const switcher = comparing ? h('div.seg', { role: 'group', 'aria-label': L('Maison montrée', 'House shown') }, [['before', L('Avant', 'Before')], ['after', L('Après', 'After')]].map(([side, label]) =>
    h('button', { type: 'button', 'aria-pressed': String((state.side === 'before') === (side === 'before')), onclick: () => go({ side }) }, label))) : null
  const notes = comparing ? caveats(before, state.run) : []
  const test = state.trial && experiments().find(item => item.id === state.trial.id)
  fill(el('verdict'), state.warning ? h('p.warning', state.warning, ' ', link(L('Fermer', 'Close'), () => { state.warning = ''; draw() })) : null, h('div.verdictLine', h('h1', title(current())), h('p', about() + '. ', L('Outil non officiel, sans valeur d’attestation. ', 'Unofficial tool, certifies nothing. '), link(L('Origine et limites', 'Origin and limits'), () => go({ sheet: 'origin' })))),
    test || state.aside ? h('div.asideLine', h('span', test ? [h('b', L('Expérience', 'Experiment')), L(' sur ', ' on ') + houseOf(test) + '.'] : [L('Ouvert : ', 'Open: '), h('b', state.aside.name), '.'], state.aside ? L(' Votre maison est gardée de côté.', ' Your own house is kept aside.') : ''),
      link(state.aside ? L('Revenir à ma maison', 'Back to my house') : L('Revenir à la maison d’exemple', 'Back to the example house'), takeBack), test && state.trial.stage === 'done' ? link(L('Garder celle-ci', 'Keep this one'), () => { state.trial = state.aside = undefined; draw() }) : null, test ? switcher : null) : null,
    list.length ? h('div.changes', h('ul', { 'aria-label': L('Vos changements', 'Your changes') }, list.map(item => h('li', { title: item.detail ?? '' }, h('b', item.label), ' ', item.text, h('button', { type: 'button', 'aria-label': L('Annuler : ', 'Undo: ') + item.label, title: L('Annuler ce changement', 'Undo this change'), onclick: () => change(item.back) }, '✕')))),
      switcher, list.length > 1 ? link(L('Tout annuler', 'Undo all'), undoAll) : null, comparing && !state.busy ? link(L('Repartir d’ici', 'Start from here'), fromHere, L('Les prochains écarts se mesureront depuis cette maison.', 'The next differences will be measured from this house.')) : null) : null,
    notes.length ? h('p.caveat', notes.join(' ')) : null)
}

function gauge(key, item, before) {
  const limit = item.limits[key], value = item.values[key], was = before?.values[key], top = Math.max((limit ?? value) * 1.25, value * 1.04, (was ?? 0) * 1.04, 1e-9), at = x => 100 * x / top + '%'
  if (key === 'cep' && !item.over.cep && item.over.cepNr) return gauge('cepNr', item, before)
  return h('span.gauge', { 'aria-hidden': 'true' }, h('i', { class: limit === undefined ? 'plain' : item.over[key] ? 'over' : '', style: { width: at(value) } }), was !== undefined && Math.abs(was - value) / top > 0.004 ? h('i.was', { style: { left: at(was) } }) : null, limit === undefined ? null : h('i.limit', { style: { left: at(limit) } }))
}
function standing(key, item) {
  const limit = item.limits[key], { unit } = names()[key], shell = (shown() ?? state).inputs.example === 'shell'
  if (limit === undefined) return h('span.standing', shell ? L('Plafond : donnez une date de permis', 'Ceiling: give a permit date') : L('Sans plafond ici', 'No ceiling here'))
  // Cep has a second ceiling, for its non-renewable part: a house can pass one and exceed the other.
  const second = key === 'cep' && !item.over.cep && item.over.cepNr
  return h('span.standing', { class: item.over[key] || second ? 'over' : '' }, h('b', item.over[key] || second ? L('Dépasse ', 'Exceeds ') : L('Sous ', 'Under ')),
    second ? L('le plafond Cep,nr de ', 'the Cep,nr ceiling of ') + n(item.limits.cepNr, 1) : L('le plafond de ', 'the ceiling of ') + n(limit, digits[key]), h('small', ' ' + unit))
}
/** The fourth tab carries a small version of its own picture: the reach of the settings on Bbio. */
function miniature() {
  const run = state.run, inputs = run?.inputs ?? state.inputs, files = run?.files ?? state.files, home = run ? figuresOf(run.report) : figuresFor(inputs, files), list = home ? rows('bbio', inputs, files, home).slice(0, 5) : []
  const whole = ranked(inputs).every(key => choices(key, inputs).every(item => figuresFor({ ...inputs, ...item.patch }, files)))
  if (!whole || list.length < 2) return [h('span.standing', ranked(inputs).length ? L('Chaque réglage de cette maison, classé par son effet', 'Every setting of this house, ranked by its effect') : L('Rien à régler sur cette maison', 'Nothing to set on this house'))]
  const top = Math.max(...list.map(row => row.high)), low = Math.min(...list.map(row => row.low))
  const runs = ranked(inputs).reduce((acc, key) => acc + choices(key, inputs).length - 1, 1)
  return [h('span.mini', { 'aria-hidden': 'true' }, list.map(row => h('i', { style: { left: 100 * (row.low - low) / (top - low) + '%', width: 100 * (row.high - row.low) / (top - low) + '%' } }))), h('span.standing', L(`${runs} années calculées, classées`, `${runs} years calculated, ranked`))]
}
export function renderTabs() {
  const item = current(), run = shown(), before = reference() && figuresOf(reference().report), meta = names(), order = [...mains, 'what']
  const tab = (key, ...inside) => h('button#tab-' + key + '.tab', { type: 'button', role: 'tab', class: key === 'what' ? 'what' : '', 'aria-selected': String(state.fig === key), 'aria-controls': 'stage', tabindex: state.fig === key ? 0 : -1,
    onclick: () => { go(key === 'what' ? { fig: key, rank: state.fig === 'what' ? state.rank : state.fig } : { fig: key }); if (matchMedia('(max-width: 1180px)').matches) el('tabs').scrollIntoView({ block: 'start' }) },
    onkeydown: event => { const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]; if (!by) return; event.preventDefault(); const next = order[(order.indexOf(key) + by + order.length) % order.length]; el('tab-' + next).click(); el('tab-' + next).focus() } }, inside)
  fill(el('tabs'), mains.map(key => {
    const { name, short, unit } = meta[key], value = item?.values[key], delta = before && value !== undefined && before.values[key] !== undefined ? visible(key, value - before.values[key]) : 0
    const label = h('span.tabName', name, h('small', short))
    if (value === undefined) return tab(key, label, h('span.standing', item || run ? L('Pas calculé pour cette maison', 'Not calculated for this house') : '…'))
    return tab(key, label, h('span.tabValue', h('b#value-' + key, n(value, digits[key])), delta ? h('em', { title: L('écart avec la maison de départ, en ', 'change from the starting house, in ') + unit }, signed(delta, Math.abs(delta) >= 100 ? 0 : digits[key])) : null), gauge(key, item, before), standing(key, item))
  }), tab('what', h('span.tabName', L('Ce qui compte le plus', 'What matters most')), miniature()))
}
