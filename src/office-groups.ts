// The summer comfort of offices in several groups that share the air of one zone (AMB-481).
import type { GroupsOptions, GroupsReport } from './groups.js'
import type { BioclimaticDeclaration } from './house.js'
import { check, same } from './common-plant.js'
import { version } from './simulate.js'
import { bioclimaticDeclaration, planOf, type Study } from './study.js'
import { yearsTogether } from './years-together.js'
import { runGroupsOfZone } from './method/simulation/shared-zone-dh.js'

const isOffice = (study: Study) => { const plan = planOf(study); return plan.kind === 'bioclimatic' && plan.office !== undefined }
/** Whether one of these studies is of offices with their equipment. */
export const haveOffices = (studies: readonly Study[]) => Array.isArray(studies) && studies.some(isOffice)

const zoneOf = ({ building }: BioclimaticDeclaration) => building.zones[0]!, groupOf = (study: BioclimaticDeclaration) => zoneOf(study).groups[0]!
/** What a zone has only once, with the place in a study where it stands. */
const once: readonly (readonly [path: string, of: (study: BioclimaticDeclaration) => unknown, message: string])[] = [
  ['building', ({ building }) => [building.id, building.location], 'The groups belong to one building, in one place.'],
  ['building.zones[0].id', study => zoneOf(study).id, 'The groups belong to one zone. Give its id in each study.'],
  ['building.zones[0].isCooled', study => zoneOf(study).isCooled, 'A zone is cooled or not as a whole (Annexe III Tableau 4).'],
  ['building.zones[0].infiltrationGeometry', study => zoneOf(study).infiltrationGeometry, 'A zone has one height (Annexe III p. 143).'],
  ['building.envelope.q4PaSurf', ({ building }) => [building.envelope.q4PaSurf, building.zones[0]!.effectiveQ4PaSurf], 'A zone has one air permeability (Annexe III Tableau 21).'],
  ['officeEquipment', ({ officeEquipment: own }) => [own?.floorAboveGround, own?.windExposure, own?.comfortProfile ?? 'published'], 'A zone has one floor height, one exposure to wind and one way of calculating.'],
  ['dhFiling', ({ dhFiling }) => dhFiling && [dhFiling.permitDepositDate, dhFiling.category], 'The groups have one permit and one category of external constraint.']
]

function declarationsOf(studies: readonly Study[]): readonly BioclimaticDeclaration[] {
  studies.forEach((study, i) => check(isOffice(study), `groups[${i}]`, 'All groups of a zone are offices with their officeEquipment, or all are homes.'))
  const declared = studies.map(bioclimaticDeclaration), [first] = declared as [BioclimaticDeclaration]
  declared.forEach((study, i) => {
    check(studies.length === 1 || zoneOf(study).infiltrationGeometry, `groups[${i}].building.zones[0].infiltrationGeometry`, 'Give the height of the zone. That of one group does not say it.')
    for (const [path, of, message] of once) check(same(of(study), of(first)), `groups[${i}].${path}`, message)
    check(studies[i]!.climate === studies[0]!.climate, `groups[${i}].climate`, 'The groups have one climate.')
  })
  const ids = declared.map(study => groupOf(study).id)
  check(new Set(ids).size === ids.length, 'groups', 'Give each group its own id.')
  return declared
}

/** @internal The years of all groups of a zone of offices, hour by hour. Each has its own DH, and the air of the others where the balance of the zone brings it. */
export async function simulateOfficeGroups(studies: readonly Study[], { hall, houses, onProgress, indicators = ['dh'], ...options }: GroupsOptions): Promise<GroupsReport> {
  check(same(indicators, ['dh']), 'indicators', 'Offices in several groups have a DH only. Their consumption is not calculated yet.')
  check(hall === undefined, 'hall', 'A group of offices as the hall is not calculated. Leave this out, and a hall without walls or volume mixes the air.')
  check(houses === undefined, 'houses', 'Offices have no houses.')
  const declared = declarationsOf(studies)
  const groups = await yearsTogether(studies, { ...options, indicators }, { word: 'group', ids: declared.map(study => groupOf(study).id), homes: declared.map(() => 1), run: years => runGroupsOfZone(years),
    // All are in the same hour, so the first tells how far they are.
    groupOf: () => ({}), beside: () => ({}), progressOf: i => i === 0 ? onProgress : undefined })
  return { version, climate: groups[0]!.climate, areaM2: declared.reduce((sum, study) => sum + (groupOf(study).area as number), 0), homes: 0,
    // Of the ceilings, only that of DH belongs to a group (Annexe III p. 1379).
    groups: groups.map(({ limits: { dh }, ...report }) => ({ ...report, limits: dh === undefined ? {} : { dh } })) }
}
