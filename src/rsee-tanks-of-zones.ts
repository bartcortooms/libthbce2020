// Water heaters that serve both zones of a building or several groups, for Th-C (AMB-347).
//
// In the text every tank of a generation gets the same part of what all taps on it draw (Annexe III Eqs. 1952 and 1960). Two studies that each
// have a part of the tanks say the same when each has as large a part of the tanks as of the draws.
import type { Reading } from './rsee-equipment.js'
import { Records } from './rsee-records.js'
import { generationsBehindTaps } from './rsee-tanks.js'
import type { XmlNode } from './rsee-xml.js'

/** Parts that differ by less than this change what a tank delivers by as much, and its loss by far less. */
const CLOSE = 0.1

/** The floor area behind the taps of a zone that hang on this generation. The draws grow with it (Eqs. 1687–1690). */
function areaOnTaps(records: Records, generation: XmlNode): number {
  const taps = records.list(records.group, 'Emetteur_ECS_Collection', 'Emetteur_ECS'), number = records.number(generation, 'Index')
  return generationsBehindTaps({ records }).reduce<number>((sum, behind, i) => sum + (behind === number ? records.number(taps[i], 'Rat_em_e') ?? Number.NaN : 0), 0) * (records.number(records.group, 'SHAB') ?? Number.NaN)
}

/** Whether each of the `machines` that both zones share is one of these water heaters among the rooms, and the zones or groups draw from each by their floor area. */
export function dividedByTaps({ records, sharing }: Pick<Reading, 'records' | 'sharing'>, water: readonly XmlNode[], machines: readonly XmlNode[]): boolean {
  if (!sharing || sharing.plant || !machines.length) return false
  const groups = records.list(sharing.building, 'Zone_Collection', 'Zone').flatMap(zone => records.list(zone, 'Groupe_Collection', 'Groupe').map(group => new Records(records.input, sharing.building, zone, group)))
  return machines.every(item => {
    const own = areaOnTaps(records, item), all = groups.reduce((sum, group) => sum + areaOnTaps(group, item), 0)
    return water.includes(item) && sharing.inside.includes(item) && Math.abs(own / all / sharing.part - 1) <= CLOSE
  })
}
