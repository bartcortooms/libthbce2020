// A whole year of the invented office of the specification (spec/year/buildings/office-with-electric-radiators.yaml), calculated by the library.
// The specification was written from the text alone. Its office has timetables, setpoints and weather of its own, which replace those of the library here.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { beforeAll, expect, it, vi } from 'vitest'
import { BUREAUX_LIGHTING_PARAMETERS } from '../dist/method/core/lighting/bureaux-lighting.js'
import { compileBioclimatic, loadClimate, simulate, siteOf } from '../dist/index.js'

const invented = await vi.hoisted(async () => {
  const { readFileSync } = await import('node:fs')
  return JSON.parse(readFileSync(new globalThis.URL('../spec/year/buildings/office-with-electric-radiators-timetables.json', import.meta.url), 'utf8'))
})

vi.mock('../dist/method/core/internal-gains/bureaux-scenario.js', async original => {
  const real = await original()
  const { conventionalMonthWeek } = await import('../dist/method/core/calendar/conventional-calendar.js')
  const { values, tables } = invented
  /** Both factors of a timetable. After week 52 comes the first week again (p. 56). */
  const factors = ({ week, year }, day, hour) => {
    const { month, weekOfMonth } = conventionalMonthWeek(day) ?? { month: 1, weekOfMonth: 1 }
    return [year[month - 1][weekOfMonth - 1], week[(day - 1) % 7][hour]]
  }
  const times = (...at) => factors(...at).reduce((a, b) => a * b)
  const sum = (day, hour, ofRoom) => values.Rat_loc.reduce((total, share, room) => total + share * ofRoom(room, name => times(tables[name].rooms[room], day, hour)), 0)
  const people = (day, hour, each) => times(tables.p_occ, day, hour) * sum(day, hour, (room, rate) => values.N_occ_nom[room] * each[room] * rate('t_occ'))
  return {
    ...real,
    BUREAUX_SETPOINTS: {
      heating: { normal: values.theta_iich_plus, reducedShort: values.theta_iich_0, reducedLong: values.theta_iich_minus },
      cooling: { normal: values.theta_iifr_plus, reducedShort: values.theta_iifr_0, reducedLong: values.theta_iifr_minus }
    },
    BUREAUX_REFERENCE_WEEK_OCCUPIED_HOURS: tables.p_occ.week.flat().reduce((a, b) => a + b),
    getBureauxZoneOccupancy: (...at) => times(tables.p_occ, ...at) === 1,
    getBureauxSetpointScenario: (...at) => Math.min(...factors(tables.p_ch, ...at)),
    getBureauxVentilationIndicator: (...at) => times(tables.p_vent, ...at) === 1,
    getBureauxLightingIndicator: (...at) => times(tables.p_light, ...at),
    getBureauxInternalGainsPerM2: (...at) => ({
      occupantsWPerM2: people(...at, values.Q_max_occ),
      occupantMoistureKgPerHPerM2: people(...at, values.w_max_occ),
      equipmentWPerM2: sum(...at, (room, rate) => values.Q_max_proc[room] * rate('t_ch')),
      equipmentMoistureKgPerHPerM2: sum(...at, (room, rate) => values.w_max_proc[room] * rate('t_w'))
    })
  }
})

/**
 * The library reads some rules in another way than the specification, and both say so. The test takes the readings of the specification:
 * - A warm hour counts half of its excess towards the start of the cooling season (Eq. 61 as printed, `factor-of-the-warm-gap`). AMB-036 counts all of it.
 * - The sums over four weeks are 28 days from 9 h to 9 h, 671 or 673 hours when the clock changes (`clock-change`). AMB-037 has 672 hours.
 * - A window opens over 2 °C (Eq. 242, `start-of-opening`), only while the room gets warmer, and closes only while it cools down
 *   (`path-between-the-branches`). AMB-217 has 1 °C, as Figure 62 draws it, and AMB-166 stays between the two branches.
 * - At exactly the highest outdoor temperature the window is still open (`exactly-at-the-limit`). AMB-162 shuts it. One hour of this year has it.
 */
const readings = vi.hoisted(() => ({ ofTheSpecification: true }))
vi.mock('../dist/method/core/seasonal/season-authorization-thb.js', async original => {
  const real = await original()
  const nineOClock = hour => hour - hour % 24 + (hour >= 1896 && hour < 7032 ? 7 : 8)
  return { ...real, SeasonAuthorizationThB: class extends real.SeasonAuthorizationThB {
    sum(values, from, to) {
      if (!readings.ofTheSpecification) return super.sum(values, from, to)
      return super.sum(values, to - from === 672 ? nineOClock(from) : from, to) * (values === this.dhFr ? 0.5 : 1)
    }
  } }
})

vi.mock('../dist/method/core/ventilation/bay-opening.js', async original => {
  const real = await original()
  const between = x => Math.min(Math.max(x, 0), 1)
  let before
  return { ...real, computeModExtManualThB: (outdoor, ...rest) => real.computeModExtManualThB(readings.ofTheSpecification && outdoor === rest[1] - 1 ? outdoor - 1e-12 : outdoor, ...rest), computeRouvThetaOpManualThB: input => {
    if (!readings.ofTheSpecification) return real.computeRouvThetaOpManualThB(input)
    const { thetaOpPrevC: room, prevRatio, occupied, thetaIifrC, isHeatingSeasonWithoutCooling } = input
    const earlier = before ?? room, open = thetaIifrC + (isHeatingSeasonWithoutCooling ? 1 : -1)
    before = room
    if (!occupied || room <= open - 3) return 0
    if (room >= open) return 1
    return room >= earlier ? Math.max(prevRatio, between((room - open + 2) / 2)) : Math.min(prevRatio, between(room - open + 3))
  } }
})

const read = path => JSON.parse(readFileSync(new URL('../spec/year/' + path, import.meta.url), 'utf8'))
const { house, walls, bridges, windows, every_window: bay } = read('buildings/office-with-electric-radiators-house.json')
const wanted = read('buildings/office-with-electric-radiators.json').calculations['Th-B']

/** The formulas of spec/year/weather.json, written out. A weather file has degrees, and 0 for a sun below the horizon. */
function weather() {
  const { sin, cos, tan, asin, atan, exp, log, sqrt, floor, max, min, PI } = Math
  const cloud = Object.values(read('weather.json').tables.cloud.values)
  const round = (x, n) => floor(n * x + 0.5) / n
  const rows = Array.from({ length: 8760 }, (_, i) => {
    const day = floor(i / 24), clock = i - 24 * day + 0.5, c = cloud[day % 11]
    const latitude = 47 * PI / 180, declination = 23.45 * PI / 180 * sin(2 * PI * (285 + day) / 365)
    const angle = 15 * PI / 180 * (clock + 2 / 15 - 12)
    const height = asin(sin(latitude) * sin(declination) + cos(latitude) * cos(declination) * cos(angle))
    const south = cos(angle) * sin(latitude) - tan(declination) * cos(latitude)
    const azimuth = 2 * atan(sin(angle) / (sqrt(sin(angle) ** 2 + south ** 2) + south))
    const up = max(sin(height), 0), season = -cos(2 * PI * (day - 20) / 365)
    const mean = 11.5 + 8 * season + 3 * sin(2 * PI * day / 9.3) + 2 * sin(2 * PI * day / 23), swing = 2 + 1.5 * season + 3 * (1 - c)
    const air = mean + swing * cos(2 * PI * (clock - 14.5) / 24), coldest = mean - swing
    const vapour = min(6.11 * exp(log(10) * 7.5 * coldest / (237.3 + coldest)) * 0.95, 25)
    return [i, round(air, 100), round(622 * vapour / (1013.25 - vapour), 1000), round(12 + 4 * season, 100), round(air - 20 + 15 * c, 100),
      up > 0.02 ? round(1000 * exp(-0.14 / up) * (1 - c), 10) : 0, round(up * (90 + 260 * c * (1 - 0.35 * c)), 10),
      round(3 + 1.5 * sin(2 * PI * day / 7.7) + cos(2 * PI * (clock - 14) / 24), 100), max(round(height, 1e5), 0) * 180 / PI, round(azimuth, 1e5) * 180 / PI]
  })
  return ['h,Te0,we0,Teau,Teciel,IDn,Idi,Vent,Gamma,Psi', ...rows.map(row => row.join(','))].join('\n')
}

const groupId = 'group'
/** The specification starts with the humidity of the outdoor air in the first hour, at the height of the site. */
const firstHumidity = 0.003516
const directions = { 0: 'S', 90: 'W', 180: 'N', 270: 'E' }
const inTheOpen = factors => ({ exposure: 'EXTERIOR', azimuthalMasks: [], nearMasks: [], factorSource: 'DECLARED', ...factors, bSolar: 1 })
const surface = (item, i) => ({ id: 'surface-' + i, name: item.name, groupId, area: item.A_k, uValue: item.U_k })
const factors = when => ({ c: { sw1: bay[`Sw1_${when}_c`], sw2: bay[`Sw2_${when}_c`], sw3: bay[`Sw3_${when}_c`] }, e: { sw1: bay[`Sw1_${when}_e`], sw2: bay[`Sw2_${when}_e`], sw3: bay[`Sw3_${when}_e`] } })
const upright = walls.filter(({ Incl_k }) => Incl_k === 'vertical')

const office = {
  id: 'office-of-the-specification', assumptions: [],
  building: {
    id: 'office', name: 'Office',
    location: { climateZone: 'H1b', altitude: house.Alt, latitude: 47, longitude: 2, timeZone: 1, department: house.departement, postalCode: '45000' },
    noiseZone: house.expo_BR,
    envelope: {
      walls: upright.map((item, i) => ({ ...surface(item, i), orientation: directions[item.alpha], inclination: 90,
        opaqueSolar: inTheOpen({ sfC: item.S_f_c_k, sfE: item.S_f_e_k }) })),
      roofs: walls.filter(({ Incl_k }) => Incl_k === 'upward').map((item, i) => ({ ...surface(item, 10 + i), orientation: 'H', inclination: 0,
        opaqueSolar: inTheOpen({ sfC: item.S_f_c_k, sfE: item.S_f_e_k }) })),
      // The crawl space is in its U-value, as the ground is here.
      floors: walls.filter(({ Incl_k }) => Incl_k === 'downward').map((item, i) => ({ ...surface(item, 20 + i), perimeter: 64, type: 'GROUND_CONTACT', bFactor: 1 })),
      windows: windows.map((item, i) => ({ id: 'bay-' + i, name: item.name, type: 'window', groupId, area: item.A_b, orientation: directions[item.alpha_b], inclination: 90,
        uValue: bay.U_sp_vert, uValueWithPM: bay.U_ap_vert, assembledSolarFactors: factors('sp'), protectedAssembledSolarFactors: factors('ap'),
        bareLight: { kind: 'declared-integrated', tliSp: bay.Tli_sp, tlidSp: bay.Tlid_sp }, protectedLightTransmission: { global: bay.Tli_ap, diffuse: bay.Tlid_ap },
        revealNearMask: { kind: 'none' },
        baySolar: { exposure: 'EXTERIOR_AIR', azimuthalMasks: [], bSolar: 1, nearMasks: item.d_hm === 0 ? []
          : [{ kind: 'horizontal-head', depth: item.d_hm, clearance: item.d_hp, width: item.l_p, height: item.h_p, engineeringAssumption: 'AMB-043' }] },
        aouvMaxFraction: bay.Rouvmax_b, openingType: 'coulissant', hasSecondPM: false,
        pmType: 'store_enroulable', pmStoreIsExterior: true, pmAirPassageClass: Number(bay.Typo_PM), gpmControl: 'manual', pmMotorized: false })),
      linearThermalBridges: bridges.map((item, i) => ({ id: 'bridge-' + i, name: item.name, type: 'declared', groupIds: [groupId], bFactor: 1,
        ratioPsiBoundary: { kind: 'EXTERIOR' }, psiValue: item.Psi_l, length: item.l_l,
        radiation: { mode: 'DETAILED', annexAzimuth: item.alpha, inclination: item.beta, masks: 'NONE', exposure: { kind: 'EXTERIOR' }, sfC: item.S_f_c_l, sfE: item.S_f_e_l } })),
      pointThermalBridges: [], q4PaSurf: house.Q_4Pa_mesure[0], windExposure: 'average'
    },
    regulatoryReferenceSurface: { basis: 'SU', value: house.SU_gr, scope: { kind: 'whole-building' },
      provenance: { source: 'spec/year', sourceField: 'SU_gr' } },
    zones: [{ id: 'zone', name: 'Offices', usage: 3, isHeated: true, isCooled: false,
      infiltrationGeometry: { hZone: house.h_zone, pressureHeightBand: 'BELOW_15_M', winterTraversant: true },
      groups: [{ id: groupId, name: 'Offices', zoneId: 'zone', area: house.A_gr, volume: house.V, height: house.V / house.A_gr, inertiaClass: 3,
        openingStackHeight: { kind: 'GENERAL' },
        bureauxLighting: { kind: 'COMPLETE_GROUP_AREA', locals: ['OFFICE', 'MEETING_ROOM', 'CIRCULATION', 'SANITARY'].map((type, i) => ({ id: type, type,
          areaRatio: [0.62, 0.12, 0.22, 0.04][i], daylightAccessRatio: [0.8, 0.7, 0.15, 0][i] })) } }] }]
  },
  bbio: { initialization: { mode: 'fixed', fixed: { air: 19, mass: 18 } }, initialHumidity: [{ groupId, endHour: 0, humidity: firstHumidity }] }
}

let report, climate
beforeAll(async () => {
  // The edition of 2026 has 50 lux for a meeting room (Tableau 78, p. 480), which the specification follows. The library has the 500 lux of the editions before (AMB-363).
  BUREAUX_LIGHTING_PARAMETERS.MEETING_ROOM.eiRefLux = 50
  climate = await loadClimate({ location: siteOf(office), thBC: { csv: weather(), source: 'spec/year/weather.json', id: 'invented' } })
  report = await simulate(compileBioclimatic(office, climate), { hours: 'all' })
}, 120000)

const near = (found, expected, digits = 8) => expect(found).toBeCloseTo(expected, digits)

it('has the heating, the cooling and the light of the specification', () => {
  const { SREF, B_Ch, B_Fr, B_Ecl, Bbio_pts } = wanted.year['bbio-of-a-zone-or-building@group']
  const { value, detail } = report.bbio
  near(detail.referenceSurface.value, SREF)
  near(detail.components.heatingNeeds, B_Ch)
  near(detail.components.coolingNeeds, B_Fr)
  near(detail.components.lightingNeeds, B_Ecl)
  near(value, Bbio_pts)
})

it('has it in each month, with the same hours of heating, cooling, people and open windows', () => {
  const hours = report.hours.bbio, months = Array(12).fill(0), first = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
  const count = test => hours.filter(({ groups: [group] }) => test(group)).length
  for (const { hour, groups: [{ heatingW, coolingW, lightingW }] } of hours) {
    months[first.findLastIndex(day => hour >= 24 * day)] += (2 * heatingW + 2 * coolingW + 5 * lightingW) / 1000 / house.SU_gr
  }
  wanted.year['bbio-of-a-group@group'].Bbio_pts_mois.forEach((points, i) => near(months[i], points))
  const { checks } = wanted
  expect(count(({ heatingAuthorized }) => heatingAuthorized)).toBe(checks['heating season'])
  expect(count(({ coolingAuthorized }) => coolingAuthorized)).toBe(checks['cooling season'])
  expect(count(({ occupied }) => occupied)).toBe(checks['occupied hours'])
  expect(count(({ bays }) => bays.some(({ opening }) => opening.actualM2 > 0))).toBe(checks['hours with a window open'])
  near(hours.reduce((sum, { groups: [{ lightingW }] }) => sum + lightingW / 1000, 0), checks['electricity of the light, kWh'], 6)
})

it('differs by less than half a point with the readings of the library', async () => {
  readings.ofTheSpecification = false
  const { bbio } = await simulate(compileBioclimatic(office, climate))
  expect(Math.abs(bbio.value - report.bbio.value)).toBeGreaterThan(0.01)
  expect(Math.abs(bbio.value - report.bbio.value)).toBeLessThan(0.5)
}, 60000)
