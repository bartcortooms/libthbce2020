// The large picture: the chosen figure seen as a year, as three days or as one hour. The sum under it leads to the
// figure, and the band of the year under both says when.
import { caveats } from './changes.ts'
import { h, el, fill, tooltip } from './dom.ts'
import { L, n, rich, stamp, monthNames, dayLabel } from './i18n.ts'
import { state, on, go, change, shown, reference, stale, backToShown } from './store.ts'
import { phone } from './phone.ts'
import { periods, tally } from './budget.ts'
import { choices } from './options.ts'
import { byUse, uses } from './curves.ts'
import { bbioAccount, cepAccount } from './accounts.ts'
import { figuresOf, digits, names, computed } from './figures.ts'
import { annual, hourly, useNames } from './energy.ts'
import { flowPicture } from './flow.ts'
import { lanesChart, season, warmDays } from './lanes.ts'
import { network, thermometer } from './moment.ts'
import { energyPicture } from './energy-flow.ts'
import { band, layersOf, byMonth, reading, gradient } from './band.ts'
import { ranking } from './rank.ts'
import { whyNodes } from './reasons.ts'
import { palette, heat } from './color.ts'
import { askedHere, attend, questionPanel, questionRow } from './asking.ts'
import { animate, daysOf, legal, monthOfDay, rowOf, sum, top, windowOf } from './tools.ts'
import type {
  Carrier,
  Computed,
  Curves,
  EnergyCurves,
  EnergyRun,
  Figure,
  HeatRun,
  Near,
  NeedCurves,
  NeedRun,
  Run,
  RunOf,
  Series,
  ShownRun,
  State,
  SummerCurves,
  Use
} from './types.ts'
import type { Offered } from './options.ts'
import type { Child } from './dom.ts'
import type { Flows } from './energy.ts'
import type { Lane } from './lanes.ts'
import type { Colour } from './color.ts'
import type { Unavailable } from './reasons.ts'

/** The picture is drawn narrow on a phone, and wherever its column is no wider than one. */
const isNarrow = () => el('stage').clientWidth < (phone() ? 880 : 840)
// A chart over time takes the width there is, so its words keep their size. The other upright pictures have one size.
const breadth = (narrow: boolean) => (narrow ? Math.max(330, Math.min(840, el('stage').clientWidth - 28)) : 1100)

// ---- Where to look first
// Rank calendar days in local time, including the short and long clock-change days.
// Open the peak hour within the chosen day so the hourly view follows the same event.
function peakOnDay(series: Series, peak: Series, cold = false) {
  const sums = new Float64Array(365),
    counts = new Uint8Array(365),
    hours: number[] = []
  for (let i = 0; i < series.length; i++) {
    const day = legal(i)[0]
    sums[day] += series[i]
    counts[day]++
    if (hours[day] === undefined || peak[i] > peak[hours[day]]) hours[day] = i
  }
  const scores = cold ? sums.map((total, day) => -total / counts[day]) : sums
  return hours[scores.indexOf(Math.max(...scores))]
}
/** The hours worth opening for a figure, the first one by default: [label, hour]. */
type Jump = [label: string, hour: number]
export function jumps(run: Run, fig = state.fig): Jump[] {
  // A link can ask for a figure that its house does not have, such as DH for an envelope without equipment.
  const { need, summer, energy } = run.curves,
    out: Jump[] = []
  const add = (label: string, hour: number | undefined) => {
    if (hour !== undefined) out.push([label, hour])
  }
  if (fig === 'bbio' && need) {
    add(L('Pic de chauffage', 'Peak heating'), top(need.heating))
    add(L('Pic de froid', 'Peak cooling'), top(need.cooling))
  }
  if (fig === 'dh' && summer) {
    const hour = top(summer.excess)
    if (hour === undefined) add(L('L’heure la plus chaude', 'The hottest hour'), top(summer.felt))
    else {
      const day = peakOnDay(summer.excess, summer.excess)
      add(L('Pic d’inconfort', 'Peak discomfort'), hour)
      if (day !== hour) add(L('Jour le plus inconfortable', 'Most uncomfortable day'), day)
    }
  }
  if (fig === 'cep' && energy) {
    add(L('Le jour le plus froid', 'The coldest day'), peakOnDay(energy.out, energy.bought, true))
    if (energy.produced) add(L('Le plus de soleil', 'Most sun'), top(energy.produced))
    else add(L('Un jour d’été', 'A summer day'), rowOf(200, 8))
  }
  return out.length ? out : [[L('Un jour d’hiver', 'A winter day'), rowOf(20, 8)]]
}
/** DH counts a part of the year only. A day outside it would show an empty picture, so the day that adds most stands in. */
export function seasonOf({ counted }: SummerCurves) {
  return [counted.findIndex(Boolean), counted.findLastIndex(Boolean)]
}
on('season', () => {
  const { moved, hour, run } = state
  if (state.fig !== 'dh') {
    if (moved && hour === moved.to) state.hour = moved.from
    state.moved = undefined
    return
  }
  if (!state.near || hour === undefined || !run!.curves.summer) return
  const [first, last] = seasonOf(run!.curves.summer)
  if (first < 0 || (hour >= first && hour <= last)) return
  state.moved = { from: hour, to: jumps(run!, 'dh')[0][1] }
  state.hour = state.moved.to
})
const standIn = () => {
  const { moved, hour, run } = state
  if (!moved || hour !== moved.to) return ''
  const day = dayLabel(legal(moved.from)[0]),
    some = top(run!.curves.summer!.excess) !== undefined
  return L(
    `Le DH ne compte pas le ${day} : voici ${some ? 'le pic d’inconfort' : 'l’heure la plus chaude'}. `,
    `DH does not count ${day}: here is ${some ? 'the peak of discomfort' : 'the hottest hour'} instead. `
  )
}
on('hour', () => {
  const run = state.run
  if (run) state.hour = jumps(run)[0][1]
})

/** Whether a year can show a figure: it was calculated, and its curves are there. */
export const available = <Fig extends Figure>(run: Run, fig: Fig): run is RunOf[Fig] =>
  fig === 'bbio'
    ? Boolean(run.curves.need)
    : fig === 'dh'
      ? Boolean(run.curves.summer) && computed(run.report.dh)
      : Boolean(run.curves.energy) && computed(run.report.cep)

const kwh = (value: number) => n(value, 0) + ' kWh'
const choose = (key: Offered) => go({ panel: key, sheet: phone() ? 'house' : '' })
const canPick = (key: Offered | undefined) =>
  Boolean(key) &&
  shown()?.inputs.example !== 'custom' &&
  state.inputs.example !== 'custom' &&
  choices(key!, state.inputs).length > 1
/** The picture of the year on screen. That of Bbio stays from one drawing to the next; both grow in the replay. */
let picture:
    | (Partial<Omit<ReturnType<typeof flowPicture>, 'grow'>> & {
        grow: (month: number, share: number, day: number) => void
      })
    | undefined,
  pictureKey: string | undefined,
  stopReplay: (() => void) | undefined

/** The words over a picture. A question on this figure takes their place over the year, and stands above them when closer. */
function head(title: string, lead: string, tools: Child) {
  const panel = askedHere() ? questionPanel(state.near ? [] : tools) : undefined
  if (panel && !state.near) return panel
  const words = h('header.stageHead', h('div', h('h2', title), h('p', rich(lead))), h('div.tools', tools))
  return panel ? h('div', panel, words) : state.near ? words : h('div', words, questionRow())
}
type Segment = [text: string, pressed: boolean, act: () => void]
const segment = (label: string, items: Segment[], cls = '') =>
  h(
    'div.seg' + cls,
    { role: 'group', 'aria-label': label },
    items.map(([text, pressed, act]) =>
      h('button', { type: 'button', 'aria-pressed': String(pressed), onclick: act }, text)
    )
  )
const distance = () =>
  h(
    'div.distance',
    h('span', L('Durée affichée', 'Time shown')),
    segment(
      L('Distance', 'Distance'),
      [L('L’année', 'The year'), L('Trois jours', 'Three days'), L('Une heure', 'One hour')].map(
        (text, near): Segment => [text, state.near === near, () => go({ near: near as Near })]
      )
    )
  )
function steps(run: Run) {
  const by = state.near === 1 ? 24 : 1
  const step = (way: 1 | -1) =>
    h(
      'button.round',
      {
        type: 'button',
        'aria-label':
          (way > 0 ? L('Avancer d’', 'Forward one ') : L('Reculer d’', 'Back one ')) +
          (by === 24 ? L('un jour', 'day') : L('une heure', 'hour')),
        onclick: () => go({ hour: Math.max(0, Math.min(8759, state.hour! + way * by)) })
      },
      way > 0 ? '›' : '‹'
    )
  return h(
    'div.jumps',
    step(-1),
    step(1),
    jumps(run).map(([label, hour]) =>
      h(
        'button.chip',
        { type: 'button', 'aria-pressed': String(state.hour === hour), onclick: () => go({ hour }) },
        label
      )
    )
  )
}

// ---- The year
function yearOfNeed(run: NeedRun, before: NeedRun | undefined, narrow: boolean) {
  const list = [...periods()].reverse(),
    single = typeof state.period === 'number',
    picked = single ? [state.period as number] : list.find(([id]) => id === state.period)![2]
  const values = Object.fromEntries(tally(run.report.heatBudget, picked).map(path => [path.id, path.value]))
  const when = single
    ? L('En ' + monthNames()[state.period as number], 'In ' + monthNames()[state.period as number])
    : {
        year: L('En un an', 'In a year'),
        winter: L('D’octobre à avril', 'From October to April'),
        summer: L('De juin à septembre', 'From June to September')
      }[state.period as 'year']
  const free = ['sun', 'opaque', 'internal'].reduce((acc, id) => acc + Math.max(0, values[id]), 0),
    hot = values.heating,
    cool = -values.cooling
  const parts = [
    hot >= 1 && L(`ajouter **${kwh(hot)}** de chauffage`, `add **${kwh(hot)}** of heating`),
    cool >= 1 && L(`retirer **${kwh(cool)}** de chaleur`, `remove **${kwh(cool)}** of heat`)
  ].filter(Boolean)
  const lead = L(
    `${when}, soleil et occupants apportent ${kwh(free)}. Pour rester entre les deux [[setpoint|consignes]], ${parts.length ? 'il faut ' + parts.join(' et ') : 'il n’y a rien à ajouter ni à retirer'}. Le Bbio compte ce [[need|besoin]].`,
    `${when}, sun and occupants bring in ${kwh(free)}. To stay between the two [[setpoint|setpoints]], ${parts.length ? 'you have to ' + parts.join(' and ') : 'there is nothing to add or remove'}. Bbio counts this [[need|need]].`
  )
  const names = { year: L('12 mois', '12 months'), winter: L('Hiver', 'Winter'), summer: L('Été', 'Summer') }
  const tools = [
    distance(),
    segment(
      L('Période', 'Period'),
      [
        ...list.map(([id]): Segment => [names[id], state.period === id, () => go({ period: id })]),
        ...(single ? [[monthNames()[state.period as number], true, () => {}] satisfies Segment] : [])
      ],
      '.small'
    )
  ]
  const key = [narrow, L('fr', 'en')].join()
  if (!picture?.show || pictureKey !== key) {
    picture = flowPicture({ narrow, onPick: choose, canPick })
    pictureKey = key
  }
  picture.show!(
    run,
    picked,
    before,
    state.before && state.before !== state.run ? [(run === state.run ? state.before : state.run) as NeedRun] : []
  )
  const darkest = picture.top!()
  return [
    head(L('D’où vient la chaleur, par où elle part', 'Where heat comes from, where it goes'), lead, tools),
    h(
      'div.frame',
      picture.svg,
      picture.hasPlan!()
        ? h(
            'span.turnHint',
            canPick('wall')
              ? narrow
                ? L('En kWh. Pivotez la maison, touchez une paroi.', 'In kWh. Rotate the house, tap a surface.')
                : L('Faites pivoter la maison ou sélectionnez une paroi.', 'Drag to rotate or select a surface.')
              : L('Faites pivoter la maison.', 'Drag to rotate the house.')
          )
        : null,
      darkest === undefined
        ? null
        : h(
            'div.scale',
            h(
              'span',
              narrow
                ? L('Chaleur perdue par m²', 'Heat lost per m²')
                : L('Couleur de la maison : chaleur perdue par m²', 'Colour of the house: heat lost per m²')
            ),
            h('i', { style: { background: gradient(heat) } }),
            h('span', n(darkest, 0) + ' kWh/m²')
          )
    ),
    total(run, before)
  ]
}
function yearOfHeat(run: HeatRun, before: HeatRun | undefined, narrow: boolean, W: number) {
  const chart = season({
      W,
      H: narrow ? 300 : 340,
      run,
      before,
      hour: state.hour,
      narrow,
      onPick: hour => go({ near: 1, hour })
    }),
    { excess } = run.curves.summer
  let hours = 0
  for (const value of excess) if (value > 0) hours++
  picture = { grow: (month, share, day) => chart.grow(day) }
  return [
    head(
      L('Quand la maison devient trop chaude', 'When the house gets too hot'),
      hours
        ? L(
            `Climatisation éteinte, année avec canicule. Chaque heure occupée au-dessus de la [[adaptive|limite de confort]] ajoute ses degrés de trop : **${n(hours, 0)} heures**, **${n(run.report.dh.value, 0)} °C·h**.`,
            `Air conditioning off, a year with a heatwave. Each occupied hour above the [[adaptive|comfort limit]] adds its excess degrees: **${n(hours, 0)} hours**, **${n(run.report.dh.value, 0)} °C·h**.`
          )
        : L(
            'Climatisation éteinte, année avec canicule. Aucune heure occupée ne dépasse la [[adaptive|limite de confort]].',
            'Air conditioning off, a year with a heatwave. No occupied hour goes above the [[adaptive|comfort limit]].'
          ),
      distance()
    ),
    h('div.frame', chart.svg),
    total(run, before)
  ]
}
const fuelWords = (f: Flows) =>
  (
    [
      ['grid', L('d’électricité', 'of electricity')],
      ['gas', L('de gaz', 'of gas')],
      ['wood', L('de bois', 'of wood')]
    ] as [Carrier, string][]
  )
    .filter(([id]) => f.sources[id] >= 500)
    .map(([id, name]) => kwh(f.sources[id] / 1000) + ' ' + name)
    .join(L(' et ', ' and '))
function yearOfEnergy(run: EnergyRun, before: EnergyRun | undefined, narrow: boolean) {
  const f = annual(run),
    others =
      state.before && state.before.curves.energy
        ? [annual((run === state.run ? state.before : state.run) as EnergyRun)]
        : [],
    k = (wh: number) => n(wh / 1000, 0)
  const second =
    f.air >= 500
      ? L(
          ` S’y ajoutent ${k(f.air)} kWh de chaleur prise à l’air.`,
          ` Another ${k(f.air)} kWh of heat is taken from the air.`
        )
      : L(
          ' Rien n’est pris à l’air : toute la chaleur vient de l’énergie consommée.',
          ' Nothing is taken from the air: all the heat comes from the energy used.'
        )
  const third = f.pv
    ? L(
        ` Ses panneaux produisent ${k(f.pv.produced)} kWh : ${k(f.pv.counted!)} servent à ces usages, ${k(f.pv.others!)} aux autres appareils, ${k(f.pv.exported)} partent au [[pv|réseau]].`,
        ` Its panels produce ${k(f.pv.produced)} kWh: ${k(f.pv.counted!)} serve these uses, ${k(f.pv.others!)} other appliances, ${k(f.pv.exported)} go to the [[pv|grid]].`
      )
    : ''
  return [
    head(
      L('Ce qui est acheté, ce qui devient chaleur', 'What is bought, what becomes heat'),
      L(`La maison achète **${fuelWords(f)}** par an.`, `The house buys **${fuelWords(f)}** a year.`) + second + third,
      distance()
    ),
    h('div.frame', energyPicture({ run, flows: f, others, before: before && annual(before), narrow })),
    total(run, before)
  ]
}

// ---- Three days
function threeDays(run: ShownRun, before: ShownRun | undefined, narrow: boolean, W: number) {
  // Only the curves of the figure on screen are read, and `available` has seen them.
  const { hour } = state as { hour: number },
    [first, from] = windowOf(hour),
    s = run.curves as Required<Curves>,
    b = before?.curves as Required<Curves> | undefined,
    range = L(`Du ${dayLabel(first)} au ${dayLabel(first + 2)}`, `${dayLabel(first)} to ${dayLabel(first + 2)}`)
  const chart = (lanes: Lane[]) =>
    lanesChart({
      W,
      from,
      count: 72,
      hour,
      narrow,
      lanes,
      off: s.summer && state.fig === 'dh' ? (r: number) => !s.summer.counted[r] : undefined,
      onPick: at => go({ near: 2, hour: at })
    })
  const span = (series: Series, size = 1000) => sum(series, from, Math.min(8760, from + 72)) / size
  if (state.fig === 'bbio') {
    const { need } = s,
      hot = span(need.heating),
      cool = span(need.cooling)
    const title =
      hot < 0.05 && cool < 0.05
        ? L('Trois jours sans besoin', 'Three days without a need')
        : hot >= cool
          ? L('Le chauffage comble ce qui manque', 'Heating fills what is missing')
          : L('Le froid retire ce qui est de trop', 'Cooling removes the excess')
    const amounts = [
      hot >= 0.05 && L(`**${n(hot, 1)} kWh** de chauffage`, `**${n(hot, 1)} kWh** of heating`),
      cool >= 0.05 && L(`**${n(cool, 1)} kWh** de froid`, `**${n(cool, 1)} kWh** of cooling`)
    ]
      .filter(Boolean)
      .join(L(' et ', ' and '))
    return [
      head(
        title,
        L(
          `${range}. En pointillé, la température que la maison prendrait seule à chaque heure. L’écart avec la température tenue est le besoin : ${amounts || 'aucun ici'}.`,
          `${range}. Dashed: the temperature the house would take on its own at each hour. The gap to the temperature held is the need: ${amounts || 'none here'}.`
        ),
        [distance(), steps(run)]
      ),
      h('div.frame', chart(needLanes(need, b?.need, narrow, true)))
    ]
  }
  if (state.fig === 'dh') {
    const add = span(s.summer.excess, 1),
      was = b && span(b.summer.excess, 1)
    return [
      head(
        L('La chaleur en trop, heure par heure', 'The excess heat, hour by hour'),
        standIn() +
          L(
            `${range}, année avec canicule. L’orange est ce que le DH additionne : **${n(add, 0)} °C·h** en trois jours${was !== undefined ? `, contre ${n(was, 0)} avant` : ''}. En gris, les heures non comptées : logement supposé vide, ou hors saison.`,
            `${range}, heatwave year. Orange is what DH adds up: **${n(add, 0)} °C·h** in three days${was !== undefined ? `, against ${n(was, 0)} before` : ''}. Grey hours are not counted: dwelling assumed empty, or out of season.`
          ),
        [distance(), steps(run)]
      ),
      h('div.frame', chart(heatLanes(s.summer, b?.summer, narrow, true)))
    ]
  }
  const f = annual(run as EnergyRun),
    bought = span(s.energy.bought),
    ofPump = f.given > 1.05 * f.used.heating && span(s.energy.given) > 0.1
  return [
    head(
      L('Quand la maison achète', 'When the house buys'),
      L(`${range} : **${n(bought, 1)} kWh** achetés.`, `${range}: **${n(bought, 1)} kWh** bought.`) +
        (ofPump
          ? L(
              ' Pour chauffer, une pompe à chaleur donne plus qu’elle ne consomme : ce rapport ([[cop|COP]]) change avec le temps qu’il fait.',
              ' To heat, a heat pump gives more than it uses: this ratio ([[cop|COP]]) changes with the weather.'
            )
          : '') +
        (s.energy.produced
          ? L(' Quand le soleil suffit, elle n’achète rien.', ' When the sun is enough, it buys nothing.')
          : ''),
      [distance(), steps(run)]
    ),
    h('div.frame', chart(energyLanes(run as EnergyRun, before as EnergyRun | undefined, narrow, ofPump)))
  ]
}
const read =
    <Key extends string>(record: Partial<Record<Key, Series>>, key: Key) =>
    (r: number) =>
      record[key]![r],
  old = <Key extends string>(record: Partial<Record<Key, Series>> | undefined, key: Key) => record && read(record, key)
function needLanes(s: NeedCurves, b: NeedCurves | undefined, narrow: boolean, full: boolean): Lane[] {
  return [
    {
      title: full ? L('Dans la maison', 'In the house') : L('Ce jour-là', 'That day'),
      unit: '°C',
      height: full && !narrow ? 142 : 130,
      lines: [
        ...(full ? [] : [{ name: L('dehors', 'outside'), v: read(s, 'out'), colour: palette.cooling }]),
        { name: L('seule', 'on its own'), v: read(s, 'alone'), colour: palette.mark, dash: true },
        { name: L('tenue', 'held'), v: read(s, 'held'), was: old(b, 'held'), colour: palette.felt, width: 2.6 }
      ],
      fill: full
        ? {
            a: read(s, 'alone'),
            b: read(s, 'held'),
            when: r => s.heating[r] > 0 || s.cooling[r] > 0,
            colour: r => palette[s.heating[r] > 0 ? 'heating-pale' : 'cooling-pale']
          }
        : undefined
    },
    {
      title: L('Besoin', 'Need'),
      unit: 'W',
      digits: 0,
      height: 66,
      zero: true,
      stacks: [
        { name: L('chauffage', 'heating'), v: read(s, 'heating'), colour: palette.heating },
        { name: L('froid', 'cooling'), v: read(s, 'cooling'), colour: palette.cooling }
      ],
      wasTotal: b && ((r: number) => b.heating[r] + b.cooling[r])
    },
    ...(full
      ? [
          {
            title: L('Dehors', 'Outside'),
            unit: '°C',
            height: 40,
            lines: [{ tip: L('Dehors', 'Outside'), v: read(s, 'out'), colour: palette.cooling }]
          },
          {
            title: L('Soleil entré par les fenêtres', 'Sun through the windows'),
            unit: 'W',
            digits: 0,
            height: 36,
            zero: true,
            stacks: [{ tip: L('Soleil', 'Sun'), v: (r: number) => Math.max(0, s.sun[r]), colour: palette.sun }],
            wasTotal: b && ((r: number) => Math.max(0, b.sun[r]))
          }
        ]
      : [])
  ]
}
function heatLanes(s: SummerCurves, b: SummerCurves | undefined, narrow: boolean, full: boolean): Lane[] {
  return [
    {
      title: full ? L('Température', 'Temperature') : L('Ce jour-là', 'That day'),
      unit: '°C',
      off: true,
      height: full ? (narrow ? 170 : 196) : 150,
      lines: [
        { name: L('dehors', 'outside'), v: read(s, 'out'), colour: palette.cooling, width: 1.4 },
        ...(full ? [{ name: L('masse', 'mass'), v: read(s, 'mass'), colour: palette.mass, width: 1.6 }] : []),
        { name: L('limite', 'limit'), v: read(s, 'limit'), colour: palette.ink, dash: true },
        { name: L('ressentie', 'felt'), v: read(s, 'felt'), was: old(b, 'felt'), colour: palette.felt, width: 2.8 }
      ],
      fill: { a: read(s, 'felt'), b: read(s, 'limit'), when: r => s.excess[r] > 0, colour: palette['excess-pale'] },
      note: r =>
        s.excess[r] > 0
          ? '+' + n(s.excess[r], 1) + ' °C·h'
          : s.counted[r]
            ? ''
            : L('Heure non comptée', 'Hour not counted')
    },
    ...(full
      ? [
          {
            title: L('Soleil entré par les fenêtres', 'Sun through the windows'),
            unit: 'W',
            digits: 0,
            height: 42,
            zero: true,
            stacks: [{ tip: L('Soleil', 'Sun'), v: read(s, 'sun'), colour: palette.sun }],
            wasTotal: old(b, 'sun')
          }
        ]
      : []),
    {
      title: L('Fenêtres ouvertes', 'Open windows'),
      unit: 'm²',
      height: full ? 42 : 56,
      zero: true,
      stacks: [{ tip: L('Ouverture', 'Opening'), v: read(s, 'opening'), colour: palette.opening }],
      wasTotal: old(b, 'opening')
    }
  ]
}
/** What a use buys in an hour, whatever the carrier. */
const buys = (energy: EnergyCurves, use: Use) => {
  const list = (['grid.', 'gas.', 'wood.'] as const)
    .map(carrier => energy[(carrier + use) as `${Carrier}.${Use}`])
    .filter(Boolean) as Series[]
  return list.length ? (r: number) => list.reduce((acc, series) => acc + series[r], 0) : undefined
}
function energyLanes(run: EnergyRun, before: EnergyRun | undefined, narrow: boolean, ofPump: boolean): Lane[] {
  const s = run.curves.energy,
    b = before?.curves.energy,
    names = useNames(),
    spent = (r: number) =>
      (['grid.', 'sun.', 'gas.', 'wood.'] as const).reduce(
        (acc, carrier) => acc + (s[(carrier + 'heating') as `${Carrier}.heating`]?.[r] ?? 0),
        0
      )
  return [
    {
      title: L('Acheté', 'Bought'),
      unit: 'Wh',
      digits: 0,
      height: narrow ? 150 : 170,
      zero: true,
      stacks: uses
        .map(use => ({
          name: narrow
            ? {
                heating: L('chauffage', 'heating'),
                water: L('eau', 'water'),
                cooling: L('froid', 'cooling'),
                light: L('lumière', 'light'),
                fans: L('ventil.', 'fans')
              }[use]
            : names[use].toLowerCase(),
          v: buys(s, use)!,
          colour: palette[('use-' + use) as `use-${Use}`]
        }))
        .filter(item => item.v),
      wasTotal: old(b, 'bought')
    },
    {
      title: L('Dehors', 'Outside'),
      unit: '°C',
      height: 48,
      lines: [{ tip: L('Dehors', 'Outside'), v: read(s, 'out'), colour: palette.cooling }]
    },
    ...(ofPump
      ? [
          {
            title: L('Chaleur donnée par kWh consommé pour chauffer', 'Heat given per kWh used for heating'),
            unit: '',
            height: 48,
            zero: true,
            stacks: [
              {
                tip: L('Rapport', 'Ratio'),
                v: (r: number) => (spent(r) > 20 ? s.given[r] / spent(r) : 0),
                colour: palette['from-air']
              }
            ]
          }
        ]
      : []),
    ...(s.produced
      ? [
          {
            title: L('Production des panneaux', 'Output of the panels'),
            unit: 'Wh',
            digits: 0,
            height: 48,
            zero: true,
            stacks: [{ tip: L('Production', 'Output'), v: read(s, 'produced'), colour: palette['from-sun'] }]
          }
        ]
      : [])
  ]
}

// ---- One hour: its picture, and its day beside it
function oneHour(run: ShownRun, before: ShownRun | undefined, narrow: boolean) {
  const { hour } = state as { hour: number },
    s = run.curves as Required<Curves>,
    title = stamp(hour, true).replace(' · ', ', '),
    tools = [distance(), steps(run)]
  const day = (lanes: Lane[]) =>
    lanesChart({
      W: narrow ? Math.min(480, breadth(true)) : 400,
      from: rowOf(legal(hour)[0], 0),
      count: 24,
      hour,
      narrow: true,
      lanes,
      off: state.fig === 'dh' ? (r: number) => !s.summer.counted[r] : undefined,
      onPick: at => go({ hour: at })
    })
  if (state.fig === 'bbio') {
    const { need } = s,
      hot = need.heating[hour],
      cool = need.cooling[hour]
    const words =
      hot > 0
        ? L(
            `Pour tenir ${n(need.heatTo[hour], 0)} °C ressentis, il faut **${n(hot, 0)} W** de chauffage.`,
            `Holding a felt temperature of ${n(need.heatTo[hour], 0)} °C takes **${n(hot, 0)} W** of heating.`
          )
        : cool > 0
          ? L(
              `Pour rester à ${n(need.coolTo[hour], 0)} °C ressentis, il faut retirer **${n(cool, 0)} W**.`,
              `Staying at a felt temperature of ${n(need.coolTo[hour], 0)} °C means removing **${n(cool, 0)} W**.`
            )
          : L('**Aucun besoin** à cette heure.', '**No need** at this hour.')
    return [
      head(
        title,
        L(
          `Le calcul réduit la maison à [[nodes|trois températures]] reliées entre elles. Seule, elle serait à ${n(need.alone[hour], 1)} °C pendant cette heure. ${words}`,
          `The calculation reduces the house to [[nodes|three linked temperatures]]. On its own it would be at ${n(need.alone[hour], 1)} °C during this hour. ${words}`
        ),
        tools
      ),
      h('div.frame.two', network(run as NeedRun, hour, narrow), day(needLanes(need, before?.curves.need, true, false)))
    ]
  }
  if (state.fig === 'dh') {
    const { summer } = s,
      excess = summer.excess[hour],
      counted = summer.counted[hour],
      open = summer.opening[hour] > 0.05
    const lead =
      standIn() +
      L('Année avec canicule. ', 'Heatwave year. ') +
      (counted
        ? excess > 0
          ? L(`Cette heure ajoute **${n(excess, 2)} °C·h** au DH.`, `This hour adds **${n(excess, 2)} °C·h** to DH.`)
          : L(
              'La maison reste sous la limite : cette heure n’ajoute rien.',
              'The house stays below the limit: this hour adds nothing.'
            )
        : L(
            'Cette heure n’est pas comptée : logement supposé vide, ou hors saison.',
            'This hour is not counted: the dwelling is assumed empty, or it is out of season.'
          ))
    const windows = !open
      ? L(' Les fenêtres sont fermées.', ' The windows are closed.')
      : L(
          ` Les fenêtres ouvertes échangent ${n(summer.flow[hour], 0)} m³ d’air par heure, à ${n(summer.out[hour], 1)} °C dehors contre ${n(summer.air[hour], 1)} °C dans la maison.`,
          ` The open windows exchange ${n(summer.flow[hour], 0)} m³ of air an hour, at ${n(summer.out[hour], 1)} °C outside against ${n(summer.air[hour], 1)} °C in the house.`
        )
    return [
      head(title, lead + windows, tools),
      h(
        'div.frame.two',
        thermometer(run as HeatRun, hour, narrow, before as HeatRun | undefined),
        day(heatLanes(summer, before?.curves.summer, true, false))
      )
    ]
  }
  const f = hourly(run as EnergyRun, hour)
  let lead = L(
    `Il fait ${n(s.energy.out[hour], 1)} °C dehors. La maison achète **${n(f.bought, 0)} Wh** pendant cette heure.`,
    `It is ${n(s.energy.out[hour], 1)} °C outside. The house buys **${n(f.bought, 0)} Wh** during this hour.`
  )
  if ((f.pv?.produced as number) > 1)
    lead += L(` Les panneaux produisent ${n(f.pv!.produced, 0)} Wh.`, ` The panels produce ${n(f.pv!.produced, 0)} Wh.`)
  if (f.owed > 50)
    lead += L(
      ` Le chauffage ne suffit pas à cette heure : ${n(f.owed, 0)} Wh sont reportés sur l’heure suivante.`,
      ` Heating falls short in this hour: ${n(f.owed, 0)} Wh are carried over to the next one.`
    )
  else if (f.carried > 50)
    lead += L(
      ` Le chauffage rattrape aussi ${n(f.carried, 0)} Wh qui manquaient à l’heure d’avant.`,
      ` Heating also makes up ${n(f.carried, 0)} Wh that were missing the hour before.`
    )
  return [head(title, lead, tools), h('div.frame', energyPicture({ run: run as EnergyRun, flows: f, narrow }))]
}

// ---- Under each yearly picture: the hours added up, against the ceiling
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
  const carriers = Object.entries(report.cep.detail.byCarrier) as [string, CarrierDetail][],
    active = (report.dh?.detail?.executedEquipment as { cooling?: string } | undefined)?.cooling !== 'NONE'
  const factor = { grid: 0, gas: 0, wood: 0 }
  for (const [name, item] of carriers)
    factor[/gas/i.test(name) ? 'gas' : /wood/i.test(name) ? 'wood' : 'grid'] = item.factor
  return uses
    .map((use): SumPart => {
      const points = carriers.reduce((acc, [, item]) => acc + byUse(item.byPost, use), 0),
        allowance = use === 'cooling' && !active
      return [
        points,
        allowance ? 'excess-pale' : (('use-' + use) as `use-${Use}`),
        allowance
          ? L('forfait d’été', 'summer allowance')
          : use === 'fans'
            ? L('ventilation', 'fans')
            : useNames()[use].toLowerCase(),
        n(points, 1),
        allowance
          ? undefined
          : i =>
              (['grid', 'gas', 'wood'] as const).reduce(
                (acc, carrier) =>
                  acc + factor[carrier] * (energy[(carrier + '.' + use) as `${Carrier}.${Use}`]?.[i] ?? 0),
                0
              )
      ]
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
      wood: [L('bois', 'wood'), 'wood']
    }
  const terms = (Object.entries(detail.byCarrier) as [string, CarrierDetail][])
    .filter(([name]) => f.sources[words[name]?.[1]] >= 500)
    .map(
      ([name, item]) =>
        `${n(f.sources[words[name][1]] / 1000, 0)} kWh ${L('d’' + words[name][0], 'of ' + words[name][0]).replace(/^d’(?=[gb])/, 'de ')} × ${n(item.factor, 1)}`
    )
  const allowance = (detail.coolingForfait?.finalKwhPerM2 ?? 0) * detail.byCarrier.electricity.factor
  return (
    L(
      `Cep, en kWh d’énergie primaire par m² : ${terms.length > 1 ? '(' + terms.join(' + ') + ')' : terms[0]} ÷ ${n(detail.referenceSurface.value, 0)} m²`,
      `Cep, in kWh of primary energy per m²: ${terms.length > 1 ? '(' + terms.join(' + ') + ')' : terms[0]} ÷ ${n(detail.referenceSurface.value, 0)} m²`
    ) +
    (allowance > 0.05
      ? L(
          `, plus un [[forfait|forfait]] de ${n(allowance, 1)} car le DH dépasse ${n((detail.coolingForfait as { lowerThreshold: number }).lowerThreshold, 0)}`,
          `, plus an [[forfait|allowance]] of ${n(allowance, 1)} because DH exceeds ${n((detail.coolingForfait as { lowerThreshold: number }).lowerThreshold, 0)}`
        )
      : '')
  )
}
function total(run: ShownRun, before: ShownRun | undefined) {
  const { fig } = state as { fig: Figure },
    { values, limits } = figuresOf(run.report),
    value = values[fig]!,
    was = before && figuresOf(before.report).values[fig],
    parts = partsOf(run, fig),
    small = isNarrow(),
    d = digits[fig]
  const marks: [value: number | undefined, label: string][] = [
    [limits[fig], L('plafond ', 'ceiling ') + n(limits[fig], d)]
  ]
  if (fig === 'dh') marks.unshift([350, L('dès 350 : ajout au Cep', 'from 350: adds to Cep')])
  if (fig === 'cep' && values.cepNr !== undefined && Math.abs(values.cepNr - value) < 0.05)
    marks.unshift([limits.cepNr, L('plafond Cep,nr ', 'Cep,nr ceiling ') + n(limits.cepNr, 1)])
  if (marks.length > 1 && fig === 'cep') marks[1][1] = L('plafond Cep ', 'Cep ceiling ') + n(limits.cep, d)
  const known = marks.filter(([x]) => x !== undefined) as [number, string][],
    top = Math.max(...known.map(([x]) => x), value, was ?? 0, 1) * (small ? 1.3 : 1.16),
    at = (x: number) => (100 * x) / top + '%'
  const fits = ([size, , name, calc]: SumPart) =>
    size / top > (name.length + calc.length + 2) * (small ? 0.0205 : 0.0062)
  // The total stands clear of a mark just beside the end of the bar.
  const near = known.map(([x]) => x).find(x => x > value && x - value < top * (small ? 0.17 : 0.075)) ?? value
  return h(
    'section.sum',
    h('p', rich(sentence(run, fig)), ' ', toNumbers()),
    h(
      'div.sumBar',
      {
        class: was !== undefined ? 'withBefore' : '',
        role: 'img',
        'aria-label':
          names()[fig].short +
          ' ' +
          n(value, d) +
          ' = ' +
          parts.map(([size, , name]) => name + ' ' + n(size, d)).join(' + ') +
          known
            .filter(([x]) => x !== 350 || fig !== 'dh')
            .map(([, label]) => ', ' + label)
            .join('')
      },
      known.map(([x, label], i) =>
        h(
          'span.ceiling',
          {
            class: (x < value ? 'inside ' : '') + (i % 2 ? 'high ' : '') + (x < 0.3 * top ? 'low' : ''),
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
              title: name + ' · ' + calc
            },
            fits(part) ? h('span', name + ' ', h('b', calc)) : null
          )
        })
      ),
      h('strong#sum-total', { style: { left: at(near) } }, '= ' + n(value, d)),
      was !== undefined
        ? h('span.was', { style: { left: at(was) } }, h('em', L('avant ', 'before ') + n(was, d)))
        : null
    ),
    // A part too thin for its name is named under the bar.
    parts.every(fits)
      ? null
      : h(
          'ul.keys.sumKeys',
          parts
            .filter(part => !fits(part))
            .map(([, colour, name, calc]) =>
              h('li', h('i', { style: { background: palette[colour] } }), name + ' ', h('b', calc))
            )
        )
  )
}

/** What the days or the hour on screen add to the figure of the year, and the way to the account of it. */
const toNumbers = () =>
  h(
    'button.link.toNumbers',
    { type: 'button', onclick: () => el('numbers').scrollIntoView({ block: 'start' }) },
    L('Voir le calcul ↓', 'See the calculation ↓')
  )
function adds(run: ShownRun) {
  const { fig, near, hour } = state as { fig: Figure; near: Near; hour: number },
    from = near === 1 ? windowOf(hour)[1] : hour,
    span = { from, to: Math.min(8760, from + (near === 1 ? 72 : 1)) },
    { value } = run.report[fig] as Computed<Figure>
  const [who, verb] =
    near === 1
      ? [L('Ces trois jours', 'These three days'), L('ajoutent', 'add')]
      : [L('Cette heure', 'This hour'), L('ajoute', 'adds')]
  const more = {
    bbio: () => {
      const { total } = bbioAccount(run as NeedRun, span)
      return `**${n(total, near === 1 ? 2 : total < 0.01 ? 4 : 3)} ${Math.abs(total) >= 2 ? 'points' : 'point'}**`
    },
    dh: () => `**${n(sum(run.curves.summer!.excess, span.from, span.to), 2)} °C·h**`,
    cep: () => `**${n(cepAccount(run as EnergyRun, span).total, near === 1 ? 2 : 4)} kWhep/m²**`
  }[fig]()
  return h(
    'p.adds',
    rich(
      L(
        `${who} ${verb} ${more} aux ${n(value, digits[fig])} du ${names()[fig].short} de l’année.`,
        `${who} ${verb} ${more} to the year’s ${names()[fig].short} of ${n(value, digits[fig])}.`
      )
    ),
    ' ',
    toNumbers()
  )
}

// ---- The year adding up
/** The figure as a sum: the year is swept once, and the picture, the bar and the figure grow with it. */
function replay(strip: ReturnType<typeof band>) {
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
      picture?.grow?.(month, (day - first) / (last - first), day)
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
    renderStage()
  }
  if (finished) stopReplay()
}

function year(run?: Run, before?: ShownRun) {
  const root = el('year')
  root.hidden = state.fig === 'what' || !run || !available(run, state.fig)
  if (root.hidden) return root.replaceChildren()
  const { near, hour, period, fig } = state as State & { fig: Figure; hour: number }
  const span: readonly [number, number] | undefined =
    near === 1
      ? [windowOf(hour)[0], windowOf(hour)[0] + 3]
      : near === 2
        ? [legal(hour)[0], legal(hour)[0] + 1]
        : fig === 'dh'
          ? warmDays(run as HeatRun, before as HeatRun | undefined)
          : typeof period === 'number'
            ? daysOf(period)
            : undefined
  const layers = layersOf(fig, run!)
  if (state.layer && !layers.some(([key]) => key === state.layer)) state.layer = ''
  // eslint-disable-next-line prefer-const -- the button drawn before it already names it
  let strip: ReturnType<typeof band>
  const actions = [
    near === 0
      ? jumps(run!).map(([label, at]) =>
          h(
            'button.chip',
            {
              type: 'button',
              title: stamp(at),
              onclick: () => {
                go({ near: 1, hour: at })
                el('image').scrollIntoView({ block: 'nearest' })
              }
            },
            label
          )
        )
      : null,
    before
      ? segment(
          L('Ce que montre la bande', 'What the band shows'),
          [
            [L('Cette maison', 'This house'), !state.delta, () => go({ delta: false })],
            [L('Écart', 'Change'), state.delta, () => go({ delta: true })]
          ],
          '.small'
        )
      : null,
    near === 0
      ? h(
          'button#replay.play',
          { type: 'button', onclick: () => replay(strip) },
          h('i', '▶'),
          L('Voir l’année s’additionner', 'Watch the year add up')
        )
      : null
  ]
  const chips = h(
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
  strip = band(root, {
    fig,
    layer: state.layer,
    run: run!,
    before,
    delta: state.delta && Boolean(before),
    span,
    spot: near ? hour : undefined,
    narrow: isNarrow(),
    actions,
    layers: chips,
    month: period,
    onPick: at => go({ hour: at, near: Math.max(1, near) as Near }),
    onMonth: fig === 'bbio' && near === 0 ? m => go({ period: period === m ? 'year' : m }) : undefined
  })
}

/** What stands in the place of a picture that cannot be drawn. */
function absent(run: Run) {
  const { name } = names()[state.fig as Figure]
  return h(
    'div.absent',
    h('h2', name + L(' : pas calculé pour cette maison', ': not calculated for this house')),
    whyNodes(run.report[state.fig as Figure] as Unavailable | undefined, run.shell),
    run.inputs.example === 'shell'
      ? h(
          'button.primary',
          { type: 'button', onclick: () => change({ example: 'rectangle' }) },
          L('Équiper cette maison', 'Give this house its equipment')
        )
      : null
  )
}
const waitingWords = () =>
  state.notice ||
  L(
    '8 760 heures, trois calculs : le premier demande quelques secondes.',
    '8,760 hours, three calculations: the first one takes a few seconds.'
  )

// The year under the picture stays where it is when the picture gives way to a shorter one.
let tallest = 0,
  tallestAt = 0
function steady(root: HTMLElement) {
  const width = root.clientWidth,
    narrow = isNarrow()
  if (width !== tallestAt || narrow) {
    tallest = 0
    tallestAt = width
  }
  root.style.minHeight = ''
  if (narrow || state.fig === 'what') return
  tallest = Math.max(tallest, root.offsetHeight)
  root.style.minHeight = tallest + 'px'
}

export function renderStage() {
  const root = el('image'),
    run = shown(),
    before = reference()
  stopReplay?.()
  tooltip()
  el('stage').setAttribute('aria-labelledby', 'tab-' + state.fig)
  el('image').dataset.narrow = isNarrow() as unknown as string
  if (state.fig === 'what') {
    picture = undefined
    fill(root, ranking(isNarrow()))
    steady(root)
    return year()
  }
  if (!run) {
    fill(
      root,
      h(
        'div.absent.first',
        h(
          'h2',
          state.error
            ? L('La première année n’a pas pu être calculée', 'The first year could not be calculated')
            : L('L’année se calcule', 'The year is being calculated')
        ),
        h('p', state.error || waitingWords()),
        state.error ? null : h('progress', { max: 1, value: state.progress })
      )
    )
    return year()
  }
  if (!available(run, state.fig)) {
    picture = undefined
    fill(root, absent(run))
    return year(run)
  }
  if (state.near && state.hour === undefined) state.hour = jumps(run)[0][1]
  const narrow = isNarrow(),
    W = breadth(narrow),
    other = before && available(before, state.fig) ? before : undefined
  if (state.fig !== 'bbio' || state.near) picture = undefined
  const parts: Node[] =
    state.near === 2
      ? oneHour(run, other, narrow)
      : state.near === 1
        ? threeDays(run, other, narrow, W)
        : { bbio: yearOfNeed, dh: yearOfHeat, cep: yearOfEnergy }[state.fig](run as never, other as never, narrow, W)
  if (state.fig === 'bbio' && !state.near && narrow) {
    // Let the reader see the whole house before the explanation on a small screen.
    const lead = (parts[0] as Element).querySelector('.stageHead p')
    if (lead) {
      lead.className = 'flowLead'
      parts.splice(2, 0, lead)
    }
  }
  // What a difference also includes is said under the picture it is read in.
  const notes = other ? caveats(other, run) : []
  fill(root, parts, state.near ? adds(run) : null, notes.length ? h('p.caveat', notes.join(' ')) : null)
  attend()
  steady(root)
  year(run, other)
}

/** The strip over the picture while it does not match the settings beside it. */
export function renderBusy() {
  const root = el('busy'),
    late = stale()
  document.body.dataset.stale = String(late)
  root.hidden = !late
  root.classList.toggle('still', !state.busy)
  if (!late) return root.replaceChildren()
  if (state.busy) {
    const known = root.querySelector('progress'),
      words = L('Calcul de l’année…', 'Calculating the year…') + (state.phase ? ' ' + state.phase : '')
    if (known) {
      known.value = state.progress
      root.querySelector('b')!.textContent = words
      return
    }
    return fill(
      root,
      h('b', words),
      h(
        'span',
        L('L’image et les chiffres sont encore ceux d’avant.', 'The picture and figures are still the previous ones.')
      ),
      h('progress', { max: 1, value: state.progress })
    )
  }
  fill(
    root,
    h(
      'b',
      { class: state.error ? 'bad' : '' },
      state.error
        ? L('Cette maison n’a pas pu être calculée', 'This house could not be calculated')
        : L('Il manque un fichier', 'A file is missing')
    ),
    h(
      'span',
      state.error || state.notice,
      ' ',
      L('L’image est celle de la maison d’avant.', 'The picture is that of the previous house.')
    ),
    h('button.link', { type: 'button', onclick: backToShown }, L('Revenir à cette maison', 'Go back to that house'))
  )
}
