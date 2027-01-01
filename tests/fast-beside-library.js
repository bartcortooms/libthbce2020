// The fast calculation beside the library, for a study that a test of the library has calculated already.
import { expect } from 'vitest'
import { compileDeclaration, siteOf, teachingClimate } from 'libthbce2020'
import { loadFast } from '../fast/index.js'

const fast = loadFast()
/** In these homes a change of one part in a hundred billion in the U of a wall moves the Cep of the library itself by up to 0.003 kWh/m² (AMB-217). */
const CEP = 0.01
/** `cep` in kWh/m² and `dh` in °C·h, as far as the report has them. `declarations`: one study, or those of the groups of one zone. */
export async function expectSameInFast({ cep, dh, groups }, declarations, options, cepWithin = CEP) {
  const all = [declarations].flat(), climate = teachingClimate(siteOf(all[0])), studies = all.map(declaration => compileDeclaration(declaration, climate)), { dhGroups, cepGroups, ...one } = await fast
  const [dhs, whole] = all.length > 1 ? [dhGroups(studies, options), cepGroups(studies, options)] : [one.dh(studies[0]), one.cep(studies[0])], summers = groups?.map(group => group.dh) ?? [dh]
  expect([dhs.reason, whole.reason]).toEqual([undefined, undefined])
  if (cep) expect(Math.abs(whole.cep - cep.value)).toBeLessThan(cepWithin)
  summers.forEach((summer, i) => summer && expect(Math.abs((dhs.groups?.[i] ?? dhs).dh - summer.value)).toBeLessThan(1e-3))
}
