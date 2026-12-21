import { exampleHouse } from './houses.js'

type Electric = ReturnType<typeof exampleHouse<'electric'>>
type WindowType = Electric['envelope']['windowTypes'][string]
type Shutter = WindowType & Required<Pick<WindowType,
  'pmMotorized' | 'pmAirPassageClass' | 'uValueWithPM' | 'protectedLightTransmission'>> & {
    pmType: 'volet'
    gpmControl: 'manual'
    protectedAssembledSolarFactors: Required<NonNullable<WindowType['protectedAssembledSolarFactors']>>
  }
type ShadedHouse = Electric & { envelope: { windowTypes: { clear: Shutter } } }

/** The electric lesson house with one manual exterior roller shutter on each sliding window. */
export function exampleShading(): ShadedHouse {
  const house = exampleHouse('electric')
  const { clear } = house.envelope.windowTypes
  if (!clear || clear.pmType !== undefined || house.envelope.windows.some(bay => bay.typeId !== 'clear')) {
    throw new Error('The shading lesson needs the same unprotected window type on every facade.')
  }
  // 🔧 Synthetic installed data for the window and shutter together. Both seasonal
  // triples and the light pair are independent of the window's bare values.
  const shutter: Shutter = {
    ...clear,
    source: 'Synthetic classroom house — sliding window with a manual exterior roller shutter, no projection, ' +
      '5% perforated area. Invented bare and protected U values, seasonal solar factors and light transmission.',
    pmType: 'volet', gpmControl: 'manual', pmMotorized: false,
    pmAirPassageClass: 1, // ✅ Annexe III Table 40, curtain less than 10% open.
    uValueWithPM: 1.12,
    protectedAssembledSolarFactors: {
      c: { sw1: 0.02, sw2: 0.045, sw3: 0 },
      e: { sw1: 0.018, sw2: 0.04, sw3: 0 }
    },
    protectedLightTransmission: { global: 0.028, diffuse: 0.016 }
  }
  return {
    ...house, id: 'lesson-electric-shutters',
    envelope: { ...house.envelope, windowTypes: { ...house.envelope.windowTypes, clear: shutter } }
  }
}
