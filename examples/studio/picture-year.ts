// A figure seen as a whole year: the heat balance on the house, the hot hours of the summer, the energy bought.
import { withoutHomes } from './use-words.ts'
import { flatsOf, isAddedUp, wholeOf } from './home-words.ts'
import { h } from './dom.ts'
import { L, n, upper } from './i18n.ts'
import { go, shown, state, yearBefore } from './store.ts'
import { gradient } from './band.ts'
import { allowanceFrom, figuresOf } from './figures.ts'
import { monthsIn, partOf } from './budget.ts'
import { heat } from './color.ts'
import { look } from './look.ts'
import { energyPicture, sizeOf } from './energy-flow.ts'
import { annual, flowsOf } from './energy.ts'
import { sunOf } from './daylight.ts'
import { leaveStudy, yearOfStudy } from './picture-study.ts'
import { besidesOf } from './plant-year.ts'
import { formerKey, kwh, largestWords, partLead, seasonsLead, seasonsTitle } from './year-words.ts'
import { flowPicture, thickness } from './flow.ts'
import { season } from './lanes.ts'
import { massing } from './model.ts'
import { choices } from './options.ts'
import { lightOf, seasonsPicture, seasonThickness } from './picture-seasons.ts'
import { head, inTypical } from './picture-words.ts'
import { cooledWords } from './numbers-ground.ts'
import { ofWidth, phone, roomFor, within } from './screen.ts'
import { total } from './sum.ts'
import { during, rangeOf } from './time.ts'
import { daysIn, holds, isRange, legal, lengthOf } from './tools.ts'
import type { Flows } from './energy.ts'
import type { Offered } from './options.ts'
import { isDeclaration } from './house-kind.ts'
import type { Carrier, Computed, EnergyRun, HeatRun, NeedRun } from './types.ts'

const choose = (key: Offered) => go({ panel: key, sheet: phone() ? 'house' : '' })
const canPick = (key: Offered | undefined) =>
  Boolean(key) &&
  !isDeclaration(shown()?.inputs) &&
  !isDeclaration(state.inputs) &&
  choices(key!, state.inputs).length > 1

/** The picture of the year on screen. That of Bbio stays from one drawing to the next; all grow in the replay. */
let picture: { grow: (month: number, share: number, day: number) => void } | undefined,
  /** The drawing of Bbio that is kept: its two seasons, or one part of the year. */
  kept: { key: string; drawing: ReturnType<typeof flowPicture> | ReturnType<typeof seasonsPicture> } | undefined
/** The picture shows the year as far as a day of a month: see the replay. */
export const grow = (month: number, share: number, day: number) => picture?.grow(month, share, day)
/** Another picture takes the place of the year. */
export const leave = () => {
  picture = kept = undefined
  leaveStudy()
}

export function yearOfNeed(run: NeedRun, before: NeedRun | undefined, narrow: boolean, W: number) {
  if (!massing(run.house)) {
    const { drawing, nodes } = yearOfStudy(run, before, narrow, W)
    picture = drawing
    return nodes
  }
  const { period } = state,
    whole = period === 'year',
    picked = partOf(period),
    span = whole ? '' : upper(during(period))
  const others =
      yearBefore() && yearBefore() !== state.run ? [(run === state.run ? yearBefore() : state.run) as NeedRun] : [],
    size = narrow ? Math.min(620, W) : W,
    // Whatever part of the year they show, the pictures of Bbio have one height: the year under them stays in its place.
    H = Math.round(roomFor(290, within(340, ofWidth(W, 0.54), 880))),
    // One season has the room of both, under a line with its name.
    tall = phone() ? Math.round(within(300, size * 0.78, 420)) : H - 30,
    key = [whole, narrow, W, H, L('fr', 'en'), look()].join()
  if (kept?.key !== key)
    kept = {
      key,
      drawing: whole
        ? // On a computer a narrow column still has room for the two seasons side by side.
          seasonsPicture({ W: size, H, narrow: narrow && phone(), onPick: choose, canPick })
        : flowPicture({
            W: size,
            H: tall,
            full: seasonThickness(size, H, narrow && phone()),
            most: thickness(size, tall),
            name: span,
            sun: item => sunOf(item, state.period).sun,
            onPick: choose,
            canPick
          })
    }
  const { drawing } = kept
  picture = drawing
  if ('wider' in drawing) drawing.show(run, picked, before, others)
  else drawing.show(run, before, others)
  const // One line under the picture, on a small laptop too.
    brief = narrow || W < (drawing.moved() ? 1000 : 700),
    darkest = drawing.top(),
    wider = 'wider' in drawing ? drawing.wider() : 1
  return [
    head(
      whole ? seasonsTitle(run) : L('Apports et pertes de chaleur', 'Heat gains and losses'),
      period === 'year' ? seasonsLead(run) : partLead(run, period)
    ),
    h(
      'div.frame',
      'dial' in drawing
        ? h(
            'figure.half',
            { class: state.period === 'winter' || state.period === 'summer' ? state.period : '' },
            h(
              'figcaption',
              h('b', span),
              drawing.hasPlan() ? h('span.lightWords', lightOf(sunOf(run, period).words)) : null,
              drawing.dial
            ),
            drawing.svg
          )
        : drawing.svg,
      h(
        'div.legend',
        darkest === undefined
          ? null
          : h(
              'div.scale',
              h(
                'span',
                brief
                  ? L('Chaleur perdue par m²', 'Heat lost per m²')
                  : L(
                      `Couleur ${wholeOf(run.house).of} : chaleur perdue par m²`,
                      `Colour ${wholeOf(run.house).of}: heat lost per m²`
                    )
              ),
              h('i', { style: { background: gradient(heat) } }),
              h('span', n(darkest, 0) + ' kWh/m²')
            ),
        drawing.moved() ? formerKey() : null,
        // A narrow column has no room for both lines.
        drawing.moved() && W < 700 && wider === 1
          ? null
          : drawing.hasPlan()
            ? h(
                'span.turnHint',
                wider > 1
                  ? L(
                      `Jusqu’à un mois, bandes ${wider} fois plus larges que pour une saison.`,
                      `Up to a month, bands ${wider} times wider than for a season.`
                    )
                  : wider < 1
                    ? L(
                        `Bandes ${Math.round(1 / wider)} fois plus fines que pour une saison.`,
                        `Bands ${Math.round(1 / wider)} times thinner than for a season.`
                      )
                    : (whole || narrow ? L('En kWh. ', 'In kWh. ') : '') +
                      (canPick('wall')
                        ? brief
                          ? L('Pivotez la maison, touchez une paroi.', 'Rotate the house, tap a surface.')
                          : L(
                              'Faites pivoter la maison ou sélectionnez une paroi.',
                              'Drag to rotate or select a surface.'
                            )
                        : L('Faites pivoter la maison.', 'Drag to rotate the house.'))
              )
            : null
      )
    ),
    ...largestWords(run, whole ? monthsIn('winter') : picked, whole ? L('l’hiver, ', 'in winter, ') : ''),
    total(run, before)
  ]
}
/** Where the figure stands when it is between the two thresholds of the method: under the ceiling is not the whole story. */
function between(run: HeatRun) {
  const { value } = run.report.dh,
    { limits, over } = figuresOf(run.report)
  // That threshold is one of homes.
  if (withoutHomes(run.house) || limits.dh === undefined || over.dh || value <= allowanceFrom) return ''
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
  const { period } = state,
    whole = period === 'year',
    { excess, counted, felt } = run.curves.summer,
    // The winter is read as it is lived: from October to April, across the end of the year.
    range = rangeOf({ near: 0, period, hour: undefined }),
    days = whole ? undefined : daysIn(range)
  const chart = season({
    W,
    H: Math.round(narrow ? 300 : roomFor(300, within(310, ofWidth(W, 0.56), 800))),
    run,
    before,
    hour: state.hour,
    narrow,
    days,
    onPick: hour => go({ near: 1, hour })
  })
  let hours = 0,
    hottest = 0,
    added = 0,
    some = false
  excess.forEach((value, r) => {
    if (!whole && !holds(range, legal(r)[0])) return
    some ||= Boolean(counted[r])
    if (!(value > 0)) return
    hours++
    added += value
    hottest = Math.max(hottest, felt[r])
  })
  picture = { grow: (month, share, day) => chart.grow(day) }
  const year = n(run.report.dh.value, 0),
    limit = L('[[adaptive|limite de confort]]', '[[adaptive|comfort limit]]'),
    span = whole ? '' : during(period)
  const lead = whole
    ? (hours
        ? L(
            `Climatisation éteinte, année avec canicule. Chaque heure occupée au-dessus de la ${limit} ajoute ses degrés de trop : **${year} °C·h** en tout, jusqu’à **${n(hottest, 1)} °C** ressentis.`,
            `Air conditioning off, a year with a heatwave. Each occupied hour above the ${limit} adds its excess degrees: **${year} °C·h** in all, with felt temperatures up to **${n(hottest, 1)} °C**.`
          )
        : L(
            `Climatisation éteinte, année avec canicule. Aucune heure occupée ne dépasse la ${limit}.`,
            `Air conditioning off, a year with a heatwave. No occupied hour goes above the ${limit}.`
          )) +
      cooledWords(run) +
      between(run)
    : L('Climatisation éteinte, année avec canicule. ', 'Air conditioning off, a year with a heatwave. ') +
      (!some
        ? L(
            `Le DH ne compte aucune heure ${span} : c’est hors de sa saison. L’année en ajoute ${year} °C·h.`,
            `DH counts no hour ${span}: that is outside its season. The year adds ${year} °C·h.`
          )
        : hours
          ? L(
              `${upper(span)}, les heures au-dessus de la ${limit} ajoutent **${n(added, 0)} °C·h** sur les ${year} de l’année, jusqu’à **${n(hottest, 1)} °C** ressentis.`,
              `${upper(span)}, the hours above the ${limit} add **${n(added, 0)} °C·h** of the year’s ${year}, with felt temperatures up to **${n(hottest, 1)} °C**.`
            )
          : L(
              `${upper(span)}, aucune heure occupée ne dépasse la ${limit}.`,
              `${upper(span)}, no occupied hour goes above the ${limit}.`
            ))
  return [
    head(
      some || whole
        ? hours
          ? L(
              `${n(hours, 0)} heure${hours > 1 ? 's' : ''} au-dessus de la limite de confort`,
              `${n(hours, 0)} hour${hours > 1 ? 's' : ''} above the comfort limit`
            )
          : L('Aucune heure au-dessus de la limite de confort', 'No hour above the comfort limit')
        : L('Hors de la période comptée par le DH', 'Outside the period that DH counts'),
      lead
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
      ['wood', L('de bois', 'of wood')],
      ['network', L('de chaleur du réseau', 'of heat from the network')]
    ] as [Carrier, string][]
  )
    .filter(([id]) => f.sources[id] >= 500)
    .map(([id, name]) => kwh(f.sources[id] / 1000) + ' ' + name)
    .join(L(' et ', ' and '))
/** A month is a thread on the scale of the year: the twelve months share a wider one, by a whole number. */
const widerForMonth = (runs: EnergyRun[]) =>
  Math.max(
    1,
    Math.floor(
      Math.max(...runs.map(run => sizeOf(annual(run)))) /
        Math.max(...runs.flatMap(run => Array.from({ length: 12 }, (_, month) => sizeOf(flowsOf(run, [month])))))
    )
  )
/** The heat that is given without being counted: by the flue gas of a boiler, or by computers. */
function uncounted({ fumes, computers }: Flows) {
  const k = (wh: number) => n(wh / 1000, 0)
  return (
    (fumes >= 500
      ? L(
          ` S’y ajoutent ${k(fumes)} kWh donnés par les fumées : leur vapeur d’eau se condense, et l’énergie achetée ne compte pas cette chaleur.`,
          ` Another ${k(fumes)} kWh come from the flue gas: its water vapour condenses, and the energy bought does not count that heat.`
        )
      : '') +
    (computers >= 500
      ? L(
          ` S’y ajoutent ${k(computers)} kWh de chaleur d’ordinateurs, dont l’électricité n’est pas comptée.`,
          ` Another ${k(computers)} kWh are heat of computers, whose electricity is not counted.`
        )
      : '')
  )
}
/** The heat that nobody buys, and where it comes from. */
function beside(f: Flows) {
  const others = uncounted(f)
  const k = (wh: number) => n(wh / 1000, 0),
    own = f.houseAir >= 500
  return f.air >= 500
    ? L(
        ` S’y ajoutent ${k(f.air)} kWh de chaleur prise à l’air${f.airAndFumes ? ' et aux fumées' : ''}${own ? `, dont ${k(f.houseAir)} à celui que la ventilation sort de la maison` : ''}.`,
        ` Another ${k(f.air)} kWh of heat is taken from the air${f.airAndFumes ? ' and the flue gas' : ''}${own ? `, ${k(f.houseAir)} of it from the air that leaves the house` : ''}.`
      ) + others
    : f.ground >= 500
      ? L(
          ` S’y ajoutent ${k(f.ground)} kWh de chaleur prise au sol.`,
          ` Another ${k(f.ground)} kWh of heat is taken from the ground.`
        )
      : f.sunHeat >= 500
        ? L(
            ` S’y ajoutent ${k(f.sunHeat)} kWh de chaleur du soleil, pour l’eau chaude.`,
            ` Another ${k(f.sunHeat)} kWh of heat comes from the sun, for the hot water.`
          ) + others
        : others ||
          L(
            ' Rien n’est pris à l’air : toute la chaleur vient de l’énergie consommée.',
            ' Nothing is taken from the air: all the heat comes from the energy used.'
          )
}
/** Where the output of the panels goes. A flat has a share of those of its building. */
function ofPanels(run: EnergyRun, { pv }: ReturnType<typeof annual>) {
  if (!pv) return ''
  const k = (wh: number) => n(wh / 1000, 0),
    flats = flatsOf(run.house) !== undefined && !isAddedUp(run.house)
  return L(
    ` ${flats ? 'Sa part des panneaux produit' : 'Ses panneaux produisent'} ${k(pv.produced)} kWh : ${k(pv.counted!)} servent à ces usages, ${k(pv.others!)} aux autres appareils, ${k(pv.exported)} partent au [[pv|réseau]].`,
    ` ${flats ? 'Its share of the panels produces' : 'Its panels produce'} ${k(pv.produced)} kWh: ${k(pv.counted!)} serve these uses, ${k(pv.others!)} other appliances, ${k(pv.exported)} go to the [[pv|grid]].`
  )
}
/** What the bands without a colour are. */
function ofOthers(run: EnergyRun) {
  const others = run.curves.others && besidesOf(run.house)
  if (!others) return ''
  return others.count === 1
    ? L(
        ' Les bandes sans couleur sont pour l’autre bâtiment : ce Cep ne les compte pas.',
        ' The bands without a colour are for the other building: this Cep does not count them.'
      )
    : L(
        ` Les bandes sans couleur sont pour les ${others.count} autres bâtiments : ce Cep ne les compte pas.`,
        ` The bands without a colour are for the ${others.count} other buildings: this Cep does not count them.`
      )
}
/** A building has large amounts, and its study speaks of its figures: the title gives the amount. */
const energyTitle = (run: EnergyRun, f: Flows, when: string) =>
  isAddedUp(run.house) || withoutHomes(run.house)
    ? kwh(f.bought / 1000) + L(' achetés ', ' bought ') + when
    : L('Énergie achetée, par usage', 'Energy bought, by use')
export function yearOfEnergy(run: EnergyRun, before: EnergyRun | undefined, narrow: boolean, W: number) {
  const { period } = state,
    whole = period === 'year',
    read = (item: EnergyRun) => (whole ? annual(item) : flowsOf(item, partOf(period))),
    f = read(run),
    runs = [run, ...(yearBefore()?.curves.energy ? [(run === state.run ? yearBefore() : state.run) as EnergyRun] : [])],
    ofMonth = widerForMonth(runs),
    most = Math.max(...runs.map(item => sizeOf(annual(item)))),
    // Days that are no more than a month, and hold no more than the fullest one, are drawn on the scale of the months.
    wider =
      typeof period === 'number' ||
      (isRange(period) && lengthOf(period) <= 31 && Math.max(...runs.map(item => sizeOf(read(item)))) * ofMonth <= most)
        ? ofMonth
        : 1
  const second = beside(f)
  const third = ofPanels(run, f) + ofOthers(run)
  const svg = energyPicture({
      W: narrow ? Math.min(560, W) : W,
      run,
      flows: f,
      // The year, its seasons and the two houses share one scale.
      full: most / wider,
      before: before && read(before),
      narrow
    }),
    notes = [
      svg.querySelector('.former') ? formerKey() : null,
      wider > 1
        ? h(
            'span.turnHint',
            L(
              `Jusqu’à un mois, bandes ${wider} fois plus larges que pour l’année.`,
              `Up to a month, bands ${wider} times wider than for the year.`
            )
          )
        : null
    ].filter(note => note !== null)
  return [
    head(
      energyTitle(run, f, whole ? L('en un an', 'in a year') : during(period)),
      inTypical(run, whole ? '' : upper(during(period))) +
        L(
          `, on achète **${fuelWords(f) || L('presque rien', 'almost nothing')}**.`,
          `, **${fuelWords(f) || L('presque rien', 'almost nothing')}** is bought.`
        ) +
        second +
        third
    ),
    h('div.frame', svg, notes.length ? h('div.legend' + (wider > 1 ? '.ofMonth' : ''), notes) : null),
    total(run, before)
  ]
}
