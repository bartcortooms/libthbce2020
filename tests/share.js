import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { URL } from 'node:url'

// Which test files each parallel job of the workflow runs (`--shard=2/7`). A whole file goes to one job, so that its
// set-up is calculated once and a year that its tests share stays shared.
// times.json has the seconds of the slow files on GitHub, from the log of a full run. They only spread the work: a
// number that is old, or missing for a new file, makes a job wait longer and never leaves a test out.
const { split, files: seconds } = JSON.parse(readFileSync(new URL('times.json', import.meta.url), 'utf8'))
export const timeOf = name => seconds[name] ?? 2

/** Files that would keep one job busy for too long. Every job opens them and runs its part of their tests (part.js). */
export const isSplit = path => /[\\/]tests[\\/][^\\/]+$/.test(path) && split.includes(basename(path))

/** The names of the files of each job: the slowest first, each to the job that has the least to do. */
export function shareOut(names, count) {
  const jobs = Array.from({ length: count }, () => ({ time: 0, names: [] }))
  for (const name of [...names].sort((a, b) => timeOf(b) - timeOf(a) || (a < b ? -1 : 1))) {
    const job = jobs.reduce((least, each) => (each.time < least.time ? each : least))
    job.time += timeOf(name)
    job.names.push(name)
  }
  return jobs.map(job => job.names)
}
