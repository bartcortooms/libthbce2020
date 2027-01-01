// A building with several uses, each with its own equipment (AMB-647 and AMB-648), and with lifts and solar panels for all (AMB-652). Everything is invented: no study with several uses has been compared.
import { beforeAll, describe, expect, it } from 'vitest'
import { compile, compileBioclimatic, compileDeclaration, declaration, exampleFloorPv, simulate, simulateUses, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { OccupancyCalculator } from '../dist/method/core/internal-gains/occupancy-calculator.js'
import { HOME_LIFT_NIGHT_S, mostPeoplePerM2, OFFICE_LIFT_NIGHT_S, TRIPS_OF_USE, yearOfZones } from '../dist/method/core/lifts.js'
import { climateOfGroups, groupDeclaration } from './groups-fixture.js'
import { part } from './part-of-offices.js'

const homes = () => compileDeclaration(groupDeclaration('flats', 3), climateOfGroups)
const { location } = groupDeclaration('flats', 3).building
const named = ({ building: { zones: [zone] } }, id) => { zone.id = id; zone.groups[0].zoneId = id }
/** A use without homes on the same site, with a zone of its own. */
const rooms = (usage, factor, edit = () => {}) => {
  const declared = part(usage, { id: `group-${usage}`, factor })
  Object.assign(declared.building, { location })
  named(declared, `zone-${usage}`)
  // From the start that the text gives, for the calculation in Rust.
  delete declared.officeEquipment.start
  edit(declared)
  return compileBioclimatic(declared, climateOfGroups)
}
/** Windows that open amplify the rounding of both calculations (AMB-217). */
const shut = ({ building }) => { for (const window of building.envelope.windows) window.aouvMaxFraction = 0 }
const use = (id, study, maxima) => ({ id, zones: [{ groups: [study] }], ...(maxima && { maxima }) })
const all = ['dh', 'finalEnergy', 'cep', 'cepNr']

describe('homes, offices and a canteen, each with its own equipment', () => {
  const studies = [homes(), rooms(3, 1, shut), rooms(26, 0.5, shut)]
  let report, alone
  beforeAll(async () => {
    const maxima = [{ cep: 90, cepNr: 70 }, { cep: 100, cepNr: 80 }, { cep: 250, cepNr: 120 }], seen = new Set()
    report = await simulateUses(['homes', 'offices', 'canteen'].map((id, i) => use(id, studies[i], maxima[i])), { onProgress: (_, name) => seen.add(name) })
    expect([...seen]).toEqual(['homes', 'offices', 'canteen'])
    alone = await Promise.all(studies.map(study => simulate(study, { indicators: all })))
  }, 120000)

  it('have the DH that each has alone, and no DH together', () => {
    expect(report.uses.map(({ zones: [{ groups: [{ dh }] }] }) => dh.value)).toEqual(alone.map(({ dh }) => dh.value))
    expect(report).not.toHaveProperty('dh')
    expect(report.uses.map(({ usage }) => usage)).toEqual([2, 3, 26])
  })

  it('have their energy added up over the sum of SHAB and SU (Eqs. 2412 to 2415), and their maxima weighted by it', () => {
    // By hand: three flats of the example house, and the useful area of the offices once and a half time.
    const own = alone[0].finalEnergy.detail, [flats, work, meals] = report.uses.map(({ areaM2 }) => areaM2), area = flats + work + meals
    expect(meals).toBeCloseTo(work / 2, 9)
    expect(report.areaM2).toBe(area)
    const kWh = [3 * own.importedKWh, alone[1].office.finalEnergy.value, alone[2].office.finalEnergy.value]
    expect(report.finalEnergy.value).toBeCloseTo(kWh[0] + kWh[1] + kWh[2], 6)
    const values = [alone[0], alone[1].office, alone[2].office]
    for (const key of ['cep', 'cepNr']) {
      expect(report[key].value).toBeCloseTo((flats * values[0][key].value + work * values[1][key].value + meals * values[2][key].value) / area, 9)
      report.uses.forEach((one, i) => expect(one[key].value).toBeCloseTo(values[i][key].value, 9))
    }
    expect(report.maxima.cep).toBeCloseTo((90 * flats + 100 * work + 250 * meals) / area, 9)
    expect(report.maxima.cepNr).toBeCloseTo((70 * flats + 80 * work + 120 * meals) / area, 9)
  })

  it('have the same in the calculation in Rust', async () => {
    const fast = await loadFast(), given = ['homes', 'offices', 'canteen'].map((id, i) => use(id, studies[i])), found = fast.cepUses(given)
    expect(found.refused, found.reason).toBeUndefined()
    const [flats, ...others] = found.uses, summers = fast.dhUses(given).uses
    // The windows of these flats open. A billionth more loss through a wall then moves the Cep of the library itself by 2e-4, so the flats are held against their study alone in Rust.
    const { cep, cepNr } = fast.cepGroups([studies[0]])
    expect([flats.cep, flats.cepNr]).toEqual([cep, cepNr])
    others.forEach((one, i) => {
      for (const key of ['cep', 'cepNr']) expect(one[key], one.id + ' ' + key).toBeCloseTo(report.uses[i + 1][key].value, 6)
      expect(summers[i + 1].zones[0].groups[0].dh, one.id).toBeCloseTo(report.uses[i + 1].zones[0].groups[0].dh.value, 6)
    })
    expect(found.areaM2).toBe(report.areaM2)
    for (const key of ['cep', 'cepNr']) expect(found[key]).toBeCloseTo(found.uses.reduce((sum, one) => sum + one.areaM2 * one[key], 0) / report.areaM2, 9)
  }, 60000)
})

const { installation: photovoltaic } = declaration(compile(exampleFloorPv(), teachingClimate(siteOf(exampleFloorPv())))).installation.components.find(({ kind }) => kind === 'BUILDING_PHOTOVOLTAIC')

describe('homes, offices and a canteen with one lift and the same solar panels (AMB-652)', () => {
  const flats = groupDeclaration('flats', 3), { id: home, dwellingInfo: { numberOfDwellings, averageDwellingArea } } = flats.building.zones[0], areas = {}
  const lift = { id: 'lift', kind: 'GEARLESS', zones: [home, 'zone-3', 'zone-26'], loadKg: 630, speedMPerS: 1, travelM: 12, floors: 4, balance: 'DEFAULT', standby: { powerW: 150, first: { dropW: 60, afterS: 600 } } }
  // The areas are known when the rooms are declared.
  for (const [usage, factor] of [[3, 1], [26, 0.5]]) rooms(usage, factor, own => { areas[usage] = own.building.zones[0].groups[0].area })
  const lifts = { zones: [{ id: home, numberOfDwellings, averageDwellingArea }, { id: 'zone-3', usage: 3, areaM2: areas[3] }, { id: 'zone-26', usage: 26, areaM2: areas[26] }], lifts: [lift] }
  const inRooms = own => { Object.assign(own.officeEquipment, { lifts, photovoltaic }); shut(own) }
  const inHomes = () => {
    const own = globalThis.structuredClone(flats)
    Object.assign(own.installation.house.thc.installedUses, { occupantMobility: 'LIFTS', lifts })
    own.installation.components.push({ id: 'photovoltaic', kind: 'BUILDING_PHOTOVOLTAIC', installation: { ...photovoltaic, homes: numberOfDwellings } })
    own.installation.services.LOCAL_PRODUCTION = 'photovoltaic'
    return compileDeclaration(own, climateOfGroups)
  }
  const building = () => [use('homes', inHomes()), use('offices', rooms(3, 1, inRooms)), use('canteen', rooms(26, 0.5, inRooms))]
  let groups, report
  beforeAll(async () => {
    report = await simulateUses(building(), { hours: 'all' })
    groups = report.uses.map(({ zones: [{ groups: [group] }] }) => group)
  }, 120000)

  it('cover the same part of every use in an hour, by what all use together (Eqs. 2519, 2527 and 2535)', async () => {
    const [flat, ...others] = groups, total = values => Object.values(values).reduce((sum, value) => sum + value, 0), one = (await simulate(rooms(3, 1, inRooms), { indicators: ['finalEnergy'], hours: 'all' })).hours.office
    let covered = 0
    // Hour 3 is dark, and the sun of 4,000 and 4,200 in June is more than what is used.
    for (const hour of [3, 12, 2100, 4000, 4200, 6000]) {
      const { electricityWh, photovoltaic: own } = flat.hours.energy[hour], rows = others.map(({ hours: { office } }) => office[hour]), homes = 3 * (total(electricityWh) + own.householdWh)
      const used = homes + rows.reduce((sum, { uses, appliancesWh }) => sum + total(uses) + appliancesWh, 0), made = one[hour].producedWh, part = Math.min(made, used) / used
      expect(3 * own.productionWh + rows.reduce((sum, { producedWh }) => sum + producedWh, 0), 'hour ' + hour).toBeCloseTo(made, 6)
      for (const { coveredShare } of rows) expect(coveredShare).toBeCloseTo(part, 12)
      expect(3 * own.productionWh).toBeCloseTo(made * homes / used, 6)
      expect(3 * own.selfConsumedWh).toBeCloseTo(part * homes, 6)
      covered += part
    }
    expect(covered).toBeGreaterThan(0)
  }, 60000)

  it('share the lift by its load, with the trips and the mean night of all (Eqs. 2282, 2296, 2305 and 2309)', () => {
    // One lift gives each of its three zones a third.
    const people = { 2: OccupancyCalculator.calculateNadeq(2, averageDwellingArea, numberOfDwellings), 3: areas[3] * mostPeoplePerM2(3), 26: areas[26] * mostPeoplePerM2(26) }
    const year = yearOfZones(lift, [2, 3, 26].map(usage => ({ part: 1, trips: TRIPS_OF_USE[usage] * people[usage], nightsS: usage === 2 ? HOME_LIFT_NIGHT_S : OFFICE_LIFT_NIGHT_S }))), third = (year.movingWh + year.stillWh) / 3
    const [flat, ...others] = groups, sum = (hours, of) => hours.reduce((total, hour) => total + of(hour), 0)
    expect(3 * sum(flat.hours.energy, ({ lifts: own }) => own.liftsWh)).toBeCloseTo(third, 3)
    for (const { hours: { office } } of others) expect(sum(office, ({ uses }) => uses.lifts)).toBeCloseTo(third, 3)
  })

  it('have the same in the calculation in Rust', async () => {
    const found = (await loadFast()).cepUses(building())
    expect(found.refused, found.reason).toBeUndefined()
    // The windows of the flats open, as above.
    found.uses.forEach((one, i) => { for (const key of ['cep', 'cepNr']) expect(one[key], one.id + ' ' + key).toBeCloseTo(report.uses[i][key].value, i === 0 ? 2 : 6) })
    expect(found.cep).toBeCloseTo(report.cep.value, 2)
  }, 60000)

  it('are described in every use, as they are in the building', async () => {
    const [homes, offices, canteen] = building(), refused = uses => expect(simulateUses(uses)).rejects
    await refused([homes, offices, use('canteen', rooms(26, 0.5))]).toThrow(/Every use describes them in the same words/)
    await refused([homes, offices, use('canteen', rooms(26, 0.5, own => { own.officeEquipment.photovoltaic = photovoltaic }))]).toThrow(/Every use that it serves names the same zones and lifts/)
    const wide = { ...lifts, zones: lifts.zones.map(zone => zone.usage === 26 ? { ...zone, areaM2: 2 * zone.areaM2 } : zone) }
    await refused([homes, offices, use('canteen', rooms(26, 0.5, own => { inRooms(own); own.officeEquipment.lifts = wide }))]).toThrow(/its whole useful area/)
    // The offices changed use by a later permit, so the lift would make other trips in each year (FAQ RE2020 015).
    await refused([homes, use('offices', rooms(3, 1, own => { inRooms(own); own.dhFiling = { permitDepositDate: '2025-02-01' } })), canteen]).toThrow(/permits from before 1 May 2026, or all from that day on/)
  }, 60000)
})

describe('what several uses may not have', () => {
  const offices = use('offices', rooms(3, 1)), school = use('school', rooms(5, 1)), dh = { indicators: ['dh'] }
  const refused = (uses, options = {}) => expect(simulateUses(uses, options)).rejects

  it('refuses one use, a use twice, and the same names', async () => {
    await refused([offices]).toThrow(/at least two uses/)
    await refused([offices, { ...offices, id: 'more' }]).toThrow(/one entry/)
    await refused([offices, use('school', rooms(5, 1, own => named(own, 'zone-3')))]).toThrow(/its own id/)
    await refused([offices, { ...school, maxima: { cep: 90, cepNr: 80 } }]).toThrow(/every use, or of none/)
    await refused([offices, use('school', rooms(5, 1, own => { own.officeEquipment.energyProfile = 'closest' }))]).toThrow(/in the same way/)
  })

  it('refuses panels that one use has alone, for the Cep and not for the DH', async () => {
    const withPanels = use('school', rooms(5, 1, own => { own.officeEquipment.photovoltaic = photovoltaic }))
    await refused([offices, withPanels]).toThrow(/solar panels serve the whole building.*AMB-652/)
    await refused([offices, withPanels]).toMatchObject({ issues: [{ path: 'uses[1].zones[0].groups[0].officeEquipment.photovoltaic' }] })
    expect((await simulateUses([offices, withPanels], dh)).uses[1].zones[0].groups[0].dh.status).toBe('computed')
  }, 60000)

  it('refuses a use without hot water beside another, unless nothing is assumed for it (§9.24, AMB-648)', async () => {
    const dry = profile => rooms(3, 1, ({ officeEquipment: own }) => { own.hotWater = { kind: 'NONE_IN_THE_PROJECT' }; if (profile) Object.assign(own, { energyProfile: profile, comfortProfile: profile }) })
    await refused([use('offices', dry()), school]).toThrow(/§9\.24.*AMB-648/)
    const closest = use('school', rooms(5, 1, ({ officeEquipment: own }) => { Object.assign(own, { energyProfile: 'closest', comfortProfile: 'closest' }) }))
    const { uses, cep } = await simulateUses([use('offices', dry('closest')), closest])
    expect(cep.status).toBe('computed')
    expect(uses[0].zones[0].groups[0].office.finalEnergy.detail.uses.hotWater).toBe(0)
  }, 60000)
})
