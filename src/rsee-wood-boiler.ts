// The wood boilers of a study file that heat a whole building and a tank for its hot water (Annexe III §8.19, type 400, AMB-281).
import { boilerValues } from './rsee-boiler.js'
import type { Records } from './rsee-records.js'
import type { XmlNode } from './rsee-xml.js'
import type { WoodLoading } from './method/core/generation/wood-boiler.js'

/** Higher over lower heating value of wood (Annexe III Tableau 116). */
const higherOverLower = 1.08
/** Alim_Chaudiere_Bois, from 0 (p. 696). */
const loadings: readonly WoodLoading[] = ['MANUAL_NATURAL_DRAUGHT', 'MANUAL_FAN', 'AUTOMATIC_NATURAL_DRAUGHT', 'AUTOMATIC_FAN']

/** TypeCombustibleBois: in the results of two studies a 1 counts as pellets. No file shows what the other codes mean, so they stay unknown. */
export const fuelOf = (records: Records, record: XmlNode): { readonly fuel?: 'PELLETS' } => records.number(record, 'TypeCombustibleBois') === 1 ? { fuel: 'PELLETS' } : {}

/** Whether the boilers of this record burn wood. Boilers of every fuel share the record. The class of EN 303-5 is for wood only. */
export const isWoodBoiler = (records: Records, record: XmlNode) => records.number(record, 'Generateur') === 6 && [1, 2, 3, 4, 5].includes(records.number(record, 'Class_Chaud_Bois') ?? 0)
/** Whether the record holds one or more equal wood boilers for heating and hot water. */
export function burnsWood(records: Records, record: XmlNode) {
  const count = records.number(record, 'Rdim') ?? 0
  return isWoodBoiler(records, record) && records.number(record, 'Id_Fou_Gen_1') === 4 && Number.isInteger(count) && count >= 1 && records.off(record, 'Is_Cogeneration')
}

/** What the file says of the machine, or undefined when a value is missing. A default efficiency depends on the kind of wood, so it is refused when that is not known. */
export function woodBoilerValues(records: Records, generation: XmlNode, record: XmlNode, forRoomsAlone = false) {
  const values = boilerValues(records, { generation, record, forRoomsAlone }, higherOverLower), loading = loadings[records.number(record, 'Alim_Chaudiere_Bois') ?? -1]
  const byDefault = values && [values.generator.nominalEfficiency, values.generator.intermediateEfficiency].some(item => item?.status === 'SOURCE_DEFAULT')
  if (!values || !loading || (byDefault && !fuelOf(records, record).fuel)) return undefined
  return { ...values, generator: { ...values.generator, loading } }
}
