// AMB-635: a study file of a house with a heated floor and radiators, each on a circuit of its own. The files are invented.
import { describe, expect, it } from 'vitest'
import { importRseeEnergy } from 'libthbce2020'
import { floorCircuit, heatedFloors, cooledFloors } from './rsee-heated-floors.js'
import { circuitOf, codes, component, emitterOf, leaves, replaced, run } from './rsee-homes.js'
import { syntheticRsee } from './rsee-fixture.js'

const pipes = { ...circuitOf, Lvc: 30, Gest_2nd_Ch: 1, Theta_Dep_Dim_Ch: 45, Delta_Theta_Em_Dim_Ch: 7, Qnom_Ch: 0.4, Umoyen_Vc_Ch: 0.2, Pcirculateur_Ch: 20 }
/** Radiators on `share` of the floor area, on the pipes of `branch`. */
const radiatorsOf = (share, branch, changes) => replaced(replaced(replaced(emitterOf(5, share, branch), '<detection_presence>1<', '<detection_presence>0<'), '<Delta_Temp_vt_ch>0.3<', '<Delta_Temp_vt_ch>0.5<'), '<Type_2nd>0</Type_2nd>', leaves({ ...pipes, ...changes }))
const read = xml => { const found = importRseeEnergy(xml); expect(codes(found.blockers)).toEqual([]); return found }
const blockersOf = xml => codes(importRseeEnergy(xml).blockers)
const own = { machine: { Rdim: 1 }, pipes: { Type_Prim: 0, Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Ch: 0 } }
const house = (share = 0.5, { changes, ...more } = {}) => heatedFloors(1, { ...own, parts: [1 - share], change: text => text + radiatorsOf(share, 31, changes), ...more })

describe('a house with a heat pump that only heats', () => {
  it('has the floor and its own circuit, and the radiators with theirs', async () => {
    const found = read(house()), { emitter, hydraulic, generationControl } = component(found.declaration, 'heating').installation
    expect(codes(found.mapped)).toEqual(expect.arrayContaining(['HEATED_FLOOR', 'RADIATORS']))
    expect(emitter).toMatchObject({ kind: 'SINGLE_HYDRONIC_UNDERFLOOR', radiators: { servedAreaRatio: 0.5, spatialClass: 'B3' } })
    expect(hydraulic).toMatchObject({ nominalFlowM3PerHour: floorCircuit.Qnom_Ch, feeder: { heatedLengthM: 40 },
      radiators: { nominalFlowM3PerHour: 0.4, temperatureControl: { designDepartureC: 45 }, groupPumpPowerW: 20, network: { heatedLengthM: 30 } } })
    // 45 °C less half of 7 K, and not the 32.5 °C of the floor.
    expect(generationControl.distributionMaximumC).toBe(41.5)
    const report = await run(found.declaration)
    expect(report.cep.status).toBe('computed')
    expect(Math.max(...report.hours.energy.map(({ airWater }) => airWater?.departureC ?? 0))).toBe(45)
  }, 60000)

  it('is refused by name where the floor also cools, or several homes share the machine', () => {
    expect(blockersOf(cooledFloors(1, { ...own, parts: [0.5], change: text => text + radiatorsOf(0.5, 31) }))).toContain('AIR_CONDITIONED')
    expect(blockersOf(heatedFloors(2, { parts: [0.5], change: text => text + radiatorsOf(0.5, 31) }))).toContain('HEATING_EMITTERS')
    expect(blockersOf(house(0.7, { machine: { Rdim: 1, Typo_Emetteur_Ch: 1 } }))).toContain('EMITTER_CLASS')
  })
})

describe('a house with a heat pump for heating and hot water', () => {
  const file = syntheticRsee({ buildings: [{ exact: true, energy: true }] }), typed = text => replaced(text, '<Typo_Emetteur_Ch>2<', '<Typo_Emetteur_Ch>3<')
  const [floor] = heatedFloors(1).match(/<Emetteur>.*?<\/Emetteur>/s), onFirst = replaced(floor, '<Id_Dist_1re>31<', '<Id_Dist_1re>1<')
  const fill = emitters => replaced(typed(file), /<Emetteur_Collection>.*?<\/Emetteur_Collection>/s, `<Emetteur_Collection>${emitters}</Emetteur_Collection>`)
    .replace(/<Generation><Index>12<.*?<\/Generation>/s, '')

  it('may have a heated floor everywhere', async () => {
    const found = read(fill(onFirst)), { emitter, hydraulic, distribution } = component(found.declaration, 'heat-pump')
    expect([emitter.kind, distribution]).toEqual(['SINGLE_HYDRONIC_UNDERFLOOR', 'DECLARED_TYPE1_UNDERFLOOR_HYDRAULIC'])
    expect(hydraulic).not.toHaveProperty('radiators')
    expect((await run(found.declaration)).cep.status).toBe('computed')
  }, 60000)

  it('may have radiators in the other rooms', async () => {
    const found = read(fill(replaced(onFirst, '<Rat_s_ch>1<', '<Rat_s_ch>0.6<') + radiatorsOf(0.4, 1))), { emitter, hydraulic } = component(found.declaration, 'heat-pump')
    expect(emitter.radiators.servedAreaRatio).toBeCloseTo(0.4, 12)
    expect(hydraulic.radiators.temperatureControl).toEqual({ kind: 'CONSTANT_DEPARTURE', designDepartureC: 45 })
    expect((await run(found.declaration)).cep.status).toBe('computed')
  }, 60000)
})
