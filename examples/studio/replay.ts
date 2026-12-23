// The year adding up: it is swept once, and the picture, the bar and the figure grow with it.
import { el, h } from './dom.ts'
import { L, n } from './i18n.ts'
import { go, shown, state } from './store.ts'
import type { band } from './band.ts'
import { digits } from './figures.ts'
import { grow } from './picture-year.ts'
import { isNarrow } from './screen.ts'
import { partsOf } from './sum.ts'
import { animate, daysOf, monthOfDay } from './tools.ts'
import type { Computed, Figure, ShownRun } from './types.ts'

let stopReplay: (() => void) | undefined
/** Ends the replay, when there is one. */
export const endReplay = () => stopReplay?.()

/** The figure as a sum: the year is swept once, and the picture, the bar and the figure grow with it. */
export function replay(strip: ReturnType<typeof band>, redraw: () => void) {
  if (stopReplay) return stopReplay()
  // The picture is first drawn again as the whole year, then the sum starts.
  const again = () => {
    requestAnimationFrame(() => el('replay')?.click())
  }
  if (state.fig === 'bbio' && state.period !== 'year') {
    go({ period: 'year', layer: '' })
    return again()
  }
  if (state.layer || state.delta) {
    go({ layer: '', delta: false })
    return again()
  }
  const run = shown() as ShownRun,
    { fig } = state as { fig: Figure },
    d = digits[fig],
    goal = (run.report[fig] as Computed<Figure>).value,
    parts = partsOf(run, fig)
  // Cumulated share of each part. An allowance is not made of hours: it joins at the end.
  const grown = parts.map(([, , , , step]) => {
    if (!step) return undefined
    const acc = new Float64Array(8761)
    for (let i = 0; i < 8760; i++) acc[i + 1] = acc[i] + step(i)
    return acc
  })
  const number = el('value-' + fig),
    bar = el('sum-parts'),
    sumText = el('sum-total'),
    full = parseFloat(bar.style.width),
    gauge = document.querySelector<HTMLElement>('#tab-' + fig + ' .gauge > i'),
    gaugeFull = parseFloat(gauge?.style.width as string),
    button = el('replay')
  document.body.classList.add('replaying')
  button.replaceChildren(h('i', '■'), L('Arrêter', 'Stop'))
  // While the hours add up, the segments carry their name only: their year-end arithmetic is not true yet.
  bar.querySelectorAll('i').forEach((node, k) => {
    node.textContent = ''
    node.dataset.name = parts[k][2]
  })
  let finished = false
  const cancel = animate(
    11000,
    t => {
      const day = Math.min(364.99, 365 * t),
        at = t === 1 ? 8760 : Math.floor(day * 24),
        month = monthOfDay(Math.floor(day)),
        [first, last] = daysOf(month)
      const sizes = parts.map(([size], k) =>
          grown[k] ? size * (grown[k][8760] ? grown[k][at] / grown[k][8760] : 0) : t === 1 ? size : 0
        ),
        so = sizes.reduce((a, b) => a + b, 0),
        shareOf = goal > 0 ? so / goal : 0
      strip.sweep(day)
      number.textContent = n(so, d)
      bar.style.width = full * shareOf + '%'
      ;([...bar.children] as HTMLElement[]).forEach((node, k) => {
        node.style.flex = sizes[k] + ' 0 0'
        node.textContent =
          so > 0 && (sizes[k] / goal) * full > (isNarrow() ? 24 : 9) ? node.dataset.name + ' ' + n(sizes[k], d) : ''
      })
      sumText.style.left = full * shareOf + '%'
      sumText.textContent = '= ' + n(so, d)
      if (gauge) gauge.style.width = gaugeFull * shareOf + '%'
      grow(month, (day - first) / (last - first), day)
    },
    () => {
      finished = true
      stopReplay?.()
    }
  )
  stopReplay = () => {
    cancel()
    stopReplay = undefined
    document.body.classList.remove('replaying')
    redraw()
  }
  if (finished) stopReplay()
}
