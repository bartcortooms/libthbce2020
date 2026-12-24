// The year adding up: it is swept once, and the picture, the bar and the figure grow with it.
import { el, h } from './dom.ts'
import { dayLabel, L, n } from './i18n.ts'
import { draw, go, shown, state } from './store.ts'
import { giveWordsBack } from './first-screen.ts'
import { digits } from './figures.ts'
import { grow } from './picture-year.ts'
import { isNarrow, phone, still } from './screen.ts'
import { partsOf } from './sum.ts'
import type { yearStrip } from './strip.ts'
import { animate, daysOf, monthOfDay } from './tools.ts'
import type { Computed, Figure, ShownRun } from './types.ts'

let stopReplay: (() => void) | undefined
/** Ends the replay, when there is one. */
export const endReplay = () => stopReplay?.()

/** While the year adds up, the words that speak of a whole year give the dates covered so far, each in its own room. */
function sayDates(fig: Figure, total: string) {
  const tab = document.querySelector<HTMLElement>('#tab-' + fig + ' .standing'),
    line = document.querySelector<HTMLElement>('.sum > p'),
    title = el('headline')
  for (const node of [tab, line, title]) if (node) node.style.minHeight = node.offsetHeight + 'px'
  return (day: number, so: string) => {
    const until = dayLabel(Math.floor(day)),
      dates = L(`Du 1er janvier au ${until}`, `From 1 January to ${until}`)
    title.textContent = dates
    if (tab) tab.textContent = L(`au ${until}`, `up to ${until}`)
    line?.replaceChildren(h('strong', dates), L(` : ${so} sur ${total}`, `: ${so} of ${total}`))
  }
}
/** Brings the picture and the year under it in sight together. */
function inSight() {
  if (phone()) return el('tabs').scrollIntoView({ block: 'start' })
  // The year holds to the foot of the screen: the picture and the bar have to come out from under it.
  const { height } = document.querySelector('.strip')!.getBoundingClientRect(),
    [picture, bar] = ['#image .frame', '.sum'].map(part => document.querySelector(part)!.getBoundingClientRect()),
    by = Math.min(bar.bottom + height + 8 - innerHeight, picture.top - 8)
  // Down to show the year, or back up to a picture that the reader had scrolled past.
  if (by > 0 || picture.top < 8) scrollBy({ top: by, behavior: 'smooth' })
}

/** The figure as a sum: the year is swept once, and the picture, the bar and the figure grow with it. */
export function replay(strip: ReturnType<typeof yearStrip>) {
  if (stopReplay) return stopReplay()
  // The picture is first drawn again as the whole year, then the sum starts.
  const again = () => {
    requestAnimationFrame(() => el('replay')?.click())
  }
  if (state.period !== 'year' || state.view !== 'image') {
    go({ period: 'year', layer: '', view: 'image' })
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
  // It speaks and grows in the words and the bar under the picture.
  giveWordsBack()
  const number = el('value-' + fig),
    bar = el('sum-parts'),
    sumText = el('sum-total'),
    full = parseFloat(bar.style.width),
    gauge = document.querySelector<HTMLElement>('#tab-' + fig + ' .gauge > i'),
    gaugeFull = parseFloat(gauge?.style.width as string),
    button = el('replay')
  const say = sayDates(fig, n(goal, d))
  document.body.classList.add('replaying')
  if (!still()) inSight()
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
      say(day, n(so, d))
      bar.style.width = full * shareOf + '%'
      ;([...bar.children] as HTMLElement[]).forEach((node, k) => {
        node.style.flex = sizes[k] + ' 0 0'
        // Nothing yet is nothing drawn.
        node.hidden = !(sizes[k] > 0)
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
    strip.sweep(undefined)
    draw()
  }
  if (finished) stopReplay()
}
