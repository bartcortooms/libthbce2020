import { describe, expect, it } from 'vitest'
import {
  authorBioclimatic, bioclimaticDeclaration, compile, compileBioclimatic, compileShell, exampleAttic,
  exampleDrawing, exampleFloorCooling, exampleHouse, examplePitched, exampleShading, exampleShell,
  inspectDrawing, simulate, siteOf, studyDesigns, teachingClimate, tryCompile
} from 'libthbce2020'

const climate = teachingClimate(siteOf(exampleShell()))
function strip(house) {
  const { id, site, geometry, house: plan, regulatorySurface, inertia, noiseZone, windExposure,
    openingStackHeight, q4PaSurf, envelope, bbioHumidity, initial } = house
  const { numberOfMainRooms, ...counts } = house.ventilation.wetRoomInventory
  expect(numberOfMainRooms).toBe(4)
  return {
    id, site, noiseZone, windExposure, openingStackHeight, q4PaSurf, envelope,
    ...(plan ? { house: plan, regulatorySurface } : { geometry }),
    inertia: { daily: inertia.daily, ...(inertia.levelBasis ? { levelBasis: inertia.levelBasis } : {}) },
    isCooled: false,
    wetRooms: { ...counts, source: 'Test dwelling schedule' },
    bbioInitial: { massC: initial.bbioMassC, humidityKgPerKg: bbioHumidity.kgPerKg, source: bbioHumidity.source }
  }
}

function hygiene(input) {
  const zone = input.building.zones[0]
  return zone.groups[0].residentialBbioVentilationSystems[0].hygieneFlow
}

describe('a compact annual bioclimatic study', () => {
  it('derives absolute hygiene flow from actual rooms and keeps its provenance without a product', () => {
    const input = exampleShell()
    for (const key of ['installation', 'ventilation', 'permitDepositDate', 'limits', 'scenario', 'initial']) {
      expect(input).not.toHaveProperty(key)
    }
    const raw = authorBioclimatic(input)
    expect(Object.keys(raw).sort()).toEqual(['assumptions', 'bbio', 'building', 'id'])
    // F4. Kitchen 45 + bathroom 30 + single WC 30 exceeds the Article 4 floor of 90. Peak replaces 45 with 120.
    expect(hygiene(raw)).toBe((154 * 105 + 14 * 180) / 168)
    input.wetRooms.numberOfOtherWetRooms = 1
    expect(hygiene(authorBioclimatic(input))).toBe(hygiene(raw) + 15)
    expect(raw.assumptions.some(item => item.source === input.wetRooms.source && item.inputPath.endsWith('.hygieneFlow'))).toBe(true)
    expect(raw.assumptions.some(item => /^(installation|cep|limits|dh)\./.test(item.inputPath))).toBe(false)
    expect(raw.bbio.initialization.fixed).toEqual({ air: 'setpoint', mass: 18 })
    expect(raw.bbio.initialHumidity[0]).toMatchObject({ endHour: 0, humidity: 0.006 })
  })

  it('retains explicit zeros and owns its inputs, even after serialization and mutation', async () => {
    const input = exampleShell()
    input.bbioInitial.massC = 0
    input.bbioInitial.humidityKgPerKg = 0
    const model = compileShell(input, climate)
    const saved = bioclimaticDeclaration(model)
    input.bbioInitial.massC = 21
    expect(saved.bbio.initialization.fixed.mass).toBe(0)
    expect(saved.bbio.initialHumidity[0].humidity).toBe(0)
    const copy = compileBioclimatic(JSON.parse(JSON.stringify(saved)), climate)
    saved.bbio.initialization.fixed.mass = 36
    expect(bioclimaticDeclaration(copy)).toStrictEqual(bioclimaticDeclaration(model))
    expect(model.kind).toBe('bioclimatic')
    expect(model.preflight.thc.status).toBe('unsupported')
    const result = await simulate(copy, { indicators: ['cep', 'dh'] })
    expect(result.cep.status).toBe('unsupported')
    expect(result.dh.status).toBe('unsupported')
  })

  it.each([
    ['classic', () => exampleHouse('electric')], ['protected', exampleShading],
    ['L plan', exampleDrawing], ['heated gable', examplePitched], ['unheated attic', exampleAttic],
    ['integrated floor', exampleFloorCooling]
  ])('reproduces the equipped %s year, including every monthly component and selected temperatures', async (name, create) => {
    const house = create()
    const shell = strip(globalThis.structuredClone(house))
    if (name === 'integrated floor') {
      shell.isCooled = true
      shell.envelope.slab.physicalElection = { kind: 'INTEGRATED_HEATING_CONTINUOUS_SLAB', source: 'Test heating circuit in slab' }
    }
    if ('house' in shell) {
      expect(inspectDrawing(shell).surfaces).toStrictEqual(inspectDrawing(house).surfaces)
    }
    const model = compile(shell, climate)
    const full = compile(house, climate)
    const blueprint = bioclimaticDeclaration(model)
    const complete = bioclimaticDeclaration(full)
    expect(blueprint.building.zones[0].isCooled).toBe(complete.building.zones[0].isCooled)
    expect(blueprint.building.envelope.floors[0].uValue).toBe(complete.building.envelope.floors[0].uValue)
    const hours = [0, 7, 4320, 8759]
    const reference = await simulate(full, { indicators: ['bbio'], hours })
    const study = await simulate(model, { hours, heatBudget: true })
    expect(study.bbio.status).toBe('computed')
    expect(study.bbio.value).toBe(reference.bbio.value)
    expect(study.months.map(m => m.bbio)).toStrictEqual(reference.months.map(m => m.bbio))
    expect(study.hours.bbio).toHaveLength(hours.length)
    for (const key of ['mean', 'end']) {
      const temperatures = report => report.hours.bbio.map(h => h.groups[0][key])
      expect(temperatures(study)).toStrictEqual(temperatures(reference))
      expect(temperatures(study).every(t => Number.isFinite(t.massC))).toBe(true)
    }
    expect(study.heatBudget).toBeDefined()
    expect(study.dh).toBeUndefined()
    expect(study.finalEnergy).toBeUndefined()
  }, 20000)

  it.each([
    ['id', s => { s.id = '' }],
    ['wetRooms.numberOfSeparateWcs', s => { delete s.wetRooms.numberOfSeparateWcs }],
    ['wetRooms.numberOfMainRooms', s => { s.wetRooms.numberOfMainRooms = 10 }],
    ['wetRooms', s => { s.geometry.mainRooms = 1 }],
    ['bbioInitial.massC', s => { s.bbioInitial.massC = 101 }],
    ['bbioInitial.humidityKgPerKg', s => { s.bbioInitial.humidityKgPerKg = -1 }],
    ['geometry.pressureHeightBand', s => { delete s.geometry.pressureHeightBand }],
    ['inertia.annual', s => { s.inertia.annual = { type: 1 } }],
    ['envelope.slab.soilConductivity', s => { delete s.envelope.slab.soilConductivity }],
    ['envelope.slab.physicalElection', s => { delete s.envelope.slab.physicalElection }],
    ['envelope.windows[0]', s => { s.envelope.windows[0] = null }],
    ['envelope.windowTypes.clear', s => { s.envelope.windowTypes.clear = null }],
    ['envelope.slab.area', s => { s.envelope.slab.area = 12 }],
    ['installation', s => { s.installation = {} }],
    ['isCooled', s => { delete s.isCooled }],
    ['physicalHouse', s => { s.physicalHouse = {} }]
  ])('refuses incomplete or competing inputs at %s', (field, edit) => {
    const input = exampleShell()
    edit(input)
    const result = tryCompile(input, climate)
    expect(result.status).toBe('invalid')
    expect(result.issues.map(i => i.path)).toContain(field)
  })

  it('checks a drawn shell before using the projected geometry and refuses getters without invoking them', () => {
    const drawing = strip(exampleDrawing())
    drawing.envelope.bridges = []
    expect(() => authorBioclimatic(drawing)).toThrow(/envelope.bridges/)
    const invalid = strip(examplePitched())
    invalid.regulatorySurface.levels[1] = null
    expect(tryCompile(invalid, climate).issues[0].path).toBe('drawing.regulatorySurface.levels.1')
    let read = false
    const input = exampleShell()
    Object.defineProperty(input, 'envelope', { get() { read = true; return null } })
    expect(() => authorBioclimatic(input)).toThrow(/Accessor/)
    expect(read).toBe(false)
  })

  it('compares early design alternatives without treating absent energy results as zero', async () => {
    const input = exampleShell()
    const alternative = exampleShell()
    alternative.envelope.wall.uValue = 0.15
    const run = studyDesigns({ label: 'Existing', input }, [{ label: 'Insulate', input: alternative }], climate)
    const baseline = (await run.next()).value
    expect(baseline.report.bbio.value).toBeCloseTo(109.29128641, 7)
    const improved = (await run.next()).value
    expect(improved.change.changes.bbio.delta).toBeCloseTo(-8.15, 2)
    expect(improved.change.changes.cep).toBeUndefined()
    expect(improved.limits.status).toBe('incomplete')
  }, 20000)
})
