// Ceiling fans in the calculation of energy use (Annexe III §8.32, AMB-049). The expected hours are worked out here from the text:
// p. 993 for the season, pp. 90 to 93 for its days, §8.32.3.2.4 for the temperatures and table 254 for the power.
import { describe, expect, it } from 'vitest'
import { compile, compileDeclaration, exampleFloorCooling, exampleHouse, explain, simulate, simulateGroups, siteOf, teachingClimate } from '../dist/index.js'
import { scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'
import { residentialThCScenario, ResidentialThCSeason } from '../dist/method/simulation/thc-hourly-controls.js'
import { climateOfGroups, groupDeclaration } from './groups-fixture.js'

const source = 'invented', all = Array.from({ length: 8760 }, (_, i) => i)
const sum = values => values.reduce((total, value) => total + value, 0)
const product = { mounting: 'CEILING_FIXED', control: 'MANUAL', maxFlow: 9000, maxPower: 30, flowStatus: 'DECLARED', powerStatus: 'JUSTIFIED', source, basis: 'REFERENCE_EQUIPMENT' }
const living = { ...product, count: 1, period: 'DAY', servedRoom: { kind: 'ENCLOSED_LIVING_ROOM', activity: 'DAY', id: 'living', area: 30, ceilingHeight: 2.5, source } }
function hang (house, control) {
  house.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
  house.ceilingFan = { ...living, ...control }
  return house
}
function hangTogether (house) {
  house.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
  house.ceilingFanEnsemble = { kind: 'SEPARATE_DAY_NIGHT_ROOMS', ensembleId: 'fans', ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source }, day: { ...living, fanTypeId: 'living' } }
}
const yearOf = (house, indicators = ['finalEnergy', 'cep']) => simulate(compile(house, teachingClimate(siteOf(house))), { indicators, hours: all })
const fansOf = report => report.hours.energy.map(({ ceilingFans }) => ceilingFans.electricityWh)
/** 9 h legal time on a day of the year, on the UTC clock of the weather. */
const nineOn = day => { const start = 24 * (day - 1); return all.slice(start, start + 24).find(i => scenarioTime(i).hourOfDay === 9) }

describe('the cooling season that fans follow in a home without cooling', () => {
  /** The days in which the season of a home would be open, with a constant temperature. */
  function days (temperatureC, cooling = 'UNCOOLED') {
    const season = new ResidentialThCSeason(100, [], 0, cooling, Array(8760).fill(0)), open = [], own = []
    for (const iteration of all) {
      if (season.inSeasonAsIfCooled()) open.push(iteration)
      if (season.getAuthorization().coolingAuthorized) own.push(iteration)
      season.append({ iteration, occupied: residentialThCScenario(iteration).occupied, thetaOpZeroPowerC: temperatureC, qSysChWh: 0, ...(cooling === 'COOLED' ? { qReqGenFrWh: 0 } : {}) })
    }
    return { from: open[0], to: open.at(-1) + 1, hours: open.length, own: own.length }
  }

  it('is days 183 to 245 in a cool home, and ends on day 246 because nothing needs cooling (eqs. 89 and 90)', () => {
    const { from, to, hours, own } = days(21)
    expect([from, to]).toEqual([nineOn(183), nineOn(246)])
    expect(hours).toBe(to - from)
    // Shutters and windows read this one: p. 90 gives a group without cooling no season.
    expect(own).toBe(0)
  })

  it('opens earlier in a warm home (eq. 88), as for a cooled one', () => {
    const { from, to } = days(28), cooled = days(28, 'COOLED')
    // 2 °C above 26 at all occupied hours: the first days after the first week reach the sum.
    expect(from).toBeGreaterThanOrEqual(nineOn(8))
    expect(from).toBeLessThan(nineOn(12))
    expect(to).toBe(nineOn(246))
    expect([cooled.from, cooled.to]).toEqual([from, to])
    expect(cooled.own).toBe(to - from)
  })
})

describe('a year with a fan in the living room and no cooling', () => {
  // One generator with its own tank, and one heat pump for heating and hot water: the library calculates them in two places.
  it.each([
    // By hand it starts at 26 + 1 °C, runs at full speed from 26 + 5 °C and stops below 26 − 1 °C.
    ['electric', 'by hand', {}, [25, 27, 31]], ['air-water', 'by hand', {}, [25, 27, 31]],
    // Eq. 1647 with the setpoint of 26 °C, as the comfort limit does not rise in Th-C, and Eq. 1650 with a temperature of its own.
    ['gas', 'by a thermostat', { control: 'THERMOSTAT', thresholds: { stopDrop: 0.5, maximumRise: 2, startRise: 0.5 } }, [26, 26.5, 28.5]],
    ['air-water', 'automatically', { control: 'FULLY_AUTOMATIC', thresholds: { stopDrop: 1, maximumRise: 4 }, absoluteTriggerC: 26 }, [25, 26, 30]]
  ])('runs it in that season: %s, %s', async (kind, _, control, [stop, begin, full]) => {
    const [bare, report] = await Promise.all([yearOf(exampleHouse(kind)), yearOf(hang(exampleHouse(kind), control))]), hours = report.hours.energy, used = fansOf(report)
    const first = used.findIndex(Boolean), start = nineOn(Math.floor(first / 24) + 1), end = nineOn(246)
    expect(start).toBeLessThan(nineOn(183))
    let power = 0, warmOutside = 0
    for (const i of all.slice(1)) {
      const before = hours[i - 1].end.operativeC, legal = scenarioTime(i).hourOfDay
      // A fan of the day rests from 23 h to 7 h, by the legal time at the start of the hour (AMB-051).
      const day = residentialThCScenario(i).occupied && legal >= 7 && legal < 23
      const inSeason = i >= start && i < end
      if (!inSeason && day && before >= begin) warmOutside++
      // Between two limits it stays as it was (eq. 1654).
      // Full speed takes 30 W × 1.1 for a justified power, and the lower speed 60 % of it.
      if (!inSeason || !day || before < stop) power = 0
      else if (before >= full) power = 33
      else if (before >= begin) power = Math.max(power, 19.8)
      expect(used[i], `hour ${i}`).toBeCloseTo(power, 9)
    }
    expect(warmOutside).toBeGreaterThan(0)

    // The electricity is that of ventilation (p. 1386), and Cep counts it at 2.3.
    const total = sum(used) / 1000
    expect(total).toBeGreaterThan(5)
    hours.forEach((hour, i) => expect(hour.electricityWh.ventilationAuxiliary - bare.hours.energy[i].electricityWh.ventilationAuxiliary).toBeCloseTo(used[i], 6))
    expect(report.finalEnergy.value - bare.finalEnergy.value).toBeCloseTo(total, 0)
    const { value: area } = report.cep.detail.referenceSurface
    expect(sum(Object.values(report.cep.detail.byCarrier).map(({ byPost }) => byPost.ventilationAuxiliary ?? 0)) -
      sum(Object.values(bare.cep.detail.byCarrier).map(({ byPost }) => byPost.ventilationAuxiliary ?? 0))).toBeCloseTo(2.3 * total / area, 6)

    expect(explain(report, 'finalEnergy').notes.join(' ')).toMatch(/Ceiling fans used .* counted with the ventilation/)
    expect(explain(bare, 'finalEnergy').notes.join(' ')).not.toMatch(/Ceiling fans/)

    // Its heat comes an hour later (table 324). Before that, nothing differs.
    expect(hours[first].end.airC).toBe(bare.hours.energy[first].end.airC)
    expect(hours[first + 1].end.airC).toBeGreaterThan(bare.hours.energy[first + 1].end.airC)
  }, 120000)

  // P. 993 allows fans only in a group without air conditioning. Th-C keeps the air conditioning, so the year is that of the home without fans.
  // Th-D leaves it out (§13.5.3.1, p. 1399), so there they run. A cooled home has no lump sum for cooling, so its Cep does not follow the DH.
  it.each([
    ['by the pump that heats', () => exampleHouse('air-air'), hang],
    ['beside a heat pump on a heated floor', exampleFloorCooling, hang],
    ['beside a heat pump on a heated floor, with fans in several rooms', exampleFloorCooling, hangTogether],
    ['beside a heat pump on radiators', () => {
      const house = exampleHouse('air-water')
      house.installation.cooling = exampleFloorCooling().installation.cooling
      house.scenario.actualEquipment.cooling = 'INDEPENDENT_COOLING_ONLY'
      return house
    }, hang]
  ])('stays off in a home that is cooled %s', async (_, home, fans) => {
    const cooled = home()
    fans(cooled)
    const [bare, report] = await Promise.all([home(), cooled].map(house => yearOf(house, ['dh', 'finalEnergy', 'cep'])))
    expect(sum(fansOf(report))).toBe(0)
    expect(report.hours.energy.map(hour => ({ ...hour, ceilingFans: undefined }))).toEqual(bare.hours.energy)
    expect(sum(bare.hours.energy.map(({ electricityWh }) => electricityWh.cooling))).toBeGreaterThan(0)
    expect(report.cep.value).toBe(bare.cep.value)
    expect(report.dh.value).toBeLessThan(bare.dh.value)
  }, 120000)

  it('counts for each group of a zone', async () => {
    // Each group has heaters of its own.
    const group = (id, edit) => {
      const study = JSON.parse(JSON.stringify(groupDeclaration(id, 1, edit)).replace(/"generationId":"([^"]*)"/g, `"generationId":"${id}-$1"`))
      for (const { kind, fan } of study.installation.components) if (kind === 'CEILING_FAN_ENSEMBLE') fan.homes = 1
      return compileDeclaration(study, climateOfGroups)
    }
    const report = await simulateGroups([group('a', hangTogether), group('b')], { indicators: ['cep'], hours: 'all' })
    const [a, b] = report.groups.map(({ hours }) => hours.energy)
    expect(sum(a.map(({ ceilingFans }) => ceilingFans.electricityWh))).toBeGreaterThan(5000)
    expect(b.every(({ ceilingFans }) => ceilingFans === undefined)).toBe(true)
  }, 120000)
})
