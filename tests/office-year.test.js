// A whole year of the invented office of the specification (spec/year/buildings/office-with-electric-radiators.yaml), calculated by the library.
// The specification was written from the text alone. Its office has timetables, setpoints and weather of its own, which replace those of the library here.
import { beforeAll, expect, it, vi } from 'vitest'
import { BUREAUX_LIGHTING_PARAMETERS } from '../dist/method/core/lighting/bureaux-lighting.js'
import { compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'
import { office, officeOfTheSpecification, read, weather } from './office-of-the-specification.js'

vi.mock('../dist/method/core/internal-gains/bureaux-scenario.js', async original =>
  (await import('./office-of-the-specification.js')).inventedTimetables(await original()))

/**
 * The library reads some rules in another way than the specification, and both say so. The test takes the readings of the specification:
 * - A warm hour counts half of its excess towards the start of the cooling season (Eq. 61 as printed, `factor-of-the-warm-gap`). AMB-036 counts all of it.
 * - The sums over four weeks are 28 days from 9 h to 9 h, 671 or 673 hours when the clock changes (`clock-change`). AMB-037 has 672 hours.
 * - A window opens over 2 °C (Eq. 242, `start-of-opening`), only while the room gets warmer, and closes only while it cools down
 *   (`path-between-the-branches`). AMB-217 has 1 °C, as Figure 62 draws it, and AMB-166 stays between the two branches.
 * - At exactly the highest outdoor temperature the window is still open (`exactly-at-the-limit`). AMB-162 shuts it. One hour of this year has it.
 */
const readings = vi.hoisted(() => ({ ofTheSpecification: true }))
vi.mock('../dist/method/core/seasonal/season-authorization-thb.js', async original => {
  const real = await original()
  const nineOClock = hour => hour - hour % 24 + (hour >= 1896 && hour < 7032 ? 7 : 8)
  return { ...real, SeasonAuthorizationThB: class extends real.SeasonAuthorizationThB {
    sum(values, from, to) {
      if (!readings.ofTheSpecification) return super.sum(values, from, to)
      return super.sum(values, to - from === 672 ? nineOClock(from) : from, to) * (values === this.dhFr ? 0.5 : 1)
    }
  } }
})

vi.mock('../dist/method/core/ventilation/bay-opening.js', async original => {
  const real = await original()
  const between = x => Math.min(Math.max(x, 0), 1)
  let before
  return { ...real, computeModExtManualThB: (outdoor, ...rest) => real.computeModExtManualThB(readings.ofTheSpecification && outdoor === rest[1] - 1 ? outdoor - 1e-12 : outdoor, ...rest), computeRouvThetaOpManualThB: input => {
    if (!readings.ofTheSpecification) return real.computeRouvThetaOpManualThB(input)
    const { thetaOpPrevC: room, prevRatio, occupied, thetaIifrC, isHeatingSeasonWithoutCooling } = input
    const earlier = before ?? room, open = thetaIifrC + (isHeatingSeasonWithoutCooling ? 1 : -1)
    before = room
    if (!occupied || room <= open - 3) return 0
    if (room >= open) return 1
    return room >= earlier ? Math.max(prevRatio, between((room - open + 2) / 2)) : Math.min(prevRatio, between(room - open + 3))
  } }
})

const { house } = officeOfTheSpecification
const wanted = read('buildings/office-with-electric-radiators.json').calculations['Th-B']

let report, climate
beforeAll(async () => {
  // The edition of 2026 has 50 lux for a meeting room (Tableau 78, p. 480), which the specification follows. The library has the 500 lux of the editions before (AMB-363).
  BUREAUX_LIGHTING_PARAMETERS.MEETING_ROOM.eiRefLux = 50
  climate = await loadClimate({ location: siteOf(office), thBC: { csv: weather(), source: 'spec/year/weather.json', id: 'invented' } })
  report = await simulate(compileBioclimatic(office, climate), { hours: 'all' })
}, 120000)

const near = (found, expected, digits = 8) => expect(found).toBeCloseTo(expected, digits)

it('has the heating, the cooling and the light of the specification', () => {
  const { SREF, B_Ch, B_Fr, B_Ecl, Bbio_pts } = wanted.year['bbio-of-a-zone-or-building@group']
  const { value, detail } = report.bbio
  near(detail.referenceSurface.value, SREF)
  near(detail.components.heatingNeeds, B_Ch)
  near(detail.components.coolingNeeds, B_Fr)
  near(detail.components.lightingNeeds, B_Ecl)
  near(value, Bbio_pts)
})

it('has it in each month, with the same hours of heating, cooling, people and open windows', () => {
  const hours = report.hours.bbio, months = Array(12).fill(0), first = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
  const count = test => hours.filter(({ groups: [group] }) => test(group)).length
  for (const { hour, groups: [{ heatingW, coolingW, lightingW }] } of hours) {
    months[first.findLastIndex(day => hour >= 24 * day)] += (2 * heatingW + 2 * coolingW + 5 * lightingW) / 1000 / house.SU_gr
  }
  wanted.year['bbio-of-a-group@group'].Bbio_pts_mois.forEach((points, i) => near(months[i], points))
  const { checks } = wanted
  expect(count(({ heatingAuthorized }) => heatingAuthorized)).toBe(checks['heating season'])
  expect(count(({ coolingAuthorized }) => coolingAuthorized)).toBe(checks['cooling season'])
  expect(count(({ occupied }) => occupied)).toBe(checks['occupied hours'])
  expect(count(({ bays }) => bays.some(({ opening }) => opening.actualM2 > 0))).toBe(checks['hours with a window open'])
  near(hours.reduce((sum, { groups: [{ lightingW }] }) => sum + lightingW / 1000, 0), checks['electricity of the light, kWh'], 6)
})

it('differs by less than half a point with the readings of the library', async () => {
  readings.ofTheSpecification = false
  const { bbio } = await simulate(compileBioclimatic(office, climate))
  expect(Math.abs(bbio.value - report.bbio.value)).toBeGreaterThan(0.01)
  expect(Math.abs(bbio.value - report.bbio.value)).toBeLessThan(0.5)
}, 60000)
