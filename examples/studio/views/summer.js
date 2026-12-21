// Th-D: the same house in a hotter year with cooling switched off. Which hours count, and why.
import { whyNodes } from '../reasons.js'
import { h, s, tooltip, fill, narrow } from '../dom.js'
import { L, n, signed, rich, p, stamp, months, monthStart, dayLabel, legalOffset } from '../i18n.js'
import { state, observation, selectHour, peak } from '../store.js'
import { linear, ticks, linePath, legend, monthBars } from '../charts.js'
import { computed } from '../indicators.js'
import { annex } from '../glossary.js'

let root
const hot = '#f47230', line = '#b8450f', cool = '#257de0', limitInk = '#17202b'

function scale(dh, limit, before, forfait) {
  if (limit === undefined || forfait?.lowerThreshold === undefined) return null
  const low = forfait.lowerThreshold, high = limit
  const top = Math.max(high * 1.5, dh * 1.1, (before ?? 0) * 1.1)
  const pct = value => (100 * Math.min(value, top) / top) + '%'
  return h('div.dhScale', { role: 'img', 'aria-label': 'DH ' + n(dh, 0) + ' °C·h' },
    h('div.zones', h('i.z1', { style: { width: pct(low) } }), h('i.z2', { style: { width: (100 * (high - low) / top) + '%' } }), h('i.z3', { style: { flex: 1 } })),
    h('div.zoneNames', h('span', { style: { width: pct(low) } }, L('confortable', 'comfortable')),
      h('span', { style: { width: (100 * (high - low) / top) + '%' } }, L('sous le maximum', 'within the limit')),
      h('span', { style: { flex: 1 } }, L('exigence non respectée', 'requirement not met'))),
    h('span.tick', { style: { left: pct(low) } }, n(low, 0)), h('span.tick', { style: { left: pct(high) } }, n(high, 0)),
    before !== undefined ? h('span.refDot', { style: { left: pct(before) }, title: L('Référence ', 'Reference ') + n(before, 0) }) : null,
    h('span.here', { style: { left: pct(dh) } }, h('b', n(dh, 0) + ' °C·h')))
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
  const width = narrow() ? 440 : 940, left = 44, right = 10, top = 12, mid = 200, low = 300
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
  })
  svg.addEventListener('pointermove', event => {
    const index = pick(event)
    tooltip(event, h('div', h('b', dayLabel(first + index)), h('div', L('Ressentie max ', 'Peak felt ') + n(felt[index], 1) + ' °C'), h('div', L('Extérieur max ', 'Peak outdoor ') + n(outside[index], 1) + ' °C'),
      h('div', L('Limite ', 'Limit ') + n(limit[index], 1) + ' °C'), h('div', 'DH ', h('b', n(dh[index], 1) + ' °C·h')),
      dhBefore ? h('div.muted', L('Première maison ', 'First house ') + n(dhBefore[index], 1) + ' °C·h') : null))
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
  const width = slim ? 440 : 940, left = 44, right = 10, top = 14, low = 250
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
      `At ${stamp(state.hour).replace(/.*· /, '')}, the felt temperature at the end of the hour is **${n(row.operativeC, 1)} °C** against a limit of **${n(row.correctedComfortC, 1)} °C**; it is ${n(row.outdoorC, 1)} °C outside. ${verdict}`, 'note big'),
    h('ul.gates', gates.map(([open, label]) => h('li', { 'data-open': String(open) }, h('i', open ? '✓' : '✕'), label))),
    h('dl.facts', h('dt', L('Extérieur, moyenne glissante', 'Outdoor running mean')), h('dd', n(row.rollingOutdoorC, 1) + ' °C'),
      h('dt', L('Fenêtres ouvertes', 'Windows open')), h('dd', n(row.openingAreaM2 ?? 0, 2) + ' m²'),
      h('dt', L('Débit par les fenêtres', 'Flow through windows')), h('dd', n(row.openingFlowM3PerHour ?? 0, 0) + ' m³/h'),
      h('dt', L('Soleil transmis', 'Sun transmitted')), h('dd', n(row.solar?.fs1W ?? 0, 0) + ' W')),
    h('details.more', h('summary', L('Les nombres de cette heure', 'The numbers of this hour')), h('p.eq', h('var', { html: 'DH<sub>h</sub> = occupé × adaptatif × max(0, θ<sub>op,fin</sub> − θ<sub>limite</sub>) × 1 h' })),
      h('p.eq.num', `${row.occupied && row.adaptiveComfortPeriod ? 1 : 0} × max(0, ${n(row.operativeC, 4)} − ${n(row.correctedComfortC, 4)}) = ${n(row.degreeHours, 4)} °C·h`),
      p(`Limite adaptative : pendant la journée légale (7 h–22 h), 0,33 × moyenne glissante + 20,8, bornée entre la consigne de ${n(row.occupiedCoolingSetpointC ?? 26, 0)} °C et 2 K au-dessus ; la nuit, la consigne. Ici la limite brute est ${n(row.rawComfortC, 2)} °C (heure légale ${row.legalHour} h). Températures de fin d’heure : air ${n(row.end.airC, 2)}, rayonnante ${n(row.end.radiantC, 2)}, masse ${n(row.end.massC, 2)} °C.`,
        `Adaptive limit: during the legal day (07:00–22:00), 0.33 × running mean + 20.8, bounded between the ${n(row.occupiedCoolingSetpointC ?? 26, 0)} °C setpoint and 2 K above it; at night, the setpoint. Here the raw limit is ${n(row.rawComfortC, 2)} °C (legal hour ${row.legalHour}). End-of-hour temperatures: air ${n(row.end.airC, 2)}, radiant ${n(row.end.radiantC, 2)}, mass ${n(row.end.massC, 2)} °C.`, 'note'),
      h('p.note', L('Annexe III §13.5.2 et §13.5.3.7–8, équations 2548–2552.', 'Annexe III §13.5.2 and §13.5.3.7–8, equations 2548–2552.')),
      h('details.raw', h('summary', L('Enregistrement brut de l’heure', 'Raw record of the hour')), h('pre', JSON.stringify(row, null, 1)))))
}

function draw() {
  const run = state.run, { report } = run
  const dh = report.dh, curves = run.curves.comfort
  if (!computed(dh) || !curves) {
    fill(root, h('header.vHead', h('div', h('h1', L('Quand fait-il trop chaud ?', 'When is it too hot?')),
      whyNodes(dh, state.run.shell))))
    return
  }
  const reference = state.reference && state.reference !== run ? state.reference : undefined
  const before = computed(reference?.report.dh) ? reference.report.dh.value : undefined
  const limit = computed(report.limits?.dh) ? report.limits.dh.value.dhMaxRaw : undefined
  const forfait = computed(report.cep) ? report.cep.detail.coolingForfait : undefined
  const d = dh.detail
  const factor = computed(report.cep) ? report.cep.detail.byCarrier.electricity.factor : undefined
  const cooled = forfait?.status === 'NOT_APPLICABLE_CLIMATISE'
  const zone = limit === undefined ? L('Maximum non disponible.', 'No maximum is available.')
    : dh.value > limit ? L('Le maximum est dépassé.', 'The house exceeds the maximum.')
      : L('Le résultat reste sous le maximum de DH.', 'The result is within the DH limit.')
  const forfaitBlock = forfait && forfait.finalKwhPerM2 > 0 ? h('div', h('h3', L('Ce que l’inconfort ajoute au Cep', 'What discomfort adds to Cep')),
    p(`La maison n’a pas de refroidissement actif. La méthode ajoute une consommation fictive de 0,011 kWhep/m² par degré-heure au-delà de ${n(forfait.lowerThreshold, 0)}, sur des DH plafonnés à ${n(forfait.upperThreshold, 0)} et modulés par la zone et l’altitude (× ${n(forfait.climateAltitudeModulation, 2)}) : (${n(forfait.cappedGroupDh, 0)} − ${n(forfait.lowerThreshold, 0)}) × 0,011 × ${n(forfait.climateAltitudeModulation, 2)} donne **${n(forfait.finalKwhPerM2 * factor, 2)} kWhep/m²·an**, soit ${n(forfait.finalKwhPerM2, 2)} kWh/m² d’électricité.`,
      `The house has no active cooling. The method adds a notional consumption of 0.011 kWhep/m² per degree-hour beyond ${n(forfait.lowerThreshold, 0)}, on DH capped at ${n(forfait.upperThreshold, 0)} and modulated by zone and altitude (× ${n(forfait.climateAltitudeModulation, 2)}): (${n(forfait.cappedGroupDh, 0)} − ${n(forfait.lowerThreshold, 0)}) × 0.011 × ${n(forfait.climateAltitudeModulation, 2)} gives **${n(forfait.finalKwhPerM2 * factor, 2)} kWhep/m²·yr**, i.e. ${n(forfait.finalKwhPerM2, 2)} kWh/m² of electricity.`, 'note'),
    h('p', annex(1385, L('éq. 2494', 'Eq. 2494')))) : null

  fill(root,
    h('header.vHead', h('div', h('h1', L('Quand fait-il trop chaud ?', 'When is it too hot?')),
      h('p.lede', rich(L(`Le calcul [[thd|Th-D]] rejoue l’année avec une météo plus chaude et sans refroidissement actif${cooled ? ', même si un climatiseur est installé' : ''}. Chaque heure occupée au-dessus de la limite de [[adaptive|confort adaptatif]] ajoute ses degrés d’écart : **${n(dh.value, 0)} °C·h** sur **${n(d.hoursAtOrAboveComfort, 0)} heures**. ${zone}`,
        `The [[thd|Th-D]] calculation replays the year with hotter weather and no active cooling${cooled ? ', even when an air conditioner is installed' : ''}. Each occupied hour above the [[adaptive|adaptive comfort]] limit adds its degrees of excess: **${n(dh.value, 0)} °C·h** over **${n(d.hoursAtOrAboveComfort, 0)} hours**. ${zone}`))))),
    h('section.plate', h('h2', L('Où se situe la maison', 'Where the house stands')), scale(dh.value, limit, before, forfait),
      before !== undefined ? h('p.hint', L('Le point clair marque la première maison : ', 'The pale dot marks the first house: ') + n(before, 0) + ' °C·h (Δ ' + signed(dh.value - before, 0) + ').') : null,
      h('dl.facts', h('dt', L('Heures à la limite ou au-dessus', 'Hours at or above the limit')), h('dd', n(d.hoursAtOrAboveComfort, 0) + ' h'),
        h('dt', L('Au moins 1 °C au-dessus', 'At least 1 °C above')), h('dd', n(d.hoursAtOrAboveComfortPlusOneDegree, 0) + ' h'),
        h('dt', L('Au moins 2 °C au-dessus', 'At least 2 °C above')), h('dd', n(d.hoursAtOrAboveComfortPlusTwoDegrees, 0) + ' h')),
      forfaitBlock),
    h('section.plate.wide', h('div.plateHead', h('h2', L('La saison chaude, jour par jour', 'The warm season, day by day')),
      legend([[line, L('ressentie, max du jour', 'felt, daily peak'), 'line'], [limitInk, L('limite de confort', 'comfort limit'), 'dash'], [cool, L('extérieur, max du jour', 'outside, daily peak'), 'line'], [hot, L('DH du jour', 'DH of the day')]])),
    season(curves, reference?.curves.comfort),
    h('p.hint', L('Cliquez un jour pour aller à son heure la plus chaude.', 'Click a day to jump to its hottest hour.'))),
    h('section.plate.wide', h('h2', L('Trois jours à la loupe', 'Three days under the lens')),
      p('La surface orange est ce que les DH additionnent : l’écart entre la température ressentie et la limite, pour les seules heures qui comptent. Les heures grisées ne comptent pas : le logement est supposé vide, ou la saison de confort adaptatif n’a pas commencé.',
        'The orange area is what DH adds up: the gap between felt temperature and the limit, only for hours that count. Greyed hours do not count: the dwelling is assumed empty, or the adaptive comfort season has not begun.', 'note'),
      zoom(curves), h('div#summerHour', hourBlock(observation()?.comfort))),
    report.months?.[0]?.dh !== undefined ? h('section.plate.wide', h('h2', L('Degrés-heures par mois', 'Degree-hours per month')),
      monthBars({ stacks: [{ values: report.months.map(item => item.dh), colour: hot, label: 'DH' }], reference: reference?.report.months?.[0]?.dh !== undefined ? reference.report.months.map(item => item.dh) : undefined,
        unit: '°C·h', label: L('Degrés-heures par mois', 'Degree-hours per month'), onPick: month => selectHour(report.months[month].comfort?.peak?.hour ?? (monthStart(month) + 14 * 24 + 15)) })) : null)
}

export function render(target) {
  root = target
  // Arriving from a winter hour would show three days where nothing can count: go to the hottest hour instead.
  const day = Math.floor(state.hour / 24), hottest = peak('comfort', 'excess')
  if ((day < 120 || day >= 273) && !state.run.curves.comfort.excess[state.hour] && hottest !== undefined) return selectHour(hottest)
  draw()
}
export function hour() { draw() }
