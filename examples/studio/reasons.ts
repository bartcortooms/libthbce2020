// Why an indicator has no value, in the page's language. The library's own wording stays one click away.
import { h } from './live.ts'
import { L } from './i18n.ts'
import type { AnnualReport, AnyFigure } from './types.ts'

/** What a figure that was not computed says for itself. */
export type Unavailable = Exclude<NonNullable<AnnualReport[AnyFigure]>, { status: 'computed' }>
export function why(measure: Unavailable | undefined, shell = false) {
  const raw =
    measure?.status === 'unsupported'
      ? measure.reasons.map(reason => reason.message).join(' ')
      : (measure?.error?.message ?? '')
  const text = shell
    ? L(
        'Une enveloppe seule n’a pas d’équipements : cet indicateur ne se calcule pas.',
        'A shell has no equipment: this indicator is not computed.'
      )
    : measure?.status === 'unsupported'
      ? L(
          'La bibliothèque ne sait pas calculer cet indicateur pour cette déclaration.',
          'The library cannot compute this indicator for this declaration.'
        )
      : L(
          'Cet indicateur n’a pas pu être calculé pour cette déclaration.',
          'This indicator could not be computed for this declaration.'
        )
  return { text, raw: shell ? '' : raw }
}

/** The sentence, then the library's message for whoever wrote the declaration. */
export function whyNodes(measure: Unavailable | undefined, shell = false) {
  const { text, raw } = why(measure, shell)
  return [
    h('p.lede', text),
    raw
      ? h(
          'details.raw',
          h('summary', L('Message de la bibliothèque (en anglais)', 'Message from the library')),
          h('p', raw)
        )
      : null
  ]
}
