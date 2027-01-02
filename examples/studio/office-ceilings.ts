// The ceilings of offices that the page declared. A study has those of its file instead.
import { bbioCeilingOf, cepCeilingsOf } from '../../dist/index.js'
import { describedOffices } from './house-kind.ts'
import { permit } from './office-values.ts'
import type { BioclimaticDeclaration, UseCeilingFacts } from '../../dist/index.js'
import type { Declared, Judged, Zone } from './types.ts'

/** The ceilings of Bbio, Cep and Cep,nr, which the library gives for the facts of a building and not with its year. */
export function ceilingsOfDescribed(house: Declared): Partial<Record<Judged, number>> | undefined {
  const { id, building: made } = house as BioclimaticDeclaration
  if (id !== describedOffices) return
  const { climateZone, altitude } = made.location as unknown as { climateZone: Zone; altitude: number },
    facts = {
      ...{ permitDepositDate: permit.date, climateZone, altitude, usage: 3, category: permit.category },
      referenceArea: made.zones[0].groups[0].area
    } as unknown as UseCeilingFacts,
    { cep, cepNr } = cepCeilingsOf(facts)
  return { bbio: bbioCeilingOf(facts).maximum, cep: cep.maximum, cepNr: cepNr.maximum }
}
