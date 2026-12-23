// The heat balance drawn on the house itself: what comes in on one side, what leaves on the other, every band
// on one scale. The needs that Bbio counts are strong, everything the house does by itself is pale.
import { inspectDrawing } from '../../dist/index.js'
import { h, s, tooltip } from './dom.ts'
import { L, n, signed } from './i18n.ts'
import { tally, over, pathNames, periods } from './budget.ts'
import { drawHouse } from './house3d.ts'
import { measure } from './house-scene.ts'
import { massing } from './model.ts'
import { heat, css, palette } from './color.ts'
import { within } from './screen.ts'
import { animate, ease, spread, text } from './tools.ts'
import type { NeedRun, Run } from './types.ts'
import type { Drawing, HeatBudgetLine } from '../../dist/index.js'
import type { Path } from './budget.ts'
import type { Massing } from './model.ts'
import type { Colour } from './color.ts'
import type { Offered } from './options.ts'

type Side = 'left' | 'right'
/** What crosses a side of the house in kWh, and its place across the picture: beside the house and against it. */
interface Stream {
  id: Path
  value: number
  size: number
  room: number
  at: number
  inner: number
}
/** Signed kWh by path. */
type Balance = Partial<Record<string, number>>
/** What the drawing of a house needs: its shape, and the budget lines and area behind each part. */
interface Plan {
  shape: Massing
  parts: Record<string, { list: HeatBudgetLine[]; area: number }>
}

const order: Record<Side, Path[]> = {
  left: ['sun', 'opaque', 'internal', 'storage', 'air', 'walls', 'roof', 'floor', 'windows', 'bridges', 'heating'],
  right: ['roof', 'air', 'windows', 'walls', 'bridges', 'floor', 'opaque', 'sun', 'internal', 'storage', 'cooling']
}
const tones: Partial<Record<Path, Colour>> = {
  sun: 'flow-sun',
  opaque: 'flow-opaque',
  internal: 'flow-people',
  storage: 'flow-mass',
  heating: 'heating',
  cooling: 'cooling'
}
/** The setting behind a part of the picture. */
const settings: Partial<Record<Path, Offered>> = {
  walls: 'wall',
  roof: 'roof',
  windows: 'glass',
  air: 'q4',
  sun: 'bay',
  cooling: 'open',
  storage: 'inertia'
}

/** Signed kWh by path for a set of months. */
export const balance = (run: NeedRun, months: number[]): Balance =>
  Object.fromEntries(tally(run.report.heatBudget, months).map(({ id, value }) => [id, value]))

const plans = new WeakMap<Run, Plan | undefined>()
/** Areas and budget lines behind each part of the drawing. Undefined when the declaration has no plan to draw. */
function planOf(run: NeedRun) {
  if (!plans.has(run)) plans.set(run, readPlan(run))
  return plans.get(run)
}
function readPlan(run: NeedRun): Plan | undefined {
  const shape = massing(run.house)
  if (!shape) return
  const lines = (...kinds: HeatBudgetLine['component'][]) =>
      run.report.heatBudget.lines.filter(line => kinds.includes(line.component)),
    parts: Plan['parts'] = {}
  const put = (id: string, list: HeatBudgetLine[], area: number) => {
    if (list.length && area > 0) parts[id] = { list, area }
  }
  const plan = shape.schematic ? undefined : inspectDrawing(run.house as Drawing)
  if (plan && plan.status !== 'ready') return { shape, parts }
  const areas: { roof: number; floor: number; walls?: number[] } = plan
    ? { roof: plan.surfaces.roofOrCeilingM2, floor: plan.surfaces.groundFloorM2 }
    : measure(shape)
  const partial = plan?.geometry.kind === 'PARTIAL_UPPER_STOREY'
  if (!partial)
    shape.faces.forEach((face, edge) => {
      // Stacked storeys share one footprint: the wall of a side is the walls of every storey on it.
      const faces = plan?.geometry.faces.filter((_, i) => i % shape.faces.length === edge),
        keys = faces ? faces.map(item => item.id) : ['wall-' + face]
      put(
        'wall:' + edge,
        lines('wall').filter(line => keys.some(key => line.componentId === run.house.id + '-part-' + key)),
        faces ? faces.reduce((acc, item) => acc + item.netLossAreaM2, 0) : areas.walls![edge]
      )
    })
  const panes = lines('window', 'vr-box'),
    glass = shape.windows.reduce((acc, bay) => acc + bay.areaM2, 0)
  // Where the budget counts every window together, each shows their mean, and says so.
  if (panes.every(line => line.bayIndex !== undefined))
    for (const bay of shape.windows)
      put(
        'window:' + bay.index,
        panes.filter(line => line.bayIndex === bay.index),
        bay.areaM2
      )
  else put('window', panes, glass)
  put('roof', lines('roof'), areas.roof)
  put('floor', lines('floor'), areas.floor)
  return { shape, parts }
}
const density = (plan: Plan | undefined, months: number[]): Record<string, number> =>
  Object.fromEntries(
    Object.entries(plan?.parts ?? {}).map(([id, { list, area }]) => [
      id,
      list.reduce((acc, line) => acc + over(line, months), 0) / area
    ])
  )
const partOf = (id: string): Path =>
  id.startsWith('wall') ? 'walls' : id.startsWith('window') ? 'windows' : id.startsWith('roof') ? 'roof' : 'floor'
const sourceOf = (values: Record<string, number>, id: string) =>
  id in values ? id : id.startsWith('window') ? 'window' : id.startsWith('roof') ? 'roof' : id

/** The longest names, where their column is narrow. */
const briefNames = (open: boolean): Partial<Record<Path, string>> => ({
  bridges: L('Jonctions', 'Junctions'),
  ...(open ? { air: L('Air et ouvertures', 'Air and openings') } : {})
})

let azimuth = -34
export function flowPicture({
  W,
  narrow,
  onPick,
  canPick
}: {
  /** The width there is. Words and columns of words keep their size, the house and the bands take the rest. */
  W: number
  narrow: boolean
  onPick: (key: Offered) => void
  canPick: (key: Offered | undefined) => boolean
}) {
  const tight = !narrow && W < 960,
    H = Math.round(narrow ? 362 + within(0, (W - 400) * 0.3, 50) : within(324, W * 0.3236, 460)),
    across = narrow ? W : H
  const svg = s('svg.flow', { viewBox: `0 0 ${W} ${H}`, role: 'group', style: { 'max-width': W + 'px' } })
  const pt = (a: number, c: number) => (narrow ? c.toFixed(1) + ' ' + a.toFixed(1) : a.toFixed(1) + ' ' + c.toFixed(1))
  const from = narrow ? 50 : tight ? 190 : 218,
    to = narrow ? H - 71 : W - (tight ? 204 : 234),
    mid = (from + to) / 2 + (narrow ? 3 : 6),
    tip = narrow ? 9 : 12
  const bands = s('g'),
    labels = s('g'),
    top = s('g')
  // Behind the house the flows fade out, so a long thin house does not show where they meet.
  const tall = narrow ? H - 199 : Math.min(H * 0.77, (to - from) * 0.66 * 0.659),
    house = {
      width: tall * 1.518,
      height: tall,
      x: narrow ? (W - tall * 1.518) / 2 : mid - tall * 0.759,
      y: mid - tall / 2
    }
  if (!narrow) house.y = (H - tall) / 2 + 11
  const reach = tall * (narrow ? 0.28 : 0.35),
    stop0 = (offset: number, light?: boolean) => s('stop', { offset, 'stop-color': light ? 'white' : 'black' }),
    near = mid - reach,
    far = mid + reach
  svg.append(
    s(
      'defs',
      s(
        'linearGradient',
        {
          id: 'meeting',
          gradientUnits: 'userSpaceOnUse',
          x1: narrow ? 0 : near,
          x2: narrow ? 0 : far,
          y1: narrow ? near : 0,
          y2: narrow ? far : 0
        },
        stop0(0, true),
        stop0(0.45),
        stop0(0.55),
        stop0(1, true)
      ),
      s(
        'mask',
        { id: 'behind', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H },
        s('rect', { width: W, height: H, fill: 'url(#meeting)' })
      )
    )
  )
  bands.setAttribute('mask', 'url(#behind)')
  svg.append(bands, top, labels)
  let run: NeedRun,
    plan: Plan | undefined,
    months: number[] = [],
    before: Balance | undefined,
    current: Balance = {},
    target: Balance = {},
    stop: (() => void) | undefined,
    scale: { least: number; sum: number; k: number; wider: number },
    lit: Path | undefined,
    dens: Record<string, number>,
    densMax: number,
    drawing: ReturnType<typeof drawHouse> | undefined,
    growing = false
  const open = () => !(months.length === 7 && months.join() === periods()[0][2].join())
  const pick = (part: Path) => {
    const key = settings[part]
    if (key && canPick(key)) onPick(key)
  }

  function mount() {
    drawing = undefined
    if (!plan) {
      // A study without a plan has areas, but nothing says where its walls stand.
      const [w, tall] = narrow ? [190, 108] : [300, 168],
        x = (W - w) / 2,
        y = (H - tall) / 2 + (narrow ? 0 : 6)
      top.replaceChildren(
        s('rect.noPlan', { x, y, width: w, height: tall, rx: 6 }),
        ...(narrow
          ? [
              L('Cette étude donne des surfaces,', 'This study gives areas,'),
              L('pas de plan : la maison', 'no plan: the house'),
              L('ne peut pas être dessinée.', 'cannot be drawn.')
            ]
          : [
              L('Cette étude donne des surfaces, pas de plan :', 'This study gives areas, not a plan:'),
              L('la maison ne peut pas être dessinée.', 'the house cannot be drawn.'),
              L('Les flux, eux, sont les siens.', 'The flows are its own.')
            ]
        ).map((line, i) => text(W / 2, y + tall / 2 - 14 + i * 19, line, 'val', 'middle'))
      )
      return
    }
    drawing = drawHouse(plan.shape, {
      azimuth,
      size: [house.width, house.height],
      label: L(
        'La maison. Flèches gauche et droite pour la tourner, Entrée sur une paroi pour la changer.',
        'The house. Left and right arrows turn it, Enter on a part changes it.'
      ),
      paint(id) {
        const value = dens[sourceOf(dens, id)]
        return {
          label:
            pathNames(false, false)[partOf(id)] +
            (value === undefined ? '' : ', ' + n(value, 0) + L(' kWh perdus par m²', ' kWh lost per m²')),
          colour: value === undefined ? palette.raised : css(heat(0.06 + (0.8 * Math.max(0, value)) / densMax)),
          selected: false
        }
      },
      onHover(id, event) {
        if (!id) {
          light()
          return tooltip(event)
        }
        const part = partOf(id),
          source = sourceOf(dens, id),
          value = dens[source]
        light(part)
        const area = plan!.parts[source]?.area,
          key = settings[part]
        const u = ['wall', 'glass', 'roof'].includes(key!) && canPick(key) ? (run.inputs[key!] as number) : undefined
        tooltip(
          event,
          h(
            'div',
            h('b', pathNames(false, false)[part]),
            area
              ? h(
                  'div',
                  n(area, 2) + ' m²',
                  u === undefined ? '' : (key === 'glass' ? ' · Uw ' : ' · U ') + n(u, 2) + ' W/(m²·K)'
                )
              : null,
            value === undefined ? null : h('div', n(value, 0) + L(' kWh perdus par m²', ' kWh lost per m²')),
            source === 'window' ? h('div.muted', L('moyenne de toutes les fenêtres', 'mean of all the windows')) : null,
            canPick(settings[part]) ? h('div.muted', L('Cliquez pour changer', 'Click to change')) : null
          )
        )
      },
      onSelect: id => pick(partOf(id)),
      onTurn: next => {
        azimuth = next
      }
    })
    for (const [key, value] of Object.entries(house)) drawing.svg.setAttribute(key, String(value))
    top.replaceChildren(drawing.svg)
  }
  function light(part?: Path) {
    if (part === lit) return
    lit = part
    svg.classList.toggle('lit', Boolean(part))
    svg
      .querySelectorAll<SVGElement>('[data-part]')
      .forEach(node => node.classList.toggle('on', node.dataset.part === part))
  }
  function paint(values: Balance) {
    const words = tight ? { ...pathNames(false, open()), ...briefNames(open()) } : pathNames(narrow, open()),
      full = pathNames(false, open()),
      sides: Record<Side, Stream[]> = { left: [], right: [] }
    for (const side of ['left', 'right'] as const)
      for (const id of order[side]) {
        const value = Math.max(0, side === 'left' ? (values[id] ?? 0) : -(values[id] ?? 0))
        if (value > scale.least)
          sides[side].push({
            id,
            value,
            size: value * scale.k,
            room: 0
          } as Stream)
      }
    bands.replaceChildren()
    labels.replaceChildren()
    for (const [side, list] of Object.entries(sides)) {
      const left = side === 'left',
        whole = list.reduce((acc, item) => acc + item.size, 0)
      if (narrow) for (const item of list) item.room = Math.max((W - 4) / Math.max(list.length, 5), item.size + 4)
      else for (const item of list) item.room = Math.max(Math.min(38, (H - 6) / list.length), item.size + 6)
      let inner = (narrow ? W / 2 : H / 2 + 8) - whole / 2,
        outer = (across - list.reduce((acc, item) => acc + item.room, 0)) / 2
      for (const item of list) {
        item.at = Math.max(item.room / 2, outer + item.room / 2)
        outer += item.room
        item.inner = inner
        inner += item.size
      }
      spread(list, 2, across - 2)
      const close = narrow && list.length > 6
      list.forEach((item, rank) => {
        const strong = item.id === 'heating' || item.id === 'cooling',
          w = item.size,
          c0 = item.at - w / 2,
          c1 = item.inner
        const [a, b] = left ? [from, mid] : [mid, to],
          [y0, y1] = left ? [c0, c1] : [c1, c0],
          m = a + (b - a) * (left ? 0.5 : 0.62)
        const end = left ? '' : `L${pt(b + Math.min(tip, 4 + w / 2), y1 + w / 2)}`,
          part = settings[item.id],
          act = part && canPick(part)
        const node = s(
          'g.stream' + (strong ? '.strong' : '') + (act ? '.act' : ''),
          { 'data-part': item.id },
          s('path', {
            fill: palette[tones[item.id] ?? 'flow-loss'],
            d: `M${pt(a, y0)}C${pt(m, y0)} ${pt(m, y1)} ${pt(b, y1)}${end}L${pt(b, y1 + w)}C${pt(m, y1 + w)} ${pt(m, y0 + w)} ${pt(a, y0 + w)}Z`
          })
        )
        node.addEventListener('pointerenter', () => light(item.id))
        node.addEventListener('pointermove', event =>
          tooltip(
            event,
            h(
              'div',
              h('b', full[item.id]),
              h(
                'div',
                n(item.value, 0) +
                  ' kWh · ' +
                  n((100 * item.value) / scale.sum, 0) +
                  L(' % de la chaleur échangée', '% of the heat exchanged')
              )
            )
          )
        )
        node.addEventListener('pointerleave', event => {
          light()
          tooltip(event)
        })
        if (act) node.addEventListener('click', () => pick(item.id))
        bands.append(node)
        const change =
          before && !growing
            ? item.value - (left ? Math.max(0, before[item.id] ?? 0) : Math.max(0, -(before[item.id] ?? 0)))
            : 0
        const label = s('g.name' + (strong ? '.strong' : ''), { 'data-part': item.id }),
          value = n(item.value, 0) + (narrow ? '' : ' kWh')
        const entering = left && ['air', 'walls', 'roof', 'floor', 'windows', 'bridges'].includes(item.id),
          leaving = !left && ['sun', 'internal'].includes(item.id)
        if (narrow) {
          // When many names share a phone's width, every other one steps up a line.
          const x = Math.min(W - 26, Math.max(26, item.at)),
            y = left ? 14 : H - 45,
            up = close && rank % 2 ? (left ? 0 : 13) : 0
          if (!(close && item.size < 3 && rank % 2))
            label.append(
              text(x, y + up, words[item.id], 'word', 'middle'),
              text(x, y + 14 + up, value, 'val', 'middle'),
              Math.abs(change) >= 1 ? text(x, y + 28 + up, signed(change, 0), 'change', 'middle') : ''
            )
        } else {
          const x = left ? from - 12 : to + 22,
            anchor = left ? 'end' : 'start'
          label.append(
            text(
              x,
              item.at - 2,
              words[item.id] + (entering ? L(' (entre)', ' (coming in)') : leaving ? L(' (sort)', ' (going out)') : ''),
              'word',
              anchor
            ),
            s(
              'text.val',
              { x, y: item.at + 14, 'text-anchor': anchor },
              value,
              Math.abs(change) >= 1 ? s('tspan.change', { dx: 7 }, signed(change, 0)) : ''
            )
          )
        }
        labels.append(label)
      })
    }
    const say = (list: Stream[]) => list.map(item => full[item.id] + ' ' + n(item.value, 0) + ' kWh').join(', ')
    svg.setAttribute(
      'aria-label',
      L('Bilan de chaleur. Entre : ', 'Heat balance. Comes in: ') +
        say(sides.left) +
        L('. Sort : ', '. Goes out: ') +
        say(sides.right) +
        '.'
    )
  }
  const blend = (a: Balance, b: Balance, t: number) =>
    Object.fromEntries(
      [...new Set([...Object.keys(a), ...Object.keys(b)])].map(id => [
        id,
        (a[id] ?? 0) + ((b[id] ?? 0) - (a[id] ?? 0)) * t
      ])
    )
  const incoming = (values: Balance) =>
    Object.values(values).reduce<number>((acc, value) => acc + Math.max(0, value!), 0)

  return {
    svg,
    hasPlan: () => Boolean(plan),
    /** Shows a house over some months. `reference` is the starting house, `others` share its scale. */
    show(next: NeedRun, nextMonths: number[], reference: NeedRun | undefined, others: NeedRun[] = []) {
      const sameMonths = String(months) === String(nextMonths),
        oldPlan = plan && JSON.stringify(plan.shape),
        known = Boolean(run)
      run = next
      months = nextMonths
      plan = planOf(next)
      growing = false
      const houses = [next, ...others],
        all = houses.map(item => balance(item, months)),
        most = (spans: number[][]) =>
          Math.max(1e-6, ...houses.flatMap(item => spans.map(span => incoming(balance(item, span))))),
        darkest = (spans: number[][]) =>
          Math.max(1e-6, ...houses.flatMap(item => spans.flatMap(span => Object.values(density(planOf(item), span)))))
      // The year and its seasons share one scale, so they compare by eye. A month would be a thread on it: the months
      // have a wider scale of their own, by a whole number that the picture gives.
      const seasons = periods().map(([, , list]) => list),
        singles = Array.from({ length: 12 }, (_, month) => [month]),
        alone = months.length === 1,
        total = most(seasons),
        wider = alone ? Math.max(1, Math.floor(total / most(singles))) : 1
      scale = {
        least: 0.004 * Math.max(...all.map(incoming)),
        sum: Math.max(1e-6, incoming(all[0])),
        k: ((narrow ? Math.min(210, W * 0.42) : H * 0.494) / total) * wider,
        wider
      }
      dens = density(plan, months)
      densMax = darkest(alone ? singles : seasons)
      before = reference ? balance(reference, months) : undefined
      target = all[0]
      if (!known || oldPlan !== (plan && JSON.stringify(plan.shape))) mount()
      else drawing?.repaint()
      stop?.()
      if (!Object.keys(current).length || !sameMonths) {
        current = target
        paint(current)
        return
      }
      const start = current
      stop = animate(700, t => {
        current = blend(start, target, ease(t))
        paint(current)
      })
    },
    /** The year adding up: finished months plus the elapsed share of the running one. */
    grow(month: number, share: number) {
      stop?.()
      growing = true
      const done = balance(
          run,
          Array.from({ length: month }, (_, i) => i)
        ),
        running = balance(run, [month])
      current = Object.fromEntries(Object.keys(target).map(id => [id, (done[id] ?? 0) + (running[id] ?? 0) * share]))
      paint(current)
    },
    /** What the colours of the house mean: the darkest value, absent when no part can be coloured. */
    top: () => (Object.keys(dens ?? {}).length ? densMax : undefined),
    /** How many times wider than those of the year the bands are drawn. */
    wider: () => scale.wider
  }
}
