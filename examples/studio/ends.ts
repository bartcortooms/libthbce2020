// Automatic shutters close by a light and a temperature that somebody sets, and the method has no usual value for them.
// So the visitor's own house with such shutters is calculated twice, at both ends of what products offer, and every
// place that gives its figures gives both. The pictures and the accounts show one of the two years, and say which.
import { h } from './live.ts'
import { fixed, L } from './i18n.ts'
import { digits } from './figures.ts'
import { chosenFigures, shownFigures } from './results.ts'
import type { AnyFigure, Figure, Figures, Inputs, WeatherFiles } from './types.ts'

/** The house again with shutters that seldom close, where their setting is not known. */
export const otherEnd = (inputs: Inputs): Inputs | undefined =>
  inputs.shutters === 'auto' ? { ...inputs, shutters: 'auto-seldom' } : undefined
export const bothEnds = (inputs: Inputs): Inputs[] => {
  const other = otherEnd(inputs)
  return other ? [inputs, other] : [inputs]
}
/** The figures of each end. `own` are those already known of the house itself: it was chosen, so both are of the library. */
export const endsFor = (inputs: Inputs, files: WeatherFiles, fig?: Figure, own?: Figures) =>
  bothEnds(inputs).map((house, i) => (i ? undefined : own) ?? (own ? chosenFigures : shownFigures)(house, files, fig))

/** The same of a house that was chosen, also before its year is there: what it changes is only said by the library. */
export const chosenEnds = (inputs: Inputs, files: WeatherFiles, fig: Figure, own?: Figures) =>
  bothEnds(inputs).map((house, i) => (i ? undefined : own) ?? chosenFigures(house, files, fig))

/** One figure, or the lowest and the highest of the two ends. While an end is not known the dots say so. */
export function between(ends: readonly (Figures | undefined)[], key: AnyFigure, places = digits[key]) {
  const values = ends.map(item => item?.values[key]).filter(value => value !== undefined)
  if (!values.length) return ''
  const [low, high] = [Math.min(...values), Math.max(...values)].map(value => fixed(value, places))
  return values.length < ends.length ? low + '–…' : low === high ? low : low + '–' + high
}
/** Which of the two years is drawn, for the places that show one. */
export const drawnEnd = (inputs: Inputs) =>
  inputs.shutters === 'auto'
    ? L(
        'Volets automatiques : ici, réglés pour se fermer souvent (10\u00a0000\u00a0lux, 24\u00a0°C).',
        'Automatic shutters: here, set to close often (10,000\u00a0lux, 24\u00a0°C).'
      )
    : ''
export const endLine = (inputs: Inputs) => {
  const words = drawnEnd(inputs)
  return words ? h('p.drawnEnd', words) : null
}
