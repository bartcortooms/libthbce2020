// Homes of one group with different outlets, ducts and fans, against the units calculated each on its own. The files are invented.
import { describe, expect, it } from 'vitest'
import { importRseeEnergy, importRseeSummer } from 'libthbce2020'
import { codes, component, extracted, leaves, replaced, run, study } from './rsee-homes.js'

// Two units for two homes. Everything differs: normal and high flow, hours, excess, airtightness, ducts and fan.
const unitA = { base: 60, peak: 144, hours: 20, excess: 1.15, leaks: 'A', area: 5, inside: 0.25, fan: [10, 40] }
const unitB = { base: 90, peak: 130, hours: 35, excess: 1.3, leaks: 'DEFAULT', area: 12, inside: 0.6, fan: [25, 60] }
const outletOf = ({ base, peak, excess, leaks, area, inside }, index, unit = index, more = {}) => `<Bouche_Conduit>${leaves({ Index: index, Type_Bouche_Conduit: 0, Cdep: 2, valeur_surface_conduit_rep: 1,
  A_cond_rep: area, Cdep_Value: excess, Classe_Etancheite: ['A', 'B', 'C', 'DEFAULT'].indexOf(leaks), Ratfuitevc: inside, R_rep: 0.6, Qv_rep_pointe: peak, Qv_rep_base: base, Id_Systeme_Mecanique: unit, ...more })}</Bouche_Conduit>`
const fanOf = ({ fan, hours }, index) => `<Ventilation_Mecanique>${leaves({ Index: index, Type_Ventilation_Mecanique: 0, Pvent_base_rep: fan[0], Pvent_pointe_rep: fan[1], Dugd: hours })}</Ventilation_Mecanique>`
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
    // Eq. 403: (144 · 20 + 60 · 148) / 168 = 70 and (130 · 35 + 90 · 133) / 168 = 98 1/3 m³/h. Eq. 412 with 1.15 and 1.3 makes 80.5 and 127 5/6.
    expect(assessment.equivalentFlow).toBeCloseTo((70 + 98 + 1 / 3) / 2, 10)
    expect(assessment.equivalentFlow * assessment.overrunFactor).toBeCloseTo((80.5 + 127 + 5 / 6) / 2, 10)
    // Eq. 419 with Tableau 59: leaks inside the heated volume, and all of them.
    const leaks = (kres, area) => 3600 * kres * area * pascal ** 0.667, [a, b] = [leaks(0.027e-3, 5), leaks(0.0675e-3, 12)]
    expect(leakageClass).toBe('A')
    expect(leaks(0.027e-3, ducts.area)).toBeCloseTo((a + b) / 2, 10)
    expect(leaks(0.027e-3, ducts.area) * ducts.heatedVolumeLeakageFraction).toBeCloseTo((0.25 * a + 0.6 * b) / 2, 10)
    // Eq. 641: (40 · 20 + 10 · 148) / 168 and (60 · 35 + 25 · 133) / 168 W.
    for (const watts of [fans.extractBaseW, fans.extractPeakW]) expect(watts).toBeCloseTo((2280 + 5425) / 168 / 2, 10)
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
    expect((await run(apart(declaration, [unitA, { ...unitB, hours: 14 }]))).cep.value).toBeLessThan(mean.cep.value - 0.5)
  }, 240000)

  it('may share one unit, or have equal units, and then have what one home has', () => {
    const ventilation = xml => component(importRseeSummer(xml).declaration, 'ventilation').system
    const one = ventilation(ventilated(study(1), [outletOf(unitA, 1)], [fanOf(unitA, 1)])), equal = ventilation(ventilated(study(2), [outletOf(unitA, 1), outletOf(unitA, 2)], [fanOf(unitA, 1), fanOf(unitA, 2)]))
    const air = ({ extract: { assessment, ducts } }) => [assessment.equivalentFlow * assessment.overrunFactor, ducts.area, ducts.heatedVolumeLeakageFraction]
    air(equal).forEach((value, i) => expect(value).toBeCloseTo(air(one)[i], 10))
    // Two outlets that differ on the first unit: its fan, 2280 / 168 W, serves both.
    const shared = ventilation(ventilated(study(2), [outletOf(unitA, 1), outletOf(unitB, 2, 1)], [fanOf(unitA, 1)]))
    expect(shared.fans.extractBaseW).toBeCloseTo(2280 / 168 / 2, 10)
    // Its hours hold for both outlets: (130 · 20 + 90 · 148) / 168.
    expect(shared.extract.assessment.equivalentFlow).toBeCloseTo((70 + 15920 / 168) / 2, 10)
  })

  it('share the default ducts of a house by normal flow, and those of flats by high flow', () => {
    const usual = { valeur_surface_conduit_rep: 0, A_cond_rep: 0 }, sameClass = { ...unitB, leaks: 'A' }
    const ducts = usage => component(importRseeSummer(ventilated(study(2, { usage }), [outletOf(unitA, 1, 1, usual), outletOf(sameClass, 2, 2, usual)], [fanOf(unitA, 1), fanOf(unitB, 2)])).declaration, 'ventilation').system.extract.ducts
    // Eq. 421: 0.05 · 200 m² for both houses, 60 and 90 parts of 150. Eq. 424: 0.05 · 144 and 0.05 · 130 m².
    expect(ducts(1).area).toBeCloseTo(5, 10)
    expect(ducts(1).heatedVolumeLeakageFraction).toBeCloseTo(0.4 * 0.25 + 0.6 * 0.6, 10)
    expect(ducts(2).area).toBeCloseTo((7.2 + 6.5) / 2, 10)
  })

  it('are refused where the mean does not hold or the file does not say enough', () => {
    const blockersOf = (xml, read = importRseeSummer) => { const { declaration, blockers } = read(xml); expect(declaration).toBeUndefined(); return codes(blockers) }
    const fans = [fanOf(unitA, 1), fanOf(unitB, 2)]
    // A water heater on extracted air feels the flow of its own unit. DH does not depend on that machine.
    expect(blockersOf(two(1, { water: extracted }), importRseeEnergy)).toEqual(['EXTRACTED_AIR_UNITS'])
    expect(importRseeSummer(two(1, { water: extracted })).blockers).toEqual([])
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
  })
})
