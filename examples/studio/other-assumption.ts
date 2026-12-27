// A figure of ours once more, with another assumption: what the method leaves out, or counts otherwise, in our own
// hypotheses (docs/comfort-comparison.md). It is calculated when its part of the page is opened, by a worker of its own.
import { useEffect, useState } from 'preact/hooks'
import { createWorker } from '../studio-worker-factory.ts'
import { h, part } from './live.ts'
import { L, fixed } from './i18n.ts'
import { digits, names } from './figures.ts'
import { signature } from './options.ts'
import { request } from './worker.ts'
import type { Answer, Figures, Inputs, OpenedStudy, Part, WeatherFiles } from './types.ts'

/** Cep has none: the year of the equipment has no choice of rules. */
export type Assumed = 'bbio' | 'dh'
/** Whether the other assumption can say anything here. Under 3 m of zone height the one for Bbio changes nothing. */
export const applies = (fig: string, { last }: OpenedStudy): fig is Assumed =>
  fig === 'dh' ||
  (fig === 'bbio' && last.declaration.building.zones.some(({ infiltrationGeometry: air }) => (air?.hZone ?? 0) >= 3))

/** What was found, also that there is nothing: some surfaces have no such rule. */
const found = new Map<string, number | 'none'>()
/** The figure, or the DH of one part of a building in two parts. */
export const figureHere = ({ values, dhOf }: Figures, fig: Assumed, part: Part | undefined) =>
  part !== undefined && fig === 'dh' && dhOf ? dhOf[part] : values[fig]
/** Gives the way to stop it. */
function calculate({ name, inputs, files, fig, part: own }: Omit<Asked, 'mine'>, then: () => void) {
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
  request(inputs, files).then(
    order => {
      if (over) return
      if (order.missing !== undefined) return end('none')
      worker = createWorker()
      worker.onerror = () => end('none')
      worker.onmessage = ({ data }: MessageEvent<Answer>) =>
        end(data.type === 'probe' ? (figureHere(data.figures, fig, own) ?? 'none') : 'none')
      const only = order.shell ? undefined : fig
      // Both parts of a building go together, because one boiler can serve both.
      worker.postMessage({ type: 'probe', house: order.house, fig: only, assumed: fig, ...order.weather })
    },
    () => end('none')
  )
  return () => end()
}

interface Asked {
  name: string
  inputs: Inputs
  files: WeatherFiles
  fig: Assumed
  mine: number | undefined
  part?: Part | undefined
}
const Other = ({ name, inputs, files, fig, mine, part }: Asked) => {
  const [, again] = useState({}),
    value = found.get(name),
    { short } = names()[fig]
  useEffect(
    () => (found.has(name) ? undefined : calculate({ name, inputs, files, fig, part }, () => again({}))),
    [name]
  )
  if (value === 'none')
    return h(
      'p',
      L(
        `Cette hypothèse ne se calcule pas pour ${part === undefined ? 'ce bâtiment' : 'cette partie'}.`,
        `This assumption cannot be calculated for this ${part === undefined ? 'building' : 'part'}.`
      )
    )
  const shown = (number: number | undefined) => (number === undefined ? '…' : fixed(number, digits[fig]))
  return h(
    'p',
    { 'aria-live': 'polite' },
    fig === 'bbio'
      ? L(
          'Dans la méthode, l’air ne passe pas d’un étage à l’autre d’un logement. Avec cette autre hypothèse, où il peut passer, ',
          'In the method, air does not move from one storey of a home to another. With this other assumption, where it can, '
        )
      : L(
          'Avec cette autre hypothèse, les murs et le toit gardent en été leur facteur solaire d’hiver, les ponts thermiques sans orientation reçoivent le soleil d’une surface horizontale, et les fenêtres s’ouvrent à la même température après des jours chauds, la nuit aussi : ',
          'With this other assumption, walls and roof keep their winter solar factor in summer, thermal bridges without an orientation get the sun of a horizontal surface, and windows open at the same temperature after hot days, also at night: '
        ),
    L(`notre ${short} est de `, `our ${short} is `),
    h('b', shown(value)),
    L(` au lieu de ${shown(mine)}.`, ` instead of ${shown(mine)}.`)
  )
}
/** The sentence, for the house as it is on screen. `mine` is our published figure, once it is there, and `part` the part of a
 * building in two parts that it is of. */
export const otherAssumption = (asked: Omit<Asked, 'name'>) => {
  const { inputs, files, fig, part: own } = asked,
    name = fig + (own ?? '') + ' ' + signature(inputs, files)
  return part(Other, { ...asked, key: name, name })
}
