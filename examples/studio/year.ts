// The band of the year under the picture: it says when, and leads to any hour of it.
import { el, h } from './dom.ts'
import { L, stamp } from './i18n.ts'
import { go, state } from './store.ts'
import { band, layersOf } from './band.ts'
import { available, names } from './figures.ts'
import { jumps } from './jumps.ts'
import { warmDays } from './lanes.ts'
import { segment } from './picture-words.ts'
import { replay } from './replay.ts'
import { isNarrow, phone, slim } from './screen.ts'
import { daysOf, legal, windowOf } from './tools.ts'
import type { Figure, HeatRun, Near, Run, ShownRun, State } from './types.ts'

export function renderYear(run?: Run, before?: ShownRun) {
  const root = el('year')
  root.hidden = state.fig === 'what' || !run || !available(run, state.fig)
  if (root.hidden) return root.replaceChildren()
  const { near, hour, period, fig } = state as State & { fig: Figure; hour: number }
  const span: readonly [number, number] | undefined =
    near === 1
      ? [windowOf(hour)[0], windowOf(hour)[0] + 3]
      : near === 2
        ? [legal(hour)[0], legal(hour)[0] + 1]
        : fig === 'dh'
          ? warmDays(run as HeatRun, before as HeatRun | undefined)
          : typeof period === 'number'
            ? daysOf(period)
            : undefined
  const layers = layersOf(fig, run!)
  if (state.layer && !layers.some(([key]) => key === state.layer)) state.layer = ''
  const actions = [
    near === 0 || slim()
      ? jumps(run!).map(([label, at]) =>
          h(
            'button.chip',
            {
              type: 'button',
              title: stamp(at),
              'aria-pressed': near ? String(hour === at) : undefined,
              onclick: () => {
                go({ near: near || 1, hour: at })
                if (phone()) el('tabs').scrollIntoView({ block: 'start' })
                else el('image').scrollIntoView({ block: 'nearest' })
              }
            },
            label
          )
        )
      : null,
    before
      ? segment(
          L('Ce que montre la bande', 'What the band shows'),
          [
            [L('Cette maison', 'This house'), !state.delta, () => go({ delta: false })],
            [L('Écart', 'Change'), state.delta, () => go({ delta: true })]
          ],
          '.small'
        )
      : null,
    near === 0
      ? h(
          'button#replay.play',
          { type: 'button', onclick: () => replay(strip) },
          h('i', '▶'),
          L('Voir l’année s’additionner', 'Watch the year add up')
        )
      : null
  ]
  const chips = h(
    'div.layers',
    { role: 'group', 'aria-label': L('Autres séries sur la même année', 'Other series over the same year') },
    h('span', L('Sur la même année : ', 'Over the same year: ')),
    [['', names()[fig].short], ...layers].map(([key, name]) =>
      h(
        'button.chip',
        { type: 'button', 'aria-pressed': String(state.layer === key), onclick: () => go({ layer: key }) },
        name
      )
    )
  )
  const strip = band(root, {
    fig,
    layer: state.layer,
    run: run!,
    before,
    delta: state.delta && Boolean(before),
    span,
    spot: near ? hour : undefined,
    narrow: isNarrow(),
    actions,
    layers: chips,
    month: period,
    onPick: at => go({ hour: at, near: Math.max(1, near) as Near }),
    onMonth: fig === 'bbio' && near === 0 ? m => go({ period: period === m ? 'year' : m }) : undefined
  })
}
