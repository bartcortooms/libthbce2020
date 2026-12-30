// A figure seen hour by hour, over three days or as many as were chosen up to a week.
import { supposedEmpty, wholeOf } from './home-words.ts'
import { h } from './dom.ts'
import { L, n } from './i18n.ts'
import { go, state } from './store.ts'
import { tooHot } from './curves.ts'
import { annual } from './energy.ts'
import { heliodon } from './heliodon.ts'
import { energyLanes, heatLanes, needLanes } from './lanes-by-figure.ts'
import { lanesChart } from './lanes.ts'
import { head, outOfSeason, typicalYear } from './picture-words.ts'
import { daysCount, daysDrawn, daysWords } from './time.ts'
import { around, lengthOf, rowsIn, sum } from './tools.ts'
import type { Lane } from './lanes.ts'
import type { Curves, EnergyRun, Series, ShownRun } from './types.ts'

/** `more` is what the charts can take of the room under them, in pixels. */
export function threeDays(run: ShownRun, before: ShownRun | undefined, narrow: boolean, W: number, more = 0) {
  // Only the curves of the figure on screen are read, and `available` has seen them.
  const { hour } = state as { hour: number },
    days = daysDrawn(state),
    many = lengthOf(days),
    { from, to } = rowsIn(days),
    count = to - from,
    s = run.curves as Required<Curves>,
    b = before?.curves as Required<Curves> | undefined,
    range = daysWords(days),
    // A title gives the figure of these days.
    within = L(' en ', ' in ') + daysCount(many)
  // The house under the sun of the hour stands beside the days, or over them on a phone.
  const beside = W >= 740,
    side = beside ? Math.round(Math.min(400, W * 0.33)) : Math.min(W, 420)
  function chart(given: Lane[]) {
    const share = 1 + more / given.reduce((all, { height }) => all + height, 0),
      lanes = more ? given.map(lane => ({ ...lane, height: Math.floor(lane.height * share) })) : given
    const linked: { point?: (row: number | undefined) => void } = {}
    const drawn = lanesChart({
      W: beside ? W - side - 26 : W,
      from,
      count,
      hour,
      narrow,
      lanes,
      off: s.summer && state.fig === 'dh' ? (r: number) => !s.summer.counted[r] : undefined,
      onPick: at => go({ near: 2, hour: at }),
      onPoint: row => linked.point?.(row)
    })
    const model = heliodon({
      run,
      W: side,
      H: Math.round(side * (beside ? 0.94 : 0.6)),
      hour,
      warm: state.fig === 'dh',
      rows: { from, to },
      onHour: drawn.point
    })
    if (model) linked.point = model.point
    return model ? h('div.withModel', { class: beside ? 'beside' : '' }, drawn, model.node) : drawn
  }
  const span = (series: Series, size = 1000) => sum(series, from, to) / size
  if (state.fig === 'bbio') {
    const { need } = s,
      hot = span(need.heating),
      cool = span(need.cooling),
      hours = Array.from({ length: count }, (_, i) => around(from + i)).filter(r => tooHot(need, r)),
      top = hours.reduce((max, r) => Math.max(max, need.alone[r]), 0)
    const amounts = [
      hot >= 0.05 && L(`${n(hot, 1)} kWh de chauffage`, `${n(hot, 1)} kWh of heating`),
      cool >= 0.05 && L(`${n(cool, 1)} kWh de froid`, `${n(cool, 1)} kWh of cooling`)
    ]
      .filter(Boolean)
      .join(L(' et ', ' and '))
    const title = amounts
      ? amounts + within
      : hours.length
        ? L('Trop chaud, mais aucun froid compté', 'Too hot, but no cooling counted')
        : L('Ni chauffage ni froid', 'No heating or cooling') + within
    // In these hours the two temperatures are one, so the gap between them has nothing to explain.
    const overheated = hours.length
      ? L(
          ` En orange, **${hours.length} heure${hours.length > 1 ? 's' : ''} au-dessus de la limite**, jusqu’à ${n(top, 1)} °C : ${outOfSeason(need, hours)}.`,
          ` In orange, **${hours.length} hour${hours.length > 1 ? 's' : ''} above the limit**, up to ${n(top, 1)} °C: ${outOfSeason(need, hours)}.`
        )
      : ''
    const gap =
      amounts || !hours.length
        ? L(
            ` En pointillé, la température que ${wholeOf(run.house).the} prendrait seul${wholeOf(run.house).e} à chaque heure. L’écart avec la température tenue est le besoin${amounts ? '' : ' : aucun ici'}.`,
            ` Dashed: the temperature ${wholeOf(run.house).the} would take on its own at each hour. The gap to the temperature held is the need${amounts ? '' : ': none here'}.`
          )
        : ''
    return [
      head(title, range + ', ' + typicalYear(run) + '.' + gap + overheated),
      h('div.frame', chart(needLanes(need, b?.need, narrow, true, hours.length > 0)))
    ]
  }
  if (state.fig === 'dh') {
    const add = span(s.summer.excess, 1),
      was = b && span(b.summer.excess, 1)
    return [
      head(
        add >= 0.5
          ? L(`${n(add, 0)} °C·h d’inconfort`, `${n(add, 0)} °C·h of discomfort`) + within
          : L('Aucun inconfort compté', 'No discomfort counted') + within,
        L(
          `${range}, année avec canicule. L’orange est ce que le DH additionne${was !== undefined ? ` : ${n(was, 0)} °C·h avant le changement` : ''}. En gris, les heures non comptées : ${supposedEmpty(run.house)}, ou hors saison.`,
          `${range}, heatwave year. Orange is what DH adds up${was !== undefined ? `: ${n(was, 0)} °C·h before the change` : ''}. Grey hours are not counted: ${supposedEmpty(run.house)}, or out of season.`
        )
      ),
      h('div.frame', chart(heatLanes(s.summer, b?.summer, narrow, true)))
    ]
  }
  const f = annual(run as EnergyRun),
    bought = span(s.energy.bought),
    ofPump = f.given > 1.05 * f.used.heating && span(s.energy.given) > 0.1
  return [
    head(
      L(`${n(bought, 1)} kWh achetés`, `${n(bought, 1)} kWh bought`) + within,
      `${range}, ${typicalYear(run)}.` +
        (ofPump
          ? L(
              ' Pour chauffer, une pompe à chaleur donne plus qu’elle ne consomme : ce rapport ([[cop|COP]]) change avec le temps qu’il fait.',
              ' To heat, a heat pump gives more than it uses: this ratio ([[cop|COP]]) changes with the weather.'
            )
          : '') +
        (s.energy.produced
          ? L(
              ' Aux heures où les panneaux suffisent, rien n’est acheté.',
              ' In hours when the panels are enough, nothing is bought.'
            )
          : '')
    ),
    h('div.frame', chart(energyLanes(run as EnergyRun, before as EnergyRun | undefined, narrow, ofPump)))
  ]
}
