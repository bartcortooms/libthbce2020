// Homes of one group with different outlets, ducts and fans, against the units calculated each on its own. The files are invented.
import { describe, expect, it } from 'vitest'
import { importRseeEnergy, importRseeSummer } from 'libthbce2020'
import { codes, component, extracted, leaves, replaced, run, study } from './rsee-homes.js'

// Two units for two homes. Everything differs: normal and high flow, hours by the control of the outlets (0 by hand, 1 with a timer), excess, airtightness, ducts and fan.
const unitA = { base: 60, peak: 144, hours: 14, excess: 1.15, leaks: 'A', area: 5, inside: 0.25, fan: [10, 40] }
const unitB = { base: 90, peak: 130, hours: 7, excess: 1.3, leaks: 'DEFAULT', area: 12, inside: 0.6, fan: [25, 60] }
const outletOf = ({ base, peak, hours, excess, leaks, area, inside }, index, unit = index, more = {}) => `<Bouche_Conduit>${leaves({ Index: index, Type_Bouche_Conduit: 0, Cdep: 2, valeur_surface_conduit_rep: 1,
  A_cond_rep: area, Cdep_Value: excess, Classe_Etancheite: ['A', 'B', 'C', 'DEFAULT'].indexOf(leaks), Ratfuitevc: inside, R_rep: 0.6, Qv_rep_pointe: peak, Qv_rep_base: base, Id_Systeme_Mecanique: unit, Type_Regul_Res: [14, 7].indexOf(hours), ...more })}</Bouche_Conduit>`
const fanOf = ({ fan }, index, Dugd = 0) => `<Ventilation_Mecanique>${leaves({ Index: index, Type_Ventilation_Mecanique: 0, Pvent_base_rep: fan[0], Pvent_pointe_rep: fan[1], Dugd })}</Ventilation_Mecanique>`
const ventilated = (xml, outlets, fans) => replaced(replaced(xml, /<Bouche_Conduit_Collection>.*<\/Bouche_Conduit_Collection>/s, `<Bouche_Conduit_Collection>${outlets.join('')}</Bouche_Conduit_Collection>`),
  /<Ventilation_Mecanique_Collection>.*<\/Ventilation_Mecanique_Collection>/s, `<Ventilation_Mecanique_Collection>${fans.join('')}</Ventilation_Mecanique_Collection>`)
const two = (usage = 1, options = {}) => ventilated(study(2, { usage, ...options }), [outletOf(unitA, 1), outletOf(unitB, 2)], [fanOf(unitA, 1), fanOf(unitB, 2)])

/** The same study with each unit as a system of its own (AMB-155 and AMB-156), at half its size because the mean of two homes is calculated. */
function apart(declaration, units = [unitA, unitB]) {
  const own = globalThis.structuredClone(declaration), found = component(own, 'ventilation'), { groupId, usage, systemId, extras } = found.system
  const [first, ...otherSystems] = units.map((unit, i) => {
    const id = i ? systemId + '-second' : systemId
    return { systemId: id, fans: { extractBaseW: unit.fan[0] / 2, extractPeakW: unit.fan[1] / 2, peakHoursPerWeek: unit.hours },
      extract: { groupId, systemId: id, mouthId: id + '-mouth', usage, systemKind: 'SINGLE_FLOW', direction: 'EXTRACT', baseFlow: unit.base / 2, peakFlow: unit.peak / 2,
        overrun: unit.excess === 1.3 ? 'UNCERTIFIED' : 'CERTIFIED_AUTOREGULATING', leakageClass: unit.leaks,
        ducts: { kind: 'DECLARED', area: unit.area / 2, heatedVolumeLeakageFraction: unit.inside, airtightnessTestAtReception: 'PERFORMED' } } }
  })
  own.installation.components[own.installation.components.indexOf(found)] = { id: 'ventilation', kind: 'FIXED_SINGLE_FLOW_VENTILATION', airInlets: found.airInlets,
    system: { kind: 'FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION', groupId, usage, extras, ...first, otherSystems } }
  own.actualEquipment.ventilation = 'FIXED_SINGLE_FLOW'
  return own
}

/** Every number in the hours of a result, by its path. */
function numbers(value, path = '', found = new Map()) {
  if (typeof value === 'number') found.set(path, value)
  else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) numbers(item, path + '/' + key, found)
  return found
}

describe('homes with different ventilation units', () => {
  it.each([['houses', 1, 80], ['flats', 2, 160]])('have the air of all units divided by the homes: %s', (_, usage, pascal) => {
    const { declaration, blockers, approximated } = importRseeEnergy(two(usage))
    expect(blockers).toEqual([])
    expect(codes(approximated)).toContain('VENTILATION_OF_MEAN_HOME')
    const { extract: { assessment, leakageClass, ducts }, fans } = component(declaration, 'ventilation').system
    // Eq. 403: (144 · 14 + 60 · 154) / 168 = 67 and (130 · 7 + 90 · 161) / 168 = 91 2/3 m³/h. Eq. 412 with 1.15 and 1.3 makes 77.05 and 119 1/6.
    expect(assessment.equivalentFlow).toBeCloseTo((67 + 91 + 2 / 3) / 2, 10)
    expect(assessment.equivalentFlow * assessment.overrunFactor).toBeCloseTo((77.05 + 119 + 1 / 6) / 2, 10)
    // Eq. 419 with Tableau 59: leaks inside the heated volume, and all of them.
    const leaks = (kres, area) => 3600 * kres * area * pascal ** 0.667, [a, b] = [leaks(0.027e-3, 5), leaks(0.0675e-3, 12)]
    expect(leakageClass).toBe('A')
    expect(leaks(0.027e-3, ducts.area)).toBeCloseTo((a + b) / 2, 10)
    expect(leaks(0.027e-3, ducts.area) * ducts.heatedVolumeLeakageFraction).toBeCloseTo((0.25 * a + 0.6 * b) / 2, 10)
    // Eq. 641: (40 · 14 + 10 · 154) / 168 and (60 · 7 + 25 · 161) / 168 W.
    for (const watts of [fans.extractBaseW, fans.extractPeakW]) expect(watts).toBeCloseTo((2100 + 4445) / 168 / 2, 10)
  })

  it('have the hours at the high flow of the control of their outlets, by hand or with a timer', () => {
    const timed = (codes, Dugd) => ventilated(study(2), codes.map((Type_Regul_Res, i) => outletOf(unitA, i + 1, 1, { Type_Regul_Res })), [fanOf(unitA, 1, Dugd)])
    const read = (...args) => {
      const { declaration, blockers, approximated } = importRseeSummer(timed(...args)), { extract, fans } = component(declaration, 'ventilation').system
      expect(blockers).toEqual([])
      return { extract, fans, notes: codes(approximated).filter(code => code.startsWith('PEAK_DURATION')) }
    }
    // Second Table 57, p. 336: 14 h by hand (code 0) and 7 h with a timer (code 1). Two equal outlets keep both flows and their hours.
    for (const [code, hours] of [[0, 14], [1, 7]]) {
      const { extract, fans, notes } = read([code, code])
      expect([fans.peakHoursPerWeek, extract.assessment.peakHoursPerWeek]).toEqual([hours, hours])
      expect(notes).toEqual(['PEAK_DURATION_CODE'])
    }
    // Eq. 403: (144 · 14 + 60 · 154) / 168 = 67 and (144 · 7 + 60 · 161) / 168 = 63.5 m³/h. Eqs. 640–641: the fan has the longer time, (40 · 14 + 10 · 154) / 168 = 12.5 W for two homes.
    const mixed = read([0, 1])
    expect(mixed.extract.assessment.equivalentFlow).toBeCloseTo((67 + 63.5) / 2, 10)
    for (const watts of [mixed.fans.extractBaseW, mixed.fans.extractPeakW]) expect(watts).toBeCloseTo(12.5 / 2, 10)
    // The 28 hours of a hybrid system in the record of the unit change nothing. A code that the table does not have gives the default.
    expect(read([1, 1], 28)).toEqual(read([1, 1]))
    expect(read([5, 5])).toMatchObject({ fans: { peakHoursPerWeek: 14 }, notes: ['PEAK_DURATION'] })
  })

  it.each([['houses', 1], ['flats', 2]])('have in every hour what the units give each on its own: %s', async (_, usage) => {
    const { declaration } = importRseeEnergy(two(usage)), [mean, units] = [await run(declaration), await run(apart(declaration))]
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(units[figure].status, figure).toBe('computed')
      expect(mean[figure].value, figure).toBeCloseTo(units[figure].value, 6)
    }
    for (const part of ['comfort', 'energy']) {
      expect(mean.hours[part]).toHaveLength(8760)
      let compared = 0, largest = 0, where = ''
      mean.hours[part].forEach((hour, i) => {
        const own = numbers(units.hours[part][i])
        for (const [path, value] of numbers(hour)) {
          const other = own.get(path)
          if (other === undefined) continue
          const difference = Math.abs(value - other) / Math.max(1, Math.abs(other))
          compared++
          if (difference > largest) [largest, where] = [difference, `${part} hour ${i}${path}`]
        }
      })
      expect(compared, part).toBeGreaterThan(8760 * 5)
      expect(largest, where).toBeLessThan(1e-6)
    }
    // The comparison sees a unit with other hours at its high flow.
    expect((await run(apart(declaration, [unitA, { ...unitB, hours: 28 }]))).cep.value).toBeGreaterThan(mean.cep.value + 0.5)
  }, 240000)

  it('may share one unit, or have equal units, and then have what one home has', () => {
    const ventilation = xml => component(importRseeSummer(xml).declaration, 'ventilation').system
    const one = ventilation(ventilated(study(1), [outletOf(unitA, 1)], [fanOf(unitA, 1)])), equal = ventilation(ventilated(study(2), [outletOf(unitA, 1), outletOf(unitA, 2)], [fanOf(unitA, 1), fanOf(unitA, 2)]))
    const air = ({ extract: { assessment, ducts } }) => [assessment.equivalentFlow * assessment.overrunFactor, ducts.area, ducts.heatedVolumeLeakageFraction]
    air(equal).forEach((value, i) => expect(value).toBeCloseTo(air(one)[i], 10))
    // Two outlets that differ on the first unit: its fan, 2100 / 168 W, serves both.
    const shared = ventilation(ventilated(study(2), [outletOf(unitA, 1), outletOf(unitB, 2, 1)], [fanOf(unitA, 1)]))
    expect(shared.fans.extractBaseW).toBeCloseTo(2100 / 168 / 2, 10)
    // Each outlet keeps its own hours.
    expect(shared.extract.assessment.equivalentFlow).toBeCloseTo((67 + 91 + 2 / 3) / 2, 10)
  })

  it('share the default ducts of a house by normal flow, and those of flats by high flow', () => {
    const usual = { valeur_surface_conduit_rep: 0, A_cond_rep: 0 }, sameClass = { ...unitB, leaks: 'A' }
    const ducts = usage => component(importRseeSummer(ventilated(study(2, { usage }), [outletOf(unitA, 1, 1, usual), outletOf(sameClass, 2, 2, usual)], [fanOf(unitA, 1), fanOf(unitB, 2)])).declaration, 'ventilation').system.extract.ducts
    // Eq. 421: 0.05 · 200 m² for both houses, 60 and 90 parts of 150. Eq. 424: 0.05 · 144 and 0.05 · 130 m².
    expect(ducts(1).area).toBeCloseTo(5, 10)
    expect(ducts(1).heatedVolumeLeakageFraction).toBeCloseTo(0.4 * 0.25 + 0.6 * 0.6, 10)
    expect(ducts(2).area).toBeCloseTo((7.2 + 6.5) / 2, 10)
  })

  it('have the printed excess of Tableau 58 when their outlets have no evaluation', () => {
    // Two homes with the same line: the flows of the two units, 67 and 91 2/3 m³/h, both exceeded by 30 %.
    const file = ventilated(study(2), [outletOf(unitA, 1, 1, { Cdep: 0, Cdep_Value: 0 }), outletOf(unitB, 2, 2, { Cdep: 0, Cdep_Value: 0 })], [fanOf(unitA, 1), fanOf(unitB, 2)])
    const { extract } = component(importRseeSummer(file).declaration, 'ventilation').system
    expect(extract).toMatchObject({ overrun: 'UNCERTIFIED' })
    expect(extract.baseFlow).toBeCloseTo((67 + 91 + 2 / 3) / 2, 10)
    expect(extract.peakFlow).toBe(extract.baseFlow)
  })

  it.each([['houses', 1, 80], ['flats', 2, 160]])('feed a water heater with the air of its own unit: %s', async (_, usage, pascal) => {
    const { declaration, blockers, approximated } = importRseeEnergy(two(usage, { water: extracted }))
    expect(blockers).toEqual([])
    expect(codes(approximated)).toContain('EXTRACTED_AIR_SHARED')
    const { ownUnit, timesMeanHome, ...ducts } = component(declaration, 'hot-water').system.generator.extractedAir
    expect(ducts).toEqual({ outsideDuctResistanceM2KPerW: 0.6, ductAmbientReductionFactor: 1, lowestOutletC: 3 })
    // Unit A for two homes: 67 · 1.15 = 77.05 m³/h and its leaks, a quarter of them inside. Ducts outside: 5 · 0.75 m². Fan: 2100 / 168 W.
    const leaks = 3600 * 0.027e-3 * 5 * pascal ** 0.667
    const expected = { roomsM3PerHour: (77.05 + leaks / 4) / 2, fanM3PerHour: (77.05 + leaks) / 2, outsideDuctAreaM2: 1.875, fanW: 2100 / 168 / 2 }
    expect(ownUnit.unitId).toBe('extraction-1')
    for (const [name, value] of Object.entries(expected)) expect(ownUnit[name], name).toBeCloseTo(value, 10)
    // Its values are divided by two homes, and the machine gets the whole unit, 1.15 · 67 m³/h and the leaks.
    expect(timesMeanHome).toBe(2)
    // The same in every hour as with both units declared and the first one named.
    const units = apart(declaration), { extractedAir } = component(units, 'hot-water').system.generator
    delete extractedAir.ownUnit
    extractedAir.systemId = component(units, 'ventilation').system.systemId
    const [mean, named] = [await run(declaration), await run(units)]
    expect(mean.cep.status).toBe('computed')
    expect(mean.cep.value).toBeCloseTo(named.cep.value, 6)
    expect(mean.hours.energy[4000].storage.extractedAir.temperatureC).toBeCloseTo(named.hours.energy[4000].storage.extractedAir.temperatureC, 6)
  }, 120000)

  it('feed a water heater with the unit of one house, also when a record holds several houses', () => {
    const timesOf = (usage, outlets, homes) => component(importRseeEnergy(ventilated(study(homes, { usage, water: extracted }), outlets, [fanOf(unitA, 1), fanOf(unitB, 2)])).declaration, 'hot-water').system.generator.extractedAir.timesMeanHome
    // Three of four houses have an outlet on the record of unit 1: it stands for three units, each with 4 / 3 of what the mean home has of it.
    const each = [outletOf(unitA, 1), outletOf(unitA, 2, 1), outletOf(unitA, 3, 1), outletOf(unitB, 4, 2)]
    expect(timesOf(1, each, 4)).toBeCloseTo(4 / 3, 12)
    // One outlet for all houses of a record: its part of the normal flow, 60 of 150 m³/h, counts them.
    expect(timesOf(1, [outletOf(unitA, 1), outletOf(unitB, 2)], 4)).toBeCloseTo(150 / 60, 12)
    // Flats have one unit for all homes on it, whatever their number.
    expect(timesOf(2, each, 4)).toBe(4)
  })

  it('add up in one home, unless a second unit stands beside one with an evaluation (AMB-607)', () => {
    const half = { ...unitA, base: unitA.base / 2, peak: unitA.peak / 2, area: unitA.area / 2 }, equal = (xml, code) => {
      const { declaration, approximated, blockers } = importRseeSummer(xml)
      expect(codes(blockers)).toEqual([])
      expect(codes(approximated).includes('OUTLETS_OF_HOME')).toBe(code)
      return component(declaration, 'ventilation').system
    }
    const weekly = ({ extract: { assessment: { equivalentFlow, overrunFactor }, ducts }, fans }) => [equivalentFlow, overrunFactor, ducts.area, (fans.extractBaseW * (168 - fans.peakHoursPerWeek) + fans.extractPeakW * fans.peakHoursPerWeek) / 168]
    const one = weekly(equal(ventilated(study(1), [outletOf(unitA, 1)], [fanOf(unitA, 1)]), false)), two = weekly(equal(ventilated(study(1), [outletOf(half, 1), outletOf(half, 2, 1)], [fanOf(unitA, 1)]), true))
    two.forEach((value, i) => expect(value).toBeCloseTo(one[i], 9))
    // Two units with the default excess, each with its fan.
    const printed = { Cdep: 0, Cdep_Value: 0 }
    expect(equal(ventilated(study(1), [outletOf(unitA, 1, 1, printed), outletOf(unitB, 2, 2, printed)], [fanOf(unitA, 1), fanOf(unitB, 2)]), true).kind).toBe('FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION')
  })

  it('are refused where the mean does not hold or the file does not say enough', () => {
    const blockersOf = (xml, read = importRseeSummer) => { const { declaration, blockers } = read(xml); expect(declaration).toBeUndefined(); return codes(blockers) }
    const fans = [fanOf(unitA, 1), fanOf(unitB, 2)]
    // The air of a machine depends on the ducts of its unit, which do not add up here.
    const shared = (...changes) => ventilated(study(2, { water: extracted }), [outletOf(unitA, 1), outletOf({ ...unitB, leaks: 'A', ...changes[0] }, 2, 1, changes[1])], [fanOf(unitA, 1)])
    expect(importRseeEnergy(shared()).blockers).toEqual([])
    expect(blockersOf(shared({ leaks: 'B' }), importRseeEnergy)).toEqual(['EXTRACTED_AIR_UNITS'])
    expect(blockersOf(shared({}, { R_rep: 0.3 }), importRseeEnergy)).toEqual(['EXTRACTED_AIR_UNITS'])
    // One home with two units, an outlet of a unit that is not there, a unit without outlet, a high flow below the normal one and a code for the excess.
    expect(blockersOf(ventilated(study(1), [outletOf(unitA, 1), outletOf(unitB, 2)], fans))).toEqual(['VENTILATION_UNITS'])
    expect(blockersOf(ventilated(study(2), [outletOf(unitA, 1), outletOf(unitB, 2, 3)], [fans[0]]))).toEqual(['VENTILATION_VALUES'])
    expect(blockersOf(ventilated(study(2), [outletOf(unitA, 1), outletOf(unitB, 2, 1)], fans))).toEqual(['VENTILATION_VALUES'])
    expect(blockersOf(ventilated(study(2), [outletOf(unitA, 1), outletOf({ ...unitB, peak: 80 }, 2)], fans))).toEqual(['VENTILATION_VALUES'])
    expect(blockersOf(ventilated(study(2), [outletOf(unitA, 1), outletOf(unitB, 2, 2, { Cdep: 1 })], fans))).toEqual(['OVERRUN_CODE'])
    expect(blockersOf(ventilated(study(2), [outletOf(unitA, 1), outletOf(unitB, 2, 2, { Cdep: 3 })], fans))).toEqual(['OVERRUN_CODE'])
  })
})

describe('outlets without an evaluation (AMB-198)', () => {
  // One home: 60 m³/h, and 144 m³/h for 14 hours a week, the default of Tableau 57.
  const outlets = (Cdep, Cdep_Value, usage = 1, more = {}) => ventilated(study(1, { usage }), [outletOf(unitA, 1, 1, { Cdep, Cdep_Value, ...more })], [fanOf(unitA, 1)])
  const systemOf = xml => component(importRseeSummer(xml).declaration, 'ventilation')

  it.each([[0, 'UNCERTIFIED', 1.3], [1, 'CERTIFIED_AUTOREGULATING', 1.15]])('take line %i of Tableau 58 and one flow all week', (code, overrun, printed) => {
    const { kind, system } = systemOf(outlets(code, 0))
    expect(kind).toBe('FIXED_RESIDENTIAL_SINGLE_FLOW_EXTRACTION')
    expect(system.extract).toMatchObject({ overrun, leakageClass: 'A', ducts: { kind: 'DECLARED', area: 5, heatedVolumeLeakageFraction: 0.25 } })
    // Eq. 403: 60 + 84 / 12 m³/h. Eq. 641: 10 + 30 / 12 W.
    for (const flow of [system.extract.baseFlow, system.extract.peakFlow]) expect(flow).toBeCloseTo(67, 10)
    for (const watts of [system.fans.extractBaseW, system.fans.extractPeakW]) expect(watts).toBeCloseTo(12.5, 10)
    // The coefficient may stand beside its code. Another one contradicts it.
    expect(systemOf(outlets(code, printed)).system).toEqual(system)
    const { blockers, declaration } = importRseeSummer(outlets(code, 1.1))
    expect([codes(blockers), declaration]).toEqual([['OVERRUN_CODE'], undefined])
    const { approximated, declaration: study } = importRseeSummer(outlets(code, 0))
    expect(codes(approximated)).toContain('OVERRUN_LINE')
    expect(study.scenario.equipment.ventilation).toBe('FIXED_SINGLE_FLOW')
  })

  it('keep their own coefficient beside outlets with one (Table 58, by outlet)', async () => {
    const pair = (first, second) => ventilated(study(2), [outletOf(unitA, 1, 1, first), outletOf(unitB, 2, 2, second)], [fanOf(unitA, 1), fanOf(unitB, 2)])
    const mixed = pair({ Cdep: 2, Cdep_Value: 1.1 }, { Cdep: 1, Cdep_Value: 0 }), report = importRseeSummer(mixed)
    expect(codes(report.blockers)).toEqual([])
    expect(report.approximated.find(({ code }) => code === 'OVERRUN_LINE').count).toBe(1)
    const flows = [unitA, unitB].map(({ base, peak, hours }) => (peak * hours + base * (168 - hours)) / 168)
    const { kind, system: { extract: { assessment } } } = component(report.declaration, 'ventilation')
    expect(kind).toBe('ASSESSED_HYGRO_SINGLE_FLOW_VENTILATION')
    expect(assessment.equivalentFlow * assessment.overrunFactor).toBeCloseTo((1.1 * flows[0] + 1.15 * flows[1]) / 2, 9)
    // Two printed lines have no evaluation that the mean could be declared with.
    expect(codes(importRseeSummer(pair({ Cdep: 0, Cdep_Value: 0 }, { Cdep: 1, Cdep_Value: 0 })).blockers)).toEqual(['OVERRUN_CODE'])
  })

  it('leave code 2 without a coefficient refused', () => expect(codes(importRseeSummer(outlets(2, 0)).blockers)).toEqual(['OVERRUN_CODE']))

  it('keep the default ducts of flats, which follow the high flow', () => {
    // Eq. 424: 0.05 · 144 m², half of it in the heated volume.
    const { extract } = systemOf(outlets(0, 0, 2, { valeur_surface_conduit_rep: 0, A_cond_rep: 0, Ratfuitevc: 0.5 })).system
    expect(extract.ducts.heatedVolumeLeakageFraction).toBe(0.5)
    expect(extract.ducts.area).toBeCloseTo(7.2, 10)
  })

  it.each([['house', 1], ['flat', 2]])('give the DH and Cep of an evaluation with the same coefficient: %s', async (_, usage) => {
    const [printed, written, more] = await Promise.all([outlets(1, 0, usage), outlets(2, 1.15, usage), outlets(0, 0, usage)].map(async xml => {
      const { declaration, blockers } = importRseeEnergy(xml)
      expect(blockers).toEqual([])
      return run(declaration)
    }))
    for (const figure of ['dh', 'cep', 'cepNr']) {
      expect(printed[figure].status, figure).toBe('computed')
      expect(printed[figure].value, figure).toBeCloseTo(written[figure].value, 8)
    }
    // More air to heat in winter.
    expect(more.cep.value).toBeGreaterThan(printed.cep.value)
  }, 60000)
})
