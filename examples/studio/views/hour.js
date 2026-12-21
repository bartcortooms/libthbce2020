// One hour of Th-B, laid open: three temperatures, five conductances and the powers that move them.
import { replayBbio } from '../../../dist/index.js'
import { h, s, tooltip, fill, narrow } from '../dom.js'
import { L, n, signed, rich, p, stamp, auto, legalOffset, sci } from '../i18n.js'
import { state, observation, selectHour } from '../store.js'
import { temperature, css, inkOn } from '../color.js'
import { linear, ticks, linePath, signedBars, legend } from '../charts.js'
import { annex } from '../glossary.js'
import { hourPicker } from '../timeline.js'

let root, body, extra = 0

// The chart covers the legal day of the selected hour, so its heading and the sentence above name the same date.
const dayStart = hour => {
  const shift = legalOffset(hour)
  return Math.max(0, Math.min(8760 - 24, Math.floor((hour + shift) / 24) * 24 - shift))
}

const warm = '#f47230', cool = '#257de0', neutral = '#8a94a3', indoor = '#b8450f'

/** The 24 hours around the selected one, drawn from the annual curves so it appears at once. */
function dayChart() {
  const run = state.run, curves = run.curves.bbio
  const from = dayStart(state.hour)
  const slice = key => Array.from(curves[key].subarray(from, from + 24))
  const outdoor = slice('outdoor'), free = slice('free'), operative = slice('operative'), heating = slice('heating'), cooling = slice('cooling')
  const before = state.reference && state.reference !== run ? state.reference.curves.bbio : undefined
  const width = narrow() ? 420 : 720, top = 12, mid = 168, low = 262, left = 44, right = 12
  const x = hour => left + (width - left - right) * (hour + 0.5) / 24
  const all = [...outdoor, ...free, ...operative]
  const floor = Math.min(...all) - 1, ceiling = Math.max(...all) + 1
  const marks = ticks(floor, ceiling, 4)
  const y = linear(floor, ceiling, mid, top)
  const peak = Math.max(1, ...heating, ...cooling, ...(before ? [...before.heating.subarray(from, from + 24), ...before.cooling.subarray(from, from + 24)] : []))
  const yp = linear(0, peak, low, mid + 34)
  const svg = s('svg.chart.dayChart', { viewBox: `0 0 ${width} ${low + 22}`, role: 'slider', tabindex: 0, 'aria-valuemin': 0, 'aria-valuemax': 23,
    'aria-valuenow': state.hour - from, 'aria-label': L('Heure du jour', 'Hour of the day') })
  for (const mark of marks) svg.append(s('line.grid', { x1: left, x2: width - right, y1: y(mark), y2: y(mark) }),
    s('text.axis', { x: left - 7, y: y(mark) + 4, 'text-anchor': 'end' }, n(mark, 0) + '°'))
  svg.append(s('line.grid', { x1: left, x2: width - right, y1: low, y2: low }), s('text.axis', { x: left - 7, y: yp(peak) + 4, 'text-anchor': 'end' }, auto(peak)),
    s('text.axis', { x: left - 7, y: low + 3, 'text-anchor': 'end' }, '0 W'))
  const band = (width - left - right) / 24
  for (let hour = 0; hour < 24; hour++) {
    const value = heating[hour] > 0 ? heating[hour] : cooling[hour]
    if (value > 0) svg.append(s('rect', { x: x(hour) - band * 0.3, y: yp(value), width: band * 0.6, height: low - yp(value), rx: 2, fill: heating[hour] > 0 ? '#d9482f' : '#257de0' }))
    if (before) {
      const was = Math.max(before.heating[from + hour], before.cooling[from + hour])
      if (was > 0) svg.append(s('line.refStep', { x1: x(hour) - band * 0.36, x2: x(hour) + band * 0.36, y1: yp(was), y2: yp(was) }))
    }
    if (hour % 3 === 0) svg.append(s('text.axis', { x: x(hour), y: low + 16, 'text-anchor': 'middle' }, ((from + hour + legalOffset(from + hour)) % 24) + ' h'))
  }
  svg.append(s('path.line.dashed', { d: linePath(free, x, y), stroke: neutral }),
    s('path.line', { d: linePath(outdoor, x, y), stroke: cool }),
    s('path.line.thick', { d: linePath(operative, x, y), stroke: indoor }))
  const now = state.hour - from
  svg.append(s('line.cursor', { x1: x(now), x2: x(now), y1: top - 4, y2: low }),
    s('circle', { cx: x(now), cy: y(operative[now]), r: 4.5, fill: indoor, stroke: '#ffffff', 'stroke-width': 2 }),
    s('circle', { cx: x(now), cy: y(outdoor[now]), r: 4, fill: cool, stroke: '#ffffff', 'stroke-width': 2 }))
  const pick = event => {
    const box = svg.getBoundingClientRect()
    const fraction = ((event.clientX - box.left) / box.width * width - left) / (width - left - right)
    return Math.min(23, Math.max(0, Math.floor(fraction * 24)))
  }
  svg.addEventListener('click', event => selectHour(from + pick(event)))
  svg.addEventListener('pointermove', event => {
    const hour = pick(event)
    tooltip(event, h('div', h('b', stamp(from + hour)), h('div', L('Extérieur ', 'Outdoor ') + n(outdoor[hour], 1) + ' °C'),
      h('div', L('Sans équipement ', 'Without equipment ') + n(free[hour], 1) + ' °C'), h('div', L('Opérative ', 'Operative ') + n(operative[hour], 1) + ' °C'),
      heating[hour] > 0 ? h('div', L('Chauffage ', 'Heating ') + n(heating[hour], 0) + ' W') : null, cooling[hour] > 0 ? h('div', L('Froid ', 'Cooling ') + n(cooling[hour], 0) + ' W') : null))
  })
  svg.addEventListener('pointerleave', event => tooltip(event))
  svg.addEventListener('keydown', event => {
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -now, End: 23 - now }[event.key]
    if (step !== undefined) { event.preventDefault(); selectHour(state.hour + step) }
  })
  return svg
}

/** The network itself. Heat enters from the right, leaks to the outside on the left, and the mass stores the difference. */
function network(group, outdoorC) {
  const { model, mean, inputs, flows } = group
  const svg = s('svg.network', { viewBox: '0 0 980 560', role: 'img',
    'aria-label': L('Réseau thermique à trois nœuds : air, surfaces, masse et extérieur', 'Three-node thermal network: air, surfaces, mass and outside') })
  const nx = 470, ys = { air: 96, surface: 262, mass: 428 }
  const exchange = {
    air: model.airOutsideWK * (outdoorC - mean.airC),
    surface: model.surfaceOutsideWK * (outdoorC - mean.surfaceC),
    mass: model.massOutsideWK * (outdoorC - mean.massC)
  }
  const surfaceToAir = model.airSurfaceWK * (mean.surfaceC - mean.airC)
  const massToSurface = model.surfaceMassWK * (mean.massC - mean.surfaceC)
  const biggest = Math.max(100, ...Object.values(exchange).map(Math.abs), Math.abs(surfaceToAir), Math.abs(massToSurface), Math.abs(inputs.airW), Math.abs(inputs.surfaceW), Math.abs(inputs.massW))
  const thick = watts => 1.5 + 9 * Math.sqrt(Math.abs(watts) / biggest)

  // A link is a bar whose thickness follows the power, ending in an arrowhead that points where the heat goes.
  function link(x1, y1, x2, y2, watts, colour, title) {
    const [ax, ay, bx, by] = watts >= 0 ? [x1, y1, x2, y2] : [x2, y2, x1, y1]
    const length = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / length, uy = (by - ay) / length
    const width = thick(watts), head = Math.abs(watts) < 1 ? 0 : Math.max(9, width * 1.1), half = Math.max(5, width * 0.5 + 3.5)
    const tx = bx - ux * head, ty = by - uy * head
    const group = s('g.link', s('path.heat', { d: `M${ax} ${ay}L${tx} ${ty}`, stroke: colour, 'stroke-width': width, opacity: Math.abs(watts) < 1 ? .35 : 1 }))
    // A light dash drifts along the bar towards the arrowhead, faster for larger powers.
    if (head) group.append(s('path.drift', { d: `M${ax} ${ay}L${tx} ${ty}`, 'stroke-width': Math.max(1.5, width * 0.34),
      style: { 'animation-duration': (2.4 - 1.5 * Math.sqrt(Math.abs(watts) / biggest)).toFixed(2) + 's' } }))
    if (head) group.append(s('path.head', { fill: colour, d: `M${bx} ${by}L${tx - uy * half} ${ty + ux * half}L${tx + uy * half} ${ty - ux * half}Z` }))
    group.append(s('title', title))
    return group
  }
  const tag = (x, y, lines, anchor = 'middle', cls = '') => s('text.tag ' + cls, { x, y, 'text-anchor': anchor },
    lines.map((line, index) => s('tspan', { x, dy: index ? 15 : 0, class: index ? 'sub' : '' }, line)))

  // Outside: one temperature for the whole boundary.
  const outside = css(temperature(outdoorC))
  svg.append(s('rect.outside', { x: 58, y: 44, width: 64, height: 436, rx: 32, fill: outside }),
    s('text.outsideT', { x: 90, y: 268, 'text-anchor': 'middle', fill: inkOn(temperature(outdoorC)) }, n(outdoorC, 1) + '°'),
    s('text.nodeName', { x: 90, y: 30, 'text-anchor': 'middle' }, L('Extérieur', 'Outside')),
    s('text.sym', { x: 90, y: 506, 'text-anchor': 'middle' }, s('tspan', 'θ'), s('tspan.sub', { dy: 4 }, 'e')))

  // House outline behind the nodes.
  svg.append(s('path.shell', { d: 'M306 520V70L470 16 634 70V520Z' }))

  const names = {
    air: [L('Air', 'Air'), 'i', L('ce que mesure un thermomètre', 'what a thermometer reads')],
    surface: [L('Surfaces', 'Surfaces'), 's', L('parois intérieures qui rayonnent', 'interior surfaces that radiate')],
    mass: [L('Masse', 'Mass'), 'm', L('dalles et murs lourds : l’inertie', 'slabs and heavy walls: inertia')]
  }
  const conductance = { air: ['H_ei', model.airOutsideWK, L('renouvellement d’air', 'air renewal')],
    surface: ['H_es', model.surfaceOutsideWK, L('baies vitrées', 'windows')], mass: ['H_em', model.massOutsideWK, L('parois opaques', 'opaque elements')] }
  const injected = { air: inputs.airW, surface: inputs.surfaceW, mass: inputs.massW }
  const split = {
    air: [flows.solarAirW, flows.internalAirW, flows.systemAirW],
    surface: [flows.solarSurfaceW, flows.internalSurfaceW, flows.systemSurfaceW],
    mass: [flows.solarMassW, flows.internalMassW, flows.systemMassW]
  }
  for (const key of ['air', 'surface', 'mass']) {
    const y = ys[key], out = exchange[key], inn = injected[key]
    const [symbol, value, what] = conductance[key]
    // Positive exchange enters the node from outside: travel left to right.
    svg.append(link(122, y, nx - 46, y, out, out >= 0 ? warm : cool, what),
      tag(214, y - 14, [signed(out, 0) + ' W']), s('text.tag.sub.lv2', { x: 214, y: y + 24, 'text-anchor': 'middle' }, what),
      s('text.tag.sub.lv3', { x: 214, y: y + 39, 'text-anchor': 'middle' }, symbol.replace('_', ' ') + ' = ' + n(value, 1) + ' W/K'))
    // Injected power arrives from the right when positive.
    svg.append(link(826, y, nx + 46, y, inn, inn >= 0 ? warm : cool, L('puissance injectée', 'injected power')),
      tag(726, y - 14, [signed(inn, 0) + ' W']))
    const [sun, internal, system] = split[key]
    const parts = [[L('soleil', 'sun'), sun, '#f2a600'], [L('internes', 'internal'), internal, '#b23a7f'], [L('système', 'system'), system, system >= 0 ? '#d9482f' : '#257de0']]
    parts.forEach(([label, watts, colour], index) => svg.append(
      s('rect', { x: 842, y: y - 26 + index * 19, width: 10, height: 10, rx: 2, fill: colour, opacity: Math.abs(watts) < 0.5 ? .25 : 1 }),
      s('text.tag.sub', { x: 858, y: y - 17 + index * 19, opacity: Math.abs(watts) < 0.5 ? .45 : 1 }, label + ' ' + signed(watts, 0) + ' W')))
  }
  svg.append(link(nx, ys.surface - 46, nx, ys.air + 46, surfaceToAir, neutral, 'H_is'), tag(nx + 20, (ys.air + ys.surface) / 2 + 4, [signed(surfaceToAir, 0) + ' W'], 'start'),
    s('text.tag.sub.lv3', { x: nx - 20, y: (ys.air + ys.surface) / 2 + 4, 'text-anchor': 'end' }, 'H is = ' + n(model.airSurfaceWK, 0) + ' W/K'),
    link(nx, ys.mass - 46, nx, ys.surface + 46, massToSurface, neutral, 'H_ms'), tag(nx + 20, (ys.surface + ys.mass) / 2 + 4, [signed(massToSurface, 0) + ' W'], 'start'),
    s('text.tag.sub.lv3', { x: nx - 20, y: (ys.surface + ys.mass) / 2 + 4, 'text-anchor': 'end' }, 'H ms = ' + n(model.surfaceMassWK, 0) + ' W/K'))

  for (const key of ['air', 'surface', 'mass']) {
    const y = ys[key], value = mean[key + 'C'], colour = temperature(value)
    const [name, symbol, what] = names[key]
    const node = s('g.node', s('circle', { cx: nx, cy: y, r: 44, fill: css(colour) }),
      s('text.nodeT', { x: nx, y: y + 9, 'text-anchor': 'middle', fill: inkOn(colour) }, n(value, 1) + '°'),
      s('title', name + ' · ' + what))
    svg.append(node, s('text.nodeName', { x: nx - 62, y: y - 30, 'text-anchor': 'end' }, name),
      s('text.sym', { x: nx - 62, y: y - 10, 'text-anchor': 'end' }, s('tspan', 'θ'), s('tspan.sub', { dy: 4 }, symbol)))
  }
  // The mass is the only node with a capacity: show what it stores this hour.
  const storing = flows.storageW
  const rise = group.end.massC - group.previousMassC
  svg.append(s('rect.reservoir', { x: nx - 70, y: 492, width: 140, height: 30, rx: 8 }),
    s('rect', { x: nx - 66, y: 496, width: Math.max(2, 132 * Math.min(1, Math.abs(storing) / biggest)), height: 22, rx: 5, fill: storing >= 0 ? warm : cool, opacity: .85 }),
    s('text.tag', { x: nx + 84, y: 505 }, (storing >= 0 ? L('stocke ', 'stores ') : L('restitue ', 'releases ')) + n(Math.abs(storing), 0) + ' W'),
    s('text.tag.sub', { x: nx + 84, y: 521 }, L('masse ', 'mass ') + signed(rise, 2) + ' K' + L(' sur l’heure', ' over the hour')),
    s('text.tag.sub.lv3', { x: nx - 84, y: 512, 'text-anchor': 'end' }, 'C m = ' + n(model.capacityJK / 1e6, 2) + ' MJ/K'))
  return svg
}

function story(row, group) {
  const occupied = group.occupied ? L('occupée', 'occupied') : L('inoccupée', 'unoccupied')
  const free = group.freeOperativeC
  const base = L(`Le ${stamp(state.hour, true).replace(' · ', ' à ')}, il fait **${n(row.outdoorC, 1)} °C** dehors et la maison est ${occupied}. Sans chauffage ni refroidissement, sa [[operative|température opérative]] moyenne sur l’heure serait de **${n(free, 1)} °C**.`,
    `On ${stamp(state.hour, true).replace(' · ', ' at ')}, it is **${n(row.outdoorC, 1)} °C** outside and the house is ${occupied}. Without heating or cooling, its mean [[operative|operative temperature]] over the hour would be **${n(free, 1)} °C**.`)
  if (group.heatingW > 0.5) return base + L(` La consigne est de ${n(group.heatingSetpointC, 0)} °C : il faut **${n(group.heatingW, 0)} W** de chauffage.`, ` The setpoint is ${n(group.heatingSetpointC, 0)} °C: **${n(group.heatingW, 0)} W** of heating is needed.`)
  if (group.coolingW > 0.5) return base + L(` La limite haute est de ${n(group.coolingSetpointC, 0)} °C : il faut évacuer **${n(group.coolingW, 0)} W**.`, ` The upper limit is ${n(group.coolingSetpointC, 0)} °C: **${n(group.coolingW, 0)} W** must be removed.`)
  if (free < group.heatingSetpointC && !group.heatingAuthorized) return base + L(' Le chauffage n’est pas autorisé à cette saison : aucun besoin n’est compté.', ' Heating is not authorised in this season: no need is counted.')
  if (free > group.coolingSetpointC && !group.coolingAuthorized) return base + L(' Le refroidissement n’est pas autorisé à cette saison : aucun besoin n’est compté.', ' Cooling is not authorised in this season: no need is counted.')
  return base + L(` Elle reste entre les consignes de ${n(group.heatingSetpointC, 0)} et ${n(group.coolingSetpointC, 0)} °C : **aucun besoin**, les apports suffisent.`, ` It stays between the ${n(group.heatingSetpointC, 0)} and ${n(group.coolingSetpointC, 0)} °C setpoints: **no need**, the gains are enough.`)
}

function equations(group, outdoorC) {
  const { model: m, mean, inputs } = group
  const D = m.capacityJK / 3600
  const f = value => n(value, 2), g = value => (value < 0 ? '− ' : '+ ') + n(Math.abs(value), 1)
  const air = inputs.airW + m.airOutsideWK * (outdoorC - mean.airC) + m.airSurfaceWK * (mean.surfaceC - mean.airC)
  const surface = inputs.surfaceW + m.surfaceOutsideWK * (outdoorC - mean.surfaceC) + m.airSurfaceWK * (mean.airC - mean.surfaceC) + m.surfaceMassWK * (mean.massC - mean.surfaceC)
  const mass = inputs.massW + m.massOutsideWK * (outdoorC - mean.massC) + m.surfaceMassWK * (mean.surfaceC - mean.massC) - 2 * D * (mean.massC - group.previousMassC)
  const line = (symbolic, numeric, residual) => h('div.eqBlock', h('p.eq', h('var', { html: symbolic })), h('p.eq.num', numeric), h('small', L('résidu ', 'residual ') + sci(residual) + ' W'))
  return h('div.equations',
    line('0 = Φ<sub>i</sub> + H<sub>ei</sub> (θ<sub>e</sub> − θ<sub>i</sub>) + H<sub>is</sub> (θ<sub>s</sub> − θ<sub>i</sub>)',
      `0 ≈ ${f(inputs.airW)} + ${f(m.airOutsideWK)} × (${f(outdoorC)} − ${f(mean.airC)}) + ${f(m.airSurfaceWK)} × (${f(mean.surfaceC)} − ${f(mean.airC)})`, air),
    line('0 = Φ<sub>s</sub> + H<sub>es</sub> (θ<sub>e</sub> − θ<sub>s</sub>) + H<sub>is</sub> (θ<sub>i</sub> − θ<sub>s</sub>) + H<sub>ms</sub> (θ<sub>m</sub> − θ<sub>s</sub>)',
      `0 ≈ ${f(inputs.surfaceW)} + ${f(m.surfaceOutsideWK)} × (${f(outdoorC)} − ${f(mean.surfaceC)}) + ${f(m.airSurfaceWK)} × (${f(mean.airC)} − ${f(mean.surfaceC)}) + ${f(m.surfaceMassWK)} × (${f(mean.massC)} − ${f(mean.surfaceC)})`, surface),
    line('2 (C<sub>m</sub> / 3600) (θ<sub>m</sub> − θ<sub>m,préc</sub>) = Φ<sub>m</sub> + H<sub>em</sub> (θ<sub>e</sub> − θ<sub>m</sub>) + H<sub>ms</sub> (θ<sub>s</sub> − θ<sub>m</sub>)',
      `2 × ${f(D)} × (${f(mean.massC)} − ${f(group.previousMassC)}) ≈ ${f(inputs.massW)} ${g(m.massOutsideWK * (outdoorC - mean.massC))} ${g(m.surfaceMassWK * (mean.surfaceC - mean.massC))}`, mass))
}

function replayBlock(group) {
  let observed
  try { observed = replayBbio(group) } catch (error) { return h('p.note', L('Rejeu indisponible pour cette heure : ', 'Replay unavailable for this hour: ') + error.message) }
  const error = Math.max(...['airC', 'surfaceC', 'massC', 'operativeC'].flatMap(key => [Math.abs(observed.mean[key] - group.mean[key]), Math.abs(observed.end[key] - group.end[key])]))
  const result = h('div.trial', { role: 'status' })
  const show = () => {
    try {
      const trial = replayBbio({ ...group, inputs: { ...group.inputs, airW: group.inputs.airW + extra } })
      const row = (label, a, b, unit, digits = 2) => h('tr', h('th', { scope: 'row' }, label), h('td', n(a, digits) + ' ' + unit), h('td', n(b, digits) + ' ' + unit), h('td', signed(b - a, digits) + ' ' + unit))
      result.replaceChildren(h('table.grid', h('thead', h('tr', h('th'), h('th', L('Heure observée', 'Observed hour')), h('th', L('Essai', 'Trial')), h('th', 'Δ'))),
        h('tbody', row(L('Air, moyenne', 'Air, mean'), observed.mean.airC, trial.mean.airC, '°C'),
          row(L('Opérative, moyenne', 'Operative, mean'), observed.mean.operativeC, trial.mean.operativeC, '°C'),
          row(L('Masse, fin d’heure', 'Mass, end of hour'), observed.end.massC, trial.end.massC, '°C', 3),
          row(L('Puissance stockée', 'Stored power'), observed.flows.storageW, trial.flows.storageW, 'W', 0),
          row(L('Pertes vers l’extérieur', 'Losses to outside'), observed.flows.ventilationLossW + observed.flows.transmissionLossW, trial.flows.ventilationLossW + trial.flows.transmissionLossW, 'W', 0))))
    } catch (failure) { result.replaceChildren(h('p.note', failure.message)) }
  }
  const output = h('output', signed(extra, 0) + ' W')
  const slider = h('input', { type: 'range', min: -1500, max: 1500, step: 50, value: extra, 'aria-label': L('Puissance ajoutée dans l’air', 'Power added to the air'),
    oninput: event => { extra = event.target.valueAsNumber; output.textContent = signed(extra, 0) + ' W'; show() } })
  show()
  return h('div.replay', p(`Le rejeu résout à nouveau cette heure à partir de la masse précédente, de la température extérieure, des trois puissances nodales, des conductances et de la capacité. Il retrouve le calcul annuel à **${sci(error)} K** près.`,
    `The replay solves this hour again from the previous mass temperature, the outdoor temperature, the three node powers, the conductances and the capacity. It matches the annual run within **${sci(error)} K**.`, 'note'),
  h('div.control', h('label', L('Et si on ajoutait de la puissance dans l’air ?', 'What if power were added to the air?')), output, slider),
  result,
  p('L’essai garde les décisions de régulation de l’heure observée : il ne prédit pas une économie annuelle. Une partie de la puissance ajoutée part dans la masse au lieu de réchauffer l’air : c’est l’inertie.',
    'The trial keeps the control decisions of the observed hour: it does not predict an annual saving. Part of the added power goes into the mass instead of warming the air: that is inertia.', 'note'))
}

function bays(group) {
  if (!group.bays?.length) return null
  const facing = bay => typeof bay.orientation === 'number' ? n(bay.orientation, 0) + '°' : ({ S: L('sud', 'south'), N: L('nord', 'north'), E: L('est', 'east'), W: L('ouest', 'west') })[bay.orientation] ?? bay.orientation
  return h('section.plate.lv2', h('h2', L('Les baies à cette heure', 'The windows this hour')),
    h('div.scroll', h('table.grid', h('thead', h('tr', h('th', L('Baie', 'Window')), h('th', L('Éclairement', 'Irradiance')), h('th', { title: 'Fs1' }, L('Soleil transmis', 'Sun transmitted')),
      h('th', { title: 'Fs2' }, L('Réémis vers l’intérieur', 'Re-emitted inwards')), h('th', L('Protection', 'Shading')), h('th', L('Ouverture', 'Opening')), h('th.lv3', 'H (W/K)'))),
    h('tbody', group.bays.map(bay => h('tr', h('th', { scope: 'row' }, facing(bay) + ' · ' + n(bay.areaM2, 1) + ' m²'), h('td', n(bay.irradianceWm2, 0) + ' W/m²'), h('td', n(bay.fs1W, 0) + ' W'),
      h('td', n(bay.fs2W, 0) + ' W'), h('td', bay.shade ? n(100 * bay.shade.rprot, 0) + ' %' : '–'),
      h('td', bay.opening ? n(bay.opening.actualM2, 2) + ' / ' + n(bay.opening.maximumM2, 2) + ' m²' : '–'), h('td.lv3', n(bay.transmissionWK, 2))))))),
    p('Le soleil transmis ({Fs_1}) alimente directement les trois nœuds. La part réémise ({Fs_2}) et le rayonnement vers le ciel froid corrigent la transmission des vitrages.',
      'Transmitted sun ({Fs_1}) feeds the three nodes directly. The re-emitted share ({Fs_2}) and radiation to the cold sky correct the transmission through the glazing.', 'note lv3'))
}

function draw() {
  const row = observation()?.bbio
  const lede = h('p.lede')
  const head = h('header.vHead', h('div', h('h1', L('Trois nœuds, un équilibre', 'Three nodes, one balance')), lede))
  const chart = h('section.plate', h('div.plateHead', h('h2', stamp(state.hour, true).replace(/ · .*/, '') + L(' · la journée', ' · the day')),
    legend([[indoor, L('opérative régulée', 'controlled operative'), 'line'], [neutral, L('sans équipement', 'without equipment'), 'dash'], [cool, L('extérieur', 'outside'), 'line'],
      ['#d9482f', L('chauffage', 'heating')], ['#257de0', L('refroidissement', 'cooling')]])), dayChart(),
  h('p.hint', L('Cliquez une heure, ou lancez la lecture ci-dessus pour voir la journée défiler.', 'Click an hour, or press play above to watch the day unfold.')))
  if (!row) {
    fill(body, head, chart, h('p.empty', state.busy ? L('Le détail de cette heure arrive avec le calcul en cours.', 'The detail of this hour arrives with the run in progress.') : L('Chargement de l’heure…', 'Loading the hour…')))
    return
  }
  const group = row.groups[0], f = group.flows
  lede.append(rich(story(row, group)))
  const system = f.systemAirW + f.systemSurfaceW + f.systemMassW
  const net = h('section.plate.netPlate', h('h2', L('Le réseau de chaleur de la maison', 'The heat network of the house')),
    p('La méthode réduit la maison à [[nodes|trois températures]]. À droite, les puissances injectées dans chaque nœud. À gauche, ce que chaque nœud échange avec l’extérieur. Les flèches indiquent le sens de la chaleur, leur épaisseur la puissance : plus elle est grande, plus le tiret avance vite.',
      'The method reduces the house to [[nodes|three temperatures]]. On the right, the power injected at each node. On the left, what each node exchanges with the outside. Arrows show the direction of heat and their thickness the power: the larger it is, the faster the dash moves.', 'note'),
    network(group, row.outdoorC),
    row.groups.length > 1 ? h('p.hint', L('Cette étude a plusieurs groupes : le premier est affiché.', 'This study has several groups: the first is shown.')) : null)
  const balance = h('section.plate.lv2', h('h2', L('Le bilan de l’heure', 'The balance of the hour')),
    signedBars([
      { label: L('Apports solaires', 'Solar gains'), value: f.solarInjectedW, colour: '#f2a600' },
      { label: L('Apports internes', 'Internal gains'), value: f.internalInjectedW, colour: '#b23a7f' },
      { label: system >= 0 ? L('Chauffage', 'Heating') : L('Refroidissement', 'Cooling'), value: system, colour: system >= 0 ? '#d9482f' : '#257de0' },
      { label: L('Parois et baies', 'Envelope and windows'), value: -f.transmissionLossW, colour: '#2370cd' },
      { label: L('Renouvellement d’air', 'Air renewal'), value: -f.ventilationLossW, colour: '#519ced' },
      { label: L('Stockage dans la masse', 'Storage in the mass'), value: -f.storageW, colour: neutral }
    ], 'W'),
    p(`Somme : résidu de ${sci(f.residualW)} W. Consignes de l’heure : chauffage ${n(group.heatingSetpointC, 1)} °C (${group.heatingAuthorized ? 'autorisé' : 'non autorisé'}), refroidissement ${n(group.coolingSetpointC, 1)} °C (${group.coolingAuthorized ? 'autorisé' : 'non autorisé'}). Éclairage : ${n(group.lightingW, 1)} W.`,
      `Sum: residual of ${sci(f.residualW)} W. Setpoints this hour: heating ${n(group.heatingSetpointC, 1)} °C (${group.heatingAuthorized ? 'authorised' : 'not authorised'}), cooling ${n(group.coolingSetpointC, 1)} °C (${group.coolingAuthorized ? 'authorised' : 'not authorised'}). Lighting: ${n(group.lightingW, 1)} W.`, 'note'))
  const method = h('section.plate.lv3', h('h2', L('Les équations de l’heure, avec ses nombres', 'The equations of the hour, with its numbers')),
    p('Températures moyennes sur l’heure. L’air et les surfaces répondent instantanément ; seule la masse a une capacité et relie cette heure à la précédente.',
      'Mean temperatures over the hour. Air and surfaces respond instantly; only the mass has a capacity and links this hour to the previous one.', 'note'),
    equations(group, row.outdoorC),
    h('p', annex(318, L('éq. 362–370', 'Eqs. 362–370'))),
    h('h2', L('Rejouer l’heure', 'Replay the hour')), replayBlock(group),
    h('details.raw', h('summary', L('Enregistrement brut de l’heure', 'Raw record of the hour')), h('pre', JSON.stringify(row, null, 1))))
  fill(body, head, h('div.hourGrid', chart, net), h('div.hourGrid2', balance, bays(group)), method)
}

// The picker stays mounted while the hour changes, so a keyboard user keeps their place on it.
export function render(target) {
  root = target
  body = h('div')
  fill(root, hourPicker('needs'), body)
  draw()
}
export function hour() { draw() }
