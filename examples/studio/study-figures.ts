// What a study says of its three figures, read from its file and put into words. Nothing here is calculated by the
// Atelier, and nothing says more than where a figure stands against the ceiling printed beside it.
import { L, n, upper } from './i18n.ts'
import { allowanceFrom, digits } from './figures.ts'
import type { RseeFileResults } from '../../dist/index.js'
import { useNames } from './uses.ts'
import type { Use } from './uses.ts'
import type { Division, Printed } from './parts.ts'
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
const stands = ({ value, limit }: Printed) =>
  value === undefined || limit === undefined ? undefined : placeOf(value, limit)
/**
 * One sentence on every figure of the study that has a ceiling, or on what is missing. `parts` are the DH of a building in
 * parts, of which `file` has the one closest to its ceiling.
 */
export function headlineOf(
  file: RseeFileResults,
  parts: readonly Printed[] = [],
  division: Division = 'zones',
  use?: Use
) {
  const { values, limits } = printed(file),
    one =
      division === 'groups'
        ? L('le DH d’un groupe', 'the DH of one group')
        : L('le DH d’une partie', 'the DH of one part'),
    places = new Set(parts.map(stands)),
    apart = places.size > 1 || places.has(undefined),
    // Homes and offices in one building each have their own.
    whole = use ? L('le DH ', 'the DH ') + useNames(use).own : shortNames.dh,
    nameOf = (key: Judged) => (key === 'dh' ? (apart ? one : whole) : shortNames[key]),
    here = judged.filter(key => values[key] !== undefined),
    known = here.filter(key => limits[key] !== undefined)
  if (!here.length) return L('Cette étude ne contient pas de résultats', 'This study holds no results')
  if (!known.length)
    return L(
      `L’étude donne ${listed(here.map(nameOf))}, sans plafond`,
      `The study gives ${listed(here.map(nameOf))}, without a ceiling`
    )
  const words = (['above', 'at', 'under'] as const).flatMap(place => {
    const found = known.filter(key => placeOf(values[key]!, limits[key]!) === place).map(nameOf),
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
/** Where some figures stand that each have a ceiling. */
function placesOf(parts: readonly Printed[]) {
  const places = parts.map(stands),
    [first] = places,
    one = new Set(parts.map(({ limit }) => limit)).size === 1,
    two = parts.length === 2,
    all = two ? L('tous deux ', 'both ') : L('tous ', 'all '),
    above = places.filter(place => place === 'above').length
  if (places.some(place => place !== first)) {
    if (above === 1) return L('un seul dépasse son plafond', 'only one exceeds its ceiling')
    if (above) return L(`${above} dépassent leur plafond`, `${above} exceed their ceilings`)
    return L('aucun ne dépasse son plafond', `${two ? 'neither' : 'none'} exceeds its ceiling`)
  }
  if (first === 'at') return all + L('au niveau du plafond', 'level with the ceiling')
  if (first === 'under')
    return all + (one ? L('sous le plafond', 'under the ceiling') : L('sous leur plafond', 'under their ceilings'))
  return (
    all +
    (one ? L('au-dessus du plafond', 'above the ceiling') : L('au-dessus de leur plafond', 'above their ceilings'))
  )
}
/** The title of DH for a building in parts. `names` are those of the parts. */
export function titleOfParts(parts: readonly Printed[], names: readonly { of: string }[]) {
  const given = parts.filter(({ value }) => value !== undefined),
    figure = ({ value }: Printed) => n(value!, digits.dh),
    colon = L('\u00a0: ', ': '),
    [only] = given
  if (!only) return titleOf('dh', {})
  if (given.length === 1) {
    const { value, limit } = only,
      one = `DH ${names[parts.indexOf(only)].of} ${figure(only)}`
    return limit === undefined
      ? one + L(', sans plafond dans le fichier', ', no ceiling in the file')
      : one + colon + standingOf('dh', value!, limit)
  }
  const values = given.map(({ value }) => value!),
    ends = [Math.min(...values), Math.max(...values)].map(value => n(value, digits.dh)),
    all =
      'DH ' +
      (given.length > 4 ? L(`de ${ends[0]} à ${ends[1]}`, `from ${ends[0]} to ${ends[1]}`) : listed(given.map(figure))),
    known = given.filter(({ limit }) => limit !== undefined).length
  if (known === given.length) return all + colon + placesOf(given)
  if (!known) return all + L(', sans plafond dans le fichier', ', no ceiling in the file')
  return (
    all +
    (known === 1
      ? L(', un seul plafond dans le fichier', ', only one ceiling in the file')
      : L(`, ${known} plafonds dans le fichier`, `, ${known} ceilings in the file`))
  )
}
/** What the figure means, for someone who sees it for the first time. */
export function meaningOf(fig: Figure, file: RseeFileResults, offices = false) {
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
    // The first threshold is said of homes only.
    between = !offices && dh! > allowanceFrom && limits.dh !== undefined && placeOf(dh!, limits.dh) !== 'above'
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
