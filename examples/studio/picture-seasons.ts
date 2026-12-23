// The year of Bbio as its two seasons, side by side on one scale: the same window helps in one and hurts in the other.
import { h } from './dom.ts'
import { L } from './i18n.ts'
import { periods } from './budget.ts'
import { flowPicture, thickness } from './flow.ts'
import type { NeedRun } from './types.ts'

type Options = Pick<Parameters<typeof flowPicture>[0], 'narrow' | 'onPick' | 'canPick'> & { W: number; H: number }

/** The two seasons with their name, and the months that each covers. */
export const seasons = () => [
  { id: 'winter' as const, name: L('L’hiver', 'Winter'), when: L('octobre à avril', 'October to April') },
  { id: 'summer' as const, name: L('L’été', 'Summer'), when: L('juin à septembre', 'June to September') }
]
/** The months of a season, from 0. */
export const monthsOf = (id: 'winter' | 'summer') => periods().find(([key]) => key === id)![2]
/** The months that stand in neither picture. */
export const monthsBetween = () =>
  Array.from({ length: 12 }, (_, month) => month).filter(
    month => !seasons().some(({ id }) => monthsOf(id).includes(month))
  )

const gap = 14
/** Two columns across the page, two rows on a phone. What is pointed at, and how the house is turned, goes for both. */
export function seasonsPicture({ W, H, narrow, onPick, canPick }: Options) {
  const caption = 26,
    [w, tall] = narrow ? [W, 196] : [(W - gap) / 2, H - caption]
  const halves = seasons().map(({ id, name, when }, i) => {
    const flow = flowPicture({
      W: w,
      H: tall,
      form: narrow ? 'row' : 'upright',
      narrow,
      full: narrow ? tall * 0.48 : thickness(H),
      name: name + ', ' + when,
      onPick,
      canPick,
      onLight: part => halves[1 - i]?.flow.light(part),
      onTurn: azimuth => halves[1 - i]?.flow.face(azimuth)
    })
    return {
      id,
      flow,
      figure: h('figure.half', { class: id }, h('figcaption', h('b', name), h('span', when)), flow.svg)
    }
  })
  const [{ flow: first }] = halves
  return {
    svg: h('div.halves', { class: narrow ? 'rows' : '' }, ...halves.map(({ figure }) => figure)),
    show(run: NeedRun, before: NeedRun | undefined, others: NeedRun[]) {
      halves.forEach(({ id, flow }, i) => flow.show(run, monthsOf(id), before, others, monthsOf(halves[1 - i].id)))
    },
    grow(month: number, share: number) {
      for (const { flow } of halves) flow.grow(month, share)
    },
    hasPlan: first.hasPlan,
    top: first.top
  }
}
