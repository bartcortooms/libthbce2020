// PROTOTYPE. The plan on screen: walls as thick as they are, windows as gaps in them, a length beside each wall.
import { h, s } from '../studio/dom.ts'
import { overWings } from '../studio/house-scene.ts'
import {
  along,
  areaOf,
  behindGarage,
  boxOf,
  closing,
  cutCorner,
  ends,
  garageCorners,
  indexOf,
  innerOf,
  inside,
  known,
  lengthOf,
  metres,
  moveWall,
  outward,
  Refused,
  setLength,
  settleGarage,
  sizes,
  slopesOf,
  tidy,
  trace,
  trouble,
  type Floor,
  type House,
  type Opening,
  type XY
} from './house.ts'
import { insideAreas } from './calc.ts'
import { change, floorNow, go, house, keep, onWalls, state, tried } from './state.ts'

/** Room around the house for its lengths, in pixels. */
const margin = 46
const wallDim = 24
interface Frame {
  W: number
  H: number
  k: number
  x: (value: number) => number
  y: (value: number) => number
}
let frame: Frame, held: string | undefined
const at = ([x, y]: XY): XY => [frame.x(x), frame.y(y)]
const d = (points: XY[], open = false) =>
  'M' + points.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L') + (open ? '' : 'Z')
const area = (points: XY[]) => d(points.map(at))

/** The metres on screen. While something is pulled the scale stays. */
function fit(host: HTMLElement) {
  if (held && state.pulled) return
  const now = house(),
    W = host.clientWidth,
    H = host.clientHeight,
    legs = state.walk?.legs,
    points = legs
      ? [...trace(legs), ...trace([...legs, ...(closing(legs) ?? [])])]
      : [...now.ground.pts, ...(garageCorners(now) ?? [])],
    box = boxOf(points),
    // A walk that begins has a sheet of ten metres before it.
    wide = Math.max(box.x1 - box.x0, legs ? 10 : 4),
    high = Math.max(box.y1 - box.y0, legs ? 8 : 4),
    k = Math.min((W - 2 * margin) / wide, (H - 2 * margin) / high, 60),
    [cx, cy] = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2]
  frame = { W, H, k, x: value => W / 2 + (value - cx) * k, y: value => H / 2 - (value - cy) * k }
}

/** A line for each metre, so that a drawing has a size before it has a figure. */
function grid() {
  const { W, H, k, x, y } = frame,
    lines: string[] = []
  for (let i = Math.ceil(-x(0) / k); x(i) < W; i++) lines.push(`M${x(i).toFixed(1)} 0V${H}`)
  for (let i = Math.floor(y(0) / k); y(i) < H; i--) lines.push(`M0 ${y(i).toFixed(1)}H${W}`)
  return s('path.pl-grid', { d: lines.join('') })
}

const names = (floor: Floor, i: number) => {
  const [x, y] = outward(floor, i)
  return y < 0 ? 'Mur du bas' : y > 0 ? 'Mur du haut' : x > 0 ? 'Mur de droite' : 'Mur de gauche'
}
const winds = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest']
export function windOf(now: House, floor: Floor, i: number) {
  const [x, y] = outward(floor, i),
    bearing = (Math.atan2(x, y) * 180) / Math.PI + now.front
  return winds[Math.round((((bearing % 360) + 360) % 360) / 45) % 8]
}
export const wallName = names

// ---- What is drawn
function openingShape(floor: Floor, opening: Opening, now: House) {
  const i = indexOf(floor, opening.wall),
    [a] = ends(floor, i),
    t = along(floor, i),
    o = outward(floor, i),
    spot = (u: number, v: number): XY => at([a[0] + t[0] * u - o[0] * v, a[1] + t[1] * u - o[1] * v]),
    { at: u0, w, kind } = opening,
    u1 = u0 + w,
    line = (from: number, to: number, v: number) => d([spot(from, v), spot(to, v)], true),
    on = state.chosen?.kind === 'opening' && state.chosen.id === opening.id,
    glass =
      kind === 'door'
        ? // The leaf stands open into the house.
          line(u0, u0, 0.35) +
          d([spot(u0, 0.35), spot(u0, 0.35 + w)], true) +
          `M${spot(u0, 0.35 + w).join(' ')}A${w * frame.k} ${w * frame.k} 0 0 1 ${spot(u1, 0.35).join(' ')}`
        : kind === 'bay'
          ? line(u0, u0 + w * 0.54, 0.13) + line(u0 + w * 0.46, u1, 0.22)
          : line(u0, u1, 0.175)
  return s(
    'g.pl-opening',
    {
      class: [
        kind === 'door' ? 'door' : '',
        opening.assumed ? 'guess' : '',
        on ? 'on' : '',
        trouble(now, floor, opening) ? 'bad' : ''
      ].join(' '),
      'data-grab': 'opening',
      'data-id': opening.id,
      'data-key': 'plan-' + opening.id,
      tabindex: 0,
      role: 'button',
      'aria-pressed': String(on),
      'aria-label': `${sizes[kind].name}${opening.assumed ? ' supposée' : ''}, ${metres(w)} sur ${metres(opening.h)} m, ${names(floor, i).toLowerCase()}. Flèches pour la déplacer.`
    },
    s('path.gap', { d: d([spot(u0, -0.02), spot(u1, -0.02), spot(u1, 0.37), spot(u0, 0.37)]) }),
    s('path.jamb', {
      d: line(u0, u0, 0) + d([spot(u0, 0), spot(u0, 0.35)], true) + d([spot(u1, 0), spot(u1, 0.35)], true)
    }),
    s('path.pane', { d: glass }),
    s('path.hit', { d: d([spot(u0, -0.1), spot(u1, -0.1), spot(u1, 0.45), spot(u0, 0.45)]) })
  )
}
/** The place of a chosen opening on its wall: what is left on each side of it. */
function placeLines(floor: Floor, opening: Opening) {
  const i = indexOf(floor, opening.wall),
    [a] = ends(floor, i),
    t = along(floor, i),
    o = outward(floor, i),
    length = lengthOf(floor, i),
    off = 0.35 + (opening.kind === 'door' ? opening.w + 0.1 : 0) + 15 / frame.k,
    spot = (u: number, v = off): XY => at([a[0] + t[0] * u - o[0] * v, a[1] + t[1] * u - o[1] * v]),
    marks = [0, opening.at, opening.at + opening.w, length],
    tick = 4 / frame.k
  return s(
    'g.pl-place',
    s('path', {
      d: d([spot(0), spot(length)], true) + marks.map(u => d([spot(u, off - tick), spot(u, off + tick)], true)).join('')
    }),
    [0, 1, 2].map(k => {
      const size = marks[k + 1] - marks[k],
        [x, y] = spot((marks[k] + marks[k + 1]) / 2, off + 10 / frame.k)
      return size * frame.k > 20
        ? s(
            'text',
            {
              x,
              y: y + 4,
              'text-anchor': 'middle',
              ...(t[0] ? {} : { transform: `rotate(-90 ${x} ${y})` })
            },
            metres(size)
          )
        : null
    })
  )
}
function wallsOf(now: House, floor: Floor, still = false) {
  const inner = innerOf(floor),
    sure = known(floor),
    nodes: SVGElement[] = [s('path.pl-inside', { d: area(inner) })]
  floor.pts.forEach((p, i) => {
    const j = (i + 1) % floor.pts.length,
      { id, joined } = floor.walls[i],
      on = state.chosen?.kind === 'wall' && state.chosen.id === id,
      band = area([p, floor.pts[j], inner[j], inner[i]]),
      upright = Boolean(along(floor, i)[1])
    if (joined) {
      const o = outward(floor, i),
        far = (point: XY): XY => [point[0] + o[0] * 0.9, point[1] + o[1] * 0.9]
      nodes.push(s('path.pl-joined', { d: area([p, floor.pts[j], far(floor.pts[j]), far(p)]) }))
    }
    nodes.push(
      s(
        'g.pl-wall',
        still
          ? { class: 'still' }
          : {
              class: (sure[i] ? '' : 'guess ') + (on ? 'on' : ''),
              'data-grab': 'wall',
              'data-id': id,
              'data-key': 'plan-' + id,
              tabindex: 0,
              role: 'button',
              'aria-pressed': String(on),
              'aria-label': `${names(floor, i)}, ${metres(lengthOf(floor, i))} m${sure[i] ? '' : ', longueur supposée'}. Flèches pour le déplacer.`,
              style: { cursor: upright ? 'ew-resize' : 'ns-resize' }
            },
        s('path.band', { d: band }),
        still ? null : s('path.hit', { d: d([p, floor.pts[j]].map(at), true) })
      )
    )
  })
  nodes.push(s('path.pl-edge', { d: area(floor.pts) + area(inner), class: sure.every(Boolean) ? '' : 'guess' }))
  return nodes
}
const cornersOf = (floor: Floor) =>
  floor.pts.map((point, i) => {
    const [x, y] = at(point),
      on = state.chosen?.kind === 'corner' && state.chosen.at === i
    return s(
      'g.pl-corner',
      {
        class: on ? 'on' : '',
        'data-grab': 'corner',
        'data-id': i,
        'data-key': 'corner-' + i,
        tabindex: 0,
        role: 'button',
        'aria-pressed': String(on),
        'aria-label': `Coin ${i + 1}${inside(floor, i) ? ', rentrant' : ''}`
      },
      s('circle.hit', { cx: x, cy: y, r: 14 }),
      s('rect.dot', { x: x - 4, y: y - 4, width: 8, height: 8 })
    )
  })
function garageShape(now: House) {
  const corners = garageCorners(now)
  if (!corners) return null
  const on = state.chosen?.kind === 'garage',
    points = corners.map(at),
    [cx, cy] = [0, 1].map(axis => points.reduce((sum, point) => sum + point[axis], 0) / 4)
  return s(
    'g.pl-garage',
    {
      class: on ? 'on' : '',
      'data-grab': 'garage',
      'data-id': 'garage',
      'data-key': 'plan-garage',
      tabindex: 0,
      role: 'button',
      'aria-pressed': String(on),
      'aria-label': 'Garage. Flèches pour le déplacer le long du mur.'
    },
    s('path', { d: d(points) }),
    s('text', { x: cx, y: cy + 4, 'text-anchor': 'middle' }, 'garage')
  )
}
/** The middle of the widest place in the house, for its area. */
function heart(floor: Floor, wide: number, high: number): XY {
  const { x0, x1, y0, y1 } = boxOf(floor.pts),
    walls = floor.pts.map((_, i) => boxOf(ends(floor, i)))
  let best: XY = [(x0 + x1) / 2, (y0 + y1) / 2],
    most = -Infinity
  for (let i = 1; i < 24; i++)
    for (let j = 1; j < 24; j++) {
      const [x, y] = [x0 + ((x1 - x0) * i) / 24, y0 + ((y1 - y0) * j) / 24]
      let odd = false,
        room = Infinity
      for (const wall of walls) {
        if (wall.x0 === wall.x1 && wall.x0 > x && y > wall.y0 && y < wall.y1) odd = !odd
        const dx = Math.max(wall.x0 - x, x - wall.x1, 0) / wide,
          dy = Math.max(wall.y0 - y, y - wall.y1, 0) / high
        room = Math.min(room, Math.max(dx, dy))
      }
      // Of places as wide, the one nearest the middle.
      room = Math.min(room, 1.4) - Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2) / 1000
      if (odd && room > most) [best, most] = [[x, y], room]
    }
  return best
}
function areaText(now: House, floor: Floor) {
  const value = state.tab === 'upper' ? insideAreas(now)[1] : areaOf(innerOf(floor))
  if (value === undefined) return null
  const [x, y] = at(heart(floor, 3, 1.5))
  return s(
    'g.pl-area',
    s('text', { x, y, 'text-anchor': 'middle' }, value.toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' m²'),
    s(
      'text.small',
      { x, y: y + 15, 'text-anchor': 'middle' },
      now.upper?.kind === 'slopes' && state.tab === 'upper' ? 'à 1,80 m de haut ou plus' : 'à l’intérieur'
    )
  )
}
/** The roof from above: its ridges, valleys and windows. */
function roofShape(now: House): (SVGElement | null)[] {
  const floor = now.upper?.floor ?? now.ground,
    { pts } = floor,
    { x0, x1, y0, y1 } = boxOf(pts),
    nodes: (SVGElement | null)[] = [s('path.pl-roof', { d: area(pts) })]
  if (now.roof.kind === 'flat' && now.upper?.kind !== 'slopes') return nodes
  if (pts.length === 6)
    nodes.push(
      ...overWings(
        pts.map(([x, y]) => [x, y] as const),
        0,
        1
      )
        .filter(({ down }) => down)
        .map(({ corners }) => s('path.pl-slope', { d: area(corners.map(([point]) => point as XY)) }))
    )
  if (pts.length !== 4) return nodes
  const alongX = x1 - x0 >= y1 - y0,
    middle = alongX ? (y0 + y1) / 2 : (x0 + x1) / 2
  nodes.push(
    s('path.pl-slope', {
      d: d(
        (alongX
          ? [
              [x0, middle],
              [x1, middle]
            ]
          : ([
              [middle, y0],
              [middle, y1]
            ] as XY[])
        ).map(point => at(point as unknown as XY)),
        true
      )
    })
  )
  if (now.upper?.kind !== 'slopes') return nodes
  const { cos } = slopesOf(now)
  for (const { id, slope, at: u, up, w, h: high } of now.roof.windows) {
    const spot = (a: number, v: number): XY =>
        alongX
          ? [slope ? x1 - a : x0 + a, slope ? y1 - v * cos : y0 + v * cos]
          : [slope ? x1 - v * cos : x0 + v * cos, slope ? y0 + a : y1 - a],
      on = state.chosen?.kind === 'roofWindow' && state.chosen.id === id
    nodes.push(
      s(
        'g.pl-light',
        {
          class: on ? 'on' : '',
          'data-grab': 'roofWindow',
          'data-id': id,
          'data-key': 'plan-' + id,
          tabindex: 0,
          role: 'button',
          'aria-pressed': String(on),
          'aria-label': `Fenêtre de toit, ${metres(w)} sur ${metres(high)} m. Flèches pour la déplacer.`
        },
        s('path', { d: area([spot(u, up), spot(u + w, up), spot(u + w, up + high), spot(u, up + high)]) })
      )
    )
  }
  return nodes
}
function walkShape() {
  const { legs } = state.walk!,
    points = trace(legs).map(at),
    rest = closing(legs),
    last = points.at(-1)!,
    text = (a: XY, b: XY, length: number, kind = '') => {
      const upright = a[0] === b[0],
        [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      return s(
        'text',
        {
          class: kind,
          x,
          y: y - 9,
          'text-anchor': 'middle',
          ...(upright ? { transform: `rotate(-90 ${x} ${y})` } : {})
        },
        metres(length)
      )
    }
  const back = rest
    ? trace([...legs, ...rest])
        .map(at)
        .slice(legs.length)
    : []
  return [
    s('path.pl-walk', { d: d(points, true) }),
    back.length ? s('path.pl-back', { d: d(back, true) }) : null,
    legs.map(({ length }, i) => text(points[i], points[i + 1], length)),
    rest?.map(({ length }, i) => text(back[i], back[i + 1], length, 'guess')),
    s('circle.pl-from', { cx: points[0][0], cy: points[0][1], r: 4 }),
    s('circle.pl-here', { cx: last[0], cy: last[1], r: 6 })
  ]
}
function northDial(now: House) {
  const on = state.chosen?.kind === 'north'
  return s(
    'g.pl-north',
    {
      class: (on ? 'on ' : '') + (now.northGiven ? '' : 'guess'),
      transform: `translate(${frame.W - 26} 30)`,
      'data-grab': 'north',
      'data-id': 'north',
      'data-key': 'north',
      tabindex: 0,
      role: 'slider',
      'aria-label': 'Le nord',
      'aria-valuemin': 0,
      'aria-valuemax': 355,
      'aria-valuenow': now.front,
      'aria-valuetext': `Le bas du plan regarde ${toWind(now.front)}, ${now.front}°${now.northGiven ? '' : ', supposé'}`
    },
    s('circle.hit', { r: 24 }),
    s('circle.dial', { r: 17 }),
    s(
      'g',
      { transform: `rotate(${-now.front})` },
      s('path', { d: 'M0 -14L4.5 6L0 2.5L-4.5 6Z' }),
      s('text', { y: -17, 'text-anchor': 'middle', transform: `rotate(${now.front} 0 -21)` }, 'N')
    )
  )
}
export const toWind = (front: number) =>
  ['au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest', 'au nord', 'au nord-est', 'à l’est', 'au sud-est'][
    Math.round(front / 45) % 8
  ]

// ---- The lengths beside the walls: fields, in the order of a walk round the house
/** Reads 8,40 or 8.4 or 8,40 m. */
export const typed = (text: string) => {
  const digits = text.replace(',', '.').replace(/[^\d.]/g, ''),
    value = Number(digits)
  return digits && Number.isFinite(value) ? value : undefined
}
interface Label {
  key: string
  name: string
  x: number
  y: number
  upright: boolean
  value: number
  guess: boolean
  still: boolean
  /** It lies over the inside of the house, and hides nothing there. */
  over?: boolean
  give: (value: number) => void
  focus: () => void
}
function labelsOf(now: House): Label[] {
  if (state.walk || state.tab === 'roof') return []
  const floor = floorNow(now),
    sure = known(floor),
    slopes = state.tab === 'upper' && now.upper?.kind === 'slopes',
    list = floor.pts.map((_, i): Label => {
      const [a, b] = ends(floor, i).map(at),
        o = outward(floor, i),
        { id, joined } = floor.walls[i],
        inwards = joined || (state.tab === 'ground' && behindGarage(now, i, 0, lengthOf(floor, i))),
        off = inwards ? -(0.35 * frame.k + 15) : wallDim
      return {
        key: 'dim-' + id,
        name: names(floor, i) + ', longueur en mètres',
        x: (a[0] + b[0]) / 2 + o[0] * off,
        y: (a[1] + b[1]) / 2 - o[1] * off,
        upright: Boolean(o[0]),
        value: lengthOf(floor, i),
        guess: !sure[i],
        still: slopes,
        give: value =>
          change(
            onWalls(own => {
              const k = indexOf(own, id)
              if (value < 0.3 || value > 40) throw new Refused('Un mur mesure de 0,30 à 40 m.')
              setLength(own, k, value)
              tidy(own)
            })
          ),
        focus: () => {
          state.chosen = { kind: 'wall', id }
          drawn?.()
        }
      }
    }),
    corners = garageCorners(now)
  apart(list, floor)
  if (state.tab === 'ground' && now.garage && corners) {
    const i = indexOf(now.ground, now.garage.wall),
      o = outward(now.ground, i),
      t = along(now.ground, i),
      [p0, p1, p2] = corners.map(at),
      shared = {
        guess: false,
        still: false,
        focus: () => {
          state.chosen = { kind: 'garage' }
          drawn?.()
        }
      }
    list.push(
      {
        ...shared,
        key: 'dim-garage-w',
        name: 'Garage, longueur le long du mur en mètres',
        x: (p1[0] + p2[0]) / 2 + o[0] * wallDim,
        y: (p1[1] + p2[1]) / 2 - o[1] * wallDim,
        upright: Boolean(o[0]),
        value: now.garage.w,
        give: value => change(next => sizeGarage(next, { w: value }))
      },
      {
        ...shared,
        key: 'dim-garage-d',
        name: 'Garage, profondeur en mètres',
        x: (p0[0] + p1[0]) / 2 - t[0] * wallDim,
        y: (p0[1] + p1[1]) / 2 + t[1] * wallDim,
        upright: Boolean(t[0]),
        value: now.garage.d,
        give: value => change(next => sizeGarage(next, { d: value }))
      }
    )
  }
  return list
}
/** In a hollow corner two lengths can fall on each other: that of the shorter wall then stands inside the house. */
function apart(list: Label[], floor: Floor) {
  const size = ({ upright }: Label) => (upright ? [24, 46] : [46, 24])
  list.forEach((label, i) => {
    const hit = list.some((other, k) => {
      if (k === i || other.value < label.value || (other.value === label.value && k < i)) return false
      const [[aw, ah], [bw, bh]] = [size(label), size(other)]
      return Math.abs(label.x - other.x) < (aw + bw) / 2 && Math.abs(label.y - other.y) < (ah + bh) / 2
    })
    if (!hit) return
    const o = outward(floor, i),
      back = wallDim + 0.35 * frame.k + 15
    label.over = true
    label.x -= o[0] * back
    label.y += o[1] * back
  })
}
export function sizeGarage(next: House, patch: Partial<{ w: number; d: number; at: number }>) {
  for (const value of [patch.w, patch.d])
    if (value !== undefined && (value < 2 || value > 15)) throw new Refused('Un garage mesure de 2 à 15 m.')
  Object.assign(next.garage!, patch)
}
const labels = new Map<string, HTMLInputElement>()
let current = new Map<string, Label>()
/** The fields stay in place while the house changes, so the cursor goes from one wall to the next. */
function putLabels(host: HTMLElement, list: Label[]) {
  current = new Map(list.map(label => [label.key, label]))
  for (const [key, node] of labels)
    if (!current.has(key)) {
      node.remove()
      labels.delete(key)
    }
  for (const { key, name, x, y, upright, value, guess, still, over } of list) {
    let node = labels.get(key)
    if (!node) {
      const field = h('input.pl-dim', {
        id: key,
        type: 'text',
        inputmode: 'decimal',
        enterkeyhint: 'next',
        autocomplete: 'off',
        onchange: event => {
          const given = typed(event.target.value)
          if (given === undefined) return go({ refused: 'Tapez une longueur en mètres, par exemple 8,40.' })
          current.get(key)?.give(given)
        },
        onfocus: () => {
          current.get(key)?.focus()
          field.select()
        },
        onkeydown: (event: KeyboardEvent) => {
          if (event.key === 'Escape') {
            field.value = metres(current.get(key)!.value)
            field.blur()
          }
          if (event.key !== 'Enter') return
          event.preventDefault()
          const keys = [...current.keys()],
            after = labels.get(keys[keys.indexOf(key) + 1])
          if (after) after.focus()
          else field.blur()
        }
      })
      node = field
      labels.set(key, node)
    }
    node.setAttribute('aria-label', name + (guess ? ', supposée' : ''))
    node.readOnly = still
    node.className = 'pl-dim' + (upright ? ' upright' : '') + (guess ? ' guess' : '') + (over ? ' over-plan' : '')
    node.style.left = x.toFixed(1) + 'px'
    node.style.top = y.toFixed(1) + 'px'
    if (node !== document.activeElement || state.refused || !node.value) node.value = metres(value)
  }
  // The order of the walk is the order of the tab key.
  const inOrder = list.map(({ key }) => labels.get(key)!)
  if (inOrder.some((node, i) => host.children[i] !== node) && !host.contains(document.activeElement))
    host.replaceChildren(...inOrder)
  else for (const node of inOrder) if (!node.isConnected) host.append(node)
}

let drawn: (() => void) | undefined
/** What to draw again when a field of the plan is entered. */
export const onChosen = (act: () => void) => (drawn = act)

export function drawPlan(host: HTMLElement, svg: SVGElement, fields: HTMLElement) {
  fit(host)
  const now = house(),
    floor = floorNow(now),
    { W, H } = frame,
    nodes: (SVGElement | null | undefined | (SVGElement | null)[])[] = [grid()]
  if (state.walk) nodes.push(walkShape() as SVGElement[])
  else if (state.tab === 'roof') nodes.push(...roofShape(now))
  else {
    const upstairs = state.tab === 'upper'
    if (upstairs) nodes.push(s('path.pl-below', { d: area(now.ground.pts) }))
    if (upstairs && !now.upper) nodes.push(null)
    else {
      if (!upstairs) nodes.push(garageShape(now))
      const slopes = upstairs && now.upper?.kind === 'slopes'
      nodes.push(...wallsOf(now, floor, slopes), areaText(now, floor))
      if (!slopes) nodes.push(...cornersOf(floor))
      nodes.push(...floor.openings.map(opening => openingShape(floor, opening, now)))
      const chosen =
        state.chosen?.kind === 'opening' && floor.openings.find(({ id }) => id === (state.chosen as { id: string }).id)
      if (chosen) nodes.push(placeLines(floor, chosen))
    }
    if (state.guide) {
      const { axis, at: value } = state.guide
      nodes.push(s('path.pl-guide', { d: axis ? `M0 ${frame.y(value)}H${W}` : `M${frame.x(value)} 0V${H}` }))
    }
  }
  if (!state.walk) nodes.push(northDial(now))
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
  const active = document.activeElement as HTMLElement | null,
    focus = active && svg.contains(active) ? active.dataset.key : undefined
  svg.replaceChildren(...(nodes.flat(3).filter(Boolean) as SVGElement[]))
  if (focus) svg.querySelector<SVGElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true })
  putLabels(fields, labelsOf(now))
}

// ---- Pulling
type Grab = 'wall' | 'corner' | 'opening' | 'garage' | 'north' | 'roofWindow'
const tenth = (value: number) => Math.round(value * 10) / 10
/** How far a wall goes for the pointer: by lengths of ten centimetres, or onto the line of another corner. */
function snapped(floor: Floor, i: number, dx: number, dy: number) {
  const [nx, ny] = outward(floor, i),
    axis = nx ? 0 : 1,
    sign = nx + ny,
    by = dx * nx + dy * ny,
    count = floor.pts.length,
    here = floor.pts[i][axis],
    lines = floor.pts.filter((_, k) => k !== i && k !== (i + 1) % count).map(point => point[axis]),
    near = lines.find(line => Math.abs(line - (here + by * sign)) * frame.k < 7)
  if (near !== undefined && Math.abs(near - here) > 0.001)
    return { by: (near - here) * sign, guide: { axis, at: near } as const }
  const beside = (i + count - 1) % count,
    t = along(floor, beside),
    grows = t[0] * nx + t[1] * ny,
    length = lengthOf(floor, beside)
  return { by: (tenth(length + by * grows) - length) * grows, guide: undefined }
}
/** The wall nearest to a point of the plan, and how far along it. */
function wallAt(floor: Floor, [x, y]: XY) {
  let best = { i: 0, u: 0, gap: Infinity }
  floor.pts.forEach(([ax, ay], i) => {
    if (floor.walls[i].joined) return
    const t = along(floor, i),
      length = lengthOf(floor, i),
      u = (x - ax) * t[0] + (y - ay) * t[1],
      on = Math.max(0, Math.min(length, u)),
      gap = Math.hypot(x - ax - t[0] * on, y - ay - t[1] * on)
    if (gap < best.gap) best = { i, u, gap }
  })
  return best
}
function pulledTo(kind: Grab, id: string, from: House, start: XY, to: XY): ((next: House) => void) | undefined {
  const [dx, dy] = [to[0] - start[0], to[1] - start[1]],
    floor = floorNow(from)
  if (kind === 'wall' || kind === 'corner') {
    const count = floor.pts.length,
      walls = kind === 'wall' ? [indexOf(floor, id)] : [(Number(id) + count - 1) % count, Number(id)],
      steps = walls.map(i => ({ i, ...snapped(floor, i, dx, dy) }))
    state.guide = steps.find(({ guide }) => guide)?.guide
    return onWalls(own => {
      for (const { i, by } of steps) {
        moveWall(own, i, by)
        if (by) for (const k of [(i + count - 1) % count, (i + 1) % count]) own.walls[k].given = true
      }
      tidy(own)
    })
  }
  if (kind === 'opening') {
    const own = floor.openings.find(item => item.id === id)!,
      { i, u } = wallAt(floor, to),
      grip = own.wall === floor.walls[i].id ? along(floor, i) : undefined,
      begun = floor.pts[i],
      offset = grip ? (start[0] - begun[0]) * grip[0] + (start[1] - begun[1]) * grip[1] - own.at : own.w / 2
    return next => {
      const opening = floorNow(next).openings.find(item => item.id === id)!
      Object.assign(opening, { wall: floor.walls[i].id, at: tenth(u - offset) })
      delete opening.assumed
    }
  }
  if (kind === 'garage') {
    const { garage, ground } = from,
      { i, u } = wallAt(ground, to),
      same = garage!.wall === ground.walls[i].id,
      t = along(ground, i),
      begun = ground.pts[i],
      offset = same ? (start[0] - begun[0]) * t[0] + (start[1] - begun[1]) * t[1] - garage!.at : garage!.w / 2
    return next => {
      Object.assign(next.garage!, { wall: ground.walls[i].id, at: tenth(u - offset) })
      settleGarage(next)
    }
  }
  if (kind === 'roofWindow') {
    const { alongX, cos, x0, x1, y0, y1 } = slopesOf(from),
      middle = alongX ? (y0 + y1) / 2 : (x0 + x1) / 2
    return next => {
      const spot = next.roof.windows.find(item => item.id === id)!,
        across = alongX ? to[1] : to[0],
        lies = alongX ? to[0] : to[1]
      spot.slope = across > middle ? 1 : 0
      const eaves = alongX ? (spot.slope ? y1 : y0) : spot.slope ? x1 : x0,
        flipped = alongX ? spot.slope === 1 : spot.slope === 0
      spot.up = tenth(Math.abs(across - eaves) / cos - spot.h / 2)
      spot.at = tenth(flipped ? (alongX ? x1 : y1) - lies - spot.w / 2 : lies - (alongX ? x0 : y0) - spot.w / 2)
    }
  }
  return
}
export function listen(svg: SVGElement, redraw: () => void) {
  let drag: { kind: Grab; id: string; x: number; y: number; from: XY; moved: boolean } | undefined
  const metresAt = (event: PointerEvent): XY => {
    const box = svg.getBoundingClientRect()
    return [(event.clientX - box.left - frame.x(0)) / frame.k, -(event.clientY - box.top - frame.y(0)) / frame.k]
  }
  svg.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return
    const node = (event.target as Element).closest<SVGElement>('[data-grab]')
    ;(document.activeElement as HTMLElement | null)?.blur()
    if (!node) return state.chosen && !state.walk ? go({ chosen: undefined }) : undefined
    drag = {
      kind: node.dataset.grab as Grab,
      id: node.dataset.id!,
      x: event.clientX,
      y: event.clientY,
      from: metresAt(event),
      moved: false
    }
    svg.setPointerCapture(event.pointerId)
  })
  svg.addEventListener('pointermove', event => {
    if (!drag) return
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return
    if (!drag.moved) choose(drag.kind, drag.id)
    drag.moved = true
    held = drag.id
    if (drag.kind === 'north') {
      const box = svg.getBoundingClientRect(),
        angle = Math.atan2(event.clientX - box.left - frame.W + 26, box.top + 30 - event.clientY),
        front = (((Math.round((-angle * 180) / Math.PI / 5) * 5) % 360) + 360) % 360
      state.pulled = { ...state.house, front, northGiven: true }
      return redraw()
    }
    try {
      const act = pulledTo(drag.kind, drag.id, state.house, drag.from, metresAt(event))
      if (act) state.pulled = tried(act)
      state.refused = undefined
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      // The house stays at the last place that was possible, and says why.
      state.refused = error.message
      state.pulled ??= state.house
    }
    redraw()
  })
  const stop = (event: PointerEvent) => {
    if (!drag) return
    const { kind, id, moved } = drag
    drag = undefined
    held = undefined
    if (!moved && event.type === 'pointerup') {
      choose(kind, id)
      return redraw()
    }
    if (kind === 'corner') state.chosen = undefined
    if (state.pulled) keep(state.pulled)
  }
  svg.addEventListener('pointerup', stop)
  // A pull does not select the words of the page.
  svg.addEventListener('mousedown', event => event.preventDefault())
  svg.addEventListener('pointercancel', stop)
  svg.addEventListener('keydown', event => {
    const node = (event.target as Element).closest<SVGElement>('[data-grab]')
    if (!node) return
    const kind = node.dataset.grab as Grab,
      id = node.dataset.id!
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      choose(kind, id)
      return redraw()
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      return remove(kind, id)
    }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key]
    if (!step) return
    event.preventDefault()
    choose(kind, id)
    const by = event.shiftKey ? 1 : 0.1
    if (kind === 'north')
      return change(next => {
        next.front = (next.front + (step[0] + step[1] > 0 ? 5 : 355)) % 360
        next.northGiven = true
      })
    nudge(kind, id, step[0] * by, step[1] * by)
  })
}
/** The arrows of the keyboard: a wall goes out or in, an opening along its wall. */
function nudge(kind: Grab, id: string, dx: number, dy: number) {
  const floor = floorNow(state.house)
  if (kind === 'wall') {
    const i = indexOf(floor, id),
      [nx, ny] = outward(floor, i),
      by = dx * nx + dy * ny,
      count = floor.pts.length
    if (by)
      change(
        onWalls(own => {
          moveWall(own, i, by)
          for (const k of [(i + count - 1) % count, (i + 1) % count]) own.walls[k].given = true
          tidy(own)
        })
      )
  }
  if (kind === 'opening')
    change(next => {
      const own = floorNow(next).openings.find(item => item.id === id)!,
        t = along(floor, indexOf(floor, own.wall))
      own.at += dx * t[0] + dy * t[1]
      delete own.assumed
    })
  if (kind === 'garage')
    change(next => {
      const t = along(next.ground, indexOf(next.ground, next.garage!.wall))
      next.garage!.at += dx * t[0] + dy * t[1]
    })
  if (kind === 'roofWindow')
    change(next => {
      const spot = next.roof.windows.find(item => item.id === id)!,
        { alongX } = slopesOf(next),
        [u, v] = alongX ? [dx, dy] : [dy, dx],
        flipped = alongX ? spot.slope === 1 : spot.slope === 0
      spot.at += flipped ? -u : u
      spot.up += spot.slope ? -v : v
    })
}
export function remove(kind: Grab, id: string) {
  state.chosen = undefined
  if (kind === 'opening')
    change(next => {
      const own = floorNow(next)
      own.openings = own.openings.filter(item => item.id !== id)
    })
  if (kind === 'garage') change(next => void delete next.garage)
  if (kind === 'roofWindow') change(next => void (next.roof.windows = next.roof.windows.filter(item => item.id !== id)))
  if (kind === 'corner') cut(Number(id))
}
/** Takes a corner away, or fills a hollow one. */
export function cut(at: number) {
  state.chosen = undefined
  change(next => {
    const ids: [string, string] = ['m' + ++next.last, 'm' + ++next.last]
    onWalls(own => cutCorner(own, at, ids))(next)
  })
}
export function choose(kind: Grab, id: string) {
  state.refused = undefined
  state.chosen =
    kind === 'corner' ? { kind, at: Number(id) } : kind === 'garage' || kind === 'north' ? { kind } : { kind, id }
}
