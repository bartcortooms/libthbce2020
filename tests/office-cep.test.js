// The rules that the Cep of offices adds to that of homes: the restart of the heating before people come back, the lump sum for cooling, and what is refused.
import { describe, expect, it } from 'vitest'
import { calculateOfficeCep } from '../dist/method/indicators/cep/office-cep.js'
import { officeTimetable } from '../dist/method/simulation/office-thc.js'
import { calculateThCHeatingRelaunch, resolveThCHeatingProgramming } from '../dist/method/simulation/thc-hourly-controls.js'
import { highestDegreeHours } from '../dist/office-energy.js'
import { iterationAtLegalHourOfYear } from '../dist/method/core/calendar/conventional-calendar.js'
import { readFileSync } from 'node:fs'

const vectors = name => JSON.parse(readFileSync(`spec/vectors/${name}.json`, 'utf8')).cases.filter(one => !one.readings) // Those with `readings` belong to an option that the specification did not choose.
const programmingOf = (kind, exteriorBaseTemperature) => resolveThCHeatingProgramming({ kind, exteriorBaseTemperature }).programming

describe('the restart of the heating', () => {
  const kinds = { 1: 'FIXED_CLOCK', 2: 'CLOCK_WITH_ROOM_CONTROL', 3: 'OPTIMIZER' }
  const cases = vectors('restart-of-heating').filter(({ given, expect: wanted }) => given.p_ch?.length === 7 && kinds[given.Type_pgrm_ch] && [0, 1].includes(given.Aut_ch_eff) && typeof wanted?.theta_iich_relance === 'number')
  it('has the cases of the specification', () => expect(cases.length).toBeGreaterThan(200))
  it.each(cases.map(one => [one.id, one]))('%s', (_, { given, expect: wanted }) => {
    const ahead = given.n_ahead.map((_, n) => given.p_ch[given.n_ahead.indexOf(n)])
    const endHour = 101, comfort = given.theta_iich_plus
    const timetable = { ...officeTimetable(), heatingC: comfort, at: iteration => ({ selector: ahead[iteration - endHour + 1] }) }
    const found = calculateThCHeatingRelaunch({ endHour, programming: programmingOf(kinds[given.Type_pgrm_ch], given.theta_base_ext), effectiveHeatingAuthorized: given.Aut_ch_eff === 1, outdoorTemperature: given.theta_ext,
      previous: { endHour: endHour - 1, target: given.theta_iich_relance_1 }, scenarioLookahead: ahead }, timetable)
    expect(found.target).toBeCloseTo(wanted.theta_iich_relance, 9)
  })
})

describe('the timetable of offices', () => {
  const at = legal => officeTimetable().at(iterationAtLegalHourOfYear(legal))
  it('keeps 19 °C in the hours of work, 16 °C at night and 7 °C at the weekend', () => {
    // Day 8 of the year is a Monday.
    expect([1, 7, 8, 12, 17, 18, 24].map(hour => at(7 * 24 + hour).heating)).toEqual([7, 7, 19, 19, 19, 16, 16])
    expect(at(5 * 24 + 12)).toMatchObject({ heating: 7, selector: -1, occupied: false })
  })
  it('begins again after the last hour of the year', () => {
    for (let n = 0; n < 7; n++) expect(officeTimetable().at(8760 + n)).toEqual(officeTimetable().at(n))
  })
})

describe('the lump sum for cooling', () => {
  const electricityWh = { heating: 0, cooling: 0, hotWater: 0, lighting: 0, ventilation: 0, pumps: 0 }
  const cepOf = more => calculateOfficeCep({ electricityWh, usefulAreaM2: 200, degreeHours: 0, highestDegreeHours: 1150, climateZone: 'H1b', altitude: 100, ...more })
  const groups = vectors('cooling-lump-sum').flatMap(({ id, given, expect: wanted }) => !Array.isArray(given.Usage_number) || !Array.isArray(wanted?.Cef_fr_elec_refroidissement) ? []
    : given.Usage_number.flatMap((use, i) => ['3', '4', '5', '7'].includes(use) && !given.Groupe_is_climatise[i] && ![400, 800].includes(given.Alt) ? [[`${id} ${i + 1}, use ${use}`, given, i, wanted.Cef_fr_elec_refroidissement[i]]] : []))
  it('has the cases of the specification', () => expect(groups.length).toBeGreaterThan(0))
  it.each(groups)('%s', (_, given, i, wanted) => {
    expect(cepOf({ usage: Number(given.Usage_number[i]), degreeHours: given.DH[i], highestDegreeHours: given.Seuil_haut[i], climateZone: given.zone_climatique, altitude: given.Alt }).coolingLumpSum.finalKWhPerM2).toBeCloseTo(wanted, 9)
  })

  it('grows from 350 °C·h to the highest DH allowed', () => {
    // Eq. 2493 by hand: 0.009 × (750 − 350) × 1 = 3.6 kWh of primary energy, and 0.009 × (1150 − 350) = 7.2 at the most.
    expect(cepOf({ degreeHours: 350 }).cep).toBe(0)
    expect(cepOf({ degreeHours: 750 }).cep).toBeCloseTo(3.6, 12)
    expect(cepOf({ degreeHours: 2000 }).cep).toBeCloseTo(7.2, 12)
    // H3 from 400 to 800 m has the factor 1.
    expect(cepOf({ degreeHours: 750, climateZone: 'H3', altitude: 500 }).cep).toBeCloseTo(3.6, 12)
    expect(cepOf({ degreeHours: 750, climateZone: 'H3', altitude: 100 }).cep).toBeCloseTo(4.32, 12)
  })

  it('takes the highest DH from the filing, and that of category 1 without one', () => {
    expect(highestDegreeHours({}, undefined)).toBe(1150)
    expect(highestDegreeHours({ maximum: { dhMaxRaw: 2600 } }, { category: 2 })).toBe(2600)
    expect(highestDegreeHours({}, { category: 3 })).toBe(Infinity)
    expect([4, 5, 7].map(usage => highestDegreeHours({}, undefined, usage))).toEqual([900, 900, 900])
  })

  it('stands beside the electricity of the uses, at 2.3 for each kWh', () => {
    // (4000 + 1000 + 600 + 300 + 100) kWh over 200 m² are 30 kWh/m², so 69 in primary energy, and 3.6 more.
    const found = cepOf({ degreeHours: 750, electricityWh: { heating: 4e6, cooling: 0, hotWater: 1e6, lighting: 6e5, ventilation: 3e5, pumps: 1e5 } })
    expect(found.cep).toBeCloseTo(72.6, 10)
    expect(found.cepNr).toBeCloseTo(72.6, 10)
    expect(found.finalKWhPerM2.cooling).toBeCloseTo(3.6 / 2.3, 12)
  })

  it('refuses an impossible area, energy or DH', () => {
    for (const wrong of [{ usefulAreaM2: 0 }, { degreeHours: -1 }, { electricityWh: { ...electricityWh, heating: NaN } }]) expect(() => cepOf(wrong)).toThrow()
  })
})

describe('the heat of a network', () => {
  it('counts whole in Cep, and without its renewable part in Cep,nr', () => {
    // 200 m²: 10 kWh/m² of electricity for the pumps and the lamps, 23 of primary energy, and 30 kWh/m² of heat, of which 80 % is renewable.
    const electricityWh = { heating: 0, cooling: 0, hotWater: 0, lighting: 1.8e6, ventilation: 0, pumps: 0.2e6 }, input = { electricityWh, usefulAreaM2: 200, degreeHours: 0, highestDegreeHours: 1150, climateZone: 'H1b', altitude: 100 }
    expect(calculateOfficeCep({ ...input, networkHeat: { boughtWh: 6e6, renewableShare: 0.8 } })).toMatchObject({ networkHeatKWhPerM2: 30, cep: expect.closeTo(53, 9), cepNr: expect.closeTo(29, 9) })
    expect(calculateOfficeCep(input)).not.toHaveProperty('networkHeatKWhPerM2')
    expect(() => calculateOfficeCep({ ...input, networkHeat: { boughtWh: 6e6, renewableShare: 1.2 } })).toThrow(/renewable share/)
  })
})
