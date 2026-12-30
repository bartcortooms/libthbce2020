// Balanced ventilation in homes from a study file: what is read, one hour by hand, and what is refused. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeGroups, importRseeSummer, simulate, simulateGroups, siteOf, teachingClimate } from 'libthbce2020'
import { calculateDhDoubleFlowHour } from '../dist/method/core/ventilation/dh-double-flow.js'
import { calculateDhSingleFlowExtractionHour } from '../dist/method/core/ventilation/dh-single-flow.js'
import { createInternalAirState, createWeatherExternalAirState } from '../dist/method/core/ventilation/air-state.js'
import { compareCep } from '../fast/bridge/test/compare-cep.js'
import { codes, component, extracted, flatsInGroups, leaves, replaced, run, study } from './rsee-homes.js'

const exchanger = { Type_Echangeur: 1, Certificat_Efficacite_Echangeur: 2, Epsilon: 0.85, P_elec_ech: 3, Is_ByPass: 1, T_ext_bp_hiver: 12, T_int_bp_hiver: 23, T_ext_bp_ete: 14, T_int_bp_ete: 22 }
const outlet = (index, side, base, peak, more = {}, unit = 1) => `<Bouche_Conduit>${leaves({ Index: index, Type_Bouche_Conduit: side === 'souf' ? 1 : 0, Cdep: 2, Cdep_Value: 1.1, ['valeur_surface_conduit_' + side]: 1, ['A_cond_' + side]: 8,
  Classe_Etancheite: 1, Ratfuitevc: 0.75, Type_Regul_Res: 0, ['R_' + side]: 1.2, [`Qv_${side}_base`]: base, [`Qv_${side}_pointe`]: peak, Id_Systeme_Mecanique: unit, ...more })}<Emetteur_Collection/></Bouche_Conduit>`
const unit = (index, more = {}) => `<Ventilation_Mecanique>${leaves({ Index: index, Type_Ventilation_Mecanique: 1, ...exchanger, Pvent_base_souf: 20, Pvent_pointe_souf: 32, Pvent_base_rep: 18, Pvent_pointe_rep: 30, ...more })}</Ventilation_Mecanique>`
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
    expect(codes(importRseeSummer(house({ Id_Et: 99 })).blockers)).toEqual(['BALANCED_VALUES'])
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

  it('leaves what works in winter out of DH, and refuses Cep (AMB-433)', async () => {
    const plain = (await run(importRseeSummer(house()).declaration)).dh.value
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
    const within = unitOf => {
      let group = 0
      const outlets = flatsInGroups().replace(/<Bouche_Conduit_Collection>.*?<\/Bouche_Conduit_Collection>/gs, () => `<Bouche_Conduit_Collection>${pair({ Index: ++group, Id_Systeme_Mecanique: unitOf(group) }, unitOf(group)).join('')}</Bouche_Conduit_Collection>`)
      return importRseeGroups(replaced(outlets.replace(/<Entree_Air_Collection>.*?<\/Entree_Air_Collection>/gs, ''), /<Ventilation_Mecanique_Collection>.*<\/Ventilation_Mecanique_Collection>/s,
        `<Ventilation_Mecanique_Collection>${[...new Set([unitOf(1), unitOf(2)])].map(index => unit(index)).join('')}</Ventilation_Mecanique_Collection>`)).zones[0]
    }
    const apart = within(group => group), climate = teachingClimate(siteOf(apart.energy[0].declaration))
    const { groups, cep } = await simulateGroups(apart.energy.map(item => compileDeclaration(item.declaration, climate)), { indicators: ['dh', 'cep'], ...apart.options })
    expect([...groups.map(({ dh }) => dh.status), cep.status]).toEqual(['computed', 'computed', 'computed'])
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
  const beside = (usage, unitMore = {}, drawn = 60, extra = '') => replaced(replaced(linked(study(2, { usage })), '</Bouche_Conduit_Collection>',
    () => outlet(8, 'souf', 90, 90, plain, 2) + (drawn ? outlet(9, 'rep', drawn, drawn, plain, 2) : '') + extra + '</Bouche_Conduit_Collection>'), '</Ventilation_Mecanique_Collection>', () => unit(2, unitMore) + '</Ventilation_Mecanique_Collection>')

  it('adds the airflows of both, for DH alone', async () => {
    const read = importRseeEnergy(beside(2)), alone = systemOf(importRseeSummer(linked(study(2, { usage: 2 }))).declaration)
    expect([codes(read.summer.blockers), codes(read.blockers), read.declaration]).toEqual([[], ['SEVERAL_KINDS_OF_VENTILATION'], undefined])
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

  it('is the same as a unit that draws the air of both, when nothing exchanges heat', async () => {
    // Without an exchanger the stale air warms nothing, so only its flow counts, wherever it leaves the group.
    const { declaration } = importRseeSummer(beside(2, { Type_Echangeur: 0 })), whole = globalThis.structuredClone(declaration), system = systemOf(whole)
    const { extractFlow } = calculateDhSingleFlowExtractionHour(system.besideExtraction, { hour: 1, groupId: system.groupId, previousGroup: { endHour: 0, air: createInternalAirState(25, 0.008) } }).pressureMechanical
    delete system.besideExtraction
    system.extract.baseFlow = system.extract.peakFlow += extractFlow / 1.1
    const [two, one] = await Promise.all([declaration, whole].map(async item => (await simulate(compileDeclaration(item, teachingClimate(siteOf(item))), { indicators: ['dh'] })).dh))
    expect(two.status).toBe('computed')
    expect(two.value).toBeCloseTo(one.value, 6)
  }, 60000)

  it('is refused in houses, and when an outlet has no unit', () => {
    expect(codes(importRseeSummer(beside(1)).blockers)).toEqual(['VENTILATION_SYSTEM'])
    expect(codes(importRseeSummer(beside(2, {}, 60, outlet(10, 'rep', 20, 20, {}, 7))).blockers)).toEqual(['VENTILATION_VALUES'])
    expect(codes(importRseeSummer(beside(2, {}, 0)).blockers)).toEqual(['BALANCED_VALUES'])
  })
})
