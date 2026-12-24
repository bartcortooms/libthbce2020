// The year under the picture: it says when, and it is where the time is chosen. See strip.ts.
import { el, h } from './dom.ts'
import { L, stamp } from './i18n.ts'
import { go, state } from './store.ts'
import { layersOf } from './band.ts'
import { available, names } from './figures.ts'
import { jumps } from './jumps.ts'
import { segment } from './picture-words.ts'
import { replay } from './replay.ts'
import { phone } from './screen.ts'
import { yearStrip } from './strip.ts'
import type { Near, Run, ShownRun, State, View } from './types.ts'

/** The band of the whole year lies in the page. Closer than the year it holds to the foot, and the picture comes back in sight. */
const toPicture = () =>
  requestAnimationFrame(() => {
    if (phone()) return el('tabs').scrollIntoView({ block: 'start' })
    const band = document.querySelector('.strip')!.getBoundingClientRect().height,
      { top } = el('tabs').getBoundingClientRect(),
      hidden = el('image').getBoundingClientRect().bottom + band + 8 - innerHeight
    // Down as far as the picture needs, and never past the figures. Up when the figures were left behind.
    scrollBy(0, top < 0 ? top - 6 : Math.max(0, Math.min(hidden, top - 6)))
  })
const move = (patch: Partial<View>) => {
  const closer = Boolean(patch.near) && !state.near
  go(patch)
  if (closer) toPicture()
}
/** A year is being calculated: the next one that is drawn is new. */
let coming = false
export function renderYear(run?: Run, before?: ShownRun) {
  const landed = coming && !state.busy
  coming = state.busy
  const root = el('year')
  root.hidden = !run || !available(run, state.fig)
  if (root.hidden) return root.replaceChildren()
  const { near, hour, period, fig } = state as State,
    layers = layersOf(fig, run!)
  if (state.layer && !layers.some(([key]) => key === state.layer)) state.layer = ''
  const peaks = [
    jumps(run!).map(([label, at]) =>
      h(
        'button.jump',
        {
          type: 'button',
          title: stamp(at),
          'aria-pressed': near ? String(hour === at) : undefined,
          onclick: () => {
            go({ near: (near || 1) as Near, hour: at })
            toPicture()
          }
        },
        label
      )
    ),
    near === 0
      ? h(
          'button#replay.play',
          {
            type: 'button',
            'aria-label': L('Voir l’année s’additionner', 'Watch the year add up'),
            title: L('Voir l’année s’additionner', 'Watch the year add up'),
            onclick: () => replay(strip)
          },
          h('i', '▶'),
          L('Additionner', 'Add up')
        )
      : null
  ]
  const foot = [
    before
      ? segment(
          L('Ce que montre l’année', 'What the year shows'),
          [
            [L('Cette maison', 'This house'), !state.delta, () => go({ delta: false })],
            [L('Écart', 'Change'), state.delta, () => go({ delta: true })]
          ],
          '.small'
        )
      : null,
    h(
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
  ]
  const strip = yearStrip(root, {
    fig,
    layer: state.layer,
    run: run!,
    before,
    delta: state.delta && Boolean(before),
    now: { near, period, hour },
    onMove: move,
    peaks,
    foot
  })
  if (landed && !state.error && !state.notice) strip.write()
}
