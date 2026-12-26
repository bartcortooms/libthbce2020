// A house of several volumes: an upper floor with walls of its own on the ground floor, the roof beside it, and a garage. Each volume is a
// scene of its own, and they are laid over each other from far to near.
import { pergolaFrame } from './pergola-frame.ts'
import { frameOf, type Glazed } from './sunspace-frame.ts'
import { s } from './dom.ts'
import { EAVES, elevation, path, PLINTH_DEPTH, scene } from './house-scene.ts'
import { boxOf, inside, lengthOf, along, outward, next, prev } from './plan-house.ts'
import { stepsOf, turns } from './plan-upper.ts'
import type { Part } from './house-scene.ts'
import type { Massing, Point } from './model.ts'
import type { Floor } from './plan-house.ts'

const [sinE, cosE] = [Math.sin(elevation), Math.cos(elevation)]
const centre = (pts: readonly Point[]): Point => {
  const { x0, x1, y0, y1 } = boxOf(pts)
  return [(x0 + x1) / 2, (y0 + y1) / 2]
}
/** Where the garage comes among what is drawn: after the last wall that it stands in front of. Nothing where it is nearest. */
function placeOf(nodes: SVGElement[], walls: readonly Point[], corners: Point[], view: (p: Point) => Point) {
  const seen = corners.map(view),
    [x0, x1] = [Math.min(...seen.map(([x]) => x)), Math.max(...seen.map(([x]) => x))],
    depthAt = (a: Point, b: Point, x: number) =>
      Math.abs(b[0] - a[0]) < 1e-9 ? Math.min(a[1], b[1]) : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]),
    middle = (x: number) => {
      const hits = seen.flatMap((a, i) => {
        const b = seen[(i + 1) % 4]
        return Math.abs(b[0] - a[0]) < 1e-9 || x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0])
          ? []
          : [depthAt(a, b, x)]
      })
      return (Math.min(...hits) + Math.max(...hits)) / 2
    }
  let nearer: number | undefined
  nodes.forEach((node, k) => {
    const i = Number(node.dataset.edge ?? NaN)
    if (!(i < walls.length)) return
    const [a, b] = [walls[i], walls[(i + 1) % walls.length]].map(view),
      low = Math.max(x0, Math.min(a[0], b[0])),
      high = Math.min(x1, Math.max(a[0], b[0]))
    if (high - low < 1e-3) return
    if (middle((low + high) / 2) > depthAt(a, b, (low + high) / 2)) nearer ??= k
  })
  return nearer
}

interface Framed {
  corners: Point[]
  frame: Glazed[]
  /** Which of its planes lies over the others. */
  roof: number
  grey: boolean | undefined
}
/** What stands against the house as a frame that is left open. */
const framesOf = ({ sunspace, pergolas = [], guess }: Massing): Framed[] => [
  ...(sunspace
    ? [{ corners: sunspace.corners, frame: frameOf(sunspace, -PLINTH_DEPTH), roof: 3, grey: guess?.sunspace }]
    : []),
  ...pergolas.map(item => ({
    ...{ corners: item.corners, frame: pergolaFrame(item, -PLINTH_DEPTH) },
    ...{ roof: 0, grey: item.guess }
  }))
]
/** The picture of a house, whatever it is made of. */
export function stacked(
  massing: Massing,
  azimuth: number,
  uid: string,
  size: [width: number, height: number],
  dial: [right: number, down: number] = [0, 0]
) {
  const { upper, garage, lower, footprint, height, guess } = massing
  const beside = [garage, massing.sunspace, ...(massing.pergolas ?? [])].flatMap(item => item?.corners ?? [])
  if (!upper && !beside.length) return scene(massing, azimuth, uid, size, dial)
  const origin = centre(footprint),
    turn = ((azimuth - (massing.rotation ?? 0)) * Math.PI) / 180,
    spin = ([x, y]: Point): Point => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)],
    view = ([x, y]: Point): Point => spin([x - origin[0], y - origin[1]]),
    P = (p: Point, z: number): Point => {
      const [x, y] = view(p)
      return [x, -(z * cosE + y * sinE)]
    },
    /** A volume that stands with the main one: its nodes in their place, without what belongs to the ground. */
    stand = (item: Massing, z: number, name: string) => {
      const drawn = scene(item, azimuth, uid + name, size, dial),
        [x, y] = P(centre(item.footprint), z)
      for (const node of drawn.nodes)
        if (node.localName !== 'defs') node.setAttribute('transform', `translate(${x.toFixed(3)} ${y.toFixed(3)})`)
      return {
        groups: drawn.groups.filter(({ dataset }) => dataset.id !== 'floor'),
        nodes: drawn.nodes.filter(
          ({ dataset, classList }) =>
            dataset.id !== 'floor' && !['cast', 'contact', 'compass'].some(kind => classList.contains(kind))
        )
      }
    },
    peak = upper ? height + (upper.ridge ?? upper.height) : (massing.ridge ?? height),
    main = scene(massing, azimuth, uid, size, dial, {
      radius: Math.max(...beside.map(p => Math.hypot(p[0] - origin[0], p[1] - origin[1])), 0),
      top: peak + 0.3
    }),
    greyed = (kind: string, yes: boolean | undefined) => kind + (yes ? '.guess' : '')
  let { nodes, groups } = main
  // The compass lies over everything.
  const compass = nodes.at(-1)!
  nodes = nodes.slice(0, -1)

  const raise = (upper: NonNullable<Massing['upper']>) => {
    const own = (node: SVGElement) => node.dataset.id?.startsWith('roof'),
      body = stand(
        { ...upper, ...(massing.shutters ? { shutters: true } : {}), ...(guess ? { guess } : {}) },
        height,
        'u'
      ),
      kind = greyed('g.el.roof', guess?.lower),
      flat = lower !== undefined && lower.rise === undefined,
      lid = s(flat ? kind : 'g.neutral', flat ? { 'data-id': 'roof:low' } : {}) as Part,
      top = footprint.map(p => P(p, height)),
      covered = !lower
    lid.append(s(flat ? 'path.face' : 'path.unheated', { d: path(top) }))
    lid.parts = [top]
    if (flat) lid.append(s('path.ring', { d: path(top) }))
    const slopes = flat || !lower ? [] : slopesOf(massing, upper, lower.rise!, spin, P, kind),
      far = slopes.filter(({ front }) => !front),
      near = slopes.filter(({ front }) => front)
    nodes = [
      ...nodes.filter(node => !own(node)),
      ...(covered ? [] : [lid]),
      ...far.flatMap(item => item.nodes),
      ...body.nodes
    ]
    // A slope in front of its wall comes right after it, so that a wing nearer by still hides it.
    for (const item of near) {
      let at = nodes.findIndex(node => node.dataset.edge === String(item.edge)) + 1
      while (nodes[at]?.classList.contains('window')) at++
      nodes.splice(at || nodes.length, 0, ...item.nodes)
    }
    groups = [
      ...groups.filter(node => !own(node)),
      ...(flat ? [lid] : []),
      ...slopes.flatMap(item => item.groups),
      ...body.groups
    ]
  }
  const park = (garage: NonNullable<Massing['garage']>) => {
    const { corners, under } = garage,
      // Rooms stand on it: it ends at their floor, without eaves.
      high = under ? Math.min(garage.height, height) : garage.height,
      [a, b, c, d] = corners,
      across = Math.abs(a[0] - d[0]) > Math.abs(a[1] - d[1]),
      wide = Math.hypot(a[0] - d[0], a[1] - d[1]),
      body = stand(
        {
          ...{ footprint: [a, b, c, d], faces: [], windows: [], height: high, schematic: false },
          rotation: massing.rotation,
          // The ridge runs away from the house.
          ...(garage.slope
            ? {
                ridge: garage.height + (wide / 2) * garage.slope,
                ridgeAxis: across ? ('y' as const) : ('x' as const),
                attic: true
              }
            : {})
        },
        0,
        'g'
      ),
      node = s(greyed('g.garage', guess?.garage))
    node.append(...body.nodes.filter(({ dataset }) => !under || !dataset.id?.startsWith('roof')))
    if (under) node.append(s('path.face', { d: path(corners.map(p => P(p, high))) }))
    for (const part of node.querySelectorAll('.el')) {
      part.removeAttribute('data-id')
      part.setAttribute('class', 'part')
    }
    // The ground along it is before it or behind it.
    const along = (massing.soil ?? []).filter(({ edge }) => edge < 0),
      near = along.filter(({ from, to }) => {
        const [a, b] = [view([...from]), view([...to])]
        return b[0] > a[0]
      })
    nodes.splice(
      placeOf(nodes, footprint, corners, view) ?? nodes.length,
      0,
      ...along.filter(strip => !near.includes(strip)).map(main.bankOf),
      node,
      ...near.map(main.bankOf)
    )
  }
  /** The frame of the sunspace or of the pergola, its planes from the farthest to the nearest. */
  const glaze = ({ corners, frame, roof, grey }: Framed) => {
    const node = s(greyed('g.sunspace', grey)),
      planes = frame.map(({ points, holes }, i) => ({
        // The roof lies over the others.
        far: i === roof ? Infinity : points.reduce((sum, [x, y]) => sum + view([x, y])[1], 0),
        rings: [points, ...holes].map(ring => ring.map(([x, y, z]) => P([x, y], z)))
      }))
    for (const { rings } of planes.sort((a, b) => a.far - b.far))
      node.append(s('path.bars', { d: rings.map(path).join(' ') }))
    nodes.splice(placeOf(nodes, footprint, corners, view) ?? nodes.length, 0, node)
  }
  // What rooms stand on is drawn before them.
  if (garage?.under) park(garage)
  if (upper) raise(upper)
  if (garage && !garage.under) park(garage)
  framesOf(massing).forEach(glaze)
  return { viewBox: main.viewBox, nodes: [...nodes, compass], groups }
}

/** The slopes of the lower roof, each from the eaves below to one height at the upper floor. */
function slopesOf(
  { footprint, height }: Massing,
  upper: Massing,
  rise: number,
  spin: (p: Point) => Point,
  P: (p: Point, z: number) => Point,
  kind: string
) {
  const floor: Floor = { pts: upper.footprint, walls: [], openings: [] },
    steps = stepsOf(floor, footprint),
    count = floor.pts.length
  let number = 0
  return steps.flatMap((list, i) => {
    const a = floor.pts[i],
      t = along(floor, i),
      o = outward(floor, i),
      length = lengthOf(floor, i),
      at = (u: number, v: number): Point => [a[0] + t[0] * u + o[0] * v, a[1] + t[1] * u + o[1] * v],
      way = spin(o)
    return list.map(({ from, to, depth }) => {
      // Round an outside corner the slope goes on as far as the one beside it.
      const more = (end: boolean) => {
          const corner = end ? to > length - 0.005 : from < 0.005,
            beside = steps[end ? next(i, count) : prev(i, count)]
          if (!corner || inside(floor, end ? next(i, count) : i) || !turns(floor, steps, i, end)) return 0
          return (end ? beside[0] : beside.at(-1)!).depth + EAVES
        },
        drop = (EAVES * rise) / depth,
        plane = [
          P(at(from, 0), height + rise),
          P(at(from - more(false), depth + EAVES), height - drop),
          P(at(to + more(true), depth + EAVES), height - drop),
          P(at(to, 0), height + rise)
        ],
        node = s(kind, { 'data-id': 'roof:low:' + number++ }) as Part,
        ends = [
          { u: from, side: -1, open: !more(false) },
          { u: to, side: 1, open: !more(true) }
        ].filter(({ side, open }) => open && spin([t[0] * side, t[1] * side])[1] < -1e-9)
      node.parts = []
      const visible = depth * sinE - way[1] * rise * cosE > 0
      if (visible) {
        node.append(s('path.face', { d: path(plane) }), s('path.ring', { d: path(plane) }))
        node.parts.push(plane)
      }
      return {
        edge: (upper.first ?? 0) + i,
        front: way[1] < 0,
        nodes: [
          ...ends.map(({ u }) =>
            s(
              'g.neutral',
              s('path.unheated', {
                d: path([P(at(u, 0), height), P(at(u, depth), height), P(at(u, 0), height + rise)])
              })
            )
          ),
          ...(visible ? [node] : [])
        ],
        groups: visible ? [node] : []
      }
    })
  })
}
