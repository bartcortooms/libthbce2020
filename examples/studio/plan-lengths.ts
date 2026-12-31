// The lengths beside the walls of the plan. Each is a field that looks like a length on a drawing, and the tab key goes
// from one to the next round the house.
import { field } from './field.ts'
import { show } from './live.ts'
import { L } from './i18n.ts'
import { along, boxOf, ends, indexOf, known, lengthOf, metres, outward, setLength, thickOf } from './plan-house.ts'
import { cornersOf } from './plan-garage.ts'
import { pergolaCorners } from './plan-pergola.ts'
import { sunspaceCorners } from './plan-sunspace.ts'
import { beside, dial, frame, heart, openingsHere, placeDepth, spotOf } from './plan-sheet.ts'
import { attemptOwn, desk, goTo, seen, tried, triedValue } from './plan-state.ts'
import { wallName } from './plan-words.ts'
import type { Floor, XY } from './plan-house.ts'

/** Reads 8,40 or 8.4 or 8,40 m. */
export function typed(text: string) {
  const [digits] = text.replace(',', '.').match(/\d*\.?\d+/) ?? []
  return digits ? Number(digits) : undefined
}
interface Box {
  x0: number
  x1: number
  y0: number
  y1: number
}
export interface Label {
  id: string
  name: string
  x: number
  y: number
  upright: boolean
  value: number
  guess: boolean
  /** It lies over the inside of the house. */
  over: boolean
}
const long = 46,
  high = 24,
  /** From the outside face of a wall to the middle of its length. */
  away = 24
const around = (points: XY[], more = 0): Box => {
  const { x0, x1, y0, y1 } = boxOf(points)
  return { x0: x0 - more, x1: x1 + more, y0: y0 - more, y1: y1 + more }
}
const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
/** What a length may not hide: walls, doors that stand open, windows, the area, the north and the place of an opening. */
function obstacles(plan: Floor): Box[] {
  const [hx, hy] = spotOf(heart(plan)),
    { x, y } = dial(),
    here = openingsHere(plan),
    chosen = desk.chosen?.kind === 'opening' ? desk.chosen.id : undefined
  return [
    ...plan.pts.map((_, i) => {
      const spot = beside(plan, i)
      return around([spot(0, 0), spot(lengthOf(plan, i), thickOf(plan))])
    }),
    ...(desk.part && desk.chosen?.kind === 'wall' && !desk.pulled
      ? [
          around(
            [beside(plan, indexOf(plan, desk.chosen.id))((desk.part.from + desk.part.to) / 2, thickOf(plan) / 2)],
            18
          )
        ]
      : []),
    ...here.map(({ wall, at, w, kind }) => {
      const spot = beside(plan, indexOf(plan, wall))
      return around([spot(at, 0), spot(at + w, thickOf(plan) + (kind === 'door' ? w : 0))], 3)
    }),
    ...here
      .filter(({ id }) => id === chosen)
      .map(opening => {
        const i = indexOf(plan, opening.wall),
          spot = beside(plan, i),
          depth = placeDepth(plan, opening)
        return around([spot(0, depth), spot(lengthOf(plan, i), depth + 18 / frame.k)])
      }),
    ...(desk.upstairs
      ? []
      : [cornersOf(seen().plan), sunspaceCorners(seen().plan), ...pergolaCorners(seen().plan)]
    ).flatMap(corners => (corners ? [around(corners.map(spotOf))] : [])),
    { x0: hx - 48, x1: hx + 48, y0: hy - 16, y1: hy + 20 },
    { x0: x - 20, x1: x + 20, y0: y - 30, y1: y + 20 }
  ]
}
/** Every length at a free place near its wall. In a hollow corner it matters which of two comes first. */
export function labelsOf(plan: Floor): Label[] {
  const order = plan.pts.map((_, i) => i).sort((a, b) => lengthOf(plan, b) - lengthOf(plan, a)),
    [one, other] = [order, order.toReversed()].map(list => placed(plan, list))
  return other.cost < one.cost - 1e-6 ? other.labels : one.labels
}
/** One after the other: outside if there is room, else along the wall, else inside the house. */
function placed(plan: Floor, order: number[]) {
  const sure = known(plan),
    taken = obstacles(plan),
    labels: Label[] = []
  let total = 0
  for (const i of order) {
    const [a, b] = ends(plan, i).map(spotOf),
      o = outward(plan, i),
      t = along(plan, i),
      upright = Boolean(o[0]),
      // A length that is longer than its wall may slide past the end of it.
      wide = Math.max(28, lengthOf(plan, i) * frame.k - long) / 2,
      { id, joined } = plan.walls[i],
      within = -(thickOf(plan) * frame.k + 15),
      boxAt = (x: number, y: number): Box => {
        const [w, hgt] = upright ? [high, long] : [long, high]
        return { x0: x - w / 2, x1: x + w / 2, y0: y - hgt / 2, y1: y + hgt / 2 }
      },
      places = [joined ? within : away, joined ? away * 2 : within, away * 2].flatMap((off, k) =>
        [0, 0.5, -0.5, 1, -1].map(slide => {
          const x = (a[0] + b[0]) / 2 + o[0] * off + t[0] * slide * wide,
            y = (a[1] + b[1]) / 2 - o[1] * off - t[1] * slide * wide,
            box = boxAt(x, y),
            outside = Math.max(0, -box.x0, -box.y0, box.x1 - frame.W, box.y1 - frame.H),
            hidden = taken.reduce((sum, other) => sum + shared(box, other), 0)
          return { x, y, over: off < 0, box, cost: hidden * 10 + outside * 1000 + k * 8 + Math.abs(slide) * 4 }
        })
      ),
      { x, y, over, box, cost } = places.reduce((best, item) => (item.cost < best.cost - 1e-6 ? item : best))
    taken.push(box)
    total += cost
    labels[i] = { id, name: wallName(plan, i), x, y, upright, value: lengthOf(plan, i), guess: !sure[i], over }
  }
  return { labels, cost: total }
}

/** Gives a wall its length, from the field beside it or from the one of its panel. */
export function giveLength(id: string, wanted: number, field?: string) {
  const { floor } = seen(),
    now = lengthOf(floor, indexOf(floor, id))
  return attemptOwn(
    () => triedValue(now, wanted, value => tried(plan => setLength(plan, indexOf(plan, id), value))),
    field
  )
}

const nodeOf = (id: string | undefined) =>
  id === undefined ? null : (document.getElementById('plan-length-' + id) as HTMLInputElement | null)
/** The length of one wall. Enter goes on to the next. */
const lengthField = ({ id, name, x, y, upright, value, guess, over }: Label, next: string | undefined) =>
  field(
    'plan-length-' + id,
    {
      type: 'text',
      class: ['planLength', upright && 'upright', guess && 'guess', over && 'indoors'].filter(Boolean).join(' '),
      style: { left: x.toFixed(1) + 'px', top: y.toFixed(1) + 'px' },
      inputmode: 'decimal',
      enterkeyhint: 'next',
      autocomplete: 'off',
      'aria-label':
        name + L(', longueur en mètres', ', length in metres') + (guess ? L(', supposée', ', assumed') : ''),
      onfocus: (event: FocusEvent) => {
        // Why the length before was refused stays to be read.
        goTo({ chosen: { kind: 'wall', id }, refused: desk.refused })
        ;(event.target as HTMLInputElement).select()
      },
      onkeydown: (event: KeyboardEvent): void => {
        const node = event.target as HTMLInputElement
        if (event.key === 'Escape') {
          node.value = metres(value)
          return node.blur()
        }
        if (event.key !== 'Enter') return
        event.preventDefault()
        const after = nodeOf(next)
        desk.refused = undefined
        if (after) after.focus()
        else node.blur()
        // A length that was refused is asked again.
        if (desk.refused) node.focus()
      }
    },
    {
      value: metres(value),
      take(text) {
        const wanted = typed(text)
        if (wanted === undefined)
          return goTo({
            refused: L('Tapez une longueur en mètres, par exemple 8,40.', 'Type a length in metres, for example 8.40.')
          })
        return giveLength(id, wanted)
      }
    }
  )
/** The fields stay in place while the house changes, so the cursor goes from one wall to the next. */
export function putLengths(host: HTMLElement) {
  const list = desk.walk ? [] : labelsOf(seen().floor)
  show(
    host,
    list.map((label, i) => lengthField(label, list[i + 1]?.id))
  )
}
