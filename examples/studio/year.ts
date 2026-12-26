// The year under the picture: it says when, and it is where the time is chosen. See strip.ts.
import { wholeOf } from './home-words.ts'
import { el, h } from './dom.ts'
import { L, stamp, upper } from './i18n.ts'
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
    // On a computer the picture starts at the top, and the year holds to the foot of the screen.
    scrollTo(0, 0)
  })
const move = (patch: Partial<View>) => {
  const closer = Boolean(patch.near) && !state.near
  go(patch)
  if (closer) toPicture()
}
/** On a phone the year waits behind one line that says what it is for, until someone asks about a part of it. */
let unfolded = false
const home = () => {
  const root = el('year')
  if (!phone()) return root
  const open = unfolded || state.near > 0 || state.period !== 'year' || Boolean(state.layer),
    line = h(
      'button.yearLine',
      {
        type: 'button',
        'data-key': 'year',
        'aria-expanded': String(open),
        onclick: () => {
          unfolded = !open
          go({ near: 0, period: 'year', layer: '' })
          if (unfolded)
            requestAnimationFrame(() => root.querySelector('.yearLine')!.scrollIntoView({ block: 'center' }))
        }
      },
      h('b', L('L’année entière', 'The whole year')),
      h('span', L('un mois, trois jours, une heure', 'a month, three days, one hour'))
    ),
    held = root.querySelector<HTMLElement>('.yearHome') ?? h('div.yearHome')
  const focused = document.activeElement?.classList.contains('yearLine')
  if (held.parentNode !== root) root.replaceChildren(line, held)
  else root.firstElementChild!.replaceWith(line)
  if (focused) line.focus({ preventScroll: true })
  // It stays open on the way back to the whole year.
  unfolded = open
  if (!open) held.replaceChildren()
  return open ? held : undefined
}
/** A year is being calculated: the next one that is drawn is new. */
let coming = false
export function renderYear(run?: Run, before?: ShownRun) {
  const landed = coming && !state.busy
  coming = state.busy
  const root = el('year')
  root.hidden = !run || !available(run, state.fig)
  if (root.hidden) return root.replaceChildren()
  const place = home()
  if (!place) return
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
            [upper(wholeOf(run?.house).this), !state.delta, () => go({ delta: false })],
            [L('Écart', 'Change'), state.delta, () => go({ delta: true })]
          ],
          '.small'
        )
      : null
  ]
  const others = h(
    'div.layers',
    { role: 'group', 'aria-label': L('Autres séries sur la même année', 'Other series over the same year') },
    h('span', phone() ? L('Voir aussi : ', 'See also: ') : L('Sur la même année : ', 'Over the same year: ')),
    [['', names()[fig].short], ...layers].map(([key, name]) =>
      h(
        'button.chip',
        { type: 'button', 'aria-pressed': String(state.layer === key), onclick: () => go({ layer: key }) },
        name
      )
    )
  )
  const strip = yearStrip(place, {
    fig,
    layer: state.layer,
    run: run!,
    before,
    delta: state.delta && Boolean(before),
    now: { near, period, hour },
    onMove: move,
    peaks,
    others,
    foot
  })
  if (landed && !state.error && !state.notice) strip.write()
}
