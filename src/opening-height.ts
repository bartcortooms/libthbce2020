// AMB-238. The opening height of a house whose windows have a place: Annexe III §5.13.3.2.3, p. 266, and Table 41, p. 257.
import type { BioclimaticDeclaration } from './house.js'
import type { Drawing } from './drawing.js'
import type { Zone } from './method/core/building/types.js'
import type { ShellDrawing } from './shell.js'
import { openingHeightConflict, openingHeightOfHouse, openingSpanOf, type OpeningEdges } from './method/core/ventilation/opening-span.js'
import { claim } from './shape-space.js'

type Declared = BioclimaticDeclaration['building']['zones'][number]['groups'][number]['openingStackHeight']

/** Keeps the height as declared. Where the windows say something else, the group gets their span and the report warns. */
export function compareOpeningHeight({ zones }: { readonly zones: readonly Pick<Zone, 'usage' | 'groups'>[] }, openings: readonly OpeningEdges[]): void {
  const zone = zones[0]!, group = zone.groups[0]!, windowSpan = openingSpanOf(openings)
  if (windowSpan !== undefined && openingHeightConflict(zone.usage, { ...group, windowSpan })) group.windowSpan = windowSpan
}

/** A window of the shape: its middle above the inside of the ground floor, its height, and its angle from the horizontal in a slope. */
interface PlacedWindow { centreM: number, opening: { heightM: number }, pitchDegrees?: number }

/**
 * The height that a described house declares, or that of its windows if it declares none. They are the windows that open to the
 * outside: not those that stay shut, nor those behind a sunspace (§5.13.1, p. 255).
 */
export function placeOpeningHeight(target: Pick<BioclimaticDeclaration, 'building' | 'assumptions'>, declared: Declared, placed: readonly PlacedWindow[], source: string): void {
  const { zones, envelope, solarizedBuffers } = target.building, group = zones[0]!.groups[0]!
  const openings = placed.flatMap(({ centreM, opening: { heightM }, pitchDegrees = 90 }, i) => {
    const { id, aouvMaxFraction } = envelope.windows[i]!, half = heightM / 2 * Math.sin(pitchDegrees * Math.PI / 180)
    return !aouvMaxFraction || solarizedBuffers?.some(({ interfaceIds }) => interfaceIds.includes(id)) ? [] : [{ bottomM: centreM - half, topM: centreM + half }]
  })
  if (declared !== undefined) return compareOpeningHeight(target.building as unknown as { zones: Zone[] }, openings)
  group.openingStackHeight = openingHeightOfHouse(openingSpanOf(openings))
  target.assumptions.push(claim('building.zones[0].groups[0].openingStackHeight', group.id, source))
}

/** The windows of a drawing that open, above the inside of its ground floor. */
export function drawnOpenings({ house, envelope }: Drawing | ShellDrawing): OpeningEdges[] {
  const levels = 'levels' in house ? house.levels : [{ elevationM: 0, drawing: house }]
  const types: Readonly<Record<string, { readonly aouvMaxFraction?: number } | undefined>> = envelope.windowTypes
  return levels.flatMap(({ elevationM, drawing }) => drawing.bays.filter(({ typeId }) => types[typeId]?.aouvMaxFraction)
    .map(({ sillM, heightM }) => ({ bottomM: elevationM + sillM, topM: elevationM + sillM + heightM })))
}
