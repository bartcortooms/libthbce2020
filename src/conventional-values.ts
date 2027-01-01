// What a declaration may say of a building although the method fixes it. Another value would have no effect, so it is refused.
import type { BioclimaticDeclaration } from './house.js'
import { check } from './office.js'
import { hasRooms, useScenario } from './method/core/internal-gains/use-scenarios.js'

const TYPES: readonly unknown[] = [undefined, 'window', 'door']
const FLOORS: readonly unknown[] = ['GROUND_CONTACT', 'EXTERIOR', 'UNHEATED_SPACE', 'MIXED_GROUND_UNHEATED_SPACE']

type Zone = BioclimaticDeclaration['building']['zones'][number]

function requireUsualSetpoints(zone: Zone | undefined, path: string): void {
  const own = hasRooms(zone?.usage as Zone['usage']) ? useScenario(zone!.usage).normalSetpoints() : undefined
  if (!Array.isArray(zone?.groups)) return
  for (const [k, group] of zone.groups.entries()) {
    for (const [name, usual, ofUse] of [['heatingSetpoint', 19, own?.heating], ['coolingSetpoint', 26, own?.cooling]] as const) {
      const value: unknown = group?.[name]
      check(value === undefined || value === usual || value === ofUse, `${path}.groups[${k}].${name}`,
        `The scenario of the use sets the temperatures of every hour (Annexe III §4.1.3, p. 59), and a project cannot change them. Leave this out, or give ${ofUse ?? usual} °C.`)
    }
  }
}

function requireKnownTypes(envelope: BioclimaticDeclaration['building']['envelope'] | undefined, path: string): void {
  if (Array.isArray(envelope?.windows)) for (const [i, bay] of envelope.windows.entries()) {
    check(TYPES.includes(bay?.type), `${path}.windows[${i}].type`, 'A bay is a window or a door. Boxes of roller shutters go in envelope.vrBoxes.')
  }
  if (Array.isArray(envelope?.floors)) for (const [i, floor] of envelope.floors.entries()) {
    check(FLOORS.includes(floor?.type), `${path}.floors[${i}].type`, `Give what is below the floor: ${FLOORS.join(', ')}.`)
  }
}

/** The time zone, the setpoints of the use, the shelter from the wind and the kinds of window. `path` leads to the building. */
export function requireConventionalValues(building: BioclimaticDeclaration['building'] | undefined, path: string): void {
  const { zones, envelope, location } = building ?? {}
  check(location?.timeZone === undefined || location.timeZone === 1, path + '.location.timeZone',
    'The clock of the method is one hour ahead of UTC, and two in summer (Annexe III, pp. 28 and 31). Give 1.')
  check(envelope?.windExposure === undefined || envelope.windExposure === 'average', path + '.envelope.windExposure',
    'Every site counts as one with ordinary shelter from the wind (Annexe III §5.6.3.1.3, p. 145). Leave this out, or give average.')
  requireKnownTypes(envelope, path + '.envelope')
  if (Array.isArray(zones)) for (const [i, zone] of zones.entries()) requireUsualSetpoints(zone, `${path}.zones[${i}]`)
}
