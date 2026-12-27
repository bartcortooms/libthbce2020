// What the three figures of a year are made of, from its report alone: enough to say where two houses differ. The pictures
// and the accounts say more, but they need every hour of the year, and that takes longer to calculate.
import { cepAccount } from './accounts.ts'
import { computed } from './figures.ts'
import type { AnnualReport, EnergyRun, MakeUp } from './types.ts'

function energyOf(report: AnnualReport): Pick<MakeUp, 'energy' | 'bought'> {
  // The Cep of a building in two parts comes without its parts.
  if (!computed(report.cep) || !report.cep.detail.byCarrier) return {}
  // For the whole year the account reads nothing but the report.
  const { rows } = cepAccount({ report, curves: {} } as unknown as EnergyRun),
    energy: NonNullable<MakeUp['energy']> = {},
    bought: NonNullable<MakeUp['bought']> = {}
  for (const { use, carrier, kwh = 0, points } of rows) {
    energy[use] = (energy[use] ?? 0) + points
    if (carrier) bought[carrier] = (bought[carrier] ?? 0) + kwh
  }
  return { energy, bought }
}
export function makeUpOf(report: AnnualReport): MakeUp {
  const { bbio, dh } = report
  return {
    need: computed(bbio) ? { ...bbio.detail.weightedComponents } : undefined,
    hot: computed(dh) ? dh.detail.hoursAtOrAboveComfort : undefined,
    ...energyOf(report)
  }
}
