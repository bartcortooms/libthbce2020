// How long the DH of 60 variants of one house takes: the same weather, other insulation and windows. Usage: node fast/bridge/test/speed-dh.js [electric|air-air|air-water|gas]
import { numbersOfDh, preparedDh, rulesOfDh } from '../index.js'
import { fast, T } from './compare.js'

const kind = process.argv[2] ?? 'electric', house = T.exampleHouse(kind), study = T.compile(house, T.teachingClimate(T.siteOf(house)))
const from = performance.now(), prepared = preparedDh(study), rules = rulesOfDh(prepared), numbers = numbersOfDh(prepared), ready = performance.now()
const { zones, ...rest } = prepared.building
const lists = Array.from({ length: 60 }, (_, k) => numbersOfDh({ ...prepared, building: { ...rest, zones, envelope: { ...rest.envelope, walls: rest.envelope.walls.map(wall => ({ ...wall, uValue: wall.uValue * (0.5 + k / 60) })) } } }))
const listed = performance.now(), results = lists.map(list => fast.calculateDh(study.climate, rules, list).dh), done = performance.now()
const again = lists.map(list => fast.calculateDh(study.climate, rules, list).dh), last = performance.now()
console.log(`${kind}: one list ${(ready - from).toFixed(1)} ms with ${numbers.length} numbers, 60 lists ${(listed - ready).toFixed(0)} ms, 60 years ${(done - listed).toFixed(0)} ms, then ${(last - done).toFixed(0)} ms. ` +
  `DH from ${Math.min(...results).toFixed(1)} to ${Math.max(...results).toFixed(1)} °C·h, ${again.every((dh, k) => dh === results[k]) ? 'twice the same' : 'not twice the same'}`)
