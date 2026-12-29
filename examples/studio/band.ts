// The whole year of the chosen figure, one cell per hour: what each hour is worth, and its colour. strip.ts puts it on
// the page.
import { isOffice } from './home-words.ts'
import { L, n } from './i18n.ts'
import { heat, cold, diverging, temperature, towards, blank, uncounted, css } from './color.ts'
import { correctedFelt, tooHot, uses, series, waterHeatersOf } from './curves.ts'
import { useNames } from './energy.ts'
import { legal, rowOf, monthOfDay } from './tools.ts'
import type { Colour, Rgb } from './color.ts'
import type { Carrier, Curves, Figure, Run, Series, SummerCurves, Use } from './types.ts'

// Small values stay visible beside large ones.
const curve = (t: number) => Math.min(1, Math.max(0, t)) ** 0.6
const strength = towards('from-grid'),
  lower = towards('less'),
  higher = towards('more')
const inkRamp = (t: number) => strength(0.08 + 0.8 * t)
export const gradient = (colour: (t: number) => Rgb) =>
  'linear-gradient(90deg,' + [0, 0.25, 0.5, 0.75, 1].map(t => css(colour(t))).join(',') + ')'

/** An entry of the key: a colour or a gradient, and what it means. */
export type Key = [colour: string | null, label: string]
/** What the band can show for a run. */
export interface Reading {
  read: (hour: number) => number
  cell: (value: number, hour: number, max: number) => Rgb
  unit: string
  digits: number
  /** How many of the unit make one of `total`, that of the months. Absent when a sum over a month means nothing. */
  per?: number
  total?: string
  key: (max: number) => Key[]
  tip?: (hour: number) => string
  name?: string
  note?: string | undefined
}
export function reading(fig: Figure, layer: string, run: Run): Reading {
  // The band of a figure or of a layer is only drawn for a year that has it.
  const { need, summer, energy } = run.curves as Required<Curves>
  const plain: Key[] = [[css(blank()), L('rien', 'nothing')]]
  if (layer.startsWith('use.')) {
    const use = layer.slice(4) as Use,
      ramp = towards(('use-' + use) as Colour),
      parts = (['grid.', 'gas.', 'wood.', 'network.'] as const)
        .map(carrier => energy?.[(carrier + use) as `${Carrier}.${Use}`])
        .filter(Boolean) as Series[]
    return {
      read: i => parts.reduce((acc, part) => acc + part[i], 0),
      cell: (v, i, max) => (v > 0.5 ? ramp(0.15 + 0.85 * curve(v / max)) : blank()),
      unit: 'Wh',
      digits: 0,
      per: 1000,
      total: 'kWh',
      key: max => [
        [
          gradient(t => ramp(0.15 + 0.85 * t)),
          L('achats pour cet usage, jusqu’à ', 'bought for this use, up to ') + n(max, 0) + ' Wh'
        ]
      ],
      name: useNames(run.house)[use]
    }
  }
  if (layer) {
    const [key, name, unit, scale, note] = series(run.house, waterHeatersOf(run))[fig].find(([id]) => id === layer)!,
      [mode, field] = key.split('.') as ['summer', keyof SummerCurves],
      data = run.curves[mode]![field]
    let low = Infinity,
      high = -Infinity
    for (const v of data) {
      low = Math.min(low, v)
      high = Math.max(high, v)
    }
    const reach = Math.max(Math.abs(low), Math.abs(high), 1e-6),
      digits = unit === 'W' || unit === 'Wh' ? 0 : 1
    const colour = {
      temp: (v: number) => temperature(v),
      signed: (v: number) => diverging(v / reach),
      heat: (v: number) => heat(low < 0 ? v / reach : (v - Math.min(low, 0)) / reach),
      cold: (v: number) => cold(v / reach)
    }[scale as 'temp' | 'signed' | 'heat' | 'cold']
    return {
      read: i => data[i],
      cell: v => colour(v),
      unit,
      digits,
      name,
      note: layer === 'summer.felt' ? note + correctedFelt(summer) : note,
      key: () => [
        [
          gradient(t => colour(low + t * (high - low))),
          n(low, digits) + L(' à ', ' to ') + n(high, digits) + ' ' + unit
        ]
      ]
    }
  }
  if (fig === 'bbio')
    return {
      read: i => need.heating[i] + need.cooling[i],
      unit: 'W',
      digits: 0,
      per: 1000,
      total: 'kWh',
      cell: (v, i, max) =>
        need.heating[i] > 0 ? heat(0.12 + 0.75 * curve(v / max)) : v > 0 ? cold(0.12 + 0.75 * curve(v / max)) : blank(),
      key: max => [
        [gradient(t => heat(0.12 + 0.75 * t)), L('chauffage', 'heating')],
        [gradient(t => cold(0.12 + 0.75 * t)), L('froid', 'cooling')],
        [null, L('plus foncé : jusqu’à ', 'darker: up to ') + n(max, 0) + ' W']
      ],
      tip: i =>
        need.heating[i] > 0
          ? L('Chauffage ', 'Heating ') + n(need.heating[i], 0) + ' W'
          : need.cooling[i] > 0
            ? L('Froid ', 'Cooling ') + n(need.cooling[i], 0) + ' W'
            : tooHot(need, i)
              ? L('Trop chaud, aucun froid compté', 'Too hot, no cooling counted')
              : L('Aucun besoin', 'No need')
    }
  if (fig === 'dh')
    return {
      read: i => summer.excess[i],
      unit: '°C·h',
      digits: 1,
      per: 1,
      total: '°C·h',
      cell: (v, i, max) => (v > 0 ? heat(0.25 + (0.7 * v) / max) : summer.counted[i] ? blank() : uncounted()),
      key: max => [
        [
          gradient(t => heat(0.25 + 0.7 * t)),
          L('heures trop chaudes, jusqu’à ', 'hours too hot, up to ') + n(max, 1) + ' °C ' + L('de trop', 'too much')
        ],
        [
          css(uncounted()),
          isOffice(run.house)
            ? L('non comptées : bureaux vides, hors saison', 'not counted: empty offices, out of season')
            : L('non comptées : logement vide, hors saison', 'not counted: empty dwelling, out of season')
        ]
      ],
      tip: i =>
        summer.excess[i] > 0
          ? '+' + n(summer.excess[i], 1) + ' °C·h'
          : summer.counted[i]
            ? L('Sous la limite', 'Below the limit')
            : L('Heure non comptée', 'Hour not counted')
    }
  return {
    read: i => energy.bought[i],
    unit: 'Wh',
    digits: 0,
    per: 1000,
    total: 'kWh',
    cell: (v, i, max) => (v > 0.5 ? inkRamp(curve(v / max)) : blank()),
    key: max => [
      [
        gradient(inkRamp),
        L('énergie achetée, jusqu’à ', 'energy bought, up to ') + n(max, 0) + L(' Wh dans l’heure', ' Wh in the hour')
      ],
      ...(energy.produced ? plain : [])
    ],
    tip: i => L('Achète ', 'Buys ') + n(energy.bought[i], 0) + ' Wh'
  }
}
/** Largest value over the year, for one scale shared by the houses compared. */
export const most = (...readings: (Reading | false | undefined)[]) => {
  let max = 1e-6
  for (const item of readings) if (item) for (let i = 0; i < 8760; i++) max = Math.max(max, item.read(i))
  return max
}

/** Paints one year in legal time, so that a row is the hour people live by. */
export function paint(canvas: HTMLCanvasElement, item: Reading, max: number, before: Reading | undefined) {
  canvas.width = 365
  canvas.height = 24
  const context = canvas.getContext('2d')!,
    image = context.createImageData(365, 24)
  let gap = 1e-6
  if (before) for (let i = 0; i < 8760; i++) gap = Math.max(gap, Math.abs(item.read(i) - before.read(i)))
  for (let day = 0; day < 365; day++)
    for (let clock = 0; clock < 24; clock++) {
      const i = rowOf(day, clock),
        value = item.read(i),
        change = (before && value - before.read(i))!
      const colour = !before
        ? item.cell(value, i, max)
        : Math.abs(change) < 0.5 * 10 ** -item.digits
          ? blank()
          : (change < 0 ? lower : higher)(0.15 + 0.85 * curve(Math.abs(change) / gap))
      image.data.set([...colour.map(Math.round), 255], 4 * (clock * 365 + day))
    }
  context.putImageData(image, 0, 0)
  return gap
}
export function byMonth(item: Reading) {
  const out = Array(12).fill(0) as number[]
  for (let i = 0; i < 8760; i++) out[monthOfDay(legal(i)[0])] += item.read(i) / (item.per ?? 1)
  return out
}
/** Everything else that can be laid over the same year: the uses that buy energy, then the series behind the figure. */
export function layersOf(fig: Figure, run: Run): [key: string, name: string][] {
  const { curves } = run
  const all = series(run.house, waterHeatersOf(run)),
    list = all[fig]
      .filter(([key]) => {
        const [mode, field] = key.split('.') as ['summer', keyof SummerCurves]
        return curves[mode]?.[field]
      })
      .map(([key, name]): [string, string] => [key, name])
  return [
    ...(fig === 'cep'
      ? uses
          .filter(use =>
            ['grid.', 'gas.', 'wood.', 'network.'].some(
              carrier => curves.energy![(carrier + use) as `${Carrier}.${Use}`]
            )
          )
          .map((use): [string, string] => ['use.' + use, useNames(run.house)[use]])
      : []),
    ...list
  ]
}
