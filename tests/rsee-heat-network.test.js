// AMB-252: the substation of a heat network in a study file, with its tank, shared pipes and loop. The files are invented.
import { describe, expect, it } from 'vitest'
import { compileDeclaration, importRseeEnergy, importRseeGroups, importRseeZones, simulate, simulateGroups, simulateZones, siteOf, teachingClimate } from 'libthbce2020'
import { alike } from '../dist/rsee-row.js'
import { codes, component, flatsInTwoParts, leaves, onFirstPlant, onNetwork, onNetworkWithoutTank, onOneBoiler, replaced, together } from './rsee-homes.js'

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

describe('a substation without a tank behind a hot-water loop (AMB-437)', () => {
  // 60 m of loop in the heated volume and 10 m outside it, 0.2 W/(m·K), and a pump of 40 W.
  const looped = (xml, more = {}) => replaced(xml, /<Distribution_Intergroupe_ECS>.*?<\/Distribution_Intergroupe_ECS>/s, `<Distribution_Intergroupe_ECS>${leaves({ Index: 1, Type_Reseau_Intergroupe_ECS: 1,
    l_vc_prim_bcl_e: 60, l_hvc_prim_bcl_e: 10, u_prim_e: 0.2, Is_Rechauf_Bcl_e: 0, type_gest_circ_e: 0, p_circ_prim_e: 40, Id_Gen: 7, Id_Et: 7, ...more })}</Distribution_Intergroupe_ECS>`)
  const zonesOn = (inside, more) => onOneBoiler(looped(onNetworkWithoutTank(2, { inside }), more), onNetworkWithoutTank(3, { crossed: false, inside }))
  const loopOf = declaration => component(declaration, 'boiler').hotWater.declaration.primaryNetwork, site = declaration => teachingClimate(siteOf(declaration))
  // Eqs. 1742 to 1744: water at 53 °C comes back at 48. 0.2 × 60 × (50.5 − 20) = 366 W for the whole building.
  const year = 8760, inHeated = 0.2 * 60 * 30.5

  it.each([[false], [true]])('is read for one group, and the rooms get the same from it (substation inside: %s)', async inside => {
    const { summer, declaration, mapped, blockers } = importRseeEnergy(looped(onNetworkWithoutTank(4, { inside })))
    expect([codes(summer.blockers), codes(blockers)]).toEqual([[], []])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['HOT_WATER_LOOP', 'SUBSTATION_WITHOUT_TANK']))
    const whole = { kind: 'LOOP', homes: 4, heatedLength: 60, outsideLength: 10, linearLossWPerMK: 0.2, pumpPowerW: 40 }
    expect([loopOf(summer.declaration), loopOf(declaration)]).toEqual([expect.objectContaining(whole), expect.objectContaining(whole)])
    const [alone, both] = await Promise.all([[summer.declaration, ['dh']], [declaration, ['dh', 'cep']]].map(([one, indicators]) => simulate(compileDeclaration(one, site(one)), { indicators, hours: 'all' })))
    expect(alone.dh.value).toBeCloseTo(both.dh.value, 2)
    const lost = both.hours.energy.map(hour => hour.hotWaterLoop)
    for (const hour of lost) if (Math.abs(hour.insideLossWh - inHeated / 4) > 1e-9 || Math.abs(hour.pumpWh - 10) > 1e-9) throw new Error('loop of an hour')
    // More heat from the loop in the rooms gives a higher DH, and the network gives the water and all losses.
    const without = importRseeEnergy(onNetworkWithoutTank(4, { inside })), plain = await simulate(compileDeclaration(without.declaration, site(declaration)), { indicators: ['dh', 'cep'], hours: 'all' })
    expect(both.dh.value).toBeGreaterThan(plain.dh.value)
    const heatOf = report => report.hours.energy.reduce((sum, hour) => sum + hour.services.ecs.suppliedWh, 0)
    // The pipes in the homes lose a little less in warmer rooms (Eq. 1732).
    expect((heatOf(both) - heatOf(plain)) / lost.reduce((sum, hour) => sum + hour.insideLossWh + hour.outsideLossWh, 0)).toBeCloseTo(1, 2)
  }, 120000)

  it.each([[false], [true]])('may serve two zones or two groups, each with its part by floor area (substation inside: %s)', async inside => {
    const { zones } = importRseeZones(zonesOn(inside)), groupsOfZones = importRseeGroups(zonesOn(inside)).zones.flatMap(({ energy }) => energy)
    for (const { summer, blockers } of [...zones, ...groupsOfZones]) expect([codes(summer.blockers), codes(blockers)]).toEqual([[], []])
    // Eq. 1737: 200 and 300 m². The mean home has 60 / 5 = 12 m in the heated volume in both.
    for (const own of [zones, groupsOfZones]) expect(own.map(({ summer }) => loopOf(summer.declaration)).map(({ homes, heatedLength, outsideLength }) => [homes, heatedLength, outsideLength].map(Math.round))).toEqual([[2, 24, 4], [3, 36, 6]])
    expect(codes(zones[0].summer.approximated)).toContain('LOOP_OF_BUILDINGS')
    const climate = site(zones[0].declaration), report = await simulateZones(zones.map(({ declaration }) => compileDeclaration(declaration, climate)), { indicators: ['dh', 'cep'], hours: 'all' })
    expect(report.cep.status).toBe('computed')
    const [first, second] = report.zones.map(zone => zone.hours.energy.reduce((sum, hour) => sum + hour.hotWaterLoop.insideLossWh, 0))
    expect(2 * first + 3 * second).toBeCloseTo(inHeated * year, 2)
    // DH alone gives each zone the same as the calculation of both.
    for (const [i, { summer }] of zones.entries()) expect((await simulate(compileDeclaration(summer.declaration, climate), { indicators: ['dh'] })).dh.value).toBeCloseTo(report.zones[i].dh.value, 2)

    const [pair] = importRseeGroups(onFirstPlant(together(looped(onNetworkWithoutTank(2, { inside })), onNetworkWithoutTank(3, { inside })))).zones
    for (const { summer, blockers } of pair.energy) expect([codes(summer.blockers), codes(blockers)]).toEqual([[], []])
    expect((await simulateGroups(pair.energy.map(({ declaration }) => compileDeclaration(declaration, climate)), { indicators: ['dh', 'cep'], ...pair.options })).cep.status).toBe('computed')
  }, 240000)

  it('may heat the water alone: DH does not depend on what heats the rooms, and Cep is refused (AMB-438)', async () => {
    // A second substation, for the rooms alone, and the first for hot water alone.
    const apart = xml => replaced(replaced(replaced(xml, /<Id_Fou_Gen>4</, '<Id_Fou_Gen>3<'), '</Generation_Collection>', `<Generation>${leaves({ Index: 8, Id_Bat: 0, Pos_Gen: 1 })}<Generateur_Collection><Generateur_Reseau_Fourniture>${
      leaves({ Index: 1, Rdim: 1, Id_Fou_Gen: 1, P_Ess: 64, Reseau_Chaleur: 1, Isolation_Du_Reseau: 2 })}</Generateur_Reseau_Fourniture></Generateur_Collection></Generation></Generation_Collection>`),
    /(<Distribution_Intergroupe_Chaud>.*?<Id_Gen>)7</s, (_, before) => before + '8<')
    const dh = async ({ declaration }) => (await simulate(compileDeclaration(declaration, site(declaration)), { indicators: ['dh'] })).dh.value
    for (const build of [xml => looped(xml), xml => xml]) {
      const own = importRseeEnergy(apart(build(onNetworkWithoutTank(4)))), one = importRseeEnergy(build(onNetworkWithoutTank(4)))
      expect([codes(own.summer.blockers), own.declaration, codes(own.blockers).includes('HOT_WATER_NETWORK')]).toEqual([[], undefined, true])
      expect(await dh(own.summer)).toBeCloseTo(await dh(one.summer), 9)
    }
    for (const { summer } of importRseeZones(apart(zonesOn(true))).zones) expect(codes(summer.blockers)).toEqual([])
    for (const { summer } of importRseeGroups(apart(zonesOn(true))).zones.flatMap(({ energy }) => energy)) expect(codes(summer.blockers)).toEqual([])
  }, 120000)

  it('is refused with an electric heater in the loop, without the loss of its pipes, and beside another machine', () => {
    for (const more of [{ Is_Rechauf_Bcl_e: 1 }, { u_prim_e: '' }, { l_vc_prim_bcl_e: 0, l_hvc_prim_bcl_e: 0 }]) expect(codes(importRseeEnergy(looped(onNetworkWithoutTank(4), more)).summer.blockers), JSON.stringify(more)).toContain('HOT_WATER_LOOP_VALUES')
    const boilerInside = zonesOn(true).replaceAll('Generateur_Reseau_Fourniture>', 'Generateur_Combustion>')
    expect(codes(importRseeZones(boilerInside).zones[0].summer.blockers)).toContain('ZONES_SHARE_GENERATION')
    expect(codes(importRseeGroups(boilerInside).zones[0].energy[0].summer.blockers)).toEqual(['SHARED_GENERATION_ELSEWHERE'])
  })
})

describe('the radiators of homes', () => {
  const emitter = (flow, power) => ({ name: 'Emetteur', text: '', children: [{ name: 'Q_v_recirc_GV', text: String(flow), children: [] }, { name: 'P_VCV_gv', text: String(power), children: [] }] })
  it('are the same when only the airflow of a fan that takes no power differs', () => {
    expect(alike([emitter(10, 0), emitter(20, 0)])).toBe(true)
    expect(alike([emitter(10, 5), emitter(20, 5)])).toBe(false)
  })
})
