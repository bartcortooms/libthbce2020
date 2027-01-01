// Machines on outdoor air that warm and cool the air of homes with several indoor units, for the Cep: several machines in one group, fans in the units
// with a power of their own, and machines that serve several groups (AMB-261, AMB-262, AMB-270, AMB-271).
import * as lib from './library.js'
import { list } from './layout.js'
import { CLOCKS, coldEmitterNumbers, coldMachineOf, NO_WATER, warmAirOf } from './plant.js'
import { refuse } from './refusal.js'

const MORE = ['indoorFans', 'others', 'otherGenerations', 'share', 'homes']
const generatorOf = ({ generators } = {}) => generators?.heating
/** Whether a home has more of this than one machine without a fan of its own. */
export const hasAirMachines = declarations => MORE.some(name => generatorOf(declarations)?.[name] !== undefined)

/** Each sort of machine behind the indoor units, with its part of their heat and of their cold. `homes`: those of all groups on it, where there are several. */
function sortsOf(generator, standby) {
  const { otherGenerations = [], share = { heating: 1, cooling: 1 }, homes } = generator
  const generations = [{ share, homes, product: generator }, ...otherGenerations.map(other => ({ share: other.share, homes: other.homes, product: lib.otherGeneration(generator, other) }))]
  return generations.flatMap(({ share: part, homes: served, product }, at) => lib.prepareAirToAirGroup(product, standby).machines.map(({ machine, shares }) =>
    ({ at, generationId: product.generationId, served, heat: part.heating * shares.heating, cold: part.cooling * shares.cooling, machine })))
}

const CONTROLS = ['BY_HAND', 'NEVER_STOPS', 'STOPS_WITHOUT_NEED']
/** A fan for each coil. All of them run at the same speed, so each has a part of the power of all. */
function fansOfCoils(fans, homes) {
  const { modulatedCoils: coils = [{ share: 1 }] } = fans, watts = [fans.highSpeedW, fans.middleSpeedW, fans.lowSpeedW, fans.veryLowSpeedW ?? 0]
  return coils.map(({ share, highSpeedM3PerHour: high = 0, middleSpeedM3PerHour: middle = 0, lowSpeedM3PerHour: low = 0 }) =>
    [share, share, 1 + CONTROLS.indexOf(fans.control), fans.veryLowSpeedW === undefined ? 0 : 1, ...watts.map(power => homes * share * power), ...[high, middle, low].map(flow => homes * flow)])
}
/** The coils of each cooler. Both stand in the order of the generations, and the coils of one give all of its cold. */
function coilsOf(coils, coolers) {
  let next = 0
  return coolers.map(({ cold, number }) => {
    const own = []
    for (let left = cold; left > 1e-9 && next < coils.length; left -= coils[next++].share) own.push(next)
    refuse(Math.abs(own.reduce((sum, k) => sum + coils[k].share, 0) - cold) > 1e-9, 'EQUIPMENT', 'indoor units of which one hangs on two machines')
    return [number, ...list(own.map(k => [k]))]
  })
}

/**
 * What the machines of one group are for the engine. `place`: its number in the building, and `homes`: how many of them are calculated.
 * `heater` and `cooling`: what stands in the group itself; `cooledBy` its item 9; `beside` and `coolersBeside` items 14 and 16 of the building, the second with places in the first;
 * `fans` and `coils` items 9 and 17; and `shared`, its part of a machine for several groups.
 */
export function airMachinesOf(declarations, standby, { place, homes }) {
  const { emitter, cooling, coolingGenerator, generators } = declarations, generator = generatorOf(declarations)
  refuse(cooling === undefined || (coolingGenerator ?? generators.cooling)?.generatorId !== generator.generatorId, 'COOLING', 'several machines for the air that do not all cool')
  refuse(cooling.distribution !== 'FICTITIOUS_LOSSLESS_ID_TYPE_0', 'COOLING', 'pipes with cold water')
  const mixed = lib.isAirUnitWithHeaters(emitter), ofUnits = mixed ? lib.resolveAirUnitWithHeaters(emitter).shares.unit : 1
  const sorts = sortsOf(generator, standby), common = sorts.filter(({ served }) => served !== undefined)
  refuse(common.length > 1, 'EQUIPMENT', 'a group with indoor units on several machines that each serve other groups too')
  // The machine for several groups comes first in a group, and without one the first of its own.
  const [first, ...others] = [...common, ...sorts.filter(sort => !common.includes(sort))]
  const electric = mixed ? lib.airUnitHeaters(emitter).map(([part, { generator: heater }]) => [place, lib.resolveAirUnitWithHeaters(emitter).shares[part], homes, 0, ...NO_WATER, 3, heater.nominalPower]) : []
  const cold = [...coldEmitterNumbers(cooling.emitter), CLOCKS.indexOf(cooling.programming.kind)], { indoorFans: fans } = generator
  const numbered = new Map([first, ...others].map((sort, number) => [sort, { cold: sort.cold, number }]))
  return {
    heater: common.length ? [0] : warmAirOf(first.machine), cooling: common.length ? [0] : [1, ...cold, 1, ...coldMachineOf(first.machine)],
    cooledBy: common.length ? [2, ...cold] : [0], shared: common.length ? first : undefined,
    beside: [...others.map(({ heat, machine }) => [place, ofUnits * heat, homes, 0, ...NO_WATER, ...warmAirOf(machine)]), ...electric],
    coolersBeside: others.map(({ cold: part, machine }, k) => [k, part, part, 1, ...coldMachineOf(machine)]),
    fans: fans ? [[place, ...list(fansOfCoils(fans, homes))]] : [],
    coils: fans?.modulatedCoils ? coilsOf(fans.modulatedCoils, sorts.map(sort => numbered.get(sort))).map(numbers => [place, ...numbers]) : []
  }
}

/** The machines that serve several groups, item 8 of the building. `groups`: for each group its place, homes and `shared`, and `seasonOf` the groups with the heating season of one. */
export function commonAirMachines(groups, seasonOf) {
  const all = new Map()
  for (const { shared, ...group } of groups) if (shared) all.set(shared.generationId, [...all.get(shared.generationId) ?? [], { ...group, ...shared }])
  return [...all.values()].map(members => {
    const [{ machine, served, place }] = members, places = members.map(member => member.place), together = { ...machine, identicalMachines: served * machine.identicalMachines }
    const connected = places.length > 1 && places.every(other => other === place || seasonOf(place).includes(other))
    // Declared for one home of all that it serves (AMB-180).
    return [...list(places), ...list(places), connected ? 1 : 0, 0, 1, ...warmAirOf(together).slice(1), 1, ...coldMachineOf(together)]
  })
}
