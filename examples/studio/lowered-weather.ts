// The words about the summer year that the page lowers in one zone: see `lowering` in weather.ts.
import { h } from './live.ts'
import { L, n } from './i18n.ts'
import { rules } from './rules.ts'
import { lowering, zones } from './weather.ts'
import type { Inputs, Rules, Run, Zone } from './types.ts'

/** By how many °C the summer year of these settings is lowered. With the visitor's own files it never is. */
export const loweredIn = (
  zone: string,
  { climate, future }: Pick<Inputs, 'climate' | 'future'>,
  by: Rules = rules()
) => (climate === 'open' && zones.includes(zone as Zone) ? lowering(zone as Zone, future, by) : 0)
export const loweredWords = (zone: string, by: number) =>
  L(
    `Nous abaissons les températures d’été de ${n(by, 3)} °C, parce que celles du fichier officiel de la zone ${zone} sont plus basses d’autant, sans doute par erreur.`,
    `We lower the summer temperatures by ${n(by, 3)} °C, because those in the official file of zone ${zone} are lower by that much, probably by mistake.`
  )
/** Where the error is described. */
export const toTheError = () =>
  h(
    'a.link',
    {
      href:
        'https://github.com/bartcortooms/libthbce2020/blob/main/docs/' +
        L(
          'errors-in-the-text.fr.md#une-erreur-dans-la-météo-de-la-zone-h1c',
          'errors-in-the-text.md#an-error-in-the-weather-of-zone-h1c'
        ),
      target: '_blank',
      rel: 'noopener'
    },
    L('Voir l’explication', 'See the explanation')
  )
/** Both, for a year on screen. Nothing where its weather is as it was built. */
export function loweredNote({ report, inputs }: Pick<Run, 'report' | 'inputs'>, by: Rules, cls = 'p') {
  const { zone } = report.climate.location,
    less = loweredIn(zone, inputs, by)
  return less ? h(cls, loweredWords(zone, less), ' ', toTheError()) : null
}
