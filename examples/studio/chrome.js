// The frame around the views: header, method rail, indicator gauges and the side drawer.
import { compare, distancesToMaxima } from '../../dist/index.js'
import { h, s, el, clamp } from './dom.js'
import { L, language, setLanguage, n, signed, rich } from './i18n.js'
import { state, on, emit, setLevel, setView, setInputs, pin, selectHour } from './store.js'
import { define, termKeys } from './glossary.js'
import { lessons } from './lessons.js'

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
  el('top').replaceChildren(
    h('div.brand', mark(), h('div', h('strong', 'Atelier Th-BCE'),
      h('span', L('Outil d’étude de la méthode de calcul RE2020', 'A study tool for the RE2020 calculation method')))),
    h('div.tools',
      h('button.ghost', { type: 'button', onclick: () => openDrawer('lessons') }, L('Expériences', 'Experiments')),
      h('button.ghost', { type: 'button', onclick: () => openDrawer('glossary') }, L('Glossaire', 'Glossary')),
      segment, tongue))
}

export const viewMeta = () => ({
  house: [L('Enveloppe', 'Envelope'), L('La maison', 'The house'), L('Par où la chaleur s’échappe-t-elle ?', 'Where does the heat escape?')],
  year: [L('Climat', 'Climate'), L('L’année', 'The year'), L('8 760 heures d’un seul regard', '8,760 hours at a glance')],
  balance: ['Th-B', L('Le bilan', 'The balance'), L('De quoi le Bbio est-il fait ?', 'What is Bbio made of?')],
  hour: ['Th-B', L('L’heure', 'The hour'), L('Trois nœuds, un équilibre', 'Three nodes, one balance')],
  summer: ['Th-D', L('L’été', 'Summer'), L('Quand fait-il trop chaud ?', 'When is it too hot?')],
  energy: ['Th-C', L('L’énergie', 'Energy'), L('Du besoin au Cep', 'From need to Cep')]
})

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
    h('p.railNote', rich(L('Le calcul suit cet ordre : le [[teaching|climat]], l’enveloppe, les besoins [[thb|Th-B]], l’inconfort [[thd|Th-D]], puis les consommations [[thc|Th-C]].',
      'The calculation runs in this order: the [[teaching|climate]], the envelope, [[thb|Th-B]] needs, [[thd|Th-D]] discomfort, then [[thc|Th-C]] consumption.'))))
}

const gaugeMeta = () => ({
  bbio: ['Bbio', 'bbio', L('points', 'points'), 'balance', 1],
  dh: ['DH', 'dh', '°C·h', 'summer', 0],
  cep: ['Cep', 'cep', L('kWhep/m²·an', 'kWhep/m²·yr'), 'energy', 1],
  cepNr: ['Cep,nr', 'cepnr', L('kWhep/m²·an', 'kWhep/m²·yr'), 'energy', 1],
  finalEnergy: [L('Énergie finale', 'Final energy'), 'final', L('kWh/an', 'kWh/yr'), 'energy', 0]
})

export function renderGauges() {
  const root = el('gauges')
  const run = state.run
  if (!run) return root.replaceChildren()
  const { report } = run
  const reference = state.reference && state.reference !== run ? state.reference.report : undefined
  const maxima = distancesToMaxima(report)
  const deltas = reference ? compare(reference, report).changes : {}
  const meta = gaugeMeta()
  const shown = Object.keys(meta).filter(key => !run.shell || key === 'bbio')
  const cards = shown.map(key => {
    const [label, term, unit, view, digits] = meta[key]
    const measure = report[key]
    const head = h('div.gHead', h('button.term', { type: 'button', 'data-term': term }, label), h('span', unit))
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
      ? h('p.verdict', 'max ' + n(limit.maximum, digits) + ' · ', h('b', limit.above
        ? L('dépassé de ', 'exceeded by ') + n(-limit.headroom, digits) : L('marge de ', 'headroom ') + n(limit.headroom, digits)))
      : h('p.verdict', key === 'finalEnergy' ? L('achats au compteur, sans plafond', 'metered purchases, no ceiling') : L('sans plafond déclaré', 'no declared ceiling'))
    const delta = before !== undefined && deltas[key]
      ? h('p.delta', { 'data-way': deltas[key].delta < 0 ? 'down' : deltas[key].delta > 0 ? 'up' : 'same' },
        'Δ ' + signed(deltas[key].delta, digits) + L(' vs réf. ', ' vs ref. ') + n(before, digits))
      : null
    return h('article.gauge', { 'data-tone': tone, tabindex: 0, role: 'button',
      'aria-label': label + ' ' + n(measure.value, digits) + ' ' + unit,
      onclick: event => { if (!event.target.closest('.term')) setView(view) },
      onkeydown: event => { if (event.key === 'Enter') setView(view) } },
    head, h('strong', n(measure.value, digits)), bar, verdict, delta)
  })
  if (run.shell && computed(report.bbio)) {
    const parts = report.bbio.detail.components
    for (const [label, value] of [[L('Chauffage', 'Heating'), parts.heatingNeeds], [L('Refroidissement', 'Cooling'), parts.coolingNeeds], [L('Éclairage', 'Lighting'), parts.lightingNeeds]])
      cards.push(h('article.gauge', { 'data-tone': 'plain' }, h('div.gHead', h('span.name', L('Besoin · ', 'Need · ') + label), h('span', L('kWh/m²·an', 'kWh/m²·yr'))),
        h('strong', n(value, 1)), h('p.verdict', L('équipement conventionnel', 'conventional equipment'))))
  }
  root.replaceChildren(...cards)
  root.dataset.count = cards.length
}

// The drawer holds the glossary, the guided experiments and a single definition.
let drawerMode
export function openDrawer(mode, key) {
  drawerMode = mode
  const root = el('drawer')
  const close = () => { root.hidden = true; drawerMode = undefined }
  const head = title => h('header', h('h2', title), h('button.ghost', { type: 'button', onclick: close, 'aria-label': L('Fermer', 'Close') }, '✕'))
  let body
  if (mode === 'term') {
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
        h('button.primary', { type: 'button', onclick: () => { close(); startLesson(lesson) } }, L('Lancer l’expérience', 'Run the experiment')))))]
  }
  root.replaceChildren(h('div.sheet', { role: 'dialog', 'aria-modal': 'false' }, body), h('div.scrim', { onclick: close }))
  root.hidden = false
  root.querySelector('button')?.focus()
}
export const refreshDrawer = () => { if (drawerMode && drawerMode !== 'term' && !el('drawer').hidden) openDrawer(drawerMode) }

document.addEventListener('click', event => {
  const term = event.target.closest?.('.term[data-term]')
  if (term) openDrawer('term', term.dataset.term)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !el('drawer').hidden) el('drawer').hidden = true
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
    lesson.stage = 'variant'
    setInputs({ ...lesson.base, ...lesson.change }, true)
  } else if (lesson.stage === 'variant') {
    lesson.stage = 'done'
    setView(lesson.view)
    if (lesson.hour !== undefined) selectHour(lesson.hour)
  }
  renderNotice()
})

export function renderNotice() {
  const root = el('notice')
  const lesson = state.lesson
  if (!lesson) return root.replaceChildren()
  const fresh = lessons().find(item => item.id === lesson.id) ?? lesson
  root.replaceChildren(h('aside.lesson',
    h('div', h('small', L('Expérience', 'Experiment')), h('h2', fresh.title),
      lesson.stage === 'done' ? h('p', rich(fresh.look))
        : h('p', lesson.stage === 'base' ? L('Calcul de la maison de référence…', 'Running the reference house…') : L('Calcul de la variante…', 'Running the variant…'))),
    h('button.ghost', { type: 'button', onclick: () => { state.lesson = undefined; renderNotice() } }, L('Terminer', 'Finish'))))
}

export function renderLegal() {
  el('legal').replaceChildren(rich(L('Outil d’étude indépendant. Les maisons d’exemple et le [[teaching|climat d’étude]] sont inventés. Les résultats servent à comprendre la méthode et ne peuvent pas attester d’une conformité RE2020.',
    'Independent study tool. The example houses and the [[teaching|teaching climate]] are invented. Results are for understanding the method and cannot certify RE2020 compliance.')))
}
