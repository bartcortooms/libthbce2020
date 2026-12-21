import { prepare } from '../dist/index.js'
import { simulateDayPair } from '../examples/house.js'

const rows = simulateDayPair({ inertia: 1, setpointC: 20 })
const model = prepare(rows[0].model)
const count = 100000

// Replay the same 48 input/state pairs. No weather preparation, thermostat or I/O in timings.
function sample(solve) {
  let checksum = 0
  const start = performance.now()
  for (let i = 0; i < count; i++) {
    const row = rows[i % rows.length]
    checksum += solve(row, row.inputs).end.massC
  }
  return { elapsed: performance.now() - start, checksum }
}

console.log(process.version, count, 'single-hour calls per sample')
const baseline = sample(model.step)
for (const name of ['step', 'explain']) {
  sample(model[name])
  const times = Array.from({ length: 7 }, () => {
    const { elapsed, checksum } = sample(model[name])
    if (checksum !== baseline.checksum) throw new Error('inconsistent endpoint')
    return elapsed
  }).sort((a,b) => a - b)
  console.log(name, times[3].toFixed(2), 'ms median of 7')
}
