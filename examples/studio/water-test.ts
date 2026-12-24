// The test of a heat pump water heater (NF EN 16147) as sheet 9.22 of the method runs it hour by hour (Annexe III,
// pp. 1269 to 1289). It gives what a laboratory would measure on a machine with this COP, this power and these losses.
// The page does not need it: the tests check the values in own-water.ts with it, and it finds them again.
import { volumeL } from './own-water.ts'
import type { WaterMachine, WaterTest } from './own-water.ts'

/** Wh/(L·K). */
const heatOfWater = 1.163
const coldC = 10
const roomC = 20
/** Water under this temperature does not leave the tank. */
const leastC = 48
/** Profile L: kWh drawn in each hour from 7 h on. No tap runs after 22 h. */
const taps = [1.715, 3.92, 0.21, 0.105, 0.21, 0.315, 0, 0.105, 0.105, 0.105, 0, 0.315, 0.105, 0.735, 3.71]
const profileKwh = 11.655
/** Water at 40 °C that the tank can give, in litres, as the sheet takes it for the profile. */
const usefulL = 333.2
/** COP and power of the other temperatures of the water, for 1 at 45 °C (Tables 179 and 180). */
const copBy = [1.8, 1.6, 1.4, 1.2, 1, 0.8, 0.6]
const powerBy = [1.4, 1.3, 1.2, 1.1, 1, 0.9, 0.8]
function between(factors: readonly number[], waterC: number) {
  const place = Math.min(6, Math.max(0, (waterC - 5) / 10)),
    i = Math.min(5, Math.floor(place))
  return factors[i] + (factors[i + 1] - factors[i]) * (place - i)
}
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

/** The four layers after the lighter water has risen, from the bottom. */
function settled(layers: readonly number[]) {
  const groups: [warmth: number, size: number][] = []
  for (const layer of layers) {
    groups.push([layer, 1])
    while (groups.length > 1 && groups[groups.length - 2][0] > groups[groups.length - 1][0]) {
      const [upper, size] = groups.pop()!,
        [lower, below] = groups.pop()!
      groups.push([(lower * below + upper * size) / (below + size), below + size])
    }
  }
  return groups.flatMap(([warmth, size]) => Array<number>(size).fill(warmth))
}
interface Tank {
  layers: number[]
  /** The lowest layer an hour before, and what it lost. */
  olderC: number
  olderLoss: number
  /** Heat that the taps asked for and did not get, in Wh. */
  owed: number
}
/** One hour of the tank with its pump: what it draws from the mains, and whether the pump had to work, and all hour. */
function hour(tank: Tank, { cop, absorbedW, loss }: WaterMachine, waterC: number, drawnWh: number) {
  const layerL = volumeL / 4,
    capacity = layerL * heatOfWater,
    lost = tank.layers.map(layer => (loss / 4) * (layer - roomC))
  let after = tank.layers,
    left = drawnWh + tank.owed,
    drew = false
  for (let pass = 0; pass < 4 && left > 1e-9 && after[3] > leastC; pass++) {
    const perL = heatOfWater * (after[3] - coldC),
      litres = Math.min(left / perL, layerL),
      from = after
    left -= litres * perL
    drew = true
    after = settled(from.map((layer, i) => layer + (((i ? from[i - 1] : coldC) - layer) * litres) / layerL))
  }
  const [lowest] = tank.layers,
    calls = drew || lowest < waterC - 2 || (lowest < waterC && tank.olderC < lowest),
    needed =
      calls && lowest < waterC + tank.olderLoss / capacity
        ? Math.max(0, capacity * sum(after.map(layer => waterC - layer)) + sum(lost))
        : 0,
    power = (at: number) => absorbedW * between(powerBy, at),
    heat = (at: number) => cop * between(copBy, at) * power(at),
    // The exchanger has 6 W/K for each litre of the tank (AMB-063).
    seen = (lowest + after[0]) / 2,
    at = seen + Math.min(needed, heat(seen)) / (6 * volumeL),
    given = Math.min(needed, heat(at)),
    share = given / heat(at)
  tank.olderC = lowest
  tank.olderLoss = lost[0]
  tank.owed = left > 1e-9 ? left : 0
  tank.layers = settled(after.map((layer, i) => layer + ((i ? 0 : given) - lost[i]) / capacity))
  // Rounding must not leave a layer a hair under the set temperature: the pump would start for it.
  if (needed && given === needed && tank.layers[3] - tank.layers[0] < 1e-9) tank.layers.fill(waterC)
  return { usedWh: power(at) * share * (1 + (0.5 * (1 - share)) / 26), needed, share }
}

/** The results of the test for this machine, or nothing when it cannot heat its tank or never comes to rest. */
export function testOf(machine: WaterMachine, waterC: number): Omit<WaterTest, 'waterC'> | undefined {
  const tank: Tank = { layers: [coldC, coldC, coldC, coldC], olderC: coldC, olderLoss: 0, owed: 0 },
    run = (drawnWh = 0) => hour(tank, machine, waterC, drawnWh)
  // From cold. The hour in which it stops counts for the share that the pump ran.
  let heating = 0,
    before = 0
  for (let now = run(); now.needed > 0; now = run()) {
    heating += now.share
    if (heating > 48) return undefined
  }
  // At rest, 48 hours or six cycles: the last whole cycle gives the standby power.
  let cycles = 0,
    cycle = { hours: 0, usedWh: 0 },
    last = cycle
  for (let hours = 0; hours < 48 && cycles < 6;) {
    const { usedWh } = run()
    if (before && !usedWh) {
      cycles++
      last = cycle
      cycle = { hours: 0, usedWh: 0 }
    } else {
      hours++
      cycle.hours++
      cycle.usedWh += usedWh
    }
    before = usedWh
  }
  if (!cycles) return undefined
  const standbyW = last.usedWh / last.hours
  // The day of taps, from a warm tank until the pump next stops.
  tank.layers.fill(waterC)
  let drawn = 0,
    used = 0
  for (let hours = 0; hours < 72; hours++) {
    const tapsWh = ((taps[hours] ?? 0) / profileKwh) * heatOfWater * usefulL * (40 - coldC),
      { usedWh } = run(tapsWh)
    if (hours >= 24 && before && !usedWh)
      return { heatingMin: heating * 60, standbyW, cop: drawn / (used + (24 - hours) * standbyW) }
    drawn += tapsWh
    used += usedWh
    before = usedWh
  }
  return undefined
}
