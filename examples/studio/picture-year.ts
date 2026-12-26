// A figure seen as a whole year: the heat balance on the house, the hot hours of the summer, the energy bought.
import { flatsOf, wholeOf } from './home-words.ts'
import { h } from './dom.ts'
import { L, monthNames, n, upper } from './i18n.ts'
import { go, shown, state, yearBefore } from './store.ts'
import { gradient } from './band.ts'
import { allowanceFrom, figuresOf } from './figures.ts'
import { lossNames, monthsIn, partOf, tally } from './budget.ts'
import { heat } from './color.ts'
import { look } from './look.ts'
import { tooHot } from './curves.ts'
import { energyPicture, sizeOf } from './energy-flow.ts'
import { annual, flowsOf } from './energy.ts'
import { sunOf } from './daylight.ts'
import { flowPicture, thickness } from './flow.ts'
import { largestLoss, opensIn, planOf } from './losses.ts'
import { hasModel } from './model-view.ts'
import { season } from './lanes.ts'
import { massing } from './model.ts'
import { choices } from './options.ts'
import { lightOf, monthsBetween, seasonsPicture, seasonThickness } from './picture-seasons.ts'
import { head, inTypical } from './picture-words.ts'
import { cooledWords } from './numbers-ground.ts'
import { ofWidth, phone, roomFor, within } from './screen.ts'
import { total } from './sum.ts'
import { during, rangeOf } from './time.ts'
import { daysIn, holds, isRange, legal, lengthOf, monthOfDay } from './tools.ts'
import type { Part } from './budget.ts'
import type { Flows } from './energy.ts'
import type { Offered } from './options.ts'
import { isDeclaration } from './house-kind.ts'
import type { Carrier, Computed, EnergyRun, HeatRun, NeedRun } from './types.ts'

const kwh = (value: number) => n(value, 0) + ' kWh'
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
}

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
function seasonsTitle(run: NeedRun) {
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
function seasonsLead(run: NeedRun) {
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
function largestWords(run: NeedRun, part: Part, when: string) {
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
          : L(
              `Par m², la plus forte : ${names[densest]}. La couleur le montre.`,
              `For each m², the strongest: ${names[densest]}. The colour shows it.`
            )),
      // The model stands alone in this picture: what takes the sun of a wall is not in sight.
      hasModel() && (screens?.length || beside?.length)
        ? L(' Les ombres tiennent compte du voisinage.', ' The shadows include what is nearby.')
        : ''
    )
  ]
}

/** What the thin outlines are, for a picture that has some. */
const formerKey = () => h('span.formerKey', h('i'), L('Contour : avant', 'Outline: before'))

export function yearOfNeed(run: NeedRun, before: NeedRun | undefined, narrow: boolean, W: number) {
  const { period } = state,
    whole = period === 'year',
    picked = partOf(period),
    span = whole ? '' : upper(during(period))
  function lead() {
    const when = inTypical(run, span),
      { free, hot, cool, tooWarm } = readNeed(run, picked)
    const parts = [
      hot >= 1 && L(`ajoute **${kwh(hot)}** de chauffage`, `adds **${kwh(hot)}** of heating`),
      cool >= 1 && L(`retire **${kwh(cool)}** de chaleur`, `removes **${kwh(cool)}** of heat`)
    ].filter(Boolean)
    return L(
      `${when}, soleil et occupants apportent ${kwh(free)}. Pour rester entre les deux [[setpoint|consignes]], le calcul ${parts.length ? parts.join(' et ') : 'n’ajoute et ne retire rien'}. Le Bbio compte ce [[need|besoin]]${tooWarm ? ` et non ${tooWarmHours(tooWarm)} hors saison de refroidissement` : ''}.`,
      `${when}, sun and occupants bring in ${kwh(free)}. To stay between the two [[setpoint|setpoints]], the calculation ${parts.length ? parts.join(' and ') : 'adds and removes nothing'}. Bbio counts this [[need|need]]${tooWarm ? `, but not ${tooWarmHours(tooWarm)} too hot outside the cooling season` : ''}.`
    )
  }
  const others =
      yearBefore() && yearBefore() !== state.run ? [(run === state.run ? yearBefore() : state.run) as NeedRun] : [],
    size = narrow ? Math.min(620, W) : W,
    // Whatever part of the year they show, the pictures of Bbio have one height: the year under them stays in its place.
    H = Math.round(roomFor(290, within(340, ofWidth(W, 0.54), 880))),
    plain = !massing(run.house),
    // One season has the room of both, under a line with its name.
    tall = phone() ? Math.round(within(300, size * 0.78, 420)) : H - 30,
    key = [whole, narrow, plain, W, H, L('fr', 'en'), look()].join()
  if (kept?.key !== key)
    kept = {
      key,
      drawing: whole
        ? // On a computer a narrow column still has room for the two seasons side by side.
          seasonsPicture({ W: size, H, narrow: narrow && phone(), plain, onPick: choose, canPick })
        : flowPicture({
            W: size,
            H: tall,
            plain,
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
      whole ? seasonsLead(run) : lead()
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
            : h(
                'span.diagram',
                L(
                  `Schéma : le fichier ne donne pas la forme ${wholeOf(run.house).of}.`,
                  `Diagram: the file does not give the shape ${wholeOf(run.house).of}.`
                )
              )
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
      ['wood', L('de bois', 'of wood')]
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
/** The heat that nobody buys, and where it comes from. */
function beside(f: Flows) {
  const k = (wh: number) => n(wh / 1000, 0)
  return f.air >= 500
    ? L(
        ` S’y ajoutent ${k(f.air)} kWh de chaleur prise à l’air.`,
        ` Another ${k(f.air)} kWh of heat is taken from the air.`
      )
    : f.ground >= 500
      ? L(
          ` S’y ajoutent ${k(f.ground)} kWh de chaleur prise au sol.`,
          ` Another ${k(f.ground)} kWh of heat is taken from the ground.`
        )
      : f.sunHeat >= 500
        ? L(
            ` S’y ajoutent ${k(f.sunHeat)} kWh de chaleur du soleil, pour l’eau chaude.`,
            ` Another ${k(f.sunHeat)} kWh of heat comes from the sun, for the hot water.`
          )
        : L(
            ' Rien n’est pris à l’air : toute la chaleur vient de l’énergie consommée.',
            ' Nothing is taken from the air: all the heat comes from the energy used.'
          )
}
/** Where the output of the panels goes. A flat has a share of those of its building. */
function ofPanels(run: EnergyRun, { pv }: ReturnType<typeof annual>) {
  if (!pv) return ''
  const k = (wh: number) => n(wh / 1000, 0),
    flats = flatsOf(run.house) !== undefined
  return L(
    ` ${flats ? 'Sa part des panneaux produit' : 'Ses panneaux produisent'} ${k(pv.produced)} kWh : ${k(pv.counted!)} servent à ces usages, ${k(pv.others!)} aux autres appareils, ${k(pv.exported)} partent au [[pv|réseau]].`,
    ` ${flats ? 'Its share of the panels produces' : 'Its panels produce'} ${k(pv.produced)} kWh: ${k(pv.counted!)} serve these uses, ${k(pv.others!)} other appliances, ${k(pv.exported)} go to the [[pv|grid]].`
  )
}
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
  const third = ofPanels(run, f)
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
      L('Énergie achetée, par usage', 'Energy bought, by use'),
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
