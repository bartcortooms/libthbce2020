// Why insulation outside can make a house lose more, in sentences from its own junctions: where it loses more, and what the
// least certain value does to the result. They stand with the setting and under the table of changes.
import { fixed, L, lower, n } from './i18n.ts'
import { bridgesOf, withPsi } from './junctions.ts'
import { junctionName } from './junction-names.ts'
import { leastInsulation, usualOutside } from './own-junctions.ts'
import { isDescribed } from './house-kind.ts'
import { bothEnds } from './ends.ts'
import { signature } from './options.ts'
import { readPsi } from './psi.ts'
import { canBeQuick, quickOf } from './quick.ts'
import { quickFor } from './results.ts'
import { isLight, toSide } from './wall-side.ts'
import type { Probe } from './results.ts'
import type { Inputs, WeatherFiles } from './types.ts'

const applies = (inputs: Inputs) => isDescribed(inputs) && !isLight(inputs)
/** The house with its insulation on either side. `tried` is the one on screen, whose inertia may be another than usual. */
function sidesOf(home: Inputs, tried: Inputs = home) {
  const at = (side: Inputs['wallSide']) =>
    [tried, home].find(({ wallSide }) => wallSide === side) ?? { ...home, ...toSide(home, side) }
  return { inside: at('inside'), outside: at('outside') }
}
/** The edge of the slab is a middle of what the source gives, unless the visitor gave it or nothing insulates the slab. */
const isAssumed = ({ psi, slab }: Inputs) => readPsi(psi).wallFloor === undefined && slab >= leastInsulation
const ends = (outside: Inputs) =>
  usualOutside.slab.range.map(psi => ({ ...outside, ...withPsi(outside, 'wallFloor', psi) }))

/** The years behind the last sentence, for the fast calculation alone: the library would take seconds for a remark. */
export function sideProbes(home: Inputs, files: WeatherFiles, tried?: Inputs): Probe[] {
  if (!applies(home)) return []
  const { inside, outside } = sidesOf(home, tried)
  if (!isAssumed(outside) || bothEnds(home).length > 1) return []
  return [inside, ...ends(outside)]
    .filter(inputs => canBeQuick(signature(inputs, files)) && !quickOf(signature(inputs, files), 'bbio'))
    .map(inputs => ({ inputs, files, fig: 'bbio', quick: true }))
}
/** Where a house insulated outside loses more along its junctions, and where most of that is. */
function lossWords({ inside, outside }: ReturnType<typeof sidesOf>) {
  const [a, b] = [inside, outside].map(bridgesOf),
    [was, is] = [a, b].map(({ total }) => n(total, 0))
  if (was === is || b.total < a.total) return []
  const lost = (rows: typeof a.rows, kind: string) =>
      rows.filter(row => row.kind === kind).reduce((sum, row) => sum + row.lengthM * row.psiValue * row.b, 0),
    [most] = b.rows
      .map(({ kind }) => ({ kind, from: lost(a.rows, kind), to: lost(b.rows, kind) }))
      .toSorted((x, y) => y.to - y.from - (x.to - x.from)),
    place = lower(junctionName(most.kind)),
    upstairs = b.rows.some(({ kind, lengthM }) => kind === 'intermediateFloor' && lengthM > 0)
  return [
    L(
      `Avec l’isolant côté extérieur, les jonctions perdent ${is} W/K, et ${was} côté intérieur.`,
      `With the insulation on the outside the junctions lose ${is} W/K, and ${was} on the inside.`
    ),
    L(
      `Le plus grand écart : ${place}, ${fixed(most.to, 1)} au lieu de ${fixed(most.from, 1)}.`,
      `The largest difference: ${place}, ${fixed(most.to, 1)} in place of ${fixed(most.from, 1)}.`
    ),
    ...(upstairs
      ? []
      : [
          L(
            'La maison n’a pas de plancher d’étage, dont cet isolant couvrirait le bord.',
            'The house has no upper floor, whose edge this insulation would cover.'
          )
        ])
  ]
}
/** What the assumed value at the edge of the slab can make of the Bbio. */
function slabWords({ inside, outside }: ReturnType<typeof sidesOf>, files: WeatherFiles) {
  if (!isAssumed(outside)) return []
  const { psi, range } = usualOutside.slab,
    [least, most] = range.map(value => fixed(value, 2)),
    assumed = L(
      `Au bord du sol, ψ = ${fixed(psi, 2)} est supposé : de ${least} à ${most} selon l’isolation du bas des murs.`,
      `At the edge of the ground floor ψ = ${fixed(psi, 2)} is assumed: ${least} to ${most} by how the foot of the walls is insulated.`
    ),
    one = bothEnds(inside).length === 1,
    [own, low, high] = [inside, ...ends(outside)].map(inputs => quickFor(inputs, files, 'bbio')?.values.bbio)
  if (!one || own === undefined || low === undefined || high === undefined) return [assumed]
  const [x, y, z] = [low, high, own].map(value => fixed(value, 1)),
    way =
      low > own + 0.1
        ? L('plus haut, quel que soit ce détail', 'higher, whatever this detail is')
        : high < own - 0.1
          ? L('plus bas, quel que soit ce détail', 'lower, whatever this detail is')
          : L('ce détail peut donc changer le résultat', 'so this detail can turn the result')
  return [
    assumed,
    L(
      `Le Bbio irait alors de ${x} à ${y}, contre ${z} côté intérieur : ${way}.`,
      `The Bbio would then go from ${x} to ${y}, against ${z} on the inside: ${way}.`
    )
  ]
}
/** Every sentence holds for this house, whichever side it has now. */
export function sideReason(home: Inputs, files: WeatherFiles, tried?: Inputs): string[] {
  if (!applies(home)) return []
  const sides = sidesOf(home, tried)
  return [...lossWords(sides), ...slabWords(sides, files)]
}
