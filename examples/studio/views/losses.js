// Where the heat leaves: the house coloured by heat lost per square metre, beside the losses ranked.
// Period losses come from the Th-B ledger.
import { inspectDrawing } from '../../../dist/index.js'
import { h, tooltip, fill } from '../dom.js'
import { L, n, lower, rich, auto } from '../i18n.js'
import { state, reference } from '../store.js'
import { massing } from '../model.js'
import { drawHouse, measure } from '../house3d.js'
import { heat, css, diverging } from '../color.js'
import { tally, periods, over, lineName } from '../budget.js'
import { lossBars } from '../effect.js'
import { fold } from '../parts.js'

let azimuth = -34, period = 'winter', selected

const faceNames = () => ({ south: L('sud', 'south'), east: L('est', 'east'), north: L('nord', 'north'), west: L('ouest', 'west'),
  'return-north': L('retour nord', 'north return'), 'return-east': L('retour est', 'east return') })

/** Associate losses by the assembly's component identities, never by the screen area.
 * Both slopes of a gable select the whole roof (or the ceiling under an unheated attic). */
function elements(run, months) {
  const shape = massing(run.house)
  if (!shape) return
  const plan = shape.schematic ? undefined : inspectDrawing(run.house)
  if (plan && (plan.status !== 'ready' || plan.geometry.kind === 'PARTIAL_UPPER_STOREY')) return
  const { envelope } = run.house
  const areas = plan ? { roof: plan.surfaces.roofOrCeilingM2, floor: plan.surfaces.groundFloorM2 } : measure(shape)
  const lines = kind => run.report.heatBudget.lines.filter(line => line.component === kind)
  const sum = rows => rows.length ? rows.reduce((amount, row) => amount + over(row, months), 0) : undefined
  const names = faceNames()
  function faceLabel(edge) {
    const face = shape.faces[edge]
    if (shape.schematic) return names[face]
    // Rotation changes actual north, even when a plan calls an edge "south".
    const orientation = plan.geometry.faces[edge].orientation
    const compass = typeof orientation === 'number' ? n(orientation, 1) + L('° depuis le sud', '° from south')
      : L(orientation.replace('W', 'O'), orientation)
    if (shape.rotation === 0 && Object.hasOwn(names, face)) return names[face]
    return (edge + 1) + ' · ' + compass
  }
  const walls = lines('wall')
  const items = shape.faces.map((face, edge) => {
    // Stacked storeys share the same footprint and edge order. Group their opaque portions.
    const faces = plan?.geometry.faces.filter((_, i) => i % shape.faces.length === edge)
    const keys = faces ? faces.map(item => item.id) : ['wall-' + face]
    const rows = keys.map(key => walls.find(line => line.componentId === run.house.id + '-part-' + key))
    const products = faces ? faces.map(item => envelope.wallConstructions[item.constructionId]) : [envelope.wall]
    const u = products.every(product => product.uValue === products[0].uValue) ? products[0].uValue : undefined
    return { id: 'wall:' + edge, group: 'walls', label: L('Mur ', 'Wall ') + faceLabel(edge), edge, u,
      bays: shape.windows.filter(bay => bay.edge === edge), kWh: rows.every(Boolean) ? sum(rows) : undefined,
      areaM2: faces ? faces.reduce((a, b) => a + b.netLossAreaM2, 0) : areas.walls[edge] }
  })
  const windowLines = [...lines('window'), ...lines('vr-box')]
  const individual = windowLines.every(line => line.bayIndex !== undefined)
  for (const bay of shape.windows) {
    const declared = plan ? plan.geometry.bays[bay.index] : envelope.windows[bay.index]
    const product = envelope.windowTypes[declared.typeId]
    items.push({ id: 'window:' + bay.index, group: 'windows', label: L('Baie ', 'Window ') + (bay.index + 1) + ' · ' + faceLabel(bay.edge),
      edge: bay.edge, bays: [bay], u: product.uValue, protectedU: product.uValueWithPM, grouped: !individual,
      kWh: individual ? sum(windowLines.filter(line => line.bayIndex === bay.index)) : undefined, areaM2: bay.areaM2 })
  }
  items.push({ id: 'roof', group: 'roof', label: shape.attic ? L('Plafond sous combles', 'Ceiling under the attic') : L('Toiture', 'Roof'),
    kWh: sum(lines('roof')), areaM2: areas.roof })
  items.push({ id: 'floor', group: 'floor', label: L('Plancher bas', 'Ground floor'), kWh: sum(lines('floor')), areaM2: areas.floor })
  const byId = new Map(items.map(item => [item.id, item]))
  return { shape, items, lookup: id => byId.get(id?.startsWith('roof:') ? 'roof' : id) }
}

const quantity = (amount, unit) => Number.isFinite(amount) ? auto(amount) + ' ' + unit : '–'
const density = item => item.areaM2 > 0 && Number.isFinite(item.kWh) ? item.kWh / item.areaM2 : undefined

/** One part of the envelope in a sentence: its area, its U-value and what it lost. */
function reading(item) {
  const parts = [n(item.areaM2, 1) + ' m²', item.u !== undefined ? (item.group === 'windows' ? 'Uw ' : 'U ') + n(item.u, 2) + ' W/(m²·K)' : '',
    item.protectedU !== undefined ? L('volet fermé ', 'shutter closed ') + n(item.protectedU, 2) : '',
    // Where the budget counts the windows together, a single window has no loss of its own: say so instead of a dash.
    item.grouped ? L('perte comptée avec les autres fenêtres', 'loss counted with the other windows') : Number.isFinite(item.kWh) ? quantity(item.kWh, 'kWh') + L(' perdus', ' lost') + ', ' + quantity(density(item), 'kWh/m²') : '']
  return [h('b', item.label), L(' : ', ': '), parts.filter(Boolean).join(' · ')]
}

function drawing(data, highlight) {
  const { items, shape, lookup } = data
  if (!lookup(selected)) selected = undefined
  const values = items.map(density).filter(Number.isFinite)
  const top = Math.max(0, ...values.map(Math.abs)), signed = values.some(value => value < 0), ramp = signed ? diverging : heat
  const said = h('p.part', { role: 'status' })
  const say = () => fill(said, selected ? reading(lookup(selected)) : L('Cliquez une paroi pour lire sa perte. Faites glisser pour tourner la maison.', 'Click a surface to read its loss. Drag to turn the house.'))
  const picture = drawHouse(shape, { azimuth, label: L('La maison coloriée selon la chaleur perdue. Choisir une paroi, ou tourner avec les flèches.', 'The house coloured by heat lost. Select a surface, or turn with the arrow keys.'),
    paint(id) {
      const item = lookup(id), value = density(item)
      return { label: item.label, colour: Number.isFinite(value) ? css(ramp(top ? value / top : 0)) : 'var(--relief)', selected: selected === item.id }
    },
    onHover(id, event) {
      const item = lookup(id)
      highlight(item?.group)
      tooltip(event, item && h('div', reading(item)))
    },
    onSelect(id) { selected = lookup(id).id; picture.repaint(); say() }, onTurn: next => { azimuth = next } })
  say()
  const stops = Array.from({ length: 9 }, (_, i) => css(ramp(signed ? i / 4 - 1 : i / 8)))
  return h('figure.houseFigure', picture.svg, h('figcaption', h('div.ramp', h('span', signed ? n(-top, 1) : '0'), h('i', { style: { background: 'linear-gradient(90deg,' + stops.join(',') + ')' } }), h('span', n(top, 1) + L(' kWh perdus par m²', ' kWh lost per m²'))),
    items.some(item => item.grouped) ? h('p.small', L('En gris : pas de valeur propre à l’élément.', 'In grey: no value of its own.')) : null, said))
}

/** The part of chapter 1 on heat losses. It redraws itself when the period changes. */
export function losses() {
  const root = h('div.losses')
  const draw = () => {
    const { run } = state, was = reference()
    const [, label, months] = periods().find(([id]) => id === period)
    let data
    try { data = elements(run, months) } catch (error) { console.error(error) }
    const paths = tally(run.report.heatBudget, months), value = id => paths.find(path => path.id === id).value
    const total = -['air', 'walls', 'roof', 'floor', 'windows', 'bridges'].reduce((sum, id) => sum + value(id), 0)
    const free = value('sun') + value('opaque') + value('internal')
    const when = { winter: L('Pendant la saison de chauffe', 'During the heating season'), summer: L('De juin à septembre', 'From June to September'), year: L('Sur l’année', 'Over the year') }[period]
    // Outside the heating season most of the heat carried out by air leaves through windows opened on cool nights.
    const sentence = L(`${when}, **${n(total, 0)} kWh** sortent par l’enveloppe et par l’air. Le soleil, les occupants et les appareils en apportent **${n(free, 0)}**. Le calcul compte **${n(value('heating'), 0)} kWh** de chauffage et **${n(-value('cooling'), 0)} kWh** de refroidissement pour tenir les consignes.`,
      `${when}, **${n(total, 0)} kWh** leave through the envelope and by air. The sun, the occupants and the appliances bring **${n(free, 0)}**. The calculation counts **${n(value('heating'), 0)} kWh** of heating and **${n(-value('cooling'), 0)} kWh** of cooling to hold the setpoints.`)
    const highlight = group => {
      for (const item of root.querySelectorAll('.bars li')) item.classList.toggle('on', item.dataset.group === group)
      for (const node of root.querySelectorAll('.house3d .el')) node.classList.toggle('dim', Boolean(group) && data?.lookup(node.dataset.id)?.group !== group)
    }
    const bars = lossBars(run, was, months)
    for (const item of bars.children) {
      item.addEventListener('pointerenter', () => highlight(item.dataset.group))
      item.addEventListener('pointerleave', () => highlight())
    }
    fill(root, h('div.figureHead',
      h('div.segment', { role: 'group', 'aria-label': L('Période', 'Period') }, periods().map(([id, name]) => h('button', { type: 'button', 'aria-pressed': String(id === period), 'data-focus': 'period-' + id, onclick: () => { period = id; draw() } }, name)))),
    h('p', rich(sentence)),
    h('div.lossGrid', data ? drawing(data, highlight) : null, h('div', bars, was ? h('p.small', L('Le trait noir marque la maison de départ.', 'The black tick marks the starting house.')) : null)),
    fold('elements', L('Élément par élément', 'Element by element'), lower(label), () => h('div.scroll', h('table.grid', h('tbody', paths.filter(path => path.lines.some(line => Math.abs(over(line, months)) > 0.5)).flatMap(path =>
      path.lines.filter(line => Math.abs(over(line, months)) > 0.5).map((line, index) => h('tr', h('th', { scope: 'row' }, index ? '' : path.label), h('td.words', lineName(line)), h('td', n(path.sign * over(line, months), 0) + ' kWh')))))))))
  }
  draw()
  return root
}
