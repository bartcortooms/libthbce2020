// The tank of a solar water heater against the test cases and the building of the specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { prepareSolarTank } from '../dist/method/core/thermal-model/solar-tank.js'
import { prepareCollectorPlane } from '../dist/method/core/generation/collector-plane.js'
import { scenarioTime } from '../dist/method/core/calendar/conventional-calendar.js'
import { solarLoopHour } from '../dist/method/core/generation/solar-loop.js'

const read = path => JSON.parse(readFileSync(new URL(`../spec/${path}.json`, import.meta.url), 'utf8'))
const zones = (given, name) => [1, 2, 3, 4].map(zone => given[name.replace('#', zone)])
const kelvin = celsius => celsius + 273.15
const near = (found, wanted, limit, name) => expect(Math.abs(found - wanted), `${name}: ${found} and ${wanted}`).toBeLessThanOrEqual(limit * Math.max(1, Math.abs(wanted)))
const agree = (found, wanted, limit = 1e-9) => found.forEach((value, i) => near(value - 273.15, wanted[i], limit, `zone ${i + 1}`))
const rising = values => values.every((value, i) => i === 0 || value >= values[i - 1])
const plain = item => item.expect !== 'refused' && !item.readings

/** A tank without losses whose element is off: it may run at night only, and hour 13 is a day hour. */
const still = { volumeLitres: 200, lossWPerK: 0, maximum: kelvin(90), backupShare: 0.5, exchangerHeightShare: 0, elementPowerW: 1e9, programming: 'NIGHT_ONLY', hysteresisK: 2 }
const quiet = { endHour: 13, ambient: kelvin(20), coldWater: kelvin(10), departure: kelvin(10), askedWh: 0, sun: () => 0 }
const from = (temperatures, older = temperatures[2]) => ({ temperatures: temperatures.map(kelvin), olderSensor: kelvin(older), owedWh: 0 })

describe('the zones of the tank', () => {
  const cases = read('vectors/tank-zones').cases.filter(item => plain(item) && item.given.service === 'hot-water' &&
    [2, 3, 4].every(zone => item.given[`Q_inj_${zone}`] === 0) && item.given.Q_inj_ap === 0 && rising(zones(item.given, 'theta_b#_before')))
  const draws = cases.filter(({ given: g }) => g.V_p > 0 && g.Q_inj_1 === 0 && zones(g, 'phi_pertes_#').every(loss => loss === 0) && g.theta_b4_before > g.theta_entrant)
  it.each(draws)('draw: $id', ({ given: g, expect: wanted }) => {
    const tank = prepareSolarTank({ ...still, volumeLitres: 4 * g.V_z, maximum: kelvin(g.theta_max) })
    const asked = 1.163 * g.V_p * (g.theta_b4_before - g.theta_entrant)
    const { next } = tank.hour(from(zones(g, 'theta_b#_before')), { ...quiet, coldWater: kelvin(g.theta_entrant), departure: kelvin(g.theta_entrant), askedWh: asked })
    agree(next.temperatures, zones(wanted, 'theta_b#'))
  })
  const sunny = cases.filter(({ given: g }) => g.V_p === 0 && zones(g, 'phi_pertes_#').every(loss => loss === 0))
  it.each(sunny)('sun: $id', ({ given: g, expect: wanted }) => {
    const tank = prepareSolarTank({ ...still, volumeLitres: 4 * g.V_z, maximum: kelvin(g.theta_max) })
    agree(tank.hour(from(zones(g, 'theta_b#_before')), { ...quiet, sun: () => g.Q_inj_1 }).next.temperatures, zones(wanted, 'theta_b#'))
  })
  it('compares enough cases', () => {
    expect(draws.length).toBeGreaterThan(9)
    expect(sunny.length).toBeGreaterThan(4)
  })
})

describe('the passes of the draws', () => {
  it.each(read('vectors/passes-of-a-tank').cases.filter(item => plain(item) && item.given.type_prod_stockage === 'backup-inside'))('$id', ({ given: g, expect: wanted }) => {
    const { passes, litres } = prepareSolarTank({ ...still, volumeLitres: g.V_tot, backupShare: g.f_aux })
    expect(passes).toBe(wanted.Nb_iter_vp)
    near(Math.min(...litres), wanted.V_z_min, 1e-9, 'volume of one pass')
  })
})

describe('the water along the exchanger', () => {
  const cases = read('vectors/tank-temperature-at-the-exchanger').cases.filter(item => plain(item) && item.given.z_ech === 1 && item.given.V_1 === item.given.V_2 && item.given.V_3 === item.given.V_4 &&
    zones(item.given, 'theta_b#_prev').every((value, i) => value === zones(item.given, 'theta_b#_drawn')[i]))
  it.each(cases)('$id', ({ given: g, expect: wanted }) => {
    const volumeLitres = zones(g, 'V_#').reduce((sum, part) => sum + part)
    const tank = prepareSolarTank({ ...still, volumeLitres, backupShare: (g.V_3 + g.V_4) / volumeLitres, exchangerHeightShare: g.hrel_ech })
    near(tank.hour(from(zones(g, 'theta_b#_prev')), quiet).exchanger - 273.15, wanted.theta_b_moy_ech, 1e-9, 'temperature')
  })
  it('compares some', () => expect(cases.length).toBeGreaterThan(0))
})

describe('the thermostat of the element', () => {
  const cases = read('vectors/tank-thermostat-of-a-backup').cases.filter(item => plain(item) && item.given.type_prod_stockage === 'backup-inside' &&
    item.given.theta_c_ap === 55 && item.given.z_ap === 3 && item.given.z_reg_ap === 3 && item.given.V_1 === item.given.V_2 && item.given.V_3 === item.given.V_4)
  const hour = ({ given: g }) => {
    const volumeLitres = zones(g, 'V_#').reduce((sum, part) => sum + part)
    const tank = prepareSolarTank({ ...still, volumeLitres, backupShare: (g.V_3 + g.V_4) / volumeLitres, maximum: kelvin(100),
      programming: { permanent: 'PERMANENT', night: 'NIGHT_ONLY', day: 'DAY_ONLY' }[g.type_gest_ap], hysteresisK: g.Statut_dtheta === 'default' ? 2 : g.dtheta_ap })
    // A draw is a trace of water: only whether there is one matters here.
    return tank.hour(from(zones(g, 'theta_b#_prev'), g.theta_reg_1), { ...quiet, coldWater: kelvin(1), departure: kelvin(2), endHour: 24 + g.hleg, askedWh: g.V_p_h > 0 ? 1e-6 : 0 }).element
  }
  it.each(cases)('decides: $id', item => expect(hour(item).active).toBe(item.expect.f_p === 1 && item.expect.i_active_ap === 1))
  // The heat is compared where the sun changed nothing before it.
  const unchanged = cases.filter(({ given: g }) => g.V_p_h === 0 && zones(g, 'theta_b#_base').every((value, i) => value === zones(g, 'theta_b#_prev')[i]))
  it.each(unchanged)('asks: $id', item => near(hour(item).requestedWh, Math.max(0, item.expect.Q_req_sto_ap), 1e-9, 'heat'))
  it('compares enough cases of both kinds', () => {
    expect(cases.length).toBeGreaterThan(20)
    expect(unchanged.length).toBeGreaterThan(3)
  })
})

/** spec/year/buildings/solar-tank-with-a-backup-inside.yaml: a loop described part by part, so not a kit. */
const building = {
  tank: { volumeLitres: 250, lossWPerK: 1.7, maximum: kelvin(90), backupShare: 0.5, exchangerHeightShare: 0.3, elementPowerW: 1800, programming: 'NIGHT_ONLY', hysteresisK: 2 },
  loop: { areaM2: 4.2, opticalEfficiency: 0.76, linearLossWPerM2K: 3.7, quadraticLossWPerM2K2: 0.015, angleFactor: 0.93, outdoorPipeLossWPerK: 1.4,
    indoorPipeLossWPerK: 1.1, exchangerWPerK: 350, pumpPowerW: 40, startDifferenceK: 1 }
}
const sunOn = (irradianceWPerM2, outdoorC, seen) => tankK => {
  const hour = solarLoopHour(building.loop, { irradianceWPerM2, outdoorC, indoorC: 23, tankC: tankK - 273.15, tankMaximumC: 90 })
  seen.push(hour)
  return hour.heatWh
}

describe('the hours of the building in spec/year', () => {
  const { hours } = read('year/buildings/solar-tank-with-a-backup-inside')
  // The file gives 12 digits, and temperatures and energies hang on each other by up to 73 Wh/K.
  const limit = 2e-9
  it.each(Object.keys(hours))('%s', name => {
    const { h, start, expected } = hours[name]
    const step = address => expected.find(one => one.step === address)
    const loop = step('solar-loop@loop'), seen = []
    // What the specification asks of the tank includes what is still owed. The library adds that itself.
    const owedWh = start['tank-draw@tank/draw-1.Q_report_hour_1']
    const before = zones(start, 'tank-losses@tank.theta_b#_prev')
    const { next, exchanger, element, standingLossWh, residualWh } = prepareSolarTank(building.tank).hour(
      { temperatures: before.map(kelvin), olderSensor: kelvin(start['tank-thermostat-of-a-backup@tank.theta_reg_1']), owedWh },
      { endHour: h, ambient: kelvin(23), coldWater: kelvin(step('outdoor-climate@building').results.theta_cw), departure: kelvin(53),
        askedWh: step('tank-draw@tank/draw-1').inputs.Q_req_ECS - owedWh, sun: sunOn(loop.inputs.I_sr, loop.inputs.theta_e, seen) })
    near(exchanger - 273.15, loop.inputs.theta_b_moy_ech, limit, 'exchanger')
    near(seen[0].heatWh, loop.results.Q_sol, 100 * limit, 'sun')
    expect(seen[0].pumpWh).toBe(loop.results.P_p)
    near(standingLossWh, step('tank-losses@tank').results.phi_pertes, limit, 'losses')
    const thermostat = step('tank-thermostat-of-a-backup@tank').results
    expect(element.active).toBe(thermostat.f_p === 1 && thermostat.i_active_ap === 1)
    near(element.suppliedWh, step('joule-generator@element/hot-water').results.Q_fou, limit, 'element')
    near(next.owedWh, step('tank-draw@tank/draw-4').results.Q_w_sto_unit_report, limit, 'owed')
    agree(next.temperatures, zones(step('tank-zones@tank/heating').results, 'theta_b#'), limit)
    expect(Math.abs(residualWh)).toBeLessThan(1e-9)
  })
})

/** The invented weather of the specification, from the formulas of spec/year/weather.json. */
function weather(h, cloud) {
  const day = Math.floor((h - 1) / 24), clock = h - 1 - 24 * day + 0.5, c = cloud[day % 11], turn = 2 * Math.PI
  const round = (value, parts) => Math.floor(parts * value + 0.5) / parts
  const latitude = 47 * Math.PI / 180, declination = 23.45 * Math.PI / 180 * Math.sin(turn * (285 + day) / 365), angle = Math.PI / 12 * (clock + 2 / 15 - 12)
  const height = Math.asin(Math.sin(latitude) * Math.sin(declination) + Math.cos(latitude) * Math.cos(declination) * Math.cos(angle))
  const south = Math.cos(angle) * Math.sin(latitude) - Math.tan(declination) * Math.cos(latitude)
  const up = Math.max(Math.sin(height), 0), season = -Math.cos(turn * (day - 20) / 365)
  const mean = 11.5 + 8 * season + 3 * Math.sin(turn * day / 9.3) + 2 * Math.sin(turn * day / 23), swing = 2 + 1.5 * season + 3 * (1 - c)
  return {
    // The house stands at 100 m, which takes 0.5 K off (p. 31).
    outdoorC: round(mean + swing * Math.cos(turn * (clock - 14.5) / 24), 100) - 0.5, coldC: round(12 + 4 * season, 100) - 0.5,
    sun: { directNormalRadiation: up > 0.02 ? round(1000 * Math.exp(-0.14 / up) * (1 - c), 10) : 0, diffuseHorizontalRadiation: round(up * (90 + 260 * c * (1 - 0.35 * c)), 10),
      solarElevation: Math.max(0, round(height, 1e5)), solarAzimuth: round(2 * Math.atan2(Math.sin(angle), Math.hypot(Math.sin(angle), south) + south), 1e5) }
  }
}

describe('the year of the building in spec/year', () => {
  it('has the heat, the electricity and the hours that the specification has', () => {
    const { checks, hours } = read('year/buildings/solar-tank-with-a-backup-inside')
    const cloud = Object.values(read('year/weather').tables.cloud.values), { week, year } = read('year/scenarios').tables.p_ECS
    const { pipeLossWh } = JSON.parse(readFileSync(new URL('spec-solar-tank-pipes.json', import.meta.url), 'utf8'))
    const weeks = year.flat(), tank = prepareSolarTank(building.tank)
    const plane = prepareCollectorPlane({ tiltDeg: 40, azimuthDeg: 0, farMasks: { kind: 'NO_FAR_MASK', source: 'test' } })
    const found = { asked: 0, given: 0, missing: 0, losses: 0, sunny: 0, sun: 0, working: 0, element: 0, pump: 0 }
    let state = tank.start, draws = 0
    for (let h = 1; h <= 8760; h++) {
      const { outdoorC, coldC, sun } = weather(h, cloud), legal = scenarioTime(h - 1)
      const start = h + (h > 1896 && h <= 7032 ? 1 : 0) // legal time (p. 56)
      const day = Math.floor(start / 24)
      const share = (weeks[Math.floor(day / 7)] ?? weeks[0]) * week[day % 7][legal.hourOfDay]
      // 774.2 L at 40 °C in a week, and what the pipes to the taps lose. That depends on the room, so the file has it for every draw.
      const askedWh = share === 0 ? 0 : 1.163 * 774.2 * share * (40 - coldC) + pipeLossWh[draws++]
      const irradiance = plane(h - 1, sun), seen = []
      if (h === hours.summer.h) near(irradiance, hours.summer.expected.find(one => one.step === 'solar-loop@loop').inputs.I_sr, 1e-9, 'sunlight')
      const hour = tank.hour(state, { endHour: h, ambient: kelvin(23), coldWater: kelvin(coldC), departure: kelvin(53), askedWh, sun: sunOn(irradiance, outdoorC, seen) })
      found.asked += askedWh; found.given += hour.deliveredWh; found.missing += hour.next.owedWh > 0 ? 1 : 0; found.losses += hour.standingLossWh
      found.sunny += seen[0].heatWh > 0 ? 1 : 0; found.sun += seen[0].heatWh; found.working += hour.element.suppliedWh > 0 ? 1 : 0
      found.element += hour.element.suppliedWh; found.pump += seen[0].pumpWh
      state = hour.next
    }
    expect(draws).toBe(pipeLossWh.length)
    for (const [key, name] of Object.entries({ asked: 'hot water asked of the tank', given: 'hot water given by the tank', losses: 'losses of the tank',
      sun: 'heat from the sun', element: 'heat of the element', pump: 'electricity of the pump of the collectors' })) near(found[key] / 1000, checks[`${name}, kWh`], 1e-8, name)
    expect([found.missing, found.sunny, found.working]).toEqual([checks['hours with hot water missing'], checks['hours with heat from the sun'], checks['hours in which the element works']])
  })
})
