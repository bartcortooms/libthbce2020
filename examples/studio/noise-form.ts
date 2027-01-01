// The question about the noise around a described house.
import { L } from './i18n.ts'
import { noises, noiseWords, type Noise } from './noise.ts'
import { mark, question, select } from './own-form.ts'
import { siteOf, type Described } from './own.ts'
import type { Inputs } from './types.ts'

const answers = (): Record<Noise, string> => ({
  BR1: L('non (BR1)', 'no (BR1)'),
  BR2: L('oui, à distance (BR2)', 'yes, at a distance (BR2)'),
  BR3: L('oui, tout près (BR3)', 'yes, very near (BR3)')
})
export function noiseQuestion({ own, answers: given }: Described, inputs: Inputs) {
  const words = noiseWords(given.noise, inputs.cooling, {
    zone: inputs.zone,
    low: siteOf(inputs).altitude === undefined
  })
  return question(
    L('Une route, une voie ferrée ou un aéroport bruyants à côté ?', 'A noisy road, railway or airport nearby?'),
    'own-noise',
    select(
      'noise',
      given,
      noises.map(noise => [noise, answers()[noise]])
    ),
    mark(own, 'noise'),
    [
      L(
        'L’étude thermique donne la classe. Sinon, cherchez le classement sonore des voies et le plan d’exposition au bruit de l’aéroport, à la préfecture.',
        'The thermal study gives the class. Otherwise, ask the préfecture for the noise classes of roads and railways and the noise plan of the airport.'
      ),
      words ? ' ' + words : null
    ]
  )
}
