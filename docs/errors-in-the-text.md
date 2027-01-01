# Errors in the text of Th-BCE 2020

**[Français](errors-in-the-text.fr.md)** · English

This page has one error in the [weather data](#an-error-in-the-weather-of-zone-h1c) and 19 in the text. The 19 are places where the printed method, Annexe III of the arrêté du 4 août 2021, cannot be right as it stands. **We read them as errors. We know of no official answer on any of them.** The reasons come from the text alone: another equation, a unit, a table, the sentence beside it, or the method of 2012. Places that can reasonably be read in two ways are [doubts](../spec/DOUBTS.md), and are not here.

To check one, open the [ministry's PDF](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf) ([edition used](sources.md#the-order-of-4-august-2021-and-its-annexes)). Its page numbers are those printed at the foot of the page.

## An error in the weather of zone H1c

This one is in the data and not in the text. **It has a larger effect on real studies than anything else on this page.** The temperatures of the conventional summer comfort year (Th-D) of zone H1c are 1.095 °C too low, in every hour of the year.

- **What the text asks.** The files give the temperature at sea level (Te0, §3.1), and the method then takes away 0.005 °C per metre of altitude (p. 32).
- **What the file has.** The station of H1c is at 219 m, and 219 × 0.005 = 1.095. The temperatures seem to have stayed at the altitude of the station. In the seven other zones the Th-D year equals the Th-BC year outside the heatwave. In H1c it has the same humidity, sun, sky and wind, but each temperature is lower by exactly this amount. During the heatwave it is lower by the same amount than the open record of Météo-France at that station, brought to sea level. We checked this in the workbook that the ministry publishes.
- **Its effect.** We calculated 33 DH values of six real studies in H1c again with 1.095 °C more. All rise, by 131 to 423 °C·h, with a median of 235 °C·h or 67 %. Sixteen of the 33 go from below 350 °C·h to above it, where the Cep of a building without cooling starts to rise. None of the homes passes its maximum of 1,250. The two values of a building for higher education would pass their maximum of 900.
- **Official results contain it.** With the file as it is, 31 of the 33 values are within 5 % of those in the studies. With the correction none is. So we calculate with the file as published.
- **What the Atelier does.** It has its own open weather, at sea level. With the rules closest to official results it lowers the summer temperatures of H1c by the same 1.095 °C, and says so. By the text it does not ([weather of the page](studio/files.md#weather-and-records)).

Measured on 30 December 2026 with the rules [closest to official results](official-results.md). We deduce the cause from the numbers, and know of no official answer.

## Errors and their effect

The last column is the change in a yearly result if the print is followed at this one place, in the house where that change is relatively largest. We measured it on 29 December 2026 on invented houses in invented weather: a [base house](../spec/YEAR.md), the same with heavy walls, the same with windows twice as large, and each of them with a pellet stove and solar hot water. Some errors concern other equipment, or stop the calculation. We measured them on 31 December 2026 and 1 January 2027, as [explained below](#how-the-last-ones-were-measured). Another building can react otherwise. Bbio is in points, Cep in kWh/m², DH in degree-hours.

| Where | Printed | Why it cannot be right | We calculate | Effect |
| --- | --- | --- | --- | --- |
| Eqs. 2501 to 2503, p. 1390 | The electricity for heating, cooling and hot water, summed over the six kinds of energy | The term is always the electricity, so it counts six times | It counts [once](../spec/components/energy-use-of-a-zone-or-building.yaml) | Cep +362 on 82, large windows |
| Eq. 1074, p. 701 (boilers, default value) | An idle loss of 1000 · c5 · P<sup>c6</sup> · P, with c5 = 4 for gas | A gas boiler of 22 kW would lose 25.6 kW while idle | [c5 in percent](../spec/components/boiler-performance.yaml), so 256 W | Cep +233 on 83, home with a gas boiler |
| Eqs. 1014 and 1016, p. 673 | The whole demand of the hour before is added to that of this hour | The sentence above speaks only of energy to carry over. Eq. 1998 (p. 1182) and the method of 2012 add only what was not met | Only [what was not met](../spec/components/generation-control.yaml) | Cep +95 on 90, base house with stove |
| Eq. 1, p. 32 | The running mean of the outdoor temperature is 0 in the first hour of the day | It is calculated in that hour only, so it would always be 0. Eq. 57 (p. 76) says the first day | 0 on the [first day](../spec/components/running-mean-outdoor-temperature.yaml) only | DH 0 in place of 461, base house |
| Eq. 366, p. 319 | No term Hg<sub>es</sub> · θ<sub>es</sub> for the windows | Eq. 367 and Eq. 506 of 2012 have it. Without it the heat balance does not close | [With the term](../spec/components/group-heat-balance.yaml) | DH −382 on 475, large windows and stove |
| Eqs. 347, 351 and 361, pp. 316 and 318 | The share of sunlight for the light walls, f<sub>rld</sub>, is defined and never used | This heat enters the room and disappears, as does their share of the other radiant heat flux. Eq. 486 of 2012 counts both | Both go to the [surface point](../spec/components/group-gains.yaml) θ<sub>s</sub> | Bbio +43 on 67, large windows |
| Eqs. 476 and 478, p. 375 (water that evaporates in the stale air of a ventilation unit), and Eq. 550, p. 384 (in the supplied air) | The water that the air takes up, in g/kg, is added to a humidity in kg/kg. The same mix is inside Eq. 476 | Two units cannot be added. The air would leave with more water than air can hold at its new temperature: 16.2 g/kg at 9.6 °C, for air that came at 25 °C with 10 g/kg | In [grams](../spec/components/evaporative-cooler-of-an-air-unit.yaml), divided by 1000 where kilograms are needed ([AMB-388](interpretations/offices.md)) | DH −320 on 569, office with water in the stale air. The library does not calculate water in the supplied air |
| Eqs. 1605 to 1628 and 1640, pp. 981–987 (cooling with the ground) | Flow × density × specific heat, used in W/K | With m³/h and J/(kg·K) this is 3600 times too large. Eq. 1635 (p. 987) has the 3600 | [Divided by 3600](../spec/components/emitter-cooled-by-the-ground.yaml) | DH −96 on 200, house cooled with the ground |
| Eqs. 2544 and 2545, p. 1401 | A minimum of a single term, in which two names have run together | The text above limits the discomfort temperature to 2 °C above the setpoint | The [smaller](../spec/components/summer-comfort-limit.yaml) of the setpoint + 2 °C and the limit of Eq. 2543 | DH −96 on 242 without this maximum, heavy walls |
| Eqs. 2380 and 2385, p. 1359 | The demand for cooling enters the Bbio as Eq. 810 (p. 524) gives it, zero or negative | More cooling would give a better Bbio. Eq. 994 (p. 668) does change the sign, for the generators | The [size of the need](../spec/components/monthly-needs-of-a-group.yaml) | Bbio −11 on 67, large windows |
| Eq. 789, p. 500 | The electricity of the lamps in homes is divided by 1000 | Table 77 (p. 477) gives it in Wh. At 0.9 W/m², 100 m² use 90 Wh in an hour, not 0.09 | [No division](../spec/components/artificial-lighting.yaml) | Bbio −7.6 on 66, heavy walls |
| Eqs. 263, 264, 266, 267, 269 and 270, pp. 277–278 | The daylight through windows of types 1 and 2 is summed over the windows of type 0 | The sentence above each equation names the right type. As printed this light is lost | Each sum over [its own type](../spec/components/group-windows.yaml) | Bbio +6.4 on 67, large windows |
| Eq. 1228, p. 746 | The loss of a wood stove, in Wh, takes its power in kW without a factor | Eqs. 1226 and 1227 multiply this power by 1000. A stove of 6 kW and 80 % would lose 1.5 Wh in an hour | [With the factor 1000](../spec/components/wood-stove.yaml) | Cep −3.9 on 90, base house with stove |
| Eqs. 353 and 357, pp. 317–318 | The means over 24 hours and 14 days add 25 and 337 temperatures, and divide by 24 and 336 | A constant 20 °C would have a mean of 20.8 °C over 24 hours | The last [24 and 336 hours](../spec/components/long-heat-storage.yaml) | DH −4.6 on 242, heavy walls |
| Fopt, p. 1351 (solar panels) | 1 − 0.05 / (cos x − 1) | A factor for the loss by reflection cannot exceed 1. The print divides by 0 with the sun straight in front, and is above 1 at every other angle. In 2012 the −1 stood outside the fraction | [1 − 0.05 · (1 / cos x − 1)](../spec/components/solar-panels.yaml) | Cep −0.19 on 85, heavy walls with stove and panels |
| Eqs. 70, 72, 75, 84 and 86, pp. 86, 87 and 92 | The sum over four weeks drops the day from j − 28 to j − 27 | That day is still inside the four weeks: see the [example](#example-the-day-that-leaves-the-four-weeks) | The day from [j − 29 to j − 28](../spec/components/season-running-sums.yaml) leaves | Bbio −0.12 on 66, heavy walls |
| Eqs. 2299 and 2300, pp. 1306–1307 (lifts) | While the lift speeds up, the weights of cabin and counterweight are added. While it brakes on its way up, the weight has the sign of the way down. The part at steady speed is z − V²/2a | The cabin and the counterweight move in opposite directions, so only their difference costs work, as in the line for steady speed. The three parts of a trip add up to more than the trip. Eq. 2291 has the time for V²/a | The [difference, with one sign for the whole trip, and z − V²/a](../spec/components/lifts.yaml) | Cep +0.2, flats with a lift |
| Eq. 2303, p. 1307 (lifts that wait) | Two falls of the power count for a share, without a time | The other terms are a power times a time. As printed a fall that never comes would still be saved | The share [times the standstill](../spec/components/lifts.yaml) | Cep −0.4, flats with a lift |
| Eq. 2286, p. 1305 (lifts) | A mean trip has 1.1 × (N + 1) / (N + 2) of the height, with N floors above the lowest stop | Above nine floors the mean trip is longer than the whole height | As printed: the text does not say what is meant. Trips between the lowest stop and every floor alike would give (N + 1) / 2N, the same for two floors ([AMB-641](interpretations/flats.md)) | Not measured |

## How the last ones were measured

- **Boiler.** One invented [home](../spec/year/buildings/boiler-with-one-tank-for-both-services.yaml) with a gas boiler of 24 kW that warms a tank for heating and hot water. Its gas goes from 69 to 303 kWh/m². This concerns only a boiler with the default value. One with a measured loss does not change.
- **Cooling with the ground.** The [teaching house](ground-heat-pump.md) of the library with a heat pump on a probe, in its own invented weather, because the invented houses above have no such cooling. Without it its DH is 1,770. We follow the print in every equation with this slip, and the Cep changes by −0.04. If only the heat that goes into the ground followed it, the water would come back at more than 3,000 °C and the calculation would stop.
- **Sign of the cooling need.** The change is four times the yearly need for cooling: −5.5 on 69 in the base house, and −2.1 on 66 with heavy walls. The more cooling a house needs, the better its Bbio would be.
- **Solar panels.** Six panels of 400 W. As printed they give 10 % more electricity in the year, and the home exports most of it. In one hour the sun stands 5° from straight in front. The print then heats the panels to 11,000 °C and their power becomes negative, so the calculation stops. We counted no electricity in that hour. The DH does not change.
- **Water that evaporates.** The [invented office](../tests/office-of-the-specification.js) of our tests, in invented weather with a hot spell. Its unit lets water evaporate above 24 °C in the rooms, and its exchanger has no bypass. We measured it on 1 January 2027. Official results seem to follow the print here ([rule closest to them](official-results.md)).
- **Lifts.** One invented lift for 20 flats of 70 m²: five floors above the lowest stop, 15 m, 630 kg, 1 m/s. It waits with 100 W, 40 W less after two minutes and another 30 W less after ten. It counts for 1.5 kWh/m² in the Cep. We measured it on 1 January 2027.

## Example: the day that leaves the four weeks

The mean heating need of the last 28 days decides when the heating season ends. Eq. 71 adds up all 28 on day 57. From day 58 on, Eq. 72 adds the new day and takes one away. Take a home that needs 100 Wh/m² each day, but 400 on the first of the 28, which runs from 9 h on day 29 to 9 h on day 30.

| | Sum, Wh/m² | Mean over 672 h, Wh/m² |
| --- | ---: | ---: |
| Day 57 (Eq. 71): days 29 to 57 | 27 × 100 + 400 = 3,100 | 4.61 |
| Day 58, if the oldest day leaves (29 to 30) | 3,100 + 100 − 400 = 2,800 | **4.17** |
| Day 58 as printed: the day from 30 to 31 leaves | 3,100 + 100 − 100 = 3,100 | **4.61** |

On day 59 the print takes away the day from 31 to 32, and so on. The cold day stays in the mean for as long as Eq. 72 is used.

## The other places

The specification lists [239 suspected errors](../spec/ISSUES.md#errors), these included, but not the one of Eq. 2286. Eleven of the others were measured and change no yearly result of our houses. Most are not measured. Many are slips that a reader corrects without thinking, such as a wrong index or unit. The largest of these: the sums of the Bbio and the Cep (Eqs. 2379 to 2381, p. 1359, and from Eq. 2416, p. 1371) lack a factor of 1000 between Wh and kWh. The tables of results give kWh/m², so nobody would follow the print.

If you see a mistake here, or know an official answer, please [open an issue](https://github.com/bartcortooms/libthbce2020/issues).
