#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { basename } from 'node:path'
import { readFile } from 'node:fs/promises'
import {
  exampleHouse, exampleSystems, exampleDrawing, exampleShell, siteOf, teachingClimate, loadClimate, compile,
  compileDeclaration, compileBioclimatic, declaration, bioclimaticDeclaration, simulate, indicators,
  examplePitched, exampleVariableFlow, exampleShading, exampleLogs, exampleAirUnit, exampleCombi, exampleGasWater, exampleSolarWater, exampleExtractWater, exampleAttic, exampleCollective, exampleFloorCet, exampleFloorPv, exampleFloorCooling, exampleGroundSource, exampleGroundCooling, exampleBbioParts,
  simulateBbioParts, studyDesigns, distancesToMaxima, withComfortProfile, withBbioProfile, comfortProfileOf, version
} from 'libthbce2020'

const examples = {
  shell: exampleShell,
  drawing: exampleDrawing,
  'variable-flow': exampleVariableFlow,
  logs: exampleLogs,
  'air-unit': exampleAirUnit,
  combi: exampleCombi,
  'gas-water': exampleGasWater,
  'solar-water': exampleSolarWater,
  'extract-water': exampleExtractWater,
  shutters: exampleShading,
  pitched: examplePitched,
  attic: exampleAttic,
  collective: exampleCollective,
  'floor-cooling': exampleFloorCooling,
  'ground-source': exampleGroundSource,
  'ground-cooling': exampleGroundCooling,
  'floor-pv': exampleFloorPv,
  'floor-cet': exampleFloorCet,
  parts: exampleBbioParts
}

const usage = `libthbce2020 ${version} · independent residential study

  node bin/study.js --example electric
  node bin/study.js --example double-flow --only dh --comfort-profile hypotheses:opaque-sun
  node bin/study.js --example shell --format input > shell.json
  node bin/study.js --example drawing --format input > plan.json
  node bin/study.js --input plan.json --teaching --only bbio --hours 0,4320 --format json
  node bin/study.js --input house.json --th-bc year.csv --th-d comfort.csv --format monthly
  node bin/study.js --input house.json --teaching --compare better.json --compare another.json

Choose --example (${[...exampleSystems, ...Object.keys(examples)].join(', ')}) or --input FILE.
Provide --th-bc FILE and/or --th-d FILE for local conventional weather.
Use --bbio-only for a Th-BC file without cold water. Only examples imply --teaching.
--only bbio,dh,finalEnergy,cep,cepNr    Choose annual measures
--comfort-profile PROFILE             Choose published (default) or our own hypotheses for DH and Cep
                                       hypotheses:opaque-sun
                                       hypotheses:opaque-sun+bridge-sun
                                       hypotheses:opaque-sun+bridge-sun+vent-air+tank-room
                                       hypotheses:air-between-storeys
                                       hypotheses:opaque-sun+bridge-sun+air-between-storeys
                                       hypotheses:windows
                                       hypotheses:opaque-sun+bridge-sun+windows
                                       They are not in the method and prove nothing about any other tool.
--bbio-profile PROFILE                Choose published (default) or our own hypotheses for Bbio
                                       hypotheses:windows-all-year
                                       hypotheses:bridge-sun
                                       hypotheses:windows-all-year+bridge-sun
                                       hypotheses:air-between-storeys
--hours 0,1,8759  or  --hours all        Select zero-based UTC observations
--ledger                               Add signed, cited Th-B and Th-D heat flows to the selected JSON hours
--heat-budget                          Add Th-B monthly and annual heat flows to a JSON report
--compare FILE                         Compare another house, shell or drawing on the same weather.
                                       Repeat for a shortlist. Use summary or jsonl format.
--format summary|input|expanded|json|monthly|hourly
  Monthly and hourly give CSV with units in the headings. Unavailable cells are empty.
  Parts support Bbio in summary, input, monthly and json formats.
  JSON includes diagnostic details. Expanded declarations exclude the weather files.
  A noncomputed requested indicator gives exit code 2. Invalid input gives exit code 1.`

const string = { type: 'string' }, flag = { type: 'boolean' }
const read = path => readFile(path, 'utf8')

async function csv(path) {
  return { csv: await read(path), id: basename(path), source: 'Local CSV supplied on the command line' }
}

async function climateFor(options, location) {
  const bc = options['th-bc'], d = options['th-d']
  if (options['bbio-only'] && !bc) throw new Error('--bbio-only requires --th-bc.')
  if (bc || d) {
    if (options.teaching) throw new Error('Choose local files or --teaching.')
    return loadClimate({ location,
      ...(bc ? { thBC: { ...await csv(bc), bbioOnly: options['bbio-only'] === true } } : {}),
      ...(d ? { thD: await csv(d) } : {})
    })
  }
  if (!options.example && !options.teaching) throw new Error('Provide weather files or explicitly select --teaching.')
  return teachingClimate(location)
}

function printProfile(report) {
  const { bbio, dh, cep, cepNr } = report
  if (bbio?.detail?.comparison) printRules('Bbio', bbio.detail.comparison)
  const basis = [dh?.detail, cep?.detail?.rawDh, cepNr?.detail?.rawDh].find(year => year?.calculationBasis)?.calculationBasis
  if (basis === undefined) return
  if (basis.kind === 'PUBLISHED_METHOD') return console.log('Th-D · published method')
  printRules('Th-D', basis)
}

function printRules(calculation, basis) {
  console.log(calculation + ' · ' + basis.profile + ' · our own hypotheses, not in the published method, no proof about any other tool')
  for (const rule of basis.rules) {
    console.log('  Our hypothesis · ' + rule.changes)
    console.log('    Published · ' + rule.published + ' ' + rule.source + '. Applies to: ' + rule.appliesTo + '.')
  }
}

function summary(report) {
  const limits = distancesToMaxima(report)
  console.log(report.id + ' · ' + report.climate.kind + ' weather · ' + report.climate.location.zone)
  printProfile(report)
  for (const key of indicators) {
    const reading = report[key]
    if (reading?.status !== 'computed') continue
    const limit = limits[key]
    console.log(key.padEnd(12) + reading.value.toFixed(3) + ' ' + reading.unit +
      (limit ? '   raw maximum ' + limit.maximum.toFixed(3) : ''))
  }
  console.log('Independent calculation for study. See JSON for assumptions and diagnostics.')
}

function csvMonths(report) {
  const profile = comfortProfileOf(report)
  console.log('month,bbioHeatingKWh,bbioCoolingKWh,bbioLightingKWh,degreeHours,importedKWh,consumedKWh,electricityKWh,gasKWh,woodKWh,productionKWh,exportedKWh,roomHeatingWh,floorBackLossWh,emitterRequestWh,comfortProfile,' +
    'occupiedAdaptiveHours,hoursAtOrAboveComfort,hoursAtOrAboveComfortPlusOneDegree,hoursAtOrAboveComfortPlusTwoDegrees,' +
    'peakUtcHour,peakLegalHour,peakOperativeC,peakComfortC,peakExcessK,longestEpisodeFirstUtcHour,longestEpisodeLastUtcHour,longestEpisodeDegreeHours')
  for (const { month, bbio, dh, comfort, finalEnergy: e } of report.months) {
    const peak = comfort?.peak
    const episode = comfort?.longestEpisode
    console.log([month, bbio?.heatingKWh, bbio?.coolingKWh, bbio?.lightingKWh, dh, e?.importedKWh, e?.consumedKWh,
      e?.electricityKWh, e?.gasKWh, e?.woodKWh, e?.productionKWh, e?.exportedKWh,
      e?.heatingNeed.usefulRoomWh, e?.heatingNeed.floorBackLossWh, e?.heatingNeed.emitterRequestWh, profile,
      comfort?.occupiedAdaptiveHours, comfort?.hoursAtOrAboveComfort, comfort?.hoursAtOrAboveComfortPlusOneDegree,
      comfort?.hoursAtOrAboveComfortPlusTwoDegrees, peak?.hour, peak?.legalHour, peak?.operativeC, peak?.correctedComfortC,
      peak?.excessK, episode?.firstHour, episode?.lastHour, episode?.degreeHours].join(','))
  }
}

const pumpFields = [
  'mode', 'authorized', 'identicalMachines', 'compressor', 'emitterTypology', 'flowControl', 'requiredFlowM3PerHour',
  'effectiveFlowM3PerHour', 'departureC', 'returnC', 'networkMeanC', 'operatingWaterC', 'waterTemperatureSource',
  'outsideLimits', 'assignedFraction', 'availableFraction', 'ecsRuntimeFraction', 'loadingRatio', 'compressorRuntimeFraction',
  'fullLoadCop', 'effectiveCop', 'fullLoadAbsorbedW', 'fullLoadSuppliedW', 'availableW', 'requestedWh', 'suppliedWh',
  'remainingWh', 'consumedWh', 'compressorWh', 'cyclingWh', 'auxiliaryWh', 'sourceExchangeWh'
]

function csvHours(report) {
  const { hours } = report
  const profile = comfortProfileOf(report)
  console.log('utcHour,thBCOutdoorC,bbioHeatingW,bbioCoolingW,bbioLightingW,thDOutdoorC,operativeC,comfortC,degreeHours,roomHeatingWh,ecsWaterWh,gridElectricityWh,gasWh,woodWh,pvWh,exportedWh,floorBackLossWh,emitterRequestWh,' +
    'tankKind,tankControllerRequestWh,tankSuppliedChargeWh,tankBaseChargeWh,tankBackupChargeWh,tankUnservedChargeWh,tankDeliveredDrawWh,' +
    'tankSignedStandingLossWh,tankCapSinkWh,tankStoredEnergyChangeWh,tankConservationResidualWh,tankAmbientC,' +
    'tankZone1C,tankZone2C,tankZone3C,tankZone4C,tankBaseControlActive,tankBackupControlActive,' +
    pumpFields.map(name => 'hp' + name[0].toUpperCase() + name.slice(1)).join(',') +
    ',hpLimitSelector,hpMinimumOutdoorAirC,hpMaximumDepartureWaterC,' +
    'comfortProfile,legalHour,occupied,adaptiveComfortPeriod,rawComfortC,opaqueSolarW,opaqueColdSkyW,bridgeSolarW,bridgeColdSkyW,' +
    'supplyKgPerS,extractKgPerS,openingFlowM3PerHour,dhWaterRecoveryConvectiveW,dhWaterRecoveryRadiativeW,dhHeatPumpTankAmbientC,dhHeatPumpTankStandingLossW,collectorSunlightWh,collectorPumpWh')
  const rows = new Map()
  for (const key of ['bbio', 'comfort', 'energy']) {
    for (const row of hours[key]) {
      if (!rows.has(row.hour)) rows.set(row.hour, {})
      rows.get(row.hour)[key] = row
    }
  }
  for (const [hour, { bbio: b, comfort: d, energy: e }] of rows) {
    const tank = e?.storage
    const pump = e?.airWater
    const load = key => b?.groups.reduce((total, g) => total + g[key], 0)
    const sum = posts => Object.values(posts).reduce((total, value) => total + value, 0)
    console.log([hour, b ? b.outdoorC : e?.outdoorC, load('heatingW'), load('coolingW'), load('lightingW'),
      d?.outdoorC, d?.operativeC, d?.correctedComfortC, d?.degreeHours, e?.usefulHeatingWh, e?.ecsWaterWh,
      e && sum(e.importedWh), e?.gasWh && sum(e.gasWh), e?.woodWh?.heating, e?.photovoltaic?.productionWh,
      e?.photovoltaic?.exportedWh, e?.heatingNeed.floorBackLossWh, e?.heatingNeed.emitterRequestWh,
      tank?.kind, tank?.controllerRequestWh, tank?.suppliedChargeWh, tank?.baseChargeWh, tank?.backupChargeWh,
      tank?.unservedChargeWh, tank?.deliveredDrawWh, tank?.signedStandingLossWh, tank?.capSinkWh,
      tank?.storedEnergyChangeWh, tank?.conservationResidualWh, tank?.ambientC, tank?.zoneTemperaturesC[0],
      tank?.zoneTemperaturesC[1], tank?.zoneTemperaturesC[2], tank?.zoneTemperaturesC[3],
      tank?.baseControlActive, tank?.backupControlActive, ...pumpFields.map(name => pump?.[name]),
      pump?.limits.selector, pump?.limits.minimumOutdoorAirC, pump?.limits.maximumDepartureWaterC,
      profile, d?.legalHour, d?.occupied, d?.adaptiveComfortPeriod, d?.rawComfortC,
      d?.solar.opaqueSolarW, d?.solar.opaqueColdSkyW, d?.solar.bridgeSolarW, d?.solar.bridgeColdSkyW,
      d?.supplyKgPerS, d?.extractKgPerS, d?.openingFlowM3PerHour,
      d?.hotWaterRecovery.convectiveW, d?.hotWaterRecovery.radiativeW,
      d?.heatPumpWaterHeater?.ambientC, d?.heatPumpWaterHeater?.standingLossW,
      tank?.solar?.sunlightWh, tank?.solar?.pumpWh].join(','))
  }
}

async function studyParts(input, options, format) {
  if ((options.only !== undefined && options.only !== 'bbio') || options.ledger || options['heat-budget'] ||
      options.hours !== undefined || !['summary', 'monthly', 'json'].includes(format)) {
    throw new Error('Parts support Bbio only. Choose --format summary, input, monthly or json without hourly recording.')
  }
  const first = input.parts?.[0]?.declaration
  if (!first?.building?.location) throw new Error('Declare a location for the first building part.')
  const climate = await climateFor(options, siteOf(first))
  const report = await simulateBbioParts(input, climate)
  if (format === 'json') return console.log(JSON.stringify(report))
  if (format === 'monthly') return csvMonths({ months: report.needsOutputs.building.monthly.map(({ energyWh }, i) => ({
    month: i + 1,
    bbio: { heatingKWh: energyWh.heating / 1000, coolingKWh: energyWh.cooling / 1000, lightingKWh: energyWh.lighting / 1000 }
  })) })
  console.log(input.buildingId + ' · ' + climate.kind + ' weather · ' + climate.location.zone)
  for (const part of report.parts) {
    console.log(part.partId + ' · ' + part.referenceSurface.value + ' m² · ' +
      part.totalBbio.toFixed(3) + ' points · raw maximum ' + part.rawMaxBbio.toFixed(3))
  }
  console.log('Combined Bbio ' + report.totalBbio.toFixed(3) + ' points · raw maximum ' + report.rawMaxBbio.toFixed(3))
  console.log('Independent calculation for study. See JSON for assumptions and diagnostics.')
}

function unavailable(report) {
  for (const key of indicators) {
    const result = report[key]
    if (!result || result.status === 'computed') continue
    process.exitCode = 2
    if (result.status === 'execution_error') console.error(key + ' · ' + result.error.message)
    else for (const reason of result.reasons) console.error(key + ' · ' + reason.inputPaths.join(', ') + ' · ' + reason.message)
  }
}

async function compareFiles(input, options, format) {
  if (!input.site || !['summary', 'jsonl'].includes(format) || options.hours !== undefined || options.ledger) {
    throw new Error('Compare houses, shells or drawings in summary or jsonl format without hourly observations.')
  }
  const climate = await climateFor(options, siteOf(input))
  const label = options.input ? basename(options.input) : options.example
  async function* alternatives() {
    for (const file of options.compare) yield { label: basename(file), input: JSON.parse(await read(file)) }
  }
  for await (const row of studyDesigns({ label, input }, alternatives(), climate, {
    indicators: options.only?.split(','), comfortProfile: options['comfort-profile']
  })) {
    if (format === 'jsonl') console.log(JSON.stringify(row))
    if (row.kind === 'invalid') {
      process.exitCode = 2
      for (const issue of row.issues) console.error(row.label + ' · ' + issue.path + ' · ' + issue.message)
      continue
    }
    if (format === 'summary') {
      console.log(row.label + ' · ' + row.kind + ' · thermal maxima ' + row.limits.status)
      printProfile(row.report)
      if (row.limits.above.length) console.log('  Above maximum · ' + row.limits.above.join(', '))
      if (row.limits.missing.length) console.log('  Unavailable comparison · ' + row.limits.missing.join(', '))
      for (const key of indicators) {
        const measure = row.report[key]
        if (measure?.status !== 'computed') continue
        const delta = row.change?.changes[key]?.delta
        console.log('  ' + key.padEnd(12) + measure.value.toFixed(3) + ' ' + measure.unit +
          (delta === undefined ? '' : '   Δ ' + (delta > 0 ? '+' : '') + delta.toFixed(3)))
      }
      if (row.change) for (const note of row.change.notes) console.log('  ' + note)
    }
    unavailable(row.report)
  }
  if (format === 'summary') console.log('Independent study of four thermal maxima. Weather · ' + climate.kind + ' · ' + climate.location.zone)
}

async function main() {
  const { values: options } = parseArgs({ options: {
    help: { type: 'boolean', short: 'h' }, example: string, input: string, teaching: flag, 'th-bc': string,
    'th-d': string, 'bbio-only': flag, only: string, hours: string, ledger: flag, format: string,
    'heat-budget': flag, 'comfort-profile': string, 'bbio-profile': string, compare: { type: 'string', multiple: true }
  } })
  if (options.help) return console.log(usage)
  if (Boolean(options.example) === Boolean(options.input)) throw new Error('Choose --example or --input. See --help.')
  const format = options.format === undefined ? 'summary' : options.format
  if (!options.compare && !['summary', 'input', 'expanded', 'json', 'monthly', 'hourly'].includes(format)) throw new Error('Unknown --format.')
  if (options.ledger && format !== 'json') throw new Error('--ledger requires --format json.')
  if (options['heat-budget'] && format !== 'json') throw new Error('--heat-budget requires --format json.')
  if (options.hours !== undefined && !['hourly', 'json'].includes(format)) throw new Error('Choose --format hourly or json to see selected hours.')
  const input = options.input ? JSON.parse(await read(options.input)) :
    Object.hasOwn(examples, options.example) ? examples[options.example]() : exampleHouse(options.example)
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected one input document.')
  const profile = options['comfort-profile']
  if (profile !== undefined) {
    if (format === 'input') throw new Error('Use --format expanded to save the selected comfort profile.')
    if ('parts' in input || (options.only !== undefined && !options.only.split(',').some(k => ['dh', 'cep', 'cepNr'].includes(k)))) {
      throw new Error('--comfort-profile requires DH, Cep or Cep,nr.')
    }
  }
  const bbioProfile = options['bbio-profile']
  if (bbioProfile !== undefined && (options.compare || 'parts' in input || !['summary', 'json', 'expanded'].includes(format))) {
    throw new Error('--bbio-profile requires one house and --format summary, json or expanded, which name the profile.')
  }
  if (options.compare) return compareFiles(input, options, format)
  if (format === 'input') return console.log(JSON.stringify(input, null, 2))
  if ('parts' in input) return studyParts(input, options, format)

  const climate = await climateFor(options, siteOf(input))
  const build = 'building' in input ? ('scenario' in input || 'installation' in input ? compileDeclaration : compileBioclimatic) : compile
  const compiled = build(input, climate)
  const comfort = profile === undefined ? compiled : withComfortProfile(compiled, profile)
  const model = bbioProfile === undefined ? comfort : withBbioProfile(comfort, bbioProfile)
  if (format === 'expanded') {
    const expanded = model.kind === 'bioclimatic' ? bioclimaticDeclaration(model) : declaration(model)
    return console.log(JSON.stringify(expanded, null, 2))
  }

  const hours = options.hours === undefined ? (format === 'hourly' ? 'all' : undefined) :
    options.hours === 'all' ? 'all' : options.hours.split(',').map(value => {
      if (!/^\d+$/.test(value)) throw new Error('Expected comma-separated integer hours or all.')
      return Number(value)
    })
  const report = await simulate(model, {
    indicators: options.only?.split(','), hours, ledger: options.ledger, heatBudget: options['heat-budget']
  })
  if (format === 'summary') summary(report)
  if (format === 'json') console.log(JSON.stringify(report))
  if (format === 'monthly') csvMonths(report)
  if (format === 'hourly') csvHours(report)
  unavailable(report)
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
