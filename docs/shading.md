# Why do shutters improve comfort but increase electricity use here?

Fit the same manual exterior roller shutter to each of the four sliding windows in the [electric lesson house](houses.md). The windows cover 13 m², including 6 m² facing south. Both houses have electric wall panels, the same hot water cylinder and **no mechanical cooling**. The only physical change is the shutter assembly.

```js
import {
  compare, compile, exampleHouse, exampleShading, simulate, siteOf, teachingClimate
} from 'libthbce2020'

const bare = exampleHouse('electric')
const shutters = exampleShading()
const climate = teachingClimate(siteOf(bare))
const before = await simulate(compile(bare, climate))
const after = await simulate(compile(shutters, climate))
const difference = compare(before, after)
if (difference.notes.length) console.log(difference.notes)
console.table(difference.changes)
console.table(difference.months.map(m => ({ month: m.month, ...m.bbio, dh: m.dh })))
```

## What changed in the teaching climate?

Each difference is the shutter case minus the bare case, rounded after subtraction. These are results on invented weather and equipment. They describe this example only.

| Annual quantity | Bare | Shutters | Change |
| --- | ---: | ---: | ---: |
| Th-B heating need, kWh | 2,192.97 | 2,464.62 | +271.65 |
| Th-B cooling need, kWh | 1,635.23 | 1,023.22 | −612.01 |
| Th-B lighting need, kWh | 135.63 | 145.09 | +9.46 |
| Bbio, points | 109.66 | 101.33 | −8.33 |
| Summer discomfort DH, °C·h | 1,747.68 | 1,201.67 | −546.02 |
| Imported electricity, kWh | 5,740.95 | 6,084.42 | +343.47 |
| Cep and Cep,nr, each in kWh of primary energy per m² | 183.64 | 193.50 | +9.86 |

Shutters cut summer solar gains and admit less daylight. They also intercept useful sun when heating is needed. With 76 m² of reference area, the three contributions to the Bbio change are about +7.15 points for heating, −16.11 for cooling and +0.62 for lighting. You can reproduce the total with `(2 × (Δheating + Δcooling) + 5 × Δlighting) / 76` using kWh. The monthly table helps locate those effects.

**Why do imports rise?** Th-B measures the cooling need even in a house with no air conditioner. This house spends zero electricity on cooling in both Th-C runs, so lower cooling need saves no compressor electricity. Th-C simulates actual equipment and controls separately. Its imports cannot be recovered by summing the three Th-B changes. Cep also includes a conventional cooling allowance for this uncooled house. Inspect `after.cep.detail.coolingForfait` when Cep has status `computed`.

## What a shutter changes each hour

The [editable declaration](../src/shading.ts) adds the following fields to `shutters.envelope.windowTypes.clear`. All product figures are invented for this exercise. They describe the complete installed window with its shutter in place.

| Input | Meaning in this exercise |
| --- | --- |
| `pmType`, `gpmControl`, `pmMotorized` | One `volet` per window, manual control without a motor. The [manual control model](../src/method/core/solar/gpm-control.ts) calculates a closure fraction from occupancy, daylight and seasonal conditions, including temperature history. |
| `uValueWithPM` | Heat transfer falls from 1.35 to 1.12 W/(m²·K) when fully covered. At a fixed 20 K difference across all 13 m² that reduces transmission by 59.8 W. |
| `protectedAssembledSolarFactors` | Each triple describes direct transmission, inward heat transfer and heat from an interior-ventilated air layer. The [solar model](../src/method/core/solar/sw-components.ts) uses `c` for Th-B and Th-C, and `e` for Th-D. The sums fall from 0.54 to 0.065 and from 0.48 to 0.058, respectively. |
| `protectedLightTransmission` | Integrated global and diffuse light transmission change from 0.62 and 0.08 to 0.028 and 0.016. The [daylight model](../src/method/core/lighting/einat.ts) uses these independently of the solar factors. |
| `pmAirPassageClass` | The assumed shutter has no projection and a 5% perforated curtain. Class 1 gives 10% air passage at full closure under [Annexe III Table 40](../src/method/core/ventilation/pm-air-passage.ts). |

Consider the south window. Its maximum open area is 6 × 0.4 = 2.4 m². With the shutter halfway down, Annexe III equation 239 limits that opening to 2.4 × (0.5 + 0.5 × 0.10) = **1.32 m²**. The window controls may request less. Closing a shutter can therefore also limit cooling by ventilation.

A roller blind worked by hand is declared the same way, with `pmType: 'store_enroulable'` and `pmStoreIsExterior`. People at home raise a blind that hangs outside from 10 m/s of wind ([AMB-210](interpretations/shutters.md)).

## An automatic control

An automatic control closes a shutter or a roller blind from the light on the window and the temperature of the room (Annexe III §5.9.3.4, Figure 44). Declare it on the window type. The library calculates it in Bbio, DH and Cep.

```js
const automatic = exampleShading()
const type = automatic.envelope.windowTypes.clear
delete type.pmMotorized
Object.assign(type, {
  gpmControl: 'auto',
  gpmClockType: 1, // 0 no clock, 1 twilight, 2 set times (gpmDaySchedule)
  pmDetecPres: false,
  gpmAutoController: { eclimAutoLux: 32000, tophLimHighC: 25, tophLimLowC: 24 }
})
```

**The settings have no default.** Table 33 gives the light limit and the two temperature limits no conventional value, and neither does the library: leaving one out is refused. The figures above only illustrate. Makers offer 10,000 to 80,000 lux and 24 to 26 °C, so calculate a house at both ends when the product is not known. An exterior roller blind also needs the wind speed at which it goes up (`vventlimAutoMs`).

**The DH depends on the settings.** On this example it is 1,202 °C·h with manual shutters, 868 with a control that closes from 10,000 lux and 24 °C, and 1,170 with one that waits for 80,000 lux and 26 °C. This rests on our reading that every house has a cooling season in Th-D, which opens the summer rows of Figure 44 ([AMB-088](interpretations/seasons.md#every-group-has-a-cooling-season-in-th-d-amb-088)). Another reading, on what happens after a hot day, is still open ([AMB-087](interpretations/shutters.md)). No official answer is known on either.

**With set times** (`gpmClockType: 2`), give a day for each season in `gpmDaySchedule`, for example `{ winter: { startHour: 8, endHour: 20 }, mid: …, summer: … }`. This day runs from 8:00 to 20:00, legal time. The times go from 1 to 24, and a day that ends before it starts is always night ([AMB-158](interpretations/shutters.md#automatic-shutters-and-roller-blinds)).

**The clock is for the control only.** People at home overrule it on a part of the windows, an eighth in a house. For that part it is night when no light falls on the window, whatever the clock says ([AMB-219](interpretations/shutters.md)).

**Limits that are never reached do not keep the shutter open.** In summer Figure 44 closes it by day to 75 % when nobody is at home, and at night to 50 % or more. Outside summer it is closed at night.

**To follow a shutter by the hour**, ask for `hours` and read `hours.comfort`. Each row has `bays[i].shade.rprot`, the closed share of that window, and `previousDayMaxOperativeC`, the highest temperature in the rooms on the day before. From 26.5 °C that second value makes people close more (§5.9.3.6). It is a temperature indoors, not outdoors. A few hundredths of a degree can so [change the next day](small-changes.md#a-hot-day-step-by-step).

## A Venetian blind

A Venetian blind (`pmType: 'store_venitien'`) lets in sun by the angle of its slats, so it has a set of factors for each height of the sun in place of one for the covered window. Declare them three times, for Bbio, Cep and DH: `manualVenetianOptics`, `manualVenetianOpticsThC` and `manualVenetianOpticsThD`. The window must be vertical, without a fin, an overhang or a sunspace before it.

- **By hand** (`gpmControl: 'manual'`): the slats stand at 45°, and closed in DH ([AMB-026](interpretations/shutters.md)).
- **Automatic** (`gpmControl: 'auto'`): the control looks at the light and the wind, not at the temperature (Figure 46, [AMB-212](interpretations/shutters.md)). The slats stand at 45°, or follow the sun with factors of the kind `SUN_TRACKING_BAY`. Both limits have to be declared. For no wind limit, give a speed that is never reached, such as 100 m/s.

```js
Object.assign(type, {
  pmType: 'store_venitien', pmStoreIsExterior: true,
  gpmControl: 'auto', gpmClockType: 1,
  gpmAutoController: { eclimAutoLux: 32000, vventlimAutoMs: 8 }
})
```

Both limits have no default. The wind limit is for a blind outside. Leave out `pmMotorized`, `pmDetecPres` and the temperature limits: the method has no such inputs for this blind. The window `landing` of the [combined house](../examples/combined-house.json) is a complete example, with invented values.

## Isolate the insulating effect

Try a third run with a hypothetical shutter that adds no thermal resistance. Keep its solar, light and air passage data identical. Compare this run against the original shutter case to isolate the effect of deleting the U-value improvement, including any feedback through controls.

```js
const sameU = exampleShading()
sameU.id = 'lesson-shutters-same-u'
const product = sameU.envelope.windowTypes.clear
product.uValueWithPM = product.uValue
product.source = 'Synthetic sensitivity test with the same U-value at every closure fraction'
const third = await simulate(compile(sameU, climate))
console.table(compare(after, third).changes)
```

The compact house currently requires one consistent choice for all openable windows. Keep every window on the shared type for this comparison. For a real design, replace the invented data and their attribution together.
