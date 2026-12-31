import process from 'node:process'
import { beforeEach, expect } from 'vitest'
import { isSplit } from './share.js'

// With TEST_PART=2/7 a file runs every seventh of its tests and skips the others. Test n belongs to exactly one part, so
// the parts together run each test once. In tests/ this is only for the few files that are too long for one job: the
// others are shared out whole (share.js). In layout/, where nearly all tests are in one file, it is for every file.
const [part, parts] = process.env.TEST_PART.split('/').map(Number)
if (!(Number.isInteger(part) && part >= 1 && part <= parts))
  throw new Error(`TEST_PART is ${process.env.TEST_PART}, and should be a part such as 2/6`)

const path = expect.getState().testPath
if (isSplit(path) || /[\\/]layout[\\/]/.test(path)) {
  // Files start at different parts, or the first part would get the only test of every short file.
  let next = path.split('/').pop().length
  beforeEach(context => {
    if (next++ % parts !== part - 1) context.skip()
  })
}
