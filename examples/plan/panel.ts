// PROTOTYPE. What can be said of the part that is chosen, in fields. Everything that a pointer does can be typed here.
import { h, type Child } from '../studio/dom.ts'
import {
  along,
  closing,
  indexOf,
  inside,
  isLevel,
  lengthOf,
  metres,
  place,
  Refused,
  setLength,
  sizes,
  slopesOf,
  stepWall,
  tidy,
  trouble,
  walked,
  type Floor,
  type House,
  type Opening,
  type OpeningKind,
  type RoofWindow,
  type Way
} from './house.ts'
import { cut, remove, sizeGarage, toWind, typed, wallName, windOf } from './draw.ts'
import { change, floorNow, go, house, newId, onWalls, state } from './state.ts'

const field = (
  id: string,
  label: string,
  value: number,
  unit: string,
  give: (value: number) => void,
  { guess = false, digits = 2 } = {}
) =>
  h(
    'label.pl-field',
    h('span', label),
    h(
      'span.pl-in',
      h('input', {
        id,
        type: 'text',
        inputmode: 'decimal',
        autocomplete: 'off',
        class: guess ? 'guess' : '',
        value: value.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: 2 }),
        onfocus: (event: FocusEvent) => (event.target as HTMLInputElement).select(),
        onkeydown: (event: KeyboardEvent) => {
          if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
        },
        onchange: event => {
          const given = typed(event.target.value)
          if (given === undefined) return go({ refused: 'Tapez un nombre, par exemple 1,20.' })
          give(given)
        }
      }),
      unit
    )
  )
const button = (words: string, key: string, act: () => void, kind = 'second') =>
  h('button.' + kind, { type: 'button', 'data-key': key, onclick: act }, words)
const head = (title: Child, note?: Child, close = true) =>
  h(
    'div.pl-head',
    h('h3', title),
    note ? h('p', note) : null,
    close
      ? h(
          'button.x',
          { type: 'button', 'data-key': 'close', 'aria-label': 'Fermer', onclick: () => go({ chosen: undefined }) },
          '✕'
        )
      : null
  )

// ---- A wall and what stands on it
function openingRow(now: House, floor: Floor, opening: Opening) {
  const { id, kind, at, w, h: high, sill, assumed } = opening,
    on = state.chosen?.kind === 'opening' && state.chosen.id === id,
    bad = trouble(now, floor, opening),
    set = (patch: Partial<Opening>) =>
      change(next => {
        const own = floorNow(next).openings.find(item => item.id === id)!
        Object.assign(own, patch)
        delete own.assumed
      }),
    size = (name: 'w' | 'h') => (value: number) => {
      if (value < 0.3 || value > 8) return go({ refused: 'Une ouverture mesure de 0,30 à 8 m.' })
      set({ [name]: value })
    },
    guess = Boolean(assumed)
  return h(
    'li',
    { class: on ? 'on' : '' },
    h(
      'button.pl-row',
      {
        type: 'button',
        'data-key': 'row-' + id,
        'aria-expanded': String(on),
        onclick: () => go({ chosen: on ? { kind: 'wall', id: opening.wall } : { kind: 'opening', id } })
      },
      h('b', sizes[kind].name),
      h('span', { class: guess ? 'guess' : '' }, `${metres(w)} × ${metres(high)} m`)
    ),
    bad ? h('p.bad', bad) : null,
    on
      ? h(
          'div.pl-fields',
          field('w-' + id, 'Largeur', w, 'm', size('w'), { guess }),
          field('h-' + id, 'Hauteur', high, 'm', size('h'), { guess }),
          kind === 'door'
            ? null
            : field('s-' + id, 'Bas, depuis le sol', sill, 'm', value => set({ sill: value }), { guess }),
          field('a-' + id, 'Du coin gauche, vu de dehors', at, 'm', value => set({ at: value }), { guess }),
          h(
            'div.pl-acts',
            guess ? button('C’est exact', 'sure-' + id, () => set({})) : null,
            button('Enlever', 'gone-' + id, () => remove('opening', id), 'link')
          )
        )
      : null
  )
}
function add(now: House, floor: Floor, i: number, kind: OpeningKind) {
  const { id: wall } = floor.walls[i]
  let id = ''
  change(next => {
    const own = floorNow(next)
    id = newId(next, 'o')
    place(own, indexOf(own, wall), kind, id, state.tab === 'ground' && now.garage?.wall === wall ? [now.garage] : [])
  })
  if (!state.refused) go({ chosen: { kind: 'opening', id } })
}
function wallPanel(now: House, id: string) {
  const floor = floorNow(now),
    i = indexOf(floor, id),
    { joined, given } = floor.walls[i],
    openings = floor.openings.filter(({ wall }) => wall === id).sort((a, b) => a.at - b.at),
    upstairs = state.tab === 'upper',
    slopes = upstairs && now.upper?.kind === 'slopes',
    low = slopes && !gable(now, i)
  return [
    head(wallName(floor, i), now.northGiven ? 'regarde ' + withThe(windOf(now, floor, i)) : null),
    slopes
      ? null
      : field(
          'length',
          'Longueur, dehors',
          lengthOf(floor, i),
          'm',
          value =>
            change(
              onWalls(own => {
                if (value < 0.3 || value > 40) throw new Refused('Un mur mesure de 0,30 à 40 m.')
                setLength(own, indexOf(own, id), value)
                tidy(own)
              })
            ),
          { guess: !given }
        ),
    low
      ? h('p.pl-note', 'Sous la pente, ce mur n’a qu’un mètre de haut : pas de fenêtre. Voyez l’onglet Toit.')
      : joined
        ? null
        : [
            openings.length
              ? h(
                  'ul.pl-list',
                  openings.map(opening => openingRow(now, floor, opening))
                )
              : null,
            h(
              'div.pl-acts',
              button('+ Fenêtre', 'add-window', () => add(now, floor, i, 'window')),
              button('+ Baie', 'add-bay', () => add(now, floor, i, 'bay')),
              upstairs ? null : button('+ Porte', 'add-door', () => add(now, floor, i, 'door'))
            )
          ],
    slopes
      ? null
      : h(
          'div.pl-acts.pl-more',
          button(
            'Ajouter un décroché',
            'step',
            () => {
              change(next => {
                const ids: [string, string] = [newId(next, 'm'), newId(next, 'm')]
                onWalls(own => stepWall(own, i, ids))(next)
              })
            },
            'link'
          ),
          upstairs || joined || now.garage
            ? null
            : button('Garage contre ce mur', 'garage-here', () => addGarage(id), 'link'),
          upstairs
            ? null
            : button(
                joined ? 'Rien contre ce mur' : 'Maison voisine contre ce mur',
                'joined',
                () =>
                  change(next => {
                    for (const own of [next.ground, ...(next.upper ? [next.upper.floor] : [])]) {
                      const wall = own.walls.find(item => item.id === id)
                      if (!wall) continue
                      if (joined) delete wall.joined
                      else {
                        wall.joined = true
                        if (next.garage?.wall === id) delete next.garage
                        own.openings = own.openings.filter(item => item.wall !== id)
                      }
                    }
                  }),
                'link'
              )
        )
  ]
}
const withThe = (wind: string) => (/^[aeo]/.test(wind) ? 'l’' : 'le ') + wind
/** Whether a wall of the upper floor goes up to the ridge. */
const gable = (now: House, i: number) => (i % 2 === 1) === slopesOf(now).alongX && now.ground.pts.length === 4

// ---- Garage
function addGarage(wall?: string) {
  change(next => {
    const { ground } = next,
      // The longest side wall, better one with no window: a garage most often stands at the end of a house.
      worth = (i: number) =>
        ground.walls[i].joined || !along(ground, i)[1]
          ? 0
          : lengthOf(ground, i) + (ground.openings.some(item => item.wall === ground.walls[i].id) ? 0 : 3),
      best = ground.walls.map((_, i) => i).sort((a, b) => worth(b) - worth(a))[0],
      right = wall ? indexOf(ground, wall) : best,
      { id } = ground.walls[right],
      length = lengthOf(ground, right),
      w = Math.min(6, length),
      taken = ground.openings.filter(item => item.wall === id),
      // The first place along the wall with no window, or its beginning.
      free = Array.from({ length: Math.floor((length - w) * 10) + 1 }, (_, k) => k / 10).find(at =>
        taken.every(item => item.at + item.w <= at || item.at >= at + w)
      )
    next.garage = { wall: id, at: free ?? 0, w, d: 3.5 }
  })
  if (!state.refused) go({ chosen: { kind: 'garage' }, tab: 'ground' })
}
function garagePanel(now: House) {
  const { garage, ground } = now
  return [
    head('Garage', 'non chauffé, contre un mur'),
    h(
      'div.pl-fields',
      field('garage-w', 'Le long du mur', garage!.w, 'm', value => change(next => sizeGarage(next, { w: value }))),
      field('garage-d', 'Profondeur', garage!.d, 'm', value => change(next => sizeGarage(next, { d: value }))),
      field('garage-at', 'Du coin gauche, vu de dehors', garage!.at, 'm', value =>
        change(next => sizeGarage(next, { at: value }))
      ),
      h(
        'label.pl-field',
        h('span', 'Contre'),
        h(
          'select',
          {
            id: 'garage-wall',
            onchange: event => {
              const { id } = ground.walls.filter(({ joined }) => !joined)[
                (event.target as unknown as HTMLSelectElement).selectedIndex
              ]
              change(next => Object.assign(next.garage!, { wall: id, at: 0 }))
            }
          },
          ground.walls.flatMap(({ id, joined }, i) =>
            joined
              ? []
              : [
                  h(
                    'option',
                    { value: id, selected: id === garage!.wall },
                    `${wallName(ground, i).toLowerCase()}, ${metres(lengthOf(ground, i))} m`
                  )
                ]
          )
        )
      )
    ),
    h(
      'div.pl-acts',
      button('Enlever', 'garage-gone', () => remove('garage', ''), 'link')
    )
  ]
}

// ---- Upper floor and roof
function setUpper(kind: 'same' | 'slopes' | undefined) {
  state.chosen = undefined
  change(next => {
    if (!kind) return void delete next.upper
    const { pts, walls, openings } = structuredClone(next.ground)
    void openings
    next.upper = { kind, floor: { pts, walls, openings: [] } }
    if (kind === 'slopes') next.roof = { ...next.roof, kind: 'pitched', pitch: Math.max(next.roof.pitch, 40) }
  })
}
function upperPanel(now: House) {
  const { upper } = now
  if (!upper)
    return [
      head('Pas d’étage', undefined, false),
      h(
        'div.pl-choices',
        button('Ajouter un étage', 'upper-same', () => setUpper('same')),
        button('Des chambres sous les pentes', 'upper-slopes', () => setUpper('slopes'))
      ),
      h('p.pl-note', 'Un étage couvre d’abord toute la maison. Tirez ensuite ses murs s’il est plus petit.')
    ]
  return [
    head(
      upper.kind === 'slopes'
        ? 'Chambres sous les pentes'
        : upper.kind === 'own'
          ? 'Étage plus petit'
          : 'Étage sur toute la maison',
      undefined,
      false
    ),
    h(
      'p.pl-note',
      upper.kind === 'slopes'
        ? 'Les murs suivent ceux du bas. Touchez un pignon pour y poser une fenêtre.'
        : 'Touchez un mur pour y poser une fenêtre, ou tirez-le pour réduire l’étage.'
    ),
    h(
      'div.pl-acts',
      upper.kind === 'own' ? button('Couvrir toute la maison', 'upper-whole', () => setUpper('same')) : null,
      button('Enlever l’étage', 'upper-gone', () => setUpper(undefined), 'link')
    )
  ]
}
function roofPanel(now: House) {
  const slopes = now.upper?.kind === 'slopes',
    { kind, pitch, windows } = now.roof,
    set = (patch: Partial<House['roof']>) => change(next => Object.assign(next.roof, patch)),
    chosen = state.chosen?.kind === 'roofWindow' ? state.chosen.id : undefined
  return [
    head(slopes ? 'Toit au-dessus des chambres' : 'Toit', undefined, false),
    slopes
      ? null
      : h(
          'div.seg',
          { role: 'group', 'aria-label': 'Forme du toit' },
          (['pitched', 'flat'] as const).map(value =>
            h(
              'button',
              {
                type: 'button',
                'data-key': 'roof-' + value,
                'aria-pressed': String(kind === value),
                onclick: () => set({ kind: value })
              },
              value === 'flat' ? 'Plat' : 'En pente'
            )
          )
        ),
    slopes || kind === 'pitched'
      ? field(
          'pitch',
          'Pente',
          pitch,
          '°',
          value => (value < 15 || value > 55 ? go({ refused: 'Une pente va de 15 à 55°.' }) : set({ pitch: value })),
          { digits: 0 }
        )
      : null,
    slopes && now.ground.pts.length === 4
      ? [
          windows.length
            ? h(
                'ul.pl-list',
                windows.map(({ id, slope, at, up, w, h: high }) => {
                  const on = chosen === id,
                    move = (patch: Partial<RoofWindow>) =>
                      change(next =>
                        Object.assign(
                          next.roof.windows.find(item => item.id === id)!,
                          patch
                        )
                      ),
                    size = (name: 'w' | 'h') => (value: number) =>
                      value < 0.4 || value > 3
                        ? go({ refused: 'Une fenêtre de toit mesure de 0,40 à 3 m.' })
                        : change(next => {
                            next.roof.windows.find(item => item.id === id)![name] = value
                          })
                  return h(
                    'li',
                    { class: on ? 'on' : '' },
                    h(
                      'button.pl-row',
                      {
                        type: 'button',
                        'data-key': 'row-' + id,
                        'aria-expanded': String(on),
                        onclick: () => go({ chosen: on ? undefined : { kind: 'roofWindow', id } })
                      },
                      h('b', 'Fenêtre de toit'),
                      h('span', `${metres(w)} × ${metres(high)} m`)
                    ),
                    on
                      ? h(
                          'div.pl-fields',
                          field('w-' + id, 'Largeur', w, 'm', size('w')),
                          field('h-' + id, 'Hauteur, le long de la pente', high, 'm', size('h')),
                          field('a-' + id, 'Du bord gauche, vu de dehors', at, 'm', value => move({ at: value })),
                          field('u-' + id, 'Du bas de la pente', up, 'm', value => move({ up: value })),
                          h(
                            'div.pl-acts',
                            button('Sur l’autre pente', 'over-' + id, () => move({ slope: slope ? 0 : 1 }), 'link'),
                            button('Enlever', 'gone-' + id, () => remove('roofWindow', id), 'link')
                          )
                        )
                      : null
                  )
                })
              )
            : null,
          h(
            'div.pl-acts',
            button('+ Fenêtre de toit', 'add-light', () => {
              let id = ''
              change(next => {
                const { length } = slopesOf(next)
                id = newId(next, 't')
                next.roof.windows.push({
                  ...{ id, slope: 0, up: 1.6, w: 0.78, h: 1.18 },
                  at: 1 + ((next.roof.windows.length * 1.6) % Math.max(1, length - 2))
                })
              })
              go({ chosen: { kind: 'roofWindow', id } })
            })
          )
        ]
      : kind === 'pitched' && !slopes
        ? h(
            'p.pl-note',
            'Sous ce toit, des combles perdus. Une fenêtre de toit demande des chambres sous les pentes : onglet Étage.'
          )
        : null
  ]
}

// ---- Going round the paper plan
const arrows: Record<Way, [sign: string, name: string]> = {
  left: ['←', 'vers la gauche'],
  up: ['↑', 'vers le haut'],
  down: ['↓', 'vers le bas'],
  right: ['→', 'vers la droite']
}
export const beginWalk = () => {
  go({ walk: { legs: [], draft: '' }, tab: 'ground', chosen: undefined })
  setTimeout(() => document.getElementById('leg')?.focus())
}
function leg(way: Way) {
  const walk = state.walk!,
    length = typed((document.getElementById('leg') as HTMLInputElement).value)
  if (length === undefined || length < 0.1 || length > 40)
    walk.fault = 'Tapez d’abord la longueur de ce mur, en mètres.'
  else {
    walk.legs.push({ way, length })
    walk.draft = ''
    walk.fault = undefined!
    delete walk.fault
  }
  go({})
  document.getElementById('leg')?.focus()
}
function finish() {
  const { legs } = state.walk!,
    rest = closing(legs)
  if (!rest) return
  state.walk = undefined
  change(next => {
    next.ground = walked([...legs, ...rest])
    // Another house: nothing of the one before is left on it.
    delete next.upper
    delete next.garage
    next.roof.windows = []
    next.last = 20
  })
}
function walkPanel() {
  const { legs, draft, fault } = state.walk!,
    last = legs.at(-1),
    rest = closing(legs),
    words = rest?.map(({ way, length }) => `${metres(length)} m ${arrows[way][1]}`)
  return [
    h(
      'div.pl-head',
      h('h3', 'Le tour du plan papier'),
      h(
        'p',
        legs.length
          ? 'Tapez le mur suivant, puis sa direction sur la feuille.'
          : 'Partez d’un coin et suivez le mur, cotes de dehors, sans le garage : il s’ajoute après.'
      )
    ),
    h(
      'div.pl-leg',
      h(
        'span.pl-in',
        h('input', {
          id: 'leg',
          type: 'text',
          inputmode: 'decimal',
          autocomplete: 'off',
          'aria-label': 'Longueur du mur, en mètres',
          placeholder: 'ex. 8,40',
          value: draft,
          oninput: event => {
            state.walk!.draft = event.target.value
          },
          onkeydown: (event: KeyboardEvent) => {
            const way = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[
              event.key as 'ArrowUp'
            ]
            if (way && (event.target as HTMLInputElement).value) {
              event.preventDefault()
              if (!last || isLevel(last.way) !== isLevel(way)) leg(way)
            }
            if (event.key === 'Enter' && rest) finish()
          }
        }),
        'm'
      ),
      (Object.keys(arrows) as Way[]).map(way =>
        h(
          'button.pl-arrow',
          {
            type: 'button',
            'data-key': 'way-' + way,
            'aria-label': arrows[way][1],
            // A wall turns at each corner.
            disabled: Boolean(last) && isLevel(last!.way) === isLevel(way),
            onclick: () => leg(way)
          },
          arrows[way][0]
        )
      )
    ),
    fault ? h('p.bad', { role: 'alert' }, fault) : null,
    legs.length
      ? h(
          'ol.pl-legs',
          legs.map(({ way, length }) => h('li', arrows[way][0] + ' ' + metres(length)))
        )
      : null,
    rest
      ? h(
          'div.pl-close',
          h(
            'p',
            words!.length
              ? [
                  'Pour revenir au départ, il reste ',
                  h('b', words!.join(', puis ')),
                  '. Est-ce ce que dit votre plan ?'
                ]
              : 'Le tour est fermé.'
          ),
          button('Fermer le tour', 'finish', finish, 'primary')
        )
      : legs.length > 2
        ? h('p.pl-note', 'D’ici, deux murs ne suffisent pas pour revenir au départ : continuez.')
        : null,
    h(
      'div.pl-acts',
      legs.length
        ? button(
            'Effacer le dernier mur',
            'leg-back',
            () => {
              const { length } = state.walk!.legs.pop()!
              state.walk!.draft = metres(length)
              go({})
            },
            'link'
          )
        : null,
      button('Abandonner', 'walk-stop', () => go({ walk: undefined }), 'link')
    )
  ]
}

// ---- Nothing chosen
function groundPanel(now: House) {
  const guesses = [now.ground, ...(now.upper ? [now.upper.floor] : [])]
      .flatMap(floor => floor.openings)
      .filter(({ assumed }) => assumed),
    none = !now.ground.openings.length
  return [
    head(
      none ? 'Posez les ouvertures' : 'Votre plan',
      none
        ? 'Touchez un mur, puis ajoutez ses fenêtres et sa porte.'
        : 'Touchez un mur, un coin ou une fenêtre pour le changer.',
      false
    ),
    h(
      'div.pl-line',
      h('span', h('b', 'Plan papier'), ' vous avez les cotes'),
      button('Taper le tour', 'walk', beginWalk)
    ),
    now.garage
      ? null
      : h(
          'div.pl-line',
          h('span', h('b', 'Garage'), ' contre la maison'),
          button('Ajouter', 'garage', () => addGarage())
        ),
    h('div.pl-line', h('label', { for: 'front' }, h('b', 'Bas du plan'), ' regarde'), northSelect(now)),
    guesses.length
      ? h(
          'div.pl-line',
          h('span', h('b', `${guesses.length} ouvertures`), ' supposées, en gris'),
          button('Les enlever', 'guesses', () =>
            change(next => {
              for (const floor of [next.ground, ...(next.upper ? [next.upper.floor] : [])])
                floor.openings = floor.openings.filter(({ assumed }) => !assumed)
            })
          )
        )
      : null
  ]
}
function northSelect(now: House) {
  const list = [0, 45, 90, 135, 180, 225, 270, 315]
  return h(
    'select',
    {
      id: 'front',
      class: now.northGiven ? '' : 'guess',
      onchange: event =>
        change(next => {
          next.front = Number(event.target.value)
          next.northGiven = true
        })
    },
    now.northGiven ? null : h('option', { value: '', selected: true }, 'au sud ? (supposé)'),
    now.front % 45 ? h('option', { value: now.front, selected: true }, `${toWind(now.front)}, à ${now.front}°`) : null,
    list.map(value => h('option', { value, selected: Boolean(now.northGiven) && value === now.front }, toWind(value)))
  )
}
function northPanel(now: House) {
  return [
    head('Le nord', 'Tournez la boussole du plan, ou dites où regarde le bas du plan.'),
    h('div.pl-line', h('label', { for: 'front' }, h('b', 'Bas du plan')), northSelect(now)),
    field(
      'angle',
      'Angle depuis le sud, vers l’ouest',
      now.front,
      '°',
      value =>
        change(next => {
          next.front = Math.round(value) % 360
          next.northGiven = true
        }),
      { digits: 0, guess: !now.northGiven }
    )
  ]
}
function cornerPanel(now: House, at: number) {
  const hollow = inside(floorNow(now), at)
  return [
    head(hollow ? 'Coin rentrant' : 'Coin', hollow ? undefined : 'Tirez-le pour agrandir la maison des deux côtés.'),
    h(
      'div.pl-acts',
      button(hollow ? 'Remplir ce coin' : 'Enlever ce coin, pour une maison en L', 'cut', () => cut(at))
    )
  ]
}
/** The wall that is chosen, or the one of the chosen opening. */
function wallChosen(floor: Floor) {
  const { chosen } = state
  if (chosen?.kind === 'wall') return chosen.id
  return chosen?.kind === 'opening' ? floor.openings.find(({ id }) => id === chosen.id)?.wall : undefined
}
export function panel(): Child[] {
  const now = house(),
    { chosen, tab, walk } = state,
    floor = floorNow(now)
  if (walk) return walkPanel()
  if (chosen?.kind === 'north') return northPanel(now)
  if (tab === 'roof') return roofPanel(now)
  if (tab === 'upper' && !now.upper) return upperPanel(now)
  if (chosen?.kind === 'garage' && now.garage) return garagePanel(now)
  if (chosen?.kind === 'corner' && chosen.at < floor.pts.length) return cornerPanel(now, chosen.at)
  const wall = wallChosen(floor)
  if (wall && indexOf(floor, wall) >= 0) return wallPanel(now, wall)
  return tab === 'upper' ? upperPanel(now) : groundPanel(now)
}
