# What of Annexe III is covered

**1,600 of 3,387 equation numbers are cited (about 47 %). 37 of the 124 sheets in the table have nothing: no component and no cited equation.**

This page sets the sheets (*fiches*) of Annexe III beside our components. The page numbers are those of the PDF named in [STATUS.md](STATUS.md), with the changes up to 19 March 2026. STATUS.md may not list the newest components yet.

“Equations” counts the equation numbers of the sheet that a component cites, and “Not cited” lists the others. **Cited is not verified.** [STATUS.md](STATUS.md) says how each component was checked. “Every numbered equation is cited” says no more than that: we did not search those sheets for calculations without a number.

## Sheet by sheet

| Sheet | Title | Pages | Equations | Components | Not cited | Not covered |
| --- | --- | --- | --- | --- | --- | --- |
| | **3. Weather and surroundings** | | | | | |
| 3.1 | Outdoor climate | 27–33 | 2 of 2 | [adaptive-comfort-period](components/adaptive-comfort-period.yaml), [legal-time](components/legal-time.yaml), [outdoor-climate](components/outdoor-climate.yaml), [running-mean-outdoor-temperature](components/running-mean-outdoor-temperature.yaml), [sun-and-sky-on-a-surface](components/sun-and-sky-on-a-surface.yaml) | – | Every numbered equation is cited. The hourly weather itself is a separate file. |
| 3.2 | Near surroundings: sun, sky and shading (*environnement proche*) | 34–52 | 24 of 24 | [outdoor-climate](components/outdoor-climate.yaml), [shading-by-horizon](components/shading-by-horizon.yaml), [shading-by-masks](components/shading-by-masks.yaml), [sun-and-sky-on-a-surface](components/sun-and-sky-on-a-surface.yaml) | – | Every numbered equation is cited. |
| | **4. Timetables and indoor conditions** | | | | | |
| 4.1 | Conventional timetables (*scénarios conventionnels*) | 52–63 | 27 of 29 | [hot-water-needs](components/hot-water-needs.yaml), [legal-time](components/legal-time.yaml), [occupancy-for-shutters](components/occupancy-for-shutters.yaml), [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml), [zone-schedules](components/zone-schedules.yaml) | 28, 51 | The useful area of a zone (28) and Eq. 50 again by day and hour (51). The values of the timetables are inputs: the PDF does not print them (p. 1409). |
| 4.5 | Comfort indicators | 71–79 | 5 of 10 | [comfort-gaps](components/comfort-gaps.yaml), [running-mean-outdoor-temperature](components/running-mean-outdoor-temperature.yaml) | 57, 62–65 | The yearly count and sums of hours with a gap (62–65). Eq. 57 is the running mean, which running-mean-outdoor-temperature calculates as Eq. 1. |
| 4.6 | Dates of the heating and cooling seasons | 80–94 | 27 of 27 | [season-dates](components/season-dates.yaml), [season-day-totals](components/season-day-totals.yaml), [season-of-the-day](components/season-of-the-day.yaml), [season-running-sums](components/season-running-sums.yaml), [weekly-occupied-hours](components/weekly-occupied-hours.yaml) | – | Every numbered equation is cited. |
| 4.7 | Electricity of plug loads (*équipements mobiliers*) | 95–97 | 3 of 3 | [electricity-of-appliances](components/electricity-of-appliances.yaml) | – | Every numbered equation is cited. Lamps that people bring are not counted. |
| | **5. The building** | | | | | |
| 5.3 | Control of a glazed buffer space | 108–117 | 9 of 10 | [glazed-buffer-space-control](components/glazed-buffer-space-control.yaml) | 101 | Eq. 101, which only says that such a space can be aired. The component assumes it. |
| 5.4 | Buffer spaces | 118–127 | 24 of 24 | [buffer-space-heated-side](components/buffer-space-heated-side.yaml), [glazed-buffer-space](components/glazed-buffer-space.yaml), [unglazed-buffer-space](components/unglazed-buffer-space.yaml) | – | Every numbered equation is cited. |
| 5.5 | Assembly of a zone | 128–135 | 1 of 1 | [imaginary-hall](components/imaginary-hall.yaml) | – | Every numbered equation is cited. The rest of the sheet is a scheme. |
| 5.6 | Air flows for energy use (*débits d’air Cep*) | 136–160 | 40 of 48 | [air-entering-a-group](components/air-entering-a-group.yaml), [air-inlets](components/air-inlets.yaml), [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml), [bbio-ventilation](components/bbio-ventilation.yaml), [extract-fan](components/extract-fan.yaml), [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml), [imaginary-hall](components/imaginary-hall.yaml), [low-pressure-extract-fan](components/low-pressure-extract-fan.yaml), [natural-and-hybrid-ventilation](components/natural-and-hybrid-ventilation.yaml), [natural-draught-in-a-duct](components/natural-draught-in-a-duct.yaml), [supply-fan](components/supply-fan.yaml), [ventilation-by-opening-windows](components/ventilation-by-opening-windows.yaml), [zone-air-balance](components/zone-air-balance.yaml), [zone-wind-leaks](components/zone-wind-leaks.yaml) | 17, 23, 147–149, 158–159, 166 | The inlets and leaks of a zone or group added up (17, 23), and the shares of the inlets (147–149): the components take each group as it is. Supply only (155), variable flow (158, 159) and low pressure (166), which low-pressure-extract-fan takes to equal Eq. 154. |
| 5.9 | Control of shutters and blinds | 179–218 | 28 of 31 | [shutter-automation](components/shutter-automation.yaml), [shutter-closing](components/shutter-closing.yaml), [venetian-blinds](components/venetian-blinds.yaml), [yesterdays-highest-temperature](components/yesterdays-highest-temperature.yaml) | 198–200 | A second protection against glare, worked by hand, beside the first (198–200). |
| 5.10 | Windows: heat, sun and light | 219–244 | 29 of 33 | [window-factors](components/window-factors.yaml), [window-heat-and-light](components/window-heat-and-light.yaml) | 216–218, 228 | Relations for the part with the shutter or blind in place (216–218, 228). The components say them in words and take the results as inputs. |
| 5.11 | Noise class of a window (*classement au bruit*) | 245–250 | none | [noise-class-of-a-window](components/noise-class-of-a-window.yaml) | – | No equation numbers. One case of a side wall cannot be described, see the component. |
| 5.12 | Air through closed shutters | 251–254 | 1 of 1 | [window-airflow](components/window-airflow.yaml) | – | Every numbered equation is cited. |
| 5.13 | Opening windows for summer comfort | 255–271 | 17 of 17 | [window-airflow](components/window-airflow.yaml), [window-opening](components/window-opening.yaml) | – | Every numbered equation is cited. |
| 5.14 | All windows of a group | 272–280 | 26 of 26 | [group-windows](components/group-windows.yaml) | – | Every numbered equation is cited. |
| 5.16 | All opaque walls of a group | 284–287 | 5 of 5 | [opaque-walls](components/opaque-walls.yaml) | – | Every numbered equation is cited. |
| 5.17 | An opaque wall | 288–293 | 10 of 10 | [opaque-walls](components/opaque-walls.yaml) | – | Every numbered equation is cited. |
| 5.18 | Assembly of thermal bridges | 294–297 | 0 of 1 | – | 298 | Eq. 298, which splits a bridge into four orientations. thermal-bridges leaves that to the user. |
| 5.19 | A thermal bridge | 298–302 | 8 of 8 | [thermal-bridges](components/thermal-bridges.yaml) | – | Every numbered equation is cited. |
| 5.20 | All thermal bridges of a group | 303–305 | 4 of 4 | [thermal-bridges](components/thermal-bridges.yaml) | – | Every numbered equation is cited. |
| 5.21 | Thermal behaviour of a group | 306–321 | 62 of 63 | [group-exchanges](components/group-exchanges.yaml), [group-gains](components/group-gains.yaml), [group-heat-balance](components/group-heat-balance.yaml), [long-heat-storage](components/long-heat-storage.yaml) | 373 | Eq. 373, which only shows the matrix as a whole. |
| | **6. Ventilation** | | | | | |
| 6.1 | Ventilation in the Bbio | 321–325 | 7 of 9 | [bbio-ventilation](components/bbio-ventilation.yaml) | 376, 382 | No fan power in the Bbio (376) and the heat lost by ventilation (382). |
| 6.2 | Air terminals and ducts (*bouche-conduit*) | 326–341 | 25 of 57 | [balanced-ventilation-flows](components/balanced-ventilation-flows.yaml), [bbio-ventilation-flows](components/bbio-ventilation-flows.yaml), [ducts-for-extra-ventilation](components/ducts-for-extra-ventilation.yaml), [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) | 383–386, 391–398, 404, 406–407, 409–411, 415–418, 426–427, 432–439 | Uses other than homes (383–386), one regulated flow (404), and the separate formulas for central and double-flux units (391–398, 406, 407, 409–411, 415–418, 426, 427, 432–439). |
| 6.3 | Air handling units and balanced ventilation (*CTA et double flux*) | 342–395 | 49 of 233 | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) | 386–389, 392, 394, 399–411, 415–419, 421–429, 431–442, 444–450, 453–455, 459–468, 475–486, 489–491, 493, 499–505, 507–508, 511, 515–516, 521–556, 558–560, 566–569, 571–618 | What a central unit adds: variable flow, recirculation, heating and cooling coils, humidifiers. For homes also the coil against frost (507, 508), an exchanger described by its UA value (499–505), a water loop in front of the unit (415), and stronger ventilation in summer, which the unit component does not take yet. |
| 6.4 | Mechanical extraction at low pressure (*basse pression*) | 396–399 | 9 of 9 | [low-pressure-extract-fan](components/low-pressure-extract-fan.yaml) | – | Every numbered equation is cited. The sheet has extraction only. |
| 6.5 | Fans for extraction or supply only (*simple flux*) | 400–410 | 29 of 45 | [extract-fan](components/extract-fan.yaml), [supply-fan](components/supply-fan.yaml) | 628–639, 659–661, 672 | Fan power in other uses than homes (636–639), and a water loop in the ground (628–635, 659–661). |
| 6.6 | Natural and hybrid ventilation through ducts | 411–428 | 42 of 42 | [natural-and-hybrid-ventilation](components/natural-and-hybrid-ventilation.yaml), [natural-draught-in-a-duct](components/natural-draught-in-a-duct.yaml) | – | Every numbered equation is cited. The components are written for homes. |
| 6.7 | Ventilation by opening windows | 429–431 | 4 of 4 | [ventilation-by-opening-windows](components/ventilation-by-opening-windows.yaml) | – | Every numbered equation is cited. |
| 6.8 | Air duct in the ground (*puits climatique*) | 432–439 | 13 of 13 | [ground-duct](components/ground-duct.yaml), [ground-temperature](components/ground-temperature.yaml), [outdoor-temperatures-of-the-year](components/outdoor-temperatures-of-the-year.yaml) | – | Every numbered equation is cited. Not the duct in step with a water loop. |
| 6.9 | Water loop in the ground for fresh air (*puits hydraulique*) | 440–448 | 0 of 18 | – | 732–749 | Nothing written yet. |
| 6.10 | Bypass of the air duct in the ground | 449–453 | 3 of 3 | [ground-duct-bypass-by-indoor-air](components/ground-duct-bypass-by-indoor-air.yaml) | – | Every numbered equation is cited. |
| 6.11 | Assembly of the air duct in the ground | 454–460 | 5 of 5 | [ground-duct](components/ground-duct.yaml), [ground-duct-bypass-by-indoor-air](components/ground-duct-bypass-by-indoor-air.yaml) | – | Every numbered equation is cited. |
| 6.12 | Stronger mechanical ventilation against heat (*surventilation*) | 461–470 | 21 of 23 | [ducts-for-extra-ventilation](components/ducts-for-extra-ventilation.yaml), [extra-ventilation](components/extra-ventilation.yaml) | 777–778 | Units with recirculation, coils or humidifiers: full fresh air (777) and these switched off (778). |
| | **7. Lighting** | | | | | |
| 7.1 | Electric lighting | 470–501 | 5 of 10 | [artificial-lighting](components/artificial-lighting.yaml) | 782–783, 785, 787–788 | Uses other than homes: installed power (782), high rooms (783), consumption of a room (787, 788), and rooms and kinds of control without numbers. Also the hours of daylight autonomy (785), a count for information. |
| 7.2 | Lights in the common parts of flats | 502–504 | 4 of 4 | [light-of-common-parts](components/light-of-common-parts.yaml) | – | Every numbered equation is cited. |
| | **8. Heating and cooling** | | | | | |
| 8.1 | Emission of heat and cold | 504–529 | 33 of 34 | [cooling-coils-of-the-emitters](components/cooling-coils-of-the-emitters.yaml), [cooling-need-with-drying](components/cooling-need-with-drying.yaml), [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml), [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml), [fans-of-the-emitters](components/fans-of-the-emitters.yaml), [heating-and-cooling-need](components/heating-and-cooling-need.yaml) | 803 | The line that links the power of a group to the temperature at its sensor (803). |
| 8.2 | Several kinds of emitter in one group | 530–542 | none | [emitter-shares-of-linked-emitters](components/emitter-shares-of-linked-emitters.yaml), [emitter-shares-with-a-stove](components/emitter-shares-with-a-stove.yaml), [emitter-shares-with-an-air-unit](components/emitter-shares-with-an-air-unit.yaml) | – | No equation numbers. The heat exchanger for a chimney beside a stove is left out (sheet 16.2), and some homes cannot be described, see the components. |
| 8.3 | Water balance of the air | 543–550 | 9 of 10 | [water-balance-of-a-group](components/water-balance-of-a-group.yaml), [water-balance-with-drying](components/water-balance-with-drying.yaml) | 829 | The mean humidity of the hour, which Table 89 names and no equation gives. |
| 8.4 | Running seasons of the systems | 551–555 | 5 of 5 | [running-season-of-a-group](components/running-season-of-a-group.yaml), [season-of-a-generation](components/season-of-a-generation.yaml), [season-of-a-network](components/season-of-a-network.yaml) | – | Every numbered equation is cited. |
| 8.5 | Restart after a pause (*relance*) | 556–561 | 5 of 6 | [restart-of-heating](components/restart-of-heating.yaml) | 849 | Eq. 849, the restart of a central unit that serves several groups. |
| 8.7 | Control of the pipes of a group | 569–580 | 19 of 22 | [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml), [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) | 850, 852–853 | The checks and the zero results that link these pipes to the rest (852, 853). The components say them in words. |
| 8.8 | Heat losses of the pipes of a group | 581–587 | 14 of 16 | [losses-of-the-cooling-pipes](components/losses-of-the-cooling-pipes.yaml), [losses-of-the-heating-pipes](components/losses-of-the-heating-pipes.yaml) | 872–873 | The case without a water network (872, 873), where the demand passes unchanged. |
| 8.9 | Control of the pipes between groups | 588–602 | 24 of 31 | [cooling-pipes-between-groups](components/cooling-pipes-between-groups.yaml), [demand-of-a-group-on-the-generators](components/demand-of-a-group-on-the-generators.yaml), [losses-of-the-shared-cooling-pipes](components/losses-of-the-shared-cooling-pipes.yaml), [losses-of-the-shared-heating-pipes](components/losses-of-the-shared-heating-pipes.yaml), [pipes-between-groups](components/pipes-between-groups.yaml) | 899, 901, 904–905, 909, 913–914 | Coils in the supply air (899), and pipes of air handling units. |
| 8.10 | Pipes between groups | 603–609 | 18 of 18 | [cooling-pipes-between-groups](components/cooling-pipes-between-groups.yaml), [losses-of-the-shared-cooling-pipes](components/losses-of-the-shared-cooling-pipes.yaml), [losses-of-the-shared-heating-pipes](components/losses-of-the-shared-heating-pipes.yaml), [pipes-between-groups](components/pipes-between-groups.yaml) | – | Every numbered equation is cited. |
| 8.11 | Control of the pipes to air handling units | 610–618 | 0 of 20 | – | 937–956 | Nothing written yet. |
| 8.12 | Pipes to air handling units | 619–622 | none | – | – | Nothing written yet. The sheet has no equations of its own and refers to 8.8. |
| 8.13 | Pipes inside or outside the heated volume | 623–625 | none | – | – | Rules and drawings to classify pipes, without equations. Nothing written. |
| 8.15 | Heat pumps on a water loop (*boucle d’eau*) | 632–646 | 0 of 21 | – | 957–977 | Nothing written yet. |
| 8.16 | Transfer between rooms by VRF units (*DRV*) and heat pumps that heat and cool | 647–652 | 0 of 2 | – | 978–979 | Nothing written yet. |
| 8.17 | Control of the generation | 653–689 | 46 of 85 | [air-around-the-generation](components/air-around-the-generation.yaml), [demand-and-temperature-for-cooling](components/demand-and-temperature-for-cooling.yaml), [demand-of-a-group-on-the-generators](components/demand-of-a-group-on-the-generators.yaml), [demand-on-a-machine-that-cools](components/demand-on-a-machine-that-cools.yaml), [demand-on-one-of-several-heaters](components/demand-on-one-of-several-heaters.yaml), [demand-shares-of-a-generation](components/demand-shares-of-a-generation.yaml), [energy-of-a-generation-by-group](components/energy-of-a-generation-by-group.yaml), [floor-area-shares-of-a-generation](components/floor-area-shares-of-a-generation.yaml), [generation-control](components/generation-control.yaml), [generation-totals](components/generation-totals.yaml), [heat-of-several-heaters](components/heat-of-several-heaters.yaml), [heat-pump-air-source](components/heat-pump-air-source.yaml), [heat-pump-water-source](components/heat-pump-water-source.yaml), [source-electricity-by-use](components/source-electricity-by-use.yaml), [temperature-of-a-generation](components/temperature-of-a-generation.yaml) | 982–983, 985–987, 1007–1008, 1019, 1021–1022, 1024–1025, 1027, 1031–1033, 1035–1054, 1062–1064 | Heaters that take turns by their power (1035–1052), warnings that cooling is too small (1062–1064), several groups on one VRF, and the temperature of the heat source (1008, see 8.26). |
| 8.18 | Direct electric heating | 690–693 | 7 of 7 | [joule-generator](components/joule-generator.yaml) | – | Every numbered equation is cited. |
| 8.19 | Boilers for gas, oil and wood | 694–709 | 47 of 47 | [boiler-performance](components/boiler-performance.yaml), [combustion-boiler](components/combustion-boiler.yaml) | – | Every numbered equation is cited. Wood boilers are left out: they use the same equations with other data, among them the columns for wood of Table 118. |
| 8.20 | Other heaters with a flame: gas stoves, gas water heaters, warm air heaters, radiant tubes and panels | 710–726 | 49 of 54 | [gas-radiator](components/gas-radiator.yaml), [gas-water-heater](components/gas-water-heater.yaml) | 1122, 1129–1130, 1150, 1153 | Warm air heaters (1122, 1129, 1130, and their case of 1123, which is cited for water heaters only), two cases of loss at rest (1150, 1153), and water heaters that work only in winter or only in summer. |
| 8.21 | Combined heat and power (*cogénération*) | 727–743 | 0 of 52 | – | 1173–1224 | Nothing written yet. |
| 8.22 | Wood stoves and inserts | 744–747 | 13 of 13 | [wood-stove](components/wood-stove.yaml) | – | Every numbered equation is cited. |
| 8.23 | Electric heat pumps | 748–821 | 88 of 101 | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml), [heat-pump-at-full-load](components/heat-pump-at-full-load.yaml), [heat-pump-extract-air-limit](components/heat-pump-extract-air-limit.yaml), [heat-pump-hot-water-before-heating](components/heat-pump-hot-water-before-heating.yaml), [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml), [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml), [heat-pump-performance-table](components/heat-pump-performance-table.yaml) | 1243–1244, 1267–1276, 1338 | Heat pumps from extracted air to fresh air (1243, 1244), and machines that cool on other sources than outdoor air (1267–1276). |
| 8.24 | Gas absorption heat pumps | 822–889 | 0 of 28 | – | 1339–1366 | Nothing written yet. |
| 8.25 | Heat pumps with a gas engine | 890–911 | 0 of 35 | – | 1367–1401 | Nothing written yet. |
| 8.26 | Heat sources of heat pumps (*sources amont*) | 912–929 | 44 of 56 | [ground-temperature-of-the-month](components/ground-temperature-of-the-month.yaml), [heat-pump-air-source](components/heat-pump-air-source.yaml), [heat-pump-air-source-fans](components/heat-pump-air-source-fans.yaml), [heat-pump-extract-air-limit](components/heat-pump-extract-air-limit.yaml), [heat-pump-ground-water-exchanger](components/heat-pump-ground-water-exchanger.yaml), [heat-pump-source-pumps](components/heat-pump-source-pumps.yaml), [heat-pump-water-source](components/heat-pump-water-source.yaml) | 1428–1436, 1449–1451 | Cooling towers: the temperature of their water (1428–1436) and their pumps and fans (1449–1451). |
| 8.27 | The ground as a heat source | 930–934 | 9 of 9 | [ground-temperature-of-the-month](components/ground-temperature-of-the-month.yaml), [heat-pump-soil-source](components/heat-pump-soil-source.yaml), [heat-pump-source-pumps](components/heat-pump-source-pumps.yaml) | – | Every numbered equation is cited. |
| 8.28 | Heat and cold networks | 935–940 | 17 of 17 | [district-network-substation](components/district-network-substation.yaml) | – | Every numbered equation is cited. The demand for cooling comes from 8.17, where it is missing. |
| 8.29 | Totals of a generation, shared among the groups | 941–962 | 69 of 85 | [energy-of-a-generation-by-group](components/energy-of-a-generation-by-group.yaml), [yearly-energy-of-a-generation](components/yearly-energy-of-a-generation.yaml) | 1492–1493, 1515–1528 | Cogeneration (1492, 1493, 1515–1519), solar loops by group (1520), and the hours, loads and efficiency of a heater over the year (1521–1528). |
| 8.30 | Exchanger for cooling with the ground (*geocooling*) | 963–970 | 0 of 27 | – | 1569–1595 | Nothing written yet. |
| 8.31 | Cooling with the ground in rooms without air conditioning | 971–988 | 0 of 50 | – | 1596–1645 | Nothing written yet. |
| 8.32 | Ceiling fans | 989–1002 | 20 of 21 | [ceiling-fans](components/ceiling-fans.yaml) | 1655 | Eq. 1655, the line that calls the procedure for each type of fan. |
| 8.33 | Default electric heating for homes delivered without heating (*VEFA*) | 1003–1019 | 0 of 6 | [default-heating-of-a-home](components/default-heating-of-a-home.yaml) | 1667–1672 | Eqs. 1667–1672 print 1065–1070 of 8.18 again. joule-generator has them but does not cite these numbers. |
| | **9. Hot water** | | | | | |
| 9.5 | Hot water taps | 1042–1048 | 4 of 7 | [hot-water-taps](components/hot-water-taps.yaml) | 1673–1675 | The shares of the floor area (1673, 1674), which hot-water-needs takes from Eq. 1682, and Eq. 1675, which hot-water-taps mentions but does not cite. |
| 9.6 | Hot water needs | 1049–1066 | 13 of 49 | [hot-water-needs](components/hot-water-needs.yaml) | 1680–1681, 1695–1728 | Uses other than homes (pp. 1053–1054). The two opening formulas (1680, 1681). Heat from waste water (1695–1728), which is specified from sheet 9.21. |
| 9.7 | Hot water pipes of a group | 1067–1073 | 6 of 6 | [hot-water-pipes-of-a-group](components/hot-water-pipes-of-a-group.yaml) | – | Every numbered equation is cited. |
| 9.8 | Hot water pipes between groups | 1074–1085 | 30 of 31 | [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) | 1735 | Eq. 1735. |
| 9.9 | Storage tank | 1086–1099 | 21 of 25 | [tank-losses](components/tank-losses.yaml), [tank-temperature-at-the-exchanger](components/tank-temperature-at-the-exchanger.yaml), [tank-totals](components/tank-totals.yaml), [tank-warmed-through-pipes](components/tank-warmed-through-pipes.yaml), [tank-zones](components/tank-zones.yaml) | 1774–1775, 1777, 1790 | Which zones a draw takes (1772), cold water preheated by waste water (1774, 1775), a coil inside the tank (1777) and heat brought in at the top of the tank (1787–1790). Of the default losses, those of other tanks (last row of Table 282) and of solar tanks (Table 283). |
| 9.10 | Control of a tank | 1100–1113 | 24 of 34 | [heating-water-at-a-tank](components/heating-water-at-a-tank.yaml), [tank-draw](components/tank-draw.yaml), [tank-draw-with-a-separate-backup](components/tank-draw-with-a-separate-backup.yaml), [tank-thermostat](components/tank-thermostat.yaml), [tank-thermostat-of-a-backup](components/tank-thermostat-of-a-backup.yaml) | 1809, 1816–1824 | The flow through an exchanger for hot water (1809) and the optimised backup of a heat pump (1816–1824). |
| 9.11 | Heat exchanger between a tank and the pipes | 1114–1123 | 0 of 41 | – | 1825–1865 | Nothing written yet. |
| 9.12 | Hot water made through a tank of technical water (*eau technique*), which an exchanger keeps apart from the taps | 1124–1146 | 0 of 79 | – | 1866–1944 | Nothing written yet. |
| 9.13 | Heater with an exchanger for a tank | 1147–1151 | 1 of 2 | [exchanger-of-a-tank-heater](components/exchanger-of-a-tank-heater.yaml) | 1946 | Eq. 1946, which only gives the heat of the heater another name. |
| 9.14 | Assembly of tanks and heaters | 1152–1163 | 12 of 16 | [exchanger-of-a-tank-heater](components/exchanger-of-a-tank-heater.yaml), [heating-water-at-a-tank](components/heating-water-at-a-tank.yaml), [setpoint-of-a-tank](components/setpoint-of-a-tank.yaml), [tank-draw](components/tank-draw.yaml), [tank-draw-with-a-separate-backup](components/tank-draw-with-a-separate-backup.yaml), [tank-thermostat](components/tank-thermostat.yaml), [tank-thermostat-of-a-backup](components/tank-thermostat-of-a-backup.yaml), [tank-totals](components/tank-totals.yaml) | 1947, 1949–1951 | A loop that returns to the tank (1951), two tanks in series (1949), and two settings that the components state in words (1947, 1950). |
| 9.15 | Solar loop | 1164–1170 | 11 of 11 | [solar-loop](components/solar-loop.yaml) | – | Every numbered equation is cited. Written for a tank for hot water only. |
| 9.16 | Shared solar collectors with a tank in each home (*CESCI*) | 1171–1196 | 13 of 89 | [shared-solar-loop](components/shared-solar-loop.yaml), [tank-draw-with-a-separate-backup](components/tank-draw-with-a-separate-backup.yaml) | 1974–1984, 1986–1998, 2011–2062 | Most of the assembly around the tanks: its data, the control of the loop and of the backup heaters, the needs of the groups and the totals. |
| 9.17 | Shared solar tank with a tank and backup in each home (*CESCAI*) | 1197–1213 | 7 of 53 | [central-solar-tank](components/central-solar-tank.yaml) | 2063–2072, 2074, 2081–2115 | The fixed data of the assembly (2063–2072), the air around the parts (2074), the shares of the groups, the totals and the recovered losses (2081–2115). |
| 9.18 | Control of a solar heating loop | 1214–1218 | 10 of 10 | [heating-from-a-solar-tank](components/heating-from-a-solar-tank.yaml) | – | Every numbered equation is cited. |
| 9.19 | Solar heating and hot water, separate backup | 1219–1228 | 1 of 14 | – | 2126–2134, 2136–2139 | The sheet puts components together that exist: solar-loop, the tank components and heating-from-a-solar-tank. Its other numbered equations are not cited, and we have not listed for each where it is applied. |
| 9.20 | Solar heating and hot water, connected backup | 1229–1240 | 1 of 16 | – | 2140–2150, 2152–2155 | The sheet puts components together that exist: solar-loop, the tank components and heating-from-a-solar-tank. Its other numbered equations are not cited, and we have not listed for each where it is applied. |
| 9.21 | Heat from waste water (*eaux grises*) | 1241–1268 | 54 of 69 | [grey-water-lift-pump](components/grey-water-lift-pump.yaml), [grey-water-recovery](components/grey-water-recovery.yaml) | 2156–2157, 2179, 2190, 2201–2211 | One exchanger for several groups (2201–2211). Sums of volumes and two special lines (2156, 2157, 2179, 2190). |
| 9.22 | Data of a heat pump water heater from its tests (*IdCET*) | 1269–1289 | 31 of 38 | [heat-pump-water-heater-data](components/heat-pump-water-heater-data.yaml), [water-heater-test-draws](components/water-heater-test-draws.yaml), [water-heater-test-hour](components/water-heater-test-hour.yaml), [water-heater-test-match](components/water-heater-test-match.yaml), [water-heater-test-setup](components/water-heater-test-setup.yaml) | 2235–2238, 2240, 2246–2247 | Seven numbers that are cited in no component. |
| 9.23 | Data of a solar water heater from its tests (*IdCESI*) | 1290–1293 | 11 of 11 | [solar-water-heater-data](components/solar-water-heater-data.yaml) | – | Every numbered equation is cited. |
| 9.24 | Buildings without hot water | 1294–1295 | none | – | – | A rule for some uses other than homes, which get a conventional water heater. No equation numbers. Nothing written. |
| | **10. Lifts, escalators and car parks** | | | | | |
| 10.1 | Lifts | 1295–1308 | 36 of 37 | [lifts](components/lifts.yaml) | 2280 | The number of people in a zone (2280). |
| 10.2 | Escalators | 1309–1317 | 13 of 15 | [escalators](components/escalators.yaml) | 2315, 2325 | The number of people in a zone (2315) and the power of a moving walkway (2325). |
| 10.3 | Ventilation of closed car parks | 1318–1326 | 20 of 21 | [car-park-fans](components/car-park-fans.yaml) | 2346 | The yearly total (2346). |
| 10.4 | Lights in car parks | 1327–1333 | 7 of 8 | [car-park-light](components/car-park-light.yaml) | 2354 | The yearly total (2354). |
| | **11. Recovered losses** | | | | | |
| 11.1 | Losses and electricity recovered as heat | 1333–1340 | 11 of 11 | [recovered-losses](components/recovered-losses.yaml) | – | Every numbered equation is cited. |
| | **12. Solar electricity** | | | | | |
| 12.3 | Solar panels | 1346–1351 | 8 of 8 | [solar-panels](components/solar-panels.yaml) | – | Every numbered equation is cited. Panels that also heat water or air are left out. |
| 12.4 | Inverters | 1352–1355 | 1 of 1 | [solar-inverter](components/solar-inverter.yaml) | – | Every numbered equation is cited. |
| | **13. Results** | | | | | |
| 13.1 | Results for the Bbio (*Th-B*) | 1355–1364 | 38 of 38 | [bbio-of-a-group](components/bbio-of-a-group.yaml), [bbio-of-a-zone-or-building](components/bbio-of-a-zone-or-building.yaml), [envelope-of-a-zone](components/envelope-of-a-zone.yaml), [losses-of-a-zone](components/losses-of-a-zone.yaml), [monthly-needs-of-a-group](components/monthly-needs-of-a-group.yaml), [ratio-psi](components/ratio-psi.yaml), [reference-area](components/reference-area.yaml), [winter-and-occupation-means](components/winter-and-occupation-means.yaml) | – | Every numbered equation is cited. The limit Bbio max is not included. One formula on p. 1362 is numbered 440, a number of sheet 6.3. |
| 13.2 | Results for energy use: Cep and Cep,nr (*Th-C*) | 1365–1378 | 9 of 81 | [cep-of-a-building](components/cep-of-a-building.yaml) | 2412–2413, 2416–2461, 2464–2476, 2479–2486, 2490–2492 | Reference areas (2412, 2413), the results per month, use, energy carrier and zone, local production with combined heat and power, and the yearly needs. |
| 13.3 | Lump sum for cooling | 1379–1385 | 2 of 4 | [cooling-lump-sum](components/cooling-lump-sum.yaml) | 2494–2495 | Eqs. 2494 and 2495, which add it to the other results. |
| 13.4 | Hourly energy balance | 1386–1395 | 38 of 45 | [demand-of-a-group-on-the-generators](components/demand-of-a-group-on-the-generators.yaml), [energy-use-of-a-zone-or-building](components/energy-use-of-a-zone-or-building.yaml), [own-electricity-of-a-building](components/own-electricity-of-a-building.yaml) | 2498, 2532–2534, 2539–2541 | Needs at the emitters (2498), own electricity used by a zone (2532–2534) and combined heat and power (2539–2541). |
| 13.5 | Summer comfort: degree hours (*DH*) | 1396–1403 | 8 of 10 | [summer-comfort-limit](components/summer-comfort-limit.yaml), [summer-degree-hours](components/summer-degree-hours.yaml) | 2542, 2545 | Uses other than homes (2545). Eq. 2542, which says in which modes the sheet runs. |
| 13.6 | Indicators per occupant | 1404–1410 | 2 of 2 | [cep-per-occupant](components/cep-per-occupant.yaml) | – | Every numbered equation is cited. |
| | **16. Named products and special systems (former “Titres V”)** | | | | | |
| 16.1 | Windows that preheat fresh air (Ridoret) | 1410–1416 | 0 of 13 | – | 2554–2566 | Nothing written yet. |
| 16.2 | Chimney heat exchanger on a wood stove (Poujoulat) | 1417–1428 | 0 of 3 | – | 2567–2569 | Nothing written yet. |
| 16.3 | Heat pumps for three uses (Aldes T.One, Hitachi Triple C) | 1429–1429 | 0 of 1 | – | 2570 | Nothing written. The sheet refers to 8.23 and sets one parameter. |
| 16.4 | Hybrid heat pumps, electric and gas | 1430–1436 | none | – | – | Nothing written. Rules for the data, with formulas that have no numbers. |
| 16.5 | CO₂ heat pumps for hot water | 1437–1447 | 0 of 12 | – | 2571–2582 | Nothing written yet. |
| 16.6 | Heat pumps on extracted air for heating and hot water (NIBE) | 1448–1472 | 0 of 21 | – | 2583–2603 | Nothing written yet. |
| 16.7 | Heat source of the NIBE heat pumps | 1473–1480 | 0 of 10 | – | 2604–2613 | Nothing written yet. |
| 16.8 | Shared pipes with a heat module in each home, for heating and hot water (*MTA mixte*) | 1481–1525 | 0 of 210 | – | 2614–2823 | Nothing written yet. |
| 16.9 | Shared pipes with a heat module in each home, hot water only (*MTA ECS*) | 1526–1541 | 60 of 68 | [hot-water-substation-of-a-dwelling](components/hot-water-substation-of-a-dwelling.yaml), [pipes-to-the-hot-water-substations](components/pipes-to-the-hot-water-substations.yaml) | 2824–2826, 2836, 2838–2840, 2886 | Parts of the module and the pipes. Modules that also heat rooms are not covered. |
| 16.10 | Heat pumps on water or glycol, with unglazed solar collectors (Heliopac) | 1542–1576 | 0 of 34 | – | 2892–2925 | Nothing written yet. |
| 16.11 | Heat pump for several uses, Acquarevia+ | 1577–1589 | 0 of 11 | – | 2926–2936 | Nothing written yet. |
| 16.12 | Water heater on the return of a floor heating (AUER Edel Eau) | 1590–1605 | 0 of 41 | – | 2937–2977 | Nothing written yet. |
| 16.13 | Heat pumps on waste water | 1606–1662 | 1 of 156 | – | 2978–2988, 2990–3133 | Nothing written. Eq. 2989 is cited by hot-water-needs, for a constant of one option. |
| 16.14 | Radiator with computers (Q.rad) | 1663–1670 | 0 of 13 | – | 3134–3146 | Nothing written yet. |
| 16.15 | Boiler with computers (QB1) | 1671–1678 | 0 of 11 | – | 3147–3157 | Nothing written yet. |
| 16.16 | Heat pump as a backup of a tank | 1679–1692 | 0 of 11 | – | 3158–3168 | Nothing written yet. |
| 16.17 | Shared heating with a hot water tank in each home (AUER LOGIX) | 1693–1701 | 0 of 14 | – | 3169–3182 | Nothing written yet. |
| 16.18 | Balanced ventilation with a heat pump | 1701–1735 | 0 of 98 | – | 3183–3280 | Nothing written yet. |
| 16.19 | Balanced ventilation with heat pumps for air and hot water (PKOM4 Classic) | 1736–1757 | 0 of 9 | – | 3281–3289 | Nothing written yet. |
| 16.20 | Fresh air heated under solar panels (Systovi) | 1758–1783 | 0 of 24 | – | 3290–3313 | Nothing written yet. |
| 16.21 | Heat pumps with a tank of heating water (YACK Bionic) | 1784–1817 | 0 of 14 | – | 3314–3327 | Nothing written yet. |
| 16.22 | Water heater on solar panels (TWIDO) | 1818–1824 | 0 of 10 | – | 3328–3337 | Nothing written yet. |
| 16.23 | Heat from cold rooms (Boostherm) | 1825–1835 | 0 of 43 | – | 3338–3380 | Nothing written yet. |
| 16.24 | Heat from refrigeration (Ridel Energy) | 1836–1854 | 0 of 7 | – | 3381–3387 | Nothing written yet. |

These parts have no calculation of their own:

- 1.1 to 1.3 (pp. 15–17): introduction, rounding and floor areas.
- 2.1 (pp. 17–27): describes the conventional use of buildings.
- 4.2 to 4.4 (pp. 64–70): how to tell a house from collective housing, the use of a building and an extension.
- 5.1, 5.2, 5.7, 5.8 and 5.15 (pp. 98–107, 161–178 and 281–283): how sheets are joined.
- 8.6 and 8.14 (pp. 562–568 and 626–631): how sheets are joined.
- 9.1 to 9.4 (pp. 1019–1041): how the sheets of four kinds of hot water production are joined.
- 12.1 and 12.2 (pp. 1340–1345): how panels and inverters are joined. solar-panels reads them too.
- 14 and 15 (pp. 1407–1409): the glossary, and where to find the timetables.

Three components come from other texts: [unheated-space-factor](components/unheated-space-factor.yaml) and [unheated-space-factor-default](components/unheated-space-factor-default.yaml) from the Règles Th-Bat, and [greenhouse-gas-of-energy](components/greenhouse-gas-of-energy.yaml) from Annexe II.

## How many equations

Counted on 23 December 2026.

- The equation numbers of the Annexe run from 1 to 3,387. 834 of them are in part 16.
- 1,600 are cited by at least one of the 176 components, about 47 %.

A script takes the numbers at the right margin of the PDF’s text, sheet by sheet, and compares them with the single numbers, lists and ranges under `eq` in each component.

Read the counts with care:

- A cited equation is not a verified one. See [STATUS.md](STATUS.md).
- An equation can be cited for one case only, for example heating and not cooling.
- An equation that is not cited can be a definition, a check or a repeat, or be used by a component that names it only in words.
- A number printed on two sheets counts once in the total. Sheets 6.2 and 6.3 both use 386 to 439, partly for different formulas.
- Formulas without a number are not counted. The script finds no place for these numbers and puts each beside the one before it: 142, 590, 1026, 1027, 1614, 1626, 2003, 3099.

## What a project needs that is not there yet

The order is our estimate of how often houses and flats have it. It does not come from statistics.

1. **A year with several groups or with cooling.** [YEAR.md](YEAR.md) joins the components for the Bbio, the Cep and the degree-hours of one zone with one group, without cooling equipment.
2. **A tank for heating with a second heater** (9.14).
3. **Hot water made through technical water** (9.11 and 9.12).
4. **The assembly of shared solar hot water** (9.16 and 9.17). The solar loop and the tanks are specified.
5. **Heaters that take turns** (8.17), and the results of one heater over the year (8.29).
6. **Results broken down** by month, use and energy (13.2).
7. **Heat modules in each home** that also heat the rooms (16.8).
8. **Stronger ventilation in summer with a balanced unit** (6.3 and 6.12). The two components are not joined yet.
9. **Heat pumps from extracted air to fresh air** (8.23), and machines that cool on water or soil.
10. **Other systems:** the water loop in the ground for fresh air (6.9), combined heat and power (8.21), gas heat pumps (8.24 and 8.25), cooling with the ground (8.30 and 8.31) and most of part 16.
