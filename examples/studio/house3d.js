// An axonometric drawing of the declared massing. Each element is one SVG shape that a view can colour.
// x runs east, y north and z up, in metres. Drag to turn the house around its vertical axis.
import { s } from './dom.js'

const elevation = 30 * Math.PI / 180

function polygonArea(points) {
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length]
    area += x1 * y2 - x2 * y1
  }
  return Math.abs(area) / 2
}

/** Areas used to turn annual losses into a density. Dimensions come from the drawing, so they are schematic for compact houses. */
export function measure(massing) {
  const { footprint, height, windows, ridge, ridgeAxis } = massing
  const walls = footprint.map(([x, y], i) => {
    const [a, b] = footprint[(i + 1) % footprint.length]
    const length = Math.hypot(a - x, b - y)
    const alongRidge = ridge !== undefined && (ridgeAxis === 'x' ? Math.abs(b - y) < 1e-9 : Math.abs(a - x) < 1e-9)
    const gable = ridge !== undefined && !alongRidge && !massing.attic ? length * (ridge - height) / 2 : 0
    const glazed = windows.filter(bay => bay.edge === i).reduce((sum, bay) => sum + bay.areaM2, 0)
    return Math.max(0.1, length * height + gable - glazed)
  })
  return { walls, floor: polygonArea(footprint), roof: polygonArea(footprint) }
}

export function drawHouse(massing, { azimuth = -32, paint, onHover, onTurn, label }) {
  const { footprint, height, windows, ridge, ridgeAxis } = massing
  const cx = footprint.reduce((sum, p) => sum + p[0], 0) / footprint.length
  const cy = footprint.reduce((sum, p) => sum + p[1], 0) / footprint.length
  const plan = -(massing.rotation ?? 0) * Math.PI / 180
  const turn = azimuth * Math.PI / 180
  // Rotate the plan about its centre, then the whole scene to the viewing azimuth.
  const world = ([x, y]) => {
    const dx = x - cx, dy = y - cy
    return [dx * Math.cos(plan) - dy * Math.sin(plan), dx * Math.sin(plan) + dy * Math.cos(plan)]
  }
  const view = ([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]
  const project = (point, z) => {
    const [x, y] = view(world(point))
    return [x, -(z * Math.cos(elevation) + y * Math.sin(elevation)), y]
  }
  const shapes = []
  const ring = footprint.map((p, i) => [p, footprint[(i + 1) % footprint.length]])
  const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const depthOf = points => points.reduce((sum, p) => sum + p[2], 0) / points.length

  // Ground plate, slightly larger than the footprint, carries the floor loss.
  const grow = 1.1
  const plate = footprint.map(([x, y]) => project([cx + (x - cx) * grow + Math.sign(x - cx) * 0.5, cy + (y - cy) * grow + Math.sign(y - cy) * 0.5], 0))
  shapes.push({ id: 'floor', points: plate, depth: Infinity, kind: 'floor' })

  const ridgeHeight = ridge ?? height
  ring.forEach(([a, b], i) => {
    const [ax, ay] = view(world(a)), [bx, by] = view(world(b))
    const normalY = -(bx - ax)
    const facing = normalY < 0
    const gableEnd = ridge !== undefined && (ridgeAxis === 'x' ? Math.abs(b[1] - a[1]) > 1e-9 : Math.abs(b[0] - a[0]) > 1e-9)
    const points = [project(a, 0), project(b, 0), project(b, height)]
    if (gableEnd) points.push(project(along(a, b, 0.5), ridgeHeight))
    points.push(project(a, height))
    shapes.push({ id: 'wall:' + i, kind: 'wall', points, depth: (ay + by) / 2, hidden: !facing, edge: i })
    if (!facing) return
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (const bay of windows.filter(item => item.edge === i)) {
      const t0 = bay.start / length, t1 = (bay.start + bay.width) / length
      const p0 = along(a, b, t0), p1 = along(a, b, t1)
      shapes.push({ id: 'window:' + bay.index, kind: 'window', depth: (ay + by) / 2 - 0.01,
        points: [project(p0, bay.sill), project(p1, bay.sill), project(p1, bay.sill + bay.height), project(p0, bay.sill + bay.height)] })
    }
    for (const z of massing.floors ?? []) shapes.push({ id: 'level:' + i + ':' + z, kind: 'level', depth: (ay + by) / 2 - 0.02,
      points: [project(a, z), project(b, z)] })
  })
  if (ridge === undefined) {
    shapes.push({ id: 'roof', kind: 'roof', points: footprint.map(p => project(p, height)), depth: -Infinity })
  } else {
    // Two slopes on a rectangular footprint, split along the ridge.
    const xs = footprint.map(p => p[0]), ys = footprint.map(p => p[1])
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    const slopes = ridgeAxis === 'x'
      ? [[[x0, y0], [x1, y0], [x1, (y0 + y1) / 2], [x0, (y0 + y1) / 2]], [[x0, y1], [x1, y1], [x1, (y0 + y1) / 2], [x0, (y0 + y1) / 2]]]
      : [[[x0, y0], [x0, y1], [(x0 + x1) / 2, y1], [(x0 + x1) / 2, y0]], [[x1, y0], [x1, y1], [(x0 + x1) / 2, y1], [(x0 + x1) / 2, y0]]]
    slopes.forEach((slope, index) => {
      const points = slope.map((p, k) => project(p, k < 2 ? height : ridgeHeight))
      shapes.push({ id: 'roof:' + index, kind: 'roof', points, depth: -1000 + depthOf(points) / 1000 })
    })
  }

  const visible = shapes.filter(shape => !shape.hidden).sort((p, q) => q.depth - p.depth)
  const all = visible.flatMap(shape => shape.points)
  const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0]))
  const minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]))
  const pad = 0.9
  const svg = s('svg.house3d', { viewBox: [minX - pad, minY - pad - 0.5, maxX - minX + 2 * pad, maxY - minY + 2 * pad + 0.5].join(' '),
    role: 'img', 'aria-label': label, tabindex: 0 })
  const path = points => 'M' + points.map(p => p[0].toFixed(3) + ' ' + p[1].toFixed(3)).join('L') + (points.length > 2 ? 'Z' : '')
  for (const shape of visible) {
    const style = paint(shape) ?? {}
    const node = s('path', { d: path(shape.points), class: 'el ' + shape.kind, 'data-id': shape.id, fill: style.fill ?? 'none',
      'vector-effect': 'non-scaling-stroke' })
    if (style.title) node.append(s('title', style.title))
    if (onHover && shape.kind !== 'level') {
      node.addEventListener('pointerenter', event => onHover(shape.id, event))
      node.addEventListener('pointermove', event => onHover(shape.id, event))
      node.addEventListener('pointerleave', event => onHover(undefined, event))
    }
    svg.append(node)
  }
  // North arrow on the ground, fixed to the site rather than to the rotated plan.
  const reach = Math.max(maxX - minX, maxY - minY) / 2 + 0.2
  const ground = ([x, y]) => { const [vx, vy] = view([x, y]); return [vx, -vy * Math.sin(elevation)] }
  const tail = ground([0, reach * 0.72]), tip = ground([0, reach * 0.98]), left = ground([-0.35, reach * 0.86]), right = ground([0.35, reach * 0.86])
  svg.append(s('path.north', { d: path([tail, tip]) + path([left, tip, right]).replace('Z', ''), 'vector-effect': 'non-scaling-stroke' }),
    s('text.northLabel', { x: tip[0], y: tip[1] - 0.25, 'text-anchor': 'middle' }, 'N'))

  if (onTurn) {
    let from
    svg.addEventListener('pointerdown', event => { from = { x: event.clientX, azimuth }; svg.setPointerCapture(event.pointerId) })
    svg.addEventListener('pointermove', event => { if (from) onTurn(from.azimuth + (event.clientX - from.x) * 0.5, false) })
    const stop = event => { if (from) { const moved = Math.abs(event.clientX - from.x) > 3; from = undefined; if (moved) onTurn(undefined, true) } }
    svg.addEventListener('pointerup', stop)
    svg.addEventListener('pointercancel', stop)
    svg.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') onTurn(azimuth - 15, true)
      if (event.key === 'ArrowRight') onTurn(azimuth + 15, true)
    })
  }
  return svg
}
