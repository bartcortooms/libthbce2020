import { teachingClimate } from './climate.js'
import { siteOf, type StudyDeclaration } from './house.js'
import { exampleHouse } from './houses.js'
import { compile, declaration } from './study.js'

const electric = () => exampleHouse('electric')
type Electric = ReturnType<typeof electric>

/** One attached house as a group of the zone: the declaration of the house, with a name of its own for the group. */
function group(id: string, change: (house: Electric) => void): StudyDeclaration {
  const house = electric()
  change(house)
  const study = declaration(compile(house, teachingClimate(siteOf(house)))) as StudyDeclaration
  const own = study.building.zones[0]!.groups[0]!.id
  // Each house has its own heaters and tank.
  return JSON.parse(JSON.stringify(study).replaceAll(`"${own}"`, `"${id}"`).replace(/"generationId":"/g, `$&${id}-`)) as StudyDeclaration
}

const extraction = ({ ventilation }: Electric, m3PerHour: number) => {
  if (ventilation.kind === 'FIXED_SINGLE_FLOW') Object.assign(ventilation.extract, { baseFlowM3PerHour: m3PerHour, peakFlowM3PerHour: m3PerHour })
}

/**
 * 🔧 Invented: two attached houses that share the air of one zone, each a thermal group. Every value is made up. The first has
 * heavy walls and extracts 180 m³/h. The second is light, gets half as much sun again through its windows and extracts 60 m³/h, so
 * a part of its warm air leaves through the first.
 */
export function exampleGroups(): readonly [StudyDeclaration, StudyDeclaration] {
  return [group('north', house => { extraction(house, 180) }), group('south', house => {
    extraction(house, 60)
    house.inertia.daily.inertiaClass = 1
    const { e } = house.envelope.windowTypes.clear!.assembledSolarFactors!
    e!.sw1 *= 1.5
  })]
}
