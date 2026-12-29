// The hot water tank of a building by the equations of Annexe III §§9.9 and 9.14, written apart from the library.
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length
/** Eq. 1778: water that is warmer than the water above it mixes with it. */
const mix = values => values.reduce((blocks, value) => {
  blocks.push([value])
  while (blocks.length > 1 && average(blocks.at(-2)) > average(blocks.at(-1))) blocks.push([...blocks.splice(-2).flat()])
  return blocks
}, []).flatMap(block => block.map(() => average(block)))

/** Eq. 1813: a thermostat asks after a draw, when the water is `hysteresis` too cold, and below 55 °C as long as it gets warmer. */
const starts = (drawn, sensorC, olderC, hysteresis) => drawn || sensorC < 55 - hysteresis || (sensorC < 55 && olderC < sensorC)

/** Eq. 1951: a loop comes back at 48 °C with a flow that cools by 5 K. */
const enters = (drawn, round, coldC) => round ? (drawn * coldC + round * 48) / (drawn + round) : coldC

/**
 * One of `tanks` equal tanks in the heated volume, hour by hour, from the draws of a year: its thermostat has a sensor in the third zone and
 * a hysteresis of 4 K, and its coil is at the bottom. The water leaves at 53 °C. The heat that the tank got is that of the hour itself.
 * `within` is how close to its request, in Wh, that heat counts as all of it. With `backup` a second heater warms the water from the third zone up,
 * by a sensor in the fourth zone and a hysteresis of 2 K. With `refilledCold` the water of the loop does not mix with the cold water, as in our own hypothesis.
 */
export function* tankByHand ({ hours, coldC, tank, homes, tanks = 1, within = 1e-6, backup = false, refilledCold = false }) {
  const zone = 1.163 * tank.volume / 4, ua = tank.standingLossCoefficient, each = homes / tanks
  let water = [50, 50, 50, 50], older = 50, olderTop = 50, lossBefore, left = 0
  for (const [i, hour] of hours.entries()) {
    const airC = hour.heatingAuthorized ? 20 : 23, cold = coldC(i), loss = water.map(t => ua / 4 * (t - airC))
    lossBefore ??= loss[2]
    const lost = hour.hotWaterLoop ? each * (hour.hotWaterLoop.insideLossWh + hour.hotWaterLoop.outsideLossWh) : 0, fresh = each * hour.services.ecs.freshWh
    const entering = enters((fresh - lost) / (53 - cold), refilledCold ? 0 : lost / 5, cold)
    const start = water, asked = fresh + left
    left = asked
    for (let pass = 0; pass < 4 && left > 0 && water[3] > 53; pass++) {
      const given = Math.min(left, zone * (water[3] - entering)), part = given / (zone * (water[3] - entering)), from = water
      water = mix(from.map((t, z) => t + part * ((z ? from[z - 1] : entering) - t)))
      left -= given
    }
    // Eqs. 1813 to 1815.
    const on = starts(asked > left, start[2], older, 4) && start[2] < 55 + lossBefore / zone
    const request = on ? water.reduce((sum, t) => sum + zone * (55 - t), 0) + ua * (average(start) - airC) : 0
    const coilC = (start[0] + water[0]) / 2, supplied = each * hour.storage.baseChargeWh
    const drawnWater = water
    water = mix(water.map((t, z) => t - loss[z] / zone + (z ? 0 : supplied / zone)))
    // A tank that got all it asked is at 55 °C, and not a rounding below it.
    if (request > 0 && Math.abs(supplied - request) < within && average(water) > 55 - 1e-6) water = [55, 55, 55, 55]
    // Pages 1160 and 1161: the second heater is asked for what the first one left, of the two upper zones.
    let second
    if (backup) {
      second = { request: starts(asked > left, start[3], olderTop, 2) ? Math.max(0, zone * (110 - water[2] - water[3])) : 0, coilC: (start[2] + drawnWater[2]) / 2, supplied: each * hour.storage.backupChargeWh }
      water = mix(water.map((t, z) => t + (z === 2 ? second.supplied / zone : 0))).map(t => Math.abs(t - 55) < 1e-9 ? 55 : t)
    }
    older = start[2]
    olderTop = start[3]
    lossBefore = loss[2]
    yield { i, hour, asked, left, request, coilC, loss: ua * (average(start) - airC), water, second }
  }
}

/**
 * Two tanks one behind the other (Annexe III §9.14, type 2), hour by hour: the water leaves the second at the top, that of the first takes its place, and cold water fills the first.
 * The first is warmed as in `tankByHand`. The second heater warms the whole second tank, by a sensor in its fourth zone and a hysteresis of 2 K.
 * With `bySecond` a pass draws at most a zone of the second tank, as in our own hypothesis. The number of passes stays.
 */
export function* twoTanksByHand ({ hours, coldC, tank, second, homes, bySecond = false }) {
  const zones = [tank.volume, second.volume].map(litres => 1.163 * litres / 4), ua = [tank, second].map(({ standingLossCoefficient }) => standingLossCoefficient)
  // Eqs. 1949 and 1950.
  const smallest = Math.min(tank.volume, second.volume) / 4, passes = Math.floor((tank.volume + second.volume) / smallest), most = bySecond ? second.volume / 4 : smallest
  let water = [[50, 50, 50, 50], [50, 50, 50, 50]], older = 50, olderTop = 50, lossBefore, left = 0
  for (const [i, hour] of hours.entries()) {
    const airC = hour.heatingAuthorized ? 20 : 23, cold = coldC(i), start = water, loss = water.map((zone, n) => zone.map(t => ua[n] / 4 * (t - airC)))
    lossBefore ??= loss[0][2]
    const asked = homes * hour.services.ecs.freshWh + left
    let count = 0
    left = asked
    while (count < passes && left > 0 && water[1][3] > 53) {
      const litres = Math.min(left / (1.163 * (water[1][3] - cold)), most), [first, last] = water
      left = Math.max(0, left - litres * 1.163 * (last[3] - cold))
      water = [[first, cold, zones[0]], [last, first[3], zones[1]]].map(([from, enters, zone]) => mix(from.map((t, z) => t + litres * 1.163 / zone * ((z ? from[z - 1] : enters) - t))))
      if (left < 1e-7) left = 0
      count++
    }
    const drawn = water, missing = n => drawn[n].reduce((sum, t, z) => sum + zones[n] * (55 - t) + loss[n][z], 0)
    const first = starts(asked > left, start[0][2], older, 4) && start[0][2] < 55 + lossBefore / zones[0] ? Math.max(0, missing(0)) : 0
    const last = starts(asked > left, start[1][3], olderTop, 2) ? Math.max(0, missing(1)) : 0
    const given = [homes * hour.storage.baseChargeWh, homes * hour.storage.backupChargeWh]
    water = drawn.map((tankWater, n) => mix(tankWater.map((t, z) => t + ((z ? 0 : given[n]) - loss[n][z]) / zones[n])).map(t => Math.abs(t - 55) < 1e-7 ? 55 : t))
    older = start[0][2]
    olderTop = start[1][3]
    lossBefore = loss[0][2]
    yield { i, hour, first, last, water, count, loss: loss.flat().reduce((sum, one) => sum + one, 0) }
  }
}
