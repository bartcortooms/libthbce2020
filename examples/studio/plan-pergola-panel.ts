// Beside the plan: the pergola that is chosen. What a drawing does not tell of it is assumed, in grey, and is changed here.
import type { Child } from './dom.ts'
import { h } from './live.ts'
import { L } from './i18n.ts'
import { addBeside, wallChoice } from './plan-beside.ts'
import { metres, Refused } from './plan-house.ts'
import { button, choice, field, head } from './plan-panel.ts'
import { pergolaFits, pergolaHeight, pergolaLimits, underPergola, usualPergola } from './plan-pergola.ts'
import { remove } from './plan-pull.ts'
import { attemptOwn, seen, tried, triedValue } from './plan-state.ts'
import type { Cover, Pergola, Plan } from './plan-house.ts'
import type { Own } from './own.ts'

const set = (n: number, patch: Partial<Pergola>, placed = false): Own =>
  tried((_, plan) => {
    const pergola = plan.pergolas![n]
    Object.assign(pergola, patch)
    if (placed) delete pergola.assumed
  }, true)
/** Against a wall, or against the one that looks most to the south. */
export const addPergola = (wall?: string) =>
  addBeside('pergola', [usualPergola.w, 5, 3, 6, 2, 7, 8, 1.5], usualPergola.d, wall)

const coverNames = (): Record<Cover, string> => ({
  slats: L('des lattes', 'slats'),
  full: L('un toit plein', 'a solid roof'),
  cloth: L('une toile, toute l’année', 'a cloth, all year'),
  leaves: L('des plantes, comptées en feuilles toute l’année', 'plants, counted in leaf all year'),
  none: L('des plantes, non comptées', 'plants, not counted')
})
/** What the calculation makes of this cover. */
function counted(plan: Plan, pergola: Pergola) {
  const cover = pergola.cover ?? usualPergola.cover
  if (!underPergola(plan, pergola).length)
    return L(
      'Aucune fenêtre n’est dessous : elle ne change rien aux résultats.',
      'No window is under it: it changes nothing in the results.'
    )
  if (cover === 'none')
    return L(
      'Elle ne change rien aux résultats, même en été : la méthode n’a pas de saisons pour une ombre si proche.',
      'It changes nothing in the results, not even in summer: the method has no seasons for a shade so near.'
    )
  if (cover === 'full')
    return L(
      'Le calcul la prend sans fin, au-delà de la fenêtre. Si elle est courte, il compte trop d’ombre.',
      'The calculation takes it as endless, on past the window. If it is short, it counts too much shade.'
    )
  const part = L(
    'Le calcul ne laisse jamais passer plus de 20 % du soleil, et ne tient compte ni de la largeur de la pergola ni de la distance entre elle et la fenêtre. Il compte souvent trop d’ombre.',
    'The calculation never lets more than 20 % of the sun through, and takes no account of the width of the pergola or of its distance from the window. It often counts too much shade.'
  )
  return cover === 'leaves'
    ? L('Les feuilles prennent ici aussi le soleil de l’hiver. ', 'The leaves take the winter sun here too. ') + part
    : part
}
/** `n` is its number in the plan. */
export function pergolaPanel(plan: Plan, n: number): Child {
  const pergola = plan.pergolas![n],
    guess = Boolean(pergola.assumed),
    height = pergolaHeight(pergola, seen().described.answers.ceiling),
    number = (name: 'at' | 'w' | 'd' | 'height') => (wanted: number, place: string) =>
      attemptOwn(
        () =>
          triedValue(name === 'height' ? height : pergola[name], wanted, value => {
            if (!pergolaFits({ ...pergola, [name]: value })) {
              const [least, most] = pergolaLimits[name as 'w']
              throw new Refused(
                L(`De ${metres(least)} à ${metres(most)} m.`, `From ${metres(least)} to ${metres(most)} m.`)
              )
            }
            return set(n, { [name]: value }, name !== 'height')
          }),
        place
      ),
    names = coverNames()
  return [
    head('Pergola', L('ou un auvent qui ne bouge pas', 'or a canopy that does not move')),
    wallChoice('pergola', plan, n),
    field('pergola-w', L('Le long du mur', 'Along the wall'), pergola.w, 'm', number('w'), { guess }),
    field('pergola-d', L('Profondeur', 'Depth'), pergola.d, 'm', number('d'), { guess }),
    field(
      'pergola-at',
      L('Du coin gauche, vu de dehors', 'From the left corner, seen from outside'),
      pergola.at,
      'm',
      number('at'),
      { guess }
    ),
    h('p.planNote', L('Ce que le plan ne dit pas :', 'What the plan does not say:')),
    field('pergola-height', L('Hauteur sous la pergola', 'Height under the pergola'), height, 'm', number('height'), {
      guess: pergola.height === undefined
    }),
    choice(
      'pergola-cover',
      L('Dessus', 'On top'),
      [
        ['', names[usualPergola.cover] + L(' (supposé)', ' (assumed)')],
        ...Object.entries(names).map(([key, words]) => [key, words] as const)
      ],
      pergola.cover ?? '',
      (value, place) =>
        attemptOwn(
          () =>
            tried((_, next) => {
              const own = next.pergolas![n]
              if (value) own.cover = value as Cover
              else delete own.cover
            }, true),
          place
        )
    ),
    h('p.planNote', counted(plan, pergola)),
    h(
      'div.planActs',
      guess
        ? button(L('C’est exact', 'This is right'), 'pergola-sure', () => attemptOwn(() => set(n, {}, true)))
        : null,
      button(L('Enlever', 'Remove'), 'pergola-gone', () => remove('pergola', String(n)), 'link')
    )
  ]
}
