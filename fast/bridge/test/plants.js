/**
 * Plants on every wall and roof of a full declaration that takes sunlight, also behind the glass of a sunspace. Returns how many.
 * They have leaves from and until an hour with sun, and not the nights of 1 April and 1 October, so that a count of the hours that is one off shows.
 */
export function withPlants({ envelope: { walls, roofs } }) {
  const plants = { factorSource: 'VEGETATED', sfC: 0.03, sfE: 0.035, vegetatedSfC: 0.012, vegetatedSfE: 0.01, vegetationStart: 2172, vegetationEnd: 6540 }
  let count = 0
  for (const surface of [...walls, ...roofs]) for (const at of ['opaqueSolar', 'declaredEffectiveBoundary']) {
    if (!surface[at] || surface[at].exposure === 'NOT_EXPOSED') continue
    const { colorClass: _, ...rest } = surface[at]
    surface[at] = { ...rest, ...plants }
    count++
  }
  return count
}
