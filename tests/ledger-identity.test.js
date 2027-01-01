import { describe, expect, it } from 'vitest'
import { budgetRecorder } from '../dist/budget.js'
import { SolarizedBufferRuntime } from '../dist/method/core/building/solarized-buffer-runtime.js'
import { buildGroupEnvelopeTransmission } from '../dist/method/core/thermal-model/envelope-transmission-adapter.js'
import { BbioLedger } from '../dist/method/simulation/bbio-ledger.js'

// AMB-023 allows distinct windows to share an id. Even a canonical orientation
// and group together with the id do not distinguish the two south windows.
const envelope = {
  walls: [{ id: 'shell', groupId: 'g', area: 4, uValue: 1, inclination: 90 }],
  floors: [{ id: 'shell', groupId: 'g', area: 2, uValue: 1, type: 'EXTERIOR' }],
  roofs: [{ id: 'shell', groupId: 'g', area: 6, uValue: 1, inclination: 0 }],
  windows: [
    { id: 'glass', groupId: 'g', area: 1, uValue: 1, orientation: 'N' },
    { id: 'glass', groupId: 'other', area: 8, uValue: 1, orientation: 'W' },
    { id: 'glass', groupId: 'g', area: 2, uValue: 1, orientation: 'S' },
    { id: 'glass', groupId: 'g', area: 3, uValue: 1, orientation: 0 },
    { id: 'east', groupId: 'g', area: 4, uValue: 1, orientation: 'E' }
  ],
  vrBoxes: [
    { id: 'east-box', groupId: 'g', area: 1, uValue: 2, configuration: 'IN_WINDOW', windowId: 'east' },
    { id: 'shell', groupId: 'g', area: 1, uValue: 2, configuration: 'BEHIND_LINTEL' }
  ],
  linearThermalBridges: [{ id: 'shell', groupIds: ['g'], length: 4, psiValue: 0.5, bFactor: 1 }],
  pointThermalBridges: []
}
const components = groupId => buildGroupEnvelopeTransmission(envelope, groupId, new Set(['other', 'g']), 'building')

// Eqs. 295, 304, 339. HTH = 4 + 2 + 6 + 2 + 2 = 16 W/K and Hgmqs = 80 W/K
// give Hgem = 20 W/K. The mass path transfers 160 Wh in this one-hour balance.
function record(componentsFor, hgesWK, conductances) {
  const entries = []
  const ledger = new BbioLedger(entry => entries.push(entry))
  ledger.prepare(envelope, ['g'], componentsFor)
  const transmissionLossW = 160 + 10 * hgesWK
  ledger.record({
    hour: 0, groupId: 'g', heatingW: transmissionLossW, coolingW: 0, lightingW: 0, lightingAttribution: 'direct',
    solarAirW: 0, solarSurfaceW: 0, solarMassW: 0, envelopeBoundaryW: 0,
    envelopeRadiation: { opaqueSolar: 0, opaqueColdSky: 0, bridgeSolar: 0, bridgeColdSky: 0 },
    internalConvectiveW: 0, internalSurfaceProducedW: 0, internalBayLossW: 0, systemRadiativeBayLossW: 0,
    internalMassW: 0, ventilationLossW: 0, transmissionLossW, surfaceMeanC: 20, massMeanC: 18,
    exteriorC: 10, hgesWK, hgemWK: 20, glazingReemissionW: 0, storageW: 0,
    windowConductances: conductances && new Map(conductances.map((value, i) => [envelope.windows[i], value]))
  })
  ledger.publishHour()
  const recorder = budgetRecorder()
  entries.forEach(recorder.add)
  return { losses: entries.filter(e => e.kind === 'loss'), budget: recorder.finish() }
}

describe('envelope loss attribution', () => {
  it('keeps the original family and unfiltered bay index through annual aggregation', () => {
    const { losses, budget } = record(components, 12)
    expect(losses.filter(e => e.componentId === 'shell').map(e => [e.component, e.quantity])).toEqual([
      ['wall', 40], ['floor', 20], ['roof', 60], ['vr-box', 20], ['thermal-bridge', 20]
    ])
    const windows = rows => rows.filter(e => e.component === 'window')
    const origin = e => [e.componentId, e.bayIndex, e.orientation]
    const expected = [['glass', 0, 'N'], ['glass', 2, 'S'], ['glass', 3, 'S'], ['east', 4, 'E']]
    expect(windows(losses).map(origin)).toEqual(expected)
    expect(windows(losses).map(e => e.quantity)).toEqual([10, 20, 30, 40])
    for (const entry of losses.filter(e => e.component !== 'window')) expect(entry).not.toHaveProperty('bayIndex')
    expect(windows(budget.lines).map(origin)).toEqual(expected)
    expect(windows(budget.lines).map(e => e.monthlyKWh[0])).toEqual([0.01, 0.02, 0.03, 0.04])
    expect(budget.lines.filter(e => e.componentId === 'shell')).toHaveLength(5)
    expect(budget.annual.lossesKWh).toBeCloseTo(0.28, 12)
    expect(budget.annual.lossesKWh).toBeCloseTo(budget.annual.heatingKWh, 12)
  })

  it('gives each window the conductance of the hour when a protection changes it, and the box its own', () => {
    // 1 + 1.5 + 2.5 + 4 W/K with the shutters of the two south windows partly shut, and 2 W/K for the box: 11 W/K over 10 K.
    const { budget } = record(components, 11, [1, 8, 1.5, 2.5, 4])
    const direct = budget.lines.filter(e => e.kind === 'loss' && e.attribution !== 'pro-rata')
    expect(direct.map(e => [e.component, e.bayIndex, e.attribution])).toEqual([['vr-box', undefined, 'direct'], ['window', 0, 'direct'],
      ['window', 2, 'direct'], ['window', 3, 'direct'], ['window', 4, 'direct']])
    expect(direct.map(e => e.annualKWh)).toEqual([0.02, 0.01, 0.015, 0.025, 0.04])
    expect(budget.annual.lossesKWh).toBeCloseTo(0.27, 12)
  })

  it('uses the solarized projection for the signed bay and box terms while keeping the authored bay index', () => {
    const start = {
      origin: 'lesson', previousGroupOperativeC: { g: 19 }, previousReferenceC: 19,
      previousProtectionRatio: 0, previousRequestedOpeningRatio: 0
    }
    const buffer = {
      id: 'porch', linkedGroupIds: ['g'], interfaceIds: ['east'], floorAreaM2: 1, floorUValueWPerM2K: 0.2,
      stackHeightM: 2, baseAirflow: { kind: 'SOURCE_1_M3_PER_H_M2' }, nightEligibleOpeningFraction: 0,
      protection: { location: 'NONE', windLimitMetersPerSecond: 0 },
      startupByMode: { TH_B: start, TH_C: start, TH_D: start },
      planes: [{
        id: 'outer', areaM2: 10, uValueWPerM2K: 1, inclinationDegrees: 90, azimuthDegrees: 270,
        solarUnprotected: 0.5, solarProtected: 0.5, lightUnprotected: 0.62, lightProtected: 0.62,
        maximumOpeningRatio: 0,
        environment: {
          revealNearMask: { kind: 'none' },
          bareLight: { kind: 'declared-integrated', tliSp: 0.62, tlidSp: 0.08 },
          baySolar: { exposure: 'EXTERIOR_AIR', bSolar: 1, azimuthalMasks: [], nearMasks: [] }
        }
      }]
    }
    const runtime = new SolarizedBufferRuntime({
      id: 'building', envelope, zones: [{ groups: [{ id: 'g' }, { id: 'other' }] }], solarizedBuffers: [buffer]
    }, 'TH_B')
    const forcing = runtime.prepareHour({
      endHour: 1, legalHour: 8, exteriorTemperatureC: 10, localWindMetersPerSecond: 0,
      groups: [{
        groupId: 'g', previousEndHour: 0, previousAirTemperatureC: 19, previousOperativeTemperatureC: 19,
        occupied: true, residentialOrAccommodation: true, heatingAuthorized: true, coolingAuthorized: false
      }],
      planesByBuffer: new Map([['porch', [{
        planeId: 'outer', directWattsPerM2: 200, diffuseWattsPerM2: 0, reflectedWattsPerM2: 0, illuminanceLux: 10000
      }]]])
    })
    const b = forcing.results[0].thermalFactor
    expect(b).toBeLessThan(0)
    // Annexe IV §3.2.5.1 Formula 15 gives separate UwAw and UcAc terms on the same boundary.
    const { losses, budget } = record(id => runtime.groupComponents(id, forcing), 6 + 6 * b)
    const east = losses.find(e => e.componentId === 'east')
    const box = losses.find(e => e.componentId === 'east-box')
    expect(east).toMatchObject({ component: 'window', bayIndex: 4, orientation: 'E', attribution: 'direct' })
    expect(east.quantity).toBeCloseTo(40 * b, 12)
    expect(box).toMatchObject({ component: 'vr-box', attribution: 'direct' })
    expect(box.quantity).toBeCloseTo(20 * b, 12)
    expect(box).not.toHaveProperty('bayIndex')
    expect(budget.annual.lossesKWh).toBeCloseTo((220 + 60 * b) / 1000, 12)
  })
})
