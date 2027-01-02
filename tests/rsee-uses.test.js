// Sports halls and canteens from a study file, alone and beside other uses of one building (AMB-504 to AMB-506). Every file is invented from the
// published format: no real one with these uses has been seen.
import { describe, expect, it } from 'vitest'
import { closestToOfficialResults, compileBioclimatic, compileDeclaration, importRsee, importRseeOffice, importRseeOfficeGroups, importRseeParts, importRseeSummer, importRseeUses, inspectRsee, simulate, simulateBbioParts, simulateUses, siteOf, teachingClimate } from 'libthbce2020'
import { codes, flatsInTwoParts, joined, onNetwork, onNetworkWithoutTank, onWood, sharedPump, withPanels } from './rsee-homes.js'
import { besideOffices, flats, mixed, onOnePlant } from './rsee-mixed-file.js'
import { change, networkOffice, radiatorOffice, radiatorsAndTank } from './rsee-office-file.js'
import { equipped } from './rsee-office-groups-file.js'
import { besideEachOther, roomsFile, usedAs } from './rsee-teaching-file.js'

const later = '2026-07-06', hall = roomsFile(25), canteen = roomsFile(26), school = roomsFile(5, 1, later)
/** A school, a canteen or a hall with its own heaters, tank and lamps, and a car park of the project. */
const installed = usage => usedAs(equipped(1), usage, later), lift = zones => text => change(text, ['</Batiment>', `<Ascenseur_Collection><Ascenseur><Index>1</Index><H>7</H><Netage>2</Netage><C>${zones}</C><Q>630</Q><V>1</V><TechMac>1</TechMac><Cp>0.5</Cp><ScVeille>0</ScVeille></Ascenseur></Ascenseur_Collection></Batiment>`])
const refusal = (text, read = importRsee) => {
  try { read(text) } catch (error) { return error }
  throw new Error('Expected a refusal')
}
const climateOf = declaration => teachingClimate(siteOf(declaration))
const yearOf = declaration => simulate(compileBioclimatic(declaration, climateOf(declaration)), { hours: 'all' })
const roomsIn = text => importRsee(text).declaration.building.zones[0].groups[0].roomLighting.locals.map(({ type }) => type)
const lightsIn = text => importRsee(text).declaration.building.envelope.windows.map(({ lights }) => lights)

describe('a study file of a canteen, a restaurant or a sports hall alone', () => {
  it.each([[26, 'CANTEEN_NOT_COMPARED'], [27, 'CANTEEN_NOT_COMPARED'], [25, 'SPORTS_HALL_NOT_COMPARED'],
    ...[13, 14, 15, 16].map(usage => [usage, 'RESTAURANT_NOT_COMPARED']), [28, 'SPORTS_HALL_NOT_COMPARED'], ...[6, 8, 9, 19, 20, 10, 11, 12, 17, 18, 21, 22, 23, 24].map(usage => [usage, 'USE_NOT_COMPARED'])])('reads use %i', (usage, code) => {
    const text = roomsFile(usage), { declaration: { building }, report } = importRsee(text)
    expect(inspectRsee(text).buildings[0]).toMatchObject({ importable: true, usages: [usage], usefulM2: 100 })
    expect(report.building).toMatchObject({ usage, dwellings: 0 })
    expect(building.regulatoryReferenceSurface).toMatchObject({ basis: 'SU', value: 100 })
    // Tableau 56-1: 8 m³/h per m² in a canteen, 10 in a restaurant, 3.7 in a shop, and 3 in a sports hall, and 60 m³/h without people. The file has the same.
    expect(codes(report.mapped)).toContain('OFFICE_AIRFLOW')
    expect(codes(report.approximated)).toContain(code)
    expect(report.unrecognised).toEqual([])
    expect(JSON.stringify([report.mapped, report.approximated, report.dropped])).not.toMatch(/\boffices?\b|\bhomes?\b/i)
    expect(refusal(text, importRseeOffice).code).toBe('UNSUPPORTED_ELEMENT')
    expect(refusal(text, importRseeSummer).code).toBe('NOT_A_HOUSE')
    expect(refusal(roomsFile(usage, 1, '2026-04-30')).message).toMatch(/1 May 2026/)
  })

  it('reads the rooms in the order of chapter 15 and refuses another number by name (AMB-504)', () => {
    expect(roomsIn(canteen)).toEqual(['RESTAURANT', 'KITCHEN', 'SERVICE_ROOM', 'SERVICE_ROOM'])
    for (const usage of [27, 13, 14, 15, 16]) expect(roomsIn(roomsFile(usage))).toEqual(roomsIn(canteen))
    expect([roomsIn(roomsFile(28)), lightsIn(roomsFile(28))]).toEqual([roomsIn(hall), lightsIn(hall)])
    expect(roomsIn(hall)).toEqual(['SPORTS_HALL', 'SHOWERS', 'CIRCULATION', 'SANITARY'])
    expect(roomsIn(change(hall, ['municipal_scolaire>4<', 'municipal_scolaire>2<']))[1]).toBe('SERVICE_ROOM')
    const refused = [[canteen, 'Locaux_Restaurant_1_Repas_5_7', 0, 3], [roomsFile(27), 'Locaux_Restaurant_3_Repas_jour_5_7', 0, 3], [hall, 'Locaux_Gymnase_municipal_scolaire', 4, 5],
      [roomsFile(13), 'Locaux_Restauration_Continue', 0, 3], [roomsFile(28), 'Locaux_Gymnase_salle_de_sport_prive', 4, 5]]
    for (const [text, field, known, unknown] of refused) {
      expect(refusal(change(text, [`<${field}>${known}<`, `<${field}>${unknown}<`]))).toMatchObject({ code: 'UNSUPPORTED_ELEMENT', message: expect.stringContaining(field) })
    }
    // The rooms of another use say nothing here.
    expect(refusal(canteen.replaceAll('Locaux_Restaurant_1_Repas_5_7', 'Locaux_Restaurant_3_Repas_jour_5_7'))).toMatchObject({ code: 'INVALID_FILE', message: 'Eclairage/Locaux_Restaurant_1_Repas_5_7 is missing.' })
  })

  it('reads the rooms of a shop, and which of them a window lights (AMB-665)', () => {
    const shop = roomsFile(17), small = shop.replaceAll('Magazin_ZI>2<', 'Magazin_ZI>3<')
    expect(roomsIn(shop)).toEqual(['LARGE_SALES_AREA', 'SALES_AREA', 'CIRCULATION', 'SANITARY'])
    expect(new Set(lightsIn(shop))).toEqual(new Set(['LARGE_ROOM', 'OTHER_ROOMS']))
    // Without a sales area of more than 300 m² there is no large volume, whatever the file says of a window (p. 482).
    expect(new Set(lightsIn(small))).toEqual(new Set([undefined]))
    expect(codes(importRsee(small).report.approximated)).toContain('NO_LARGE_ROOM')
    expect(codes(importRsee(shop).report.approximated)).not.toContain('NO_LARGE_ROOM')
  })

  it('refuses a sports hall whose circulation asks for more light than the hall', () => {
    const lit = (circulation, sport) => hall.replace(/(<Locaux_Gymnase_municipal_scolaire>)([01])(<.*?<Eiproj>)500</gs, (_, field, room, rest) => field + room + rest + (room === '0' ? circulation : sport) + '<')
    expect(roomsIn(lit(100, 300))).toEqual(roomsIn(hall))
    expect(refusal(lit(300, 100))).toMatchObject({ code: 'UNSUPPORTED_ELEMENT', message: expect.stringMatching(/Eiproj.*AMB-504/) })
  })

  it('reads which rooms a window lights by Tableau 35 (AMB-505)', () => {
    const first = (volume, kind) => change(hall, ['<Type_volume>0</Type_volume><Type_Baie>0</Type_Baie>', (volume === undefined ? '' : `<Type_volume>${volume}</Type_volume>`) + (kind === undefined ? '' : `<Type_Baie>${kind}</Type_Baie>`)])
    expect(lightsIn(hall)).toEqual(['LARGE_ROOM', 'OTHER_ROOMS', 'OTHER_ROOMS', 'OTHER_ROOMS', 'OTHER_ROOMS', 'OTHER_ROOMS'])
    // « si Type_volume = 1 alors Type_baie = 2 » (p. 242): the second field is then not read.
    for (const kind of [2, 0, undefined]) expect(lightsIn(first(1, kind))[0]).toBe('OTHER_ROOMS')
    expect(codes(importRsee(first(1, 2)).report.approximated)).toContain('HALL_WITHOUT_DAYLIGHT')
    expect(codes(importRsee(hall).report.approximated)).not.toContain('HALL_WITHOUT_DAYLIGHT')
    for (const [volume, kind, field] of [[undefined, 0, 'Type_volume'], [2, 0, 'Type_volume'], [0, undefined, 'Type_Baie'], [0, 2, 'Type_Baie'], [0, 3, 'Type_Baie']]) {
      expect(refusal(first(volume, kind)), `${volume} ${kind}`).toMatchObject({ code: 'INVALID_FILE', message: expect.stringMatching(new RegExp(`^Baie\\[1\\]/${field} (is|has).*Tableau 35`)) })
    }
    // A wall window cannot light a hall evenly. A roof window can, where daylight reaches all of the hall (p. 482).
    expect(refusal(first(0, 1))).toMatchObject({ code: 'INVALID_FILE', message: expect.stringMatching(/contradict.*only a roof window.*Type_volume 0 with Type_Baie 1/) })
    const roof = change(first(0, 1), ['<Beta>90</Beta><Ab>6<', '<Beta>30</Beta><Ab>6<'])
    expect(refusal(roof).message).toMatch(/daylight reaches all of a large room/)
    expect(lightsIn(change(roof, ['<Ratio_ecl_nat>0.8<', '<Ratio_ecl_nat>1<']))[0]).toBe('LARGE_ROOM_EVENLY')
    // Without a hall no window can light one.
    expect(refusal(hall.replaceAll('municipal_scolaire>1<', 'municipal_scolaire>3<')).message).toMatch(/no room of the type SPORTS_HALL/)
  })

  it('has the light that follows by hand from the rooms', async () => {
    // Eq. 782 and Tableau 78 without daylight: 2 W/m² for 100 lux, times C1 of the room.
    const canteens = 0.5 * 4 * 1 + 0.125 * 4 * 1 + 0.375 * 4 * 0.05, halls = 0.5 * 6 * 0.85 + 0.125 * 4 * 0.65 + 0.25 * 2 * 0.75 + 0.125 * 4 * 0.65
    for (const [text, power] of [[canteen, canteens], [hall, halls]]) {
      const { bbio, hours } = await yearOf(importRsee(text).declaration), most = Math.max(...hours.bbio.map(({ groups: [group] }) => group.lightingW / 100))
      expect(bbio.status).toBe('computed')
      expect(most).toBeLessThanOrEqual(power + 1e-9)
      expect(most).toBeGreaterThan(0.6 * power)
    }
  }, 90000)
})

describe('several uses in one building of a study file', () => {
  const whole = besideEachOther(school, canteen, hall)

  it('reads each use as it is read alone (AMB-506)', () => {
    const { bbio, uses, notCalculated } = importRseeUses(whole)
    expect(uses.map(({ use }) => use)).toEqual(['secondary-school', 'canteen', 'sports-hall'])
    expect(codes(notCalculated)).toEqual(['BBIO_LIMIT_NOT_CALCULATED'])
    for (const [i, text] of [school, canteen, hall].entries()) {
      const { use, envelope } = uses[i], alone = importRsee(text, { id: 'rsee-building-1-' + use })
      expect(envelope.declaration).toEqual(alone.declaration)
      expect(envelope.report.approximated).toEqual(alone.report.approximated)
      expect(bbio.parts[i]).toMatchObject({ id: use, declaration: { building: { regulatoryReferenceSurface: { value: 100, scope: { kind: 'building-part', partId: use } } } } })
    }
    expect(bbio.zoneIds).toHaveLength(3)
  })

  it('adds the needs of all parts by floor area', async () => {
    const larger = change(canteen, ['<SU>100<', '<SU>250<']), { bbio } = importRseeUses(besideEachOther(school, larger, hall)), report = await simulateBbioParts(bbio, climateOf(bbio.parts[0].declaration))
    const alone = []
    for (const text of [school, larger, hall]) alone.push((await yearOf(importRsee(text).declaration)).bbio.value)
    report.parts.forEach(({ totalBbio }, i) => expect(totalBbio).toBeCloseTo(alone[i], 9))
    expect(report.totalReferenceSurface).toBe(450)
    expect(report.totalBbio).toBeCloseTo((100 * alone[0] + 250 * alone[1] + 100 * alone[2]) / 450, 9)
    expect(report).not.toHaveProperty('rawMaxBbio')
  }, 120000)

  it('reads homes and offices among them', () => {
    const names = text => importRseeUses(text).uses.map(({ use }) => use), dated = text => change(text.replace(/<Date_depot_PC>.*?<\/Date_depot_PC>/, ''), ['</Simu>', `<Date_depot_PC>${later}</Date_depot_PC></Simu>`])
    expect(names(besideEachOther(dated(flats), canteen))).toEqual(['homes', 'canteen'])
    expect(names(mixed)).toEqual(['homes', 'offices'])
    expect(importRseeUses(mixed).bbio.parts.map(({ declaration }) => declaration.building.envelope)).toEqual(importRseeParts(mixed).bbio.parts.map(({ declaration }) => declaration.building.envelope))
    const all = ['3', '4', '7', '27'].map(usage => roomsFile(Number(usage), 1, usage === '3' ? undefined : later))
    expect(names(besideEachOther(dated(all[0]), ...all.slice(1)))).toEqual(['offices', 'primary-school', 'higher-education', 'canteen-three-meals'])
    // Two zones of flats are the homes of one building.
    const two = importRseeUses(besideOffices(flatsInTwoParts()).replace(/<Zone><Index>2<(?=\/Index>(?:(?!<Zone>).)*<Usage>3<)/s, '<Zone><Index>3<'))
    expect(two.uses.map(({ envelope }) => envelope.declaration.building.zones.length)).toEqual([2, 1])
  })

  it('refuses what it cannot read, and names it', () => {
    expect(inspectRsee(whole).buildings[0]).toMatchObject({ importable: false, refusal: { code: 'NOT_A_HOUSE', message: expect.stringMatching(/usage 5, 26, 25.*importRseeUses/) } })
    expect(refusal(whole).message).toMatch(/importRseeUses/)
    expect(refusal(school, importRseeUses).message).toMatch(/one use/)
    expect(refusal(besideEachOther(school, canteen, canteen), importRseeUses)).toMatchObject({ code: 'SEVERAL_ZONES', message: expect.stringMatching(/school canteens with one meal a day \(usage 26\)/) })
    expect(refusal(besideEachOther(school, change(canteen, ['<Usage>26<', '<Usage>29<'])), importRseeUses)).toMatchObject({ code: 'NOT_A_HOUSE', message: expect.stringMatching(/usage 5, 29/) })
    // A school of 2023 can stand in a file, and a canteen only since May 2026.
    expect(refusal(besideEachOther(roomsFile(5), canteen), importRseeUses).message).toMatch(/1 May 2026.*school canteens/)
    const sunlit = whole.replaceAll('Espace_Tampon_Non_Solarise', 'Espace_Tampon_Solarise')
    expect(refusal(sunlit, importRseeUses).message).toMatch(/touches several uses.*AMB-461/)
  })
})

describe('the equipment of several uses in one building of a study file (AMB-649)', () => {
  const both = joined(installed(5), installed(26)), blocked = ({ uses }) => Object.fromEntries(uses.map(({ use, blockers }) => [use, codes(blockers)]))
  const compiled = ({ bbio, studies }, change = study => study, climate = climateOf(bbio.parts[0].declaration)) => studies.map(({ id, zones }) => ({ id, zones: zones.map(({ groups, ...more }) => ({ ...more, groups: groups.map(own => change((own.installation ? compileDeclaration : compileBioclimatic)(own, climate))) })) }))

  it('gives each use the study that it has alone, with its part of the car park of the project', async () => {
    const read = importRseeUses(both), alone = [5, 26].map(usage => importRseeOfficeGroups(installed(usage)).groups[0].declaration)
    expect([read.withoutCep, read.withoutPublishedCep]).toEqual([[], []])
    const { uses, cep, areaM2, finalEnergy } = await simulateUses(compiled(read)), own = await Promise.all(alone.map(declared => simulate(compileBioclimatic(declared, climateOf(declared)), { indicators: ['dh', 'finalEnergy', 'cep'] })))
    expect(areaM2).toBe(200)
    expect(uses.map(({ zones: [{ groups: [{ dh }] }] }) => dh.value)).toEqual(own.map(({ dh }) => dh.value))
    // By hand: each file alone has the whole car park, and together they have it once (p. 1323).
    const [first, second] = own.map(({ office }) => office), { lightingKWh, ventilationKWh } = first.finalEnergy.detail.carParks, parks = lightingKWh + ventilationKWh
    expect(parks).toBeGreaterThan(0)
    expect(finalEnergy.value).toBeCloseTo(first.finalEnergy.value + second.finalEnergy.value - parks, 6)
    expect(cep.value).toBeCloseTo((first.cep.value + second.cep.value) / 2 - 2.3 * parks / 200, 6)
  }, 60000)

  it('has no DH of the uses on one plant, and keeps that of another', () => {
    // The generations of the third file get the numbers of the second.
    const read = importRseeUses(joined(both, installed(25)))
    expect(blocked(read)).toEqual({ 'secondary-school': [], canteen: ['SHARED_GENERATION'], 'sports-hall': ['SHARED_GENERATION'] })
    expect(read.uses.map(({ rooms }) => rooms.groups.length)).toEqual([1, 0, 0])
    expect(read.withoutCep).toMatchObject([{ code: 'USE_WITHOUT_CEP', uses: ['canteen', 'sports-hall'] }])
    expect(read).not.toHaveProperty('studies')
  })

  it('reads boilers, a heat network or heat pumps that serve flats and offices, for a year of both together (AMB-462 and AMB-677)', async () => {
    const files = [onOnePlant(), onOnePlant(onWood()), onOnePlant(onNetwork(), networkOffice()), onOnePlant(onNetworkWithoutTank(), networkOffice()),
      // Two tanks with taps of both, and one with those of the flats alone.
      onOnePlant(sharedPump(4, { tank: { nb_assembl: 2 } }), radiatorsAndTank()), onOnePlant(sharedPump(), radiatorOffice())]
    for (const file of files) {
      const { uses, withoutCep } = importRseeUses(file), [homes, { rooms: { groups: [{ declaration: { officeEquipment: { heating } } }] } }] = uses
      expect([withoutCep, uses.map(({ onCommonPlant, blockers }) => [onCommonPlant, blockers])]).toEqual([[], [[true, []], [true, []]]])
      expect(heating).toMatchObject({ connection: 'PERMANENT' })
      expect(JSON.stringify(homes)).toContain(`"generationId":"${heating.sharedAs}"`)
      // The study of the flats says that it is not calculated by itself, and there is none for their DH alone.
      const { summer, declaration } = homes.homes[0].energy[0]
      expect([declaration.installation.components.filter(({ installation, system }) => (installation ?? system)?.servesOtherUses).length, summer.declaration]).toEqual([1, undefined])
    }
    const [pumps, alone] = files.slice(4).map(file => importRseeUses(file).studies[1].zones[0].groups[0].officeEquipment)
    expect([pumps.heating.machine.identicalMachines, pumps.hotWater.count, alone.hotWater.kind]).toEqual([4, 2, 'NONE_IN_THE_PROJECT'])
    const { uses, cep } = await simulateUses(compiled(importRseeUses(files[0]), closestToOfficialResults)), [flat, rooms] = uses.map(({ zones: [{ groups: [group] }] }) => group)
    expect([flat.dh.status, rooms.dh.status, cep.status]).toEqual(Array(3).fill('computed'))
    expect(rooms.office.finalEnergy.detail.fuel.heatingKWh).toBeGreaterThan(0)
  }, 120000)

  it('has no DH of uses on a plant that is not calculated for them, and names why', () => {
    const file = onOnePlant(), why = (...pairs) => blocked(importRseeUses(change(file, ...pairs)))
    expect(why(['<Date_depot_PC>2025-02-01</Date_depot_PC>', ''])).toEqual({ homes: ['PERMIT_DATE'], offices: ['PERMIT_DATE'] })
    // The pipes of the flats also lead to the offices.
    expect(why(['<Id_Dist_1re>103<', '<Id_Dist_1re>1<'])).toEqual({ homes: ['SHARED_PIPES'], offices: ['SHARED_PIPES'] })
    // Nothing tells how the water of the offices is controlled.
    expect(why(['<Delta_Theta_Em_Dim_Ch>10<', '<Delta_Theta_Em_Dim_Ch>0<'])).toEqual({ homes: ['SHARED_GENERATION'], offices: ['SHARED_GENERATION'] })
    // Behind the heat pumps stand gas boilers and electric heaters.
    expect(blocked(importRseeUses(onOnePlant(sharedPump(4, { backup: 'boiler', heaters: true }), radiatorsAndTank())))).toEqual({ homes: ['SHARED_GENERATION'], offices: ['SHARED_GENERATION'] })
    expect(importRseeUses(lift('1 2')(file).replace(/<TechMac>\d<\/TechMac>/, '')).uses.map(({ blockers }) => codes(blockers))).toEqual([['PLANT_WITHOUT_CEP'], ['PLANT_WITHOUT_CEP']])
  })

  it('gives the panels and a lift for several uses to each of them (AMB-652)', async () => {
    const lifts = zones => importRseeUses(lift(zones)(both)), equipmentIn = ({ studies }) => studies.map(({ zones: [{ groups: [{ officeEquipment }] }] }) => officeEquipment)
    const common = importRseeUses(withPanels(lift('1 2')(both))), [school, canteen] = equipmentIn(common)
    expect([common.withoutCep, blocked(common)]).toEqual([[], { 'secondary-school': [], canteen: [] }])
    expect(school.lifts.zones.map(({ usage, areaM2 }) => [usage, areaM2])).toEqual([[5, 100], [26, 100]])
    expect(school.lifts.lifts.map(({ zones }) => zones)).toEqual([school.lifts.zones.map(({ id }) => id)])
    expect([canteen.lifts, canteen.photovoltaic]).toEqual([school.lifts, school.photovoltaic])
    const { cep, uses } = await simulateUses(compiled(common)), ofLifts = uses.map(({ zones: [{ groups: [{ office }] }] }) => office.finalEnergy.detail.uses.lifts)
    expect(cep.status).toBe('computed')
    expect(Math.min(...ofLifts)).toBeGreaterThan(0)
    // A lift in one zone is that of its use. One that lacks a value leaves the building without a Cep.
    expect(equipmentIn(lifts('2')).map(own => own.lifts?.length)).toEqual([undefined, 1])
    expect(codes(importRseeUses(lift('1 2')(both).replace(/<TechMac>\d<\/TechMac>/, '')).withoutCep)).toEqual(['SHARED_LIFTS'])
  }, 60000)

  it('has a Cep of offices without hot water below flats only closest to official results (AMB-648)', async () => {
    const read = importRseeUses(mixed)
    expect(read.withoutCep).toEqual([])
    expect(read.withoutPublishedCep).toMatchObject([{ code: 'HOT_WATER_OF_ONE_USE', uses: ['offices'] }])
    await expect(simulateUses(compiled(read))).rejects.toThrow(/AMB-648/)
    const { cep, uses } = await simulateUses(compiled(read, closestToOfficialResults))
    expect(cep.status).toBe('computed')
    expect(uses.map(({ id, usage }) => [id, usage])).toEqual([['homes', 2], ['offices', 3]])
  }, 60000)
})
