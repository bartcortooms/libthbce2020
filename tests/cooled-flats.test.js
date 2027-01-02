// AMB-261 to AMB-263: reversible air-to-air machines that serve all flats of a building, and indoor units with ducts and fans of their own.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, simulate, siteOf, teachingClimate, withEnergyProfile } from 'libthbce2020'
import { assessAirToAirCoolingDeclaration } from '../dist/method/core/generation/air-to-air-cooling.js'
import { calculateAirToAirGroupHour, prepareAirToAirGroup } from '../dist/method/core/generation/air-to-air-group.js'
import { prepareAirGenerations } from '../dist/method/core/generation/air-to-air-generations.js'
import { calculateDryingHour, evaporatorCoil } from '../dist/method/core/thermal-model/air-drying.js'
import { indoorFanElectricity, indoorFanSpeed } from '../dist/method/simulation/thc-indoor-fans.js'
import { codes, component, cooled, replaced, run } from './rsee-homes.js'

const casesOf = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8')).cases.filter(({ expect: wanted, readings }) => wanted !== 'refused' && !readings)
const sum = values => values.reduce((total, value) => total + value, 0)

/** A machine with these useful powers at its rating points, COP 4 and EER 3, that runs on and off. */
const machine = (generatorId, heatingW, coolingW) => ({ generatorId, identicalMachines: 1, idleRatio: { status: 'CERTIFIED', ratio: 0.01 },
  heating: { performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [7], indoorAirTemperaturesC: [20], cop: [[4]], absorbedPowerW: [[heatingW / 4]], performanceStatus: [['CERTIFIED']], nominalHeatingPowerAt7W: heatingW }, compressor: { kind: 'ON_OFF', emitterTypology: 4 }, limits: { selector: 'NONE' } },
  cooling: { performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [35], indoorAirTemperaturesC: [27], eer: [[3]], absorbedPowerW: [[coolingW / 3]], performanceStatus: [['CERTIFIED']] }, nominalCoolingPowerW: coolingW, compressor: { kind: 'ON_OFF', emitterTypology: 4 }, limits: { selector: 'NONE' } } })
const generator = (first, ...others) => ({ kind: 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE', generationId: 'generation', groupId: 'group', service: 'HEATING_AND_COOLING', category: 'REVERSIBLE',
  technology: 'OUTDOOR_AIR_TO_RECYCLED_AIR', indoorUnits: 'NON_DUCTED', outdoorUnit: 'NON_DUCTED', ...first, ...(others.length ? { others } : {}) })
const fans = { control: 'STOPS_WITHOUT_NEED', highSpeedW: 60, middleSpeedW: 40, lowSpeedW: 20 }

describe('machines without priority', () => {
  const at = { endHour: 1, seasonType: 'MIXED', outdoorAirC: 7, heatingIndoorAirC: 20, coolingIndoorAirC: 27, heatingRequestIncludingCarry: 0, coolingRequestIncludingCarry: 0 }
  const hour = (product, change) => calculateAirToAirGroupHour(prepareAirToAirGroup(product), { ...at, ...change })

  it('share each demand by their nominal power for that use (Eqs. 1017 to 1028)', () => {
    const { machines } = prepareAirToAirGroup(generator(machine('a', 4000, 3000), machine('b', 8000, 5000)))
    expect(machines.map(({ shares }) => shares.heating)).toEqual([1 / 3, 2 / 3])
    expect(machines.map(({ shares }) => shares.cooling)).toEqual([3 / 8, 5 / 8])
  })

  it('give together what they have, and carry the rest over', () => {
    // At the rating point the two give 4 and 8 kW with a COP of 4: 12 kWh of the 15 that are asked, for 3 kWh.
    const { heating, cooling, activeMode } = hour(generator(machine('a', 4000, 3000), machine('b', 8000, 5000)), { heatingRequestIncludingCarry: 15000 })
    expect([heating.suppliedEnergy, heating.remainingEnergy]).toEqual([expect.closeTo(12000, 6), expect.closeTo(3000, 6)])
    expect(heating.compressorEnergy + heating.auxiliaryEnergy).toBeCloseTo(3000, 6)
    expect(heating.loadingRatio).toBe(1)
    expect([cooling.suppliedEnergy, activeMode]).toEqual([0, 'HEATING'])
  })

  it.each([{ heatingRequestIncludingCarry: 5000 }, { coolingRequestIncludingCarry: 4000, outdoorAirC: 33 }, {}])('are one machine of their size when they are alike: %o', change => {
    const whole = hour(generator(machine('a', 9000, 6000)), change), parts = hour(generator(machine('a', 3000, 2000), machine('b', 6000, 4000)), change)
    for (const mode of ['heating', 'cooling']) for (const key of ['suppliedEnergy', 'remainingEnergy', 'consumedEnergy', 'compressorEnergy', 'cyclingEnergy', 'auxiliaryEnergy', 'loadingRatio', 'fullLoadPerformance']) {
      expect(parts[mode][key], `${mode} ${key}`).toBeCloseTo(whole[mode][key], 6)
    }
    expect([parts.activeMode, parts.idleBookedMode]).toEqual([whole.activeMode, whole.idleBookedMode])
  })

  it('give no heat in an hour in which they are asked for cold', () => {
    const { heating, cooling } = hour(generator(machine('a', 4000, 3000), machine('b', 8000, 5000)), { heatingRequestIncludingCarry: 1000, coolingRequestIncludingCarry: 1000 })
    expect([heating.suppliedEnergy, heating.remainingEnergy, cooling.suppliedEnergy]).toEqual([0, expect.closeTo(1000, 9), expect.closeTo(1000, 9)])
  })

  it('are declared in full, each with a name of its own', () => {
    const paths = product => assessAirToAirCoolingDeclaration(product).map(({ inputPath }) => inputPath)
    const a = machine('a', 4000, 3000), b = machine('b', 8000, 5000)
    expect(paths(generator(a, b))).toEqual([])
    expect(paths(generator(a, { ...b, generatorId: 'a' }))).toEqual(['.others[0].generatorId'])
    expect(paths(generator(a, { ...b, groupId: 'other' }))).toEqual(['.others[0].groupId'])
    expect(paths(generator(a, { ...b, heating: undefined }))).toEqual(['.others[0].heating'])
    expect(paths({ ...generator(a), others: [] })).toEqual(['.others'])
    expect(paths({ ...generator(a), indoorUnits: 'DUCTED' })).toEqual(['.indoorUnits'])
    expect(paths({ ...generator(a), indoorUnits: 'DUCTED', indoorFans: fans })).toEqual([])
    expect(paths({ ...generator(a), indoorFans: fans })).toEqual(['.indoorUnits'])
    expect(paths({ ...generator(a), indoorUnits: 'DUCTED', indoorFans: { ...fans, lowSpeedW: -1 } })).toEqual(['.indoorFans.lowSpeedW'])
    expect(paths({ ...generator(a), indoorUnits: 'DUCTED', indoorFans: { ...fans, veryLowSpeedW: 5 } })).toEqual(['.indoorFans.veryLowSpeedW'])
  })
})

describe('the power at rest in cooling, with the rule for official results (AMB-318)', () => {
  // Heating absorbs 1000 W at its rating point and has a share of 1 %: 10 W. Cooling absorbs 2000 W: 20 W by default, and 60 W with an entered 3 %.
  const rule = 'OWN_HYPOTHESIS:STANDBY_OF_COOLING_MODE', own = { idleRatio: { status: 'CERTIFIED', ratio: 0.03 } }
  const product = (entered = {}, id = 'a', part = 1) => { const { cooling, ...rest } = machine(id, 4000 * part, 6000 * part); return { ...rest, cooling: { ...cooling, ...entered } } }
  const at = { endHour: 1, outdoorAirC: 35, heatingIndoorAirC: 27, coolingIndoorAirC: 27, heatingRequestIncludingCarry: 0, coolingRequestIncludingCarry: 0 }
  const hour = (declared, hypothesis, seasonType, coolingRequestIncludingCarry = 0) => calculateAirToAirGroupHour(prepareAirToAirGroup(declared, { standby: hypothesis }), { ...at, seasonType, coolingRequestIncludingCarry })

  it.each([['as published', {}, undefined, 10], ['as published beside an entered share', own, undefined, 10], ['by default', {}, rule, 20], ['with an entered share', own, rule, 60]])('is that of its mode, %s', (_, entered, hypothesis, watts) => {
    const used = (...request) => { const { heating, cooling } = hour(generator(product(entered)), hypothesis, ...request); return [heating.consumedEnergy, cooling.consumedEnergy] }
    expect(used('COOLING')).toEqual([0, expect.closeTo(watts, 9)])
    // Half of 6 kW, on and off (Eqs. 1300 to 1303): half the hour at 2000 W, and starts of half a minute over 2 minutes. The power at rest is part of the 2000 W.
    const atHalf = (2000 - watts) * (0.5 + 0.5 * 0.5 * 0.5 / 2) + watts
    for (const season of ['COOLING', 'MIXED']) expect(used(season, 3000)).toEqual([0, expect.closeTo(atHalf, 9)])
    // Without a demand a season with both belongs to heating (AMB-163), so the hour counts once. Between the seasons nothing counts.
    expect([used('MIXED'), used('HEATING'), used('MID')]).toEqual([[expect.closeTo(10, 9), 0], [expect.closeTo(10, 9), 0], [0, 0]])
  })

  it('adds up over several machines and generations', () => {
    const both = generator(product(own, 'a', 0.25), product({}, 'b', 0.75))
    expect(hour(both, rule, 'COOLING').cooling.consumedEnergy).toBeCloseTo(0.25 * 60 + 0.75 * 20, 9)
    const apart = prepareAirGenerations({ ...generator(product(own, 'a', 0.25)), share: { heating: 0.25, cooling: 0.25 },
      otherGenerations: [{ ...product({}, 'b', 0.75), generationId: 'second', share: { heating: 0.75, cooling: 0.75 } }] }, { standby: rule })
    expect(apart.generations.map(({ machines }) => machines.machines[0].machine.cooling.idlePowerPerMachine)).toEqual([expect.closeTo(15, 9), expect.closeTo(15, 9)])
  })

  it('needs a share that can be one, also when it is not used', () => {
    const paths = entered => assessAirToAirCoolingDeclaration(generator(product(entered))).map(({ inputPath }) => inputPath)
    expect(paths(own)).toEqual([])
    expect(paths({ idleRatio: { status: 'CERTIFIED' } })).toEqual(['.cooling.idleRatio.ratio'])
    expect(() => prepareAirToAirGroup(generator(product({ idleRatio: { status: 'CERTIFIED', ratio: 1.5 } })))).toThrow()
  })

  it.each([[0, 0.0077, { status: 'CERTIFIED', ratio: 0.0077 }], [1, 0.02, { status: 'JUSTIFIED', ratio: 0.02 }], [0, 0, { status: 'CERTIFIED', ratio: 0 }], [2, 0.0077, undefined], [0, 7, undefined]])(
    'reads status %i with %d from a study file', (status, ratio, wanted) => {
      const { declaration } = importRseeEnergy(replaced(cooled(), '<Statut_Taux_Fr>2<', `<Statut_Taux_Fr>${status}</Statut_Taux_Fr><Taux_Fr>${ratio}</Taux_Fr><Other>2<`).replace('<Other>2</Statut_Taux_Fr>', ''))
      const { generator: { idleRatio, cooling } } = component(declaration, 'air-units')
      expect([idleRatio, cooling.idleRatio]).toEqual([{ status: 'SOURCE_DEFAULT' }, wanted])
    })

  it('changes the cooling of a year in the closest calculation and in no other', async () => {
    const { declaration } = importRseeEnergy(replaced(cooled(), '<Statut_Taux_Fr>2<', '<Statut_Taux_Fr>0</Statut_Taux_Fr><Taux_Fr>0.05</Taux_Fr><Other>2<').replace('<Other>2</Statut_Taux_Fr>', ''))
    const study = compileDeclaration(declaration, teachingClimate(siteOf(declaration))), plain = globalThis.structuredClone(declaration)
    delete component(plain, 'air-units').generator.cooling.idleRatio
    const year = (one, profile) => simulate(profile ? withEnergyProfile(one, profile) : one, { indicators: ['finalEnergy'] }).then(({ finalEnergy }) => finalEnergy.detail.annual.electricity.consumed)
    const [published, withoutShare, compared] = [await year(study), await year(compileDeclaration(plain, study.climate)), await year(study, 'hypotheses:cooling-standby')]
    expect(withoutShare).toEqual(published)
    expect(compared.cooling).toBeGreaterThan(published.cooling)
    expect(compared.heating).toBeCloseTo(published.heating, 6)
  }, 60000)
})

describe('the fans of the indoor units against the cases of the specification', () => {
  const speeds = { STOPPED: 'stopped', VERY_LOW: 'super-low', LOW: 'low', MIDDLE: 'middle', HIGH: 'high' }
  const usable = casesOf('fans-of-the-emitters').filter(({ given: g }) => g.Gest_VCV.length === 1 && g.Gest_VCV[0].startsWith('automatic') && g.id_em_chaud[0] === 1 && g.id_em_froid[0] === 1 &&
    [g.Rat_eff_ch[0], g.Rat_eff_fr[0]].every(share => share === 1) && (g.id_bch === 1) === (g.Q_sys_ch_em[0] > 0) && (g.id_bfr === 1) === (g.Q_sys_fr_em[0] < 0))
  it('has cases', () => expect(usable.length).toBeGreaterThan(15))
  it.each(usable.map(item => [item.id, item]))('%s', (_, { given: g, expect: wanted }) => {
    const installed = { control: g.Gest_VCV[0] === 'automatic-with-stop' ? 'STOPS_WITHOUT_NEED' : 'NEVER_STOPS', highSpeedW: g.P_VCV_GV[0], middleSpeedW: g.P_VCV_MV[0], lowSpeedW: g.P_VCV_PV[0],
      ...(g.i_spv[0] === 1 ? { veryLowSpeedW: g.P_VCV_SPV[0] } : {}) }
    const needs = { areaM2: g.A_gr, heatingAuthorized: g.Aut_ch_eff === 1, coolingAuthorized: g.Aut_fr_eff === 1, restarting: g.i_relance === 1, heat: g.Q_sys_ch_em[0], cold: -g.Q_sys_fr_em[0] }
    if (wanted.vitesse) expect(speeds[indoorFanSpeed(installed, needs)]).toBe(wanted.vitesse[0])
    if (wanted.W_vent_loc) expect(indoorFanElectricity(installed, needs)).toBeCloseTo(wanted.W_vent_loc[0], 9)
  })
})

describe('the drying of the air against the cases of the specification', () => {
  const coils = casesOf('cooling-coils-of-the-emitters').filter(({ given: g }) => g.batterie.length === 1 && g.batterie[0] === 'constant' && g.id_type[0] === 'fictitious')
  it.each(coils.map(item => [item.id, item]))('coil: %s', (_, { given: g, expect: wanted }) => {
    const coil = evaporatorCoil(-g.Q_sys_fr_em[0], g.theta_i_mean)
    if (wanted.Q_m_recirc_eff) expect(coil.cooledAirKgPerS).toBeCloseTo(wanted.Q_m_recirc_eff[0], 12)
    if (wanted.omega_sat) expect(coil.saturatedHumidity).toBeCloseTo(wanted.omega_sat[0], 12)
  })

  // One coil at one temperature. The share of the unit is 1.
  const waters = casesOf('water-balance-with-drying').filter(({ given: g }) => g.Rat_eff_fr.length === 1 && g.Rat_eff_fr[0] === 1 && g.sum_omega_Qma >= 0)
  it('has cases', () => expect([coils.length > 5, waters.length > 25]).toEqual([true, true]))
  it.each(waters.map(item => [item.id, item]))('water: %s', (_, { given: g, expect: wanted }) => {
    const { endpoint, dryingEnergy, driedWaterKg, ...water } = calculateDryingHour({ groupId: 'group', endHour: 1, previous: { groupId: 'group', endHour: 0, humidity: g.omega_i_fin }, volume: g.V,
      previousAirDensity: g.rho_int, inlets: g.sum_Qma > 0 ? [{ id: 'all', massFlowKgPerS: g.sum_Qma, humidityKgPerKg: g.sum_omega_Qma / g.sum_Qma }] : [], internalProductionKgPerS: (g.w_int_occ + g.w_int) / 3600,
      dehumidification: 'NONE' }, { cooledAirKgPerS: g.id_bfr === 1 ? g.Q_m_recirc_eff[0] : 0, saturatedHumidity: g.omega_sat[0] })
    if (wanted.omega_i_end !== undefined) expect(endpoint.humidity).toBeCloseTo(wanted.omega_i_end, 10)
    if (wanted.Q_sys_lat_em) expect(dryingEnergy).toBeCloseTo(-wanted.Q_sys_lat_em[0], 5)
    // What enters and what is given off stays, leaves with the air or runs from the coil.
    expect(water.incomingWaterKg + water.internalWaterKg - water.outgoingWaterKg - driedWaterKg).toBeCloseTo(water.storedWaterChangeKg, 9)
  })
})

const unitFans = (high, middle, low) => `<Gest_vcv>3</Gest_vcv><Id_Regul_Batt>1</Id_Regul_Batt><P_VCV_gv>${high}</P_VCV_gv><P_VCV_mv>${middle}</P_VCV_mv><P_VCV_pv>${low}</P_VCV_pv>`
/** Four flats of 100 m² with one generation outside the building: a machine as in the home of `cooled`, and two that are half as strong. */
function flats({ others = true, ducted = true } = {}) {
  let xml = replaced(cooled(4, { usage: 2 }), /<Generation><Index>1<.*?<\/Generation>/s, found => found.replace('<Id_Bat>1<', '<Id_Bat>0<').replace('<Rdim>4<', '<Rdim>1<')
    .replace(/<Generateur_Thermodynamique_Elec_Autre>.*<\/Generateur_Thermodynamique_Elec_Autre>/s, one => one + (others ? one.replace('<Rdim>1<', '<Rdim>2<').replaceAll('1.5', '0.75').replaceAll('1.7', '0.85').replaceAll('1.4', '0.7') : '')))
  if (!ducted) return xml
  let at = 0
  xml = replaced(xml, /<Gest_vcv>0<\/Gest_vcv><P_VCV_gv>0<\/P_VCV_gv>/g, () => at++ % 2 ? unitFans(20, 15, 10) : unitFans(40, 25, 10))
  return xml
}

describe('machines for all flats of a study file', () => {
  const imported = importRseeEnergy(flats())

  it('give each flat its part, with the fans of all units', () => {
    const { declaration, blockers, mapped, approximated } = imported
    expect(blockers).toEqual([])
    expect(codes(mapped)).toContain('SHARED_AIR_MACHINES')
    expect(codes(mapped)).not.toContain('AIR_UNITS')
    expect(codes(approximated)).toEqual(expect.arrayContaining(['AIR_MACHINES_SHARED', 'INDOOR_FANS', 'AIR_UNIT_ROOMS']))
    const { generator: found } = component(declaration, 'air-units')
    // A quarter of 6 kW and 4.9 kW, and two quarters of the half of them.
    expect(found.heating.performance.nominalHeatingPowerAt7W).toBeCloseTo(1500, 9)
    expect(found.cooling.nominalCoolingPowerW).toBeCloseTo(1225, 9)
    expect(found.others).toHaveLength(1)
    expect(found.others[0].heating.performance.nominalHeatingPowerAt7W).toBeCloseTo(1500, 9)
    expect(found.others[0].cooling.performance.absorbedPowerW[0][0]).toBeCloseTo(350, 9)
    // Each flat has a unit with 40, 25 and 10 W and one with 20, 15 and 10 W.
    expect(found).toMatchObject({ indoorUnits: 'DUCTED', indoorFans: { control: 'STOPS_WITHOUT_NEED', highSpeedW: 60, middleSpeedW: 40, lowSpeedW: 20 } })
    expect(JSON.stringify(declaration)).not.toContain('MARKER')
  })

  describe('in a year', () => {
    let ducted, bare, own
    beforeAll(async () => {
      ducted = await run(imported.declaration)
      bare = await run(importRseeEnergy(flats({ ducted: false })).declaration)
      own = await run(importRseeEnergy(cooled(4, { usage: 2 })).declaration)
    }, 120000)

    it('runs the fans at the speed that the need asks for, and counts them as ventilation', () => {
      const rows = ducted.hours.energy, watts = new Set(rows.map(row => row.indoorUnits.fansWh))
      expect([...watts].every(value => [0, 20, 40, 60].includes(value))).toBe(true)
      expect(watts.size).toBeGreaterThan(2)
      for (const { indoorUnits, services: { heating, cooling }, electricityWh } of rows) {
        expect(electricityWh.ventilationAuxiliary).toBeGreaterThanOrEqual(indoorUnits.fansWh)
        if (heating.freshWh > 2000 || cooling.freshWh - indoorUnits.dryingWh > 2000) expect(indoorUnits.fansWh).toBeGreaterThanOrEqual(40)
        if (cooling.freshWh === 0) expect(indoorUnits.dryingWh).toBe(0)
      }
      const more = ducted.finalEnergy.detail.annual.electricity.consumed.ventilationAuxiliary - bare.finalEnergy.detail.annual.electricity.consumed.ventilationAuxiliary
      expect(more).toBeCloseTo(sum(rows.map(row => row.indoorUnits.fansWh)), 3)
      // Their electricity warms the rooms in the next hour, so the units have less to do.
      expect(ducted.finalEnergy.detail.annual.heatingNeed.emitterRequestWh).toBeLessThan(bare.finalEnergy.detail.annual.heatingNeed.emitterRequestWh)
    })

    it('cools more to dry the air, and leaves DH as it is', () => {
      const { hours: { energy } } = ducted
      expect(sum(energy.map(row => row.indoorUnits.dryingWh))).toBeGreaterThan(0)
      expect(sum(energy.map(row => row.services.cooling.freshWh))).toBeGreaterThan(sum(bare.hours.energy.map(row => row.services.cooling.freshWh)))
      expect(bare.hours.energy[0].indoorUnits).toBeUndefined()
      expect(ducted.dh.value).toBe(bare.dh.value)
    })

    it('needs the same heat with machines of another size', () => {
      expect(bare.finalEnergy.detail.annual.heatingNeed.emitterRequestWh).toBeCloseTo(own.finalEnergy.detail.annual.heatingNeed.emitterRequestWh, 3)
      expect(bare.cep.value).not.toBe(own.cep.value)
    })
  })

  it('are one for each flat when there are as many as flats', () => {
    const all = importRseeEnergy(replaced(flats({ others: false, ducted: false }), '<Rdim>1<', '<Rdim>4<')), each = importRseeEnergy(cooled(4, { usage: 2 }))
    expect(component(all.declaration, 'air-units')).toEqual(component(each.declaration, 'air-units'))
    expect(codes(all.approximated)).not.toContain('AIR_MACHINES_SHARED')
  })

  it('reads a certified share of 0 for the auxiliaries where 2 is the code of the default (AMB-263)', () => {
    const zero = change => importRseeEnergy(replaced(change(flats({ others: false })), '<Statut_Taux_Ch>2<', '<Statut_Taux_Ch>0<'))
    const { declaration, approximated } = zero(xml => xml)
    expect(component(declaration, 'air-units').generator.idleRatio).toEqual({ status: 'CERTIFIED', ratio: 0 })
    expect(codes(approximated)).toContain('AUXILIARY_ZERO')
    // With status 0 for cooling too, the 0 is still taken as written, with the doubt of AMB-090 in the report (AMB-476).
    const other = zero(xml => replaced(xml, '<Statut_Taux_Fr>2<', '<Statut_Taux_Fr>0<'))
    expect(other.blockers).toEqual([])
    expect(component(other.declaration, 'air-units').generator.idleRatio).toEqual({ status: 'CERTIFIED', ratio: 0 })
    expect(codes(other.approximated)).toContain('AUXILIARY_STATUS')
  })

  it('are refused where the text or the library leaves something open', () => {
    const blockedBy = (from, to, base = flats()) => { const { declaration, blockers } = importRseeEnergy(replaced(base, from, to)); expect(declaration).toBeUndefined(); return codes(blockers) }
    // Fans set by hand, a modulated coil without the airflow of each speed, a power that is missing, and fans in some units only.
    expect(blockedBy(/<Gest_vcv>3</g, '<Gest_vcv>1<')).toEqual(['AIR_CONDITIONED'])
    expect(blockedBy(/<Id_Regul_Batt>1</g, '<Id_Regul_Batt>0<')).toEqual(['AIR_CONDITIONED'])
    expect(blockedBy(/<P_VCV_mv>\d+<\/P_VCV_mv>/g, '')).toEqual(['AIR_CONDITIONED'])
    expect(blockedBy('<Gest_vcv>3<', '<Gest_vcv>0<')).toEqual(['AIR_CONDITIONED'])
    // A cascade of several machines, a machine on other air, and one that also serves houses.
    expect(blockedBy(/(<Index>1<\/Index><Id_Bat>0<\/Id_Bat><Pos_Gen>0<\/Pos_Gen><Type_Priorite>)1</, '$12<')).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Sys_Thermo>2<', '<Sys_Thermo>3<')).toEqual(['HEATING_SYSTEM'])
    expect(blockedBy('<Rdim>4<', '<Rdim>1<', cooled(4))).toEqual(['HEATING_SYSTEM'])
  })
})
