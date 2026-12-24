// What the described house looks like: the shape that is calculated, with what the drawing says of the lower roof and the
// garage, and with what nobody said marked as such.
import { garageOf, levelsOf } from './own.ts'
import { openingsOf } from './plan-house.ts'
import { shapeMassing, type Massing } from './model.ts'
import type { Described } from './own.ts'

export function describedMassing({ own, answers, shape, plan, lower }: Described): Massing {
  const massing = shapeMassing(shape),
    { garage, lower: said } = plan ?? {},
    sure = new Set(
      plan ? openingsOf(plan).flatMap(({ opening }) => (opening.assumed ? [] : [opening.level + opening.id])) : []
    ),
    names = shape.levels.flatMap(({ openings }, k) => openings.map(({ id }) => levelsOf(answers)[k] + id)),
    pitched = answers.roof === 'attic' || answers.storeys === 'slopes'
  return {
    ...massing,
    ...(massing.lower && lower?.kind === 'attic' ? { lower: { rise: lower.rise } } : {}),
    ...(massing.garage && plan ? { garage: { ...massing.garage, slope: garageOf(answers, plan).slope } } : {}),
    // The short questions say beside each answer what is assumed: only a drawn house has it in its picture.
    ...(plan && {
      guess: {
        roof: (answers.storeys !== 'slopes' && !own.roof) || (pitched && own.pitch === undefined),
        lower: Boolean(lower) && (!said?.kind || (lower!.kind === 'attic' && said.rise === undefined)),
        garage: Boolean(garage) && Boolean(garage!.assumed || !garage!.height || !garage!.roof),
        windows: new Set(names.flatMap((name, i) => (sure.has(name) ? [] : [i])))
      }
    })
  }
}
