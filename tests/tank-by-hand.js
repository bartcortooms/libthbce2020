// The hot water tank of a building by the equations of Annexe III §§9.9 and 9.14, written apart from the library.
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length
/** Eq. 1778: water that is warmer than the water above it mixes with it. */
const mix = values => values.reduce((blocks, value) => {
  blocks.push([value])
  while (blocks.length > 1 && average(blocks.at(-2)) > average(blocks.at(-1))) blocks.push([...blocks.splice(-2).flat()])
  return blocks
}, []).flatMap(block => block.map(() => average(block)))

/**
 * One of `tanks` equal tanks in the heated volume, hour by hour, from the draws of a year: its thermostat has a sensor in the third zone and
 * a hysteresis of 4 K, and its coil is at the bottom. The water leaves at 53 °C. The heat that the tank got is that of the hour itself.
 * `within` is how close to its request, in Wh, that heat counts as all of it.
 */
export function* tankByHand ({ hours, coldC, tank, homes, tanks = 1, within = 1e-6 }) {
  const zone = 1.163 * tank.volume / 4, ua = tank.standingLossCoefficient, each = homes / tanks
  let water = [50, 50, 50, 50], older = 50, lossBefore, left = 0
  for (const [i, hour] of hours.entries()) {
    const airC = hour.heatingAuthorized ? 20 : 23, cold = coldC(i), loss = water.map(t => ua / 4 * (t - airC))
    lossBefore ??= loss[2]
    // Eq. 1951: a loop comes back at 48 °C with a flow that cools by 5 K.
    const lost = hour.hotWaterLoop ? each * (hour.hotWaterLoop.insideLossWh + hour.hotWaterLoop.outsideLossWh) : 0, fresh = each * hour.services.ecs.freshWh
    const drawn = (fresh - lost) / (53 - cold), round = lost / 5, entering = round ? (drawn * cold + round * 48) / (drawn + round) : cold
    const start = water, asked = fresh + left
    left = asked
    for (let pass = 0; pass < 4 && left > 0 && water[3] > 53; pass++) {
      const given = Math.min(left, zone * (water[3] - entering)), part = given / (zone * (water[3] - entering)), from = water
      water = mix(from.map((t, z) => t + part * ((z ? from[z - 1] : entering) - t)))
      left -= given
    }
    // Eqs. 1813 to 1815.
    const on = (asked > left || start[2] < 51 || (start[2] < 55 && older < start[2])) && start[2] < 55 + lossBefore / zone
    const request = on ? water.reduce((sum, t) => sum + zone * (55 - t), 0) + ua * (average(start) - airC) : 0
    const coilC = (start[0] + water[0]) / 2, supplied = each * hour.storage.baseChargeWh
    water = mix(water.map((t, z) => t - loss[z] / zone + (z ? 0 : supplied / zone)))
    // A tank that got all it asked is at 55 °C, and not a rounding below it.
    if (request > 0 && Math.abs(supplied - request) < within) water = [55, 55, 55, 55]
    older = start[2]
    lossBefore = loss[2]
    yield { i, hour, asked, left, request, coilC, loss: ua * (average(start) - airC), water }
  }
}
