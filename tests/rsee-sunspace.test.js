import { describe, expect, it } from 'vitest'
import {
  compileBioclimatic, importRsee, importRseeGroups, importRseeOffice, importRseeZones, RseeImportError, simulate, simulateGroups, compileDeclaration, siteOf, teachingClimate
} from '../dist/index.js'
import { calculateSolarizedBufferHour, prepareSolarizedBuffer, sourceSolarizedBufferStart } from '../dist/method/core/building/solarized-buffer.js'
import { calculateWeatherSurfaceIrradiance } from '../dist/method/core/solar/surface-irradiance.js'
import { meanHome } from '../dist/method/authoring/mean-home.js'
import { syntheticRsee, zonedFlats } from './rsee-fixture.js'
import { replaced, tied, together } from './rsee-homes.js'

// Invented values throughout.
const leaves = values => Object.entries(values).filter(([, value]) => value !== undefined).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
const wall = (index, patch = {}, masks = '') => `<Paroi_Ext_ET>${leaves({ Index: index, Alpha: 0, Beta: 90, Aue: 12, Uue: 1.9, Swe_ap: 0.2, Swe_sp: 0.5, Tle_ap: 0.25, Tle_sp: 0.6, Rouv_max: 0.3, ...patch })}` +
  `<Masque_Collection>${masks}</Masque_Collection></Paroi_Ext_ET>`
const space = ({ index = 7, walls = [wall(1), wall(2, { Alpha: 270, Beta: 10, Aue: 9 })], ...patch } = {}) => `<Espace_Tampon_Solarise>${leaves({ Index: index, Name: 'MARKER-veranda', A_et: 14, Volet: 33,
  Httfet: 1.2, Uet_pb: 0.4, Is_Protected: 1, Protet_ext: 0, Id_surv: 1, Def_Qv_et_base: 1, Qv_et_base: 20, b_et_solarise: 0.6, ...patch })}` +
  `<Paroi_Ext_ET_Collection>${walls.join('')}</Paroi_Ext_ET_Collection></Espace_Tampon_Solarise>`
const garage = /<Espace_Tampon_Non_Solarise>.*?<\/Espace_Tampon_Non_Solarise>/s
/** The invented house. A wall of 10 m², a bay of 2 m² and a bridge of 5 m face the space. */
const facing = text => text.replace(/(<Baie><Index>5<\/Index>.*?<Id_Et>)0</s, '$17<')
const house = (patch, options = {}) => facing(syntheticRsee({ buildings: [{ exact: true, ...options }] })).replace(garage, space(patch))
const refusal = file => { try { importRsee(file) } catch (error) { expect(error).toBeInstanceOf(RseeImportError); return [error.code, error.message] } return undefined }
const buffersOf = file => importRsee(file).declaration.building.solarizedBuffers
const codes = notes => notes.map(({ code }) => code)
const bbioOf = async file => {
  const { declaration } = importRsee(file)
  return (await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['bbio'] })).bbio.value
}

describe('a sunlit unheated space in a study file', () => {
  it('is read with its walls, and with what faces it', () => {
    const { declaration, report } = importRsee(house()), [read, ...more] = declaration.building.solarizedBuffers, { envelope } = declaration.building
    expect(more).toEqual([])
    expect(read).toMatchObject({ floorAreaM2: 14, floorUValueWPerM2K: 0.4, stackHeightM: 1.2, protection: { location: 'INTERIOR' }, baseAirflow: { kind: 'DECLARED', cubicMetersPerHour: 20 } })
    // South is 180° from the north. East is 270° clockwise from the south, so 90° from the north.
    expect(read.planes.map(plane => [plane.azimuthDegrees, plane.inclinationDegrees, plane.areaM2])).toEqual([[180, 90, 12], [90, 10, 9]])
    expect(read.planes[0]).toMatchObject({ uValueWPerM2K: 1.9, solarProtected: 0.2, solarUnprotected: 0.5, lightProtected: 0.25, lightUnprotected: 0.6, maximumOpeningRatio: 0.3 })
    expect(read.interfaceIds).toHaveLength(3)
    const [window] = envelope.windows.filter(({ id }) => read.interfaceIds.includes(id)), [opaque] = envelope.walls.filter(({ id }) => read.interfaceIds.includes(id))
    expect(window).toMatchObject({ area: 2, aouvMaxFraction: 0 })
    expect(opaque.area).toBe(10)
    expect(envelope.linearThermalBridges.find(({ id }) => read.interfaceIds.includes(id))).toMatchObject({ bFactor: 1, ratioPsiBoundary: { kind: 'OTHER_UNHEATED_SPACE', b: 0.6 }, radiation: { mode: 'DETAILED' } })
    expect(report.unrecognised).toEqual([])
    expect(codes(report.mapped)).toContain('SUNLIT_SPACE')
    expect(codes([...report.approximated, ...report.dropped]).filter(code => /SUNLIT_SPACE_(AIR|BLINDS)/.test(code))).toEqual([])
  })

  it('starts with the rooms beside it, which in other uses than homes have the temperature of their walls', () => {
    for (const [usage, bbioC] of [[1, 19], [3, 18]]) {
      const { building, bbio } = importRsee(house({}, { usage })).declaration, [{ startupByMode }] = building.solarizedBuffers
      expect(['TH_B', 'TH_C', 'TH_D'].map(mode => Object.values(startupByMode[mode].previousGroupOperativeC))).toEqual([[bbioC], [19], [19]])
      if (usage === 3) expect(bbio.initialization.fixed.air).toBe(bbioC)
    }
    // The DH of offices does not have such a space, and the import says so.
    expect(codes(importRseeOffice(house({}, { usage: 3 })).blockers)).toContain('OFFICE_SUNLIT_SPACE')
  })

  it('says what it supposed', () => {
    const supposed = patch => codes(importRsee(house(patch)).report.approximated).filter(code => code.startsWith('SUNLIT'))
    for (const flow of [0, -1, undefined]) {
      expect(supposed({ Qv_et_base: flow })).toEqual(['SUNLIT_SPACE_AIR'])
      expect(buffersOf(house({ Qv_et_base: flow }))[0].baseAirflow).toEqual({ kind: 'SOURCE_1_M3_PER_H_M2' })
    }
    expect(supposed({ Is_Protected: 0 })).toEqual(['SUNLIT_SPACE_BLINDS'])
    expect(supposed({ Is_Protected: 0, walls: [wall(1, { Swe_ap: 0.5, Tle_ap: 0.6 })] })).toEqual([])
    const unknown = importRsee(house({ Cm_et_surf: 300, Id_surv: 0 })).report.unrecognised.map(({ name }) => name)
    expect(unknown).toEqual(expect.arrayContaining(['Espace_Tampon_Solarise/Cm_et_surf=300', 'Espace_Tampon_Solarise/Id_surv=0']))
  })

  it('refuses what the method does not have or the calculation cannot take', () => {
    expect(refusal(house({ Protet_ext: 1 }))).toEqual(['UNSUPPORTED_ELEMENT', expect.stringContaining('wind limit')])
    expect(buffersOf(house({ Protet_ext: 1, Vventc_lim: 9 }))[0].protection).toEqual({ location: 'EXTERIOR', windLimitMetersPerSecond: 9 })
    expect(refusal(house({ walls: [wall(1, { Beta: 120 })] }))).toEqual(['UNSUPPORTED_ELEMENT', expect.stringContaining('tilt 120')])
    expect(refusal(house({ walls: [] }))[0]).toBe('INVALID_FILE')
    expect(refusal(house({ walls: [wall(1, { Swe_sp: 1.2 })] }))[0]).toBe('INVALID_FILE')
    expect(refusal(house({ A_et: -1 }))[0]).toBe('INVALID_FILE')
    // A thermal bridge without an orientation counts as outdoors (§5.18.3).
    const loose = house().replace(/<Lineaire><Index>2<.*?<\/Lineaire>/s, text => text.replace(/<Id_Et>0</, '<Id_Et>7<'))
    expect(refusal(loose)).toEqual(['UNSUPPORTED_ELEMENT', expect.stringContaining('no orientation')])
  })

  it('can have no floor, and a surface that looks down (AMB-605)', () => {
    const { declaration, report } = importRsee(house({ A_et: 0, Uet_pb: 0, Qv_et_base: 0, walls: [wall(1), wall(2, { Beta: 180, Aue: 9 })] })), [read] = declaration.building.solarizedBuffers
    expect([read.floorAreaM2, read.planes[1].inclinationDegrees]).toEqual([0, 180])
    expect(codes(report.approximated).filter(code => code.startsWith('SUNLIT'))).toEqual(['SUNLIT_SPACE_FLOOR', 'SUNLIT_SPACE_FACE_DOWN', 'SUNLIT_SPACE_AIR'])
    // Annexe III Eqs. 7 to 10 at 180°, with the sun 40° above the horizon.
    expect(calculateWeatherSurfaceIrradiance(600, 150, { gamma: 40 * Math.PI / 180, psi: 0 }, { tilt: Math.PI, azimuth: Math.PI }, 0.2).total).toBeCloseTo(0, 9)
  })

  it('has the temperature of the balance of the hour without a floor (Eq. 125)', () => {
    const start = { origin: 'test', previousGroupOperativeC: { group: 19 }, previousReferenceC: 10, previousProtectionRatio: 0, previousRequestedOpeningRatio: 0 }
    const [plane] = buffersOf(house())[0].planes
    const airOf = (floorAreaM2, floorUValueWPerM2K) => {
      const prepared = prepareSolarizedBuffer({ id: 'space', floorAreaM2, floorUValueWPerM2K, planes: [{ ...plane, id: 'plane' }], linkedGroupIds: ['group'], interfaceIds: ['wall'], protection: { location: 'NONE', windLimitMetersPerSecond: 0 },
        stackHeightM: 1, baseAirflow: { kind: 'DECLARED', cubicMetersPerHour: 50 }, nightEligibleOpeningFraction: 1, startupByMode: { TH_B: start, TH_C: start, TH_D: start } }, [{ groupId: 'group', wattsPerKelvin: 20 }])
      return calculateSolarizedBufferHour(prepared, { endHour: 1, legalHour: 12, exteriorTemperatureC: 5, localWindMetersPerSecond: 2, previous: sourceSolarizedBufferStart(prepared, 'TH_B'),
        groups: [{ groupId: 'group', previousEndHour: 0, previousAirTemperatureC: 19, previousOperativeTemperatureC: 19, occupied: true, residentialOrAccommodation: true, heatingAuthorized: true, coolingAuthorized: false }],
        planes: [{ planeId: 'plane', directWattsPerM2: 60, diffuseWattsPerM2: 30, reflectedWattsPerM2: 10, illuminanceLux: 9000 }] }).next.airTemperatureC
    }
    // By hand: sun 0.8 × 0.5 × 12 m² × 100 W/m² = 480 W. To the outdoors 12 × 1.9 + 0.34 × 50 = 39.8 W/K at 5 °C, to the rooms 20 W/K at 19 °C.
    expect(airOf(0, 0)).toBeCloseTo((480 + 39.8 * 5 + 20 * 19) / 59.8, 12)
    expect(airOf(0.001, 0)).toBeCloseTo(airOf(0, 0), 9)
    expect(airOf(14, 0)).toBeLessThan(airOf(0, 0) - 1)
  })

  it('has no role when nothing faces it', () => {
    const alone = syntheticRsee({ buildings: [{ exact: true }] }).replaceAll('<Id_Et>7<', '<Id_Et>0<')
    const { declaration } = importRsee(alone.replace(garage, space({ A_et: undefined })))
    expect(declaration).toEqual(importRsee(alone).declaration)
  })

  it('without sun and wide open to the outdoors, is a space with a fixed b of 1', async () => {
    // Loss to the outdoors 10⁹ W/K: the space has the outdoor temperature, so b is 1. Nothing passes its glass.
    const dark = { Swe_ap: 0, Swe_sp: 0, Tle_ap: 0, Tle_sp: 0 }, file = syntheticRsee({ buildings: [{ exact: true }] })
    const cold = file.replace(garage, space({ walls: [wall(1, { ...dark, Aue: 1e6, Uue: 1000 })] }))
    expect(await bbioOf(cold)).toBeCloseTo(await bbioOf(file.replace('<b_et_ns>0.8<', '<b_et_ns>1<')), 3)
    // Glass that lets the sun in warms it, so less heat is lost.
    expect(await bbioOf(file.replace(garage, space()))).toBeLessThan(await bbioOf(file.replace(garage, space({ walls: [wall(1, dark), wall(2, { ...dark, Alpha: 270, Beta: 10, Aue: 9 })] }))))
  }, 120000)
})

describe('a sunlit space beside several homes, groups or zones', () => {
  it('is divided with the homes', () => {
    // Two homes with twice of everything are, for each home, the one.
    const file = house({}, { usage: 2, dwellings: 2 }), doubled = importRsee(file).declaration.building, mean = meanHome(doubled).solarizedBuffers[0], [whole] = doubled.solarizedBuffers
    expect([mean.floorAreaM2, mean.baseAirflow.cubicMetersPerHour, ...mean.planes.map(plane => plane.areaM2)]).toEqual([7, 10, 6, 4.5])
    expect([mean.stackHeightM, mean.floorUValueWPerM2K, mean.planes[0].maximumOpeningRatio]).toEqual([whole.stackHeightM, whole.floorUValueWPerM2K, whole.planes[0].maximumOpeningRatio])
  })

  it('has the same balance for two homes with twice of everything', async () => {
    const one = house({}, { usage: 2, dwellings: 1 }), twice = (text, name) => text.replace(new RegExp(`<${name}>([\\d.]+)<`, 'g'), (_, value) => `<${name}>${2 * value}<`)
    const two = ['SHAB', 'V', 'Ak', 'Ab', 'Ll', 'Qv_occ_BBIO', 'A_et', 'Aue', 'Qv_et_base', 'NB_logement'].reduce(twice, one)
    const ofOne = importRsee(one).declaration.building.solarizedBuffers, { building } = importRsee(two).declaration
    expect(building.solarizedBuffers[0].floorAreaM2).toBe(28)
    expect(meanHome(building).solarizedBuffers).toEqual(ofOne)
    expect(await bbioOf(two)).toBeCloseTo(await bbioOf(one), 6)
  }, 120000)

  it('is calculated for Bbio beside two zones, and stands in the study of each', async () => {
    const { whole, swapped } = zonedFlats(), besides = file => file.replace(garage, space())
    const [read] = buffersOf(besides(whole))
    expect(read.linkedGroupIds).toHaveLength(2)
    expect(await bbioOf(besides(whole))).toBeCloseTo(await bbioOf(besides(swapped)), 6)
    // DH and Cep are in shared-sunlit-space.test.js.
    for (const { summer } of importRseeZones(besides(whole)).zones) expect(codes(summer.blockers)).not.toContain('SUNLIT_SPACE_SHARED')
  }, 120000)

  it('of one zone alone changes nothing in the other', async () => {
    // Bbio adds the needs of zones that nothing joins. The second faces the outdoors where the first faces the space.
    const outdoors = text => text.replaceAll('<Id_Et>7<', '<Id_Et>0<'), { whole, alone: [first, second] } = zonedFlats(outdoors), besides = file => file.replace(garage, space())
    expect(buffersOf(besides(whole))[0].linkedGroupIds).toHaveLength(1)
    // 100 m² and 150 m².
    expect(await bbioOf(besides(whole))).toBeCloseTo(0.4 * await bbioOf(besides(first)) + 0.6 * await bbioOf(outdoors(second)), 3)
  }, 120000)

  it('goes with the one group that it touches, for DH', async () => {
    const both = together(tied(3), tied(1))
    // Each group with a space of its own.
    const parts = both.split(/(?=<Groupe>)/), apart = replaced([parts[0], parts[1], replaced(parts[2], /<Id_Et>7</g, '<Id_Et>8<')].join(''), garage, space() + space({ index: 8, A_et: 6 }))
    expect(parts).toHaveLength(3)
    const [{ groups, options }] = importRseeGroups(apart).zones, declared = groups.map(({ declaration }) => declaration)
    expect(declared.map(({ building }) => building.solarizedBuffers.map(({ floorAreaM2 }) => floorAreaM2))).toEqual([[14], [6]])
    const climate = teachingClimate(siteOf(declared[0])), run = studies => simulateGroups(studies.map(item => compileDeclaration(item, climate)), options)
    const { groups: results } = await run(declared)
    expect(results.every(({ dh }) => Number.isFinite(dh.value))).toBe(true)
    // A space of one group stands in the study of that group alone.
    const twin = globalThis.structuredClone(declared[1])
    twin.building.solarizedBuffers[0].id = declared[0].building.solarizedBuffers[0].id
    await expect(run([declared[0], twin])).rejects.toMatchObject({ message: expect.stringContaining('sunlit space') })
  }, 120000)
})
