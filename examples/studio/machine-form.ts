// « La fiche technique de votre pompe »: what somebody with a heat pump on outdoor air can read on its data sheet, folded
// under that choice.
import { L, n } from './i18n.ts'
import { h } from './live.ts'
import { countedCop, type MachineAnswers, type MachineKey } from './machine-values.ts'
import { machineOf } from './own-machine.ts'
import { productFold, proofRow, valueRow } from './product-form.ts'
import type { Child } from './dom.ts'
import type { Inputs } from './types.ts'

const byABody = () =>
  L(
    'par un organisme accrédité, comme Eurovent Certita Certification ; la fiche du fabricant ne suffit pas',
    'by an accredited body, such as Eurovent Certita Certification; the data sheet of the maker is not enough'
  )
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
  airProof: byABody(),
  splitProof: byABody(),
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
        item === 'airProof' || item === 'splitProof'
          ? proofRow(item, inputs, under(inputs.heat)[item])
          : // The default of the method is no value of a data sheet: its field is empty.
            valueRow(item, inputs, item.endsWith('Kw') ? 'kW' : '', under(inputs.heat)[item], values[item] || '')
      ),
      h('p.note', split ? ofSplit(values, inputs.cooling) : ofWater(values))
    ]
  )
}
/** What the calculation counts of the COP of a split. */
function ofSplit({ splitCop, splitProof }: MachineAnswers, cooled: boolean) {
  const counted = n(countedCop(splitCop, splitProof), 2),
    heating = !splitCop
      ? L(
          `Sans COP, le calcul prend la valeur par défaut de la méthode, ${counted}.`,
          `Without a COP the calculation takes the default of the method, ${counted}.`
        )
      : splitProof === 'certified'
        ? L('Un COP certifié compte en entier.', 'A certified COP counts in full.')
        : L(
            `Sans certificat, le calcul compte 80 % du COP, et 3,5 au plus : ici ${counted}.`,
            `Without a certificate the calculation counts 80% of the COP, and 3.5 at most: here ${counted}.`
          )
  return cooled
    ? heating +
        L(
          ' Pour le froid, il garde l’EER par défaut de la méthode, 2,16.',
          ' For cooling it keeps the default EER of the method, 2.16.'
        )
    : heating
}
const ofWater = ({ airCop, airProof }: MachineAnswers) =>
  airProof === 'certified'
    ? L(
        'Un COP certifié compte en entier. Sans certificat, il compterait pour 80 % ou moins.',
        'A certified COP counts in full. Without a certificate it would count for 80% or less.'
      )
    : L(
        `Sans certificat, le calcul compte 80 % de chaque COP. Pour le chauffage c’est 3,5 au plus : ici ${n(countedCop(airCop, airProof), 2)}.`,
        `Without a certificate the calculation counts 80% of each COP. For heating that is 3.5 at most: here ${n(countedCop(airCop, airProof), 2)}.`
      )
