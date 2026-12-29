// A pellet stove in the day rooms of a random house, with electric heaters in the others.
import { dice } from './random-house.js'

/** Electric heaters give way to the stove of the example `pellet`; other heaters stay. @param examples full declarations, with `pellet` among them. */
export function withStove(seed, declaration, { pellet }) {
  const { chance, between } = dice(seed + 1_000_000), { installation, building } = declaration, { components, services } = installation
  const at = components.findIndex(({ id }) => id === services.HEATING), [{ groups: [{ id: groupId, area }] }] = building.zones
  // The day rooms have to be larger than all rooms that the stove does not heat, so a very large house keeps its heaters.
  if (components[at].kind !== 'DIRECT_JOULE_HEATING' || area > 165) return declaration
  const [{ groups: [{ id: itsGroup }] }] = pellet.building.zones
  const stove = JSON.parse(JSON.stringify(pellet.installation.components.find(({ id }) => id === pellet.installation.services.HEATING)).replaceAll(`"${itsGroup}"`, `"${groupId}"`))
  stove.id = services.HEATING
  const { emitter, generators } = stove.installation, { electricB, electricBath } = emitter
  // The day rooms, the rooms behind a door, the bathroom, and in a large house rooms that the stove does not reach.
  const reached = Math.min(area * 0.93, 95), outside = area > 102 ? area * 0.95 - reached : 0, bath = area - reached - outside
  const day = Math.max(reached * between(0.45, 0.65), 1.1 * (outside + bath)), [living, bedroom, , , , bathroom] = emitter.rooms
  const rooms = [{ ...living, areaM2: day }, { ...bedroom, areaM2: reached - day }, { ...bathroom, areaM2: bath }]
  for (const room of rooms) room.source = 'at random'
  const served = (id, areaM2) => ({ roomId: id, areaM2, source: 'at random' })
  electricB.rooms = [served(bedroom.roomId, reached - day)]
  electricBath.rooms = [served(bathroom.roomId, bath)]
  if (outside > 0) {
    const own = chance(0.5), far = { ...bedroom, roomId: 'far', source: 'at random', areaM2: outside, part: 'O', complementaryEmitter: own ? 'O_ELECTRIC' : 'B_ELECTRIC' }
    const { emitterId, generatorId, generationId } = electricB
    rooms.push(far)
    Object.assign(emitter, { roomCoverage: 'COMPLETE_ACTUAL_ROOMS', levelInventory: [{ levelId: living.levelId, areaM2: area, source: 'at random' }] })
    if (own) {
      const heater = { ...structuredClone(electricB), emitterId: 'far', generatorId: 'far', generationId: 'far-supply', spatialClass: 'C', rooms: [served('far', outside)] }
      emitter.outsideElectric = { kind: 'DISTINCT', emitter: heater, source: 'at random' }
      generators.electricO = { ...generators.electricB, generatorId: 'far', generationId: 'far-supply', nominalPower: between(300, 2500) }
      for (const start of [stove.start.thc.pelletHeating, stove.start.dh]) start.electricO = { generatorId: 'far', generationId: 'far-supply', remainingEnergy: 0, undersizedHours: 0 }
    } else {
      emitter.outsideElectric = { kind: 'COMMON_WITH_B', emitterId, generatorId, generationId, source: 'at random' }
      electricB.rooms.push(served('far', outside))
    }
  }
  Object.assign(emitter, { groupAreaM2: area, rooms })
  emitter.connections = emitter.connections.filter(({ secondRoomId }) => rooms.some(({ roomId }) => roomId === secondRoomId))
  // Sometimes too weak for a cold hour, so that heat waits.
  Object.assign(generators.stove, { nominalPowerKW: between(2, 9), efficiencyPercent: between(70, 95), auxiliaryPower: chance(0.2) ? 0 : between(10, 80) })
  generators.electricB.nominalPower = between(400, 3000)
  generators.electricBath.nominalPower = between(200, 1200)
  components[at] = stove
  for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.heating = pellet.actualEquipment.heating
  return declaration
}
