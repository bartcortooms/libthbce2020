// Pulling and nudging on the plan: walls, corners, openings and the north, by mouse, by finger and with the arrow keys.
import { areaWords, goneWords, narrowedWords, partLimits, pushWithOpenings } from './plan-push.ts'
import { settleBeside } from './plan-sunspace.ts'
import { phone } from './screen.ts'
import { draw, state } from './store.ts'
import {
  againstOf,
  along,
  cm,
  cutCorner,
  indexOf,
  lengthOf,
  outward,
  pullWall,
  boxOf,
  Refused,
  sideOf
} from './plan-house.ts'
import { settleGarage } from './plan-garage.ts'
import { keepOn } from './plan-openings.ts'
import { dial, frame, setOrigin, takesOpenings, underRoof } from './plan-sheet.ts'
import {
  answerHere,
  change,
  changeOpenings,
  desk,
  figuresFollow,
  goTo,
  keep,
  release,
  roomNow,
  seen,
  tried
} from './plan-state.ts'
import { leastStep } from './plan-upper.ts'
import { describe, describedBy } from './own.ts'
import { L } from './i18n.ts'
import type { Taken } from './plan-push.ts'
import type { Against, Floor, Opening, XY } from './plan-house.ts'

/** What stands against a wall from outside. */
type Grab = 'part' | 'partEnd' | 'wall' | 'corner' | 'opening' | Against | 'north'
const against = (kind: string): kind is Against => kind === 'garage' || kind === 'sunspace' || kind === 'pergola'
const tenth = (value: number) => Math.round(value * 10) / 10
export function choose(kind: Grab, id: string) {
  if (kind === 'part' || kind === 'partEnd') return
  desk.part = undefined
  desk.refused = undefined
  desk.field = undefined
  desk.chosen =
    kind === 'corner' || kind === 'pergola'
      ? { kind, at: Number(id) }
      : kind === 'north' || kind === 'garage' || kind === 'sunspace'
        ? { kind }
        : { kind, id }
}
/** Rooms under the slopes face a cardinal point; the plan of another house turns by five degrees. */
const turnStep = () => (seen().described.answers.storeys === 'slopes' ? 90 : 5)
const turned = (front: number) => {
  const step = turnStep()
  return (((Math.round(front / step) * step) % 360) + 360) % 360
}

/** Begins with the middle of the wall. A third of it is a court or a wing in most houses. */
export function beginPart(id: string) {
  const { floor } = seen(),
    long = lengthOf(floor, indexOf(floor, id)),
    w = Math.max(2, tenth(long / 3)),
    from = tenth((long - w) / 2)
  Object.assign(desk, { chosen: { kind: 'wall', id }, part: { from, to: cm(from + w) }, refused: undefined })
  draw()
  // On a phone the button stands below the plan: the marked part comes into view, with the house under it.
  if (phone()) document.querySelector('.planSheet')?.scrollIntoView({ block: 'start' })
}
/** The wall of a floor whose middle is at a place, counted from the left and the front of the house. */
function wallWith(floor: Floor, [x, y]: XY) {
  const { x0, y0 } = boxOf(floor.pts)
  return floor.walls.find((_, i) => {
    const [a, b] = [floor.pts[i], floor.pts[(i + 1) % floor.pts.length]]
    return Math.hypot((a[0] + b[0]) / 2 - x0 - x, (a[1] + b[1]) / 2 - y0 - y) < 0.02
  })
}
/** The house with the marked part of a wall pushed `by` metres, out or in. The part is a wall like the others from then on. */
export function pushed(plan: Floor, id: string, by: number) {
  const { from, to } = desk.part!
  let middle: XY = [0, 0],
    begins: XY = [0, 0],
    taken: Taken = { gone: [], narrowedM2: 0 }
  const own = tried(next => {
    taken = pushWithOpenings(next, indexOf(next, id), from, to, by)
    const i = indexOf(next, 'p2'),
      [a, b] = [next.pts[i], next.pts[i + 1]],
      { x0, y0 } = boxOf(next.pts)
    middle = [(a[0] + b[0]) / 2 - x0, (a[1] + b[1]) / 2 - y0]
    begins = [x0, y0]
    settleGarage(next)
    settleBeside(next)
    // From here on the openings are those of the plan, also where they are assumed: they stay where one saw them.
  }, true)
  const after = describe(own),
    ceiled =
      seen().plan.open && !after.plan?.open
        ? L('Toutes les pièces ont de nouveau un plafond.', 'Every room has a ceiling again.')
        : undefined,
    said = [
      goneWords(plan, indexOf(plan, id), taken),
      narrowedWords(taken),
      ceiled,
      areaWords(describedBy(state.inputs).answers.area, after.answers.area)
    ]
  return { own, middle, begins, said: said.filter(Boolean).join(' ') || undefined }
}
/** Pushes it from the buttons beside the plan. */
export function pushBy(id: string, by: number) {
  try {
    const { own, middle, said } = pushed(seen().floor, id, by)
    desk.part = undefined
    keep(own, said)
    const wall = wallWith(seen().floor, middle)
    goTo({ chosen: wall ? { kind: 'wall', id: wall.id } : undefined })
  } catch (error) {
    if (!(error instanceof Refused)) throw error
    goTo({ refused: error.message })
  }
}
/** How far a wall goes for the pointer: by lengths of ten centimetres, or onto the line of another corner. */
function snapped(plan: Floor, i: number, dx: number, dy: number) {
  const [nx, ny] = outward(plan, i),
    axis = nx ? 0 : 1,
    sign = nx + ny,
    by = dx * nx + dy * ny,
    count = plan.pts.length,
    here = plan.pts[i][axis],
    // The walls of the ground floor are lines for those of a smaller upper floor.
    below = seen().plan.pts,
    lines = [...plan.pts.filter((_, k) => k !== i && k !== (i + 1) % count), ...(plan.pts === below ? [] : below)].map(
      point => point[axis]
    ),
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
function wallAt(plan: Floor, [x, y]: XY, home: string, takes = takesOpenings) {
  let best = { i: 0, u: 0, gap: Infinity }
  plan.pts.forEach(([ax, ay], i) => {
    if (!takes(plan, i)) return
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
  plan: Floor
  moved: boolean
  /** Of a part of a wall: that wall, and the part as it was. */
  wall?: string | undefined
  part?: { from: number; to: number } | undefined
}
/** A roof window goes along its slope and up and down in it. Past the ridge it lies in the other slope. */
function roofPulled(id: string, from: XY, to: XY, plan: Floor) {
  const own = plan.openings.find(item => item.id === id)!,
    { i, u } = wallAt(plan, to, own.wall, underRoof),
    same = own.wall === plan.walls[i].id,
    start = placeIn(plan, i, from),
    { v } = placeIn(plan, i, to),
    { pitch, knee, thick } = roomNow(),
    steep = Math.tan((pitch * Math.PI) / 180),
    sill = same
      ? own.sill + (v - start.v) * steep
      : knee + (v - thick) * steep - (own.h * Math.sin((pitch * Math.PI) / 180)) / 2
  return tried(next => {
    const opening = next.openings.find(item => item.id === id)!
    Object.assign(opening, {
      ...{ wall: next.walls[i].id, at: tenth(u - (same ? start.u - own.at : own.w / 2)) },
      // Along the slope alone the height stays what it was.
      sill: Math.abs(sill - own.sill) < 0.05 ? own.sill : tenth(sill)
    })
    delete opening.assumed
    keepOn(next, opening, roomNow())
  }, true)
}
/** A point as metres along a wall, and from it into the house. */
function placeIn(plan: Floor, i: number, [x, y]: XY) {
  const [ax, ay] = plan.pts[i],
    t = along(plan, i),
    o = outward(plan, i)
  return { u: (x - ax) * t[0] + (y - ay) * t[1], v: -(x - ax) * o[0] - (y - ay) * o[1] }
}
function pulledTo({ kind, id, from, plan, wall, part }: Drag, to: XY) {
  if (kind === 'partEnd') {
    const i = indexOf(plan, wall!),
      t = along(plan, i),
      by = (to[0] - from[0]) * t[0] + (to[1] - from[1]) * t[1],
      long = lengthOf(plan, i)
    desk.part =
      id === '0'
        ? {
            from: Math.max(partLimits.beside, Math.min(tenth(part!.from + by), part!.to - partLimits.least)),
            to: part!.to
          }
        : {
            from: part!.from,
            to: Math.min(long - partLimits.beside, Math.max(tenth(part!.to + by), part!.from + partLimits.least))
          }
    return
  }
  if (kind === 'part') {
    const i = indexOf(plan, wall!),
      [nx, ny] = outward(plan, i),
      by = tenth((to[0] - from[0]) * nx + (to[1] - from[1]) * ny)
    if (!by) return
    desk.part = part
    const { own, middle, begins, said } = pushed(plan, wall!, by)
    desk.said = said
    setOrigin(...begins)
    desk.pulled = own
    desk.chosen = { kind: 'wall', id: wallWith(seen().floor, middle)?.id ?? wall! }
    return own
  }
  if (kind === 'opening' && plan.openings.some(item => item.id === id && item.kind === 'roof'))
    return roofPulled(id, from, to, plan)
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
      keepOn(next, opening, roomNow())
    }, true)
  }
  if (against(kind)) {
    const { wall, at, w } = againstOf(plan, kind, Number(id))!,
      { i, u } = wallAt(plan, to, wall, (floor, k) => !floor.walls[k].joined),
      home = indexOf(plan, wall),
      [ax, ay] = plan.pts[home],
      t = along(plan, home),
      grip = i === home ? (from[0] - ax) * t[0] + (from[1] - ay) * t[1] - at : w / 2
    return tried(next => {
      const item = againstOf(next, kind, Number(id))!
      Object.assign(item, { wall: next.walls[i].id, at: tenth(u - grip) })
      delete item.assumed
      settleGarage(next)
      settleBeside(next)
    })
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
  return change(plan => {
    cutCorner(plan, at)
    // A window over the corner that goes has no place left: it moves onto the wall that it is nearest to.
    for (const opening of plan.openings) keepOn(plan, opening, roomNow())
    settleGarage(plan)
    settleBeside(plan)
  })
}
export function remove(kind: string, id: string) {
  if (kind === 'corner') return void cut(Number(id))
  desk.chosen = undefined
  if (against(kind))
    change((_, plan) => {
      if (kind === 'pergola') plan.pergolas?.splice(Number(id), 1)
      else delete plan[kind]
    })
  if (kind === 'opening')
    changeOpenings(plan => {
      plan.openings = plan.openings.filter(item => item.id !== id)
    })
}
const can = (act: () => unknown) => {
  try {
    return Boolean(act())
  } catch (error) {
    if (error instanceof Refused) return false
    throw error
  }
}
/** The arrows of the keyboard: a wall goes out or in, an opening or the garage along its wall. */
function nudge(kind: Grab, id: string, dx: number, dy: number) {
  const { floor, plan } = seen()
  if (kind === 'wall') {
    const i = indexOf(floor, id),
      [nx, ny] = outward(floor, i),
      by = dx * nx + dy * ny,
      act = (far: number) => (next: Floor) => pullWall(next, i, far),
      // Upstairs a wall stands above the wall below or steps well back: nothing between the two can be.
      leap = Math.sign(by) * leastStep(seen().plan)
    if (by) change(act(desk.upstairs && !can(() => tried(act(by))) && can(() => tried(act(leap))) ? leap : by))
  }
  const slide = (item: { wall: string; at: number; assumed?: boolean }) => {
    const t = along(floor, indexOf(floor, item.wall))
    item.at += dx * t[0] + dy * t[1]
    delete item.assumed
  }
  const climb = (item: Opening) => {
    const [nx, ny] = outward(floor, indexOf(floor, item.wall)),
      { pitch } = roomNow()
    item.sill = cm(item.sill - (dx * nx + dy * ny) * Math.tan((pitch * Math.PI) / 180))
  }
  if (against(kind) && againstOf(plan, kind, Number(id)))
    change((_, next) => {
      slide(againstOf(next, kind, Number(id))!)
      settleGarage(next)
      settleBeside(next)
    })
  if (kind === 'opening')
    changeOpenings(next => {
      const own = next.openings.find(item => item.id === id)!
      slide(own)
      if (own.kind === 'roof') climb(own)
      keepOn(next, own, roomNow())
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
  if (kind === 'part' && desk.chosen?.kind === 'wall') {
    const { floor } = seen(),
      [nx, ny] = outward(floor, indexOf(floor, desk.chosen.id))
    return pushBy(desk.chosen.id, arrow[0] * nx + arrow[1] * ny)
  }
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
      ...{ from: metresAt(event), plan: seen().floor, moved: false },
      ...{ part: desk.part, wall: desk.chosen?.kind === 'wall' ? desk.chosen.id : undefined }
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
      if (desk.pulled) figuresFollow(desk.pulled)
      else release()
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
    const { kind, id, moved, plan, wall, part } = drag
    drag = undefined
    if (!moved && event.type === 'pointerup') {
      choose(kind, id)
      return draw()
    }
    if (event.type === 'pointercancel') {
      release()
      // What was chosen under way can be a wall of the house that is not kept.
      return goTo({
        ...{ pulled: undefined, guide: undefined, chosen: wall === undefined ? undefined : { kind: 'wall', id: wall } },
        part
      })
    }
    if (kind === 'corner') desk.chosen = undefined
    if (kind === 'partEnd') return draw()
    // Back where it was taken, the part is still there to be pushed.
    if (!desk.pulled) return kind === 'part' ? draw() : undefined
    if (kind === 'part') desk.part = undefined
    // A wall that went past the front has another place in the list.
    if (kind === 'wall') {
      const i = indexOf(plan, id)
      if (sideOf(plan, i) !== sideOf(seen().floor, i)) desk.chosen = undefined
    }
    release(desk.pulled, kind === 'part' ? desk.said : undefined)
  }
  // Browsers do not heed touch-action on a part of a drawing: a finger that pulls a wall would scroll the page.
  svg.addEventListener(
    'touchstart',
    event => {
      if ((event.target as Element).closest('[data-grab]')) event.preventDefault()
    },
    { passive: false }
  )
  svg.addEventListener('pointerup', stop)
  svg.addEventListener('pointercancel', stop)
  // A pull does not select the words of the page.
  svg.addEventListener('mousedown', event => event.preventDefault())
  svg.addEventListener('keydown', onKey)
}
