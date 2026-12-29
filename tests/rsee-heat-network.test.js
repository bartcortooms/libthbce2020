// AMB-252: the substation of a heat network in a study file, with its tank, shared pipes and loop. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeGroups, importRseeZones, simulate, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { alike } from '../dist/rsee-row.js'
import { codes, component, onNetwork, onNetworkWithoutTank, onOneBoiler, flatsInTwoParts } from './rsee-homes.js'

const imported = given => { const found = importRseeEnergy(onNetwork(4, given)); expect(codes(found.blockers)).toEqual([]); return found }
const blockersOf = given => codes(importRseeEnergy(onNetwork(4, given)).blockers)

describe('the substation of a building', () => {
  it('is read with its network, tank, pipes and loop', () => {
    const { declaration, mapped, approximated } = imported(), { kind, installation, hotWater } = component(declaration, 'boiler')
    expect(codes(mapped)).toEqual(expect.arrayContaining(['HEAT_NETWORK', 'SHARED_HEATING_PIPES', 'HOT_WATER_LOOP', 'TANK', 'RADIATORS']))
    expect(codes(mapped)).not.toContain('SHARED_GAS_BOILER')
    expect(codes(approximated)).toContain('HEAT_NETWORK_READING')
    expect(kind).toBe('HEAT_NETWORK_SUBSTATION')
    // Code 1 is the second row of Tableau 247, and 2 the class itself.
    expect(installation).toMatchObject({ homes: 4, tank: { count: 1, volume: 300 }, hydraulic: { intergroup: { kind: 'SHARED_PIPES', homes: 4 } },
      generator: { kind, service: 'HEATING_AND_ECS', network: 'HIGH_TEMPERATURE_WATER', insulationClass: 2, count: 1, nominalPower: 64000, renewableShare: 0.4, location: 'HEATED_VOLUME' } })
    expect(hotWater.declaration.primaryNetwork).toMatchObject({ kind: 'LOOP', homes: 4 })
    expect(declaration.actualEquipment).toMatchObject({ heating: 'HEAT_NETWORK', domesticHotWater: 'HEAT_NETWORK_STORAGE' })
  })

  it.each([true, false])('gives a Cep, and a lower Cep,nr. Among the heated rooms: %s', async inside => {
    const { declaration, summer } = imported({ inside }), climate = teachingClimate(siteOf(declaration))
    expect(component(declaration, 'boiler').installation.generator.location).toBe(inside ? 'HEATED_VOLUME' : 'UNHEATED')
    const { dh, cep, cepNr, finalEnergy } = await simulate(compileDeclaration(declaration, climate), { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'] })
    expect([dh.status, cep.status, cepNr.status]).toEqual(['computed', 'computed', 'computed'])
    expect(cep.value - cepNr.value).toBeCloseTo(0.4 * finalEnergy.detail.annual.networkHeat.totalImported / 1000 / cep.detail.referenceSurface.value, 8)
    // The tank warms the rooms as the one of the study for summer does. That study holds the water at 55 °C.
    const own = (await simulate(compileDeclaration(summer.declaration, climate), { indicators: ['dh'] })).dh.value
    expect(Math.abs(dh.value - own) / own).toBeLessThan(0.01)
  }, 60000)

  it('takes a loop without losses as written, and says so', () => {
    const { declaration, approximated } = imported({ loop: { u_prim_e: 0 } })
    expect(codes(approximated)).toContain('LOOP_WITHOUT_LOSS')
    expect(component(declaration, 'boiler').hotWater.declaration.primaryNetwork.linearLossWPerMK).toBe(0)
    expect(codes(imported().approximated)).not.toContain('LOOP_WITHOUT_LOSS')
  })

  it('is refused without a value of its own or of its network', () => {
    for (const given of [{ substation: { P_Ess: 0 } }, { substation: { Reseau_Chaleur: 4 } }, { substation: { Isolation_Du_Reseau: 0 } }, { share: null }, { share: 1.4 }]) expect(blockersOf(given), JSON.stringify(given)).toEqual(['SHARED_BOILER_VALUES'])
    // For hot water alone.
    expect(blockersOf({ substation: { Id_Fou_Gen: 3 } })).toContain('HEATING_SYSTEM')
  })

  it('may serve two zones', async () => {
    const { zones } = importRseeZones(onOneBoiler(onNetwork(2, { inside: false }), onNetwork(3, { crossed: false, inside: false })))
    for (const { blockers } of zones) expect(codes(blockers)).toEqual([])
    const climate = teachingClimate(siteOf(zones[0].declaration)), report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), { indicators: ['cep', 'finalEnergy'] })
    expect(report.cep.status).toBe('computed')
  }, 120000)
})

describe('a substation without a tank (AMB-337)', () => {
  const read = given => importRseeEnergy(onNetworkWithoutTank(4, { inside: false, ...given })), indicators = ['dh', 'cep', 'finalEnergy']

  it('is read, and heats the water at the moment of use', () => {
    const { declaration, summer, mapped, approximated, blockers } = read(), { kind, installation, hotWater } = component(declaration, 'boiler')
    expect(codes(blockers)).toEqual([])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['SUBSTATION_WITHOUT_TANK', 'HEAT_NETWORK', 'SHARED_HEATING_PIPES', 'RADIATORS']))
    for (const code of ['HOT_WATER_NETWORK_MISSING', 'CHARGE_EXCHANGER', 'SUBSTATION_RADIATORS_REPRESENTED']) expect(codes(approximated)).not.toContain(code)
    expect(kind).toBe('HEAT_NETWORK_SUBSTATION')
    expect(installation).toMatchObject({ homes: 4, ecsOperatingWaterC: 60, generator: { nominalPower: 64000, insulationClass: 2, count: 1, location: 'UNHEATED' }, hydraulic: { intergroup: { kind: 'SHARED_PIPES', homes: 4 } } })
    expect(installation.tank).toBeUndefined()
    expect(hotWater.declaration.primaryNetwork).toBe('NONE')
    expect(declaration.actualEquipment).toMatchObject({ heating: 'HEAT_NETWORK', domesticHotWater: 'INSTANTANEOUS_HEAT_NETWORK' })
    expect(codes(summer.approximated)).toContain('SUBSTATION_RADIATORS_REPRESENTED')
    expect(summer.declaration.scenario.equipment).toMatchObject({ heating: 'HEAT_NETWORK', domesticHotWater: 'INSTANTANEOUS_HEAT_NETWORK' })
  })

  it('gives a DH and a Cep, with the draws and the losses of the pipes as its hot water', async () => {
    const { declaration, summer } = read(), climate = teachingClimate(siteOf(declaration))
    const { dh, cep, finalEnergy } = await simulate(compileDeclaration(declaration, climate), { indicators }), own = await simulate(compileDeclaration(summer.declaration, climate), { indicators: ['dh'] })
    expect([dh.status, cep.status, own.dh.status]).toEqual(['computed', 'computed', 'computed'])
    // But for a little heat left from the heating season, which the study for DH has not.
    expect(own.dh.value).toBeCloseTo(dh.value, 3)
    // The same with a tank and a loop, which lose heat, takes more of the network for the water.
    const tank = importRseeEnergy(onNetwork(4, { inside: false })).declaration
    const stored = await simulate(compileDeclaration(tank, climate), { indicators })
    const heat = report => report.finalEnergy.detail.annual.networkHeat.consumed
    expect(heat({ finalEnergy }).ecs).toBeGreaterThan(0)
    expect(heat({ finalEnergy }).ecs).toBeLessThan(heat(stored).ecs)
  }, 90000)

  it('leads taps to it that name a network which is not in the file, and says so', () => {
    const { declaration, approximated, blockers } = read({ linked: false })
    expect(codes(blockers)).toEqual([])
    expect(codes(approximated)).toContain('HOT_WATER_NETWORK_MISSING')
    expect(declaration.installation).toEqual(read().declaration.installation)
  })

  it('says that the results of a file count no hot water, for each zone and group (AMB-338)', () => {
    const none = { O_B_Ecs_annuel: 0, O_Cef_imp_ecs_annuel: 0 }, notes = results => {
      const xml = flatsInTwoParts({ results })
      return [...importRseeZones(xml).zones, ...importRseeGroups(xml).zones.flatMap(({ energy }) => energy ?? [])].map(({ approximated }) => codes(approximated).includes('FILE_WITHOUT_HOT_WATER'))
    }
    expect(notes(none).length).toBeGreaterThan(1)
    expect(new Set(notes(none))).toEqual(new Set([true]))
    expect(new Set(notes({ ...none, O_B_Ecs_annuel: 20 }))).toEqual(new Set([false]))
  })

  it('does not guess when something else could heat the water, or a value is missing', () => {
    const other = '<Generation><Index>9</Index><Pos_Gen>0</Pos_Gen></Generation></Generation_Collection>'
    expect(codes(importRseeEnergy(onNetworkWithoutTank(4, { linked: false }).replace('</Generation_Collection>', other)).blockers)).toContain('HOT_WATER_SYSTEM')
    for (const given of [{ water: 0 }, { substation: { P_Ess: 0 } }, { share: null }]) expect(codes(read(given).blockers), JSON.stringify(given)).toContain('BOILER_VALUES')
    // For heating alone.
    expect(codes(read({ substation: { Id_Fou_Gen: 1 } }).blockers)).toContain('HOT_WATER_SYSTEM')
  })

  it('may serve two zones', async () => {
    const { zones } = importRseeZones(onOneBoiler(onNetworkWithoutTank(2, { inside: false }), onNetworkWithoutTank(3, { crossed: false, inside: false })))
    for (const { blockers } of zones) expect(codes(blockers)).toEqual([])
    const climate = teachingClimate(siteOf(zones[0].declaration)), report = await simulateZones(zones.map(zone => compileDeclaration(zone.declaration, climate)), { indicators: ['dh', 'cep', 'finalEnergy'] })
    expect([report.cep.status, ...report.zones.map(zone => zone.dh.status)]).toEqual(['computed', 'computed', 'computed'])
  }, 120000)
})

describe('the radiators of homes', () => {
  const emitter = (flow, power) => ({ name: 'Emetteur', text: '', children: [{ name: 'Q_v_recirc_GV', text: String(flow), children: [] }, { name: 'P_VCV_gv', text: String(power), children: [] }] })
  it('are the same when only the airflow of a fan that takes no power differs', () => {
    expect(alike([emitter(10, 0), emitter(20, 0)])).toBe(true)
    expect(alike([emitter(10, 5), emitter(20, 5)])).toBe(false)
  })
})
