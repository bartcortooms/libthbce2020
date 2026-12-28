// What a study file says about the maxima of its building, and the maxima that follow (AMB-298, AMB-299). They belong to the whole building, so
// the zones of the file are read as they stand there. Nothing here changes a declaration or its notes: those are about the calculated results.
import type { ClimateLocation } from './climate.js'
import { houseCeilings, type HouseCeilingFacts, type HouseCeilings } from './ceilings.js'
import { flatCeilings, type FlatCeilingFacts, type FlatCeilings } from './flat-ceilings.js'
import { HouseInputError } from './input.js'
import { flatsNeedNoiseClass } from './method/core/regulatory/calculators/residential-collective-maxima-raw.js'
import type { ClimateZone } from './method/core/regulatory/types.js'
import { residentialEdition } from './method/core/regulatory/residential-edition.js'
import { child, childrenOf, sliceElement, textOf, type XmlNode } from './rsee-xml.js'

/** A fact that the file does not settle, under its name in `facts`, and why. */
export interface RseeMissingFact { readonly fact: string, readonly message: string }

interface Read<Facts, Maxima> {
  /** What the file settles. With the missing facts added, these are the facts of `houseCeilings` or `flatCeilings`. */
  readonly facts: Readonly<Partial<Facts>>
  readonly missing: readonly RseeMissingFact[]
  /** Only when nothing is missing. Ic énergie is not among them. */
  readonly maxima?: Pick<Maxima, Extract<keyof Maxima, 'edition' | 'bbio' | 'cep' | 'cepNr'>>
}
/** `HOUSE` is also a row of houses: its facts are then those of the mean house (AMB-299). */
export type RseeCeilings = ({ readonly usage: 'HOUSE' } & Read<HouseCeilingFacts, HouseCeilings>) | ({ readonly usage: 'FLATS' } & Read<FlatCeilingFacts, FlatCeilings>)

const numberOf = (node: XmlNode, name: string) => { const text = textOf(node, name); return text ? Number(text.replace(',', '.')) : NaN }
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

/** `type_travaux` of each building in the administrative part: 1 for new construction, 2 for a raised or extended building. */
export function worksOf(xml: string): readonly string[] {
  const part = sliceElement(xml, 'Datas_Comp') ?? ''
  return [...part.matchAll(/<type_travaux>\s*([^<\s]*)\s*<\/type_travaux>/g)].map(match => match[1]!)
}

interface Place { readonly building: XmlNode, readonly position: number, readonly works: readonly string[], readonly date: string | undefined
  readonly climateZone: ClimateLocation['zone'], readonly altitude: number, readonly flats: boolean }
type Facts = Partial<HouseCeilingFacts & FlatCeilingFacts>
type Miss = (fact: string, message: string) => void

/** A building has one class. That of its groups is the one in the file. Tables for homes have one row for BR2 and BR3 together. */
function noiseOf(groups: readonly XmlNode[], decides: boolean, miss: Miss): Facts {
  const classes = groups.map(group => numberOf(group, 'Exp_BR_Groupe'))
  const known = classes.every(value => [1, 2, 3].includes(value)), lowest = Math.min(...classes)
  if (known && (classes.every(value => value === lowest) || lowest > 1)) return { noiseZone: ('BR' + lowest) as 'BR1' | 'BR2' | 'BR3', noiseBasis: 'CHAPTER_V_ESTABLISHED' }
  if (decides) miss('noiseZone', known ? 'Some groups of the building have noise class BR1 and others BR2 or BR3. The maximum of Bbio needs the class of the building.'
    : 'The file does not give the noise class of every group (Groupe/Exp_BR_Groupe).')
  return {}
}

/** A zone has category 2 only if every room that is not a passage has it, else 1 (FAQ RE2020 014). */
function constraintOf(zones: readonly (readonly XmlNode[])[], miss: Miss): Facts {
  const strict = zones.map(group => group.every(item => numberOf(item, 'Categorie_CE') === 2)), groups = zones.flat()
  const categories = groups.map(group => numberOf(group, 'Categorie_CE')), cooled = groups.map(group => numberOf(group, 'Is_Climatise'))
  if (!cooled.every(value => value === 0 || value === 1)) miss('airConditioned', 'The file does not say for every group whether it is cooled (Groupe/Is_Climatise).')
  if (!categories.every(value => value === 1 || value === 2)) miss('constraint', 'The file does not give category 1 or 2 of external constraints for every group (Groupe/Categorie_CE).')
  else if (categories.some((value, i) => value === 2 && cooled[i] === 0)) miss('constraint', 'The file gives category 2 to a group without cooling. That category needs cooling.')
  else if (new Set(strict).size > 1) miss('constraint', 'One zone of the building has category 2 of external constraints and another has category 1. Give one category for the building.')
  else return { airConditioned: cooled.includes(1), constraint: { basis: 'CHAPTER_V_ESTABLISHED', category: strict[0] ? 2 : 1 } }
  return {}
}

/** The mean of the zones by habitable area, from July 2026. Zero in the file stands for no value. */
function heightOf(zones: readonly { readonly node: XmlNode, readonly area: number }[], date: string | undefined, miss: Miss): Facts {
  if (residentialEdition(date) !== 'RIVATON_2026') return {}
  const heights = zones.map(({ node }) => numberOf(node, 'HSP_moy'))
  if (!heights.every(value => value > 0)) {
    miss('ceilingHeight', 'The file does not give the mean ceiling height of every zone (Zone/HSP_moy). The maxima need it for a permit from July 2026.')
    return {}
  }
  const meters = heights.every(value => value === heights[0]) ? heights[0]! : sum(zones.map(({ area }, i) => area * heights[i]!)) / sum(zones.map(({ area }) => area))
  return { ceilingHeight: { basis: 'SREF_WEIGHTED_HABITABLE_MEAN', meters, source: 'Zone/HSP_moy of the study file' } }
}

interface Zone { readonly node: XmlNode, readonly groups: readonly XmlNode[], readonly area: number, readonly homes: number }

/** Sref and the homes, for flats, with those of each zone of the file. For houses the mean house, whose maxima are those of the row. */
function sizeOf(zones: readonly Zone[], flats: boolean, height: number, miss: Miss): Facts {
  const area = sum(zones.map(zone => zone.area)), homes = sum(zones.map(zone => zone.homes)), groups = zones.flatMap(zone => zone.groups)
  if (!(area > 0) || !Number.isInteger(homes) || homes < 1) {
    miss('habitableArea', 'The file does not give the habitable area or the number of homes.')
    return {}
  }
  if (flats) return { habitableArea: area, dwellings: homes, ...(zones.length > 1 ? { zones: zones.map(zone => ({ habitableArea: zone.area, dwellings: zone.homes })) } : {}) }
  const attic = sum(groups.map(group => numberOf(group, 'S_combles')))
  if (!(attic >= 0)) miss('finishedAtticFloorAreaBelow1p8', 'The file does not give the finished attic floor below 1.8 m of every group (Groupe/S_combles).')
  if (homes > 1 && height > 2.5 && area > 150 && area / homes <= 150) {
    miss('habitableArea', 'The term for the ceiling height changes at a reference area of 150 m². A house of this row is smaller and the row is larger, and the text does not say which area counts.')
  }
  return { habitableArea: area / homes, ...(attic >= 0 ? { finishedAtticFloorAreaBelow1p8: attic / homes } : {}) }
}

function applicabilityOf({ works, position, date }: Place, buildings: number, miss: Miss): Facts {
  if (date === undefined || date === '') miss('permitDepositDate', 'The file has no date of the building permit (Simu/Date_depot_PC). It selects the edition of the maxima, and whether they need a ceiling height.')
  else if (residentialEdition(date) === undefined) miss('permitDepositDate', 'The date of the building permit is before 2022, when these maxima did not apply yet, or not a date.')
  const own = works.length === buildings ? [works[position]!] : works
  if (own.some(type => type !== '1')) miss('applicability', 'The file says that these works raise or extend a building, or does not name them. Whether the maxima of new homes apply in full depends on the project.')
  return { ...(residentialEdition(date) === undefined ? {} : { permitDepositDate: date }),
    ...(own.some(type => type !== '1') ? {} : { applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4' }) }
}

export function ceilingsOf(place: Place, buildings: number): RseeCeilings {
  const { building, date, climateZone, altitude, flats } = place, missing: RseeMissingFact[] = []
  const miss: Miss = (fact, message) => { missing.push({ fact, message }) }
  const zones: Zone[] = childrenOf(child(building, 'Zone_Collection'), 'Zone').map(node => {
    const groups = childrenOf(child(node, 'Groupe_Collection'), 'Groupe')
    return { node, groups, area: sum(groups.map(group => numberOf(group, 'SHAB'))), homes: numberOf(node, 'NB_logement') }
  })
  const groups = zones.flatMap(zone => zone.groups), height = heightOf(zones, date, miss)
  const facts: Facts = {
    ...applicabilityOf(place, buildings, miss), climateZone, altitude,
    ...sizeOf(zones, flats, height.ceilingHeight?.meters ?? 0, miss),
    ...noiseOf(groups, !flats || flatsNeedNoiseClass(climateZone as ClimateZone), miss), ...constraintOf(zones.map(zone => zone.groups), miss), ...height
  }
  const usage = flats ? 'FLATS' as const : 'HOUSE' as const
  if (missing.length) return { usage, facts, missing }
  try {
    const { edition, bbio, cep, cepNr } = flats ? flatCeilings(facts as FlatCeilingFacts) : houseCeilings(facts as HouseCeilingFacts)
    return { usage, facts, missing, maxima: { edition, bbio, cep, cepNr } } as RseeCeilings
  } catch (error) {
    // The facts of the file contradict one another, such as category 2 where it cannot exist.
    if (!(error instanceof HouseInputError)) throw error
    return { usage, facts, missing: error.issues.map(({ path, message }) => ({ fact: path.replace(/^ceilings\./, ''), message })) }
  }
}

/** The report of one zone or group: the maxima are those of the whole building. */
export function withoutCeilings<Report extends { readonly ceilings?: RseeCeilings }>(report: Report): Omit<Report, 'ceilings'> {
  const part: { ceilings?: RseeCeilings } & Omit<Report, 'ceilings'> = { ...report }
  delete part.ceilings
  return part
}
