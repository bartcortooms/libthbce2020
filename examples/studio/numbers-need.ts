// The calculation behind the pictures of Bbio.
import { hasApplianceHeat, insideHeat, useWords } from './use-words.ts'
import { rulesNote } from './rules.ts'
import { inParts, partName, wholeOf } from './home-words.ts'
import { onCompass } from './own.ts'
import { replayBbio } from '../../dist/index.js'
import { useState } from 'preact/hooks'
import { h, part } from './live.ts'
import type { VNode } from 'preact'
import { L, n, fixed, signed, percent, p, sci, months, upper } from './i18n.ts'
import { state } from './store.ts'
import { ofStudy } from './rsee.ts'
import { useOf } from './uses.ts'
import { bbioAccount, ceilingOf, isShort, nodeAccount, spanOf } from './accounts.ts'
import { tally, over, lineName, pathNames } from './budget.ts'
import { figuresOf } from './figures.ts'
import { annex } from './glossary.ts'
import { daysDrawn, during, theseDays } from './time.ts'
import { lengthOf, rowsIn } from './tools.ts'
import { fold, label, page, parent, quietRow, roomRow, rounded, row, scroll, table, totalRow, unit } from './ledger.ts'
import { fullRecord, recordOf } from './numbers-record.ts'
import type { HourRecord, NeedCurves, NeedRun } from './types.ts'
import type { Months, Need, Span } from './accounts.ts'
import type { Cell } from './ledger.ts'
import type { BbioBayHour, BbioGroupHour } from '../../dist/index.js'
import type { Child } from './dom.ts'
import type { Colour } from './color.ts'

const needNames = (): Record<Need, [name: string, tone: Colour, note?: string]> => ({
  heating: [L('Chauffage', 'Heating'), 'heating'],
  cooling: [
    L('Froid', 'Cooling'),
    'cooling',
    L('compté même sans climatiseur', 'counted even with no air conditioner')
  ],
  lighting: [L('Éclairage', 'Lighting'), 'sun']
})
const articleOfMaxima = () =>
  L('Article R. 172-4 : base × (1 + somme des modulations).', 'Article R. 172-4: base × (1 + sum of the modulations).')
export const modulationNames = (area: number): Record<string, string> => ({
  geo: L('Lieu et altitude', 'Place and altitude'),
  combles: L('Combles aménagés', 'Attic rooms'),
  surfaceMoy: L(`Surface du logement, ${n(area, 1)} m²`, `Area of the dwelling, ${n(area, 1)} m²`),
  surfaceTot: L('Surface totale', 'Total area'),
  bruit: L('Bruit extérieur', 'Outside noise'),
  hsp: L('Hauteur sous plafond', 'Ceiling height'),
  category: L('Catégorie', 'Category')
})
const lower = (text: string) => text[0].toLowerCase() + text.slice(1)
export const listed = (names: string[]) => names.map((name, i) => (i ? lower(name) : name)).join(', ')

/** Ours does not exist. That of the file stands beside its figure. */
const ceilingElsewhere = ({ of }: { of: string }) =>
  ofStudy(state.inputs)?.bbioMax
    ? p(
        `Nous ne calculons pas le plafond du Bbio ${of}. Celui du haut de la page vient du fichier de l’étude.`,
        `We do not calculate the Bbio ceiling ${of}. The one at the top of the page comes from the file of the study.`
      )
    : p(`Nous ne calculons pas le plafond du Bbio ${of}.`, `We do not calculate the Bbio ceiling ${of}.`)
/** Where the ceiling comes from, and what is left under it. */
function ceiling(run: NeedRun, before: NeedRun | undefined) {
  const { report } = run,
    max = ceilingOf(report, 'bbio'),
    { values, limits, over: above } = figuresOf(report)
  if (!max || limits.bbio === undefined)
    return h(
      'div',
      h('h3', L('Son plafond', 'Its ceiling')),
      useOf(run.house)
        ? p(
            'Le plafond du Bbio est celui du bâtiment entier, tous ses usages ensemble. Nous ne le calculons pas. Celui du haut de la page, s’il y est, vient du fichier.',
            'The Bbio ceiling is that of the whole building, all its uses together. We do not calculate it. The one at the top of the page, when there is one, comes from the file.'
          )
        : useWords(run.house)
          ? ceilingElsewhere(useWords(run.house)!)
          : p(
              'Il ne se calcule pas pour cette déclaration : il lui faut une date de permis et la description complète du logement.',
              'It cannot be calculated for this declaration: it needs a permit date and the full description of the dwelling.'
            )
    )
  const names = modulationNames(max.area),
    moved = max.parts.filter(part => Math.abs(part.share) > 1e-9),
    none = max.parts.filter(part => !moved.includes(part)),
    was = before && ceilingOf(before.report, 'bbio')
  return table(
    L('D’où vient le plafond', 'Where the ceiling comes from'),
    null,
    [
      row([L('Valeur de base', 'Base value'), '', [fixed(max.base), '.res']]),
      moved.map(({ id, share }) =>
        row([names[id], [percent(100 * share, 1, true), '.op'], [fixed(max.base * share, 2, true), '.res']])
      ),
      none.length
        ? row([h('small', listed(none.map(({ id }) => names[id]))), [percent(0), '.op'], ['0', '.res']])
        : null,
      totalRow([L('Plafond (Bbio max)', 'Ceiling (Bbio max)'), '', [fixed(limits.bbio), '.res']]),
      was && Math.abs(was.value - max.value) > 0.005
        ? quietRow([L('avant le changement', 'before the change'), '', fixed(was.value)])
        : null,
      row([
        upper(wholeOf(run.house).this) + L(', sur l’année', ', over the year'),
        '',
        ['− ' + fixed(values.bbio!), '.res']
      ]),
      roomRow(limits.bbio - values.bbio!, above.bbio, 2, [''])
    ],
    { source: articleOfMaxima() }
  )
}

/** Some hours in a row, or whole months. */

/** Need, area, weight, points. After a change the points before and the difference stand beside them. */
function points(
  run: NeedRun,
  before: NeedRun | undefined,
  span: Span | Months | undefined,
  words: { caption: string; total: string }
) {
  const now = bbioAccount(run, span),
    old = before && bbioAccount(before, span),
    names = needNames(),
    brief = isShort(span),
    digits = brief ? 1 : 0,
    area = n(now.area, 1),
    hide = old ? '.hideS' : ''
  const shown = now.rows.filter((item, i) => item.kwh >= 0.05 || (old?.rows[i].kwh as number) >= 0.05)
  const head = [
    L('Besoin', 'Need'),
    ['kWh', '.wrap'],
    [`${L('par m²', 'per m²')} (÷\u00a0${area})`, '.wrap' + hide],
    [L('poids', 'weight'), hide || '.op'],
    old && [L('points avant', 'points before'), '.wrap'],
    L('points', 'points'),
    old && L('écart', 'change')
  ].filter(Boolean)
  const blank = ['', hide || '.op'],
    line = (cells: Cell[], was: number | undefined, value: number) => [
      ...cells,
      ...(old ? [[fixed(was), '.op']] : []),
      [fixed(value), '.res'],
      ...(old ? [fixed(value - was!, 2, true)] : [])
    ]
  return table(
    words.caption,
    head,
    [
      shown.map(item => {
        const [name, tone, note] = names[item.id],
          was = old?.rows.find(({ id }) => id === item.id)!.points
        return row(
          line(
            [
              label(name, { tone, note: item.id === 'cooling' && !brief ? note : undefined }),
              n(item.kwh, digits),
              [fixed(item.perM2, brief ? 3 : 2), '.op' + hide],
              ['× ' + item.weight, '.op' + hide]
            ],
            was,
            item.points
          )
        )
      }),
      totalRow(line([words.total, '', blank, blank], old?.total, now.total)),
      span
        ? quietRow(line([L('sur l’année entière', 'over the whole year'), '', blank, blank], old?.year, now.year))
        : null
    ],
    {
      source:
        L('Arrêté du 4 août 2021, annexe II §5.2.1, éq. 126. ', 'Order of 4 August 2021, Annexe II §5.2.1, Eq. 126. ') +
        rounded() +
        rulesNote()
    }
  )
}
const partOfYear = (run: NeedRun, span: Span | Months) => {
  const { total, year } = bbioAccount(run, span)
  return year > 0 ? (100 * total) / year : 0
}

// ---- The heat balance, month by month
const everyMonth = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
function monthly(run: NeedRun) {
  const { heatBudget: budget } = run.report,
    names = pathNames(false, true, run.house),
    by = everyMonth.map(month => tally(budget, [month])),
    sums = Array(13).fill(0)
  const figures = (values: number[]) => [values.reduce((a, b) => a + b, 0), ...values],
    write = (value: number) => (Math.abs(value) < 0.5 ? ['·', '.zero'] : signed(value, 0))
  const rows = by[0].flatMap(({ id, sign, lines }, i) => {
    const values = figures(by.map(paths => paths[i].value))
    values.forEach((value, k) => {
      sums[k] += value
    })
    if (values.every(value => Math.abs(value) < 0.5)) return []
    const parts =
      lines.length > 1
        ? lines.map(line => [
            (lineName(line) ?? names[id]) + (line.attribution === 'pro-rata' ? L(' · au prorata', ' · pro rata') : ''),
            ...figures(everyMonth.map(month => sign * over(line, [month]))).map(write)
          ])
        : []
    return parts.length
      ? parent('path-' + id, names[id], values.map(write), parts)
      : row([h('span.alone', names[id]), ...values.map(write)])
  })
  return [
    scroll(
      L('Bilan de chaleur par mois', 'Heat balance by month'),
      h(
        'table.account.monthly',
        h(
          'thead',
          h(
            'tr',
            ['kWh', L('Année', 'Year'), ...months()].map(text => h('th', { scope: 'col' }, text))
          )
        ),
        h('tbody', rows, totalRow([L('Somme', 'Sum'), ...sums.map(value => n(value, 0))]))
      )
    ),
    h(
      'p',
      L(
        '+ : chaleur qui entre dans les pièces. − : chaleur qui en sort. La somme est nulle chaque mois : rien n’est oublié.',
        '+: heat coming into the rooms. −: heat leaving them. The sum is zero every month: nothing is left out.'
      ),
      hasApplianceHeat(run.house)
        ? L(
            ' Les occupants et appareils comprennent la chaleur de l’éclairage.',
            ' People and appliances include the heat of the lighting.'
          )
        : ''
    )
  ]
}

export function yearOfNeed(run: NeedRun, before: NeedRun | undefined) {
  const { period } = state,
    span = spanOf(period),
    words = period === 'year' ? '' : during(period),
    title = L('Du besoin au Bbio', 'From the need to Bbio')
  const rule = !span
    ? L(
        'Les besoins de l’image, divisés par la surface, puis pondérés : la somme est le Bbio.',
        'The needs in the picture, divided by the area, then weighted: they add up to Bbio.'
      )
    : L(
        `${upper(words)}, ${wholeOf(run.house).the} fait **${percent(partOfYear(run, span))}** de son Bbio de l’année.`,
        `${upper(words)} ${wholeOf(run.house).the} builds up **${percent(partOfYear(run, span))}** of its Bbio for the year.`
      )
  return page(
    rule,
    '',
    [
      points(run, before, span, {
        caption: span ? title + ', ' + words : title,
        total: span ? L('Cette période', 'This period') : 'Bbio'
      }),
      ceiling(run, before)
    ],
    [
      run.report.heatBudget
        ? fold(
            'balance',
            L('Le bilan de chaleur, mois par mois', 'The heat balance, month by month'),
            L(
              'chaque flux de l’image, mur par mur si vous l’ouvrez',
              'every flow of the picture, wall by wall if you open it'
            ),
            () => monthly(run)
          )
        : null
    ]
  )
}
export function threeDaysOfNeed(run: NeedRun, before: NeedRun | undefined) {
  const days = daysDrawn(state),
    count = lengthOf(days),
    span = rowsIn(days),
    share = percent(partOfYear(run, span), 1)
  return page(
    theseDays(count) +
      L(
        ` ${count > 1 ? 'font' : 'fait'} **${share}** du Bbio de l’année.`,
        ` ${count > 1 ? 'make' : 'makes'} **${share}** of the year’s Bbio.`
      ),
    'one',
    [
      points(run, before, span, {
        caption: L(`Du besoin au Bbio, ${during(days)}`, `From the need to Bbio, ${during(days)}`),
        total: theseDays(count)
      })
    ]
  )
}

// ---- One hour
const equation = (symbols: string, values: string, after: string) =>
    h('div.eq', h('var', { html: symbols }), h('p', values), after ? h('small', after) : null),
  two = (value: number) => n(value, 2)
function balances(group: BbioGroupHour, outdoorC: number) {
  const { model: m, mean, inputs } = group,
    D = m.capacityJK / 3600
  const air = inputs.airW + m.airOutsideWK * (outdoorC - mean.airC) + m.airSurfaceWK * (mean.surfaceC - mean.airC)
  const surface =
    inputs.surfaceW +
    m.surfaceOutsideWK * (outdoorC - mean.surfaceC) +
    m.airSurfaceWK * (mean.airC - mean.surfaceC) +
    m.surfaceMassWK * (mean.massC - mean.surfaceC)
  const mass =
    inputs.massW +
    m.massOutsideWK * (outdoorC - mean.massC) +
    m.surfaceMassWK * (mean.surfaceC - mean.massC) -
    2 * D * (mean.massC - group.previousMassC)
  const rest = (value: number) => L('résidu ', 'residual ') + sci(value) + ' W'
  return [
    equation(
      '0 = Φ<sub>i</sub> + H<sub>ei</sub> (θ<sub>e</sub> − θ<sub>i</sub>) + H<sub>is</sub> (θ<sub>s</sub> − θ<sub>i</sub>)',
      L('Air : ', 'Air: ') +
        `${two(inputs.airW)} + ${two(m.airOutsideWK)} × (${two(outdoorC)} − ${two(mean.airC)}) + ${two(m.airSurfaceWK)} × (${two(mean.surfaceC)} − ${two(mean.airC)}) ≈ 0`,
      rest(air)
    ),
    equation(
      '0 = Φ<sub>s</sub> + H<sub>es</sub> (θ<sub>e</sub> − θ<sub>s</sub>) + H<sub>is</sub> (θ<sub>i</sub> − θ<sub>s</sub>) + H<sub>ms</sub> (θ<sub>m</sub> − θ<sub>s</sub>)',
      L('Surfaces : ', 'Surfaces: ') +
        `${two(inputs.surfaceW)} + ${two(m.surfaceOutsideWK)} × (${two(outdoorC)} − ${two(mean.surfaceC)}) + ${two(m.airSurfaceWK)} × (${two(mean.airC)} − ${two(mean.surfaceC)}) + ${two(m.surfaceMassWK)} × (${two(mean.massC)} − ${two(mean.surfaceC)}) ≈ 0`,
      rest(surface)
    ),
    equation(
      '2 (C<sub>m</sub> / 3600) (θ<sub>m</sub> − θ<sub>m,préc</sub>) = Φ<sub>m</sub> + H<sub>em</sub> (θ<sub>e</sub> − θ<sub>m</sub>) + H<sub>ms</sub> (θ<sub>s</sub> − θ<sub>m</sub>)',
      L('Masse : ', 'Mass: ') +
        `2 × ${two(D)} × (${two(mean.massC)} − ${two(group.previousMassC)}) ≈ ${two(inputs.massW)} + ${two(m.massOutsideWK)} × (${two(outdoorC)} − ${two(mean.massC)}) + ${two(m.surfaceMassWK)} × (${two(mean.surfaceC)} − ${two(mean.massC)})`,
      rest(mass)
    ),
    h('p.src', annex(318, L('éq. 362–370', 'Eqs. 362–370')))
  ]
}
let extra = 1000
/** The same hour solved again with more or less power in the air, its past and its controls unchanged. */
const Replayed = ({ group }: { group: BbioGroupHour }) => {
  const [added, add] = useState(extra)
  let observed
  try {
    observed = replayBbio(group)
  } catch (error) {
    return h(
      'p',
      L('Rejeu indisponible pour cette heure : ', 'Replay unavailable for this hour: ') + (error as Error).message
    )
  }
  const gap = Math.max(
    ...(['airC', 'surfaceC', 'massC', 'operativeC'] as const).flatMap(key => [
      Math.abs(observed.mean[key] - group.mean[key]),
      Math.abs(observed.end[key] - group.end[key])
    ])
  )
  const result = () => {
    const trial = replayBbio({ ...group, inputs: { ...group.inputs, airW: group.inputs.airW + added } }),
      lost = (item: { flows: { ventilationLossW: number; transmissionLossW: number } }) =>
        item.flows.ventilationLossW + item.flows.transmissionLossW
    const line = (name: string, a: number, b: number, unit: string, digits = 2) =>
      row([name, n(a, digits) + ' ' + unit, n(b, digits) + ' ' + unit, signed(b - a, digits) + ' ' + unit])
    return h(
      'div.scroll',
      { role: 'status' },
      h(
        'table.account',
        h(
          'thead',
          h(
            'tr',
            h('th'),
            h('th', L('Heure calculée', 'Calculated hour')),
            h('th', L('Essai', 'Trial')),
            h('th', L('Écart', 'Change'))
          )
        ),
        h(
          'tbody',
          line(L('Air, moyenne', 'Air, mean'), observed.mean.airC, trial.mean.airC, '°C'),
          line(
            L('Température ressentie, moyenne', 'Felt temperature, mean'),
            observed.mean.operativeC,
            trial.mean.operativeC,
            '°C'
          ),
          line(L('Masse, fin d’heure', 'Mass, end of hour'), observed.end.massC, trial.end.massC, '°C', 3),
          line(
            L('Mis de côté dans la masse', 'Stored in the mass'),
            observed.flows.storageW,
            trial.flows.storageW,
            'W',
            0
          ),
          line(L('Perdu vers l’extérieur', 'Lost to the outside'), lost(observed), lost(trial), 'W', 0)
        )
      )
    )
  }
  return h(
    'div.replay',
    h(
      'div.exact',
      h('label', { for: 'extra-power' }, L('Puissance ajoutée dans l’air', 'Power added to the air')),
      h('output', signed(added, 0) + ' W'),
      h('input#extra-power', {
        type: 'range',
        min: -1500,
        max: 1500,
        step: 50,
        value: added,
        style: { '--at': (100 * (added + 1500)) / 3000 + '%' },
        oninput: event => {
          extra = event.target.valueAsNumber
          event.target.style.setProperty('--at', (100 * (extra + 1500)) / 3000 + '%')
          add(extra)
        }
      })
    ),
    result(),
    p(
      `Le rejeu résout cette seule heure à partir de la masse de l’heure d’avant. Il retrouve le calcul annuel à **${sci(gap)} K** près. Il garde les décisions de cette heure et ne prédit pas une économie annuelle.`,
      `The replay solves this single hour from the mass of the hour before. It matches the annual run within **${sci(gap)} K**. It keeps the decisions of this hour and does not predict an annual saving.`
    )
  )
}
function windows(bays: readonly BbioBayHour[]) {
  const facing = (bay: BbioBayHour) =>
      typeof bay.orientation === 'number'
        ? n(onCompass(bay.orientation), 0) + '°'
        : ((
            { S: L('sud', 'south'), N: L('nord', 'north'), E: L('est', 'east'), W: L('ouest', 'west') } as Record<
              string,
              string
            >
          )[bay.orientation] ?? bay.orientation),
    name = L('Les fenêtres à cette heure', 'The windows this hour')
  return scroll(
    name,
    h(
      'table.account',
      h(
        'thead',
        h(
          'tr',
          [
            L('Fenêtre', 'Window'),
            L('Soleil reçu', 'Sun received'),
            L('Soleil entré', 'Sun let in'),
            L('Réémis vers l’intérieur', 'Re-emitted inwards'),
            L('Volet fermé à', 'Shutter closed'),
            L('Ouverte sur', 'Open over'),
            L('Perte par degré', 'Loss per degree')
          ].map(text => h('th', { scope: 'col' }, text))
        )
      ),
      h(
        'tbody',
        bays.map(bay =>
          row([
            facing(bay) + ' · ' + n(bay.areaM2, 1) + ' m²',
            n(bay.irradianceWm2, 0) + ' W/m²',
            n(bay.fs1W, 0) + ' W',
            n(bay.fs2W, 0) + ' W',
            bay.shade ? percent(100 * bay.shade.rprot) : '–',
            bay.opening ? n(bay.opening.actualM2, 2) + ' / ' + n(bay.opening.maximumM2, 2) + ' m²' : '–',
            two(bay.transmissionWK) + ' W/K'
          ])
        )
      )
    )
  )
}

/** The points of an hour: a fourth decimal for the smallest. */
export const amountOfPoints = (value: number | undefined) => fixed(value, value! > 0 && value! < 0.01 ? 4 : 3)
/** From the gap of temperature to the points: the need, whatever its sign. */
function steps(run: NeedRun, before: NeedRun | undefined, hour: number) {
  const v = (key: keyof NeedCurves) => run.curves.need[key][hour],
    { area, rows, total, year } = bbioAccount(run, { from: hour, to: hour + 1 }),
    was = before && bbioAccount(before, { from: hour, to: hour + 1 }).total,
    names = needNames(),
    home = wholeOf(run.house)
  const alone = v('alone'),
    hot = v('heating') > 0,
    cold = v('cooling') > 0,
    to = hot ? v('heatTo') : v('coolTo'),
    gap = Math.abs(to - alone),
    watts = hot ? v('heating') : v('cooling'),
    lines: VNode[] = [],
    at = (value: number) => [fixed(value), unit('°C')]
  const step = (name: string, op: string, value: Child, note?: string, tone?: Colour) =>
    lines.push(row([label(name, { tone, note, op: op || undefined }), [op, '.op'], [value, '.res']]))
  if (hot || cold) {
    const slope = watts / gap
    step(
      hot
        ? L(`Sans chauffage, ${home.the} serait à`, `With no heating, ${home.the} would be at`)
        : L(`Sans froid, ${home.the} serait à`, `With no cooling, ${home.the} would be at`),
      '',
      at(alone)
    )
    step(
      hot
        ? L(`Pour ${home.held} tenir à ${n(to, 1)} °C, il manque`, `To hold it at ${n(to, 1)} °C, it is short of`)
        : L(
            `Pour ${home.held} tenir à ${n(to, 1)} °C, il y a en trop`,
            `To hold it at ${n(to, 1)} °C, it has too much by`
          ),
      hot ? `${n(to, 1)} − ${fixed(alone)}` : `${fixed(alone)} − ${n(to, 1)}`,
      at(gap)
    )
    step(
      hot
        ? L(`${upper(home.held)} remonter demande`, 'Bringing it up takes')
        : L(`${upper(home.held)} redescendre demande`, 'Bringing it down takes'),
      `${n(gap, 4)} × ${n(slope, 1)}`,
      [n(watts, 0), unit('W')],
      L(`${n(slope, 1)} W par degré, à cette heure`, `${n(slope, 1)} W per degree, at this hour`)
    )
  } else {
    const low = v('heatTo'),
      high = v('coolTo'),
      short = alone < low,
      much = alone > high
    step(
      L(`Sans chauffage ni froid, ${home.the} est à`, `With no heating or cooling, ${home.the} is at`),
      '',
      at(alone)
    )
    step(
      short
        ? L(
            `Sous ${n(low, 1)} °C, mais hors saison de chauffage`,
            `Below ${n(low, 1)} °C, but outside the heating season`
          )
        : much
          ? L(
              `Au-dessus de ${n(high, 1)} °C, mais hors saison de refroidissement`,
              `Above ${n(high, 1)} °C, but outside the cooling season`
            )
          : L(
              `Entre ${n(low, 1)} et ${n(high, 1)} °C : rien à ajouter ni à retirer`,
              `Between ${n(low, 1)} and ${n(high, 1)} °C: nothing to add or remove`
            ),
      '',
      ['0', unit('W')]
    )
  }
  for (const item of rows)
    if (item.kwh > 0)
      step(
        names[item.id][0] + L(', en points', ', in points'),
        `${fixed(item.kwh, 3)} kWh ÷ ${n(area, 1)} × ${item.weight}`,
        fixed(item.points, 4),
        undefined,
        names[item.id][1]
      )
  return table(
    L('De l’écart de température au Bbio', 'From the temperature gap to Bbio'),
    null,
    [
      lines,
      totalRow([
        L('Cette heure', 'This hour'),
        '',
        [[amountOfPoints(total), unit(total >= 2 ? 'points' : L('point', 'points'))], '.res']
      ]),
      before ? quietRow([L('avant le changement', 'before the change'), '', amountOfPoints(was)]) : null,
      quietRow([L('sur l’année entière', 'over the whole year'), '', fixed(year)])
    ],
    {
      cls: 'steps',
      source:
        L('Annexe III, éq. 806–808 ; annexe II, éq. 126. ', 'Annexe III, Eqs. 806–808; Annexe II, Eq. 126. ') +
        rounded() +
        rulesNote()
    }
  )
}
/** The picture as a table: three columns that each come to zero. */
function nodes(run: NeedRun, hour: number) {
  const { t, out, rows, sums } = nodeAccount(run, hour),
    total = (values: number[]) => values.reduce((a, b) => a + b, 0),
    cools = total(rows.system) < 0
  const names: Record<keyof typeof rows, Child> = {
    sun: L('Soleil', 'Sun'),
    people: insideHeat(run.house),
    system: cools ? L('Froid', 'Cooling') : L('Chauffage', 'Heating'),
    outside:
      total(rows.outside) > 0
        ? L(`Depuis dehors, ${n(out, 1)} °C`, `From outside, ${n(out, 1)} °C`)
        : L(`Vers dehors, ${n(out, 1)} °C`, `To outside, ${n(out, 1)} °C`),
    corrections: [
      L('Air entrant, vitres, parois', 'Supply air, glass, fabric'),
      h(
        'small',
        L(
          'air entrant à une autre température que dehors ; soleil et ciel sur l’enveloppe',
          'supply air at another temperature than outside; sun and sky on the envelope'
        )
      )
    ],
    upper:
      rows.upper[1] >= 0
        ? L('L’air réchauffe les surfaces', 'The air warms the surfaces')
        : L('Les surfaces réchauffent l’air', 'The surfaces warm the air'),
    lower:
      rows.lower[2] >= 0
        ? L('Les surfaces réchauffent la masse', 'The surfaces warm the mass')
        : L('La masse réchauffe les surfaces', 'The mass warms the surfaces'),
    store:
      rows.store[2] <= 0
        ? L('Mis de côté par la masse', 'Stored by the mass')
        : L('Rendu par la masse', 'Given back by the mass')
  }
  const head = (name: string, value: number) => [name, h('br'), n(value, 1) + '\u00a0°C'],
    write = (value: number) => (Math.abs(value) < 0.5 ? ['·', '.zero'] : signed(value, 0))
  return table(
    L('Les trois températures de l’image, en watts', 'The three temperatures of the picture, in watts'),
    [
      '',
      [head(L('Air', 'Air'), t.air), '.'],
      [head(L('Surfaces', 'Surfaces'), t.surface), '.'],
      [head(L('Masse', 'Mass'), t.mass), '.']
    ],
    [
      (Object.entries(names) as [keyof typeof rows, Child][])
        .filter(([id]) => rows[id].some(value => Math.abs(value) >= 0.5))
        .map(([id, name]) => row([name, ...rows[id].map(write)], '', 'n-' + id)),
      totalRow([L('Somme', 'Sum'), ...sums.map(value => [n(value, 0), '.res'])])
    ],
    {
      source: L(
        'Annexe III, éq. 362–370. Chaque température est celle qui annule sa colonne.',
        'Annexe III, Eqs. 362–370. Each temperature is the one that brings its column to zero.'
      )
    }
  )
}
export function hourOfNeed(run: NeedRun, before: NeedRun | undefined, hour: number, record: HourRecord | undefined) {
  const groups = record?.bbio?.groups,
    parts = inParts(run.house),
    nameOf = ({ groupId }: BbioGroupHour) => partName(run.house, groupId),
    inOrder = (rows: readonly BbioGroupHour[]) =>
      [...rows].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'fr', { numeric: true })),
    each = (build: (group: BbioGroupHour) => Child) =>
      recordOf(groups, () =>
        (parts ? inOrder(groups!) : groups!).map(group => [parts ? h('h4', nameOf(group)) : null, build(group)])
      )
  return page(
    L(
      `Le besoin est l’écart entre la température que ${wholeOf(run.house).the} prendrait seul${wholeOf(run.house).e} et celle à tenir.`,
      `The need is the gap between the temperature ${wholeOf(run.house).the} would take on its own and the one to hold.`
    ),
    'even',
    parts
      ? [
          points(
            run,
            before,
            { from: hour, to: hour + 1 },
            {
              caption: L('Du besoin au Bbio, à cette heure', 'From the need to Bbio, at this hour'),
              total: L('Cette heure', 'This hour')
            }
          )
        ]
      : [steps(run, before, hour), nodes(run, hour)],
    [
      fold(
        'equations',
        L('Les trois équations, avec leurs opérandes', 'The three equations, with their operands'),
        L('symboles de la méthode et résidus', 'symbols of the method and residuals'),
        each(group => balances(group, record!.bbio!.outdoorC))
      ),
      groups && !groups.some(group => group.bays?.length)
        ? null
        : fold(
            'windows',
            L('Les fenêtres à cette heure', 'The windows this hour'),
            L('soleil, volets, ouverture', 'sun, shutters, opening'),
            each(group => windows(group.bays))
          ),
      fold(
        'replay',
        L('Et avec 1 000 W de plus pendant cette heure ?', 'And with 1,000 W more during this hour?'),
        L('ce qui réchauffe l’air, ce qui part dans la masse', 'what warms the air, what goes into the mass'),
        each(group => part(Replayed, { group }))
      ),
      fullRecord(hour, record?.bbio, 'Th-B')
    ]
  )
}
