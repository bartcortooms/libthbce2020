// AMB-257: several buildings of a study file on one plant. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeBuildings, importRseeEnergy, importRseeZones, simulate, simulateBuildings, siteOf, teachingClimate } from 'libthbce2020'
import { codes, component, inTwoBuildings, joined, onFirstPlant, onNetwork, replaced, sharedGas, sharedPump, tied } from './rsee-homes.js'

const near = (found, wanted, name, precision = 1e-5) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
/** The second building on the generation of the first, with pipes and a loop of its own. */
const withOwnPipes = xml => replaced(replaced(xml, /<Generation><Index>107<.*?<\/Generation>/s, ''), /<Id_Gen>107</g, '<Id_Gen>7<')
const open = (xml, options = { building: 0 }) => {
  const { buildings } = importRseeBuildings(xml, options)
  for (const { blockers } of buildings.flatMap(({ zones }) => zones)) expect(codes(blockers)).toEqual([])
  return buildings
}
const pumpsOf = buildings => buildings.map(({ zones }) => zones.map(({ declaration }) => component(declaration, 'heat-pump')))
const run = async (buildings, indicators = ['cep']) => {
  const climate = teachingClimate(siteOf(buildings[0].zones[0].declaration))
  return simulateBuildings(buildings.map(({ zones }) => zones.map(({ declaration }) => compileDeclaration(declaration, climate))), { indicators })
}
const alone = async xml => { const { declaration } = importRseeEnergy(xml); return simulate(compileDeclaration(declaration, teachingClimate(siteOf(declaration))), { indicators: ['cep'] }) }

describe('several buildings of a study file on one plant', () => {
  it.each([['heat pumps', sharedPump], ['gas boilers', sharedGas], ['a substation', count => onNetwork(count, { inside: false })]])('have the Cep of one building when their flats are alike, on %s', async (_, plant) => {
    const both = open(onFirstPlant(inTwoBuildings(plant(2), plant(3)))), whole = await alone(plant(5)), { buildings } = await run(both)
    expect(buildings).toHaveLength(2)
    expect(buildings.map(({ flats }) => flats)).toEqual([2, 3])
    for (const { cep } of buildings) near(cep.value, whole.cep.value, 'Cep')
  }, 240000)

  it('share the pipes that serve them all, or keep their own', () => {
    const file = inTwoBuildings(sharedPump(2), sharedPump(3)), common = pumpsOf(open(onFirstPlant(file))).flat(), own = pumpsOf(open(withOwnPipes(file))).flat()
    const homes = pumps => pumps.map(({ system, hydraulic }) => [system.homes, hydraulic.intergroup.homes, system.secondary.primaryNetwork.homes])
    expect(homes(common)).toEqual([[5, 5, 5], [5, 5, 5]])
    expect(homes(own)).toEqual([[5, 2, 2], [5, 3, 3]])
    // The loop of the file is 60 m long inside. It stands whole in both studies, and is not cut by floor area.
    expect(common.map(({ system }) => system.secondary.primaryNetwork.heatedLength)).toEqual([60, 60])
    expect(new Set(common.map(({ system }) => system.heatPump.generationId)).size).toBe(1)
  })

  it('may have two zones, with pipes for these alone', async () => {
    // Zones of 1 and 2 flats on the pipes of their building, and a building of 3 flats.
    const first = onFirstPlant(joined(sharedPump(1), sharedPump(2, { crossed: false }))), buildings = open(withOwnPipes(inTwoBuildings(first, sharedPump(3))))
    expect(pumpsOf(buildings).map(zones => zones.map(({ system, hydraulic }) => [system.homes, hydraulic.intergroup.homes]))).toEqual([[[6, 3], [6, 3]], [[6, 3]]])
    const report = await run(buildings)
    expect(report.buildings.map(({ cep, zones }) => [cep.status, zones.length])).toEqual([['computed', 2], ['computed', 1]])
  }, 120000)

  it('come together whichever one is asked for, and a building that shares nothing comes alone', () => {
    const shared = onFirstPlant(inTwoBuildings(sharedPump(2), sharedPump(3)))
    expect(open(shared, { building: 1 })).toEqual(open(shared, { building: 0 }))
    const apart = inTwoBuildings(tied(2), tied(3))
    expect(open(apart, { building: 1 })).toEqual([importRseeZones(apart, { building: 1 })])
  })

  it('stay refused one by one, and with a plant among the rooms of one of them', () => {
    const shared = onFirstPlant(inTwoBuildings(sharedPump(2), sharedPump(3)))
    expect(codes(importRseeZones(shared, { building: 0 }).zones[0].blockers)).toContain('SHARED_BOILER_VALUES')
    const inside = { generation: { Pos_Gen: 1, Id_Et: 0 } }, found = importRseeBuildings(onFirstPlant(inTwoBuildings(sharedPump(2, inside), sharedPump(3, inside))), { building: 0 }).buildings
    expect(found).toHaveLength(1)
    expect(found[0].zones[0].blockers.length).toBeGreaterThan(0)
  })
})
