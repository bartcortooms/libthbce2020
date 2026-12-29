// The houses of the library's own examples and guides, as [name, study].
import { readFileSync } from 'node:fs'
import { T } from './compare.js'
const on = (house, compile = T.compile) => compile(house, T.teachingClimate(T.siteOf(house)))

/** The L-shaped house of docs/any-shape.md, with what the guide adds to it. */
function shapes() {
  const { geometry: _, envelope, limits: __, ...rest } = T.exampleHouse('air-water')
  const side = (id, more) => ({ id, beyond: 'OUTSIDE', ...more }), bridge = (psiValue, sf) => ({ psiValue, sfC: sf, sfE: sf, source: 'Teaching value' })
  const at = (...points) => points.map(([xM, yM]) => ({ xM, yM }))
  const shape = {
    outline: at([0, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7], [5.7, 9.7], [0, 9.7]), rotationClockwiseDegrees: 20, wallThicknessM: 0.35,
    sides: [side('garden', { obstacle: { distanceM: 12, heightM: 8, leaves: { fromHour: 2500, toHour: 7300 } } }), side('drive'), side('court-north'), side('court-east'), side('back'),
      { id: 'neighbour', beyond: 'HEATED_NEIGHBOUR' }],
    levels: [{ heightM: 2.5, habitableM2: 62, mainRooms: 2, openings: [{ id: 'living', sideId: 'garden', typeId: 'clear', startM: 2, sillM: 0.1, widthM: 4, heightM: 2.1 }] },
      { heightM: 2.5, habitableM2: 60, mainRooms: 2, openings: [{ id: 'bedroom', sideId: 'drive', typeId: 'clear', startM: 2, sillM: 0.9, widthM: 1.5, heightM: 1.3 }] }],
    intermediateFloorM: 0.3, roof: { kind: 'UNHEATED_ATTIC', pitchDegrees: 35 }, source: 'My own sketch'
  }
  const house = { ...rest, shape, envelope: { wall: envelope.wall, slab: envelope.slab, windowTypes: envelope.windowTypes, ceiling: { uValue: 0.11, source: 'Teaching value' },
    attic: { aiuInsulation: 'INSULATED', aueInsulation: 'NON_INSULATED', uvUe: 3, source: 'Teaching value' },
    junctions: { wallRoof: bridge(0.18, 0.005), wallFloor: bridge(0.12, 0.003), outsideCorner: bridge(0.08, 0.002), insideCorner: bridge(0.1, 0.004), intermediateFloor: bridge(0.2, 0.008) } } }
  const vaulted = structuredClone(house)
  vaulted.shape.roof.openSlopes = { outline: at([5.7, 0], [10.7, 0], [10.7, 5.7], [5.7, 5.7]), ridgeAlong: 'x' }
  Object.assign(vaulted.envelope, { roof: { construction: 'ORDINARY_DECLARED_ASSEMBLED', uValue: 0.16, colorClass: 'MOYEN', source: 'Teaching value' }, atticWall: { uValue: 0.2, source: 'Teaching value' } })
  Object.assign(vaulted.envelope.junctions, { ridge: bridge(0.05, 0.002), atticWallTop: bridge(0.06, 0.002), atticWallFoot: bridge(0.04, 0) })
  const garage = structuredClone(house)
  garage.shape.garage = { sideId: 'court-north', startM: 0, widthM: 5, depthM: 4, heightM: 2.6, outerM2: 9 * 2.6 + 5 * 4 }
  garage.envelope.garage = { aueInsulation: 'NON_INSULATED', uvUe: 3, source: 'Table 6 of Annexe IV §1.5.2, garage of a house' }
  return [['L-shape', house], ['L-shape, open to the roof', vaulted], ['L-shape, garage', garage]]
}

export function* examples() {
  for (const system of T.exampleSystems) yield ['house ' + system, () => on(T.exampleHouse(system))]
  yield ['shell', () => on(T.exampleShell(), T.compileShell)]
  for (const [name, house] of shapes()) yield [name, () => on(house, T.compileShape)]
  const combined = JSON.parse(readFileSync(new URL('../../../examples/combined-house.json', import.meta.url)))
  yield ['combined house', () => on(combined, T.compileShape)]
  const plain = structuredClone(combined)
  const { clear } = plain.envelope.windowTypes
  for (const [id, type] of Object.entries(plain.envelope.windowTypes)) if (type.pmType === 'store_venitien') plain.envelope.windowTypes[id] = clear
  yield ['combined house without its blind', () => on(plain, T.compileShape)]
}
