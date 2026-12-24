// Beside the plan: what can be said of the part that is chosen, in fields. Everything that a pointer does can be typed.
import { h, type Child } from './dom.ts'
import { fixed, L } from './i18n.ts'
import { indexOf, inner, inside, lengthOf, known, metres, place, sideOf, trouble } from './plan-house.ts'
import { giveLength, typed } from './plan-lengths.ts'
import { cut, remove } from './plan-pull.ts'
import { bearingOf, facing, kindName, openingsHere, takesOpenings, wallName } from './plan-sheet.ts'
import { answerHere, changeOpenings, desk, goTo, levelNow, roomNow, seen } from './plan-state.ts'
import { beginWalk, walkPanel } from './plan-walk.ts'
import type { Opening, OpeningKind, Plan } from './plan-house.ts'
import type { Own } from './own.ts'

const field = (
  id: string,
  label: string,
  value: number,
  unit: string,
  give: (value: number) => unknown,
  { guess = false, digits = 2 } = {}
) =>
  h(
    'label.planField',
    h('span', label),
    h(
      'span.planIn',
      h('input', {
        id: 'plan-' + id,
        type: 'text',
        inputmode: 'decimal',
        autocomplete: 'off',
        class: guess ? 'guess' : '',
        value: fixed(value, digits),
        onfocus: (event: FocusEvent) => (event.target as HTMLInputElement).select(),
        onkeydown: (event: KeyboardEvent) => {
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
        },
        onchange: event => {
          const given = typed(event.target.value)
          return given === undefined
            ? goTo({ refused: L('Tapez un nombre, par exemple 1,20.', 'Type a number, for example 1.20.') })
            : give(given)
        }
      }),
      unit
    )
  )
export const button = (words: string, key: string, act: () => unknown, kind = 'second') =>
  h('button.' + kind, { type: 'button', 'data-key': 'plan-' + key, onclick: act }, words)
export const head = (title: Child, note?: Child, close = true) =>
  h(
    'div.planHead',
    h('h3', title),
    note ? h('p', note) : null,
    close
      ? h(
          'button.x',
          {
            type: 'button',
            'data-key': 'plan-close',
            'aria-label': L('Fermer', 'Close'),
            onclick: () => goTo({ chosen: undefined })
          },
          '✕'
        )
      : null
  )

// ---- A wall and what stands on it
function openingRow(plan: Plan, opening: Opening) {
  const { id, kind, at, w, h: high, sill, assumed, wall } = opening,
    on = desk.chosen?.kind === 'opening' && desk.chosen.id === id,
    wrong = trouble(plan, opening, roomNow()),
    set = (patch: Partial<Opening>) =>
      changeOpenings(next => {
        const own = next.openings.find(item => item.id === id)!
        Object.assign(own, patch)
        delete own.assumed
      }),
    size = (name: 'w' | 'h', most: number) => (value: number) =>
      value < 0.3 || value > most
        ? goTo({
            refused: L(`Une ouverture mesure ici de 0,30 à ${most} m.`, `An opening is 0.30 to ${most} m here.`)
          })
        : set({ [name]: value }),
    guess = Boolean(assumed)
  return h(
    'li',
    { class: on ? 'on' : '' },
    h(
      'button.planRow',
      {
        type: 'button',
        'data-key': 'plan-row-' + id,
        'aria-expanded': String(on),
        onclick: () => goTo({ chosen: on ? { kind: 'wall', id: wall } : { kind: 'opening', id } })
      },
      h('b', kindName(kind)),
      h('span', { class: guess ? 'guess' : '' }, `${metres(w)} × ${metres(high)} m`)
    ),
    wrong ? h('p.bad', wrong, L(' Elle n’est pas comptée.', ' It is not counted.')) : null,
    on
      ? h(
          'div',
          field('w-' + id, L('Largeur', 'Width'), w, 'm', size('w', 8), { guess }),
          field('h-' + id, L('Hauteur', 'Height'), high, 'm', size('h', 4), { guess }),
          kind === 'door'
            ? null
            : field('s-' + id, L('Bas, depuis le sol', 'Bottom, from the floor'), sill, 'm', v => set({ sill: v }), {
                guess
              }),
          field(
            'a-' + id,
            L('Du coin gauche, vu de dehors', 'From the left corner, seen from outside'),
            at,
            'm',
            value => set({ at: value }),
            { guess }
          ),
          h(
            'div.planActs',
            guess ? button(L('C’est exact', 'This is right'), 'sure-' + id, () => set({})) : null,
            button(L('Enlever', 'Remove'), 'gone-' + id, () => remove('opening', id), 'link')
          )
        )
      : null
  )
}
function add(wall: string, kind: OpeningKind) {
  const level = levelNow()!,
    count = seen().plan.openings.filter(opening => opening.level === level).length,
    done = changeOpenings(plan => place(plan, indexOf(plan, wall), level, kind, 'new', roomNow()))
  if (done) goTo({ chosen: { kind: 'opening', id: level[0] + count } })
}
function openingsOf(plan: Plan, i: number): Child {
  const { id, joined } = plan.walls[i],
    level = levelNow(),
    here = openingsHere(plan)
      .filter(({ wall }) => wall === id)
      .sort((a, b) => a.at - b.at)
  if (joined || !level) return null
  if (!takesOpenings(plan, i))
    return h(
      'p.planNote',
      L(
        'Sous la pente, ce mur n’a qu’un mètre de haut : pas de fenêtre.',
        'Under the slope this wall is only one metre high: no window.'
      )
    )
  return [
    here.length
      ? h(
          'ul.planList',
          here.map(opening => openingRow(plan, opening))
        )
      : null,
    h(
      'div.planActs',
      button(L('+ Fenêtre', '+ Window'), 'add-window', () => add(id, 'window')),
      level === 'slopes' ? null : button(L('+ Baie', '+ Sliding door'), 'add-bay', () => add(id, 'bay')),
      level === 'ground' ? button(L('+ Porte', '+ Door'), 'add-door', () => add(id, 'door')) : null
    )
  ]
}
function wallPanel(plan: Plan, i: number) {
  const { answers, own } = seen().described,
    { id, joined } = plan.walls[i]
  return [
    head(
      wallName(plan, i),
      own.front === undefined ? null : L('regarde ', 'faces ') + facing(bearingOf(plan, i, answers.front))
    ),
    field('length', L('Longueur, dehors', 'Length, outside'), lengthOf(plan, i), 'm', value => giveLength(id, value), {
      guess: !known(plan)[i]
    }),
    openingsOf(plan, i),
    inner(plan, i)
      ? null
      : h(
          'div.planActs.planMore',
          button(
            joined
              ? L('Pas de maison contre ce mur', 'No house against this wall')
              : L('Maison voisine contre ce mur', 'A neighbour’s house against this wall'),
            'joined',
            () => answerHere({ [sideOf(plan, i) + 'Beside']: joined ? 'open' : 'joined' } as Partial<Own>),
            'link'
          )
        )
  ]
}

// ---- The upper floor
function upperPanel() {
  const { storeys } = seen().described.answers,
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
        button(L('Un étage sur toute la maison', 'A full upper floor'), 'upper-two', set('two')),
        seen().plan.pts.length > 4
          ? h(
              'p.planNote',
              L(
                'Des chambres sous les pentes : la page les calcule pour un rectangle seulement.',
                'Rooms under the slopes: the page calculates them for a rectangle only.'
              )
            )
          : button(L('Des chambres sous les pentes', 'Rooms under the slopes'), 'upper-slopes', set('slopes'))
      )
    ]
  return [
    head(
      storeys === 'two'
        ? L('Étage sur toute la maison', 'Full upper floor')
        : L('Chambres sous les pentes', 'Rooms under the slopes'),
      storeys === 'two'
        ? L(
            'Ses murs sont ceux du bas. Touchez-en un pour ses fenêtres.',
            'Its walls are those below. Touch one for its windows.'
          )
        : L('Touchez un pignon pour ses fenêtres.', 'Touch a gable for its windows.'),
      false
    ),
    h('div.planActs', button(L('Enlever l’étage', 'Remove the upper floor'), 'upper-gone', set('one'), 'link'))
  ]
}

// ---- Nothing chosen
/** Where the bottom of the plan looks, which is the front of the house. */
function frontSelect() {
  const { own, answers } = seen().described,
    { front, storeys } = answers,
    given = own.front !== undefined,
    step = storeys === 'slopes' ? 90 : 45,
    list = Array.from({ length: 360 / step }, (_, i) => i * step)
  return h(
    'select',
    {
      id: 'plan-front',
      class: given ? '' : 'guess',
      onchange: event => answerHere({ front: Number(event.target.value) })
    },
    given ? null : h('option', { value: '', selected: true }, facing(front) + L(' ? (supposé)', '? (assumed)')),
    front % step ? h('option', { value: front, selected: true }, `${facing(front)}, ${front}°`) : null,
    list.map(value => h('option', { value, selected: given && value === front }, facing(value)))
  )
}
const frontLine = () =>
  h(
    'div.planLine',
    h(
      'label',
      { for: 'plan-front' },
      h('b', L('Le devant', 'The front')),
      L(', en bas, regarde', ', at the bottom, faces')
    ),
    frontSelect()
  )
function northPanel() {
  const { own, answers } = seen().described
  return [
    head(
      L('Le nord', 'North'),
      L(
        'Tournez la boussole du plan, ou dites où regarde le devant.',
        'Turn the compass of the plan, or say where the front looks.'
      )
    ),
    frontLine(),
    answers.storeys === 'slopes'
      ? h(
          'p.planNote',
          L(
            'Avec des chambres sous les pentes, la page calcule quatre orientations.',
            'With rooms under the slopes the page calculates four orientations.'
          )
        )
      : field(
          'angle',
          L('Angle depuis le sud, vers l’ouest', 'Angle from the south, towards the west'),
          answers.front,
          '°',
          value => answerHere({ front: (Math.round(value / 5) * 5) % 360 }),
          { digits: 0, guess: own.front === undefined }
        )
  ]
}
function cornerPanel(plan: Plan, at: number) {
  const hollow = inside(plan, at),
    one = hollow || plan.pts.length === 4
  return [
    head(
      hollow ? L('Coin rentrant', 'Inside corner') : L('Coin', 'Corner'),
      L('Tirez-le pour déplacer ses deux murs.', 'Pull it to move both its walls.')
    ),
    one
      ? h(
          'div.planActs',
          button(
            hollow
              ? L('Remplir ce coin', 'Fill this corner')
              : L('Enlever ce coin, pour un L', 'Remove this corner, for an L'),
            'cut',
            () => cut(at)
          )
        )
      : h('p.planNote', L('La page calcule un seul coin en moins.', 'The page calculates one missing corner only.'))
  ]
}
function wholePanel(plan: Plan) {
  const guesses = openingsHere(plan).filter(({ assumed }) => assumed).length,
    count = L(`${guesses} ouverture${guesses > 1 ? 's' : ''}`, `${guesses} opening${guesses > 1 ? 's' : ''}`)
  return [
    head(
      L('Votre plan', 'Your plan'),
      L('Touchez un mur, un coin ou une fenêtre pour le changer.', 'Touch a wall, a corner or a window to change it.'),
      false
    ),
    h(
      'div.planLine',
      h('span', h('b', L('Plan papier', 'Paper plan')), L(' : vous avez les cotes', ': you have the lengths')),
      button(L('Taper le tour', 'Type the round'), 'walk', beginWalk)
    ),
    frontLine(),
    guesses
      ? h(
          'div.planLine',
          h('span', h('b', count), L(` supposée${guesses > 1 ? 's' : ''}, en gris`, ' assumed, in grey')),
          button(L('Les enlever', 'Remove them'), 'guesses', () =>
            changeOpenings(next => {
              next.openings = next.openings.filter(({ assumed, level }) => !assumed || level !== levelNow())
            })
          )
        )
      : null
  ]
}
/** The wall that is chosen, or the one of the chosen opening. */
function wallChosen(plan: Plan) {
  const { chosen } = desk,
    id = chosen?.kind === 'opening' ? plan.openings.find(item => item.id === chosen.id)?.wall : undefined
  return indexOf(plan, chosen?.kind === 'wall' ? chosen.id : (id ?? ''))
}
export function panel(): Child {
  if (desk.walk) return walkPanel()
  const { plan } = seen(),
    { chosen } = desk,
    wall = wallChosen(plan)
  if (chosen?.kind === 'north') return northPanel()
  if (chosen?.kind === 'corner' && plan.pts[chosen.at]) return cornerPanel(plan, chosen.at)
  if (wall >= 0) return wallPanel(plan, wall)
  return desk.upstairs ? upperPanel() : wholePanel(plan)
}
