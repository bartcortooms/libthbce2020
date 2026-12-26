// The model as something to handle: drag to turn it, point at a part, choose it. The arrow keys turn it as well, and
// every part is a button for the keyboard and for a screen reader. A browser that cannot draw the model gets the same
// house in lines: see house3d.ts.
import { h } from './dom.ts'
import { drawHouse } from './house3d.ts'
import { hasModel, modelView } from './model-view.ts'
import { still } from './screen.ts'
import type { Massing } from './model.ts'
import type { Box, ModelView, Sun } from './model-view.ts'

/** How a part looks at this moment. */
export interface Style {
  colour: string
  label: string
}
export interface Standing {
  azimuth: number
  tilt?: number
  sun: Sun
  paint: (id: string) => Style
  onHover?: (id: string | undefined, event: PointerEvent) => void
  /** Without it the parts are only looked at: none is a button. */
  onSelect?: (id: string) => void
  onTurn: (azimuth: number) => void
  /** Draws what stands around the model, once it stands. */
  onDraw?: (view: ModelView) => void
  label: string
  /** What the pointer is followed over: the picture around the house, or else the house alone. */
  surface?: HTMLElement
}

/** The models drawn so far. Those that left the page give back the memory of the graphics card. */
const alive = new Set<{ node: HTMLElement; free: () => void }>()
function tidy() {
  for (const item of alive)
    if (!item.node.isConnected) {
      item.free()
      alive.delete(item)
    }
}
/** One button for each part: the panes of a window and the two slopes of a roof are one. */
const buttonsOf = (view: ModelView) => [
  ...new Set(
    view.model.pieces.filter(({ stuff }) => stuff === 'face' || stuff === 'glass').flatMap(({ id }) => id ?? [])
  )
]

export type House = ReturnType<typeof standHouse>
export function standHouse(massing: Massing, options: Standing) {
  return hasModel() ? inCard(massing, options) : inLines(massing, options)
}
function inCard(massing: Massing, options: Standing) {
  const { tilt, paint, onHover = () => {}, onSelect, onTurn, onDraw, label } = options,
    view = modelView(massing),
    node = h('div.house3d', { role: 'group', 'aria-label': label, tabindex: 0 }, view.canvas),
    surface = options.surface ?? node
  let { azimuth, sun } = options,
    shut = 0,
    ajar = 0,
    target = azimuth,
    turning = 0,
    waiting = 0,
    focused: string | undefined,
    lit: ((id: string) => boolean) | undefined,
    drag: { x: number; y: number; azimuth: number; pointer: number; moved?: boolean } | undefined
  // What can be counted in it, for who cannot see it drawn: the windows, and what is only assumed.
  const pieces = view.model.pieces,
    ids = (guessed: boolean) => new Set(pieces.flatMap(({ id, guess }) => (id && (!guessed || guess) ? id : []))).size
  Object.assign(node.dataset, {
    windows: String(new Set(pieces.flatMap(({ id }) => (id?.startsWith('window') ? id : []))).size),
    assumed: String(ids(true)),
    known: String(
      new Set(pieces.flatMap(({ id, guess }) => (id && /^(wall|window):/.test(id) && !guess ? id : []))).size
    ),
    ...(massing.garage ? { garage: '' } : {})
  })
  tidy()
  alive.add({ node, free: view.free })

  function draw() {
    cancelAnimationFrame(waiting)
    waiting = 0
    view.draw({
      azimuth,
      ...(tilt === undefined ? {} : { tilt }),
      sun,
      shut,
      ajar,
      colour: id => paint(id).colour,
      on: focused ? id => id === focused : lit
    })
    onDraw?.(view)
  }
  /** Several changes before the next image are one drawing. */
  const soon = () => (waiting ||= requestAnimationFrame(draw))
  const parts = onSelect ? buttonsOf(view) : []
  const buttons = parts.map(id =>
    h('button.part.unseen', {
      type: 'button',
      'data-id': id,
      onclick: (event: MouseEvent) => {
        event.stopPropagation()
        onSelect!(id)
      },
      onfocus: () => {
        focused = id
        soon()
      },
      onblur: () => {
        focused = undefined
        soon()
      }
    })
  )
  node.append(...buttons)
  const name = () => buttons.forEach((button, i) => button.setAttribute('aria-label', paint(parts[i]).label))

  function rotate(next: number, tell = true) {
    azimuth = next
    if (tell) onTurn(next)
    soon()
  }
  /** Eases a requested turn, unless the reader asked for less motion. */
  function turnTo(next: number) {
    target = next
    cancelAnimationFrame(turning)
    if (still()) return rotate(next)
    const from = azimuth,
      start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 420))
      rotate(from + (next - from) * (1 - (1 - t) ** 3))
      if (t < 1) turning = requestAnimationFrame(step)
    }
    turning = requestAnimationFrame(step)
  }
  /** The place of the pointer in the measures the model is drawn at. */
  function under(event: MouseEvent) {
    const box = view.canvas.getBoundingClientRect(),
      by = view.canvas.offsetWidth ? view.width() / box.width : 1
    return view.pick((event.clientX - box.left) * by, (event.clientY - box.top) * by)
  }
  surface.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || !event.isPrimary) return
    cancelAnimationFrame(turning)
    drag = { x: event.clientX, y: event.clientY, azimuth, pointer: event.pointerId }
  })
  surface.addEventListener('pointermove', event => {
    if (!drag) {
      if (event.pointerType !== 'touch') onHover(under(event), event)
      return
    }
    if (drag.pointer !== event.pointerId) return
    const dx = event.clientX - drag.x
    if (!drag.moved) {
      if (Math.hypot(dx, event.clientY - drag.y) < 5) return
      drag.moved = true
      surface.setPointerCapture(event.pointerId)
      surface.dataset.turning = ''
      onHover(undefined, event)
    }
    target = drag.azimuth + dx * 0.5
    rotate(target)
  })
  surface.addEventListener('pointerleave', event => onHover(undefined, event))
  for (const type of ['pointerup', 'pointercancel'] as const)
    surface.addEventListener(type, event => {
      if (drag?.pointer !== event.pointerId) return
      const { moved } = drag
      drag = undefined
      delete surface.dataset.turning
      // The click that follows a turn chooses nothing.
      if (moved) surface.addEventListener('click', stop, { capture: true, once: true })
      if (moved) setTimeout(() => surface.removeEventListener('click', stop, { capture: true }))
    })
  const stop = (event: Event) => event.stopPropagation()
  surface.addEventListener('click', event => {
    const id = under(event)
    if (!id || !onSelect) return
    event.stopPropagation()
    onSelect(id)
  })
  node.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    turnTo(target + (event.key === 'ArrowLeft' ? -15 : 15))
  })
  return {
    node: node as Element,
    veils: view.model.veils,
    /** The room of the picture, and that of the house in it. */
    size(W: number, H: number, box: Box, around?: number) {
      view.size(W, H, box, around)
      name()
      draw()
    },
    repaint() {
      name()
      soon()
    },
    /** Another moment: the sun, and the shutters and windows where they are known. */
    light(next: Sun, closed = 0, open = 0) {
      ;[sun, shut, ajar] = [next, closed, open]
      soon()
    },
    /** Draws a line around the parts that are pointed at elsewhere. */
    mark(on: ((id: string) => boolean) | undefined) {
      if (on === lit) return
      lit = on
      soon()
    },
    /** Takes the direction of another drawing of the same house, without a word back. */
    face(next: number) {
      cancelAnimationFrame(turning)
      target = next
      rotate(next, false)
    }
  }
}
/** The house in lines, in the same hands. */
function inLines(massing: Massing, { azimuth, paint, onHover, onSelect, onTurn, label }: Standing) {
  let drawn: ReturnType<typeof drawHouse> | undefined
  const node = h('div.house3d.inLines')
  return {
    node: node as Element,
    size(W: number, H: number, { x, y, width, height }: Box) {
      drawn = drawHouse(massing, {
        azimuth,
        size: [width, height],
        label,
        paint: id => ({ ...paint(id), selected: false }),
        ...(onHover ? { onHover } : {}),
        ...(onSelect ? { onSelect } : {}),
        onTurn: next => {
          azimuth = next
          onTurn(next)
        }
      })
      const share = (value: number, of: number) => (100 * value) / of + '%'
      Object.assign(drawn.svg.style, {
        left: share(x, W),
        top: share(y, H),
        width: share(width, W),
        height: share(height, H)
      })
      node.replaceChildren(drawn.svg)
    },
    veils: [],
    repaint: () => drawn?.repaint(),
    light() {},
    mark() {},
    face(next: number) {
      azimuth = next
      drawn?.face(next)
    }
  }
}
