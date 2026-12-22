// Where the energy of a house comes from and where it goes, for a year or for one hour, whatever its equipment.
// Everything is in Wh. What is taken from the air and what is lost are differences between calculated quantities.
import { L } from './i18n.js'
import { uses } from './curves.js'
import { sum } from './tools.js'

export const carriers = ['grid', 'sun', 'gas', 'wood']
export const useNames = () => ({
  heating: L('Chauffage', 'Heating'),
  water: L('Eau chaude', 'Hot water'),
  cooling: L('Froid', 'Cooling'),
  light: L('Éclairage', 'Lighting'),
  fans: L('Ventilation et pompes', 'Fans and pumps')
})

function assemble(read, hourly) {
  const from = {},
    used = Object.fromEntries(uses.map(use => [use, 0]))
  for (const carrier of carriers) {
    from[carrier] = {}
    for (const use of uses) {
      const x = Math.max(0, read(carrier + '.' + use))
      from[carrier][use] = x
      used[use] += x
    }
  }
  const total = carrier => uses.reduce((acc, use) => acc + from[carrier][use], 0)
  const given = read('given'),
    water = read('waterGiven'),
    useful = read('useful'),
    drawn = read('drawn')
  const out = {
    from,
    used,
    given,
    water,
    useful,
    drawn,
    hourly,
    sources: Object.fromEntries(carriers.map(carrier => [carrier, total(carrier)])),
    // Heat pumps give more heat than the energy they use: the rest comes from the air. Boilers and stoves give less.
    air: Math.max(0, given - used.heating) + Math.max(0, water - used.water),
    spent: Math.max(0, used.heating - given) + Math.max(0, used.water - water)
  }
  out.bought = out.sources.grid + out.sources.gas + out.sources.wood
  // Over a year, the heat made and not used is lost. Within an hour the tank and the pipes may keep it for later.
  out.pipes = hourly ? 0 : Math.max(0, given - useful)
  out.tank = hourly ? 0 : Math.max(0, water - drawn)
  return out
}

const kept = new WeakMap()
/** The flows of a whole year, from the same hourly curves as the pictures. */
export function annual(run) {
  if (!kept.has(run)) {
    const s = run.curves.energy,
      out = assemble(name => sum(s[name]), false),
      { photovoltaic: pv } = run.report.finalEnergy.detail.annual
    if (pv)
      out.pv = {
        produced: pv.production,
        exported: pv.exported,
        counted: pv.selfConsumedByRegulatoryPosts,
        others: pv.selfConsumedByHouseholdAppliances
      }
    kept.set(run, out)
  }
  return kept.get(run)
}
export function hourly(run, hour) {
  const s = run.curves.energy,
    out = assemble(name => s[name]?.[hour] ?? 0, true)
  if (s.produced) out.pv = { produced: s.produced[hour], exported: s.exported[hour] }
  return Object.assign(out, { owed: s.owed[hour], carried: s.carried[hour] })
}

/** The equipment that makes the heat, named from what the calculation ran. */
export function maker(run) {
  const kit = run.report.dh?.detail?.executedEquipment ?? {},
    { heating, domesticHotWater: water } = kit
  const pump = /HEAT_PUMP|AIR_WATER/.test(heating),
    waterPump = /HEAT_PUMP/.test(water)
  if (heating === 'HEAT_PUMP_DOUBLE_SERVICE') return L('Pompe à chaleur', 'Heat pump')
  if (pump)
    return waterPump ? L('Pompes à chaleur', 'Heat pumps') : L('Pompe à chaleur et ballon', 'Heat pump and tank')
  if (/GAS/.test(heating))
    return /BOILER/.test(water) ? L('Chaudière gaz', 'Gas boiler') : L('Chaudière et ballon', 'Boiler and tank')
  if (/PELLET|LOG/.test(heating)) return L('Poêle, panneaux et ballon', 'Stove, panels and tank')
  if (heating === 'DIRECT_JOULE')
    return /GAS/.test(water)
      ? L('Panneaux et chauffe-eau', 'Panels and water heater')
      : waterPump
        ? L('Panneaux et chauffe-eau', 'Panels and water heater')
        : L('Panneaux et ballon', 'Panels and tank')
  return L('Chauffage et eau chaude', 'Heating and hot water')
}
