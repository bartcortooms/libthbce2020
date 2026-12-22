import { simulateDayPair } from './house.js'

const el = id => document.getElementById(id)
const series = [
  ['Air', '#007a70', r => r.mean.airC],
  ['Surface', '#614db6', r => r.mean.surfaceC],
  ['Mass', '#ad4434', r => r.mean.massC],
  ['Outside', '#517795', r => r.outdoorC]
]
const heatColor = '#e99b36'
const fixed = (x, n = 2) => x.toFixed(n)
const temp = x => fixed(x) + ' °C'
const power = x => fixed(x, 1) + ' W'
const total = rows => rows.reduce((v, r) => v + r.heatingW / 1000, 0)
const baseline = total(simulateDayPair({ inertia: 1, setpointC: 20 }))
const slider = el('hour')
let rows

el('legend').innerHTML = [...series, ['Heating', heatColor]]
  .map(([label, color]) => '<span><i style="--c:' + color + '"></i>' + label + '</span>')
  .join('')

function redraw() {
  const { width: w, height: h } = el('graph').getBoundingClientRect()
  const x = t => 48 + (t * (w - 66)) / 47
  const values = rows.flatMap(r => series.map(([, , read]) => read(r)))
  const lo = Math.floor(Math.min(...values) / 5) * 5
  const hi = Math.ceil(Math.max(...values) / 5) * 5 + 5
  const y = v => 14 + ((hi - v) / (hi - lo)) * (h - 126)
  const maxKW = Math.max(1, Math.ceil(Math.max(...rows.map(r => r.heatingW)) / 1000))
  const floor = h - 29
  const barWidth = ((w - 66) / 48) * 0.79
  const idx = slider.valueAsNumber
  let svg = ''
  const line = (a, b, c, d, stroke) => {
    svg += `<path d="M${a} ${b} L${c} ${d}" stroke="${stroke}"/>`
  }
  for (let t = lo; t <= hi; t += 5) {
    line(40, y(t), w - 10, y(t), '#e2e8eb')
    svg += `<text x="34" y="${y(t) + 4}" text-anchor="end">${t}°</text>`
  }
  line(40, floor, w - 10, floor, '#dbe1e3')
  svg += `<text x="34" y="${floor - 55}" text-anchor="end">${maxKW}</text>
    <text x="34" y="${floor - 36}" text-anchor="end">kW</text>
    <text x="34" y="${floor}" text-anchor="end">0</text>`
  for (let i = 0; i < 48; i++) {
    const height = (60 * rows[i].heatingW) / (maxKW * 1000)
    svg += `<rect x="${x(i) - barWidth / 2}" y="${floor - height}" width="${barWidth}" height="${height}" rx="1" fill="${heatColor}"/>`
    if (i % (w < 480 ? 12 : 6) === 0) {
      const label = i % 24 === 0 ? 'Day ' + (1 + i / 24) : (i % 24) + ':00'
      svg += `<text x="${x(i)}" y="${h - 8}" text-anchor="middle">${label}</text>`
    }
  }
  line(x(23.5), 12, x(23.5), floor, '#b9cbcf')
  line(x(idx), 10, x(idx), floor, '#173844')
  for (const [, color, read] of [...series].reverse()) {
    const points = rows.map((r, i) => x(i) + ',' + y(read(r))).join(' ')
    svg += `<polyline points="${points}" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" fill="none"/>
      <circle cx="${x(idx)}" cy="${y(read(rows[idx]))}" r="4.6" stroke="white" stroke-width="1.7" fill="${color}"/>`
  }
  el('graph').innerHTML = svg
}

function table(headers, data) {
  return (
    '<table><thead><tr>' +
    headers.map(s => '<th>' + s + '</th>').join('') +
    '</tr></thead><tbody>' +
    data
      .map(
        ([label, ...cells]) =>
          '<tr><th scope="row">' + label + '</th>' + cells.map(v => '<td>' + v + '</td>').join('') + '</tr>'
      )
      .join('') +
    '</tbody></table>'
  )
}

function inspect() {
  const r = rows[slider.valueAsNumber]
  const { hour, flows: f, inputs: q, model: m, mean, end } = r
  const time = 'Day ' + (hour < 24 ? 1 : 2) + ' · ' + String(hour % 24).padStart(2, '0') + ':00'
  document.querySelectorAll('.time').forEach(node => {
    node.textContent = time
  })
  slider.setAttribute('aria-valuetext', time)
  el('back').disabled = hour === 0
  el('next').disabled = hour === 47
  el('metrics').innerHTML = [
    ['Outdoor air', temp(r.outdoorC)],
    ['Mean indoor air', temp(mean.airC)],
    ['Heat gains', power(r.gainsW)],
    ['Heating', power(r.heatingW)]
  ]
    .map(([label, value]) => `<div><small>${label}</small><strong>${value}</strong></div>`)
    .join('')
  el('story').textContent =
    'Without heating this hour, mean indoor air would reach ' +
    temp(r.freeAirC) +
    '. The thermal mass ' +
    (f.storageW > 0 ? 'absorbs ' : f.storageW < 0 ? 'releases ' : 'stores ') +
    fixed(Math.abs(f.storageW), 1) +
    ' Wh over the hour, moving from ' +
    temp(r.previousMassC) +
    ' to ' +
    temp(end.massC) +
    '.'
  const outside = f.airOutsideW + f.surfaceOutsideW + f.massOutsideW
  el('balance').innerHTML =
    `
    <p>Positive values add heat to a node. Exchange between nodes cancels across the house. Only the mass stores energy.</p>` +
    table(
      ['Power (W)', 'Air', 'Surface', 'Mass'],
      [
        ['Gains + heating', q.airW, q.surfaceW, q.massW],
        ['Outside', f.airOutsideW, f.surfaceOutsideW, f.massOutsideW],
        ['Surface ↔ air', f.surfaceToAirW, -f.surfaceToAirW, 0],
        ['Mass ↔ surface', 0, f.massToSurfaceW, -f.massToSurfaceW],
        ['Stored', 0, 0, f.storageW]
      ].map(([label, ...values]) => [label, ...values.map(v => fixed(v, 1))])
    ) +
    `<code>Gains + heating + outside − storage = residual
${power(r.gainsW)} + ${power(r.heatingW)} + (${power(outside)}) − (${power(f.storageW)}) ≈ ${f.residualW.toExponential(2)} W</code>
    <small>Residual uses unrounded values. Each transfer equals conductance × difference in mean temperatures.</small>`
  el('equations').innerHTML =
    `
    <p>Use the node balances below to reproduce this hour. Temperatures A, S and M denote mean air, surface and mass temperatures in °C. Each term in a balance is in watts.</p>
    <code>Outside O = ${r.outdoorC} °C
Previous mass P = ${r.previousMassC} °C
Capacity C = ${m.capacityJK} J/K
Time step Δt = 3600 s

Conductances (W/K)
Air–outside a = ${m.airOutsideWK}
Surface–outside b = ${m.surfaceOutsideWK}
Mass–outside c = ${m.massOutsideWK}
Air–surface d = ${m.airSurfaceWK}
Surface–mass e = ${m.surfaceMassWK}</code>
    <p>Solve these three equations together. The first input includes ${r.heatingW} W of heating.</p>
    <code>0 = ${q.airW} + a(O − A) + d(S − A)
0 = ${q.surfaceW} + b(O − S) + d(A − S) + e(M − S)
2C(M − P)/Δt = ${q.massW} + c(O − M) + e(S − M)</code>
    <p>End mass temperature is 2M − P. Substitute this temperature for M and solve the first two equations again for end air and surface temperatures. Only end mass temperature carries into the next hour in this experiment.</p>` +
    table(
      ['Node', 'Mean', 'End'],
      ['airC', 'surfaceC', 'massC'].map((key, i) => [['Air', 'Surface', 'Mass'][i], temp(mean[key]), temp(end[key])])
    )
  redraw()
}

function run() {
  const inertia = el('inertia').valueAsNumber
  const setpointC = el('setpoint').valueAsNumber
  rows = simulateDayPair({ inertia, setpointC })
  el('massValue').textContent = fixed(inertia, 1) + '×'
  el('setValue').textContent = fixed(setpointC, 1) + ' °C'
  const kWh = total(rows)
  el('total').textContent = fixed(kWh) + ' kWh'
  const delta = kWh - baseline
  el('change').textContent = (delta > 0 ? '+' : '') + fixed(delta) + ' kWh vs 1× at 20 °C'
  inspect()
}

el('inertia').oninput = el('setpoint').oninput = run
slider.oninput = inspect
el('export').onclick = () => {
  const hour = rows[slider.valueAsNumber]
  const data = {
    experiment: 'Synthetic two-day thermal lab',
    setpointC: el('setpoint').valueAsNumber,
    inertia: el('inertia').valueAsNumber,
    ...hour
  }
  const link = document.createElement('a')
  link.download = 'thermal-hour-' + hour.hour + '.json'
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
el('next').onclick = () => {
  slider.stepUp()
  inspect()
}
el('back').onclick = () => {
  slider.stepDown()
  inspect()
}
el('reset').onclick = () => {
  for (const input of document.querySelectorAll('input')) input.value = input.defaultValue
  run()
}
run()
new ResizeObserver(redraw).observe(el('chart'))
