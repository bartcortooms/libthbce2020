// Heaters, tanks, lifts and panels that serve several groups of one zone of offices or higher education (AMB-492 and AMB-493). Everything is invented.
import { describe, expect, it } from 'vitest'
import { compileBioclimatic, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { prepareOfficeHeating } from '../dist/method/simulation/office-heating.js'
import { prepareOfficeHotWater } from '../dist/method/simulation/office-hot-water.js'
import { celsius, celsiusToKelvin } from '../dist/method/utils/units.js'
import { equipment, office } from './office-of-the-specification.js'
import { part } from './part-of-offices.js'

const weather = teachingClimate(siteOf(office)), all = ['dh', 'finalEnergy', 'cep', 'cepNr'], uses = ['heating', 'cooling', 'hotWater', 'lighting', 'ventilation', 'pumps', 'lifts']
const study = declaration => compileBioclimatic(declaration, weather), together = (declarations, options) => simulateGroups(declarations.map(study), options)
const lifts = [{ id: 'a', kind: 'GEARLESS', loadKg: 630, speedMPerS: 1, travelM: 6, floors: 2, balance: 0.5, standby: 'DEFAULT' }]
const photovoltaic = { kind: 'BUILDING_PHOTOVOLTAIC', attribution: 'BUILDING_SUPPORTED', gridConnection: 'GRID_CONNECTED', buildingPermit: 'IN_BUILDING_PERMIT',
    fields: [{ fieldId: 'roof', moduleKind: 'PHOTOVOLTAIC_MODULES', technology: 'MONOCRYSTALLINE_SILICON', moduleCount: 40, peakPower: { status: 'CERTIFIED', valueW: 400 }, temperatureCoefficient: { status: 'CERTIFIED', perKelvin: 0.004 },
      noct: { status: 'CERTIFIED', valueC: 45 }, moduleSunlitAreaM2: 1.9, rearConfinement: 'FREE_BACK', tiltDeg: 10, azimuthDeg: 0, farMasks: { kind: 'NO_FAR_MASK', source: 'invented' },
      inverter: { inverterId: 'one', acNominalPower: { kind: 'SOURCE_DEFAULT' }, efficiency: { kind: 'NO_INFORMATION' } } }] }
const { hotWater: tank } = equipment
/** The tank and the heaters of the whole, with the pipes of this part. */
const ofWhole = factor => ({ lifts, photovoltaic, heating: { ...equipment.heating, sharedAs: 'heaters' },
  hotWater: { ...tank, sharedAs: 'tank', pipes: { ...tank.pipes, lengthM: 20 * factor, outside: { lengthM: 5 * factor, bufferFactor: 1 } } } })
const alone = { ...ofWhole(1), heating: equipment.heating, hotWater: { ...ofWhole(1).hotWater, sharedAs: undefined } }
delete alone.hotWater.sharedAs
const halves = (usage, equipmentOf = ofWhole) => [['a', 0.3], ['b', 0.7]].map(([id, factor]) => part(usage, { id, factor, sharedAs: 'unit', change: { equipment: equipmentOf(factor) } }))

describe.each([3, 7])('two alike parts of 30 and 70 %% of use %i on common equipment', usage => {
  it('have the DH, the energy and the Cep of the whole', async () => {
    // By hand: the parts are always as warm as each other, so each asks for its share of everything and carries that share.
    const [whole, report] = await Promise.all([simulate(study(part(usage, { change: { equipment: alone } })), { indicators: all }), together(halves(usage), { indicators: all })])
    report.groups.forEach(({ office: found, dh }, i) => {
      for (const use of uses) expect(found.finalEnergy.detail.uses[use], use).toBeCloseTo([0.3, 0.7][i] * whole.office.finalEnergy.detail.uses[use], 3)
      expect(dh.value).toBeCloseTo(whole.dh.value, 3)
      expect(found.finalEnergy.detail.photovoltaic.exportedKWh).toBeCloseTo([0.3, 0.7][i] * whole.office.finalEnergy.detail.photovoltaic.exportedKWh, 3)
    })
    expect(report.cep.value).toBeCloseTo(whole.office.cep.value, 5)
  }, 120000)
})

it('has the DH and the Cep of the calculation in Rust, for unlike groups on one unit, one set of heaters and one tank', async () => {
  // That was written from the specification alone (docs/fast.md). Alike parts would not show a wrong division between the groups.
  const unlike = halves(7), [, { officeEquipment: second }] = unlike, { supply, extract } = second.ventilation.unit, fast = await loadFast()
  for (const { terminals } of [supply, extract]) for (const terminal of terminals) terminal.flowInUse *= 0.5
  Object.assign(second, { heating: { ...second.heating, restart: 'FIXED_CLOCK' }, hotWater: { ...second.hotWater, needAreaM2: 20 } })
  for (const { officeEquipment } of unlike) delete officeEquipment.start
  const studies = unlike.map(study), report = await simulateGroups(studies, { indicators: ['dh', 'cep'] }), [one, other] = report.groups.map(({ dh }) => dh.value)
  expect(Math.abs(one - other)).toBeGreaterThan(1)
  fast.dhGroups(studies).groups.forEach(({ dh }, i) => expect(dh).toBeCloseTo([one, other][i], 6))
  expect(fast.cepGroups(studies).cep).toBeCloseTo(report.cep.value, 7)
  const two = unlike.map(declaration => study({ ...declaration, officeEquipment: { ...declaration.officeEquipment, hotWater: { ...declaration.officeEquipment.hotWater, count: 2 } } }))
  expect(fast.cepGroups(two)).toMatchObject({ refused: 'EQUIPMENT', reason: expect.stringContaining('several tanks') })
}, 90000)

it('assumes one tank for a zone without hot water, whatever its number of groups (§9.24.3)', async () => {
  const none = { hotWater: { kind: 'NONE_IN_THE_PROJECT' } }
  const [whole, report] = await Promise.all([simulate(study(part(7, { change: { equipment: none } })), { indicators: ['finalEnergy'] }), together(halves(7, () => none), { indicators: ['finalEnergy'] })])
  report.groups.forEach(({ office: { finalEnergy } }, i) => expect(finalEnergy.detail.uses.hotWater).toBeCloseTo([0.3, 0.7][i] * whole.office.finalEnergy.detail.uses.hotWater, 3))
}, 90000)

describe('one hour of common equipment', () => {
  const among = { zoneAreaM2: 400, onTanksM2: 400, onHeatersM2: 400 }, warm = celsiusToKelvin(celsius(20)), climate = { coldWaterTemperature: 10, temperature: 5 }
  const waterOf = (areaM2, needAreaM2, pipes = {}) => prepareOfficeHotWater({ ...tank, sharedAs: 'tank', volumeL: 200, loss: { status: 'CERTIFIED', wattsPerKelvin: 2 }, needAreaM2, pipes: { ...tank.pipes, lengthM: 0, ...pipes } }, { id: 'g', area: areaM2 }, 'TH_C', undefined, 3, among)
  const seasons = { heating: false, cooling: false }

  it('shares what a tank uses by what each group draws, and what it loses by floor area', () => {
    // By hand: 100 and 300 m² of need in groups of 300 and 100 m² of floor.
    const groups = [waterOf(300, 100), waterOf(100, 300)], start = groups.map(group => group.start(climate))
    // The tank starts at 50 °C in air of 23 °C: 2 W/K × 27 K × 0.3 for each of convection and radiation (Eq. 1961).
    expect(start.map(({ recovered }) => recovered.convective)).toEqual([expect.closeTo(0.75 * 16.2, 9), expect.closeTo(0.25 * 16.2, 9)])
    let states = start
    const hours = Array.from({ length: 24 }, (_, i) => {
      const asks = groups.map((group, k) => group.shared.ask(i + 1, climate, warm, states[k]).askedWh), askedWh = asks[0] + asks[1]
      const found = groups.map((group, k) => group.advance(i + 1, climate, warm, states[k], seasons, { askedWh, on: true }))
      states = found.map(({ next }) => next)
      // Both follow the same tank.
      expect(states[0].tank.tank.temperatures).toEqual(states[1].tank.tank.temperatures)
      expect(found[0].tankLossWh / found[1].tankLossWh).toBeCloseTo(3, 9)
      return { asks, used: found.map(({ electricityWh }) => electricityWh) }
    }).filter(({ used }) => used[0] > 0)
    const drawn = hours.filter(({ asks }) => asks[0] > 0), still = hours.filter(({ asks }) => asks[0] === 0)
    expect([drawn.length > 0, still.length > 0]).toEqual([true, true])
    for (const { asks: [a, b], used } of drawn) expect([b / a, used[1] / used[0]]).toEqual([expect.closeTo(3, 9), expect.closeTo(3, 9)])
    // Without a draw the tank still needs heat for its losses, which then goes by floor area (Eq. 992).
    for (const { used } of still) expect(used[0] / used[1]).toBeCloseTo(3, 9)
  })

  it('loses more in pipes outdoors, and warms no room with it (Eq. 1733)', () => {
    const hour = 11, ofPipes = pipes => {
      const water = waterOf(100, 100, pipes), state = water.start(climate), before = { ...state, tank: { ...state.tank, endHour: hour - 1, tank: { ...state.tank.tank, endHour: hour - 1 } } }
      return water.advance(hour, climate, warm, before, seasons, water.shared.ask(hour, climate, warm, before))
    }
    const plain = ofPipes({}), outside = ofPipes({ outside: { lengthM: 10, bufferFactor: 0.5 } }), { internalDiameterM, temperatureC } = tank.pipes
    // By hand: two cold plugs of the water in 10 m, from its temperature to the mean of 5 °C outdoors and 20 °C in the rooms.
    expect(outside.pipeLossWh - plain.pipeLossWh).toBeCloseTo(1.163 * 10 * Math.PI * internalDiameterM ** 2 / 4 * 1000 * (temperatureC - 12.5) * 2, 9)
    expect(outside.next.recovered).toEqual(plain.next.recovered)
  })

  it('shares the heat of heaters that are too small by what each group asks', () => {
    const groups = [300, 100].map(area => prepareOfficeHeating({ kind: 'ELECTRIC', sharedAs: 'heaters', nominalPowerW: 1000, restart: 'OPTIMIZER' }, equipment.heatingEmitter, { id: 'g', area }, office.building.location, among))
    const step = (endHour, asked) => groups.map((group, i) => group.advance({ endHour, askedWh: asked[i], authorized: asked[i] > 0, all: { askedWh: asked[0] + asked[1], on: true } }).consumedWh)
    // By hand: 1500 Wh asked and 1000 Wh given. The 500 Wh that are left come in the next hour, by floor area if nobody asks (Eq. 996).
    expect(step(1, [500, 1000])).toEqual([expect.closeTo(1000 / 3, 9), expect.closeTo(2000 / 3, 9)])
    expect(step(2, [0, 0])).toEqual([expect.closeTo(375, 9), expect.closeTo(125, 9)])
  })
})

it('refuses equipment that the groups do not describe alike, or that no other group shares', async () => {
  const refused = (change, message) => expect(together(halves(7).map((one, i) => i ? { ...one, officeEquipment: { ...one.officeEquipment, ...change } } : one), { indicators: ['cep'] })).rejects.toThrow(message), without = async (key, message) => {
    const pair = halves(7)
    delete pair[1].officeEquipment[key]
    await expect(together(pair, { indicators: ['cep'] })).rejects.toThrow(message)
  }
  const { hotWater } = ofWhole(0.7)
  await refused({ hotWater: { ...hotWater, volumeL: 99 } }, /describe the same tanks/)
  await refused({ hotWater: { ...hotWater, sharedAs: 'other' } }, /No other group/)
  await refused({ heating: { ...equipment.heating, sharedAs: 'heaters', nominalPowerW: 1 } }, /give the same power/)
  await refused({ hotWater: { kind: 'NONE_IN_THE_PROJECT' } }, /whole building/)
  await without('lifts', /the same lifts/)
  await without('photovoltaic', /the same panels/)
  const sole = await Promise.all(['hotWater', 'heating'].map(async key => (await simulate(study(part(7, { change: { equipment: { [key]: ofWhole(1)[key] } } })), { indicators: ['finalEnergy'] })).office.finalEnergy))
  expect(sole.map(({ reasons }) => reasons[0].inputPaths)).toEqual([['officeEquipment.hotWater.sharedAs'], ['officeEquipment.heating.sharedAs']])
}, 90000)
