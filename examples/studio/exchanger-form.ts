// « Votre échangeur »: whether the exchanger of a ventilation with heat recovery has a certificate, folded under that choice.
// What the method counts without one is said above it, for every house.
import { L } from './i18n.ts'
import { exchangerOf } from './own-machine.ts'
import { choiceRow, productFold, valueRow } from './product-form.ts'
import type { Child } from './dom.ts'
import type { Inputs } from './types.ts'

/** The whole part, or nothing where the house has no heat recovery or is not the visitor’s. */
export function exchangerForm(key: string, inputs: Inputs): Child {
  if (key !== 'vent') return null
  const exchanger = exchangerOf(inputs),
    { keys } = exchanger
  if (!keys.length) return null
  return productFold(
    'exchanger-own',
    L('Le certificat de votre échangeur', 'The certificate of your exchanger'),
    exchanger,
    () => [
      choiceRow(
        'exchanger',
        inputs,
        [
          ['declared', L('non', 'no')],
          ['certified', L('oui', 'yes')]
        ],
        L(
          'd’un organisme accrédité, d’après l’essai NF EN 13141-7 ; la fiche du fabricant ne suffit pas',
          'from an accredited body, by the test of EN 13141-7; the data sheet of the maker is not enough'
        )
      ),
      keys.includes('recovered')
        ? valueRow(
            'recovered',
            inputs,
            '%',
            L('efficacité thermique écrite sur le certificat', 'thermal efficiency written on the certificate')
          )
        : null
    ]
  )
}
