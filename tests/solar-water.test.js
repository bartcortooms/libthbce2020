import { describe, expect, it } from 'vitest'
import { compile, declaration, exampleHouse, exampleSolarWater, simulate, siteOf, teachingClimate, tryCompile } from 'libthbce2020'
import { prepareSolarTank } from '../dist/method/core/thermal-model/solar-tank.js'
import { prepareIndirectHpStorage } from '../dist/method/core/thermal-model/dh-indirect-hp-storage.js'
import { prepareCollectorPlane } from '../dist/method/core/generation/collector-plane.js'
import { solarKitLoop, solarLoopHour } from '../dist/method/core/generation/solar-loop.js'

const climate = teachingClimate(siteOf(exampleHouse('electric')))
const change = edit => { const house = exampleSolarWater(); edit(house.installation.domesticHotWater, house); return house }
const run = house => simulate(compile(house, climate), { hours: 'all' })
const kelvin = celsius => celsius + 273.15
const total = (rows, value) => rows.reduce((sum, row) => sum + value(row), 0)

// Calculated once, by the first test that asks for it.
let once
const calculated = () => once ??= (async () => {
  const electric = await simulate(compile(exampleHouse('electric'), climate)), solar = await run(exampleSolarWater())
  return { electric, solar, ...solar.finalEnergy.detail }
})()

describe('a house with a solar water heater', () => {
  it('needs as much as the house without it and uses less', async () => {
    const { electric, solar, electricityKWh } = await calculated()
    expect(solar.bbio.value).toBe(electric.bbio.value)
    for (const key of ['cep', 'cepNr', 'dh', 'finalEnergy']) expect(solar[key].status).toBe('computed')
    expect(solar.cep.value).toBeLessThan(electric.cep.value)
    expect(solar.cep.value).toBeCloseTo(2.3 * (electricityKWh / 76 + solar.cep.detail.coolingForfait.finalKwhPerM2), 8)
    expect(solar.cepNr.value).toBeCloseTo(solar.cep.value, 8)
  })

  it('closes the balance of the tank every month and in the year, with the heat above its maximum', async () => {
    const { annual, monthly } = await calculated()
    expect(monthly).toHaveLength(12)
    for (const period of [...monthly, annual]) {
      const { sunHeatWh, backupHeatWh, pumpWh, drawnWh, tankLossWh, aboveMaximumWh, storedChangeWh, sunlightWh, pumpHours } = period.solarWaterHeater
      expect(sunHeatWh + backupHeatWh - drawnWh - tankLossWh - aboveMaximumWh - storedChangeWh).toBeCloseTo(0, 6)
      expect(period.electricity.consumed.ecs).toBeCloseTo(backupHeatWh + pumpWh, 6)
      expect(pumpWh).toBeCloseTo(30 * pumpHours, 8)
      // The loop never gives more than the sunlight times the optical efficiency 2.4 / (0.8 × 4), and half of the pump.
      expect(sunHeatWh).toBeLessThan(0.75 * sunlightWh + pumpWh / 2)
    }
    expect(annual.solarWaterHeater.aboveMaximumWh).toBeGreaterThan(0)
    expect(annual.solarWaterHeater.hoursStoppedAtMaximum).toBeGreaterThan(0)
    expect(monthly[0].solarWaterHeater.backupHeatWh).toBeGreaterThan(monthly[6].solarWaterHeater.backupHeatWh)
  })

  it('shows every hour what entered and left, and its four layers hold the difference', async () => {
    const { solar, monthly } = await calculated()
    const rows = solar.hours.energy
    expect(rows).toHaveLength(8760)
    // 40 % of 300 L for the two upper layers.
    const litres = [90, 90, 60, 60]
    let before = [50, 50, 50, 50]
    for (const { hour, storage, electricityWh } of rows) {
      expect(storage.kind).toBe('SOLAR')
      const stored = total(litres.map((volume, i) => 1.163 * volume * (storage.zoneTemperaturesC[i] - before[i])), wh => wh)
      expect(Math.abs(stored - storage.storedEnergyChangeWh), `hour ${hour}`).toBeLessThan(1e-6)
      expect(Math.abs(storage.baseChargeWh + storage.backupChargeWh - storage.deliveredDrawWh - storage.signedStandingLossWh - storage.capSinkWh - stored)).toBeLessThan(1e-6)
      expect(electricityWh.ecs).toBeCloseTo(storage.backupChargeWh + storage.solar.pumpWh, 8)
      if (storage.solar.sunlightWh === 0) expect(storage.solar.pumpWh).toBe(0)
      expect(Math.max(...storage.zoneTemperaturesC)).toBeLessThanOrEqual(90 + 1e-9)
      before = storage.zoneTemperaturesC
    }
    for (const [i, period] of monthly.entries()) {
      const month = rows.filter(row => row.month === i + 1)
      expect(total(month, row => row.storage.baseChargeWh)).toBeCloseTo(period.solarWaterHeater.sunHeatWh, 5)
      expect(total(month, row => row.storage.solar.sunlightWh)).toBeCloseTo(period.solarWaterHeater.sunlightWh, 5)
    }
  })

  it('is the tank and its element alone without collectors', async () => {
    const { annual } = await calculated()
    const without = (await run(change(({ kit }) => { kit.collectorAreaM2 = 0; kit.equivalentAreaM2 = 0 }))).finalEnergy.detail
    const period = without.annual.solarWaterHeater
    expect([period.sunlightWh, period.sunHeatWh, period.pumpWh, period.pumpHours]).toEqual([0, 0, 0, 0])
    expect(period.backupHeatWh).toBeCloseTo(period.drawnWh + period.tankLossWh + period.storedChangeWh, 5)
    expect(without.annual.electricity.consumed.ecs).toBeCloseTo(period.backupHeatWh, 6)
    expect(period.backupHeatWh).toBeGreaterThan(annual.solarWaterHeater.backupHeatWh)
  })

  it('gets less sun with obstacles, and from the north', async () => {
    const { solar, annual } = await calculated()
    const less = await Promise.all([
      change(({ collectors }) => { collectors.farMasks = { kind: 'DECLARED', azimuthalMasks: [], verticalPlanes: [{ distanceM: 10, heightAboveFieldCentreM: 8 }] } }),
      change(({ collectors }) => { collectors.azimuthDeg = 180 })
    ].map(run))
    for (const report of less) {
      expect(report.finalEnergy.detail.annual.solarWaterHeater.sunlightWh).toBeLessThan(annual.solarWaterHeater.sunlightWh)
      expect(report.cep.value).toBeGreaterThan(solar.cep.value)
      expect(report.bbio.value).toBe(solar.bbio.value)
    }
  })

  it('is written in the declaration of the study', async () => {
    const { solar } = await calculated()
    const { services, components } = declaration(compile(exampleSolarWater(), climate)).installation
    const { system } = components.find(({ id }) => id === services.DOMESTIC_HOT_WATER)
    expect(system).toMatchObject({ kind: 'SINGLE_HOUSE_SOLAR_TANK', kit: { equivalentAreaM2: 2.4 }, generator: { nominalPower: 1800 } })
    expect(solar.finalEnergy.detail.executedEquipment.domesticHotWater).toBe('SOLAR_STORAGE')
  })
}, 120000)

describe('one hour by hand', () => {
  it('follows §9.23 and Eqs. 1965 to 1970 for the loop of the kit', () => {
    const kit = { collectorAreaM2: 4, equivalentAreaM2: 2.4, equivalentLossWPerM2K: 4, pumpPowerW: 40, tankVolumeLitres: 300, tankLossWPerK: 2, backupShare: 0.4 }
    const loop = solarKitLoop(kit)
    // η0 = 2.4 / (0.8 × 4) = 0.75, a1 = 4 × 0.75 = 3, UAhx = 100 × 4 = 400.
    expect(loop.opticalEfficiency).toBeCloseTo(0.75, 12)
    expect(loop.linearLossWPerM2K).toBeCloseTo(3, 12)
    expect(loop.exchangerWPerK).toBe(400)
    // 3·4·(θm − 10) + 400·(θm − 30) = 0.75·600·4 + 0.5·40, so 412·θm = 13940.
    const sun = solarLoopHour(loop, { irradianceWPerM2: 600, outdoorC: 10, indoorC: 23, tankC: 30, tankMaximumC: 90 })
    expect(sun.loopC).toBeCloseTo(13940 / 412, 10)
    expect(sun.heatWh).toBeCloseTo(400 * (13940 / 412 - 30), 8) // 1534 Wh
    expect(sun.riseK).toBeCloseTo((2 * sun.heatWh - 20) / (2 * 58 * 4), 10) // 6.6 K, above 2 K
    expect(sun).toMatchObject({ state: 'RUNNING', pumpWh: 40 })
    // At 90 °C the pump stands still (AMB-123).
    expect(solarLoopHour(loop, { irradianceWPerM2: 1000, outdoorC: 30, indoorC: 23, tankC: 90, tankMaximumC: 90 }))
      .toMatchObject({ state: 'TANK_AT_ITS_MAXIMUM', heatWh: 0, pumpWh: 0 })
  })

  it('stops the pump at the maximum for every height of the exchanger, also when the mean of its water has a rounding', () => {
    const loop = solarKitLoop({ collectorAreaM2: 4, equivalentAreaM2: 2.4, equivalentLossWPerM2K: 4, pumpPowerW: 40, tankVolumeLitres: 300, tankLossWPerK: 2, backupShare: 0.4 })
    const at = { irradianceWPerM2: 1000, outdoorC: 30, indoorC: 23 }, running = []
    for (const maximumC of [62, 80, 85, 90, 95]) for (const backupShare of [0.3, 0.4, 0.5, 0.6]) for (let height = 1; height <= 20; height++) {
      const full = prepareSolarTank({ volumeLitres: 300, lossWPerK: 3, maximum: kelvin(maximumC), backupShare, exchangerHeightShare: height / 20,
        elementPowerW: 1800, programming: 'PERMANENT', hysteresisK: 2 })
      full.hour({ temperatures: Array(4).fill(kelvin(maximumC)), olderSensor: kelvin(maximumC), owedWh: 0 }, { endHour: 13, ambient: kelvin(20), coldWater: kelvin(10),
        departure: kelvin(50), askedWh: 0, sun: water => {
          const { state, heatWh } = solarLoopHour(loop, { ...at, tankC: water - 273.15, tankMaximumC: maximumC })
          if (state !== 'TANK_AT_ITS_MAXIMUM') running.push([maximumC, backupShare, height / 20])
          return heatWh
        } })
    }
    expect(running).toEqual([])
    // A tank that is really cooler still takes the sun.
    expect(solarLoopHour(loop, { ...at, tankC: 61.999, tankMaximumC: 62 }).state).toBe('RUNNING')
  })

  const tank = edit => prepareSolarTank({ volumeLitres: 300, lossWPerK: 3, maximum: kelvin(90), backupShare: 0.4, exchangerHeightShare: 0.4,
    elementPowerW: 1800, programming: 'PERMANENT', hysteresisK: 2, ...edit })
  const hour = { endHour: 13, ambient: kelvin(20), coldWater: kelvin(10), departure: kelvin(50), askedWh: 0, sun: () => 0 }

  it('follows the unequal layers through a draw, the exchanger and the element', () => {
    // Layers of 90, 90, 60 and 60 L. A draw of 30 L at 60 °C is 30 × 1.163 × 50 = 1744.5 Wh.
    const state = { temperatures: [20, 30, 50, 60].map(kelvin), olderSensor: kelvin(51), owedWh: 0 }
    const seen = []
    const result = tank().hour(state, { ...hour, askedWh: 1744.5, sun: water => { seen.push(water); return 1046.7 } })
    // After the draw: 20 − 10/3, 30 − 10/3, 50 − 20/2 and 60 − 10/2.
    // Along the exchanger: 0.3 of the height in the first layer and 0.1 in the second, each halfway its fall.
    expect(seen[0] - 273.15).toBeCloseTo((0.3 * (20 - 5 / 3) + 0.1 * (30 - 5 / 3)) / 0.4, 9)
    // Losses of 3 W/K shared by volume: 0.9 × 0, 0.9 × 10, 0.6 × 30, 0.6 × 40, so 51 Wh.
    expect(result.standingLossWh).toBeCloseTo(51, 9)
    const first = 20 - 10 / 3 + 1046.7 / (90 * 1.163), second = 30 - 10 / 3 - 9 / (90 * 1.163) // 26.67 and 26.58 °C: they mix
    const third = 40 - 18 / (60 * 1.163), fourth = 55 - 24 / (60 * 1.163)
    // The element makes up 55 °C in the upper two: 60 × 1.163 × 15 + 42 Wh. The draw switched it on.
    expect(result.element).toMatchObject({ active: true })
    expect(result.element.suppliedWh).toBeCloseTo(60 * 1.163 * (55 - third + 55 - fourth), 8)
    expect(result.element.suppliedWh).toBeCloseTo(1088.7, 8)
    const wanted = [(first + second) / 2, (first + second) / 2, 55, 55]
    result.next.temperatures.forEach((value, i) => expect(value - 273.15).toBeCloseTo(wanted[i], 9))
    expect(result.residualWh).toBeCloseTo(0, 9)
  })

  it('counts the heat above the highest temperature', () => {
    const state = { temperatures: [89, 89, 89, 89].map(kelvin), olderSensor: kelvin(89), owedWh: 0 }
    const result = tank({ lossWPerK: 0 }).hour(state, { ...hour, sun: () => 1000 })
    result.next.temperatures.forEach(value => expect(value - 273.15).toBeCloseTo(90, 9))
    expect(result.shedWh).toBeCloseTo(1000 - 300 * 1.163, 8)
  })
})

it('keeps the tank of a year without sun equal to the existing tank whose main heater gives nothing', () => {
  const owner = { assemblyId: 'assembly', tankId: 'tank', groupId: 'group', generationId: 'generation', generatorId: 'generator' }
  const hysteresis = { status: 'SOURCE_DEFAULT_2K' }
  const existing = prepareIndirectHpStorage({
    ...owner, kind: 'INDIRECT_SHARED_HP_ECS_TANK_WITH_INTEGRATED_JOULE', productionType: 1, storageService: 'ECS_ONLY', connection: 'LOWER_INDIRECT_CHARGE_EXCHANGER',
    volume: 300, maximumTemperature: kelvin(90), standingLossStatus: 'CERTIFIED', standingLossCoefficient: 1.9, position: { kind: 'HEATED_VOLUME' },
    chargeExchanger: { kind: 'SOURCE_CONVENTIONAL_6V', relativeHeight: 0 }, controller: { baseSensorZone: 1, programming: 'PERMANENT', hysteresis },
    backup: { kind: 'INTEGRATED_TANK_JOULE_BACKUP', generatorId: 'element', nominalPowerW: 1800, identicalGenerators: 1, zone: 3, sensorZone: 3, relativeHeight: 0,
      programming: 'PERMANENT', hysteresis, heatedFraction: { status: 'ENTERED', fraction: 0.3 }, source: 'test', basis: 'ACTUAL_DECLARATION' }
  })
  const tank = prepareSolarTank({ volumeLitres: 300, lossWPerK: 1.9, maximum: kelvin(90), backupShare: 0.3, exchangerHeightShare: 0.4, elementPowerW: 1800,
    programming: 'PERMANENT', hysteresisK: 2 })
  let mine = tank.start, theirs = existing.initialCheckpoint(kelvin(23)), heat = 0
  for (let endHour = 1; endHour <= 8760; endHour++) {
    const clock = (endHour - 1) % 24, coldWater = kelvin(12 + 4 * Math.sin(endHour / 1400))
    const askedWh = clock === 7 ? 1500 + 40 * (endHour % 13) : clock === 20 ? 2600 + 90 * (endHour % 11) : 0
    const ours = tank.hour(mine, { endHour, ambient: kelvin(23), coldWater, departure: kelvin(53), askedWh, sun: () => 0 })
    const plan = existing.planHour({ ...owner, endHour, ambient: kelvin(23), enteringWater: coldWater, downstreamTarget: kelvin(53),
      drawOccurred: askedWh > 0, freshDrawRequest: askedWh, previous: theirs })
    const done = existing.finishHour(plan, 0, plan.currentControllerChargeRequest)
    ours.next.temperatures.forEach((value, i) => expect(Math.abs(value - done.checkpoint.temperatures[i]), `hour ${endHour}, zone ${i + 1}`).toBeLessThan(1e-6))
    expect(Math.abs(ours.element.requestedWh - done.integratedBackup.requestedEnergy), `hour ${endHour}`).toBeLessThan(1e-4)
    heat += ours.element.suppliedWh
    mine = ours.next
    theirs = done.checkpoint
  }
  expect(heat).toBeGreaterThan(1e6)
})

describe('the plane of the collectors', () => {
  // The sun 30° high in the south, 600 W/m² across its rays and 100 W/m² from the sky.
  const weather = { directNormalRadiation: 600, diffuseHorizontalRadiation: 100, solarElevation: Math.PI / 6, solarAzimuth: 0 }
  const sunlight = plane => prepareCollectorPlane({ farMasks: { kind: 'NO_FAR_MASK', source: 'test' }, ...plane })(4380, weather)
  const wall = { kind: 'DECLARED', azimuthalMasks: [], verticalPlanes: [{ distanceM: 10, heightAboveFieldCentreM: 8 }] } // 38.7° high

  it('takes the sun by its angle, the part of the sky it sees and a fifth of what falls on the ground', () => {
    expect(sunlight({ tiltDeg: 0, azimuthDeg: 0 })).toBeCloseTo(600 * 0.5 + 100, 8)
    // Upright: cos 30° of the sun, half of the sky, and half of the ground that sends back 0.2 × 400.
    expect(sunlight({ tiltDeg: 90, azimuthDeg: 0 })).toBeCloseTo(600 * Math.cos(Math.PI / 6) + 50 + 40, 8)
    expect(sunlight({ tiltDeg: 90, azimuthDeg: 180 })).toBeCloseTo(90, 8)
    // Square to the sun at 60°.
    expect(sunlight({ tiltDeg: 60, azimuthDeg: 0 })).toBeCloseTo(600 + 75 + 20, 8)
  })

  it('loses the direct sun behind a distant obstacle, and keeps the rest', () => {
    expect(sunlight({ tiltDeg: 60, azimuthDeg: 0, farMasks: wall })).toBeCloseTo(75 + 20, 8)
  })
})

describe('what is refused, and where', () => {
  const water = 'installation.domesticHotWater'
  it.each([
    ['a kit without a pump', 'kit.pumpPowerW', ({ kit }) => { kit.pumpPowerW = 0 }, /forced circulation/],
    ['an efficiency above 1', 'kit.equivalentAreaM2', ({ kit }) => { kit.equivalentAreaM2 = 3.3 }, /0\.8/],
    ['an equivalent area without collectors', 'kit.equivalentAreaM2', ({ kit }) => { kit.collectorAreaM2 = 0 }, /Without collectors/],
    ['a tank that the element heats from the bottom', 'kit.backupShare', ({ kit }) => { kit.backupShare = 1 }, /between 0 and 1/],
    ['a missing value of the test', 'kit.tankLossWPerK', ({ kit }) => { delete kit.tankLossWPerK }, /report of the test/],
    ['a tank without its highest temperature', 'tank.maximumTemperatureC', ({ tank }) => { delete tank.maximumTemperatureC }, /highest temperature/],
    ['a tank without the height of its exchanger', 'tank.exchangerHeightShare', ({ tank }) => { delete tank.exchangerHeightShare }, /exchanger/],
    ['collectors without a direction', 'collectors.azimuthDeg', ({ collectors }) => { delete collectors.azimuthDeg }, /angle/],
    ['collectors without a word on obstacles', 'collectors.farMasks', ({ collectors }) => { delete collectors.farMasks }, /obstacles/],
    ['a kit without its element', 'generator.nominalPowerW', ({ generator }) => { generator.nominalPowerW = 0 }, /electric element/],
    ['pipes that need hotter water than the element gives', 'secondary.distributionTemperature', ({ secondary }) => { secondary.distributionTemperature = 58 }, /55 °C/],
    ['a kit without its source', 'kit.source', ({ kit }) => { kit.source = '' }, /come from/]
  ])('%s', (_, path, edit, message) => {
    const result = tryCompile(change(edit), climate)
    expect(result.status).toBe('invalid')
    expect(result.issues).toContainEqual(expect.objectContaining({ path: `${water}.${path}`, message: expect.stringMatching(message) }))
  })

  it('beside another heating than electric heaters', () => {
    const house = exampleHouse('air-air')
    house.installation.domesticHotWater = exampleSolarWater().installation.domesticHotWater
    house.scenario.actualEquipment.domesticHotWater = 'SOLAR_STORAGE'
    const result = tryCompile(house, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues).toContainEqual(expect.objectContaining({ path: `${water}.kind`, message: expect.stringMatching(/electric heaters only/) }))
  })
})
