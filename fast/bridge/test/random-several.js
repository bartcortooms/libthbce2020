// Two to four equal heat pumps or air conditioners in place of each one of a random house, smaller, so that they often have too little power together.
import { dice } from './random-house.js'

/** @param declaration full, in which each kind of machine is still alone. */
export function withSeveral(seed, declaration) {
  const { between, whole } = dice(seed + 800_000)
  for (const { generator, installation, system } of declaration.installation.components) {
    for (const machine of [generator, installation?.generator, system?.heatPump]) {
      const counted = machine?.kind === 'SHARED_AIR_OUTDOOR_WATER' ? machine.heating : machine
      if (counted?.identicalMachines !== 1) continue
      const smaller = between(0.4, 1.2)
      counted.identicalMachines = whole(2, 4)
      for (const { performance } of [machine, machine.heating, machine.cooling, machine.ecs].filter(Boolean)) {
        for (const name of Object.keys(performance ?? {})) if (/Power/.test(name) && typeof performance[name] === 'number') performance[name] *= smaller / counted.identicalMachines
      }
    }
  }
  return declaration
}
