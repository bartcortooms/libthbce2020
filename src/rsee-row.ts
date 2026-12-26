// A row of identical houses which a study file describes as one zone and one group, for Th-D and Th-C.
//
// Th-D and Th-C of this library calculate one home with its own equipment. When every home of the row has the
// same equipment, the row is calculated as its mean home: every area, volume, length, flow and power of the
// building divided by the number of homes. The balances of heat, air and water are proportional to these
// quantities, and temperatures, wind, sun and controls do not depend on them. So the mean home has the DH and
// the consumption per m² of the row (AMB-171). Bbio needs no such step: it takes the number of homes itself.
import type { XmlNode } from './rsee-xml.js'
import type { BioclimaticDeclaration } from './house.js'

type Building = BioclimaticDeclaration['building']

/** The building divided by its number of homes. */
export function meanHome(building: Building): Building {
  const mean = structuredClone(building), zone = mean.zones[0]!, count = zone.dwellingInfo!.numberOfDwellings, { envelope } = mean
  if (count === 1) return mean
  zone.dwellingInfo!.numberOfDwellings = 1
  mean.regulatoryReferenceSurface!.value /= count
  for (const group of zone.groups) {
    group.area /= count
    ;(group as { volume: number }).volume /= count
    for (const system of group.residentialBbioVentilationSystems ?? []) (system as { hygieneFlow: number }).hygieneFlow /= count
  }
  for (const surface of [...envelope.walls, ...envelope.roofs, ...envelope.floors, ...envelope.windows]) surface.area /= count
  for (const bridge of envelope.linearThermalBridges) bridge.length /= count
  return mean
}

/** What a home has of its own although the equipment is the same: the numbers of its records and its part of the floor. */
const own = new Set(['Index', 'Name', 'Description', 'Rat_s_ch', 'Rat_em_e'])

const written = (node: XmlNode): string => node.children.length
  ? '<' + node.name + '>' + node.children.filter(item => !own.has(item.name)).map(written).join('')
  : '<' + node.name + '>' + node.text.trim()

/** Whether the records say the same of every home. */
export const alike = (records: readonly XmlNode[]) => records.every(record => written(record) === written(records[0]!))

/** Whether the parts of the floor make up the whole. The files round them at the sixth or seventh digit. */
export const wholeFloor = (shares: readonly (number | undefined)[]) =>
  shares.every(share => share !== undefined && share > 0) && Math.abs(shares.reduce<number>((sum, share) => sum + share!, 0) - 1) <= 1e-4
