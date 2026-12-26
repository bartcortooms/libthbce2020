// The house at one hour, as on a heliodon: the lamp of an architect that goes round a scale model, to see where the sun
// comes in. The sun stands where it stood in the calculation, the shutters are as far down as the calculation has them.
// The shadows are those of a clear sky: how much sun there was is in the charts beside it.
import { cardOf } from './colours.ts'
import { Vector3 } from 'three'
import { fill, h, s } from './dom.ts'
import { L, n } from './i18n.ts'
import { palette } from './color.ts'
import { pathOf, sunAt } from './daylight.ts'
import { facing, turnAll } from './flow.ts'
import { planOf } from './losses.ts'
import { hasModel, shades, wayTo } from './model-view.ts'
import { still } from './screen.ts'
import { standHouse } from './standing.ts'
import { around as wrap, legal, startOf } from './tools.ts'
import type { Veil } from './model-parts.ts'
import type { ModelView, Sun } from './model-view.ts'
import type { NeedRun, Run, Series } from './types.ts'

/** The dome of the sun, in times the reach of the house. */
const dome = 1.42
/** The corners of the wind, from the south to the west. */
const winds = () =>
  L(
    ['sud', 'sud-ouest', 'ouest', 'nord-ouest', 'nord', 'nord-est', 'est', 'sud-est'],
    ['south', 'south-west', 'west', 'north-west', 'north', 'north-east', 'east', 'south-east']
  )
const windOf = (from: number) => winds()[((Math.round(from / 45) % 8) + 8) % 8]
/** The share of the windows behind a shutter, hour by hour, in the year of the figure on screen. */
const shutOf = (run: Run, warm: boolean): Series | undefined =>
  (warm ? run.curves.summer?.shut : undefined) ?? run.curves.need?.shut ?? run.curves.summer?.shut

/** How far the windows are open, hour by hour: the area that is open, against the most of that year. */
function openOf(run: Run, warm: boolean) {
  const area = (warm ? run.curves.summer?.opening : undefined) ?? run.curves.need?.opening,
    most = area ? Math.max(...area) : 0
  return area && most > 0 ? { area, most } : undefined
}
interface Near {
  veils: readonly Veil[]
  joined: boolean
  /** The area of the windows that is open, in m², where the calculation opens any. */
  open: number | undefined
}
function wordsOf([height, from, hour]: Sun, shut: number, hasShutters: boolean, near: Near) {
  const up = height > 0.5,
    share = Math.round(100 * shut)
  const sun = up
    ? L(`Soleil à ${n(height, 0)}° de haut, au ${windOf(from)}`, `Sun ${n(height, 0)}° high, in the ${windOf(from)}`)
        .replace('au est', 'à l’est')
        .replace('au ouest', 'à l’ouest')
    : L('Le soleil est couché', 'The sun is down')
  const shutters = !hasShutters
    ? ''
    : share < 1
      ? L('Volets ouverts', 'Shutters open')
      : share > 98
        ? L('Volets fermés', 'Shutters closed')
        : L(`Volets fermés à ${share}\u00a0%`, `Shutters ${share}% closed`)
  const windows =
    near.open === undefined
      ? ''
      : near.open < 0.05
        ? L('Fenêtres fermées', 'Windows shut')
        : L(`Fenêtres ouvertes sur ${n(near.open, 1)}\u00a0m²`, `Windows open over ${n(near.open, 1)} m²`)
  // What the drawing leaves out, as long as there is a sun to hide.
  return [
    sun,
    up ? aroundWords(near.veils, near.joined, hour) : '',
    [shutters, windows, up ? L('Nuages non dessinés', 'Clouds not drawn') : ''].filter(Boolean).join('. ')
  ].filter(Boolean)
}

/** What the marks on the horizon and beside the house are. */
function aroundWords(veils: readonly Veil[], joined: boolean, hour?: number) {
  const houses = veils.filter(({ leaves }) => !leaves).length,
    trees = veils.find(({ leaves }) => leaves)
  return [
    houses > 1
      ? L('Arcs gris : maisons voisines', 'Grey arcs: houses nearby')
      : houses
        ? L('Arc gris : maison voisine', 'Grey arc: a house nearby')
        : '',
    !trees
      ? ''
      : shades(trees, hour)
        ? L('Points : arbres', 'Dots: trees')
        : L('Points vides : arbres sans feuilles, sans ombre', 'Open dots: bare trees, no shade'),
    joined ? L('Traits fins : maison accolée', 'Thin lines: the joined house') : ''
  ]
    .filter(Boolean)
    .join('. ')
}

interface Asked {
  run: Run
  W: number
  H: number
  hour: number
  /** The year of summer comfort, and not the typical one. */
  warm: boolean
  /** The rows the sun goes through when the days are played. */
  rows: { from: number; to: number }
  /** Tells the chart beside it which hour is on screen. */
  onHour: (row: number | undefined) => void
}
/** A mark on the horizon where something stands before a side: an arc for a house, dots for trees, open ones when bare. */
function markOf(view: ModelView, i: number, place: (way: Vector3) => number[], hour: number) {
  const veil = view.model.veils[i],
    way = view.ways[i],
    middle = (Math.atan2(-way.x, -way.y) * 180) / Math.PI,
    spots = Array.from({ length: 11 }, (_, k) => place(wayTo([0, middle + k * 7 - 35])))
  if (!veil.leaves) return [s('path.nearby', { d: line(spots) })]
  return spots.map(([cx, cy]) => s('circle.' + (shades(veil, hour) ? 'nearby' : 'nearby.bare'), { cx, cy, r: 2.6 }))
}
const line = (spots: number[][]) =>
  spots.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join('')
let kept: { key: string; made: ReturnType<typeof build> } | undefined
/** One model stays on screen from one hour to the next, so that the sun goes on from where it was. */
export function heliodon(asked: Asked) {
  const { run, W, H, warm } = asked,
    shape = planOf(run as NeedRun)?.shape
  if (!shape || !hasModel()) return
  const key = JSON.stringify([shape, W, H, warm, L('fr', 'en')])
  if (kept?.key !== key) kept = { key, made: build(asked) }
  kept.made.show(asked)
  return { node: kept.made.node, point: kept.made.point }
}
function build({ run: first, warm, W, H }: Asked) {
  // No heat is shown here, and so no junctions.
  const shape = { ...planOf(first as NeedRun)!.shape!, seams: {}, opens: true },
    back = s('g'),
    front = s('g'),
    layer = (inside: SVGElement) => s('svg.sunway', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, inside),
    room = h('div.heliodonRoom', { style: { 'aspect-ratio': `${W} / ${H}` } }),
    words = h('span'),
    // The longest words it can say keep their room, so that night and day move nothing.
    longest = h('span.longest', { 'aria-hidden': 'true' }),
    play = h('button.play', { type: 'button', onclick: () => (stop ? pause() : start()) }),
    node = h(
      'figure.heliodon',
      { style: { 'max-width': W + 'px' } },
      room,
      h('figcaption', h('span.sunWords', words, longest), play)
    )
  let asked: Asked,
    shut: Series | undefined,
    ajar = openOf(first, warm),
    /** The hour on screen, in hours of the year. It can lie between two. */
    now = NaN,
    day = NaN,
    path: Sun[] = [],
    frame = 0,
    stop: (() => void) | undefined
  const house = standHouse(shape, {
    azimuth: facing(),
    tilt: 33,
    sun: [40, 0],
    surface: room,
    label: L(
      'La maison sous le soleil de cette heure. Flèches gauche et droite pour la tourner.',
      'The house under the sun of this hour. Left and right arrows turn it.'
    ),
    paint: id => ({ label: '', colour: palette[id.startsWith('window') ? 'pane' : cardOf(id, shape)] }),
    onTurn: turnAll,
    onDraw: around
  })
  room.append(layer(back), house.node, layer(front))
  /** The circle of the horizon with its four corners, the way of the sun over the day, and the sun on it. */
  function around(view: ModelView) {
    const reach = view.model.radius * dome,
      place = (way: Vector3, by = reach) => view.spot(way.clone().multiplyScalar(by)),
      ring = Array.from({ length: 73 }, (_, i) => place(wayTo([0, i * 5])))
    const corners = [
      [0, 'S'],
      [90, L('O', 'W')],
      [180, 'N'],
      [270, 'E']
    ] as const
    const sun = sunAt(asked.run, now)
    back.replaceChildren(
      s('path.horizon', { d: line(ring) + 'Z' }),
      ...view.model.veils.flatMap((_, i) => markOf(view, i, place, now)),
      ...corners.map(([from, name]) => {
        const [x, y] = place(wayTo([0, from]), reach * 1.09)
        return s('text.corner', { x, y: y + 4, 'text-anchor': 'middle' }, name)
      }),
      s('path.way', { d: line(path.map(item => place(wayTo(item)))) })
    )
    front.replaceChildren()
    if (sun[0] <= 0) return
    const at = wayTo(sun).multiplyScalar(reach),
      [x, y] = view.spot(at),
      mark = s('circle.sunAt', { cx: x, cy: y, r: 6 })
    ;(view.hidden(at) ? back : front).append(mark)
  }
  const said = (sun: Sun, closed: number, open?: number) =>
    wordsOf(sun, closed, Boolean(shape.shutters), {
      open,
      veils: house.veils,
      joined: Boolean(shape.beside?.length)
    }).map(item => h('span', item))
  /** The sun high in the north-west, in winter and in summer: with bare trees and with leaves. */
  const sizes = () => fill(longest, ...[0, 4380].map(hour => h('span', said([88, 135, hour], 0.88, ajar?.most))))
  /** Sets the sun and the shutters to a moment, between two hours as well. */
  function set(at: number) {
    now = at
    const whole = Math.floor(at),
      part = at - whole,
      [today] = legal(wrap(Math.round(at)))
    if (today !== day) {
      day = today
      path = pathOf(asked.run, day)
    }
    const closed = shut ? shut[wrap(whole)] * (1 - part) + shut[wrap(whole + 1)] * part : 0
    const between = (list: Series) => list[wrap(whole)] * (1 - part) + list[wrap(whole + 1)] * part
    house.light(sunAt(asked.run, at - 0.5), closed, ajar ? between(ajar.area) / ajar.most : 0)
    const row = wrap(Math.round(at))
    fill(words, said(sunAt(asked.run, row - 0.5), shut?.[row] ?? 0, ajar?.area[row]))
  }
  /** Goes to an hour. The light sweeps there when it is near. */
  function sweep(to: number) {
    cancelAnimationFrame(frame)
    const from = now
    if (still() || !Number.isFinite(from) || Math.abs(to - from) > 80) return set(to)
    const start = performance.now(),
      long = Math.min(520, 160 + 30 * Math.abs(to - from))
    const step = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / long))
      set(from + (to - from) * (1 - (1 - t) ** 3))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }
  const button = () =>
    fill(play, h('i', stop ? '■' : '▶'), stop ? L('Arrêter', 'Stop') : L('Suivre le soleil', 'Follow the sun'))
  function pause() {
    stop?.()
    stop = undefined
    asked.onHour(undefined)
    button()
    sweep(asked.hour)
  }
  /** The days on screen pass by, a day in some seven seconds. */
  function start() {
    cancelAnimationFrame(frame)
    const { from, to } = asked.rows,
      begun = performance.now()
    let running = true
    stop = () => (running = false)
    button()
    const step = (time: number) => {
      if (!running) return
      const at = from + (Math.max(0, time - begun) / 7000) * 24
      if (at >= to - 1 || !node.isConnected) return pause()
      set(at)
      asked.onHour(wrap(Math.round(at)))
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  sizes()
  return {
    node,
    show(next: Asked) {
      const known = asked !== undefined
      if (stop) {
        stop()
        stop = undefined
      }
      asked = next
      shut = shutOf(next.run, next.warm)
      ajar = openOf(next.run, next.warm)
      day = NaN
      button()
      if (known) {
        house.face(facing())
        sweep(next.hour)
      } else {
        set(next.hour)
        // A small margin for the letters around the horizon.
        house.size(W, H, { x: 14, y: 8, width: W - 28, height: H - 20 }, dome)
      }
    },
    /** The hour that is pointed at in the chart, or none: back to the one on screen. */
    point(row: number | undefined) {
      if (stop) return
      // A row before the year is the end of it: the sweep stays on the side it is on.
      if (row === undefined) return sweep(asked.hour)
      const near = [row, row - 8760, row + 8760].reduce((best, item) =>
        Math.abs(item - now) < Math.abs(best - now) ? item : best
      )
      sweep(near)
    }
  }
}
export const dayRows = (hour: number) => {
  const from = startOf(legal(hour)[0])
  return { from, to: from + 24 }
}
