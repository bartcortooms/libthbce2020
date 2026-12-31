// DH and Cep of a building of flats in two zones, each with its equipment (AMB-206).
import { beforeAll, describe, expect, it } from 'vitest'
import { compileBioclimatic, compileDeclaration, importRsee, importRseeEnergy, importRseeSummer, importRseeZones, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'
import { codes, component, joined, leaves, replaced, tied } from './rsee-homes.js'

// Air crosses the two flats of the first zone and not the three of the second.
const crossed = tied(2), sided = tied(3, { crossed: false }), whole = joined(crossed, sided)
const copy = value => globalThis.structuredClone(value)
const climate = teachingClimate(siteOf(importRseeSummer(crossed).envelope.declaration))
const compiled = declaration => compileDeclaration(declaration, climate)
const declarationsOf = xml => importRseeZones(xml).zones.map(zone => {
  expect(codes(zone.blockers)).toEqual([])
  return zone.declaration
})
const run = (declarations, options) => simulateZones(declarations.map(compiled), options)

describe('two zones of flats, each with its own plant', () => {
  let both, alone
  beforeAll(async () => {
    both = await run(declarationsOf(whole))
    alone = []
    for (const xml of [crossed, sided]) alone.push(await simulate(compiled(importRseeEnergy(xml).declaration)))
  }, 120000)

  it('gives each zone the results that it has as a building of its own', () => {
    expect(Math.abs(alone[0].dh.value - alone[1].dh.value)).toBeGreaterThan(100)
    for (const [i, zone] of both.zones.entries()) for (const key of ['bbio', 'dh', 'finalEnergy', 'cep', 'cepNr']) expect(zone[key].value, key).toBeCloseTo(alone[i][key].value, 9)
    expect(both).not.toHaveProperty('dh')
    expect(both).not.toHaveProperty('sharedHeatingDays')
  })
  // The calculation in Rust was written from the specification alone (docs/fast.md).
  it('has the same Bbio in the fast calculation, by zone and as one building', async () => {
    const fast = await loadFast()
    for (const [i, xml] of [crossed, sided].entries()) expect(fast.bbio(compiled(importRseeEnergy(xml).declaration)).bbio).toBeCloseTo(alone[i].bbio.value, 6)
    expect(fast.bbio(compileBioclimatic(importRsee(whole).declaration, climate)).bbio).toBeCloseTo(both.bbio.value, 6)
  })
  it('gives the building the amounts of both over 200 and 300 m²', () => {
    expect([both.areaM2, both.flats]).toEqual([500, 5])
    // Annexe III Eqs. 2377 and 2414: 0.4 of one and 0.6 of the other.
    for (const key of ['bbio', 'cep', 'cepNr']) expect(both[key].value, key).toBeCloseTo(0.4 * alone[0][key].value + 0.6 * alone[1][key].value, 9)
    // The energy of a zone is that of its mean flat (AMB-180).
    expect(both.finalEnergy).toMatchObject({ unit: 'kWh/year', value: expect.closeTo(2 * alone[0].finalEnergy.value + 3 * alone[1].finalEnergy.value, 6) })
  })
})

describe('what two zones share', () => {
  // The second zone leaks and loses much more, so it heats for longer. Its emitters hang on the 9 kW of the first, and its own 13.5 kW are gone.
  const cold = replaced(replaced(sided, /<Q4PaSurf>0.6</, '<Q4PaSurf>3<'), /<Uk>0.2</g, '<Uk>0.8<')
  const shared = connection => replaced(replaced(replaced(joined(crossed, cold), /(<Distribution_Intergroupe_Chaud><Index>101<.*?<Id_Gen>)101</s, '$11<'), /<Generation><Index>101<.*?<\/Generation>/s, ''),
    /<Idraccord_Reseau_Gen>0</g, `<Idraccord_Reseau_Gen>${connection}<`)

  it('shares the power of common heaters by area', () => {
    const { zones } = importRseeZones(shared(1)), generators = zones.map(zone => zone.declaration.installation.components[0].generator)
    for (const zone of zones) expect(codes(zone.approximated)).toContain('ZONES_SHARE_HEATERS')
    expect(generators[0].generationId).toBe(generators[1].generationId)
    // 9 kW over 500 m², for flats of 100 m².
    for (const { nominalPower } of generators) expect(nominalPower).toBeCloseTo(1800, 9)
    expect(codes(importRseeZones(whole).zones[0].approximated)).not.toContain('ZONES_SHARE_HEATERS')
  })

  it('gives both the longest heating season when the common heaters are always connected, and each its own with isolation', async () => {
    const options = { indicators: ['finalEnergy', 'cep'], hours: 'all' }, days = ({ hours }) => hours.energy.filter(row => row.hour % 24 === 0 && row.heatingAuthorized).length
    // Strong enough for every hour: where they are not, the text divides their heat by what each zone asks, and the library by area (AMB-233).
    const strong = connection => declarationsOf(shared(connection)).map(zone => { zone.installation.components[0].generator.nominalPower *= 5; return zone })
    const permanent = await run(strong(1), options), isolated = await run(strong(0), options)
    const [first, second] = permanent.zones
    // Annexe III Eqs. 839 and 840.
    expect(first.hours.energy.map(row => row.heatingAuthorized)).toEqual(second.hours.energy.map(row => row.heatingAuthorized))
    expect(permanent.sharedHeatingDays.together).toBe(days(first))
    for (const own of permanent.sharedHeatingDays.zones) expect(own).toBeLessThanOrEqual(permanent.sharedHeatingDays.together)
    // Eq. 841.
    expect(isolated).not.toHaveProperty('sharedHeatingDays')
    expect(days(isolated.zones[0])).toBeLessThan(days(isolated.zones[1]))
    expect(first.finalEnergy.value).toBeGreaterThan(isolated.zones[0].finalEnergy.value)
    expect(second.finalEnergy.value).toBeCloseTo(isolated.zones[1].finalEnergy.value, 9)
    const fast = await loadFast()
    for (const [connection, { cep }] of [[1, permanent], [0, isolated]]) expect(fast.cepZones(strong(connection).map(compiled)).cep, String(connection)).toBeCloseTo(cep.value, 3)
  }, 120000)

  it('shares a lift by the load that serves each zone', async () => {
    const lifted = serves => replaced(whole, '</Batiment>', `<Ascenseur_Collection><Ascenseur>${leaves({ Index: 1, H: 9, Netage: 3, C: serves, Q: 630, V: 1, TechMac: 0, Cp: 0.45, ScVeille: 0 })}</Ascenseur></Ascenseur_Collection></Batiment>`)
    const { zones } = await run(declarationsOf(lifted('1 2')), { indicators: ['finalEnergy'] }), wh = zones.map(zone => zone.finalEnergy.detail.annual.lifts.liftsWh)
    // Annexe III Eq. 2309: one lift is the whole load of each zone, so each has half of its energy, for 2 and for 3 flats.
    expect(wh[0]).toBeGreaterThan(0)
    expect(2 * wh[0]).toBeCloseTo(3 * wh[1], 6)
    // A lift for the second zone alone.
    expect(declarationsOf(lifted('2')).map(({ installation }) => installation.house.thc.installedUses.occupantMobility)).toEqual(['NONE', 'LIFTS'])
  }, 60000)

  const tankOfBoth = replaced(replaced(whole, /(<Distribution_Intergroupe_ECS><Index>101<.*?<Id_Gen>)120</s, '$120<'), /<Generation><Index>120<.*?<\/Generation>/s, '')
  it('gives each zone its part of a tank of both in the heated volume', () => {
    const { zones } = importRseeZones(tankOfBoth), waters = zones.map(({ summer }) => summer.declaration.installation.components.find(item => item.id === 'hot-water').system)
    // Two tanks for five flats, by area: 2/5 of them for each flat, as all flats are alike.
    for (const { tanksPerHome } of waters) expect(tanksPerHome).toBeCloseTo(2 / 5, 12)
    // For Cep too, because the flats draw as their floor area says (AMB-347).
    for (const { summer, blockers, declaration } of zones) {
      expect(codes(summer.approximated)).toContain('TANKS_OF_GROUPS')
      expect(codes(blockers)).toEqual([])
      expect(component(declaration, 'hot-water').system).toMatchObject({ tanksPerHome: expect.closeTo(2 / 5, 12), partOfTanks: true })
    }
  })
  it('refuses a tank of both zones there when something is burnt for it', () => {
    const burnt = replaced(tankOfBoth, /Source_Ballon_Appoint_Effet_Joule>/g, 'Source_Ballon_Appoint_Combustion>')
    for (const { summer } of importRseeZones(burnt).zones) expect(codes(summer.blockers)).toContain('ZONES_SHARE_GENERATION')
  })
  it('gives each zone its part of a loop on tanks outside, for DH', () => {
    const loop = { Index: 1, Type_Reseau_Intergroupe_ECS: 1, l_vc_prim_bcl_e: 60, l_hvc_prim_bcl_e: 10, u_prim_e: 0.2, p_circ_prim_e: 40, Id_Gen: 20 }
    const looped = replaced(replaced(replaced(tankOfBoth, /<Distribution_Intergroupe_ECS_Collection>.*<\/Distribution_Intergroupe_ECS_Collection>/s,
      `<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS>${leaves(loop)}</Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>`),
    /<Id_Dist_Primaire>101</g, '<Id_Dist_Primaire>1<'), '<Index>20</Index><Id_Bat>1</Id_Bat><Pos_Gen>1<', '<Index>20</Index><Id_Bat>1</Id_Bat><Pos_Gen>0<')
    const { zones } = importRseeZones(looped)
    // Annexe III Eqs. 1737 and 2361: 60 m for 200 and 300 m².
    expect(zones.map(({ summer }) => summer.declaration.installation.components.find(item => item.id === 'hot-water').system.secondary.primaryNetwork))
      .toMatchObject([{ homes: 2, heatedLength: 24, outsideLength: 4, pumpPowerW: 16 }, { homes: 3, heatedLength: 36, outsideLength: 6, pumpPowerW: 24 }])
    for (const zone of zones) expect(codes(zone.blockers)).toEqual(expect.arrayContaining(['HOT_WATER_NETWORK', 'ZONES_SHARE_PLANT']))
  })
  it('refuses a tank that the file ties to no taps, which may serve both', () => {
    const loose = replaced(whole, /<Distribution_Intergroupe_ECS><Index>101<.*?<\/Distribution_Intergroupe_ECS>/s, '')
    for (const { summer } of importRseeZones(loose).zones) expect(codes(summer.blockers)).toContain('ZONES_SHARE_GENERATION')
  })
})

describe('what a pair of studies must be', () => {
  const declared = declarationsOf(whole)
  const refusal = async change => {
    const pair = copy(declared)
    change(pair)
    try { await run(pair, { indicators: ['bbio'] }) } catch (error) { return error.issues[0].path }
    throw new Error('Expected a refusal')
  }
  it('refuses two zones that the text makes one, or that belong to two buildings', async () => {
    expect(await refusal(([first]) => { first.building.zones[0].infiltrationGeometry.winterTraversant = false })).toMatch(/winterTraversant$/)
    expect(await refusal(([first]) => { first.building.id = 'another' })).toBe('zones[1].building')
    expect(await refusal(pair => { pair.length = 1 })).toBe('zones')
  })
  it('refuses a water heater of both, and heaters with two connections', async () => {
    const water = ({ installation }) => installation.components.find(item => item.id === 'hot-water').system
    expect(await refusal(([first, second]) => {
      const id = water(first).generator.generationId
      for (const part of ['generator', 'tank', 'emitter']) water(second)[part].generationId = id
    })).toBe('zones[1].installation.components')
    expect(await refusal(([first, second]) => {
      second.installation.components[0].generator.generationId = first.installation.components[0].generator.generationId
      second.installation.components[0].start.thc.carry.generationId = first.installation.components[0].generator.generationId
      second.installation.house.thc.seasonalNetworkConnections.connection = 'PERMANENT'
    })).toMatch(/seasonalNetworkConnections$/)
  })
})
