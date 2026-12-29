# Why does a hot hour count?

The summer discomfort indicator (DH) measures the time and magnitude of overheating in a group of rooms. Th-D follows the temperatures of the building with active cooling disabled, including when a cooling system is installed. It keeps the effects of heat storage, ventilation, solar gains, occupants, heating controls and the supported comfort equipment. The group still has a cooling season, which decides when shutters follow their summer rows ([AMB-088](interpretations/seasons.md#every-group-has-a-cooling-season-in-th-d-amb-088)).

Use the [profile experiment](comfort-comparison.md) to compare the published method and a few hypotheses of our own on identical weather. Read the [validation results](validation.md#summer-comfort) before interpreting differences from the official tool.

## Find a spell of overheating

Start with a small annual result, then ask for the detail behind the longest spell in the month with the most DH. Both runs use the same weather, building and full simulation history. The second keeps just the selected hours.

```js
import { compile, exampleHouse, siteOf, teachingClimate, simulate } from 'libthbce2020'

const input = exampleHouse('electric')
const study = compile(input, teachingClimate(siteOf(input)))
const report = await simulate(study, { indicators: ['dh'] })
if (report.dh.status !== 'computed') throw new Error('No summer result')
const months = report.months.filter(m => m.dh > 0)
console.table(months.map(({ month, dh, comfort: c }) => ({
  month, degreeHours: dh, occupiedAdaptiveHours: c.occupiedAdaptiveHours,
  atLimit: c.hoursAtOrAboveComfort, plusTwo: c.hoursAtOrAboveComfortPlusTwoDegrees,
  peakHour: c.peak.hour, peakExcessK: c.peak.excessK,
  first: c.longestEpisode.firstHour, last: c.longestEpisode.lastHour,
  episodeDH: c.longestEpisode.degreeHours
})))

if (months.length) {
  const worst = months.reduce((a, b) => a.dh >= b.dh ? a : b)
  const { firstHour, lastHour } = worst.comfort.longestEpisode
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i)
  const detail = await simulate(study, { indicators: ['dh'], hours })
  if (detail.dh.status !== 'computed') throw new Error('No summer detail')
  const sum = detail.hours.comfort.reduce((total, h) => total + h.degreeHours, 0)
  console.log(worst.month, hours.length, sum)
}
```

With this invented teaching year, July has about 1,416.74 °C·h. The largest excess over the corrected threshold is 9.90 K at UTC index 4936. The longest spell runs from indices 4815 through 4878 inclusive, 64 consecutive hours with a combined 339.61 °C·h. Compare `detail.hours.comfort` at the beginning and end of that spell to see the effect of stored heat.

Each `month.comfort` summary uses every hour of that UTC month, even when only a few rows are recorded. The three counters include equality with the threshold, one degree above it and two degrees above it. A zero contribution ends a spell, including at the threshold itself. Runs split at month boundaries. Equal peaks or durations keep the earliest occurrence. Both `peak` and `longestEpisode` are null if there was no positive contribution. A study without a reported DH result omits the summary.

Run `node bin/study.js --example electric --only dh --format monthly` for the same values in CSV.

## Inspect one day

This example selects 1 August in the conventional UTC year. The solver still advances through all 8,760 hours. Its history reaches August through the actual preceding days, and the annual result includes the rest of the year.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const model = compile(house, teachingClimate(siteOf(house)))
const hours = Array.from({ length: 24 }, (_, hour) => 5088 + hour)
const report = await simulate(model, { indicators: ['dh'], hours })

console.log(report.dh)
const day = report.hours.comfort
if (day?.length) {
  console.table(day.map(h => ({
    utcRow: h.hour,
    legalHour: h.legalHour,
    occupied: h.occupied,
    adaptive: h.adaptiveComfortPeriod,
    outdoor: h.outdoorC,
    rollingOutdoor: h.rollingOutdoorC,
    air: h.end.airC,
    radiant: h.end.radiantC,
    operative: h.operativeC,
    limit: h.correctedComfortC,
    degreeHours: h.degreeHours
  })))
  console.log('Selected day in °C·h', day.reduce((sum, h) => sum + h.degreeHours, 0))
}
```

Look for a time when the outdoor temperature is falling but the room remains hot. Compare `end.massC` and `end.radiantC` with `end.airC`. A building can release stored heat well after solar gains subside. For a second experiment, compare the hour of peak `solar.airW` with the hour of peak `operativeC`.

## Read the calculation

1. **Find the gates.** Both `occupied` and `adaptiveComfortPeriod` must be true. The adaptive period spans the first to last UTC day with a rolling outdoor temperature of at least 16 °C, including cooler days in between. The rolling temperature starts at 0 °C. Each new day keeps 80% of the previous rolling value and adds 20% of the previous day’s outdoor mean. The residential schedule uses `legalHour`, the local conventional start hour. The weather index `hour` starts at zero and the physical endpoint `endHour` starts at one.
2. **Find the threshold.** The residential calculation uses the rolling outdoor temperature and the normal occupied cooling setpoint. For legal start hours 7 through 22 the adaptive threshold is bounded between that setpoint and two degrees above it. For example, at a rolling outdoor temperature of 20 °C the candidate is 0.33 × 20 + 20.8 = 27.4 °C. A 26 °C occupied setpoint allows a threshold from 26 to 28 °C, so this candidate passes unchanged. During the sleep period the threshold equals the occupied setpoint. The raw threshold drives window and fan controls. A ceiling fan's sensation credit, when present, raises the threshold used for discomfort.
3. **Choose the temperature.** The model reports both the hourly mean and final temperatures. Within each, `surfaceC` is the network's resolution node, `radiantC` is the derived mean radiant temperature and `operativeC` is the physical operative temperature. For positive `usefulHeatingW`, the emitter model subtracts the sum of `spatialVariationK` and `temporalVariationK` to give `correctedOperativeC`. When heating delivers zero power, drift is zero. DH consumes the **endpoint** after that correction, exposed directly as `h.operativeC`.
4. **Count the hour.** When both gates are open, the contribution is `max(0, operativeC - correctedComfortC)` for that one hour. The three educational counters use inclusive thresholds at the corrected limit, one degree above it and two degrees above it. All four increments are zero if either gate is closed. Annual totals use unrounded Kelvin differences, so sum the reported increments before rounding for display.

For an occupied hour in the adaptive period with a corrected threshold of 27 °C, the increments are as follows.

| Endpoint | DH (°C·h) | At least 27 °C | At least 28 °C | At least 29 °C |
| --- | ---: | ---: | ---: | ---: |
| 26.5 °C | 0 | 0 | 0 | 0 |
| 27 °C | 0 | 1 | 0 | 0 |
| 28.5 °C | 1.5 | 1 | 1 | 0 |
| 29 °C | 2 | 1 | 1 | 1 |

## Follow the heat and air

- `solar.fs1W` covers the first solar component before distribution. The three node contributions `airW`, `surfaceW` and `massW` already include that distribution. The air term includes `fs3W`. Adding both sets would count some heat twice. The four signed terms `opaqueSolarW`, `opaqueColdSkyW`, `bridgeSolarW` and `bridgeColdSkyW` sum to `envelopeRadiationW`.
- The [window observations](bays.md#follow-the-same-window-in-th-d) in `bays` give the light, solar gains, conductance, shading and air passage of each window. Read `bays[i].shade?.rprot` for the closed fraction, `bays[i].opening?.actualM2` for the area left open and `bays[i].opening?.effectiveMaximumM2` for the cap imposed by the protection. In Th-D each bay has a unique ID and the report gives a range of possible opening ratios. A window can stay closed while retaining a temperature-dependent opening ratio in memory.
- Mechanical extraction has a negative mass flow. Manual window flow supplies a separate exterior stream outside the pressure balance. Humidity is a mass ratio in kg water per kg dry air. `pressureResidualKgPerS` records the numerical remainder.
- `hotWaterRecovery` is the convective and radiative heat from the previous hour's water service. For dedicated gas water heating it covers the pipes. The [heater's own recovered heat](gas-water.md#follow-one-draw-into-the-room) appears separately in `gasWaterHeater`. On a dedicated heat-pump water heater, `heatPumpWaterHeater` shows tank ambient, standing loss and the recovered heat for the following hour. That recovery includes the secondary pipes. Separately recovered gas generation losses have their own route.
- `emitterRequestWh` measures demand at the emitter. The season controller uses the ungated need from the relevant installation. Back losses can raise emitter demand above the useful heat supplied to the room. The Th-C energy ledger reports energy consumption. Where fan equipment is active, compare the current sensation credit with motor heat recovered at the following hour.

## Fans in the living room and the bedrooms

`ceilingFan` declares one type of fan in one room. `ceilingFanEnsemble` declares fans in several rooms, some for the day and some for the night. A house has one or the other.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric'), source = 'Invented fan and rooms'
const product = {
  mounting: 'CEILING_FIXED', control: 'MANUAL', maxFlow: 9000, maxPower: 30,
  flowStatus: 'DECLARED', powerStatus: 'DECLARED', source, basis: 'REFERENCE_EQUIPMENT'
}
const bedroom = (id, area) => ({ kind: 'ENCLOSED_BEDROOM', activity: 'NIGHT', id, area, ceilingHeight: 2.5, source })
house.scenario.actualEquipment.ceilingFans = 'CEILING_FAN'
house.ceilingFanEnsemble = {
  kind: 'SEPARATE_DAY_NIGHT_ROOMS', ensembleId: 'fans', ownership: { kind: 'DISJOINT_ENCLOSED_ROOMS_DISTINCT_TYPES', source },
  day: { ...product, fanTypeId: 'living', period: 'DAY', count: 1,
    servedRoom: { kind: 'ENCLOSED_LIVING_ROOM', activity: 'DAY', id: 'living', area: 30, ceilingHeight: 2.5, source } },
  night: { ...product, fanTypeId: 'bedroom', period: 'NIGHT', count: 3,
    servedRooms: [bedroom('bedroom-1', 11), bedroom('bedroom-2', 9), bedroom('bedroom-3', 8)] }
}
const { dh, cep } = await simulate(compile(house, teachingClimate(siteOf(house))))
console.log(dh.value, cep.value)
```

- **One entry is one type:** the same model with the same use. `count` is the number of fans in all of its rooms together. Give `servedRoom` for one room and `servedRooms` for several.
- **Different models** for the same time of day make a list: `night: [{ ... }, { ... }]`. An enclosed room has one type only.
- **Control:** by hand the method sets the temperatures. A thermostat needs the three differences of the product in K, and a fully automatic control also the temperature at which it starts, in °C. The method has no usual values for them, so they are required. Only `startRise` may be left out for a fully automatic control: it is then 0. ([AMB-400](interpretations/fans.md#ceiling-fans))
  - `control: 'THERMOSTAT', thresholds: { stopDrop: 0.5, maximumRise: 2, startRise: 0 }`: in Th-C, with a setpoint of 26 °C, the fan starts at 26 °C, runs at full speed from 28 °C and stops below 25.5 °C. In DH these temperatures rise with the comfort limit.
  - `control: 'FULLY_AUTOMATIC', thresholds: { stopDrop: 1, maximumRise: 3 }, absoluteTriggerC: 25`: it starts at 25 °C, runs at full speed from 28 °C and stops below 24 °C. A full `StudyDeclaration` has `absoluteTrigger` in kelvin instead.
- **In Cep** the fans run in the warm season of a home without cooling. Their electricity counts with the ventilation, and `hours.energy` has it for each hour in `ceilingFans`. In a cooled home they stay off. (AMB-049)
- **Leave out** the rooms without a fan. `day` or `night` may be left out too.
- **Another day room**, such as a study, is an `ENCLOSED_DAY_ROOM`.
- **The limits of the text for a house:** the rooms with fans cover less than 60 % of the floor area by day, and less than 40 % by night. A fan counts for 15 m² at most. A house beyond them is refused, with the page of the text. ([AMB-106](interpretations/fans.md#ceiling-fans))
- **Flats:** in a `StudyDeclaration` the fans of all flats stand together in one `CEILING_FAN_ENSEMBLE`, with `usage: 'COLLECTIVE_HOUSING'` and `homes`, the number of flats. The limits are then 54 % and 36 %. (AMB-229)

## See where the heat of an hour comes from

`ledger: true` with selected hours adds a heat account of each hour in `report.hours.comfortLedger`. It answers which heat kept the house warm and which way it left.

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const model = compile(house, teachingClimate(siteOf(house)))
const report = await simulate(model, { indicators: ['dh'], hours: [4936], ledger: true })

const lines = report.hours.comfortLedger
console.table(lines.map(({ kind, component, componentId, quantity, attribution, citation }) =>
  ({ kind, component, componentId, Wh: quantity, attribution, citation })))
const sum = kind => lines.filter(l => l.kind === kind).reduce((total, l) => total + l.quantity, 0)
console.log(sum('gain'), sum('loss'), sum('storage'), sum('residual'))
```

At 16:00 UTC on 25 July it is 37.2 °C outside and 37.7 °C in this invented house. The hour brings in 1,908.8 Wh, of which 788.8 Wh is sunlight through the glass and 597.7 Wh comes from occupants, appliances and lighting. Only 624.6 Wh leaves, 539.5 Wh of it through the open windows. The other 1,284.2 Wh stays in the mass, which will give it back during the night. Select hour 4940 to see the reverse: the mass gives back 2,031.5 Wh and the windows carry off 1,865.6 Wh.

**Signs.** Gains minus losses minus storage equals the residual.

| `kind` | A positive quantity | A negative quantity |
| --- | --- | --- |
| `gain` | Heat brought into the group | Heat taken from it |
| `loss` | Heat leaving by that path | Heat entering by it, for example through a wall when it is hotter outside |
| `storage` | The mass warms and keeps the heat | The mass cools and gives heat back |
| `residual` | What the other lines fail to explain. Rounding only, about 10⁻¹⁰ Wh | The same |

A line that is exactly zero is left out. The residual is always there. The lines use the mean temperatures of the hour, as the solver does, and the storage uses the temperatures at its two ends.

**What cannot be attributed.** `attribution` says how each quantity was obtained.

- `direct` is calculated for that line alone. Windows are direct, shutters included.
- `pro-rata` divides one solved flow by the conductances of the elements. The walls, roof, floor and thermal bridges share one path to the mass.
- `aggregate` stays a total. The sunlight absorbed by the opaque envelope, that absorbed by the thermal bridges, and their losses to the cold sky each have one line. The solver uses only their sums.
- Solar gains through the glazing are given by the node they reach and not by window. Read `bays` for each window. Internal gains do not separate occupants, appliances and lighting.
- `air-inlets` and `infiltration` hold all the air drawn in by an extraction system. Only balanced ventilation has a `mechanical-supply` line. Air that leaves has no line: the entering air carries the exchange (Eqs. 333–335).
- `other-groups` is the air that comes from [other groups of the zone](collective.md#groups-that-share-their-air). `otherGroups` in the hourly record gives its mass and its temperature.
- Heat recovered from hot water, a boiler, its pipes or a ceiling fan was released during the preceding hour. The `*-radiative-bay-loss` lines are the parts of radiant heat that leave through the glazing before warming the room ([AMB-040](interpretations/heat-balance.md)).

`hours.ledger` keeps the [Th-B lines](bbio.md) and nothing from this calculation. The two describe different years, so do not add them. The ledger only reads the solver: results are identical without it. Selecting every hour of the year gives several hundred thousand lines.

## Reading limits

The governing sections are Annexe III of the arrêté of 4 August 2021, §§3.1.3.6–8 and 4.5.3.2.1 for outdoor history, §5.21 for thermal state, §8.1.3.9 for emission drift and §13.5.3.1–8 for discomfort. The implementation uses the explicit first-day initialization in §4.5.3.2.1 and the residential cap in the prose of §13.5.3.3 where the printed expressions are inconsistent. The stationary startup and carry of manual opening memory through absence are engineering conventions. Initialization trials do not count as occupied hours or add DH. The teaching climate is synthetic and provides no evidence of official numerical agreement.
