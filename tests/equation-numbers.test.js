// The equations and tables of Annexe III that are cited most: number, page, and words that belong to the subject.
// A number that is one too high lands beside words about something else, or beside another page.
// If this fails on a new citation, look at the page: correct the number, or add the word that was missing here.
import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const EQUATIONS = [
  [361, 318, /glaz|bay|φl|loss|Hges|conductance|flux/i],
  [795, 517, /back|floor|Ri/i],
  [800, 521, /setpoint|target|relaunch|§8\.1\.3|temperatures|θiifr|cooling emitter|uneven/i],
  [807, 523, /cross|need|target|line|§8\.1\.3|requirement|power/i],
  [810, 524, /share|water|useful|request|heat|demand|emission|émetteur|Q_sys|§8\.1/i],
  [834, 548, /humid|moist|water|air|coil|stream|first hour/i],
  [841, 555, /Aut_|season|authoris|cool|uniform|connection|§8\.4/i],
  [900, 597, /design|hydraulic/i],
  [983, 665, /constant water|maximum|highest|limit|design|generat|hydraulic/i],
  [1014, 673, /shortfall|carry|predecessor|own fresh/i],
  [1015, 673, /cool|carr|catches up/i],
  [1028, 677, /remain|unmet|carr|group/i],
  [1238, 763, /COP|EER|pivot|certif|justif|measured|tables/i],
  [1293, 813, /time|share/i],
  [1332, 820, /exchange|counted negatively|source|idle power and energy/i],
  [1729, 1071, /length|metres|\d m\b|ownership|9\.7\.3/i],
  [1768, 1092, /loss|Table(au)? ?282|Qpr/i],
  [1770, 1092, /los[es]|ambient|W → /i],
  [1813, 1110, /draw|hyster|sensor|setpoint|thermostat|controller|target/i],
  [1814, 1110, /loss|controller|programming|capacity|backup|de base seulement/i],
  [2355, 1338, /fan|recover/i],
  [2366, 1350, /ηstc|PACnom|production/i],
  [2418, 1372, /unit|numerator|heat/i],
  [2469, 1376, /export|surplus|self-consumed|sums/i],
  [2493, 1383, /allowance|13[._]3[._]3/i],
  [2519, 1392, /usages|uses|demand|sums|sharing/i],
  [2529, 1394, /TA[CP]|fraction|rate|sharing|0\/0/i],
  [2546, 1402, /adapt|13\.5|Th-D/i]
]

const TABLES = [
  [87, 518, 518, /shut-?off|temporal|default|δθvt|emitter|§8\.1\.3|control/i],
  [95, 570, 572, /law|outdoor|departure|minimum|temperature|hydraulic|circuit|distribution|water|heating|choices/i],
  [216, 809, 809, /typology|emitter|compressor|Dfou0|minutes/i],
  [281, 1087, 1090, /water|zone|volume|theta|maximum|backup|element|tank/i],
  [282, 1091, 1091, /loss|UA|Qpr|default/i],
  [327, 1347, 1348, /Pc|module|NOCT|τα|Fm|ΔTc|μ|vent|constants|operands|power|min 1|U2/i]
]

const files = ['src', 'docs'].flatMap(folder => readdirSync(folder, { recursive: true })
  .filter(name => /\.(ts|md)$/.test(name)).map(name => folder + '/' + name))
/** Every line that cites an equation or a table by number, with the line before and after it. Numbers of other texts (« J Eq… ») do not count. */
const citations = pattern => files.flatMap((file) => {
  const lines = readFileSync(file, 'utf8').split('\n')
  return lines.flatMap((line, i) => [...line.matchAll(pattern)].map(match => ({
    place: `${file}:${i + 1}`,
    numbers: match[1].match(/\d+/g).map(Number),
    around: lines.slice(Math.max(0, i - 1), i + 2).join(' '),
    page: Number((line.slice(0, match.index).match(/\bp\. (\d+) · $/) ?? line.slice(match.index + match[0].length).match(/^,? ?\(?p\. (\d+)/))?.[1])
  })))
})

const LIST = '((?:\\d+(?:\\s*[,/–]\\s*|\\s+and\\s+)?)+)'
const equations = citations(new RegExp('(?<!J )\\bEqs?\\.? ?' + LIST, 'g'))
const tables = citations(new RegExp('\\bTable(?:s|au|aux)? ?' + LIST, 'g'))

function expectSubject(cited, number, first, last, subject) {
  const here = cited.filter(({ numbers }) => numbers.includes(number))
  expect(here.length).toBeGreaterThan(0)
  expect(here.filter(({ around }) => !subject.test(around)).map(({ place }) => place)).toEqual([])
  expect(here.filter(one => one.numbers.length === 1 && one.page && (one.page < first || one.page > last)).map(({ place }) => place)).toEqual([])
}

it.each(EQUATIONS)('Eq. %i on p. %i is cited for what it says', (number, page, subject) => expectSubject(equations, number, page, page, subject))
it.each(TABLES)('Table %i on pp. %i to %i is cited for what it holds', (number, first, last, subject) => expectSubject(tables, number, first, last, subject))
