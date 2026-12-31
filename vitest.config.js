import { basename } from 'node:path'
import process from 'node:process'
import { defineConfig } from 'vitest/config'
import { BaseSequencer } from 'vitest/node'
import { shareOut, timeOf } from './tests/share.js'

const nameOf = ({ moduleId }) => basename(moduleId)

class ByTime extends BaseSequencer {
  async shard(specs) {
    const { index, count } = this.ctx.config.shard
    const mine = new Set(shareOut(specs.map(nameOf), count)[index - 1])
    return specs.filter(spec => mine.has(nameOf(spec)))
  }
  // A slow file that starts last would keep the job waiting for it alone.
  async sort(specs) {
    return [...specs].sort((a, b) => timeOf(nameOf(b)) - timeOf(nameOf(a)))
  }
}

// In the workflow --shard=2/7 gives a job its share of the files of tests/ (tests/share.js), and TEST_PART=2/7 its share
// of the browser checks in layout/, which are nearly all in one file (tests/part.js). Without them, all tests run.
export default defineConfig({
  test: { setupFiles: process.env.TEST_PART ? ['./tests/part.js'] : [], sequence: { sequencer: ByTime } }
})
