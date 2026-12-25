// The calculation behind a heat pump on the ground: what it takes there.
import { L, n, p } from './i18n.ts'
import { fold, label, row, table, unit } from './ledger.ts'
import { sum } from './tools.ts'
import type { Flows } from './energy.ts'
import type { EnergyRun } from './types.ts'

const kwh = (wh: number) => [[n(wh / 1000, 0), unit('kWh')], '.res'],
  degrees = (value: number) => [[n(value, 1), unit('°C')], '.res']
export function groundSource({ curves: { energy } }: EnergyRun, f: Flows) {
  const { ground, groundWater: water, groundPump: pump } = energy
  if (!ground || !water || !pump) return null
  const coldest = water.reduce((low, value) => Math.min(low, value), Infinity),
    // Without a pump it is not water that comes back from the ground, but the fluid of the machine itself.
    pumped = sum(pump) >= 500
  return fold(
    'ground-source',
    L('La chaleur prise au sol', 'The heat taken from the ground'),
    pumped
      ? L(
          `l’eau du sol descend jusqu’à ${n(coldest, 1)} °C`,
          `the water of the ground goes down to ${n(coldest, 1)} °C`
        )
      : L(`les tubes descendent jusqu’à ${n(coldest, 1)} °C`, `the pipes go down to ${n(coldest, 1)} °C`),
    () => [
      pumped
        ? p(
            'Une pompe fait passer de l’eau dans le sol, où elle se réchauffe. Plus la machine y a pris de chaleur pendant une heure, plus l’eau de l’heure suivante est froide.',
            'A pump moves water through the ground, where it warms up. The more heat the machine took there in an hour, the colder the water of the next hour.'
          )
        : p(
            'La machine se réchauffe dans des tubes placés dans le sol. Plus elle y a pris de chaleur pendant une heure, plus ils sont froids à l’heure suivante.',
            'The machine takes up heat in pipes in the ground. The more it took there in an hour, the colder they are in the next hour.'
          ),
      table(
        undefined,
        undefined,
        [
          row([
            L('Pris au sol sur l’année, par différence', 'Taken from the ground over the year, by difference'),
            kwh(f.ground)
          ]),
          pumped
            ? row([
                label(L('Électricité de la pompe du sol', 'Electricity of the pump of the ground'), {
                  note: L('déjà dans le chauffage et l’eau chaude', 'already in heating and hot water')
                }),
                kwh(sum(pump))
              ])
            : null,
          row([
            pumped
              ? L('Au plus froid, au retour du sol', 'At its coldest, back from the ground')
              : L('Au plus froid, dans les tubes', 'At its coldest, in the pipes'),
            degrees(coldest)
          ])
        ],
        { cls: 'narrow' }
      ),
      pumped &&
        p(
          'La méthode ne distingue pas une sonde verticale d’un capteur horizontal. Elle demande la température du sol l’hiver et l’été, la longueur des tubes et leur résistance. Près de la surface, le sol est plus froid l’hiver et plus chaud l’été.',
          'The method does not tell a vertical probe from a horizontal collector. It asks for the temperature of the ground in winter and in summer, the length of the pipes and their resistance. Near the surface the ground is colder in winter and warmer in summer.'
        ),
      p(
        'Un ballon tampon pour le chauffage n’est pas calculé. S’il y en a un, ses pertes manquent ici.',
        'A buffer tank for heating is not calculated. If there is one, its losses are missing here.'
      )
    ]
  )
}
