// Chapter 2. DH: the same house in a hotter year with cooling switched off. Which hours count, and why.
import { h, s, tooltip, fill, narrow } from '../dom.js'
import { L, n, rich, p, stamp, months, monthStart, dayLabel, legalOffset } from '../i18n.js'
import { state, reference, observation, needDay, selectHour, peak } from '../store.js'
import { linear, ticks, linePath, legend, monthBars } from '../charts.js'
import { computed, figure } from '../indicators.js'
import { annex } from '../glossary.js'
import { hourPicker } from '../timeline.js'
import { traceContent } from '../trace.js'
import { goTo } from '../sections.js'
import { heading, row, note, fold, plate, jump, missing, standing } from '../parts.js'

const hot = '#f47230', line = '#b8450f', cool = '#257de0', limitInk = '#17202b'
// The DH of the visitor's own study, typed on the scale. It is not saved and never leaves the page.
let own

/** The scale of DH with its two thresholds: this house, the starting house, and the visitor's own study. */
function scale(dh, high, before) {
  const root = h('div.dh')
  const draw = () => {
    const low = 350, top = Math.max(high * 1.5, dh * 1.1, (before ?? 0) * 1.1, Math.min(own ?? 0, high * 4) * 1.1)
    const at = value => (100 * Math.min(value, top) / top) + '%'
    const verdict = own === undefined ? '' : own <= low ? L('Sous 350 °C·h, l’été est jugé confortable.', 'Under 350 °C·h, summer counts as comfortable.')
      : own <= high ? L(`Entre 350 et ${n(high, 0)} °C·h : la maison est admise, mais l’été y sera chaud par moments. La RE2020 ajoute alors un forfait de refroidissement à l’énergie d’une maison sans climatisation.`, `Between 350 and ${n(high, 0)} °C·h: the house is allowed, but summer will be hot at times. RE2020 then adds a cooling allowance to the energy of a house without air conditioning.`)
        : L(`Au-dessus de ${n(high, 0)} °C·h, le plafond de la maison affichée ici. Vérifiez le plafond écrit dans votre étude : il peut différer.`, `Above ${n(high, 0)} °C·h, the ceiling of the house shown here. Check the ceiling written in your study: it can differ.`)
    fill(root.firstChild, h('div.zones', h('i.z1', { style: { width: at(low) } }), h('i.z2', { style: { width: (100 * (high - low) / top) + '%' } }), h('i.z3')),
      h('div.zoneNames', h('span', { style: { width: at(low) } }, L('confort', 'comfort')), h('span', { style: { width: (100 * (high - low) / top) + '%' } }, L('admis, mais chaud', 'allowed, but hot')), h('span', L('trop chaud', 'too hot'))),
      h('span.tick', { style: { left: at(low) } }, n(low, 0)), h('span.tick', { style: { left: at(high) } }, L('plafond ', 'ceiling ') + n(high, 0)),
      before !== undefined ? h('span.was', { style: { left: at(before) }, title: L('Maison de départ ', 'Starting house ') + n(before, 0) }) : null,
      h('span.here', { style: { left: at(dh) } }, h('b', L('cette maison ', 'this house ') + n(dh, 0))),
      own !== undefined ? h('span.here.own', { style: { left: at(own) } }, h('b', L('la vôtre ', 'yours ') + n(own, 0))) : null)
    root.lastChild.textContent = verdict
  }
  root.append(h('div.dhScale'), h('label.own', L('Le DH écrit dans votre étude ?', 'The DH written in your own study?'), h('input', { type: 'number', min: 0, max: 20000, step: 1, inputMode: 'numeric', value: own ?? '', 'data-focus': 'own-dh',
    oninput: event => { const value = event.target.valueAsNumber; own = Number.isFinite(value) && value >= 0 ? value : undefined; draw() } }), h('span', '°C·h')), h('p.small', { role: 'status' }))
  draw()
  return root
}

/** Daily summary of the warm season: the hottest felt temperature of each day and the degree-hours it adds. */
function season(curves, before) {
  const first = 120, last = 273, count = last - first
  const daily = (series, reduce) => Array.from({ length: count }, (_, index) => {
    let value = reduce === 'sum' ? 0 : -Infinity
    for (let hour = (first + index) * 24; hour < (first + index + 1) * 24; hour++) value = reduce === 'sum' ? value + series[hour] : Math.max(value, series[hour])
    return value
  })
  const felt = daily(curves.operative, 'max'), outside = daily(curves.outdoor, 'max'), limit = daily(curves.limit, 'max'), dh = daily(curves.excess, 'sum')
  const dhBefore = before ? daily(before.excess, 'sum') : undefined
  const width = narrow() ? 440 : 760, left = 44, right = 10, top = 12, mid = 200, low = 300
  const x = index => left + (width - left - right) * (index + 0.5) / count
  const floor = Math.min(...outside, ...felt) - 1, ceiling = Math.max(...outside, ...felt, ...limit) + 1
  const marks = ticks(floor, ceiling, 4)
  const y = linear(floor, ceiling, mid, top)
  const peak = Math.max(1, ...dh, ...(dhBefore ?? []))
  const yd = linear(0, peak, low, mid + 30)
  const svg = s('svg.chart.seasonChart', { viewBox: `0 0 ${width} ${low + 22}`, role: 'img', 'aria-label': L('Saison chaude : température ressentie maximale et degrés-heures par jour', 'Warm season: daily peak felt temperature and degree-hours') })
  for (const mark of marks) svg.append(s('line.grid', { x1: left, x2: width - right, y1: y(mark), y2: y(mark) }), s('text.axis', { x: left - 7, y: y(mark) + 4, 'text-anchor': 'end' }, n(mark, 0) + '°'))
  svg.append(s('line.grid', { x1: left, x2: width - right, y1: low, y2: low }), s('text.axis', { x: left - 7, y: yd(peak) + 4, 'text-anchor': 'end' }, n(peak, 0)),
    s('text.axis', { x: left - 7, y: low + 3, 'text-anchor': 'end' }, '0'))
  months().forEach((name, month) => {
    const day = monthStart(month) / 24 - first
    if (day >= 0 && day < count) svg.append(s('line.grid', { x1: x(day - 0.5), x2: x(day - 0.5), y1: top, y2: low }), s('text.axis', { x: x(day - 0.5) + 5, y: low + 16 }, name))
  })
  const band = (width - left - right) / count
  dh.forEach((value, index) => {
    if (value > 0) svg.append(s('rect', { x: x(index) - band * 0.36, y: yd(value), width: band * 0.72, height: low - yd(value), rx: 1.5, fill: hot }))
    if (dhBefore?.[index] > 0) svg.append(s('line.refStep', { x1: x(index) - band * 0.4, x2: x(index) + band * 0.4, y1: yd(dhBefore[index]), y2: yd(dhBefore[index]) }))
  })
  svg.append(s('path.line', { d: linePath(outside, x, y), stroke: cool }), s('path.line.dashed', { d: linePath(limit, x, y), stroke: limitInk }),
    s('path.line.thick', { d: linePath(felt, x, y), stroke: line }))
  const today = Math.floor(state.hour / 24) - first
  if (today >= 0 && today < count) svg.append(s('line.cursor', { x1: x(today), x2: x(today), y1: top, y2: low }))
  const pick = event => {
    const box = svg.getBoundingClientRect()
    return Math.min(count - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width * width - left) / (width - left - right) * count)))
  }
  svg.addEventListener('click', event => {
    const day = first + pick(event)
    let best = day * 24
    for (let hour = day * 24; hour < day * 24 + 24; hour++) if (curves.operative[hour] > curves.operative[best]) best = hour
    selectHour(best)
    goTo('summer', 'summer-zoom')
  })
  svg.addEventListener('pointermove', event => {
    const index = pick(event)
    tooltip(event, h('div', h('b', dayLabel(first + index)), h('div', L('Ressentie max ', 'Peak felt ') + n(felt[index], 1) + ' °C'), h('div', L('Extérieur max ', 'Peak outdoor ') + n(outside[index], 1) + ' °C'),
      h('div', L('Limite ', 'Limit ') + n(limit[index], 1) + ' °C'), h('div', 'DH ', h('b', n(dh[index], 1) + ' °C·h')),
      dhBefore ? h('div.muted', L('Maison de départ ', 'Starting house ') + n(dhBefore[index], 1) + ' °C·h') : null))
  })
  svg.addEventListener('pointerleave', event => tooltip(event))
  return svg
}

/** Three days around the selected hour, hour by hour. The filled area is what DH adds up. */
function zoom(curves) {
  const day = Math.floor(state.hour / 24)
  const from = Math.max(0, Math.min(8760 - 72, (day - 1) * 24)), count = 72
  const take = key => Array.from(curves[key].subarray(from, from + count))
  const felt = take('operative'), limit = take('limit'), outside = take('outdoor'), counted = take('occupied'), excess = take('excess')
  const slim = narrow()
  const width = slim ? 440 : 760, left = 44, right = 10, top = 14, low = 250
  const x = index => left + (width - left - right) * (index + 0.5) / count
  const floor = Math.min(...outside, ...felt) - 1, ceiling = Math.max(...outside, ...felt, ...limit) + 1
  const marks = ticks(floor, ceiling, 5)
  const y = linear(floor, ceiling, low, top)
  const svg = s('svg.chart.zoomChart', { viewBox: `0 0 ${width} ${low + 24}`, role: 'img', 'aria-label': L('Trois jours autour de l’heure choisie', 'Three days around the selected hour') })
  const band = (width - left - right) / count
  // Hours that cannot count: unoccupied or outside the adaptive period.
  for (let index = 0; index < count; index++) if (!counted[index]) svg.append(s('rect.off', { x: x(index) - band / 2, y: top, width: band + 0.4, height: low - top }))
  for (const mark of marks) svg.append(s('line.grid', { x1: left, x2: width - right, y1: y(mark), y2: y(mark) }), s('text.axis', { x: left - 7, y: y(mark) + 4, 'text-anchor': 'end' }, n(mark, 0) + '°'))
  for (let index = 0; index < count; index++) {
    if (excess[index] > 0) svg.append(s('rect', { x: x(index) - band * 0.42, y: y(felt[index]), width: band * 0.84, height: Math.max(0.5, y(limit[index]) - y(felt[index])), fill: hot, opacity: .85, rx: 1.5 }))
    if (index % 24 === 0) svg.append(s('text.axis', { x: x(index) - band / 2 + 4, y: low + 17 }, dayLabel(Math.floor((from + index) / 24))))
    if (index % (slim ? 12 : 6) === 0 && index % 24) svg.append(s('text.axis', { x: x(index), y: low + 17, 'text-anchor': 'middle' }, ((index + legalOffset(from + index)) % 24) + ' h'))
  }
  svg.append(s('path.line', { d: linePath(outside, x, y), stroke: cool }), s('path.line.dashed', { d: linePath(limit, x, y), stroke: limitInk }),
    s('path.line.thick', { d: linePath(felt, x, y), stroke: line }))
  const now = state.hour - from
  if (now >= 0 && now < count) svg.append(s('line.cursor', { x1: x(now), x2: x(now), y1: top, y2: low }), s('circle', { cx: x(now), cy: y(felt[now]), r: 4.5, fill: line, stroke: '#ffffff', 'stroke-width': 2 }))
  const pick = event => {
    const box = svg.getBoundingClientRect()
    return Math.min(count - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width * width - left) / (width - left - right) * count)))
  }
  svg.addEventListener('click', event => selectHour(from + pick(event)))
  svg.addEventListener('pointermove', event => {
    const index = pick(event)
    tooltip(event, h('div', h('b', stamp(from + index)), h('div', L('Ressentie ', 'Felt ') + n(felt[index], 1) + ' °C · ' + L('limite ', 'limit ') + n(limit[index], 1) + ' °C'),
      h('div', L('Extérieur ', 'Outdoor ') + n(outside[index], 1) + ' °C'), h('div', counted[index] ? 'DH ' + n(excess[index], 2) + ' °C·h' : L('Heure non comptée', 'Hour not counted'))))
  })
  svg.addEventListener('pointerleave', event => tooltip(event))
  return svg
}

let showWork = false
function hourBlock(row) {
  if (!row) return h('p.empty', L('Chargement de l’heure…', 'Loading the hour…'))
  const gates = [[row.occupied, L('logement occupé', 'dwelling occupied')], [row.adaptiveComfortPeriod, L('période de confort adaptatif', 'adaptive comfort period')]]
  const over = row.operativeC - row.correctedComfortC
  const verdict = !row.occupied || !row.adaptiveComfortPeriod
    ? L('Cette heure ne peut pas compter : une des deux conditions n’est pas remplie.', 'This hour cannot count: one of the two conditions is not met.')
    : over > 0 ? L(`Elle ajoute **${n(row.degreeHours, 2)} °C·h** aux DH.`, `It adds **${n(row.degreeHours, 2)} °C·h** to DH.`)
      : L('La température reste sous la limite : rien n’est compté.', 'The temperature stays below the limit: nothing is counted.')
  return h('div.hourFacts',
    p(`À ${stamp(state.hour).replace(/.*· /, '')}, la température ressentie en fin d’heure est de **${n(row.operativeC, 1)} °C** pour une limite de **${n(row.correctedComfortC, 1)} °C** ; il fait ${n(row.outdoorC, 1)} °C dehors. ${verdict}`,
      `At ${stamp(state.hour).replace(/.*· /, '')}, the felt temperature at the end of the hour is **${n(row.operativeC, 1)} °C** against a limit of **${n(row.correctedComfortC, 1)} °C**; it is ${n(row.outdoorC, 1)} °C outside. ${verdict}`, ),
    h('ul.gates', gates.map(([open, label]) => h('li', { 'data-open': String(open) }, h('i', open ? '✓' : '✕'), label))),
    h('dl.facts', h('dt', L('Extérieur, moyenne glissante', 'Outdoor running mean')), h('dd', n(row.rollingOutdoorC, 1) + ' °C'),
      h('dt', L('Fenêtres ouvertes', 'Windows open')), h('dd', n(row.openingAreaM2 ?? 0, 2) + ' m²'),
      h('dt', L('Débit par les fenêtres', 'Flow through windows')), h('dd', n(row.openingFlowM3PerHour ?? 0, 0) + ' m³/h'),
      h('dt', L('Soleil transmis', 'Sun transmitted')), h('dd', n(row.solar?.fs1W ?? 0, 0) + ' W')),
    h('details.fold', { open: showWork, ontoggle: event => { showWork = event.target.open } }, h('summary', L('Le calcul de cette heure', 'The calculation of this hour')), h('div.foldBody', h('p.eq', h('var', { html: L('DH<sub>h</sub> = occupé × adaptatif × max(0, θ<sub>op,fin</sub> − θ<sub>limite</sub>) × 1 h', 'DH<sub>h</sub> = occupied × adaptive × max(0, θ<sub>op,end</sub> − θ<sub>limit</sub>) × 1 h') })),
      h('p.eq.num', `${row.occupied && row.adaptiveComfortPeriod ? 1 : 0} × max(0, ${n(row.operativeC, 4)} − ${n(row.correctedComfortC, 4)}) = ${n(row.degreeHours, 4)} °C·h`),
      p(`Limite adaptative : pendant la journée légale (7 h–22 h), 0,33 × moyenne glissante + 20,8, bornée entre la consigne de ${n(row.occupiedCoolingSetpointC ?? 26, 0)} °C et 2 K au-dessus ; la nuit, la consigne. Ici la limite brute est ${n(row.rawComfortC, 2)} °C (heure légale ${row.legalHour} h). Températures de fin d’heure : air ${n(row.end.airC, 2)}, rayonnante ${n(row.end.radiantC, 2)}, masse ${n(row.end.massC, 2)} °C.`,
        `Adaptive limit: during the legal day (07:00–22:00), 0.33 × running mean + 20.8, bounded between the ${n(row.occupiedCoolingSetpointC ?? 26, 0)} °C setpoint and 2 K above it; at night, the setpoint. Here the raw limit is ${n(row.rawComfortC, 2)} °C (legal hour ${row.legalHour}). End-of-hour temperatures: air ${n(row.end.airC, 2)}, radiant ${n(row.end.radiantC, 2)}, mass ${n(row.end.massC, 2)} °C.`, 'note'),
      h('p.note', L('Annexe III §13.5.2 et §13.5.3.7–8, équations 2548–2552.', 'Annexe III §13.5.2 and §13.5.3.7–8, equations 2548–2552.')),
      h('details.raw', h('summary', L('Enregistrement brut de l’heure', 'Raw record of the hour')), h('pre', JSON.stringify(row, null, 1))))))
}

/** Three days around the selected hour, and what that hour adds. It follows the selected hour on its own. */
let lens
function threeDays(curves) {
  // Arriving from a winter hour would show three days where nothing can count: go to the hottest hour instead.
  const day = Math.floor(state.hour / 24), hottest = peak('comfort', 'excess')
  if ((day < 120 || day >= 273) && !curves.excess[state.hour] && hottest !== undefined) state.hour = hottest
  const chart = h('div'), facts = h('div')
  lens = { root: h('div', p('La surface orange est ce que les DH additionnent : l’écart entre la température ressentie et la limite. Les heures grisées ne comptent pas, parce que le logement est supposé vide ou que la saison de confort adaptatif n’a pas commencé.',
    'The orange area is what DH adds up: the gap between the felt temperature and the limit. Greyed hours do not count, because the dwelling is assumed empty or the adaptive comfort season has not begun.'), hourPicker('summer'), chart, facts), chart, facts, curves }
  drawLens()
  return lens.root
}
function drawLens() {
  fill(lens.chart, zoom(lens.curves))
  fill(lens.facts, hourBlock(observation()?.comfort))
  needDay()
}
export function hour() { if (lens?.root.isConnected) drawLens() }

function allowance(cep) {
  const { coolingForfait: forfait, byCarrier } = cep.detail, factor = byCarrier.electricity.factor
  return [p(`La maison n’a pas de refroidissement actif. La méthode suppose qu’elle en sera équipée et ajoute 0,011 kWhep/m² par degré-heure au-delà de ${n(forfait.lowerThreshold, 0)}, sur des DH plafonnés à ${n(forfait.upperThreshold, 0)} et modulés par la zone et l’altitude (× ${n(forfait.climateAltitudeModulation, 2)}).`,
    `The house has no active cooling. The method assumes it will be equipped and adds 0.011 kWhep/m² per degree-hour beyond ${n(forfait.lowerThreshold, 0)}, on DH capped at ${n(forfait.upperThreshold, 0)} and modulated by zone and altitude (× ${n(forfait.climateAltitudeModulation, 2)}).`),
  h('p.eq.num', `(${n(forfait.cappedGroupDh, 0)} − ${n(forfait.lowerThreshold, 0)}) × ${n(0.011, 3)} × ${n(forfait.climateAltitudeModulation, 2)} = ${n(forfait.finalKwhPerM2 * factor, 2)} ` + L('kWhep/m²·an', 'kWhep/m²·yr') + ` · ${n(forfait.finalKwhPerM2, 2)} ` + L('kWh/m² d’électricité', 'kWh/m² of electricity')),
  h('p.small', annex(1385, L('éq. 2494', 'Eq. 2494')))]
}

export function chapter() {
  const { run } = state, { report } = run, was = reference(), item = figure(run, 'dh'), curves = run.curves.comfort
  const head = heading(L('Chapitre 2 · DH', 'Chapter 2 · DH'), L('L’été dans la maison', 'Summer in the house'))
  if (!item || !curves) return row([head, missing(report.dh, run.shell)])
  const old = figure(was, 'dh'), d = report.dh.detail, forfait = computed(report.cep) ? report.cep.detail.coolingForfait : undefined
  const cooled = forfait?.status === 'NOT_APPLICABLE_CLIMATISE'
  return row([head,
    h('p', rich(L(`La maison est calculée dans une année qui contient une canicule, sans climatisation${cooled ? ', même si un climatiseur est installé' : ''}. Chaque heure occupée au-dessus de la limite de [[adaptive|confort]], qui va de 26 à 28 °C selon les jours précédents, ajoute ses degrés en trop : ce sont les [[dh|degrés-heures]]. Ici **${n(item.value, 0)} °C·h**`,
      `The house is calculated in a year that holds a heatwave, with no air conditioning${cooled ? ', even though a unit is installed' : ''}. Each occupied hour above the [[adaptive|comfort]] limit, which runs from 26 to 28 °C depending on the days before, adds its excess degrees: these are the [[dh|degree-hours]]. Here **${n(item.value, 0)} °C·h**`)), old ? [' ', h('s', n(old.value, 0))] : null,
    L(` sur ${n(d.hoursAtOrAboveComfort, 0)} heures à la limite ou au-dessus. `, ` over ${n(d.hoursAtOrAboveComfort, 0)} hours at or above the limit. `), standing(item), '.'),
    item.maximum !== undefined ? scale(item.value, item.maximum, old?.value) : null,
    plate('season', L('La saison chaude, jour par jour', 'The warm season, day by day'), '', () => [season(curves, was?.curves.comfort),
      legend([[line, L('ressentie, maximum du jour', 'felt, daily peak'), 'line'], [limitInk, L('limite de confort', 'comfort limit'), 'dash'], [cool, L('dehors, maximum du jour', 'outside, daily peak'), 'line'], [hot, L('degrés-heures du jour', 'degree-hours of the day')]]),
      h('p.small', L('Cliquez un jour pour le lire heure par heure.', 'Click a day to read it hour by hour.'))]),
    fold('summer-zoom', L('Trois jours, heure par heure', 'Three days, hour by hour'), L('ce que chaque heure ajoute', 'what each hour adds'), () => threeDays(curves)),
    report.months?.[0]?.dh !== undefined ? fold('summer-months', L('Mois par mois', 'Month by month'), '', () => [monthBars({ stacks: [{ values: report.months.map(month => month.dh), colour: hot, label: 'DH' }],
      reference: was?.report.months?.[0]?.dh !== undefined ? was.report.months.map(month => month.dh) : undefined, unit: '°C·h', label: L('Degrés-heures par mois', 'Degree-hours per month') }),
    h('dl.facts', h('dt', L('À la limite ou au-dessus', 'At or above the limit')), h('dd', n(d.hoursAtOrAboveComfort, 0) + ' h'), h('dt', L('Au moins 1 °C au-dessus', 'At least 1 °C above')), h('dd', n(d.hoursAtOrAboveComfortPlusOneDegree, 0) + ' h'),
      h('dt', L('Au moins 2 °C au-dessus', 'At least 2 °C above')), h('dd', n(d.hoursAtOrAboveComfortPlusTwoDegrees, 0) + ' h'))]) : null,
    forfait?.finalKwhPerM2 > 0 ? fold('summer-allowance', L('Ce que l’inconfort ajoute à l’énergie', 'What discomfort adds to the energy'), n(forfait.finalKwhPerM2 * report.cep.detail.byCarrier.electricity.factor, 1) + ' kWhep/m²', () => allowance(report.cep)) : null,
    fold('dh-trace', L('Refaire le calcul du DH', 'Work the DH out again'), L('les opérandes et les références', 'the operands and the references'), () => traceContent('dh')),
    state.inputs.example === 'custom' ? null : h('p.next', jump('compare', L('Ce qui ferait baisser le DH', 'What would lower DH')))],
  [note(L('« Mon étude dit DH 900, c’est grave ? »', '“My study says DH 900, is that bad?”'), L('Sous 350, l’été est jugé confortable. Au-dessus du plafond, la maison n’est pas admise. Entre les deux, elle l’est, mais il y fera chaud pendant une canicule.', 'Under 350, summer counts as comfortable. Above the ceiling, the house is not allowed. In between it is, but it will be hot during a heatwave.')),
    note(L('Température ressentie', 'Felt temperature'), L('La [[operative|température opérative]] combine l’air et les parois. Des murs chauds se sentent même quand l’air est supportable.', 'The [[operative|operative temperature]] combines the air and the surfaces. Warm walls are felt even when the air is bearable.'))])
}
