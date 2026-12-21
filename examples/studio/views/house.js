// The house as a thermogram: each element takes the colour of the heat it loses per square metre.
import { h, s, tooltip, fill } from '../dom.js'
import { L, n, rich, p } from '../i18n.js'
import { state, setView } from '../store.js'
import { massing } from '../model.js'
import { drawHouse, measure } from '../house3d.js'
import { heat, css } from '../color.js'
import { tally, periods, over } from '../budget.js'
import { computed } from '../chrome.js'

let azimuth = -34, period = 'winter', root, focus

const faceNames = () => ({ south: L('sud', 'south'), east: L('est', 'east'), north: L('nord', 'north'), west: L('ouest', 'west'),
  'return-north': L('retour nord', 'north return'), 'return-east': L('retour est', 'east return') })

/** Attribute the budget lines of one period to the drawn elements. */
function elements(run, months) {
  const shape = massing(run.house)
  const budget = run.report.heatBudget
  if (!shape || !budget) return undefined
  const areas = measure(shape)
  const lines = kind => budget.lines.filter(line => line.component === kind)
  const total = kind => lines(kind).reduce((sum, line) => sum + over(line, months), 0)
  const names = faceNames()
  const items = []
  // Walls: the component identifier ends with the face it belongs to.
  const order = shape.faces.map((face, index) => ({ face, index })).sort((a, b) => b.face.length - a.face.length)
  const wallKWh = shape.faces.map(() => 0)
  let unplaced = 0
  for (const line of lines('wall')) {
    const hit = order.find(({ face }) => new RegExp('(^|[-:])' + face + '$').test(line.componentId ?? ''))
    if (hit) wallKWh[hit.index] += over(line, months)
    else unplaced += over(line, months)
  }
  const wallArea = areas.walls.reduce((a, b) => a + b, 0)
  shape.faces.forEach((face, index) => items.push({ id: 'wall:' + index, group: 'walls', label: L('Mur ', 'Wall ') + (names[face] ?? face),
    kWh: wallKWh[index] + unplaced * areas.walls[index] / wallArea, areaM2: areas.walls[index] }))
  const windowLines = lines('window')
  const glazed = shape.windows.reduce((sum, bay) => sum + bay.areaM2, 0)
  const windowsTotal = total('window') + total('vr-box')
  const indexed = windowLines.filter(line => line.bayIndex !== undefined)
  for (const bay of shape.windows) {
    const own = indexed.filter(line => line.bayIndex === bay.index).reduce((sum, line) => sum + over(line, months), 0)
    const share = indexed.length ? own / Math.max(1e-9, indexed.reduce((sum, line) => sum + over(line, months), 0)) : bay.areaM2 / glazed
    items.push({ id: 'window:' + bay.index, group: 'windows', label: L('Baie ', 'Bay ') + (names[shape.faces[bay.edge]] ?? shape.faces[bay.edge]),
      kWh: windowsTotal * share, areaM2: bay.areaM2 })
  }
  const roof = total('roof')
  const roofIds = shape.ridge === undefined ? ['roof'] : ['roof:0', 'roof:1']
  for (const id of roofIds) items.push({ id, group: 'roof', label: shape.attic ? L('Plafond sous combles', 'Ceiling under the attic') : L('Toiture', 'Roof'),
    kWh: roof / roofIds.length, areaM2: areas.roof / roofIds.length })
  items.push({ id: 'floor', group: 'floor', label: L('Plancher bas', 'Ground floor'), kWh: total('floor'), areaM2: areas.floor })
  return { shape, items }
}

function draw() {
  const run = state.run
  const months = periods().find(([id]) => id === period)[2]
  const data = elements(run, months)
  const paths = tally(run.report.heatBudget, months)
  const value = id => paths.find(path => path.id === id).value
  const lossIds = ['air', 'walls', 'roof', 'floor', 'windows', 'bridges']
  const losses = lossIds.map(id => paths.find(path => path.id === id)).map(path => ({ ...path, kWh: -path.value })).sort((a, b) => b.kWh - a.kWh)
  const totalLoss = losses.reduce((sum, item) => sum + item.kWh, 0)
  const reference = state.reference && state.reference !== run && state.reference.report.heatBudget ? tally(state.reference.report.heatBudget, months) : undefined

  const figure = h('div.houseFigure')
  let legend = null
  if (data) {
    const density = item => item.kWh / item.areaM2
    const top = Math.max(1, ...data.items.map(density))
    const byId = new Map(data.items.map(item => [item.id, item]))
    const render = () => {
      const svg = drawHouse(data.shape, { azimuth, label: L('Vue axonométrique de la maison, colorée selon les pertes par mètre carré', 'Axonometric view of the house, coloured by heat loss per square metre'),
        paint: shape => {
          const item = byId.get(shape.id)
          if (!item) return undefined
          return { fill: css(heat(0.12 + 0.88 * Math.max(0, density(item)) / top)) }
        },
        onHover: (id, event) => {
          const item = id && byId.get(id)
          highlight(item?.group)
          tooltip(event, item ? h('div', h('b', item.label), h('br'), n(item.kWh, 0) + ' kWh · ' + n(item.areaM2, 1) + ' m²', h('br'),
            n(density(item), 1) + ' kWh/m²') : undefined)
        },
        onTurn: (next, done) => { if (next !== undefined) azimuth = next; if (!done || next !== undefined) render() } })
      figure.replaceChildren(svg, h('p.hint', data.shape.schematic
        ? L('Faites glisser pour tourner. Les baies sont centrées par convention : seules leurs surfaces sont déclarées.', 'Drag to turn. Windows are centred by convention: only their areas are declared.')
        : L('Faites glisser pour tourner la maison.', 'Drag to turn the house.')))
      if (focus) highlight(focus)
    }
    render()
    legend = h('div.ramp', h('span', '0'), h('i', { style: { background: 'linear-gradient(90deg,' + [0.12, 0.3, 0.5, 0.7, 0.85, 1].map(t => css(heat(t))).join(',') + ')' } }),
      h('span', n(top, 0) + ' kWh/m²'))
  } else {
    figure.append(h('p.empty', L('Cette déclaration n’a pas de géométrie que l’atelier sait dessiner. Le classement des pertes reste disponible.', 'This declaration has no geometry the studio can draw. The ranking of losses is still available.')))
  }

  function highlight(group) {
    focus = group
    root.querySelectorAll('.lossRow').forEach(row => row.classList.toggle('on', row.dataset.group === group))
    root.querySelectorAll('.house3d .el').forEach(node => {
      const item = data?.items.find(entry => entry.id === node.dataset.id)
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
    h('span.share', n(100 * item.kWh / totalLoss, 0) + ' %'),
    h('ul.lv2', item.lines.filter(line => Math.abs(over(line, months)) > 0.5).slice(0, 12).map(line =>
      h('li', lineLabel(line) + ' · ' + n(over(line, months), 0) + ' kWh'))))
  }))

  const free = value('sun') + value('opaque') + value('internal')
  const heating = value('heating'), cooling = -value('cooling')
  const cover = totalLoss > 0 ? 100 * Math.min(1, free / totalLoss) : 0
  const sentence = period === 'summer'
    ? L(`De juin à septembre, le soleil et les apports internes apportent **${n(free, 0)} kWh**. L’enveloppe n’en évacue que ${n(totalLoss, 0)} : le calcul [[thb|Th-B]] compte **${n(cooling, 0)} kWh** de besoin de refroidissement, même sans climatiseur.`,
      `From June to September, sun and internal gains bring **${n(free, 0)} kWh**. The envelope sheds only ${n(totalLoss, 0)}: the [[thb|Th-B]] calculation counts **${n(cooling, 0)} kWh** of cooling need, even without an air conditioner.`)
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
      h('section.plate', figure, legend),
      h('section.plate', h('h2', L('Les pertes, de la plus forte à la plus faible', 'Losses, largest first')), list,
        reference ? h('p.hint', h('i.refTick.inline'), L('Le trait clair marque la référence épinglée.', 'The pale tick marks the pinned reference.')) : null,
        h('h2', period === 'summer' ? L('Ce qui chauffe la maison', 'What heats the house') : L('Ce qui les compense', 'What offsets them')), offset,
        h('p.note.lv2', rich(L('Les pertes par les parois opaques sont réparties au prorata des conductances ; celles des baies sont suivies une à une. Le détail signé est dans la vue **Bilan**.',
          'Losses through opaque elements are split pro rata to their conductances; windows are tracked one by one. The signed detail is in the **Balance** view.'))))),
    pipeline(run))
}

function lineLabel(line) {
  const names = faceNames()
  if (line.bayIndex !== undefined) return L('baie ', 'bay ') + (line.bayIndex + 1)
  const tail = (line.componentId ?? line.component).replace(/^.*?-part-/, '').replace(/^wall-/, '')
  return tail.split(':').map(part => names[part] ?? part).join(' · ')
}

/** The method as a map: what feeds each calculation and which indicator it produces. */
function pipeline(run) {
  const { report } = run
  const box = (x, y, w, hgt, tag, title, lines, view, tone) => {
    const group = s('g.pipeBox', { transform: `translate(${x} ${y})`, tabindex: view ? 0 : undefined, role: view ? 'link' : undefined, 'data-tone': tone },
      s('rect', { width: w, height: hgt, rx: 10 }),
      s('text.tag', { x: 14, y: 22 }, tag), s('text.title', { x: 14, y: 44 }, title),
      lines.map((line, index) => s('text.line', { x: 14, y: 64 + 17 * index }, line)))
    if (view) {
      group.addEventListener('click', () => setView(view))
      group.addEventListener('keydown', event => { if (event.key === 'Enter') setView(view) })
    }
    return group
  }
  const link = (x1, y1, x2, y2) => s('path.pipeLink', { d: `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}` })
  const site = run.house.site
  const bbio = report.bbio, parts = computed(bbio) ? bbio.detail.components : undefined
  const recap = computed(bbio) ? bbio.detail.envelopeSurfaceRecaps?.[0] : undefined
  const area = parts ? bbio.detail.referenceSurface.value : undefined
  const svg = s('svg.pipeline', { viewBox: '0 0 1000 318', role: 'group', 'aria-label': L('Le fil du calcul Th-BCE', 'The thread of the Th-BCE calculation') })
  const full = !run.shell
  svg.append(
    link(230, 60, 300, 60), link(230, 160, 300, 60), full ? link(230, 60, 300, 160) : null, full ? link(230, 160, 300, 160) : null,
    full ? link(230, 160, 300, 262) : null, full ? link(230, 262, 300, 262) : null, full ? link(230, 60, 300, 262) : null,
    link(560, 60, 640, 60), full ? link(560, 160, 640, 160) : null, full ? link(560, 262, 640, 262) : null,
    full ? link(880, 160, 905, 212) : null,
    box(10, 14, 220, 92, L('Entrée', 'Input'), L('Climat', 'Climate'), [(site.climateZone ?? '') + ' · ' + site.altitude + ' m', L('8 760 heures conventionnelles', '8,760 conventional hours')], 'year'),
    box(10, 114, 220, 92, L('Entrée', 'Input'), L('Enveloppe', 'Envelope'), recap?.envelope?.total?.areaM2
      ? [n(recap.envelope.total.areaM2, 0) + L(' m² de parois', ' m² of envelope'), n(recap.bays.total.areaM2, 1) + L(' m² de baies · ', ' m² of windows · ') + n(area, 0) + ' m² SHAB']
      : [L('Parois, baies, inertie', 'Elements, windows, inertia')], 'house'),
    box(300, 14, 260, 92, 'Th-B', L('Besoins du bâti', 'Needs of the fabric'), parts
      ? [L('chauffage ', 'heating ') + n(parts.heatingNeeds, 1) + L(' · froid ', ' · cooling ') + n(parts.coolingNeeds, 1), L('éclairage ', 'lighting ') + n(parts.lightingNeeds, 1) + L(' kWh/m²·an', ' kWh/m²·yr')]
      : [L('Non calculé', 'Not computed')], 'balance'),
    box(640, 14, 240, 92, L('Indicateur', 'Indicator'), 'Bbio', [computed(bbio) ? n(bbio.value, 1) + ' points' : '–', L('2 × ch + 2 × fr + 5 × écl', '2 × heat + 2 × cool + 5 × light')], 'balance', 'out'))
  if (full) {
    const dh = report.dh, final = report.finalEnergy, cep = report.cep
    svg.append(
      box(10, 216, 220, 92, L('Entrée', 'Input'), L('Équipements', 'Equipment'), [L('émetteurs, générateurs,', 'emitters, generators,'), L('ballon, ventilation, PV', 'tank, ventilation, PV')], 'energy'),
      box(300, 114, 260, 92, 'Th-D', L('Été sans climatisation', 'Summer without cooling'), computed(dh)
        ? [n(dh.detail.hoursAtOrAboveComfort, 0) + L(' h occupées au-dessus', ' occupied hours above'), L('de la limite de confort', 'the comfort limit')] : [L('Non calculé', 'Not computed')], 'summer'),
      box(640, 114, 240, 92, L('Indicateur', 'Indicator'), 'DH', [computed(dh) ? n(dh.value, 0) + ' °C·h' : '–', L('seuils 350 et 1 250', 'thresholds 350 and 1,250')], 'summer', 'out'),
      box(300, 216, 260, 92, 'Th-C', L('Consommations', 'Consumption'), computed(final)
        ? [n(final.value, 0) + L(' kWh achetés par an', ' kWh bought per year'), L('par usage et par énergie', 'per use and per carrier')] : [L('Non calculé', 'Not computed')], 'energy'),
      box(640, 216, 240, 92, L('Indicateurs', 'Indicators'), 'Cep · Cep,nr', [computed(cep) ? n(cep.value, 1) + ' · ' + n(report.cepNr?.value, 1) + ' kWhep/m²' : '–',
        L('achats × coefficient d’énergie', 'purchases × carrier factor')], 'energy', 'out'),
      s('text.pipeNote', { x: 892, y: 188 }, L('forfait', 'allowance')), s('text.pipeNote', { x: 892, y: 203 }, L('de froid', 'for cooling')))
  }
  return h('section.plate.wide', h('h2', L('Le fil du calcul', 'The thread of the calculation')),
    p('Trois calculs horaires se succèdent sur la même maison. Chaque case ouvre la vue qui l’explique.',
      'Three hourly calculations follow one another on the same house. Each box opens the view that explains it.', 'note'), svg)
}

export function render(target) {
  root = target
  draw()
}
