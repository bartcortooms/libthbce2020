import { readdirSync } from 'node:fs'
import { URL } from 'node:url'
import { expect, it } from 'vitest'
import { shareOut } from './share.js'

it('gives every file to one job, also a file that nobody timed', () => {
  const names = [...readdirSync(new URL('.', import.meta.url)).filter(name => name.endsWith('.test.js')), 'new.test.js']
  for (const count of [1, 5, 7]) {
    const jobs = shareOut(names, count)
    expect(jobs).toHaveLength(count)
    expect(jobs.flat().sort()).toEqual([...names].sort())
  }
})
