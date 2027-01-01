// Balanced ventilation in homes from a study file: what is read, one hour by hand, and what is refused. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeGroups, importRseeSummer, simulate, simulateGroups, siteOf, teachingClimate, withComfortProfile, withEnergyProfile } from 'libthbce2020'
import { calculateDhDoubleFlowHour } from '../dist/method/core/ventilation/dh-double-flow.js'
import { calculateDhSingleFlowExtractionHour } from '../dist/method/core/ventilation/dh-single-flow.js'
import { createInternalAirState, createWeatherExternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { loadFast } from '../fast/index.js'
import { compareCep } from '../fast/bridge/test/compare-cep.js'
import { codes, component, extracted, flatsInGroups, heatedByGas, heatersOf, leaves, onNetwork, replaced, run, sharedGas, sharedPump, study } from './rsee-homes.js'

const exchanger = { Type_Echangeur: 1, Certificat_Efficacite_Echangeur: 2, Epsilon: 0.85, P_elec_ech: 3, Is_ByPass: 1, T_ext_bp_hiver: 12, T_int_bp_hiver: 23, T_ext_bp_ete: 14, T_int_bp_ete: 22 }
const outlet = (index, side, base, peak, more = {}, unit = 1) => `<Bouche_Conduit>${leaves({ Index: index, Type_Bouche_Conduit: side === 'souf' ? 1 : 0, Cdep: 2, Cdep_Value: 1.1, ['valeur_surface_conduit_' + side]: 1, ['A_cond_' + side]: 8,
  Classe_Etancheite: 1, Ratfuitevc: 0.75, Type_Regul_Res: 0, ['R_' + side]: 1.2, [`Qv_${side}_base`]: base, [`Qv_${side}_pointe`]: peak, Id_Systeme_Mecanique: unit, ...more })}<Emetteur_Collection/></Bouche_Conduit>`
const unit = (index, more = {}, networks = '') => `<Ventilation_Mecanique>${leaves({ Index: index, Type_Ventilation_Mecanique: 1, ...exchanger, Pvent_base_souf: 20, Pvent_pointe_souf: 32, Pvent_base_rep: 18, Pvent_pointe_rep: 30, ...more })}<Distribution_CTA_Chaud_Collection>${networks}</Distribution_CTA_Chaud_Collection></Ventilation_Mecanique>`
/** A study with these outlets and units and without air inlets. */
const aired = (xml, outlets, units) => [['Bouche_Conduit_Collection', outlets], ['Ventilation_Mecanique_Collection', units], ['Entree_Air_Collection', []]]
  .reduce((text, [name, inside]) => replaced(text, new RegExp(`<${name}>.*</${name}>`, 's'), `<${name}>${inside.join('')}</${name}>`), xml)
const pair = (more = {}, own = 1, scale = 1) => [outlet(2 * own - 1, 'souf', 90 * scale, 120 * scale, more, own), outlet(2 * own, 'rep', 90 * scale, 120 * scale, more, own)]
const house = (unitMore = {}, outletMore = {}) => aired(study(1), pair(outletMore), [unit(1, unitMore)])
const systemOf = declaration => component(declaration, 'ventilation').system

describe('the balanced ventilation of one house', () => {
  const { declaration, summer, blockers, approximated } = importRseeEnergy(house())

  it('is read with its flows, ducts, fans, exchanger and bypass', () => {
    expect([summer.blockers, blockers]).toEqual([[], []])
    expect(codes(summer.mapped)).toContain('BALANCED_VENTILATION')
    expect(codes(summer.approximated)).toEqual(expect.arrayContaining(['BALANCED_CODES', 'LEAKAGE_CLASS', 'PEAK_DURATION_CODE']))
    expect(codes([...summer.approximated, ...approximated])).not.toContain('AIR_UNIT_IN_WINTER')
    expect(declaration.actualEquipment.ventilation).toBe('FIXED_DOUBLE_FLOW')
    const { supply, extract, fans, exchanger: read } = systemOf(declaration)
    // 14 hours at 120 m³/h and 154 at 90 make 92.5. The fans: 21 and 19 W.
    expect(supply).toMatchObject({ direction: 'SUPPLY', leakageClass: 'B', overrun: { evaluated: expect.closeTo(1.1, 12) }, outsideDuctResistanceM2KPerW: 1.2, ducts: { area: 8, heatedVolumeLeakageFraction: 0.75 } })
    for (const side of [supply, extract]) expect([side.baseFlow, side.peakFlow]).toEqual([expect.closeTo(92.5, 10), expect.closeTo(92.5, 10)])
    expect(fans).toMatchObject({ supplyBaseW: 21, supplyPeakW: 21, extractBaseW: 19, extractPeakW: 19 })
    expect(read).toMatchObject({ efficiencyStatus: 'CERTIFIED', efficiency: 0.85, electricalPowerW: 3, frostProtection: 'NONE',
      bypass: { kind: 'TEMPERATURE_CONTROLLED', heatingOutdoorThreshold: 12, heatingIndoorThreshold: 23, otherOutdoorThreshold: 14, otherIndoorThreshold: 22 } })
  })

  it('warms the fresh air as Annexe III does, in an hour by hand', () => {
    // 5 °C outdoors, 20 °C indoors, both flows 101.75 m³/h with the excess of 1.1. The ducts leak 3600 × 0.009e-3 × 8 × 80^0.667 m³/h (Eq. 419), and 2 m² of each lie outside.
    const leak = 3600 * 0.009e-3 * 8 * 80 ** 0.667, flow = 1.1 * 92.5 + leak, perKelvin = 1006 * 1.2 * flow / 3600, ducts = Math.exp(-2 / 1.22 / perKelvin)
    // The stale air: a quarter of the leaks comes in at 5 °C (Eq. 470), then the duct (Eq. 469) and the fan (Eq. 474).
    const stale = 5 + (20 - 15 * 0.25 * leak / flow - 5) * ducts + 0.8 * 19 / perKelvin
    const fresh = 5 + (0.85 * (stale - 5) + 0.8 * 21 / perKelvin) * ducts
    const hour = calculateDhDoubleFlowHour(systemOf(declaration), { hour: 1, groupId: systemOf(declaration).groupId, heatingAuthorized: true,
      externalAir: createWeatherExternalAirState({ hour: 1, temperature: 5, humidityRatio: 0.004 }), previousGroup: { endHour: 0, air: createInternalAirState(20, 0.006) },
      previousSupply: { endHour: 0, densityConvention: 'annex-iii-6.3-dry-20c', density: 1.2 } })
    expect(hour.supplyAir.temperature).toBeCloseTo(fresh, 9)
    expect(fresh).toBeGreaterThan(16.5)
    expect(hour.diagnostics).toMatchObject({ temperatureBypass: false, exchangerElectricityWh: 3, fanElectricityWh: 40 })
  })

  it('gives DH and Cep, with the electricity of both fans and less heating than without an exchanger', async () => {
    const [own, without] = await Promise.all([declaration, importRseeEnergy(house({ Type_Echangeur: 0, Is_ByPass: 0 })).declaration].map(run))
    for (const result of [own, without]) expect([result.dh.status, result.cep.status]).toEqual(['computed', 'computed'])
    expect(own.cep.value).toBeLessThan(without.cep.value - 5)
  }, 120000)

  it('is the same in the fast calculation', async () => {
    const { library, refused, ledResult, first } = await compareCep(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), 1e-6)
    expect([library ?? refused, first]).toEqual([undefined, undefined])
    expect(ledResult).toBeLessThan(1e-6)
  }, 60000)

  it('has its ducts outside in the unheated space of the unit, or in the open air', () => {
    expect(systemOf(declaration).ductAmbientReductionFactor).toBe(1)
    const [, space] = house().match(/<Espace_Tampon_Non_Solarise><Index>(\d+)</), [, factor] = house().match(/<b_et_ns>([\d.]+)</)
    expect(systemOf(importRseeSummer(house({ Id_Et: space })).declaration).ductAmbientReductionFactor).toBe(Number(factor))
  })

  it('is refused with the number of an unheated space that the building does not have, and nothing is assumed', () => {
    const lost = house({ Id_Et: 99 }), summer = importRseeSummer(lost), energy = importRseeEnergy(lost)
    for (const read of [summer, energy]) {
      expect(read.declaration).toBeUndefined()
      expect(read.blockers).toEqual([expect.objectContaining({ code: 'VENTILATION_SPACE_MISSING', spaces: [99] })])
    }
    const two = importRseeSummer(aired(study(2), [...pair({}, 1), ...pair({}, 2)], [unit(1, { Id_Et: 99 }), unit(2, { Id_Et: 98 })]))
    expect(two.blockers.map(({ code, spaces }) => [code, spaces])).toEqual([['VENTILATION_SPACE_MISSING', [98, 99]]])
    // A sunlit space with that number is there, but it has no fixed factor.
    const sunlit = lost.replace('</Espace_Tampon_Collection>', '<Espace_Tampon_Solarise><Index>99</Index></Espace_Tampon_Solarise></Espace_Tampon_Collection>')
    expect(codes(importRseeSummer(sunlit).blockers)).toEqual(['BALANCED_VALUES'])
  })

  it('does not feed a heat pump on extracted air', () => {
    const { summer: ownDh, blockers: found } = importRseeEnergy(aired(study(1, { water: extracted }), pair(), [unit(1)]))
    expect([codes(ownDh.blockers), codes(found)]).toEqual([[], ['EXTRACTED_AIR_BALANCED']])
  })

  it('takes the default ducts of a house: 0.05 m² for each m² on each side (Eqs. 421 and 422)', () => {
    const { declaration: usual } = importRseeSummer(house({}, { valeur_surface_conduit_souf: 0, valeur_surface_conduit_rep: 0, A_cond_souf: 0, A_cond_rep: 0 }))
    const { supply, extract } = systemOf(usual)
    expect([supply.ducts.area, extract.ducts.area]).toEqual([expect.closeTo(5, 10), expect.closeTo(5, 10)])
  })

  it('takes the printed excess of Tableau 58', () => {
    const { declaration: usual, approximated: notes } = importRseeSummer(house({}, { Cdep: 1, Cdep_Value: 0 }))
    expect(systemOf(usual).supply.overrun).toBe('CERTIFIED_AUTOREGULATING')
    expect(notes.find(({ code }) => code === 'OVERRUN_LINE').count).toBe(2)
  })

  it('leaves the rest that works in winter out of DH, and refuses Cep (AMB-433)', async () => {
    const plain = (await run(importRseeSummer(house()).declaration)).dh.value
    // A coil without its network is one of them: nothing says where its heat comes from.
    for (const part of ['Is_Prechaud', 'Is_Antigel', 'Is_ChaudHR', 'Type_Humidification']) {
      const read = importRseeEnergy(house({ [part]: 1 }))
      expect(codes(read.summer.approximated), part).toContain('AIR_UNIT_IN_WINTER')
      expect([codes(read.summer.blockers), codes(read.blockers), read.declaration], part).toEqual([[], ['AIR_UNIT_COIL'], undefined])
    }
    expect((await run(importRseeSummer(house({ Is_Prechaud: 1 })).declaration)).dh.value).toBe(plain)
  }, 60000)

  it.each([
    ['extra ventilation against heat', { Is_Rafnoc: 1 }, {}, 'BALANCED_PART'], ['a cooling coil', { Is_Prefroid: 1 }, {}, 'BALANCED_PART'], ['evaporation in the stale air', { Type_Humidification_Ete: 2 }, {}, 'BALANCED_PART'],
    ['an exchanger in detail', { Type_Echangeur: 2 }, {}, 'BALANCED_PART'], ['a ground heat exchanger', { Id_Puits_Climatique: 1 }, {}, 'BALANCED_PART'], ['an active flow of an air handling unit', {}, { Qv_souf_CH: 50 }, 'BALANCED_PART'],
    ['no efficiency', { Epsilon: 0 }, {}, 'BALANCED_VALUES'], ['an efficiency in percent', { Epsilon: 85 }, {}, 'BALANCED_VALUES'], ['an unknown status', { Certificat_Efficacite_Echangeur: 3 }, {}, 'BALANCED_VALUES'],
    ['an unknown bypass', { Is_ByPass: 2 }, {}, 'BALANCED_VALUES'], ['no resistance of ducts outside', {}, { R_souf: '' }, 'BALANCED_VALUES'], ['an outlet without its unit', {}, { Id_Systeme_Mecanique: 7 }, 'BALANCED_VALUES'],
    ['no excess', {}, { Cdep_Value: 0 }, 'BALANCED_VALUES']
  ])('is refused with %s', (_, unitMore, outletMore, code) => {
    const { blockers: found, declaration: none } = importRseeSummer(house(unitMore, outletMore))
    expect([codes(found), none]).toEqual([[code], undefined])
  })

  it('is refused without a supply, with air inlets, and beside extraction', () => {
    expect(codes(importRseeSummer(aired(study(1), [pair()[1]], [unit(1)])).blockers)).toEqual(['BALANCED_VALUES'])
    const inlet = `<Entree_Air_Collection><Entree_Air>${leaves({ Index: 1, Type_entree_air: 0, Module: 20, R_f: 1 })}</Entree_Air></Entree_Air_Collection>`
    expect(codes(importRseeSummer(replaced(house(), '<Entree_Air_Collection></Entree_Air_Collection>', inlet)).blockers)).toEqual(['BALANCED_PART'])
    const beside = aired(study(1), [...pair(), outlet(3, 'rep', 30, 30, {}, 2)], [unit(1), unit(2, { Type_Ventilation_Mecanique: 0 })])
    expect(codes(importRseeSummer(beside).blockers)).toEqual(['VENTILATION_SYSTEM'])
  })
})

describe('the electric coils of balanced ventilation (AMB-435, AMB-436)', () => {
  const both = { Is_Prechaud: 1, T_ex_prechaud: 15, T_cons_prechaud: 19, Is_Antigel: 1, T_sec_h_rep_LIM: 5 }
  const network = (index, services, more = {}) => `<Distribution_CTA_Chaud>${leaves({ Index: index, Type_2nd: 0, Id_Gen: 9, Is_Prechaud: 0, Is_Antigel: 0, Is_ChaudHR: 0, ...services, ...more })}</Distribution_CTA_Chaud>`
  const heater = heatersOf(9, 1, 2), withHeater = (xml, generation = heater) => replaced(xml, '</Generation_Collection>', generation + '</Generation_Collection>')
  const coiled = (more = both, networks = network(1, { Is_Prechaud: 1, Is_Antigel: 1 }), generation = heater) => withHeater(aired(study(1), pair(), [unit(1, more, networks)]), generation)
  const read = importRseeEnergy(coiled()), system = systemOf(read.declaration)
  const hourOf = (outdoorC, { indoorC = 20, heatingAuthorized = true, of = system } = {}) => calculateDhDoubleFlowHour(of, { hour: 1, groupId: of.groupId, heatingAuthorized,
    externalAir: createWeatherExternalAirState({ hour: 1, temperature: outdoorC, humidityRatio: 0.002 }), previousGroup: { endHour: 0, air: createInternalAirState(indoorC, 0.006) },
    previousSupply: { endHour: 0, densityConvention: 'annex-iii-6.3-dry-20c', density: 1.2 } })

  it('are read, and their generator is not taken for the heating of the rooms', () => {
    expect([read.summer.blockers, read.blockers]).toEqual([[], []])
    expect(codes(read.mapped)).toContain('ELECTRIC_AIR_COIL')
    expect(codes(read.approximated)).not.toEqual(expect.arrayContaining(['AIR_UNIT_IN_WINTER']))
    expect([system.exchanger.frostProtection, system.exchanger.exhaustFrostLimit, system.extras.preheating]).toEqual(['ELECTRIC_COIL', 5, { kind: 'ELECTRIC_COIL', outdoorBelowC: 15, supplyC: 19 }])
    const without = importRseeEnergy(house()).declaration.installation.components, own = read.declaration.installation.components
    expect(own.filter(({ id }) => id !== 'ventilation')).toEqual(without.filter(({ id }) => id !== 'ventilation'))
  })

  it('warm the fresh air before and behind the exchanger, in an hour by hand', () => {
    // −10 °C outdoors and 20 °C indoors, with the flows, ducts and fans of the hour by hand above.
    const leak = 3600 * 0.009e-3 * 8 * 80 ** 0.667, flow = 1.1 * 92.5 + leak, perKelvin = 1006 * 1.2 * flow / 3600, ducts = Math.exp(-2 / 1.22 / perKelvin)
    const stale = -10 + (20 - 30 * 0.25 * leak / flow + 10) * ducts + 0.8 * 19 / perKelvin
    // Eq. 506: the exchanger takes 85 % of the difference, and the stale air may fall to 5 °C.
    const coldest = stale - (stale - 5) / 0.85, behind = coldest + 0.85 * (stale - coldest) + 0.8 * 21 / perKelvin
    const hour = hourOf(-10)
    expect(coldest).toBeGreaterThan(1)
    expect(hour.coils.frostWh).toBeCloseTo(perKelvin * (coldest + 10), 8)
    expect(hour.coils.preheatingWh).toBeCloseTo(perKelvin * (19 - behind), 8)
    expect(hour.supplyAir.temperature).toBeCloseTo(-10 + 29 * ducts, 9)
    expect(hour.diagnostics.rejectedTemperatureC).toBeCloseTo(5, 10)
  })

  it('rest outside the heating season, in mild weather, and the first one while the bypass is open', () => {
    const none = { frostWh: 0, preheatingWh: 0 }, plain = systemOf(importRseeEnergy(house()).declaration)
    expect(hourOf(-10, { heatingAuthorized: false }).coils).toEqual(none)
    expect(hourOf(-10, { heatingAuthorized: false }).supplyAir).toEqual(hourOf(-10, { heatingAuthorized: false, of: plain }).supplyAir)
    // At 15 °C outdoors, not below it, the second coil is off (p. 381).
    expect(hourOf(15, { indoorC: 18 }).coils).toEqual(none)
    const open = hourOf(13, { indoorC: 24 })
    expect([open.diagnostics.temperatureBypass, open.coils.frostWh]).toEqual([true, 0])
    expect(open.coils.preheatingWh).toBeGreaterThan(0)
    expect(hourOf(-10, { of: plain }).coils).toBeUndefined()
  })

  it('count as electricity for heating, and leave the heaters less to do', async () => {
    const climate = teachingClimate(siteOf(read.declaration))
    // Without the coils the exchanger would stop in frost (AMB-168). One that goes on shows what the coils do.
    const without = compileDeclaration(importRseeEnergy(house()).declaration, climate), goesOn = withComfortProfile(withEnergyProfile(without, 'hypotheses:frost'), 'hypotheses:frost')
    const [own, plain, stops] = await Promise.all([compileDeclaration(read.declaration, climate), goesOn, without].map(study => simulate(study, { indicators: ['dh', 'cep'], hours: 'all' })))
    expect([own.dh.status, own.cep.status]).toEqual(['computed', 'computed'])
    const fast = await loadFast(), study = compileDeclaration(read.declaration, climate)
    expect(fast.dh(study).dh).toBeCloseTo(own.dh.value, 2)
    // The heat of the coils counts in the need that decides on the season (pp. 610, 656 and 1389). Without it the heating would stop earlier.
    expect(Math.abs(fast.cep(study).cep - own.cep.value)).toBeLessThan(2e-3)
    // An electric heater turns each Wh into heat, so what is left of the electricity for heating is that of the coils.
    const coilsOf = ({ ventilationCoils: { frostWh, preheatingWh } }) => frostWh + preheatingWh, sum = (rows, of) => rows.reduce((total, row) => total + of(row), 0), rooms = row => row.services.heating.suppliedWh
    for (const row of own.hours.energy) if (Math.abs(row.electricityWh.heating - rooms(row) - coilsOf(row)) > 1e-6) throw new Error('hour ' + row.hour)
    const coils = sum(own.hours.energy, coilsOf), saved = sum(plain.hours.energy, rooms) - sum(own.hours.energy, rooms)
    expect(coils).toBeGreaterThan(100000)
    expect(stops.cep.value).toBeGreaterThan(plain.cep.value + 1)
    // The rooms need less from the heaters, but not by all of it: the air is also warm when they need nothing, and the ducts outside lose a part.
    expect(saved).toBeGreaterThan(0.6 * coils)
    expect(saved).toBeLessThan(coils)
    expect(own.cep.value - plain.cep.value).toBeCloseTo(2.3 * (coils - saved) / 1000 / 100, 2)
    // The coils rest in summer (AMB-433).
    expect(own.dh.value).toBeCloseTo(plain.dh.value, 4)
  }, 120000)

  it('are the same with a unit for each home and with one for all', async () => {
    const networks = network(1, { Is_Prechaud: 1, Is_Antigel: 1 })
    const each = importRseeEnergy(withHeater(aired(study(2), [...pair(), ...pair({}, 2)], [unit(1, both, networks), unit(2, both, networks)])))
    const all = importRseeEnergy(withHeater(aired(study(2), pair({ A_cond_souf: 16, A_cond_rep: 16 }, 1, 2), [unit(1, { ...both, Pvent_base_souf: 40, Pvent_pointe_souf: 64, Pvent_base_rep: 36, Pvent_pointe_rep: 60, P_elec_ech: 6 }, networks)])))
    const [first, second] = await Promise.all([each, all].map(({ declaration }) => run(declaration)))
    expect(second.cep.value).toBeCloseTo(first.cep.value, 6)
    const unlike = importRseeEnergy(withHeater(aired(study(2), [...pair(), ...pair({}, 2)], [unit(1, both, networks), unit(2, { ...both, T_cons_prechaud: 17 }, networks)])))
    expect([codes(unlike.summer.blockers), codes(unlike.blockers)]).toEqual([[], ['AIR_UNIT_COIL']])
  }, 120000)

  it.each([['gas boilers', () => heatedByGas(2), false], ['a shared boiler', () => sharedGas(2), false], ['a heat network', () => onNetwork(2), true], ['shared heat pumps', () => sharedPump(2), false]])('use electricity beside %s', async (_, xml, only) => {
    const plant = networks => importRseeEnergy((networks ? withHeater : text => text)(aired(xml(), pair({ A_cond_souf: 16, A_cond_rep: 16 }, 1, 2), [unit(1, { ...(networks ? both : {}), Pvent_base_souf: 40 }, networks)])))
    const found = [plant(network(1, { Is_Prechaud: 1, Is_Antigel: 1 })), plant('')]
    expect(found.map(({ blockers }) => codes(blockers))).toEqual([[], []])
    const [own, without] = await Promise.all(found.map(({ declaration }) => simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['cep'], hours: 'all' })))
    const yearOf = (report, of) => report.hours.energy.reduce((total, row) => total + of(row), 0), coils = yearOf(own, ({ ventilationCoils: { frostWh, preheatingWh } }) => frostWh + preheatingWh), electricity = row => row.electricityWh.heating
    expect(coils).toBeGreaterThan(100000)
    // The network needs no electricity for its heat. Boilers and heat pumps use less than before, because the rooms ask for less.
    if (only) expect(yearOf(own, electricity) - yearOf(without, electricity)).toBeCloseTo(coils, 3)
    else expect([yearOf(own, electricity) > coils, yearOf(own, electricity) - coils < yearOf(without, electricity)]).toEqual([true, true])
    expect(yearOf(own, row => row.usefulHeatingWh)).toBeLessThan(yearOf(without, row => row.usefulHeatingWh))
  }, 120000)

  it('may hang on the electric heaters of the rooms, or on a network each', () => {
    const shared = importRseeEnergy(coiled(both, network(1, { Is_Prechaud: 1, Is_Antigel: 1 }, { Id_Gen: 1 }), ''))
    expect(shared.declaration).toEqual(read.declaration)
    expect(importRseeEnergy(coiled(both, network(1, { Is_Prechaud: 1 }) + network(2, { Is_Antigel: 1 }))).declaration).toEqual(read.declaration)
  })

  it('takes a frost limit of 0 °C for no value without a coil, and then has that of Tableau 62 (AMB-168)', () => {
    const limits = [0, 3].map(T_sec_h_rep_LIM => systemOf(importRseeEnergy(house({ T_sec_h_rep_LIM })).declaration).exchanger.exhaustFrostLimit)
    expect(limits).toEqual([5, 3])
  })

  it('has a note for a frost limit of 0 °C with a coil, which may be no value', () => {
    const zero = importRseeEnergy(coiled({ ...both, T_sec_h_rep_LIM: 0 }))
    expect(codes(zero.approximated)).toContain('FROST_LIMIT_ZERO')
    expect(systemOf(zero.declaration).exchanger.exhaustFrostLimit).toBe(0)
    expect(codes(read.approximated)).not.toContain('FROST_LIMIT_ZERO')
  })

  it.each([
    ['on hot water', both, [{ Type_2nd: 1 }]], ['on another machine', both, [{ Id_Gen: 20 }]], ['on a generation that is not there', both, [{ Id_Gen: 77 }]],
    ['without its network', both, [{ Is_Antigel: 0 }]], ['on two networks', both, [{}, {}]], ['without a temperature to reach', { ...both, T_cons_prechaud: 0 }, [{}]],
    ['without a frost limit', { ...both, T_sec_h_rep_LIM: '' }, [{}]], ['beside a humidifier', { ...both, Is_ChaudHR: 1, Type_Humidification: 1 }, [{}]]
  ])('stop Cep and not DH %s', (_, more, networks) => {
    const found = importRseeEnergy(coiled(more, networks.map((item, i) => network(i + 1, { Is_Prechaud: 1, Is_Antigel: 1 }, item)).join('')))
    expect([codes(found.summer.blockers), codes(found.blockers).includes('AIR_UNIT_COIL'), found.declaration]).toEqual([[], true, undefined])
    expect(codes(found.summer.approximated)).toContain('AIR_UNIT_IN_WINTER')
  })

  it('refuse a declaration without their temperatures', () => {
    for (const preheating of [undefined, { kind: 'ELECTRIC_COIL', outdoorBelowC: 15 }, { kind: 'WATER_COIL', outdoorBelowC: 15, supplyC: 19 }, { kind: 'ELECTRIC_COIL', outdoorBelowC: 15, supplyC: -1 }])
      expect(() => hourOf(0, { of: { ...system, extras: { ...system.extras, preheating } } })).toThrow('preheating')
    expect(() => hourOf(0, { of: { ...system, exchanger: { ...system.exchanger, frostProtection: 'BYPASS' } } })).toThrow('frost protection')
  })
})

describe('the balanced ventilation of several homes', () => {
  const homes = (usage, outlets, units) => importRseeEnergy(aired(study(2, { usage }), outlets, units))
  const alone = [...pair(), ...pair({}, 2)]

  it.each([['houses', 1], ['flats', 2]])('is the same with a unit for each and with one for all: %s', async (_, usage) => {
    const each = homes(usage, alone, [unit(1), unit(2)])
    const all = homes(usage, pair({ A_cond_souf: 16, A_cond_rep: 16 }, 1, 2), [unit(1, { Pvent_base_souf: 40, Pvent_pointe_souf: 64, Pvent_base_rep: 36, Pvent_pointe_rep: 60, P_elec_ech: 6 })])
    for (const read of [each, all]) expect([codes(read.summer.blockers), codes(read.blockers), codes(read.summer.approximated).includes('BALANCED_UNITS_OF_HOMES')]).toEqual([[], [], false])
    expect(systemOf(each.declaration).supply.baseFlow).toBeCloseTo(92.5, 10)
    const [first, second] = await Promise.all([each, all].map(({ declaration }) => run(declaration)))
    expect([first.dh.status, first.cep.status]).toEqual(['computed', 'computed'])
    expect(second.dh.value).toBeCloseTo(first.dh.value, 6)
    expect(second.cep.value).toBeCloseTo(first.cep.value, 6)
  }, 120000)

  it('is calculated for groups with a unit each, and not for a unit of two groups (Eq. 472)', async () => {
    const within = (unitOf, more, networks = '') => {
      let group = 0
      const outlets = flatsInGroups().replace(/<Bouche_Conduit_Collection>.*?<\/Bouche_Conduit_Collection>/gs, () => `<Bouche_Conduit_Collection>${pair({ Index: ++group, Id_Systeme_Mecanique: unitOf(group) }, unitOf(group)).join('')}</Bouche_Conduit_Collection>`)
      return importRseeGroups(replaced(replaced(outlets, '</Generation_Collection>', (networks && heatersOf(9, 1, 2)) + '</Generation_Collection>').replace(/<Entree_Air_Collection>.*?<\/Entree_Air_Collection>/gs, ''), /<Ventilation_Mecanique_Collection>.*<\/Ventilation_Mecanique_Collection>/s,
        `<Ventilation_Mecanique_Collection>${[...new Set([unitOf(1), unitOf(2)])].map(index => unit(index, more, networks)).join('')}</Ventilation_Mecanique_Collection>`)).zones[0]
    }
    const apart = within(group => group), climate = teachingClimate(siteOf(apart.energy[0].declaration))
    const { groups, cep } = await simulateGroups(apart.energy.map(item => compileDeclaration(item.declaration, climate)), { indicators: ['dh', 'cep'], ...apart.options })
    expect([...groups.map(({ dh }) => dh.status), cep.status]).toEqual(['computed', 'computed', 'computed'])
    // Electric coils of each group (AMB-435) hang on a generation of their own.
    const coil = `<Distribution_CTA_Chaud>${leaves({ Index: 1, Type_2nd: 0, Id_Gen: 9, Is_Prechaud: 1, Is_Antigel: 0, Is_ChaudHR: 0 })}</Distribution_CTA_Chaud>`
    const warmed = within(group => group, { Is_Prechaud: 1, T_ex_prechaud: 15, T_cons_prechaud: 19 }, coil)
    expect(warmed.energy.map(item => codes(item.blockers))).toEqual([[], []])
    const own = await simulateGroups(warmed.energy.map(item => compileDeclaration(item.declaration, climate)), { indicators: ['cep'], ...warmed.options })
    expect(own.cep.status).toBe('computed')
    expect(own.cep.value).not.toBe(cep.value)
    expect(within(() => 1).energy.map(({ summer }) => codes(summer.blockers))).toEqual([['BALANCED_PART'], ['BALANCED_PART']])
  }, 60000)

  it('is the mean of units with different flows, and refuses different exchangers or ducts', () => {
    const larger = [...pair(), ...pair({ A_cond_souf: 12, A_cond_rep: 12, Ratfuitevc: 0.5, Cdep_Value: 1.3 }, 2, 2)]
    const { declaration, summer } = homes(2, larger, [unit(1), unit(2, { Pvent_base_souf: 60, Pvent_pointe_souf: 60 })])
    expect(summer.approximated.find(({ code }) => code === 'BALANCED_UNITS_OF_HOMES').count).toBe(2)
    const { supply, fans } = systemOf(declaration)
    // 92.5 and 185 m³/h with 1.1 and 1.3. Of 20 m² of ducts, 2 and 6 lie outside. The fans use 21 and 60 W.
    expect(supply).toMatchObject({ baseFlow: expect.closeTo(138.75, 10), overrun: { evaluated: expect.closeTo((1.1 + 2 * 1.3) / 3, 12) }, ducts: { area: 10, heatedVolumeLeakageFraction: expect.closeTo(0.6, 12) } })
    expect(fans.supplyBaseW).toBeCloseTo(40.5, 12)
    for (const [outlets, units] of [[alone, [unit(1), unit(2, { Epsilon: 0.8 })]], [[...pair(), ...pair({ Classe_Etancheite: 0 }, 2)], [unit(1), unit(2)]], [[...pair(), ...pair({ R_souf: 0.6 }, 2)], [unit(1), unit(2)]]])
      expect(codes(homes(2, outlets, units).summer.blockers)).toEqual(['BALANCED_VALUES'])
  })
})

describe('a balanced unit for a common room beside the extraction of flats (AMB-434)', () => {
  // The extraction of the invented flats, and a unit that blows 90 m³/h in and draws 60 out. All excesses are 1.1.
  const linked = xml => replaced(xml, /<Qv_rep_pointe>/g, '<Id_Systeme_Mecanique>1</Id_Systeme_Mecanique><Qv_rep_pointe>')
  const plain = { A_cond_souf: 1, A_cond_rep: 1, Ratfuitevc: 1, Classe_Etancheite: 2 }
  const besideIn = (xml, unitMore = {}, drawn = 60, extra = '') => replaced(replaced(linked(xml), '</Bouche_Conduit_Collection>',
    () => outlet(8, 'souf', 90, 90, plain, 2) + (drawn ? outlet(9, 'rep', drawn, drawn, plain, 2) : '') + extra + '</Bouche_Conduit_Collection>'), '</Ventilation_Mecanique_Collection>', () => unit(2, unitMore) + '</Ventilation_Mecanique_Collection>')
  const beside = (usage, ...more) => besideIn(study(2, { usage }), ...more)

  it('adds the airflows of both', () => {
    const read = importRseeEnergy(beside(2)), alone = systemOf(importRseeSummer(linked(study(2, { usage: 2 }))).declaration)
    expect([codes(read.summer.blockers), codes(read.blockers), read.declaration]).toEqual([[], [], expect.any(Object)])
    expect(codes(read.summer.approximated)).toContain('BALANCED_BESIDE_EXTRACTION')
    const system = systemOf(read.summer.declaration)
    expect(system.besideExtraction).toEqual(alone)
    expect(component(read.summer.declaration, 'ventilation').airInlets).not.toBe('NONE')
    expect([system.supply.baseFlow, system.extract.baseFlow]).toEqual([45, 30])
    const at = { hour: 1, groupId: system.groupId, heatingAuthorized: false, externalAir: createWeatherExternalAirState({ hour: 1, temperature: 15, humidityRatio: 0.006 }),
      previousGroup: { endHour: 0, air: createInternalAirState(25, 0.008) }, previousSupply: { endHour: 0, densityConvention: 'annex-iii-6.3-dry-20c', density: 1.2 } }
    const both = calculateDhDoubleFlowHour(system, at), { besideExtraction, ...own } = system, single = calculateDhDoubleFlowHour(own, at), extraction = calculateDhSingleFlowExtractionHour(besideExtraction, at)
    expect(both.pressureMechanical.extractFlow).toBeCloseTo(single.pressureMechanical.extractFlow + extraction.pressureMechanical.extractFlow, 12)
    expect(both.pressureMechanical.supplyAir).toEqual(single.pressureMechanical.supplyAir)
    expect(both.diagnostics.fanElectricityWh).toBeCloseTo(single.diagnostics.fanElectricityWh + extraction.diagnostics.fanElectricityWh, 12)
  })

  it('is the same wherever the stale air leaves the group, when nothing exchanges heat', async () => {
    // Without an exchanger the stale air warms nothing, so only its flow counts. The unit takes over half of what the extraction draws.
    const { declaration } = importRseeEnergy(beside(2, { Type_Echangeur: 0 })), moved = globalThis.structuredClone(declaration), system = systemOf(moved)
    const drawn = () => calculateDhSingleFlowExtractionHour(system.besideExtraction, { hour: 1, groupId: system.groupId, previousGroup: { endHour: 0, air: createInternalAirState(25, 0.008) } }).pressureMechanical.extractFlow
    const before = drawn()
    for (const key of ['equivalentFlow', 'peakFlow']) system.besideExtraction.extract.assessment[key] /= 2
    const less = before - drawn()
    expect(less / before).toBeGreaterThan(0.3)
    for (const key of ['baseFlow', 'peakFlow']) system.extract[key] += less / 1.1
    const [two, one] = await Promise.all([declaration, moved].map(run))
    expect([two.dh.status, two.cep.status]).toEqual(['computed', 'computed'])
    expect(two.dh.value).toBeCloseTo(one.dh.value, 6)
    expect(two.cep.value).toBeCloseTo(one.cep.value, 6)
  }, 60000)

  it('saves heat in winter by its exchanger', async () => {
    const [with_, without] = await Promise.all([1, 0].map(async sort => (await run(importRseeEnergy(beside(2, { Type_Echangeur: sort })).declaration)).cep.value))
    expect(with_).toBeLessThan(without)
  }, 60000)

  it.each([['gas boilers of each home', heatedByGas(2, { usage: 2 })], ['shared gas boilers', sharedGas(2)], ['shared heat pumps', sharedPump(2)], ['a heat network', onNetwork(2)]])('has a DH and a Cep with %s', async (_, xml) => {
    const read = importRseeEnergy(besideIn(xml))
    expect([codes(read.summer.blockers), codes(read.blockers)]).toEqual([[], []])
    const { dh, cep } = await run(read.declaration)
    expect([dh.status, cep.status]).toEqual(['computed', 'computed'])
  }, 120000)

  it('gives a water heater on extracted air the air of the extraction, and none of the unit', async () => {
    const flats = study(2, { usage: 2, water: extracted }), read = importRseeEnergy(besideIn(flats)), alone = importRseeEnergy(linked(flats))
    expect(codes(read.blockers)).toEqual([])
    const airOf = ({ declaration }) => component(declaration, 'hot-water').system.generator.extractedAir
    expect(airOf(read)).toEqual(airOf(alone))
    expect((await run(read.declaration)).cep.status).toBe('computed')
    expect(codes(importRseeEnergy(besideIn(replaced(flats, /<Id_SF_Extraction>1</g, '<Id_SF_Extraction>2<'))).blockers)).toContain('EXTRACTED_AIR_BALANCED')
  }, 60000)

  it('is refused by the fast calculation', async () => {
    const { declaration } = importRseeEnergy(house()), system = systemOf(declaration), { groupId } = system
    system.besideExtraction = globalThis.structuredClone(systemOf(importRseeEnergy(study(1)).declaration))
    system.besideExtraction.groupId = system.besideExtraction.extract.groupId = groupId
    const whole = compileDeclaration(declaration, teachingClimate(siteOf(declaration))), fast = await loadFast()
    expect((await simulate(whole, { indicators: ['cep'] })).cep.status).toBe('computed')
    for (const name of ['dh', 'cep']) expect(fast[name](whole), name).toMatchObject({ refused: 'VENTILATION' })
  }, 60000)

  it('is refused in houses, and when an outlet has no unit', () => {
    expect(codes(importRseeSummer(beside(1)).blockers)).toEqual(['VENTILATION_SYSTEM'])
    expect(codes(importRseeSummer(beside(2, {}, 60, outlet(10, 'rep', 20, 20, {}, 7))).blockers)).toEqual(['VENTILATION_VALUES'])
    expect(codes(importRseeSummer(beside(2, {}, 0)).blockers)).toEqual(['BALANCED_VALUES'])
  })
})
