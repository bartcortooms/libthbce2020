import process from 'node:process'
import { beforeEach, expect } from 'vitest'

// The workflow runs the tests in parallel jobs. Two files hold most of the time and Vitest shares out whole
// files, so each job goes through every file and skips the tests of the other jobs: with TEST_PART=2/6 it runs
// every sixth test. Test n belongs to exactly one part, so the parts together run each test once.
const [part, parts] = process.env.TEST_PART.split('/').map(Number)
if (!(Number.isInteger(part) && part >= 1 && part <= parts))
  throw new Error(`TEST_PART is ${process.env.TEST_PART}, and should be a part such as 2/6`)

// Files start at different parts, or the first part would get the only test of every short file.
let next = expect.getState().testPath.split('/').pop().length
beforeEach(context => {
  if (next++ % parts !== part - 1) context.skip()
})
