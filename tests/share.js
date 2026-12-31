// Which test files each parallel job of the workflow runs (`--shard=2/7`). A whole file goes to one job, so that its
// set-up is calculated once and a year that its tests share stays shared.
// Seconds on GitHub of the files that take the longest: Vitest gives each job as many files, and then one job works for
// twice as long as another. A number that is old, or a slow file that is missing, makes a job wait and leaves no test out.
const seconds = {
  'atelier': 400,
  'fast-parts': 350,
  'fast-cep': 290,
  'atelier-lessons': 220,
  'rsee-zones-of-groups': 210,
  'atelier-plan': 210,
  'shared-sunlit-space': 200,
  'atelier-parts': 170,
  'atelier-without-homes': 170,
  'rsee-balanced': 170,
  'rsee-heat-network': 140,
  'rules-on-page': 130,
  'fast-dh': 130,
  'atelier-plant': 120,
  'any-shape': 120,
  'rsee-shared-pump': 120,
  'atelier-uses': 110,
  'atelier-offices': 110,
  'energy-profiles': 110,
  'buildings-one-plant': 100,
  'atelier-adds-up': 100
}
export const timeOf = name => seconds[name.replace('.test.js', '')] ?? 10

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
