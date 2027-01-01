// AMB-270 to AMB-273: coils that follow the need, indoor units on several machines, machines of several groups, and heaters of two sorts. All files are invented.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeGroups, simulate, simulateGroups, siteOf, teachingClimate } from 'libthbce2020'
import { cooledWith } from '../dist/common-plant.js'
import { assessAirToAirCoolingDeclaration } from '../dist/method/core/generation/air-to-air-cooling.js'
import { calculateAirToAirGroupHour, prepareAirToAirGroup } from '../dist/method/core/generation/air-to-air-group.js'
import { askedOfAirGenerations, calculateAirGenerationsHour, prepareAirGenerations, startOfAirGenerations } from '../dist/method/core/generation/air-to-air-generations.js'
import { calculateDryingOfRooms, modulatedCoil } from '../dist/method/core/thermal-model/air-drying.js'
import { resolveAirUnitWithHeaters } from '../dist/method/core/thermal-model/air-unit-with-heaters.js'
import { thcEffectiveSeasonType } from '../dist/method/simulation/residential-thc-hour.js'
import { coilsOfHour, dryingOfGenerations } from '../dist/method/simulation/thc-indoor-fans.js'
import { expectSameInFast } from './fast-beside-library.js'
import { branchOf, codes, component, cooled, heatersOf, leaves, replaced, run, together } from './rsee-homes.js'

const casesOf = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8')).cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings)
const near = (found, wanted, name, precision = 1e-9) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))

describe('coils that follow the need, against the cases of the specification', () => {
  const coils = casesOf('cooling-coils-of-the-emitters').filter(({ given: g }) => g.batterie.length === 1 && g.batterie[0] === 'modulated' && g.id_type[0] === 'fictitious' && g.Q_m_recirc[0] > 0)
  // Without a need no air counts as cooled. The specification gives a flow there too, but then nothing dries (Eq. 835).
  it.each(coils.map(item => [item.id, item]))('coil: %s', (_, { given: g, expect: wanted }) => {
    const coil = modulatedCoil(-g.Q_sys_fr_em[0], g.theta_i_mean, g.Q_m_recirc[0])
    if (wanted.theta_batt) expect(coil.temperatureC).toBeCloseTo(wanted.theta_batt[0], 9)
    if (wanted.omega_sat) expect(coil.saturatedHumidity).toBeCloseTo(wanted.omega_sat[0], 11)
    if (wanted.Q_m_recirc_eff && g.Q_sys_fr_em[0] < 0) expect(coil.cooledAirKgPerS).toBeCloseTo(wanted.Q_m_recirc_eff[0], 12)
  })

  const waters = casesOf('water-balance-with-drying').filter(({ given: g }) => g.Rat_eff_fr.length > 1 && g.sum_omega_Qma >= 0 && Math.abs(g.Rat_eff_fr.reduce((sum, share) => sum + share, 0) - 1) < 1e-9)
  it('has cases', () => expect([coils.length > 8, waters.length > 15]).toEqual([true, true]))
  it.each(waters.map(item => [item.id, item]))('water of rooms with coils of their own: %s', (_, { given: g, expect: wanted }) => {
    const rooms = g.Rat_eff_fr.flatMap((share, i) => share > 0 ? [{ share, coil: { cooledAirKgPerS: g.id_bfr === 1 ? g.Q_m_recirc_eff[i] : 0, saturatedHumidity: g.omega_sat[i] } }] : [])
    const { endpoint, dryingEnergy, driedWaterKg, ...water } = calculateDryingOfRooms({ groupId: 'group', endHour: 1, previous: { groupId: 'group', endHour: 0, humidity: g.omega_i_fin }, volume: g.V,
      previousAirDensity: g.rho_int, inlets: g.sum_Qma > 0 ? [{ id: 'all', massFlowKgPerS: g.sum_Qma, humidityKgPerKg: g.sum_omega_Qma / g.sum_Qma }] : [], internalProductionKgPerS: (g.w_int_occ + g.w_int) / 3600,
      dehumidification: 'NONE' }, rooms)
    if (wanted.omega_i_end !== undefined) expect(endpoint.humidity).toBeCloseTo(wanted.omega_i_end, 10)
    if (wanted.Q_sys_lat_em) expect(dryingEnergy).toBeCloseTo(-wanted.Q_sys_lat_em.reduce((sum, value) => sum + value, 0), 5)
    expect(water.incomingWaterKg + water.internalWaterKg - water.outgoingWaterKg - driedWaterKg).toBeCloseTo(water.storedWaterChangeKg, 9)
  })

  it('take the air of the fan at the speed of the hour', () => {
    const fans = { control: 'STOPS_WITHOUT_NEED', highSpeedW: 3, middleSpeedW: 2, lowSpeedW: 1, modulatedCoils: [{ share: 0.75, highSpeedM3PerHour: 900, middleSpeedM3PerHour: 600, lowSpeedM3PerHour: 300 }, { share: 0.25, highSpeedM3PerHour: 300, middleSpeedM3PerHour: 200, lowSpeedM3PerHour: 100 }] }
    const needs = { areaM2: 100, heatingAuthorized: false, coolingAuthorized: true, restarting: false, heat: 0, cold: 1000 }
    // 1.2 kg/m³ × 300 m³/h × 0.8 / 3600 s = 0.08 kg/s in the first at low speed, and a third of that in the second.
    expect(coilsOfHour(fans, needs, 26, 1.2).map(({ share, coil }) => [share, coil.cooledAirKgPerS])).toEqual([[0.75, expect.closeTo(0.08, 12)], [0.25, expect.closeTo(0.08 / 3, 12)]])
    expect(coilsOfHour(fans, { ...needs, restarting: true }, 26, 1.2)[0].coil.cooledAirKgPerS).toBeCloseTo(0.24, 12)
    expect(coilsOfHour(fans, { ...needs, cold: 0 }, 26, 1.2)[0].coil.cooledAirKgPerS).toBe(0)
  })
})

/** A machine with COP 4 and EER 3 at its rating points. */
const machine = (generatorId, heatingW, coolingW) => ({ generatorId, identicalMachines: 1, idleRatio: { status: 'CERTIFIED', ratio: 0.01 },
  heating: { performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [7], indoorAirTemperaturesC: [20], cop: [[4]], absorbedPowerW: [[heatingW / 4]], performanceStatus: [['CERTIFIED']], nominalHeatingPowerAt7W: heatingW }, compressor: { kind: 'ON_OFF', emitterTypology: 4 }, limits: { selector: 'NONE' } },
  cooling: { performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [35], indoorAirTemperaturesC: [27], eer: [[3]], absorbedPowerW: [[coolingW / 3]], performanceStatus: [['CERTIFIED']] }, nominalCoolingPowerW: coolingW, compressor: { kind: 'ON_OFF', emitterTypology: 4 }, limits: { selector: 'NONE' } } })
const generator = (first, more = {}) => ({ kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', generationId: 'one', groupId: 'group', service: 'HEATING_AND_COOLING', category: 'REVERSIBLE',
  technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', ...first, ...more })
const both = value => ({ heating: value, cooling: value })
const energies = ['suppliedEnergy', 'remainingEnergy', 'consumedEnergy', 'compressorEnergy', 'cyclingEnergy', 'auxiliaryEnergy']

describe('several generations behind the units of a group', () => {
  const at = { endHour: 1, outdoorAirC: 7, seasonOf: thcEffectiveSeasonType }, need = { homes: 1, areaM2: 100, airC: 20, fresh: { heating: 3000, cooling: 0 }, authorized: { heating: true, cooling: true } }
  const hour = (product, own, others = [], change = {}) => {
    const all = prepareAirGenerations(product), start = startOfAirGenerations(all, { heating: 0, cooling: 0 })
    return calculateAirGenerationsHour(all, askedOfAirGenerations(all, start, own), others, { ...at, ...change })
  }
  const alone = (product, request) => calculateAirToAirGroupHour(prepareAirToAirGroup(product), { endHour: 1, seasonType: 'MIXED', outdoorAirC: 7, heatingIndoorAirC: 20, coolingIndoorAirC: 20, heatingRequestIncludingCarry: 0, coolingRequestIncludingCarry: 0, ...request })

  it('are not there for one generation of one group', () => expect(prepareAirGenerations(generator(machine('a', 4000, 3000)))).toBeUndefined())

  it.each([{ heating: 3000, cooling: 0 }, { heating: 0, cooling: 900 }, { heating: 0, cooling: 0 }, { heating: 9000, cooling: 0 }])('are one machine when each has the power of its part: %o', fresh => {
    const parts = generator(machine('a', 3000, 1800), { share: both(0.6), otherGenerations: [{ ...machine('b', 2000, 1200), generationId: 'two', share: both(0.4) }] })
    const { hour: found, next } = hour(parts, { ...need, fresh }), whole = alone(generator(machine('a', 5000, 3000)), { heatingRequestIncludingCarry: fresh.heating, coolingRequestIncludingCarry: fresh.cooling })
    for (const use of ['heating', 'cooling']) for (const key of [...energies, 'loadingRatio']) near(found[use][key], whole[use][key], `${use} ${key}`)
    expect([found.activeMode, found.idleBookedMode]).toEqual([whole.activeMode, whole.idleBookedMode])
    near(next.reduce((sum, { heating }) => sum + heating, 0), whole.heating.remainingEnergy, 'carry')
  })

  it('carry over what each of them leaves', () => {
    // The first gives 1 kWh of the 3 that its units need, and the second all of 1 kWh.
    const { next, hour: found } = hour(generator(machine('a', 1000, 1000), { share: both(0.75), otherGenerations: [{ ...machine('b', 6000, 6000), generationId: 'two', share: both(0.25) }] }), { ...need, fresh: { heating: 4000, cooling: 0 } })
    expect(next).toEqual([{ generationId: 'one', heating: expect.closeTo(2000, 6), cooling: 0 }, { generationId: 'two', heating: 0, cooling: 0 }])
    expect(found.heating.suppliedEnergy).toBeCloseTo(2000, 6)
  })

  describe('and one that serves two groups', () => {
    // 2 homes of 100 m² here and 3 of 50 m² there. The machine is declared for one of the five homes.
    const shared = generator(machine('a', 1000, 1000), { homes: 5 }), own = { ...need, homes: 2, areaM2: 200, fresh: { heating: 600, cooling: 0 } }
    const other = (fresh, change = {}) => [{ generationId: 'one', homes: 3, servedM2: both(150), airC: 20, authorized: { heating: true, cooling: true }, fresh, carry: both(0), ...change }]

    it('gives all of them what they ask together, and each its part of what it uses (Eqs. 996 to 1004)', () => {
      const { hour: found } = hour(shared, own, other({ heating: 1800, cooling: 0 })), whole = alone(generator(machine('a', 5000, 5000)), { heatingRequestIncludingCarry: 3000 })
      // 1200 of 3000 Wh for two homes: a fifth of the whole for each.
      for (const key of energies) near(found.heating[key], whole.heating[key] / 5, key)
      expect(found.heating.requestedEnergy).toBe(600)
    })

    it('divides its standby by floor area when nobody asks', () => {
      const { hour: found } = hour(shared, { ...own, fresh: both(0) }, other(both(0))), whole = alone(generator(machine('a', 5000, 5000)), {})
      expect(whole.heating.auxiliaryEnergy).toBeCloseTo(12.5, 9)
      expect(found.heating.auxiliaryEnergy).toBeCloseTo(12.5 * 200 / 350 / 2, 9)
    })

    it('counts of each group only the floor that it heats (Eqs. 990 and 996)', () => {
      // Of our 200 m² electric heaters have a tenth, and its units a machine of their own for 60 % of the rest: 72 m². The others have 150 m².
      const mixed = generator(machine('a', 1000, 1000), { homes: 5, share: both(0.4), otherGenerations: [{ ...machine('b', 1000, 1000), generationId: 'two', share: both(0.6) }] })
      const all = prepareAirGenerations(mixed), asked = askedOfAirGenerations(all, startOfAirGenerations(all, both(0)), { ...own, heatedPart: 0.9, fresh: both(0) })
      const { hour: found } = calculateAirGenerationsHour({ generations: all.generations.slice(0, 1) }, asked.slice(0, 1), other(both(0)), at)
      expect(asked[0].servedM2).toEqual({ heating: expect.closeTo(72, 9), cooling: expect.closeTo(80, 9) })
      expect(found.heating.auxiliaryEnergy).toBeCloseTo(12.5 * 72 / 222 / 2, 9)
    })

    it('gives no heat in an hour in which another group asks for cold (p. 675)', () => {
      const { hour: found, next } = hour(shared, own, other({ heating: 0, cooling: 300 }))
      expect([found.heating.suppliedEnergy, found.cooling.suppliedEnergy, next[0].heating]).toEqual([0, 0, 600])
    })

    it('works in the season of any of them, at the mean temperature of their air (Eqs. 839, 1012 and 1013)', () => {
      const cold = { heating: 0, cooling: 1800 }, off = { heating: true, cooling: false }
      const { hour: found } = hour(shared, { ...own, authorized: off, fresh: { heating: 0, cooling: 600 }, airC: 24 }, other(cold, { airC: 29 }), { outdoorAirC: 30 })
      expect(found.cooling.suppliedEnergy).toBeGreaterThan(0)
      expect(found.cooling.downstreamAirC).toBeCloseTo((1200 * 24 + 1800 * 29) / 3000, 9)
    })

    it('needs all the homes that it names', () => expect(() => hour(shared, own)).toThrow('5 homes'))
  })

  it('get the cold that dries the air at their own coils (Eqs. 828, 836 and 837)', () => {
    // 300 kg of still air with 10 g/kg, of which the first coil dries 180 kg and the second 120 kg. A coil takes water as long as the air has more than its own w:
    // kg of air × (0.010 − w) × (1 − e^(−kg/s × 3600 / kg of air)), and 2500 kJ for each kilogram. So 0.25157 kg at 8 g/kg, and 0.05414 kg at 9 g/kg.
    const { ofRooms } = calculateDryingOfRooms({ groupId: 'group', endHour: 1, previous: { groupId: 'group', endHour: 0, humidity: 0.01 }, volume: 250, previousAirDensity: 1.2, inlets: [], internalProductionKgPerS: 0, dehumidification: 'NONE' },
      [{ share: 0.6, coil: { cooledAirKgPerS: 0.06, saturatedHumidity: 0.008 } }, { share: 0.4, coil: { cooledAirKgPerS: 0.02, saturatedHumidity: 0.009 } }])
    expect(ofRooms).toEqual([expect.closeTo(174.701, 3), expect.closeTo(37.599, 3)])
    const all = prepareAirGenerations(generator(machine('a', 3000, 1800), { share: both(0.6), otherGenerations: [{ ...machine('b', 2000, 1200), generationId: 'two', share: both(0.4) }] }))
    const drying = dryingOfGenerations({ modulatedCoils: [{ generationId: 'one' }, { generationId: 'two' }] }, ofRooms)
    const asked = askedOfAirGenerations(all, startOfAirGenerations(all, both(0)), { ...need, homes: 2, fresh: { heating: 0, cooling: 1000 }, drying })
    // Of 1000 Wh for the temperature 600 and 400, and each its own drying, for two homes.
    expect(asked.map(({ fresh }) => fresh.cooling)).toEqual([expect.closeTo(2 * 774.701, 2), expect.closeTo(2 * 437.599, 2)])
    expect(dryingOfGenerations({ modulatedCoils: [{ share: 1 }] }, [5])).toBeUndefined()
  })

  it('are declared in full, each with a name and a part of its own', () => {
    const paths = change => assessAirToAirCoolingDeclaration(generator(machine('a', 4000, 3000), change)).map(({ inputPath }) => inputPath), two = { ...machine('b', 2000, 1500), generationId: 'two', share: both(0.4) }
    expect(paths({ share: both(0.6), otherGenerations: [two] })).toEqual([])
    expect(paths({ share: both(0.7), otherGenerations: [two] })).toEqual(['.share'])
    expect(paths({ share: both(0.6), otherGenerations: [{ ...two, generationId: 'one' }] })).toEqual(['.otherGenerations[0].generationId'])
    expect(paths({ share: both(0.6), otherGenerations: [{ ...two, generatorId: 'a' }] })).toEqual(['.otherGenerations[0].generatorId'])
    expect(paths({ share: both(0.6), otherGenerations: [{ ...two, cooling: undefined }] })).toEqual(['.otherGenerations[0].cooling'])
    expect(paths({ share: both(0.6), otherGenerations: [{ ...two, homes: 1 }] })).toEqual(['.otherGenerations[0].homes'])
    expect(paths({ share: both(0.6), otherGenerations: [{ ...two, groupId: 'x' }] })).toEqual(['.otherGenerations[0].groupId'])
    expect(paths({ homes: 2.5 })).toEqual(['.homes'])
    const fans = coil => ({ indoorUnits: 'DUCTED', indoorFans: { control: 'STOPS_WITHOUT_NEED', highSpeedW: 3, middleSpeedW: 2, lowSpeedW: 1, modulatedCoils: [{ share: 1, highSpeedM3PerHour: 3, middleSpeedM3PerHour: 2, lowSpeedM3PerHour: 1, ...coil }] } })
    const coil = (generationId, share) => ({ generationId, share, highSpeedM3PerHour: 3, middleSpeedM3PerHour: 2, lowSpeedM3PerHour: 1 })
    const coils = (...modulatedCoils) => paths({ ...fans({}), indoorFans: { ...fans({}).indoorFans, modulatedCoils }, share: both(0.6), otherGenerations: [two] })
    expect([coils(coil('two', 0.4), coil('one', 0.6)), coils(coil('one', 0.6), coil(undefined, 0.4)), coils(coil('one', 0.6), coil('three', 0.4)), coils(coil('one', 0.5), coil('two', 0.5))])
      .toEqual([[], ['.indoorFans.modulatedCoils[1].generationId'], ['.indoorFans.modulatedCoils[1].generationId'], ['.indoorFans.modulatedCoils']])
    expect([paths(fans({})), paths(fans({ share: 0.9 })), paths(fans({ lowSpeedM3PerHour: 0 }))]).toEqual([[], ['.indoorFans.modulatedCoils'], ['.indoorFans.modulatedCoils[0].lowSpeedM3PerHour']])
  })
})

const fansOf = index => `<Gest_vcv>3</Gest_vcv><Id_Regul_Batt>0</Id_Regul_Batt>${leaves({ P_VCV_gv: 20 * index, P_VCV_mv: 14 * index, P_VCV_pv: 10 * index, Q_v_recirc_GV: 800 * index, Q_v_recirc_MV: 600 * index, Q_v_recirc_PV: 400 * index })}`
const withFans = xml => { let at = 0; return replaced(xml, /<Gest_vcv>0<\/Gest_vcv><P_VCV_gv>0<\/P_VCV_gv>/g, () => fansOf(at++ % 2 ? 1 : 2)) }
const powers = (xml, part) => ['1.5', '1.7', '1.4'].reduce((text, watts) => replaced(text, new RegExp(`(?<=[ >])${watts.replace('.', '\\.')}(?=[ <])`, 'g'), String(watts * part)), xml)
/** Two machines in each flat of 100 m²: one for 60 m² and one for 40 m², each with that part of the power of the machine of `cooled`. */
function onTwoMachines(count = 1) {
  const xml = cooled(count, { usage: 2, bathrooms: false }), [own] = xml.match(/<Generation><Index>1<.*?<\/Generation>/s), second = own.replace('<Index>1<', '<Index>2<')
  const cold = '<Distribution_Intergroupe_Froid>' + leaves({ Index: 2, Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Fr: 0, Id_Gen: 2 }) + '</Distribution_Intergroupe_Froid>'
  let text = replaced(xml, own, () => powers(own, 0.6) + powers(second, 0.4))
  text = replaced(replaced(text, '</Distribution_Intergroupe_Froid_Collection>', cold + '</Distribution_Intergroupe_Froid_Collection>'), '</Distribution_Intergroupe_Chaud_Collection>', branchOf(2, 2) + '</Distribution_Intergroupe_Chaud_Collection>')
  return replaced(text, /(<Emetteur><Index>2<.*?<\/Emetteur>)/s, unit => unit.replace(/<Id_Dist_1re>1</g, '<Id_Dist_1re>2<'))
}

describe('a flat of a study file with two machines', () => {
  const imported = importRseeEnergy(onTwoMachines())

  it('has both, each with the part of its units', () => {
    expect(codes(imported.blockers)).toEqual([])
    expect(codes(imported.approximated)).toContain('AIR_GENERATIONS')
    const { generator: found } = component(imported.declaration, 'air-units')
    expect(found).toMatchObject({ share: { heating: expect.closeTo(0.6, 12), cooling: expect.closeTo(0.6, 12) }, otherGenerations: [{ share: { heating: expect.closeTo(0.4, 12), cooling: expect.closeTo(0.4, 12) } }] })
    expect(found.heating.performance.nominalHeatingPowerAt7W).toBeCloseTo(3600, 9)
    expect(found.otherGenerations[0].heating.performance.nominalHeatingPowerAt7W).toBeCloseTo(2400, 9)
    expect([found.homes, found.otherGenerations[0].homes]).toEqual([undefined, undefined])
  })

  it('uses what one machine of their size uses', async () => {
    const [two, one] = [await run(imported.declaration), await run(importRseeEnergy(cooled(1, { usage: 2, bathrooms: false })).declaration)]
    for (const use of ['heating', 'cooling']) near(two.finalEnergy.detail.annual.electricity.consumed[use], one.finalEnergy.detail.annual.electricity.consumed[use], use)
    near(two.cep.value, one.cep.value, 'Cep')
    expect(two.dh.value).toBe(one.dh.value)
  }, 60000)

  it('gives each machine the drying of its own coil, as the fast calculation does (Eqs. 828 and 837)', async () => {
    // The fan of the second unit moves little air, so its coil is colder and dries more.
    const change = [[/<Q_v_recirc_MV>600</g, '<Q_v_recirc_MV>120<'], [/<Q_v_recirc_PV>400</g, '<Q_v_recirc_PV>80<']]
    const { declaration, blockers } = importRseeEnergy(change.reduce((xml, [from, to]) => replaced(xml, from, to), withFans(onTwoMachines()))), { generator: found } = component(declaration, 'air-units')
    expect(codes(blockers)).toEqual([])
    expect(found.indoorFans.modulatedCoils.map(({ generationId }) => generationId)).toEqual([found.generationId, found.otherGenerations[0].generationId])
    // By the part of the cold of each machine the Cep would be 0.002 lower.
    await expectSameInFast(await run(declaration), declaration, undefined, 2e-4)
  }, 60000)

  it('is refused when both machines must follow an order of their own', () => {
    const change = (from, to) => codes(importRseeEnergy(replaced(onTwoMachines(), from, to)).blockers)
    expect(change('<Type_Gestion_Froid_Gen>2<', '<Type_Gestion_Froid_Gen>1<')).toEqual(['HEATING_PROGRAMME'])
    expect(change('<Rdim>1<', '<Rdim>0.5<')).toEqual(['HEATING_SYSTEM'])
  })
})

/** Flats of one zone in two groups. With `shared` the machines of the first serve the units of both. */
function inTwoGroups(first, second, { shared = true, change = xml => xml } = {}) {
  const tiedTo = count => replaced(replaced(withFans(cooled(count, { usage: 2 })), /<delta_lvc>/g, '<Id_Dist_Primaire>1</Id_Dist_Primaire><delta_lvc>'), '<Distribution_Intergroupe_Chaud_Collection>',
    `<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS>${leaves({ Index: 1, Type_Reseau_Intergroupe_ECS: 0, Id_Gen: 20 })}</Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_Chaud_Collection>`)
  const cold = '<Distribution_Intergroupe_Froid>' + leaves({ Index: 101, Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Fr: 0, Id_Gen: 101 }) + '</Distribution_Intergroupe_Froid>'
  let xml = replaced(together(tiedTo(first), change(tiedTo(second))), '</Distribution_Intergroupe_Froid_Collection>', cold + '</Distribution_Intergroupe_Froid_Collection>')
  if (!shared) return xml
  xml = replaced(xml, /<Generation><Index>101<.*?<\/Generation>/s, '')
  xml = replaced(xml, /<Distribution_Intergroupe_(Chaud|Froid)><Index>101<.*?<\/Distribution_Intergroupe_\1>/gs, '')
  return replaced(replaced(xml, /<Id_Dist_1re>101</g, '<Id_Dist_1re>1<'), `<Rdim>${first}<`, `<Rdim>${first + second}<`)
}
const only = xml => importRseeGroups(xml).zones[0]
const studiesOf = ({ energy }) => { const climate = teachingClimate(siteOf(energy[0].declaration)); return energy.map(({ declaration }) => compileDeclaration(declaration, climate)) }
const yearOf = zone => simulateGroups(studiesOf(zone), { indicators: ['finalEnergy', 'cep'], ...zone.options })

describe('two groups of a study file on the same machines', () => {
  const zone = only(inTwoGroups(1, 2))

  it('name them in the same words, for the homes of both', () => {
    expect(zone.energy.map(({ blockers }) => codes(blockers))).toEqual([[], []])
    const [one, two] = zone.energy.map(({ declaration }) => component(declaration, 'air-units').generator)
    expect([one.homes, two.homes, one.generationId === two.generationId, one.generatorId === two.generatorId]).toEqual([3, 3, true, true])
    expect(one.heating).toEqual(two.heating)
    for (const { approximated } of zone.energy) expect(codes(approximated)).toEqual(expect.arrayContaining(['AIR_GENERATIONS', 'INDOOR_FANS_MODULATED']))
    expect(one.indoorFans).toMatchObject({ highSpeedW: 60, modulatedCoils: [{ share: expect.closeTo(0.6, 12), lowSpeedM3PerHour: 800 }, { share: expect.closeTo(0.4, 12), lowSpeedM3PerHour: 400 }] })
  })

  it('share the season of the cooling where the machine cools both (Eqs. 839 and 840)', () => {
    const both = zone.energy.map(({ declaration }) => declaration), edited = JSON.parse(JSON.stringify(both))
    expect(cooledWith(both, [[1], [0]])).toEqual([[1], [0]])
    // Without a permanent connection they share no season at all. A group that is not cooled neither gives a season nor gets one (`i_clim`).
    expect(cooledWith(both, [[], []])).toEqual([[], []])
    edited[1].building.zones[0].isCooled = false
    expect(cooledWith(edited, [[1], [0]])).toEqual([[], []])
  })

  describe('in a year', () => {
    let equal, apart, whole
    beforeAll(async () => {
      equal = await yearOf(zone)
      apart = await yearOf(only(inTwoGroups(1, 2, { shared: false })))
      whole = await run(importRseeEnergy(withFans(cooled(3, { usage: 2 }))).declaration)
    }, 120000)
    it('use together what one group of the same homes uses', () => {
      near(equal.cep.value, whole.cep.value, 'Cep', 1e-5)
      for (const use of ['heating', 'cooling']) near(equal.groups[0].finalEnergy.detail.annual.electricity.consumed[use], whole.finalEnergy.detail.annual.electricity.consumed[use], use, 1e-5)
    })
    it('use as much as groups with machines of their own when all homes are alike', () => near(equal.cep.value, apart.cep.value, 'Cep', 1e-6))
  })

  it('differ from groups with machines of their own when one needs more', async () => {
    const change = xml => replaced(xml, /<Uk>0.2</g, '<Uk>0.6<')
    const both = only(inTwoGroups(1, 2, { change })), [shared, own] = [await yearOf(both), await yearOf(only(inTwoGroups(1, 2, { change, shared: false })))]
    const heat = ({ groups }) => groups.map(({ finalEnergy }) => finalEnergy.detail.annual.heatingNeed.emitterRequestWh)
    heat(shared).forEach((value, i) => near(value, heat(own)[i], 'heat', 1e-6))
    expect(shared.cep.value).not.toBeCloseTo(own.cep.value, 3)
    await expectSameInFast({ cep: shared.cep }, both.energy.map(({ declaration }) => declaration), both.options)
  }, 120000)

  it('need each other, and the right number of homes', async () => {
    const [first] = studiesOf(zone), edited = JSON.parse(JSON.stringify(zone.energy))
    const { cep } = await simulate(first, { indicators: ['cep'] })
    expect(cep.status).not.toBe('computed')
    component(edited[1].declaration, 'air-units').generator.homes = 4
    await expect(yearOf({ ...zone, energy: edited })).rejects.toThrow('3 homes')
  }, 60000)
})

describe('what a study file says of units and heaters', () => {
  /** The bathroom heater of 8 m² and another sort for 5 m² of the rooms of the first unit. */
  const twoSorts = replaced(replaced(replaced(cooled(), '<Rat_s_ch>0.55<', '<Rat_s_ch>0.5<'), '</Emetteur_Collection>', () => {
    const [bath] = cooled().match(/<Emetteur><Index>3<.*?<\/Emetteur>/s)
    return bath.replace('<Index>3<', '<Index>4<').replace('<Typologie_Emetteur_Chaud>2<', '<Typologie_Emetteur_Chaud>1<').replace('0.08', '0.05').replace('<Id_Dist_1re>50<', '<Id_Dist_1re>51<') + '</Emetteur_Collection>'
  }), '</Generation_Collection>', heatersOf(16, 1, 0.7) + '</Generation_Collection>')
  const file = replaced(twoSorts, '</Distribution_Intergroupe_Chaud_Collection>', branchOf(51, 16) + '</Distribution_Intergroupe_Chaud_Collection>')

  it('keeps electric heaters of two sorts apart (AMB-272)', async () => {
    const { declaration, blockers, approximated } = importRseeEnergy(file), { emitter } = component(declaration, 'air-units')
    expect([codes(blockers), codes(approximated).includes('SORTS_OF_HEATERS')]).toEqual([[], true])
    expect(emitter).toMatchObject({ bathroomsM2: expect.closeTo(8, 9), outOfReachM2: expect.closeTo(5, 9), heaters: { bathrooms: { convectionCategory: 'WALL_RADIANT', generator: { nominalPower: 1000 } }, outOfReach: { convectionCategory: 'AIR_HEATING', generator: { nominalPower: 700 } } } })
    expect(resolveAirUnitWithHeaters(emitter).shares).toMatchObject({ unit: expect.closeTo(0.87, 12), bathrooms: expect.closeTo(0.08, 12), partB: 0, outOfReach: expect.closeTo(0.05, 12) })
    const { finalEnergy, hours } = await run(declaration), consumed = part => hours.energy.reduce((sum, row) => sum + row.electricHeaters[part].freshWh, 0)
    expect(consumed('outOfReach') / consumed('bathrooms')).toBeCloseTo(5 / 8, 9)
    expect(finalEnergy.status).toBe('computed')
  }, 60000)

  it('keeps the convective share that the file enters for a heater (AMB-279)', () => {
    const { declaration, blockers } = importRseeEnergy(file.replaceAll('<Typologie_Emetteur_Chaud>2<', '<Pem_conv_ch>0.7</Pem_conv_ch><Typologie_Emetteur_Chaud>6<'))
    expect(codes(blockers)).toEqual([])
    expect(component(declaration, 'air-units').emitter.heaters.bathrooms).toMatchObject({ convectionCategory: 'WALL_RADIANT', convectiveShare: 0.7 })
  })

  it('refuses two sorts on one generation', () => expect(codes(importRseeEnergy(replaced(file, '<Id_Dist_1re>51<', '<Id_Dist_1re>50<')).blockers)).toEqual(['HEATING_SYSTEM']))

  it('takes the default for the variation in time of the cooling (Tableau 87)', () => {
    const control = place => { const { declaration } = importRseeEnergy(replaced(cooled(), /<Statut_Variation_Temporelle_Froid>1<\/Statut_Variation_Temporelle_Froid><Delta_Temp_vt_fr>-0.6</g,
      `<Statut_Variation_Temporelle_Froid>2</Statut_Variation_Temporelle_Froid><Couple_Regulateur_Emetteur_Froid>${place}</Couple_Regulateur_Emetteur_Froid><Delta_Temp_vt_fr>-1.8<`)); return declaration && component(declaration, 'air-units').cooling.emitter.temporalControl }
    expect(control(1)).toEqual({ status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' })
    expect(control(0)).toBeUndefined()
  })

  it('takes the default for auxiliaries with status 2, also beside a share (AMB-273)', () => {
    const { declaration, approximated } = importRseeEnergy(replaced(cooled(), '<Taux_Ch>0<', '<Taux_Ch>0.006<'))
    expect(component(declaration, 'air-units').generator.idleRatio).toEqual({ status: 'SOURCE_DEFAULT' })
    expect(codes(approximated)).toContain('AUXILIARY_DEFAULT')
  })
})
