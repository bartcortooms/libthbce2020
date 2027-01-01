import { describe, expect, it } from 'vitest'
import { loadFast } from '../fast/index.js'
import { compile, compileDeclaration, declaration, exampleHouse, importRseeEnergy, simulate, siteOf, teachingClimate } from 'libthbce2020'
import { OccupancyCalculator } from '../dist/method/core/internal-gains/occupancy-calculator.js'
import { liftYear, prepareLifts } from '../dist/method/core/lifts.js'
import { flatsOf } from './flats-fixture.js'
import { codes, leaves, replaced, run, study } from './rsee-homes.js'

const lift = values => ({ id: 'l', kind: 'HYDRAULIC', zones: ['z'], loadKg: 1000, speedMPerS: 1, travelM: 12, floors: 4, balance: 'DEFAULT', standby: 'DEFAULT', ...values })
const zone = values => ({ id: 'z', numberOfDwellings: 10, averageDwellingArea: 60, ...values })
const yearOf = (installation, id = 'z', edition) => { const { hour } = prepareLifts(installation, id, edition); return Array.from({ length: 8760 }, (_, i) => hour(i).liftsWh).reduce((sum, value) => sum + value, 0) }

describe('the electricity of a lift (Annexe III §10.1)', () => {
  // 10,000 trips of people of 75 kg, 200 kg at a time.
  const starts = 10000 * 75 / 200

  it('lifts the cabin and its load with a hydraulic machine (Eqs. 2283 to 2302)', () => {
    // Without a counterweight the way down costs nothing. The way up costs (0.45 + 9.81) J for each kg and metre.
    // The mean trip is 5/6 · 1.1 of 12 m, so 11 m, and the mean mass 1,200 + 0.2 · 1,000 kg.
    const motor = 10.26 * 1400 * 11 / 0.29, moving = (11 / 1 + 1 / 0.5) * starts
    // 75 for the controls, 2 on each of 5 floors, 13 for the doors, 5 in the cabin, 210 of light and 10 for the alarm.
    const waiting = 75 + 10 + 13 + 5 + 210 + 10, year = liftYear(lift(), 10000)
    expect(year.starts).toBeCloseTo(starts, 9)
    expect(year.movingHoursPerDay).toBeCloseTo(moving / 365 / 3600, 9)
    expect(year.movingWh).toBeCloseTo((motor * 0.9 * starts / 2 + 1188 * starts + waiting * moving) / 3600, 6)
    expect(year.stillWh).toBeCloseTo(waiting * (8760 - moving / 3600), 6)
  })

  it('pays for each part of a trip that needs work, in both directions (Eqs. 2299 to 2301, AMB-203)', () => {
    // With a balance of 0.2 the empty cabin is 200 kg lighter than the counterweight, and the loads of Table 317 give
    // 200, −50, −300 and −550 kg. One direction works against the difference and the other goes along with it.
    const cases = [[2400 + 200, 200, 0.5], [2650 + 200, 50, 0.3], [2900 + 200, 300, 0.1], [3150 + 200, 550, 0.1]]
    const metres = 11, ramp = 1, joules = cases.reduce((sum, [mass, difference, share]) => {
      const against = mass * 0.45 + difference * 9.81, along = mass * 0.45 - difference * 9.81, motion = mass / 2
      const way = perMetre => Math.max(0, perMetre * ramp + motion) + Math.max(0, perMetre * (metres - 2)) + Math.max(0, perMetre * ramp - motion)
      return sum + share * (way(against) + way(along))
    }, 0)
    const year = liftYear(lift({ kind: 'GEARLESS', balance: 0.2, standby: { powerW: 0 } }), 10000)
    expect(year.movingWh).toBeCloseTo((joules / 0.8 * 0.9 / 2 + 1188) * starts / 3600, 6)
  })

  it('keeps the power of the standby until its steps (Eq. 2303, AMB-203)', () => {
    const steps = { powerW: 100, first: { dropW: 40, afterS: 60 }, second: { dropW: 30, afterS: 120 } }
    const moving = 13 * starts, still = 8760 * 3600 - moving
    // A minute at 100 W and two at 60 W after each of the starts by day and once each night. Then 30 W.
    const stops = starts + 365
    expect(liftYear(lift({ standby: steps }), 10000).stillWh).toBeCloseTo((30 * still + (70 * 60 + 30 * 120) * stops) / 3600, 6)
    // A step that never comes changes nothing.
    const never = { powerW: 100, first: { dropW: 40, afterS: 1e9 } }
    expect(liftYear(lift({ standby: never }), 10000).stillWh).toBeCloseTo(100 * still / 3600, 6)
  })

  it('makes the trips of a taller lift shorter, closest to official results (Eq. 2286, AMB-641)', () => {
    // 1.1 · 5/8 of 12 m is 8.25 m, where the text has 11. The machine and its doors are those of the first test.
    const year = liftYear(lift(), 10000, undefined, 'OWN_HYPOTHESIS:LIFT_TRIPS'), moving = (8.25 / 1 + 1 / 0.5) * starts, waiting = 323
    expect(year.movingWh).toBeCloseTo((10.26 * 1400 * 8.25 / 0.29 * 0.9 * starts / 2 + 1188 * starts + waiting * moving) / 3600, 6)
    // With two floors above the lowest stop both are 1.1 · 3/4.
    const low = lift({ floors: 2 })
    expect(liftYear(low, 10000, undefined, 'OWN_HYPOTHESIS:LIFT_TRIPS')).toEqual(liftYear(low, 10000))
    // And 1,582.4 trips in flats with an older permit too.
    const yearBy = (edition, rule) => { const { hour } = prepareLifts({ zones: [zone()], lifts: [low] }, 'z', edition, rule); return hour(6).liftsWh }
    expect(yearBy('BEFORE_MAY_2026')).toBeGreaterThan(yearBy())
    expect(yearBy('BEFORE_MAY_2026', 'OWN_HYPOTHESIS:LIFT_TRIPS')).toBe(yearBy())
  })

  // Three invented lifts, worked out beside the library from Eqs. 2283 to 2303: Etm and Eti by the text and with the other mean trip.
  const worked = [
    [{ kind: 'GEARED', loadKg: 630, travelM: 15, floors: 5, balance: 0.5, standby: { powerW: 100, first: { dropW: 40, afterS: 120 }, second: { dropW: 30, afterS: 600 } } }, 60000, [420517.5294, 478686.8707], [317234.3167, 481212.3810]],
    [{ kind: 'GEARLESS', speedMPerS: 1.6, travelM: 27, floors: 9, balance: 0.5 }, 90000, [786890.2148, 2858154.6094], [490571.8066, 2878641.9141]],
    [{ loadKg: 450, speedMPerS: 0.6, travelM: 8.4, floors: 3, standby: { powerW: 60 } }, 12000, [211503.3747, 523346.6667], [176836.1456, 523688.8889]]
  ]
  it.each(worked)('gives the year of a whole lift, %o', (values, trips, text, closest) => {
    for (const [rule, [moving, still]] of [[undefined, text], ['OWN_HYPOTHESIS:LIFT_TRIPS', closest]]) {
      const year = liftYear(lift(values), trips, undefined, rule)
      expect(year.movingWh).toBeCloseTo(moving, 3)
      expect(year.stillWh).toBeCloseTo(still, 3)
    }
  })

  it('spreads the year over the hours without losing any (Eqs. 2305 to 2310)', () => {
    // 54 m² have 0.035 · 54 = 1.89 people at most, so 1.75 + 0.3 · 0.14 adults, and 1,582.4 trips each.
    const year = liftYear(lift(), 1582.4 * 10 * 1.792), installation = { zones: [zone({ averageDwellingArea: 54 })], lifts: [lift()] }
    expect(yearOf(installation)).toBeCloseTo((year.movingWh + year.stillWh) / 10, 5)
    const { hour } = prepareLifts(installation, 'z')
    // Monday 3 January: nobody moves at 3:00, so the lift waits with its 323 W. Most people move from 7:00 to 8:00 legal time.
    expect(hour(2).liftsWh).toBeLessThan(hour(6).liftsWh)
    expect(hour(2).liftsWh * 10).toBeCloseTo(323, 9)
  })

  it('shares the lifts over their zones by load (Eqs. 2279 and 2309)', () => {
    const zones = [zone(), zone({ id: 'y', numberOfDwellings: 5 })]
    const both = lift({ zones: ['z', 'y'] }), one = lift({ id: 'm', loadKg: 500 })
    // The zone z has 1,500 kg of lifts and y has 1,000. The first lift makes two thirds of the trips of z and all those of y.
    const adults = 1.75 + 0.3 * (0.035 * 60 - 1.75), trips = homes => homes * adults * 1582.4
    const first = liftYear(both, trips(10) * 2 / 3 + trips(5)), second = liftYear(one, trips(10) / 3)
    const total = ({ movingWh, stillWh }) => movingWh + stillWh
    expect(yearOf({ zones, lifts: [both, one] }, 'z') * 10).toBeCloseTo(total(first) * 0.6 + total(second), 4)
    expect(yearOf({ zones, lifts: [both, one] }, 'y') * 5).toBeCloseTo(total(first) * 0.4, 4)
  })

  it('refuses what the method has no numbers for', () => {
    const refused = (values, more = {}) => { try { prepareLifts({ zones: [zone()], lifts: [lift(values)], ...more }, 'z') } catch (error) { return error.inputPath } }
    expect(refused({})).toBeUndefined()
    expect(refused({ floors: 1 })).toBe('.lifts[0].floors')
    expect(refused({ speedMPerS: 3 })).toBe('.lifts[0].speedMPerS')
    expect(refused({ loadKg: 50 })).toBe('.lifts[0].loadKg')
    expect(refused({ balance: 0.5 })).toBe('.lifts[0].balance')
    expect(refused({ kind: 'ESCALATOR' })).toBe('.lifts[0].kind')
    expect(refused({ zones: ['other'] })).toBe('.lifts[0].zones')
    expect(refused({ standby: { powerW: 50, first: { dropW: 60, afterS: 10 } } })).toBe('.lifts[0].standby')
    expect(refused({ standby: { powerW: 50, second: { dropW: 10, afterS: 10 } } })).toBe('.lifts[0].standby.second')
    expect(refused({}, { zones: [zone({ id: 'y' })] })).toBe('.lifts[0].zones')
    expect(refused({}, { zones: [zone(), zone({ id: 'y' })] })).toBe('.zones')
  })
})

describe('a building of flats with a lift', () => {
  const climate = teachingClimate(siteOf(exampleHouse('electric'))), flats = flatsOf(declaration(compile(exampleHouse('electric'), climate)), 8)
  const { id, dwellingInfo: { numberOfDwellings, averageDwellingArea } } = flats.building.zones[0]
  const installation = { zones: [{ id, numberOfDwellings, averageDwellingArea }], lifts: [lift({ zones: [id] })] }
  const withLifts = (lifts, occupantMobility = 'LIFTS', base = flats) => {
    const own = globalThis.structuredClone(base)
    Object.assign(own.installation.house.thc.installedUses, { occupantMobility, ...(lifts ? { lifts } : {}) })
    return compileDeclaration(own, climate)
  }
  const of = input => simulate(input, { indicators: ['finalEnergy', 'cep', 'cepNr'] })

  it('counts it in Cep as the movement of occupants, and nowhere else', async () => {
    const [alone, lifted] = [await of(compileDeclaration(flats, climate)), await of(withLifts(installation))], wh = yearOf(installation, id)
    const [before, after] = [alone, lifted].map(report => report.finalEnergy.detail.annual), area = flats.building.regulatoryReferenceSurface.value / 8
    expect(after.electricity.consumed).toEqual({ ...before.electricity.consumed, occupantMobility: after.electricity.consumed.occupantMobility })
    expect(after.electricity.consumed.occupantMobility).toBeCloseTo(wh, 4)
    expect(after.lifts.liftsWh).toBeCloseTo(wh, 4)
    expect(before.lifts).toBeUndefined()
    expect(lifted.cep.value - alone.cep.value).toBeCloseTo(2.3 * wh / 1000 / area, 6)
    expect(lifted.cepNr.value - alone.cepNr.value).toBeCloseTo(2.3 * wh / 1000 / area, 6)
    // The calculation in Rust, written from the specification alone, gives the same (docs/fast.md).
    const { cep, bought } = (await loadFast()).cep(withLifts(installation))
    expect(cep).toBeCloseTo(lifted.cep.value, 2)
    expect(bought.lifts).toBeCloseTo(wh / 1000 / area, 6)
  }, 60000)

  it('has the trips of the permit: 1600 a year before 1 May 2026 (AMB-491)', async () => {
    const movedFor = async permitDepositDate => {
      const own = globalThis.structuredClone(flats)
      Object.assign(own, { permitDepositDate })
      delete own.limits
      delete own.cep
      const report = await simulate(withLifts(installation, 'LIFTS', own), { indicators: ['finalEnergy'] })
      return report.finalEnergy.detail.annual.lifts.liftsWh
    }
    const [before, from] = [await movedFor('2026-04-30'), await movedFor('2026-05-01')]
    expect(before).toBeCloseTo(yearOf(installation, id, 'BEFORE_MAY_2026'), 4)
    expect(from).toBeCloseTo(yearOf(installation, id, 'FROM_MAY_2026'), 4)
    // By hand: while it moves the lift uses its motor and what it uses waiting, so only the motor part follows the trips.
    const people = OccupancyCalculator.calculateNadeq(2, averageDwellingArea, numberOfDwellings), motorOf = trips => { const year = liftYear(installation.lifts[0], trips * people); return (year.movingWh + year.stillWh) / numberOfDwellings }
    expect(before - from).toBeCloseTo(motorOf(1600) - motorOf(1582.4), 4)
    expect(before).toBeGreaterThan(from)
  }, 60000)

  it('refuses a declaration that contradicts its building', async () => {
    const status = async (...given) => (await of(withLifts(...given))).finalEnergy.status
    expect(await status(installation, 'NONE')).not.toBe('computed')
    expect(await status(undefined)).not.toBe('computed')
    expect(await status({ ...installation, zones: [{ ...installation.zones[0], numberOfDwellings: 9 }] })).not.toBe('computed')
    expect(await status({ ...installation, zones: [{ ...installation.zones[0], averageDwellingArea: 50 }] })).not.toBe('computed')
    const house = declaration(compile(exampleHouse('electric'), climate)), own = { id: house.building.zones[0].id, numberOfDwellings: 1, averageDwellingArea: house.building.zones[0].dwellingInfo.averageDwellingArea }
    expect(await status({ zones: [own], lifts: [lift({ zones: [own.id] })] }, 'LIFTS', house)).not.toBe('computed')
  }, 60000)
})

describe('the lifts of a study file', () => {
  const fields = { Index: 1, H: 9, Netage: 3, C: 1, Q: 630, V: 1, TechMac: 0, Cp: 0.45, ScVeille: 0, Pti: 900, dP1: 40, T1: 50, dP2: 60, T2: 70 }
  const building = (values, usage = 2) => replaced(study(4, { usage }), '</Batiment>', `<Ascenseur_Collection><Ascenseur>${leaves({ ...fields, ...values })}</Ascenseur></Ascenseur_Collection></Batiment>`)
  const read = (values, usage) => importRseeEnergy(building(values, usage), { permitDepositDate: '2025-01-01' })
  const liftIn = values => { const result = read(values); expect(codes(result.blockers)).toEqual([]); return result.declaration.installation.house.thc.installedUses.lifts.lifts[0] }

  it('reads its fields (AMB-204)', () => {
    const result = read({}), [{ id, dwellingInfo }] = result.declaration.building.zones, { installedUses } = result.declaration.installation.house.thc
    expect(codes(result.mapped)).toContain('LIFTS')
    expect(installedUses.occupantMobility).toBe('LIFTS')
    expect(installedUses.lifts).toEqual({ zones: [{ id, numberOfDwellings: 4, averageDwellingArea: dwellingInfo.averageDwellingArea }],
      lifts: [{ id: 'lift-1', kind: 'GEARED', zones: [id], loadKg: 630, speedMPerS: 1, travelM: 9, floors: 3, balance: 0.45, standby: 'DEFAULT' }] })
    expect(liftIn({ TechMac: 2, Cp: -1.2 })).toMatchObject({ kind: 'HYDRAULIC', balance: 'DEFAULT' })
    // The zone once for each home, as some files write it.
    expect(liftIn({ C: '1 1 1 1 ' }).zones).toEqual([id])
  })

  it('takes the numbers of the standby only when the file says that they are known', () => {
    expect(liftIn({ ScVeille: 1 }).standby).toEqual({ powerW: 900, first: { dropW: 40, afterS: 50 }, second: { dropW: 60, afterS: 70 } })
    expect(liftIn({ ScVeille: 1, T2: '' }).standby).toEqual({ powerW: 900, first: { dropW: 40, afterS: 50 } })
    expect(liftIn({ ScVeille: 1, T1: '' }).standby).toEqual({ powerW: 900 })
    expect(liftIn({ ScVeille: 1, Pti: '' }).standby).toBe('DEFAULT')
  })

  it('gives no Cep when a value is missing, in a house, or with an escalator', () => {
    for (const values of [{ Q: '' }, { V: 0 }, { V: 3 }, { TechMac: 4 }, { TechMac: '' }, { C: '1 2' }, { C: '' }, { Netage: 1 }, { ScVeille: 2 }]) {
      const result = read(values)
      expect(codes(result.blockers), JSON.stringify(values)).toEqual(['LIFT_VALUES'])
      expect(result.declaration).toBeUndefined()
    }
    expect(codes(read({}, 1).blockers)).toEqual(['LIFT_VALUES'])
    const escalator = replaced(study(4, { usage: 2 }), '</Batiment>', '<Escalator_Collection><Escalator><Index>1</Index></Escalator></Escalator_Collection></Batiment>')
    expect(codes(importRseeEnergy(escalator, { permitDepositDate: '2025-01-01' }).blockers)).toEqual(['SHARED_SERVICES'])
  })

  it('gives a Cep with the lift', async () => {
    const { declaration: own } = read({}), report = await run(own), { lifts } = own.installation.house.thc.installedUses
    expect(report.finalEnergy.detail.annual.electricity.consumed.occupantMobility).toBeCloseTo(yearOf(lifts, own.building.zones[0].id, 'BEFORE_MAY_2026'), 4)
    expect(report.cep.status).toBe('computed')
  }, 60000)
})
