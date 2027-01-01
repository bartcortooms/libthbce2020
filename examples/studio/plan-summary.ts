// What the form says of a plan that says more than its questions: the lengths and the windows, in words and without
// fields that would write over them.
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { known, metres } from './plan-house.ts'
import { inSlopesOf, standing } from './own.ts'
import type { Answers, Described, SideName } from './own.ts'
import type { Garage, Plan } from './plan-house.ts'

/** The windows and the doors of the plan are placed: the areas by side are a result of them. */
export const placesWindows = ({ plan }: Described) => Boolean(plan?.placed.length)
/** The outside lengths, each marked when it is assumed. */
export function wallsLine({ plan, answers }: Described) {
  const { width, depth, corner } = answers,
    guess = plan && known(plan).filter(sure => !sure).length
  return h(
    'span',
    `${metres(width)} × ${metres(depth)} m`,
    plan && plan.pts.length > 6
      ? L(`, ${plan.pts.length} murs`, `, ${plan.pts.length} walls`)
      : corner === 'none'
        ? ''
        : L(', en L', ', an L'),
    guess
      ? h('span.guessed', L(`, ${guess} longueur${guess > 1 ? 's' : ''} supposée${guess > 1 ? 's' : ''}`, `, ${guess} assumed length${guess > 1 ? 's' : ''}`)) // prettier-ignore
      : null
  )
}
/** The windows of one side, as they stand on the plan. */
export function windowsLine(name: SideName, { shape, answers }: Described) {
  const count = shape.levels
      .flatMap(({ openings }) => openings)
      .filter(({ sideId }) => sideId.split('-')[0] === name).length,
    area = answers[`${name}Glass` as keyof Answers] as number
  const lying = inSlopesOf(shape).filter(({ sideId }) => sideId === name),
    above = lying.reduce((sum, { widthM, heightM }) => sum + widthM * heightM, 0),
    roof = lying.length
      ? L(`${lying.length} de toit, `, `${lying.length} in the roof, `) + n(above, 1) + '\u00a0m²'
      : ''
  if (roof && !count) return roof
  return count
    ? L(`${count} fenêtre${count > 1 ? 's' : ''}, `, `${count} window${count > 1 ? 's' : ''}, `) +
        n(area, 1) +
        ' m²' +
        (roof && L(' ; ', '; ') + roof)
    : L('aucune', 'none')
}
/** The garage of the plan, in words. */
export const garageLine = ({ w, d, assumed }: Pick<Garage, 'w' | 'd' | 'assumed'>) =>
  h(
    'span',
    { class: assumed ? 'guessed' : '' },
    `${metres(w)} × ${metres(d)} m` + (assumed ? L(', supposés', ', assumed') : L(', selon le plan', ', from the plan'))
  )
/** What goes with the plan, for somebody who thinks of leaving it. */
export const lostWords = ({
  walls,
  upper,
  garage,
  sunspace,
  pergolas = [],
  open,
  openings,
  placed,
  thick,
  panes
}: Plan) =>
  L(' : les fenêtres redeviennent une surface par côté', ': the windows become an area for each side again') +
  (upper ? L(', l’étage couvre toute la maison', ', the upper floor covers the whole house') : '') +
  (placed.includes('slopes') && openings.some(({ kind }) => kind === 'roof')
    ? L(', celles du toit disparaissent', ', those in the roof go')
    : '') +
  (panes ? L(', toutes ont le même vitrage', ', all have the same glazing') : '') +
  (garage ? L(', le garage disparaît', ', the garage goes') : '') +
  (sunspace ? L(', la véranda disparaît', ', the sunspace goes') : '') +
  (pergolas.length > 1
    ? L(', les pergolas disparaissent', ', the pergolas go')
    : pergolas.length
      ? L(', la pergola disparaît', ', the pergola goes')
      : '') +
  (open ? L(', toutes les pièces ont de nouveau un plafond', ', every room has a ceiling again') : '') +
  ([...walls, ...(upper?.walls ?? [])].some(({ u }) => u)
    ? L(', tous les murs ont la même isolation', ', all walls have the same insulation')
    : '') +
  (thick === undefined
    ? ''
    : L(', l’épaisseur des murs est de nouveau supposée', ', the thickness of the walls is assumed again')) +
  '.'
/** How many lengths, openings and other values of the plan nobody gave. */
export function guessesOf({ plan, answers, lower }: Described) {
  if (!plan) return 0
  const { upper, garage, sunspace, pergolas = [], open, lower: said = {} } = plan,
    floors = [plan, ...(upper && answers.storeys === 'two' ? [upper] : [])],
    missing = (...values: unknown[]) => values.filter(value => value === undefined).length
  return (
    floors.flatMap(floor => known(floor)).filter(sure => !sure).length +
    standing(plan, answers).filter(({ opening }) => opening.assumed).length +
    missing(plan.thick) +
    (garage ? Number(Boolean(garage.assumed)) + missing(garage.height, garage.roof, garage.insulated) : 0) +
    (sunspace ? Number(Boolean(sunspace.assumed)) + missing(sunspace.height, sunspace.blinds) : 0) +
    Number(Boolean(open?.assumed)) +
    pergolas.reduce((sum, item) => sum + Number(Boolean(item.assumed)) + missing(item.height, item.cover), 0) +
    (lower ? missing(said.kind, said.u, ...(lower.kind === 'attic' ? [said.rise] : [])) : 0)
  )
}
