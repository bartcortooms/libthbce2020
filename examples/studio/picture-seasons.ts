// The year of Bbio as its two seasons, side by side on one scale: the same window helps in one and hurts in the other.
import { h } from './dom.ts'
import { L } from './i18n.ts'
import { monthsIn } from './budget.ts'
import { solstice } from './daylight.ts'
import { flowPicture, thickness } from './flow.ts'
import { within } from './screen.ts'
import type { NeedRun } from './types.ts'

type Options = Pick<Parameters<typeof flowPicture>[0], 'plain' | 'onPick' | 'canPick'> & {
  W: number
  H: number
  narrow: boolean
}

/** The two seasons with their name, and the months that each covers. */
export const seasons = () => [
  { id: 'winter' as const, name: L('L’hiver', 'Winter'), when: L('octobre à avril', 'Oct to April') },
  { id: 'summer' as const, name: L('L’été', 'Summer'), when: L('juin à septembre', 'June to Sept') }
]
/** The months that stand in neither picture. */
export const monthsBetween = () =>
  Array.from({ length: 12 }, (_, month) => month).filter(
    month => !seasons().some(({ id }) => monthsIn(id).includes(month))
  )

/** What the shadows on the model are those of. */
export const lightOf = (when: string) => L('Ombres : ', 'Shadows: ') + when

/** Each stands in the air of its season, which reaches a little past it: less in a narrow column, where the names need the room. */
const isClose = (W: number) => W < 760
const gapOf = (W: number) => (isClose(W) ? 28 : 44)
const caption = 30
/** The room of one of the two seasons. On a phone both stand on the first screen, to be compared at one glance. */
const roomOf = (W: number, H: number, narrow: boolean): [number, number] =>
  narrow ? [W, within(196, (innerHeight - 460) / 2, 268)] : [(W - gapOf(W)) / 2, H - caption]
/** The thickness of the fullest season here: a season that is shown alone keeps it, in whatever room it has. */
export const seasonThickness = (W: number, H: number, narrow: boolean) => thickness(...roomOf(W, H, narrow))
/** Two columns across the page, two rows on a phone. What is pointed at, and how the house is turned, goes for both. */
export function seasonsPicture({ W, H, narrow, plain, onPick, canPick }: Options) {
  const [w, tall] = roomOf(W, H, narrow)
  const halves = seasons().map(({ id, name, when }, i) => {
    const lightWords = h('span.lightWords')
    const flow = flowPicture({
      W: w,
      H: tall,
      plain,
      full: thickness(w, tall),
      name: name + ', ' + when,
      sun: run => solstice(run, id).sun,
      onPick,
      canPick,
      onLight: part => halves[1 - i]?.flow.light(part),
      onTurn: azimuth => halves[1 - i]?.flow.face(azimuth)
    })
    return {
      id,
      flow,
      lightWords,
      figure: h(
        'figure.half',
        { class: id },
        h('figcaption', h('b', name), h('span.halfWhen', when), lightWords, flow.dial),
        flow.svg
      )
    }
  })
  const [{ flow: first }] = halves
  return {
    svg: h('div.halves', { class: narrow ? 'rows' : isClose(W) ? 'snug' : '' }, ...halves.map(({ figure }) => figure)),
    show(run: NeedRun, before: NeedRun | undefined, others: NeedRun[]) {
      halves.forEach(({ id, flow, lightWords }, i) => {
        lightWords.textContent = lightOf(solstice(run, id).words)
        flow.show(run, monthsIn(id), before, others, monthsIn(halves[1 - i].id))
        lightWords.hidden = !flow.hasPlan()
      })
    },
    grow(month: number, share: number) {
      for (const { flow } of halves) flow.grow(month, share)
    },
    hasPlan: first.hasPlan,
    top: first.top,
    moved: () => halves.some(({ flow }) => flow.moved())
  }
}
