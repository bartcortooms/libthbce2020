// Chapter 4. What matters most: single changes to this house ranked by what they do, then versions of the house
// side by side, so that several changes can be weighed against each other and put together.
// Every option is a whole year calculated in the background. Nothing here is estimated.
import { h, el } from '../dom.js'
import { L, n } from '../i18n.js'
import { state, change, want, runOf, failureOf, same, keep, discard, open, maxVersions } from '../store.js'
import { systems } from '../model.js'
import { changesBetween, caveats, relevant, withGlass } from '../changes.js'
import { indicators, shownKeys, figure, pressure } from '../indicators.js'
import { heading, row, note, move, pair, gaugeOf, against } from '../parts.js'
import { tightest } from '../prose.js'
import { lines } from '../fiche.js'
import { effect } from '../effect.js'

let sorted, asked = false

/** Single changes worth trying from the present house. Each stays inside the range of its line. */
export function candidates(inputs) {
  if (inputs.example === 'custom') return []
  const list = []
  const add = (label, detail, patch) => list.push({ label, detail, patch })
  const u = (symbol, from, to) => symbol + ' ' + n(from, 2) + ' → ' + n(to, 2) + ' W/(m²·K)'
  const lower = (value, floor) => Math.max(floor, Math.round(value * 65) / 100)
  if (inputs.wall > 0.1) { const wall = lower(inputs.wall, 0.08); add(L('Mieux isoler les murs', 'Insulate the walls more'), u('U', inputs.wall, wall), { wall }) }
  if (inputs.roof > 0.08) { const roof = lower(inputs.roof, 0.06); add(L('Mieux isoler la toiture', 'Insulate the roof more'), u('U', inputs.roof, roof), { roof }) }
  if (inputs.glass > 0.95) {
    const patch = withGlass(inputs, 0.9, state.start)
    add(L('Passer au triple vitrage', 'Switch to triple glazing'), u('Uw', inputs.glass, 0.9) + (relevant('protectedU', inputs) ? L(', volet fermé ', ', shutter closed ') + n(inputs.protectedU, 2) + ' → ' + n(patch.protectedU, 2) : ''), patch)
  }
  if (inputs.q4 > 0.3) add(L('Soigner l’étanchéité à l’air', 'Make the envelope more airtight'), 'Q4Pa-surf ' + n(inputs.q4, 2) + ' → ' + n(0.3, 1) + ' m³/(h·m²)', { q4: 0.3 })
  if (inputs.inertia < 5) { const inertia = Math.min(5, inputs.inertia + 2); add(L('Construire plus lourd', 'Build heavier'), L('classe d’inertie ', 'inertia class ') + inputs.inertia + ' → ' + inertia, { inertia }) }
  if (inputs.bay > 3) { const bay = Math.round(inputs.bay) / 2; add(L('Réduire la grande baie', 'Make the large window smaller'), n(inputs.bay, 1) + ' → ' + n(bay, 1) + ' m²', { bay }) }
  if (inputs.open < 80 || inputs.side < 80) add(L('Des fenêtres qui s’ouvrent en grand', 'Windows that open wide'), L('surface libre ', 'free area ') + (inputs.example === 'rectangle' || inputs.example === 'shell' ? n(inputs.open, 0) + ' / ' + n(inputs.side, 0) : n(inputs.open, 0)) + ' → 80 %', { open: 80, side: 80 })
  if (inputs.example === 'rectangle' && inputs.system === 'electric') {
    const kit = systems()
    for (const [system, label] of [['shutters', L('Ajouter des volets roulants', 'Add roller shutters')], ['double-flow', L('Ventiler en double flux', 'Add heat-recovery ventilation')],
      ['air-water', L('Chauffer avec une pompe à chaleur', 'Heat with a heat pump')], ['electric-pv', L('Poser du photovoltaïque', 'Add photovoltaics')]])
      add(label, kit[system][0], { system })
  }
  return list
}
const applied = patch => ({ ...state.inputs, ...patch })

/** Start the search once the reader reaches the chapter, and again after each change to the house. */
export function search(force = false) {
  if (force) asked = true
  if (!asked || state.busy || !state.run) return
  want(candidates(state.inputs).map(item => applied(item.patch)), 'levers')
}

/** The figure to rank by when the reader has not chosen: the one nearest its ceiling, or furthest above. */
function pressing(run, keys) {
  const ratio = key => pressure(figure(run, key))?.share ?? 0
  return keys.reduce((a, b) => ratio(b) > ratio(a) ? b : a)
}

function levers(redraw) {
  const { run } = state, meta = indicators(), keys = shownKeys(run).filter(key => figure(run, key))
  const list = candidates(state.inputs)
  if (!list.length || !keys.length) return h('p', L('Cette recherche porte sur les maisons d’exemple. Pour la vôtre, changez une valeur dans sa déclaration : l’écart s’affiche dans le sommaire.', 'This search covers the example houses. For yours, change a value in its declaration: the difference shows in the contents.'))
  const by = keys.includes(sorted) ? sorted : pressing(run, keys)
  const rows = list.map(item => { const inputs = applied(item.patch), result = runOf(inputs); return { ...item, inputs, result, failed: failureOf(inputs), delta: result && pair(run, result, by)?.delta } })
    .sort((a, b) => (a.delta ?? Infinity) - (b.delta ?? Infinity))
  const done = rows.filter(item => item.result || item.failed).length
  const cell = (item, key) => {
    const both = item.result && pair(run, item.result, key)
    if (!both) return h('td.n', { 'data-by': String(key === by), 'data-name': meta[key].short }, item.failed ? '–' : '…')
    return h('td.n', { 'data-by': String(key === by), 'data-name': meta[key].short }, move(both.delta, meta[key].digits),
      both.before.above !== both.after.above ? h('small', { 'data-tone': both.after.above ? 'over' : 'good' }, both.after.above ? L('dépasse le plafond', 'goes above the ceiling') : L('passe sous le plafond', 'comes under the ceiling')) : null)
  }
  return h('div', h('p.small', { role: 'status' }, done < rows.length ? L(`Calcul en cours : ${done} changement${done > 1 ? 's' : ''} sur ${rows.length}.`, `Calculating: ${done} changes of ${rows.length}.`) : L('Une année entière recalculée pour chaque ligne, un seul changement à la fois.', 'A whole year calculated again for each line, one change at a time.')),
    h('table.levers', h('thead', h('tr', { 'data-sort': L('Classer selon', 'Rank by') }, h('th', L('Changer une chose', 'Change one thing')), keys.map(key => h('th.n', { 'aria-sort': key === by ? 'ascending' : undefined }, h('button', { type: 'button', 'aria-pressed': String(key === by), 'data-focus': 'sort-' + key, title: L('Classer selon ', 'Rank by ') + meta[key].name, onclick: () => { sorted = key; redraw() } }, meta[key].short, h('small', meta[key].unit)))), h('th'))),
      h('tbody', rows.map((item, index) => {
        const kept = state.versions.some(other => same(other, item.inputs)), full = state.versions.length >= maxVersions
        return h('tr', h('td.what', h('strong', item.label), h('small', item.detail)), keys.map(key => cell(item, key)),
          h('td.acts', h('button.link', { type: 'button', 'data-focus': 'apply-' + index, 'aria-label': L('Appliquer : ', 'Apply: ') + item.label, onclick: () => change(item.patch, 'levers') }, L('appliquer', 'apply')),
            h('button.link', { type: 'button', 'data-focus': 'keep-' + index, 'aria-pressed': String(kept), disabled: !kept && full, 'aria-label': (kept ? L('Retirer de la comparaison : ', 'Remove from the comparison: ') : L('Comparer : ', 'Compare: ')) + item.label, onclick: () => kept ? discard(item.inputs) : keep(item.inputs) }, kept ? L('✓ comparé', '✓ compared') : L('comparer', 'compare'))))
      }))))
}

/** The changes of all the versions put together, when no two of them touch the same setting. */
function together() {
  if (state.versions.length < 2) return undefined
  const merged = { ...state.start }, seen = new Set()
  for (const version of state.versions) for (const item of changesBetween(state.start, version)) for (const key of Object.keys(item.back)) {
    if (seen.has(key)) return undefined
    seen.add(key)
    merged[key] = version[key]
  }
  return state.versions.some(item => same(item, merged)) || same(merged, state.inputs) ? undefined : merged
}

function sideBySide() {
  const { start, inputs, versions } = state, meta = indicators()
  const others = [...same(inputs, start) || versions.some(item => same(item, inputs)) ? [] : [{ inputs, current: true }], ...versions.map(item => ({ inputs: item, current: same(item, inputs) }))]
  if (!others.length) return h('p.empty', L('Touchez « comparer » sur une ou plusieurs lignes du tableau : chaque version de la maison prend une colonne ici, avec ses trois chiffres et ce qui la distingue.', 'Press “compare” on one or more lines of the table: each version of the house takes a column here, with its three figures and what sets it apart.'))
  const columns = [{ inputs: start, origin: true, current: same(inputs, start) }, ...others].map((item, index) => {
    const moved = changesBetween(start, item.inputs)
    return { ...item, index, moved, run: runOf(item.inputs), failed: failureOf(item.inputs), name: item.origin ? L('Maison de départ', 'Starting house') : moved.map(entry => entry.label + L(' : ', ': ') + entry.text.replace(/^.*→ /, '')).join(' + ') }
  })
  const base = columns[0].run, cell = (column, ...body) => h('td', { 'data-name': column.name, 'data-current': String(column.current) }, body)
  const keys = [...new Set(columns.flatMap(column => column.run ? shownKeys(column.run) : []))]
  const figures = keys.map(key => h('tr', h('th', { scope: 'row' }, meta[key].name, h('small', meta[key].short + ' · ' + meta[key].unit)), columns.map(column => {
    const item = column.run && figure(column.run, key), both = column.origin || !column.run ? undefined : pair(base, column.run, key)
    if (!item) return cell(column, column.failed ? L('non calculable', 'cannot be computed') : column.run ? '–' : L('calcul…', 'calculating…'))
    return cell(column, h('div.big', h('b', n(item.value, meta[key].digits)), both ? move(both.delta, meta[key].digits) : null), gaugeOf(item, both?.before.value),
      against(item))
  })))
  // Only the lines in which at least one version differs: the rest of the house is the same.
  const all = columns.map(column => new Map(lines(column.inputs).flatMap(group => group[1]).map(line => [line.id, line])))
  // A declaration has no such lines of its own, so beside one only the lines it shares are compared.
  const own = columns.map(column => column.inputs.example === 'custom')
  const ids = [...new Set(all.flatMap(map => [...map.keys()]))].filter(id => all.every((map, i) => map.has(id) || !own[i])
    && all.some((map, i) => { const a = all[0].get(id), b = map.get(id); return a?.word !== b?.word || own[i] === own[0] && a?.value !== b?.value }))
  const settings = ids.map(id => h('tr.setting', h('th', { scope: 'row' }, all.find(map => map.has(id)).get(id).label), columns.map((column, index) => {
    const line = all[index].get(id), first = all[0].get(id)
    return index && line && first && line.word === first.word && line.value === first.value ? cell(column, h('span.equal', { 'aria-label': L('comme la maison de départ', 'like the starting house') }, '=')) : cell(column, line ? [h('strong', line.word), line.long ? null : h('small', line.value)] : '–')
  })))
  const both = together()
  const notes = base ? [...new Set(columns.slice(1).flatMap(column => column.run ? caveats(base, column.run) : []))] : []
  return h('div', h('div.scroll', h('table.versions', { style: { '--columns': columns.length } }, h('thead', h('tr', h('td'), columns.map(column => h('th', { scope: 'col', 'data-current': String(column.current) }, h('span', column.name), column.current ? h('small.here', L('la maison du document', 'the house of the document')) : null,
    column.origin && column.current ? null : h('div.acts', column.current ? null : h('button.link', { type: 'button', 'data-focus': 'read-' + column.index, onclick: () => open({ inputs: column.inputs, start, versions }) }, L('lire cette version', 'read this version')),
      column.origin ? null : versions.some(item => same(item, column.inputs)) ? h('button.link', { type: 'button', 'data-focus': 'drop-' + column.index, onclick: () => discard(column.inputs) }, L('retirer', 'remove')) : h('button.link', { type: 'button', 'data-focus': 'hold-' + column.index, onclick: () => keep(column.inputs) }, L('garder', 'keep'))))))),
  h('tbody', figures, settings))),
  both && state.versions.length < maxVersions ? h('p', h('button.button', { type: 'button', 'data-focus': 'together', onclick: () => keep(both) }, versions.length > 2 ? L('Ajouter une version qui les réunit toutes', 'Add a version with all of them together') : L('Ajouter une version avec les deux ensemble', 'Add a version with both together'))) : null,
  notes.map(text => h('p.small', text)))
}

export function chapter(redraw) {
  const { run } = state
  if (state.versions.length || !same(state.inputs, state.start)) want([state.start, ...state.versions], 'versions')
  return [row([heading(L('Chapitre 4', 'Chapter 4'), L('Qu’est-ce qui compte le plus ?', 'What matters most?')),
    state.inputs.example === 'custom' ? null : h('p', L('La réponse dépend de la maison. Voici ce que chaque changement ferait à celle-ci, en partant de son état actuel. ', 'The answer depends on the house. Here is what each change would do to this one, from its present state. '), tightest(run)),
    // Applied from here, a change reports here: the house and its lines are far above.
    state.last?.place === 'levers' ? effect() : null, levers(redraw)],
  [note(L('Un plus un ne font pas deux', 'One plus one is not two'), L('Deux changements ensemble ne donnent pas la somme de leurs écarts. Comparez les deux, puis ajoutez la version qui les réunit : elle est calculée comme les autres.', 'Two changes together do not give the sum of their differences. Compare the two, then add the version with both: it is calculated like the others.')),
    note(L('Ce que le tableau ne dit pas', 'What the table does not say'), L('Ni le prix ni la difficulté des travaux. Il classe des effets calculés, pas des conseils.', 'Neither the price nor the difficulty of the work. It ranks computed effects, not advice.'))]),
  // The table takes the margin too: it can hold six houses.
  h('div.row.wide', h('section.figure', { id: 'versions' }, h('h3', L('Plusieurs versions, côte à côte', 'Several versions, side by side')), sideBySide()))]
}

/** Search when the chapter comes into view, so that a visitor who never reaches it pays for nothing. */
export function watch() {
  new IntersectionObserver(items => { if (items.some(item => item.isIntersecting) && !asked) search(true) }, { rootMargin: '200px' }).observe(el('compare'))
}
