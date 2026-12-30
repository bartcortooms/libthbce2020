// Where the library reads a rule in another way than the specification, and both say so. A test of a whole year takes the readings of the specification with these, in vi.mock.

/** A meeting room has the 50 lux of Tableau 78 (AMB-363), below the 100 lux where dimmed lamps begin. */
export const dimmedLamps = real => ({
  ...real,
  c2Generic: (light, grad, reference) => reference === 50 && grad === 2 ? light <= 50 ? 1 : light <= 100 ? 0.15 : 0 : real.c2Generic(light, grad, reference)
})

/** A warm hour counts half of its excess towards the start of the cooling season, and four weeks go from 9 h to 9 h (AMB-036, AMB-037), as in office-year.test.js. */
export function seasons(real, readings) {
  const nineOClock = hour => hour - hour % 24 + (hour >= 1896 && hour < 7032 ? 7 : 8)
  return { ...real, SeasonAuthorizationThB: class extends real.SeasonAuthorizationThB {
    sum(values, from, to) {
      if (!readings.ofTheSpecification) return super.sum(values, from, to)
      return super.sum(values, to - from === 672 ? nineOClock(from) : from, to) * (values === this.dhFr ? 0.5 : 1)
    }
  } }
}

/** A window opens over 2 °C, by the direction of the room temperature, and is still open at exactly the limit (AMB-217, AMB-166, AMB-162). */
export function windowsByHand(real, readings) {
  const between = x => Math.min(Math.max(x, 0), 1), earlier = new Map()
  const byHand = control => input => {
    if (!readings.ofTheSpecification) return control(input)
    const { bayId, legalHour, occupied, outdoorTemperature: outdoor } = input
    const room = input.previousOperative.temperature, before = input.endHour === 1 ? room : earlier.get(bayId), given = input.previous.interval.lower
    earlier.set(bayId, room)
    const found = control({ ...input, outdoorTemperature: outdoor === room + 3 ? outdoor - 1e-9 : outdoor })
    const open = input.occupiedCoolingSetpoint + found.adaptiveOffset + (input.isHeatingSeasonWithoutCooling ? 1 : -1)
    const ratio = !occupied || legalHour <= 7 || legalHour >= 23 ? given : room <= open - 3 ? 0 : room >= open ? 1
      : before <= room ? Math.max(given, between((room - open + 2) / 2)) : Math.min(given, between(room - open + 3))
    return { ...found, state: { ...found.state, interval: { lower: ratio, upper: ratio } },
      openingArea: Math.min(found.multiplier * ratio * input.maximumOpeningArea, found.effectiveMaximumOpeningArea) }
  }
  return { ...real, computeDhBayOpeningControl: byHand(real.computeDhBayOpeningControl), computeThCBayOpeningControl: byHand(real.computeThCBayOpeningControl) }
}

/** An exchanger without a coil stops where its stale air would leave it below 0 °C (AMB-168). */
export function frost(real, readings) {
  return { ...real, prepareOfficeVentilation: system => {
    const running = real.prepareOfficeVentilation(system)
    if (!readings.ofTheSpecification) return running
    const stopped = real.prepareOfficeVentilation({ ...system, unit: { ...system.unit, exchanger: 'NONE' } })
    let suppliedK = 293.15
    return { ...running, advance: now => {
      const hour = running.advance(now), without = stopped.advance(now), { stale, drawn, blown, efficiency } = hour.unit
      // The density of the air in each fan follows from its temperature.
      const share = drawn.fan / (now.previousAir.temperature + 273.15) / (blown.fan / suppliedK)
      const found = efficiency > 0 && now.externalAir.temperature < stale - stale * share / efficiency ? without : hour
      suppliedK = found.unit.supplied + 273.15
      return found
    } }
  } }
}

/** A tank gives nothing to the rooms in the first hour of the year (AMB-316). */
export const coldStart = (real, readings) => ({ ...real, prepareOfficeHotWater: (...given) => {
  const water = real.prepareOfficeHotWater(...given)
  return readings.ofTheSpecification ? { ...water, start: first => ({ ...water.start(first), recovered: { convective: 0, radiative: 0 } }) } : water
} })

/** The mean that drives the two-week mass has 24 temperatures (Eq. 353, `hours-in-the-means`). AMB-047 adds the printed 25 and divides by 24. */
export const hoursInTheMeans = (real, readings) => ({ ...real, DhAdditionalInertiaHistory: class extends real.DhAdditionalInertiaHistory {
  getHistoryMean(kind, endHour) {
    const hours = kind === 'annual' ? 336 : 24, mean = super.getHistoryMean(kind, endHour)
    return endHour <= hours || !readings.ofTheSpecification ? mean : mean - this.dailyMassC.at(-hours - 1) / hours
  }
} })
