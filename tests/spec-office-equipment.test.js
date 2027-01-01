// The lamps and the ventilation of offices and teaching against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { roomsOf } from '../dist/method/core/lighting/room-lighting.js'
import { installedLampPower, lampPowerIn, installedLampsWPerM2, lampFactorsOf, requireLamps } from '../dist/method/core/lighting/office-lamps.js'
import { coolByEvaporation, pumpOfHumidifierW } from '../dist/method/core/ventilation/evaporative-cooling.js'
import { extraVentilationRuns, freshAirOf, prepareOfficeVentilation, staleAirOf } from '../dist/method/core/ventilation/office-ventilation.js'

import { steeredFlow, steeredPower } from '../dist/method/core/ventilation/unit-by-need.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8')).cases
  .filter(({ id, readings }) => !id.startsWith('refused') && !readings)

describe('installed lamps', () => {
  const types = { office: 'OFFICE', 'meeting-room': 'MEETING_ROOM', circulation: 'CIRCULATION', toilets: 'SANITARY' }
  const rooms = cases('rooms-and-lamps-of-other-uses').filter(({ given: g }) => g.Usage_number === '3' && g.calculation !== 'Th-B' && g.type_local.every(type => types[type]))
  it.each(rooms.map(one => [one.id, one]))('have the power and the factor for people of %s', (_, { given: g, expect: wanted }) => {
    g.type_local.forEach((name, i) => {
      const type = types[name], desk = type === 'OFFICE' ? { desk: { illuminanceLux: g.Ei_proj[i], wattsPerM2PerLux: g.Eff_ecl_immo_projet[i] } } : {}
      if (wanted.P_ecl_tot) expect(installedLampPower({ powerWPerM2: g.P_ecl_tot_projet[i], ...desk })).toBeCloseTo(wanted.P_ecl_tot[i], 9)
      expect(lampFactorsOf(3, type)[g.Gest_ecl_projet[i]]).toBeCloseTo(wanted.C1[i], 9)
    })
  })
  it('compares some rooms', () => expect(rooms.length).toBeGreaterThan(8))

  // Offices in a school have no lamps on the desks (p. 481), so their power is that of the project.
  const names = { ...types, bedroom: 'BEDROOM', 'common-room': 'COMMON_ROOM', 'care-room': 'CARE_ROOM', classroom: 'CLASSROOM', 'computer-classroom': 'COMPUTER_ROOM', 'documentation-centre': 'LIBRARY', 'staff-room': 'STAFF_ROOM', 'rest-room': 'REST_ROOM', 'toilets-and-changing-rooms': 'SANITARY', restaurant: 'RESTAURANT', kitchen: 'KITCHEN', 'sports-hall': 'SPORTS_HALL', showers: 'SHOWERS', 'sales-area-up-to-300-m2': 'SALES_AREA', 'sales-area-above-300-m2': 'LARGE_SALES_AREA', 'multi-purpose-room': 'MULTIPURPOSE_ROOM', playroom: 'PLAYROOM',
    'breakfast-room': 'BREAKFAST_ROOM', bar: 'BAR', 'production-area': 'PRODUCTION_AREA', 'waiting-and-consulting-room': 'WAITING_ROOM', 'passenger-area': 'PASSENGER_AREA', shop: 'SHOP', 'security-check': 'SECURITY_CHECK' }
  const typeIn = (use, name) => name === 'production-area' && Number(use) > 22 ? 'PRODUCTION_HALL' : name === 'conference-room' ? { 5: 'MULTIPURPOSE_ROOM', 7: 'LECTURE_HALL' }[use] : name === 'service-room' ? [6, 8, 9, 13, 14, 15, 16, 17, 19, 23, 24, 25, 26, 27, 28].includes(Number(use)) ? 'SERVICE_ROOM' : undefined : names[name]
  const taught = cases('rooms-and-lamps-of-other-uses').filter(({ given: g }) => ['4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28'].includes(g.Usage_number) && g.calculation !== 'Th-B' && g.type_local.every(name => typeIn(g.Usage_number, name)))
  it.each(taught.map(one => [one.id, one]))('of teaching, restaurants, canteens and sports halls have the power, the factor and the light of %s', (_, { given: g, expect: wanted }) => {
    const use = Number(g.Usage_number)
    g.type_local.forEach((name, i) => {
      const type = typeIn(use, name)
      // The method fixes the lamps of a bedroom (AMB-672).
      const lamps = type === 'BEDROOM' && use !== 20 ? requireLamps({ id: 'a', type }, use, 'test') : { powerWPerM2: g.P_ecl_tot_projet[i], presenceControl: g.Gest_ecl_projet[i] }
      if (wanted.P_ecl_tot) expect(lampPowerIn({ type }, lamps)).toBeCloseTo(wanted.P_ecl_tot[i], 9)
      if (wanted.C1) expect(lampFactorsOf(use, type)[lamps.presenceControl]).toBeCloseTo(wanted.C1[i], 9)
      expect(roomsOf(use, undefined, 'test')[type].eiRefLux).toBe(wanted.E_iref[i])
    })
  })
  it('compares all kinds of rooms of teaching, restaurants, canteens and sports halls', () => {
    expect(new Set(taught.flatMap(({ given: g }) => g.type_local.map(name => `${g.Usage_number} ${name}`))).size).toBe(6 + 9 + 8 + 2 * 4 + 6 + 8 + 4 * 3 + 6 + 7 + 6 + 3 + 5 + 3 + 3 + 5 + 4 + 6 + 7 + 6 + 2 * 6)
  })

  // A case has the numbers of a room and not its name, so it is one of these rooms with one of these controls, or none.
  // With a hall of large volume they are the rooms of a sports hall, and that one is the hall. The library refuses evenly spread roof windows whose light does not reach all of it (AMB-502).
  const kindsOf = use => Object.entries(roomsOf(use, undefined, 'test')).flatMap(([type, { eiRefLux: lux }]) => lampFactorsOf(use, type).map((C1, presenceControl) => ({ type, C1, presenceControl, lux })))
  const kinds = { 3: kindsOf(3), 25: kindsOf(25) }, useOf = ({ grand_volume: large }) => large.includes('yes') ? 25 : 3
  const lit = cases('artificial-lighting-of-other-uses').map(one => ({ ...one, kinds: one.given.Ratio_local.map((_, i) =>
    kinds[useOf(one.given)].find(({ type, C1, lux }) => (type === 'SPORTS_HALL') === (one.given.grand_volume[i] === 'yes') && Math.abs(C1 - one.given.C1[i]) < 1e-9 && lux === one.given.E_iref[i])) }))
    .filter(({ given: g, kinds: found }) => found.every(Boolean) && (g.baies_type_1 === 'no' || g.grand_volume.every((large, i) => large === 'no' || g.Ratio_ecl_nat[i] === 1)) && Math.abs(g.Ratio_local.reduce((a, b) => a + b, 0) - 1) < 1e-9 &&
      found.every(({ presenceControl }, i) => g.P_ecl_aux[i] === 0 || presenceControl > 2 || Number(g.Grad_ecl[i]) > 1))
  it.each(lit.map(one => [one.id, one]))('use the electricity of %s', (_, { given: g, expect: wanted, kinds: found }) => {
    const locals = found.map(({ type, presenceControl }, i) => ({ id: String(i), type, areaRatio: g.Ratio_local[i], daylightAccessRatio: g.Ratio_ecl_nat[i],
      lamps: { powerWPerM2: g.P_ecl_tot[i], controlPowerWPerM2: g.P_ecl_aux[i], presenceControl, daylightControl: Number(g.Grad_ecl[i]), separateDaylightControl: g.Fr_Grad_ecl[i] === '2',
        ...(type === 'OFFICE' ? { desk: { illuminanceLux: 0, wattsPerM2PerLux: 1 } } : {}) } }))
    expect(g.A_gr * installedLampsWPerM2({ kind: 'COMPLETE_GROUP_AREA', locals }, useOf(g), { large: wanted.Einat_0 + wanted.Einat_1, others: wanted.Einat_2 }, g.I_ecl, 'test')).toBeCloseTo(wanted.C_ECL_GR, 6)
  })
  it('compares some electricity, in halls too', () => {
    expect(lit.length).toBeGreaterThan(20)
    expect(lit.filter(({ given }) => useOf(given) === 25).length).toBeGreaterThan(0)
  })
})

describe('water that evaporates in the stale air', () => {
  it.each(cases('evaporative-cooler-of-an-air-unit').filter(({ given }) => given.active === 1).map(one => [one.id, one]))('agrees on %s', (_, { given, expect: wanted }) => {
    const found = coolByEvaporation(given.theta_in, given.omega_in)
    expect(found.temperatureC).toBeCloseTo(wanted.theta_out, 6)
    expect(found.humidityKgPerKg).toBeCloseTo(wanted.omega_out, 9)
  })
  const pumps = cases('evaporative-cooler-of-an-air-unit').filter(({ given, expect: wanted }) => given.active === 1 && wanted.W_aux_adiab > 0)
  it('counts the electricity of the pump (Eq. 566)', () => {
    expect(pumps.length).toBeGreaterThan(5)
    for (const { id, given, expect: wanted } of pumps) expect(pumpOfHumidifierW(Math.abs(given.q_m) * (coolByEvaporation(given.theta_in, given.omega_in).humidityKgPerKg - given.omega_in)) / wanted.W_aux_adiab, id).toBeCloseTo(1, 6)
  })
})

describe('extra ventilation', () => {
  const when = { 1: 'SUMMER_NIGHTS', 2: 'NIGHTS', 3: 'SUMMER', 4: 'ALWAYS' }
  // One group with a unit of its own, or several on one unit (AMB-486).
  // The hours that Eq. 767 refuses are left out: the library takes any hours.
  const alone = cases('extra-ventilation').filter(({ given: g, expect: wanted }) => when[g.Is_rafnoc] && wanted !== 'refused')
  it.each(alone.map(one => [one.id, one]))('agrees on %s', (_, { given: g, expect: wanted }) => {
    const settings = part => ({ startHour: g[`hleg_deb_rafnoc_${part}`], endHour: g[`hleg_fin_rafnoc_${part}`], startsAboveC: g[`theta_sd_dec_rafnoc_${part}`], stopsBelowC: g[`theta_sd_arr_rafnoc_${part}`],
      smallestDifferenceK: g[`Dtheta_lim_rafnoc_${part}`], outdoorAboveC: g[`theta_ext_rafnoc_${part}`] })
    const found = extraVentilationRuns({ when: when[g.Is_rafnoc], summer: settings('ete'), restOfYear: settings('mis') },
      { legalHour: g.Hleg_deb, coolingSeason: g.Aut_fr_pro.every(own => own === 1), previousOperativeC: Math.max(...g.theta_op_1), externalAir: { temperature: g.theta_an } }, g.i_rafnoc_comm_1 === 1, Math.min(...g.theta_op_1))
    expect({ called: found.called, runs: found.runs }).toEqual({ called: wanted.i_rafnoc_comm === 1, runs: wanted.i_rafnoc_active === 1 })
  })
  it('compares some hours', () => expect(alone.length).toBeGreaterThan(150))
})

describe('the stale air of a unit', () => {
  const drawn = cases('stale-air-of-an-air-unit').filter(({ given: g, expect: wanted }) => g.calcul === 'first' && wanted.theta_lnc && wanted.theta_extr2 !== undefined && g.q_m_rep_cond < -1e-6 &&
    // Without flows under the smallest one that a fan warms, a group that takes more air than it loses, or recirculated air.
    g.q_m_rep_cond_g.every((flow, i) => flow < 0 && g.q_m_rep_spec_g[i] <= 0) && Math.abs(g.q_m_rep_cond - g.q_m_rep_cond_g.reduce((a, b) => a + b)) < 1e-12)
  it.each(drawn.map(one => [one.id, one]))('agrees on %s', (_, { given: g, expect: wanted }) => {
    const found = staleAirOf(g.q_m_rep_cond_g.map((flow, i) => ({ group: -g.q_m_rep_spec_g[i], fan: -flow, kgPerS: -flow, indoorC: g.theta_i_fin[i], humidity: g.omega_i_fin[i], aroundC: wanted.theta_lnc[i],
      conductance: g.A_cond_rep[i] * (1 - g.Ratfuitevc_rep[i]) / (g.R_rep[i] + 0.02) })), g.Pvent_rep)
    expect(found.staleC).toBeCloseTo(wanted.theta_extr2, 9)
    expect(found.humidity).toBeCloseTo(wanted.omega_extr2, 12)
  })
  it('compares units with several groups', () => expect(drawn.filter(({ given: g }) => g.theta_i_fin.length > 1).length).toBeGreaterThan(20))
})

describe('the flows through terminals and ducts', () => {
  const controls = { none: 'NONE', presence: 'PRESENCE', 'count-or-co2': 'COUNT_OR_CO2' }, excess = { default: 'DEFAULT', 'self-regulating': 'SELF_REGULATING' }
  const usual = cases('ventilation-flows-outside-homes').filter(({ given: g }) => g.i_rafnoc_active === 0 && Number.isInteger(g.I_vent) && g.q_spec_occ.length > 0)
  it.each(usual.map(one => [one.id, one]))('agrees on %s', (_, { given: g, expect: wanted }) => {
    const own = g.Is_surf_cond_def === '0'
    const { mechanical, unit } = prepareOfficeVentilation({ unit: {
      supply: side(g, own), extract: side(g, own), ductAmbientReductionFactor: 1, fans: { supply: { inUseW: 0, whenEmptyW: 0 }, extract: { inUseW: 0, whenEmptyW: 0 } },
      exchanger: 'NONE', evaporativeCooling: 'NONE', extraVentilation: 'NONE' }, extractOnly: [], airingByHand: 'NONE' }).advance({
      hour: 1, inUse: g.I_vent === 1, legalHour: 1, heatingSeason: false, coolingSeason: false, previousOperativeC: 20,
      externalAir: { temperature: 10, humidityRatio: 0.005, humidityRatioProvenance: 'test', density: 1.2 }, previousAir: { temperature: 20, humidityRatio: 0.007, density: 1.2 } })
    expect(unit.drawn.group).toBeCloseTo(Math.abs(wanted.q_spec), 5)
    expect(unit.drawn.fan).toBeCloseTo(Math.abs(wanted.q_cond), 5)
    expect(mechanical.extractFlow).toBeCloseTo(Math.abs(wanted.q_spec), 5)
  })
  it('compares some flows', () => expect(usual.length).toBeGreaterThan(20))
  function side (g, own) {
    return { terminals: g.q_spec_occ.map((flowInUse, i) => ({ id: String(i), flowInUse, flowWhenEmpty: g.q_spec_inocc[i], control: controls[g.regulation[i]] ?? g.Crdbnr_eval[i], excess: excess[g.composants[i]] ?? g.Cdep_eval[i] })),
      ducts: { leakageClass: g.Cletres === 'DEF' ? 'DEFAULT' : g.Cletres, areaM2: own ? g.A_cond_projet : 'DEFAULT', shareInHeatedVolume: own ? g.Ratfuitevc_projet : 'DEFAULT', resistanceM2KPerW: 0.6 } }
  }
})

describe('an air handling unit that blows air from the rooms in again (AMB-587)', () => {
  const inUse = ({ i_rafnoc_active, neutre_g }) => i_rafnoc_active === 0 && neutre_g.every(own => own === 0), sum = values => values.reduce((a, b) => a + b, 0)
  const fresh = cases('fresh-air-of-an-air-handling-unit').filter(({ given: g }) => g.calcul === 'first' && inUse(g) && g.Aut_adiab === 0 && sum(g.q_m_rep_cond_g) < 0 &&
    // At its full flow, as the units of type 2 are when they run.
    sum(g.q_m_sou_cond_g) > 0 && g.q_m_sou_cond_g.every((flow, i) => Math.abs(flow - g.q_m_sou_plein_g[i]) < 1e-9))
  it.each(fresh.map(one => [one.id, one]))('takes the fresh air of %s', (_, { given: g, expect: wanted }) => {
    const blownKgPerS = sum(g.q_m_sou_cond_g), indoorC = sum(g.theta_i_fin.map((own, i) => own * g.q_m_rep_cond_g[i])) / sum(g.q_m_rep_cond_g)
    const found = freshAirOf({ control: g.Type_regul_AN === 'standard' ? 'STANDARD' : 'OPTIMISED', leastFreshAirUpToC: g.T_ENC, allFreshAirAtC: g.T_ENF },
      { blownKgPerS, leastKgPerS: sum(g.q_m_sou_cond_g.map((flow, i) => flow * g.Taux_AN_min[i])), outdoorC: g.theta_an, indoorC, occupied: g.occupied === 1 })
    expect(found).toBeCloseTo(wanted.q_m_air_neuf, 9)
  })
  const unitWith = (supply, extract) => prepareOfficeVentilation({ unit: { supply, extract, ductAmbientReductionFactor: 1, fans: { supply: { inUseW: 0, whenEmptyW: 0 }, extract: { inUseW: 0, whenEmptyW: 0 } }, exchanger: 'NONE',
    evaporativeCooling: 'NONE', extraVentilation: 'NONE', recirculation: { control: 'STANDARD', leastFreshAirUpToC: 10, allFreshAirAtC: 18 } }, extractOnly: [], airingByHand: 'NONE' })
  const now = changes => ({ hour: 1, inUse: true, legalHour: 1, heatingSeason: false, coolingSeason: false, previousOperativeC: 20, externalAir: { temperature: 5, humidityRatio: 0.005, humidityRatioProvenance: 'test', density: 1.2 },
    previousAir: { temperature: 20, humidityRatio: 0.007, density: 1.2 }, ...changes })
  const flows = cases('air-handling-unit-flows').filter(({ given: g }) => g.Isouf === '1' && g.recyclage === 'yes' && Number.isInteger(g.I_vent) && sum(g.q_souffle_CH) > 0 && g.q_rafnoc === 0)
  it.each(flows.map(one => [one.id, one]))('moves the air of %s', (_, { given: g, expect: wanted }) => {
    const own = g.Is_surf_cond_def === '0', side = { terminals: g.q_souffle_CH.map((flowInUse, i) => ({ id: String(i), flowInUse, flowWhenEmpty: g.q_souffle_ZN_inocc[i], freshFlowInUse: g.q_souffle_ZN_occ[i], control: 'NONE', excess: g.composants[i] === 'default' ? 'DEFAULT' : g.composants[i] === 'self-regulating' ? 'SELF_REGULATING' : g.Cdep_eval[i] })),
      ducts: { leakageClass: g.Cletres === 'DEF' ? 'DEFAULT' : g.Cletres, areaM2: own ? g.A_cond_projet : 'DEFAULT', shareInHeatedVolume: own ? g.Ratfuitevc_projet : 'DEFAULT', resistanceM2KPerW: 0.6 } }
    const { unit } = unitWith(side, side).advance(now({ inUse: g.I_vent === 1 })), [group, fan] = g.I_vent === 1 ? ['q_spec_CH', 'q_cond_CH'] : ['q_spec_ZN', 'q_cond_ZN']
    expect(unit.blown.group).toBeCloseTo(wanted[group], 5)
    expect(unit.blown.fan).toBeCloseTo(wanted[fan], 5)
    if (g.I_vent === 1 && unit.blown.fan > 0) expect(unit.freshShare).toBeCloseTo(Math.min(1, wanted.Taux_AN_min), 9)
  })
  const hours = cases('hours-of-an-air-handling-unit').filter(({ given: g }) => Number.isInteger(g.I_vent) && Number.isInteger(g.I_vent_1))
  it.each(hours.map(one => [one.id, one]))('runs in the hour of %s', (_, { given: g, expect: wanted }) => {
    const terminal = { id: 'one', flowInUse: 1000, flowWhenEmpty: 0, control: 'NONE', excess: 1 }, ducts = { leakageClass: 'A', areaM2: 0, shareInHeatedVolume: 1, resistanceM2KPerW: 1 }
    const machine = unitWith({ terminals: [{ ...terminal, freshFlowInUse: 300 }], ducts }, { terminals: [terminal], ducts })
    machine.advance(now({ inUse: g.I_vent_1 > 0 }))
    const { unit } = machine.advance(now({ hour: 2, inUse: g.I_vent > 0, restarting: g.i_relance_gr.some(own => own > 0), neededBefore: [...g.Q_sys_ch_1, ...g.Q_sys_fr_1].some(own => own !== 0) }))
    expect(unit.blown.group).toBe(1000 * wanted.in_use)
  })
  it('compares many hours', () => expect([fresh, flows, hours].map(({ length }) => length > 25)).toEqual([true, true, true]))
})

describe('an air handling unit whose flow follows the temperature of the rooms (AMB-595)', () => {
  const steers = cases('flows-of-an-air-handling-unit').filter(({ given: g }) => g.type_centrale === '4' && g.type_ete !== 'none' && g.Aut_adiab === 1 && g.in_use === 1 && g.i_rafnoc_active === 0)
  it.each(steers.map(one => [one.id, one]))('moves the air of %s', (_, { given: g, expect: wanted }) => {
    const temperatures = { roomsC: g.theta_s, roomsBeforeC: g.theta_s_1, baseC: Math.max(22, g.theta_i_base), by: { startsAfterK: g.delta_i1, overK: g.delta_i2 } }
    g.theta_i_fin.forEach((_own, i) => {
      const flow = (least, full, before, density) => steeredFlow({ least: density * Math.abs(least) / 3600, full: density * Math.abs(full) / 3600, before: Math.abs(before), ...temperatures })
      expect(flow(g.q_souZN_cond[i], g.q_souCH_cond[i], g.q_m_sou_cond_1[i], g.rho_air_souffle_1[i])).toBeCloseTo(wanted.q_m_sou_cond_g[i], 9)
      expect(flow(g.q_repZN_cond[i], g.q_repCH_cond[i], g.q_m_rep_cond_1[i], wanted.rho_i_fin[i])).toBeCloseTo(-wanted.q_m_rep_cond_g[i], 9)
    })
  })
  const fans = cases('fans-of-an-air-handling-unit').filter(({ given: g }) => g.type_centrale === '4' && g.regle === 1 && g.in_use === 1 && g.i_rafnoc_active === 0), sum = values => values.reduce((a, b) => a + b, 0)
  it.each(fans.map(one => [one.id, one]))('has the power of %s', (_, { given: g, expect: wanted }) => {
    const volume = (flows, densities) => 3600 * sum(flows.map((flow, i) => Math.abs(flow) / densities[i]))
    expect(steeredPower(g.Pvent_sou_ZN_occ, g.Pvent_sou_CH, volume(g.q_m_sou_cond_g, g.rho_air_souffle_1), sum(g.q_souZN_cond), sum(g.q_souCH_cond))).toBeCloseTo(wanted.Pvent_sou, 6)
    expect(steeredPower(g.Pvent_rep_ZN_occ, g.Pvent_rep_CH, volume(g.q_m_rep_cond_g, g.rho_i_fin), -sum(g.q_repZN_cond), -sum(g.q_repCH_cond))).toBeCloseTo(wanted.Pvent_rep, 6)
  })
  it('compares many hours', () => expect([steers, fans].map(({ length }) => length > 40)).toEqual([true, true]))
})
