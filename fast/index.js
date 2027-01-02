// The public entry `libthbce2020/fast`, described in docs/fast.md. Its types are in index.d.ts.
import { fastBbio, Refused } from './bridge/index.js'

// A bundler that knows this form puts the file beside the page and corrects the address.
const file = () => new URL('./thbce.wasm', import.meta.url)

async function bytesOf(source) {
  if (typeof source !== 'string' && !(source instanceof URL)) return source
  const address = String(source)
  if (address.startsWith('file:')) {
    // Only Node.js has this, and asking for it here keeps the word out of the sight of a bundler for browsers.
    const files = globalThis.process?.getBuiltinModule?.('node:fs/promises')
    if (files) return files.readFile(new URL(address))
  }
  const answer = await fetch(address)
  if (!answer.ok) throw new Error(`The fast calculation could not be loaded: ${answer.status} from ${address}`)
  return answer.arrayBuffer()
}

export async function loadFast(source = file()) {
  const engine = await fastBbio(await bytesOf(source))
  const orRefusal = calculate => {
    try { return calculate() } catch (error) {
      if (error instanceof Refused) return { refused: error.code, reason: error.message }
      throw error
    }
  }
  return {
    bbio: study => orRefusal(() => {
      const { bbio, heatingNeeds, coolingNeeds, lightingNeeds } = engine.bbio(study)
      return { bbio, heatingNeeds, coolingNeeds, lightingNeeds }
    }),
    bbioParts: (declaration, climate) => orRefusal(() => {
      const { parts, bbio, heatingNeeds, coolingNeeds, lightingNeeds } = engine.bbioParts(declaration, climate)
      return { bbio, heatingNeeds, coolingNeeds, lightingNeeds,
        parts: parts.map(part => ({ id: part.id, bbio: part.bbio, heatingNeeds: part.heatingNeeds, coolingNeeds: part.coolingNeeds, lightingNeeds: part.lightingNeeds })) }
    }),
    dh: study => orRefusal(() => {
      const { dh, coldTank, extremeWaterHours } = engine.dh(study)
      return { dh, ...(coldTank ? { coldTank } : {}), ...(extremeWaterHours ? { extremeWaterHours } : {}) }
    }),
    dhGroups: (studies, options) => orRefusal(() => engine.dhGroups(studies, options)),
    cepGroups: (studies, options) => orRefusal(() => engine.cepGroups(studies, options)),
    dhZones: zones => orRefusal(() => engine.dhZones(zones)),
    cepZones: zones => orRefusal(() => engine.cepZones(zones)),
    dhUses: uses => orRefusal(() => engine.dhUses(uses)),
    cepUses: uses => orRefusal(() => engine.cepUses(uses)),
    dhBuildings: buildings => orRefusal(() => engine.dhBuildings(buildings)),
    cepBuildings: buildings => orRefusal(() => engine.cepBuildings(buildings)),
    cep: study => orRefusal(() => {
      const { cep, cepNr, dh, bought, panels, coldTank, extremeWaterHours } = engine.cep(study)
      return { cep, cepNr, ...(dh === undefined ? {} : { dh }), bought, ...(panels ? { panels } : {}), ...(coldTank ? { coldTank } : {}), ...(extremeWaterHours ? { extremeWaterHours } : {}) }
    })
  }
}
