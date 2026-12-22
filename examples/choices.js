import { exampleHouse, siteOf, studyDesigns, teachingClimate } from 'libthbce2020'

// An illustrative shortlist supplied by an application. Every assembly and
// installer quote here was invented for this exercise. No price enters Th-BCE.
const original = { label: 'Electric', input: exampleHouse('electric') }
const climate = teachingClimate(siteOf(original.input))

function insulated(house) {
  const { wall, roof, slab, bridges, windowTypes } = house.envelope
  const reason = 'Classroom alternative with continuous insulation and solar-control windows'
  house.q4PaSurf = 0.25
  Object.assign(wall, { uValue: 0.1, colorClass: 'CLAIR', source: reason })
  Object.assign(roof, { uValue: 0.08, source: reason })
  Object.assign(slab, { effectiveFloorResistance: 7.5, source: reason })
  const coefficients = [0.08, 0.06, 0.04]
  for (const [i, bridge] of bridges.entries()) {
    bridge.psiValue = coefficients[i]
    bridge.source += ' · ' + reason
  }
  Object.assign(windowTypes.clear, {
    uValue: 0.85,
    source: reason,
    assembledSolarFactors: { c: { sw1: 0.4, sw2: 0.07, sw3: 0 }, e: { sw1: 0.25, sw2: 0.05, sw3: 0 } }
  })
  return house
}

function efficient() {
  const house = insulated(exampleHouse('air-air'))
  delete house.installation.heatPump.cooling
  house.installation.source = 'Synthetic heating-only split and separate water heater'
  house.installation.heatPump.source = 'Classroom 4 kW heating-only unit'
  house.scenario.actualEquipment.cooling = 'NONE'
  Object.assign(house.ventilation.fans, {
    baseW: 7,
    peakW: 29,
    reference: 'Classroom lower-power fan serving the same flows'
  })
  return house
}

function pv(house) {
  house.photovoltaic = {
    ...exampleHouse('electric-pv').photovoltaic,
    source: 'Classroom option with fourteen 400 W modules on the flat roof',
    moduleCount: 14,
    peakPowerKwp: 5.6
  }
  return house
}

function casements(house) {
  Object.assign(house.envelope.windowTypes.clear, {
    aouvMaxFraction: 0.9,
    openingType: 'battant',
    source: 'Classroom side-hung windows, same thermal and optical properties, 90% maximum opening'
  })
  return house
}

const choices = [
  { ...original, extraEuros: 0 },
  { label: 'Envelope', input: insulated(exampleHouse('electric')), extraEuros: 11000 },
  { label: 'Envelope + pumps', input: efficient(), extraEuros: 16300 },
  { label: 'Add PV', input: pv(efficient()), extraEuros: 24000 },
  { label: 'PV + casements', input: casements(pv(efficient())), extraEuros: 25400 }
]

const rows = []
for await (const result of studyDesigns(original, choices.slice(1), climate)) {
  const { label } = result
  if (result.kind === 'invalid') {
    rows.push({ label, status: 'invalid', issues: result.issues.map(issue => issue.path).join(', ') })
    continue
  }
  const { report, limits } = result
  const read = key => (report[key]?.status === 'computed' ? report[key].value.toFixed(2) : report[key]?.status)
  const delta = result.kind === 'variant' ? result.change.changes.finalEnergy?.delta : undefined
  const allowance = report.cep?.status === 'computed' ? report.cep.detail.coolingForfait : undefined
  rows.push({
    label,
    extraEuros: choices.find(item => item.label === label).extraEuros,
    bbio: read('bbio'),
    dh: read('dh'),
    cep: read('cep'),
    cepNr: read('cepNr'),
    importsKWh: read('finalEnergy'),
    deltaKWh: delta?.toFixed(2),
    coolingKWhPerM2: allowance?.finalKwhPerM2?.toFixed(2),
    status: limits.status,
    above: limits.above.join(', '),
    missing: limits.missing.join(', ')
  })
}

console.log('Synthetic weather, products and quotes. Only the four thermal maxima are compared.')
console.table(rows)
const within = rows.filter(row => row.status === 'within').sort((a, b) => a.extraEuros - b.extraEuros)
if (within.length)
  console.log('Lowest extra cost among the listed designs within all four thermal maxima:', within[0].label)
else console.log('No design has four available results within their respective maxima.')
