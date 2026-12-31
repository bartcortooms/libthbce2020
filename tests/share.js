// Which test files each parallel job of the workflow runs (`--shard=2/7`). A whole file goes to one job, so that its
// set-up is calculated once and a year that its tests share stays shared.
// Seconds on GitHub of the files that take the longest: Vitest gives each job as many files, and then one job works for
// twice as long as another. A number that is old, or a slow file that is missing, makes a job wait and leaves no test out.
const seconds = {
  'fast-parts': 340,
  'fast-cep': 310,
  'atelier': 310,
  'atelier-parts': 260,
  'atelier-choices': 200,
  'atelier-lessons': 180,
  'rsee-heat-network': 150,
  'buildings-one-plant': 150,
  'shared-sunlit-space': 140,
  'rsee-balanced': 130,
  'fast-dh': 80,
  'atelier-without-homes': 125,
  'rsee-zones-of-groups': 120,
  'atelier-adds-up': 115,
  'atelier-plan': 130,
  'any-shape': 105,
  'atelier-uses': 95,
  'groups-one-plant': 90,
  'boiler-behind-heat-pump': 85,
  'energy-profiles': 80,
  'rules-on-page': 80,
  'flats': 75,
  'atelier-plant': 75,
  'rsee-shared-pump': 75,
  'automatic-shutters': 75,
  'rsee-group-energy': 70,
  'atelier-offices': 70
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
