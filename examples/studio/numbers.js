// Under the picture: the same thing as numbers. The formula with its operands, the ceiling, every line of the balance,
// and for one hour the equations it solves, its equipment and its record.
import { replayBbio } from '../../dist/index.js'
import { h, el, fill } from './dom.js'
import { L, n, signed, p, sci, stamp } from './i18n.js'
import { state, shown, observation } from './store.js'
import { tally, over, lineName } from './budget.js'
import { computed, figuresOf, names } from './figures.js'
import { annual, hourly, useNames } from './energy.js'
import { uses } from './curves.js'
import { temperature, css, inkOn, palette } from './color.js'
import { annex } from './glossary.js'
import { traceContent } from './trace.js'
import { available } from './stage.js'

/** Rows in three columns of their own: opening one moves only the rows under it, never those of another column. */
function ledger(rows) {
  const each = Math.ceil(rows.length / 3)
  return h('div.ledger', [0, 1, 2].map(column => h('div', rows.slice(column * each, (column + 1) * each))))
}

const everyMonth = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
const block = (title, ...body) => h('div', h('h3', title), body)
const wide = (title, ...body) => h('div.wide', h('h3', title), body)
const equation = (symbols, values, after) => h('div.eq', h('var', { html: symbols }), h('p', values), after ? h('small', after) : null)
const source = (...text) => h('p.source', text)
const facts = rows => h('dl', rows.filter(Boolean).flatMap(([name, value]) => [h('dt', name), h('dd', value)]))
const fold = (title, build) => { const node = h('details.fold', h('summary', title)); node.addEventListener('toggle', () => { if (node.open && node.children.length === 1) node.append(h('div', build())) }); return node }
const two = value => n(value, 2), wh = value => n(value, 0) + ' Wh', kwh = value => n(value / 1000, 0) + ' kWh'
const trace = (report, key) => fold(L(`Suivre le ${names()[key].short} jusqu’à ses données`, `Follow ${names()[key].short} back to its data`), () => traceContent(report, key))

function need(run) {
  const { report } = run, { components: a } = report.bbio.detail, { limits, values } = figuresOf(report), max = computed(report.limits?.maxima) ? report.limits.maxima.value.bbio : undefined, shellMax = report.limits?.bbio?.value
  const base = max?.base ?? shellMax?.details?.baseValue, coefficients = max?.coefficients ?? shellMax?.coefficients
  return [block(L('Le chiffre', 'The figure'), equation('Bbio = 2 × B<sub>ch</sub> + 2 × B<sub>fr</sub> + 5 × B<sub>écl</sub>', `2 × ${n(a.heatingNeeds, 4)} + 2 × ${n(a.coolingNeeds, 4)} + 5 × ${n(a.lightingNeeds, 4)} = ${two(values.bbio)}`), source(L('Arrêté du 4 août 2021, annexe II §5.2.1, éq. 126', 'Order of 4 August 2021, Annexe II §5.2.1, Eq. 126')), trace(report, 'bbio')),
    block(L('Son plafond', 'Its ceiling'), limits.bbio !== undefined && base !== undefined && coefficients ? [equation(`Bbio<sub>max</sub> = ${n(base, 0)} × (1 + ΣM)`, `${n(base, 0)} × (1 + ${n(Object.values(coefficients).reduce((x, y) => x + (y ?? 0), 0), 4)}) = ${two(limits.bbio)}`), source(L('Modulations de lieu, surface, combles, bruit et hauteur. Article R. 172-4', 'Modulations for place, area, attic, noise and height. Article R. 172-4'))]
      : p('Il ne se calcule pas pour cette déclaration : il lui faut une date de permis et la description complète du logement.', 'It cannot be calculated for this declaration: it needs a permit date and the full description of the dwelling.')),
    wide(L('Chaque ligne du bilan de l’année', 'Every line of the year’s balance'), ledger(tally(report.heatBudget, everyMonth).filter(path => Math.abs(path.value) > 0.5).map(path => h('details', h('summary', path.label, h('b', signed(path.value, 0) + ' kWh')), h('ul', path.lines.map(line => { const name = lineName(line); return h('li', name === line.component ? path.label : name, h('b', signed(path.sign * over(line, everyMonth), 0))) })))))),
    block(L('Pourquoi un besoin de froid sans climatiseur ?', 'Why a cooling need without an air conditioner?'), p('Le Bbio juge le bâti avec un chauffage, un froid et une ventilation conventionnels, les mêmes pour toutes les maisons. Vos équipements comptent dans le Cep.', 'Bbio judges the fabric with conventional heating, cooling and ventilation, the same for every house. Your equipment counts in Cep.'))]
}

// ---- One hour of Th-B, from its full record
function balances(group, outdoorC) {
  const { model: m, mean, inputs } = group, D = m.capacityJK / 3600
  const air = inputs.airW + m.airOutsideWK * (outdoorC - mean.airC) + m.airSurfaceWK * (mean.surfaceC - mean.airC)
  const surface = inputs.surfaceW + m.surfaceOutsideWK * (outdoorC - mean.surfaceC) + m.airSurfaceWK * (mean.airC - mean.surfaceC) + m.surfaceMassWK * (mean.massC - mean.surfaceC)
  const mass = inputs.massW + m.massOutsideWK * (outdoorC - mean.massC) + m.surfaceMassWK * (mean.surfaceC - mean.massC) - 2 * D * (mean.massC - group.previousMassC)
  const rest = value => L('résidu ', 'residual ') + sci(value) + ' W'
  return [equation('0 = Φ<sub>i</sub> + H<sub>ei</sub> (θ<sub>e</sub> − θ<sub>i</sub>) + H<sub>is</sub> (θ<sub>s</sub> − θ<sub>i</sub>)', L('Air : ', 'Air: ') + `${two(inputs.airW)} + ${two(m.airOutsideWK)} × (${two(outdoorC)} − ${two(mean.airC)}) + ${two(m.airSurfaceWK)} × (${two(mean.surfaceC)} − ${two(mean.airC)}) ≈ 0`, rest(air)),
    equation('0 = Φ<sub>s</sub> + H<sub>es</sub> (θ<sub>e</sub> − θ<sub>s</sub>) + H<sub>is</sub> (θ<sub>i</sub> − θ<sub>s</sub>) + H<sub>ms</sub> (θ<sub>m</sub> − θ<sub>s</sub>)', L('Surfaces : ', 'Surfaces: ') + `${two(inputs.surfaceW)} + ${two(m.surfaceOutsideWK)} × (${two(outdoorC)} − ${two(mean.surfaceC)}) + ${two(m.airSurfaceWK)} × (${two(mean.airC)} − ${two(mean.surfaceC)}) + ${two(m.surfaceMassWK)} × (${two(mean.massC)} − ${two(mean.surfaceC)}) ≈ 0`, rest(surface)),
    equation('2 (C<sub>m</sub> / 3600) (θ<sub>m</sub> − θ<sub>m,préc</sub>) = Φ<sub>m</sub> + H<sub>em</sub> (θ<sub>e</sub> − θ<sub>m</sub>) + H<sub>ms</sub> (θ<sub>s</sub> − θ<sub>m</sub>)', L('Masse : ', 'Mass: ') + `2 × ${two(D)} × (${two(mean.massC)} − ${two(group.previousMassC)}) ≈ ${two(inputs.massW)} + ${two(m.massOutsideWK)} × (${two(outdoorC)} − ${two(mean.massC)}) + ${two(m.surfaceMassWK)} × (${two(mean.surfaceC)} − ${two(mean.massC)})`, rest(mass)),
    source(annex(318, L('éq. 362–370', 'Eqs. 362–370')))]
}
let extra = 0
/** The same hour solved again with more or less power in the air, its past and its controls unchanged. */
function replayed(group) {
  let observed
  try { observed = replayBbio(group) } catch (error) { return h('p', L('Rejeu indisponible pour cette heure : ', 'Replay unavailable for this hour: ') + error.message) }
  const gap = Math.max(...['airC', 'surfaceC', 'massC', 'operativeC'].flatMap(key => [Math.abs(observed.mean[key] - group.mean[key]), Math.abs(observed.end[key] - group.end[key])]))
  const result = h('div.scroll', { role: 'status' }), output = h('output', signed(extra, 0) + ' W')
  const show = () => {
    const trial = replayBbio({ ...group, inputs: { ...group.inputs, airW: group.inputs.airW + extra } }), lost = item => item.flows.ventilationLossW + item.flows.transmissionLossW
    const line = (label, a, b, unit, digits = 2) => h('tr', h('th', { scope: 'row' }, label), h('td', n(a, digits) + ' ' + unit), h('td', n(b, digits) + ' ' + unit), h('td', signed(b - a, digits) + ' ' + unit))
    fill(result, h('table', h('thead', h('tr', h('th'), h('th', L('Heure calculée', 'Calculated hour')), h('th', L('Essai', 'Trial')), h('th', L('Écart', 'Change')))), h('tbody', line(L('Air, moyenne', 'Air, mean'), observed.mean.airC, trial.mean.airC, '°C'), line(L('Température ressentie, moyenne', 'Felt temperature, mean'), observed.mean.operativeC, trial.mean.operativeC, '°C'),
      line(L('Masse, fin d’heure', 'Mass, end of hour'), observed.end.massC, trial.end.massC, '°C', 3), line(L('Mis de côté dans la masse', 'Stored in the mass'), observed.flows.storageW, trial.flows.storageW, 'W', 0), line(L('Perdu vers l’extérieur', 'Lost to the outside'), lost(observed), lost(trial), 'W', 0))))
  }
  show()
  return h('div.replay', h('div.exact', h('label', { for: 'extra-power' }, L('Puissance ajoutée dans l’air', 'Power added to the air')), output, h('input#extra-power', { type: 'range', min: -1500, max: 1500, step: 50, value: extra, oninput: event => { extra = event.target.valueAsNumber; output.textContent = signed(extra, 0) + ' W'; show() } })), result,
    p(`Le rejeu résout cette seule heure à partir de la masse de l’heure d’avant. Il retrouve le calcul annuel à **${sci(gap)} K** près. Il garde les décisions de cette heure et ne prédit pas une économie annuelle.`, `The replay solves this single hour from the mass of the hour before. It matches the annual run within **${sci(gap)} K**. It keeps the decisions of this hour and does not predict an annual saving.`))
}
function windows(group) {
  if (!group.bays?.length) return null
  const facing = bay => typeof bay.orientation === 'number' ? n(bay.orientation, 0) + '°' : ({ S: L('sud', 'south'), N: L('nord', 'north'), E: L('est', 'east'), W: L('ouest', 'west') })[bay.orientation] ?? bay.orientation
  return wide(L('Les fenêtres à cette heure', 'The windows this hour'), h('div.scroll', h('table', h('thead', h('tr', [L('Fenêtre', 'Window'), L('Soleil reçu', 'Sun received'), L('Soleil entré', 'Sun let in'), L('Réémis vers l’intérieur', 'Re-emitted inwards'), L('Volet', 'Shutter'), L('Ouverte sur', 'Open over'), 'H'].map(text => h('th', text)))),
    h('tbody', group.bays.map(bay => h('tr', h('th', { scope: 'row' }, facing(bay) + ' · ' + n(bay.areaM2, 1) + ' m²'), h('td', n(bay.irradianceWm2, 0) + ' W/m²'), h('td', n(bay.fs1W, 0) + ' W'), h('td', n(bay.fs2W, 0) + ' W'), h('td', bay.shade ? n(100 * bay.shade.rprot, 0) + L(' %', '%') : '–'), h('td', bay.opening ? n(bay.opening.actualM2, 2) + ' / ' + n(bay.opening.maximumM2, 2) + ' m²' : '–'), h('td', two(bay.transmissionWK) + ' W/K')))))))
}
const raw = (row, name) => fold(L('Enregistrement complet de cette heure', 'Full record of this hour'), () => h('pre', { tabindex: 0, 'aria-label': name }, JSON.stringify(row, null, 1)))
const rowNote = hour => source(L(`Ligne ${hour} de l’année météo : ${hour % 24} h en temps universel, soit ${stamp(hour).replace(/.*· /, '')} à l’heure légale.`, `Row ${hour} of the weather year: ${hour % 24}:00 universal time, ${stamp(hour).replace(/.*· /, '')} legal time.`))
const loading = () => h('p', L('Lecture du détail de cette heure…', 'Reading the detail of this hour…'))

function heat(run) {
  const { report } = run, d = report.dh.detail, allowance = report.cep?.detail?.coolingForfait
  const charge = computed(report.cep) && allowance && !('status' in allowance)
  return [block(L('Les heures trop chaudes', 'The hours too hot'), facts([[L('à la limite ou au-dessus', 'at or above the limit'), n(d.hoursAtOrAboveComfort, 0) + ' h'], [L('au moins 1 °C au-dessus', 'at least 1 °C above'), n(d.hoursAtOrAboveComfortPlusOneDegree, 0) + ' h'], [L('au moins 2 °C au-dessus', 'at least 2 °C above'), n(d.hoursAtOrAboveComfortPlusTwoDegrees, 0) + ' h']]), trace(report, 'dh')),
    charge ? block(L('Ce que l’inconfort ajoute au Cep', 'What discomfort adds to Cep'), allowance.finalKwhPerM2 > 0 ? equation(`(DH − ${n(allowance.lowerThreshold, 0)}) × ${n(allowance.primaryCoefficientPerDh, 3)} × M`, `(${n(allowance.cappedGroupDh, 0)} − ${n(allowance.lowerThreshold, 0)}) × ${n(allowance.primaryCoefficientPerDh, 3)} × ${two(allowance.climateAltitudeModulation)} = ${two(allowance.finalKwhPerM2 * report.cep.detail.byCarrier.electricity.factor)} kWhep/m²`) : p(`Rien : le DH ne dépasse pas ${n(allowance.lowerThreshold, 0)}.`, `Nothing: DH does not exceed ${n(allowance.lowerThreshold, 0)}.`), source(annex(1385, L('éq. 2494', 'Eq. 2494'))))
      : block(L('Et le Cep ?', 'And Cep?'), p('Cette maison est climatisée : son froid est compté dans le Cep d’après ce que consomme l’appareil, sans forfait. Le DH, lui, se calcule climatiseur éteint.', 'This house has air conditioning: its cooling is counted in Cep from what the unit uses, with no allowance. DH is calculated with the unit off.')),
    block(L('Une autre météo que le Bbio', 'Not the same weather as Bbio'), p('Le DH se calcule sur une année qui contient une canicule, le Bbio sur une année sans. Une même date n’a donc pas forcément les mêmes températures dans les deux images.', 'DH is calculated on a year that contains a heatwave, Bbio on a year without one. The same date therefore does not always have the same temperatures in both pictures.'))]
}
function heatHour(run, hour, record) {
  const { summer: s } = run.curves
  return [block(L('Ce que cette heure ajoute', 'What this hour adds'), equation(L('DH<sub>h</sub> = compté × max(0, θ<sub>op</sub> − θ<sub>limite</sub>) × 1 h', 'DH<sub>h</sub> = counted × max(0, θ<sub>op</sub> − θ<sub>limit</sub>) × 1 h'), `${s.counted[hour]} × max(0, ${two(s.felt[hour])} − ${two(s.limit[hour])}) = ${two(s.excess[hour])} °C·h`), source('Annexe III §13.5.2, §13.5.3.7–8')),
    block(L('Sa limite', 'Its limit'), equation(`${two(0.33)} × θ<sub>rm</sub> + ${n(20.8, 1)}`, `${two(0.33)} × ${two(s.rolling[hour])} + ${n(20.8, 1)} = ${two(0.33 * s.rolling[hour] + 20.8)}` + L(' ; limite retenue : ', '; limit used: ') + two(s.limit[hour]) + ' °C'), source(L('θrm est la température moyenne des jours précédents. Le jour (7 h–22 h), la limite reste entre 26 et 28 °C. La nuit, 26 °C.', 'θrm is the mean temperature of the previous days. By day (07:00–22:00) the limit stays between 26 and 28 °C. At night, 26 °C.'))),
    block(L('La ligne du calcul', 'The row of the calculation'), rowNote(hour), record?.comfort ? raw({ ...record.comfort, ...record.discomfort ? { explanation: record.discomfort } : {} }, 'Th-D') : loading())]
}

// ---- Energy
const carrierNames = () => ({ electricity: L('Électricité', 'Electricity'), naturalGas: L('Gaz', 'Gas'), wood: L('Bois', 'Wood') })
function conversion(report, key) {
  const { detail, value } = report[key]
  return h('div.scroll', h('table', h('caption', names()[key].short + ' · ' + names()[key].unit), h('thead', h('tr', [L('Énergie', 'Energy'), L('Achats par m²', 'Bought per m²'), L('Coefficient', 'Factor'), L('Primaire', 'Primary')].map(text => h('th', text)))),
    h('tbody', Object.entries(detail.byCarrier).map(([carrier, item]) => h('tr', h('th', { scope: 'row' }, carrierNames()[carrier] ?? carrier), h('td', n(detail.regulatoryFinal.byCarrier[carrier]?.totalImported ?? 0, 2)), h('td', '× ' + n(item.factor, 1)), h('td', n(item.total, 2)))), h('tr.sumRow', h('th', { scope: 'row' }, L('Total', 'Total')), h('td'), h('td'), h('td', two(value))))))
}
function energy(run) {
  const { report } = run, f = annual(run), fed = useNames(), { limits, values } = figuresOf(report), { heatingNeed: need } = report.finalEnergy.detail.annual, back = need?.floorBackLossWh ?? 0
  return [block(L('De l’achat au Cep', 'From purchase to Cep'), conversion(report, 'cep'), source(L('Annexe II §5.2.2, éq. 127–128 et tableau 11', 'Annexe II §5.2.2, Eqs. 127–128 and table 11'))),
    block('Cep,nr', conversion(report, 'cepNr'), limits.cepNr === undefined ? null : h('p', { class: report.cepNr && values.cepNr > limits.cepNr ? 'bad' : '' }, L('Plafond du Cep,nr : ', 'Cep,nr ceiling: ') + n(limits.cepNr, 1) + '. ' + L('Le Cep,nr compte le bois pour zéro.', 'Cep,nr counts wood as zero.'))),
    block(L('Consommé par usage', 'Used, by purpose'), facts(uses.filter(use => f.used[use] >= 500).map(use => [fed[use], kwh(f.used[use])])), p('Les autres appareils du logement ne sont comptés ni ici ni dans le Cep.', 'The other appliances of the dwelling are counted neither here nor in Cep.')),
    block(L('Du chauffage aux pièces', 'From heating to the rooms'), facts([[L('chaleur demandée par les pièces', 'heat asked for by the rooms'), kwh(f.useful)], back > 500 && [L('perdue sous le plancher chauffant', 'lost under the heated floor'), kwh(back)], [L('chaleur fournie par les appareils', 'heat supplied by the equipment'), kwh(f.given)], [L('énergie consommée pour cela', 'energy used for it'), kwh(f.used.heating)]]), p('Le chauffage du Cep suit vos équipements et leur ventilation. Il diffère donc du besoin que compte le Bbio.', 'Heating in Cep follows your equipment and its ventilation. It therefore differs from the need counted in Bbio.')),
    f.air >= 500 ? block(L('La chaleur prise à l’air', 'Heat taken from the air'), p('Obtenue par différence : chaleur fournie moins énergie consommée, auxiliaires des appareils compris.', 'Obtained by difference: heat supplied minus energy used, auxiliaries of the equipment included.')) : null,
    f.pv ? block(L('Où va la production des panneaux', 'Where the output of the panels goes'), facts([[L('produite', 'produced'), kwh(f.pv.produced)], [L('pour les usages du Cep', 'to the uses of Cep'), kwh(f.pv.counted)], [L('pour les autres appareils', 'to other appliances'), kwh(f.pv.others)], [L('vers le réseau', 'to the grid'), kwh(f.pv.exported)]]), p('Seule la première part réduit le Cep, heure par heure.', 'Only the first share lowers Cep, hour by hour.')) : null,
    h('div.wide', trace(report, 'cep'), trace(report, 'cepNr'), fold(L('Suivre l’énergie achetée jusqu’à ses données', 'Follow the energy bought back to its data'), () => traceContent(report, 'finalEnergy')))]
}
function tank(storage) {
  const zones = storage.zoneTemperaturesC, even = Math.max(...zones) - Math.min(...zones) < 0.5, layers = even ? [[zones[3], L('tout le ballon', 'whole tank')]] : [3, 2, 1, 0].map(i => [zones[i], { 3: L('haut', 'top'), 0: L('bas', 'bottom') }[i]])
  return block(L('Le ballon', 'The tank'), h('ol.tank', { 'aria-label': L('Températures de l’eau, du haut vers le bas', 'Water temperatures, top to bottom') }, layers.map(([value, label]) => { const tone = temperature(value, 10, 65); return h('li', { style: { background: css(tone), color: inkOn(tone) } }, h('small', label ?? ''), n(value, 1) + ' °C') })),
    facts([[L('chaleur reçue', 'heat received'), wh(storage.suppliedChargeWh)], [L('puisée', 'drawn'), wh(storage.deliveredDrawWh)], [L('perdue', 'lost'), wh(storage.signedStandingLossWh)], [L('variation du stock', 'change in the store'), signed(storage.storedEnergyChangeWh, 0) + ' Wh'], storage.backupChargeWh > 0.5 && [L('dont appoint électrique', 'of which electric backup'), wh(storage.backupChargeWh)]]))
}
function pump(hp) {
  const share = [[L('eau chaude', 'hot water'), hp.ecsRuntimeFraction ?? 0, palette['use-water']], [L('chauffage', 'heating'), hp.compressorRuntimeFraction, palette['use-heating']]], idle = Math.max(0, 1 - share.reduce((acc, item) => acc + item[1], 0))
  return block(L('La pompe à chaleur', 'The heat pump') + ' · ' + (hp.effectiveCop === null ? L('à l’arrêt', 'off') : 'COP ' + two(hp.effectiveCop)), h('div.runtime', { 'aria-hidden': 'true' }, share.map(([, part, colour]) => part > 0 ? h('i', { style: { flex: part, background: colour } }) : null), h('i', { style: { flex: idle } })),
    h('p', L('Marche du compresseur : ', 'Compressor running: ') + [...share.filter(item => item[1] > 0).map(([label, part]) => label + ' ' + n(60 * part, 0) + ' min'), L('arrêt ', 'off ') + n(60 * idle, 0) + ' min'].join(', ') + '.'),
    facts([[L('puissance disponible', 'power available'), n(hp.availableW, 0) + ' W'], [L('chaleur demandée', 'heat asked for'), wh(hp.requestedWh)], [L('chaleur fournie', 'heat supplied'), wh(hp.suppliedWh)], [L('manque avant appoint', 'missing before backup'), wh(hp.remainingWh)], [L('électricité consommée', 'electricity used'), wh(hp.consumedWh)], [L('eau, départ et retour', 'water, supply and return'), n(hp.departureC, 1) + ' / ' + n(hp.returnC, 1) + ' °C']]))
}
function energyHour(run, hour, record) {
  const f = hourly(run, hour), fed = useNames(), row = record?.energy, service = row?.services.heating
  return [block(L('Consommé pendant cette heure', 'Used during this hour'), facts([...uses.filter(use => f.used[use] > 0.5).map(use => [fed[use], wh(f.used[use])]), f.sources.sun > 0.5 && [L('dont soleil des panneaux', 'of which sun from the panels'), wh(f.sources.sun)], [L('acheté', 'bought'), wh(f.bought)]])),
    row ? [block(L('Le chauffage, de la pièce à l’appareil', 'Heating, from room to equipment'), facts([[L('demandé par les pièces', 'asked for by the rooms'), wh(row.heatingNeed.usefulRoomWh)], row.heatingNeed.floorBackLossWh > 0.5 && [L('perdu sous le plancher', 'lost under the floor'), wh(row.heatingNeed.floorBackLossWh)], [L('avec les pertes des tuyaux', 'with the losses of the pipes'), wh(service.freshWh)], [L('avec ce qui restait dû', 'with what was still owed'), wh(service.requestedWh)], [L('fourni', 'supplied'), wh(service.suppliedWh)], service.remainingWh > 0.5 && [L('reporté sur l’heure suivante', 'carried over to the next hour'), wh(service.remainingWh)]])),
      row.airWater ? pump(row.airWater) : null, row.storage ? tank(row.storage) : block(L('L’eau chaude', 'Hot water'), facts([[L('puisée', 'drawn'), wh(row.ecsWaterWh)], [L('perdue dans les tuyaux', 'lost in the pipes'), wh(row.ecsPipeLossWh)]]))] : loading(),
    h('div.wide', rowNote(hour), row ? raw(row, 'Th-C') : null)]
}

export function renderNumbers() {
  const root = el('numbers'), run = shown(), { fig, near, hour } = state
  root.hidden = fig === 'what' || !run || !available(run, fig)
  if (root.hidden) return root.replaceChildren()
  const record = near === 2 ? observation() : undefined, group = record?.bbio?.groups[0]
  let blocks
  if (fig === 'bbio' && near === 2) blocks = group ? [wide(L('Les trois équilibres de cette heure', 'The three balances of this hour'), balances(group, record.bbio.outdoorC)), windows(group), wide(L('Et si l’on ajoutait de la puissance dans l’air ?', 'What if power were added to the air?'), replayed(group)), h('div.wide', rowNote(hour), raw(record.bbio, 'Th-B'))] : [wide(L('Les trois équilibres de cette heure', 'The three balances of this hour'), loading())]
  else if (fig === 'bbio') blocks = need(run)
  else if (fig === 'dh') blocks = near === 2 ? heatHour(run, hour, record) : heat(run)
  else blocks = near === 2 ? energyHour(run, hour, record) : energy(run)
  fill(root, h('h2', L('Le calcul derrière l’image', 'The calculation behind the picture')), h('div.blocks', blocks))
}
