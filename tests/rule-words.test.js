// What the page says under « Ce qui change »: one sentence for each rule of the calculation closest to official results, where it applies.
import { describe, expect, it, vi } from 'vitest'
import * as library from 'libthbce2020'
import { UsageType } from '../dist/method/core/building/types.js'
import { officialDifferences } from '../dist/method/simulation/official-differences.js'
import { setLanguage } from '../examples/studio/i18n.ts'
import { rulesFor, saidOf } from '../examples/studio/rule-words.ts'
import { addBoilerBehind, coolsToo, flatsOf, onWood, pumpIn } from './flats-fixture.js'
import { cooled } from './rsee-homes.js'
import { circuitsOffice, electricOffice, floorOffice, radiatorOffice, radiatorsAndTank } from './rsee-office-file.js'

const { compile, declaration, exampleHouse, siteOf, teachingClimate } = library
const figures = ['bbio', 'dh', 'cep']
const built = house => declaration(compile(house, teachingClimate(siteOf(house))))
const ruled = ({ building, installation }) => ({ building, installations: [installation] })
/** The rules that name something in a study, by their name in the register. */
const namedIn = (fig, study) => Object.entries(saidOf[fig]).flatMap(([id, words]) => typeof words === 'function' && words(study).length ? [id] : [])

describe('the sentences and the register', () => {
  it.each(figures)('%s: every rule of the closest calculation has a sentence, or names the rule whose sentence says it too', fig => {
    const closest = Object.entries(officialDifferences).filter(([, rule]) => rule.closest.includes(fig)).map(([id]) => id)
    // A rule that left the closest calculation leaves the list as well.
    expect(Object.keys(saidOf[fig]).sort()).toEqual(closest.sort())
    for (const words of Object.values(saidOf[fig])) if (typeof words !== 'function') expect(typeof saidOf[fig][words.saidWith]).toBe('function')
  })

  it('says what the text has instead, in both languages, in one line', () => {
    const wood = onWood(flatsOf(built(library.exampleCombi()), 4), ({ installation }) => { installation.generator.standbyLoss = { status: 'SOURCE_DEFAULT', source: 'test' } })
    const lines = ['fr', 'en'].map(language => {
      vi.stubGlobal('document', { documentElement: {} })
      try {
        setLanguage(language)
        return figures.flatMap(fig => rulesFor(fig, ruled(wood)))
      } finally {
        setLanguage('fr')
        vi.unstubAllGlobals()
      }
    })
    expect(lines[0]).toHaveLength(lines[1].length)
    lines[0].forEach((line, i) => expect(line).not.toBe(lines[1][i]))
    for (const line of lines.flat()) expect(line.length, line).toBeLessThan(260)
    for (const line of lines[0].filter(line => !/DH de plus de/.test(line))) expect(line).toMatch(/[Tt]exte/)
  })
})

it('has no word of homes for offices, in either language', () => {
  const { building, installations } = ruled(built(exampleHouse('electric')))
  const offices = { installations, building: { ...building, zones: building.zones.map(zone => ({ ...zone, usage: UsageType.OFFICE })) } }
  vi.stubGlobal('document', { documentElement: {} })
  try {
    for (const language of ['fr', 'en']) {
      setLanguage(language)
      const lines = ['bbio', 'dh'].flatMap(fig => rulesFor(fig, offices))
      expect(lines.length).toBeGreaterThan(3)
      expect(lines.join(' ')).not.toMatch(/\b(maisons?|logements?|houses?|homes?|flats?|dwellings?)\b/i)
    }
  } finally {
    setLanguage('fr')
    vi.unstubAllGlobals()
  }
})

it('names the start of cooling for homes, offices and higher education, and the start of heating and the density of the air for every use', () => {
  const study = ruled(built(exampleHouse('electric'))), { building } = study
  const as = usage => ({ ...study, building: { ...building, zones: building.zones.map(zone => ({ ...zone, usage })) } })
  for (const rule of ['COOLING_START_THRESHOLD', 'HEATING_START_SUM', 'AIR_DENSITY_WITHOUT_HUMIDITY']) {
    expect([1, UsageType.OFFICE, UsageType.HIGHER_EDUCATION, UsageType.PRIMARY_EDUCATION].map(usage => namedIn('bbio', as(usage)).includes(rule)))
      .toEqual([true, true, true, rule !== 'COOLING_START_THRESHOLD'])
  }
})

it('names the wind on roof windows for every use that air crosses, and for no other (Tableau 43)', () => {
  const { building, installations } = ruled(built(exampleHouse('electric')))
  const windows = building.envelope.windows.map((window, i) => i ? window : { ...window, inclination: 30, aouvMaxFraction: 0.5 })
  const named = usage => namedIn('bbio', { installations, building: { envelope: { ...building.envelope, windows }, zones: building.zones.map(zone => ({ ...zone, usage })) } }).includes('ROOF_WINDOWS_IN_WIND_SECTORS')
  expect([1, 17, 18, 22, 23, 24, 25, 28].map(named)).toEqual(Array(8).fill(true))
  expect([3, 4, 6, 10, 16, 21, 26].map(named)).toEqual(Array(7).fill(false))
})

it('names the walls without a horizon for a horizon only, and not for trees, which still shade them', () => {
  const study = built(exampleHouse('electric')), horizon = Array(36).fill(20)
  const named = mask => {
    const own = globalThis.structuredClone(study), { walls, roofs } = own.building.envelope
    for (const { opaqueSolar } of [...walls, ...roofs]) if (opaqueSolar?.azimuthalMasks) opaqueSolar.azimuthalMasks = [mask]
    return namedIn('bbio', ruled(own)).includes('NO_HORIZON_ON_WALLS')
  }
  expect([{ kind: 'permanent', horizon }, { kind: 'deciduous', horizon, vegetationStart: 2161, vegetationEnd: 6553 }].map(named)).toEqual([true, false])
})

describe('the rules of the equipment', () => {
  const water = ['HOT_WATER_AT_FULL_LOAD', 'BOILER_ELECTRICITY_ON_ONE_LINE', 'WOOD_BOILER_LOSS_OF_2012', 'DRAW_BY_THE_SECOND_TANK', 'STANDBY_OF_COOLING_MODE']
  const said = study => namedIn('cep', ruled(study)).filter(id => water.includes(id))

  it('names those of a boiler by what it heats and burns', () => {
    const combi = built(library.exampleCombi()), pellets = onWood(flatsOf(built(library.exampleCombi()), 4))
    expect(said(built(exampleHouse('electric')))).toEqual([])
    // This boiler heats the rooms only.
    expect(said(built(exampleHouse('gas')))).toEqual(['BOILER_ELECTRICITY_ON_ONE_LINE'])
    // In the DH only a boiler that stands in the heated rooms.
    const inDh = study => namedIn('dh', ruled(study)).filter(id => id.startsWith('BOILER_') || id === 'HOT_WATER_AT_FULL_LOAD'), outside = globalThis.structuredClone(combi)
    outside.installation.components.find(({ installation }) => installation?.generator).installation.generator.location = 'UNHEATED'
    expect([combi, outside, built(exampleHouse('air-water'))].map(inDh)).toEqual([['HOT_WATER_AT_FULL_LOAD', 'BOILER_HEAT_BY_SERVICE', 'BOILER_EFFICIENCY_IN_USE'], [], []])
    expect(said(combi)).toEqual(['HOT_WATER_AT_FULL_LOAD', 'BOILER_ELECTRICITY_ON_ONE_LINE'])
    expect(said(pellets)).toEqual(['HOT_WATER_AT_FULL_LOAD', 'BOILER_ELECTRICITY_ON_ONE_LINE'])
    const unknown = onWood(flatsOf(combi, 4), ({ installation }) => { installation.generator.standbyLoss = { status: 'SOURCE_DEFAULT', source: 'test' } })
    expect(said(unknown)).toEqual(['HOT_WATER_AT_FULL_LOAD', 'BOILER_ELECTRICITY_ON_ONE_LINE', 'WOOD_BOILER_LOSS_OF_2012'])
  })

  it('names the tank with an exchanger for the hot water beside it', () => {
    const study = onWood(flatsOf(built(library.exampleCombi()), 4)), named = () => namedIn('cep', ruled(study)).includes('TANK_EXCHANGER_BY_WHAT_IS_OWED')
    expect(named()).toBe(false)
    study.installation.components[0].installation.tank = { exchangerForHotWater: { kind: 'PLATE_EXCHANGER_BESIDE_TANK' } }
    expect(named()).toBe(true)
  })

  it('names the draw from two tanks only when the second one is larger, and at most twice as large', () => {
    const drawn = [99, 100, 101, 200, 201].filter(volume => {
      const study = flatsOf(built(exampleHouse('air-water')), 4), pump = pumpIn(study)
      addBoilerBehind(pump)
      Object.assign(pump.system.storage, { volume: 100, backup: { ...pump.system.storage.backup, kind: 'SECOND_TANK_WITH_BOILER', volume } })
      return said(study).includes('DRAW_BY_THE_SECOND_TANK')
    })
    expect(drawn).toEqual([101, 200])
  })

  it('names the power at rest of a machine that heats and cools', () => {
    const water = built(library.exampleFloorCet()), air = library.importRseeEnergy(cooled()).declaration
    expect([water, coolsToo(globalThis.structuredClone(water)), air].map(said)).toEqual([[], ['STANDBY_OF_COOLING_MODE'], ['STANDBY_OF_COOLING_MODE']])
  })

  it('names it in offices too, but not for a machine with one entered share for all its modes', () => {
    const inOffices = text => { const { building, officeEquipment } = library.importRseeOffice(text).declaration; return namedIn('cep', { building, installations: [], offices: [officeEquipment] }).filter(id => water.includes(id)) }
    expect([electricOffice, circuitsOffice(), floorOffice(), floorOffice(['<Statut_Taux_Ch>0<', '<Statut_Taux_Ch>3<'])].map(inOffices)).toEqual([[], ['STANDBY_OF_COOLING_MODE'], [], ['STANDBY_OF_COOLING_MODE']])
  })

  it('names the share at −7 °C of a heat pump that was not measured there, on water or on air, and in offices (AMB-720)', () => {
    const named = study => namedIn('cep', ruled(study)).includes('SMALL_HEAT_PUMP_IN_FROST')
    const onAir = (...outdoorAirTemperaturesC) => {
      const study = library.importRseeEnergy(cooled()).declaration, { heating } = study.installation.components.find(({ generator }) => generator?.kind === 'AIR_OUTDOOR_RECYCLED_AIR_REVERSIBLE').generator
      heating.performance = { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC }
      return study
    }
    expect([built(exampleHouse('electric')), built(exampleHouse('air-water')), onAir(7), onAir(-7, 7)].map(named)).toEqual([false, true, true, false])
    const inOffices = text => { const { building, officeEquipment } = library.importRseeOffice(text).declaration; return namedIn('cep', { building, installations: [], offices: [officeEquipment] }).includes('SMALL_HEAT_PUMP_IN_FROST') }
    expect([electricOffice, circuitsOffice()].map(inOffices)).toEqual([false, true])
  })

  it('names the time of hot water for several machines on one tank in such a building too (AMB-676)', () => {
    const inOffices = text => { const { building, officeEquipment } = library.importRseeOffice(text).declaration; return namedIn('cep', { building, installations: [], offices: [officeEquipment] }).includes('HOT_WATER_TIME_PER_MACHINE') }
    expect([radiatorOffice(), radiatorsAndTank(), radiatorsAndTank(['<Rdim>2</Rdim><Id_Source_Amont>', '<Rdim>1</Rdim><Id_Source_Amont>'])].map(inOffices)).toEqual([false, true, false])
  })

  it('names the heat stored over the year only where it is more than over two weeks', () => {
    const study = built(exampleHouse('electric')), stored = annual => {
      const own = globalThis.structuredClone(study)
      Object.assign(own.installation.house.dh.inertia, { sequential: { type: 3 }, annual, annualExchangeAreaRatio: 1, sequentialExchangeAreaRatio: 1 })
      return namedIn('dh', ruled(own)).includes('SLOW_STORAGE_STANDS_STILL')
    }
    expect([{ type: 1 }, { type: 0, capacityPerArea: 260 }, { type: 0, capacityPerArea: 2000 }].map(stored)).toEqual([false, false, true])
  })

  it('names the rules for open windows only where a window opens', () => {
    const study = built(exampleHouse('electric')), rules = share => {
      const own = globalThis.structuredClone(study)
      for (const window of own.building.envelope.windows) window.aouvMaxFraction = share
      return figures.flatMap(fig => namedIn(fig, ruled(own)).filter(id => id.startsWith('WINDOWS_')))
    }
    expect(rules(0)).toEqual([])
    expect(rules(0.5)).toEqual(expect.arrayContaining(['WINDOWS_ALL_YEAR', 'WINDOWS_ON_RETURN', 'WINDOWS_AT_SETPOINT', 'WINDOWS_IN_HEATING_SEASON']))
  })
})

it('says of an electric tank in the rooms that the air around it is cooler, and nothing of one outside', () => {
  const inside = built(exampleHouse('electric')), outside = globalThis.structuredClone(inside), { system } = outside.installation.components.find(({ kind }) => kind === 'DIRECT_JOULE_TANK_HOT_WATER')
  system.location = 'OUTDOORS'
  expect([inside, outside].map(study => namedIn('cep', ruled(study)).includes('TANK_ROOM_20C'))).toEqual([true, false])
})
