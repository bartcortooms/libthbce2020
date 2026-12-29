# Problems in the official text

Places where Annexe III, as printed, contradicts itself, leaves something out, or can be read in more than one way. What the specification does there is our choice, not an official answer, unless the status says otherwise.

**This list is long, and there will be problems that we have not found.** The entries are in the folder [issues](issues), divided by [chapter](#chapters). To find something, search that folder for the name of a component, a page such as `p. 1105`, or an equation such as `Eq. 1773`. For the choices that matter most, read the [doubts](DOUBTS.md) instead.

This page and the folder are written by `tools/issues.py` from the `readings` of the components that have a row in [STATUS.md](STATUS.md). Change the component, not these files. The reasons and the formulas of every option are in the component.

**How far to trust this list.** On 24 December 2026 every claim here that the text is silent or wrong went to an AI agent that did not know our choice and searched the whole document for an answer. We had called 1214 places gaps and 261 errors. For 295 gaps (24 %) the text does answer the question, nearly always as we chose, and they now stand under unclear wording. 94 more are contradictions. Of the errors, 13 were no more than unclear wording and 14 were contradictions. Each claim had one such reader, so some mistakes will be left.

| Kind | Meaning | Found |
| --- | --- | --- |
| Errors | Followed as printed, the formulas give a result that cannot be right, such as heat that disappears | 239 |
| <a id="contradictions"></a>Contradictions | Two places in the text disagree | 1042 |
| <a id="gaps"></a>Gaps | The text does not say what to do, or leaves something undefined | 864 |
| <a id="unclear-wording"></a>Unclear wording | A name or a sign can be misread, and the rest of the text settles it | 959 |

## Errors

We suspect 239 errors. [Errors in the text](../docs/errors-in-the-text.md) is a short page with those that matter most. For the others, follow the numbers in the column “Errors” below. In the file of each chapter the errors come first.

## Chapters

The numbers are those of the sheets (*fiches*) of Annexe III. A component that uses several sheets stands under the first that it names, so a problem can also stand in another chapter.

| Sheets | About | Errors | Other questions |
| --- | --- | --- | --- |
| | **3. Weather and surroundings** | | |
| 3.1 | [Outdoor climate](issues/3.1-outdoor-climate.md) | [1](issues/3.1-outdoor-climate.md#errors) | 24 |
| 3.2 | [Near surroundings: sun, sky and shading](issues/3.2-near-surroundings.md) | [1](issues/3.2-near-surroundings.md#errors) | 30 |
| | **4. Timetables and indoor conditions** | | |
| 4.1 to 4.4 | [Timetables, people and the kind of building](issues/4.1-timetables.md) | – | 41 |
| 4.5 to 4.7 | [Comfort indicators, dates of the seasons and plug loads](issues/4.5-comfort-and-seasons.md) | [6](issues/4.5-comfort-and-seasons.md#errors) | 41 |
| | **5. The building** | | |
| 5.3 and 5.4 | [Buffer spaces](issues/5.3-buffer-spaces.md) | [2](issues/5.3-buffer-spaces.md#errors) | 20 |
| 5.5 and 5.6 | [Air flows for energy use](issues/5.6-air-flows.md) | [4](issues/5.6-air-flows.md#errors) | 48 |
| 5.9 to 5.9.3.3 | [Control of shutters](issues/5.9-shutters.md) | – | 37 |
| 5.9.3.4 to 5.9.3.6 | [Venetian blinds and glare](issues/5.9-blinds-and-glare.md) | – | 23 |
| 5.10 and 5.11 | [Windows: heat, sun, light and noise](issues/5.10-windows.md) | – | 46 |
| 5.12 to 5.14 | [Closed shutters, opening windows, and all windows of a group](issues/5.12-opening-windows.md) | [3](issues/5.12-opening-windows.md#errors) | 30 |
| 5.16 to 5.20 | [Walls and thermal bridges](issues/5.16-walls-and-thermal-bridges.md) | [1](issues/5.16-walls-and-thermal-bridges.md#errors) | 23 |
| 5.21 | [Thermal behaviour of a group](issues/5.21-thermal-behaviour.md) | [8](issues/5.21-thermal-behaviour.md#errors) | 44 |
| | **6. Ventilation** | | |
| 6.1 and 6.2 | [Ventilation in the Bbio, and flows in buildings that are not homes](issues/6.1-ventilation-in-the-bbio-and-outside-homes.md) | [2](issues/6.1-ventilation-in-the-bbio-and-outside-homes.md#errors) | 40 |
| 6.2 | [Flows of the ventilation of homes](issues/6.2-ventilation-of-homes.md) | – | 28 |
| 6.3 to 6.3.3.2 | [Air handling units and balanced ventilation: homes, flows and seasons](issues/6.3-balanced-ventilation.md) | [5](issues/6.3-balanced-ventilation.md#errors) | 39 |
| 6.3.3.3 to 6.3.3.4.3.2 | [Air handling units: ducts, heat exchanger, flows and hours](issues/6.3-exchanger-and-flows.md) | [4](issues/6.3-exchanger-and-flows.md#errors) | 39 |
| 6.3.3.4.3.3 to 6.3.3.4.12 | [Air handling units: fresh air, fans, coils and evaporative cooling](issues/6.3-air-treatment.md) | [6](issues/6.3-air-treatment.md#errors) | 34 |
| 6.3.3.5 | [Air handling units that heat and cool the rooms](issues/6.3-active-air-handling-units.md) | – | 25 |
| 6.4 and 6.5 | [Fans for extraction or supply only](issues/6.4-fans.md) | [4](issues/6.4-fans.md#errors) | 39 |
| 6.6 and 6.7 | [Natural and hybrid ventilation, and opening windows](issues/6.6-natural-ventilation.md) | [1](issues/6.6-natural-ventilation.md#errors) | 40 |
| 6.8 to 6.12 | [Ducts and water loops in the ground, and stronger ventilation against heat](issues/6.8-ground-ducts-and-extra-ventilation.md) | [3](issues/6.8-ground-ducts-and-extra-ventilation.md#errors) | 54 |
| | **7. Lighting** | | |
| 7.1 and 7.2 | [Electric lighting](issues/7-lighting.md) | [8](issues/7-lighting.md#errors) | 30 |
| | **8. Heating and cooling** | | |
| 8.1.1 to 8.1.3.7 | [Emission of heat and cold](issues/8.1-emission.md) | [1](issues/8.1-emission.md#errors) | 52 |
| 8.1.3.8 to 8.2 | [Fans and cooling coils of the emitters, and several kinds of emitter](issues/8.2-fans-coils-and-mixed-emitters.md) | [1](issues/8.2-fans-coils-and-mixed-emitters.md#errors) | 52 |
| 8.3 to 8.5 | [Water balance of the air, running seasons, and restart after a pause](issues/8.3-water-seasons-and-restart.md) | [2](issues/8.3-water-seasons-and-restart.md#errors) | 50 |
| 8.7 and 8.8 | [Pipes of a group](issues/8.7-pipes-of-a-group.md) | – | 51 |
| 8.9 and 8.10 | [Pipes between groups](issues/8.9-pipes-between-groups.md) | – | 45 |
| 8.11 to 8.13 | [Pipes to air handling units, and pipes inside or outside](issues/8.11-pipes-to-air-handling-units.md) | – | 25 |
| 8.15 and 8.16 | [Water loops and heat moved between rooms](issues/8.15-water-loops-and-transfer.md) | [4](issues/8.15-water-loops-and-transfer.md#errors) | 26 |
| 8.17.1 to 8.17.3.5.5 | [Control of the generation: the demand](issues/8.17-control-demand.md) | [6](issues/8.17-control-demand.md#errors) | 43 |
| 8.17.3.5.6 to 8.17.3.7.1 | [Control of the generation: several heaters and their temperature](issues/8.17-control-several-heaters.md) | [6](issues/8.17-control-several-heaters.md#errors) | 35 |
| 8.17.3.7.2 to 8.17.3.9 | [Control of the generation: heaters in turn, electricity and totals](issues/8.17-control-turns-and-totals.md) | [4](issues/8.17-control-turns-and-totals.md#errors) | 31 |
| 8.18 | [Direct electric heating](issues/8.18-direct-electric-heating.md) | – | 12 |
| 8.19 | [Boilers for gas, oil and wood](issues/8.19-boilers.md) | [4](issues/8.19-boilers.md#errors) | 37 |
| 8.20 | [Gas stoves, radiant panels and gas water heaters](issues/8.20-gas-heaters.md) | [2](issues/8.20-gas-heaters.md#errors) | 38 |
| 8.20 | [Warm air heaters](issues/8.20-warm-air-heaters.md) | – | 39 |
| 8.21 and 8.22 | [Combined heat and power, and wood stoves](issues/8.21-cogeneration-and-stoves.md) | [6](issues/8.21-cogeneration-and-stoves.md#errors) | 39 |
| 8.23.1 to 8.23.3.5 | [Electric heat pumps: tables of the performance](issues/8.23-heat-pumps-at-full-load.md) | [3](issues/8.23-heat-pumps-at-full-load.md#errors) | 34 |
| 8.23.3.6 and 8.23.3.7 | [Electric heat pumps: part load and one hour](issues/8.23-heat-pumps-in-an-hour.md) | [5](issues/8.23-heat-pumps-in-an-hour.md#errors) | 37 |
| 8.24 | [Gas absorption heat pumps](issues/8.24-gas-absorption-heat-pumps.md) | [6](issues/8.24-gas-absorption-heat-pumps.md#errors) | 36 |
| 8.25 | [Heat pumps with a gas engine](issues/8.25-gas-engine-heat-pumps.md) | [2](issues/8.25-gas-engine-heat-pumps.md#errors) | 42 |
| 8.26 and 8.27 | [Heat sources of heat pumps, and the ground](issues/8.26-heat-sources.md) | [6](issues/8.26-heat-sources.md#errors) | 46 |
| 8.28 and 8.29 | [Heat and cold networks, and totals of a generation](issues/8.28-networks-and-totals.md) | [3](issues/8.28-networks-and-totals.md#errors) | 28 |
| 8.30 and 8.31 | [Cooling with the ground](issues/8.30-cooling-with-the-ground.md) | [7](issues/8.30-cooling-with-the-ground.md#errors) | 27 |
| 8.32 and 8.33 | [Ceiling fans, and homes delivered without heating](issues/8.32-ceiling-fans-and-default-heating.md) | [1](issues/8.32-ceiling-fans-and-default-heating.md#errors) | 36 |
| | **9. Hot water** | | |
| 9.5 to 9.8 | [Hot water: taps, needs and pipes](issues/9.5-needs-and-pipes.md) | [2](issues/9.5-needs-and-pipes.md#errors) | 46 |
| 9.9 | [Storage tank](issues/9.9-storage-tank.md) | [5](issues/9.9-storage-tank.md#errors) | 41 |
| 9.10 | [Control of a tank](issues/9.10-control-of-a-tank.md) | [2](issues/9.10-control-of-a-tank.md#errors) | 43 |
| 9.11 and 9.12 | [Heat exchangers of a tank, and hot water made through technical water](issues/9.11-exchangers-of-a-tank.md) | [7](issues/9.11-exchangers-of-a-tank.md#errors) | 53 |
| 9.13 and 9.14 | [Heaters of a tank and assembly of tanks](issues/9.13-tanks-and-heaters.md) | [1](issues/9.13-tanks-and-heaters.md#errors) | 31 |
| 9.15 to 9.20 | [Solar hot water and solar heating](issues/9.15-solar-heat.md) | [3](issues/9.15-solar-heat.md#errors) | 45 |
| 9.21 | [Heat from waste water](issues/9.21-waste-water.md) | [6](issues/9.21-waste-water.md#errors) | 27 |
| 9.22 to 9.24 | [Data of water heaters from their tests, and buildings without hot water](issues/9.22-water-heater-tests.md) | [1](issues/9.22-water-heater-tests.md#errors) | 62 |
| | **10. Lifts, escalators and car parks** | | |
| 10.1 to 10.4 | [Lifts, escalators and car parks](issues/10-lifts-escalators-and-car-parks.md) | [7](issues/10-lifts-escalators-and-car-parks.md#errors) | 51 |
| | **11. Recovered losses** | | |
| 11.1 | [Losses and electricity recovered as heat](issues/11-recovered-losses.md) | [1](issues/11-recovered-losses.md#errors) | 13 |
| | **12. Solar electricity** | | |
| 12.1 to 12.4 | [Solar panels and inverters](issues/12-solar-electricity.md) | [1](issues/12-solar-electricity.md#errors) | 17 |
| | **13. Results** | | |
| 13.1 | [Results for the Bbio](issues/13.1-bbio.md) | [5](issues/13.1-bbio.md#errors) | 22 |
| 13.2 and 13.3 | [Results for the Cep, and the lump sum for cooling](issues/13.2-cep.md) | [11](issues/13.2-cep.md#errors) | 29 |
| 13.4 to 13.6 | [Hourly energy balance, summer comfort, and indicators per occupant](issues/13.4-balance-comfort-and-occupants.md) | [2](issues/13.4-balance-comfort-and-occupants.md#errors) | 30 |
| | **16. Named products and special systems** | | |
| 16.1 | [Windows that preheat fresh air](issues/16.1-windows-that-preheat-air.md) | – | 28 |
| 16.2 | [Chimney heat exchanger on a wood stove](issues/16.2-chimney-heat-exchanger.md) | [1](issues/16.2-chimney-heat-exchanger.md#errors) | 38 |
| 16.4 and 16.5 | [Hybrid heat pumps and CO₂ heat pumps](issues/16.4-hybrid-and-co2-heat-pumps.md) | – | 26 |
| 16.6 and 16.7 | [Heat pumps on extracted air](issues/16.6-heat-pumps-on-extracted-air.md) | [1](issues/16.6-heat-pumps-on-extracted-air.md#errors) | 32 |
| 16.8 and 16.9 | [Shared pipes with a heat module in each home](issues/16.8-heat-modules-in-homes.md) | [12](issues/16.8-heat-modules-in-homes.md#errors) | 41 |
| 16.10 and 16.11 | [Heat pumps with solar collectors, and heat pumps for several uses](issues/16.10-solar-heat-pumps.md) | [4](issues/16.10-solar-heat-pumps.md#errors) | 55 |
| 16.12 | [Water heater on the return of a floor heating](issues/16.12-water-heater-on-floor-heating.md) | [4](issues/16.12-water-heater-on-floor-heating.md#errors) | 35 |
| 16.13.1 to 16.13.5 | [Heat pumps on waste water: the waste water](issues/16.13-waste-water.md) | [2](issues/16.13-waste-water.md#errors) | 29 |
| 16.13.6 to 16.13.9 | [Heat pumps on waste water: the heat pump and its tank](issues/16.13-waste-water-heat-pump.md) | [2](issues/16.13-waste-water-heat-pump.md#errors) | 43 |
| 16.14 to 16.16 | [Heating with computers, and a heat pump as a backup of a tank](issues/16.14-computers-and-backup-heat-pump.md) | [1](issues/16.14-computers-and-backup-heat-pump.md#errors) | 55 |
| 16.17 | [Shared heating with a hot water tank in each home](issues/16.17-shared-heating-with-tanks.md) | – | 31 |
| 16.18.1 to 16.18.5 | [Balanced ventilation with a heat pump](issues/16.18-ventilation-with-a-heat-pump.md) | [4](issues/16.18-ventilation-with-a-heat-pump.md#errors) | 38 |
| 16.18.6 and 16.19 | [Balanced ventilation with a heat pump: the machine, and units that also make hot water](issues/16.19-machines-of-ventilation-units.md) | [9](issues/16.19-machines-of-ventilation-units.md#errors) | 38 |
| 16.20 | [Fresh air heated under solar panels](issues/16.20-air-under-solar-panels.md) | [3](issues/16.20-air-under-solar-panels.md#errors) | 47 |
| 16.21 and 16.22 | [Heat pumps with a tank of heating water, and a water heater on solar panels](issues/16.21-cold-store-and-solar-water-heater.md) | [5](issues/16.21-cold-store-and-solar-water-heater.md#errors) | 41 |
| 16.23 and 16.24 | [Heat from cold rooms and refrigeration](issues/16.23-cold-rooms-and-refrigeration.md) | [6](issues/16.23-cold-rooms-and-refrigeration.md#errors) | 41 |
| | **Other official documents** | | |
| Annexe II | [Greenhouse gas of the energy](issues/annexe-ii-greenhouse-gas.md) | – | 7 |
| Th-Bat rules | [Unheated spaces and verandas](issues/th-bat-unheated-spaces-and-verandas.md) | [1](issues/th-bat-unheated-spaces-and-verandas.md#errors) | 55 |
| Th-Bat rules | [Slats and projecting shades, sunlight and daylight](issues/th-bat-shading-of-windows.md) | [2](issues/th-bat-shading-of-windows.md#errors) | 39 |
