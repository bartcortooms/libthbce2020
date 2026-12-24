// PROTOTYPE. The drawn house standing up. Each volume is a scene of the Atelier, so walls, windows and roofs look the same.
// The scenes are laid over each other from far to near: the garage, and an upper floor with walls of its own.
import { s } from '../studio/dom.ts'
import { palette } from '../studio/color.ts'
import { scene } from '../studio/house-scene.ts'
import type { Bay, Massing, Point } from '../studio/model.ts'
import { between, boxOf, ceiling, ends, garageCorners, garageHeight, indexOf, knee, slopesOf } from './house.ts'
import type { Floor, House, XY } from './house.ts'

const elevation = Math.PI / 6,
  sinE = Math.sin(elevation),
  cosE = Math.cos(elevation)
interface Volume {
  massing: Massing
  /** Height of its foot. */
  z: number
  /** Nothing is known of what covers it: it ends in a plain top. */
  open: boolean
  /** The opening behind each window, by its index. */
  keys: string[]
  floor?: Floor
}
const centre = (pts: readonly XY[]): XY => {
  const { x0, x1, y0, y1 } = boxOf(pts)
  return [(x0 + x1) / 2, (y0 + y1) / 2]
}
function volume(floors: { floor: Floor; z: number }[], height: number, roof?: Partial<Massing>): Volume {
  const windows: Bay[] = [],
    keys: string[] = [],
    { floor } = floors[0]
  for (const { floor: own, z } of floors)
    for (const { id, wall, at, w, h, sill } of own.openings) {
      keys.push(id)
      windows.push({
        index: windows.length,
        edge: indexOf(own, wall),
        start: at,
        width: w,
        sill: z + sill,
        height: h,
        areaM2: w * h
      })
    }
  return {
    massing: {
      footprint: floor.pts.map(([x, y]): Point => [x, y]),
      faces: floor.walls.map(({ id }) => id),
      height,
      windows,
      rotation: 0,
      schematic: false,
      floors: floors.slice(1).map(({ z }) => z),
      joined: floor.walls.flatMap(({ joined }, i) => (joined ? [i] : [])),
      ...roof
    },
    z: 0,
    open: !roof,
    keys,
    floor
  }
}
/** The roof of a floor, where its shape says how it goes: over a rectangle or an L. */
function roofOver(house: House, { pts }: Floor, height: number): Partial<Massing> | undefined {
  if (house.roof.kind === 'flat' && house.upper?.kind !== 'slopes') return {}
  if (pts.length > 6) return
  const { x0, x1, y0, y1 } = boxOf(pts),
    pitch = Math.tan((house.roof.pitch * Math.PI) / 180),
    ridgeAxis = x1 - x0 >= y1 - y0 ? 'x' : 'y',
    attic = house.upper?.kind !== 'slopes',
    span = Math.min(x1 - x0, y1 - y0)
  return { pitch, ridgeAxis, attic, ridge: height + (widest(pts) ?? span) * 0.5 * pitch }
}
/** The width of the wider wing of an L. */
function widest(pts: readonly XY[]) {
  if (pts.length !== 6) return
  const { x0, x1, y0, y1 } = boxOf(pts),
    [ix, iy] = pts.find(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1)!,
    has = (x: number, y: number) => pts.some(point => point[0] === x && point[1] === y),
    left = has(x0, y0) && has(x0, y1),
    low = has(x0, y0) && has(x1, y0)
  return Math.max(low ? iy - y0 : y1 - iy, left ? ix - x0 : x1 - ix)
}
function volumesOf(house: House): { main: Volume; top?: Volume } {
  const { ground, upper } = house,
    second = ceiling + between
  if (upper?.kind === 'own') {
    const high = second + ceiling
    const top = volume([{ floor: upper.floor, z: 0.0 }], high - ceiling, roofOver(house, upper.floor, high - ceiling))
    // Its walls begin on the top of the floor below, and hide the edge of the floor between.
    for (const bay of top.massing.windows) bay.sill += between
    return { main: volume([{ floor: ground, z: 0 }], ceiling), top: { ...top, z: ceiling } }
  }
  const height = !upper ? ceiling : second + (upper.kind === 'slopes' ? knee : ceiling),
    floors = [{ floor: ground, z: 0 }, ...(upper ? [{ floor: upper.floor, z: second }] : [])]
  return { main: volume(floors, height, roofOver(house, ground, height)) }
}
/** What the picture had to leave out or assume, in words. */
export function viewNotes(house: House): string[] {
  const { ground, upper, garage, roof } = house,
    covered = upper?.kind === 'own' ? upper.floor : ground
  return [
    covered.pts.length > 6 && roof.kind === 'pitched' ? 'Toit en pente non dessiné pour cette forme.' : '',
    upper?.kind === 'own' ? 'Le toit de la partie basse n’est pas dessiné.' : '',
    upper?.kind === 'slopes' ? 'Murs supposés à 1 m de haut sous les pentes.' : '',
    garage ? 'Hauteur et toit du garage supposés.' : ''
  ].filter(Boolean)
}

interface Look {
  house: () => House
  /** Chosen on the plan: a wall or an opening, by its key. */
  chosen: () => string | undefined
  choose: (key: string) => void
}
export function houseView({ house, chosen, choose }: Look) {
  let azimuth = -32
  const svg = s('svg.house3d', {
    role: 'img',
    tabindex: 0,
    'data-key': 'view',
    'aria-label': 'La maison dessinée, vue de l’extérieur. Flèches gauche et droite pour la tourner.'
  })
  function draw() {
    const now = house(),
      { main, top } = volumesOf(now),
      corners = garageCorners(now),
      origin = centre(now.ground.pts),
      turn = (azimuth * Math.PI) / 180,
      view = ([x, y]: XY): XY => [
        (x - origin[0]) * Math.cos(turn) - (y - origin[1]) * Math.sin(turn),
        (x - origin[0]) * Math.sin(turn) + (y - origin[1]) * Math.cos(turn)
      ],
      P = (p: XY, z: number): XY => {
        const [x, y] = view(p)
        return [x, -(z * cosE + y * sinE)]
      },
      path = (points: XY[]) => 'M' + points.map(([x, y]) => x.toFixed(3) + ' ' + y.toFixed(3)).join('L') + 'Z'
    /** The nodes of a volume, moved to where it stands. */
    const stand = (item: Volume, uid: string) => {
      const { nodes } = scene(item.massing, azimuth, uid, [380, 240]),
        [x, y] = P(centre(item.massing.footprint), item.z),
        kept = nodes.filter(node => {
          const { id } = node.dataset
          if (item.open && id?.startsWith('roof')) return false
          return !node.classList.contains('compass')
        })
      for (const node of kept)
        if (node.localName !== 'defs') node.setAttribute('transform', `translate(${x.toFixed(3)} ${y.toFixed(3)})`)
      if (item.open)
        kept.push(
          s(
            'g.el.lid',
            { 'data-id': 'lid' },
            s('path.face', { d: path(item.massing.footprint.map(p => P(p, item.z + item.massing.height))) })
          )
        )
      return kept
    }
    const nodes = stand(main, 'pm')
    // Keys of the plan in the place of the numbers of the scene.
    const name = (list: SVGElement[], { keys, floor }: Volume, level: 'g' | 'u') => {
      for (const node of list) {
        const [kind, number] = (node.dataset.id ?? '').split(':')
        if (kind === 'window') node.dataset.id = keys[Number(number)]
        if (kind === 'wall') node.dataset.id = level + ':' + floor!.walls[Number(number)].id
      }
    }
    name(nodes, main, 'g')
    if (top) {
      const upper = stand(top, 'pu').filter(
        node => !['cast', 'contact'].some(kind => node.classList.contains(kind)) && node.dataset.id !== 'floor'
      )
      name(upper, top, 'u')
      nodes.push(...upper)
    }
    const spots = roofWindows(now, main, P, view)
    nodes.push(...spots)
    if (corners) {
      const garage: Volume = {
        massing: {
          footprint: corners.toReversed(),
          faces: [],
          height: garageHeight,
          windows: [],
          rotation: 0,
          schematic: false
        },
        z: 0,
        open: true,
        keys: []
      }
      const own = stand(garage, 'pg')
      for (const node of own) if (node.classList.contains('el')) node.dataset.id = 'garage'
      const ground = own.filter(node => node.localName === 'defs' || /cast|contact/.test(node.getAttribute('class')!)),
        body = own.filter(node => !ground.includes(node))
      nodes.splice(placeOf(nodes, now, corners, view), 0, ...body)
      nodes.splice(1, 0, ...ground)
    }
    // A frame that does not change while the house turns.
    const all = [...now.ground.pts, ...(corners ?? [])],
      reach = Math.max(...all.map(([x, y]) => Math.hypot(x - origin[0], y - origin[1]))) + 0.9,
      summit = Math.max(
        main.massing.ridge ?? main.massing.height,
        top ? top.z + (top.massing.ridge ?? top.massing.height) : 0
      ),
      high = (summit + 0.3) * cosE + reach * sinE,
      low = 0.3 * cosE + reach * sinE
    svg.setAttribute('viewBox', [-reach, -high, 2 * reach, high + low].map(value => value.toFixed(3)).join(' '))
    svg.replaceChildren(...nodes)
    paint(now)
  }
  function paint(now: House) {
    const doors = new Set(
        [now.ground, now.upper?.floor].flatMap(floor =>
          (floor?.openings ?? []).filter(({ kind }) => kind === 'door').map(({ id }) => id)
        )
      ),
      key = chosen()
    for (const node of svg.querySelectorAll<SVGElement>('.el')) {
      const id = node.dataset.id!,
        opening = node.classList.contains('window'),
        colour = doors.has(id)
          ? palette.edge
          : opening
            ? palette.opening
            : id === 'garage'
              ? palette.void
              : node.classList.contains('wall')
                ? palette.shell
                : palette.raised
      node.style.setProperty(
        '--element-colour',
        id === key ? (opening ? palette.accent : palette['cooling-pale']) : colour
      )
    }
  }
  let drag: { x: number; azimuth: number; id: string | undefined; moved: boolean } | undefined
  svg.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return
    drag = {
      x: event.clientX,
      azimuth,
      id: (event.target as Element).closest<SVGElement>('[data-id]')?.dataset.id,
      moved: false
    }
    svg.setPointerCapture(event.pointerId)
  })
  svg.addEventListener('pointermove', event => {
    if (!drag) return
    const dx = event.clientX - drag.x
    if (!drag.moved && Math.abs(dx) < 5) return
    drag.moved = true
    azimuth = drag.azimuth + dx * 0.5
    draw()
  })
  svg.addEventListener('pointerup', () => {
    if (drag && !drag.moved && drag.id) choose(drag.id)
    drag = undefined
  })
  svg.addEventListener('mousedown', event => event.preventDefault())
  svg.addEventListener('pointercancel', () => (drag = undefined))
  svg.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    azimuth += event.key === 'ArrowLeft' ? -15 : 15
    draw()
  })
  return { svg, draw }
}

/** Where the garage comes among the walls: after the last one that it stands in front of. */
function placeOf(nodes: SVGElement[], { ground }: House, corners: XY[], view: (p: XY) => XY) {
  const seen = corners.map(view),
    x0 = Math.min(...seen.map(([x]) => x)),
    x1 = Math.max(...seen.map(([x]) => x)),
    middle = (x: number) => {
      const hits = seen.flatMap((a, i) => {
        const b = seen[(i + 1) % 4]
        if (Math.abs(b[0] - a[0]) < 1e-9 || x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0])) return []
        return [a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])]
      })
      return (Math.min(...hits) + Math.max(...hits)) / 2
    }
  let at = -1
  nodes.forEach((node, k) => {
    const id = node.dataset.id
    if (!id?.startsWith('g:')) return
    const [a, b] = ends(ground, indexOf(ground, id.slice(2))).map(view),
      lo = Math.max(x0, Math.min(a[0], b[0])),
      hi = Math.min(x1, Math.max(a[0], b[0]))
    if (hi - lo < 1e-3) return
    const x = (lo + hi) / 2,
      depth = Math.abs(b[0] - a[0]) < 1e-9 ? a[1] : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])
    if (middle(x) < depth) at = k
  })
  if (at < 0) return nodes.findIndex(node => node.dataset.id === 'floor')
  // Its windows follow a wall.
  at++
  while (nodes[at]?.classList.contains('window')) at++
  return at
}

/** Windows in the slopes, over heated rooms. */
function roofWindows(house: House, main: Volume, P: (p: XY, z: number) => XY, view: (p: XY) => XY) {
  if (house.upper?.kind !== 'slopes' || house.ground.pts.length > 4) return []
  const { alongX, x0, x1, y0, y1, rise, run, cos } = slopesOf(house),
    zero = view([0, 0])
  return house.roof.windows.flatMap(({ id, slope, at, up, w, h }) => {
    const sign = slope ? 1 : -1,
      spot = (u: number, v: number): XY => {
        const over = v * cos,
          p: XY = alongX
            ? [slope ? x1 - u : x0 + u, slope ? y1 - over : y0 + over]
            : [slope ? x1 - over : x0 + over, slope ? y0 + u : y1 - u]
        return P(p, main.massing.height + (v / run) * rise + 0.26)
      },
      away = view(alongX ? [0, sign] : [sign, 0])[1] - zero[1]
    // The slope looks at the viewer when its normal does.
    if (cos * sinE - away * Math.sin(Math.acos(cos)) * cosE <= 0) return []
    const corners = [spot(at, up), spot(at + w, up), spot(at + w, up + h), spot(at, up + h)],
      d = 'M' + corners.map(([x, y]) => x.toFixed(3) + ' ' + y.toFixed(3)).join('L') + 'Z'
    return [s('g.el.window', { 'data-id': id }, s('path.face', { d }))]
  })
}
