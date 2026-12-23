import process from 'node:process'
import { defineConfig } from 'vitest/config'

// TEST_PART=2/6 runs the second sixth of the tests of every file (tests/part.js). Without it, all of them run.
export default defineConfig({ test: { setupFiles: process.env.TEST_PART ? ['./tests/part.js'] : [] } })
