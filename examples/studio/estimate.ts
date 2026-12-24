// A described house is an estimate: some of its settings are assumed, and the form knows less of a house than its study.
// What can be said of its ceilings follows from the years calculated for it and from how far such figures were seen to be.
import { L } from './i18n.ts'
import { verdict } from './figures.ts'
import type { Figures, Judged } from './types.ts'

/**
 * How far the form was from the studies of 34 real new buildings, in percent of the study: the most below, then the
 * most above. The form states these, and the headline and the tabs conclude by them. The comparison is in
 * docs/any-shape.md. It gives Cep,nr, and Cep is taken to be as far.
 */
export const gaps = { bbio: [-37, 13], dh: [-10, 175], cepNr: [-13, 67] } as const
const gapOf = (key: Judged): readonly [low: number, high: number] => gaps[key === 'cep' ? 'cepNr' : key]

/** « 37 % trop bas à 13 % trop haut », for a sentence that names the figure before. */
export function gapWords(key: keyof typeof gaps) {
  const [low, high] = gaps[key].map(share => {
    const size = Math.abs(share)
    return share < 0
      ? L(`${size}\u00a0% trop bas`, `${size}% too low`)
      : L(`${size}\u00a0% trop haut`, `${size}% too high`)
  })
  return L(`de ${low} à ${high}`, `from ${low} to ${high}`)
}

/**
 * What an estimate can say of one ceiling. `near`: the study could be on the other side of it. `open`: what is not
 * decided yet already puts the house on both sides, or its years are not all calculated.
 */
export type Stand = 'under' | 'over' | 'near' | 'open'
/** `years` are those of the house as it stands and of all it can still be, or nothing while some are missing. */
export function standOf(key: Judged, years: readonly Figures[] | undefined): Stand {
  if (!years?.length) return 'open'
  const [low, high] = gapOf(key),
    over = years.map(year => Boolean(year.over[key]))
  if (over.includes(true) && over.includes(false)) return 'open'
  // The study is the figure of the form without its gap.
  const furthest = 1 + (over[0] ? high : low) / 100
  return years.every(year => year.values[key]! / furthest > year.limits[key]! === over[0])
    ? over[0]
      ? 'over'
      : 'under'
    : 'near'
}
/** Every ceiling of the house, each with what can be said of it. */
export const standsOf = (item: Figures, years: (key: Judged) => readonly Figures[] | undefined) =>
  verdict(item).judged.map(key => ({ key, stand: standOf(key, years(key)) }))
/** The same for a reader, in one sentence. */
export const howFar = () =>
  L(
    `Pour 34 bâtiments neufs réels décrits ainsi, le Bbio allait ${gapWords('bbio')}, le DH ${gapWords('dh')} et le Cep,nr ${gapWords('cepNr')}.`,
    `For 34 real new buildings described this way, the Bbio went ${gapWords('bbio')}, the DH ${gapWords('dh')} and the Cep,nr ${gapWords('cepNr')}.`
  )
