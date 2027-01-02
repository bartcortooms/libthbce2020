// The summer comfort of offices from a study file. The invented office has a balanced unit with a clock, extraction for the toilets and windows for fresh air.
import { officeProfileWords } from '../dist/method/simulation/official-differences.js'
import { describe, expect, it } from 'vitest'
import { bioclimaticDeclaration, closestToOfficialResults, compileBioclimatic, loadClimate, importRsee, importRseeOffice, importRseeSummer, simulate, siteOf, teachingClimate } from '../dist/index.js'
import { loadFast } from '../fast/index.js'
import { summerOf } from '../fast/bridge/test/weather.js'
import { boilerOffice, change, coil, electricOffice, machineOffice, networkOffice, officeFile as file } from './rsee-office-file.js'
import { recirculating } from './rsee-office-groups-file.js'
import { syntheticRsee } from './rsee-fixture.js'

const read = (...pairs) => importRseeOffice(change(file, ...pairs))
const codes = notes => notes.map(({ code }) => code)

it('reads the installed lamps of each room', () => {
  const { declaration, mapped, blockers } = read(['<Fr_Grad_Ecl>1<', '<Eff_ecl_immo_projet>2</Eff_ecl_immo_projet><Fr_Grad_Ecl>2<'])
  expect(codes(blockers)).toEqual([])
  expect(new Set(codes(mapped))).toEqual(new Set(['OFFICE_LAMPS', 'OFFICE_VENTILATION', 'EXTRA_VENTILATION', 'EVAPORATIVE_COOLING', 'AIRING_BY_HAND', 'INERTIA']))
  const lamps = { powerWPerM2: 9, controlPowerWPerM2: 0, presenceControl: 1, daylightControl: 1, separateDaylightControl: false }
  // 2 W/m² for 100 lux is 0.02 for one.
  expect(declaration.building.zones[0].groups[0].roomLighting.locals.map(room => room.lamps))
    .toEqual([{ ...lamps, separateDaylightControl: true, desk: { illuminanceLux: 500, wattsPerM2PerLux: 0.02 } }, lamps, lamps, lamps])
})

it('reads the ventilation', () => {
  const { declaration: { officeEquipment: { ventilation, slowInertia } }, approximated } = importRseeOffice(file)
  const side = (id, areaM2) => ({ terminals: [{ id, flowInUse: 400, flowWhenEmpty: 0, control: 'COUNT_OR_CO2', excess: 1.15, extraFlow: 800 }],
    ducts: { leakageClass: 'B', areaM2, shareInHeatedVolume: 0.75, resistanceM2KPerW: 0.6 } })
  expect(ventilation).toEqual({
    unit: { supply: side('souf-1', 20), extract: side('rep-1', 20), ductAmbientReductionFactor: 1,
      fans: { supply: { inUseW: 100, whenEmptyW: 0, extraW: 200 }, extract: { inUseW: 90, whenEmptyW: 0, extraW: 180 } },
      exchanger: { efficiency: 0.8, efficiencyStatus: 'JUSTIFIED', electricalPowerW: 10, bypass: { heatingSeason: { outdoorAboveC: 14, indoorAboveC: 24 }, restOfYear: { outdoorAboveC: 12, indoorAboveC: 22 } } },
      evaporativeCooling: { roomsAboveC: 24 },
      extraVentilation: { when: 'NIGHTS', summer: { startHour: 21, endHour: 8, startsAboveC: 23, stopsBelowC: 20, smallestDifferenceK: 2, outdoorAboveC: 12 },
        restOfYear: { startHour: 22, endHour: 6, startsAboveC: 24, stopsBelowC: 22, smallestDifferenceK: 5, outdoorAboveC: 15 } } },
    extractOnly: [{ id: 'extraction-1', terminals: [{ id: 'rep-1', flowInUse: 30, flowWhenEmpty: 30, control: 'NONE', excess: 1.3, extraFlow: 0 }],
      ducts: { leakageClass: 'DEFAULT', areaM2: 'DEFAULT', shareInHeatedVolume: 0.75, resistanceM2KPerW: 0.6 }, fan: { inUseW: 12, whenEmptyW: 11, extraW: 0 } }],
    airingByHand: { flowInUse: 50, flowWhenEmpty: 0 }
  })
  expect(slowInertia).toMatchObject({ sequential: { type: 3 }, annual: { type: 0, capacityPerArea: 300 }, sequentialExchangeAreaRatio: 2, annualExchangeAreaRatio: 1 })
  expect(new Set(codes(approximated))).toEqual(new Set(['OFFICE_CODES', 'DUCT_AREA_DEFAULT', 'WINTER_AIR_TREATMENT', 'HEATING_REPRESENTED', 'OFFICE_ENERGY_NOT_COUNTED', 'HOT_WATER_ASSUMED', 'SHUTTER_SOLAR_FACTORS']))
})

it('gives an outlet with another share of its ducts in the heated volume ducts of its own (AMB-420)', () => {
  const [mouth] = file.match(/<Bouche_Conduit>(?:(?!<\/Bouche_Conduit>).)*<Type_Bouche_Conduit>1<.*?<\/Bouche_Conduit>/)
  const other = mouth.replace('<Ratfuitevc>0.75<', '<Ratfuitevc>0<').replace(/<A_cond_souf>[^<]*</, '<A_cond_souf>5<')
  const { declaration, blockers } = read([mouth, mouth + other])
  expect(codes(blockers)).toEqual([])
  const { terminals, ducts } = declaration.officeEquipment.ventilation.unit.supply
  expect(ducts).toMatchObject({ areaM2: 20, shareInHeatedVolume: 0.75 })
  expect(terminals.map(({ ownDucts }) => ownDucts)).toEqual([undefined, { areaM2: 5, shareInHeatedVolume: 0 }])
  // Without areas the ducts cannot be weighed.
  const bare = text => text.replace(/<A_cond_souf>[^<]*</, '<A_cond_souf>0<')
  expect(codes(read([mouth, bare(mouth) + bare(other)]).blockers)).toContain('OFFICE_VENTILATION_VALUES')
})

it('takes the default area of the ducts where the file chooses it, whatever stands beside it (Eq. 424, AMB-656)', () => {
  const areas = code => { const { supply, extract } = read(...['rep', 'souf'].map(side => [`<A_cond_${side}>20<`, `<valeur_surface_conduit_${side}>${code}</valeur_surface_conduit_${side}><A_cond_${side}>35<`])).declaration.officeEquipment.ventilation.unit; return [supply, extract].map(({ ducts }) => ducts.areaM2) }
  // 0.05 m² for each of 400 m³/h.
  expect([0, 1].map(areas)).toEqual([[20, 20], [35, 35]])
})

it('has the DH and the Bbio of the envelope import, without or with cooling', async () => {
  const { declaration, envelope } = importRseeOffice(file), climate = teachingClimate(siteOf(declaration))
  const { bbio, dh } = await simulate(compileBioclimatic(declaration, climate), { indicators: ['bbio', 'dh'] })
  expect(dh).toMatchObject({ status: 'computed', unit: '°C·h' })
  expect(dh.value).toBeGreaterThanOrEqual(0)
  expect(bbio.value).toBe((await simulate(compileBioclimatic(envelope.declaration, climate))).bbio.value)
  const cooled = read(['<Is_Climatise>0<', '<Is_Climatise>1<'])
  expect(codes(cooled.approximated)).toContain('COOLING_SWITCHED_OFF')
  expect((await simulate(compileBioclimatic(cooled.declaration, climate), { indicators: ['dh'] })).dh.value).toBe(dh.value)
}, 90000)

it('goes on where the altitude makes the air of the rooms drier than dry (AMB-368)', async () => {
  const { declaration } = importRseeOffice(file)
  Object.assign(declaration.building.location, { climateZone: 'H1a', department: '60', postalCode: '60000', altitude: 1000 })
  // 48 hours of March whose air holds no moisture at sea level, before anybody comes to the office.
  const { csv, id, source } = summerOf('H1a')
  const dry = csv.split('\n').map((row, line) => line < 1500 || line > 1548 ? row : row.split(',').with(2, '0').join(',')).join('\n')
  const climate = await loadClimate({ location: siteOf(declaration), thD: { csv: dry, id, source } })
  const { dh, hours } = await simulate(compileBioclimatic(declaration, climate), { indicators: ['dh'], hours: 'all' })
  expect(dh.status).toBe('computed')
  const lowest = hours.comfort.reduce((least, { end }) => Math.min(least, end.humidityKgPerKg), 1)
  expect(lowest).toBeLessThan(0)
  expect(lowest).toBeGreaterThan(-0.00225)
}, 90000)

describe('the ducts of a unit outside the heated rooms', () => {
  // The invented building has an unheated space with number 7 and b 0.8.
  const near = space => ['<Type_Ventilation_Mecanique>1<', `<Id_Et>${space}</Id_Et><Type_Ventilation_Mecanique>1<`], factorOf = ({ declaration }) => declaration.officeEquipment.ventilation.unit.ductAmbientReductionFactor

  it('stand in the unheated space that the unit names, or outdoors when it names none', async () => {
    const [outdoors, sheltered] = [read(near(0)), read(near(7))]
    expect([outdoors, sheltered].map(factorOf)).toEqual([1, 0.8])
    const run = async ({ declaration }) => (await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh'] })).dh.value
    expect(await run(sheltered)).not.toBe(await run(outdoors))
  }, 90000)

  it('stop the calculation when the building does not have that space, or when it is sunlit', () => {
    const lost = read(near(99))
    expect(lost.declaration).toBeUndefined()
    expect(lost.blockers).toEqual([expect.objectContaining({ code: 'VENTILATION_SPACE_MISSING', spaces: [99] })])
    const sunlit = read(near(99), ['</Espace_Tampon_Collection>', '<Espace_Tampon_Solarise><Index>99</Index></Espace_Tampon_Solarise></Espace_Tampon_Collection>'])
    expect(sunlit.declaration).toBeUndefined()
    expect(codes(sunlit.blockers)).toContain('OFFICE_VENTILATION_VALUES')
  })
})

// AMB-659. The office has 100 m², and its people use 0.7 of it (Table 257).
describe('ceiling fans', () => {
  const fans = (changes, text = file) => importRseeOffice(change(text, ['<Groupe>', `<Groupe><Brasseur_Air_Collection><Brasseur_Air>${Object.entries({ Index: 1, Name: 'MARKER', Nb: 4, Rat_surf: 0.5, Rat_Us: 0.7, Us: 1, Mode_gestion_brasseur: 1,
    Delta_theta_op_auto_thermostat: '0.5 3 1.5', Theta_op_dec_auto: 20, Type_Qv_air_max: 1, Qv_air_max: 9000, Type_P_elec_max: 2, P_elec_max: 30, ...changes }).map(([name, value]) => `<${name}>${value}</${name}>`).join('')}</Brasseur_Air></Brasseur_Air_Collection>`]))
  it('are read for the day, with their rooms and control', () => {
    const { declaration, mapped, approximated, blockers } = fans(), { area, volume } = declaration.building.zones[0].groups[0]
    expect(codes(blockers)).toEqual([])
    expect(declaration.officeEquipment.ceilingFans).toEqual([{ id: 'fan-1', count: 4, roomsAreaM2: 0.5 * area, ceilingHeightM: volume / area, control: 'THERMOSTAT', differences: { stopDropK: 0.5, fullSpeedRiseK: 3, startRiseK: 1.5 },
      maxFlowM3PerHour: 9000, maxPowerW: 30, flowStatus: 'JUSTIFIED', powerStatus: 'DECLARED' }])
    expect(codes(mapped)).toContain('CEILING_FANS_READ')
    expect(codes(approximated)).toEqual(expect.arrayContaining(['CEILING_FAN_CODES', 'CEILING_FAN_CONTROLS', 'OFFICE_FANS_NOT_COMPARED']))
  })
  it.each([['for the night', { Us: 0 }], ['in more rooms than are in use', { Rat_surf: 0.71, Nb: 40 }], ['with another part in use', { Rat_Us: 0.6 }], ['with an unknown control', { Mode_gestion_brasseur: 3 }]])('stop the calculation %s', (_, changes) => {
    expect(codes(fans(changes).blockers)).toEqual(['OFFICE_CEILING_FANS'])
  })
  it('stop it in a cooled group (p. 993), and count for nothing when there are none', () => {
    expect(codes(fans({}, change(file, ['<Is_Climatise>0<', '<Is_Climatise>1<'])).blockers)).toContain('OFFICE_CEILING_FANS')
    expect(fans({ Nb: 0 }).declaration).toEqual(importRseeOffice(file).declaration)
  })
})

it('reads a unit that blows air from the rooms in again, and names a share that its flows contradict (AMB-587)', () => {
  const again = recirculating(file), { declaration, approximated } = importRseeOffice(again), { unit } = declaration.officeEquipment.ventilation
  // The code of its outlets for control by people does not count (p. 337).
  expect(unit).toMatchObject({ recirculation: { control: 'OPTIMISED', leastFreshAirUpToC: 12, allFreshAirAtC: 18 }, supply: { terminals: [{ flowInUse: 400, flowWhenEmpty: 40, freshFlowInUse: 160, control: 'NONE' }] },
    extract: { terminals: [{ flowInUse: 400, flowWhenEmpty: 40, control: 'NONE' }] }, fans: { supply: { inUseW: 100, whenEmptyW: 10 }, extract: { inUseW: 90, whenEmptyW: 9 } } })
  expect(codes(approximated)).toContain('OFFICE_RECIRCULATION')
  const named = share => codes(importRseeOffice(again.replace('<T_ENC>', `<T_aux_AN>${share}</T_aux_AN><T_ENC>`)).approximated).includes('FRESH_SHARE_CONTRADICTED')
  expect([0.4, 40, 0.25].map(named)).toEqual([false, false, true])
})

it.each([[3, 'TEMPERATURE'], [4, 'FLOW']])('reads a unit of type %i that follows the need of the rooms for the DH, and its first calculation alone for the Cep where it has no coils (AMB-595, AMB-658)', (type, follows) => {
  const { declaration, approximated, withoutCep } = importRseeOffice(recirculating(electricOffice.replace('<Type_Humidification_Ete>0<', '<Type_Humidification_Ete>2<'), type)), { unit } = declaration.officeEquipment.ventilation
  expect(unit.recirculation.follows).toBe(follows)
  const own = follows === 'FLOW' ? { fans: { supply: { freshInUseW: 30 } }, extract: { terminals: [{ freshFlowInUse: 160 }] }, evaporativeCooling: { roomsAboveC: 24, flow: { startsAfterK: 1, overK: 2 } } } : { evaporativeCooling: { roomsAboveC: 24 } }
  expect(unit).toMatchObject(own)
  expect([codes(approximated).includes('OFFICE_UNIT_BY_NEED'), codes(withoutCep)]).toEqual([true, []])
  expect(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))).preflight).toMatchObject({ dh: { status: 'ready' }, thc: { status: 'ready' } })
  // A coil without water, or outlets that say what it serves, keeps its DH alone.
  const bare = importRseeOffice(recirculating(electricOffice.replace('<Is_Prechaud>0<', '<Is_Prechaud>1<'), type))
  expect([bare.blockers, codes(bare.withoutCep)]).toEqual([[], ['OFFICE_UNIT_COILS']])
})

it('leaves out a code that a unit with fresh air alone cannot use, and says so (AMB-601)', () => {
  const own = read(), coded = read(['<Type_Ventilation_Mecanique>1<', '<Type_CTA_DAC>1</Type_CTA_DAC><Type_Ventilation_Mecanique>1<'])
  expect(coded.declaration).toEqual(own.declaration)
  expect([own, coded].map(({ approximated }) => codes(approximated).includes('OFFICE_UNIT_CODE_UNUSED'))).toEqual([false, true])
})

describe('what stands in the way', () => {
  it.each([
    ['another air handling unit', 'OFFICE_VENTILATION_SYSTEM', ['<Type_Ventilation_Mecanique>1<', '<Type_Ventilation_Mecanique>5<']],
    ['a humidifier in the fresh air', 'OFFICE_VENTILATION_SYSTEM', ['<Type_Humidification_Ete>2<', '<Type_Humidification_Ete>1<']],
    ['a code that the format does not explain', 'OFFICE_UNIT_CODE', ['<Type_Ventilation_Mecanique>1<', '<Type_CTA_DAC>2</Type_CTA_DAC><Type_Ventilation_Mecanique>1<']],
    ['a system that is not there', 'OFFICE_VENTILATION_SYSTEM', ['<Id_Systeme_Mecanique>2<', '<Id_Systeme_Mecanique>9<']],
    ['a control beside the factor of another', 'OFFICE_VENTILATION_VALUES', ['<Cndbnr_Value>0.8<', '<Cndbnr_Value>0.6<']],
    ['extra ventilation without its settings', 'OFFICE_VENTILATION_VALUES', ['>21 8 23 20 2 12<', '>21 8<']],
    ['an exchanger without efficiency', 'OFFICE_VENTILATION_VALUES', ['<Epsilon>0.8<', '<Epsilon>0<']],
    ['lamps with an unknown control', 'OFFICE_LAMP_VALUES', ['<Gest_Ecl>1<', '<Gest_Ecl>7<']]
  ])('is %s', (_, code, pair) => {
    const { declaration, blockers } = read(pair)
    expect(declaration).toBeUndefined()
    expect(codes(blockers)).toEqual([code])
  })
  it.each([['without all its flows', ['', '']], ['with more fresh air than it moves', ['<Qv_souf_ZN_occ>160<', '<Qv_souf_ZN_occ>500<']], ['with its limits in the wrong order', ['<T_ENC>12<', '<T_ENC>19<']]])('is a unit that blows air in again %s', (_, pair) => {
    const again = recirculating(file), text = pair[0] ? change(again, pair) : again.replace(/<Qv_souf_CH>.*?<\/Qv_souf_CH>/, '')
    expect(codes(importRseeOffice(text).blockers)).toEqual(['OFFICE_VENTILATION_VALUES'])
  })
  it('is another use: this function reads offices, and the others homes', () => {
    expect(() => importRseeOffice(syntheticRsee({}))).toThrow(/importRseeSummer/)
    expect(() => importRseeSummer(file)).toThrow(/importRseeOffice/)
  })
})

it('leaves what importRsee gives as it was: the Bbio alone', () => {
  const { declaration } = importRsee(file)
  expect(declaration).not.toHaveProperty('officeEquipment')
  expect(JSON.stringify(declaration)).not.toContain('lamps')
})
it('has the highest value allowed when the file has the date and the category', () => {
  expect(importRseeOffice(file).declaration.dhFiling).toBeUndefined()
  const dated = read(['</Simu>', '<Date_depot_PC>2025-02-01</Date_depot_PC></Simu>'], ['<SU>100<', '<Categorie_CE>1</Categorie_CE><SU>100<'])
  expect(dated.declaration.dhFiling).toEqual({ permitDepositDate: '2025-02-01', category: 1 })
})
describe('windows that open automatically (AMB-394 and AMB-584)', () => {
  const automatic = settings => ['<Has_Gestion_Auto_Ouverture>0<', '<Param_OuvBaie_Ete>' + settings + '</Param_OuvBaie_Ete><Has_Gestion_Auto_Ouverture>1<']
  it('follow the default settings of the text when those of the file are zero', () => {
    const { declaration, mapped } = read(automatic('0 0 0 0 0 0')), { automaticWindows } = declaration.officeEquipment
    expect(codes(mapped)).toContain('AUTOMATIC_WINDOWS')
    expect(automaticWindows).toHaveLength(1)
    expect(declaration.building.envelope.windows.find(({ id }) => id === automaticWindows[0]).aouvMaxFraction).toBeGreaterThan(0)
    expect(importRseeOffice(file).declaration.officeEquipment).not.toHaveProperty('automaticWindows')
  })
  it('take their own settings when the code of the file says so, and the default ones when it says that', () => {
    const numbers = code => read(['<Has_Gestion_Auto_Ouverture>0<', `<Param_OuvBaie_Hiver>3 1 26 2 12 18</Param_OuvBaie_Hiver><Param_OuvBaie_MiSaison>3 1 24 2 10 18</Param_OuvBaie_MiSaison>
      <Param_OuvBaie_Ete>2.5 1 21 0 8 16</Param_OuvBaie_Ete><Valeur_Declaree_Defaut_Ouverture_Baie_Auto>${code}</Valeur_Declaree_Defaut_Ouverture_Baie_Auto><Has_Gestion_Auto_Ouverture>1<`])
    const own = numbers(1), byDefault = numbers(2), [window] = own.declaration.officeEquipment.automaticWindows
    // By equation 343 of the 2012 method: shut at 21 °C, from 22 °C, from 23.5 °C and open at 24.5 °C.
    expect(window.coolingSeason).toEqual({ shutAtC: 21, shutsBelowC: 22, opensAboveC: 23.5, openAtC: 24.5, outdoorShutAtC: 8, outdoorOpenAtC: 16, outdoorColderByK: 0 })
    expect([window.heatingSeason.shutAtC, window.betweenSeasons.shutAtC, codes(own.approximated).includes('AUTOMATIC_WINDOWS_OWN')]).toEqual([26, 24, true])
    expect([byDefault.declaration.officeEquipment.automaticWindows, codes(byDefault.approximated).includes('AUTOMATIC_WINDOWS_CODE')]).toEqual([[window.id], true])
    expect([numbers(0), read(automatic('3 1 26 2 12 18'))].map(({ declaration, blockers }) => [declaration, codes(blockers)])).toEqual(Array(2).fill([undefined, ['OFFICE_WINDOW_SETTINGS']]))
  })
})
describe('the rule closest to official results', () => {
  const { declaration } = importRseeOffice(file), climate = teachingClimate(siteOf(declaration))
  // The fast calculation wants at least 10 W/m² in offices, or a power for the lamps on the desks.
  declaration.building.zones[0].groups[0].roomLighting.locals[0].lamps.powerWPerM2 = 12
  const run = async changes => (await simulate(compileBioclimatic({ ...declaration, officeEquipment: { ...declaration.officeEquipment, ...changes } }, climate), { indicators: ['dh'] })).dh
  it('comes with the closest rules of a study, and leaves the study itself as it was', () => {
    const study = compileBioclimatic(declaration, climate), profilesOf = each => ['comfortProfile', 'energyProfile'].map(key => bioclimaticDeclaration(each).officeEquipment[key])
    expect([profilesOf(closestToOfficialResults(study)), profilesOf(study)]).toEqual([['closest', 'closest'], [undefined, undefined]])
  })
  it('is the rules that offices take, without those about homes', async () => {
    const [published, closest, named] = [await run({}), await run({ comfortProfile: 'closest' }), await run({ comfortProfile: 'hypotheses:' + officeProfileWords('dh').join('+') })].map(({ detail }) => detail)
    expect(published.calculationBasis).toEqual({ kind: 'PUBLISHED_METHOD', profile: 'published' })
    expect([closest.calculationBasis.profile, closest.calculationBasis.rules.map(({ id }) => id).sort()]).toEqual(['closest', ['OPAQUE_WINTER_FACTOR', 'WINDOWS_ON_RETURN', 'NO_HORIZON_ON_WALLS', 'SHUTTER_DAY_ENDS_AT_21_UTC', 'BRIDGE_HORIZONTAL_SUN', 'DOUBLE_FLOW_AIR_MASS', 'AIR_DENSITY_WITHOUT_HUMIDITY', 'ROOF_LEAK_AT_ZONE_HEIGHT', 'ROOM_DAYLIGHT_DIVIDED_TWICE', 'MEETING_ROOM_AT_500_LUX',
      'BLIND_KEEPS_U_VALUE', 'BLIND_AS_IN_BBIO', 'ASSUMED_SHUTTER_LIMITS', 'EVAPORATION_AS_PRINTED', 'EXCHANGER_WITHOUT_BYPASS_STAYS_ON', 'DUCTS_LEAK_IN_EXTRA_VENTILATION', 'EXCHANGER_RUNS_IN_FROST', 'WINDOWS_AT_SETPOINT', 'WINDOWS_FOLLOW_NIGHT', 'WINDOWS_IN_HEATING_SEASON', 'WINDOWS_TO_UNHEATED_SPACES', 'LAMPS_WARM_NEXT_HOUR', 'SEASON_AT_8_UTC', 'NO_ASSUMED_HOT_WATER', 'SLOW_STORAGE_STANDS_STILL', 'HOT_WATER_AT_FULL_LOAD', 'BOILER_HEAT_BY_SERVICE', 'BOILER_EFFICIENCY_IN_USE'].sort()])
    expect(closest.degreeHours).toBeLessThan(published.degreeHours)
    expect(named.degreeHours).toBe(closest.degreeHours)
    expect((await run({ comfortProfile: 'hypotheses:evaporation' })).detail.degreeHours).toBeLessThan(published.degreeHours)
  }, 60_000)
  it('goes with windows that open by themselves, which leave less heat than people do', async () => {
    const open = declaration.building.envelope.windows.filter(bay => bay.aouvMaxFraction > 0).map(({ id }) => id)
    const [byHand, automatic] = [await run({}), await run({ automaticWindows: open })].map(({ detail }) => detail.degreeHours)
    expect(automatic).toBeLessThan(byHand)
    const study = compileBioclimatic({ ...declaration, officeEquipment: { ...declaration.officeEquipment, automaticWindows: open } }, climate), fast = await loadFast()
    expect(fast.dh(study).dh).toBeCloseTo(automatic, 5)
    expect((await run({ automaticWindows: [] })).detail.degreeHours).toBe(byHand)
  }, 60_000)
  // AMB-397. Without the rule the tanks that the text assumes warm the rooms.
  it('leaves out the hot water that the project does not have, in the fast calculation too', async () => {
    const none = { hotWater: { kind: 'NONE_IN_THE_PROJECT' } }, profile = { ...none, comfortProfile: 'hypotheses:no-assumed-water' }
    const equipment = { ...declaration.officeEquipment }
    delete equipment.hotWater
    const undeclared = compileBioclimatic({ ...declaration, officeEquipment: equipment }, climate)
    const [assumed, left, without] = [await run(none), await run(profile), (await simulate(undeclared, { indicators: ['dh'] })).dh].map(({ value }) => value)
    expect(left).toBe(without)
    expect(left).toBeLessThan(assumed)
    const study = compileBioclimatic({ ...declaration, officeEquipment: { ...declaration.officeEquipment, ...profile } }, climate), fast = await loadFast()
    expect(fast.dh(study).dh).toBeCloseTo(left, 5)
  }, 60_000)
  it('takes no rule that was found in homes, and no window that stays shut', () => {
    const compile = changes => () => compileBioclimatic({ ...declaration, officeEquipment: { ...declaration.officeEquipment, ...changes } }, climate)
    expect(compile({ comfortProfile: 'hypotheses:opaque-sun+fans' })).toThrow(/comfortProfile|homes/)
    expect(compile({ comfortProfile: 'fans' })).toThrow(/comfortProfile|homes/)
    for (const word of ['fans', 'air-between-storeys', 'wind-sector-limit']) expect(compile({ comfortProfile: 'hypotheses:' + word })).toThrow(/found in homes only/)
    for (const word of ['no-hall-light', 'no-horizon-on-walls']) expect(compile({ energyProfile: 'hypotheses:' + word })).toThrow(/energyProfile|homes/)
    expect(compile({ automaticWindows: ['no-window'] })).toThrow(/windows that open/)
    const [{ id }] = declaration.building.envelope.windows.filter(bay => bay.aouvMaxFraction > 0), own = { shutAtC: 22, shutsBelowC: 23, opensAboveC: 25, openAtC: 26, outdoorShutAtC: 8, outdoorOpenAtC: 16, outdoorColderByK: 2 }
    const seasons = { id, heatingSeason: own, betweenSeasons: own, coolingSeason: own }
    expect(compile({ automaticWindows: [seasons] })).not.toThrow()
    expect(compile({ automaticWindows: [{ ...seasons, coolingSeason: { ...own, openAtC: 25 } }] })).toThrow(/Figures 61 and 62/)
  })
})

describe('the hot water', () => {
  const values = object => Object.entries(object).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
  const taps = own => '<Emetteur_ECS_Collection><Emetteur_ECS>' + values({ Rat_em_e: 1, nu_gr_em_e: 60, part_em_e_melangeurs: 0.5, part_em_e_mitigeur_thermo: 0.5, app_ecs: 1, ...own }) +
    '<Distribution_Groupe_ECS>' + values({ nb_dist_2nd_e: 1, delta_lvc: 0, l_vc_2nd_e: 9, l_hvc_2nd_e: 0, d_int_2nd_e: 14, Id_Dist_Primaire: 7 }) + '</Distribution_Groupe_ECS></Emetteur_ECS></Emetteur_ECS_Collection>'
  const element = 'Source_Ballon_Base_Effet_Joule'
  const plant = '<Generation><Index>5</Index><Pos_Gen>1</Pos_Gen><Production_Stockage_ECS_Collection><Production_Stockage>' + values({ Type_prod_stockage: 0, nb_assembl: 2, V_tot: 50, UA_S: 0.6, Valeur_Certifiee_Justifiee_Defaut: 1,
    Theta_Cons: 55, Theta_Max: 65, type_gest_th_base: 0, Statut_Delta_Theta_Base: 1, Delta_Theta_base: 5, z_reg_base: 1 }) +
    `<Source_Ballon_Base_Collection><${element}><Rdim>1</Rdim><Pmax>2</Pmax></${element}></Source_Ballon_Base_Collection></Production_Stockage></Production_Stockage_ECS_Collection></Generation>`
  const branch = '<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS><Index>7</Index><Type_Reseau_Intergroupe_ECS>0</Type_Reseau_Intergroupe_ECS><Id_Gen>5</Id_Gen></Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>'
  const collection = file.includes('<Generation_Collection>') ? ['<Generation_Collection>', '<Generation_Collection>' + plant] : ['<Batiment_Collection>', '<Generation_Collection>' + plant + '</Generation_Collection><Batiment_Collection>']
  const withTanks = (own = {}, ...pairs) => read(collection, ['<Batiment_Collection>', branch + '<Batiment_Collection>'], ['<Eclairage_Collection>', taps(own) + '<Eclairage_Collection>'], ...pairs)

  it('is that of the small tanks which the text assumes when the file has none', () => {
    const { declaration, approximated } = importRseeOffice(file)
    expect(declaration.officeEquipment.hotWater).toEqual({ kind: 'NONE_IN_THE_PROJECT' })
    expect(codes(approximated)).toContain('HOT_WATER_ASSUMED')
  })
  it('comes from the electric tanks of the file, with its taps and pipes', async () => {
    const { declaration, mapped } = withTanks()
    expect(codes(mapped)).toContain('OFFICE_HOT_WATER')
    expect(declaration.officeEquipment.hotWater).toEqual({ kind: 'ELECTRIC_TANKS', count: 2, volumeL: 50, nominalPowerW: 2000, maximumTemperatureC: 65, loss: { status: 'JUSTIFIED', wattsPerKelvin: 0.6 },
      controller: { sensorZone: 1, programming: 'PERMANENT', hysteresis: { status: 'DECLARED', kelvin: 5 } }, needAreaM2: 60,
      taps: { mixingShares: { ordinary: 0.5, economic: 0.5, timed: 0 }, applianceClass: 'SHOWERS_ONLY' }, pipes: { lengthM: 9, internalDiameterM: 0.014, temperatureC: 53 } })
    const { dh } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh'] })
    expect(dh.status).toBe('computed')
  }, 90000)
  it.each([['a heat pump', {}, [element, 'Source_Ballon_Base_Thermodynamique_Elec'], ['/' + element, '/Source_Ballon_Base_Thermodynamique_Elec']], ['taps of a part of the group', { Rat_em_e: 0.5 }]])('is not counted from %s', (_, own, ...pairs) => {
    const { declaration, approximated } = withTanks(own, ...pairs)
    expect(declaration.officeEquipment).not.toHaveProperty('hotWater')
    expect(codes(approximated)).toContain('HOT_WATER_NOT_COUNTED')
  })
  it('comes from tanks outside the heated rooms, outdoors when the file names no space', () => {
    const placed = own => withTanks({}, ['<Index>5</Index><Pos_Gen>1</Pos_Gen>', `<Index>5</Index><Pos_Gen>0</Pos_Gen><Id_Et>${own}</Id_Et>`])
    expect(placed(0).declaration.officeEquipment.hotWater).toMatchObject({ kind: 'ELECTRIC_TANKS', outsideBufferFactor: 1 })
    expect(codes(placed(0).approximated)).toContain('OUTDOOR_PLANT')
    expect(placed(987).declaration.officeEquipment).not.toHaveProperty('hotWater')
  })
  it('is refused where it contradicts itself', () => {
    const { declaration } = importRseeOffice(file), { building } = declaration, large = globalThis.structuredClone(declaration)
    expect(() => compileBioclimatic({ ...declaration, officeEquipment: { ...declaration.officeEquipment, hotWater: { kind: 'BOILER' } } }, teachingClimate(siteOf(declaration)))).toThrow(/officeEquipment.hotWater/)
    large.officeEquipment.hotWater = { kind: 'NONE_IN_THE_PROJECT', storeyAreasM2: [building.zones[0].groups[0].area / 3] }
    expect(() => compileBioclimatic(large, teachingClimate(siteOf(declaration)))).toThrow(/each storey/)
  })
})

describe('the energy', () => {
  const equipment = (...pairs) => importRseeOffice(change(electricOffice, ...pairs)).declaration.officeEquipment
  it('comes from electric heaters and a store for bicycles', async () => {
    const { declaration, mapped, approximated, blockers } = importRseeOffice(electricOffice)
    expect(blockers).toEqual([])
    expect(codes(mapped)).toEqual(expect.arrayContaining(['OFFICE_HEATERS', 'OFFICE_CAR_PARKS']))
    expect(codes(approximated)).not.toContain('HEATING_REPRESENTED')
    const { heating, heatingEmitter, carParks } = declaration.officeEquipment
    expect(heating).toEqual({ kind: 'ELECTRIC', restart: 'CLOCK_WITH_ROOM_CONTROL', nominalPowerW: 6000 })
    expect(heatingEmitter).toEqual({ convectionCategory: 'WALL_RADIANT', spatialClass: 'B3', ceilingBand: 'BELOW_4', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' } })
    expect(carParks.parks[0]).toMatchObject({ places: 6, lighting: { installedPowerW: 50, whenClosed: 'OFF', presenceDetection: { weekdays: [[0, 24]] } }, ventilation: 'NONE' })
    const { dh, office } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['dh', 'cep'] })
    expect(dh.status).toBe('computed')
    expect(office.cep.status).toBe('computed')
    // The fans of the two systems, the heaters and the assumed tank all use electricity. This office gets warmer than the rules allow, so its lump sum for cooling is the largest: 0.009 × (1150 − 350) kWh of primary energy.
    const { heating: heat, hotWater, lighting, ventilation, cooling } = office.cep.detail.finalKWhPerM2
    for (const used of [heat, hotWater, lighting, ventilation]) expect(used).toBeGreaterThan(0)
    expect(dh.value).toBeGreaterThan(1150)
    expect(cooling).toBeCloseTo(7.2 / 2.3, 9)
    // A control that opens the windows in the cold too makes the heaters work more (AMB-394 and AMB-584).
    const always = { shutAtC: 5, shutsBelowC: 6, opensAboveC: 7, openAtC: 8, outdoorShutAtC: -31, outdoorOpenAtC: -30, outdoorColderByK: 0 }
    const automaticWindows = declaration.building.envelope.windows.filter(bay => bay.aouvMaxFraction > 0).map(({ id }) => ({ id, heatingSeason: always, betweenSeasons: always, coolingSeason: always }))
    const aired = await simulate(compileBioclimatic({ ...declaration, officeEquipment: { ...declaration.officeEquipment, automaticWindows } }, teachingClimate(siteOf(declaration))), { indicators: ['cep'] })
    expect(aired.office.cep.detail.finalKWhPerM2.heating).toBeGreaterThan(heat)
  }, 90000)
  it.each([['a heat pump', ['<Generateur_Effet_Joule>', '<PAC>'], ['</Generateur_Effet_Joule>', '</PAC>']], ['pipes that lose heat', ['<Id_Gen>5<', '<Lvc_Prim>4</Lvc_Prim><Id_Gen>5<']],
    ['heaters of two kinds', ['<Rat_s_ch>0.4<', '<detection_presence>1</detection_presence><Rat_s_ch>0.4<']], ['no programme', ['<Type_Pgrm_Ch>2<', '<Type_Pgrm_Ch>0<']],
    ['a coil that warms the fresh air', ['<Is_Prechaud>0<', '<Is_Prechaud>1<']], ['cooling', ['<Is_Climatise>0<', '<Is_Climatise>1<']], ['a car park without a power', ['<Pec_ins>0.05<', '<Pec_ins>0<']],
    ['solar panels', ['<Parking_Collection>', '<PV_install_Collection><PV_install/></PV_install_Collection><Parking_Collection>']]])('is not calculated with %s, and the DH is', (_, ...pairs) => {
    const { officeEquipment, notes } = (({ declaration, approximated }) => ({ officeEquipment: declaration.officeEquipment, notes: codes(approximated) }))(importRseeOffice(change(electricOffice, ...pairs)))
    expect(officeEquipment).not.toHaveProperty('heating')
    expect(officeEquipment).not.toHaveProperty('carParks')
    expect(officeEquipment.heatingEmitter.temporalControl).toBe('TOTAL_SHUTOFF')
    expect(notes).toEqual(expect.arrayContaining(['HEATING_REPRESENTED', 'OFFICE_ENERGY_NOT_COUNTED']))
  })
  it.each([['OFFICE_HEATING', ['<Type_Pgrm_Ch>2<', '<Type_Pgrm_Ch>0<']], ['OFFICE_PREHEATING', ['<Is_Prechaud>0<', '<Is_Prechaud>1<']], ['OFFICE_COOLING', ['<Is_Climatise>0<', '<Is_Climatise>1<']],
    ['OFFICE_COOLING', ['<Is_Prechaud>0<', '<Is_Prefroid>1</Is_Prefroid><Is_Prechaud>0<']], ['OFFICE_AIR_TREATMENT', ['<Is_Prechaud>0<', '<Is_Antigel>1</Is_Antigel><Is_Prechaud>0<']],
    ['OFFICE_LIFTS', ['<Batiment_Collection><Batiment>', '<Batiment_Collection><Batiment><Ascenseur_Collection><Ascenseur/></Ascenseur_Collection>']],
    ['OFFICE_SOLAR_VALUES', ['<Batiment_Collection><Batiment>', '<Batiment_Collection><Batiment><PV_install_Collection><PV_install/></PV_install_Collection>']],
    ['OFFICE_CAR_PARK_VALUES', ['<Pec_ins>0.05<', '<Pec_ins>0<']], ['OFFICE_WATER', ['<Emetteur_Collection>', '<Emetteur_ECS_Collection><Emetteur_ECS/></Emetteur_ECS_Collection><Emetteur_Collection>']]])('names what a Cep would miss: %s', (code, pair) => {
    expect(codes(importRseeOffice(change(electricOffice, pair)).withoutCep)).toEqual([code])
  })
  it('names nothing when it has all, and everything that is in the way otherwise', () => {
    expect(importRseeOffice(electricOffice).withoutCep).toEqual([])
    expect(codes(importRseeOffice(change(electricOffice, ['<Is_Climatise>0<', '<Is_Climatise>1<'], ['<Type_Pgrm_Ch>2<', '<Type_Pgrm_Ch>0<'])).withoutCep)).toEqual(['OFFICE_HEATING', 'OFFICE_COOLING'])
  })
  it('lets the heaters that are there give all the heat, when some rooms have none', () => {
    const { declaration, approximated } = importRseeOffice(change(electricOffice, ['<Rat_s_ch>0.4<', '<Rat_s_ch>0.2<']))
    expect(declaration.officeEquipment).toEqual(importRseeOffice(electricOffice).declaration.officeEquipment)
    expect(codes(approximated)).toContain('ROOMS_WITHOUT_EMITTER')
    expect(codes(importRseeOffice(electricOffice).approximated)).not.toContain('ROOMS_WITHOUT_EMITTER')
  })
  describe('from machines that warm the air', () => {
    const withMachines = (...pairs) => importRseeOffice(machineOffice(...pairs))
    it('has the machine and the power of all fans', async () => {
      const { declaration, mapped } = withMachines(), { heating, heatingEmitter } = declaration.officeEquipment
      expect(codes(mapped)).toContain('OFFICE_AIR_MACHINES')
      expect(codes(mapped)).not.toContain('OFFICE_HEATERS')
      expect(heating).toEqual({ kind: 'AIR_TO_AIR', restart: 'CLOCK_WITH_ROOM_CONTROL', fans: { control: 'STOPS_WITHOUT_NEED', highSpeedW: 600, middleSpeedW: 300, lowSpeedW: 150 },
        machine: { identicalMachines: 2, idleRatio: { status: 'SOURCE_DEFAULT' }, limits: { selector: 'NONE' }, compressor: { kind: 'VARIABLE', emitterTypology: 4, continuous: { status: 'SOURCE_DEFAULT' } },
          performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [7], indoorAirTemperaturesC: [20], cop: [[4]], absorbedPowerW: [[1500]], performanceStatus: [['CERTIFIED']], nominalHeatingPowerAt7W: 6000 } } })
      expect(heatingEmitter).toMatchObject({ convectionCategory: 'AIR_HEATING', spatialClass: 'C' })
      const { office } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['cep'] })
      expect(office.cep.status).toBe('computed')
    }, 90000)
    it.each([['fans that people set by hand', ['<Gest_vcv>3<', '<Gest_vcv>1<']], ['a machine that takes air from ducts', ['<Source_Amont_Air>1<', '<Pvent_Gaine>50</Pvent_Gaine><Source_Amont_Air>1<']], ['a machine of 120 kW', [' 1.5 0', ' 30 0']],
      ['generators that heat no room', ['<Generation><Index>5<', '<Generation><Index>99</Index><Generateur_Collection><Generateur_Effet_Joule/></Generateur_Collection></Generation><Generation><Index>5<']], ['water at a constant temperature', ['<Type_Gestion_Chaud_Gen>2<', '<Type_Gestion_Chaud_Gen>1<']]])('is not calculated with %s', (_, ...pairs) => {
      const { declaration, approximated } = withMachines(...pairs)
      expect(declaration.officeEquipment).not.toHaveProperty('heating')
      expect(codes(approximated)).toContain('OFFICE_ENERGY_NOT_COUNTED')
    })
  })
  describe('from a heat network, under solar panels', () => {
    const networked = (...pairs) => importRseeOffice(networkOffice(...pairs))
    const flow = { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', designDepartureC: 60 }, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', designDropK: 10, residualFlowM3PerHour: 0.2 }
    it('has the substation, both circuits, the shared pipes and the panels', async () => {
      const { declaration, mapped, approximated } = networked(), { heating, photovoltaic, ventilation } = declaration.officeEquipment
      expect(codes(mapped)).toEqual(expect.arrayContaining(['OFFICE_HEAT_NETWORK', 'OFFICE_PANELS', 'PREHEATING_COIL']))
      expect(codes(approximated)).not.toContain('WINTER_AIR_TREATMENT')
      expect(ventilation.unit.preheating).toEqual({ outdoorBelowC: 14, supplyC: 18 })
      expect(heating).toEqual({ kind: 'HEAT_NETWORK', restart: 'CLOCK_WITH_ROOM_CONTROL', radiators: { ...flow, nominalFlowM3PerHour: 2, pumpPowerW: 20 }, airUnit: { ...flow, nominalFlowM3PerHour: 1, pumpPowerW: 30 },
        substation: { network: 'LOW_TEMPERATURE_WATER', insulationClass: 3, count: 1, nominalPowerW: 60000, renewableShare: 0.7, location: 'HEATED_VOLUME' },
        sharedPipes: { heatedLengthM: 80, heatedLinearUWattsPerMK: 0.3, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0, bufferThermalCoefficient: 1, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', pumpPowerW: 100 } })
      expect(photovoltaic.fields[0].inverter.efficiency.points.map(point => point.loadRatio)).toEqual([0.05, 0.1, 0.2, 0.25, 0.5, 0.75, 1])
      const { office } = await simulate(compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), { indicators: ['cep', 'finalEnergy'] })
      expect(office.finalEnergy.detail.photovoltaic.producedKWh).toBeGreaterThan(0)
      expect(office.cep.detail.networkHeatKWhPerM2).toBeGreaterThan(0)
    }, 90000)
    // AMB-650: the same rooms with two boilers. Efficiencies on the lower heating value become 97 / 1.11 and 91 / 1.08 on the higher.
    it('may have gas or wood boilers in place of the network', async () => {
      const gas = importRseeOffice(boilerOffice()), wood = importRseeOffice(boilerOffice({ Generateur: 6, Class_Chaud_Bois: 5, R_pn: 91, R_Pint: 92, TypeCombustibleBois: 1, Alim_Chaudiere_Bois: 3 }))
      for (const { mapped } of [gas, wood]) expect(codes(mapped)).toEqual(expect.arrayContaining(['OFFICE_BOILER', 'PREHEATING_COIL']))
      const ofGas = gas.declaration.officeEquipment.heating, ofWood = wood.declaration.officeEquipment.heating
      expect(ofGas).toMatchObject({ kind: 'BOILER', radiators: { ...flow, nominalFlowM3PerHour: 2 }, airUnit: { nominalFlowM3PerHour: 1 },
        boiler: { kind: 'NATURAL_GAS_CONDENSING_BOILER', count: 2, location: 'HEATED_VOLUME', nominalPower: 20000, intermediatePower: 6000, standbyLoss: { value: 60 }, nominalEfficiency: { valuePercentPCS: expect.closeTo(87.387, 3) } } })
      expect(ofWood.boiler).toMatchObject({ kind: 'WOOD_BOILER', fuel: 'PELLETS', loading: 'AUTOMATIC_FAN', nominalEfficiency: { valuePercentPCS: expect.closeTo(84.259, 3) } })
      const { office } = await simulate(compileBioclimatic(gas.declaration, teachingClimate(siteOf(gas.declaration))), { indicators: ['cep', 'finalEnergy'] })
      expect(office.finalEnergy.detail.fuel).toMatchObject({ carrier: 'NATURAL_GAS', hotWaterKWh: 0 })
      // A boiler of the lowest sort, for which the library has no rules in offices, and one for hot water alone.
      for (const own of [{ Generateur: 1 }, { Id_Fou_Gen_1: 3 }, { Is_Cogeneration: 1 }]) expect(importRseeOffice(boilerOffice(own)).declaration.officeEquipment).not.toHaveProperty('heating')
    }, 90000)
    it('gives the hours of its year, which add up to the year, and none when a selection leaves them out', async () => {
      const { declaration } = networked(), compiled = compileBioclimatic(declaration, teachingClimate(siteOf(declaration))), seen = []
      const { office, hours } = await simulate(compiled, { indicators: ['finalEnergy'], hours: 'all', onProgress: ({ mode, completed }) => seen.push(mode + completed) })
      const { detail } = office.finalEnergy, sum = read => hours.office.reduce((total, row) => total + read(row), 0) / 1000
      expect(hours.office.map(({ hour }) => hour)).toEqual(Array.from({ length: 8760 }, (_, hour) => hour))
      expect(hours.energy).toEqual([])
      expect([seen.length, seen[0], seen.at(-1)]).toEqual([12, 'thc744', 'thc8760'])
      for (const use of Object.keys(detail.uses)) expect(sum(row => row.uses[use] * (1 - row.coveredShare)), use).toBeCloseTo(detail.uses[use], 6)
      expect(sum(row => row.heatingGivenWh)).toBeCloseTo(detail.heatingKWh, 6)
      expect(sum(row => row.networkHeatWh)).toBeCloseTo(detail.networkHeatKWh, 6)
      expect(sum(row => row.producedWh)).toBeCloseTo(detail.photovoltaic.producedKWh, 6)
      // The substation gives the rooms and the supplied air their heat, and that of its pipes.
      expect(sum(row => row.heatingAskedWh)).toBeLessThan(detail.heatingKWh)
      expect((await simulate(compiled, { indicators: ['finalEnergy'], hours: [12] })).hours.office).toEqual([hours.office[12]])
      expect((await simulate(compiled, { indicators: ['finalEnergy'] })).hours).not.toHaveProperty('office')
    }, 120000)
    describe('with electric tanks in the same generation (AMB-412)', () => {
      const tag = object => Object.entries(object).map(([name, value]) => `<${name}>${value}</${name}>`).join('')
      const source = '<Source_Ballon_Base_Effet_Joule><Rdim>1</Rdim><Pmax>2</Pmax><Id_Fou_Gen>3</Id_Fou_Gen></Source_Ballon_Base_Effet_Joule>'
      const tanks = '<Production_Stockage_ECS_Collection><Production_Stockage>' + tag({ Id_Fou_Sto: 3, Type_prod_stockage: 0, nb_assembl: 2, V_tot: 50, UA_S: 0.6, Valeur_Certifiee_Justifiee_Defaut: 1, Theta_Cons: 55, Theta_Max: 65,
        type_gest_th_base: 0, Statut_Delta_Theta_Base: 2, z_reg_base: 1 }) + `<Source_Ballon_Base_Collection>${source}</Source_Ballon_Base_Collection></Production_Stockage></Production_Stockage_ECS_Collection>`
      const taps = '<Emetteur_ECS_Collection><Emetteur_ECS>' + tag({ Rat_em_e: 1, nu_gr_em_e: 60, part_em_e_melangeurs: 1, app_ecs: 1 }) + '<Distribution_Groupe_ECS>' +
        tag({ nb_dist_2nd_e: 1, delta_lvc: 0, l_vc_2nd_e: 9, l_hvc_2nd_e: 0, d_int_2nd_e: 14, Id_Dist_Primaire: 7 }) + '</Distribution_Groupe_ECS></Emetteur_ECS></Emetteur_ECS_Collection>'
      const branch = `<Distribution_Intergroupe_ECS_Collection><Distribution_Intergroupe_ECS>${tag({ Index: 7, Type_Reseau_Intergroupe_ECS: 0, Id_Gen: 5 })}</Distribution_Intergroupe_ECS></Distribution_Intergroupe_ECS_Collection>`
      const beside = (...pairs) => networked(['</Generateur_Collection></Generation>', `</Generateur_Collection>${tanks}</Generation>`], ['<Batiment_Collection>', branch + '<Batiment_Collection>'], ['<Eclairage_Collection>', taps + '<Eclairage_Collection>'], ...pairs)
      it('heats the rooms from the network and the water with electricity', async () => {
        const { officeEquipment: { heating, hotWater }, ...rest } = beside().declaration
        expect(heating).toEqual(networked().declaration.officeEquipment.heating)
        expect(hotWater).toMatchObject({ kind: 'ELECTRIC_TANKS', count: 2, nominalPowerW: 2000 })
        const { office, hours } = await simulate(compileBioclimatic({ ...rest, officeEquipment: beside().declaration.officeEquipment }, teachingClimate(siteOf(rest))), { indicators: ['finalEnergy'], hours: 'all' })
        // What the network gives depends on the rooms alone, also in a restart, and the elements keep the tanks warm all year.
        const summer = hours.office.slice(4400, 5400)
        expect(Math.max(...summer.map(row => row.networkHeatWh))).toBe(0)
        expect(summer.reduce((sum, row) => sum + row.uses.hotWater, 0)).toBeGreaterThan(0)
        const { detail } = office.finalEnergy
        expect(detail.uses.hotWater).toBeGreaterThan(hours.office.reduce((sum, row) => sum + row.hotWaterWh, 0) / 1000)
        expect(detail.networkHeatKWh).toBeGreaterThan(detail.heatingKWh)
      }, 90000)
      it.each([['an element that also heats the rooms', ['<Id_Fou_Gen>3<', '<Id_Fou_Gen>4<']], ['tanks that also heat the rooms', ['<Id_Fou_Sto>3<', '<Id_Fou_Sto>4<']], ['tanks that do not say what they are for', ['<Id_Fou_Sto>3</Id_Fou_Sto>', '']],
        ['a second substation in the tank', [source, source + '<Source_Ballon_Base_Reseau_Fourniture><Id_Fou_Gen>3</Id_Fou_Gen></Source_Ballon_Base_Reseau_Fourniture>']], ['tanks that no tap leads to', ['<Id_Dist_Primaire>7<', '<Id_Dist_Primaire>8<']],
        ['a substation that also makes hot water', ['<Id_Fou_Gen>1<', '<Id_Fou_Gen>4<']]])('is not calculated with %s', (_, ...pairs) => {
        const { declaration, approximated } = beside(...pairs)
        expect(declaration.officeEquipment).not.toHaveProperty('heating')
        expect(codes(approximated)).toContain('OFFICE_ENERGY_NOT_COUNTED')
      })
    })
    it.each([['pipes with losses to the coil', [coil, coil.replace('<Lvc>0<', '<Lvc>9<')]], ['a substation for hot water', ['<Id_Fou_Gen>1<', '<Id_Fou_Gen>4<']], ['a network without its renewable part', ['<RatENR_rdch>0.7</RatENR_rdch>', '']],
      ['a coil that nothing heats', [coil, '']], ['a curve of five points', ['0.7 0.8 0.9 0.91 0.92 0.93 0.94', '0.7 0.8 0.9 0.91 0.92']], ['a circuit without its flow', ['<Qnom_Ch>2</Qnom_Ch>', '']]])('is not calculated with %s', (_, ...pairs) => {
      const { declaration, approximated } = networked(...pairs)
      expect(declaration.officeEquipment).not.toHaveProperty('heating')
      expect(codes(approximated)).toContain('OFFICE_ENERGY_NOT_COUNTED')
    })
  })
  it('takes the regulation of the heaters from the file', () => {
    expect(equipment(['<Couple_Regulateur_Emetteur_Chaud>1<', '<Couple_Regulateur_Emetteur_Chaud>0<'], ['<Couple_Regulateur_Emetteur_Chaud>1<', '<Couple_Regulateur_Emetteur_Chaud>0<'], ['<Type_Pgrm_Ch>2<', '<Type_Pgrm_Ch>3<']))
      .toMatchObject({ heating: { restart: 'OPTIMIZER' }, heatingEmitter: { temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'NO_TOTAL_SHUTOFF' } } })
  })
})
