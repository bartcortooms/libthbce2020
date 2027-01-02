// What stands behind a heat pump of several uses for the heat that it cannot give (AMB-690 to AMB-692). Everything is invented: no study with such a plant has been compared.
import { describe, expect, it } from 'vitest'
import { closestToOfficialResults, compileBioclimatic, compileDeclaration, importRseeOffice, importRseeUses, simulate, simulateUses, siteOf, teachingClimate } from '../dist/index.js'
import { waterTogether } from '../dist/method/core/thermal-model/zones-on-one-plant.js'
import { loadFast } from '../fast/index.js'
import { sharedPump } from './rsee-homes.js'
import { onOnePlant } from './rsee-mixed-file.js'
import { radiatorsAndTank } from './rsee-office-file.js'
import { addBoilers, addBufferTank, addHeaters, coolsSchool, homesWithRadiators, homesWithTank, rooms, sayBoilers, sayBufferTank, together, weaken } from './uses-on-pump-fixture.js'

const near = (found, wanted, name, precision = 1e-8) => expect(Math.abs(found - wanted), name).toBeLessThanOrEqual(precision * Math.max(1, Math.abs(wanted)))
const groupsOf = ({ uses }) => uses.map(({ zones: [{ groups: [group] }] }) => group)
/** The studies of a file, ready for a year. */
function compiledOf(studies) {
  const offices = studies[1].zones[0].groups[0], climateOfFile = teachingClimate(siteOf(offices))
  return studies.map(({ id, zones }) => ({ id, zones: zones.map(({ groups, ...more }) => ({ ...more, groups: groups.map(own => closestToOfficialResults((own.installation ? compileDeclaration : compileBioclimatic)(own, climateOfFile))) })) }))
}
/** The calculation in Rust was written from the specification alone. */
async function expectSameInFast(uses, report, ofHomes = 1e-8, ofOthers = 1e-8) {
  const fast = await loadFast(), cep = fast.cepUses(uses), dh = fast.dhUses(uses)
  expect([cep.reason, dh.reason]).toEqual([undefined, undefined])
  report.uses.forEach((use, i) => near(cep.uses[i].cep, use.cep.value, 'the fast Cep of use ' + i, i === 0 ? ofHomes : ofOthers))
  groupsOf(dh).forEach((group, i) => near(group.dh, groupsOf(report)[i].dh.value, 'the fast DH of use ' + i))
}

describe('electric heaters behind a heat pump of flats and a school', () => {
  it('give both what the machines leave, and rest while one of them restarts', async () => {
    const powerW = 1500, count = 3, of = homesWithTank({ count, edit: study => { weaken(study); addHeaters(study, powerW) } }), uses = together(of, rooms(of, { edit: ({ officeEquipment: { heating } }) => { heating.backup = { nominalPowerW: powerW } } }))
    const report = await simulateUses(uses, { hours: 'all' }), [flats, school] = groupsOf(report)
    await expectSameInFast(uses, report)
    let worked = 0, rested = 0
    school.hours.office.forEach((hour, i) => {
      const flat = flats.hours.energy[i], heaters = flat.airWater
      if (!heaters || heaters.suppliedWh === 0) return
      // What the machines give goes to both by what they ask, and so does what comes from the heaters.
      const ofMachines = heaters.suppliedWh, ofFlat = flat.services.heating.suppliedWh, second = ofFlat - ofMachines
      if (second < 1e-6) { rested++; return }
      const all = second * (count * ofFlat + hour.heatingGivenWh) / ofFlat
      expect(all, 'heat of the heaters in hour ' + i).toBeLessThanOrEqual(powerW * (1 + 1e-9))
      if (all > powerW * (1 - 1e-9)) worked++
    })
    expect([worked > 100, rested > 100]).toEqual([true, true])
  }, 180000)
  it('do the same behind a machine for the rooms alone', async () => {
    const powerW = 1000, of = homesWithRadiators({ edit: study => { weaken(study); addHeaters(study, powerW) } }), usesWith = backup => together(of, rooms(of, { edit: ({ officeEquipment: { heating } }) => { heating.backup = backup } }))
    const uses = usesWith({ nominalPowerW: powerW }), report = await simulateUses(uses)
    // The electric tanks of these flats differ by 0.0001 kWh/m² in the fast calculation, also without the school and the heaters.
    await expectSameInFast(uses, report, 2e-6)
    await expect(simulateUses(usesWith({ nominalPowerW: 2000 }), { indicators: ['dh'] })).rejects.toThrow(/the electric heaters.* behind them/)
  }, 120000)
})

describe('a second heater behind a heat pump that also cools the school', () => {
  it.each([['electric heaters', 4000, study => addHeaters(study, 4000), () => declared => { declared.officeEquipment.heating.backup = { nominalPowerW: 4000 } }], ['gas boilers', Infinity, study => addBoilers(study, { outside: true }), of => sayBoilers(of, { outside: true })]])('gives the heat of both while the machines cool: %s', async (_name, powerW, add, say) => {
    const of = homesWithTank({ count: 3, edit: study => { weaken(study, 3); add(study) } }), uses = together(of, coolsSchool(rooms(of, { edit: say(of) }))), report = await simulateUses(uses, { hours: 'all' }), [flats, school] = groupsOf(report)
    let heated = 0, full = 0
    school.hours.office.forEach((hour, i) => {
      const { services: { heating } } = flats.hours.energy[i], all = 3 * heating.suppliedWh + hour.heatingGivenWh
      if (hour.coolingGivenWh === 0 || all === 0) return
      heated++
      // P. 680: the machine that cooled is skipped, so the second heater gives all that is asked, or its whole power.
      if (heating.remainingWh === 0) expect(all).toBeLessThanOrEqual(powerW * (1 + 1e-12))
      else { near(all, powerW, 'heat in hour ' + i); full++ }
    })
    expect([heated > 0, full > 0]).toEqual([true, powerW < Infinity])
    await expectSameInFast(uses, report)
  }, 180000)
  it('is refused behind the machines of one school', () => {
    const of = homesWithTank({ count: 3 }), alone = coolsSchool(rooms(of, { sharedAs: false, edit: declared => { declared.officeEquipment.heating.backup = { nominalPowerW: 4000 }; delete declared.officeEquipment.hotWater.count } }))
    expect(() => compileBioclimatic(alone, teachingClimate(siteOf(alone)))).toThrow(/only for several uses/)
  })
})

describe('gas boilers behind a heat pump of flats and a school', () => {
  const buildingWith = how => { const of = homesWithTank({ count: 3, edit: study => { weaken(study); addBoilers(study, how) } }); return { of, uses: together(of, rooms(of, { edit: sayBoilers(of, how) })) } }
  it('give both what the machines leave of the rooms and of the tank, and each has the gas for its part', async () => {
    const { of, uses } = buildingWith({ outside: true }), report = await simulateUses(uses, { hours: 'all' }), [flats, school] = groupsOf(report)
    await expectSameInFast(uses, report)
    let burning = 0, both = 0, rested = 0
    school.hours.office.forEach((hour, i) => {
      const { gasWh, services: { heating } } = flats.hours.energy[i], ofRooms = 3 * gasWh.heating + hour.gasWh.heating, all = ofRooms + 3 * gasWh.ecs + hour.gasWh.hotWater
      // Two boilers of 20 kW at 87 % on the higher heating value, and at most 3.1 points less in hotter water: no hour burns more.
      expect(all, 'Wh of gas in hour ' + i).toBeLessThan(2 * 20000 / 0.8)
      if (all > 0) burning++
      if (heating.suppliedWh === 0 || hour.heatingGivenWh === 0) return
      // While one of them restarts the boilers do nothing for the rooms (p. 670, AMB-081).
      if (ofRooms === 0) { rested++; return }
      // Eq. 988: the gas for the rooms goes by what each asks, as all heat of the plant does.
      near(hour.gasWh.heating / ofRooms, hour.heatingGivenWh / (3 * heating.suppliedWh + hour.heatingGivenWh), 'the part of the school in hour ' + i, 1e-6)
      both++
    })
    expect([burning > 500, both > 50, rested > 0]).toEqual([true, true, true])
    const other = rooms(of, { edit: declared => { sayBoilers(of, { outside: true })(declared); declared.officeEquipment.heating.backup.boiler.nominalPower = 25000 } })
    await expect(simulateUses(together(of, other), { indicators: ['dh'] })).rejects.toThrow(/the electric heaters.* behind them/)
  }, 180000)
  it('may have a tank of their own, from which the water leaves', async () => {
    const { uses } = buildingWith({ apart: true, outside: true })
    await expectSameInFast(uses, await simulateUses(uses))
  }, 120000)
  it('are refused behind the machines of one school alone', async () => {
    const { of } = buildingWith({}), alone = rooms(of, { sharedAs: false, edit: declared => { sayBoilers(of)(declared); delete declared.officeEquipment.hotWater.count } })
    expect(() => compileBioclimatic(alone, teachingClimate(siteOf(alone)))).toThrow(/several uses share/)
  })
})

describe('a buffer tank for heating behind a heat pump of flats and a school', () => {
  const flatsWith = (how, more = () => {}) => homesWithTank({ count: 3, edit: study => { weaken(study, 3); addBufferTank(study, how); more(study) } })
  it('warms the water of both all year, and each pays by what it asks', async () => {
    const volumeL = 800, lossWPerK = 3, of = flatsWith(), uses = together(of, rooms(of, { edit: sayBufferTank() })), report = await simulateUses(uses, { hours: 'all' }), [flats, school] = groupsOf(report)
    let made = 0, given = 0, both = 0, outOfSeason = 0
    school.hours.office.forEach((hour, i) => {
      const { airWater, services: { heating }, bufferTank, heatingAuthorized } = flats.hours.energy[i], all = 3 * heating.suppliedWh + hour.heatingGivenWh
      // P. 1157, Eq. 1950: at most the content of the tank in an hour, from 60 °C to the coldest water that comes back.
      expect(all, 'Wh to all rooms in hour ' + i).toBeLessThan(volumeL * 1.163 * (60 - 15))
      given += all
      if (airWater.suppliedWh > 0) made += airWater.suppliedWh * (3 + hour.uses.heating / airWater.consumedWh)
      if (!heatingAuthorized && hour.heatingGivenWh === 0 && bufferTank.suppliedWh > 0) outOfSeason++
      if (heating.suppliedWh === 0 || hour.heatingGivenWh === 0 || airWater.consumedWh === 0) return
      near(hour.uses.heating / airWater.consumedWh, hour.heatingGivenWh / heating.suppliedWh, 'the parts in hour ' + i, 1e-6)
      both++
    })
    expect([both > 50, outOfSeason > 50]).toEqual([true, true])
    // What the machines make beyond that is what the tank loses, at 60 °C or some degrees less, to air of 20 °C or more.
    const lostK = (made - given) / 8760 / lossWPerK
    expect(lostK).toBeGreaterThan(25)
    expect(lostK).toBeLessThan(40)
    // One part in 10¹⁰ in a wall of these flats moves the library by 0.05 of its 152 kWh/m² for the flats, and by 0.03 of 32 for the school (docs/fast.md). Without homes the two are equal, below.
    await expectSameInFast(uses, report, 1e-3, 2e-3)
  }, 180000)
  it('takes the warmest departure, and the return mixed by the flows of the circuits that run', () => {
    // By hand, Eq. 906: (2 × 35 + 1 × 50) / 3 = 40 °C. The third circuit stands still.
    expect(waterTogether([{ flowM3PerHour: 2, departureC: 45, returnC: 35 }, { flowM3PerHour: 1, departureC: 55, returnC: 50 }, { flowM3PerHour: 0, departureC: 70, returnC: 20 }])).toEqual({ flowM3PerHour: 3, departureC: 55, returnC: 40 })
  })
  it('is refused where the uses say different things, beside a second heater and where the water is not warm enough', async () => {
    const run = (of, edit) => simulateUses(together(of, rooms(of, { edit })), { indicators: ['dh'] })
    await expect(run(flatsWith(), sayBufferTank({ setpointC: 65 }))).rejects.toThrow(/or buffer tank behind them/)
    const [, school] = groupsOf(await run(flatsWith({ setpointC: 44 }), sayBufferTank({ setpointC: 44 })))
    expect(school.dh.error.message).toMatch(/below the 45 °C/)
    const of = flatsWith(), alone = rooms(of, { sharedAs: false, edit: declared => { sayBufferTank()(declared); delete declared.officeEquipment.hotWater.count } })
    const withHeaters = rooms(of, { edit: declared => { sayBufferTank()(declared); declared.officeEquipment.heating.backup = { nominalPowerW: 1000 } } })
    for (const study of [alone, withHeaters]) expect(() => compileBioclimatic(study, teachingClimate(siteOf(study)))).toThrow(/several uses share.* only heater of the rooms/)
  }, 60000)
})

describe('a school and an annex without homes on one heat pump', () => {
  const annexOf = school => { const study = JSON.parse(JSON.stringify(school).replaceAll('school', 'annex').replaceAll('"LIBRARY"', '"MEETING_ROOM"')); study.building.zones[0].usage = 4; return study }
  /** Two uses with the same words for what stands behind the machines of `of`. */
  function usesOn(of, edit, profile) {
    const school = rooms(of, { edit })
    Object.assign(school.officeEquipment, profile && { comfortProfile: profile, energyProfile: profile })
    return together(homesWithTank(), school, annexOf(school)).slice(1)
  }
  // Without homes the fast calculation reads the plant from the words of an office, and its rules from the profile of one.
  it('have the same results in the fast calculation with gas boilers and with a buffer tank', async () => {
    const boilers = { outside: true }, of = homesWithTank({ count: 3, edit: study => { weaken(study); addBoilers(study, boilers) } }), strong = homesWithTank({ count: 3, edit: study => weaken(study, 3) })
    for (const uses of [usesOn(of, sayBoilers(of, boilers), 'closest'), usesOn(strong, sayBufferTank())]) await expectSameInFast(uses, await simulateUses(uses))
    const among = homesWithTank({ count: 3, edit: study => { weaken(study); addBoilers(study) } }), inRooms = usesOn(among, sayBoilers(among), 'closest'), fast = await loadFast()
    for (const { reason } of [fast.cepUses(inRooms), fast.dhUses(inRooms)]) expect(reason).toMatch(/gas boilers in the heated rooms/)
  }, 180000)
})

describe('gas boilers behind the heat pump of a study file', () => {
  it.each([['the tank of the machines', {}, { heatedFraction: 0.5 }], ['a tank of their own', { Type_prod_stockage: 2, V_tot_appoint: 400, Valeur_Certifiee_Justifiee_Defaut_Appoint: 1, UA_S_appoint: 2.5, Theta_Max_appoint: 90 },
    { ownTank: { volumeL: 400, maximumTemperatureC: 90, loss: { status: 'JUSTIFIED', wattsPerKelvin: 2.5 } } }]])('are read for the flats and for offices, with %s, and have a DH', async (_name, tank, where) => {
    const { uses, studies, withoutCep } = importRseeUses(onOnePlant(sharedPump(4, { backup: 'boiler', tank }), radiatorsAndTank()))
    expect([withoutCep, uses.map(({ onCommonPlant, blockers }) => [onCommonPlant, blockers])]).toEqual([[], [[true, []], [true, []]]])
    const { heating, hotWater } = studies[1].zones[0].groups[0].officeEquipment
    expect(heating.backup.boiler).toMatchObject({ kind: 'NATURAL_GAS_CONDENSING_BOILER', count: 2, nominalPower: 30000 })
    expect(hotWater.boiler).toMatchObject({ zone: 1, sensorZone: 1, exchangerHeight: 0.3, ...where })
    expect(groupsOf(await simulateUses(compiledOf(studies), { indicators: ['dh'] })).map(({ dh }) => dh.status)).toEqual(['computed', 'computed'])
  }, 120000)
})

describe('electric heaters behind the heat pump of a study file', () => {
  it('are read for the flats and for the offices, and have a DH', async () => {
    const { uses, studies, withoutCep } = importRseeUses(onOnePlant(sharedPump(4, { heaters: true }), radiatorsAndTank()))
    expect([withoutCep, uses.map(({ onCommonPlant, blockers }) => [onCommonPlant, blockers])]).toEqual([[], [[true, []], [true, []]]])
    expect(studies[1].zones[0].groups[0].officeEquipment.heating.backup).toEqual({ nominalPowerW: 10000 })
    expect(groupsOf(await simulateUses(compiledOf(studies), { indicators: ['dh'] })).map(({ dh }) => dh.status)).toEqual(['computed', 'computed'])
  }, 120000)
  it('are read behind machines of the offices alone that warm a tank too', async () => {
    const heaters = '<Generateur_Collection><Generateur_Effet_Joule><Rdim>1</Rdim><Pmax>4</Pmax><Id_Fou_Gen>1</Id_Fou_Gen><Idpriorite_Ch>2</Idpriorite_Ch></Generateur_Effet_Joule></Generateur_Collection>', tanks = '<Production_Stockage_ECS_Collection>'
    const fileWith = order => radiatorsAndTank([tanks, order + heaters + tanks], ['<Sys_Thermo_ds>', '<Idpriorite_Ch>1</Idpriorite_Ch><Sys_Thermo_ds>'])
    const { declaration } = importRseeOffice(fileWith('<Type_Priorite>2</Type_Priorite>')), study = compileBioclimatic(declaration, teachingClimate(siteOf(declaration)))
    expect(declaration.officeEquipment.heating.backup).toEqual({ nominalPowerW: 4000 })
    near((await loadFast()).cep(study).cep, (await simulate(study, { indicators: ['cep'] })).office.cep.value, 'the fast Cep')
    // Without the order in which they are called, nothing says that the heaters come last.
    expect(importRseeOffice(fileWith('')).declaration.officeEquipment.heating).toBeUndefined()
  }, 60000)
})
