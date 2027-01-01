// What the fast calculation knows of a building with one use in several parts: its Bbio and its Cep, and the DH of each part. The
// parts go together as in parts-year.ts, where the library calculates them. In the worker.
import { divisionOf, highest, partsInZones, prepareParts } from './parts.ts'
import { hasCepEquipment } from './parts-year.ts'
import type { FastCalculator } from '../../fast/index.js'
import type { Climate, Study } from '../../dist/index.js'
import type { InParts } from './parts.ts'
import type { AnyFigure } from './types.ts'

export interface QuickOfParts {
  /** Those of the building. Its DH is the highest of its parts. */
  values: Partial<Record<AnyFigure, number>>
  dhOf?: readonly number[]
}
/** The groups of one zone, or the zones, with what each calculation asks for. */
function together(fast: FastCalculator, house: InParts, parts: readonly Study[]) {
  if (house.building.zones.length === 1) {
    const options = { ...house.together }
    return {
      summers() {
        const year = fast.dhGroups(parts, options)
        return year.refused ? [] : year.groups.map(({ dh }) => dh)
      },
      energy: () => fast.cepGroups(parts, options)
    }
  }
  const zones =
    divisionOf(house) === 'zones'
      ? parts
      : partsInZones(house).map((own, z) => ({ groups: own.map(part => parts[part]), ...house.zones?.[z] }))
  return {
    summers() {
      const year = fast.dhZones(zones)
      return year.refused ? [] : year.zones.flatMap(({ groups }) => groups.map(({ dh }) => dh))
    },
    energy: () => fast.cepZones(zones)
  }
}
/** A figure that it refuses is left out. */
export function quickOfParts(
  fast: FastCalculator,
  house: InParts,
  climate: Climate,
  assume: (study: Study) => Study
): QuickOfParts {
  const { whole, parts } = prepareParts(house, climate),
    need = fast.bbio(assume(whole)),
    values: QuickOfParts['values'] = need.refused ? {} : { bbio: need.bbio },
    installed = parts.flatMap(part => (part ? [assume(part)] : []))
  // A part without equipment leaves the others to the library.
  if (installed.length < parts.length) return { values }
  const { summers, energy } = together(fast, house, installed),
    dhOf = summers(),
    top = highest(dhOf),
    year = hasCepEquipment(house) ? energy() : undefined
  if (top !== undefined) values.dh = dhOf[top]
  if (year && !year.refused) Object.assign(values, { cep: year.cep, cepNr: year.cepNr })
  return { values, ...(dhOf.length ? { dhOf } : {}) }
}
