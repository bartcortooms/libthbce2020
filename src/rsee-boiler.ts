// The gas boiler of a study file that heats each home and its hot water without a tank (Annexe III §8.19, AMB-188 and AMB-192).
import { positive } from './rsee-equipment.js'
import type { Records } from './rsee-records.js'
import type { Sharing } from './rsee-summer.js'
import type { XmlNode } from './rsee-xml.js'

const file = 'RSEE thermal input'
/** Valeur_Certifiee_Defaut_R_pn and _R_Pint. */
const efficiencyStatuses = ['SOURCE_DEFAULT', 'DECLARED', 'JUSTIFIED', 'CERTIFIED']
/** Higher over lower heating value of natural gas (Annexe III Tableau 116). */
const ofGas = 1.11

/** The efficiency in percent of the lower heating value, as the higher one that §8.19 calculates with (Eqs. 1072 and 1073). */
function efficiencyOf(records: Records, boiler: XmlNode, status: string, value: string, higherOverLower: number) {
  const kind = efficiencyStatuses[records.number(boiler, status) ?? -1], written = records.amount(boiler, value)
  if (kind === 'SOURCE_DEFAULT') return { status: kind, source: file }
  const percent = positive(written) ? written / higherOverLower : undefined
  return kind && percent !== undefined && percent < 100 ? { status: kind, valuePercentPCS: percent, source: file } : undefined
}

/** A power in W: 1 measured, 0 the default of the text. */
function powerOf(records: Records, boiler: XmlNode, status: string, value: string) {
  const kind = records.number(boiler, status), watts = records.amount(boiler, value)
  if (kind === 0) return { status: 'SOURCE_DEFAULT', source: file }
  return kind === 1 && watts !== undefined ? { status: 'MEASURED', value: watts, source: file } : undefined
}

export interface Boiler { readonly generation: XmlNode, readonly record: XmlNode, /** It makes no hot water, and the file need not say how warm its water is then. */ readonly forRoomsAlone?: boolean }

/**
 * The one boiler record of a building when it stands for the same boiler in each home, in the heated volume, and heats the water without a tank.
 * An efficiency at part load above 100 % of the lower heating value is what tells a condensing boiler.
 */
export function boilerOf(records: Records, generations: readonly XmlNode[], homes: number): Boiler | undefined {
  const [generation] = generations, machines = records.child(generation, 'Generateur_Collection')?.children ?? [], [record] = machines
  if (generations.length !== 1 || !generation || machines.length !== 1 || record!.name !== 'Generateur_Combustion' ||
      records.any(generation, 'Production_Stockage_ECS_Collection') || records.number(generation, 'Pos_Gen') !== 1) return undefined
  const expected = { Rdim: homes, Generateur: 0, Combustible_Gaz: 0, Id_Fou_Gen_1: 4 }
  if (Object.entries(expected).some(([name, value]) => records.number(record, name) !== value) || !records.off(record, 'Is_Cogeneration') ||
      !((records.amount(record, 'R_Pint') ?? 0) > 100) || records.number(record, 'Valeur_Certifiee_Defaut_R_Pint') === 0) return undefined
  return { generation, record: record! }
}

/** A boiler in each home. `sharing` is there when one record has those of the homes of both zones (AMB-370). */
export interface BoilerOfHomes extends Boiler { readonly sharing?: Sharing }
/** The boilers of the homes: those of this zone alone, or of both when one generation holds them all. The record then counts the homes of both. */
export function boilerOfHomes(records: Records, generations: readonly XmlNode[], homes: number, sharing?: Sharing): BoilerOfHomes | undefined {
  const common = generations[0] && sharing?.generations.has(generations[0]) ? sharing : undefined, boiler = boilerOf(records, generations, common?.homes ?? homes)
  return boiler && { ...boiler, ...(common ? { sharing: common } : {}) }
}

/** What the file says of the machine, or undefined when a value is missing or not carried. */
export function boilerValues(records: Records, { generation, record, forRoomsAlone = false }: Boiler, higherOverLower = ofGas) {
  const nominal = records.amount(record, 'Pn_gen'), intermediate = records.amount(record, 'Pint'), waterC = forRoomsAlone ? 60 : records.number(generation, 'Theta_Wm_Ecs')
  const values = {
    nominalEfficiency: efficiencyOf(records, record, 'Valeur_Certifiee_Defaut_R_pn', 'R_pn', higherOverLower),
    intermediateEfficiency: efficiencyOf(records, record, 'Valeur_Certifiee_Defaut_R_Pint', 'R_Pint', higherOverLower),
    standbyLoss: powerOf(records, record, 'Valeur_Mesuree_Defaut_Q_po_30', 'Q_po_30'),
    standbyAuxiliary: powerOf(records, record, 'Valeur_Mesuree_Defaut_Q_aux_nom', 'Q_veille'),
    // The file has no auxiliary power at part load. Eq. 1077 gives it.
    intermediateAuxiliary: { status: 'SOURCE_DEFAULT', source: file },
    nominalAuxiliary: powerOf(records, record, 'Valeur_Mesuree_Defaut_Q_aux_nom', 'Q_aux_nom')
  }
  // A value of its own, used only closest to official results. The published method takes 30 °C for a condensing boiler.
  const lowestWaterC = higherOverLower === ofGas && records.number(record, 'Valeur_Mesuree_Defaut_Theta_Min') === 1 ? records.amount(record, 'Theta_Fonc_Min') : undefined
  // The three lines of Tableau 121: no fan, a fan, a damper.
  const ventilation = records.number(record, 'Ventilation')
  if (!positive(nominal) || !positive(intermediate) || intermediate >= nominal || waterC === undefined || waterC < 30 || waterC > 100 ||
      ventilation === undefined || ![0, 1, 2].includes(ventilation) || Object.values(values).includes(undefined)) return undefined
  return { ecsOperatingWaterC: waterC, generator: { nominalPower: 1000 * nominal, intermediatePower: 1000 * intermediate, wallLossCategory: ventilation + 1, ...(positive(lowestWaterC) ? { lowestWaterC } : {}), ...values } }
}

/**
 * The boiler and its hot water for Th-D. Its radiators are represented: water at 40 °C, and no pipes or pump.
 * Heating is off in the hours that DH counts (Annexe III §4.6.3), and the boiler then runs for hot water alone.
 * `homes` counts the equal boilers when those of both zones are one generation (AMB-370).
 */
export function boilerForSummer(values: { readonly ecsOperatingWaterC: number, readonly generator: object }, taps: { readonly emitter: object, readonly pipes: object }, id: string, groupId: string, homes = 1) {
  const owner = { groupId, generationId: id + '-water-generation', generatorId: id + '-boiler' }, basis = 'REFERENCE_EQUIPMENT', at40 = 40
  const idle = { suppliedEnergy: 0, waterTemperatureC: 20, runtimeRatio: 0 }, nothing = { convective: 0, radiative: 0 }
  return {
    id: 'boiler', kind: 'NATURAL_GAS_CONDENSING_COMBI_BOILER', distribution: 'REAL_RADIATOR_HYDRAULIC_TYPE_1',
    installation: {
      source: file, basis, ...(homes > 1 ? { homes } : {}), ecsOperatingWaterC: values.ecsOperatingWaterC, ecsOperatingWaterSource: file, unheatedBufferFactor: 1,
      generator: { kind: 'NATURAL_GAS_CONDENSING_BOILER', fuel: 'NATURAL_GAS', technology: 'CONDENSING', service: 'HEATING_AND_ECS', count: homes, location: 'HEATED_VOLUME',
        ...owner, productId: id + '-boiler-product', source: file, basis, ...values.generator },
      emitter: { kind: 'SINGLE_HYDRONIC_RADIATOR', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' },
        servedAreaRatio: 1, servedEnergyRatio: 1, presenceDetection: 'NONE', localFans: 'NONE', backLoss: 'NONE' },
      hydraulic: { groupId, generationId: owner.generationId, groupCircuitId: id + '-heating-circuit', intergroupId: id + '-heating-branch', groupType: 1, intergroupType: 1, function: 'HEATING',
        flowControl: 'CONSTANT_INTERMITTENT', temperatureControl: { kind: 'CONSTANT_RETURN', designReturnC: 37.5 }, nominalEmitterDropK: 5, nominalFlowM3PerHour: 1.5,
        pumpControl: 'CONSTANT_SPEED', groupPumpPowerW: 0,
        network: { kind: 'WHOLE_RADIATOR_NETWORK', heatedLengthM: 0, heatedLinearUWattsPerMK: 0, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, declarationReference: 'Represented' },
        intergroup: { kind: 'NO_PHYSICAL_BRANCH', heatedLengthM: 0, unheatedLengthM: 0, pumpPowerW: 0 } },
      generationControl: { kind: 'CONSTANT', constantWaterC: at40, distributionMaximumC: at40, generatorMaximumC: 100 }
    },
    hotWater: { declaration: { kind: 'SINGLE_DWELLING_INSTANTANEOUS_SHARED_GAS', storage: 'NONE', groupId, ...taps.pipes }, emitter: { ...taps.emitter, generationId: owner.generationId } },
    start: { dh: {
      boiler: { ...owner, endHour: 0, heating: idle, ecs: idle }, recoveredGenerationHeat: nothing, undersizedHours: 0, ecsRemainingEnergy: 0, ecsUndersizedHours: 0,
      hydraulic: { groupId, generationId: owner.generationId, endHour: 0, operatingWaterC: 20, recoveredHydraulicHeat: nothing, generationCarry: 0 }, startupConvention: 'CALLER_AUTHORED_MODE_OWNED'
    } }
  }
}

export type SummerBoiler = { readonly id: string } & ReturnType<typeof boilerForSummer>

/** The same boiler for the whole year, with the radiators and the circuit of the file and a start with water at 20 °C. It follows the water of the radiators (Eq. 1010). */
export function boilerForYear(boiler: SummerBoiler, { emitter, hydraulic, generationControl, unheatedBufferFactor }:
  { readonly emitter: object, readonly hydraulic: object, readonly generationControl: object, readonly unheatedBufferFactor: number }) {
  const { installation, start: { dh } } = boiler, { generatorId, generationId } = installation.generator, { generationCarry, ...water } = dh.hydraulic
  const service = { carry: { generatorId, generationId, remainingEnergy: generationCarry }, undersizedHours: 0 }
  return { ...boiler, installation: { ...installation, emitter: { ...installation.emitter, ...emitter }, hydraulic: { ...hydraulic, generationId },
    generationControl: { ...generationControl, generatorMaximumC: 100 }, unheatedBufferFactor },
  start: { dh, thc: { heating: service, ecs: service, sharedGasHeating: { boiler: dh.boiler, recoveredGenerationHeat: dh.recoveredGenerationHeat }, heatingHydraulic: water } } }
}
