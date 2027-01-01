// Glazed spaces without heating, such as a veranda: from the building to the list of sunspaces of `engine/src/flat_building.rs`, in the same order.
import * as lib from './library.js'
import { list, raw } from './layout.js'
import { refuse } from './refusal.js'

const FIELDS = new Set('id floorAreaM2 floorUValueWPerM2K planes linkedGroupIds interfaceIds protection stackHeightM baseAirflow nightEligibleOpeningFraction startupByMode beside'.split(' '))
const PLACES = ['NONE', 'INTERIOR', 'EXTERIOR']

/** The surfaces that stand before a glazed space, by their id. */
export const behindGlass = ({ solarizedBuffers = [] }) => new Set(solarizedBuffers.flatMap(({ interfaceIds = [] }) => interfaceIds))
export function checkSunspaces({ solarizedBuffers = [], envelope }) {
  const behind = behindGlass({ solarizedBuffers })
  for (const space of solarizedBuffers) {
    refuse(!space.planes || !space.startupByMode, 'SOLARIZED_BUFFER', 'not described')
    for (const name of Object.keys(space)) refuse(!FIELDS.has(name), 'UNKNOWN_FIELD', 'sunspace ' + name)
    refuse(Object.values(space.startupByMode).some(start => start.previousProtectionRatio !== 0 || start.previousRequestedOpeningRatio !== 0), 'START', 'sunspace')
  }
  // The library gives such a box the hour of its window, and the engine has one figure for all boxes of a group.
  refuse(envelope.vrBoxes?.some(({ windowId }) => behind.has(windowId)), 'SOLARIZED_BUFFER', 'a window behind it with a box for its shutter')
  refuse(envelope.linearThermalBridges.some(({ id, radiation }) => behind.has(id) && radiation?.mode !== 'DETAILED'), 'SOLARIZED_BUFFER', 'a bridge behind it without a direction')
}

/** The envelope as it would be without any reduction by the spaces: the engine works that out for each hour. */
export function envelopeWithout(building) {
  if (!building.solarizedBuffers?.length) return building.envelope
  const behind = behindGlass(building), envelope = new lib.SolarizedBufferRuntime(building, 'TH_B').projectEnvelope(undefined)
  return { ...envelope, linearThermalBridges: envelope.linearThermalBridges.map(bridge => behind.has(bridge.id)
    ? { ...bridge, radiation: { ...bridge.radiation, exposure: { kind: 'SOLARIZED_BUFFER', bufferId: 'space', bSolar: 1 } } } : bridge) }
}

/**
 * Every glazed space of these studies once. A space between the groups of several stands whole in each, with only its own surfaces around it (AMB-371), and takes the heat of all.
 * `facets`: the sun on the walls and bridges with these ids, `conducts` their W/K in one group. Both come from `layout.js`.
 */
export function sunspacesOf(buildings, { newMasks, facets, conducts }) {
  const groups = buildings.flatMap(building => building.zones.flatMap(zone => zone.groups.map(({ id }) => ({ id, building, envelope: undefined }))))
  for (const building of buildings) {
    const envelope = envelopeWithout(building)
    for (const group of groups) if (group.building === building) group.envelope = envelope
  }
  const spaces = new Map(buildings.flatMap(({ solarizedBuffers = [] }) => solarizedBuffers.map(space => [space.id, space])))
  return [...spaces.values()].map(space => {
    const masks = newMasks()
    const faces = space.planes.map(({ id, areaM2, azimuthDegrees, inclinationDegrees, uValueWPerM2K, solarUnprotected, solarProtected, lightUnprotected, lightProtected, maximumOpeningRatio, environment: { revealNearMask, baySolar } }) =>
      // Annexe III counts directions clockwise from the south.
      [areaM2, (azimuthDegrees + 180) % 360, inclinationDegrees, uValueWPerM2K, solarUnprotected, solarProtected, lightUnprotected, lightProtected, maximumOpeningRatio,
        masks.add({ reveal: revealNearMask, near: baySolar.nearMasks, azimuthal: baySolar.azimuthalMasks, where: 'Sunspace ' + id })])
    const sides = groups.flatMap(({ id, building, envelope }, place) => {
      if (!space.linkedGroupIds.includes(id)) return []
      const ids = new Set(building.solarizedBuffers.find(own => own.id === space.id).interfaceIds), windows = building.envelope.windows.filter(({ groupId }) => groupId === id)
      return [[place, conducts(building, envelope, id, ids), ...list(facets(envelope, id, ids, masks).map(({ row: [sun, , ...where], summer }) => [sun, summer()[0], ...where])),
        ...list(windows.flatMap((window, k) => ids.has(window.id) ? [[k]] : []))]]
    })
    const { protection, baseAirflow, floorAreaM2 } = space
    return [...list(masks.blocks), ...list(faces), floorAreaM2, space.floorUValueWPerM2K, baseAirflow.kind === 'DECLARED' ? baseAirflow.cubicMetersPerHour : floorAreaM2, raw(space.stackHeightM),
      // The library keeps all open walls open at night (AMB-072), which is a share of 1.
      PLACES.indexOf(protection.location), protection.windLimitMetersPerSecond, 1, ...list(sides)]
  })
}
