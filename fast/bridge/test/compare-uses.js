// The fast Bbio, DH and Cep of several uses on one boiler or heat network, beside the library. All buildings are invented.
//
//   node fast/bridge/test/compare-uses.js [word] [closest]     `word` takes only the buildings with it in their name, such as `wood`, `outside` or `lift`. `closest`: with the rules closest to official results
import { pathToFileURL } from 'node:url'
import { onHeatNetwork, onWood } from '../../../tests/flats-fixture.js'
import { climate, flats, homes, photovoltaic, plantIn, school, use } from '../../../tests/uses-on-plant-fixture.js'
import { T, fast } from './compare.js'

const USES = { 3: 'offices', 5: 'school', 26: 'canteen' }, SIZES = { 3: 1, 5: 1, 26: 0.5 }
/** Windows that open make the smallest difference grow (AMB-217). */
function shut({ building, installation }) {
  for (const window of building.envelope.windows) window.aouvMaxFraction = 0
  if (!installation) return
  const { dh, thc } = installation.house
  dh.bayOpenings = thc.bayOpenings = 'NONE'
  thc.initialCheckpoint.state.openingStates = []
}
/** Cuts a study of rooms in two groups, each with half of it. */
function halves(of, options) {
  return [0, 1].map(half => school(of, { ...options, factor: options.factor / 2, edit: study => {
    options.edit(study)
    const own = JSON.parse(JSON.stringify(study).replaceAll(`"group-${options.id}"`, `"group-${options.id}-${half}"`))
    Object.assign(study, own)
  } }))
}
const LIFT = { id: 'lift', kind: 'GEARLESS', loadKg: 630, speedMPerS: 1, travelM: 12, floors: 4, balance: 'DEFAULT', standby: { powerW: 150, first: { dropW: 60, afterS: 600 } } }

const PARKS = { projectReferenceAreaM2: 900, parks: [{ id: 'park', position: 'INTERIOR', use: 'OFFICES', places: 20, levels: 1, lighting: { installedPowerW: 'DEFAULT', presenceDetection: 'NONE', whenClosed: 'OFF' }, ventilation: 'NONE' }] }
const COIL = { flowControl: 'CONSTANT_INTERMITTENT', pumpControl: 'CONSTANT_SPEED', pumpPowerW: 50, temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 50 }, designDropK: 10, nominalFlowM3PerHour: 1 }
const ZONE = 'zone-flats'

/** The flats on the plant that `building` describes, as in `usesOf`. */
function flatsOn({ kind, outside, small, water, open, panels, parks, connection, tank }, profile) {
  return homes({ profile: profile === 'published' ? undefined : profile, connection, withTank: tank, edit: study => {
    ({ wood: onWood, network: onHeatNetwork })[kind]?.(study)
    const { installation } = plantIn(study), { generator } = installation, uses = study.installation.house.thc.installedUses
    if (outside) { generator.location = 'UNHEATED'; installation.unheatedBufferFactor = 0.6 }
    if (small) for (const name of ['nominalPower', 'intermediatePower']) if (generator[name]) generator[name] *= small
    if (water) installation.generationControl = { ...installation.generationControl, kind: 'CONSTANT', constantWaterC: water }
    if (!open) shut(study)
    if (parks) Object.assign(uses, { parkingLighting: 'CAR_PARK', carParks: PARKS })
    if (panels) { study.installation.components.push({ id: 'photovoltaic', kind: 'BUILDING_PHOTOVOLTAIC', installation: { ...photovoltaic, homes: flats } }); study.installation.services.LOCAL_PRODUCTION = 'photovoltaic' }
    Object.assign(study, JSON.parse(JSON.stringify(study).replaceAll(`"${study.building.zones[0].id}"`, `"${ZONE}"`)))
  } })
}
/** What the rooms of another use declare. */
function equip({ officeEquipment: own }, of, { water, panels, parks, coil }, lifts) {
  if (own.heating.radiators) own.heating.bufferFactor = plantIn(of).installation.unheatedBufferFactor
  if (water) own.heating.constantWaterC = water
  Object.assign(own, { ...(panels && { photovoltaic }), ...(parks && { carParks: PARKS }), ...(lifts && { lifts }) })
  if (!coil) return
  own.ventilation.unit.preheating = { outdoorBelowC: 15, supplyC: 19 }
  Object.assign(own.heating, { airUnit: COIL, sharedPipes: { heatedLengthM: 20, heatedLinearUWattsPerMK: 0.3, unheatedLengthM: 10, unheatedLinearUWattsPerMK: 0.4, bufferThermalCoefficient: 0.7, pumpControl: 'CONSTANT_SPEED', pumpPowerW: 30 } })
}
/** The uses of a building. `small`: the part of its power that the plant has. `without`: uses with their heat from it, and not their hot water. `apart`: uses with equipment of their own. `inGroups`: a use in two groups. `coil`: warm water for the fresh air of the others, and shared pipes. */
export function usesOf(building, profile = 'published') {
  const { kind, usages = [5], without = [], apart = [], inGroups, lift, noHomes, open } = building, of = flatsOn(building, profile)
  const optionsOf = (usage, lifts) => ({ usage, id: USES[usage], factor: SIZES[usage], sharedAs: !apart.includes(usage), hotWater: kind !== 'network' && !without.includes(usage), edit: study => { equip(study, of, building, lifts); if (!open) shut(study) } })
  const { numberOfDwellings, averageDwellingArea } = of.building.zones[0].dwellingInfo, zones = [...(noHomes ? [] : [{ id: ZONE, numberOfDwellings, averageDwellingArea }]), ...usages.map(usage => ({ id: 'zone-' + USES[usage], usage, areaM2: school(of, optionsOf(usage)).building.zones[0].groups[0].area }))]
  const lifts = lift && { zones, lifts: [{ ...LIFT, zones: zones.map(({ id }) => id) }] }
  if (lift) Object.assign(of.installation.house.thc.installedUses, { occupantMobility: 'LIFTS', lifts })
  const roomsOf = usage => (inGroups === usage ? halves(of, optionsOf(usage, lifts)) : [school(of, optionsOf(usage, lifts))]).map(own => T.compileBioclimatic(own, climate))
  return [...(noHomes ? [] : [use('homes', T.compileDeclaration(of, climate))]), ...usages.map(usage => ({ id: USES[usage], zones: [{ groups: roomsOf(usage) }] }))]
}
export const BUILDINGS = [
  ...['gas', 'wood'].flatMap(kind => [{ kind }, { kind, tank: true }, { kind, tank: true, outside: true, connection: 'PERMANENT' }, { kind, tank: true, without: [5] }, { kind, tank: true, small: 0.15 }]),
  { kind: 'network' }, { kind: 'network', outside: true, connection: 'PERMANENT' }, { kind: 'network', small: 0.1 }, { kind: 'network', tank: true, usages: [3, 26] },
  { usages: [3] }, { usages: [3, 5, 26], tank: true }, { usages: [3, 5, 26], tank: true, connection: 'PERMANENT' }, { usages: [5, 26], noHomes: true, tank: true }, { usages: [5, 26], noHomes: true, kind: 'network', outside: true },
  { usages: [5, 26], tank: true, apart: [26] }, { usages: [3], inGroups: 3, tank: true }, { water: 60 },
  { lift: true }, { panels: true }, { lift: true, panels: true, usages: [3, 26], tank: true }, { lift: true, panels: true, usages: [5, 26], tank: true, apart: [26] }, { parks: true, usages: [3, 26] }, { without: [5] }, { coil: true, usages: [3, 26], tank: true }, { open: true, tank: true }]
export const nameOf = ({ usages = [5], without = [], apart = [], ...rest }) => [rest.kind ?? 'gas', rest.outside ? 'outside' : 'inside', rest.connection, rest.small && 'too small', rest.water && 'constant water', ...['tank', 'lift', 'panels', 'parks', 'coil', 'open'].filter(name => rest[name]),
  (rest.noHomes ? '' : 'homes + ') + usages.map(usage => USES[usage]).join(' + '), rest.inGroups && 'two groups', without.length && 'own hot water', apart.length && 'canteen apart'].filter(Boolean).join(', ')

/** The largest difference in the DH of a group in degree hours, and in the Cep of a use and of the building. */
export async function compareUses(building, profile) {
  const uses = usesOf(building, profile)
  let dh, cep
  const begun = performance.now()
  try { dh = fast.dhUses(uses); cep = fast.cepUses(uses) } catch (error) { return { refused: error.code ?? 'ERROR', reason: error.message, stack: error.code ? undefined : error.stack } }
  const ms = performance.now() - begun, report = await T.simulateUses(uses, { indicators: ['dh', 'finalEnergy', 'cep', 'cepNr'] })
  if (report.cep.status !== 'computed') return { library: JSON.stringify(report.cep).slice(0, 300) }
  const studies = uses.flatMap(({ zones }) => zones.flatMap(({ groups }) => groups)), needs = []
  for (const study of studies) needs.push(Math.abs(fast.bbio(study).bbio - (await T.simulate(study, { indicators: ['bbio'] })).bbio.value))
  const dhs = all => all.uses.flatMap(({ zones }) => zones.flatMap(({ groups }) => groups.map(({ dh: own }) => own.value ?? own))), off = (ours, theirs) => Math.max(...ours.map((value, i) => Math.abs(value - theirs[i])))
  const ceps = all => [all, ...all.uses].map(({ cep: own }) => own.value ?? own), nrs = all => [all, ...all.uses].map(({ cepNr: own }) => own.value ?? own)
  return { bbio: Math.max(...needs), dh: off(dhs(dh), dhs(report)), dhInCep: off(dhs(cep), dhs(report)), cep: off(ceps(cep), ceps(report)), cepNr: off(nrs(cep), nrs(report)), values: [dhs(report), ceps(report)].map(all => all.map(value => Number(value.toFixed(3)))), ours: ceps(cep).map(value => Number(value.toFixed(3))), ms: Math.round(ms) }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [, , word = '', profile = 'published'] = process.argv
  for (const building of BUILDINGS.filter(building => nameOf(building).includes(word))) console.log(nameOf(building), JSON.stringify(await compareUses(building, profile).catch(error => ({ error: error.message }))))
}
