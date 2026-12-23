// A figure seen as a whole year: the heat balance on the house, the hot hours of the summer, the energy bought.
import { h } from './dom.ts'
import { L, monthNames, n } from './i18n.ts'
import { go, shown, state } from './store.ts'
import { gradient } from './band.ts'
import { allowanceFrom, figuresOf } from './figures.ts'
import { periods, tally } from './budget.ts'
import { heat } from './color.ts'
import { tooHot } from './curves.ts'
import { energyPicture } from './energy-flow.ts'
import { annual } from './energy.ts'
import { flowPicture } from './flow.ts'
import { season } from './lanes.ts'
import { choices } from './options.ts'
import { distance, head, inTypical, segment } from './picture-words.ts'
import { phone, within } from './screen.ts'
import { total } from './sum.ts'
import { legal, monthOfDay } from './tools.ts'
import type { Flows } from './energy.ts'
import type { Offered } from './options.ts'
import type { Segment } from './picture-words.ts'
import type { Carrier, Computed, EnergyRun, HeatRun, NeedRun } from './types.ts'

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
  pictureKey: string | undefined

/** The picture shows the year as far as a day of a month: see the replay. */
export const grow = (month: number, share: number, day: number) => picture?.grow?.(month, share, day)
/** Another picture takes the place of the year. */
export const leave = () => {
  picture = undefined
}

export function yearOfNeed(run: NeedRun, before: NeedRun | undefined, narrow: boolean, W: number) {
  const list = [...periods()].reverse(),
    single = typeof state.period === 'number',
    picked = single ? [state.period as number] : list.find(([id]) => id === state.period)![2]
  const values = Object.fromEntries(tally(run.report.heatBudget, picked).map(path => [path.id, path.value]))
  const span = single
      ? L('En ' + monthNames()[state.period as number], 'In ' + monthNames()[state.period as number])
      : {
          year: '',
          winter: L('D’octobre à avril', 'From October to April'),
          summer: L('De juin à septembre', 'From June to September')
        }[state.period as 'year'],
    when = inTypical(run, span)
  const free = ['sun', 'opaque', 'internal'].reduce((acc, id) => acc + Math.max(0, values[id]), 0),
    hot = values.heating,
    cool = -values.cooling,
    { need } = run.curves
  let tooWarm = 0
  for (let r = 0; r < 8760; r++) if (tooHot(need, r) && picked.includes(monthOfDay(legal(r)[0]))) tooWarm++
  const parts = [
    hot >= 1 && L(`ajoute **${kwh(hot)}** de chauffage`, `adds **${kwh(hot)}** of heating`),
    cool >= 1 && L(`retire **${kwh(cool)}** de chaleur`, `removes **${kwh(cool)}** of heat`)
  ].filter(Boolean)
  const lead = L(
    `${when}, soleil et occupants apportent ${kwh(free)}. Pour rester entre les deux [[setpoint|consignes]], le calcul ${parts.length ? parts.join(' et ') : 'n’ajoute et ne retire rien'}. Le Bbio compte ce [[need|besoin]]${tooWarm ? ` et non ${tooWarm > 1 ? `les ${n(tooWarm, 0)} heures trop chaudes` : 'l’heure trop chaude'} hors saison de refroidissement` : ''}.`,
    `${when}, sun and occupants bring in ${kwh(free)}. To stay between the two [[setpoint|setpoints]], the calculation ${parts.length ? parts.join(' and ') : 'adds and removes nothing'}. Bbio counts this [[need|need]]${tooWarm ? `, but not the ${tooWarm > 1 ? n(tooWarm, 0) + ' hours' : 'hour'} too hot outside the cooling season` : ''}.`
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
  const key = [narrow, W, L('fr', 'en')].join()
  if (!picture?.show || pictureKey !== key) {
    picture = flowPicture({ W: narrow ? Math.min(560, W) : W, narrow, onPick: choose, canPick })
    pictureKey = key
  }
  picture.show!(
    run,
    picked,
    before,
    state.before && state.before !== state.run ? [(run === state.run ? state.before : state.run) as NeedRun] : []
  )
  const darkest = picture.top!(),
    wider = picture.wider!()
  return [
    head(L('D’où vient la chaleur, par où elle part', 'Where heat comes from, where it goes'), lead, tools),
    h(
      'div.frame',
      picture.svg,
      h(
        'div.legend',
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
            ),
        picture.hasPlan!()
          ? h(
              'span.turnHint',
              wider > 1
                ? L(
                    `Pour un mois, bandes ${wider} fois plus larges que pour l’année.`,
                    `For a month, bands ${wider} times wider than for the year.`
                  )
                : canPick('wall')
                  ? narrow
                    ? L('En kWh. Pivotez la maison, touchez une paroi.', 'In kWh. Rotate the house, tap a surface.')
                    : L('Faites pivoter la maison ou sélectionnez une paroi.', 'Drag to rotate or select a surface.')
                  : L('Faites pivoter la maison.', 'Drag to rotate the house.')
            )
          : null
      )
    ),
    total(run, before)
  ]
}
/** Where the figure stands when it is between the two thresholds of the method: under the ceiling is not the whole story. */
function between(run: HeatRun) {
  const { value } = run.report.dh,
    { limits, over } = figuresOf(run.report)
  if (limits.dh === undefined || over.dh || value <= allowanceFrom) return ''
  const allowance = (run.report.cep as Partial<Computed<'cep'>> | undefined)?.detail?.coolingForfait
  return allowance?.finalKwhPerM2
    ? L(
        ` C’est sous le plafond de ${n(limits.dh, 0)}, mais au-dessus de ${allowanceFrom} : la méthode suppose qu’il faudra climatiser et [[forfait|l’ajoute au Cep]].`,
        ` That is under the ceiling of ${n(limits.dh, 0)} but above ${allowanceFrom}: the method assumes that cooling will be needed and [[forfait|adds it to Cep]].`
      )
    : L(
        ` C’est sous le plafond de ${n(limits.dh, 0)}, mais au-dessus de ${allowanceFrom}, le premier seuil de la méthode.`,
        ` That is under the ceiling of ${n(limits.dh, 0)} but above ${allowanceFrom}, the first threshold of the method.`
      )
}
export function yearOfHeat(run: HeatRun, before: HeatRun | undefined, narrow: boolean, W: number) {
  const chart = season({
      W,
      H: Math.round(narrow ? 300 : within(310, W * 0.31, 430)),
      run,
      before,
      hour: state.hour,
      narrow,
      onPick: hour => go({ near: 1, hour })
    }),
    { excess } = run.curves.summer
  let hours = 0,
    hottest = 0
  excess.forEach((value, r) => {
    if (!(value > 0)) return
    hours++
    hottest = Math.max(hottest, run.curves.summer.felt[r])
  })
  picture = { grow: (month, share, day) => chart.grow(day) }
  return [
    head(
      L('Quand la maison devient trop chaude', 'When the house gets too hot'),
      (hours
        ? L(
            `Climatisation éteinte, année avec canicule. Chaque heure occupée au-dessus de la [[adaptive|limite de confort]] ajoute ses degrés de trop : **${n(hours, 0)} heure${hours > 1 ? 's' : ''}**, jusqu’à **${n(hottest, 1)} °C** ressentis, **${n(run.report.dh.value, 0)} °C·h**.`,
            `Air conditioning off, a year with a heatwave. Each occupied hour above the [[adaptive|comfort limit]] adds its excess degrees: **${n(hours, 0)} hour${hours > 1 ? 's' : ''}**, felt temperatures up to **${n(hottest, 1)} °C**, **${n(run.report.dh.value, 0)} °C·h**.`
          )
        : L(
            'Climatisation éteinte, année avec canicule. Aucune heure occupée ne dépasse la [[adaptive|limite de confort]].',
            'Air conditioning off, a year with a heatwave. No occupied hour goes above the [[adaptive|comfort limit]].'
          )) + between(run),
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
export function yearOfEnergy(run: EnergyRun, before: EnergyRun | undefined, narrow: boolean, W: number) {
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
      inTypical(run) +
        L(`, la maison achète **${fuelWords(f)}**.`, `, the house buys **${fuelWords(f)}**.`) +
        second +
        third,
      distance()
    ),
    h(
      'div.frame',
      energyPicture({
        W: narrow ? Math.min(560, W) : W,
        run,
        flows: f,
        others,
        before: before && annual(before),
        narrow
      })
    ),
    total(run, before)
  ]
}
