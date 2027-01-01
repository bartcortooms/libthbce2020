// A described house is an estimate: some of its settings are assumed, and the form knows less of a house than its study.
// What can be said of its ceilings follows from the years calculated for it and from how far such figures were seen to be.
import { L } from './i18n.ts'
import { handMargin, nearCeiling, staysLow, verdict } from './figures.ts'
import { compared } from './own.ts'
import type { Figures, Judged } from './types.ts'

/** The comparison gives Cep,nr, and Cep is taken to be as far. */
const gapOf = (key: Judged) => compared[key === 'cep' ? 'cepNr' : key]

/** « de 28 % trop bas à 20 % trop haut », for a sentence that names the figure before. */
export function gapWords(key: 'bbio' | 'dh' | 'cepNr') {
  const { low: least, high: most } = compared[key],
    [low, high] = [least, most].map(share => {
      const size = Math.abs(share)
      return share < 0
        ? L(`${size}\u00a0% trop bas`, `${size}% too low`)
        : L(`${size}\u00a0% trop haut`, `${size}% too high`)
    })
  return L(`de ${low} à ${high}`, `from ${low} to ${high}`)
}

/**
 * What an estimate can say of one ceiling. `near`: the study could be on the other side of it. `open`: what is not
 * decided yet already puts the house on both sides, or its years are not all calculated. `low`: it is under it, but the
 * method counts the figure too low.
 */
export type Stand = 'under' | 'over' | 'near' | 'open' | 'low'
/**
 * `years` are those of the house as it stands, first, and of all it can still be, or nothing while some are missing.
 * `undecided`: an answer can still change them. A house far from its ceiling is then not near it because one that it
 * could become is.
 */
export function standOf(key: Judged, years: readonly Figures[] | undefined, undecided = false): Stand {
  if (!years?.length) return 'open'
  if (years.some(year => staysLow(year, key))) return undecided && !staysLow(years[0]!, key) ? 'open' : 'low'
  const { low, high } = gapOf(key),
    over = years.map(year => Boolean(year.over[key]))
  if (over.includes(true) && over.includes(false)) return 'open'
  // The study is the figure of the form without its gap.
  const furthest = 1 + (over[0] ? high : low) / 100,
    holds = (year: Figures) => year.values[key]! / furthest > year.limits[key]! === over[0]
  if (years.every(holds)) return over[0] ? 'over' : 'under'
  return undecided && holds(years[0]!) ? 'open' : 'near'
}
/**
 * The same of a figure under a slider, at each end of its shutters. It is the library's to say on which side of a ceiling
 * it is, unless the figure is further from it than the two calculations can be apart.
 */
export function standInHand(
  key: Judged,
  ends: readonly Figures[],
  { estimate, open }: { estimate: boolean; open: boolean }
): Stand | undefined {
  if (ends.some(end => nearCeiling(key, end))) return 'near'
  if (!estimate) return
  if (open) return 'open'
  // What is said near the margin of an estimate has to hold on both sides of the figure.
  return standOf(
    key,
    ends.flatMap(end =>
      [-1, 1].map(side => ({ ...end, values: { ...end.values, [key]: end.values[key]! + side * handMargin[key] } }))
    )
  )
}
/** Every ceiling of the house, each with what can be said of it. */
export const standsOf = (
  item: Figures,
  years: (key: Judged) => readonly Figures[] | undefined,
  undecided?: (key: Judged) => boolean
) => verdict(item).judged.map(key => ({ key, stand: standOf(key, years(key), undecided?.(key)) }))
/** The margins alone, one for each figure: the description says how they were found. */
export const marginsOfEstimate = () =>
  (
    [
      ['bbio', 'Bbio'],
      ['dh', 'DH'],
      ['cepNr', 'Cep,nr']
    ] as const
  ).map(([key, name]): [string, string] => [name, gapWords(key)])
/** The same for a reader. `hours`: nobody has said when the tank heats, which every compared house did. */
export function howFar(drawn = false, hours = false) {
  const { buildings, aboveBbio } = compared,
    [fewest, most] = aboveBbio
  const words = L(
    `Pour ${buildings} bâtiments neufs réels décrits par les questions courtes, le Bbio allait ${gapWords('bbio')}, le DH ${gapWords('dh')} et le Cep,nr ${gapWords('cepNr')}. Tous respectent leur plafond de Bbio, et la page en plaçait ${fewest} à ${most} au-dessus.`,
    `For ${buildings} real new buildings described by the short questions, the Bbio went ${gapWords('bbio')}, the DH ${gapWords('dh')} and the Cep,nr ${gapWords('cepNr')}. All of them meet their Bbio ceiling, and the page put ${fewest} to ${most} of them above it.`
  )
  // The comparison came before the plan: it says more of a house, and nobody has seen yet how much closer that comes.
  return (
    words +
    (drawn
      ? L(
          ' Votre plan en dit plus, mais son écart n’est pas mesuré : il garde ces marges.',
          ' Your plan says more, but how close it comes is not measured: it keeps these margins.'
        )
      : '') +
    (hours
      ? L(
          ' Ces marges valent pour une maison dont les heures de chauffe du ballon sont données. Les vôtres ne le sont pas : la page calcule donc aussi la nuit et l’après-midi avant de conclure.',
          ' These margins hold for a house whose tank heating hours are given. Yours are not: so the page also calculates the night and the afternoon before it concludes.'
        )
      : '')
  )
}
