// Beside the plan: the upper floor, and the roof beside one that is smaller than the ground floor.
import type { Child } from './dom.ts'
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { steps } from './changes.ts'
import { areaOf, innerOf } from './plan-house.ts'
import { button, choice, field, head } from './plan-panel.ts'
import { answerHere, attemptOwn, desk, seen, tried, triedValue } from './plan-state.ts'
import { merge, overGarage } from './plan-upper.ts'
import type { LowerFacts } from './plan-upper.ts'
import type { LowerRoof, Plan } from './plan-house.ts'

const setLower = (patch: Partial<LowerRoof>, gone?: keyof LowerRoof) =>
  tried((_, plan) => {
    plan.lower = { ...plan.lower, ...patch }
    if (gone) delete plan.lower[gone]
  })
function lowerFields({ lower: said = {} }: Plan, { kind, rise }: LowerFacts, mainU: number): Child {
  const names = steps().roof,
    word = (u: number) => names.find(([value]) => Math.abs(value - u) < 1e-9)?.[1],
    attic = kind === 'attic'
  return [
    h(
      'p.planNote',
      L(
        'Le toit bas couvre ce que l’étage laisse libre. Ce que le plan ne dit pas de lui :',
        'The lower roof covers what the upper floor leaves free. What the plan does not say of it:'
      )
    ),
    choice(
      'lower-kind',
      L('Toit bas', 'Lower roof'),
      [
        ['', (attic ? L('en pente', 'sloped') : L('plat', 'flat')) + L(' (supposé)', ' (assumed)')],
        ['attic', L('en pente', 'sloped')],
        ['flat', L('plat', 'flat')]
      ],
      said.kind ?? '',
      (value, place) => attemptOwn(() => (value ? setLower({ kind: value as 'flat' }) : setLower({}, 'kind')), place)
    ),
    attic
      ? field(
          'lower-rise',
          L('Il monte contre l’étage de', 'It rises against the upper floor by'),
          rise,
          'm',
          (wanted, place) =>
            attemptOwn(() => triedValue(rise, Math.max(0.1, wanted), value => setLower({ rise: value })), place),
          { guess: said.rise === undefined }
        )
      : null,
    choice(
      'lower-u',
      L('Son isolation', 'Its insulation'),
      [
        ['', L('comme en haut (supposé)', 'as above (assumed)')],
        ...names.map(([value, name]) => [String(value), `${name}, U ${n(value, 2)}`] as const),
        ...(said.u && !word(said.u) ? [[String(said.u), 'U ' + n(said.u, 3)] as const] : [])
      ],
      said.u ? String(said.u) : '',
      (value, place) => attemptOwn(() => (value ? setLower({ u: Number(value) }) : setLower({}, 'u')), place)
    ),
    said.u ? null : h('p.planNote', `U ${n(mainU, 3)} W/(m²·K)`)
  ]
}
/** Without a wall chosen: which upper floor the house has. */
export function upperPanel(mainU: number): Child {
  const { described, plan } = seen(),
    { storeys } = described.answers,
    set = (value: 'one' | 'two' | 'slopes') => () => {
      desk.chosen = undefined
      if (value === 'one') desk.upstairs = false
      answerHere({ storeys: value })
    }
  if (storeys === 'one')
    return [
      head(L('Pas d’étage', 'No upper floor'), undefined, false),
      h(
        'div.planChoices',
        button(
          plan.upper
            ? L('L’étage dessiné, plus petit', 'The upper floor as drawn, smaller')
            : L('Un étage sur toute la maison', 'A full upper floor'),
          'upper-two',
          set('two')
        ),
        plan.pts.length > 4
          ? h(
              'p.planNote',
              L(
                'Des chambres sous les pentes : la page les calcule pour un rectangle seulement.',
                'Rooms under the slopes: the page calculates them for a rectangle only.'
              )
            )
          : button(L('Des chambres sous les pentes', 'Rooms under the slopes'), 'upper-slopes', set('slopes')),
        plan.upper
          ? null
          : h(
              'p.planNote',
              L(
                'Étage plus petit : commencez par un étage entier, puis tirez ses murs vers l’intérieur.',
                'A smaller upper floor: begin with a full one, then pull its walls inwards.'
              )
            )
      )
    ]
  const gone = h(
    'div.planActs',
    plan.upper && storeys === 'two'
      ? button(L('Sur toute la maison', 'Over the whole house'), 'upper-whole', () =>
          attemptOwn(() =>
            tried((_, next) => {
              merge(next, true)
              next.placed = next.placed.filter(level => level !== 'two')
            })
          )
        )
      : null,
    button(L('Enlever l’étage', 'Remove the upper floor'), 'upper-gone', set('one'), 'link')
  )
  if (storeys === 'slopes')
    return [
      head(
        L('Chambres sous les pentes', 'Rooms under the slopes'),
        L(
          'Touchez un pignon pour ses fenêtres, un autre mur pour celles du toit.',
          'Touch a gable for its windows, another wall for those in the roof.'
        ),
        false
      ),
      gone
    ]
  const { upper } = plan
  if (!upper)
    return [
      head(
        L('Étage sur toute la maison', 'Full upper floor'),
        L(
          plan.garage
            ? 'Tirez un de ses murs vers l’intérieur, ou au-dessus du garage.'
            : 'Tirez un de ses murs vers l’intérieur, ou tapez sa longueur, pour un étage plus petit.',
          plan.garage
            ? 'Pull one of its walls inwards, or over the garage.'
            : 'Pull one of its walls inwards, or type its length, for a smaller upper floor.'
        ),
        false
      ),
      gone
    ]
  const over = overGarage(plan)
  return [
    head(
      over
        ? L('Étage au-dessus du garage', 'Upper floor over the garage')
        : L('Étage plus petit', 'Smaller upper floor'),
      L(
        `${n(areaOf(innerOf(upper)), 0)} m² entre les murs, sur ${n(areaOf(innerOf(plan)), 0)} m² en bas. Trait fin : le rez-de-chaussée.`,
        `${n(areaOf(innerOf(upper)), 0)} m² between the walls, on ${n(areaOf(innerOf(plan)), 0)} m² below. Thin line: the ground floor.`
      ),
      false
    ),
    over
      ? h(
          'p.planNote',
          L(
            `${n(over, 0)} m² au-dessus du garage non chauffé. Leur plancher est supposé isolé comme celui du bas.`,
            `${n(over, 0)} m² over the unheated garage. Their floor is assumed as well insulated as the one below.`
          )
        )
      : null,
    described.lower ? lowerFields(plan, described.lower, mainU) : null,
    gone
  ]
}
