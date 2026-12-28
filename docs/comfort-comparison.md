# Which assumption changed the summer result?

A Th-D run has two independent choices. The **weather** supplies the outdoor year. The **comfort profile** selects the calculation made with that year. To isolate one choice, keep the other fixed. The default profile, `published`, follows the published method and documented interpretations.

The others are off unless you ask for them. **Their rules are our own hypotheses.** They are not in the published method. They show how much a summer result depends on a few assumptions, and prove nothing about how any other tool calculates. None certifies a design.

## Run a pair

```js
import {
  compile, exampleHouse, siteOf, teachingClimate, simulate,
  withComfortProfile, comfortProfileOf, compare
} from 'libthbce2020'

const house = exampleHouse('double-flow')
const study = compile(house, teachingClimate(siteOf(house)))
const options = { indicators: ['dh'], hours: [4811, 4812] }
const before = await simulate(study, options)
const after = await simulate(withComfortProfile(study, 'hypotheses:opaque-sun+bridge-sun+vent-air+tank-room'), options)
console.table([before, after].map(report => {
  if (report.dh.status !== 'computed') throw new Error(JSON.stringify(report.dh))
  const noon = report.hours.comfort[1]
  return {
    profile: comfortProfileOf(report),
    degreeHours: report.dh.value,
    supplyKgPerS: noon.supplyKgPerS,
    opaqueW: noon.solar.opaqueSolarW,
    bridgeW: noon.solar.bridgeSolarW,
    occupied: noon.occupied,
    operativeC: noon.operativeC,
    limitC: noon.correctedComfortC
  }
}))
console.log(compare(before, after).changes.dh)
```

The example uses invented weather. Repeat with [local CSVs](climate.md) for a study at your site. The same compiled inputs and weather serve both runs. Temperatures, pressures, controls and water storage evolve independently from startup. A change to morning gains can affect an evening threshold crossing.

```sh
node bin/study.js --example double-flow --only dh
node bin/study.js --example double-flow --only dh --comfort-profile hypotheses:opaque-sun+bridge-sun+vent-air+tank-room
node bin/study.js --example air-air --only dh --comfort-profile hypotheses:opaque-sun+bridge-sun+vent-air+tank-room --hours 0,1,4811,4812 --format hourly
```

## Read the profiles in order

The words after the colon name what changes. The first three hypothesis profiles each keep the rules of the row above and add their own. Keep the same profile across designs in a [shortlist](choices.md).

| Profile | Rules it uses |
| --- | --- |
| `published` | The published method. No hypothesis. |
| `hypotheses:opaque-sun` | `OPAQUE_WINTER_FACTOR` |
| `hypotheses:opaque-sun+bridge-sun` | Adds `BRIDGE_HORIZONTAL_SUN` |
| `hypotheses:opaque-sun+bridge-sun+vent-air+tank-room` | Adds `DOUBLE_FLOW_AIR_MASS`, `EXTRACT_AIR_DENSITY` and `TANK_ROOM_20C` |
| `hypotheses:air-between-storeys` | `AIR_BETWEEN_STOREYS` alone |
| `hypotheses:opaque-sun+bridge-sun+air-between-storeys` | The two rules for the sun and `AIR_BETWEEN_STOREYS` |
| `hypotheses:windows` | `WINDOWS_AT_SETPOINT` and `WINDOWS_FOLLOW_NIGHT` |
| `hypotheses:opaque-sun+bridge-sun+windows` | The two rules for the sun and the two for windows. |
| `hypotheses:opaque-sun+bridge-sun+windows+fans` | Adds `FANS_AT_SETPOINT`. This is the DH [closest to official results](official-results.md). The [Atelier](rsee.md) shows it for a study |

## The rules, one by one

Every rule below is our own hypothesis. A rule changes nothing in a house without the part it applies to.

| Our hypothesis | What it changes | What the published method says | Applies to |
| --- | --- | --- | --- |
| `OPAQUE_WINTER_FACTOR` | The winter solar factor Sf-c is used all year. | The summer factor Sf-e applies during the adaptive comfort period. Annexe III §5.17.3.3, Eqs. 289–292 | Ordinary opaque surfaces |
| `BRIDGE_HORIZONTAL_SUN` | The whole length receives the sun that falls on a horizontal surface. The summer factor Sf-e stays as published. | The length is shared equally between four vertical bridges facing the four cardinal directions. §5.18.3, Eq. 298 | Simplified linear bridges |
| `DOUBLE_FLOW_AIR_MASS` | The pressure balance takes the signed group masses of §6.3, Eqs. 429 and 451, with dry air referenced to 20 °C and the previous supply and room states. | The pressure balance converts volumes with densities that depend on humidity. §5.6, Eqs. 131–133 and 154–157 | Fixed double flow |
| `EXTRACT_AIR_DENSITY` | The extracted volume is converted with the temperature factor of Eq. 132 alone, referenced to 19 °C. | The density also depends on humidity. §5.6, Eqs. 131–133 and 154–157 | Fixed single-flow extraction |
| `TANK_ROOM_20C` | The room around the tank is at 20 °C, at startup and for the tank loss of Eq. 1770. | The room is at 23 °C for equipment that heats water only, §8.17.3.5.8. We extend this convention to Th-D (AMB-062). | A dedicated outdoor-air heat-pump water heater |
| `AIR_BETWEEN_STOREYS` | Air can move between the storeys of a home from 3 m of zone height. Leaks and air inlets then stand at a quarter and three quarters of the zone height, counted up to 15 m. | In homes no air moves between storeys, and the heights are counted within the lowest 3 m. §5.6.3.1.4, Eq. 138, with pp. 149 and 152 | Heated zones of 3 m or more |
| `WINDOWS_AT_SETPOINT` | Windows open and shut at the indoor temperatures of the cooling setpoint, also after hot days. | These temperatures rise with the comfort limit. §5.13.3.1, Eqs. 242 and 243, and §13.5.3.4, Eq. 2546 (AMB-048) | Windows that open |
| `WINDOWS_FOLLOW_NIGHT` | At night, people at home open and shut windows by the indoor temperature, by the same Figure 62 as in the day. | The figure holds in the hours 8 to 22. The library then keeps the last position until the morning (AMB-042). | Windows that open |
| `FANS_AT_SETPOINT` | Ceiling fans start, speed up and stop at the indoor temperatures of the cooling setpoint, also after hot days. | These temperatures rise with the comfort limit. §8.32.3.2.4, Eqs. 1646 and 1647 | Ceiling fans worked by hand or by a thermostat |

The two rules for windows can lower or raise DH. Windows open earlier on hot days, but they also shut at night once the room is cool, where the published calculation leaves them open after a hot evening.

What stays as published:

- **Homes.** The profiles take houses and flats in one zone, except the one with `vent-air` and `tank-room`, which takes individual houses only.
- **Opaque surfaces.** The validation of inputs, the solar exposure and the cold-sky calculation. The rule for opaque surfaces does not cover vegetated ones, and a profile with that rule refuses a house with one.
- **Bridges.** The cold-sky term of a simplified bridge stays zero. Horizontal incidence gives no ground-reflected term. Detailed bridges keep their declared orientations, masks and seasonal factors.
- **Air.** The model still solves the pressure balance. Leakage, weather, the heat capacity of moist air, window opening and the moisture balance remain active. For an extracted volume rate Q in m³/h, the signed rate in kg/s is `−Q × 1.2 × 292 / (273 + Tprevious) / 3600`. The profile with `vent-air` requires a fixed ventilation system.
- **Hot water.** The method also mentions 20 °C in §9.22.3.2.2, as a laboratory condition. It supplies no rule for annual operation.

## The same for Bbio

`withBbioProfile(study, profile)` changes one or more rules of Bbio. They are our own hypotheses too, and off unless you ask for them.

| Profile | Rules it uses |
| --- | --- |
| `published` | The published method. No hypothesis. |
| `hypotheses:windows-all-year` | `WINDOWS_ALL_YEAR` |
| `hypotheses:bridge-sun` | `BRIDGE_HORIZONTAL_SUN` |
| `hypotheses:windows-all-year+bridge-sun` | Both |
| `hypotheses:air-between-storeys` | `AIR_BETWEEN_STOREYS` |
| `hypotheses:windows-all-year+bridge-sun+air-between-storeys` | All three. This is the Bbio [closest to official results](official-results.md). The Atelier shows it for a study |

| Our hypothesis | What it changes | What the published method says | Applies to |
| --- | --- | --- | --- |
| `WINDOWS_ALL_YEAR` | Windows that open by hand can be opened all year to cool the house. The limits on outdoor and indoor temperature, noise and occupancy stay, with those of the heating season in that season. | They stay shut on every day without the authorisation to cool. §5.13.3.1.2, Eq. 244 | Windows that open |
| `BRIDGE_HORIZONTAL_SUN` | The whole length receives the sun that falls on a horizontal surface. Bbio takes the winter solar factor all year, as published. | The length is shared equally between four vertical bridges facing the four cardinal directions. §5.18.3, Eq. 298 | Simplified linear bridges |
| `AIR_BETWEEN_STOREYS` | The same rule as for DH, [above](#the-rules-one-by-one). | In homes no air moves between storeys. §5.6.3.1.4, Eq. 138 | Heated zones of 3 m or more |

A house can be hotter than the air outside on a spring day before the cooling season, with its windows shut. The first rule shows how much of its Bbio depends on that. The second gives the bridges more sun when it is high, so usually more cooling and less heating. DH and Cep keep their calculation. The two effects do not add up exactly: run both together too.

The third rule shows how much heating depends on the height of the zone. Warm air rises, leaves through the upper leaks and draws cold air in below, the more so the taller the zone. Cep has the same rule, [below](#the-same-for-cep).

```sh
node bin/study.js --example shell --only bbio
node bin/study.js --example shell --only bbio --bbio-profile hypotheses:windows-all-year
```

It works for a shell and for a house with equipment. The exported declaration carries it in `bbio.comparisonProfile`. The report has the rules in `report.bbio.detail.comparison`, which a published calculation does not have, and `bbioProfileOf(report)` gives its name.

## The same for Cep

`withEnergyProfile(study, profile)` changes one or more rules of the year of the equipment, which gives the final energy, Cep and Cep,nr. They are our own hypotheses too, and off unless you ask for them. Bbio and DH keep their calculation.

| Profile | Rules it uses |
| --- | --- |
| `published` | The published method. No hypothesis. |
| `hypotheses:cold-water-in-tank` | `TANK_REFILLED_COLD` |
| `hypotheses:no-hall-light` | `NO_HALL_LIGHT` |
| `hypotheses:air-between-storeys` | `AIR_BETWEEN_STOREYS` |
| `hypotheses:hot-water-time-per-machine` | `HOT_WATER_TIME_PER_MACHINE` |
| `hypotheses:car-park-detection` | `CAR_PARK_DETECTED_ALL_DAY` |
| `hypotheses:cold-water-in-tank+no-hall-light+air-between-storeys+hot-water-time-per-machine` | The first four, as in version 0.11.0 |
| `hypotheses:cold-water-in-tank+no-hall-light+air-between-storeys+hot-water-time-per-machine+car-park-detection` | All five. With the DH rules it is the Cep [closest to official results](official-results.md). The Atelier shows it for a study |

| Our hypothesis | What it changes | What the published method says | Applies to |
| --- | --- | --- | --- |
| `TANK_REFILLED_COLD` | Only cold water enters a tank when its hot water is drawn. What comes back from a loop with a pump still counts as heat asked of the tank, but not in the temperature of the water that enters. | Both mix by flow before they enter. §9.14, Eq. 1951 | Tanks behind a hot water loop with a pump |
| `NO_HALL_LIGHT` | The light of halls and stairs is left out of the consumption. | It is part of the lighting. §7.2, Eqs. 791–794, and Eq. 2510 | Flats |
| `AIR_BETWEEN_STOREYS` | The same rule as for DH, [above](#the-rules-one-by-one). | In homes no air moves between storeys. §5.6.3.1.4, Eq. 138 | Heated zones of 3 m or more |
| `HOT_WATER_TIME_PER_MACHINE` | With several equal heat pumps on a tank, the time that they take for hot water is multiplied by their number before the rest of the hour goes to the heating. Two machines that are busy for half an hour leave no time. | The heating gets the rest of the hour of each machine. §8.23.3, Eq. 1293 | Several equal heat pumps that heat the rooms and one tank |
| `CAR_PARK_DETECTED_ALL_DAY` | Presence detection controls the light of a car park at every hour, as soon as hours are given for it. | It does so in the given hours only. In the others the light burns at full power. §10.4.3, Eqs. 2351–2353 | Car parks with presence detection for a part of the day or of the week |

The exported declaration carries the choice in `installation.house.thc.comparisonProfile`. The report has the rules in the `detail.comparison` of `finalEnergy`, `cep` and `cepNr`, which a published calculation does not have, and `energyProfileOf(report)` gives its name. The groups of one zone take one profile together.

## Keep the label attached

- `withComfortProfile(study, profile)` returns a new study. Pass `'published'` to restore the usual calculation. The exported `declaration(study).installation.house.dh` carries a comparison in `comfortProfile`. The field is absent for the published method.
- An unknown name is refused with the list of accepted ones. Profiles had other names before December 2026. Correct the field in a declaration saved earlier.
- Read `report.dh.detail.calculationBasis` for the rules used. A comparison has `kind: 'OWN_HYPOTHESES'` and lists each rule in `rules`, with `status: 'OWN_HYPOTHESIS'`, what it changes, what is published and where. `explain(report, 'dh')` and the command line print the same list. Use `comfortProfileOf(report)` to read the profile even if only Cep or Cep,nr was requested. It returns `undefined` when no computed measure contains a DH year.
- The choice can change the cooling addition in Cep and Cep,nr through DH. It leaves Th-B, the Th-C final-energy calculation and the [hour-counting rules](comfort.md) as they are.
- Never choose a profile to approach an expected result. Report the published value first and label every comparison as a hypothesis.
