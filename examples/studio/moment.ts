// One hour, two ways: the three temperatures of Th-B, the thermometer of Th-D.
import { s } from './dom.ts'
import { L, n, signed } from './i18n.ts'
import { temperature, css, inkOn, palette } from './color.ts'
import { linear, ticks } from './charts.ts'
import { text } from './tools.ts'
import type { HeatRun, NeedCurves, NeedRun, SummerCurves } from './types.ts'

type Node = 'Air' | 'Surface' | 'Mass'
/** The house as the network of temperatures that Th-B solves for this hour. */
export function network(run: NeedRun, hour: number, narrow: boolean, W: number) {
  // Where things stand: outside box, exchange label, node, entering arrow, its details. The words keep their size.
  const box = narrow ? [2, 50] : [8, 58],
    list = narrow ? W - 68 : W - Math.max(180, W * 0.27),
    from = list - (narrow ? 6 : 12),
    r = narrow ? 32 : 36,
    nx = (box[0] + box[1] + from) / 2 + (narrow ? 20 : 0)
  const at = { box, list, from, r, nx, label: (box[0] + box[1] + nx - r) / 2, shell: narrow ? 52 : (from - nx) * 0.62 }
  const v = (key: keyof NeedCurves) => run.curves.need[key][hour]
  const t = { air: v('air'), surface: v('surface'), mass: v('mass') },
    out = v('out')
  const svg = s('svg.network', {
    viewBox: `0 0 ${W} ${narrow ? 432 : 404}`,
    role: 'img',
    style: { 'max-width': W + 'px' },
    'aria-label': L(
      `La maison en trois températures. Dehors ${n(out, 1)} °C, air ${n(t.air, 1)} °C, surfaces ${n(t.surface, 1)} °C, masse ${n(t.mass, 1)} °C.`,
      `The house as three temperatures. Outside ${n(out, 1)} °C, air ${n(t.air, 1)} °C, surfaces ${n(t.surface, 1)} °C, mass ${n(t.mass, 1)} °C.`
    )
  })
  const ys = { air: 90, surface: 208, mass: 326 }
  const exchange = {
    air: v('airOutside') * (out - t.air),
    surface: v('surfaceOutside') * (out - t.surface),
    mass: v('massOutside') * (out - t.mass)
  }
  const up = { air: v('airSurface') * (t.surface - t.air), surface: v('surfaceMass') * (t.mass - t.surface) }
  const enter = { air: v('intoAir'), surface: v('intoSurface'), mass: v('intoMass') }
  // Supply air that is not at the outside temperature is no gain of the house: it comes in from outside, on an arrow of its own.
  const supply = enter.air - v('sunAir') - v('peopleAir') - v('systemAir')
  enter.air -= supply
  const biggest = Math.max(
    400,
    ...[...Object.values(exchange), ...Object.values(up), ...Object.values(enter), supply].map(Math.abs)
  )
  function arrow(x1: number, y1: number, x2: number, y2: number, watts: number, colour: string) {
    if (Math.abs(watts) < 1) return s('g')
    const [ax, ay, bx, by] = watts >= 0 ? [x1, y1, x2, y2] : [x2, y2, x1, y1],
      w = 1.5 + (21 * Math.abs(watts)) / biggest
    const len = Math.hypot(bx - ax, by - ay),
      ux = (bx - ax) / len,
      uy = (by - ay) / len,
      head = 9 + w * 0.35,
      half = w / 2 + 4,
      tx = bx - ux * head,
      ty = by - uy * head
    return s(
      'g',
      s('path', { d: `M${ax} ${ay}L${tx} ${ty}`, stroke: colour, 'stroke-width': w, fill: 'none' }),
      s('path', {
        fill: colour,
        d: `M${bx} ${by}L${tx - uy * half} ${ty + ux * half}L${tx + uy * half} ${ty - ux * half}Z`
      })
    )
  }
  const towardsHouse = (q: number) => palette[q >= 0 ? 'arrow-warm' : 'arrow-cold'],
    skin = temperature(out)
  svg.append(
    s('path.shell', { d: `M${nx - at.shell} 396V60L${nx} 12 ${nx + at.shell} 60V396Z` }),
    s('rect.outside', { x: at.box[0], y: 46, width: at.box[1], height: 324, rx: 6, fill: css(skin) }),
    s(
      'text.big',
      { x: at.box[0] + at.box[1] / 2, y: 215, 'text-anchor': 'middle', style: { fill: inkOn(skin) } },
      n(out, 1) + '°'
    ),
    text(at.box[0] + at.box[1] / 2, 36, L('Dehors', 'Outside'), 'word', 'middle')
  )
  const through = {
    air: L('air renouvelé', 'air renewal'),
    surface: L('fenêtres', 'windows'),
    mass: narrow ? L('parois', 'fabric') : L('murs, toit, sol', 'walls, roof, floor')
  }
  const names = { air: L('Air', 'Air'), surface: L('Surfaces', 'Surfaces'), mass: L('Masse', 'Mass') }
  const cools = v('cooling') > v('heating'),
    system = cools
      ? [narrow ? L('froid', 'cooling') : L('refroidissement', 'cooling'), palette.cooling]
      : [L('chauffage', 'heating'), palette.heating]
  // The glass re-emits part of its sun to the surfaces; the fabric takes sun and gives heat to the sky.
  const envelope = [L('vitres, parois', 'glass, fabric'), palette['flow-opaque']]
  for (const [key, suffix] of [
    ['air', 'Air'],
    ['surface', 'Surface'],
    ['mass', 'Mass']
  ] as const) {
    const y = ys[key],
      q = exchange[key],
      tone = temperature(t[key])
    svg.append(
      arrow(at.box[0] + at.box[1] + 2, y, nx - at.r - 3, y, q, towardsHouse(q)),
      text(at.label, y - 17, n(Math.abs(q), 0) + ' W', 'word', 'middle'),
      text(at.label, y + 23, through[key], 'val', 'middle'),
      arrow(at.from, y, nx + at.r + 3, y, enter[key], towardsHouse(enter[key]))
    )
    const parts = (
      [
        [L('soleil', 'sun'), v(('sun' + suffix) as `sun${Node}`), palette.sun],
        [L('occupants', 'people'), v(('people' + suffix) as `people${Node}`), palette.people],
        [system[0], v(('system' + suffix) as `system${Node}`), system[1]],
        ...(key === 'air'
          ? []
          : [
              [
                envelope[0],
                enter[key] -
                  v(('sun' + suffix) as `sun${Node}`) -
                  v(('people' + suffix) as `people${Node}`) -
                  v(('system' + suffix) as `system${Node}`),
                envelope[1]
              ]
            ])
      ] as [label: string, watts: number, colour: string][]
    ).filter(([, watts]) => Math.abs(watts) >= 1)
    parts.forEach(([label, watts, colour], i) => {
      const yy = y - (parts.length - 1) * 9 + i * 18
      svg.append(
        s('rect', { x: at.list, y: yy - 6, width: 11, height: 11, rx: 2, fill: colour }),
        text(at.list + (narrow ? 14 : 18), yy + 4, (narrow ? '' : label + ' ') + signed(watts, 0) + ' W', 'val')
      )
    })
    svg.append(
      s('circle.node', { cx: nx, cy: y, r: at.r, fill: css(tone) }),
      s('text.big', { x: nx, y: y + 8, 'text-anchor': 'middle', style: { fill: inkOn(tone) } }, n(t[key], 1) + '°'),
      text(nx + at.r * 0.75, y - at.r + 2, names[key], 'word')
    )
  }
  if (Math.abs(supply) >= 1)
    svg.append(
      arrow(
        at.box[0] + at.box[1] + 2,
        ys.air + 52,
        nx - at.r * 0.66 - 4,
        ys.air + at.r * 0.75 + 8,
        supply,
        towardsHouse(supply)
      ),
      text(at.label, ys.air + 70, n(Math.abs(supply), 0) + ' W', 'word', 'middle'),
      text(at.label, ys.air + 83, L('air entrant', 'supply air'), 'val', 'middle')
    )
  const beside = nx + (narrow ? 14 : 24),
    lift = narrow ? -3 : 5,
    store = v('store')
  svg.append(
    arrow(nx, ys.surface - 38, nx, ys.air + 38, up.air, palette.mark),
    text(beside, (ys.air + ys.surface) / 2 + lift, n(Math.abs(up.air), 0) + ' W', 'val'),
    arrow(nx, ys.mass - 38, nx, ys.surface + 38, up.surface, palette.mark),
    text(beside, (ys.surface + ys.mass) / 2 + lift, n(Math.abs(up.surface), 0) + ' W', 'val'),
    text(
      nx,
      388,
      (store >= 0 ? L('La masse met de côté ', 'The mass stores ') : L('La masse rend ', 'The mass gives back ')) +
        n(Math.abs(store), 0) +
        ' W',
      'word',
      'middle'
    )
  )
  const step = (W - 14) / 4
  if (narrow)
    [[L('soleil', 'sun'), palette.sun], [L('occupants', 'people'), palette.people], system, envelope].forEach(
      ([label, colour], i) =>
        svg.append(
          s('rect', { x: 6 + i * step, y: 413, width: 11, height: 11, rx: 2, fill: colour }),
          text(21 + i * step, 423, label, 'val')
        )
    )
  return svg
}

/** The hour of Th-D read as a thermometer set across a section of the house. */
export function thermometer(run: HeatRun, hour: number, narrow: boolean, before: HeatRun | undefined, W: number) {
  const v = (key: keyof SummerCurves) => run.curves.summer[key][hour],
    out = v('out'),
    felt = v('felt'),
    limit = v('limit'),
    was = before?.curves.summer.felt[hour]
  const inside: [value: number, label: string][] = [
      [v('air'), L('Air', 'Air')],
      [v('walls'), L('Parois', 'Walls')],
      [v('mass'), L('Masse', 'Mass')]
    ],
    counts = v('excess') > 0
  const H = 400,
    all = [out, felt, limit, ...inside.map(([value]) => value), was ?? felt]
  const lo = Math.min(...all, limit - 2) - 1.5,
    hi = Math.max(...all) + 1.5,
    y = linear(lo, hi, H - 26, 34),
    x0 = narrow ? 104 : W * 0.28,
    x1 = W - (narrow ? 8 : 24)
  const svg = s('svg.thermo', {
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    style: { 'max-width': W + 'px' },
    'aria-label':
      L(
        `Dehors ${n(out, 1)} °C. Dans la maison, ressentie ${n(felt, 1)} °C, limite ${n(limit, 1)} °C, `,
        `Outside ${n(out, 1)} °C. In the house, felt ${n(felt, 1)} °C, limit ${n(limit, 1)} °C, `
      ) +
      inside.map(([value, label]) => label.toLowerCase() + ' ' + n(value, 1) + ' °C').join(', ') +
      '.'
  })
  svg.append(s('path.shell', { d: `M${x0} ${H - 14}V26L${(x0 + x1) / 2} 4 ${x1} 26V${H - 14}Z` }))
  for (const mark of ticks(lo, hi, 7))
    svg.append(
      s('line.grid', { x1: 40, x2: x1, y1: y(mark), y2: y(mark) }),
      text(35, y(mark) + 4, n(mark, 1) + '°', 'axis', 'end')
    )
  if (counts)
    svg.append(
      s('rect', {
        x: x0 + 1,
        y: y(felt),
        width: x1 - x0 - 2,
        height: Math.max(0, y(limit) - y(felt)),
        fill: palette.excess,
        opacity: 0.28
      })
    )
  // The labels of the lines keep clear of one another when the temperatures are close.
  const marks: { value: number; words: string; cls: string; y?: number }[] = [
    { value: limit, words: L('limite ', 'limit ') + n(limit, 1) + ' °C', cls: 'word' },
    { value: felt, words: L('ressentie ', 'felt ') + n(felt, 1) + ' °C', cls: 'strong feltText' },
    ...(was !== undefined && Math.abs(was - felt) > 0.05
      ? [{ value: was, words: L('avant ', 'before ') + n(was, 1) + ' °C', cls: 'val' }]
      : [])
  ].sort((a, b) => b.value - a.value)
  marks.forEach((mark, i) => {
    mark.y = i ? Math.max(y(mark.value) + 17, marks[i - 1].y! + 17) : y(mark.value) - 8
  })
  if (was !== undefined && Math.abs(was - felt) > 0.05)
    svg.append(s('line.before', { x1: x0, x2: x1, y1: y(was), y2: y(was) }))
  svg.append(
    s('line', {
      x1: x0,
      x2: x1,
      y1: y(limit),
      y2: y(limit),
      stroke: palette.ink,
      'stroke-width': 2,
      'stroke-dasharray': '6 4'
    }),
    s('line', { x1: x0, x2: x1, y1: y(felt), y2: y(felt), stroke: palette.felt, 'stroke-width': 3 }),
    ...marks.map(mark => text(x1 - 8, mark.y!, mark.words, mark.cls, 'end'))
  )
  if (counts && y(limit) - y(felt) > 74)
    svg.append(
      s('path.gauge', { d: `M${x1 - 16} ${y(felt)}V${y(limit)}` }),
      text(x1 - 24, (y(felt) + y(limit)) / 2 + 5, '+' + n(v('excess'), 2) + ' °C', 'strong', 'end'),
      text(x1 - 24, (y(felt) + y(limit)) / 2 + 22, L('pendant une heure', 'for one hour'), 'val bare', 'end')
    )
  const xs = [0, 1, 2].map(i => x0 + (narrow ? 20 + i * 42 : (x1 - x0) * (0.12 + 0.18 * i)))
  const dot = (x: number, value: number, label: string, below: boolean) =>
    svg.append(
      s('circle.node', { cx: x, cy: y(value), r: 9, fill: css(temperature(value)) }),
      text(x, y(value) + (below ? 25 : -28), label, 'word', 'middle'),
      text(x, y(value) + (below ? 39 : -14), n(value, 1) + '°', 'val', 'middle')
    )
  dot(narrow ? 71 : (x0 + 40) / 2, out, L('Dehors', 'Outside'), y(out) < 60)
  inside.forEach(([value, label], i) => dot(xs[i], value, label, value < felt - 0.4 || y(value) < 60))
  return svg
}
