// The house on the picture: drag to turn it around its vertical axis, point at a part, choose it.
import { s } from './dom.ts'
import { scene as closed } from './house-scene.ts'
import { still } from './screen.ts'
import type { Massing } from './model.ts'

/** How a part looks at this moment. */
interface Style {
  colour: string
  label: string
  selected: boolean
}
interface HouseView {
  azimuth: number
  /** Its room on the screen, in pixels. */
  size: [width: number, height: number]
  paint: (id: string) => Style
  onHover: (id: string | undefined, event: PointerEvent) => void
  onSelect: (id: string) => void
  onTurn: (azimuth: number) => void
  label: string
  /** Draws the house: closed from outside when it is not given. */
  scene?: (...view: Parameters<typeof closed>) => Pick<ReturnType<typeof closed>, 'viewBox' | 'nodes' | 'groups'>
}

let instances = 0

/** Keep the SVG itself mounted during a drag. Hour changes repaint the existing
 * groups, so the timeline also works while a keyboard user is on a window. */
export function drawHouse(
  massing: Massing,
  { azimuth, size, paint, onHover, onSelect, onTurn, label, scene = closed }: HouseView
) {
  const uid = 'h3d' + ++instances
  const svg = s('svg.house3d', { role: 'group', 'aria-label': label, tabindex: 0 })
  let drag:
      { x: number; y: number; azimuth: number; id: string | undefined; pointer: number; moved?: boolean } | undefined,
    frame: number,
    target = azimuth,
    follows = false
  const repaint = () => {
    for (const node of svg.querySelectorAll<SVGElement>('.el')) {
      const style = paint(node.dataset.id!)
      node.style.setProperty('--element-colour', style.colour)
      node.setAttribute('aria-label', style.label)
      node.setAttribute('aria-pressed', String(style.selected))
    }
  }
  function rotate(next: number) {
    const active = document.activeElement as HTMLElement
    const focused = svg.contains(active) && active.dataset.id
    azimuth = next
    if (!follows) onTurn(next)
    const { viewBox, nodes, groups } = scene(massing, next, uid, size)
    svg.setAttribute('viewBox', viewBox)
    for (const node of groups) {
      const id = node.dataset.id!
      // A part drawn in two pieces is one button.
      if (node.dataset.again === undefined) {
        node.setAttribute('role', 'button')
        node.setAttribute('tabindex', '0')
      }
      const hover = (event: PointerEvent) => {
        if (!drag && event.pointerType !== 'touch') onHover(id, event)
      }
      node.addEventListener('pointerenter', hover)
      node.addEventListener('pointermove', hover)
      node.addEventListener('pointerleave', event => onHover(undefined, event))
      // Assistive technology may dispatch a click without a preceding pointer.
      node.addEventListener('click', event => {
        if (event.detail === 0) onSelect(id)
      })
    }
    svg.replaceChildren(...nodes)
    repaint()
    if (focused) (groups.find(node => node.dataset.id === focused) ?? svg).focus({ preventScroll: true })
  }
  // Ease a requested turn unless the reader asked for less motion.
  function turnTo(next: number) {
    target = next
    cancelAnimationFrame(frame)
    if (still()) return rotate(next)
    const from = azimuth,
      start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 420)
      rotate(from + (next - from) * (1 - (1 - t) ** 3))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }
  svg.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || !event.isPrimary) return
    cancelAnimationFrame(frame)
    drag = {
      x: event.clientX,
      y: event.clientY,
      azimuth,
      id: (event.target as Element).closest?.<SVGElement>('[data-id]')?.dataset.id,
      pointer: event.pointerId
    }
    svg.setPointerCapture(event.pointerId)
    onHover(undefined, event)
  })
  svg.addEventListener('pointermove', event => {
    if (drag?.pointer !== event.pointerId) return
    const dx = event.clientX - drag.x
    if (!drag.moved && Math.hypot(dx, event.clientY - drag.y) < 5) return
    drag.moved = true
    target = drag.azimuth + dx * 0.5
    rotate(target)
  })
  const stop = (event: PointerEvent) => {
    if (drag?.pointer !== event.pointerId) return
    if (event.type === 'pointerup' && !drag!.moved && drag!.id) onSelect(drag!.id)
    drag = undefined
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) svg.addEventListener(type, stop)
  svg.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      turnTo(target + (event.key === 'ArrowLeft' ? -15 : 15))
    } else if ((event.target as SVGElement).dataset.id && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      onSelect((event.target as SVGElement).dataset.id!)
    }
  })
  rotate(azimuth)
  return {
    svg,
    repaint,
    /** Takes the direction of another drawing of the same house, without a word back. */
    face(next: number) {
      cancelAnimationFrame(frame)
      target = next
      follows = true
      rotate(next)
      follows = false
    },
    rotateBy: (degrees: number) => turnTo(target + degrees),
    reveal(edge: number) {
      const points = massing.footprint,
        a = points[edge],
        b = points[(edge + 1) % points.length]
      const direction = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
      // The shortest way round to the face, so a click in the list never spins the house.
      const goal = (massing.rotation ?? 0) - direction - 20
      turnTo(azimuth + ((((goal - azimuth) % 360) + 540) % 360) - 180)
    }
  }
}
