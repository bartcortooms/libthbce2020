// Pulling and nudging on the plan: walls, corners, openings and the north, by mouse, by finger and with the arrow keys.
import { draw, state } from './store.ts'
import { along, cutCorner, indexOf, lengthOf, outward, pullWall, Refused, sideOf } from './plan-house.ts'
import { dial, frame, takesOpenings } from './plan-sheet.ts'
import { answerHere, change, changeOpenings, desk, goTo, keep, seen, tried } from './plan-state.ts'
import { describedBy } from './own.ts'
import type { Plan, XY } from './plan-house.ts'

type Grab = 'wall' | 'corner' | 'opening' | 'north'
const tenth = (value: number) => Math.round(value * 10) / 10
export function choose(kind: Grab, id: string) {
  desk.refused = undefined
  desk.chosen = kind === 'corner' ? { kind, at: Number(id) } : kind === 'north' ? { kind } : { kind, id }
}
/** Rooms under the slopes face a cardinal point; the plan of another house turns by five degrees. */
const turnStep = () => (seen().described.answers.storeys === 'slopes' ? 90 : 5)
const turned = (front: number) => {
  const step = turnStep()
  return (((Math.round(front / step) * step) % 360) + 360) % 360
}

/** How far a wall goes for the pointer: by lengths of ten centimetres, or onto the line of another corner. */
function snapped(plan: Plan, i: number, dx: number, dy: number) {
  const [nx, ny] = outward(plan, i),
    axis = nx ? 0 : 1,
    sign = nx + ny,
    by = dx * nx + dy * ny,
    count = plan.pts.length,
    here = plan.pts[i][axis],
    lines = plan.pts.filter((_, k) => k !== i && k !== (i + 1) % count).map(point => point[axis]),
    near = lines.find(line => Math.abs(line - (here + by * sign)) * frame.k < 7)
  if (near !== undefined && Math.abs(near - here) > 0.001)
    return { by: (near - here) * sign, guide: { axis, at: near } as const }
  const before = (i + count - 1) % count,
    t = along(plan, before),
    grows = t[0] * nx + t[1] * ny,
    length = lengthOf(plan, before)
  return { by: (tenth(length + by * grows) - length) * grows, guide: undefined }
}
/** The wall nearest to a point of the plan, and how far along it. An opening leaves its own wall by half a metre. */
function wallAt(plan: Plan, [x, y]: XY, home: string) {
  let best = { i: 0, u: 0, gap: Infinity }
  plan.pts.forEach(([ax, ay], i) => {
    if (!takesOpenings(plan, i)) return
    const t = along(plan, i),
      u = (x - ax) * t[0] + (y - ay) * t[1],
      on = Math.max(0, Math.min(lengthOf(plan, i), u)),
      gap = Math.hypot(x - ax - t[0] * on, y - ay - t[1] * on) - (plan.walls[i].id === home ? 0.5 : 0)
    if (gap < best.gap) best = { i, u, gap }
  })
  return best
}
interface Drag {
  kind: Grab
  id: string
  /** Where the pointer went down, on screen and on the plan. */
  x: number
  y: number
  from: XY
  /** The plan as it was then. */
  plan: Plan
  moved: boolean
}
function pulledTo({ kind, id, from, plan }: Drag, to: XY) {
  if (kind === 'opening') {
    const own = plan.openings.find(item => item.id === id)!,
      { i, u } = wallAt(plan, to, own.wall),
      [ax, ay] = plan.pts[i],
      t = along(plan, i),
      // It stays under the hand where it was taken, and comes by its middle onto another wall.
      grip = own.wall === plan.walls[i].id ? (from[0] - ax) * t[0] + (from[1] - ay) * t[1] - own.at : own.w / 2
    return tried(next => {
      const opening = next.openings.find(item => item.id === id)!
      Object.assign(opening, { wall: next.walls[i].id, at: tenth(u - grip) })
      delete opening.assumed
    }, true)
  }
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]],
    count = plan.pts.length,
    walls = kind === 'wall' ? [indexOf(plan, id)] : [(Number(id) + count - 1) % count, Number(id)],
    steps = walls.map(i => ({ i, ...snapped(plan, i, dx, dy) }))
  desk.guide = steps.find(({ guide }) => guide)?.guide
  return tried(next => {
    for (const { i, by } of steps) pullWall(next, i, by)
  })
}

/** Takes a corner away, or fills the hollow one. */
export function cut(at: number) {
  desk.chosen = undefined
  return change(plan => cutCorner(plan, at))
}
export function remove(kind: string, id: string) {
  desk.chosen = undefined
  if (kind === 'corner') cut(Number(id))
  if (kind === 'opening')
    changeOpenings(plan => {
      plan.openings = plan.openings.filter(item => item.id !== id)
    })
}
/** The arrows of the keyboard: a wall goes out or in, an opening along its wall. */
function nudge(kind: Grab, id: string, dx: number, dy: number) {
  const { plan } = seen()
  if (kind === 'wall') {
    const i = indexOf(plan, id),
      [nx, ny] = outward(plan, i),
      by = dx * nx + dy * ny
    if (by) change(next => pullWall(next, i, by))
  }
  if (kind === 'opening')
    changeOpenings(next => {
      const own = next.openings.find(item => item.id === id)!,
        t = along(next, indexOf(next, own.wall))
      own.at += dx * t[0] + dy * t[1]
      delete own.assumed
    })
}
const arrows: Record<string, XY> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
function onKey(event: KeyboardEvent) {
  const node = (event.target as Element).closest<SVGElement>('[data-grab]')
  if (!node) return
  const kind = node.dataset.grab as Grab,
    id = node.dataset.id!,
    arrow = arrows[event.key]
  if (['Enter', ' ', 'Delete', 'Backspace'].includes(event.key) || arrow) event.preventDefault()
  if (event.key === 'Enter' || event.key === ' ') {
    choose(kind, id)
    return draw()
  }
  if (event.key === 'Delete' || event.key === 'Backspace') return remove(kind, id)
  if (!arrow) return
  choose(kind, id)
  const by = event.shiftKey ? 1 : 0.1
  if (kind === 'north')
    return void answerHere({
      front: turned(seen().described.answers.front + (arrow[0] + arrow[1]) * turnStep())
    })
  if (kind === 'corner') return draw()
  nudge(kind, id, arrow[0] * by, arrow[1] * by)
}
/** `redraw` draws the plan alone: the rest of the page waits until the hand lets go. */
export function listen(svg: SVGElement, redraw: () => void) {
  let drag: Drag | undefined
  const metresAt = (event: PointerEvent): XY => {
    const box = svg.getBoundingClientRect()
    return [(event.clientX - box.left - frame.x(0)) / frame.k, -(event.clientY - box.top - frame.y(0)) / frame.k]
  }
  svg.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return
    const node = (event.target as Element).closest<SVGElement>('[data-grab]')
    ;(document.activeElement as HTMLElement | null)?.blur()
    if (!node) return desk.chosen && !desk.walk ? goTo({ chosen: undefined }) : undefined
    drag = {
      ...{ kind: node.dataset.grab as Grab, id: node.dataset.id!, x: event.clientX, y: event.clientY },
      ...{ from: metresAt(event), plan: seen().plan, moved: false }
    }
    svg.setPointerCapture(event.pointerId)
    // The arrow keys go on with what the hand took. Leaving a length may have drawn the plan again, so it is looked up.
    svg.querySelector<SVGElement>(`[data-key="${node.dataset.key}"]`)?.focus({ preventScroll: true })
  })
  svg.addEventListener('pointermove', event => {
    if (!drag || (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4)) return
    if (!drag.moved) choose(drag.kind, drag.id)
    drag.moved = true
    try {
      if (drag.kind === 'north') {
        const box = svg.getBoundingClientRect(),
          { x, y } = dial(),
          angle = Math.atan2(event.clientX - box.left - x, box.top + y - event.clientY)
        desk.pulled = { ...describedBy(state.inputs).own, front: turned((-angle * 180) / Math.PI) }
      } else desk.pulled = pulledTo(drag, metresAt(event))
      desk.refused = undefined
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      // The house stays at the last place that was possible, and says why.
      desk.refused = error.message
      desk.pulled ??= describedBy(state.inputs).own
    }
    redraw()
  })
  const stop = (event: PointerEvent) => {
    if (!drag) return
    const { kind, id, moved, plan } = drag
    drag = undefined
    if (!moved && event.type === 'pointerup') {
      choose(kind, id)
      return draw()
    }
    if (kind === 'corner') desk.chosen = undefined
    if (!desk.pulled) return
    // A wall that went past the front has another place in the list.
    if (kind === 'wall') {
      const i = indexOf(plan, id)
      if (sideOf(plan, i) !== sideOf(seen().plan, i)) desk.chosen = undefined
    }
    if (event.type === 'pointercancel') return goTo({ pulled: undefined, guide: undefined })
    keep(desk.pulled)
  }
  svg.addEventListener('pointerup', stop)
  svg.addEventListener('pointercancel', stop)
  // A pull does not select the words of the page.
  svg.addEventListener('mousedown', event => event.preventDefault())
  svg.addEventListener('keydown', onKey)
}
