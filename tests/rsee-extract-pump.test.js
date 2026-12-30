// AMB-374 to AMB-379: the heat pump on extracted air of a study file. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeGroups, simulateGroups, siteOf, teachingClimate } from 'libthbce2020'
import { syntheticRsee } from './rsee-fixture.js'
import { codes, component, extractPumps as flats, joined, onExtract, onFirstPlant, replaced, run, together } from './rsee-homes.js'

const house = options => onExtract(syntheticRsee({ buildings: [{ exact: true, energy: true }] }), options)
const pumpOf = ({ declaration }) => component(declaration, 'heat-pump').system.heatPump

describe('a heat pump on extracted air in a study file', () => {
  it('is carried with its values, and the way of its air', async () => {
    const read = importRseeEnergy(house())
    expect(codes(read.blockers)).toEqual([])
    expect(codes(read.mapped)).toContain('EXTRACT_AIR_HEAT_PUMP')
    expect(codes(read.mapped)).not.toContain('HEAT_PUMP')
    expect(codes(read.approximated)).toContain('EXTRACT_AIR_WITHOUT_LIMIT')
    expect(codes(read.approximated)).not.toContain('EXTRACTED_AIR_PATH')
    // The rows are 32.5 and 42.5 °C of water, and the column is 20 °C of air. The file has kW.
    expect(pumpOf(read)).toMatchObject({ kind: 'SHARED_EXTRACTED_AIR_WATER', extractedAir: { addsOutdoorAir: false, outsideDuctResistanceM2KPerW: 0.6, ductAmbientReductionFactor: 1 },
      heating: { identicalMachines: 1, limits: { selector: 'NONE' }, idleRatio: { status: 'JUSTIFIED', ratio: 0.01 },
        compressor: { kind: 'VARIABLE', continuous: { status: 'CERTIFIED', minimumLoadingRatio: 0.3, copRatioAtMinimum: 1.2 } },
        performance: { kind: 'MEASURED', waterTemperaturesC: [32.5, 42.5], cop: [3.6, 3], absorbedPowerW: [1500, 1600], performanceStatus: ['CERTIFIED', 'JUSTIFIED'] } },
      ecs: { performance: { kind: 'MEASURED', waterTemperaturesC: [45], cop: [2.9], absorbedPowerW: [800], performanceStatus: ['CERTIFIED'] } } })
    expect(pumpOf(read).extractedAir).not.toHaveProperty('lowestOutletC')
    const report = await run(read.declaration)
    for (const key of ['dh', 'cep']) expect(report[key].status, JSON.stringify(report[key].reasons)).toBe('computed')
    expect(report.hours.energy.every(({ extractedAirSource: { outdoorShare } }) => outdoorShare === 0)).toBe(true)
  }, 60000)

  it('may have no tests, limits of use, or a declared share at rest', () => {
    const machine = { Statut_Donnee_Ch: 2, Statut_Val_Pivot_Ch: 1, Val_Cop_Ch: 3.2, Val_Pabs_Ch: 1.4, Statut_Donnee_Ecs: 2, Statut_Val_Pivot_Ecs: 2, Lim_Theta_Ch: 1, Theta_Min_Am_Ch: 5, Theta_Max_Av_Ch: 58, Statut_Fonct_Part_Ch: 2, Statut_Taux_Ch: 2, Taux_Ch: 0.03 }
    const { heating, ecs } = pumpOf(importRseeEnergy(house({ machine })))
    expect(heating).toMatchObject({ performance: { kind: 'DECLARED_COP', declaredCopPivot: 3.2, absorbedPowerPivotW: 1400 }, limits: { selector: 'EITHER', minimumSourceC: 5, maximumWaterC: 58 },
      idleRatio: { status: 'DECLARED', ratio: 0.03 }, compressor: { continuous: { status: 'SOURCE_DEFAULT' } } })
    expect(ecs.performance).toEqual({ kind: 'SOURCE_DEFAULT' })
    expect(pumpOf(importRseeEnergy(house({ machine: { Statut_Taux_Ch: 3, Taux_Ch: 0 } }))).heating.idleRatio).toEqual({ status: 'SOURCE_DEFAULT' })
  })

  it('takes a share of 0 at rest as written, and says so (AMB-379)', () => {
    const read = importRseeEnergy(house({ machine: { Statut_Taux_Ch: 0, Taux_Ch: 0 } }))
    expect(pumpOf(read).heating.idleRatio).toEqual({ status: 'CERTIFIED', ratio: 0 })
    expect(codes(read.approximated)).toContain('EXTRACT_AIR_PUMP_AT_REST')
  })

  it.each([
    ['tests at another temperature of the air', { machine: { Theta_Amont_Air_Extrait_Eau_Ch: 2 } }, 'HEAT_PUMP_VALUES'],
    ['a missing test', { machine: { Theta_Aval_Air_Extrait_Eau_Ch: 3 } }, 'HEAT_PUMP_VALUES'],
    ['a compressor that only stops and starts', { machine: { Fonctionnement_Compresseur_Ch: 2 } }, 'HEAT_PUMP_VALUES'],
    ['a fan of its own', { air: { Pvent_Gaine: 30 } }, 'HEAT_PUMP_VALUES'],
    ['a unit that does not exist', { air: { Id_SF_Extraction: 9 } }, 'HEAT_PUMP_VALUES'],
    ['outdoor air in the mixture', { air: { Source_Amont_Air: 4 } }, 'HEATING_SYSTEM']
  ])('is refused with %s', (_, options, code) => {
    const read = importRseeEnergy(house(options))
    expect(codes(read.blockers)).toEqual([code])
    expect(read.declaration).toBeUndefined()
    expect(read.summer.declaration).toBeDefined()
  })

  it('stands in each flat, with the machines of its own flats for each group (AMB-379)', async () => {
    const alone = importRseeEnergy(onExtract(flats(2)))
    expect(codes(alone.blockers)).toEqual([])
    expect(pumpOf(alone).heating.identicalMachines).toBe(1)
    const only = xml => { const { zones } = importRseeGroups(xml); expect(zones).toHaveLength(1); return zones[0] }
    const counted = only(onExtract(onFirstPlant(together(flats(2, 3), flats(1, 3))))), apart = only(onExtract(together(flats(2), flats(1))))
    for (const { energy } of [counted, apart]) expect(energy.map(({ blockers }) => codes(blockers))).toEqual([[], []])
    for (const { approximated } of counted.energy) expect(codes(approximated)).toContain('WATER_HEATERS_BY_HOMES')
    const cepOf = async ({ energy, options }) => {
      const climate = teachingClimate(siteOf(energy[0].declaration))
      return (await simulateGroups(energy.map(({ declaration }) => compileDeclaration(declaration, climate)), { indicators: ['cep'], ...options })).cep.value
    }
    expect(await cepOf(counted)).toBeCloseTo(await cepOf(apart), 9)
    // AMB-367: with 200 and 50 m² the losses of three tanks count for 200/250 and 50/250.
    let group = 0
    const { energy } = only(onExtract(onFirstPlant(together(flats(2, 3), flats(1, 3)))).replace(/<SHAB>(\d+)</g, (_, area) => `<SHAB>${group++ === 1 ? area / 2 : area}<`))
    const shares = energy.map(({ declaration }) => component(declaration, 'heat-pump').system.storage.position.lossShare)
    expect(shares[0]).toBeCloseTo(1.2, 9)
    expect(shares[1]).toBeCloseTo(0.6, 9)
    // One tank too few: the file does not say who has none.
    for (const { blockers } of only(onExtract(onFirstPlant(together(flats(2, 2), flats(1, 2))))).energy) expect(codes(blockers)).toContain('ZONES_SHARE_PLANT')
  }, 120000)

  /** Two flats on one sort and a third on another, in one group. Each has a third of the floor. */
  const inOneGroup = (first = flats(2), other = flats(1, 1, { crossed: false })) => {
    const two = onExtract(together(first, other)), inside = (text, name) => [...text.matchAll(new RegExp(`<${name}>(.*?)</${name}>`, 'gs'))].map(([, found]) => found), groups = inside(two, 'Groupe')
    let one = replaced(two, `<Groupe>${groups[1]}</Groupe>`, '')
    for (const name of ['Emetteur_Collection', 'Emetteur_ECS_Collection', 'Bouche_Conduit_Collection']) one = replaced(one, `</${name}>`, () => inside(groups[1], name)[0] + `</${name}>`)
    const parts = { Rat_s_ch: [2 / 3, 1 / 3], Rat_em_e: [1 / 3, 1 / 3, 1 / 3] }
    for (const [name, values] of Object.entries(parts)) { let i = 0; one = one.replace(new RegExp(`<${name}>[^<]*<`, 'g'), () => `<${name}>${values[i++]}<`) }
    return one
  }

  it('may be of two sorts in one group, each with its tank, circuit and taps (AMB-431)', async () => {
    const read = importRseeEnergy(inOneGroup())
    expect(codes(read.blockers)).toEqual([])
    expect(codes(read.approximated)).toContain('HEAT_PUMPS_OF_HOMES')
    const { system, hydraulic } = component(read.declaration, 'heat-pump'), { unlikeHomes: { servedAreaRatio, servesOutlets, heatPumps: [other] } } = system, alone = component(importRseeEnergy(onExtract(flats(2))).declaration, 'heat-pump')
    expect([system.homes, system.tanks, system.heatPump.heating.identicalMachines, servesOutlets]).toEqual([3, 2, 2, [0, 1]])
    expect([other.system.homes, other.system.tanks, other.system.heatPump.heating.identicalMachines, other.servesOutlets]).toEqual([3, 1, 1, [2]])
    expect(servedAreaRatio).toBeCloseTo(2 / 3, 9)
    expect(other.servedAreaRatio).toBeCloseTo(1 / 3, 9)
    // Two of three homes have the circuit of the first record.
    expect(hydraulic.nominalFlowM3PerHour).toBeCloseTo(alone.hydraulic.nominalFlowM3PerHour * 2 / 3, 9)
    const report = await run(read.declaration), { annual } = report.finalEnergy.detail
    for (const key of ['dh', 'cep']) expect(report[key].status, JSON.stringify(report[key])).toBe('computed')
    expect(annual.sortsOfHomes).toHaveLength(2)
    expect(annual.sortsOfHomes.reduce((sum, item) => sum + item.ecs, 0)).toBeCloseTo(annual.services.ecs.suppliedEnergy, 3)
  }, 60000)

  it('is named when a home of such a group has no tank of its own, and not when two sorts stand in two zones', () => {
    expect(codes(importRseeEnergy(inOneGroup(flats(2, 1))).blockers)).toContain('UNLIKE_HEAT_PUMPS')
    expect(importRseeGroups(onExtract(joined(flats(2), flats(1, 1, { crossed: false })))).zones.flatMap(({ energy }) => energy.map(({ blockers }) => codes(blockers)))).toEqual([[], []])
  })
})
