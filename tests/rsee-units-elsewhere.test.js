// AMB-286: water heaters of a study file on the air of other flats, and one generation of them for several groups. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeGroups, importRseeZones, simulateGroups, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { prepareThermodynamicWaterHeaterStorage } from '../dist/method/core/thermal-model/dh-indirect-hp-storage.js'
import { expectSameInFast } from './fast-beside-library.js'
import { codes, component, extracted, inTwoZones, replaced, tied, together } from './rsee-homes.js'

const onAir = (count, options) => tied(count, { water: extracted, ...options })
/** Both machines on the unit of the other part of the building: the units have the numbers 1 and 2. */
const crossed = xml => { let unit = 2; return replaced(xml, /<Id_SF_Extraction>1</g, () => `<Id_SF_Extraction>${unit--}<`) }
const airOf = declaration => component(declaration, 'hot-water').system.generator.extractedAir
const zonesOf = xml => importRseeZones(xml).zones
const indicators = ['cep']
const compiled = declarations => { const climate = teachingClimate(siteOf(declarations[0])); return declarations.map(declaration => compileDeclaration(declaration, climate)) }

describe('the ventilation unit of other flats of the building', () => {
  const file = inTwoZones(onAir(2), onAir(3, { crossed: false }))

  it('gives a water heater its air, with a note', () => {
    const [one, two] = zonesOf(crossed(file))
    expect([one, two].map(({ blockers }) => codes(blockers))).toEqual([[], []])
    for (const { approximated } of [one, two]) expect(codes(approximated)).toContain('EXTRACTED_AIR_ELSEWHERE')
    // Three homes of the second zone, and two of the first.
    expect([one, two].map(({ declaration }) => airOf(declaration).timesMeanHome)).toEqual([3, 2])
    expect(airOf(one.declaration).ownUnit).toMatchObject({ unitId: 'extraction-2', ofOtherHomes: true })
    // All homes of these files have the same outlets, so the air of a mean home is the same as with its own unit.
    const own = importRseeEnergy(onAir(2)).declaration
    expect(airOf(own).ownUnit).toBeUndefined()
    expect(airOf(one.declaration)).toMatchObject({ outsideDuctResistanceM2KPerW: 0.6, ductAmbientReductionFactor: 1, lowestOutletC: 3 })
  })

  it('gives it as much heat as an equal unit of its own flats would', async () => {
    // Two flats in each zone, and the same outlets: only the number of the unit differs.
    const equal = inTwoZones(onAir(2), onAir(2, { crossed: false })), cepOf = async xml => (await simulateZones(compiled(zonesOf(xml).map(({ declaration }) => declaration)), { indicators })).cep.value
    let unit = 1
    const usual = replaced(equal, /<Id_SF_Extraction>1</g, () => `<Id_SF_Extraction>${unit++}<`)
    expect(zonesOf(usual).flatMap(({ approximated }) => codes(approximated))).not.toContain('EXTRACTED_AIR_ELSEWHERE')
    expect(await cepOf(crossed(equal))).toBeCloseTo(await cepOf(usual), 6)
  }, 120000)

  it('has to be in the building, once', () => {
    expect(codes(zonesOf(replaced(file, '<Id_SF_Extraction>1<', '<Id_SF_Extraction>7<'))[0].blockers)).toEqual(['WATER_HEATER_VALUES'])
  })
})

describe('one generation with a water heater for each flat, for several groups', () => {
  const only = xml => { const { zones } = importRseeGroups(xml); expect(zones).toHaveLength(1); return zones[0] }
  const cepOf = async ({ energy, options }) => {
    expect(energy.map(({ blockers }) => codes(blockers))).toEqual(energy.map(() => []))
    return (await simulateGroups(compiled(energy.map(({ declaration }) => declaration)), { indicators, ...options })).cep.value
  }

  it('is that of each flat, as when every group had its own generation', async () => {
    const counted = only(together(tied(2), tied(1), { tanks: 3 })), apart = only(together(tied(2), tied(1)))
    counted.energy.forEach(({ declaration, approximated }, i) => {
      expect(declaration.installation).toEqual(apart.energy[i].declaration.installation)
      expect(codes(approximated)).toContain('WATER_HEATERS_BY_HOMES')
      expect(codes(approximated)).not.toContain('TANKS_OF_GROUPS')
    })
    for (const { approximated } of apart.energy) expect(codes(approximated)).not.toContain('WATER_HEATERS_BY_HOMES')
    expect(await cepOf(counted)).toBe(await cepOf(apart))
  }, 120000)

  // Annexe III Eqs. 988 and 2362. Floor areas of 200 and 50 m², two tanks and one: 200/250 of three tanks for two, and 50/250 of three tanks for one.
  const unequal = xml => { let group = 0; return replaced(xml, /<SHAB>(\d+)</g, (_, area) => `<SHAB>${group++ === 1 ? area / 2 : area}<`) }

  it('shares what all tanks lose by floor area (AMB-367)', async () => {
    const counted = only(unequal(together(tied(2), tied(1), { tanks: 3 }))), apart = only(unequal(together(tied(2), tied(1))))
    const tanksOf = ({ energy }) => energy.map(({ declaration }) => component(declaration, 'hot-water').system.tank.position)
    expect(tanksOf(apart)).toEqual([{ kind: 'HEATED_VOLUME' }, { kind: 'HEATED_VOLUME' }])
    const [first, second] = tanksOf(counted)
    expect(first.lossShare).toBeCloseTo(1.2, 9)
    expect(second.lossShare).toBeCloseTo(0.6, 9)
    // More heat in the rooms of the first group and less in those of the second, in summer too.
    const yearWith = async ({ energy, options }) => (await simulateGroups(compiled(energy.map(({ declaration }) => declaration)), { indicators: ['dh', 'cep'], ...options }))
    const [both, alone] = await Promise.all([yearWith(counted), yearWith(apart)]), [shared, own] = [both, alone].map(({ groups }) => groups.map(({ dh }) => dh.value))
    expect(shared[0]).toBeGreaterThan(own[0])
    expect(shared[1]).toBeLessThan(own[1])
    await expectSameInFast(both, counted.energy.map(({ declaration }) => declaration), counted.options)
  }, 120000)

  it('multiplies only the heat for the rooms, and needs a part above 0', () => {
    const { tank } = component(importRseeEnergy(tied(1)).declaration, 'hot-water').system, ambient = 293.15
    const startOf = lossShare => prepareThermodynamicWaterHeaterStorage({ ...tank, position: { kind: 'HEATED_VOLUME', ...(lossShare === undefined ? {} : { lossShare }) } }).initialCheckpoint(ambient)
    const plain = startOf(), shared = startOf(1.2)
    // 60 % of 1.9 W/K over 30 K, half of it warm air: 17.1 W.
    expect(plain.recoveredForNextHour.convective).toBeCloseTo(17.1, 9)
    expect(shared.recoveredForNextHour.convective).toBeCloseTo(1.2 * 17.1, 9)
    expect({ ...shared, recoveredForNextHour: 0 }).toEqual({ ...plain, recoveredForNextHour: 0 })
    for (const lossShare of [0, -1, Number.NaN]) expect(() => startOf(lossShare)).toThrow('lossShare')
  })
})
