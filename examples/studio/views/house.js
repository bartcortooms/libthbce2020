// Keep period losses from the Th-B ledger separate from the observed hourly solar powers.
import { inspectDrawing } from '../../../dist/index.js'
import { h, tooltip, fill } from '../dom.js'
import { L, n, auto, rich, stamp } from '../i18n.js'
import { state, observation, dayRows, selectHour } from '../store.js'
import { massing } from '../model.js'
import { drawHouse, measure } from '../house3d.js'
import { heat, css, diverging } from '../color.js'
import { tally, periods, over, partName } from '../budget.js'

let azimuth = -34, period = 'winter', root, selected, updateHour
let layer = 'loss', mode = 'bbio'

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
const fact = (label, text) => h('div', h('dt', label), h('dd', text))

/** One envelope, with windows in declaration order. A missing observation stays missing. */
function recorded(row, bay) {
  const bays = mode === 'comfort' ? row?.comfort?.bays : row?.bbio?.groups[0]?.bays
  const sample = bays?.find(entry => entry.bayIndex === bay.index)
  if (sample && Math.abs(sample.areaM2 - bay.areaM2) < 1e-8) return sample
}

function transmitted(row, item) {
  if (!item.bays?.length) return
  const values = item.bays.map(bay => recorded(row, bay)?.fs1W)
  if (values.every(Number.isFinite)) return values.reduce((a, b) => a + b, 0)
}

function facts(item, row) {
  const wall = item.group === 'walls'
  const periodLabel = periods().find(([id]) => id === period)[1]
  const summary = h('dl.partFacts',
    fact(wall ? L('Surface opaque', 'Opaque area') : L('Surface', 'Area'), n(item.areaM2, 2) + ' m²'),
    // Where the budget counts the windows together, a single window has no loss of its own: say so instead of a dash.
    fact(L('Pertes · ', 'Losses · ') + periodLabel.toLowerCase(), item.grouped ? L('comptées avec les autres baies', 'counted with the other windows') : quantity(item.kWh, 'kWh')),
    item.u !== undefined && fact(item.protectedU !== undefined ? L('U sans volet', 'U without shutter') : 'U', n(item.u, 2) + ' W/(m²·K)'),
    item.protectedU !== undefined && fact(L('U volet fermé', 'U with shutter'), n(item.protectedU, 2) + ' W/(m²·K)'))
  if (!item.bays?.length) return [summary, h('p.hint', wall
    ? L('Ce mur ne comporte aucune baie.', 'This wall has no windows.')
    : L('Le bilan donne les pertes de cette paroi pour toute la période.', 'The budget gives losses for this surface over the whole period.'))]
  const power = transmitted(row, item)
  if (!Number.isFinite(power)) return [summary, h('p.hint', row
    ? L('Aucune mesure horaire pour cette baie.', 'No hourly reading for this window.')
    : L('Lecture des données horaires…', 'Loading hourly observations…'))]
  if (wall) return [summary, h('dl.partFacts.hourlyFacts',
    fact(L('Baies du mur', 'Windows on wall'), String(item.bays.length)),
    fact(L('Soleil transmis par ces baies', 'Sun through these windows'), quantity(power, 'W')))]
  const sample = recorded(row, item.bays[0])
  return [summary, h('dl.partFacts.hourlyFacts',
    fact(L('Soleil transmis', 'Transmitted sun'), quantity(power, 'W')),
    fact(L('Reçu après masques', 'Incident after masks'), quantity(sample.irradianceWm2, 'W/m²')),
    fact(L('Réémis vers l’intérieur', 'Re-emitted inside'), quantity(sample.fs2W, 'W')),
    fact(L('Conductance', 'Conductance'), quantity(sample.transmissionWK, 'W/K')),
    fact(L('Volet', 'Shutter'), sample.shade ? n(100 * sample.shade.rprot, 1) + ' %' : L('Aucun', 'None')),
    fact(L('Ouverture effective', 'Actual opening'), sample.opening ? n(sample.opening.actualM2, 3) + ' m²' : L('Non calculée', 'Not recorded'))),
    sample.shade && h('p.hint', L('Le pourcentage indique la part protégée retenue dans le calcul solaire.', 'The percentage is the protected share used in the solar calculation.'))]
}

function explorer(data, run, highlight) {
  if (!data) return h('section.plate', h('p.empty', L('Ce plan ne peut pas être représenté ici. Les pertes restent disponibles.', 'This plan cannot be drawn here. Losses are still available.')))
  const { items, shape, lookup } = data
  if (!lookup(selected)) selected = (items.find(item => item.group === 'windows') ?? items[0]).id
  if (!run.curves.comfort) mode = 'bbio'

  const legend = h('div.ramp')
  const details = h('div.partReadings')
  const clock = h('strong')
  const note = h('p.hint')
  const picker = h('select', { 'aria-label': L('Élément de la maison', 'House element'),
    onchange: event => choose(event.target.value, true) }, items.map(item => h('option', { value: item.id }, item.label)))
  const layers = h('div.segment.small', { role: 'group', 'aria-label': L('Couleur des surfaces', 'Surface colours') },
    [['loss', L('Pertes · période', 'Period loss')], ['sun', L('Soleil · heure', 'Hourly sun')]].map(([key, title]) =>
      h('button', { type: 'button', value: key, onclick: () => { layer = key; refresh() } }, title)))
  const modes = h('div.segment.small', { role: 'group', 'aria-label': L('Calcul horaire', 'Hourly calculation') },
    ['bbio', 'comfort'].filter(key => run.curves[key]).map(key =>
      h('button', { type: 'button', value: key, onclick: () => { mode = key; refresh() } }, key === 'bbio' ? 'Th-B' : 'Th-D')))
  const values = items.map(density).filter(Number.isFinite)
  const lossMax = Math.max(0, ...values.map(Math.abs))
  const signedLoss = values.some(value => value < 0)
  let current, solarMax = 0

  function colour(item) {
    const solar = layer === 'sun'
    const value = solar ? (item.group === 'windows' ? transmitted(current, item) : undefined) : density(item)
    const max = solar ? solarMax : lossMax
    if (!Number.isFinite(value)) return 'var(--relief)'
    return css((!solar && signedLoss ? diverging : heat)(max ? value / max : 0))
  }

  function choose(id, reveal = false) {
    const item = lookup(id)
    selected = item.id
    if (reveal && item.edge !== undefined) drawing.reveal(item.edge)
    refresh()
  }
  const drawing = drawHouse(shape, { azimuth, label: L('Maison. Choisir une paroi ou tourner avec les flèches.', 'House. Select a surface or turn with the arrow keys.'),
    paint(id) {
      const item = lookup(id)
      return { label: item.label, colour: colour(item), selected: selected === item.id }
    },
    onHover(id, event) {
      const item = lookup(id)
      highlight(item?.group)
      if (!item) return tooltip(event)
      const power = transmitted(current, item)
      const text = layer === 'loss' ? quantity(density(item), 'kWh/m²') : Number.isFinite(power)
        ? L('Soleil par les baies ', 'Sun through windows ') + quantity(power, 'W') : undefined
      tooltip(event, h('div', h('b', item.label), h('br'), n(item.areaM2, 2) + ' m²', text && text !== '–' ? ' · ' + text : ''))
    },
    onSelect: choose, onTurn: next => { azimuth = next }
  })

  const turn = (degrees, title) => h('button.round', { type: 'button', 'aria-label': title, title, onclick: () => drawing.rotateBy(degrees) }, degrees < 0 ? '↶' : '↷')
  const bars = Array.from({ length: 24 }, (_, i) => h('button', { type: 'button',
    onclick: () => selectHour(Math.floor(state.hour / 24) * 24 + i),
    onkeydown(event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      event.stopPropagation()
      const target = bars[i + (event.key === 'ArrowLeft' ? -1 : 1)]
      if (target && !target.disabled) {
        target.click()
        target.focus({ preventScroll: true })
      }
    } }, h('i')))
  const strip = h('div.sunStrip', { role: 'group', 'aria-label': L('Puissance solaire transmise en 24 heures', 'Transmitted solar power over 24 hours') }, bars)
  const peakLabel = h('b')
  const daily = h('div.sunDay', h('div.sunCaption', L('Soleil transmis · 24 h', 'Transmitted sun · 24 h'), peakLabel), strip, h('div.sunAxis', h('span', '00'), h('span', '06'), h('span', '12'), h('span', '18'), h('span', '24')))
  const block = h('section.plate.inspector',
    h('div.inspectTools', layers, h('div.inspectTurn', turn(-30, L('Tourner à gauche', 'Turn left')), turn(30, L('Tourner à droite', 'Turn right')))),
    h('div.houseFigure', drawing.svg, legend, note),
    h('div.inspectPicker', picker, modes), h('div.inspectClock', clock),
    details, daily,
    h('p.hint', L('Cliquez sur une paroi. Faites glisser la maison pour la tourner.', 'Select a surface. Drag the house to turn it.'),
      shape.schematic ? h('span', L(' Les baies sont schématiques. Seules leur surface et leur façade sont déclarées.', ' Windows are schematic. Only area and façade are declared.')) : null))

  function refresh() {
    tooltip()
    const item = lookup(selected)
    const day = Math.floor(state.hour / 24)
    const rows = dayRows(day)
    current = observation()
    picker.value = selected
    for (const button of layers.children) button.setAttribute('aria-pressed', String(button.value === layer))
    for (const button of modes.children) button.setAttribute('aria-pressed', String(button.value === mode))
    clock.textContent = stamp(state.hour)
    const solar = layer === 'sun'
    const windows = items.filter(element => element.group === 'windows')
    const powers = rows?.flatMap(row => windows.map(element => transmitted(row, element))).filter(Number.isFinite)
    solarMax = powers?.length ? Math.max(...powers) : undefined
    const signed = !solar && signedLoss
    const top = solar ? solarMax : lossMax
    const ramp = signed ? diverging : heat
    const colours = Array.from({ length: 9 }, (_, i) => css(ramp(signed ? i / 4 - 1 : i / 8)))
    fill(legend, top > 0 ? [h('span', signed ? n(-top, 1) : '0'),
      h('i', { style: { background: 'linear-gradient(90deg,' + colours.join(',') + ')' } })] : null,
    h('span', quantity(top, solar ? 'W' : 'kWh/m²')))
    note.textContent = solar
      ? L('Soleil transmis à cette heure. L’échelle suit le maximum du jour sur l’ensemble des baies.', 'Sun transmitted this hour. The scale uses the day’s peak across all windows.')
      : L('Couleur : chaleur perdue par m² sur la période. En gris, pas de valeur propre à l’élément.', 'Colour: heat lost per m² over the period. Grey means no value of its own.')
    drawing.repaint()
    fill(details, ...facts(item, current))
    const series = rows?.map(row => transmitted(row, item))
    daily.hidden = !series?.some(Number.isFinite)
    if (!daily.hidden) {
      const peak = Math.max(...series.filter(Number.isFinite))
      bars.forEach((button, i) => {
        const value = series[i]
        const label = stamp(day * 24 + i) + ' · ' + quantity(value, 'W')
        button.title = label
        button.setAttribute('aria-label', label)
        button.setAttribute('aria-pressed', String(i === state.hour % 24))
        button.tabIndex = i === state.hour % 24 ? 0 : -1
        button.disabled = !Number.isFinite(value)
        button.firstChild.style.height = Number.isFinite(value) && peak > 0 ? (value / peak * 100) + '%' : '0%'
      })
      peakLabel.textContent = L('Pic ', 'Peak ') + quantity(peak, 'W')
    }
  }
  updateHour = refresh
  refresh()
  return block
}

export function hour() {
  updateHour?.()
}

function draw() {
  const run = state.run
  updateHour = undefined
  if (!run.report.heatBudget) return fill(root, h('p.empty', L('Le bilan Th-B n’est pas disponible pour ce calcul.', 'No Th-B heat budget is available for this calculation.')))
  const months = periods().find(([id]) => id === period)[2]
  const data = elements(run, months)
  const paths = tally(run.report.heatBudget, months)
  const value = id => paths.find(path => path.id === id).value
  const lossIds = ['air', 'walls', 'roof', 'floor', 'windows', 'bridges']
  // Outside the heating season most of the heat carried out by air leaves through windows opened on
  // cool nights: that is the house cooling itself, so the line says so.
  const airLabel = period === 'winter' ? undefined : L('Air : fenêtres ouvertes et ventilation', 'Air: open windows and ventilation')
  const losses = lossIds.map(id => paths.find(path => path.id === id)).map(path => ({ ...path, label: path.id === 'air' && airLabel ? airLabel : path.label, kWh: -path.value })).sort((a, b) => b.kWh - a.kWh)
  const totalLoss = losses.reduce((sum, item) => sum + item.kWh, 0)
  const reference = state.reference && state.reference !== run && state.reference.report.heatBudget ? tally(state.reference.report.heatBudget, months) : undefined

  function highlight(group) {
    root.querySelectorAll('.lossRow').forEach(row => row.classList.toggle('on', row.dataset.group === group))
    root.querySelectorAll('.house3d .el').forEach(node => {
      const item = data?.lookup(node.dataset.id)
      node.classList.toggle('dim', Boolean(group) && item?.group !== group)
    })
  }

  const biggest = Math.max(1, ...losses.map(item => Math.abs(item.kWh)))
  const list = h('ol.lossList', losses.map(item => {
    const before = reference ? -reference.find(path => path.id === item.id).value : undefined
    const colour = heat(0.25 + 0.75 * Math.max(0, item.kWh) / biggest)
    return h('li.lossRow', { 'data-group': item.id, tabindex: 0, onpointerenter: () => highlight(item.id), onpointerleave: () => highlight(undefined),
      onfocus: () => highlight(item.id), onblur: () => highlight(undefined) },
    h('span.name', item.label),
    h('span.bar', h('i', { style: { width: Math.max(0, 100 * item.kWh / biggest) + '%', background: css(colour) } }),
      before !== undefined ? h('i.refTick', { style: { left: Math.max(0, 100 * before / biggest) + '%' } }) : null),
    h('span.val', n(item.kWh, 0), h('small', ' kWh')),
    h('span.share', totalLoss > 0 ? n(100 * item.kWh / totalLoss, 0) + ' %' : '–'),
    h('ul', item.lines.filter(line => Math.abs(over(line, months)) > 0.5).slice(0, 12).map(line =>
      h('li', lineLabel(line) + ' · ' + n(over(line, months), 0) + ' kWh'))))
  }))

  const free = value('sun') + value('opaque') + value('internal')
  const heating = value('heating'), cooling = -value('cooling')
  const cover = totalLoss > 0 ? 100 * Math.min(1, free / totalLoss) : 0
  const sentence = period === 'summer'
    ? L(`De juin à septembre, le soleil et les apports internes apportent **${n(free, 0)} kWh**. La maison n’en évacue que ${n(totalLoss, 0)}, surtout par les fenêtres ouvertes les nuits fraîches : le calcul [[thb|Th-B]] compte **${n(cooling, 0)} kWh** de besoin de refroidissement, même sans climatiseur.`,
      `From June to September, sun and internal gains bring **${n(free, 0)} kWh**. The house sheds only ${n(totalLoss, 0)}, mostly through windows opened on cool nights: the [[thb|Th-B]] calculation counts **${n(cooling, 0)} kWh** of cooling need, even without an air conditioner.`)
    : L(`${period === 'year' ? 'Sur l’année' : 'Sur la saison de chauffe'}, l’enveloppe laisse partir **${n(totalLoss, 0)} kWh**. Le soleil et les apports internes en couvrent ${n(cover, 0)} %. Le [[need|besoin]] de chauffage fournit le reste : **${n(heating, 0)} kWh**.`,
      `${period === 'year' ? 'Over the year' : 'Over the heating season'}, the envelope lets **${n(totalLoss, 0)} kWh** escape. Sun and internal gains cover ${n(cover, 0)}% of it. The heating [[need|need]] supplies the rest: **${n(heating, 0)} kWh**.`)

  const offset = h('div.offset',
    h('div.stack', { role: 'img', 'aria-label': L('Ce qui compense les pertes', 'What offsets the losses') },
      [['sun', '#f2a600'], ['opaque', '#f47230'], ['internal', '#b23a7f'], ['heating', '#d9482f']].map(([id, colour]) => {
        const amount = Math.max(0, value(id)), path = paths.find(item => item.id === id)
        return h('i', { style: { flex: amount, background: colour }, title: path.label + ' · ' + n(amount, 0) + ' kWh' })
      })),
    h('ul.keys', [['sun', '#f2a600'], ['opaque', '#f47230'], ['internal', '#b23a7f'], ['heating', '#d9482f']].map(([id, colour]) => {
      const path = paths.find(item => item.id === id)
      return h('li', h('i', { style: { background: colour } }), path.label, h('b', n(Math.max(0, value(id)), 0) + ' kWh'))
    })))

  const picker = h('div.segment', { role: 'group', 'aria-label': L('Période', 'Period') }, periods().map(([id, label]) =>
    h('button', { type: 'button', 'aria-pressed': String(period === id), onclick: () => { period = id; draw() } }, label)))

  fill(root,
    h('header.vHead', h('div', h('h1', L('Par où la chaleur s’échappe-t-elle ?', 'Where does the heat escape?')),
      h('p.lede', rich(sentence))), picker),
    h('div.houseGrid',
      explorer(data, run, highlight),
      h('section.plate', h('h2', period === 'summer' ? L('Ce qui évacue la chaleur', 'What carries the heat out') : L('Les pertes, de la plus forte à la plus faible', 'Losses, largest first')), list,
        reference ? h('p.hint', h('i.refTick.inline'), L('Le trait noir marque la première maison de la feuille.', 'The black tick marks the first house of the sheet.')) : null,
        h('h2', period === 'summer' ? L('Ce qui chauffe la maison', 'What heats the house') : L('Ce qui les compense', 'What offsets them')), offset,
        h('p.note', rich(L('Les pertes des parois opaques sont réparties au prorata des conductances. Si le bilan regroupe les baies, la maison laisse leurs pertes individuelles en gris. Le bilan plus bas donne le détail signé.',
          'Opaque losses are allocated by conductance. Where the budget groups windows, individual losses stay grey. The balance below shows signed values.'))))))
}

function lineLabel(line) {
  if (line.bayIndex !== undefined) return L('baie ', 'bay ') + (line.bayIndex + 1)
  return partName(line.componentId ?? line.component)
}

export function render(target) {
  root = target
  draw()
}
