// The energy of offices in the words of the pictures and accounts, which were made for the report of a home. The library
// gives offices a report of their own: it has other uses, one more heat carrier and a summer allowance without a rebate.
import { L } from './i18n.ts'
import { curve } from './curves.ts'
import type { Machines, Amounts } from './building-energy.ts'
import type { HourlyResults, OfficeCepValue, OfficeEnergyDetail, OfficeEnergyRow, Report } from '../../dist/index.js'
import type { EnergyCurves, Run, Series, Use } from './types.ts'

type OfficeUses = OfficeEnergyDetail['uses']
/** The names that the report of a home has for the same uses. */
const postsOf = (uses: OfficeUses, times = 1) => ({
  heating: times * uses.heating,
  ecs: times * uses.hotWater,
  cooling: times * uses.cooling,
  lighting: times * uses.lighting,
  ventilationAuxiliary: times * uses.ventilation,
  distributionAuxiliary: times * uses.pumps,
  // Offices without a lift show no line for it.
  ...(uses.lifts > 0 && { occupantMobility: times * uses.lifts })
})

/** What makes the heat of offices. The hot water comes from electric tanks of its own, or from the machine of the rooms. */
export interface OfficeMachines extends Machines {
  /** How many machines warm the rooms, where they can be counted, and how many tanks there are. */
  offices: { heaters?: number; tanks: number }
}
function machinesOf({ officeEquipment: { heating, hotWater } }: OfficeEnergyDetail): OfficeMachines {
  const { kind } = heating!,
    several = 'machine' in heating! && 'identicalMachines' in heating.machine ? heating.machine.identicalMachines : 0
  return {
    common: true,
    heating: [/^AIR_TO_/.test(kind) ? 'HEAT_PUMP' : kind],
    water: [hotWater?.kind === 'TANK_OF_THE_MACHINE' ? 'HEAT_PUMP' : 'ELECTRIC_TANKS'],
    heaters: false,
    stored: true,
    offices: {
      ...(several ? { heaters: several } : {}),
      // Without hot water in the project the method assumes one tank in offices of this size.
      tanks: hotWater?.kind === 'ELECTRIC_TANKS' ? hotWater.count : 1
    }
  }
}
/** The name of the machines of offices in the picture. */
export function makerOfOffices({ heating: [heating], offices: { heaters = 1, tanks } }: OfficeMachines) {
  const many = tanks > 1,
    [water, inEnglish] = many ? ['ballons', 'tanks'] : ['ballon', 'tank']
  if (heating === 'HEAT_NETWORK') return L(`Échangeur et ${water}`, `Heat exchanger and ${inEnglish}`)
  if (heating === 'HEAT_PUMP')
    return heaters > 1
      ? L(`Pompes à chaleur et ${water}`, `Heat pumps and ${inEnglish}`)
      : L(`Pompe à chaleur et ${water}`, `Heat pump and ${inEnglish}`)
  return L(`Radiateurs et ${water}`, `Heaters and ${inEnglish}`)
}

const electricity = 2.3
function primaryOf(value: OfficeCepValue, energy: OfficeEnergyDetail) {
  const { usefulAreaM2: area, finalKWhPerM2, coolingLumpSum, networkHeatKWhPerM2, indicator } = value,
    { networkHeatKWh, officeEquipment } = energy,
    heating = officeEquipment.heating!,
    // Annexe II, Eqs. 127 and 128: the renewable part of a network counts in Cep alone.
    factor = heating.kind !== 'HEAT_NETWORK' || indicator === 'CEP' ? 1 : 1 - heating.substation.renewableShare
  return {
    referenceSurface: { value: area },
    byCarrier: {
      electricity: { factor: electricity, byPost: postsOf(finalKWhPerM2, electricity) },
      ...(networkHeatKWhPerM2 === undefined
        ? {}
        : { networkHeat: { factor, byPost: { heating: factor * networkHeatKWhPerM2 } } })
    },
    physicalFinal: {
      byCarrier: {
        electricity: { importedByPost: postsOf(energy.uses, 1 / area) },
        ...(networkHeatKWh === undefined ? {} : { networkHeat: { importedByPost: { heating: networkHeatKWh / area } } })
      }
    },
    coolingForfait: {
      lowerThreshold: coolingLumpSum.from,
      finalKwhPerM2: coolingLumpSum.finalKWhPerM2,
      // The DH that decides on it follows the text, whatever the rules of the DH on the page.
      degreeHours: coolingLumpSum.degreeHours
    }
  }
}
/** The figures of offices with what they are made of. Nothing where the library gives no Cep. */
export function amountsOfOffices({ office }: Pick<Report, 'office'>): Amounts | undefined {
  const { cep, cepNr, finalEnergy } = office ?? {}
  if (cep?.status !== 'computed' || cepNr?.status !== 'computed' || finalEnergy?.status !== 'computed')
    return cep && ({ cep, cepNr, finalEnergy } as unknown as Amounts)
  const { detail } = finalEnergy,
    { photovoltaic: panels } = detail
  return {
    cep: { ...cep, detail: primaryOf(cep.detail, detail) },
    cepNr: { ...cepNr, detail: primaryOf(cepNr.detail, detail) },
    finalEnergy: {
      ...finalEnergy,
      detail: {
        annual: {
          heatingNeed: {},
          ...(panels && {
            photovoltaic: {
              production: panels.producedKWh * 1000,
              exported: panels.exportedKWh * 1000,
              selfConsumedByRegulatoryPosts: 1000 * Object.values(panels.covered).reduce((sum, kWh) => sum + kWh, 0),
              selfConsumedByHouseholdAppliances: panels.coveredAppliancesKWh * 1000
            }
          })
        },
        machines: machinesOf(detail)
      }
    }
  } as unknown as Amounts
}

const read: Record<Use, (uses: OfficeUses) => number> = {
  heating: uses => uses.heating,
  water: uses => uses.hotWater,
  cooling: uses => uses.cooling,
  light: uses => uses.lighting,
  fans: uses => uses.ventilation + uses.pumps + uses.lifts
}
/** What the pictures of Cep read from the hours of offices. */
export function energyOfOffices({ office: rows }: Pick<HourlyResults, 'office'>): EnergyCurves | undefined {
  if (!rows?.length) return
  // Each curve has its own memory, which the worker hands over to the page.
  const e = (value: (row: OfficeEnergyRow) => number) => curve(rows, value),
    curves: Record<string, Series> = {
      out: e(row => row.outdoorC),
      inside: e(row => row.operativeC),
      carried: e(() => 0),
      owed: e(() => 0),
      useful: e(row => row.heatingAskedWh),
      given: e(row => row.heatingGivenWh),
      drawn: e(row => row.hotWaterWh),
      waterGiven: e(row => row.hotWaterGivenWh),
      bought: e(
        ({ uses, coveredShare, networkHeatWh }) =>
          (1 - coveredShare) * Object.values(uses).reduce((sum, Wh) => sum + Wh, 0) + networkHeatWh
      )
    }
  for (const [use, of] of Object.entries(read)) {
    curves['grid.' + use] = e(row => (1 - row.coveredShare) * of(row.uses))
    curves['sun.' + use] = e(row => row.coveredShare * of(row.uses))
  }
  curves['network.heating'] = e(row => row.networkHeatWh)
  // A carrier or a use that these offices never have leaves no empty curve behind.
  for (const [name, values] of Object.entries(curves))
    if (name.includes('.') && !values.some(value => value > 1e-6)) delete curves[name]
  if (rows.some(row => row.producedWh > 0)) {
    curves.produced = e(row => row.producedWh)
    curves.exported = e(
      ({ producedWh, coveredShare, uses, appliancesWh }) =>
        producedWh - coveredShare * Object.values(uses).reduce((sum, Wh) => sum + Wh, appliancesWh)
    )
  }
  return curves as unknown as EnergyCurves
}

/** The DH behind the summer allowance of offices, which can be another than the one on the page. */
export const degreesBehind = (run: Pick<Run, 'report'>) =>
  (run.report.cep as unknown as { detail?: { coolingForfait?: { degreeHours?: number } } } | undefined)?.detail
    ?.coolingForfait?.degreeHours
