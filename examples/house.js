import { prepare } from '../dist/kernel.js'

// Synthetic teaching case. All six numbers are illustrative engineering inputs.
export function simulateDayPair({ inertia, setpointC }) {
  const model = prepare({
    airOutsideWK: 38,
    surfaceOutsideWK: 24,
    massOutsideWK: 56,
    airSurfaceWK: 700,
    surfaceMassWK: 960,
    capacityJK: 12_000_000 * inertia
  })
  let state = { previousMassC: 19 }
  return Array.from({ length: 48 }, (_, hour) => {
    const clock = hour % 24
    const outdoorC = 8 + 6 * Math.cos(((clock - 15) * Math.PI) / 12)
    const sunW = Math.max(0, Math.sin(((clock - 7) * Math.PI) / 11)) * (hour < 24 ? 3400 : 1400)
    const airW = clock < 8 || clock >= 18 ? 360 : 100
    const inputs = { outdoorC, airW, surfaceW: 0.4 * sunW, massW: 0.6 * sunW }
    const freeAirC = model.step(state, inputs).mean.airC
    // The response is affine at fixed conductances. Probe from the same
    // predecessor, then solve for ideal heating (no installed system or cooling).
    const probe = model.step(state, { ...inputs, airW: airW + 1000 })
    const heatingW = (1000 * Math.max(0, setpointC - freeAirC)) / (probe.mean.airC - freeAirC)
    const result = model.explain(state, { ...inputs, airW: airW + heatingW })
    state = result.state
    return { ...result, hour, outdoorC, heatingW, gainsW: airW + sunW, freeAirC }
  })
}
