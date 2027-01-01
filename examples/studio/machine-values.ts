// A heat pump on outdoor air of a described house: what the visitor read on its data sheet, and what is assumed of the rest.
// Where the values come from: docs/studio/equipment.md, "The data sheet of your heat pump".
import type { Heat } from './types.ts'

/** A certificate of an accredited body, or the word of the maker alone. */
export type Proof = 'declared' | 'certified'

/** What a data sheet prints. */
export interface MachineAnswers {
  /** Of an air-to-water machine: heating, with air of 7 °C and water of 35 °C (NF EN 14511). */
  airCop: number
  /** Its nominal heating power at that point, in kW. */
  airKw: number
  /** Hot water, with air of 7 °C: the COP of a day of taps (NF EN 16147). */
  tapCop: number
  /** Of both COPs. The machines that the page assumes are certified. */
  airProof: Proof
  /**
   * Of an air-to-air machine: heating, with 7 °C outside and 20 °C inside (NF EN 14511). 0 while nobody has said it: the
   * calculation then takes the default of the method.
   */
  splitCop: number
  /** Asked once there is a COP. */
  splitProof: Proof
  splitKw: number
}
export type MachineKey = keyof MachineAnswers
type Said = Partial<MachineAnswers>
export const machineQuestions: readonly MachineKey[] = [
  'airCop',
  'tapCop',
  'airProof',
  'airKw',
  'splitCop',
  'splitProof',
  'splitKw'
]

/** The machines that the page assumes. They are those of own-water.ts, typical.ts and the library: a test compares them. */
const assumed: MachineAnswers = {
  airCop: 4.5,
  airKw: 5.5,
  tapCop: 3,
  airProof: 'certified',
  splitCop: 0,
  splitProof: 'declared',
  splitKw: 4
}
/** The unit of the living room is another one. */
const livingKw = 4.5
export const machineValues = (said: Said, heat?: Heat): MachineAnswers => ({
  airCop: said.airCop ?? assumed.airCop,
  airKw: said.airKw ?? assumed.airKw,
  tapCop: said.tapCop ?? assumed.tapCop,
  airProof: said.airProof ?? assumed.airProof,
  splitCop: said.splitCop ?? assumed.splitCop,
  splitProof: said.splitProof ?? assumed.splitProof,
  splitKw: said.splitKw ?? (heat === 'air-living' ? livingKw : assumed.splitKw)
})
/** What is asked about such a machine, by what it does to the Cep. */
export function machineKeys(heat: Heat, makesWater: boolean, said: Said): MachineKey[] {
  if (heat === 'pump' || heat === 'floor')
    return ['airCop', ...(makesWater ? (['tapCop'] as const) : []), 'airProof', 'airKw']
  if (heat !== 'air' && heat !== 'air-living') return []
  return ['splitCop', ...(said.splitCop ? (['splitProof'] as const) : []), 'splitKw']
}
/**
 * The COP that the calculation counts at the point of the sheet: a certified one in full, 80 % of a declared one, 3.5 at
 * most, and 80 % of 3.5 without one (Annexe III, §§8.23.3.3.1 and 8.23.3.3.2, Eq. 1238).
 */
export const countedCop = (cop: number, proof: Proof) =>
  cop && proof === 'certified' ? cop : Math.min(0.8 * (cop || 3.5), 3.5)

interface OnAir {
  hp?: { source: string; heating: { performance: Heating }; ecs?: { performance: Tap } }
  heatingGenerator?: { source: string; performance: Heating }
  heatPump?: { source: string; heating: { performance: object } }
}
interface Heating {
  kind: string
  cop: number[][]
  absorbedPowerW: number[][]
  nominalHeatingPowerAt7W: number
}
interface Split {
  absorbedPowerPivotW: number
  nominalHeatingPowerAt7W: number
}
interface Tap {
  kind: string
  copPivot: number
  absorbedPowerPivotW: number
}
const note = ' · Atelier — values entered by the visitor'
/** The same machine without a certificate: the method then corrects its COPs itself. */
function declareOnly(uses: { performance: Heating | Tap }[]) {
  for (const use of uses) {
    const was = use.performance
    use.performance = (
      'cop' in was
        ? {
            kind: 'DECLARED_COP',
            declaredCopPivot: was.cop[0][0],
            absorbedPowerPivotW: was.absorbedPowerW[0][0],
            nominalHeatingPowerAt7W: was.nominalHeatingPowerAt7W
          }
        : { kind: 'DECLARED_COP', declaredCopPivot: was.copPivot, absorbedPowerPivotW: was.absorbedPowerPivotW }
    ) as never
  }
}
/** Puts what was said in an installation, in place. Without a word of the visitor it stays what it was. */
export function fromSheet(installation: object, said: Said, heat: Heat) {
  const { hp, heatingGenerator, heatPump } = installation as OnAir,
    values = machineValues(said, heat),
    asked = machineKeys(heat, Boolean(hp), said),
    has = (...keys: MachineKey[]) => keys.some(key => asked.includes(key) && said[key] !== undefined)
  if (has('airCop', 'airKw')) {
    const machine = hp ?? heatingGenerator!,
      watts = values.airKw * 1000
    Object.assign((hp?.heating ?? heatingGenerator!).performance, {
      cop: [[values.airCop]],
      absorbedPowerW: [[watts / values.airCop]],
      nominalHeatingPowerAt7W: watts
    })
    machine.source += note
  }
  if (has('tapCop')) {
    // The whole test goes with the COP of the machine: as much heat in the same time, for less electricity or for more. So
    // the point that the calculation wants moves in proportion. A test runs that test again.
    const { performance } = hp!.ecs!,
      times = values.tapCop / assumed.tapCop
    Object.assign(performance, {
      copPivot: performance.copPivot * times,
      absorbedPowerPivotW: performance.absorbedPowerPivotW / times
    })
    if (!hp!.source.endsWith(note)) hp!.source += note
  }
  if (has('airProof') && values.airProof === 'declared') declareOnly(hp ? [hp.heating, hp.ecs!] : [heatingGenerator!])
  if (has('splitCop', 'splitKw')) {
    // The machine of the page has the default of the method.
    const performance = heatPump!.heating.performance as Split,
      watts = values.splitKw * 1000,
      absorbedW = watts / values.splitCop
    heatPump!.heating.performance = values.splitCop
      ? {
          ...(values.splitProof === 'certified'
            ? {
                kind: 'MEASURED_CELLS',
                outdoorAirTemperaturesC: [7],
                indoorAirTemperaturesC: [20],
                cop: [[values.splitCop]],
                absorbedPowerW: [[absorbedW]],
                performanceStatus: [['CERTIFIED']]
              }
            : { kind: 'DECLARED_COP', declaredCopPivot: values.splitCop, absorbedPowerPivotW: absorbedW }),
          nominalHeatingPowerAt7W: watts
        }
      : // Another size of the same unit.
        {
          ...performance,
          absorbedPowerPivotW: (performance.absorbedPowerPivotW * watts) / performance.nominalHeatingPowerAt7W,
          nominalHeatingPowerAt7W: watts
        }
    heatPump!.source += note
  }
}
