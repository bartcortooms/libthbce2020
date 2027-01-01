// The calculation behind a buffer tank in the heating: what it gets, gives and loses in a year and in an hour, and when it
// could not keep up. A declaration can have such a tank as well as a described house.
import { figuresOf } from './figures.ts'
import { fixed, L, n, p, signed } from './i18n.ts'
import { fold, label, row, table, totalRow, unit } from './ledger.ts'
import type { EnergyHour } from '../../dist/index.js'
import type { EnergyRun } from './types.ts'

const kwh = (value: number, sign = false) => [
  [sign ? signed(value / 1000, 0) : n(value / 1000, 0), unit('kWh')],
  '.res'
]
const wh = (value: number, sign = false) => [[sign ? signed(value, 0) : n(value, 0), unit('Wh')], '.res']
/** The tank as the calculation took it. */
interface Ran {
  pairedSharedSystem?: { thc?: { bufferTank?: { volume: number; setpointC: number } } }
}
export function bufferTank(run: EnergyRun) {
  const year = run.report.finalEnergy.detail.annual.bufferTank,
    tank = (run.report.cep.detail as Ran).pairedSharedSystem?.thc?.bufferTank
  if (!year) return null
  return fold(
    'buffer-tank',
    L('Le ballon tampon du chauffage', 'The buffer tank of the heating'),
    L(`perd ${n(year.standingLoss / 1000, 0)} kWh par an`, `loses ${n(year.standingLoss / 1000, 0)} kWh a year`),
    () => [
      tank
        ? p(
            `La pompe à chaleur garde ${n(tank.volume, 0)} L à ${n(tank.setpointC, 1)} °C toute l’année, et les pièces prennent leur chaleur dans ce ballon.`,
            `The heat pump keeps ${n(tank.volume, 0)} L at ${n(tank.setpointC, 1)} °C all year, and the rooms take their heat from this tank.`
          )
        : null,
      table(
        undefined,
        undefined,
        [
          row([L('Donné par la pompe à chaleur', 'Given by the heat pump'), kwh(year.supplied)]),
          row([L('Perdu par le ballon', 'Lost by the tank'), kwh(-year.standingLoss)]),
          year.aboveMaximum >= 500
            ? row([L('Évacué au-delà du maximum', 'Released above the maximum'), kwh(-year.aboveMaximum)])
            : null,
          Math.abs(year.storedChange) >= 500
            ? row([L('Gardé dans le ballon', 'Kept in the tank'), kwh(-year.storedChange, true)])
            : null,
          totalRow([L('Parti vers les pièces', 'Sent to the rooms'), kwh(year.delivered)]),
          row([
            label(L('Heures où de la chaleur attend', 'Hours in which heat waits'), {
              note: L('le ballon la donne plus tard', 'the tank gives it later')
            }),
            [[n(year.hoursOwed, 0), unit('h')], '.res']
          ])
        ],
        { cls: 'narrow' }
      ),
      figuresOf(run.report).tooLow
        ? p(
            'Ce ballon est trop petit ou trop froid pour suivre. La méthode compte pourtant les pièces comme chauffées : le Cep est trop bas ici.',
            'This tank is too small or too cool to keep up. The method still counts the rooms as warm: Cep is too low here.'
          )
        : null,
      p(
        'L’électricité d’une pompe entre la machine et le ballon n’est pas comptée.',
        'The electricity of a pump between the machine and the tank is not counted.'
      )
    ]
  )
}
/** What a heat pump took for its heat in an hour. */
export const usedWords = (consumedWh: number, cop: number) =>
  L(
    `${n(consumedWh, 0)} Wh consommés, rapport (COP) ${fixed(cop)}`,
    `${n(consumedWh, 0)} Wh used, ratio (COP) ${fixed(cop)}`
  )
/** The same tank in one hour. */
export function bufferInHour(it: EnergyHour | undefined) {
  const tank = it?.bufferTank,
    hp = it?.airWater
  if (!tank) return null
  return fold(
    'buffer-hour',
    L('Le ballon tampon du chauffage', 'The buffer tank of the heating'),
    L(`${n(tank.topC, 0)} °C en haut`, `${n(tank.topC, 0)} °C at the top`),
    () =>
      table(
        undefined,
        undefined,
        [
          row([
            label(L('Donné par la pompe à chaleur', 'Given by the heat pump'), {
              note: hp?.effectiveCop ? usedWords(hp.consumedWh, hp.effectiveCop) : undefined
            }),
            wh(tank.suppliedWh)
          ]),
          row([L('Parti vers les pièces', 'Sent to the rooms'), wh(-tank.deliveredWh)]),
          row([L('Perdu', 'Lost'), wh(-tank.lossWh)]),
          tank.aboveMaximumWh > 0
            ? row([L('Évacué au-delà du maximum', 'Released above the maximum'), wh(-tank.aboveMaximumWh)])
            : null,
          totalRow([L('Variation du stock', 'Change in the store'), wh(tank.storedChangeWh, true)]),
          tank.owedWh > 0 ? row([L('Encore dû aux pièces', 'Still owed to the rooms'), wh(tank.owedWh)]) : null
        ],
        { cls: 'narrow' }
      )
  )
}
