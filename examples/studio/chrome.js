// The frame around the views: header, the three verdicts, the tabs, the result of a trial and the side drawer.
import { why } from './reasons.js'
import { compare, distancesToMaxima } from '../../dist/index.js'
import { h, s, el, clamp } from './dom.js'
import { L, language, setLanguage, n, signed, rich } from './i18n.js'
import { state, on, emit, views, setLevel, setView, setInputs, setReference, pin, selectHour } from './store.js'
import { define, termKeys } from './glossary.js'
import { lessons } from './lessons.js'
import { intro, evidence, changes } from './guide.js'
import { changesBetween } from './changes.js'
import { studiesContent } from './studies.js'
import { traceContent } from './trace.js'
import { leversContent } from './levers.js'
import { indicators, fullName, shownKeys, computed } from './indicators.js'

export { computed }

const mark = () => s('svg', { viewBox: '0 0 40 40', width: 30, height: 30, 'aria-hidden': 'true' },
  s('path', { d: 'M5 19 20 6l15 13v15H5z', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
  s('path', { d: 'M12.5 26.5h15M12.5 26.5 20 17l7.5 9.5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }),
  [[12.5, 26.5], [20, 17], [27.5, 26.5]].map(([cx, cy]) => s('circle', { cx, cy, r: 2.4, fill: 'currentColor' })))

const levels = () => [
  [1, L('Essentiel', 'Essentials'), L('Des phrases, des dessins et les chiffres qui comptent.', 'Sentences, drawings and the figures that matter.')],
  [3, L('Méthode', 'Method'), L('Ajoute le détail par élément, les équations, l’heure choisie et les renvois aux annexes.', 'Adds detail per element, the equations, the selected hour and references to the annexes.')]
]

export function renderHeader() {
  const segment = h('div.segment', { role: 'group', 'aria-label': L('Niveau de détail', 'Level of detail') },
    levels().map(([level, label, hint]) => h('button', { type: 'button', title: hint, 'aria-pressed': String(state.level === level),
      onclick: () => setLevel(level) }, label)))
  const tongue = h('div.segment.tongue', { role: 'group', 'aria-label': L('Langue', 'Language') },
    ['fr', 'en'].map(code => h('button', { type: 'button', 'aria-pressed': String(language() === code), lang: code,
      onclick: () => { setLanguage(code); emit('language') } }, code.toUpperCase())))
  el('top').replaceChildren(
    h('div.brand', mark(), h('div', h('strong', 'Atelier Th-BCE'), h('span#brandNote'))),
    h('div.tools', h('button.quiet', { type: 'button', onclick: () => openDrawer('studies') }, L('Enregistrer', 'Save'), h('span.wide', L(' ou partager', ' or share'))),
      h('button.quiet', { type: 'button', onclick: () => openDrawer('glossary') }, L('Glossaire', 'Glossary')), segment, tongue))
  renderClimate()
  const edit = el('edit')
  edit.textContent = L('Modifier la maison', 'Change the house')
  edit.onclick = () => { document.body.dataset.panel = 'open'; el('panel').querySelector('select, button')?.focus() }
}

/** The standing caveat under the name: which weather, and that nothing here certifies. */
export function renderClimate() {
  const local = state.run?.inputs.climate === 'csv'
  el('brandNote').textContent = local ? L('Comprendre la RE2020 · fichiers météo locaux, résultats non certifiés', 'Understanding RE2020 · local weather files, results not certified')
    : L('Comprendre la RE2020 · résultats non certifiés', 'Understanding RE2020 · results not certified')
}

export const viewNames = () => ({ house: L('La maison', 'The house'), balance: L('Le bilan', 'The balance'), summer: L('L’été', 'Summer'),
  energy: L('L’énergie', 'Energy'), year: L('L’année', 'The year'), hour: L('L’heure', 'The hour') })

// Each view answers one question about the verdicts above. The question is printed on the tab,
// so a visitor can tell what is behind it without opening it.
export const viewQuestions = () => ({ house: L('Par où part la chaleur ?', 'Where does the heat go?'), balance: L('De quoi le besoin est-il fait ?', 'What is the need made of?'),
  summer: L('Quand fait-il trop chaud ?', 'When is it too hot?'), energy: L('Du besoin à l’énergie comptée', 'From need to counted energy'),
  year: L('Les 8 760 heures, une à une', 'All 8,760 hours, one by one'), hour: L('Le calcul d’une heure', 'The calculation of one hour') })

export function renderTabs() {
  const names = viewNames(), questions = viewQuestions()
  const shell = state.run?.shell
  // Three views each explain one of the figures above: the tab carries its name, so the two rows read as one.
  const figure = { balance: 'Bbio', summer: 'DH', energy: 'Cep' }
  // The hour belongs to the method level. It stays reachable while it is the view on screen.
  const shown = views.filter(id => id !== 'hour' || state.level > 1 || state.view === 'hour')
  el('tabs').replaceChildren(
    h('h2', L('Comprendre ces chiffres', 'Understand these figures')),
    h('div.tabList', shown.map(id => {
      const off = shell && (id === 'summer' || id === 'energy')
      return h('button', { type: 'button', 'aria-current': state.view === id ? 'page' : undefined, disabled: off,
        title: off ? L('Une enveloppe seule n’a ni confort d’été ni consommations.', 'A shell has no summer comfort or consumption.') : undefined,
        onclick: () => setView(id) }, h('strong', names[id], figure[id] ? h('em', figure[id]) : null), h('span', questions[id]))
    })))
}

export function renderGauges() {
  const root = el('gauges')
  const run = state.run
  if (!run) return root.replaceChildren()
  const { report } = run
  const reference = state.reference && state.reference !== run ? state.reference.report : undefined
  const maxima = distancesToMaxima(report)
  const deltas = reference ? compare(reference, report).changes : {}
  const meta = indicators()
  const shown = shownKeys(run)
  const way = delta => delta < 0 ? 'down' : delta > 0 ? 'up' : 'same'
  const edited = changes().length > 0
  const cards = shown.map(key => {
    const { name, short, unit, digits, judges } = meta[key]
    const measure = report[key]
    const head = h('div.gHead', h('span.name', name), h('span.short', short))
    if (!computed(measure)) {
      const shell = run.shell && key !== 'bbio'
      return h('article.gauge.missing', { title: why(measure, shell).text }, head, h('strong', '–'),
        h('p', shell ? L('Sans objet : enveloppe seule', 'Not applicable: shell only') : measure?.status === 'unsupported' ? L('Non calculable ici', 'Not computable here') : L('Indisponible', 'Unavailable')))
    }
    const limit = maxima[key]
    const before = computed(reference?.[key]) ? reference[key].value : undefined
    const top = Math.max(measure.value, limit?.maximum ?? 0, before ?? 0) * 1.12 || 1
    const pct = value => clamp(100 * value / top, 0, 100) + '%'
    const tone = limit ? (limit.above ? 'over' : 'good') : 'plain'
    const bar = h('div.gBar', { 'aria-hidden': 'true' },
      h('i.fill', { style: { width: pct(measure.value) } }),
      key === 'dh' && limit ? h('i.low', { style: { left: pct(350) }, title: L('Seuil de confort : 350 °C·h', 'Comfort threshold: 350 °C·h') }) : null,
      limit ? h('i.max', { style: { left: pct(limit.maximum) } }) : null,
      before !== undefined ? h('i.ref', { style: { left: pct(before) } }) : null)
    // The verdict in a word, then the distance to the ceiling. Nobody should have to read a bar to know.
    const verdict = limit
      ? h('p.verdict', h('b', limit.above ? L('Dépassé', 'Exceeded') : L('Respecté', 'Respected')), ' · ' + (limit.above
        ? n(-limit.headroom, digits) + L(' au-dessus du plafond de ', ' above the ceiling of ') : n(limit.headroom, digits) + L(' sous le plafond de ', ' under the ceiling of ')) + n(limit.maximum, digits))
      : h('p.verdict', L('sans plafond', 'no ceiling'))
    // DH has a second threshold: under it the summer counts as comfortable, between the two it is allowed but hot.
    const comfort = key === 'dh' && limit ? h('p.zone', measure.value <= 350 ? L('Sous le seuil de confort de 350 : été jugé confortable.', 'Under the comfort threshold of 350: summer counts as comfortable.')
      : limit.above ? null : L('Au-dessus du seuil de confort de 350 : admis, mais l’été reste chaud.', 'Above the comfort threshold of 350: allowed, but summer stays hot.')) : null
    const moved = before !== undefined && deltas[key] ? deltas[key].delta : undefined
    const still = moved !== undefined && Math.abs(moved) < 0.5 * 10 ** -digits
    const delta = moved === undefined || (still && !edited) ? null
      : h('p.delta', { 'data-way': still ? 'same' : way(moved) }, still ? L('Inchangé', 'Unchanged') : h('b', signed(moved, digits)),
        h('span', (still ? '' : L(' depuis la maison de départ', ' since the starting house')) + L(' (avant : ', ' (before: ') + n(before, digits) + ')'))
    return h('article.gauge', { 'data-tone': tone, tabindex: 0, role: 'button',
      'aria-label': fullName(meta[key]) + ' ' + n(measure.value, digits) + ' ' + unit + ' · ' + L('Voir le calcul', 'See the calculation'),
      onclick: () => openDrawer('trace', key),
      onkeydown: event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); openDrawer('trace', key) } } },
    head, h('p.judges', judges),
    h('strong', n(measure.value, digits), h('small', ' ' + unit)), bar, verdict, comfort, delta,
    h('span.open', { 'aria-hidden': 'true' }, h('span', L('Voir le calcul', 'See the calculation')), ' ›'))
  })
  if (run.shell && computed(report.bbio)) {
    const parts = report.bbio.detail.components
    for (const [label, value] of [[L('Chauffage', 'Heating'), parts.heatingNeeds], [L('Refroidissement', 'Cooling'), parts.coolingNeeds], [L('Éclairage', 'Lighting'), parts.lightingNeeds]])
      cards.push(h('article.gauge', { 'data-tone': 'plain' }, h('div.gHead', h('span.name', L('Besoin · ', 'Need · ') + label)),
        h('strong', n(value, 1), h('small', ' ' + L('kWh/m²·an', 'kWh/m²·yr'))), h('p.verdict', L('équipement conventionnel', 'conventional equipment'))))
  }
  root.replaceChildren(...cards)
  root.dataset.count = cards.length
  // The same figures on one line, shown once the full strip has scrolled away.
  el('mini').replaceChildren(h('div.miniBar', { 'aria-hidden': 'true' }, shown.filter(key => computed(report[key])).map(key => {
    const { short, digits } = meta[key]
    const limit = maxima[key]
    const before = computed(reference?.[key]) && deltas[key] ? deltas[key].delta : undefined
    return h('button', { type: 'button', tabindex: -1, 'data-tone': limit ? (limit.above ? 'over' : 'good') : 'plain', onclick: () => openDrawer('trace', key) },
      h('span', key === 'finalEnergy' ? L('Achats', 'Bought') : short), h('b', n(report[key].value, digits)), limit ? h('i', limit.above ? '▲' : '✓') : null,
      before !== undefined && Math.abs(before) >= 0.5 * 10 ** -digits ? h('em', { 'data-way': way(before) }, signed(before, digits)) : null)
  })))
  checkMini()
}
function checkMini() {
  const stage = el('stage'), gauges = el('gauges')
  const edge = gauges.getBoundingClientRect().bottom - Math.max(0, stage.getBoundingClientRect().top)
  // The bar is about as tall as the sliver of the strip it replaces.
  el('mini').dataset.shown = String(edge < 36 && gauges.childElementCount > 0)
}
el('stage').addEventListener('scroll', checkMini, { passive: true })
addEventListener('scroll', checkMini, { passive: true })

export function renderWelcome() { intro(() => openDrawer('levers'), () => openDrawer('lessons')) }

/** What is running or what went wrong. A finished run needs no message: the figures have changed. */
export function renderStatus() {
  // A request for input is not a failure: it is said in plain ink.
  el('alert').textContent = state.error ? (state.run ? L('Résultat précédent affiché. ', 'Showing the previous result. ') : '') + state.error : state.notice ?? ''
  el('alert').dataset.tone = state.error ? 'error' : 'note'
  el('gauges').dataset.busy = String(state.busy)
  const pulse = el('pulse')
  pulse.dataset.busy = String(state.busy)
  pulse.firstChild.style.width = (state.busy ? Math.max(4, 100 * state.progress) : 0) + '%'
  const error = el('error')
  if (error) error.textContent = state.error
}

// The drawer holds a calculation, the experiments, the search for what to change, the glossary and saved studies.
let drawerMode, drawerKey, returnFocus
export function openDrawer(mode, key) {
  hideTerm()
  drawerMode = mode
  drawerKey = key
  const root = el('drawer')
  if (root.hidden) returnFocus = document.activeElement
  const close = () => {
    root.hidden = true
    // Empty it: a closed drawer must not keep redrawing or searching behind the page.
    root.replaceChildren()
    drawerMode = undefined
    returnFocus?.focus({ preventScroll: true })
  }
  const head = title => h('header', h('h2', title), h('button.ghost', { type: 'button', onclick: close, 'aria-label': L('Fermer', 'Close') }, '✕'))
  let body
  if (mode === 'trace') {
    const item = indicators()[key]
    body = [head(fullName(item)), h('div.def', h('p', define(item.term)?.body)), ...traceContent(key, close)]
  } else if (mode === 'studies') {
    body = [head(L('Enregistrer ou partager', 'Save or share')), studiesContent(close)]
  } else if (mode === 'levers') {
    body = [head(L('Que changer ?', 'What to change?')), leversContent(close, tryLever)]
  } else if (mode === 'evidence') {
    body = [head(L('Origine des résultats', 'About these results')), evidence()]
  } else if (mode === 'predict') {
    const lesson = lessons().find(item => item.id === key)
    const start = prediction => { close(); startLesson(lesson, prediction) }
    const other = !state.lesson && Object.keys(lesson.base).some(name => state.inputs[name] !== lesson.base[name])
    body = [head(lesson.title), h('p.lede', lesson.question),
      h('h3', L('Votre prédiction · ', 'Your prediction · ') + fullName(indicators()[lesson.metric])),
      h('div.forecast', [-1, 0, 1].map((value, i) => h('button.ghost', { type: 'button', onclick: () => start(value) },
        [L('Baisse', 'Lower'), L('Stable', 'Unchanged'), L('Hausse', 'Higher')][i]))),
      h('button.link', { type: 'button', onclick: () => start(undefined) }, L('Calculer sans prédire', 'Run without predicting')),
      other ? h('p.hint', L('L’expérience se fait sur sa propre maison de départ. La vôtre est mise de côté : vous la retrouverez d’un clic à la fin.',
        'The experiment runs on its own starting house. Yours is set aside: one click brings it back at the end.')) : null,
      h('button.link', { type: 'button', onclick: () => openDrawer('lessons') }, '← ' + L('Toutes les expériences', 'All experiments'))]
  } else if (mode === 'glossary') {
    if (key) queueMicrotask(() => el('term-' + key)?.scrollIntoView({ block: 'center' }))
    body = [head(L('Glossaire', 'Glossary')),
      h('p.lede', L('Les mots de la RE2020, dans l’ordre où on les rencontre.', 'The words of RE2020, in the order you meet them.')),
      h('dl', termKeys.map(term => { const entry = define(term); return [h('dt', { id: 'term-' + term, class: term === key ? 'here' : undefined }, entry.title), h('dd', entry.body)] }))]
  } else {
    body = [head(L('Expériences', 'Experiments')),
      h('ol.pickList', lessons().filter(lesson => shownKeys().includes(lesson.metric)).map(lesson => h('li', h('button', { type: 'button', onclick: () => openDrawer('predict', lesson.id) },
        h('strong', lesson.title), h('span', lesson.question)))))]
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
    el('drawer').replaceChildren()
    return
  }
  openDrawer(drawerMode, drawerKey)
}

// A dotted word opens its definition beside it, without leaving the page.
let pop
function hideTerm() {
  pop?.remove()
  pop = undefined
}
function showTerm(anchor, key) {
  const again = pop?.anchor === anchor
  hideTerm()
  const entry = define(key)
  if (again || !entry) return
  pop = h('div.defPop', { role: 'status' }, h('strong', entry.title), h('p', entry.body),
    h('button.link', { type: 'button', onclick: () => openDrawer('glossary', key) }, L('Tout le glossaire', 'Whole glossary')))
  pop.anchor = anchor
  document.body.append(pop)
  const box = anchor.getBoundingClientRect(), size = pop.getBoundingClientRect()
  const below = box.bottom + 8 + size.height < innerHeight || box.top < size.height + 16
  pop.style.left = clamp(box.left, 12, Math.max(12, innerWidth - size.width - 12)) + 'px'
  pop.style.top = (below ? box.bottom + 8 : box.top - size.height - 8) + 'px'
}
document.addEventListener('click', event => {
  const term = event.target.closest?.('.term[data-term]')
  if (term) showTerm(term, term.dataset.term)
  else if (pop && !pop.contains(event.target)) hideTerm()
})
document.addEventListener('scroll', event => { if (pop && !pop.contains(event.target)) hideTerm() }, { capture: true, passive: true })
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  if (pop) { const anchor = pop.anchor; hideTerm(); anchor.focus?.() }
  else if (!el('drawer').hidden) el('drawer').querySelector('header button').click()
  else if (document.body.dataset.panel === 'open') document.body.dataset.panel = ''
})

// A trial is one measured change: a guided experiment, or an option picked in "What to change?".
// The visitor's own house is set aside when it starts and can be brought back when it ends.
const setAside = () => state.lesson?.saved ?? { inputs: { ...state.inputs }, reference: state.reference }

function startLesson(lesson, prediction) {
  state.lesson = { ...lesson, prediction, stage: 'base', saved: setAside() }
  state.reference = undefined
  setInputs({ ...lesson.base }, true)
  renderNotice()
}
function tryLever(option, metric) {
  state.lesson = { lever: true, id: option.id, title: option.label, detail: option.detail, metric, stage: 'variant', baseRun: state.run, saved: setAside() }
  setReference(state.run)
  setInputs({ ...option.change }, true)
  renderNotice()
}
function endTrial(restore) {
  const { saved } = state.lesson
  const { lever } = state.lesson
  state.lesson = undefined
  if (restore) {
    setReference(saved.reference)
    setInputs({ ...saved.inputs }, true)
  } else if (lever && saved.reference) {
    // A kept option joins the reader's earlier changes: they are all measured from the same starting house.
    setReference(saved.reference)
  }
  renderNotice()
  renderWelcome()
}
// Once every change has been taken back, the house is the starting house again: nothing is left to compare.
on('run', () => {
  const { reference, run } = state
  if (reference && reference !== run && !state.lesson && run.inputs.climate !== 'csv' && !changesBetween(reference.inputs, run.inputs).length) setReference(undefined)
})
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
    // Land on the view that explains the figure the trial was about.
    if (lesson.lever) setView(indicators()[lesson.metric].view)
    else {
      emit('lessonView', lesson)
      setView(state.level === 1 && lesson.plainView ? lesson.plainView : lesson.view)
      if (lesson.hour !== undefined) selectHour(lesson.hour)
    }
    // Bring the result to the top once the frame has settled; the compact bar keeps the three figures in sight.
    requestAnimationFrame(() => { el('notice').scrollIntoView({ block: 'start' }); checkMini() })
  }
  renderNotice()
})

function outcome({ metric, prediction, baseRun, changedRun }) {
  const meta = indicators()
  const { unit, digits } = meta[metric]
  const before = baseRun.report[metric], after = changedRun.report[metric]
  if (!computed(before) || !computed(after)) return null
  const delta = after.value - before.value
  const verdict = prediction === undefined ? '' : prediction === Math.sign(Math.abs(delta) < 0.5 * 10 ** -digits ? 0 : delta)
    ? L('Prévision juste. ', 'You predicted it. ') : L('Résultat différent de votre prévision. ', 'Not what you predicted. ')
  // The other figures moved too: show them, so one number is never read alone.
  const others = shownKeys(changedRun).filter(key => key !== metric && computed(baseRun.report[key]) && computed(changedRun.report[key]))
    .map(key => [meta[key], changedRun.report[key].value - baseRun.report[key].value])
    .filter(([item, change]) => Math.abs(change) >= 0.5 * 10 ** -item.digits)
  return h('div.outcome', h('strong', verdict + fullName(meta[metric]) + L(' : ', ': ') + n(before.value, digits) + ' → ' + n(after.value, digits) + ' ' + unit),
    others.length ? h('span.also', L('Aussi : ', 'Also: ') + others.map(([item, change]) => fullName(item) + ' ' + signed(change, item.digits) + ' ' + item.unit).join(' · ')) : null)
}

export function renderNotice() {
  const root = el('notice')
  const lesson = state.lesson
  if (!lesson) return root.replaceChildren()
  const fresh = lesson.lever ? lesson : lessons().find(item => item.id === lesson.id) ?? lesson
  const done = lesson.stage === 'done'
  const settled = done && !lesson.touched && state.reference === lesson.baseRun && state.run === lesson.changedRun
  const back = h('button.ghost', { type: 'button', onclick: () => endTrial(true) },
    lesson.lever && !lesson.touched ? L('Annuler ce changement', 'Undo this change') : L('Revenir à ma maison', 'Back to my house'))
  const keep = h('button.ghost', { type: 'button', onclick: () => endTrial(false) }, L('Garder cette maison', 'Keep this house'))
  const next = lesson.lever
    ? h('button.link', { type: 'button', onclick: () => openDrawer('levers') }, L('Chercher la piste suivante', 'Look for the next option'))
    : h('button.link', { type: 'button', onclick: () => openDrawer('lessons') }, L('Autre expérience', 'Another experiment'))
  root.replaceChildren(h('aside.lesson',
    h('small', lesson.lever ? L('Essai sur la maison', 'Trial on the house') : L('Expérience', 'Experiment')),
    h('h2', fresh.title), lesson.lever && fresh.detail ? h('p.hint', fresh.detail) : null,
    settled ? outcome(lesson) : null,
    lesson.touched ? h('p', L('Vous avez ensuite modifié la maison : les chiffres ne sont plus ceux de l’essai.', 'You then changed the house: the figures are no longer those of the trial.')) : null,
    settled && fresh.why ? h('p.why', rich(fresh.why)) : null,
    settled && fresh.look ? h('details', { open: !fresh.why }, h('summary', L('Où regarder', 'Where to look')), h('p', rich(fresh.look))) : null,
    done ? null : h('p', { role: 'status' }, lesson.stage === 'base' ? L('Calcul de la maison de départ…', 'Running the starting house…') : L('Calcul du changement…', 'Running the change…')),
    done ? h('div.row', back, keep, next) : null))
}

export function renderLegal() {
  el('legal').replaceChildren(h('p', rich(L('Outil d’étude indépendant. La maison est un exemple et la [[teaching|météo]] n’est pas le fichier réglementaire : aucun résultat n’atteste d’une conformité RE2020. ',
    'Independent study tool. The house is an example and the [[teaching|weather]] is not the regulatory file: no result certifies RE2020 compliance. ')),
  h('button.link', { type: 'button', onclick: () => openDrawer('evidence') }, L('Origine des résultats et limites connues', 'Where the results come from and known limits'))))
}
