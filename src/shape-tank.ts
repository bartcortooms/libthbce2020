// AMB-115. A separate hot water tank in the garage of a described house. The shape gives the coefficient b of the garage.
import { invalid } from './input.js'
import type { TankPlace } from './method/core/thermal-model/tank-place.js'

type InGarage<W> = W extends { location: TankPlace } ? Omit<W, 'location'> & { location: W['location'] | 'GARAGE' } : W
/** The installation of a described house: a separate tank can also stand in the `GARAGE` of the shape. */
export type ShapedInstallation<I> = I extends { domesticHotWater: infer W } ? Omit<I, 'domesticHotWater'> & { domesticHotWater: InGarage<W> } : I

/** Write the coefficient b of the garage into the house that the compact route takes. */
export function placeTank(house: object, garageOf: (() => { b: number, construction: { source: string } }) | undefined): void {
  const hotWater = (house as { installation?: { domesticHotWater?: { location?: TankPlace | 'GARAGE' } } }).installation?.domesticHotWater
  if (hotWater?.location !== 'GARAGE') return
  if (!garageOf) invalid('installation.domesticHotWater.location', 'The tank stands in the garage, but this shape has no garage. Describe shape.garage, or say where else the tank stands.')
  const { b, construction } = garageOf()
  hotWater.location = { kind: 'OUTSIDE_HEATED_VOLUME', bufferThermalCoefficient: b, source: 'Annexe IV §1.5.2, garage of the shape: ' + construction.source }
}
