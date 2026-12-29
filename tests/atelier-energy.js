// The Cep that a picture of the energy adds up to, for the tests of the page.
import { annual } from '../examples/studio/energy.ts'

const carrierOf = { electricity: 'grid', naturalGas: 'gas', wood: 'wood', networkHeat: 'network' }
/** What the picture shows as bought, times the factor of each carrier, with the allowance for a hot summer, per m². */
export function cepOfPicture(run) {
  const { sources } = annual(run)
  return Object.fromEntries(
    ['cep', 'cepNr'].map(key => {
      const { byCarrier, coolingForfait, referenceSurface } = run.report[key].detail,
        bought = Object.entries(byCarrier).reduce(
          (sum, [name, { factor }]) => sum + factor * sources[carrierOf[name]],
          0
        )
      return [key, bought / 1000 / referenceSurface.value + coolingForfait.finalKwhPerM2 * byCarrier.electricity.factor]
    })
  )
}
