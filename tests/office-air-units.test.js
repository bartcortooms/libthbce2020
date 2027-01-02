// AMB-494: reversible machines with indoor units in offices, beside electric heaters that may serve other groups. Everything is invented, and the sums are made by hand from the text.
import { describe, expect, it } from 'vitest'
import { loadFast } from '../fast/index.js'
import { compileBioclimatic, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { resolveEmittersOfParts } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { emittersOfUnits, prepareReversibleAirMachine } from '../dist/method/simulation/office-air-units.js'
import { equipment, office } from './office-of-the-specification.js'
import { part } from './part-of-offices.js'

const control = { status: 'CERTIFIED', variationK: 0.4 }, cold = { status: 'SOURCE_DEFAULT', shutoff: 'NO_TOTAL_SHUTOFF' }, compressor = { kind: 'VARIABLE', emitterTypology: 3, continuous: { status: 'SOURCE_DEFAULT' } }
const machine = { identicalMachines: 1, idleRatio: { status: 'CERTIFIED', ratio: 0.006 },
  heating: { compressor, limits: { selector: 'NONE' }, performance: { kind: 'DECLARED_COP', declaredCopPivot: 4, absorbedPowerPivotW: 5000, nominalHeatingPowerAt7W: 20000 } },
  cooling: { compressor, limits: { selector: 'NONE' }, nominalCoolingPowerW: 20000, performance: { kind: 'DECLARED_EER', declaredEerPivot: 4, absorbedPowerPivotW: 5000 } } }
const fans = { control: 'STOPS_WITHOUT_NEED', highSpeedW: 200, middleSpeedW: 100, lowSpeedW: 20 }, air = { highSpeedM3PerHour: 4000, middleSpeedM3PerHour: 3000, lowSpeedM3PerHour: 2000 }
const units = (share, more = {}) => ({ ceilingBand: 'BELOW_4', heating: { servedAreaRatio: share, spatialClass: 'C', temporalControl: control }, cooling: { servedAreaRatio: share, temporalControl: cold }, fans, ...more })
const heater = { servedAreaRatio: 0.1, nominalPowerW: 1000, convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: 'TOTAL_SHUTOFF' }
const heating = { kind: 'REVERSIBLE_AIR_TO_AIR', restart: 'FIXED_CLOCK', machine, cooling: { restart: 'FIXED_CLOCK' }, units: [units(0.5), units(0.3)], heaters: [heater] }
const rule = 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE'
const prepare = (changes = {}, among, standby) => prepareReversibleAirMachine({ ...heating, ...changes }, { id: 'offices', area: 200 }, among, standby && { standby })
const winter = { endHour: 1, askedWh: 3600, airUnitWh: 0, airUnitColdWh: 0, authorized: true, restarting: false, arriving: false, airDensity: 1.2, outdoorC: 5, indoorC: 20, hotWaterTime: 0, cooling: { askedWh: 0, authorized: false } }
const summer = { ...winter, askedWh: 0, authorized: false, outdoorC: 30, indoorC: 26, cooling: { askedWh: 4500, authorized: true } }

describe('one hour', () => {
  // At rest 5000 W in heating with 0.6 %, or 5000 W in cooling with 1 % by default or an entered 3 % (AMB-318, AMB-560).
  it.each([['by the text', undefined, undefined, 30], ['with the rule', undefined, rule, 50], ['with an entered share', { status: 'CERTIFIED', ratio: 0.03 }, rule, 150], ['with one share for all modes', { status: 'THAT_OF_THE_MACHINE' }, rule, 30]])(
    'has a power at rest in cooling, %s', (_, idleRatio, standby, watts) => {
      const own = { ...machine, cooling: { ...machine.cooling, ...(idleRatio && { idleRatio }) } }, plant = prepare({ machine: own }, undefined, standby), nothing = { ...summer, cooling: { ...summer.cooling, askedWh: 0 } }
      expect(plant.advance(nothing).cooling.consumedWh).toBeCloseTo(watts, 9)
      expect(plant.advance({ ...winter, endHour: 2, askedWh: 0 }).consumedWh).toBeCloseTo(30, 9)
    })
  it('shares the heat by the parts of the floor, which need not add up to 1', () => {
    // 0.8 of 0.9 for the units, 0.1 of 0.9 for the heaters, which use as much as they give.
    expect(resolveEmittersOfParts(emittersOfUnits(heating)).ofRequest.map(share => share.toFixed(9))).toEqual([5 / 9, 3 / 9, 1 / 9].map(share => share.toFixed(9)))
    const beside = prepare().advance(winter), without = prepare({ heaters: undefined }).advance({ ...winter, askedWh: 3200 })
    expect(beside.suppliedWh).toBeCloseTo(3600, 6)
    expect(beside.consumedWh - without.consumedWh).toBeCloseTo(400, 6)
    expect(without.consumedWh).toBeLessThan(3200 / 2)
    // Both sets run at low speed: 3600 Wh on 200 m² are below 20 Wh/m² (Eq. 812).
    expect(beside.fansWh).toBe(40)
    expect(prepare().advance({ ...winter, askedWh: 4100 }).fansWh).toBe(200)
    expect(prepare().advance({ ...winter, restarting: true }).fansWh).toBe(400)
    expect(prepare().advance({ ...winter, askedWh: 0 }).fansWh).toBe(0)
  })
  it('dries the rooms of each set with its own coil', () => {
    const coils = [], dry = rooms => { coils.push(...rooms); return rooms.map(() => 100) }
    const hour = prepare({ units: [units(0.5, { fans: { ...fans, ...air } }), units(0.3)] }).advance({ ...summer, dry })
    expect(hour.cooling.freshWh).toBeCloseTo(4700, 9)
    expect(hour.cooling.suppliedWh).toBeCloseTo(4700, 6)
    expect(coils.map(({ share }) => share)).toEqual([expect.closeTo(0.625, 12), expect.closeTo(0.375, 12)])
    // At middle speed, 80 % of 1 kg/s touches the first coil (Eq. 819). The second is at 9 °C and cools what its need asks (Eq. 822): 1687.5 Wh over 17 K.
    expect(coils[0].coil.cooledAirKgPerS).toBeCloseTo(0.8, 12)
    expect(coils[1].coil.cooledAirKgPerS).toBeCloseTo(1687.5 / (1006 * 17), 3)
    const plain = prepare({ units: [units(0.8, { fans: undefined })] }).advance({ ...summer, dry: () => { throw new Error('nothing dries') } })
    expect([plain.cooling.freshWh, plain.fansWh]).toEqual([4500, 0])
  })
  it('makes cold before heat, while the electric heaters go on', () => {
    const plant = prepare(), both = plant.advance({ ...summer, authorized: true, askedWh: 900 })
    expect([both.cooling.suppliedWh, both.suppliedWh]).toEqual([expect.closeTo(4500, 6), expect.closeTo(100, 6)])
    expect(plant.advance({ ...winter, endHour: 2, askedWh: 0 }).suppliedWh).toBeCloseTo(800, 6)
  })
  it('takes its part of heaters that other groups use too', () => {
    const plant = prepare({ heaters: [{ ...heater, sharedAs: 'heaters' }] }, { zoneAreaM2: 300, onTanksM2: 200, onHeatersM2: 100 + 200 / 9 })
    expect([plant.sharedAs, plant.sharedPart]).toEqual(['heaters', expect.closeTo(1 / 9, 12)])
    // The groups ask 400 and 1100 Wh of 1000 W, so this one gets 400/1500 of it.
    const own = prepare({ heaters: undefined }).advance({ ...winter, askedWh: 3200 }), hour = plant.advance({ ...winter, all: { askedWh: 1500, on: true } })
    expect(hour.consumedWh - own.consumedWh).toBeCloseTo(1000 * 400 / 1500, 6)
    // The 500 Wh that are left go by the floor that the heaters serve when nobody asks (Eqs. 890 and 990).
    const after = plant.advance({ ...winter, endHour: 2, askedWh: 0, all: { askedWh: 0, on: true } })
    expect(after.suppliedWh).toBeCloseTo(500 * (200 / 9) / (100 + 200 / 9), 6)
    expect(() => plant.advance({ ...winter, endHour: 3 })).toThrow(/sharedAs/)
  })
  it.each([[{ units: [] }, /at least one set/], [{ heaters: [heater, heater].map(one => ({ ...one, sharedAs: 'a' })) }, /only one/], [{ units: [units(0.5, { fans: { ...fans, highSpeedM3PerHour: 100 } })] }, /all three/],
    [{ units: [units(0.5), units(0.4, { cooling: { servedAreaRatio: 0.4, temporalControl: { ...cold, shutoff: 'TOTAL_SHUTOFF' } } })] }, /another control/]])('refuses what it cannot calculate: %j', (changes, message) => {
    expect(() => prepare(changes)).toThrow(message)
  })
})

describe('a year', () => {
  const weather = teachingClimate(siteOf(office)), all = ['dh', 'finalEnergy', 'cep', 'cepNr'], study = declaration => compileBioclimatic(declaration, weather)
  const cooled = declaration => { declaration.building.zones[0].isCooled = true; delete declaration.officeEquipment.heatingEmitter; return declaration }
  const mixed = (id, factor, more) => cooled(part(7, { id, factor, sharedAs: 'unit', change: { equipment: { heating: { ...heating, ...more } } } }))
  it('is the same for one set of units as for two alike, and in the fast calculation', async () => {
    const fast = await loadFast(), half = { ...fans, highSpeedW: 100, middleSpeedW: 50, lowSpeedW: 10 }, sets = [[units(0.9)], [units(0.45, { fans: half }), units(0.45, { fans: half })]]
    const [one, two] = await Promise.all(sets.map(async own => {
      const alone = mixed('a', 1, { units: own })
      delete alone.officeEquipment.ventilation.unit.sharedAs
      delete alone.officeEquipment.start
      const compiled = study(alone), report = await simulate(compiled, { indicators: all })
      expect(fast.cep(compiled).cep).toBeCloseTo(report.office.cep.value, 6)
      expect(fast.dh(compiled).dh).toBeCloseTo(report.dh.value, 6)
      return report
    }))
    expect(one.office.finalEnergy.detail.uses.cooling).toBeGreaterThan(0)
    expect(two.office.cep.value).toBeCloseTo(one.office.cep.value, 8)
    expect(two.dh.value).toBeCloseTo(one.dh.value, 8)
  }, 90000)
  it('runs beside a group without cooling, with electric heaters for both, and in the fast calculation', async () => {
    const uncooled = more => part(7, { id: 'b', factor: 0.5, sharedAs: 'unit', change: { equipment: { heating: { ...equipment.heating, ...more } } } }), power = 1e6, fast = await loadFast()
    const pair = async name => {
      const two = [mixed('a', 0.5, { heaters: [{ ...heater, nominalPowerW: power, ...name }] }), uncooled({ nominalPowerW: power, ...name })]
      for (const { officeEquipment } of two) delete officeEquipment.start
      const studies = two.map(study), report = await simulateGroups(studies, { indicators: all })
      expect(fast.cepGroups(studies).cep).toBeCloseTo(report.cep.value, 6)
      return report
    }
    const [joined, apart] = await Promise.all([pair({ sharedAs: 'heaters' }), pair({})]), [a, b] = joined.groups.map(({ office: found }) => found)
    // Heaters that are always strong enough give each group what it asks, shared or not.
    expect(joined.cep.value).toBeCloseTo(apart.cep.value, 8)
    expect([a.finalEnergy.detail.uses.cooling > 0, b.finalEnergy.detail.uses.cooling]).toEqual([true, 0])
    // Only the group without cooling can have the lump sum of Eq. 2493.
    expect(joined.groups.every(({ dh }) => dh.value > 350)).toBe(true)
    expect(a.cep.detail.coolingLumpSum.finalKWhPerM2).toBe(0)
    expect(b.cep.detail.coolingLumpSum.finalKWhPerM2).toBeGreaterThan(0)
  }, 90000)
})
