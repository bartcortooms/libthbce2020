// Beside the plan: what can be said of the part that is chosen, in fields. Everything that a pointer does can be typed.
import { bothOf } from './insulation.ts'
import type { Insulated } from './insulation.ts'
import type { Child } from './dom.ts'
import { field as typeIn, typed } from './field.ts'
import { h } from './live.ts'
import { cross } from './controls.ts'
import { steps } from './changes.ts'
import { fixed, L, lower } from './i18n.ts'
import { state } from './store.ts'
import { backOf, onCompass } from './own.ts'
import { shifted, shiftKey, shiftQuestion, wayChoice } from './own-neighbour.ts'
import { addGarage, garagePanel } from './plan-garage-panel.ts'
import { openFields } from './plan-open-panel.ts'
import { paneChoice, paneList, wallPanes } from './plan-panes-panel.ts'
import { addPergola, pergolaPanel } from './plan-pergola-panel.ts'
import { mostPergolas } from './plan-pergola.ts'
import { addSunspace, sunspacePanel } from './plan-sunspace-panel.ts'
import {
  indexOf,
  inner,
  inside,
  lengthOf,
  known,
  metres,
  refuse,
  Refused,
  setThick,
  sideOf,
  thickOf
} from './plan-house.ts'
import { importBrief } from './plan-import-brief.ts'
import { giveLength } from './plan-lengths.ts'
import { insist, place } from './plan-openings.ts'
import { beginPart, cut, pushBy, remove } from './plan-pull.ts'
import { partLimits } from './plan-push.ts'
import { bearingOf, facing, openingsHere, takesOpenings, underRoof } from './plan-sheet.ts'
import {
  answerHere,
  attemptOwn,
  changeOpenings,
  desk,
  goTo,
  levelNow,
  roomNow,
  seen,
  tried,
  triedValue
} from './plan-state.ts'
import { upperPanel } from './plan-upper-panel.ts'
import { beginWalk, walkPanel } from './plan-walk.ts'
import { kindName, wallName } from './plan-words.ts'
import { shadeFits, shadeSides, typicalShade, type Shade, type ShadeSide } from './shades.ts'
import type { Floor, Opening, OpeningKind, Plan, Wall } from './plan-house.ts'
import type { Own } from './own.ts'

/** Says beside a field why what was typed in it is not taken. */
export const refusedAt = (id: string) =>
  desk.refused && desk.field === id ? h('p.bad', { role: 'alert' }, desk.refused) : null
export const field = (
  id: string,
  label: string,
  value: number,
  unit: string,
  give: (value: number, field: string) => unknown,
  { guess = false, digits = 2 } = {}
) => [
  h(
    'label.planField',
    h('span', label),
    h(
      'span.planIn',
      typeIn(
        'plan-' + id,
        {
          type: 'text',
          inputmode: 'decimal',
          autocomplete: 'off',
          class: guess ? 'guess' : '',
          'aria-invalid': desk.refused && desk.field === id ? 'true' : undefined,
          onfocus: (event: FocusEvent) => (event.target as HTMLInputElement).select(),
          onkeydown: (event: KeyboardEvent) => {
            if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
          }
        },
        {
          value: fixed(value, digits),
          take(text) {
            const given = typed(text)
            return given === undefined
              ? goTo({
                  refused: L('Tapez un nombre, par exemple 1,20.', 'Type a number, for example 1.20.'),
                  field: id
                })
              : give(given, id)
          }
        }
      ),
      unit
    )
  ),
  refusedAt(id)
]
/** A choice among words, for what the plan says of a part. The first one stands for what is assumed. */
export const choice = (
  id: string,
  label: string,
  options: readonly (readonly [value: string, words: string])[],
  now: string,
  give: (value: string, field: string) => unknown
) => [
  h(
    'label.planField',
    h('span', label),
    h(
      'select',
      {
        id: 'plan-' + id,
        value: now,
        class: now ? '' : 'guess',
        onchange: event => give(event.target.value, id)
      },
      options.map(([value, words]) => h('option', { value }, words))
    )
  ),
  refusedAt(id)
]
export const button = (words: string, key: string, act: () => unknown, kind = 'second') =>
  h('button.' + kind, { type: 'button', 'data-key': 'plan-' + key, onclick: act }, words)
export const head = (title: Child, note?: Child, close = true) =>
  h(
    'div.planHead',
    h('h3', title),
    note ? h('p', note) : null,
    close ? cross(() => goTo({ chosen: undefined }), 'plan-close') : null
  )

// ---- A wall and what stands on it
const shadeWords: Record<ShadeSide, () => readonly [add: string, out: string, gap: string]> = {
  over: () => [
    L('Avancée au-dessus', 'Overhang above'),
    L('Avancée au-dessus, de', 'Overhang above, by'),
    L('Plus haut que la fenêtre, de', 'Higher than the window, by')
  ],
  left: () => [
    L('Joue à gauche', 'Fin on the left'),
    L('Joue à gauche, de', 'Fin on the left, by'),
    L('À gauche de la fenêtre, à', 'Left of the window, at')
  ],
  right: () => [
    L('Joue à droite', 'Fin on the right'),
    L('Joue à droite, de', 'Fin on the right, by'),
    L('À droite de la fenêtre, à', 'Right of the window, at')
  ]
}
/** The other wing of the house already shades this side of the window. */
const besideWing = ({ wall }: Opening, side: ShadeSide) => {
  const { floor } = seen(),
    i = indexOf(floor, wall)
  return side !== 'over' && inside(floor, side === 'left' ? i : (i + 1) % floor.pts.length)
}
/** What shades this window from the wall itself: the fields of what it has, and the buttons for what it can have. */
function shadeFields(opening: Opening, change: (patch: Partial<Opening>) => Own): Child[] {
  const { id, kind, shades = {} } = opening
  if (kind === 'door' || kind === 'roof') return []
  const give = (side: ShadeSide, shade: Shade | undefined) => {
      const next = { ...shades }
      if (shade) next[side] = shade
      else delete next[side]
      return change({ shades: next })
    },
    set = (side: ShadeSide, name: keyof Shade) => (value: number, place: string) =>
      attemptOwn(() => {
        const shade = { ...shades[side]!, [name]: value }
        // Without depth it is not there.
        if (name === 'out' && value === 0) return give(side, undefined)
        if (!shadeFits(shade))
          refuse(
            name === 'out'
              ? L('De 0,05 à 5 m, ou 0 pour l’enlever.', 'From 0.05 to 5 m, or 0 to remove it.')
              : L('De 0 à 5 m.', 'From 0 to 5 m.')
          )
        return give(side, shade)
      }, place),
    has = shadeSides.filter(side => shades[side]),
    can = shadeSides.filter(side => !shades[side] && !besideWing(opening, side))
  return [
    ...has.flatMap(side => {
      const [, out, gap] = shadeWords[side]()
      return [
        field(`${side}-${id}`, out, shades[side]!.out, 'm', set(side, 'out')),
        field(`${side}-gap-${id}`, gap, shades[side]!.gap, 'm', set(side, 'gap'))
      ]
    }),
    has.length
      ? h(
          'p.planNote',
          L(
            'Le calcul les prend sans fin, au-delà de la fenêtre. Si elles sont courtes, il compte trop d’ombre.',
            'The calculation takes them as endless, on past the window. If they are short, it counts too much shade.'
          )
        )
      : null,
    can.length
      ? h(
          'div.planActs',
          h('span', L('Ajouter', 'Add')),
          can.map(side =>
            button(
              shadeWords[side]()[0],
              `add-${side}-${id}`,
              () => attemptOwn(() => give(side, typicalShade[side])),
              'link'
            )
          )
        )
      : null
  ]
}
function openingRow(opening: Opening) {
  const { id, kind, at, w, h: high, sill, assumed, wall } = opening,
    on = desk.chosen?.kind === 'opening' && desk.chosen.id === id,
    change = (patch: Partial<Opening>) =>
      tried(next => {
        const own = next.openings.find(item => item.id === id)!
        Object.assign(own, patch)
        delete own.assumed
        insist(next, own, roomNow())
      }, true),
    // What was typed is taken as it is or not at all.
    set = (name: 'at' | 'w' | 'h' | 'sill') => (wanted: number, place: string) =>
      attemptOwn(
        () =>
          triedValue(opening[name], wanted, value => {
            const [least, most] = { at: [0, 40], w: [0.3, 8], h: [0.3, 4], sill: [0, 9] }[name]
            if (value < least || value > most)
              throw new Refused(L('Ce n’est pas une ouverture de maison.', 'This is no opening of a house.'))
            return change({ [name]: value })
          }),
        place
      ),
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
    on
      ? h(
          'div',
          paneChoice(opening),
          field('w-' + id, L('Largeur', 'Width'), w, 'm', set('w'), { guess }),
          field(
            'h-' + id,
            kind === 'roof' ? L('Hauteur, dans la pente', 'Height, along the slope') : L('Hauteur', 'Height'),
            high,
            'm',
            set('h'),
            { guess }
          ),
          kind === 'door'
            ? null
            : field('s-' + id, L('Bas, depuis le sol', 'Bottom, from the floor'), sill, 'm', set('sill'), {
                guess
              }),
          field(
            'a-' + id,
            L('Du coin gauche, vu de dehors', 'From the left corner, seen from outside'),
            at,
            'm',
            set('at'),
            { guess }
          ),
          ...shadeFields(opening, change),
          h(
            'div.planActs',
            guess ? button(L('C’est exact', 'This is right'), 'sure-' + id, () => attemptOwn(() => change({}))) : null,
            button(L('Enlever', 'Remove'), 'gone-' + id, () => remove('opening', id), 'link')
          )
        )
      : null
  )
}
function add(wall: string, kind: OpeningKind) {
  const level = levelNow()!,
    count = seen().floor.openings.filter(opening => opening.level === level).length,
    done = changeOpenings(plan => place(plan, indexOf(plan, wall), level, kind, 'new', roomNow()))
  if (done) goTo({ chosen: { kind: 'opening', id: level[0] + count } })
}
/** A window in the slope over this wall, or why this roof has none. */
function addToRoof(wall: string) {
  const { storeys, roof } = seen().described.answers
  if (storeys === 'slopes') return add(wall, 'roof')
  attemptOwn(
    () =>
      refuse(
        !desk.upstairs && storeys === 'two'
          ? L(
              'Sous le toit bas, la page ne calcule pas de pièces dans la pente.',
              'Under the lower roof the page calculates no rooms in the slope.'
            )
          : roof === 'flat'
            ? L('Le toit est plat : il n’a pas de pente.', 'The roof is flat: it has no slope.')
            : L(
                'Sous ce toit les combles ne sont pas chauffés. Il faut des chambres sous les pentes.',
                'The attic under this roof is not heated. It takes rooms under the slopes.'
              )
      ),
    'add-roof'
  )
}
/** Whether a roof lies on this wall: over the upper floor, or beside it. */
const underAnyRoof = () => {
  const { described, plan } = seen(),
    { storeys } = described.answers
  return desk.upstairs || storeys === 'one' || (storeys === 'two' && Boolean(plan.upper))
}
const roofButton = (wall: string) => [button(kindName('roof'), 'add-roof', () => addToRoof(wall))]
function openingList(plan: Floor, i: number): Child {
  const { id, joined } = plan.walls[i],
    level = levelNow(),
    here = openingsHere(plan)
      .filter(({ wall }) => wall === id)
      .sort((a, b) => a.at - b.at)
  if (joined || !level) return null
  const under = underRoof(plan, i)
  return [
    here.length
      ? h(
          'ul.planList',
          here.map(opening => openingRow(opening))
        )
      : null,
    h(
      'div.planActs',
      h('span', L('Ajouter', 'Add')),
      takesOpenings(plan, i) ? button(L('Fenêtre', 'Window'), 'add-window', () => add(id, 'window')) : null,
      level === 'slopes' ? null : button(L('Baie', 'Sliding door'), 'add-bay', () => add(id, 'bay')),
      level === 'ground' ? button(L('Porte', 'Door'), 'add-door', () => add(id, 'door')) : null,
      under || (level !== 'slopes' && underAnyRoof()) ? roofButton(id) : null
    ),
    refusedAt('add-roof'),
    wallPanes(here),
    paneList()
  ]
}
/** How far this house stands from the one against this wall. */
function shiftOf(plan: Floor, i: number) {
  const { answers, own } = seen().described,
    name = sideOf(plan, i),
    key = shiftKey(name),
    give = (shift: number) => answerHere({ [key]: shift } as Partial<Own>, 'shift')
  const way = wayChoice(name, answers, 'plan-shift-way', give)
  return [
    field(
      'shift',
      shiftQuestion(),
      Math.abs(answers[key]),
      'm',
      value =>
        value < 0 || value > 19
          ? goTo({ refused: L('De 0 à 19 m.', 'From 0 to 19 m.'), field: 'shift' })
          : give(shifted(name, answers, value)),
      { guess: own[key] === undefined, digits: 1 }
    ),
    way && h('div.planLine', h('span'), way)
  ]
}
/** What can be put against this wall: one garage and one sunspace in the whole house, and one pergola before each wall. */
function besideHere(id: string, soil: boolean) {
  const { garage, sunspace, pergolas = [] } = seen().plan
  return [
    garage
      ? null
      : button(L('Garage contre ce mur', 'Garage against this wall'), 'garage-here', () => addGarage(id), 'link'),
    sunspace || soil
      ? null
      : button(
          L('Véranda contre ce mur', 'Sunspace against this wall'),
          'sunspace-here',
          () => addSunspace(id),
          'link'
        ),
    pergolas.length >= mostPergolas || pergolas.some(({ wall }) => wall === id)
      ? null
      : button(L('Pergola contre ce mur', 'Pergola against this wall'), 'pergola-here', () => addPergola(id), 'link')
  ]
}
/** The steps of an insulation, after what holds when nothing is said. A value that a link brought stands with them. */
export const insulations = (key: Insulated, said: number | undefined, unsaid: string) => [
  ['', unsaid] as const,
  ...steps()[key].map(([value, name]) => [String(value), `${name}, ${bothOf(key, value)}`] as const),
  ...(said && !steps()[key].some(([value]) => Math.abs(value - said) < 1e-9)
    ? [[String(said), bothOf(key, said)] as const]
    : [])
]
/** One wall can be insulated otherwise: that of an extension, or one that is renovated. */
const insulationOf = ({ id, u }: Wall) =>
  choice(
    'wall-u',
    L('Isolation de ce mur', 'Insulation of this wall'),
    insulations('wall', u, `${L('comme les autres', 'as the others')}, ${bothOf('wall', state.inputs.wall)}`),
    u ? String(u) : '',
    (value, place) =>
      attemptOwn(
        () =>
          tried(floor => {
            const wall = floor.walls.find(item => item.id === id)!
            if (value) wall.u = Number(value)
            else delete wall.u
          }),
        place
      )
  )
/** A part of a wall that goes in or out by itself: a rectangle becomes a U or a T. */
function partOf(plan: Floor, i: number) {
  const { id } = plan.walls[i],
    { part } = desk
  if (!part)
    return lengthOf(plan, i) < 4
      ? null
      : h(
          'div.planActs',
          button(L('Pousser une partie du mur', 'Push a part of the wall'), 'part', () => beginPart(id))
        )
  const { least, beside } = partLimits,
    long = lengthOf(plan, i),
    put = (from: number, to: number) =>
      from < beside - 1e-6 || to > long - beside + 1e-6 || to - from < least - 1e-6
        ? goTo({
            refused: L(
              `Une partie mesure ${metres(least)} m au moins, et laisse ${metres(beside)} m de mur de chaque côté.`,
              `A part is ${metres(least)} m wide at least, and leaves ${metres(beside)} m of wall on each side.`
            )
          })
        : goTo({ part: { from, to } })
  return [
    field('part-from', L('Partie à pousser, depuis la gauche', 'Part to push, from the left'), part.from, 'm', value =>
      put(value, value + part.to - part.from)
    ),
    field('part-wide', L('Sa largeur', 'Its width'), part.to - part.from, 'm', value =>
      put(part.from, part.from + value)
    ),
    h(
      'div.planActs',
      button(L('Rentrer de 1 m', 'In by 1 m'), 'part-in', () => pushBy(id, -1)),
      button(L('Sortir de 1 m', 'Out by 1 m'), 'part-out', () => pushBy(id, 1)),
      button(L('Laisser le mur droit', 'Leave the wall straight'), 'part-none', () => goTo({ part: undefined }), 'link')
    )
  ]
}
function wallPanel(plan: Floor, i: number) {
  const { answers, own } = seen().described,
    { id, joined, soil } = plan.walls[i],
    back = backOf(seen().plan, plan, i)
  return [
    head(
      wallName(plan, i),
      own.front === undefined ? null : L('regarde ', 'faces ') + facing(bearingOf(plan, i, answers.front))
    ),
    field(
      'length',
      L('Longueur, dehors', 'Length, outside'),
      lengthOf(plan, i),
      'm',
      (value, place) => giveLength(id, value, place),
      {
        guess: !known(plan)[i]
      }
    ),
    joined ? null : partOf(plan, i),
    openingList(plan, i),
    openFields(plan, i),
    joined ? shiftOf(plan, i) : insulationOf(plan.walls[i]),
    soil && !desk.upstairs && !joined
      ? field('soil', L('Terre contre ce mur, sur', 'Soil against this wall, up to'), soil, 'm', (value, place) =>
          attemptOwn(() => triedValue(soil, value, next => setSoil(id, next)), place)
        )
      : null,
    h(
      'div.planActs.planMore',
      inner(plan, i) || back > 0.005
        ? null
        : button(
            joined
              ? L('Pas de maison contre ce mur', 'No house against this wall')
              : L('Maison voisine contre ce mur', 'A neighbour’s house against this wall'),
            'joined',
            () => answerHere({ [sideOf(plan, i) + 'Beside']: joined ? 'open' : 'joined' } as Partial<Own>),
            'link'
          ),
      desk.upstairs || joined ? null : besideHere(id, Boolean(soil)),
      desk.upstairs || joined || soil
        ? null
        : button(
            L('Terre contre ce mur', 'Soil against this wall'),
            'soil-here',
            () => attemptOwn(() => setSoil(id, 1), 'soil-here'),
            'link'
          )
    ),
    refusedAt('soil-here')
  ]
}
/** The ground outside against a wall. At 0 there is none. */
const setSoil = (id: string, height: number) =>
  tried((_, next) => {
    const wall = next.walls.find(item => item.id === id)!
    if (height < 0.1) delete wall.soil
    else wall.soil = height
    // The windows get their places with it: one below the soil is refused in words.
  }, true)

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
      value: given ? front : '',
      class: given ? '' : 'guess',
      onchange: event => answerHere({ front: Number(event.target.value) })
    },
    given ? null : h('option', { value: '' }, facing(front) + L(' ? (supposé)', '? (assumed)')),
    front % step ? h('option', { value: front }, `${facing(front)}, ${onCompass(front)}°`) : null,
    list.map(value => h('option', { value }, facing(value)))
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
          L('Direction du devant, depuis le nord', 'Direction of the front, from the north'),
          onCompass(answers.front),
          '°',
          value => answerHere({ front: onCompass(Math.round(value / 5) * 5) }),
          { digits: 0, guess: own.front === undefined }
        )
  ]
}
function cornerPanel(plan: Floor, at: number) {
  const hollow = inside(plan, at),
    one = !hollow || plan.pts.length === 6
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
              : plan.pts.length > 4
                ? L('Enlever ce coin', 'Remove this corner')
                : L('Enlever ce coin, pour un L', 'Remove this corner, for an L'),
            'cut',
            () => cut(at)
          )
        )
      : h(
          'p.planNote',
          L(
            'Pour remplir ce creux, tirez son mur du fond jusqu’au bout.',
            'To fill this hollow, pull its far wall to the end.'
          )
        )
  ]
}
const garageLine = ({ garage }: Plan) =>
  h(
    'div.planLine',
    h(
      'span',
      h('b', L('Garage', 'Garage')),
      garage ? L(' contre la maison', ' against the house') : L(', non chauffé', ', unheated')
    ),
    garage
      ? button(
          `${metres(garage.w)} × ${metres(garage.d)} m`,
          'garage-open',
          () => goTo({ chosen: { kind: 'garage' } }),
          garage.assumed ? 'setting.guess' : 'setting'
        )
      : button(L('Ajouter', 'Add'), 'garage-add', () => addGarage())
  )
const sunspaceLine = ({ sunspace }: Plan) =>
  h(
    'div.planLine',
    h(
      'span',
      h('b', L('Véranda', 'Sunspace')),
      sunspace ? L(' contre la maison', ' against the house') : L(', non chauffée', ', unheated')
    ),
    sunspace
      ? button(
          `${metres(sunspace.w)} × ${metres(sunspace.d)} m`,
          'sunspace-open',
          () => goTo({ chosen: { kind: 'sunspace' } }),
          sunspace.assumed ? 'setting.guess' : 'setting'
        )
      : button(L('Ajouter', 'Add'), 'sunspace-add', () => addSunspace())
  )
/** Each pergola by its size and its wall, then the way to one more. */
const pergolaLines = (plan: Plan) => {
  const { pergolas = [] } = plan
  return [
    ...pergolas.map((pergola, at) =>
      h(
        'div.planLine',
        h('span', h('b', 'Pergola'), ', ' + lower(wallName(plan, indexOf(plan, pergola.wall)))),
        button(
          `${metres(pergola.w)} × ${metres(pergola.d)} m`,
          'pergola-open' + (at || ''),
          () => goTo({ chosen: { kind: 'pergola', at } }),
          pergola.assumed ? 'setting.guess' : 'setting'
        )
      )
    ),
    pergolas.length < mostPergolas
      ? h(
          'div.planLine',
          pergolas.length
            ? h('span', L('Une autre pergola', 'Another pergola'))
            : h('span', h('b', 'Pergola'), L(', devant des fenêtres', ', before windows')),
          button(L('Ajouter', 'Add'), 'pergola-add', () => addPergola())
        )
      : null
  ]
}
/** One thickness for the whole house. It says nothing of the insulation, which has its own question. */
const thickLine = (plan: Plan) =>
  field(
    'thick',
    L('Épaisseur des murs extérieurs', 'Thickness of the outer walls'),
    thickOf(plan) * 100,
    'cm',
    (value, place) => attemptOwn(() => tried((_, whole) => setThick(whole, value / 100)), place),
    { digits: 0, guess: plan.thick === undefined }
  )
/** Rooms without a ceiling begin at a gable, so with them there is nothing to choose. */
function roofEnds({ open }: Plan) {
  const { roof, storeys, ends } = seen().described.answers
  return roof !== 'attic' || storeys === 'slopes' || open
    ? null
    : choice(
        'ends',
        L('Le toit finit', 'The roof ends'),
        [
          ['gables', L('par des pignons', 'in gables')],
          ['hips', L('par des croupes', 'in hips')]
        ],
        ends,
        value => answerHere({ ends: value as 'gables' | 'hips' })
      )
}
function wholePanel(plan: Plan) {
  const guesses = openingsHere(plan).filter(({ assumed }) => assumed).length,
    count = L(`${guesses} ouverture${guesses > 1 ? 's' : ''}`, `${guesses} opening${guesses > 1 ? 's' : ''}`)
  const brief = importBrief(frontLine())
  return [
    brief,
    head(
      L('Tout le plan', 'The whole plan'),
      L('Touchez un mur, un coin ou une fenêtre pour le changer.', 'Touch a wall, a corner or a window to change it.'),
      false
    ),
    h(
      'div.planLine',
      h('span', h('b', L('Plan papier', 'Paper plan')), L(' : vous avez les cotes', ': you have the lengths')),
      button(L('Taper le tour', 'Type the round'), 'walk', beginWalk)
    ),
    brief ? null : frontLine(),
    garageLine(plan),
    sunspaceLine(plan),
    pergolaLines(plan),
    thickLine(plan),
    roofEnds(plan),
    plan.panes ? paneList() : null,
    guesses
      ? h(
          'div.planLine',
          h('span', h('b', count), L(` supposée${guesses > 1 ? 's' : ''}`, ' assumed')),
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
function wallChosen(plan: Floor) {
  const { chosen } = desk,
    id = chosen?.kind === 'opening' ? plan.openings.find(item => item.id === chosen.id)?.wall : undefined
  return indexOf(plan, chosen?.kind === 'wall' ? chosen.id : (id ?? ''))
}
export function panel(): Child {
  if (desk.walk) return walkPanel()
  const { plan, floor } = seen(),
    { chosen } = desk,
    wall = wallChosen(floor)
  if (chosen?.kind === 'north') return northPanel()
  if (chosen?.kind === 'corner' && floor.pts[chosen.at]) return cornerPanel(floor, chosen.at)
  if (chosen?.kind === 'garage' && plan.garage) return garagePanel(plan, chosen.opening)
  if (chosen?.kind === 'sunspace' && plan.sunspace) return sunspacePanel(plan)
  if (chosen?.kind === 'pergola' && plan.pergolas?.[chosen.at]) return pergolaPanel(plan, chosen.at)
  if (wall >= 0) return wallPanel(floor, wall)
  return desk.upstairs ? upperPanel(state.inputs.roof) : wholePanel(plan)
}
