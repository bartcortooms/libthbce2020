// Compile as a client against the built package's public declarations only.
import {
  withEnergyProfile, energyProfileOf, type EnergyProfile, withBbioProfile, bbioProfileOf, type BbioProfile, withComfortProfile, comfortProfileOf, type ComfortProfile, type DhCalculationBasis,
  type Shell, type ShellDrawing, type BbioFiling, exampleShell, exampleFloorCet, exampleVariableFlow, exampleLogs, exampleAirUnit, exampleCombi, exampleGasWater, exampleSolarWater, exampleExtractWater, type SolarWaterHeaterPeriod, compileShell, authorBioclimatic,
  exampleHouse, exampleFloorCooling, exampleGroundSource, exampleExtractHeatPump, exampleFloorPv, exampleDrawing, exampleAttic, examplePitched,
  exampleCollective, exampleBbioParts, simulateBbioParts, importRseeBuildings, importRseeParts, importRseeZones, type BbioPartsNeedsReport, type RseePartsCode, simulateBuildings, simulateZones, simulateGroups, simulateZonesOfGroups, type BuildingsReport, type ZonesOfGroupsReport, type ZonesReport, teachingClimate, siteOf, compile, tryCompile, exampleShading,
  prepareAirWaterHeating, type AirWaterHeatingProduct, type AirWaterHeatingResult, type HeatingPoint,
  checkLimits, studyDesigns, type HeatBudget, type MonthlyComfort, type BbioBayHour, type ComfortBayHour, type ComfortLedgerEntry,
  declaration, compileDeclaration, compileBioclimatic, bioclimaticDeclaration, simulate, prepare, compare,
  distancesToMaxima, explain, type Climate, type Study, type House, type Drawing, type Report,
  type StudyDeclaration, type BioclimaticDeclaration, type SimulationOptions, type StorageHour, type GasWaterHeaterHour, type AirWaterHeatingHour
  , importRseeOffice, type Declaration, type OfficeEquipment, type RseeOfficeCode, importRsee, inspectRsee, rseeResults, RseeImportError, exportRsee, RseeExportError, type RseeExport, type RseeExportNote, type RseeImport, type RseeInventory, type RseeFileResults, type RseeNote,
  houseCeilings, slabOnGround, buriedWall, hygieneFlows, dryAirDensity, departmentClimateZones, type HouseCeilingFacts,
  type HouseCeilings, type Ceiling, flatCeilings, type FlatCeilingFacts, type FlatCeilings, type RseeCeilings, type RseeMissingFact, type SlabOnGround, type GroundTransmittance, type BuriedWall, type WallDeclaration,
  type WetRoomInventory, type HygieneFlows
} from 'libthbce2020'
import { loadFast, type FastBbio, type FastCalculator, type FastRefusalCode } from 'libthbce2020/fast'

export async function inspectBbio(study: Study, profile: BbioProfile) {
  const report = await simulate(withBbioProfile(study, profile), { indicators: ['bbio'] })
  const selected: BbioProfile | undefined = bbioProfileOf(report)
  if (report.bbio?.status === 'computed') return { selected, rules: report.bbio.detail.comparison?.rules.map(rule => rule.changes) }
}

export async function inspectEnergy(study: Study, profile: EnergyProfile) {
  const report = await simulate(withEnergyProfile(study, profile), { indicators: ['finalEnergy', 'cep'] })
  const selected: EnergyProfile | undefined = energyProfileOf(report)
  if (report.finalEnergy?.status === 'computed') return { selected, rules: report.finalEnergy.detail.comparison?.rules.map(rule => rule.changes) }
}

export async function inspectComfort(study: Study, profile: ComfortProfile) {
  const report = await simulate(withComfortProfile(study, profile), { indicators: ['dh'], hours: [4000] })
  if (report.dh?.status !== 'computed' || !report.hours) return
  const basis: DhCalculationBasis = report.dh.detail.calculationBasis
  const selected: ComfortProfile | undefined = comfortProfileOf(report)
  return { profile: basis.profile, selected, solar: report.hours.comfort[0]?.solar.opaqueSolarW,
    tank: report.hours.comfort[0]?.heatPumpWaterHeater?.ambientC }
}

export function heating(point: HeatingPoint): AirWaterHeatingResult {
  const product: AirWaterHeatingProduct = exampleHouse('air-water').installation.hp.heating
  // @ts-expect-error An isolated operating point has no installed emitter to resolve.
  const emitter: AirWaterHeatingProduct['compressor']['emitterTypology'] = { kind: 'SOURCE_HEATING_EMITTER_TYPOLOGY' }
  void emitter
  return prepareAirWaterHeating(product).step(point)
}

export function readShell(input: Shell | ShellDrawing) {
  const climate = teachingClimate(siteOf(input))
  const expanded: BioclimaticDeclaration = authorBioclimatic(input)
  const model: Study = compileShell(input, climate)
  return { expanded, model }
}

export async function inspect() {
  const compact: Shell = exampleShell()
  compact.envelope.wall.uValue = 0.15
  const filing: BbioFiling = { applicability: 'ORDINARY_NEW_METROPOLITAN_RESIDENTIAL_FULL_R172_4',
    permitDepositDate: '2025-01-03', finishedAtticFloorAreaBelow1p8: 0 }
  compact.bbioFiling = filing
  readShell(compact)
  compile(compact, teachingClimate(siteOf(compact)))
  const example = exampleHouse('electric')
  example.envelope.wall.uValue = 0.15
  const site: Climate = teachingClimate(siteOf(example))
  const designs: Array<House | Drawing> = [example, exampleHouse('air-air'), exampleHouse('pellet'),
    exampleHouse('gas'), exampleHouse('electric-pv'), exampleHouse('double-flow'), exampleHouse('air-water'),
    exampleDrawing(), examplePitched(), exampleAttic(), exampleFloorCooling(), exampleFloorPv(), exampleFloorCet(), exampleLogs(), exampleAirUnit(), exampleCombi(), exampleGasWater(), exampleSolarWater(), exampleExtractWater(), exampleVariableFlow(), exampleGroundSource(), exampleExtractHeatPump()]
  const studies: Study[] = designs.map(d => compile(d, site))
  const first = studies[0]!
  const full: StudyDeclaration = declaration(first)
  const shell: BioclimaticDeclaration = bioclimaticDeclaration(first)
  const options = { indicators: ['bbio', 'dh', 'finalEnergy', 'cep', 'cepNr'], hours: [0, 7], ledger: true, heatBudget: true } satisfies SimulationOptions
  const report: Report = await simulate(compileDeclaration(full, site), options)
  const month: MonthlyComfort | undefined = report.months[0]?.comfort
  const peak: number | undefined = month?.peak?.hour
  const airWater: AirWaterHeatingHour | undefined = report.hours.energy[0]?.airWater
  const gasC: GasWaterHeaterHour | undefined = report.hours.energy[0]?.gasWaterHeater
  const gasD: GasWaterHeaterHour | undefined = report.hours.comfort[0]?.gasWaterHeater
  const sun: SolarWaterHeaterPeriod | undefined = report.finalEnergy?.status === 'computed' ? report.finalEnergy.detail.annual.solarWaterHeater : undefined
  const storage: StorageHour | undefined = report.hours.energy[0]?.storage
  const comfortLine: ComfortLedgerEntry | undefined = report.hours.comfortLedger?.[0]
  const next = await simulate(compileBioclimatic(shell, site))
  const delta: number | undefined = compare(report, next).changes.bbio?.delta
  const distance: number | undefined = distancesToMaxima(report).cep?.headroom
  const group = report.hours.bbio[0]?.groups[0]
  const comfortBay: ComfortBayHour | undefined = report.hours.comfort[0]?.bays[0]
  const bay: BbioBayHour | undefined = group?.bays[0]
  const budget: HeatBudget | undefined = report.heatBudget
  const comparison = studyDesigns({ label: 'Electric', input: example }, [{ label: 'Roller', input: exampleShading() }], site)
  for await (const choice of comparison) {
    if (choice.kind !== 'invalid') checkLimits(choice.report)
  }
  if (group?.replay === 'kernel') prepare(group.model).step(group, group.inputs)
  if (report.bbio?.status === 'computed') {
    const unit: 'points' = report.bbio.unit
    const points: number = report.bbio.value
    if (points > 0 && unit === 'points') explain(report, 'bbio')
  } else if (report.bbio?.status === 'unsupported') {
    report.bbio.reasons.map(reason => reason.inputPaths)
  }
  const input = tryCompile(example, site)
  if (input.status === 'invalid') return input.issues.map(issue => issue.path)
  const collective = exampleCollective()
  const building = exampleBbioParts()
  const annual = await simulate(compileBioclimatic(collective, teachingClimate(siteOf(collective))))
  const parts = await simulateBbioParts(building, teachingClimate(siteOf(building.parts[0]!.declaration)))
  return { delta, distance, annual, parts, bay, comfortBay, comfortLine, budget, storage, airWater, gasC, gasD, peak, sun }
}

export async function openParts(xml: string, climate: Climate): Promise<{ bbio: BbioPartsNeedsReport, reasons: RseePartsCode[] }> {
  const { bbio, homes, blockers } = importRseeParts(xml), report = await simulateBbioParts(bbio, climate)
  // @ts-expect-error Without the operands of a maximum the report has none.
  void report.reportedMaxBbio
  for (const { groups, options } of homes.zones) await simulateGroups(groups.flatMap(({ declaration: own }) => own ? [compileDeclaration(own, climate)] : []), options)
  return { bbio: report, reasons: blockers.map(({ code }) => code) }
}

export async function openZones(xml: string, climate: Climate): Promise<{ dh: (number | undefined)[], cep?: ZonesReport['cep'] }> {
  const { zones } = importRseeZones(xml), report = await simulateZones(zones.flatMap(({ declaration: own }) => own ? [compileDeclaration(own, climate)] : []))
  return { dh: report.zones.map(({ dh }) => dh?.status === 'computed' ? dh.value : undefined), cep: report.cep }
}

export async function openGroups(zones: readonly (readonly StudyDeclaration[])[], climate: Climate): Promise<ZonesOfGroupsReport> {
  return simulateZonesOfGroups(zones.map(groups => ({ groups: groups.map(own => compileDeclaration(own, climate)) })), { indicators: ['dh', 'cep'] })
}

export async function openBuildings(xml: string, climate: Climate): Promise<BuildingsReport> {
  const { buildings } = importRseeBuildings(xml, { building: 0 })
  return simulateBuildings(buildings.map(({ zones }) => zones.flatMap(({ declaration: own }) => own ? [compileDeclaration(own, climate)] : [])), { indicators: ['cep'] })
}

export function openStudy(xml: string): { study: RseeImport, file?: RseeFileResults, lines: RseeNote[] } | string {
  const inventory: RseeInventory = inspectRsee(xml)
  const house = inventory.buildings.find(item => item.importable)
  if (!house) return inventory.buildings[0]?.refusal?.code ?? 'INVALID_FILE'
  try {
    const study = importRsee(xml, { building: house.position, site: { latitude: 47, longitude: 2 } })
    const declaration: BioclimaticDeclaration = study.declaration
    void declaration
    const file = rseeResults(xml, house.position)
    return { study, ...(file ? { file } : {}), lines: [...study.report.approximated, ...study.report.dropped] }
  } catch (error) {
    if (error instanceof RseeImportError) return error.code
    throw error
  }
}

export function openOffice(xml: string): Declaration<OfficeEquipment> | readonly RseeOfficeCode[] {
  const { declaration, blockers } = importRseeOffice(xml)
  return declaration?.officeEquipment ?? blockers.map(({ code }) => code)
}

export function writeStudy(input: BioclimaticDeclaration): { xml: string, left: readonly RseeExportNote[] } | string {
  try {
    const { xml, report }: RseeExport = exportRsee(input)
    return { xml, left: report.omitted }
  } catch (error) {
    if (error instanceof RseeExportError) return error.path
    throw error
  }
}

export function describeBuilding(input: BioclimaticDeclaration, house: House) {
  const { envelope, zones } = input.building
  const group = zones[0]!.groups[0]!
  const floor: Pick<SlabOnGround, 'wallThickness' | 'effectiveFloorResistance' | 'surfaceConditions'> = {
    wallThickness: 0.35, effectiveFloorResistance: 3, surfaceConditions: { kind: 'CONVENTIONAL', heatFlow: 'DOWNWARD' } }
  const slab: GroundTransmittance = slabOnGround({ ...floor, area: 100, perimeter: 40, soilConductivity: 2, insulation: { kind: 'CONTINUOUS' } })
  envelope.floors[0]!.uValue = slab.uValue
  const buried: BuriedWall = { id: 'garden', name: 'Garden', groupId: group.id, area: 10, orientation: 'N', soilConductivity: 2,
    depth: 1, floor, wall: { layerResistance: 3, surfaceConditions: { kind: 'CONVENTIONAL' } } }
  const wall: WallDeclaration = buriedWall(buried)
  envelope.walls.push(wall)
  const rooms: WetRoomInventory = { numberOfMainRooms: 4, numberOfBathroomsWithWc: 0, numberOfBathroomsWithoutWc: 1,
    numberOfOtherWetRooms: 0, numberOfSeparateWcs: 1 }
  const flows: HygieneFlows = hygieneFlows(rooms)
  group.residentialBbioVentilationSystems = [{ systemId: 'vmc', groupId: group.id, hygieneFlow: flows.weighted }]
  const density: number = dryAirDensity(19)
  if (!house.limits) return { density }
  const facts: HouseCeilingFacts = { ...house.limits.maxima, permitDepositDate: '2026-09-01', climateZone: departmentClimateZones['18']!,
    altitude: 120, habitableArea: 76, noiseZone: 'BR1', airConditioned: false }
  const ceilings: HouseCeilings = houseCeilings(facts)
  const ic: Ceiling<'kgCO2e/m²', unknown> = ceilings.icEnergie
  const block: FlatCeilingFacts = { permitDepositDate: '2025-06-01', climateZone: 'H2b', altitude: 120, habitableArea: 1800, dwellings: 30, airConditioned: false,
    applicability: facts.applicability, constraint: facts.constraint, heatNetwork: 'NONE', zones: [{ habitableArea: 600, dwellings: 10 }, { habitableArea: 1200, dwellings: 20 }] }
  const flats: FlatCeilings = flatCeilings(block), total: number = flats.cep.coefficients.surfaceTot
  const read = (found: RseeCeilings): number | readonly RseeMissingFact[] => found.maxima ? found.maxima.cepNr.maximum : found.missing
  return { density, bbio: ceilings.bbio.maximum, ic: ic.maximum, total, read }
}

export async function quickBbio(study: Study): Promise<number | undefined> {
  const fast: FastCalculator = await loadFast(new URL('https://example.org/thbce.wasm'))
  const answer = fast.bbio(study)
  if (answer.refused === undefined) {
    const { bbio, heatingNeeds, coolingNeeds, lightingNeeds }: FastBbio = answer
    return Math.max(bbio, heatingNeeds + coolingNeeds + lightingNeeds)
  }
  const code: FastRefusalCode = answer.refused
  const report = await simulate(study, { indicators: ['bbio'] })
  return report.bbio?.status === 'computed' && code !== 'RULE' ? report.bbio.value : undefined
}
