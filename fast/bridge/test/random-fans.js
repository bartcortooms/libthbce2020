// Ceiling fans in a random house: one type with any control, or fans in rooms for the day and for the night, each with a control of its own.
import { dice } from './random-house.js'

export function withFans(seed, declaration) {
  const { chance, between, whole, one } = dice(seed + 900_000), { installation, building } = declaration, { zones: [{ groups: [{ id: groupId, area }] }] } = building
  // Beside a heat pump with water or a boiler the library takes one fan for the day.
  const kind = installation.components.find(({ id }) => id === installation.services.HEATING).kind, plain = !['DIRECT_JOULE_HEATING', 'AIR_TO_AIR_HEAT_PUMP'].includes(kind)
  const several = !plain && chance(0.5)
  const roomsOf = (activity, most) => {
    const n = plain ? 1 : whole(1, 3), total = area * between(0.1, most)
    return Array.from({ length: n }, (_, k) => ({ id: activity + k, activity, groupId, area: total / n, ceilingHeight: 2.5 }))
  }
  const fan = (period, most) => {
    const rooms = roomsOf(period, most), proven = () => one(['CERTIFIED', 'JUSTIFIED', 'DECLARED'])
    return { kind: 'RESIDENTIAL_CEILING_FAN', fanTypeId: 'fan-' + period, groupId, count: rooms.length + whole(0, 2), mounting: 'CEILING_FIXED', usage: 'INDIVIDUAL_HOUSE', period, control: 'MANUAL', servedRooms: rooms,
      maxFlow: between(3000, 14000), maxPower: between(10, 70), flowStatus: proven(), powerStatus: proven() }
  }
  const declared = { declaration: { source: 'at random', roomSource: 'at random', basis: 'REFERENCE_EQUIPMENT' } }
  let hung = fan(plain ? 'DAY' : one(['DAY', 'NIGHT', 'DAY_NIGHT']), 0.35)
  if (plain) {
    const { servedRooms: [servedRoom], ...one } = hung
    hung = { ...one, count: 1, servedRoom }
  }
  if (hung.period === 'DAY_NIGHT') hung.undividedDayNightPremises = true
  if (several) {
    hung = { kind: 'RESIDENTIAL_DAY_NIGHT_FAN_ENSEMBLE', ensembleId: 'fans', groupId, usage: 'INDIVIDUAL_HOUSE', ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source: 'at random' },
      types: [{ ...fan('DAY', 0.55), ...declared }, { ...fan('NIGHT', 0.35), ...declared }] }
  }
  for (const type of several ? hung.types : [hung]) {
    if (chance(0.4)) continue
    type.control = one(['THERMOSTAT', 'FULLY_AUTOMATIC'])
    type.thresholds = { stopDrop: between(0, 3), maximumRise: between(0, 5), startRise: between(0, 2) }
    if (type.control === 'FULLY_AUTOMATIC') type.absoluteTrigger = 273.15 + between(23, 28)
  }
  installation.components.push({ id: 'ceiling-fans', kind: several ? 'CEILING_FAN_ENSEMBLE' : 'CEILING_FAN', fan: hung })
  installation.services.CEILING_FANS = 'ceiling-fans'
  for (const list of [declaration.actualEquipment, declaration.scenario.equipment]) list.ceilingFans = 'CEILING_FAN'
  return declaration
}
