// The calculation behind the pictures of Cep.
import { hasComputers, useWords } from './use-words.ts'
import { rulesNote } from './rules.ts'
import { flatsOf, hasCarPark, wholeOf } from './home-words.ts'
import { h } from './live.ts'
import { L, n, fixed, signed, percent, p, upper } from './i18n.ts'
import { state } from './store.ts'
import { cepAccount, ceilingOf, isShort, spanOf } from './accounts.ts'
import { figuresOf, staysLow } from './figures.ts'
import { coilHeatOf, waterHeatersOf } from './curves.ts'
import { machinesIn } from './building-energy.ts'
import { beyondWords } from './office-energy.ts'
import { annual, useNames } from './energy.ts'
import { temperature, css, inkOn } from './color.ts'
import { daysDrawn, during, theseDays } from './time.ts'
import { lengthOf, rowsIn } from './tools.ts'
import { fold, label, loading, page, quietRow, rounded, row, swatch, table, totalRow, unit } from './ledger.ts'
import { listed, modulationNames } from './numbers-need.ts'
import { coldOf, garageDetail, limitWords } from './equipment-notes.ts'
import { limitedWords, tookHouseAir } from './extract-water.ts'
import { inGarage } from './garage-water.ts'
import { air } from './numbers-air.ts'
import { bufferInHour, bufferTank, usedWords } from './numbers-buffer.ts'
import { cooledFloor, groundSource } from './numbers-ground.ts'
import { fullRecord, recordOf } from './numbers-record.ts'
import { isStudy, ofStudy } from './rsee.ts'
import type { Computed, EnergyRun, HourRecord } from './types.ts'
import type { Colour } from './color.ts'
import type { Ceiling, Months, Span } from './accounts.ts'
import type { Cell } from './ledger.ts'
import type { Flows } from './energy.ts'
import type {
  AirWaterHeatingHour,
  BioclimaticDeclaration,
  EnergyHour,
  EnergyService,
  StorageHour
} from '../../dist/index.js'
import type { Child } from './dom.ts'

const carrierNames = () => ({
  electricity: L('électricité', 'electricity'),
  naturalGas: L('gaz', 'gas'),
  wood: L('bois', 'wood'),
  networkHeat: L('réseau de chaleur', 'heat network')
})

/** The columns of the purchases. Beside a comparison and a second sum there is no width left for the operation. */
function useHeadings({
  area,
  compared,
  both,
  hour,
  hide
}: {
  area: number
  compared: boolean
  both: boolean
  hour: boolean
  hide: string
}): Cell[] {
  return [
    L('Usage', 'Use'),
    [hour ? L('Wh achetés', 'Wh bought') : L('kWh achetés', 'kWh bought'), '.wrap'],
    ...(both && compared
      ? []
      : [
          [`${L('par m²', 'per m²')} (÷\u00a0${n(area, 1)})`, '.wrap' + hide],
          [L('coef.', 'factor'), hide || '.op']
        ]),
    ...(compared ? [[L('Cep avant', 'Cep before'), '.wrap']] : []),
    both || compared ? 'Cep' : 'kWhep/m²',
    ...(compared ? [L('écart', 'change')] : []),
    ...(both ? ['Cep,nr'] : [])
  ]
}
/** What is bought, per square metre, times the factor of its energy. */
/** The light outside the flats that their Cep counts too. */
function sharedLight(house: unknown) {
  return hasCarPark(house)
    ? L('avec les halls, les escaliers et le parking', 'with halls, stairs and the car park')
    : L('avec les halls et les escaliers', 'with halls and stairs')
}
/** The light and the fans of the car parks count in the Cep of offices. */
const parksOfOffices = (house: unknown) =>
  (house as Partial<BioclimaticDeclaration>).officeEquipment?.carParks !== undefined &&
  L('avec les parkings et locaux à vélos', 'with car parks and bicycle stores')
function purchases(
  run: EnergyRun,
  before: EnergyRun | undefined,
  span: Span | Months | undefined,
  words: { caption: string; total: string }
) {
  const now = cepAccount(run, span),
    old = before && cepAccount(before, span),
    hour = span && !span.months && span.to - span.from === 1,
    names = { ...useNames(run.house), allowance: L('Forfait d’été', 'Summer allowance') },
    carriers = carrierNames(),
    shared = flatsOf(run.house) !== undefined ? sharedLight(run.house) : parksOfOffices(run.house)
  const both = now.apart || old?.apart,
    folded = Boolean(both && old),
    hide = both || old ? '.hideS' : '',
    several = Math.max(now.carriers, old?.carriers ?? 0) > 1,
    digits = hour ? 4 : isShort(span) ? 3 : 2,
    most = hour ? 4 : 2
  const list = [
      ...now.rows,
      ...(old?.rows ?? [])
        .filter(item => !now.rows.some(({ id }) => id === item.id))
        .map(item => ({ ...item, kwh: item.kwh && 0, perM2: 0, points: 0, nr: 0 }))
    ],
    amount = (kwh: number) => (hour ? n(1000 * kwh, 0) : n(kwh, isShort(span) ? 1 : 0))
  // Beside a comparison and a second sum there is no width left: the operation goes under the name.
  const line = (
    cells: Cell[],
    ops: Cell[],
    was: number | undefined,
    value: number,
    nr: number | undefined,
    last = most
  ) => [
    ...cells,
    ...(folded ? [] : ops),
    ...(old ? [[fixed(was, last), '.op']] : []),
    [fixed(value, last), '.res'],
    ...(old ? [fixed(value - was!, last, true)] : []),
    ...(both ? [fixed(nr, last)] : [])
  ]
  const blank = ['', hide || '.op'],
    lines = list.map(item => {
      const op = `${fixed(item.perM2, digits)} × ${n(item.factor!, 1)}`,
        free = item.use === 'allowance'
      return row(
        line(
          [
            label(names[item.use], {
              tone: free ? 'excess-pale' : (('use-' + item.use) as Colour),
              op: hide && op,
              note: free
                ? L('rien d’acheté : vient du DH', 'nothing bought: comes from DH')
                : [several && carriers[item.carrier!], item.use === 'light' && shared].filter(Boolean).join(' · ') ||
                  undefined
            }),
            free ? '–' : amount(item.kwh!)
          ],
          [
            [fixed(item.perM2, digits), '.op' + hide],
            ['× ' + n(item.factor!, 1), '.op' + hide]
          ],
          old?.rows.find(({ id }) => id === item.id)?.points ?? 0,
          item.points,
          item.nr
        )
      )
    })
  return table(
    words.caption,
    useHeadings({ area: now.area, compared: Boolean(old), both: Boolean(both), hour: Boolean(hour), hide }),
    [
      lines.length ? lines : row(line([L('Rien d’acheté', 'Nothing bought'), '0'], [blank, blank], 0, 0, 0)),
      totalRow(line([words.total, amount(now.kwh)], [blank, blank], old?.total, now.total, now.nr)),
      span
        ? quietRow(
            line(
              [L('sur l’année entière, forfait compris', 'over the whole year, allowance included'), ''],
              [blank, blank],
              old?.year,
              now.year,
              now.yearNr,
              2
            )
          )
        : null
    ],
    {
      cls: folded ? 'folded' : '',
      source: [
        both && L('En kWh d’énergie primaire par m². ', 'In kWh of primary energy per m². '),
        now.sun > 0.0005 &&
          L(
            `Le soleil des panneaux a fourni ${amount(now.sun)} ${hour ? 'Wh' : 'kWh'} de plus à ces usages : il ne s’achète pas. `,
            `The panels gave these uses another ${amount(now.sun)} ${hour ? 'Wh' : 'kWh'}: sunshine is not bought. `
          ),
        L('Annexe II §5.2.2, éq. 127–128 et tableau 11. ', 'Annexe II §5.2.2, Eqs. 127–128 and table 11. '),
        span &&
          now.year > 0 &&
          run.report.cep.detail.coolingForfait?.finalKwhPerM2 > 0 &&
          L('Le forfait d’été se calcule sur l’année. ', 'The summer allowance is calculated over the year. '),
        rounded(),
        rulesNote()
      ]
    }
  )
}

/** Cep and Cep,nr side by side, each under its own ceiling. */
function ceilings(run: EnergyRun) {
  const { report } = run,
    max = (['cep', 'cepNr'] as const).map(key => ceilingOf(report, key)),
    figures = figuresOf(report),
    { values, limits, over } = figures
  if (max.some(item => !item) || limits.cepNr === undefined)
    return h(
      'div',
      h('h3', L('Ses plafonds', 'Its ceilings')),
      isStudy(run.inputs)
        ? ofStudy(run.inputs)?.cepMax === undefined
          ? p(
              'Nous ne les calculons pas pour une étude, et le fichier ne donne pas celui du Cep.',
              'We do not calculate them for a study, and the file does not give that of Cep.'
            )
          : p(
              'Nous ne les calculons pas pour une étude. Ceux de l’étude sont au-dessus, avec ses chiffres.',
              'We do not calculate them for a study. Those of the study are above, with its figures.'
            )
        : useWords(run.house)
          ? p(
              `Nous ne les calculons pas pour ${useWords(run.house)!.this}.`,
              `We do not calculate them for ${useWords(run.house)!.this}.`
            )
          : p(
              'Ils ne se calculent pas pour cette déclaration : il leur faut une date de permis et la description complète du logement.',
              'They cannot be calculated for this declaration: they need a permit date and the full description of the dwelling.'
            )
    )
  const names = modulationNames((max as Ceiling[])[0].area),
    share = (item: Ceiling, id: string) => item.parts.find(part => part.id === id)?.share ?? 0,
    ids = [...new Set(max.flatMap(item => item!.parts.map(part => part.id)))],
    moved = ids.filter(id => max.some(item => Math.abs(share(item!, id)) > 1e-9)),
    none = ids.filter(id => !moved.includes(id))
  const room = (['cep', 'cepNr'] as const).map(key => [
    h(
      'span',
      { class: over[key] ? 'over' : staysLow(figures, key) ? '' : 'under' },
      fixed(limits[key]! - values[key]!, 2)
    ),
    '.res'
  ])
  return table(
    L('Les deux plafonds', 'The two ceilings'),
    ['', 'Cep', 'Cep,nr'],
    [
      row([L('Valeur de base', 'Base value'), ...max.map(item => fixed(item!.base))]),
      moved.map(id => {
        const [a, b] = max.map(item => percent(100 * share(item!, id), 1, true))
        return row([
          label(names[id], { note: a === b ? a : a + ' · ' + b }),
          ...max.map(item => fixed(item!.base * share(item!, id), 2, true))
        ])
      }),
      none.length ? row([h('small', listed(none.map(id => names[id]))), '0', '0']) : null,
      totalRow([L('Plafond', 'Ceiling'), fixed(limits.cep), fixed(limits.cepNr)]),
      row([
        upper(wholeOf(run.house).this) + L(', sur l’année', ', over the year'),
        '− ' + fixed(values.cep),
        '− ' + fixed(values.cepNr)
      ]),
      row([
        label(L('Reste (négatif : dépassement)', 'Left (negative: over)'), {
          note: figures.tooLow ? L('avec un Cep compté trop bas', 'with a Cep counted too low') : ''
        }),
        ...room
      ])
    ],
    {
      source: [
        L(
          'Article R. 172-4 : base × (1 + somme des modulations). ',
          'Article R. 172-4: base × (1 + sum of the modulations). '
        ),
        values.cep! - values.cepNr! > 0.005
          ? run.report.cep.detail.byCarrier.networkHeat
            ? L(
                'Le Cep,nr ne compte pas la part renouvelable de la chaleur du réseau.',
                'Cep,nr leaves out the renewable part of the heat from the network.'
              )
            : L('Le Cep,nr compte le bois pour zéro.', 'Cep,nr counts wood as zero.')
          : L(
              'Le Cep,nr est égal au Cep ici : aucune énergie renouvelable n’est achetée.',
              'Cep,nr equals Cep here: no renewable energy is bought.'
            )
      ]
    }
  )
}

/** Who gives the heat where an air unit in the living room stands beside electric heaters. */
function besideUnit(run: EnergyRun) {
  const { airToAirHeatPump: unit, electricHeaters: heaters } = run.report.finalEnergy.detail.annual
  if (!unit || !heaters) return null
  const line = (words: string, heat: number, bought: number) =>
    row([words, [n(heat / 1000, 0), '.res'], [n(bought / 1000, 0), '.res']])
  return table(
    L('Qui donne la chaleur', 'What gives the heat'),
    ['', L('chaleur, kWh', 'heat, kWh'), L('électricité, kWh', 'electricity, kWh')],
    [
      line(L('Pompe à chaleur du séjour', 'Heat pump of the living room'), unit.supplied, unit.consumed),
      heaters.partB &&
        line(
          L('Radiateurs des autres pièces', 'Heaters of the other rooms'),
          heaters.partB.supplied,
          heaters.partB.consumed
        ),
      heaters.bathrooms &&
        line(
          L('Radiateurs des salles de bains', 'Heaters of the bathrooms'),
          heaters.bathrooms.supplied,
          heaters.bathrooms.consumed
        ),
      heaters.outOfReach &&
        line(
          L('Radiateurs des pièces hors de portée', 'Heaters of the rooms out of reach'),
          heaters.outOfReach.supplied,
          heaters.outOfReach.consumed
        )
    ],
    { cls: 'narrow' }
  )
}
/** When that unit helps the other rooms. */
function whenItHelps(run: EnergyRun) {
  const cold = coldOf(run.inputs),
    words = cold && limitWords(cold)
  return words ? h('p', words) : null
}
/** A tank in the garage: what its place changes, and what is left out. */
const garageTank = ({ inputs: { water } }: EnergyRun) =>
  inGarage(water)
    ? fold(
        'garage-tank',
        L('Le ballon dans le garage', 'The tank in the garage'),
        L('ce qui est compté, et ce qui ne l’est pas', 'what is counted, and what is not'),
        () => h('p', garageDetail(water))
      )
    : null
/** A water heater on the air that leaves the house: what it takes from that air, and whether there was enough of it. */
function extractWater(run: EnergyRun, { houseAir }: Flows) {
  const heater = run.report.finalEnergy.detail.annual.thermodynamicWaterHeater
  if (!heater || !tookHouseAir(run)) return null
  const kwh = (value: number) => [[n(value / 1000, 0), unit('kWh')], '.res'],
    [extraction] = run.report.extractions ?? []
  return fold(
    'extract-water',
    L('Le chauffe-eau sur l’air extrait', 'The water heater on extracted air'),
    L(
      `il prend ${n(houseAir / 1000, 0)} kWh à l’air qui sort de la maison`,
      `it takes ${n(houseAir / 1000, 0)} kWh from the air that leaves the house`
    ),
    () => [
      p(
        `La ventilation sort de l’air à la température des pièces, l’hiver aussi. La machine en prend la chaleur avant qu’il parte dehors.${limitedWords(heater.hoursLimitedByExtractedAir ?? 0)}`,
        `The ventilation takes out air as warm as the rooms, in winter too. The machine takes its heat before it goes outside.${limitedWords(heater.hoursLimitedByExtractedAir ?? 0)}`
      ),
      table(
        undefined,
        undefined,
        [
          row([
            L('Pris à l’air extrait, par différence', 'Taken from the extracted air, by difference'),
            kwh(houseAir)
          ]),
          row([L('Électricité de la machine', 'Electricity of the machine'), kwh(heater.consumed)]),
          totalRow([L('Entré dans le ballon', 'Into the tank'), kwh(heater.suppliedCharge)]),
          extraction
            ? row([
                label(L('Air qui passe par la machine', 'Air that passes the machine'), {
                  note: L('en moyenne, fuites des conduits comprises', 'on average, with the leaks of the ducts')
                }),
                [[n(extraction.fanM3PerHour, 0), unit('m³/h')], '.res']
              ])
            : null
        ],
        { cls: 'narrow' }
      )
    ]
  )
}
/** The tank of a solar water heater over the year: what comes in, and where it goes. */
function solarWater(run: EnergyRun) {
  const sun = run.report.finalEnergy.detail.annual.solarWaterHeater
  if (!sun) return null
  const kwh = (value: number) => [[n(value / 1000, 0), unit('kWh')], '.res'],
    { sunHeatWh, backupHeatWh } = sun
  return fold(
    'solar-water',
    L('Le chauffe-eau solaire', 'The solar water heater'),
    L(
      `${percent((100 * sunHeatWh) / (sunHeatWh + backupHeatWh), 0)} de sa chaleur vient du soleil`,
      `${percent((100 * sunHeatWh) / (sunHeatWh + backupHeatWh), 0)} of its heat comes from the sun`
    ),
    () => [
      p(
        `Les capteurs reçoivent ${n(sun.sunlightWh / 1000, 0)} kWh de soleil. Le ballon reçoit ce qu’ils lui passent, et la résistance fait le reste.`,
        `The collectors receive ${n(sun.sunlightWh / 1000, 0)} kWh of sun. The tank receives what they pass on, and the element does the rest.`
      ),
      table(
        undefined,
        undefined,
        [
          row([L('Du soleil au ballon', 'From the sun to the tank'), kwh(sunHeatWh)]),
          row([L('De la résistance', 'From the element'), kwh(backupHeatWh)]),
          totalRow([L('Entré dans le ballon', 'Into the tank'), kwh(sunHeatWh + backupHeatWh)]),
          row([L('Puisé, tuyaux compris', 'Drawn, pipes included'), kwh(sun.drawnWh)]),
          row([L('Perdu par le ballon', 'Lost by the tank'), kwh(sun.tankLossWh)]),
          sun.aboveMaximumWh >= 500
            ? row([L('Évacué au-delà du maximum', 'Released above the maximum'), kwh(sun.aboveMaximumWh)])
            : null,
          row([
            label(L('Électricité de la pompe', 'Electricity of the pump'), {
              note: L('achetée en plus de celle de la résistance', 'bought on top of that of the element')
            }),
            kwh(sun.pumpWh)
          ])
        ],
        { cls: 'narrow' }
      )
    ]
  )
}
/** Why the heating bought is not the need of Bbio, from the rooms to the equipment. */
function heatingPath(run: EnergyRun, f: Flows) {
  const back = run.report.finalEnergy.detail.annual.heatingNeed?.floorBackLossWh ?? 0,
    way = f.given - f.buffer - f.useful - f.freshAir - back,
    gained = f.given - f.used.heating,
    kwh = (value: number) => [[n(value / 1000, 0), unit('kWh')], '.res']
  return () => [
    p(
      'Le Bbio suppose des équipements et une ventilation conventionnels. Le Cep refait le calcul avec ceux du projet.',
      'Bbio assumes conventional equipment and ventilation. Cep runs the calculation again with those of the project.'
    ),
    table(
      undefined,
      undefined,
      [
        row([L('Demandé par les pièces', 'Asked for by the rooms'), kwh(f.useful)]),
        f.freshAir >= 500
          ? row([
              L('Donné à l’air neuf par la ventilation', 'Given to the fresh air by the ventilation'),
              kwh(f.freshAir)
            ])
          : null,
        back >= 500 ? row([L('Perdu sous le plancher chauffant', 'Lost under the heated floor'), kwh(back)]) : null,
        f.buffer >= 500 ? row([L('Perdu par le ballon tampon', 'Lost by the buffer tank'), kwh(f.buffer)]) : null,
        Math.abs(way) >= 500 ? row([L('Perdu en route', 'Lost on the way'), kwh(way)]) : null,
        totalRow([L('Fourni par les appareils', 'Supplied by the equipment'), kwh(f.given)]),
        row([L('Énergie consommée pour cela', 'Energy used for it'), kwh(f.used.heating)]),
        gained >= 500
          ? row([
              f.computers
                ? L('Donné par des ordinateurs, par différence', 'Given by computers, by difference')
                : f.fumes
                  ? L('Donné par les fumées, par différence', 'Given by the flue gas, by difference')
                  : f.ground
                    ? L('Pris au sol, par différence', 'Taken from the ground, by difference')
                    : f.airAndFumes
                      ? L(
                          'Pris à l’air et aux fumées, par différence',
                          'Taken from the air and flue gas, by difference'
                        )
                      : L('Pris à l’air, par différence', 'Taken from the air, by difference'),
              kwh(gained)
            ])
          : gained <= -500
            ? row([L('Perdu dans l’appareil, par différence', 'Lost in the equipment, by difference'), kwh(-gained)])
            : null
      ],
      { cls: 'narrow' }
    ),
    besideUnit(run),
    whenItHelps(run)
  ]
}
/** The share of the year’s Cep that some hours or months make. */
function shareOf(run: EnergyRun, span: Span | Months) {
  const { total, year } = cepAccount(run, span)
  return percent(year > 0 ? (100 * total) / year : 0, 1)
}
const bbioOf = (run: EnergyRun) => run.report.bbio as Computed<'bbio'> | undefined
/** The area that Bbio is calculated for. Homes described together have one Bbio, and the Cep of their average home. */
const whole = (run: EnergyRun) => bbioOf(run)?.detail?.referenceSurface.value ?? 0
const partOfWhole = (run: EnergyRun) => run.report.cep.detail.referenceSurface.value / (whole(run) || Infinity)
export function yearOfEnergy(run: EnergyRun, before: EnergyRun | undefined) {
  const { period } = state,
    span = spanOf(period),
    f = annual(run),
    need = bbioOf(run)?.detail?.annualEnergy.heating,
    a = n(f.useful / 1000, 0),
    b = n(((need ?? 0) * partOfWhole(run)) / 1000, 0),
    each = run.report.cep.detail.referenceSurface.value < whole(run) - 0.5 ? L(' par logement', ' per home') : '',
    kwh = (value: number) => [[n(value / 1000, 0), unit('kWh')], '.res']
  const beyond = beyondWords(machinesIn(run))
  return page(
    period === 'year'
      ? L(
          'Chaque kWh acheté, divisé par la surface, puis multiplié par le coefficient de son énergie.',
          'Each kWh bought, divided by the area, then multiplied by the factor of its energy.'
        )
      : L(
          `${upper(during(period))}, ${wholeOf(run.house).the} fait **${shareOf(run, span!)}** de son Cep de l’année.`,
          `${upper(during(period))} ${wholeOf(run.house).the} builds up **${shareOf(run, span!)}** of its Cep for the year.`
        ),
    'wide',
    [
      beyond && h('p', beyond),
      purchases(run, before, span, {
        caption: L('De l’achat au Cep', 'From the purchase to Cep') + (period === 'year' ? '' : ', ' + during(period)),
        total: span ? L('Cette période', 'This period') : 'Cep'
      }),
      ceilings(run)
    ],
    [
      f.useful >= 500
        ? fold(
            'heating',
            need !== undefined && a !== b
              ? L(
                  `Pourquoi ${a} kWh de chauffage${each} ici et ${b} dans le Bbio ?`,
                  `Why ${a} kWh of heating${each} here and ${b} in Bbio?`
                )
              : L('Le chauffage, des pièces aux appareils', 'Heating, from the rooms to the equipment'),
            L('des pièces à l’énergie consommée', 'from the rooms to the energy used'),
            heatingPath(run, f)
          )
        : null,
      f.pv
        ? fold(
            'panels',
            L('Où va la production des panneaux', 'Where the output of the panels goes'),
            L('seule la première part réduit le Cep, heure par heure', 'only the first share lowers Cep, hour by hour'),
            () =>
              table(
                undefined,
                undefined,
                [
                  row([L('Pour les usages du Cep', 'To the uses of Cep'), kwh(f.pv!.counted!)]),
                  row([L('Pour les autres appareils', 'To other appliances'), kwh(f.pv!.others!)]),
                  row([L('Vers le réseau', 'To the grid'), kwh(f.pv!.exported)]),
                  totalRow([L('Produit', 'Produced'), kwh(f.pv!.produced)])
                ],
                { cls: 'narrow' }
              )
          )
        : null,
      air(run),
      bufferTank(run),
      groundSource(run, f),
      cooledFloor(run),
      solarWater(run),
      extractWater(run, f),
      garageTank(run),
      fold(
        'excluded',
        L(
          `Et les autres appareils ${useWords(run.house)?.of ?? 'du logement'} ?`,
          `And the other appliances ${useWords(run.house)?.of ?? 'of the dwelling'}?`
        ),
        '',
        () =>
          useWords(run.house)
            ? useWords(run.house)!.appliances
              ? h('p', useWords(run.house)!.appliances)
              : hasComputers(run.house)
                ? p(
                    'Ordinateurs, imprimantes et le reste ne sont comptés ni ici ni dans le Cep. Leur chaleur, elle, l’est : elle entre dans les occupants et appareils du Bbio.',
                    'Computers, printers and the rest are counted neither here nor in Cep. Their heat is: it is part of the people and appliances of Bbio.'
                  )
                : p(
                    'Ils ne sont comptés ni ici ni dans le Cep. Leur chaleur, elle, l’est : elle entre dans les occupants et appareils du Bbio.',
                    'They are counted neither here nor in Cep. Their heat is: it is part of the people and appliances of Bbio.'
                  )
            : p(
                'Four, réfrigérateur, écrans et le reste ne sont comptés ni ici ni dans le Cep. Leur chaleur, elle, l’est : elle entre dans les occupants et appareils du Bbio.',
                'The oven, fridge, screens and the rest are counted neither here nor in Cep. Their heat is: it is part of the people and appliances of Bbio.'
              )
      )
    ]
  )
}
export function threeDaysOfEnergy(run: EnergyRun, before: EnergyRun | undefined) {
  const days = daysDrawn(state),
    count = lengthOf(days),
    span = rowsIn(days),
    share = shareOf(run, span)
  return page(
    theseDays(count) +
      L(
        ` ${count > 1 ? 'font' : 'fait'} **${share}** du Cep de l’année.`,
        ` ${count > 1 ? 'make' : 'makes'} **${share}** of the year’s Cep.`
      ),
    'one',
    [
      purchases(run, before, span, {
        caption: L(`De l’achat au Cep, ${during(days)}`, `From the purchase to Cep, ${during(days)}`),
        total: theseDays(count)
      })
    ]
  )
}

// ---- One hour, from its full record
const wh = (value: number, sign = false) => [[sign ? signed(value, 0) : n(value, 0), unit('Wh')], '.res'],
  some = (value: number | undefined) => Math.abs(value!) > 0.5
/** A running account: what is asked for, what is supplied, what is carried over. */
function service(title: string, item: EnergyService, first: Child, supplied: string, note?: string) {
  if (![item.requestedWh, item.suppliedWh].some(some)) return
  return table(title, null, [
    first,
    some(item.requestedWh - item.freshWh)
      ? row([
          L('En retard des heures d’avant', 'Overdue from the hours before'),
          wh(item.requestedWh - item.freshWh, true)
        ])
      : null,
    row([label(supplied, { note }), wh(-item.suppliedWh)]),
    totalRow([L('Reporté sur l’heure suivante', 'Carried over to the next hour'), wh(item.remainingWh)])
  ])
}
/** What gave the heat of an hour, and what that took. Behind a buffer tank the machine works for the tank, which has its own account. */
function suppliedBy(
  { airWater: hp, bufferTank }: EnergyHour,
  used: number
): { from: string; note?: string | undefined } {
  if (bufferTank) return { from: L('Fourni par le ballon tampon', 'Supplied by the buffer tank') }
  if (hp)
    return {
      from: L('Fourni par la pompe à chaleur', 'Supplied by the heat pump'),
      note: hp.effectiveCop ? usedWords(hp.consumedWh, hp.effectiveCop) : undefined
    }
  return {
    from: L('Fourni par les appareils', 'Supplied by the equipment'),
    note: some(used) ? L(`${n(used, 0)} Wh d’énergie consommés`, `${n(used, 0)} Wh of energy used`) : undefined
  }
}
function equipment(record: EnergyHour) {
  const { heating, cooling } = record.services,
    { usefulRoomWh: useful, floorBackLossWh: back = 0 } = record.heatingNeed,
    hp = record.airWater,
    way = heating.freshWh - useful - back,
    used =
      (record.electricityWh?.heating ?? 0) +
      (record.gasWh?.heating ?? 0) +
      (record.woodWh?.heating ?? 0) +
      (record.networkHeatWh?.heating ?? 0) -
      coilHeatOf(record)
  const source = suppliedBy(record, used),
    water = hp?.ecsRuntimeFraction ?? 0,
    heat = hp?.compressorRuntimeFraction ?? 0,
    minutes = (share: number) => n(60 * share, 0) + ' min'
  return h(
    'div.stack',
    service(
      L('Le chauffage à cette heure', 'Heating at this hour'),
      heating,
      [
        row([L('Demandé par les pièces', 'Asked for by the rooms'), wh(useful)]),
        some(back) ? row([L('Perdu sous le plancher', 'Lost under the floor'), wh(back, true)]) : null,
        some(way) ? row([L('Perdu en route', 'Lost on the way'), wh(way, true)]) : null
      ],
      source.from,
      source.note
    ) ??
      h(
        'div',
        h('h3', L('Le chauffage à cette heure', 'Heating at this hour')),
        p('Les pièces n’en demandent pas.', 'The rooms ask for none.')
      ),
    cooling &&
      service(
        L('Le froid à cette heure', 'Cooling at this hour'),
        cooling,
        row([L('Demandé', 'Asked for'), wh(cooling.freshWh)]),
        L('Fourni par l’appareil', 'Supplied by the unit')
      ),
    coilHeatOf(record) >= 0.5
      ? p(
          `La batterie électrique de la ventilation donne en plus **${n(coilHeatOf(record), 0)} Wh** à l’air neuf.`,
          `The electric coil in the ventilation gives another **${n(coilHeatOf(record), 0)} Wh** to the fresh air.`
        )
      : null,
    hp
      ? h(
          'div',
          h('h3', L('Marche du compresseur pendant l’heure', 'Compressor during the hour')),
          h(
            'div.runtime',
            { 'aria-hidden': 'true' },
            h('i', { style: { flex: water, background: 'var(--use-water)' } }),
            h('i', { style: { flex: heat, background: 'var(--use-heating)' } }),
            h('i', { style: { flex: Math.max(0, 1 - water - heat) } })
          ),
          h(
            'p.src',
            swatch('use-water'),
            L('eau chaude ', 'hot water ') + minutes(water),
            ' \u2003',
            swatch('use-heating'),
            L('chauffage ', 'heating ') + minutes(heat),
            ' \u2003',
            L('arrêt ', 'off ') + minutes(Math.max(0, 1 - water - heat))
          )
        )
      : null
  )
}
/** The water of one tank, from the top to the bottom. */
function layersOf(zones: StorageHour['zoneTemperaturesC']) {
  const even = Math.max(...zones) - Math.min(...zones) < 0.5,
    layers = even
      ? [[zones[3], L('tout le ballon', 'whole tank')] as const]
      : [3, 2, 1, 0].map(
          i => [zones[i], ({ 3: L('haut', 'top'), 0: L('bas', 'bottom') } as Record<number, string>)[i]] as const
        )
  return h(
    'ol.tank',
    { 'aria-label': L('Températures de l’eau, du haut vers le bas', 'Water temperatures, top to bottom') },
    layers.map(([value, name]) => {
      const tone = temperature(value, 10, 65)
      return h(
        'li',
        { style: { background: css(tone), color: inkOn(tone) } },
        h('small', name ?? ''),
        n(value, 1) + ' °C'
      )
    })
  )
}
type SecondHeater = 'ELECTRIC' | 'BOILER' | 'SUBSTATION'
const received = (heatWh: number, backupWh: number | undefined, second: SecondHeater = 'ELECTRIC') =>
  row([
    label(L('Reçu', 'Received'), {
      note:
        some(backupWh) &&
        {
          BOILER: L(`dont ${n(backupWh, 0)} Wh de la chaudière`, `of which ${n(backupWh, 0)} Wh from the boiler`),
          SUBSTATION: L(
            `dont ${n(backupWh, 0)} Wh du réseau de chaleur`,
            `of which ${n(backupWh, 0)} Wh from the heat network`
          ),
          ELECTRIC: L(
            `dont ${n(backupWh, 0)} Wh d’appoint électrique`,
            `of which ${n(backupWh, 0)} Wh of electric backup`
          )
        }[second]
    }),
    wh(heatWh)
  ])
/** Every sort of water heater of a building, with what its tanks give to the average home (AMB-193). */
const sortsOf = (heaters: NonNullable<StorageHour['heaters']>) =>
  h(
    'div.stack',
    h(
      'p.src',
      L(
        'Les températures sont celles d’un ballon de chaque sorte. Les Wh sont ceux de tous ses ballons, divisés par le nombre de logements du bâtiment.',
        'The temperatures are those of one tank of each sort. The Wh are those of all its tanks, divided by the number of homes in the building.'
      )
    ),
    heaters.map(heater =>
      h(
        'div',
        h('h3', L(`Ballon de ${n(heater.volumeLitres, 0)} L`, `Tank of ${n(heater.volumeLitres, 0)} L`)),
        h(
          'div.tankRow',
          layersOf(heater.zoneTemperaturesC),
          table(
            undefined,
            undefined,
            [
              row([L('Ballons par logement', 'Tanks for each home'), n(heater.tanksPerHome, 2)]),
              received(heater.baseChargeWh + (heater.backupChargeWh ?? 0), heater.backupChargeWh),
              row([L('Puisé', 'Drawn'), wh(-heater.deliveredDrawWh)]),
              row([L('Perdu', 'Lost'), wh(-heater.signedStandingLossWh)])
            ],
            { cls: 'narrow' }
          )
        )
      )
    )
  )
/** `second`: what warms the tank after its first heater. A boiler with a tank of its own stands beside the first. */
function tank(storage: StorageHour, second: SecondHeater) {
  if (storage.heaters) return sortsOf(storage.heaters)
  return h(
    'div.tankRow',
    storage.secondTankTemperaturesC
      ? [
          h(
            'section',
            h('p.src', L('Ballon de la pompe à chaleur', 'Tank of the heat pump')),
            layersOf(storage.zoneTemperaturesC)
          ),
          h(
            'section',
            h('p.src', L('Ballon de la chaudière, puisé en premier', 'Tank of the boiler, drawn from first')),
            layersOf(storage.secondTankTemperaturesC)
          )
        ]
      : layersOf(storage.zoneTemperaturesC),
    table(
      undefined,
      undefined,
      [
        received(storage.suppliedChargeWh, storage.backupChargeWh, second),
        row([L('Puisé', 'Drawn'), wh(-storage.deliveredDrawWh)]),
        row([L('Perdu', 'Lost'), wh(-storage.signedStandingLossWh)]),
        some(storage.capSinkWh)
          ? row([L('Évacué au-delà du maximum', 'Released above the maximum'), wh(-storage.capSinkWh)])
          : null,
        totalRow([L('Variation du stock', 'Change in the store'), wh(storage.storedEnergyChangeWh, true)]),
        storage.extractedAir
          ? row([
              label(L('Air extrait, avant la machine', 'Extracted air, before the machine'), {
                note:
                  storage.extractedAir.limitsHeat && storage.suppliedChargeWh > 0
                    ? L('trop peu pour toute sa puissance', 'too little for its full power')
                    : undefined
              }),
              [[n(storage.extractedAir.temperatureC, 1), unit('°C')], '.res']
            ])
          : null
      ],
      { cls: 'narrow' }
    )
  )
}
const water = (name: string, { departureC, returnC }: Pick<AirWaterHeatingHour, 'departureC' | 'returnC'>) => [
  name,
  [[n(departureC, 1) + ' / ' + n(returnC, 1), unit('°C')], '.res']
]
const pump = (hp: AirWaterHeatingHour) =>
  table(
    undefined,
    undefined,
    [
      [L('Chaleur demandée', 'Heat asked for'), wh(hp.requestedWh)],
      [L('Puissance disponible', 'Power available'), [[n(hp.availableW, 0), unit('W')], '.res']],
      [L('Chaleur fournie', 'Heat supplied'), wh(hp.suppliedWh)],
      [L('Manque avant appoint', 'Missing before backup'), wh(hp.remainingWh)],
      [L('Électricité consommée', 'Electricity used'), wh(hp.consumedWh)],
      water(L('Eau, départ et retour', 'Water, supply and return'), hp),
      ...(hp.circuits
        ? [
            water(L('vers le plancher', 'to the floor'), hp.circuits.floor),
            water(L('vers les radiateurs', 'to the radiators'), hp.circuits.radiators)
          ]
        : [])
    ].map(cells => row(cells)),
    { cls: 'narrow' }
  )
/** Of a building only what it buys can be added up. Its tanks and its heating are those of each part. */
const hourOfBuilding = (run: EnergyRun, before: EnergyRun | undefined, hour: number) =>
  page(L('Ce que l’heure achète et ajoute au Cep.', 'What the hour buys and adds to Cep.'), 'one', [
    boughtInHour(run, before, hour)
  ])
const boughtInHour = (run: EnergyRun, before: EnergyRun | undefined, hour: number) =>
  purchases(
    run,
    before,
    { from: hour, to: hour + 1 },
    { caption: L('De l’achat au Cep', 'From the purchase to Cep'), total: L('Cette heure', 'This hour') }
  )
export const hourOfEnergy: typeof hourOfHome = (run, before, hour, record) =>
  machinesIn(run) ? hourOfBuilding(run, before, hour) : hourOfHome(run, before, hour, record)
function hourOfHome(run: EnergyRun, before: EnergyRun | undefined, hour: number, record: HourRecord | undefined) {
  const it = record?.energy,
    store = it?.storage,
    stored = Boolean(run.curves.energy.tank),
    tanks = waterHeatersOf(run),
    pumped = !it || Boolean(it.airWater),
    top = stored ? run.curves.energy.tank![hour] : undefined
  return page(
    L(
      'Ce que l’heure achète et ajoute au Cep, puis où en est le chauffage.',
      'What the hour buys and adds to Cep, then where the heating stands.'
    ),
    'even',
    [boughtInHour(run, before, hour), it ? equipment(it) : h('div.stack', loading())],
    [
      stored
        ? fold(
            'tank',
            tanks || store?.secondTankTemperaturesC
              ? L('Les ballons d’eau chaude', 'The hot water tanks')
              : L('Le ballon d’eau chaude', 'The hot water tank'),
            tanks && tanks.length > 1
              ? L(`${n(top, 0)} °C en haut, en moyenne`, `${n(top, 0)} °C at the top on average`)
              : L(`${n(top, 0)} °C en haut`, `${n(top, 0)} °C at the top`),
            recordOf(store, () =>
              tank(store!, it?.gasWh ? 'BOILER' : store!.kind === 'HEAT_NETWORK_SUBSTATION' ? 'SUBSTATION' : 'ELECTRIC')
            )
          )
        : fold(
            'water',
            L('L’eau chaude', 'Hot water'),
            L('puisée, et perdue dans les tuyaux', 'drawn, and lost in the pipes'),
            recordOf(it, () =>
              table(
                undefined,
                undefined,
                [
                  row([L('Puisée', 'Drawn'), wh(it!.ecsWaterWh)]),
                  row([L('Perdue dans les tuyaux', 'Lost in the pipes'), wh(it!.ecsPipeLossWh)])
                ],
                { cls: 'narrow' }
              )
            )
          ),
      bufferInHour(it),
      pumped && it
        ? fold(
            'pump',
            L('La pompe à chaleur', 'The heat pump'),
            L('puissance et températures de l’eau', 'power and water temperatures'),
            () => pump(it.airWater!)
          )
        : null,
      fullRecord(hour, it, 'Th-C')
    ]
  )
}
