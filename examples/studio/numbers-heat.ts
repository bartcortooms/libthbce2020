// The calculation behind the pictures of DH.
import { useWords, withoutHomes } from './use-words.ts'
import { rulesNote } from './rules.ts'
import { supposedEmpty, wholeOf } from './home-words.ts'
import { h } from './live.ts'
import { L, n, fixed, signed, p, stamp, monthNames, dayLabel, upper } from './i18n.ts'
import { go, state } from './store.ts'
import { dhAccount } from './accounts.ts'
import { computed, figuresOf } from './figures.ts'
import { annex } from './glossary.ts'
import { daysDrawn, during, rangeOf, theseDays } from './time.ts'
import { daysIn, legal, lengthOf } from './tools.ts'
import { fold, label, page, quietRow, roomRow, rounded, row, table, totalRow, unit } from './ledger.ts'
import { fullRecord } from './numbers-record.ts'
import { isInParts } from './parts.ts'
import type { BioclimaticDeclaration, MonthlyComfort } from '../../dist/index.js'
import type { Computed, HeatRun, HourRecord, Run, SummerCurves, View } from './types.ts'
import type { Cell } from './ledger.ts'
import type { Child } from './dom.ts'

const toPicture = (text: string, view: Partial<View>) =>
  h(
    'button.link',
    {
      type: 'button',
      onclick: () => {
        go({ layers: [''], ...view })
        document.getElementById('tabs')!.scrollIntoView({ block: 'nearest' })
      }
    },
    text
  )

interface HoursWords {
  caption: string
  first: string
  name: (id: number) => string
  total: string
  source: Child
}
/** Hours, mean excess, degree-hours: by day when `days` are given, unless they are asked for `byMonth`. */
function hours(
  run: HeatRun,
  before: HeatRun | undefined,
  days: number[] | undefined,
  words: HoursWords,
  byMonth = !days
) {
  const now = dhAccount(run, days, byMonth),
    old = before && dhAccount(before, days, byMonth),
    ids = [...new Set([...now.rows, ...(old?.rows ?? [])].map(item => item.id))].sort((a, b) => a - b)
  const line = (cells: Cell[], was: number | undefined, value: number, last: Child) => [
    ...cells,
    ...(old ? [[fixed(was, 1), '.op']] : []),
    [fixed(value, 1), '.res'],
    ...(old ? [signed(value - was!, 1)] : []),
    [last, '.hideS']
  ]
  const mean = (item: { hours: number; degreeHours: number } | undefined) =>
    item?.hours ? '× ' + fixed(item.degreeHours / item.hours) : ''
  const head = [
    words.first,
    [L('heures trop chaudes', 'hours too hot'), '.wrap'],
    [L('dépassement moyen, °C', 'mean excess, °C'), '.wrap'],
    old && [L('°C·h avant', '°C·h before'), '.wrap'],
    '°C·h',
    old && L('écart', 'change'),
    [L('pire heure', 'worst hour'), '.hideS']
  ].filter(Boolean)
  const lines = ids.map(id => {
    const item = now.rows.find(other => other.id === id),
      was = old?.rows.find(other => other.id === id)?.degreeHours ?? 0
    return row(
      line(
        [words.name(id), n(item?.hours ?? 0, 0), [mean(item), '.op']],
        was,
        item?.degreeHours ?? 0,
        item?.worst === undefined ? '' : toPicture(stamp(item.worst), { fig: 'dh', near: 2, hour: item.worst })
      ),
      '',
      (byMonth ? 'month-' : 'day-') + id
    )
  })
  return table(
    words.caption,
    head,
    [
      lines.length
        ? lines
        : row(line([L('Aucune heure ne dépasse la limite', 'No hour goes above the limit'), '0', ''], 0, 0, '')),
      totalRow(
        line(
          [words.total, n(now.hours, 0), [mean({ hours: now.hours, degreeHours: now.total }), '.op']],
          old?.total,
          now.total,
          ''
        )
      ),
      days ? quietRow(line([L('sur l’année entière', 'over the whole year'), '', ''], old?.year, now.year, '')) : null
    ],
    { source: words.source }
  )
}

/** Offices and teaching: the text sets no ceiling in category 3, and the others follow from the permit. */
export function withoutCeiling({ house }: Pick<HeatRun, 'house'>) {
  const use = useWords(house),
    parts = isInParts(house) ? house.parts : [house]
  if (!use) return p('Il ne se calcule pas pour cette déclaration.', 'It cannot be calculated for this declaration.')
  return parts.some(part => (part as Partial<BioclimaticDeclaration>).dhFiling?.category === 3)
    ? p(
        `Le texte n’en fixe pas pour ${use.this} : la catégorie de contraintes extérieures est la 3.`,
        `The text sets none for ${use.this}: the category of external constraints is 3.`
      )
    : p(
        `Il dépend de la date du permis et de la catégorie de contraintes extérieures, comme le bruit. Nous ne les avons pas toutes les deux pour ${use.this}.`,
        `It depends on the date of the permit and on the category of external constraints, such as noise. We do not have both for ${use.this}.`
      )
}

function ceiling(run: HeatRun) {
  const { report } = run,
    { values, limits, over } = figuresOf(report),
    kind = computed(report.limits?.dh) ? /CATEGORY_(\d)/.exec(report.limits.dh.value.row)?.[1] : undefined
  if (limits.dh === undefined) return h('div', h('h3', L('Son plafond', 'Its ceiling')), withoutCeiling(run))
  return table(L('Face au plafond', 'Against the ceiling'), null, [
    row([
      label(L('Plafond (DH max)', 'Ceiling (DH max)'), {
        note:
          kind &&
          (useWords(run.house)
            ? useWords(run.house)!.kind + L(' de catégorie ', ' of category ') + kind
            : L('logement de catégorie ' + kind, 'category ' + kind + ' dwelling'))
      }),
      [fixed(limits.dh, 1), '.res']
    ]),
    row([upper(wholeOf(run.house).this), ['− ' + fixed(values.dh, 1), '.res']]),
    roomRow(limits.dh - values.dh!, over.dh, 1)
  ])
}
/** What the discomfort adds to Cep: an allowance where there is no air conditioner, nothing where there is one. */
function allowance(run: Run) {
  const { report } = run,
    item = (report.cep as Computed<'cep'> | undefined)?.detail?.coolingForfait
  // Of a building in parts only the sum of their allowances is known here, and each comes from the DH of one.
  if (!computed(report.cep) || !item || !('rawGroupDh' in item)) return null
  if ('status' in item)
    return h(
      'div',
      h('h3', L('Et le Cep ?', 'And Cep?')),
      p(
        `${upper(wholeOf(run.house).this)} est climatisé${wholeOf(run.house).e} : son froid est compté dans le Cep d’après ce que consomme l’appareil, sans forfait. Le DH, lui, se calcule climatiseur éteint.`,
        `${upper(wholeOf(run.house).this)} has air conditioning: its cooling is counted in Cep from what the unit uses, with no allowance. DH is calculated with the unit off.`
      )
    )
  const {
      cappedGroupDh: dh,
      rawGroupDh: raw,
      lowerThreshold: from,
      upperThreshold: most,
      primaryCoefficientPerDh: each,
      climateAltitudeModulation: place
    } = item as typeof item & { climateAltitudeModulation: number },
    points = item.finalKwhPerM2 * (report.cep as Computed<'cep'>).detail.byCarrier.electricity.factor
  const title = L('Ce que le DH ajoute au Cep', 'What DH adds to Cep')
  // The highest DH of most canteens, and of a restaurant with one meal a day, is below the first threshold: no allowance, however warm it gets (AMB-646).
  if (most <= from)
    return h(
      'div',
      h('h3', title),
      p(
        `Rien. La méthode ne compte le DH que jusqu’au plus haut permis, ici ${n(most, 0)}, et n’ajoute du froid qu’au-dessus de ${n(from, 0)}.`,
        `Nothing. The method counts DH only up to the highest one allowed, here ${n(most, 0)}, and adds cooling only above ${n(from, 0)}.`
      )
    )
  if (!(item.finalKwhPerM2 > 0))
    return h(
      'div',
      h('h3', title),
      p(`Rien : le DH ne dépasse pas ${n(from, 0)}.`, `Nothing: DH does not exceed ${n(from, 0)}.`)
    )
  return table(
    title,
    null,
    [
      row([
        label(L(`Au-dessus de ${n(from, 0)} °C·h`, `Above ${n(from, 0)} °C·h`), {
          note: raw > dh && L(`compté jusqu’à ${n(most, 0)}`, `counted up to ${n(most, 0)}`)
        }),
        [`${n(dh, 1)} − ${n(from, 0)}`, '.op'],
        [fixed(dh - from, 1), '.res']
      ]),
      Math.abs(place - 1) > 1e-9
        ? row([L('Lieu et altitude', 'Place and altitude'), ['× ' + fixed(place), '.op'], ''])
        : null,
      totalRow([
        L('Forfait de froid', 'Cooling allowance'),
        ['× ' + n(each, 3), '.op'],
        [[fixed(points), unit('kWhep/m²')], '.res']
      ])
    ],
    { source: annex(1385, L('éq. 2494', 'Eq. 2494')) }
  )
}
export function yearOfHeat(run: HeatRun, before: HeatRun | undefined) {
  const { report } = run,
    { period } = state,
    shown = rangeOf({ near: 0, period, hour: undefined }),
    days = period === 'year' ? undefined : daysIn(shown),
    byMonth = lengthOf(shown) > 31,
    account = days && dhAccount(run, days),
    d = report.dh.detail,
    names = monthNames(),
    spells = report.months.filter(month => month.dh! > 0 && month.comfort?.longestEpisode)
  const source =
    L(
      `Dont ${n(d.hoursAtOrAboveComfortPlusOneDegree, 0)} h à 1 °C ou plus au-dessus de la limite, et ${n(d.hoursAtOrAboveComfortPlusTwoDegrees, 0)} h à 2 °C ou plus. Annexe III §13.5.2 et §13.5.3.7–8. `,
      `Of which ${n(d.hoursAtOrAboveComfortPlusOneDegree, 0)} h at 1 °C or more above the limit, and ${n(d.hoursAtOrAboveComfortPlusTwoDegrees, 0)} h at 2 °C or more. Annexe III §13.5.2 and §13.5.3.7–8. `
    ) +
    rounded() +
    rulesNote()
  return page(
    period !== 'year' && account!.year > 0
      ? L(
          `${upper(during(period))}, ${wholeOf(run.house).the} fait **${n((100 * account!.total) / account!.year, 1)} %** de son DH de l’année.`,
          `${upper(during(period))} ${wholeOf(run.house).the} builds up **${n((100 * account!.total) / account!.year, 1)}%** of its DH for the year.`
        )
      : L(
          'Le DH compte les heures trop chaudes, chacune pour le nombre de degrés qu’elle a de trop.',
          'DH counts the hours that are too hot, each for the degrees it has in excess.'
        ),
    '',
    [
      hours(
        run,
        before,
        // Of a few weeks each day that adds something has a row, of more each month.
        days && !byMonth ? days.filter(day => [run, before].some(item => item && dhAccount(item, [day]).hours)) : days,
        {
          caption:
            L('Des heures trop chaudes au DH', 'From the hours too hot to DH') +
            (period === 'year' ? '' : ', ' + during(period)),
          first: byMonth ? L('Mois', 'Month') : L('Jour', 'Day'),
          name: byMonth ? month => upper(names[month]) : dayLabel,
          total: days ? L('Cette période', 'This period') : 'DH',
          source
        },
        byMonth
      ),
      h('div.stack', ceiling(run), allowance(run))
    ],
    [
      spells.length
        ? fold(
            'spells',
            L('La plus longue séquence de chaque mois', 'The longest spell of each month'),
            L('combien d’heures de suite, et ce qu’elles ajoutent', 'how many hours in a row, and what they add'),
            () =>
              table(
                undefined,
                undefined,
                (
                  spells as {
                    month: number
                    comfort: { longestEpisode: NonNullable<MonthlyComfort['longestEpisode']> }
                  }[]
                ).map(({ month, comfort: { longestEpisode: spell } }) =>
                  row([
                    upper(names[month - 1]),
                    toPicture(stamp(spell.firstHour), { fig: 'dh', near: 1, hour: spell.firstHour }),
                    n(spell.lastHour - spell.firstHour + 1, 0) + L(' h de suite', ' h in a row'),
                    [fixed(spell.degreeHours, 1) + ' °C·h', '.res']
                  ])
                ),
                { cls: 'narrow' }
              )
          )
        : null,
      fold('weather', L('Pourquoi pas la même météo que le Bbio ?', 'Why not the same weather as Bbio?'), '', () =>
        p(
          'Le DH se calcule sur une année qui contient une canicule, le Bbio sur une année sans. Une même date n’a donc pas forcément les mêmes températures dans les deux images.',
          'DH is calculated on a year that contains a heatwave, Bbio on a year without one. The same date therefore does not always have the same temperatures in both pictures.'
        )
      )
    ]
  )
}
export function threeDaysOfHeat(run: HeatRun, before: HeatRun | undefined) {
  const days = daysIn(daysDrawn(state)),
    count = days.length,
    { total, year } = dhAccount(run, days)
  return page(
    year > 0
      ? theseDays(count) +
          L(
            ` ${count > 1 ? 'font' : 'fait'} **${n((100 * total) / year, 1)} %** du DH de l’année.`,
            ` ${count > 1 ? 'make' : 'makes'} **${n((100 * total) / year, 1)}%** of the year’s DH.`
          )
      : L(
          'Aucune heure de l’année ne dépasse la limite : le DH est nul.',
          'No hour of the year goes above the limit: DH is zero.'
        ),
    'one',
    [
      hours(run, before, days, {
        caption: L('Des heures trop chaudes au DH', 'From the hours too hot to DH'),
        first: L('Jour', 'Day'),
        name: dayLabel,
        total: theseDays(count),
        source:
          L('Annexe III §13.5.2 et §13.5.3.7–8. ', 'Annexe III §13.5.2 and §13.5.3.7–8. ') + rounded() + rulesNote()
      })
    ]
  )
}

/** Why an hour counts or not, and between which temperatures its limit stands. Without homes it has no rule for the night. */
function hourWords(house: Run['house'], day: boolean, counted: boolean, row: HourRecord['comfort'] | undefined) {
  const empty = supposedEmpty(house),
    byDay = L('de 7 h à 23 h, entre 26 et 28 °C', 'from 07:00 to 23:00, between 26 and 28 °C'),
    atNight = L('la nuit, toujours 26 °C', 'at night, always 26 °C')
  const why = counted
    ? (useWords(house)?.occupied ?? L('logement occupé', 'dwelling occupied')) + L(', saison chaude', ', warm season')
    : !row
      ? empty + L(', ou hors saison', ', or out of season')
      : !row.adaptiveComfortPeriod
        ? L('hors de la saison chaude', 'outside the warm season')
        : empty
  return {
    why,
    limits: withoutHomes(house)
      ? L('À toute heure, entre 26 et 28 °C', 'At any hour, between 26 and 28 °C')
      : label(upper(day ? byDay : atNight), { note: day ? atNight : byDay })
  }
}
export function hourOfHeat(run: HeatRun, before: HeatRun | undefined, hour: number, record: HourRecord | undefined) {
  const v = (key: keyof SummerCurves) => run.curves.summer[key][hour],
    felt = v('felt'),
    limit = v('limit'),
    counted = v('counted') > 0,
    gap = felt - limit,
    mean = (v('air') + v('walls')) / 2,
    plain = Math.abs(mean - felt) < 0.005,
    was = before?.curves.summer.excess[hour],
    year = run.report.dh.value
  const clock = legal(hour)[1],
    day = clock >= 7 && clock <= 22,
    adaptive = 0.33 * v('rolling') + 20.8,
    fans = limit - v('rawLimit'),
    degrees = (value: number) => [[fixed(value), unit('°C')], '.res'],
    c = record?.comfort
  const { why, limits } = hourWords(run.house, day, counted, c)
  const sum = `(${fixed(v('air'))} + ${fixed(v('walls'))}) ÷ 2`
  return page(
    L(
      'L’heure ajoute l’écart entre la température ressentie et la limite.',
      'The hour adds the gap between the felt temperature and the limit.'
    ),
    'even',
    [
      table(
        L('De la température ressentie au DH', 'From the felt temperature to DH'),
        null,
        [
          row(
            [
              label(L('Température ressentie', 'Felt temperature'), {
                op: plain ? sum : undefined,
                note: plain
                  ? L('moyenne de l’air et des parois', 'mean of the air and the walls')
                  : L(
                      'air et parois, avec les corrections de la méthode',
                      'air and walls, with the corrections of the method'
                    )
              }),
              [plain ? sum : '', '.op'],
              degrees(felt)
            ],
            '',
            'felt'
          ),
          row(
            [L('Limite à cette heure', 'Limit at this hour'), '', [['− ' + fixed(limit), unit('°C')], '.res']],
            '',
            'limit'
          ),
          row(
            [
              gap > 0
                ? L('Degrés de trop', 'Degrees in excess')
                : L('Sous la limite : rien de trop', 'Below the limit: nothing in excess'),
              '',
              degrees(Math.max(0, gap))
            ],
            '',
            'excess'
          ),
          row([
            label(
              counted ? L('L’heure compte', 'The hour counts') : L('L’heure ne compte pas', 'The hour does not count'),
              { note: why }
            ),
            '',
            [[counted ? '× 1' : '× 0', unit('h')], '.res']
          ]),
          totalRow([L('Cette heure', 'This hour'), '', [[fixed(v('excess')), unit('°C·h')], '.res']], 'excess'),
          before ? quietRow([L('avant le changement', 'before the change'), '', fixed(was)]) : null,
          quietRow([L('sur l’année entière', 'over the whole year'), '', fixed(year, 1)])
        ],
        {
          cls: 'steps',
          source:
            L('Annexe III §13.5.2 et §13.5.3.7–8. ', 'Annexe III §13.5.2 and §13.5.3.7–8. ') + rounded() + rulesNote()
        }
      ),
      table(
        L('D’où vient la limite', 'Where the limit comes from'),
        null,
        [
          row([L('Dehors, moyenne des jours précédents', 'Outside, mean of the previous days'), degrees(v('rolling'))]),
          row([`${fixed(0.33)} × ${fixed(v('rolling'))} + ${n(20.8, 1)}`, degrees(adaptive)]),
          row([limits, degrees(v('rawLimit'))]),
          Math.abs(fans) > 0.005
            ? row([
                L('Avec les brasseurs d’air', 'With the ceiling fans'),
                [[fixed(fans, 2, true), unit('°C')], '.res']
              ])
            : null,
          totalRow([L('Limite retenue', 'Limit used'), degrees(limit)], 'limit')
        ],
        { source: L('Annexe III §13.5.3.3', 'Annexe III §13.5.3.3') }
      )
    ],
    [fullRecord(hour, c && { ...c, ...(record.discomfort ? { explanation: record.discomfort } : {}) }, 'Th-D')]
  )
}
