/**
 * Plants on every second wall and roof of a full declaration that takes sunlight, also behind the glass of a sunspace, each with a source for its factors. Returns how many.
 * They have leaves from and until an hour with sun, and not the nights of 1 April and 1 October, so that a count of the hours that is one off shows.
 */
export function withPlants({ building: { envelope }, assumptions }) {
  const plants = { factorSource: 'VEGETATED', sfC: 0.03, sfE: 0.035, vegetatedSfC: 0.012, vegetatedSfE: 0.01, vegetationStart: 2172, vegetationEnd: 6540 }
  const sunlit = ['walls', 'roofs'].flatMap(kind => envelope[kind].flatMap((surface, i) => ['opaqueSolar', 'declaredEffectiveBoundary']
    .filter(at => surface[at] && surface[at].exposure !== 'NOT_EXPOSED').map(at => ({ surface, at, path: `building.envelope.${kind}[${i}].${at}` }))))
  const planted = sunlit.filter((_, i) => i % 2 === 0)
  for (const { surface, at, path } of planted) {
    const { colorClass: _, ...rest } = surface[at]
    surface[at] = { ...rest, ...plants }
    for (let i = assumptions.length; i--;) if (assumptions[i].inputPath.startsWith(path + '.') && !assumptions[i].inputPath.endsWith('.bSolar')) assumptions.splice(i, 1)
    for (const factor of ['sfC', 'sfE', 'vegetatedSfC', 'vegetatedSfE']) assumptions.push({ inputPath: path + '.' + factor, componentId: surface.id, basis: 'SOURCE_DECLARATION', source: 'test', description: factor })
  }
  return planted.length
}
