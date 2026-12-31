// Heated floors in the ground slab and upstairs, on one circuit (AMB-630 and AMB-631).
import { beforeAll, describe, expect, it } from 'vitest'
import {
  compile, compileDeclaration, compileShape, declaration, declareShape, exampleAttic, exampleFloorCooling, exampleGroundCooling, exampleHouse, simulate, siteOf, teachingClimate
} from 'libthbce2020'
import { resolveDhSingleUnderfloorEmitter } from '../dist/method/core/thermal-model/dh-heating-emission.js'
import { loadFast } from '../fast/index.js'

const source = 'test', third = 1 / 3
const none = { boundary: 'HEATED_ADJACENT' }, lost = (internalResistanceM2KPerW, u) => ({ boundary: 'EXTERIOR_OR_UNHEATED', internalResistanceM2KPerW, ...(u === undefined ? {} : { equivalentFloorUValueWPerM2K: u }) })
const floor = (servedAreaRatio, backLoss = none) => ({ servedAreaRatio, backLoss })
const climateOf = house => teachingClimate(siteOf(house))
const emitter = patch => ({ kind: 'SINGLE_HYDRONIC_UNDERFLOOR', integratedFloorId: 'slab', floorInertia: 'BUILDING_INTEGRATED_STRONG', ceilingBand: 'BELOW_4', temporalControl: { status: 'CERTIFIED', variationK: 0.5 },
  servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: lost(0.25, 0.8), ...patch })
const request = patch => 1 / (1 - resolveDhSingleUnderfloorEmitter(emitter(patch)).backLossFraction)

describe('the heat that heated floors with different backs ask together', () => {
  it('is the sum of what each asks for its own area (Eqs. 795 and 810)', () => {
    // A slab that loses 20 %, and as much floor over heated rooms: 0.5 / 0.8 + 0.5 = 1.125. The mean loss of 10 % would give 1.111.
    expect(request({ otherFloors: [floor(0.5)] })).toBeCloseTo(1.125, 12)
    // 40 % in the slab, 35 % over rooms and 25 % over a garage that takes 0.2 × 0.5 = 10 %: 0.5 + 0.35 + 0.27778.
    expect(request({ otherFloors: [floor(0.35), floor(0.25, lost(0.2, 0.5))] })).toBeCloseTo(0.5 + 0.35 + 0.25 / 0.9, 12)
    // As one floor when all have the same back, and exactly the former value without a floor upstairs.
    expect(request({ otherFloors: [floor(0.5, lost(0.25, 0.8))] })).toBeCloseTo(1.25, 12)
    expect(resolveDhSingleUnderfloorEmitter(emitter()).backLossFraction).toBe(0.25 * 0.8)
  })

  it('refuses parts that leave nothing to the slab', () => {
    for (const otherFloors of [[], [floor(1)], [floor(0)], [floor(0.5), floor(0.5)]]) expect(() => request({ otherFloors })).toThrow()
  })
})

const upstairs = (floorEmitter, otherFloors) => { const kept = { ...floorEmitter, otherFloors }; delete kept.storeyPlacement; return kept }
/** The two-storey example with a heated floor. */
function attic (floors) {
  const { installation, initial, scenario } = exampleFloorCooling(), house = exampleAttic()
  delete installation.cooling
  delete house.envelope.slab.physicalElection
  scenario.actualEquipment.cooling = 'NONE'
  return { ...house, scenario, initial, installation: { ...installation, floorEmitter: { ...installation.floorEmitter, ...floors } } }
}
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([xM, yM]) => ({ xM, yM }))
const four = level => ['south', 'east', 'north', 'west'].map(side => ({ id: level + '-' + side, beyond: 'OUTSIDE' }))
const opening = (id, sideId) => ({ id, sideId, typeId: 'clear', startM: 1, sillM: 0.5, widthM: 1.4, heightM: 1 })
/** Rooms beside a garage, and as many over each of the two. The ground heats and cools all three floors. */
function overGarage (otherFloors) {
  const { envelope } = exampleHouse('air-water'), { installation, initial, scenario, ...house } = exampleGroundCooling()
  for (const key of ['geometry', 'envelope', 'limits']) delete house[key]
  delete envelope.slab.physicalElection
  const junction = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source })
  return { ...house, initial, scenario, installation: { ...installation, floorEmitter: upstairs(installation.floorEmitter, otherFloors) },
    shape: { outline: box(0, 0, 6.7, 8.7), sides: four('ground'), rotationClockwiseDegrees: 0, wallThicknessM: 0.35, intermediateFloorM: 0.3, source,
      levels: [{ heightM: 2.5, habitableM2: 45, mainRooms: 2, openings: [opening('a', 'ground-south')] },
        { heightM: 2.5, habitableM2: 90, mainRooms: 2, openings: [opening('b', 'upper-south'), opening('c', 'upper-east')], outline: box(0, 0, 12.7, 8.7), sides: four('upper') }],
      roof: { kind: 'FLAT' }, garage: { sideId: 'ground-east', startM: 0, widthM: 8.7, depthM: 6.5, heightM: 2.8, outerM2: 58 } },
    envelope: { ...Object.fromEntries(['wall', 'roof', 'slab', 'windowTypes'].map(key => [key, envelope[key]])), lowerRoof: envelope.roof,
      garage: { aueInsulation: 'NON_INSULATED', uvUe: 3, source }, garageCeiling: { uValue: 0.4, source },
      junctions: { wallRoof: junction(0.18, 0.005), wallFloor: junction(0.12, 0.003), outsideCorner: junction(0.08, 0.002), roofStep: junction(0.3, 0.006),
        lowerWallRoof: junction(0.16, 0.004), intermediateFloor: junction(0.2, 0.008), garageEdge: junction(0.15, 0.004), garageCeilingEdge: junction(0.25, 0.005) } } }
}

describe('a house with heated floors over a slab, over rooms and over a garage', () => {
  let house, study, report
  beforeAll(async () => {
    house = overGarage([floor(third), floor(third, lost(0.25))])
    study = compileShape(house, climateOf(house))
    report = await simulate(study, { hours: 'all', ledger: true })
  }, 120000)

  it('asks in every hour for the heat that each floor loses behind it', () => {
    const slabUe = declaration(study).building.envelope.floors[0].uValue
    expect(slabUe).toBeGreaterThan(0.1)
    // The floor over the garage has the U of envelope.garageCeiling.
    const asked = third / (1 - 0.25 * slabUe) + third + third / (1 - 0.25 * 0.4)
    let worst = 0
    for (const { heatingNeed: { usefulRoomWh, floorBackLossWh, emitterRequestWh } } of report.hours.energy)
      worst = Math.max(worst, Math.abs(emitterRequestWh - asked * usefulRoomWh), Math.abs(emitterRequestWh - usefulRoomWh - floorBackLossWh))
    expect(report.finalEnergy.detail.annual.heatingNeed.floorBackLossWh).toBeGreaterThan(1000)
    expect(worst).toBeLessThan(1e-6)
  })

  it('says in the report how the heat is shared', () => {
    expect(report.assumptions.filter(({ source }) => source === 'AMB-630')).toHaveLength(1)
  })

  it('closes the heat balance of the rooms in every hour, cooled by the ground', () => {
    const residuals = report.hours.comfortLedger.filter(({ component }) => component === 'balance-residual').map(({ quantity }) => Math.abs(quantity))
    expect(residuals.length).toBeGreaterThan(0)
    expect(Math.max(...residuals)).toBeLessThan(1e-6)
    expect(report.hours.comfort.some(({ groundCooling }) => groundCooling.removedWh > 0)).toBe(true)
  })

  it('gives the same in the fast calculation, and once saved and read again', async () => {
    const fast = await loadFast()
    expect(fast.dh(study).dh).toBeCloseTo(report.dh.value, 1)
    expect(fast.cep(study).cep).toBeCloseTo(report.cep.value, 2)
    const again = await simulate(compileDeclaration(declaration(study), climateOf(house)), { indicators: ['cep'] })
    expect(again.cep.value).toBe(report.cep.value)
  }, 120000)
})

describe('what a declaration can say', () => {
  const refusal = make => { try { make() } catch (error) { return error.issues?.map(({ path, message }) => path + ' ' + message).join('\n') ?? String(error) } return 'nothing refused' }
  const compact = floors => { const house = attic(floors); return refusal(() => compile(house, climateOf(house))) }
  const shaped = (floors, edit = () => {}) => { const house = overGarage(floors); edit(house); return refusal(() => declareShape(house, climateOf(house))) }

  it('takes one of the two forms on two storeys', () => {
    expect(compact({ storeyPlacement: 'GROUND_SLAB_ONLY' })).toBe('nothing refused')
    expect(compact({ otherFloors: [floor(0.5)] })).toBe('nothing refused')
    expect(compact({})).toContain('floorEmitter.storeyPlacement')
    expect(compact({ storeyPlacement: 'GROUND_SLAB_ONLY', otherFloors: [floor(0.5)] })).toContain('Leave storeyPlacement out')
    expect(compact({ otherFloors: [floor(0.6), floor(0.5)] })).toContain('less than the whole area')
    const low = exampleFloorCooling()
    low.installation.floorEmitter.otherFloors = [floor(0.5)]
    expect(refusal(() => compile(low, climateOf(low)))).toContain('Only a house with two storeys')
  })

  it('lets only a shape with rooms over the garage have a floor that loses heat upstairs', () => {
    expect(compact({ otherFloors: [floor(0.5, { boundary: 'EXTERIOR_OR_UNHEATED' })] })).toContain('over a garage needs a house with a shape')
    expect(compact({ otherFloors: [floor(0.5, lost(0.25))] })).toContain('internalResistanceM2KPerW')
    const beside = ({ shape, envelope }) => { for (const key of ['outline', 'sides']) delete shape.levels[1][key]
      shape.levels[1].habitableM2 = 45
      shape.levels[1].openings = []
      for (const part of ['lowerRoof', 'garageCeiling']) delete envelope[part]
      for (const edge of ['roofStep', 'lowerWallRoof', 'garageCeilingEdge']) delete envelope.junctions[edge] }
    expect(shaped([floor(0.5, lost(0.25))], beside)).toContain('no heated room of this shape lies over a garage')
    expect(shaped([floor(0.5, lost(3))])).toContain('internalResistanceM2KPerW')
    // The U is that of envelope.garageCeiling, so a second one has no place.
    expect(shaped([floor(0.5, lost(0.25, 0.4))])).toContain('otherFloors')
  })
})
