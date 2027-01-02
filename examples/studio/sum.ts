// Under each picture, the figure as a sum: the parts of a year against the ceiling, or what the hours on screen add.
import { withoutHomes } from './use-words.ts'
import { el, h } from './dom.ts'
import { fixed, L, monthNames, n, rich } from './i18n.ts'
import { state } from './store.ts'
import { bbioAccount, cepAccount } from './accounts.ts'
import { byMonth, reading } from './band.ts'
import { palette } from './color.ts'
import { byUse, uses } from './curves.ts'
import { annual, sourceOf, useNames } from './energy.ts'
import { hasLift } from './home-words.ts'
import { allowanceFrom, asOne, digits, figuresOf, incomparable, names, tooLowWords } from './figures.ts'
import { hasWeek } from './week.ts'
import { hasChanges } from './each-change-door.ts'
import { isNarrow, phone } from './screen.ts'
import { toView } from './view.ts'
import { daysDrawn, theseDays } from './time.ts'
import { legal, lengthOf, monthOfDay, rowsIn, sum } from './tools.ts'
import type { Colour } from './color.ts'
import type {
  Carrier,
  Computed,
  Curves,
  EnergyRun,
  Figure,
  Figures,
  HeatRun,
  Near,
  NeedRun,
  ShownRun,
  Use
} from './types.ts'

/** The parts of a figure. `step(i)` is what an hour adds, in any unit: the parts of the bar grow with it. */
type SumPart = [size: number, tone: Colour, name: string, calc: string, step: ((hour: number) => number) | undefined]
export function partsOf(run: ShownRun, fig: Figure): SumPart[] {
  // Only what belongs to `fig` is read.
  const { need, energy } = run.curves as Required<Curves>,
    { report } = run as NeedRun & HeatRun & EnergyRun
  if (fig === 'bbio') {
    const { components: c, weightedComponents: w } = report.bbio.detail
    return [
      [w.heating, 'heating', L('chauffage', 'heating'), `2 × ${n(c.heatingNeeds, 1)}`, i => need.heating[i]],
      [w.cooling, 'cooling', L('froid', 'cooling'), `2 × ${n(c.coolingNeeds, 1)}`, i => need.cooling[i]],
      [w.lighting, 'sun', L('éclairage', 'lighting'), `5 × ${n(c.lightingNeeds, 1)}`, i => need.light[i]]
    ]
  }
  if (fig === 'dh') {
    const by = byMonth(reading('dh', '', run)),
      best = by.indexOf(Math.max(...by)),
      { excess } = run.curves.summer!,
      rest = Math.max(0, report.dh.value - by[best]),
      inBest = (i: number) => monthOfDay(legal(i)[0]) === best
    return by[best] > 0
      ? [
          [by[best], 'excess', monthNames()[best], n(by[best], 0), i => (inBest(i) ? excess[i] : 0)],
          [rest, 'excess-pale', L('autres mois', 'other months'), n(rest, 0), i => (inBest(i) ? 0 : excess[i])]
        ]
      : []
  }
  const { byCarrier, coolingForfait } = report.cep.detail,
    carriers = Object.entries(byCarrier) as [string, CarrierDetail][],
    // The method adds the allowance to the electricity for cooling. In a building one part can have it beside the air
    // conditioners of another.
    allowance = (coolingForfait?.finalKwhPerM2 ?? 0) * (byCarrier.electricity?.factor ?? 0)
  const factor = { grid: 0, gas: 0, wood: 0, network: 0 }
  for (const [name, item] of carriers) factor[sourceOf(name)] = item.factor
  return uses
    .flatMap((use): SumPart[] => {
      const all = carriers.reduce((acc, [, item]) => acc + byUse(item.byPost, use), 0),
        points = use === 'cooling' ? all - allowance : all,
        bought: SumPart = [
          points,
          ('use-' + use) as `use-${Use}`,
          use === 'fans'
            ? hasLift(run.house)
              ? L('ventilation et ascenseur', 'fans and lift')
              : L('ventilation', 'fans')
            : useNames()[use].toLowerCase(),
          n(points, 1),
          i =>
            (['grid', 'gas', 'wood', 'network'] as const).reduce(
              (acc, carrier) =>
                acc + factor[carrier] * (energy[(carrier + '.' + use) as `${Carrier}.${Use}`]?.[i] ?? 0),
              0
            )
        ]
      return use === 'cooling'
        ? [bought, [allowance, 'excess-pale', L('forfait d’été', 'summer allowance'), n(allowance, 1), undefined]]
        : [bought]
    })
    .filter(([points]) => points > 0.05)
}
/** What the report of the library says of one carrier. */
type CarrierDetail = { factor: number; byPost: Parameters<typeof byUse>[0] }
function sentence(run: ShownRun, fig: Figure) {
  if (fig === 'bbio')
    return L(
      'Bbio, en points : chaque kWh/m² de chauffage ou de froid compte double, l’éclairage cinq fois',
      'Bbio, in points: each kWh/m² of heating or cooling counts double, lighting five times'
    )
  if (fig === 'dh')
    return L(
      'DH, en °C·h : un degré de trop pendant une heure compte 1',
      'DH, in °C·h: one degree too many for one hour counts 1'
    )
  const { detail } = (run as EnergyRun).report.cep,
    f = annual(run as EnergyRun),
    words: Record<string, [name: string, id: Carrier]> = {
      electricity: [L('électricité', 'electricity'), 'grid'],
      naturalGas: [L('gaz', 'gas'), 'gas'],
      wood: [L('bois', 'wood'), 'wood'],
      networkHeat: [L('chaleur du réseau', 'heat from the network'), 'network']
    }
  const terms = (Object.entries(detail.byCarrier) as [string, CarrierDetail][])
    .filter(([name]) => f.sources[words[name]?.[1]] >= 500)
    .map(
      ([name, item]) =>
        `${n(f.sources[words[name][1]] / 1000, 0)} kWh ${L('d’' + words[name][0], 'of ' + words[name][0]).replace(/^d’(?=[gbc])/, 'de ')} × ${n(item.factor, 1)}`
    )
  const allowance = (detail.coolingForfait?.finalKwhPerM2 ?? 0) * detail.byCarrier.electricity.factor
  // Of a building in parts, one DH above the threshold is enough.
  const [whose, which] = run.parts ? ['un DH', 'a DH'] : ['le DH', 'DH']
  return (
    L(
      `Cep, en kWh d’énergie primaire par m² : ${terms.length > 1 ? '(' + terms.join(' + ') + ')' : terms[0]} ÷ ${n(detail.referenceSurface.value, 0)} m²`,
      `Cep, in kWh of primary energy per m²: ${terms.length > 1 ? '(' + terms.join(' + ') + ')' : terms[0]} ÷ ${n(detail.referenceSurface.value, 0)} m²`
    ) +
    (allowance > 0.05
      ? L(
          `, plus un [[forfait|forfait]] de ${n(allowance, 1)} car ${whose} dépasse ${n((detail.coolingForfait as { lowerThreshold: number }).lowerThreshold, 0)}`,
          `, plus an [[forfait|allowance]] of ${n(allowance, 1)} because ${which} exceeds ${n((detail.coolingForfait as { lowerThreshold: number }).lowerThreshold, 0)}`
        )
      : '')
  )
}
/** Two ceilings with less room between them than a name takes: each name then goes to its own side. */
function sides(marks: readonly (readonly [number, string])[], top: number, small: boolean) {
  const [low, high] = marks.map(([x]) => x).toSorted((a, b) => a - b),
    // On a phone the first name stands higher.
    close = !small && ((high - low) / top) * el('stage').clientWidth < 130
  return (x: number) => (close ? (x === low ? 'ends' : 'starts') : '')
}
/** The first threshold of DH. It adds an allowance to Cep, but not where there is an air conditioner. Without a Cep the page does not know. */
function firstThreshold({ house, report }: ShownRun): [value: number, label: string][] {
  // It is one of homes.
  if (withoutHomes(house)) return []
  const item = (report.cep as { detail?: { coolingForfait?: object } } | undefined)?.detail?.coolingForfait
  return [
    [
      allowanceFrom,
      item && !('status' in item)
        ? L(`dès ${allowanceFrom} : ajout au Cep`, `from ${allowanceFrom}: adds to Cep`)
        : L(`premier seuil ${allowanceFrom}`, `first threshold ${allowanceFrom}`)
    ]
  ]
}
/** A Cep that says too little says so right under it. */
const countedLow = (fig: Figure, item: Figures) =>
  incomparable(fig, item) ? h('p.tooLow', h('strong', tooLowWords())) : null
export function total(run: ShownRun, before: ShownRun | undefined) {
  const { fig } = state as { fig: Figure },
    item = figuresOf(run.report),
    { values, limits } = item,
    value = values[fig]!,
    was = before && figuresOf(before.report).values[fig],
    parts = partsOf(run, fig),
    small = isNarrow(),
    d = digits[fig]
  const marks: [value: number | undefined, label: string][] = [
    [limits[fig], L('plafond ', 'ceiling ') + n(limits[fig], d)]
  ]
  if (fig === 'dh') marks.unshift(...firstThreshold(run))
  if (fig === 'cep' && asOne(item))
    marks.unshift([limits.cepNr, L('plafond Cep,nr ', 'Cep,nr ceiling ') + n(limits.cepNr, 1)])
  if (marks.length > 1 && fig === 'cep') marks[1][1] = L('plafond Cep ', 'Cep ceiling ') + n(limits.cep, d)
  const known = marks.filter(([x]) => x !== undefined) as [number, string][],
    top = Math.max(...known.map(([x]) => x), value, was ?? 0, 1) * (small ? 1.3 : 1.16),
    at = (x: number) => (100 * x) / top + '%'
  const wide = el('stage').clientWidth,
    fits = ([size, , name, calc]: SumPart) =>
      size / top > (name.length + calc.length + 2) * (small ? 0.0205 : 7.4 / wide)
  const sideOf = sides(known, top, small)
  // The picture can show a season or a month. The figure is always that of the year, and its bar says so.
  const whole = state.period !== 'year' ? L('Sur l’année entière', 'Over the whole year') : ''
  // The total stands clear of a mark just beside the end of the bar.
  const near = known.map(([x]) => x).find(x => x > value && x - value < top * (small ? 0.17 : 0.075)) ?? value
  return h(
    'section.sum',
    // Over the start of the bar there is room for a word, unless a ceiling is named there.
    {
      class: fig === 'cep' && Math.min(...known.map(([x]) => x)) > 0.4 * top ? 'freeStart' : '',
      style: { '--was': was === undefined ? '' : `calc(${at(was)} - 12px)` }
    },
    h('p', whole ? h('strong', whole + '. ') : null, rich(sentence(run, fig) + '.'), ' ', toNumbers()),
    countedLow(fig, item),
    h(
      'div.sumBar',
      {
        // A mark far to the left stands where the names begin: they go under it.
        class: was === undefined ? '' : was < 0.45 * top ? 'withBefore early' : 'withBefore',
        role: 'img',
        'aria-label':
          (whole ? whole + ', ' : '') +
          names()[fig].short +
          ' ' +
          fixed(value, d) +
          ' = ' +
          parts.map(([size, , name]) => name + ' ' + n(size, d)).join(' + ') +
          known
            .filter(([x]) => x !== allowanceFrom || fig !== 'dh')
            .map(([, label]) => ', ' + label)
            .join('')
      },
      known.map(([x, label], i) =>
        h(
          'span.ceiling',
          {
            class: (x < value ? 'inside ' : '') + (i % 2 ? 'high ' : '') + (x < 0.3 * top ? 'low ' : '') + sideOf(x),
            style: { left: at(x) }
          },
          h('em', label)
        )
      ),
      h(
        'div#sum-parts.sumParts',
        { style: { width: at(value) } },
        parts.map(part => {
          const [size, colour, name, calc] = part
          return h(
            'i',
            {
              style: { flex: size + ' 0 0', background: palette[colour] },
              'data-tone': colour,
              'data-size': size,
              title: name + ' · ' + calc,
              hidden: !(size > 0)
            },
            fits(part) ? h('span', name + ' ', h('b', calc)) : null
          )
        })
      ),
      h('strong#sum-total', { style: { left: at(near) } }, '= ' + fixed(value, d)),
      was !== undefined
        ? h('span.was', { style: { left: at(was) } }, h('em', L('avant ', 'before ') + fixed(was, d)))
        : null
    ),
    // A part too thin for its name is named under the bar, in the row where the mark of the house before stands.
    h(
      'div.sumFoot',
      parts.every(fits)
        ? null
        : h(
            'ul.keys.sumKeys',
            parts
              .filter(part => !fits(part))
              .map(([, colour, name, calc]) =>
                h(
                  'li',
                  { 'data-tone': colour },
                  h('i', { style: { background: palette[colour] } }),
                  name + ' ',
                  h('b', calc)
                )
              )
          )
    )
  )
}

/** What the days or the hour on screen add to the figure of the year, and the way to the account of it. */
const toNumbers = () =>
  state.view === 'calc'
    ? null
    : [
        h(
          'button.link.toNumbers',
          { type: 'button', onclick: () => toView('calc') },
          L('Voir le calcul', 'See the calculation')
        ),
        // A phone has no room for the switch over its picture.
        phone() && hasWeek()
          ? h(
              'button.link.toWeek',
              { type: 'button', onclick: () => toView('week') },
              L('Voir la semaine', 'See the week')
            )
          : null,
        phone() && hasChanges()
          ? h(
              'button.link.toChanges',
              { type: 'button', onclick: () => toView('changes') },
              L('Voir l’effet de chaque changement', 'See the effect of each change')
            )
          : null
      ]
export function adds(run: ShownRun) {
  const { fig, near, hour } = state as { fig: Figure; near: Near; hour: number },
    days = near === 1 ? daysDrawn(state) : undefined,
    several = days && lengthOf(days) > 1,
    span = days ? rowsIn(days) : { from: hour, to: hour + 1 },
    { value } = run.report[fig] as Computed<Figure>
  const [who, verb] = days
    ? [theseDays(lengthOf(days)), several ? L('ajoutent', 'add') : L('ajoute', 'adds')]
    : [L('Cette heure', 'This hour'), L('ajoute', 'adds')]
  const more = {
    bbio: () => {
      const { total } = bbioAccount(run as NeedRun, span)
      return `**${n(total, near === 1 ? 2 : total < 0.01 ? 4 : 3)} ${Math.abs(total) >= 2 ? 'points' : L('point', 'points')}**`
    },
    dh: () => `**${n(sum(run.curves.summer!.excess, span.from, span.to), 2)} °C·h**`,
    cep: () => `**${n(cepAccount(run as EnergyRun, span).total, near === 1 ? 2 : 4)} kWhep/m²**`
  }[fig]()
  return h(
    'p.adds',
    rich(
      L(
        `${who} ${verb} ${more} aux ${fixed(value, digits[fig])} du ${names()[fig].short} de l’année.`,
        `${who} ${verb} ${more} to the year’s ${names()[fig].short} of ${fixed(value, digits[fig])}.`
      )
    ),
    ' ',
    toNumbers()
  )
}
