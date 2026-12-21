// Th-C: from what the rooms need to what the meter records, then to primary energy.
import { h, fill } from '../dom.js'
import { L, n, signed, rich, p, stamp } from '../i18n.js'
import { state, observation } from '../store.js'
import { uses, temperature, css, inkOn } from '../color.js'
import { sankey } from '../sankey.js'
import { monthBars, legend } from '../charts.js'
import { computed } from '../chrome.js'
import { annex } from '../glossary.js'
import { hourPicker } from '../timeline.js'

let root, hourBox
const posts = ['heating', 'cooling', 'ecs', 'lighting', 'ventilationAuxiliary', 'distributionAuxiliary', 'occupantMobility']
const postNames = () => ({ heating: L('Chauffage', 'Heating'), cooling: L('Refroidissement', 'Cooling'), ecs: L('Eau chaude sanitaire', 'Domestic hot water'),
  lighting: L('Éclairage', 'Lighting'), ventilationAuxiliary: L('Auxiliaires de ventilation', 'Ventilation auxiliaries'),
  distributionAuxiliary: L('Auxiliaires de distribution', 'Distribution auxiliaries'), occupantMobility: L('Déplacements des occupants', 'Occupant mobility') })
const carrierNames = () => ({ electricity: L('Électricité', 'Electricity'), naturalGas: L('Gaz naturel', 'Natural gas'), wood: L('Bois', 'Wood') })
const carrierInk = { grid: '#8a94a3', pv: '#f2a600', gas: '#5a6fd8', wood: '#9a6a2f' }
const kwh = wh => wh / 1000

function gasLedger(period) {
  return [period.gas, period.standaloneGas, period.sharedGas].find(value => value !== undefined)
}

function annualFlows(a) {
  const gas = gasLedger(a)
  const left = [], right = []
  const grid = a.electricity.totalImported, self = a.electricity.totalConsumed - a.electricity.totalImported
  if (grid > 1) left.push({ id: 'grid', label: L('Électricité du réseau', 'Grid electricity'), value: kwh(grid), colour: carrierInk.grid })
  if (self > 1) left.push({ id: 'pv', label: L('Photovoltaïque autoconsommé', 'Self-consumed PV'), value: kwh(self), colour: carrierInk.pv })
  if (gas?.totalImported > 1) left.push({ id: 'gas', label: L('Gaz naturel', 'Natural gas'), value: kwh(gas.totalImported), colour: carrierInk.gas })
  if (a.wood?.totalImported > 1) left.push({ id: 'wood', label: L('Bois', 'Wood'), value: kwh(a.wood.totalImported), colour: carrierInk.wood })
  const names = postNames()
  for (const post of posts) {
    const value = (a.electricity.consumed[post] ?? 0) + (gas?.consumed[post] ?? 0) + (a.wood?.consumed[post] ?? 0)
    if (value > 1) right.push({ id: post, label: names[post], value: kwh(value), colour: uses[post] })
  }
  return { left, right }
}

/** A step chain: each bar is one stage between the room and the meter. */
function chain(steps, unit = 'kWh') {
  const top = Math.max(1e-9, ...steps.map(step => step.value))
  return h('ol.chain', steps.map(step => h('li', h('span.name', step.label, step.note ? h('small', step.note) : null),
    h('span.bar', h('i', { style: { width: (100 * step.value / top) + '%', background: step.colour } })), h('b', n(step.value, 0) + ' ' + unit))))
}

function conversion(report, key) {
  const measure = report[key]
  if (!computed(measure)) return null
  const d = measure.detail, names = carrierNames()
  const rows = Object.entries(d.byCarrier).map(([carrier, item]) => {
    const final = Object.values(d.regulatoryFinal?.byCarrier?.[carrier]?.importedByPost ?? {}).reduce((a, b) => a + b, 0)
    return h('tr', h('th', { scope: 'row' }, names[carrier] ?? carrier), h('td', n(final, 1)), h('td', '× ' + n(item.factor, 2)), h('td', h('b', n(item.total, 1))))
  })
  return h('table.grid', h('caption', key === 'cep' ? 'Cep' : 'Cep,nr'), h('thead', h('tr', h('th', L('Vecteur', 'Carrier')), h('th', L('Achats, kWh/m²', 'Purchases, kWh/m²')), h('th', L('Coefficient', 'Factor')), h('th', 'kWhep/m²'))),
    h('tbody', rows, h('tr.sum', h('th', { scope: 'row' }, L('Total', 'Total')), h('td'), h('td'), h('td', h('b', n(measure.value, 1))))))
}

function cepBar(report, reference) {
  const cep = report.cep
  if (!computed(cep)) return null
  const names = postNames()
  const perPost = measure => Object.fromEntries(posts.map(post => [post, Object.values(measure.detail.byCarrier).reduce((sum, item) => sum + (item.byPost[post] ?? 0), 0)]))
  const limits = computed(report.limits?.maxima) ? report.limits.maxima.value : undefined
  const bars = [['Cep', cep, limits?.cep?.raw, reference?.cep], ['Cep,nr', report.cepNr, limits?.cepNr?.raw, reference?.cepNr]].filter(item => computed(item[1]))
  const scale = Math.max(...bars.flatMap(([, measure, max, before]) => [measure.value, max ?? 0, computed(before) ? before.value : 0])) * 1.1
  return h('div.cepBars', bars.map(([label, measure, max, before]) => {
    const parts = perPost(measure)
    return h('div.cepRow', h('span.name', label), h('div.bbioBar', posts.filter(post => parts[post] > 0.05).map(post =>
      h('i', { style: { width: (100 * parts[post] / scale) + '%', background: uses[post] }, title: names[post] + ' · ' + n(parts[post], 1) + ' kWhep/m²' })),
    max ? h('span.maxMark', { style: { left: (100 * max / scale) + '%' } }, h('b', L('plafond ', 'ceiling ') + n(max, 1))) : null,
    computed(before) ? h('span.refMark', { style: { left: (100 * before.value / scale) + '%' } }) : null), h('b', n(measure.value, 1)))
  }), legend(posts.filter(post => perPost(cep)[post] > 0.05).map(post => [uses[post], names[post]])))
}

function tank(storage) {
  const kinds = { DIRECT_JOULE: L('Ballon électrique', 'Electric cylinder'), THERMODYNAMIC_WATER_HEATER: L('Chauffe-eau thermodynamique', 'Heat pump water heater'), SHARED_HEAT_PUMP: L('Ballon indirect sur PAC', 'Indirect cylinder on heat pump') }
  // The method follows the water in four stacked layers. Say which end is which, and that they are results.
  const ends = { 3: L('haut', 'top'), 0: L('bas', 'bottom') }
  const layer = (value, label, uniform) => {
    const colour = temperature(value, 10, 65)
    return h('li', { class: uniform ? 'whole' : undefined, style: { background: css(colour), color: inkOn(colour) } }, label ? h('small', label) : null, n(value, 1) + ' °C')
  }
  // Most tanks are recharged as they are drawn and stay at one temperature: four equal figures would say nothing.
  const zones = storage.zoneTemperaturesC, even = Math.max(...zones) - Math.min(...zones) < 0.5
  const layers = even ? [layer(zones[3], L('tout le ballon', 'whole tank'), true)] : [3, 2, 1, 0].map(zone => layer(zones[zone], ends[zone]))
  return h('div.tank', h('figure', h('ol', { 'aria-label': L('Températures calculées de l’eau du ballon, du haut vers le bas', 'Computed water temperatures in the tank, top to bottom') }, layers),
    h('figcaption', (kinds[storage.kind] ?? storage.kind) + L(' : température d’eau calculée', ': computed water temperature'))),
  h('table.grid', h('tbody',
    row(L('Chaleur injectée', 'Heat injected'), storage.suppliedChargeWh), row(L('Puisée pour l’eau chaude', 'Drawn for hot water'), storage.deliveredDrawWh),
    row(L('Pertes du ballon', 'Standing loss'), storage.signedStandingLossWh), row(L('Variation du stock', 'Change in stored heat'), storage.storedEnergyChangeWh, true),
    storage.backupChargeWh !== undefined ? row(L('dont appoint électrique', 'of which electric backup'), storage.backupChargeWh) : null)))
}
const row = (label, value, sign = false, unit = 'Wh', digits = 0) => h('tr', h('th', { scope: 'row' }, label), h('td', (sign ? signed(value, digits) : n(value, digits)) + ' ' + unit))

function pump(hp) {
  const share = [[L('eau chaude', 'hot water'), hp.ecsRuntimeFraction ?? 0, uses.ecs], [L('chauffage', 'heating'), hp.compressorRuntimeFraction, uses.heating]]
  const idle = Math.max(0, 1 - share.reduce((sum, item) => sum + item[1], 0))
  return h('div.pump', h('h3', L('Pompe à chaleur air/eau', 'Air-to-water heat pump') + ' · ' + (hp.effectiveCop === null ? L('à l’arrêt', 'idle') : 'COP ' + n(hp.effectiveCop, 2))),
    h('div.runtime', { role: 'img', 'aria-label': L('Temps de marche du compresseur dans l’heure', 'Compressor run time within the hour') },
      share.map(([label, part, colour]) => part > 0 ? h('i', { style: { flex: part, background: colour }, title: label + ' · ' + n(60 * part, 0) + ' min' }) : null), h('i.idle', { style: { flex: idle } })),
    h('p.hint', share.filter(item => item[1] > 0).map(([label, part]) => label + ' ' + n(60 * part, 0) + ' min').concat(L('arrêt ', 'off ') + n(60 * idle, 0) + ' min').join(' · ')),
    h('table.grid', h('tbody', row(L('COP à pleine charge', 'Full-load COP'), hp.fullLoadCop, false, '', 2), row(L('Puissance disponible', 'Available power'), hp.availableW, false, 'W'),
      row(L('Chaleur demandée', 'Heat requested'), hp.requestedWh), row(L('Chaleur fournie', 'Heat delivered'), hp.suppliedWh), row(L('Reste avant appoint', 'Left before backup'), hp.remainingWh),
      row(L('Électricité consommée', 'Electricity consumed'), hp.consumedWh),
      h('tr.lv3', h('th', { scope: 'row' }, L('Départ / retour d’eau', 'Water supply / return')), h('td', n(hp.departureC, 1) + ' / ' + n(hp.returnC, 1) + ' °C')),
      h('tr.lv3', h('th', { scope: 'row' }, L('Compresseur, cyclage, auxiliaires', 'Compressor, cycling, auxiliaries')), h('td', n(hp.compressorWh, 0) + ' / ' + n(hp.cyclingWh, 0) + ' / ' + n(hp.auxiliaryWh, 0) + ' Wh')))))
}

function hourBlock(row) {
  if (!row) return h('p.empty', L('Chargement de l’heure…', 'Loading the hour…'))
  const names = postNames()
  const need = row.heatingNeed, service = row.services.heating
  const fuel = (row.gasWh?.heating ?? 0) + (row.woodWh?.heating ?? 0)
  const bought = Object.values(row.importedWh).reduce((a, b) => a + b, 0) + Object.values(row.gasWh ?? {}).reduce((a, b) => a + b, 0) + Object.values(row.woodWh ?? {}).reduce((a, b) => a + b, 0)
  const blocks = [h('div', h('h3', L('Chauffage : de la pièce au générateur', 'Heating: from room to generator')),
    h('table.grid', h('tbody', row0(L('Chaleur utile dans les pièces', 'Useful heat in the rooms'), need.usefulRoomWh),
      need.floorBackLossWh ? row0(L('Perte arrière du plancher', 'Floor back loss'), need.floorBackLossWh) : null,
      row0(L('Demande à l’émetteur', 'Emitter request'), need.emitterRequestWh), row0(L('Demande au générateur, distribution comprise', 'Generator demand, incl. distribution'), service.freshWh),
      h('tr.lv2', h('th', { scope: 'row' }, L('Avec le report de l’heure précédente', 'With carry-over from the previous hour')), h('td', n(service.requestedWh, 0) + ' Wh')),
      row0(L('Chaleur fournie', 'Heat supplied'), service.suppliedWh), service.remainingWh > 0.5 ? row0(L('Reste dû à l’heure suivante', 'Still owed next hour'), service.remainingWh) : null,
      row0(L('Électricité pour le chauffage', 'Electricity for heating'), row.electricityWh.heating), fuel ? row0(row.gasWh ? L('Gaz pour le chauffage', 'Gas for heating') : L('Bois pour le chauffage', 'Wood for heating'), fuel) : null)))]
  if (row.airWater) blocks.push(pump(row.airWater))
  blocks.push(h('div', h('h3', L('Eau chaude', 'Hot water')), h('table.grid', h('tbody', row0(L('Puisage', 'Draw'), row.ecsWaterWh), row0(L('Pertes des tuyaux', 'Pipe losses'), row.ecsPipeLossWh),
    row0(L('Électricité pour l’eau chaude', 'Electricity for hot water'), row.electricityWh.ecs), row.gasWh?.ecs !== undefined ? row0(L('Gaz pour l’eau chaude', 'Gas for hot water'), row.gasWh.ecs) : null)),
  row.storage ? tank(row.storage) : null))
  const pv = row.photovoltaic
  blocks.push(h('div', h('h3', L('Au compteur', 'At the meter')), h('table.grid', h('tbody',
    posts.filter(post => row.electricityWh[post] > 0.05).map(post => row0(names[post], row.electricityWh[post])),
    pv ? [row0(L('Production photovoltaïque', 'PV production'), pv.productionWh), row0(L('Autoconsommée, tous usages', 'Self-consumed, all uses'), pv.selfConsumedWh), row0(L('Exportée', 'Exported'), pv.exportedWh)] : null,
    h('tr.sum', h('th', { scope: 'row' }, L('Acheté cette heure', 'Bought this hour')), h('td', h('b', n(bought, 0) + ' Wh')))))))
  return h('div', p(`À ${stamp(state.hour).replace(/.*· /, '')}, il fait ${n(row.outdoorC, 1)} °C dehors et ${n(row.end.operativeC, 1)} °C dedans en fin d’heure. Les usages réglementés achètent **${n(bought, 0)} Wh**.`,
    `At ${stamp(state.hour).replace(/.*· /, '')}, it is ${n(row.outdoorC, 1)} °C outside and ${n(row.end.operativeC, 1)} °C inside at the end of the hour. The regulated uses buy **${n(bought, 0)} Wh**.`, 'note big'),
  h('div.hourCols', blocks),
  h('details.raw.lv3', h('summary', L('Enregistrement brut de l’heure', 'Raw record of the hour')), h('pre', JSON.stringify(row, null, 1))))
}
const row0 = (label, value) => row(label, value)

function draw() {
  const run = state.run, { report } = run
  const final = report.finalEnergy
  if (!computed(final)) {
    fill(root, h('header.vHead', h('div', h('h1', L('Du besoin à la consommation', 'From need to consumption')),
      h('p.lede', final?.status === 'unsupported' ? final.reasons.map(reason => reason.inputPaths.join(', ') + ' · ' + reason.message).join(' ') : final?.error?.message ?? L('Pas de calcul Th-C pour cette déclaration.', 'No Th-C calculation for this declaration.')))))
    return
  }
  const a = final.detail.annual
  const reference = state.reference && state.reference !== run && computed(state.reference.report.finalEnergy) ? state.reference.report : undefined
  const names = postNames()
  const { left, right } = annualFlows(a)
  const area = computed(report.cep) ? report.cep.detail.referenceSurface.value : undefined
  const sumPost = (ledger, post) => (ledger.electricity.consumed[post] ?? 0) + (gasLedger(ledger)?.consumed[post] ?? 0) + (ledger.wood?.consumed[post] ?? 0)
  const heatBought = sumPost(a, 'heating'), waterBought = sumPost(a, 'ecs')
  const ratio = heatBought > 0 ? a.services.heating.suppliedEnergy / heatBought : undefined
  const delta = reference ? final.value - reference.finalEnergy.value : undefined

  const monthly = final.detail.monthly
  const stacks = posts.map(post => ({ label: names[post], colour: uses[post],
    values: monthly.map(item => kwh((item.electricity.imported[post] ?? 0) + (gasLedger(item)?.imported[post] ?? 0) + (item.wood?.imported[post] ?? 0))) })).filter(stack => stack.values.some(value => value > 0.5))
  const pv = a.photovoltaic

  fill(root,
    h('header.vHead', h('div', h('h1', L('Du besoin à la consommation', 'From need to consumption')),
      h('p.lede', rich(L(`Le calcul [[thc|Th-C]] fait fonctionner les équipements déclarés, heure par heure. Pour livrer **${n(kwh(a.heatingNeed.usefulRoomWh), 0)} kWh** de chaleur aux pièces et **${n(kwh(a.ecsWaterDemand), 0)} kWh** d’eau chaude aux robinets, la maison achète **${n(final.value, 0)} kWh** d’[[final|énergie finale]] par an${delta !== undefined ? ` (Δ ${signed(delta, 0)} par rapport à la maison de départ)` : ''}.`,
        `The [[thc|Th-C]] calculation runs the declared equipment, hour by hour. To deliver **${n(kwh(a.heatingNeed.usefulRoomWh), 0)} kWh** of heat to the rooms and **${n(kwh(a.ecsWaterDemand), 0)} kWh** of hot water to the taps, the house buys **${n(final.value, 0)} kWh** of [[final|final energy]] per year${delta !== undefined ? ` (Δ ${signed(delta, 0)} against the starting house)` : ''}.`))))),
    h('section.plate', h('h2', L('Qui consomme quoi', 'Who uses what')),
      sankey({ left, right, centre: L('Usages réglementés', 'Regulated uses'), unit: 'kWh', height: 340, label: L('Énergies achetées et usages réglementés', 'Purchased energy and regulated uses') }),
      p('Les usages réglementés seulement : l’électroménager et les autres usages du logement ne figurent ni ici ni dans le Cep.',
        'Regulated uses only: appliances and the dwelling’s other uses appear neither here nor in Cep.', 'note')),
    h('div.energyGrid',
      h('section.plate', h('h2', L('La chaîne du chauffage', 'The heating chain')),
        chain([{ label: L('Chaleur utile aux pièces', 'Useful heat in rooms'), value: kwh(a.heatingNeed.usefulRoomWh), colour: '#f2a600' },
          { label: L('Demande aux émetteurs', 'Emitter request'), note: a.heatingNeed.floorBackLossWh > 1 ? L('avec la perte arrière du plancher', 'with floor back loss') : undefined, value: kwh(a.heatingNeed.emitterRequestWh), colour: '#f47230' },
          { label: L('Demande au générateur', 'Generator demand'), note: L('avec les pertes de distribution', 'with distribution losses'), value: kwh(a.services.heating.freshDemand), colour: '#d9482f' },
          { label: L('Énergie achetée', 'Energy purchased'), note: L('électricité, gaz ou bois', 'electricity, gas or wood'), value: kwh(heatBought), colour: uses.heating }]),
        ratio !== undefined ? p(ratio > 1.05
          ? `Chaque kWh acheté fournit **${n(ratio, 2)} kWh** de chaleur : c’est le [[cop|COP]] saisonnier de l’installation, auxiliaires compris.`
          : `Chaque kWh acheté fournit **${n(ratio, 2)} kWh** de chaleur au réseau de chauffage.`,
        ratio > 1.05 ? `Each kWh bought delivers **${n(ratio, 2)} kWh** of heat: this is the installation’s seasonal [[cop|COP]], auxiliaries included.`
          : `Each kWh bought delivers **${n(ratio, 2)} kWh** of heat to the heating circuit.`, 'note') : null,
        p('Le besoin Th-C diffère du besoin Th-B : les consignes, la ventilation et l’émetteur sont ceux de l’installation réelle.',
          'The Th-C need differs from the Th-B need: setpoints, ventilation and the emitter are those of the actual installation.', 'note lv2')),
      h('section.plate', h('h2', L('La chaîne de l’eau chaude', 'The hot water chain')),
        chain([{ label: L('Eau puisée aux robinets', 'Water drawn at the taps'), value: kwh(a.ecsWaterDemand), colour: '#f2a600' },
          { label: L('Avec les pertes des tuyaux', 'With pipe losses'), value: kwh(a.services.ecs.freshDemand), colour: '#f47230' },
          ...(a.tankCharge ? [{ label: L('Avec les pertes du ballon', 'With tank standing losses'), value: kwh(a.tankCharge.suppliedCharge), colour: '#d9482f' }] : []),
          { label: L('Énergie achetée', 'Energy purchased'), value: kwh(waterBought), colour: uses.ecs }]),
        p('L’[[ecs|eau chaude]] ne dépend pas de l’isolation.',
          '[[ecs|Hot water]] does not depend on insulation.', 'note'))),
    pv ? h('section.plate.wide', h('h2', L('Où va la production photovoltaïque', 'Where PV production goes')),
      chain([{ label: L('Production', 'Production'), value: kwh(pv.production), colour: '#f2a600' },
        { label: L('Consommée par les usages réglementés', 'Used by regulated uses'), note: L('la seule part qui réduit le Cep', 'the only share that lowers Cep'), value: kwh(pv.selfConsumedByRegulatoryPosts), colour: '#1f9d57' },
        { label: L('Consommée par les autres usages', 'Used by other household uses'), value: kwh(pv.selfConsumedByHouseholdAppliances), colour: '#00b894' },
        { label: L('Exportée vers le réseau', 'Exported to the grid'), value: kwh(pv.exported), colour: '#8a94a3' }]),
      p('La répartition est horaire ([[pv|autoconsommation]]) : un surplus de midi ne compense pas un achat du soir.', 'Allocation is hourly ([[pv|self-consumption]]): a midday surplus does not offset an evening purchase.', 'note')) : null,
    computed(report.cep) ? h('section.plate.wide', h('h2', L('De l’énergie finale à l’énergie primaire', 'From final to primary energy')),
      p(`L’[[cep|énergie primaire]] compte aussi ce qu’il a fallu dépenser pour produire et acheminer l’énergie achetée. Les achats sont rapportés aux ${n(area, 0)} m² de [[shab|surface habitable]], puis multipliés par un coefficient par énergie : **${n(report.cep.detail.byCarrier.electricity?.factor, 1)}** pour l’électricité. Le [[cepnr|Cep,nr]] compte le bois pour zéro.`,
        `[[cep|Primary energy]] also counts what it took to produce and deliver the energy bought. Purchases are divided by the ${n(area, 0)} m² of [[shab|living area]], then multiplied by a factor per carrier: **${n(report.cep.detail.byCarrier.electricity?.factor, 1)}** for electricity. [[cepnr|Cep,nr]] counts wood as zero.`, 'note'),
      cepBar(report, reference),
      report.cep.detail.coolingForfait?.finalKwhPerM2 > 0 ? p(`Le refroidissement affiché n’est pas consommé : c’est le [[forfait|forfait]] de ${n(report.cep.detail.coolingForfait.finalKwhPerM2, 2)} kWh/m² ajouté parce que les DH dépassent 350 °C·h.`,
        `The cooling shown is not consumed: it is the ${n(report.cep.detail.coolingForfait.finalKwhPerM2, 2)} kWh/m² [[forfait|allowance]] added because DH exceeds 350 °C·h.`, 'note') : null,
      h('div.convert.lv2', conversion(report, 'cep'), conversion(report, 'cepNr')),
      h('p.lv3', L('Annexe II §5.2.2, équations 127–128 et tableau 11. ', 'Annexe II §5.2.2, equations 127–128 and table 11. '), annex(1385, L('forfait, éq. 2494', 'allowance, Eq. 2494')))) : null,
    stacks.length ? h('section.plate.wide', h('h2', L('Les achats, mois par mois', 'Purchases, month by month')),
      monthBars({ stacks, reference: reference ? reference.months.map(item => item.finalEnergy.importedKWh) : undefined, unit: 'kWh', label: L('Énergie achetée par usage et par mois', 'Purchased energy per use and month') }),
      legend(stacks.map(stack => [stack.colour, stack.label]))) : null,
    h('section.plate.wide.lv2', h('h2', L('L’heure choisie, côté équipements', 'The selected hour, equipment side')), hourPicker('energy'), hourBox))
}

export function render(target) {
  root = target
  hourBox = h('div')
  draw()
  hour()
}
// Only the hour section follows the selected hour: the annual figures above stay in place.
export function hour() { if (state.level > 1 && hourBox) fill(hourBox, hourBlock(observation()?.energy)) }
