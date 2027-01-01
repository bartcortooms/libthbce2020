// The figure on screen once more by the other rules: those that official results seem to follow, or those of the published
// text. The first are our own hypotheses (docs/official-results.md).
import { useEffect, useState } from 'preact/hooks'
import { createWorker } from '../studio-worker-factory.ts'
import { h, part } from './live.ts'
import { L, fixed } from './i18n.ts'
import { digits, names } from './figures.ts'
import { signature } from './options.ts'
import { otherRules } from './rules.ts'
import { NotLoaded } from './pieces.ts'
import { request } from './worker.ts'
import type { Answer, Figure, Figures, Inputs, Part, Run, WeatherFiles } from './types.ts'

/** What was found, also that there is nothing: some surfaces have no such rule. */
const found = new Map<string, number | 'none'>()
/** The figure, or the DH of one part of a building in parts. */
export const figureHere = ({ values, dhOf }: Figures, fig: Figure, part: Part | undefined) =>
  part !== undefined && fig === 'dh' && dhOf ? dhOf[part] : values[fig]
/** The figure of a year on screen. */
export const figureOf = ({ report }: Run, fig: Figure) => {
  if (fig === 'bbio' && report.ofBuilding) return report.ofBuilding.value
  if (fig === 'cep' && report.cepOfBuilding) return report.cepOfBuilding.cep
  const measure = report[fig]
  return measure?.status === 'computed' ? measure.value : undefined
}
/** Gives the way to stop it. `then` hears why its weather did not come, if so. */
function calculate(
  { name, inputs, files, fig, part: own }: Omit<Asked, 'mine' | 'rules'>,
  then: (lost?: string) => void
) {
  let worker: Worker | undefined,
    over = false
  const end = (value?: number | 'none') => {
    if (over) return
    over = true
    worker?.terminate()
    if (value === undefined) return
    found.set(name, value)
    then()
  }
  request(inputs, files, otherRules()).then(
    order => {
      if (over) return
      if (order.missing !== undefined) return end('none')
      worker = createWorker()
      worker.onerror = () => end('none')
      worker.onmessage = ({ data }: MessageEvent<Answer>) =>
        end(data.type === 'probe' ? (figureHere(data.figures, fig, own) ?? 'none') : 'none')
      const only = order.shell ? undefined : fig
      // Both parts of a building go together, because one boiler can serve both.
      worker.postMessage({ type: 'probe', house: order.house, fig: only, ...order.weather })
    },
    error => {
      if (!(error instanceof NotLoaded)) return end('none')
      if (!over) then(error.message)
      end()
    }
  )
  return () => end()
}

interface Asked {
  name: string
  inputs: Inputs
  files: WeatherFiles
  fig: Figure
  mine: number | undefined
  part?: Part | undefined
  rules: readonly string[]
}
const Other = ({ name, inputs, files, fig, mine, part, rules }: Asked) => {
  const [lost, again] = useState<{ words?: string | undefined }>({}),
    value = found.get(name),
    { short } = names()[fig]
  useEffect(
    () => (found.has(name) ? undefined : calculate({ name, inputs, files, fig, part }, words => again({ words }))),
    [name]
  )
  if (lost.words && value === undefined) return h('p.bad', lost.words)
  if (value === 'none')
    return h(
      'p',
      L(
        `Ce calcul n’est pas possible pour ${part === undefined ? 'ce bâtiment' : 'cette partie'}.`,
        `This calculation is not possible for this ${part === undefined ? 'building' : 'part'}.`
      )
    )
  const shown = (number: number | undefined) => (number === undefined ? '…' : fixed(number, digits[fig])),
    byText = otherRules() === 'closest',
    [near, text] = byText ? [value, mine] : [mine, value]
  return [
    h(
      'p',
      L(
        'Dans les études que nous avons comparées, le calcul officiel semble s’écarter du texte publié sur quelques règles.',
        'In the studies that we compared, the official calculation seems to depart from the published text on a few rules.'
      )
    ),
    h(
      'p',
      L(`${short} proche de l’officiel : `, `${short} close to official: `),
      h('b', shown(near)),
      L('. Selon le texte : ', '. By the text: '),
      h('b', shown(text)),
      '.'
    ),
    rules.length
      ? [
          h('p', L('Près de l’officiel, pour ce bâtiment :', 'Close to official, for this building:')),
          h('ul.reasons', ...rules.map(words => h('li', words)))
        ]
      : null,
    h(
      'p',
      L(
        'Les deux sont nos calculs, et aucun n’est un résultat officiel.',
        'Both are our calculations, and neither is an official result.'
      )
    )
  ]
}
/** The sentence, for the house as it is on screen. `mine` is the figure on screen, once it is there, and `part` the part of a
 * building in parts that it is of. */
export const otherAssumption = (asked: Omit<Asked, 'name'>) => {
  const { inputs, files, fig, part: own } = asked,
    name = fig + (own ?? '') + ' ' + signature(inputs, files, otherRules())
  return part(Other, { ...asked, key: name, name })
}
