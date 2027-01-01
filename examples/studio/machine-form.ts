// « La fiche technique de votre pompe »: what somebody with a heat pump on outdoor air can read on its data sheet, folded
// under that choice.
import { L, n } from './i18n.ts'
import { h } from './live.ts'
import { countedSplit, type MachineKey } from './machine-values.ts'
import { machineOf } from './own-machine.ts'
import { productFold, valueRow } from './product-form.ts'
import type { Child } from './dom.ts'
import type { Inputs } from './types.ts'

const under = (heat: Inputs['heat']): Record<MachineKey, string> => ({
  airCop:
    heat === 'floor'
      ? L('air à 7 °C, eau à 35 °C (NF EN 14511)', 'air at 7 °C, water at 35 °C (EN 14511)')
      : L(
          'air à 7 °C, eau à 35 °C (NF EN 14511), aussi pour des radiateurs',
          'air at 7 °C, water at 35 °C (EN 14511), for radiators too'
        ),
  airKw: L('puissance nominale, au même point', 'nominal power, at the same point'),
  tapCop: L('essai d’une journée de puisage (NF EN 16147)', 'test of a day of taps (EN 16147)'),
  splitCop: L('7 °C dehors, 20 °C dedans (NF EN 14511)', '7 °C outside, 20 °C inside (EN 14511)'),
  splitKw: L('puissance nominale, au même point', 'nominal power, at the same point')
})
/** The whole part, or nothing where the house has no such heat pump or is not the visitor’s. */
export function machineForm(key: string, inputs: Inputs): Child {
  if (key !== 'heat') return null
  const machine = machineOf(inputs),
    { keys, values } = machine,
    split = keys.includes('splitCop')
  if (!keys.length) return null
  return productFold(
    'machine-own',
    L('La fiche technique de votre pompe', 'The data sheet of your heat pump'),
    machine,
    () => [
      h(
        'p',
        L(
          'Il faut le COP d’un essai, à une température donnée. Le SCOP et l’ETAS (ηs, en %) sont des moyennes de saison : ils ne vont pas ici.',
          'This takes the COP of a test, at one temperature. SCOP and ETAS (ηs, in %) are averages of a season: they do not go here.'
        )
      ),
      keys.map(item =>
        // The default of the method is no value of a data sheet: its field is empty.
        valueRow(item, inputs, item.endsWith('Kw') ? 'kW' : '', under(inputs.heat)[item], values[item] || '')
      ),
      h(
        'p.note',
        split
          ? (values.splitCop
              ? L(
                  `Le calcul compte 80 % du COP d’un split, et 3,5 au plus : ici ${n(countedSplit(values.splitCop), 2)}.`,
                  `The calculation counts 80% of the COP of a split, and 3.5 at most: here ${n(countedSplit(values.splitCop), 2)}.`
                )
              : L(
                  `Sans COP, le calcul prend la valeur par défaut de la méthode, ${n(countedSplit(0), 2)}. Il compte 80 % d’un COP donné, et 3,5 au plus.`,
                  `Without a COP the calculation takes the default of the method, ${n(countedSplit(0), 2)}. It counts 80% of a COP that is given, and 3.5 at most.`
                )) +
              L(
                ' Il ne connaît pas encore de split certifié, dont la méthode compterait le COP en entier.',
                ' It does not know certified splits yet, whose COP the method would count in full.'
              )
          : L(
              'Le calcul compte ces COP en entier, comme certifiés. Simplement déclarés par le fabricant, ils compteraient pour 80 % ou moins.',
              'The calculation counts these COPs in full, as certified. Only declared by the maker, they would count for 80% or less.'
            )
      )
    ]
  )
}
