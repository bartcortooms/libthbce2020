// Offices, schools and higher education in two to four groups that share the air of one zone, most with ventilation, heaters and tanks of their own, beside the library.
// With `shared` some of them have a ventilation unit, electric heaters or a tank together.
//
//   npm run fast:compare-office-groups -- [first seed] [number] [shared]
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
const isPlain = unit => unit !== undefined && unit !== 'NONE' && ['preheating', 'frostProtection', 'precooling'].every(name => unit[name] === undefined)
const kindsOf = all => [all.some(({ ventilation: { unit } }) => unit.sharedAs) && 'unit', all.some(({ heating }) => heating.sharedAs) && 'heaters', all.some(({ heating }) => heating.heaters?.some(({ sharedAs }) => sharedAs)) && 'heaters beside a machine', all.some(({ hotWater }) => hotWater.sharedAs) ? all.find(({ hotWater }) => hotWater.sharedAs).hotWater.count + ' tanks' : all.every(({ hotWater }) => hotWater.kind === 'NONE_IN_THE_PROJECT') && 'assumed tank'].filter(Boolean)
/** The same zones with equipment for several of their groups: always at least one kind. */
export function sharedGroups(seed) {
  const zone = officeGroups(seed), { declared } = zone, { chance, between, one, whole } = dice(seed + 13e6), all = declared.map(({ officeEquipment }) => officeEquipment), copy = value => structuredClone(value)
  const first = one(['unit', 'heaters', 'tank']), kinds = new Set([first, ...['unit', 'heaters', 'tank'].filter(() => chance(0.5))])
  const some = list => list.length > 2 && chance(0.5) ? list.slice(1) : list, scaled = (side, size) => ({ ducts: { ...side.ducts, resistanceM2KPerW: side.ducts.resistanceM2KPerW * between(0.5, 2) },
    terminals: side.terminals.map(terminal => Object.fromEntries(Object.entries(terminal).map(([name, value]) => [name, /[fF]low/.test(name) && typeof value === 'number' ? size * value : value]))) })
  const unit = all.map(({ ventilation }) => ventilation.unit).find(isPlain), free = all.filter(({ heating }) => heating.airUnit === undefined)
  if (kinds.has('unit') && unit && free.length > 1) for (const own of some(free)) own.ventilation = { ...own.ventilation, unit: { ...copy(unit), sharedAs: 'air', supply: scaled(copy(unit.supply), between(0.3, 0.8)), extract: scaled(copy(unit.extract), between(0.3, 0.8)) } }
  if (kinds.has('heaters')) {
    const nominalPowerW = one([40, 15]) * declared.reduce((sum, { building }) => sum + building.zones[0].groups[0].area, 0), { heatingEmitter } = randomOffices(seed - seed % 3).officeEquipment.heating.kind === 'ELECTRIC' ? randomOffices(seed - seed % 3).officeEquipment : equipment
    for (const study of some(declared.filter(({ officeEquipment: { heating } }) => heating.airUnit === undefined))) {
      const { heating: own } = study.officeEquipment
      if (own.kind === 'REVERSIBLE_AIR_TO_AIR' && chance(0.7)) { own.heaters = [...own.heaters ?? [], { servedAreaRatio: between(0.05, 0.3), nominalPowerW, sharedAs: 'heaters', ...equipment.heatingEmitter }]; continue }
      Object.assign(study.officeEquipment, { heating: { kind: 'ELECTRIC', restart: one(['FIXED_CLOCK', 'CLOCK_WITH_ROOM_CONTROL', 'OPTIMIZER']), nominalPowerW, sharedAs: 'heaters' }, heatingEmitter: copy(heatingEmitter) })
      study.building.zones[0].isCooled = false
      if (study.officeEquipment.hotWater.kind === 'TANK_OF_THE_MACHINE') study.officeEquipment.hotWater = copy(equipment.hotWater)
    }
    const on = all.flatMap(({ heating }) => [heating, ...heating.heaters ?? []]).filter(({ sharedAs }) => sharedAs)
    if (on.length === 1) delete on[0].sharedAs
  }
  if (kinds.has('tank')) {
    const { hotWater } = all.find(own => own.hotWater.kind === 'ELECTRIC_TANKS'), count = one([1, 2, 3])
    const areaM2 = declared.reduce((sum, { building }) => sum + building.zones[0].groups[0].area, 0), storeys = whole(1, 3), storeyAreasM2 = Array(storeys).fill(areaM2 / storeys)
    if (chance(0.4)) for (const own of all) own.hotWater = { kind: 'NONE_IN_THE_PROJECT', storeyAreasM2 }
    else for (const own of some(all)) own.hotWater = { ...copy(hotWater), count, sharedAs: 'tank', needAreaM2: between(50, 300), pipes: { ...copy(hotWater.pipes), lengthM: one(['DEFAULT', 12]) } }
  }
  return { ...zone, shared: kindsOf(all) }
}
/** Each gives a name, and the studies by a profile. */
async function* zones(from = 0, number = 5, kind) {
  for (let seed = +from; seed < +from + +number; seed++) {
    const { declared, options, shared = [] } = (kind === 'shared' ? sharedGroups : officeGroups)(seed), climate = await yearsAt(declared[0])
    yield [[seed, 'use ' + declared[0].building.zones[0].usage, ...shared].join(', '), profile => ({ options, studies: declared.map(study => T.compileBioclimatic({ ...study, officeEquipment: { ...study.officeEquipment, comfortProfile: profile, energyProfile: profile } }, climate)) })]
  }
}
const tried = ask => { try { return ask() } catch (error) { if (error.code === undefined) throw error; return { refused: error.code, where: error.where ?? error.message } } }

if (process.argv[1] === new URL(import.meta.url).pathname) for await (const [name, by] of zones(...process.argv.slice(2))) for (const profile of ['published', 'closest']) {
  const { studies, options } = by(profile), dh = tried(() => fast.dhGroups(studies, options)), cep = tried(() => fast.cepGroups(studies, options))
  const library = await T.simulateGroups(studies, { ...options, indicators: ['dh', 'cep', 'cepNr'] }), apart = (value, of) => value - (of.value ?? NaN)
  console.log(JSON.stringify({ name, profile, groups: studies.length, hall: options !== undefined,
    dh: dh.refused ? dh : dh.groups.map((group, i) => apart(group.dh, library.groups[i].dh)), cep: cep.refused ? cep : apart(cep.cep, library.cep), cepNr: cep.refused ? undefined : apart(cep.cepNr, library.cepNr), ...(library.cep?.value === undefined ? { library: JSON.stringify(library.cep).slice(0, 250) } : {}) }))
}
