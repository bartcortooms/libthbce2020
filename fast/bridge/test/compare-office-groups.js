// Offices, schools and higher education in two to four groups that share the air of one zone, each with ventilation, heaters and tanks of its own, beside the library.
//
//   npm run fast:compare-office-groups -- [first seed] [number]
import { equipment, groupId } from '../../../tests/office-of-the-specification.js'
import { fast, T } from './compare.js'
import { randomOffices, withCircuits, withNetwork, withUnits } from './compare-cep-buildings.js'
import { withRecirculation } from './compare-dh-buildings.js'
import { yearsAt } from './compare-dh.js'
import { dice } from './random-house.js'

const panels = { kind: 'BUILDING_PHOTOVOLTAIC', attribution: 'BUILDING_SUPPORTED', gridConnection: 'GRID_CONNECTED', buildingPermit: 'IN_BUILDING_PERMIT',
  fields: [{ fieldId: 'roof', moduleKind: 'PHOTOVOLTAIC_MODULES', technology: 'MONOCRYSTALLINE_SILICON', moduleCount: 40, peakPower: { status: 'CERTIFIED', valueW: 400 }, temperatureCoefficient: { status: 'CERTIFIED', perKelvin: 0.004 },
    noct: { status: 'CERTIFIED', valueC: 45 }, moduleSunlitAreaM2: 1.9, rearConfinement: 'FREE_BACK', tiltDeg: 10, azimuthDeg: 0, farMasks: { kind: 'NO_FAR_MASK', source: 'invented' },
    inverter: { inverterId: 'one', acNominalPower: { kind: 'SOURCE_DEFAULT' }, efficiency: { kind: 'NO_INFORMATION' } } }] }
const kinds = [randomOffices, withUnits, withCircuits, withNetwork, seed => randomOffices(seed, withRecirculation)]
/** One study for each group. The use follows from the seed: twice offices, and then the three kinds of teaching. */
export function officeGroups(seed) {
  const { chance, between, whole } = dice(seed + 12e6), count = whole(2, 4)
  // `randomPart` takes the use from its seed, and other tens of it give another office of that use.
  const declared = Array.from({ length: count }, (_, i) => JSON.parse(JSON.stringify(kinds[whole(0, kinds.length - 1)](seed + 5 * (100 * (i + 1) + whole(0, 19)))).replaceAll(`"${groupId}"`, `"part-${i}"`)))
  const [first] = declared, { lifts, carParks } = first.officeEquipment, photovoltaic = chance(0.3) ? panels : undefined
  // Larger than all groups together.
  if (carParks) carParks.projectReferenceAreaM2 *= 8
  declared.forEach(({ building, officeEquipment, dhFiling }, i) => {
    const [{ groups: [group] }] = building.zones, size = between(0.7, 1.6)
    group.area *= size; group.volume *= size; building.regulatoryReferenceSurface.value = group.area
    // In the middle of the zone: only the floor touches the ground.
    if (i > 0 && chance(0.2)) {
      for (const name of ['walls', 'roofs', 'windows', 'linearThermalBridges']) building.envelope[name] = []
      delete officeEquipment.automaticWindows
    }
    for (const [name, value] of Object.entries({ lifts, carParks, photovoltaic })) if (value === undefined) delete officeEquipment[name]; else officeEquipment[name] = value
    // The tanks of a project without hot water serve the whole building.
    if (officeEquipment.hotWater.kind === 'NONE_IN_THE_PROJECT') officeEquipment.hotWater = structuredClone(equipment.hotWater)
    dhFiling.permitDepositDate = first.dhFiling.permitDepositDate
  })
  return { declared, ...(chance(0.3) ? { options: { hall: { groupId: 'part-1' } } } : {}) }
}
/** Each gives a name, and the studies by a profile. */
async function* zones(from = 0, number = 5) {
  for (let seed = +from; seed < +from + +number; seed++) {
    const { declared, options } = officeGroups(seed), climate = await yearsAt(declared[0])
    yield [`${seed}, use ${declared[0].building.zones[0].usage}`, profile => ({ options, studies: declared.map(study => T.compileBioclimatic({ ...study, officeEquipment: { ...study.officeEquipment, comfortProfile: profile, energyProfile: profile } }, climate)) })]
  }
}
const tried = ask => { try { return ask() } catch (error) { if (error.code === undefined) throw error; return { refused: error.code, where: error.where ?? error.message } } }

if (process.argv[1] === new URL(import.meta.url).pathname) for await (const [name, by] of zones(...process.argv.slice(2))) for (const profile of ['published', 'closest']) {
  const { studies, options } = by(profile), dh = tried(() => fast.dhGroups(studies, options)), cep = tried(() => fast.cepGroups(studies, options))
  const library = await T.simulateGroups(studies, { ...options, indicators: ['dh', 'cep', 'cepNr'] }), apart = (value, of) => value - (of.value ?? NaN)
  console.log(JSON.stringify({ name, profile, groups: studies.length, hall: options !== undefined,
    dh: dh.refused ? dh : dh.groups.map((group, i) => apart(group.dh, library.groups[i].dh)), cep: cep.refused ? cep : apart(cep.cep, library.cep), cepNr: cep.refused ? undefined : apart(cep.cepNr, library.cepNr) }))
}
