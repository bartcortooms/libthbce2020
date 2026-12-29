// Whether the random houses use each rule of `closest`: how many change when it is left out. Fast calculation only.
import { numbersOf, preparedBbio, supported } from '../index.js'
import { climateOf, fast, T } from './compare.js'
import { randomHouse } from './random-house.js'
const example = T.exampleHouse('electric'), base = T.bioclimaticDeclaration(T.compile(example, T.teachingClimate(T.siteOf(example))))
const ids = Object.keys(supported).filter(id => supported[id] === 'engine'), changed = Object.fromEntries(ids.map(id => [id, 0])), count = Number(process.argv[2] ?? 60)
for (let seed = 0; seed < count; seed++) {
  const { house } = randomHouse(seed, base), climate = await climateOf(house)
  const numbers = numbersOf(preparedBbio(T.compileBioclimatic(house, climate))), all = fast.calculate(climate, ids, numbers).bbio
  for (const id of ids) if (Math.abs(fast.calculate(climate, ids.filter(other => other !== id), numbers).bbio - all) > 1e-6) changed[id]++
}
console.log(count, changed)
