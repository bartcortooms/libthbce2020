// "Ce qui change" of an office and a school: a rule that moves a figure is named there, and a rule of homes is not.
// Each rule is calculated by itself, on an invented building that has something for nearly every one.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, officialDifferences, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { isForOffices } from '../dist/method/simulation/official-differences.js'
import { rulesFor, saidOf } from '../examples/studio/rule-words.ts'
import { ruledOf } from '../examples/studio/rules-switch.ts'
import { part } from './part-of-offices.js'

const hours = [[8, 18]]
const carParks = { projectReferenceAreaM2: 480, parks: [{ id: 'cars', position: 'INTERIOR', use: 'DWELLINGS', places: 12, levels: 1, ventilation: 'NONE',
  lighting: { installedPowerW: 300, presenceDetection: { weekdays: hours, weekend: hours }, whenClosed: 'ON' } }] }
const photovoltaic = { kind: 'BUILDING_PHOTOVOLTAIC', attribution: 'BUILDING_SUPPORTED', gridConnection: 'GRID_CONNECTED', buildingPermit: 'IN_BUILDING_PERMIT',
  fields: [{ fieldId: 'roof', moduleKind: 'PHOTOVOLTAIC_MODULES', technology: 'MONOCRYSTALLINE_SILICON', moduleCount: 40, peakPower: { status: 'CERTIFIED', valueW: 400 }, temperatureCoefficient: { status: 'CERTIFIED', perKelvin: 0.004 },
    noct: { status: 'CERTIFIED', valueC: 45 }, moduleSunlitAreaM2: 1.9, rearConfinement: 'FREE_BACK', tiltDeg: 30, azimuthDeg: 0, farMasks: { kind: 'NO_FAR_MASK', source: 'invented' },
    inverter: { inverterId: 'one', acNominalPower: { kind: 'SOURCE_DEFAULT' }, efficiency: { kind: 'NO_INFORMATION' } } }] }

function building(usage) {
  const declared = part(usage), [zone] = declared.building.zones, [group] = zone.groups, { walls, roofs, windows, linearThermalBridges } = declared.building.envelope
  for (const { opaqueSolar } of walls) if (opaqueSolar) Object.assign(opaqueSolar, { sfC: 0.03, sfE: 0.05, azimuthalMasks: [{ kind: 'permanent', horizon: Array(36).fill(25) }] })
  for (const roof of roofs) Object.assign(roof, { inclination: 30, orientation: 'S' })
  for (const bridge of linearThermalBridges) bridge.radiation = { mode: 'SIMPLIFIED', sfC: 0.02, sfE: 0.03 }
  Object.assign(windows[0], { pmType: 'volet', gpmControl: 'auto', gpmClockType: 1, pmDetecPres: false, gpmAutoController: { eclimAutoLux: 15000, tophLimHighC: 26, tophLimLowC: 25, temperaturesAssumed: true } })
  for (const key of ['pmMotorized', 'pmStoreIsExterior']) delete windows[0][key]
  group.windowsToUnheatedSpaces = [{ id: 'to-garage', area: 20, orientation: 'N', inclination: 90, aouvMaxFraction: 0.5, noiseZone: 'BR1' }]
  if (usage === 3) group.roomLighting.edition = 'FROM_MAY_2026'
  Object.assign(declared.officeEquipment, { carParks, photovoltaic })
  return declared
}
const profileIn = { bbio: own => own.bbio, dh: own => own.officeEquipment, cep: own => own.officeEquipment }
const keyOf = { bbio: 'comparisonProfile', dh: 'comfortProfile', cep: 'energyProfile' }

describe.each([3, 4])('the rules that the page names for a building of use %i', usage => {
  const declared = building(usage), climate = teachingClimate(siteOf(declared)), ruled = ruledOf(declared)
  it.each([['bbio', 7], ['dh', 6], ['cep', 5]])('are those that move its %s', async (figure, atLeast) => {
    const valueOf = async profile => {
      const own = globalThis.structuredClone(declared)
      if (profile) profileIn[figure](own)[keyOf[figure]] = profile
      const { office, ...report } = await simulate(compileBioclimatic(own, climate), { indicators: [figure] })
      return (figure === 'cep' ? office.cep : report[figure]).value
    }
    const sentences = rulesFor(figure, ruled), published = await valueOf(), named = [], unnamed = []
    expect(published).toBeGreaterThan(0)
    for (const [id, { closest, words }] of Object.entries(officialDifferences)) {
      if (!closest.includes(figure)) continue
      const said = saidOf[figure][id], own = 'saidWith' in said ? saidOf[figure][said.saidWith](ruled) : said(ruled)
      if (figure !== 'bbio' && !isForOffices(id, figure)) continue
      const isNamed = own.length > 0 && own.every(line => sentences.includes(line))
      ;(isNamed ? named : unnamed).push([id, words[figure]])
    }
    const moves = async ([, word]) => await valueOf('hypotheses:' + word) !== published
    for (const rule of unnamed) expect(await moves(rule), rule[0]).toBe(false)
    // A rule that is named needs no calculation of its own: enough of them show that the building has something for the rules.
    const moving = []
    for (const rule of named) if (moving.length < atLeast && await moves(rule)) moving.push(rule[0])
    expect(moving.length).toBe(atLeast)
    // Rules of homes alone. The start of cooling is also one of offices, and not of a school (AMB-590).
    expect(sentences.filter(line => /logement|\bhome/.test(line))).toEqual([])
    expect(sentences.some(line => /\b50 °C·h/.test(line))).toBe(usage === 3 && figure !== 'dh')
  }, 120000)
})
