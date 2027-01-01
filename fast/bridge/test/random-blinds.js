import { dice } from './random-house.js'

/** What `of` gives for a seed, with such blinds. */
export const blinded = of => seed => {
  const declaration = of(seed)
  withBlinds(seed, declaration.building)
  return declaration
}

/** A screen against glare beside every shutter and blind of a building. Gives their number. */
export function withScreens(building) {
  const closing = building.envelope.windows.filter(({ pmType }) => pmType !== undefined)
  for (const window of closing) window.hasSecondPM = true
  return closing.length
}

/** Venetian blinds of any kind on the vertical windows of a building. `clock`: that of every control, where only one is wanted. */
export function withBlinds(seed, building, clock) {
  const { chance, between, one, whole } = dice(seed + 7000)
  const sun = share => ({ sw1: between(0, 0.5) * share, sw2: between(0, 0.2) * share, sw3: between(0, 0.05) })
  const light = share => { const global = between(0, 0.6) * share; return { global, diffuse: global * between(0, 1) } }
  const position = share => ({ directSolar: sun(share), diffuseSolar: sun(share), reflectedSolar: sun(share), directLight: light(share), diffuseLight: between(0, 0.4) * share, reflectedLight: light(share) })
  const origin = { contourIntegration: 'SEPARATE_HOURLY', source: 'invented', basis: 'invented' }, six = one => [0.2, 0.3, 0.5, 0.7, 0.9, 1].map(one)
  for (const window of building.envelope.windows) {
    if (window.inclination !== 90 || chance(0.2)) continue
    for (const name of Object.keys(window)) if (/^(pm|gpm|protected)/.test(name)) delete window[name]
    const kind = one(['hand', 'fixed', 'follows']), outside = chance(0.6), type = clock ?? whole(0, 2)
    const { diffuseSolar, reflectedSolar, diffuseLight, reflectedLight } = position(0.6)
    const optics = kind === 'follows' ? { kind: 'SUN_TRACKING_BAY', heights: six(position), ...origin }
      : { kind: 'ASSEMBLED_BAY', coefficients: { diffuseSolar, reflectedSolar, diffuseLight, reflectedLight, direct: six(share => ({ solar: sun(share), light: light(share) })) }, ...origin }
    Object.assign(window, { pmType: 'store_venitien', hasSecondPM: false, pmAirPassageClass: whole(0, 4), uValueWithPM: between(0.7, 1.2), pmStoreIsExterior: outside,
      manualVenetianOptics: optics, manualVenetianOpticsThC: optics, manualVenetianOpticsThD: { kind: 'ASSEMBLED_BAY', ...position(0.2), ...origin } },
    kind === 'hand' ? { gpmControl: 'manual' } : { gpmControl: 'auto', gpmClockType: type, gpmAutoController: { eclimAutoLux: between(5000, 40000), ...(outside ? { vventlimAutoMs: between(4, 14) } : {}) },
      ...(type === 2 ? { gpmDaySchedule: Object.fromEntries(['winter', 'mid', 'summer'].map(season => [season, { startHour: whole(5, 9), endHour: whole(17, 24) }])) } : {}) })
  }
}
