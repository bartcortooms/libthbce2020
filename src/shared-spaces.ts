// A sunlit space, such as a glazed hall, that touches several zones of a building or groups of a zone (Annexe III §§5.3 and 5.4, AMB-371).
// Each study has the whole space and only its own surfaces around it. What the surfaces of the others conduct comes from their studies.
import { check, same } from './common-plant.js'
import { planOf, type Study } from './study.js'
import type { StudyDeclaration } from './house.js'
import type { SolarizedBufferCoupling } from './method/core/building/solarized-buffer.js'
import { couplingsOfOwnGroups } from './method/core/building/solarized-buffer-runtime.js'

/** @internal For each sunlit space that a study shares, what the surfaces of the other groups conduct to it. */
export type SpacesBeside = ReadonlyMap<string, readonly SolarizedBufferCoupling[]>

const spacesOf = ({ building }: StudyDeclaration) => building.solarizedBuffers ?? []
const groupsOf = ({ building }: StudyDeclaration) => building.zones.flatMap(({ groups }) => groups.map(({ id }) => id))

function conductanceOf(study: Study): SpacesBeside {
  const state = planOf(study)
  return state.kind === 'house' ? couplingsOfOwnGroups(state.plan.getBuilding()) : new Map()
}

/** @internal Checks the sunlit spaces that touch several of these studies, and gives each study what it needs of the others. Nothing for a study that shares none. */
export function spacesBeside(studies: readonly Study[], declared: readonly StudyDeclaration[], word: 'zones' | 'groups' | ((i: number) => string), houses?: readonly number[]): readonly (SpacesBeside | undefined)[] {
  const groups = declared.map(groupsOf), at = (i: number, id: string) => `${typeof word === 'string' ? `${word}[${i}]` : word(i)}.building.solarizedBuffers[${spacesOf(declared[i]!).findIndex(space => space.id === id)}]`
  const touching = new Map<string, number[]>()
  declared.forEach((study, i) => { for (const { id } of spacesOf(study)) touching.set(id, [...touching.get(id) ?? [], i]) })
  const shared = [...touching].filter(([id, members]) => members.length > 1 || spacesOf(declared[members[0]!]!).some(space => space.id === id && space.linkedGroupIds.length > 1))
  if (!shared.length) return declared.map(() => undefined)
  for (const [id, members] of shared) {
    const placed = members.map(i => ({ i, space: spacesOf(declared[i]!).find(space => space.id === id)! })), [first, ...others] = placed as [typeof placed[number], ...typeof placed]
    check(!houses || members.every(i => houses[i] === houses[first.i]), 'houses', 'Mean houses that share a sunlit space stand for the same number of houses each.')
    const touched = members.flatMap(i => groups[i]!)
    check(same([...first.space.linkedGroupIds].sort(), [...touched].sort()), `${at(first.i, id)}.linkedGroupIds`, 'A sunlit space names every group that it touches, and stands in the study of each of them.')
    for (const { i, space } of others) check(same({ ...space, interfaceIds: [] }, { ...first.space, interfaceIds: [] }), at(i, id), 'All studies describe a sunlit space that they share in the same words, each with only its own surfaces in interfaceIds.')
  }
  const conducted = studies.map(conductanceOf)
  return declared.map((_, i) => {
    const own = shared.filter(([, members]) => members.includes(i))
    return own.length ? new Map(own.map(([id, members]) => [id, members.filter(k => k !== i).flatMap(k => conducted[k]!.get(id) ?? [])])) : undefined
  })
}
