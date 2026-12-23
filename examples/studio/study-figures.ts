// What a study says of its three figures, read from its file and put into words. Nothing here is calculated by the
// Atelier, and nothing says more than where a figure stands against the ceiling printed beside it.
import { L, n, upper } from './i18n.ts'
import { allowanceFrom, digits } from './figures.ts'
import type { RseeFileResults } from '../../dist/index.js'
import type { Figure, Figures, Judged } from './types.ts'

const judged: readonly Judged[] = ['bbio', 'dh', 'cep', 'cepNr']
const ceilings = { bbio: 'bbioMax', dh: 'dhMax', cep: 'cepMax', cepNr: 'cepNrMax' } as const
const shortNames: Record<Judged, string> = { bbio: 'Bbio', dh: 'DH', cep: 'Cep', cepNr: 'Cep,nr' }

/** Below its ceiling, above it, or equal to it, as printed: two figures that look equal once rounded may not be. */
export type Place = 'under' | 'above' | 'at'
export const placeOf = (value: number, limit: number): Place =>
  value < limit ? 'under' : value > limit ? 'above' : 'at'
/** The figures and ceilings printed in a study, in the shape of those of a calculated year. */
export function printed(file: RseeFileResults): Figures {
  const figures: Figures = { values: {}, limits: {}, over: {} }
  for (const key of judged) {
    const value = file[key],
      limit = file[ceilings[key]]
    if (value === undefined) continue
    figures.values[key] = value
    if (!(limit! > 0)) continue
    figures.limits[key] = limit!
    figures.over[key] = placeOf(value, limit!) === 'above'
  }
  return figures
}
/** Whether a study prints at least one of the three figures. */
export const hasFigures = (file: RseeFileResults | undefined) => judged.some(key => file?.[key] !== undefined)

const listed = (words: string[]) =>
  words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + L(' et ', ' and ') + words.at(-1)
/** One sentence on every figure of the study that has a ceiling, or on what is missing. */
export function headlineOf(file: RseeFileResults) {
  const { values, limits } = printed(file),
    here = judged.filter(key => values[key] !== undefined),
    known = here.filter(key => limits[key] !== undefined)
  if (!here.length) return L('Cette étude ne contient pas de résultats', 'This study holds no results')
  if (!known.length)
    return L(
      `L’étude donne ${listed(here.map(key => shortNames[key]))}, sans plafond`,
      `The study gives ${listed(here.map(key => shortNames[key]))}, without a ceiling`
    )
  const words = (['above', 'at', 'under'] as const).flatMap(place => {
    const found = known.filter(key => placeOf(values[key]!, limits[key]!) === place).map(key => shortNames[key]),
      several = found.length > 1
    if (!found.length) return []
    const verb = {
      above: L(several ? 'dépassent' : 'dépasse', several ? 'exceed' : 'exceeds'),
      at: L(several ? 'atteignent' : 'atteint', several ? 'reach' : 'reaches'),
      under: L(several ? 'sont sous' : 'est sous', several ? 'are under' : 'is under')
    }[place]
    return `${listed(found)} ${verb} ${several ? L('leurs plafonds', 'their ceilings') : L('son plafond', 'its ceiling')}`
  })
  return L('Dans l’étude, ', 'In the study, ') + words.join(L(' ; ', '; '))
}

/** « 4 % sous le plafond » of a figure with a ceiling. */
export function standingOf(key: Judged, value: number, limit: number) {
  const place = placeOf(value, limit),
    share = Math.round((100 * Math.abs(limit - value)) / limit)
  if (place === 'at') return L('au niveau du plafond', 'level with the ceiling')
  const where =
    place === 'under' ? L('sous le plafond', 'under the ceiling') : L('au-dessus du plafond', 'above the ceiling')
  return share ? share + L(' % ', '% ') + where : L('juste ', 'just ') + where
}
/** The title of a figure of the study: its value, and where that stands. */
export function titleOf(fig: Figure, file: RseeFileResults) {
  const { values, limits } = printed(file)
  const say = (key: Judged) =>
    `${shortNames[key]} ${n(values[key], digits[key])}` +
    (limits[key] === undefined
      ? L(', sans plafond dans le fichier', ', no ceiling in the file')
      : L(' : ', ': ') + standingOf(key, values[key]!, limits[key]))
  const own = (fig === 'cep' ? (['cep', 'cepNr'] as const) : [fig]).filter(key => values[key] !== undefined)
  return own.length
    ? own.map(say).join('. ')
    : L(`Pas de ${shortNames[fig]} dans ce fichier`, `No ${shortNames[fig]} in this file`)
}
/** What the figure means, for someone who sees it for the first time. */
export function meaningOf(fig: Figure, file: RseeFileResults) {
  const { values, limits } = printed(file)
  if (fig === 'bbio')
    return L(
      'Ce qu’il faut de chauffage, de froid et de lumière, avant de choisir les machines. Plus il est bas, moins il en faut.',
      'The heating, cooling and light that are needed, before the machines are chosen. The lower it is, the less is needed.'
    )
  if (fig === 'cep')
    return L(
      'L’énergie pour chauffer, rafraîchir, éclairer, ventiler et avoir de l’eau chaude, par m² et par an. Un kWh d’électricité y compte pour 2,3. Le Cep,nr laisse de côté la part renouvelable, comme le bois.',
      'The energy for heating, cooling, light, ventilation and hot water, per m² and year. One kWh of electricity counts as 2.3. Cep,nr leaves out the renewable part, such as wood.'
    )
  const { dh } = values,
    base = L(
      'Le DH additionne, heure après heure, les degrés de trop d’un été avec canicule.',
      'DH adds up, hour after hour, the degrees too many of a summer with a heatwave.'
    )
  if (!(dh! >= 1)) return base
  const example = L(
      ` ${upper(n(dh, 0))} °C·h, c’est par exemple ${n(dh! / 2, 0)} heure${dh! >= 3 ? 's' : ''} à 2 °C au-dessus de la limite de confort.`,
      ` ${n(dh, 0)} °C·h is, for example, ${n(dh! / 2, 0)} hour${dh! >= 3 ? 's' : ''} at 2 °C above the comfort limit.`
    ),
    between = dh! > allowanceFrom && limits.dh !== undefined && placeOf(dh!, limits.dh) !== 'above'
  return (
    base +
    example +
    (between
      ? L(
          ` Au-dessus de ${allowanceFrom}, la méthode considère qu’il fait déjà trop chaud par moments.`,
          ` Above ${allowanceFrom}, the method considers that it is already too hot at times.`
        )
      : '')
  )
}
/** The three needs of a study as points of its Bbio (Annexe II, eq. 126), when they add up to the figure it prints. */
export function pointsOf({ bbio, heatingKWhM2, coolingKWhM2, lightingKWhM2 }: RseeFileResults) {
  if (bbio === undefined || heatingKWhM2 === undefined || coolingKWhM2 === undefined || lightingKWhM2 === undefined)
    return
  const parts = [2 * heatingKWhM2, 2 * coolingKWhM2, 5 * lightingKWhM2],
    sum = parts.reduce((acc, value) => acc + value, 0)
  // Each is printed rounded: a larger gap means that they are not the parts of this figure.
  return Math.abs(sum - bbio) <= Math.max(0.6, 0.02 * bbio) ? parts : undefined
}
