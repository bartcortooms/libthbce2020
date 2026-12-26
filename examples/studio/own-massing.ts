// What the described house looks like: the shape that is calculated, with what the drawing says of the lower roof and the
// garage, and with what nobody said marked as such.
import { soilOn } from './plan-soil.ts'
import { garageOf, inSlopesOf, isJoined, levelsOf } from './own.ts'
import { indexOf, known, openingsOf } from './plan-house.ts'
import { usualPergola } from './plan-pergola.ts'
import { pergolasOf, shapeMassing, soilOf, type Door, type Massing } from './model.ts'
import type { Described } from './own.ts'
import type { Plan } from './plan-house.ts'

/** What nobody said of a drawn house: the parts whose place, size or kind the page assumes. */
function guessesIn({ own, answers, shape, plan, lower }: Described, stepped: boolean): Massing['guess'] {
  // The short questions say beside each answer what is assumed: only a drawn house has it in its picture.
  if (!plan) return
  const { garage, sunspace, lower: said } = plan,
    sure = new Set(
      openingsOf(plan).flatMap(({ opening }) =>
        opening.assumed ? [] : [(opening.kind === 'roof' ? 'roof-' : opening.level) + opening.id]
      )
    ),
    names = [
      ...shape.levels.flatMap(({ openings }, k) => openings.map(({ id }) => levelsOf(answers)[k] + id)),
      ...inSlopesOf(shape).map(({ id }) => id)
    ],
    pitched = answers.roof === 'attic' || answers.storeys === 'slopes',
    walls = [...known(plan), ...(stepped && plan.upper ? known(plan.upper) : [])]
  return {
    roof: (answers.storeys !== 'slopes' && !own.roof) || (pitched && own.pitch === undefined),
    lower: Boolean(lower) && (!said?.kind || (lower!.kind === 'attic' && said.rise === undefined)),
    garage:
      Boolean(garage) &&
      Boolean(garage!.assumed || !garage!.height || !garage!.roof || (garage!.roof === 'lean' && !garage!.high)),
    sunspace: Boolean(sunspace?.assumed),
    walls: new Set(walls.flatMap((given, i) => (given ? [] : [i]))),
    windows: new Set(names.flatMap((name, i) => (sure.has(name) ? [] : [i])))
  }
}
/** The entrance doors, on the walls of the ground floor. */
const doorsOf = (plan: Plan): Door[] =>
  plan.openings
    .filter(({ kind, level }) => kind === 'door' && level === 'ground')
    .map(({ wall, at, w, h, assumed }) => ({
      ...{ edge: indexOf(plan, wall), start: at, width: w, height: h },
      ...(assumed ? { guess: true } : {})
    }))
    .filter(({ edge }) => edge >= 0)
/** What the calculation does not ask of the garage. */
function garageLooks({ answers }: Described, plan: Plan) {
  const { roof, slope, height, high } = garageOf(answers, plan),
    { openings } = plan.garage!
  return { slope, ...(roof === 'lean' ? { height, high } : {}), ...(openings ? { openings } : {}) }
}
export function describedMassing(described: Described): Massing {
  const { answers, shape, plan, lower } = described,
    massing = shapeMassing(shape),
    guess = guessesIn(described, Boolean(massing.upper))
  return {
    ...massing,
    ...(massing.lower && lower?.kind === 'attic' ? { lower: { rise: lower.rise } } : {}),
    ...(massing.garage && plan?.garage ? { garage: { ...massing.garage, ...garageLooks(described, plan) } } : {}),
    // Up to the floor above, of which the calculation takes the part below the ceiling.
    ...(plan?.pergolas && shape.pergolas
      ? pergolasOf(
          shape,
          plan.pergolas.map(({ cover, assumed }) => ({
            cover: cover ?? usualPergola.cover,
            guess: Boolean(assumed || !cover)
          }))
        )
      : {}),
    ...(plan && shape.earth
      ? soilOf(
          shape,
          plan.walls.map(
            (_, i) => soilOn(plan, wall => isJoined(answers, plan, wall)).find(({ wall }) => wall === i)?.height ?? 0
          )
        )
      : {}),
    ...(plan ? { doors: doorsOf(plan) } : {}),
    ...(guess && { guess })
  }
}
