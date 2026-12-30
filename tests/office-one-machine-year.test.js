// The energy use in a whole year of the invented office of the specification with the machine and the tank of its invented home, beside the text.
// The numbers are from spec/tools/join.py, for a building put together from the .yaml files of these two, with cooled rooms.
import { beforeAll, expect, it, vi } from 'vitest'
import { compileBioclimatic, loadClimate, siteOf } from '../dist/index.js'
import { weatherFor } from '../dist/climate.js'
import { planOf } from '../dist/study.js'
import { BUREAUX_LIGHTING_PARAMETERS } from '../dist/method/core/lighting/bureaux-lighting.js'
import { calculateOfficeEnergyYear } from '../dist/method/simulation/office-thc.js'
import { office, equipment, weather } from './office-of-the-specification.js'
import { forOffice, heatedFloor, hotWater } from './office-with-one-machine.js'

vi.mock('../dist/method/core/internal-gains/bureaux-scenario.js', async original =>
  (await import('./office-of-the-specification.js')).inventedTimetables(await original()))
const readings = vi.hoisted(() => ({ ofTheSpecification: true }))
vi.mock('../dist/method/core/lighting/einat.js', async original => (await import('./readings-of-the-specification.js')).dimmedLamps(await original()))
vi.mock('../dist/method/core/seasonal/season-authorization-thb.js', async original => (await import('./readings-of-the-specification.js')).seasons(await original(), readings))
vi.mock('../dist/method/core/ventilation/dh-bay-opening-control.js', async original => (await import('./readings-of-the-specification.js')).windowsByHand(await original(), readings))
vi.mock('../dist/method/core/ventilation/office-ventilation.js', async original => (await import('./readings-of-the-specification.js')).frost(await original(), readings))
vi.mock('../dist/method/simulation/office-hot-water.js', async original => (await import('./readings-of-the-specification.js')).coldStart(await original(), readings))
vi.mock('../dist/method/core/thermal-model/dh-inertia-history.js', async original => (await import('./readings-of-the-specification.js')).hoursInTheMeans(await original(), readings))


const hours = []
beforeAll(async () => {
  BUREAUX_LIGHTING_PARAMETERS.MEETING_ROOM.eiRefLux = 50
  const climate = await loadClimate({ location: siteOf(office), thBC: { csv: weather(), source: 'spec/year/weather.json', id: 'invented' }, thD: { csv: weather({ hotSpell: true }), source: 'spec/year/house-dh.json', id: 'invented' } })
  const own = { ...equipment, heatingEmitter: heatedFloor, heating: forOffice, hotWater: { ...hotWater, pipes: { ...hotWater.pipes, lengthM: 'DEFAULT' } } }
  const building = { ...office.building, zones: office.building.zones.map(zone => ({ ...zone, isCooled: true })) }
  const { building: prepared } = planOf(compileBioclimatic({ ...office, building, officeEquipment: own }, climate)).prepared
  calculateOfficeEnergyYear({ building: prepared, weather: weatherFor(climate).thc.data, equipment: own }, hour => hours.push(hour))
}, 60000)
const count = test => hours.filter(test).length, kWh = value => hours.reduce((sum, hour) => sum + value(hour), 0) / 1000
const near = (found, wanted, tolerance = 1e-6) => { for (const name of Object.keys(wanted)) expect(Math.abs(found[name] / wanted[name] - 1), `${name}: ${found[name]}, not ${wanted[name]}`).toBeLessThan(tolerance) }

it('has the hours of the specification', () => expect({
  heatingSeason: count(hour => hour.heatingSeason), coolingSeason: count(hour => hour.coolingSeason), cools: count(hour => hour.coolingGivenWh > 0), warmsTheTank: count(hour => hour.hotWater.hotWaterTime > 0), waterMissing: count(hour => hour.hotWater.notServedWh > 0)
}).toEqual({ heatingSeason: 3791, coolingSeason: 2088, cools: 373, warmsTheTank: 2476, waterMissing: 2 }))

it('has its heat and cold', () => near({
  heatAsked: kWh(hour => hour.heatingAskedWh), heatGiven: kWh(hour => hour.heatingGivenWh), coldAsked: kWh(hour => hour.coolingAskedWh), coldGiven: kWh(hour => hour.coolingGivenWh),
  atTaps: kWh(hour => hour.hotWater.atTapsWh), drawn: kWh(hour => hour.hotWater.drawnFromTanksWh), tankLoss: kWh(hour => hour.hotWater.tankLossWh), toTheTank: kWh(hour => hour.hotWater.givenWh)
}, { heatAsked: 8301.62033683, heatGiven: 8334.9312894, coldAsked: 3186.57437186, coldGiven: 3208.28418418, atTaps: 893.059291388, drawn: 1177.7536762, tankLoss: 390.271890877, toTheTank: 1568.68932088 }))

it('has its electricity', () => {
  // AMB-167: in an hour with a load ours counts the 45 W at rest for the whole hour, theirs for the time that the tank left.
  const rest = given => kWh(hour => given(hour) > 0 ? 45 * hour.hotWater.hotWaterTime : 0)
  near({
    heating: kWh(hour => hour.uses.heating) - rest(hour => hour.heatingGivenWh), cooling: kWh(hour => hour.uses.cooling) - rest(hour => hour.coolingGivenWh), hotWater: kWh(hour => hour.uses.hotWater),
    pumps: kWh(hour => hour.uses.pumps), lighting: kWh(hour => hour.uses.lighting), fans: kWh(hour => hour.uses.ventilation)
  }, {
    // The reading not-for-a-single-heater of heat-of-several-heaters, as AMB-081. With the chosen one the hours of a restart do not count: 2049.341.
    heating: 2145.53095054, cooling: 671.540931793, hotWater: 927.018013212, pumps: 10.6863194464 + 7.71817943983, lighting: 2244.09515488, fans: 2133.705
  })
})
