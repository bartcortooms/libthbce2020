// What is said of the heat of a year or of a part of it: over its picture, and of its largest loss.
import { insideHeat } from './use-words.ts'
import { h } from './dom.ts'
import { L, monthNames, n, upper } from './i18n.ts'
import { lossNames, monthsIn, partOf, tally } from './budget.ts'
import { tooHot } from './curves.ts'
import { largestLoss, opensIn, planOf } from './losses.ts'
import { hasModel } from './model-view.ts'
import { massing } from './model.ts'
import { monthsBetween } from './picture-seasons.ts'
import { inTypical } from './picture-words.ts'
import { during } from './time.ts'
import { holds, isRange, legal, monthOfDay } from './tools.ts'
import type { Part } from './budget.ts'
import type { NeedRun, Period } from './types.ts'

export const kwh = (value: number) => n(value, 0) + ' kWh'
/** The heat of a part of the year in words: what sun and people bring, what the needs are, and the hours left uncounted. */
function readNeed(run: NeedRun, part: Part) {
  const values = Object.fromEntries(tally(run.report.heatBudget, part).map(path => [path.id, path.value])),
    { need } = run.curves,
    has = (day: number) => (isRange(part) ? holds(part, day) : part.includes(monthOfDay(day)))
  let tooWarm = 0
  for (let r = 0; r < 8760; r++) if (tooHot(need, r) && has(legal(r)[0])) tooWarm++
  return {
    free: ['sun', 'opaque', 'internal'].reduce((acc, id) => acc + Math.max(0, values[id]), 0),
    hot: values.heating,
    cool: -values.cooling,
    tooWarm
  }
}
const tooWarmHours = (count: number) =>
  count > 1
    ? L(`les ${n(count, 0)} heures trop chaudes`, `the ${n(count, 0)} hours`)
    : L('l’heure trop chaude', 'the hour')

/** What winter lacks and what summer has in excess, in the colours of the picture. */
export function seasonsTitle(run: NeedRun) {
  const { hot } = readNeed(run, monthsIn('winter')),
    { cool } = readNeed(run, monthsIn('summer')),
    amount = (value: number, need: 'hot' | 'cold', unit: string) => h('b', { class: need }, n(value, 0) + unit),
    // The unit is said once, with the first amount: the title holds on one line beside the accounts.
    unit = hot >= 1 ? '' : ' kWh'
  // Each season has its own words, which stand over its picture.
  return [
    h(
      'span.season',
      hot >= 1
        ? [L('L’hiver, il manque ', 'In winter '), amount(hot, 'hot', ' kWh'), L('. ', ' are missing. ')]
        : [L('L’hiver, il ne manque rien. ', 'In winter nothing is missing. ')]
    ),
    h(
      'span.season',
      cool >= 1
        ? [
            L('L’été, il y en a ', 'In summer '),
            amount(cool, 'cold', unit + L(' de trop', '')),
            L('.', ' are too many.')
          ]
        : [L('L’été, il n’y a rien de trop.', 'In summer nothing is too much.')]
    )
  ]
}
/** The whole year in a sentence, with the months that stand in neither picture. */
export function seasonsLead(run: NeedRun) {
  const months = monthsBetween(),
    all = readNeed(run, [...monthsIn('winter'), ...months, ...monthsIn('summer')]),
    rest = readNeed(run, months),
    heating = L(' de chauffage', ' of heating'),
    cooling = L(' de froid', ' of cooling'),
    some = ({ hot, cool }: { hot: number; cool: number }) =>
      [hot >= 0.5 && kwh(hot) + heating, cool >= 0.5 && kwh(cool) + cooling].filter(Boolean).join(L(' et ', ' and ')),
    name = upper(monthNames()[months[0]])
  return [
    inTypical(run) +
      L(', à la même échelle. ', ', on the same scale. ') +
      (some(rest)
        ? L(`${name}, entre les deux, ajoute ${some(rest)}. `, `${name}, between the two, adds ${some(rest)}. `)
        : L(`${name}, entre les deux, n’ajoute rien. `, `${name}, between the two, adds nothing. `)),
    L(
      `Le Bbio compte tout ce [[need|besoin]] : **${some(all) || 'aucun'}**`,
      `Bbio counts all of this [[need|need]]: **${some(all) || 'none'}**`
    ) +
      (all.tooWarm
        ? L(
            `, mais pas ${tooWarmHours(all.tooWarm)} hors saison de refroidissement`,
            `, but not ${tooWarmHours(all.tooWarm)} too hot outside the cooling season`
          )
        : '') +
      '.'
  ]
}

/** Which loss is the largest, beside what the colour of the house says: a dark part can be a small one. */
export function largestWords(run: NeedRun, part: Part, when: string) {
  const { screens, beside } = planOf(run)?.shape ?? {}
  const largest = largestLoss(run, part)
  if (!largest) return []
  const { id, value, share, densest } = largest,
    names = lossNames(opensIn(part))
  return [
    h(
      'p.largest',
      upper(when + L('la plus grosse perte : ', 'the largest loss: ')),
      h('b', names[id] + ', ' + kwh(value)),
      L(`, ${n(100 * share, 0)}\u00a0% de ce qui sort. `, `, ${n(100 * share, 0)}% of what goes out. `),
      densest &&
        (densest === id
          ? L('Par m² aussi, c’est la plus forte.', 'It is also the strongest for each m².')
          : L(`Par m², la plus forte : ${names[densest]}.`, `For each m², the strongest: ${names[densest]}.`) +
            // The building of a study keeps its own colours.
            (massing(run.house) ? L(' La couleur le montre.', ' The colour shows it.') : '')),
      // The model stands alone in this picture: what takes the sun of a wall is not in sight.
      hasModel() && (screens?.length || beside?.length)
        ? L(' Les ombres tiennent compte du voisinage.', ' The shadows include what is nearby.')
        : ''
    )
  ]
}

/** What the thin outlines are, for a picture that has some. */
export const formerKey = () => h('span.formerKey', h('i'), L('Contour : avant', 'Outline: before'))

/** What a part of the year brings and asks for. */
export function partLead(run: NeedRun, period: Exclude<Period, 'year'>) {
  const when = inTypical(run, upper(during(period))),
    { free, hot, cool, tooWarm } = readNeed(run, partOf(period))
  const parts = [
    hot >= 1 && L(`ajoute **${kwh(hot)}** de chauffage`, `adds **${kwh(hot)}** of heating`),
    cool >= 1 && L(`retire **${kwh(cool)}** de chaleur`, `removes **${kwh(cool)}** of heat`)
  ].filter(Boolean)
  return L(
    `${when}, soleil, ${insideHeat(run.house).toLowerCase()} apportent ${kwh(free)}. Pour rester entre les deux [[setpoint|consignes]], le calcul ${parts.length ? parts.join(' et ') : 'n’ajoute et ne retire rien'}. Le Bbio compte ce [[need|besoin]]${tooWarm ? ` et non ${tooWarmHours(tooWarm)} hors saison de refroidissement` : ''}.`,
    `${when}, sun, ${insideHeat(run.house).toLowerCase()} bring in ${kwh(free)}. To stay between the two [[setpoint|setpoints]], the calculation ${parts.length ? parts.join(' and ') : 'adds and removes nothing'}. Bbio counts this [[need|need]]${tooWarm ? `, but not ${tooWarmHours(tooWarm)} too hot outside the cooling season` : ''}.`
  )
}
