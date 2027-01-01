// What the questions about a product have in common, folded under the setting of that product: the rows, and how many of their
// values are given. The page works without any of them. Each value says that it is assumed until it is given, and can be
// assumed again.
import { fold } from './controls.ts'
import { L } from './i18n.ts'
import { h } from './live.ts'
import { assumedMark, forget, number, select, wrong, type Option } from './own-form.ts'
import { describedBy, type Answer, type Answers, type limits } from './own.ts'
import { answerName } from './wrong-setting.ts'
import type { Child } from './dom.ts'
import type { Inputs } from './types.ts'

/** One value: its name, what is said under it, whether it is assumed, and its field. */
export function valueRow(
  key: keyof typeof limits,
  inputs: Inputs,
  unit: string,
  note?: string,
  shown: number | '' = describedBy(inputs).answers[key]
) {
  const { own, answers } = describedBy(inputs)
  return h(
    'div.probeRow',
    h(
      'div',
      h('label', { for: 'own-' + key }, answerName(key)),
      note ? h('small', note) : null,
      own[key] === undefined ? assumedMark() : unsure(key)
    ),
    h('span.field', number(key, { ...answers, [key]: shown } as Answers), h('i', unit)),
    wrong(key)
  )
}
const proofs = (): Option<'declared' | 'certified'>[] => [
  ['declared', L('non', 'no')],
  ['certified', L('oui', 'yes')]
]
/** Whether there is a certificate, in the same way. */
export function proofRow<Key extends 'exchanger' | 'airProof' | 'splitProof'>(key: Key, inputs: Inputs, note: string) {
  const { own, answers } = describedBy(inputs)
  return h(
    'div.probeRow',
    h(
      'div',
      h('label', { for: 'own-' + key }, answerName(key)),
      h('small', note),
      own[key] === undefined ? assumedMark() : unsure(key)
    ),
    h('span.field', select(key, answers, proofs() as Option<Answers[Key]>[])),
    wrong(key)
  )
}
/** Back to what the page assumes. */
export const unsure = (key: Answer) =>
  h(
    'button.link',
    { type: 'button', 'data-key': 'unknown-' + key, onclick: () => forget([key]) },
    L('Je ne sais plus', 'I am not sure')
  )
/** The fold of a product, which says how much of it is given. */
export const productFold = (
  name: string,
  title: string,
  { keys, given }: { keys: readonly Answer[]; given: number },
  rows: () => Child
) => {
  const left = keys.length - given
  return fold(name, title, rows, {
    hint: !given
      ? L('valeurs supposées', 'assumed values')
      : left
        ? L(
            `${given} donnée${given > 1 ? 's' : ''}, ${left} supposée${left > 1 ? 's' : ''}`,
            `${given} given, ${left} assumed`
          )
        : L('toutes données', 'all given')
  })
}
