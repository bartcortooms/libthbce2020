// The energy of offices in the words of the pictures and accounts, which were made for the report of a home. The library
// gives offices a report of their own: it has other uses, one more heat carrier and a summer allowance without a rebate.
import { L, n } from './i18n.ts'
import { curve } from './curves.ts'
import { amountsOf, curvesTogether } from './building-energy.ts'
import type { Machines, Amounts } from './building-energy.ts'
import type {
  GroupsReport,
  HourlyResults,
  OfficeCepValue,
  OfficeEnergyDetail,
  OfficeEnergyRow,
  Report
} from '../../dist/index.js'
import type { EnergyCurves, Series, Use } from './types.ts'

type BeyondLimits = NonNullable<OfficeEnergyDetail['suppliedAirBeyondLimits']>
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

/** What makes the heat of offices. The hot water comes from electric heaters of its own, with or without tanks, or from the machine of the rooms. */
export interface OfficeMachines extends Machines {
  /** How many machines warm the rooms, where they can be counted, how many tanks there are, and whether an electric heater helps a heat pump. */
  offices: { heaters?: number; tanks: number; backup?: boolean; beyond?: BeyondLimits }
}
/** What makes the hot water, and the tanks for it. Without hot water in the project the text assumes one tank in offices of this size, and the rules close to official none. */
function waterOf({ officeEquipment: { hotWater }, uses }: OfficeEnergyDetail) {
  const assumed = uses.hotWater > 0 ? 1 : 0
  switch (hotWater?.kind) {
    case 'TANK_OF_THE_MACHINE':
      return { from: 'HEAT_PUMP', tanks: assumed }
    case 'FROM_THE_BOILER':
      return { from: 'BOILER', tanks: 0 }
    case 'TANK_OF_THE_BOILER':
      return { from: 'BOILER', tanks: hotWater.count }
    case 'ELECTRIC_WITHOUT_TANK':
      return { from: 'ELECTRIC_WITHOUT_TANK', tanks: 0 }
    case 'ELECTRIC_TANKS':
      return { from: 'ELECTRIC_TANKS', tanks: hotWater.count }
    default:
      return { from: 'ELECTRIC_TANKS', tanks: assumed }
  }
}
function machinesOf(detail: OfficeEnergyDetail): OfficeMachines {
  const heating = detail.officeEquipment.heating!,
    kind = heating.kind === 'BOILER' && heating.boiler.kind === 'WOOD_BOILER' ? 'WOOD_BOILER' : heating.kind,
    several = 'machine' in heating && 'identicalMachines' in heating.machine ? heating.machine.identicalMachines : 0,
    { from, tanks } = waterOf(detail),
    beyond = detail.suppliedAirBeyondLimits
  return {
    common: true,
    heating: [/AIR_TO_/.test(kind) ? 'HEAT_PUMP' : kind],
    water: [from],
    heaters: false,
    stored: !['FROM_THE_BOILER', 'ELECTRIC_WITHOUT_TANK'].includes(detail.officeEquipment.hotWater?.kind ?? ''),
    offices: {
      ...(several ? { heaters: several } : {}),
      tanks,
      ...('backup' in heating && heating.backup && { backup: true }),
      ...(beyond && { beyond })
    }
  }
}
/** The machines of all groups. Common tanks, and the tank that the method assumes for a building, count once. */
function machinesOfGroups(details: readonly OfficeEnergyDetail[]): OfficeMachines {
  const all = details.map(machinesOf),
    names = (of: (own: OfficeMachines) => readonly string[]) => [...new Set(all.flatMap(of))],
    pumps = all.reduce(
      (sum, { heating, offices }) => sum + (heating[0] === 'HEAT_PUMP' ? (offices.heaters ?? 1) : 0),
      0
    ),
    sorts = details.map(({ officeEquipment: { hotWater } }, i) =>
      hotWater?.kind === 'NONE_IN_THE_PROJECT'
        ? 'assumed'
        : ((hotWater?.kind === 'ELECTRIC_TANKS' ? hotWater.sharedAs : undefined) ?? i)
    ),
    beyond = all.flatMap(({ offices }) => offices.beyond ?? [])[0]
  return {
    ...all[0],
    heating: names(({ heating }) => heating),
    water: names(({ water }) => water),
    offices: {
      heaters: Math.max(1, pumps),
      tanks: all.reduce((sum, { offices }, i) => sum + (sorts.indexOf(sorts[i]) === i ? offices.tanks : 0), 0),
      ...(all.some(({ offices }) => offices.backup) && { backup: true }),
      ...(beyond && { beyond })
    }
  }
}
/** What the page says when a unit had to blow air that its coil cannot give. The method has an error message for it. */
export function beyondWords(machines: Machines | undefined) {
  const { warm, cold } = (machines as Partial<OfficeMachines> | undefined)?.offices?.beyond ?? {},
    degrees = (value: number) => n(value, 0) + '\u00a0°C'
  return [
    warm &&
      L(
        `Pour chauffer ces locaux, la centrale d’air a dû souffler à plus de ${degrees(warm.limitC)} pendant ${n(warm.hours, 0)} heures, dont ${n(warm.longestInARow, 0)} de suite.`,
        `To heat these rooms the air handling unit had to blow air above ${degrees(warm.limitC)} for ${n(warm.hours, 0)} hours, ${n(warm.longestInARow, 0)} of them in a row.`
      ),
    cold &&
      L(
        `Pour refroidir ces locaux, la centrale d’air a dû souffler un air plus froid que sa batterie (${degrees(cold.limitC)}) pendant ${n(cold.hours, 0)} heures, dont ${n(cold.longestInARow, 0)} de suite.`,
        `To cool these rooms the air handling unit had to blow air colder than its coil (${degrees(cold.limitC)}) for ${n(cold.hours, 0)} hours, ${n(cold.longestInARow, 0)} of them in a row.`
      ),
    (warm ?? cold) &&
      L(
        'Au-delà de six heures de suite, la méthode demande de revoir la centrale (annexe III, éq. 597 et 605). Le calcul continue, mais ce Cep suppose un air qu’elle ne peut pas donner.',
        'After more than six hours in a row the method asks for another size of unit (Annexe III, Eqs. 597 and 605). The calculation goes on, but this Cep assumes air that the unit cannot give.'
      )
  ]
    .filter(Boolean)
    .join(' ')
}
/** The name of the machines of offices in the picture. */
export function makerOfOffices({
  heating: [heating, other],
  water: waterFrom,
  offices: { heaters = 1, tanks, backup }
}: OfficeMachines) {
  const ownHeater = waterFrom.includes('ELECTRIC_WITHOUT_TANK') ? [' et chauffe-eau', ' and water heater'] : ['', ''],
    [water, inEnglish] = tanks > 1 ? [' et ballons', ' and tanks'] : tanks ? [' et ballon', ' and tank'] : ownHeater
  // Groups can have different machines.
  if (other) return L(`Chauffage${water}`, `Heating${inEnglish}`)
  if (heating === 'BOILER') return L(`Chaudière gaz${water}`, `Gas boiler${inEnglish}`)
  if (heating === 'WOOD_BOILER') return L(`Chaudière bois${water}`, `Wood boiler${inEnglish}`)
  if (heating === 'HEAT_NETWORK') return L(`Échangeur${water}`, `Heat exchanger${inEnglish}`)
  // The picture counts the heat of the electric heater with that of the heat pump, and with that of the hot water.
  if (heating === 'HEAT_PUMP' && backup)
    return water
      ? L(`Pompe, appoint${water}`, `Heat pump, backup${inEnglish}`)
      : L('Pompe à chaleur et appoint', 'Heat pump and backup')
  if (heating === 'HEAT_PUMP')
    return heaters > 1
      ? L(`Pompes à chaleur${water}`, `Heat pumps${inEnglish}`)
      : L(`Pompe à chaleur${water}`, `Heat pump${inEnglish}`)
  return L(`Radiateurs${water}`, `Heaters${inEnglish}`)
}

const electricity = 2.3
function primaryOf(value: OfficeCepValue, energy: OfficeEnergyDetail) {
  const { usefulAreaM2: area, finalKWhPerM2, coolingLumpSum, networkHeatKWhPerM2, indicator } = value,
    { networkHeatKWh, officeEquipment, fuel } = energy,
    heating = officeEquipment.heating!,
    // Annexe II, Eqs. 127 and 128: the renewable part of a network counts in Cep alone.
    factor = heating.kind !== 'HEAT_NETWORK' || indicator === 'CEP' ? 1 : 1 - heating.substation.renewableShare
  const burns = fuel && (fuel.carrier === 'WOOD' ? 'wood' : 'naturalGas'),
    // Annexe II, Tableau 333: wood weighs nothing in Cep,nr.
    ofFuel = burns === 'wood' && indicator !== 'CEP' ? 0 : 1,
    burnt = (times: number) => ({ heating: times * fuel!.heatingKWh, ecs: times * fuel!.hotWaterKWh })
  return {
    referenceSurface: { value: area },
    byCarrier: {
      electricity: { factor: electricity, byPost: postsOf(finalKWhPerM2, electricity) },
      ...(networkHeatKWhPerM2 === undefined
        ? {}
        : { networkHeat: { factor, byPost: { heating: factor * networkHeatKWhPerM2 } } }),
      ...(burns && { [burns]: { factor: ofFuel, byPost: burnt(ofFuel / area) } })
    },
    physicalFinal: {
      byCarrier: {
        electricity: { importedByPost: postsOf(energy.uses, 1 / area) },
        ...(networkHeatKWh === undefined
          ? {}
          : { networkHeat: { importedByPost: { heating: networkHeatKWh / area } } }),
        ...(burns && { [burns]: { importedByPost: burnt(1 / area) } })
      }
    },
    coolingForfait: {
      lowerThreshold: coolingLumpSum.from,
      finalKwhPerM2: coolingLumpSum.finalKWhPerM2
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

type OfGroups = Pick<GroupsReport, 'groups' | 'cep' | 'cepNr' | 'finalEnergy'>
/** The figures of all groups of a building together. The lifts and the solar panels are in them once. */
export function amountsOfOfficeGroups({ groups, ...whole }: OfGroups): Amounts {
  const details = groups.flatMap(({ office }) =>
    office?.finalEnergy?.status === 'computed' ? [office.finalEnergy.detail] : []
  )
  if (details.length < groups.length) return whole as unknown as Amounts
  return amountsOf(
    whole,
    groups.map(group => ({ report: { ...group, ...amountsOfOffices(group) } as Report, homes: 1 })),
    machinesOfGroups(details)
  )
}
const read: Record<Use, (uses: OfficeUses) => number> = {
  heating: uses => uses.heating,
  water: uses => uses.hotWater,
  cooling: uses => uses.cooling,
  light: uses => uses.lighting,
  fans: uses => uses.ventilation + uses.pumps + uses.lifts
}
const burntIn = (fuel: OfficeEnergyRow['gasWh']) => (fuel ? fuel.heating + fuel.hotWater : 0)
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
        ({ uses, coveredShare, networkHeatWh, gasWh, woodWh }) =>
          (1 - coveredShare) * Object.values(uses).reduce((sum, Wh) => sum + Wh, 0) +
          networkHeatWh +
          burntIn(gasWh) +
          burntIn(woodWh)
      )
    }
  for (const [use, of] of Object.entries(read)) {
    curves['grid.' + use] = e(row => (1 - row.coveredShare) * of(row.uses))
    curves['sun.' + use] = e(row => row.coveredShare * of(row.uses))
  }
  curves['network.heating'] = e(row => row.networkHeatWh)
  for (const [carrier, of] of [
    ['gas', (row: OfficeEnergyRow) => row.gasWh],
    ['wood', (row: OfficeEnergyRow) => row.woodWh]
  ] as const) {
    curves[carrier + '.heating'] = e(row => of(row)?.heating ?? 0)
    curves[carrier + '.water'] = e(row => of(row)?.hotWater ?? 0)
  }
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

/** The hours of all groups of a building together. */
export const energyOfOfficeGroups = ({ groups }: Pick<GroupsReport, 'groups'>): EnergyCurves =>
  curvesTogether(groups.map(({ hours }) => [energyOfOffices(hours as HourlyResults)!, 1]))
