// What is drawn over time for each figure: the curves of three days, and those of the day beside one hour.
import { L, n } from './i18n.ts'
import { palette } from './color.ts'
import { tooHot, uses } from './curves.ts'
import { useNames } from './energy.ts'
import { hasLift } from './home-words.ts'
import type { Lane } from './lanes.ts'
import type { Carrier, EnergyCurves, EnergyRun, NeedCurves, Series, SummerCurves, Use } from './types.ts'

const read =
    <Key extends string>(record: Partial<Record<Key, Series>>, key: Key) =>
    (r: number) =>
      record[key]![r],
  old = <Key extends string>(record: Partial<Record<Key, Series>> | undefined, key: Key) => record && read(record, key)
/** `hot`: some of these hours are too hot and count no need, so the limit they pass is drawn too. */
export function needLanes(
  s: NeedCurves,
  b: NeedCurves | undefined,
  narrow: boolean,
  full: boolean,
  hot = false
): Lane[] {
  return [
    {
      title: full ? L('Dedans', 'Indoors') : L('Ce jour-là', 'That day'),
      unit: '°C',
      height: full && !narrow ? 142 : 130,
      lines: [
        ...(full ? [] : [{ name: L('dehors', 'outside'), v: read(s, 'out'), colour: palette.cooling }]),
        { name: L('seule', 'on its own'), v: read(s, 'alone'), colour: palette.mark, dash: true },
        ...(hot
          ? [{ name: L('limite', 'limit'), v: read(s, 'coolTo'), colour: palette.ink, dash: true, width: 1.4 }]
          : []),
        { name: L('tenue', 'held'), v: read(s, 'held'), was: old(b, 'held'), colour: palette.felt, width: 2.6 }
      ],
      fill: full
        ? {
            a: read(s, 'alone'),
            b: r => (tooHot(s, r) ? s.coolTo[r] : s.held[r]),
            when: r => s.heating[r] > 0 || s.cooling[r] > 0 || tooHot(s, r),
            colour: r => palette[s.heating[r] > 0 ? 'heating-pale' : s.cooling[r] > 0 ? 'cooling-pale' : 'excess-pale']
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
export function heatLanes(s: SummerCurves, b: SummerCurves | undefined, narrow: boolean, full: boolean): Lane[] {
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
  const list = (['grid.', 'gas.', 'wood.', 'network.'] as const)
    .map(carrier => energy[(carrier + use) as `${Carrier}.${Use}`])
    .filter(Boolean) as Series[]
  return list.length ? (r: number) => list.reduce((acc, series) => acc + series[r], 0) : undefined
}
export function energyLanes(run: EnergyRun, before: EnergyRun | undefined, narrow: boolean, ofPump: boolean): Lane[] {
  const s = run.curves.energy,
    b = before?.curves.energy,
    names = useNames(run.house),
    spent = (r: number) =>
      (['grid.', 'sun.', 'gas.', 'wood.', 'network.'] as const).reduce(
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
                fans: hasLift(run.house) ? L('vent., asc.', 'fans, lift') : L('ventil.', 'fans')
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
            title: narrow
              ? L('Chaleur donnée par kWh consommé', 'Heat given per kWh used')
              : L('Chaleur donnée par kWh consommé pour chauffer', 'Heat given per kWh used for heating'),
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
