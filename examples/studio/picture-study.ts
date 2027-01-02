// Bbio of a study over the year or a part of it, on a building that is drawn from the surfaces of its file.
import { withoutHomes } from './use-words.ts'
import { isOffices } from './house-kind.ts'
import { wholeOf } from './home-words.ts'
import { h } from './dom.ts'
import { L, upper } from './i18n.ts'
import { monthsIn, partOf } from './budget.ts'
import { facadePicture } from './facade-heat.ts'
import { look } from './look.ts'
import { seasons } from './picture-seasons.ts'
import { head } from './picture-words.ts'
import { ofWidth, phone, roomFor, within } from './screen.ts'
import { state, yearBefore } from './store.ts'
import { shapeOfStudy } from './study-shape.ts'
import { total } from './sum.ts'
import { during } from './time.ts'
import { isRange, monthOfDay } from './tools.ts'
import { formerKey, largestWords, partLead, seasonsLead, seasonsTitle } from './year-words.ts'
import type { Part } from './budget.ts'
import type { NeedRun } from './types.ts'

type Drawing = ReturnType<typeof facadePicture>
/** The drawing stays from one change to the next, so that its bands move and nothing else. */
let kept: { key: string; house: NeedRun['house']; drawing: Drawing } | undefined
/** Another picture takes its place. */
export const leaveStudy = () => (kept = undefined)

/** What of the drawing is assumed, in plain words. */
function assumedIn({ shape, roofIsAssumed }: Drawing, run: NeedRun) {
  if (isOffices(run.inputs))
    return L(
      'Un bâtiment simple, sur la surface et les étages choisis. Sa forme et la place des fenêtres sont supposées.',
      'A simple building with the chosen area and storeys. Its shape and the place of the windows are assumed.'
    )
  return (
    L(
      `Dessin d’après les surfaces et les hauteurs du fichier. Il n’a pas de plan : la forme ${wholeOf(run.house).of}, ses étages et la place des fenêtres sont supposés.`,
      `Drawn from the areas and heights in the file. It has no plan: the shape ${wholeOf(run.house).of}, its storeys and the place of the windows are assumed.`
    ) +
    (roofIsAssumed()
      ? L(
          ' En pointillé, un toit possible : le fichier donne seulement un plafond ou un toit plat.',
          ' Dotted, a possible roof: the file only gives a ceiling or a flat roof.'
        )
      : '') +
    (shape.zones > 1
      ? L(' La place de ses deux zones aussi.', ' So is the place of its two zones.')
      : !shape.block && shape.homes > 1
        ? L(` Ses ${shape.homes} logements sont dessinés en rangée.`, ` Its ${shape.homes} homes are drawn in a row.`)
        : '')
  )
}
/** The months of heating are evenings, the others are days. */
const hourOf = (part: Part) =>
  (isRange(part) ? [monthOfDay(part.first)] : part).every(month => monthsIn('winter').includes(month)) ? 'dusk' : 'day'
/** The height that the drawing can take. On a computer its names stand over it, and what makes up for the heat under it. */
function roomOf(W: number, whole: boolean, told: boolean) {
  if (phone()) return 330
  const room = Math.round(roomFor(290, within(340, ofWidth(W, 0.54), 880))) - (whole ? 78 : 30)
  if (!whole || innerHeight >= 950) return room
  // The year still ends on the first screen of a laptop, under words that take more rows in a small column, and under
  // those that say that a figure is of several homes, or of none.
  const rows = W < 700 && innerHeight < 800 ? 58 : 0,
    // From this height the headline is larger, and in English it takes a second line.
    headline = W < 900 && innerHeight >= 790 ? 36 : 0
  return Math.max(200, room - rows - headline - (told ? 44 : 0))
}
/** Whether words on the building stand under the title of the study: see `homesTogether`. */
const isTold = ({ house }: NeedRun) => withoutHomes(house) || (shapeOfStudy(house)?.homes ?? 1) > 1
function drawingOf(run: NeedRun, narrow: boolean, W: number): Drawing {
  const { period } = state,
    H = roomOf(W, period === 'year', isTold(run)),
    key = [JSON.stringify(period), narrow, W, H, L('fr', 'en'), look()].join()
  if (kept?.key !== key || kept.house !== run.house)
    kept = {
      key,
      house: run.house,
      drawing: facadePicture({
        W,
        H,
        run,
        ...(period === 'year'
          ? {
              parts: { winter: monthsIn('winter'), summer: monthsIn('summer') },
              name: L('En hiver et en été', 'In winter and in summer')
            }
          : { parts: { only: partOf(period), hour: hourOf(partOf(period)) }, name: upper(during(period)) })
      })
    }
  return kept.drawing
}
function scaleWords(wider: number) {
  if (wider > 1)
    return L(
      ` Jusqu’à un mois, bandes ${wider} fois plus larges que pour une saison.`,
      ` Up to a month, bands ${wider} times wider than for a season.`
    )
  const times = Math.round(1 / wider)
  return wider < 1
    ? L(` Bandes ${times} fois plus fines que pour une saison.`, ` Bands ${times} times thinner than for a season.`)
    : ''
}
/** What is assumed, and the sides to choose from. */
const under = (drawing: Drawing, run: NeedRun) =>
  h(
    'div.legend.ofFacade',
    h('span.diagram', assumedIn(drawing, run), scaleWords(drawing.wider())),
    drawing.moved() ? formerKey() : null,
    drawing.sides
      ? h(
          'div.facadeSides',
          h('span', L('Façade', 'Side')),
          h('div.seg.small', { role: 'group', 'aria-label': L('Façade', 'Side') }, ...drawing.sides)
        )
      : null
  )
/** The year of a study, or the part of it on screen. */
export function yearOfStudy(run: NeedRun, before: NeedRun | undefined, narrow: boolean, W: number) {
  const { period } = state,
    other = run === state.run ? yearBefore() : state.run,
    drawing = drawingOf(run, narrow, W)
  drawing.show(run, before, yearBefore() && other && other !== run ? [other as NeedRun] : [])
  if (period === 'year')
    return {
      drawing,
      nodes: [
        head(seasonsTitle(run), seasonsLead(run)),
        h(
          'div.frame',
          h('div.seasonNames', ...seasons().map(({ name, when }) => h('p', h('b', name), h('span.halfWhen', when)))),
          drawing.svg,
          under(drawing, run)
        ),
        ...largestWords(run, monthsIn('winter'), L('l’hiver, ', 'in winter, ')),
        total(run, before)
      ]
    }
  const part = partOf(period)
  return {
    drawing,
    nodes: [
      head(L('Apports et pertes de chaleur', 'Heat gains and losses'), partLead(run, period)),
      h(
        'div.frame',
        h(
          'figure.half',
          { class: hourOf(part) === 'dusk' ? 'winter' : 'summer' },
          h('figcaption', h('b', upper(during(period)))),
          drawing.svg
        ),
        under(drawing, run)
      ),
      ...largestWords(run, part, ''),
      total(run, before)
    ]
  }
}
