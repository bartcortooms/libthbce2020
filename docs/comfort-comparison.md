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
const after = await simulate(withComfortProfile(study, 'hypotheses:opaque-sun+bridge-sun+blown-air+tank-room'), options)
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
node bin/study.js --example double-flow --only dh --comfort-profile hypotheses:opaque-sun+bridge-sun+blown-air+tank-room
node bin/study.js --example air-air --only dh --comfort-profile hypotheses:opaque-sun+bridge-sun+air-density+tank-room --hours 0,1,4811,4812 --format hourly
```

## The words

A profile is `published`, `closest`, or `hypotheses:` with one or more words and a `+` between them, such as `hypotheses:opaque-sun+bridge-sun`. Any combination works, in any order. Keep the same profile across designs in a [shortlist](choices.md).

<!-- words: written by tools/differences.js -->
| Calculation | Word | Rules | In `closest` |
| --- | --- | --- | --- |
| Bbio | `windows-all-year` | `WINDOWS_ALL_YEAR` | Yes |
| Bbio | `windows-on-return` | `WINDOWS_ON_RETURN` | Yes |
| Bbio | `no-horizon-on-walls` | `NO_HORIZON_ON_WALLS` | Yes |
| Bbio | `bridge-sun` | `BRIDGE_HORIZONTAL_SUN` | Yes |
| Bbio | `air-density` | `AIR_DENSITY_WITHOUT_HUMIDITY` | Yes |
| Bbio | `air-between-storeys` | `AIR_BETWEEN_STOREYS` | Yes |
| Bbio | `roof-leak` | `ROOF_LEAK_AT_ZONE_HEIGHT` | Yes |
| Bbio | `crossing` | `CROSSING_AS_ENTERED` | Yes |
| Bbio | `roof-by-slope` | `ROOF_BY_SLOPE` | Yes |
| Bbio | `room-daylight` | `ROOM_DAYLIGHT_DIVIDED_TWICE` | Yes |
| Bbio | `meeting-room-light` | `MEETING_ROOM_AT_500_LUX` | Yes |
| Bbio | `blind-u-value` | `BLIND_KEEPS_U_VALUE` | Yes |
| Bbio | `shutter-limits` | `ASSUMED_SHUTTER_LIMITS` | Yes |
| Bbio | `cooling-start` | `COOLING_START_THRESHOLD` | Yes |
| Bbio | `heating-start` | `HEATING_START_SUM` | Yes |
| Bbio | `opening-height` | `HOUSE_HEIGHT_AS_ENTERED` | Yes |
| Bbio | `buffer-windows` | `WINDOWS_TO_UNHEATED_SPACES` | Yes |
| Bbio | `wind-sector-limit` | `WIND_SECTOR_LIMIT` | Yes |
| Bbio | `roof-windows-in-wind` | `ROOF_WINDOWS_IN_WIND_SECTORS` | Yes |
| Bbio | `lamps-next-hour` | `LAMPS_WARM_NEXT_HOUR` | Yes |
| Bbio | `windows-both-seasons` | `WINDOWS_WITH_BOTH_SEASONS` | Yes |
| Bbio | `season-hour` | `SEASON_AT_8_UTC` | Yes |
| DH | `opaque-sun` | `OPAQUE_WINTER_FACTOR` | Yes |
| DH | `window-sun` | `WINDOW_FACTORS_BY_SEASON` | Yes |
| DH | `windows-on-return` | `WINDOWS_ON_RETURN` | Yes |
| DH | `no-horizon-on-walls` | `NO_HORIZON_ON_WALLS` | Yes |
| DH | `shutter-day` | `SHUTTER_DAY_ENDS_AT_21_UTC` | Yes |
| DH | `bridge-sun` | `BRIDGE_HORIZONTAL_SUN` | Yes |
| DH | `blown-air` | `DOUBLE_FLOW_AIR_MASS` | Yes |
| DH | `air-density` | `AIR_DENSITY_WITHOUT_HUMIDITY` | Yes |
| DH | `tank-room` | `TANK_ROOM_20C` | No |
| DH | `air-between-storeys` | `AIR_BETWEEN_STOREYS` | Yes |
| DH | `roof-leak` | `ROOF_LEAK_AT_ZONE_HEIGHT` | Yes |
| DH | `crossing` | `CROSSING_AS_ENTERED` | Yes |
| DH | `roof-by-slope` | `ROOF_BY_SLOPE` | No |
| DH | `room-daylight` | `ROOM_DAYLIGHT_DIVIDED_TWICE` | Yes |
| DH | `meeting-room-light` | `MEETING_ROOM_AT_500_LUX` | Yes |
| DH | `blind-u-value` | `BLIND_KEEPS_U_VALUE` | Yes |
| DH | `blind-as-in-bbio` | `BLIND_AS_IN_BBIO` | Yes |
| DH | `shutter-limits` | `ASSUMED_SHUTTER_LIMITS` | Yes |
| DH | `evaporation` | `EVAPORATION_AS_PRINTED` | Yes |
| DH | `exchanger-without-bypass` | `EXCHANGER_WITHOUT_BYPASS_STAYS_ON` | Yes |
| DH | `extra-ventilation-leaks` | `DUCTS_LEAK_IN_EXTRA_VENTILATION` | Yes |
| DH | `frost` | `EXCHANGER_RUNS_IN_FROST` | Yes |
| DH | `windows` | `WINDOWS_AT_SETPOINT`, `WINDOWS_FOLLOW_NIGHT` | Yes |
| DH | `windows-heating-season` | `WINDOWS_IN_HEATING_SEASON` | Yes |
| DH | `opening-height` | `HOUSE_HEIGHT_AS_ENTERED` | Yes |
| DH | `buffer-windows` | `WINDOWS_TO_UNHEATED_SPACES` | Yes |
| DH | `wind-sector-limit` | `WIND_SECTOR_LIMIT` | Yes |
| DH | `roof-windows-in-wind` | `ROOF_WINDOWS_IN_WIND_SECTORS` | Yes |
| DH | `lamps-next-hour` | `LAMPS_WARM_NEXT_HOUR` | Yes |
| DH | `season-hour` | `SEASON_AT_8_UTC` | Yes |
| DH | `no-assumed-water` | `NO_ASSUMED_HOT_WATER` | Yes |
| DH | `slow-storage` | `SLOW_STORAGE_STANDS_STILL` | Yes |
| DH | `fans` | `FANS_AT_SETPOINT` | Yes |
| DH | `hot-water-at-full-load` | `HOT_WATER_AT_FULL_LOAD` | Yes |
| DH | `boiler-heat` | `BOILER_HEAT_BY_SERVICE` | Yes |
| DH | `boiler-efficiency` | `BOILER_EFFICIENCY_IN_USE` | Yes |
| Cep | `cold-water-in-tank` | `TANK_REFILLED_COLD` | Yes |
| Cep | `no-hall-light` | `NO_HALL_LIGHT` | Yes |
| Cep | `windows-on-return` | `WINDOWS_ON_RETURN` | Yes |
| Cep | `no-horizon-on-walls` | `NO_HORIZON_ON_WALLS` | No |
| Cep | `bridge-sun` | `BRIDGE_HORIZONTAL_SUN` | Yes |
| Cep | `blown-air` | `DOUBLE_FLOW_AIR_MASS` | Yes |
| Cep | `air-density` | `AIR_DENSITY_WITHOUT_HUMIDITY` | Yes |
| Cep | `tank-room` | `TANK_ROOM_20C` | Yes |
| Cep | `air-between-storeys` | `AIR_BETWEEN_STOREYS` | Yes |
| Cep | `roof-leak` | `ROOF_LEAK_AT_ZONE_HEIGHT` | Yes |
| Cep | `crossing` | `CROSSING_AS_ENTERED` | No |
| Cep | `roof-by-slope` | `ROOF_BY_SLOPE` | No |
| Cep | `room-daylight` | `ROOM_DAYLIGHT_DIVIDED_TWICE` | Yes |
| Cep | `meeting-room-light` | `MEETING_ROOM_AT_500_LUX` | Yes |
| Cep | `shutter-limits` | `ASSUMED_SHUTTER_LIMITS` | Yes |
| Cep | `cooling-start` | `COOLING_START_THRESHOLD` | Yes |
| Cep | `heating-start` | `HEATING_START_SUM` | Yes |
| Cep | `hot-water-time-per-machine` | `HOT_WATER_TIME_PER_MACHINE` | Yes |
| Cep | `evaporation` | `EVAPORATION_AS_PRINTED` | Yes |
| Cep | `exchanger-without-bypass` | `EXCHANGER_WITHOUT_BYPASS_STAYS_ON` | Yes |
| Cep | `extra-ventilation-leaks` | `DUCTS_LEAK_IN_EXTRA_VENTILATION` | Yes |
| Cep | `frost` | `EXCHANGER_RUNS_IN_FROST` | Yes |
| Cep | `lift-trips` | `LIFT_TRIPS` | Yes |
| Cep | `car-park-detection` | `CAR_PARK_DETECTED_ALL_DAY` | Yes |
| Cep | `windows` | `WINDOWS_FOLLOW_NIGHT` | Yes |
| Cep | `windows-heating-season` | `WINDOWS_IN_HEATING_SEASON` | Yes |
| Cep | `opening-height` | `HOUSE_HEIGHT_AS_ENTERED` | Yes |
| Cep | `buffer-windows` | `WINDOWS_TO_UNHEATED_SPACES` | Yes |
| Cep | `wind-sector-limit` | `WIND_SECTOR_LIMIT` | Yes |
| Cep | `roof-windows-in-wind` | `ROOF_WINDOWS_IN_WIND_SECTORS` | Yes |
| Cep | `lamps-next-hour` | `LAMPS_WARM_NEXT_HOUR` | Yes |
| Cep | `windows-both-seasons` | `WINDOWS_WITH_BOTH_SEASONS` | Yes |
| Cep | `summer-season` | `SUMMER_SEASON_WITHOUT_COOLING` | Yes |
| Cep | `season-hour` | `SEASON_AT_8_UTC` | Yes |
| Cep | `no-assumed-water` | `NO_ASSUMED_HOT_WATER` | Yes |
| Cep | `heat-pump-in-frost` | `SMALL_HEAT_PUMP_IN_FROST` | Yes |
| Cep | `no-gas-default-loss` | `GAS_HEATER_WITHOUT_DEFAULT_LOSS` | Yes |
| Cep | `hot-water-at-full-load` | `HOT_WATER_AT_FULL_LOAD` | Yes |
| Cep | `draw-by-second-tank` | `DRAW_BY_THE_SECOND_TANK` | Yes |
| Cep | `tank-exchanger` | `TANK_EXCHANGER_BY_WHAT_IS_OWED` | Yes |
| Cep | `boiler-electricity` | `BOILER_ELECTRICITY_ON_ONE_LINE` | Yes |
| Cep | `boiler-heat` | `BOILER_HEAT_BY_SERVICE` | Yes |
| Cep | `boiler-efficiency` | `BOILER_EFFICIENCY_IN_USE` | Yes |
| Cep | `wood-boiler-loss` | `WOOD_BOILER_LOSS_OF_2012` | Yes |
| Cep | `wood-boiler-work` | `WOOD_BOILER_IN_USE_OF_2012` | Yes |
| Cep | `season-at-once` | `EQUIPMENT_FOLLOWS_AT_ONCE` | Yes |
| Cep | `cooling-standby` | `STANDBY_OF_COOLING_MODE` | Yes |
| Cep | `inverter-points` | `INVERTER_CURVE_POINTS` | Yes |
| Cep | `panel-sky` | `PANEL_TILT_AS_RADIANS` | Yes |
<!-- end -->

`closest` takes the rules that [official results seem to follow](official-results.md), as this version knows them. The [Atelier](rsee.md) shows it for a study. In offices and teaching `officeEquipment.comfortProfile` has the choice for DH and `officeEquipment.energyProfile` the one for Cep. They take the same names, but `closest` has fewer rules there, and the words of the others are refused ([AMB-531](interpretations/offices.md#dh-of-offices)).

## The rules, one by one

Every rule below is our own hypothesis. A rule changes nothing in a building without the part it applies to.

<!-- rules: written by tools/differences.js -->
| Rule | What it changes | What the published method says | Applies to |
| --- | --- | --- | --- |
| `TANK_REFILLED_COLD` | Only cold water enters a tank when its hot water is drawn. What comes back from a loop with a pump still counts as heat asked of the tank, but not in the temperature of the water that enters. | The water that comes back from the loop mixes with the cold water by flow, before both enter the tank. §9.14, equation 1951 | Tanks behind a hot water loop with a pump |
| `NO_HALL_LIGHT` | The light of halls and stairs is left out of the consumption. | It is part of the lighting: 2.19 W for each m² while people move about. §7.2, equations 791 to 794, and §13.3.3, equation 2510 | Flats |
| `OPAQUE_WINTER_FACTOR` | Opaque surfaces keep the winter solar factor Sf-c all year. Those with plants keep that of the plants, Sf-v,c, in the season of the plants. | The summer factor Sf-e applies during the adaptive comfort period. §5.17.3.3, equations 289–293 | Opaque surfaces in the sun |
| `WINDOW_FACTORS_BY_SEASON` | A window has its summer solar factor in the adaptive comfort period only. In the rest of the year it has the winter factor, as in Bbio and Cep. | It has its summer factor all year. §5.10, equation 224, p. 241 | Windows with another solar factor in winter than in summer |
| `WINDOWS_ALL_YEAR` | Windows that open by hand can be opened all year to cool the house. Outside the cooling season the general rule holds: until it is 3 °C warmer outside than inside. In the heating season they start to open at 25 °C indoors and are fully open at 26 °C, and everybody who is at home opens them. They shut from 25 °C down to 24 °C, as printed. | They stay shut on every day without the authorisation to cool. §5.13.3.1.2, equation 244 | Windows that open |
| `WINDOWS_ON_RETURN` | In the first hour in which somebody is home again, and if the room cools down, windows are half open from 23 °C indoors and fully open from 25 °C. Below 23 °C they are no more open than they were. If the room does not cool down, they start from where they were. In the Bbio that is shut. In DH and Cep the position runs on by the same rules while nobody is home, although the windows are shut then. | The text has no rule for the return. In the Bbio windows start from shut, because an absence shuts them. In DH and Cep the library keeps the position from before the absence. §5.13.3.1, figure 62, and §5.13.3.1.2, equation 245 | Windows that open |
| `NO_HORIZON_ON_WALLS` | The horizon shades windows and thermal bridges. Walls and roofs get the sun as if it were free. Trees that lose their leaves still shade them. | The horizon shades windows, walls, roofs and thermal bridges. §3.2.1, p. 34 | Walls and roofs with a horizon that gives shade |
| `SHUTTER_DAY_ENDS_AT_21_UTC` | The day whose highest temperature decides whether shutters stay open on the next night and day ends at 21 UTC: at 22:00 in winter and at 23:00 in summer. | The highest temperature is that of the day before, and the day ends at midnight. §5.9.3.2.1, equation 175 | Shutters and blinds after a hot day |
| `BRIDGE_HORIZONTAL_SUN` | The whole length of a simplified linear bridge receives the sun that falls on a horizontal surface. The solar factor stays as published. | The length is shared equally between four vertical bridges facing the four cardinal directions. §5.18.3, equation 298 | Thermal bridges declared without an orientation |
| `DOUBLE_FLOW_AIR_MASS` | The air that a unit with supply and extraction blows into the rooms has the density that the unit itself counts with: dry air of 1.2 kg/m³ at 20 °C, at its own temperature of the same hour. The extracted air keeps the density of the air of the rooms. | The balance of the air in the rooms gives the same volume the density of equation 133: 1.2 kg/m³ at 19 °C, and a little less with water vapour. §5.6.3.1.1, equation 133 (p. 142), and §6.3, equation 564 | A ventilation unit with supply and extraction, in every building |
| `AIR_DENSITY_WITHOUT_HUMIDITY` | The density of the air outdoors, in the rooms and of the air that a ventilation unit blows in depends on its temperature alone, as for the air through open windows (equation 255). | Moist air is a little lighter, by the factor (1 + ω) / (1 + ω × 28.976 / 18). §5.6.3.1.1, equations 131 to 133 (p. 142) | Every building |
| `TANK_ROOM_20C` | The room around the tank of a heat pump water heater, or of a tank in the heated volume that only an electric element heats, is at 20 °C for the heat that the tank loses (equation 1770). This holds from the first hour on. | The room is at 20 °C in the heating season and at 26 °C in the cooling season, otherwise at 23 °C. Equipment that heats water only has no season, so 23 °C (AMB-062). §8.17.3.5.8 | A separate heat pump water heater. In the Cep also a tank in the heated volume with only an electric element, in every use of a building. Not a solar tank. A machine that also heats the rooms follows the seasons (AMB-300) |
| `AIR_BETWEEN_STOREYS` | Air can move between the storeys of a home from 3 m of zone height, so the leaks of the walls stand at a quarter and three quarters of the zone height, counted up to 15 m, and the leak of the roof at its top. Air inlets keep one height of at most 2.76 m. | In homes no air moves between storeys. The heights are counted within the lowest 3 m of the zone. §5.6.3.1.4, equation 138, and §5.6.3.3.1 | Heated zones of 3 m or more |
| `ROOF_LEAK_AT_ZONE_HEIGHT` | The leak of the roof stands at the full height of the zone, also above 15 m. The leaks of the walls stay at a quarter and three quarters of at most 15 m. | The text gives two heights. The list on p. 152 stops at 15 m, and tables 28 and 29 print the height of the zone. We follow the list. §5.6.3.3.1, p. 152, tables 28 and 29 | Zones above 15 m of uses where nobody sleeps, such as offices and teaching. Homes have AIR_BETWEEN_STOREYS |
| `CROSSING_AS_ENTERED` | Wind blows through these flats as the file says for winter. For the windows that are opened in summer, air does not cross them. | Air crosses flats in winter only when it can also cross them in summer. Where the file contradicts that, it does not cross them in either season. §5.6.3.1.3 (p. 143) | Flats in a study file with Zone/Is_Traversant 1 beside Groupe/Delta_trav_surv 0 |
| `ROOF_BY_SLOPE` | The pressure on the roof follows its slope: the mean slope of all roof surfaces of the zone, by area. It changes above 10° from the horizontal, and again from 30°. | Every roof counts as a flat one, whatever its slope. §5.6.3.1.3, table 23 and the note under it | Homes that air crosses under a roof with a mean slope above 10° |
| `ROOM_DAYLIGHT_DIVIDED_TWICE` | The daylight is divided a second time by the share of the floor that it reaches, and multiplied by the share of the room itself. The steps for rooms with little daylight follow as published. | The light of the windows is divided once by the floor that daylight reaches. A sentence on p. 484 prints a second division, but its units do not close and the formula after it has one. Nothing multiplies by the share of the room. §7.1.3.4, equation 784, pp. 483 and 484, and §7.1.3.6.6, p. 495 | Offices, teaching and canteens with rooms that daylight does not reach altogether |
| `MEETING_ROOM_AT_500_LUX` | A meeting room needs 500 lux whatever the date of the permit, as in the editions before 2026. | It needs 500 lux for a permit before 1 May 2026, and 50 lux from that day on. §7.1.3.6.3, table 78, p. 488 | Offices with a meeting room and a permit from 1 May 2026 |
| `BLIND_KEEPS_U_VALUE` | The blind does not change the U-value of its window, also when it is down. | The window has the U-value of a covered one while the control has the blind down altogether, and for the part that people lower. §5.10.3.5.2, equation 211, p. 232 | Automatic Venetian blinds |
| `BLIND_AS_IN_BBIO` | The blinds work as in the Bbio. Slats that are fixed stand at 45° when the blind is down, and people who overrule the control lower as much as in the Bbio. | The slats are closed, at 90°. In the adaptive comfort period people at home lower 90 % in bright light. §5.10.3.6.2, p. 234 and equation 213, p. 237, and §5.9.3.6, equation 205 and table 34, p. 218 | Automatic Venetian blinds |
| `ASSUMED_SHUTTER_LIMITS` | The room counts as warm above 25 °C and as cool below 24 °C, by the temperature of two hours before. Between the two it counts as warm while the temperature falls, and as cool while it rises. | The text has no value for the two limits, so the caller assumes them. The control goes by the temperature of the hour before. Between the limits the room stays what it last was, warm or cool. §5.9.2, table 33, p. 181, and §5.9.3.2.8, figure 31, p. 193 | Automatic shutters and roller blinds whose temperature limits are assumed |
| `COOLING_START_THRESHOLD` | The heat above the comfort limit is added up over 27 days, and an hour with somebody home counts the temperature of the hour before. Cooling starts at 40 °C·h × (occupied hours of those days + 152) / (occupied hours of four weeks), and at 20 °C·h at least. The heat and the hours count from 9 h on the seventh day of the year, as in the text. That is about 50 °C·h in a home, and less before 3 February. Offices and higher education add the same share of their own week, 57.6 hours in offices, so their limit is about 50 °C·h too. | The sum takes four weeks from the seventh day on, and an hour with somebody home counts its own temperature. The limit is 40 °C·h × (occupied hours of the sum) / (occupied hours of four weeks), and 20 °C·h at least. §4.6.2, table 8, and §4.6.3.2, equations 82 to 84 and 88 | Homes, offices and higher education that are too warm before 2 July |
| `HEATING_START_SUM` | An hour with somebody home counts with the temperature of the hour before, and the sum of the cold ends an hour before the decision. From the thirtieth day on, the day leaves the sum that equation 70 prints, so the first two days stay in it. | The sum has the last four weeks, and an hour with somebody home counts with its own temperature. We read the day that equation 70 prints as an error in the text. §4.6.3.1.1, equations 68 to 70, and §4.5, equation 60 | Every building |
| `HOT_WATER_TIME_PER_MACHINE` | With several equal heat pumps on a tank, the time they take for hot water is multiplied by their number before the rest of the hour goes to the heating. Two machines that are busy for half an hour leave no time. | The heating gets the rest of the hour of each machine. §8.23.3, equation 1293 | Several equal heat pumps that heat the rooms and one tank |
| `EVAPORATION_AS_PRINTED` | The equations count as printed, with grams of water added to kilograms. The stale air always leaves the humidifier with 80 % of the water that saturated air holds at its temperature before. Its temperature falls by all that water. Such air cannot exist: it holds more water than air can at that temperature, and can be below freezing in summer. | The grams count as grams. The air takes up 80 % of the water that makes it saturated, and cools by that. §6.3.3.4.5.3, equations 476 to 483, pp. 375 and 376 | Offices and teaching with water that evaporates in the stale air of a ventilation unit |
| `EXCHANGER_WITHOUT_BYPASS_STAYS_ON` | During extra ventilation a heat exchanger without a bypass goes on as in any other hour. It warms the cool night air and uses its electricity. With a bypass the air goes past it. | Extra ventilation puts every heat exchanger out of use, with or without a bypass. Page 377 has the same rule in a section for exchangers with a bypass only. §6.12, equation 776, p. 469, and §6.3.3.4.6.2, equation 492, p. 377 | Offices and teaching with extra ventilation against heat, through a unit whose heat exchanger has no bypass |
| `DUCTS_LEAK_IN_EXTRA_VENTILATION` | During extra ventilation the ducts leak as in hours of use, also in a unit that stands still in empty hours otherwise. | The leaks are those of the usual flow of the hour. Where that flow is 0 there are none. The text does not settle this: p. 468 says that the leaks count, and pp. 464 and 465 calculate the area of the ducts again from the extra flow for them. §6.12, equations 760, 761 and 775, pp. 464, 465 and 468, and §6.2.3.2, p. 339 | Offices and teaching with extra ventilation against heat, through a unit that stands still in empty hours |
| `EXCHANGER_RUNS_IN_FROST` | A heat exchanger without a coil against frost goes on however cold it is outdoors. | It stops in every hour in which its stale air would leave it below a limit, in every season. The fresh air then comes in without its heat. The limit is the one of the project, or else 5 °C in homes and 0 °C for plates or −5 °C for a rotary exchanger elsewhere. §6.3.3.4.6.4, equations 506 and 509 to 511, and table 62, p. 379 | Homes, offices and teaching with balanced ventilation through a heat exchanger that no coil keeps from freezing |
| `LIFT_TRIPS` | A mean trip has 1.1 × (N + 1) / 2N of the height of the lift, with N floors above the lowest stop. People in flats make 1,582.4 trips a year, whatever the date of the permit. | A mean trip has 1.1 × (N + 1) / (N + 2) of the height. In flats with a permit from before May 2026 people make 1,600 trips. §10.1, equation 2286 and table 310, pp. 1300 and 1305 | Lifts. With two floors above the lowest stop the trip stays the same |
| `CAR_PARK_DETECTED_ALL_DAY` | Presence detection controls the light of a car park at every hour, as soon as hours are given for it. | It does so in the given hours only. In the others the light burns at full power. §10.4.3, equations 2351 to 2353 | Car parks with presence detection for a part of the day or of the week |
| `WINDOWS_AT_SETPOINT` | The indoor temperatures at which windows open and shut stay those of the cooling setpoint, also after hot days. | They rise with the comfort limit, by what it is above the cooling setpoint. §5.13.3.1, equations 242 and 243, and §13.5.3.4, equation 2546 | Windows that open |
| `WINDOWS_FOLLOW_NIGHT` | People at home also open and shut windows by the indoor temperature at night, by the same figure as in the day. | The figure holds in the hours 8 to 22. The library then keeps the last position until the morning (AMB-042). §5.13.3.1, figure 62 | Windows that open |
| `WINDOWS_IN_HEATING_SEASON` | In the heating season windows start to open at 25 °C indoors and are fully open at 26 °C, and everybody who is at home opens them. They shut from 25 °C down to 24 °C, as printed. | They are fully open at 27 °C and start at 26 °C (AMB-217). Half of the people in a house and 70 % of those in flats open them, as in the rest of the year. §5.13.3.1, equations 240 and 243 | Windows that open |
| `HOUSE_HEIGHT_AS_ENTERED` | A house keeps the opening height of its study file, also at 4 m or less. | The height is 1.5 m, unless it is above 4 m in each dwelling. §5.13.3.2.3, p. 266 | Houses in a study file with an opening height of 4 m or less, other than 1.5 m |
| `WINDOWS_TO_UNHEATED_SPACES` | Windows that open towards an unheated space count in the open area, as if they gave on the outdoors. | Only windows on the outdoors can air a home against the heat. §5.13.1, p. 255 | Windows of a study file that open towards an unheated space |
| `WIND_SECTOR_LIMIT` | A window whose direction stands exactly on the limit of two wind sectors counts in the sector before it, clockwise. At 270°, between the sectors 180 to 270° and 270 to 360°, that is the first. | It counts in the sector that starts there: a sector has its lower limit and not its upper one. §5.13.3.2.6, equation 253, pp. 269 and 270 | Groups that air can cross, with an open window at a multiple of 45° from the north and others that do not stand at right angles to it |
| `ROOF_WINDOWS_IN_WIND_SECTORS` | A window below 60° counts in the wind sector of its direction, like one in a façade. A window that lies flat has the direction that the study file gives it. Without one it stays as published. | Windows below 60° have no sector. They count as sheltered from the wind, as the text says and equation 252 has it. Equation 253 prints the opposite. §5.13.3.2.6, equations 252 and 253, pp. 269 and 270 | Groups that air can cross, with a window below 60° that opens and has a direction |
| `LAMPS_WARM_NEXT_HOUR` | The heat of the lamps reaches the rooms one hour later, like that of pipes and tanks. The electricity stays in its hour. | It is added to the heat of people and appliances. The text names no delay, so it counts in the same hour. §7.1.3.7, p. 501, and §5.21.3.9, equations 346 to 348, p. 316 | Every building |
| `WINDOWS_WITH_BOTH_SEASONS` | While heating is allowed, windows are used as in the heating season, also when the cooling season has begun. In an air-conditioned home they stay shut only once the heating season is over. | The limits of the heating season hold only for a heating season without cooling. In the Bbio windows then open from a lower temperature indoors. In the Cep those of an air-conditioned home stay shut all through its cooling season. §5.13.1, p. 255, §5.13.3.1, Table 42 and equations 242 and 243 | Windows that open, while both seasons run together. In the Cep only those of homes with cooling |
| `SUMMER_SEASON_WITHOUT_COOLING` | A home without cooling has the cooling season that it would have with it. Nothing cools in it, but its shutters and blinds are used as in summer. Windows follow the text. The DH gives such a season to every building. | A group without cooling has no cooling season, all year. Outside the heating season its shutters stay as between two seasons. §4.6.3.2, p. 90 | Homes without cooling |
| `SEASON_AT_8_UTC` | A heating or cooling season starts and ends at 8 h UTC all year: at 9:00 in winter time and at 10:00 in summer time. The sums over four weeks end at that hour too. | It starts and ends at 9 h legal time, so at 9:00 by the clock all year. §4.6.3.1.1 to §4.6.3.2.5, pp. 86 to 93, and §3.1.3.3, p. 31 | Every building |
| `NO_ASSUMED_HOT_WATER` | A project without hot water has none. No tank and no pipes warm the rooms, and no electricity is counted for them. | A new building without hot water gets small electric tanks of 15 litres, with their pipes. §9.24, p. 1294 | Offices and teaching without hot water |
| `SLOW_STORAGE_STANDS_STILL` | From the third week of January the mass follows a mean that almost stands still. Only its last 14 hours move. The other 322 stay those of hours 15 to 336 of the year. | The mass that stores heat over the year follows the mean temperature of the last two weeks. §5.21.3.10, equations 357 to 360, pp. 317 and 318 | Buildings that store more heat over the year than over two weeks, such as those on a floor against the ground |
| `FANS_AT_SETPOINT` | The temperatures at which a ceiling fan starts, speeds up and stops stay those of the cooling setpoint, also after hot days. | They rise with the comfort limit, by what it is above the cooling setpoint. §8.32.3.2.4, equations 1646 and 1647 | Ceiling fans worked by hand or by a thermostat |
| `SMALL_HEAT_PUMP_IN_FROST` | At −7 °C a machine below 100 kW has 0.60 of its COP at 7 °C, as the table gives for larger ones. | It has 0.50 of it. §8.23.3.3.1.3, table 151, and §8.23.3.3.2.3, table 154 | Heat pumps on outdoor air that heat with water or with air, without a measured value at −7 °C, also in offices |
| `GAS_HEATER_WITHOUT_DEFAULT_LOSS` | The default loss at rest is zero. | It is 1.5 % of the nominal power. §8.20.3.3, equation 1123 and table 127 | Gas water heaters without a declared loss at rest |
| `HOT_WATER_AT_FULL_LOAD` | The boiler works at full load for the part of the hour that the hot water needs, and rests for the other part. That is what it does in the heating season. What it loses at rest counts as fuel as it is, as in an hour without work. | It works on and off at part load, where it loses less heat, unless the hot water asks for more than that. The losses of an hour of work are divided by the ratio of the two heating values, 1.11 for gas and 1.08 for wood. §8.19.3.3, equations 1090 and 1092 to 1098 | Gas and wood boilers that make hot water, also behind a heat pump. In DH not behind a heat pump |
| `DRAW_BY_THE_SECOND_TANK` | The water of an hour leaves in steps of at most one quarter of the second tank, the one that it leaves. | A step is at most a quarter of the smaller of the two tanks. §9.14, equation 1949, against §9.9, equations 1794 and 1797 | A heat pump and a boiler with a tank each, where the second tank is larger than the first and at most twice as large |
| `TANK_EXCHANGER_BY_WHAT_IS_OWED` | What the tank owes from the hour before counts as draws with the hot water of the hour, apart from what it owes to the loop. Draws last 8 minutes and their number goes to the nearest whole number. The tank gives water as long as its top is warm enough. The loop takes what one zone can give, and the pump of the draws rests in an hour without one. The water in the exchanger of the heat pumps is warmer than the tank by the heat asked, or by the most that they could give in the hour before if that is less. | The number of draws follows from the hot water of the hour alone and is rounded up. A single draw counts for 0.26 h. At most four passes leave the tank. The loop gets all of its heat or none, and what it misses is asked again as hot water. The text gives no limit for the heat that makes the water in the exchanger warmer, and by the text we take the most of the same hour (AMB-060). §9.12, pp. 1129 to 1140, Eqs. 1868 to 1873, 1883 and 1909 to 1911, with §9.14 | A tank of heating water with an exchanger beside it that makes the hot water (AMB-499) |
| `BOILER_ELECTRICITY_ON_ONE_LINE` | The electric power of the boiler follows one line, from its power at rest to that at full load, by the heat that it gives. Its power at part load is not used. | It follows two lines, from rest to the power at part load and from there to full load. The two equations name a power that the text does not explain, and we take that at part load. §8.19.3.3, equations 1093 and 1096 | Gas and wood boilers, also behind a heat pump |
| `BOILER_HEAT_BY_SERVICE` | Only what the boiler loses while it heats the rooms counts for the share at work: 30 % for gas and 25 % for wood. What it loses for hot water counts for the share of a boiler at rest: 50, 75 or 100 %, by its fan and its damper. So hot water warms the rooms more, in summer too. | In every hour in which the boiler works, 30 % of all its losses warms the air around it, and 25 % with wood. The share of a boiler at rest holds only in an hour without work. §8.19.3.4, equation 1118 and tables 121 and 122, p. 708 | Condensing gas boilers and wood boilers that make hot water and stand in the heated rooms. In DH not behind a heat pump |
| `BOILER_EFFICIENCY_IN_USE` | The efficiency changes by 0.2 points a degree on the lower heating value, and the power at part load stays as entered. Above part load the efficiency follows a straight line with the heat that the boiler gives. The loss at rest is divided by the efficiency at full load. Water may be as cool as the maker states. | The 0.2 points are on the higher heating value, and the power at part load changes with them. Above part load the losses follow a straight line, not the efficiency. The loss at rest stays as entered, and the water has at least 30 °C. §8.19.3.1 to §8.19.3.3, equations 1078 to 1080, 1086 to 1088, 1092 and 1095, pp. 699 to 706 | Condensing gas boilers. In DH not behind a heat pump |
| `WOOD_BOILER_LOSS_OF_2012` | The default is that of the method of 2012 for boilers loaded by hand: 8.5 % × P^−0.4 of the nominal power P in kW, which is 1.9 % at 40 kW. It holds for water at 70 °C and does not follow the temperatures. | The default is 14 % × P^−0.28 of the nominal power P in kW, which is 5 % at 40 kW, for water 30 °C warmer than the air. At 70 °C it is about twice as large. §8.19.3.1.4, equation 1074 and table 118, and equation 1080 | Wood boilers without a declared loss at rest |
| `WOOD_BOILER_IN_USE_OF_2012` | The higher heating value counts as 1.3 times the lower one, in what the boiler loses and in what it burns. Above part load the efficiency follows a straight line with the heat that the boiler gives. | The higher heating value is 1.08 times the lower one. Above part load the losses follow a straight line, not the efficiency. §8.19.3.1 to §8.19.3.3, table 116 and equations 1092 and 1095 | Wood boilers |
| `EQUIPMENT_FOLLOWS_AT_ONCE` | The equipment follows the season of the group in the hour in which it changes. | It follows at the start of the next day. §8.4.3, equations 839 to 841 | Every building |
| `STANDBY_OF_COOLING_MODE` | In cooling the machine takes the share of its own cooling mode, 1 % by default, of the power that it absorbs in cooling at its rating point. A machine whose study file gives one share for all its modes keeps that one. | It takes the power at rest of its heating mode in cooling too: 2 % by default of the power that it absorbs in heating. §8.23.3.6.1, equations 1277 to 1279, p. 808 | Air-to-air machines on outdoor air that heat and cool, and heat pumps that warm and cool water, also in offices |
| `INVERTER_CURVE_POINTS` | The efficiency is read at the loads that the text lists for a measured curve (5, 10, 25, 50, 75 and 100 %), with straight lines between them. That gives less between 10 and 25 % of load. | It rises in a straight line to 90 % at a load of 20 %, and stays there. §12.4.3, case 1 | Solar panels behind an inverter with default values |
| `PANEL_TILT_AS_RADIANS` | The number of degrees of the tilt is taken as radians in both cosines. At 30° the panels then send less heat to the sky, so they are warmer and give less. | The factor for the sky is half of one plus the cosine of the tilt in degrees, for the panel and for the test at 30°. §12.3.3.1, equations 2369 and 2370 | Solar panels |
<!-- end -->

The rules for windows can lower or raise DH. Windows open earlier on hot days, but they also shut at night once the room is cool, where the published calculation leaves them open after a hot evening.

What stays as published:

- **Homes.** The profiles take houses and flats in one zone. Those with `tank-room` take individual houses only.
- **Opaque surfaces.** The validation of inputs, the solar exposure and the cold-sky calculation. The rule for opaque surfaces takes walls and roofs with plants too: their winter factors, with that of the plants in their season.
- **Bridges.** The cold-sky term of a simplified bridge stays zero. Horizontal incidence gives no ground-reflected term. Detailed bridges keep their declared orientations, masks and seasonal factors.
- **Air.** The model still solves the pressure balance. Leakage, weather, the heat capacity of moist air, window opening and the moisture balance remain active. With `air-density`, an extracted volume rate Q in m³/h has the signed rate `−Q × 1.2 × 292 / (273 + Tprevious) / 3600` in kg/s. With `blown-air`, what a balanced unit blows in has 293 in place of 292, at its own temperature.
- **Hot water.** The method also mentions 20 °C in §9.22.3.2.2, as a laboratory condition. It supplies no rule for annual operation.

## The same for Bbio

`withBbioProfile(study, profile)` changes one or more rules of Bbio. They are our own hypotheses too, and off unless you ask for them.

A house can be hotter than the air outside on a spring day before the cooling season, with its windows shut. `WINDOWS_ALL_YEAR` shows how much of its Bbio depends on that. `BRIDGE_HORIZONTAL_SUN` gives the bridges more sun when it is high, so usually more cooling and less heating. DH and Cep keep their calculation. The two effects do not add up exactly: run both together too.

`AIR_BETWEEN_STOREYS` shows how much heating depends on the height of the zone. Warm air rises, leaves through the upper leaks and draws cold air in below, the more so the taller the zone. Cep and DH have the same rule. DH moves in either direction: more air cools the rooms at night and warms them on a hot day.

`WINDOWS_ON_RETURN` is about the hour in which people come home. It lets in more air when the rooms are cooling down ([AMB-364](interpretations/openings.md)). DH and Cep have it too, and there the position of the windows also moves on while nobody is home. In the Bbio the windows stay shut on days without the authorisation to cool, unless `WINDOWS_ALL_YEAR` is there as well.

`COOLING_START_THRESHOLD` moves the first day of cooling, mostly by one or two days, and in homes that warm up slowly by more. Only the cooling before July changes. DH keeps the published start, and so do schools, shops and the other uses that were not compared. Offices and higher education take the rule with the hours of their own week.

`AIR_DENSITY_WITHOUT_HUMIDITY` lets a little more air mass through the house, as moist air is lighter and the rule leaves that out. It holds for homes, offices and teaching, and DH and Cep have it too.

`HEATING_START_SUM` moves the day on which heating starts in autumn, and the day on which it comes back in spring, mostly to one or two days later. In spring the last day of heating often moves with it. Every use takes it in Bbio and Cep.

```sh
node bin/study.js --example shell --only bbio
node bin/study.js --example shell --only bbio --bbio-profile hypotheses:windows-all-year
```

It works for a shell and for a house with equipment. The exported declaration carries it in `bbio.comparisonProfile`. The report has the rules in `report.bbio.detail.comparison`, which a published calculation does not have, and `bbioProfileOf(report)` gives its name.

## The same for Cep

`withEnergyProfile(study, profile)` changes one or more rules of the year of the equipment, which gives the final energy, Cep and Cep,nr. They are our own hypotheses too, and off unless you ask for them. Bbio and DH keep their calculation.

The exported declaration carries the choice in `installation.house.thc.comparisonProfile`. The report has the rules in the `detail.comparison` of `finalEnergy`, `cep` and `cepNr`, which a published calculation does not have, and `energyProfileOf(report)` gives its name. The groups of one zone take one profile together.

## Keep the label attached

- `withComfortProfile(study, profile)` returns a new study. Pass `'published'` to restore the usual calculation. The exported `declaration(study).installation.house.dh` carries a comparison in `comfortProfile`. The field is absent for the published method.
- An unknown name is refused with the list of accepted ones. Profiles had other names before December 2026. Correct the field in a declaration saved earlier.
- Read `report.dh.detail.calculationBasis` for the rules used. A comparison has `kind: 'OWN_HYPOTHESES'` and lists each rule in `rules`, with `status: 'OWN_HYPOTHESIS'`, what it changes, what is published and where. `explain(report, 'dh')` and the command line print the same list. Use `comfortProfileOf(report)` to read the profile even if only Cep or Cep,nr was requested. It returns `undefined` when no computed measure contains a DH year.
- The choice can change the cooling addition in Cep and Cep,nr through DH. It leaves Th-B, the Th-C final-energy calculation and the [hour-counting rules](comfort.md) as they are.
- Never choose a profile to approach an expected result. Report the published value first and label every comparison as a hypothesis.
