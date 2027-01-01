// AMB-621: homes in several buildings on one generation of electric heaters (Annexe III §8.4, Eqs. 839 to 841). All values are invented.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileDeclaration, declaration, exampleHouse, importRseeBuildings, importRseeZones, simulate, simulateBuildings, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { flatsOf } from './flats-fixture.js'
import { codes, inTwoBuildings, replaced, tied } from './rsee-homes.js'

const climate = teachingClimate(siteOf(exampleHouse('electric')))
const house = declaration(compile(exampleHouse('electric'), climate))
const heaters = house.installation.components.find(({ kind }) => kind === 'DIRECT_JOULE_HEATING').generator.generationId
/** The example house with other names, its walls and roof `loss` times as leaky to heat, on the same electric generation. */
function houseOf(name, loss, connection, from = house) {
  const study = JSON.parse(JSON.stringify(from).replaceAll(`"${house.building.id}"`, `"building-${name}"`).replaceAll(`"${house.building.zones[0].id}"`, `"zone-of-${name}"`))
  // Only the heaters stand on the common generation. Each house has a water heater of its own.
  const own = (value, { generationId } = value) => Object.assign(value, generationId === undefined || generationId === heaters ? {} : { generationId: `${generationId}-${name}` })
  const visit = value => { if (value !== null && typeof value === 'object') { own(value); Object.values(value).forEach(visit) } }
  visit(study.installation)
  for (const surface of [...study.building.envelope.walls, ...study.building.envelope.roofs]) if (surface.uValue !== undefined) surface.uValue *= loss
  study.installation.house.thc.seasonalNetworkConnections.connection = connection
  return compileDeclaration(study, climate)
}
const asked = { indicators: ['finalEnergy'], hours: 'all' }
/** The days on which the rooms get heat. */
const warmed = report => new Set(report.hours.energy.filter(({ electricityWh }) => electricityWh.heating > 0).map(({ hour }) => Math.floor(hour / 24)))

describe('two houses on one electric generation that is always connected', () => {
  let alone, both, houses
  beforeAll(async () => {
    houses = [1, 3].map((loss, i) => houseOf('ab'[i], loss, 'PERMANENT'))
    alone = []
    for (const study of houses) alone.push(await simulate(study, asked))
    both = await simulateBuildings(houses.map(study => [study]), { ...asked, indicators: ['finalEnergy', 'cep'] })
  }, 120000)

  it('are heated for as long as one of them is in its season (Eqs. 839 and 840)', () => {
    const { zones, together } = both.sharedHeatingDays, [first, second] = both.buildings.map(({ zones: [zone] }) => warmed(zone)), before = warmed(alone[0])
    expect(together).toBeGreaterThanOrEqual(Math.max(...zones))
    expect(together).toBeGreaterThan(zones[0])
    // The first house gets heat on days on which it had none, and never outside the season of both.
    expect([...first].filter(day => !before.has(day)).length).toBeGreaterThan(0)
    expect(new Set([...first, ...second]).size).toBeLessThanOrEqual(together + 1)
  })

  // There the heaters are one large one, whose electricity goes by what each house asks in the hour. Here each pays for its own heat, also when that comes an hour late (AMB-233).
  it('have the same Cep in the fast calculation', async () => {
    const { buildings } = (await loadFast()).cepBuildings(houses.map(study => [study]))
    both.buildings.forEach(({ cep }, b) => expect(buildings[b].cep).toBeCloseTo(cep.value, 2))
    // The heaters of 120 flats together do not ask more of the engine than its pipes can carry.
    const blocks = ['a', 'b'].map(name => [houseOf(name, 1, 'PERMANENT', flatsOf(globalThis.structuredClone(house), 60))])
    expect((await loadFast()).cepBuildings(blocks).buildings.every(({ cep }) => cep > 0)).toBe(true)
  })

  it('use no less than each alone, and each what its own rooms ask (Eqs. 1065 to 1070)', () => {
    both.buildings.forEach(({ zones: [zone] }, b) => {
      const { consumed } = zone.finalEnergy.detail.annual.electricity
      expect(consumed.heating).toBeGreaterThanOrEqual(alone[b].finalEnergy.detail.annual.electricity.consumed.heating - 1)
    })
  })
})

it('keeps the season of each when the generation is cut off outside it (Eq. 841)', async () => {
  const houses = [1, 3].map((loss, i) => houseOf('ab'[i], loss, 'ISOLATABLE')), { buildings, sharedHeatingDays } = await simulateBuildings(houses.map(study => [study]), { indicators: ['finalEnergy'] })
  expect(sharedHeatingDays).toBeUndefined()
  expect(buildings[0].zones[0].finalEnergy.value).toBe((await simulate(houses[0], { indicators: ['finalEnergy'] })).finalEnergy.value)
}, 60000)

describe('a study file with such homes', () => {
  /** The heaters of the second building on the generation of the first. */
  const onOne = connection => {
    const own = replaced(inTwoBuildings(tied(2), tied(3)), /<Generation><Index>101<.*?<\/Generation>/s, '')
    return replaced(replaced(own, '<Id_Gen>101<', '<Id_Gen>1<'), /(<Generation><Index>1<.*?<Idraccord_Reseau_Gen>)0/s, `$1${connection}`)
  }
  const heaterIds = buildings => buildings.flatMap(({ zones }) => zones.map(({ declaration: { installation } }) => installation.components.find(({ kind }) => kind === 'DIRECT_JOULE_HEATING').generator.generationId))

  it('has them together when the generation is always connected, whichever one is asked for', () => {
    const { buildings } = importRseeBuildings(onOne(1), { building: 0 })
    for (const { blockers } of buildings.flatMap(({ zones }) => zones)) expect(codes(blockers)).toEqual([])
    expect(heaterIds(buildings)).toEqual(['rsee-buildings-1-2-heating-generation', 'rsee-buildings-1-2-heating-generation'])
    expect(importRseeBuildings(onOne(1), { building: 1 }).buildings).toEqual(buildings)
  })

  it('has them one by one when it is not', () => {
    expect(importRseeBuildings(onOne(0), { building: 1 }).buildings).toEqual([importRseeZones(onOne(0), { building: 1 })])
  })
})
