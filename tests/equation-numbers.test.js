// The equations of Annexe III that are cited most: number, page, and words that belong to the subject.
// A number that is one too high lands beside words about something else, or beside another page.
// If this fails on a new citation, look at the page: correct the number, or add the word that was missing here.
import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const EQUATIONS = [
  [1014, 673, /shortfall|carry|predecessor|own fresh/i],
  [1015, 673, /cool|carr|catches up/i],
  [1028, 677, /remain|unmet|carr|group/i],
  [1238, 763, /COP|EER|pivot|certif|justif|measured|tables/i],
  [1293, 813, /time|share/i],
  [1332, 820, /exchange|counted negatively|source|idle power and energy/i],
  [1729, 1071, /length|metres|\d m\b|ownership|9\.7\.3/i],
  [1768, 1092, /loss|Table(au)? ?283|Qpr/i],
  [1770, 1092, /los[es]|ambient|W → /i],
  [1813, 1110, /draw|hyster|sensor|setpoint|thermostat|controller|target/i],
  [1814, 1110, /loss|controller|programming|capacity/i],
  [2355, 1338, /fan|recover/i],
  [2366, 1350, /ηstc|PACnom|production/i],
  [2418, 1372, /unit|numerator|heat/i],
  [2469, 1376, /export|surplus|self-consumed|sums/i],
  [2493, 1383, /allowance|13[._]3[._]3/i],
  [2519, 1392, /usages|uses|demand|sums|sharing/i],
  [2529, 1394, /TA[CP]|fraction|rate|sharing|0\/0/i],
  [2546, 1402, /adapt|13\.5|Th-D/i]
]

const files = ['src', 'docs'].flatMap(folder => readdirSync(folder, { recursive: true })
  .filter(name => /\.(ts|md)$/.test(name)).map(name => folder + '/' + name))
/** Every line that cites an equation by number, with the line before and after it. Numbers of other texts (« J Eq… ») do not count. */
const cited = files.flatMap((file) => {
  const lines = readFileSync(file, 'utf8').split('\n')
  return lines.flatMap((line, i) => [...line.matchAll(/(?<!J )\bEqs?\.? ?((?:\d+(?:\s*[,/–]\s*|\s+and\s+)?)+)/g)].map(match => ({
    place: `${file}:${i + 1}`,
    numbers: match[1].match(/\d+/g).map(Number),
    around: lines.slice(Math.max(0, i - 1), i + 2).join(' '),
    page: Number((line.slice(0, match.index).match(/\bp\. (\d+) · $/) ?? line.slice(match.index + match[0].length).match(/^,? ?\(?p\. (\d+)/))?.[1])
  })))
})

it.each(EQUATIONS)('Eq. %i on p. %i is cited for what it says', (number, page, subject) => {
  const here = cited.filter(({ numbers }) => numbers.includes(number))
  expect(here.length).toBeGreaterThan(0)
  expect(here.filter(({ around }) => !subject.test(around)).map(({ place }) => place)).toEqual([])
  expect(here.filter(one => one.numbers.length === 1 && one.page && one.page !== page).map(({ place }) => place)).toEqual([])
})
