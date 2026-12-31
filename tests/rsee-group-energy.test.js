// The Cep of homes which a study file describes as several thermal groups of one zone (AMB-233). The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeGroups, simulate, simulateGroups, siteOf, teachingClimate } from 'libthbce2020'
import { pipesOfTwoZonesHour } from '../dist/method/core/thermal-model/zones-on-one-plant.js'
import { codes, component, onFirstPlant, replaced, sharedGas, sharedPump, tied, together, withPanels } from './rsee-homes.js'

const near = (found, wanted, name, precision = 1e-5) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const only = (xml, options) => { const { zones } = importRseeGroups(xml, options); expect(zones).toHaveLength(1); return zones[0] }
const blockersOf = xml => importRseeGroups(xml).zones.flatMap(({ energy }) => energy.map(({ blockers }) => codes(blockers)))
const indicators = ['dh', 'finalEnergy', 'cep']
const run = ({ energy, options }, more = {}) => {
  expect(energy.map(({ blockers }) => codes(blockers))).toEqual(energy.map(() => []))
  const climate = teachingClimate(siteOf(energy[0].declaration))
  return simulateGroups(energy.map(({ declaration }) => compileDeclaration(declaration, climate)), { indicators, ...options, ...more })
}
const alone = xml => { const { declaration } = importRseeEnergy(xml); return simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators }) }
const airy = xml => replaced(xml, /<Uk>0.2</g, '<Uk>0.5<')

describe('groups with their own heaters in a study file', () => {
  const file = together(tied(3), airy(tied(1)))

  it('have the real installation that a file with one group gives, and the study for DH as before', () => {
    const { groups, energy } = only(file)
    expect(energy.map(({ summer }) => summer)).toEqual(groups)
    for (const [i, xml] of [tied(3), airy(tied(1))].entries()) {
      const { declaration } = importRseeEnergy(xml), own = energy[i].declaration, idOf = study => study.building.zones[0].groups[0].id
      const named = JSON.stringify(own.installation).replaceAll('-group-bay-', '-bay-').replace(/-group-\d-bay-/g, '-bay-').replaceAll(own.id, declaration.id).replaceAll(idOf(own), idOf(declaration))
      expect(JSON.parse(named)).toEqual(declaration.installation)
    }
  })

  it('have the Cep of all homes in one group when they are equal', async () => {
    const [both, whole] = [await run(only(together(tied(2), tied(3)))), await alone(tied(5))]
    expect(both).toMatchObject({ homes: 5, areaM2: 500 })
    for (const { value } of [both.cep, ...both.groups.map(({ cep }) => cep)]) near(value, whole.cep.value, 'Cep')
  }, 120000)

  it('share the lifts of the zone, also when their flats differ in size', async () => {
    // Three flats of 100 m² and two of 113 m²: their mean area is not a round number for a computer.
    const larger = replaced(tied(2), /<(SHAB|V)>([\d.]+)</g, (_, name, value) => `<${name}>${1.13 * value}<`)
    const lift = '<Ascenseur_Collection><Ascenseur><Index>1</Index><H>11.2</H><Netage>4</Netage><C>1</C><Q>630</Q><V>1</V><TechMac>1</TechMac><Cp>0.5</Cp><ScVeille>1</ScVeille></Ascenseur></Ascenseur_Collection>'
    const zone = only(replaced(together(tied(3), larger), '</Batiment>', lift + '</Batiment>'))
    expect(zone.energy.map(({ blockers }) => codes(blockers))).toEqual([[], []])
    for (const { declaration } of zone.energy) expect(declaration.installation.house.thc.installedUses.lifts.zones).toEqual([expect.objectContaining({ numberOfDwellings: 5, averageDwellingArea: expect.closeTo(0.9 * 526 / 5, 10) })])
    const { cep, groups } = await run(zone)
    expect([cep, ...groups.map(group => group.cep)].map(({ status }) => status)).toEqual(['computed', 'computed', 'computed'])
  }, 120000)

  it('take the date of the caller when the file has none', () => {
    const undated = file.replace(/<Date_depot_PC>.*?<\/Date_depot_PC>/s, '')
    expect(blockersOf(undated)).toEqual([['PERMIT_DATE'], ['PERMIT_DATE']])
    for (const { declaration } of only(undated, { permitDepositDate: '2025-01-01' }).energy) expect(declaration.permitDepositDate).toBe('2025-01-01')
  })
})

describe('one plant for the groups of a study file', () => {
  it('is described whole in the study of each, with the electric heaters of its own', () => {
    const file = onFirstPlant(together(sharedPump(2, { backup: 'boiler', rails: 0.08 }), sharedPump(3, { rails: 0.12 }))), pumps = only(file).energy.map(({ declaration, blockers }) => { expect(codes(blockers)).toEqual([]); return component(declaration, 'heat-pump') })
    for (const { system, hydraulic } of pumps) {
      expect(system.homes).toBe(5)
      expect(hydraulic.intergroup).toMatchObject({ kind: 'SHARED_PIPES', homes: 5, heatedLengthM: 80 })
      expect(system.secondary.primaryNetwork).toMatchObject({ kind: 'LOOP', homes: 5 })
      expect(system.boilerBackup.generator.count).toBe(pumps[0].system.boilerBackup.generator.count)
    }
    expect(new Set(pumps.map(({ system }) => system.heatPump.generationId)).size).toBe(1)
    // 0.5 kW for each flat.
    expect(pumps.map(({ emitter }) => [emitter.electric.servedAreaRatio, emitter.electric.generator.nominalPower])).toEqual([[0.08, 500], [0.12, 500]])
  })

  it.each([['heat pumps', sharedPump], ['gas boilers', sharedGas]])('gives equal flats on %s the Cep of all in one group', async (_, plant) => {
    const [both, whole] = [await run(only(onFirstPlant(together(plant(2), plant(3))))), await alone(plant(5))]
    for (const { value } of [both.cep, ...both.groups.map(({ cep }) => cep)]) near(value, whole.cep.value, 'Cep')
    for (const { dh } of both.groups) near(dh.value, whole.dh.value, 'DH')
  }, 240000)
})

describe('a tank with its machine for each house, counted in one generation (AMB-234)', () => {
  const houses = xml => replaced(replaced(xml, '<Usage>2<', '<Usage>1<'), /<nb_lgt_gr_em_e>1<\/nb_lgt_gr_em_e>/g, '')
  const counted = tanks => houses(together(tied(2), airy(tied(1)), { tanks }))

  it('is the equipment that each house has when the file gives it its own generation', async () => {
    const zone = only(counted(3)), apart = only(houses(together(tied(2), airy(tied(1)))))
    expect(zone.options).toEqual({ houses: [2, 1] })
    zone.energy.forEach(({ declaration, approximated }, i) => {
      expect(declaration.installation).toEqual(apart.energy[i].declaration.installation)
      expect(codes(approximated)).toContain('MACHINES_OF_HOUSES')
      expect(codes(approximated)).not.toContain('TANKS_OF_GROUPS')
    })
    expect((await run(zone)).cep.value).toBe((await run(apart)).cep.value)
  }, 120000)

  it('leaves the study for DH alone with its part by floor area, and needs one for each house', () => {
    for (const { approximated } of only(counted(3)).groups) expect(codes(approximated)).toContain('TANKS_OF_GROUPS')
    for (const found of blockersOf(counted(2))) expect(found).toContain('ZONES_SHARE_PLANT')
  })
})

describe('houses on one generation that also heats their rooms (AMB-234)', () => {
  const houses = xml => replaced(replaced(xml, /<Usage>2</g, '<Usage>1<'), /<nb_lgt_gr_em_e>\d+<\/nb_lgt_gr_em_e>/g, '')
  const own = { tank: { nb_assembl: 2 }, generation: { Id_Bat: 1, Pos_Gen: 1, Id_Et: 0 }, pipes: { Type_Prim: 2, Lvc_Prim: 0, Lhvc_Prim: 0, Pcirc_Prim_Ch: 0 }, loop: { Type_Reseau_Intergroupe_ECS: 0 } }
  const inRow = second => only(houses(onFirstPlant(together(sharedPump(1, own), second(sharedPump(1, own))))))

  it('are described with all tanks and machines, and their waters meet without pipes in between (AMB-623)', () => {
    const { energy, options } = inRow(xml => xml)
    expect(options).toEqual({ houses: [1, 1] })
    for (const { declaration, blockers, approximated } of energy) {
      expect(codes(blockers)).toEqual([])
      expect(codes(approximated)).not.toContain('MACHINES_OF_HOUSES')
      const { system, hydraulic } = component(declaration, 'heat-pump')
      expect([system.homes, system.tanks, system.heatPump.heating.identicalMachines]).toEqual([2, 2, 4])
      expect(hydraulic.intergroup).toMatchObject({ kind: 'SHARED_PIPES', homes: 2, heatedLengthM: 0, unheatedLengthM: 0, pumpControl: 'NO_PUMP' })
      // Eqs. 907 and 918 by hand: (45 + (0.3 × 40 + 0.1 × 30) / 0.4) / 2 = (45 + 37.5) / 2 = 41.25 °C. The warmer of two separate branches is at 42.5 °C.
      const circuit = (flowM3PerHour, departureC) => ({ askedWh: 1000, lossModulation: 1, flowM3PerHour, nominalFlowM3PerHour: 1, residualFlowM3PerHour: 0, departureC, returnC: departureC - 5 })
      const beside = { zone: { homes: 1, homesTogether: 2, areaShare: 0.5 }, other: { circuit: circuit(0.1, 35) }, carry: { heatingWh: 0, hotWaterWh: 0 } }
      const hour = pipesOfTwoZonesHour(hydraulic.intergroup, circuit(0.3, 45), beside, 5)
      expect(hour.meanWaterC).toBeCloseTo(41.25, 12)
      expect([hour.insideLossWh, hour.outsideLossWh, hour.pumpWh]).toEqual([0, 0, 0])
    }
  })

  it('pay by what they ask in each hour, and by floor area when none asks (Eqs. 996 to 998)', async () => {
    // The second house loses more heat. Both have 100 m².
    const { groups } = await run(inRow(airy), { hours: 'all' }), [one, two] = groups.map(({ hours }) => hours.energy)
    let asked = 0, idle = 0
    one.forEach((hour, i) => {
      for (const service of ['heating', 'ecs']) {
        const heat = [hour, two[i]].map(({ services }) => services[service].freshWh), used = [hour, two[i]].map(({ electricityWh }) => electricityWh[service]), all = heat[0] + heat[1]
        near(used[0], (used[0] + used[1]) * (all > 0 ? heat[0] / all : 0.5), `${service} in hour ${i}`)
        if (used[0] > 0 && all > 0) asked++
        if (used[0] > 0 && all === 0) idle++
      }
    })
    expect(asked).toBeGreaterThan(1000)
    expect(idle).toBeGreaterThan(100)
  }, 120000)
})

describe('what stands in the way of Cep', () => {
  it('is named, and DH stays', () => {
    const houses = xml => replaced(replaced(xml, /<Usage>2</g, '<Usage>1<'), /<nb_lgt_gr_em_e>\d+<\/nb_lgt_gr_em_e>/g, '')
    const panelled = importRseeGroups(withPanels(houses(together(tied(2), tied(1))))).zones[0]
    expect(panelled.energy.map(({ blockers }) => codes(blockers))).toEqual([['ELECTRICITY_PRODUCTION'], ['ELECTRICITY_PRODUCTION']])
    expect(panelled.groups.every(({ declaration }) => declaration !== undefined)).toBe(true)
  })

  it('is nothing for tanks of all flats, also when they are not one for each: every group has its part by floor area (AMB-347)', () => {
    for (const tanks of [1, 3, 5]) for (const { blockers, declaration } of only(together(tied(2), tied(2), { tanks })).energy) {
      expect(codes(blockers)).toEqual([])
      expect(component(declaration, 'hot-water').system).toMatchObject({ tanksPerHome: tanks / 4, partOfTanks: true })
    }
  })

  it('is not there for one group: the study is that of importRseeEnergy', () => {
    const [{ declaration }] = only(tied(2)).energy
    expect(declaration).toEqual(importRseeEnergy(tied(2)).declaration)
  })
})
