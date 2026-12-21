// The frame around the views: header, method rail, indicator gauges and the side drawer.
import { compare, distancesToMaxima } from '../../dist/index.js'
import { h, s, el, clamp } from './dom.js'
import { L, language, setLanguage, n, signed, rich } from './i18n.js'
import { state, on, emit, setLevel, setView, setInputs, pin, selectHour } from './store.js'
import { define, termKeys } from './glossary.js'
import { lessons } from './lessons.js'
import { guide, showStart, evidence } from './guide.js'
import { studiesContent } from './studies.js'
import { traceContent } from './trace.js'
import { leversContent } from './levers.js'

export const computed = measure => measure?.status === 'computed'

const mark = () => s('svg', { viewBox: '0 0 40 40', width: 30, height: 30, 'aria-hidden': 'true' },
  s('path', { d: 'M5 19 20 6l15 13v15H5z', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
  s('path', { d: 'M12.5 26.5h15M12.5 26.5 20 17l7.5 9.5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }),
  [[12.5, 26.5], [20, 17], [27.5, 26.5]].map(([cx, cy]) => s('circle', { cx, cy, r: 2.4, fill: 'currentColor' })))

export const levels = () => [
  [1, L('Découvrir', 'Discover'), L('Pour comprendre les ordres de grandeur, sans équations.', 'Orders of magnitude, no equations.')],
  [2, L('Concevoir', 'Design'), L('Les chiffres par élément, par mois et par usage.', 'Figures per element, month and use.')],
  [3, L('Méthode', 'Method'), L('Les équations, les nœuds et les renvois à l’annexe III.', 'Equations, nodes and references to Annexe III.')]
]

export function renderHeader() {
  const segment = h('div.segment', { role: 'group', 'aria-label': L('Niveau de lecture', 'Reading level') },
    levels().map(([level, label, hint]) => h('button', { type: 'button', title: hint, 'aria-pressed': String(state.level === level),
      onclick: () => setLevel(level) }, label)))
  const tongue = h('div.segment.tongue', { role: 'group', 'aria-label': L('Langue', 'Language') },
    ['fr', 'en'].map(code => h('button', { type: 'button', 'aria-pressed': String(language() === code), lang: code,
      onclick: () => { setLanguage(code); emit('language') } }, code.toUpperCase())))
  const menu = h('details.menu')
  const item = (label, hint, action) => h('button', { type: 'button', role: 'menuitem', onclick: () => { menu.open = false; action() } }, h('strong', label), h('span', hint))
  menu.append(h('summary.ghost', L('Guide', 'Guide')),
    h('div.menuList', { role: 'menu' },
      item(L('Visite guidée', 'Guided tour'), L('Les six vues, pas à pas', 'The six views, step by step'), () => { state.lesson = undefined; renderNotice(); showStart(); setView('house') }),
      item(L('Expériences', 'Experiments'), L('Prédire, puis vérifier', 'Predict, then check'), () => openDrawer('lessons')),
      item(L('Que changer ?', 'What to change?'), L('Les pistes qui aideraient le plus', 'The options that would help most'), () => openDrawer('levers')),
      item(L('Études', 'Studies'), L('Enregistrer, rouvrir, partager', 'Save, reopen, share'), () => openDrawer('studies')),
      item(L('Glossaire', 'Glossary'), L('Les mots de la RE2020', 'The words of RE2020'), () => openDrawer('glossary'))))
  menu.addEventListener('keydown', event => { if (event.key === 'Escape') { menu.open = false; menu.querySelector('summary').focus() } })
  el('top').replaceChildren(
    h('div.brand', mark(), h('div', h('strong', 'Atelier Th-BCE'),
      h('span', L('Outil d’étude de la méthode de calcul RE2020', 'A study tool for the RE2020 calculation method')))),
    h('div.tools', menu, segment, tongue))
}
document.addEventListener('click', event => {
  for (const menu of document.querySelectorAll('details.menu[open]')) if (!menu.contains(event.target)) menu.open = false
})

// A newcomer reads plain words. From the design level up, the rail names the calculation behind each view.
export const viewMeta = () => {
  const plain = state.level === 1
  return {
    house: [L('Enveloppe', 'Envelope'), L('La maison', 'The house'), L('Par où la chaleur s’échappe-t-elle ?', 'Where does the heat escape?')],
    year: [L('Climat', 'Climate'), L('L’année', 'The year'), L('8 760 heures d’un seul regard', '8,760 hours at a glance')],
    balance: [plain ? L('Besoins', 'Needs') : 'Th-B', L('Le bilan', 'The balance'), plain ? L('Chauffer, rafraîchir, éclairer : que demande la maison ?', 'Heating, cooling, lighting: what does the house ask for?') : L('De quoi le Bbio est-il fait ?', 'What is Bbio made of?')],
    hour: [plain ? L('Besoins', 'Needs') : 'Th-B', L('L’heure', 'The hour'), plain ? L('Une heure dans la maison', 'One hour inside the house') : L('Trois nœuds, un équilibre', 'Three nodes, one balance')],
    summer: [plain ? L('Confort', 'Comfort') : 'Th-D', L('L’été', 'Summer'), L('Quand fait-il trop chaud ?', 'When is it too hot?')],
    energy: [plain ? L('Consommations', 'Consumption') : 'Th-C', L('L’énergie', 'Energy'), plain ? L('Du besoin à la facture d’énergie', 'From need to energy bought') : L('Du besoin au Cep', 'From need to Cep')],
    compare: [L('Variante', 'Variant'), L('Comparer', 'Compare'), L('Que change la variante ?', 'What changed?')]
  }
}

export function renderRail() {
  const meta = viewMeta()
  const shell = state.run?.shell
  el('rail').replaceChildren(
    h('ol', Object.entries(meta).map(([id, [tag, title, question]]) => {
      const off = shell && (id === 'summer' || id === 'energy')
      return h('li', h('button', { type: 'button', 'aria-current': state.view === id ? 'page' : undefined, disabled: off,
        title: off ? L('Une enveloppe seule n’a ni Th-D ni Th-C.', 'A shell has no Th-D or Th-C.') : undefined,
        onclick: () => setView(id) }, h('small', tag), h('strong', title), h('span', question)))
    })),
    h('p.railNote', rich(state.level === 1
      ? L('Les vues suivent l’ordre du calcul : la météo, la maison, ses besoins, le confort d’été, puis les consommations.', 'The views follow the order of the calculation: weather, house, needs, summer comfort, then consumption.')
      : L('Le calcul suit cet ordre : le [[teaching|climat]], l’enveloppe, les besoins [[thb|Th-B]], l’inconfort [[thd|Th-D]], puis les consommations [[thc|Th-C]].',
        'The calculation runs in this order: the [[teaching|climate]], the envelope, [[thb|Th-B]] needs, [[thd|Th-D]] discomfort, then [[thc|Th-C]] consumption.'))))
}

// [label, glossary term, unit, view, digits, acronym]. The acronym stays visible at every level so the
// plain name and the regulatory name are learnt together.
const gaugeMeta = () => {
  const plain = state.level === 1
  return {
    bbio: [plain ? L('Besoin du bâti', 'Fabric need') : 'Bbio', 'bbio', L('points', 'points'), 'balance', 1, 'Bbio'],
    dh: [plain ? L('Inconfort d’été', 'Summer discomfort') : 'DH', 'dh', '°C·h', 'summer', 0, 'DH'],
    cep: [plain ? L('Énergie primaire', 'Primary energy') : 'Cep', 'cep', L('kWhep/m²·an', 'kWhep/m²·yr'), 'energy', 1, 'Cep'],
    cepNr: [plain ? L('Énergie non renouvelable', 'Non-renewable energy') : 'Cep,nr', 'cepnr', L('kWhep/m²·an', 'kWhep/m²·yr'), 'energy', 1, 'Cep,nr'],
    finalEnergy: [plain ? L('Énergie achetée', 'Energy bought') : L('Énergie finale', 'Final energy'), 'final', L('kWh/an', 'kWh/yr'), 'energy', 0, '']
  }
}

export function renderGauges() {
  const root = el('gauges')
  const run = state.run
  if (!run) return root.replaceChildren()
  const { report } = run
  const reference = state.reference && state.reference !== run ? state.reference.report : undefined
  const maxima = distancesToMaxima(report)
  const deltas = reference ? compare(reference, report).changes : {}
  const meta = gaugeMeta()
  const plain = state.level === 1
  // Cep,nr repeats Cep for a newcomer. It appears from the design level up.
  const shown = Object.keys(meta).filter(key => (!run.shell || key === 'bbio') && !(plain && key === 'cepNr'))
  const cards = shown.map(key => {
    const [label, term, unit, , digits, acronym] = meta[key]
    const measure = report[key]
    const head = h('div.gHead', h('button.term', { type: 'button', 'data-term': term }, label), h('span', plain ? acronym : unit))
    if (!computed(measure)) {
      const reason = measure?.status === 'unsupported' ? measure.reasons.map(r => r.message).join(' ')
        : measure?.error?.message ?? L('Non calculé pour cette déclaration.', 'Not computed for this declaration.')
      return h('article.gauge.missing', { title: reason }, head, h('strong', '–'),
        h('p', measure?.status === 'unsupported' ? L('Hors périmètre', 'Out of scope') : L('Indisponible', 'Unavailable')))
    }
    const limit = maxima[key]
    const before = computed(reference?.[key]) ? reference[key].value : undefined
    const top = Math.max(measure.value, limit?.maximum ?? 0, before ?? 0) * 1.12 || 1
    const pct = value => clamp(100 * value / top, 0, 100) + '%'
    const tone = limit ? (limit.above ? 'over' : 'good') : 'plain'
    const bar = h('div.gBar', { 'aria-hidden': 'true' },
      h('i.fill', { style: { width: pct(measure.value) } }),
      key === 'dh' && limit ? h('i.low', { style: { left: pct(350) }, title: '350 °C·h' }) : null,
      limit ? h('i.max', { style: { left: pct(limit.maximum) } }) : null,
      before !== undefined ? h('i.ref', { style: { left: pct(before) } }) : null)
    const verdict = limit
      ? h('p.verdict', (plain ? L('plafond ', 'ceiling ') : 'max ') + n(limit.maximum, digits) + ' · ', h('b', limit.above
        ? L('dépassé de ', 'exceeded by ') + n(-limit.headroom, digits) : L('marge de ', 'headroom ') + n(limit.headroom, digits)))
      : h('p.verdict', key === 'finalEnergy' ? L('achats au compteur, sans plafond', 'metered purchases, no ceiling') : L('sans plafond déclaré', 'no declared ceiling'))
    const delta = before !== undefined && deltas[key]
      ? h('p.delta', { 'data-way': deltas[key].delta < 0 ? 'down' : deltas[key].delta > 0 ? 'up' : 'same' },
        'Δ ' + signed(deltas[key].delta, digits) + L(' vs réf. ', ' vs ref. ') + n(before, digits))
      : null
    return h('article.gauge', { 'data-tone': tone, tabindex: 0, role: 'button',
      'aria-label': label + ' ' + n(measure.value, digits) + ' ' + unit + ' · ' + L('Voir le calcul', 'See calculation'),
      title: L('Déplier le calcul', 'Explore calculation'),
      onclick: event => { if (!event.target.closest('.term')) openDrawer('trace', key) },
      onkeydown: event => { if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); openDrawer('trace', key) } } },
    head, h('strong', n(measure.value, digits), plain ? h('small', ' ' + unit) : null), bar, verdict, delta)
  })
  if (run.shell && computed(report.bbio)) {
    const parts = report.bbio.detail.components
    for (const [label, value] of [[L('Chauffage', 'Heating'), parts.heatingNeeds], [L('Refroidissement', 'Cooling'), parts.coolingNeeds], [L('Éclairage', 'Lighting'), parts.lightingNeeds]])
      cards.push(h('article.gauge', { 'data-tone': 'plain' }, h('div.gHead', h('span.name', L('Besoin · ', 'Need · ') + label), h('span', L('kWh/m²·an', 'kWh/m²·yr'))),
        h('strong', n(value, 1)), h('p.verdict', L('équipement conventionnel', 'conventional equipment'))))
  }
  root.replaceChildren(...cards)
  root.dataset.count = cards.length
  // The same figures on one line, shown once the full strip has scrolled away.
  el('mini').replaceChildren(h('div.miniBar', { 'aria-hidden': 'true' }, shown.filter(key => computed(report[key])).map(key => {
    const [label, , , , digits, acronym] = meta[key]
    const limit = maxima[key]
    return h('button', { type: 'button', tabindex: -1, 'data-tone': limit ? (limit.above ? 'over' : 'good') : 'plain', onclick: () => openDrawer('trace', key) },
      h('span', acronym || label), h('b', n(report[key].value, digits)), limit ? h('i', limit.above ? '▲' : '✓') : null)
  })))
  checkMini()
}
function checkMini() {
  const stage = el('stage'), gauges = el('gauges')
  const edge = gauges.getBoundingClientRect().bottom - stage.getBoundingClientRect().top
  // The bar is about as tall as the sliver of the strip it replaces.
  el('mini').dataset.shown = String(edge < 36 && gauges.childElementCount > 0)
}
el('stage').addEventListener('scroll', checkMini, { passive: true })
addEventListener('scroll', checkMini, { passive: true })

// The drawer holds the glossary, the guided experiments and a single definition.
let drawerMode, drawerKey, returnFocus
export function renderWelcome() { guide(() => openDrawer('lessons'), () => openDrawer('levers')) }

export function renderBasis() {
  const report = state.run?.report
  const label = !report ? L('Préparation', 'Preparing') : report.climate.kind === 'provided'
    ? L('CSV locaux', 'Local CSV') : L('Météo fictive', 'Synthetic weather')
  const root = el('basis')
  root.dataset.pending = String(state.busy || !!state.error)
  const text = label + (report ? ' · ' + report.climate.location.zone : '')
  if (root.dataset.label !== text || root.lang !== language()) {
    root.lang = language()
    root.dataset.label = text
    root.replaceChildren(h('button.link', { type: 'button', onclick: () => openDrawer('evidence') },
      text, h('span', ' · ' + L('Étude non certifiée', 'Teaching use only') + ' ⓘ')),
    h('span.runStatus', { role: 'status' }),
    h('button.link.leverDoor', { type: 'button', onclick: () => openDrawer('levers') }, L('Que changer ?', 'What to change?')),
    h('button.link.editToggle', { type: 'button', onclick: () => el('panel').scrollIntoView() }, L('Modifier', 'Edit')))
  }
  root.querySelector('.runStatus').textContent = state.error
    ? (report ? L('Résultat précédent · ', 'Previous result · ') : '') + state.error
    : state.busy ? L('Calcul… ', 'Calculating… ') + Math.round(100 * state.progress) + ' %'
      : L('Cliquez sur une valeur pour voir le calcul', 'Select a value to trace it')
}
export function openDrawer(mode, key) {
  drawerMode = mode
  drawerKey = key
  const root = el('drawer')
  if (root.hidden) returnFocus = document.activeElement
  const close = () => {
    root.hidden = true
    drawerMode = undefined
    returnFocus?.focus({ preventScroll: true })
  }
  const head = title => h('header', h('h2', title), h('button.ghost', { type: 'button', onclick: close, 'aria-label': L('Fermer', 'Close') }, '✕'))
  let body
  if (mode === 'trace') {
    body = [head(gaugeMeta()[key][0]), ...traceContent(key, close)]
  } else if (mode === 'studies') {
    body = [head(L('Études', 'Studies')), studiesContent(close)]
  } else if (mode === 'levers') {
    body = [head(L('Que changer ?', 'What to change?')), leversContent(close)]
  } else if (mode === 'evidence') {
    body = [head(L('Origine des résultats', 'About these results')), evidence()]
  } else if (mode === 'predict') {
    const lesson = lessons().find(item => item.id === key)
    const start = prediction => { close(); startLesson({ ...lesson, prediction }) }
    body = [head(lesson.title), h('p.lede', lesson.question),
      h('h3', L('Votre prédiction', 'Your prediction') + ' · ' + gaugeMeta()[lesson.metric][0]),
      h('div.forecast', [-1, 0, 1].map((value, i) => h('button.ghost', { type: 'button', onclick: () => start(value) },
        [L('Baisse', 'Lower'), L('Stable', 'Unchanged'), L('Hausse', 'Higher')][i]))),
      h('button.link', { type: 'button', onclick: () => start(undefined) }, L('Calculer sans prédiction', 'Run without predicting')),
      h('button.link', { type: 'button', onclick: () => openDrawer('lessons') }, L('Autres expériences', 'Other experiments'))]
  } else if (mode === 'term') {
    const entry = define(key)
    if (!entry) return
    body = [head(entry.title), h('div.def', h('p', entry.body)),
      h('button.link', { type: 'button', onclick: () => openDrawer('glossary') }, L('Tout le glossaire', 'Whole glossary'))]
  } else if (mode === 'glossary') {
    body = [head(L('Glossaire', 'Glossary')),
      h('p.lede', L('Les mots de la RE2020, dans l’ordre où on les rencontre.', 'The words of RE2020, in the order you meet them.')),
      h('dl', termKeys.map(term => { const entry = define(term); return [h('dt', entry.title), h('dd', entry.body)] }))]
  } else {
    body = [head(L('Expériences guidées', 'Guided experiments')),
      h('p.lede', L('Chaque expérience calcule une maison de référence, l’épingle, change une seule chose et vous dit où regarder.',
        'Each experiment runs a reference house, pins it, changes one thing and tells you where to look.')),
      h('ol.lessons', lessons().map(lesson => h('li', h('h3', lesson.title), h('p', lesson.question),
        h('button.primary', { type: 'button', onclick: () => openDrawer('predict', lesson.id) }, L('Essayer', 'Try it')))))]
  }
  root.replaceChildren(h('div.sheet', { role: 'dialog', 'aria-modal': 'false' }, body), h('div.scrim', { onclick: close }))
  root.hidden = false
  root.querySelector('button')?.focus()
}
export function refreshDrawer(runChanged = false) {
  if (!drawerMode || el('drawer').hidden) return
  if (runChanged && !['trace', 'evidence', 'levers'].includes(drawerMode)) return
  if (drawerMode === 'trace' && !computed(state.run?.report[drawerKey])) {
    el('drawer').hidden = true
    return
  }
  openDrawer(drawerMode, drawerKey)
}

document.addEventListener('click', event => {
  const term = event.target.closest?.('.term[data-term]')
  if (term) openDrawer('term', term.dataset.term)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !el('drawer').hidden) el('drawer').querySelector('header button').click()
})

function startLesson(lesson) {
  state.lesson = { ...lesson, stage: 'base' }
  state.reference = undefined
  setInputs({ ...lesson.base }, true)
  renderNotice()
}
on('run', () => {
  const lesson = state.lesson
  if (!lesson) return
  if (lesson.stage === 'base') {
    pin()
    lesson.baseRun = state.run
    lesson.stage = 'variant'
    setInputs({ ...lesson.base, ...lesson.change }, true)
  } else if (lesson.stage === 'variant') {
    lesson.changedRun = state.run
    lesson.stage = 'done'
    emit('lessonView', lesson)
    setView(lesson.view)
    if (lesson.hour !== undefined) selectHour(lesson.hour)
    // Bring the result to the top once the frame has settled; the compact bar keeps the indicators in sight.
    requestAnimationFrame(() => {
      const stage = el('stage')
      stage.scrollTop += el('gauges').getBoundingClientRect().bottom - stage.getBoundingClientRect().top - 30
      checkMini()
    })  }
  renderNotice()
})

function outcome({ metric, prediction, baseRun, changedRun }) {
  const meta = gaugeMeta()
  const [label, , unit, , digits] = meta[metric]
  const before = baseRun.report[metric], after = changedRun.report[metric]
  if (!computed(before) || !computed(after)) return null
  const delta = after.value - before.value
  const verdict = prediction === undefined ? '' : prediction === Math.sign(Math.abs(delta) < 0.5 * 10 ** -digits ? 0 : delta)
    ? L('Prévision juste. ', 'You predicted it. ') : L('Résultat différent. ', 'A different outcome. ')
  // The other indicators moved too: show them, so one number is never read alone.
  const others = Object.keys(meta).filter(key => key !== metric && !(state.level === 1 && key === 'cepNr') && computed(baseRun.report[key]) && computed(changedRun.report[key]))
    .map(key => [meta[key][0], changedRun.report[key].value - baseRun.report[key].value, meta[key][4]])
    .filter(([, change, places]) => Math.abs(change) >= 0.5 * 10 ** -places)
  return h('div.outcome', h('strong', verdict + label + '  ' + n(before.value, digits) + ' → ' + n(after.value, digits) + ' ' + unit),
    others.length ? h('span.also', L('Aussi : ', 'Also: ') + others.map(([name, change, places]) => name + ' ' + signed(change, places)).join(' · ')) : null)
}

export function renderNotice() {
  const root = el('notice')
  const lesson = state.lesson
  if (!lesson) return root.replaceChildren()
  const fresh = lessons().find(item => item.id === lesson.id) ?? lesson
  const done = lesson.stage === 'done'
  const settled = done && state.reference === lesson.baseRun && state.run === lesson.changedRun
  root.replaceChildren(h('aside.lesson',
    h('div', h('small', L('Expérience', 'Experiment')), h('h2', fresh.title),
      settled ? outcome(lesson) : null,
      done && fresh.why ? h('p.why', rich(fresh.why)) : null,
      done ? h('details', { open: !fresh.why }, h('summary', L('Où regarder', 'Where to look')), h('p', rich(fresh.look)))
        : h('p', lesson.stage === 'base' ? L('Calcul de la maison de référence…', 'Running the reference house…') : L('Calcul de la variante…', 'Running the variant…')),
      done ? h('div.row', h('button.ghost', { type: 'button', onclick: () => setView('compare') }, L('Comparer côte à côte', 'Compare side by side')),
        h('button.ghost', { type: 'button', onclick: () => openDrawer('lessons') }, L('Autre expérience', 'Another experiment'))) : null),
    h('button.ghost', { type: 'button', onclick: () => { state.lesson = undefined; renderNotice() } }, L('Terminer', 'Finish'))))
}

export function renderLegal() {
  // Each view holds more than the current level shows. Say so, and offer the step up.
  const deeper = state.level === 3 ? null : h('aside.door',
    h('p', state.level === 1
      ? L('Cette vue va plus loin. Le niveau Concevoir ajoute le détail par élément, par mois et par usage. Le niveau Méthode ajoute les équations avec les nombres de l’heure, les conductances et les renvois à l’annexe III.',
        'This view goes further. The Design level adds detail per element, month and use. The Method level adds the equations with the numbers of the hour, the conductances and references to Annexe III.')
      : L('Le niveau Méthode ajoute à cette vue les équations avec les nombres de l’heure, les conductances, les résidus et les renvois à l’annexe III.',
        'The Method level adds to this view the equations with the numbers of the hour, the conductances, residuals and references to Annexe III.')),
    h('div.row', state.level === 1 ? h('button.ghost', { type: 'button', onclick: () => setLevel(2) }, L('Passer à Concevoir', 'Switch to Design')) : null,
      h('button.ghost', { type: 'button', onclick: () => setLevel(3) }, L('Passer à Méthode', 'Switch to Method'))))
  el('legal').replaceChildren(...[deeper, h('p', rich(L('Outil d’étude indépendant. Les maisons d’exemple et le [[teaching|climat d’étude]] sont inventés. Les résultats servent à comprendre la méthode et ne peuvent pas attester d’une conformité RE2020.',
    'Independent study tool. The example houses and the [[teaching|teaching climate]] are invented. Results are for understanding the method and cannot certify RE2020 compliance.')))].filter(Boolean))
}
