// The calculation behind a heat pump on the ground: what it takes there, and what its water takes out of the rooms in summer.
import { L, n, p } from './i18n.ts'
import { fold, label, row, table, unit } from './ledger.ts'
import { libraryExample } from './ground.ts'
import { sum } from './tools.ts'
import type { Flows } from './energy.ts'
import type { EnergyRun, HeatRun } from './types.ts'

const kwh = (wh: number) => [[n(wh / 1000, 0), unit('kWh')], '.res'],
  degrees = (value: number) => [[n(value, 1), unit('°C')], '.res']
export function groundSource({ report, curves: { energy } }: EnergyRun, f: Flows) {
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
      report.finalEnergy.detail.annual.bufferTank
        ? null
        : p(
            'Aucun ballon tampon n’est compté sur le chauffage. S’il y en a un, ses pertes manquent ici.',
            'No buffer tank is counted on the heating. If there is one, its losses are missing here.'
          )
    ]
  )
}
/** A floor that the ground cools: what it takes out of the rooms, what it costs, and what a lower Cep means. */
export function cooledFloor({ report, curves: { energy } }: EnergyRun) {
  const { floorCold: cold, floorPumps: pumps } = energy
  if (!cold || !pumps) return null
  const hours = cold.reduce((count, value) => count + (value > 0 ? 1 : 0), 0),
    rule = report.cep.detail.coolingForfait
  return fold(
    'cooled-floor',
    L('Le plancher rafraîchi par le sol', 'The floor cooled by the ground'),
    L(`${n(hours, 0)} heures dans l’année`, `${n(hours, 0)} hours in the year`),
    () => [
      p(
        'L’été, l’eau du sol passe sa fraîcheur à l’eau du plancher. Le compresseur ne tourne pas : seules les pompes consomment. Pour la méthode, ce n’est pas une climatisation.',
        'In summer the water of the ground passes its coolness to the water of the floor. The compressor does not run: only the pumps use electricity. For the method this is no air conditioning.'
      ),
      table(
        undefined,
        undefined,
        [
          row([L('Chaleur retirée aux pièces', 'Heat taken out of the rooms'), kwh(sum(cold))]),
          row([
            label(L('Électricité des pompes pour cela', 'Electricity of the pumps for it'), {
              note: L('comptée avec la ventilation et les pompes', 'counted with the fans and pumps')
            }),
            kwh(sum(pumps))
          ])
        ],
        { cls: 'narrow' }
      ),
      'finalKwhPerM2' in rule && rule.finalKwhPerM2 > 0.005
        ? null
        : p(
            'Le DH reste sous 350 : la méthode n’ajoute donc pas de forfait d’été au Cep. C’est une règle, et non de l’électricité économisée.',
            'DH stays below 350, so the method adds no summer allowance to Cep. That is a rule, not electricity saved.'
          ),
      p(
        'L’effet repose sur les tubes dans le plancher, qui sont supposés, et sur la température du sol. Avec un sol plus chaud l’été, comme près de la surface, le plancher rafraîchit beaucoup moins. Voici le DH d’une autre maison, celle de l’exemple de la bibliothèque, dont les valeurs sont inventées.',
        'The effect rests on the pipes in the floor, which are assumed, and on the temperature of the ground. With ground that is warmer in summer, as near the surface, the floor cools much less. This is the DH of another house, the example of the library, whose values are invented.'
      ),
      table(
        undefined,
        ['', L('DH, en °C·h', 'DH, in °C·h')],
        libraryExample.map(({ groundC, dh }, i) =>
          row([
            !groundC
              ? L('Plancher non rafraîchi', 'Floor not cooled')
              : i === 1
                ? L(`Sonde, sol de ${groundC.join(' à ')} °C`, `Probe, ground of ${groundC.join(' to ')} °C`)
                : L(
                    `Près de la surface, sol de ${groundC.join(' à ')} °C`,
                    `Near the surface, ground of ${groundC.join(' to ')} °C`
                  ),
            [n(dh, 0), '.res']
          ])
        ),
        { cls: 'narrow' }
      ),
      p(
        'Quand l’air est humide, de l’eau peut se déposer sur un sol froid. Ce risque n’est pas calculé.',
        'When the air is humid, water can settle on a cold floor. That risk is not calculated.'
      )
    ]
  )
}
/** Said with DH: the floor is part of the house that it judges. */
export const cooledWords = ({ curves: { floor } }: HeatRun) =>
  floor && sum(floor.cold) >= 500
    ? L(
        ` L’eau du sol a retiré ${n(sum(floor.cold) / 1000, 0)} kWh de chaleur par le plancher.`,
        ` The water of the ground took ${n(sum(floor.cold) / 1000, 0)} kWh of heat out through the floor.`
      )
    : ''
