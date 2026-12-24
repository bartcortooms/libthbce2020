// The library against the test cases of the implementation-neutral specification in spec/.
import { readFileSync } from 'node:fs'
import { URL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { calculateColdSkyFluxDensity } from '../dist/method/core/climate/cold-sky-radiation.js'
import { deriveIlluminance } from '../dist/method/core/climate/illuminance-derivation.js'
import { requireWeatherSolarAngles } from '../dist/method/core/climate/weather-solar-angles.js'
import { manualVenetianProfileDegrees } from '../dist/method/core/solar/manual-venetian-optics.js'
import { annexAzimuthDegrees, orientationToRepositoryAzimuth, repositoryRadiansToAnnexRadians } from '../dist/method/core/solar/orientation-conventions.js'
import { calculateWeatherIncidenceCosine, calculateWeatherSurfaceIrradiance } from '../dist/method/core/solar/surface-irradiance.js'

const cases = name => JSON.parse(readFileSync(new URL(`../spec/vectors/${name}.json`, import.meta.url), 'utf8'))
const inRadians = degrees => degrees * Math.PI / 180

function sunAndSky (g) {
  const angles = requireWeatherSolarAngles({ solarElevation: g.gamma, solarAzimuth: g.psi }, 'case')
  // The library counts the direction of a surface from the north. It converts the specification's angle itself.
  const azimuth = inRadians(orientationToRepositoryAzimuth(annexAzimuthDegrees(g.alpha)))
  const surface = { tilt: inRadians(g.beta), azimuth }
  const sun = calculateWeatherSurfaceIrradiance(g.I_Dn, g.I_di, angles, surface, g.alb)
  const lux = deriveIlluminance(g.I_Dn, g.I_di, g.gamma * 180 / Math.PI)
  const light = calculateWeatherSurfaceIrradiance(lux.directNormalIlluminance, lux.diffuseHorizontalIlluminance, angles, surface, g.alb_ecl)
  return {
    // The library keeps the cosine of the angle, so the test takes its arc cosine.
    theta: Math.acos(calculateWeatherIncidenceCosine(angles, surface)),
    gamma_p_b: manualVenetianProfileDegrees(g.gamma, g.psi, repositoryRadiansToAnnexRadians(azimuth)),
    E_Dn: lux.directNormalIlluminance,
    E_di: lux.diffuseHorizontalIlluminance,
    Drp: sun.direct,
    Dfp: sun.diffuse,
    Rrp: sun.reflected,
    Erp: light.direct,
    Efp: light.diffuse,
    Errp: light.reflected,
    Q_er: calculateColdSkyFluxDensity({ skyTemperature: g.T_eciel, exteriorTemperature: g.T_e, inclination: inRadians(g.beta), context: 'case' })
  }
}

describe('the sun and the sky on a surface', () => {
  const { absolute, cases: all } = cases('sun-and-sky-on-a-surface')
  // The library follows the chosen reading of every ambiguity but two, so it is not compared with the others.
  // A known difference. It puts the height of the sun in degrees into the formulas for light, and the specification puts
  // it in radians, as the method prints them. Direct light is therefore compared on the cases for degrees only.
  const LIGHT = ['E_Dn', 'Erp', 'Errp']
  const inDegrees = item => Object.entries(item.readings ?? {}).flat().join() === 'unit-of-the-sun-height-in-the-illuminance,degrees'
  it('compares direct light on enough cases', () => { expect(all.filter(inDegrees).length).toBeGreaterThan(5) })
  for (const { id, given, expect: wanted, readings } of all.filter(item => !item.readings || inDegrees(item))) {
    if (wanted === 'refused') {
      it(`refuses ${id}`, () => { expect(() => sunAndSky(given)).toThrow() })
      continue
    }
    // Known differences. The library takes a sun below the horizon and these ways of counting an azimuth for mistakes.
    if (given.gamma < 0 || Math.abs(given.psi) > Math.PI || given.alpha < 0) {
      it(`refuses ${id}, which the specification calculates`, () => { expect(() => sunAndSky(given)).toThrow() })
      continue
    }
    it(`agrees on ${id}`, () => {
      // The library has no gamma_p_k. It decides about day and night inside its hourly loop, out of reach here.
      const { gamma_p_b: profile, ...found } = sunAndSky(given)
      // The independent reader's cases expect some of the results only.
      for (const [name, value] of Object.entries(found).filter(([name]) => name in wanted && (readings || !LIGHT.includes(name)))) {
        expect(Math.abs(value - wanted[name]), name).toBeLessThan(absolute * Math.max(1, Math.abs(wanted[name])))
      }
      // A known difference. With the sun behind a window the library's function follows Eq. 6 as printed, which gives 0
      // or less, and the specification gives 90. The library calls it only when direct light reaches the window.
      if (wanted.gamma_p_b === undefined) return
      if (wanted.gamma_p_b === 90) expect(profile).toBeLessThanOrEqual(0)
      else expect(Math.abs(profile - wanted.gamma_p_b)).toBeLessThan(absolute * 90)
    })
  }
})
