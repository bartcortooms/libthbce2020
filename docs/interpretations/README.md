# Interpretations

An AMB number marks a place where the text leaves a choice, or where the library departs from it. This page says where each one is explained. [How to read the annotations](../decisions.md#how-to-read-the-annotations) says more about the numbers.

This page is written by `npm run interpretations`. Change the entry, not this page.

## By subject

- [Air-to-air heat pumps and cooling](air-to-air.md)
- [Boilers and stoves of a home](boilers.md)
- [Ceiling fans](fans.md)
- [Flats, rows of houses, shared areas and lifts](flats.md)
- [Heat balance, people and heat storage](heat-balance.md)
- [Heat pump and solar water heaters](water-heaters.md)
- [Heat pumps on water and on the ground](heat-pumps.md)
- [Heating and cooling seasons](seasons.md)
- [Hot water tanks and pipes](hot-water.md)
- [Mechanical ventilation](ventilation.md)
- [Offices](offices.md)
- [Opening the windows, and air through the envelope](openings.md)
- [Radiators, electric heaters and heating pipes](emitters.md)
- [Results and ceilings](results.md)
- [Shared boilers and heat networks](shared-boilers.md)
- [Shared heat pumps](shared-heat-pumps.md)
- [Shutters and blinds](shutters.md)
- [Solar panels](solar-panels.md)
- [Sports halls](sports-halls.md)
- [Teaching](teaching.md)
- [Uses that came in 2026](other-uses.md)
- [Walls, ground and unheated spaces](walls.md)
- [Windows, daylight and what shades them](windows.md)
- [Zones and groups that share their air](zones.md)

## By number

| Number | Subject | Page |
| --- | --- | --- |
| AMB-004 | The surface node is a mathematical aid | [Heat balance, people and heat storage](heat-balance.md#temperatures-radiation-and-heating-power) |
| AMB-005 | Residential Bbio requires an attributed hygiene flow for each supported group and system | [Heat balance, people and heat storage](heat-balance.md#people-building-uses-and-mechanical-ventilation) |
| AMB-006 | Residential occupancy comes from equivalent adults using dwelling count and average … | [Heat balance, people and heat storage](heat-balance.md#people-building-uses-and-mechanical-ventilation) |
| AMB-008 | Cooling in homes uses 26 °C in the normal state and 30 °C in both reduced states | [Heat balance, people and heat storage](heat-balance.md#initial-conditions-and-seasonal-controls) |
| AMB-010 | The heating and cooling response uses the prescribed 10 W/m² trials | [Heat balance, people and heat storage](heat-balance.md#temperatures-radiation-and-heating-power) |
| AMB-011 | For residential lighting, transmitted luminous fluxes determine indoor daylight, then the … | [Windows, daylight and what shades them](windows.md#light-and-sun-through-a-window) |
| AMB-013 | The annual balance uses assembled U-values directly | [Heat balance, people and heat storage](heat-balance.md#temperatures-radiation-and-heating-power) |
| AMB-015 | A response below 0.001 K can still define a valid power demand | [Heat balance, people and heat storage](heat-balance.md#temperatures-radiation-and-heating-power) |
| AMB-018 | For one to seven main rooms, start with the higher of the reduced kitchen plus wet-room … | [Heat balance, people and heat storage](heat-balance.md#people-building-uses-and-mechanical-ventilation) |
| AMB-019 | The ventilation schedule in chapter 15 sets supply and extract of offices to 4 × S when … | [Heat balance, people and heat storage](heat-balance.md#people-building-uses-and-mechanical-ventilation) |
| AMB-021 | The slab calculation uses the interior area A and exposed perimeter P to form B′ = 2A/P, … | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-022 | For the unheated attic table method, supply the ventilation coefficient Uv,ue explicitly … | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-023 | Each openable exterior bay's opening coefficient is zero when unoccupied and 0.3 during … | [Opening the windows, and air through the envelope](openings.md#how-far-a-window-can-open) |
| AMB-025 | Declare the maximum opening fraction over the whole bay, including fixed portions, with … | [Opening the windows, and air through the envelope](openings.md#how-far-a-window-can-open) |
| AMB-026 | The residential manual Venetian blind calculation uses Figure 41 and the 15,000 lux … | [Shutters and blinds](shutters.md#worked-by-hand) |
| AMB-027 | The direct luminous efficacy polynomial in §3.1.3.5 takes solar elevation in degrees in … | [Windows, daylight and what shades them](windows.md#light-and-sun-through-a-window) |
| AMB-029 | The library leaves minority-use assimilation under article 2 of the arrêté outside its … | [Heat balance, people and heat storage](heat-balance.md#people-building-uses-and-mechanical-ventilation) |
| AMB-031 | For wind-driven cross-ventilation, only openings inclined at least 60° from horizontal … | [Opening the windows, and air through the envelope](openings.md#how-far-a-window-can-open) |
| AMB-034 | The year starts with the rooms at 19 °C in the air and 18 °C in the mass | [Heat balance, people and heat storage](heat-balance.md#initial-conditions-and-seasonal-controls) |
| AMB-035 | The scope of the interpolation note in Annexe IV §1.5.2 remains unresolved | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-036 | A hot hour counts its whole excess above the limit towards the start of the cooling … | [Heat balance, people and heat storage](heat-balance.md#initial-conditions-and-seasonal-controls) |
| AMB-037 | At the 09:00 legal-time decision, each four-week discomfort sum or mean need uses the … | [Heat balance, people and heat storage](heat-balance.md#initial-conditions-and-seasonal-controls) |
| AMB-039 | Equation 834 passes each group's final humidity ratio to the next hour but leaves the … | [Heat balance, people and heat storage](heat-balance.md#initial-conditions-and-seasonal-controls) |
| AMB-040 | Internal radiation reaches the mass, lightweight partitions and glazing in proportion to … | [Heat balance, people and heat storage](heat-balance.md#temperatures-radiation-and-heating-power) |
| AMB-042 | Occupied nights | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-043 | Overhang clearance | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
| AMB-044 | Heating demand after a restart | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-045 | Base and boost flows | [Mechanical ventilation](ventilation.md#heat-storage-and-mechanical-ventilation) |
| AMB-046 | Ventilation in Th-D | [Mechanical ventilation](ventilation.md#heat-storage-and-mechanical-ventilation) |
| AMB-047 | Slow thermal response | [Heat balance, people and heat storage](heat-balance.md#heat-storage) |
| AMB-048 | Adaptive opening threshold | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-049 | Permitted hours | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-050 | Several fans of one type | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-051 | Night operation | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-052 | The limit for the start of the cooling season | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-053 | Duct leaks inside the heated volume | [Mechanical ventilation](ventilation.md#heat-storage-and-mechanical-ventilation) |
| AMB-054 | First spring restart test | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-055 | Absence | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-056 | Air conditioning and fans together | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-057 | Cooling allowance at exactly 400 or 800 m | [Results and ceilings](results.md#results) |
| AMB-058 | Shared heat pump and hot water | [Heat pumps on water and on the ground](heat-pumps.md#heating-and-hot-water-with-one-heat-pump) |
| AMB-059 | Heat pump cutoffs | [Heat pumps on water and on the ground](heat-pumps.md#heating-and-hot-water-with-one-heat-pump) |
| AMB-060 | Shared heat pump and tank coil | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-061 | Heating season in Th-D | [Heat pumps on water and on the ground](heat-pumps.md#heating-and-hot-water-with-one-heat-pump) |
| AMB-062 | When the tank reheats | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-063 | Separate heat pump water heater | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-064 | Split cooling and moisture | [Air-to-air heat pumps and cooling](air-to-air.md#cooling) |
| AMB-065 | Integrated resistance backup | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-066 | Declaring an electric element | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-067 | Comparing a result with its limit | [Results and ceilings](results.md#ceilings) |
| AMB-068 | Hot-water pipes in heated space | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-069 | Boiler auxiliary electricity | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-070 | Boiler gas use | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-071 | Pellet stove losses | [Boilers and stoves of a home](boilers.md#wood-and-pellet-stoves) |
| AMB-072 | Solar buffer openings | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-073 | Air temperature next to a solar buffer | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-074 | Instantaneous gas water heater | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-075 | Manual log stove losses | [Boilers and stoves of a home](boilers.md#wood-and-pellet-stoves) |
| AMB-076 | Hot water takes priority | [Heat pumps on water and on the ground](heat-pumps.md#heating-and-hot-water-with-one-heat-pump) |
| AMB-077 | Manual windows during cooling | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-078 | Air passing through a fictitious hall | [Zones and groups that share their air](zones.md#pressure-and-height-of-a-zone) |
| AMB-079 | Monthly and annual Bbio | [Results and ceilings](results.md#results) |
| AMB-080 | Window orientation shares | [Results and ceilings](results.md#results) |
| AMB-081 | Restart after a setback | [Heat pumps on water and on the ground](heat-pumps.md#heating-and-hot-water-with-one-heat-pump) |
| AMB-082 | Heating in the remaining time | [Heat pumps on water and on the ground](heat-pumps.md#heating-and-hot-water-with-one-heat-pump) |
| AMB-083 | An automatically managed shutter or roller blind keeps the branch of its temperature … | [Shutters and blinds](shutters.md#automatic-shutters-and-roller-blinds) |
| AMB-084 | A party wall has heated rooms on both faces | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-085 | A long obstacle in front of a side could be the distant vertical plane of Annexe III Eq. … | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
| AMB-086 | In the first hour of the year no earlier temperature exists for an automatic shutter or … | [Shutters and blinds](shutters.md#automatic-shutters-and-roller-blinds) |
| AMB-087 | In Th-D an automatic control keeps its own matrix, Figure 44, also after a hot day of the … | [Shutters and blinds](shutters.md#automatic-shutters-and-roller-blinds) |
| AMB-088 | Cooling season of a group without cooling | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-089 | Radiators with an electric emitter elsewhere in the house | [Radiators, electric heaters and heating pipes](emitters.md#radiators-beside-electric-heaters) |
| AMB-090 | Status of the auxiliary power in a study file | [Heat pumps on water and on the ground](heat-pumps.md#values-of-a-heat-pump-in-a-study-file) |
| AMB-091 | Car parks in a study file | [Flats, rows of houses, shared areas and lifts](flats.md#halls-stairs-and-car-parks) |
| AMB-092 | What the car park adds to a house | [Flats, rows of houses, shared areas and lifts](flats.md#halls-stairs-and-car-parks) |
| AMB-093 | An upper floor smaller than the ground floor can have a lower attic against its walls | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-094 | The wall between the house and an unheated garage is a loss surface | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-095 | The factors Sw and Tl of a window take in its reveal, through the coefficients Fbati | [Windows, daylight and what shades them](windows.md#light-and-sun-through-a-window) |
| AMB-096 | Rooms beyond the 100 m² of a pellet stove | [Boilers and stoves of a home](boilers.md#wood-and-pellet-stoves) |
| AMB-097 | A window in a slope over heated rooms | [Windows, daylight and what shades them](windows.md#light-and-sun-through-a-window) |
| AMB-098 | One hour for heating and hot water | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-099 | Classes of the slow heat storage | [Heat balance, people and heat storage](heat-balance.md#heat-storage) |
| AMB-100 | Condensing boiler with cool water | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-101 | Heated rooms over an unheated garage | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-102 | Soil against the walls of a heated ground floor | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-103 | The overhang and the fins of a window of a shape | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
| AMB-104 | An unheated sunspace of a shape is a solarised buffer space | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-105 | What shades a sunspace and what lies behind it | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-106 | Fans in several rooms | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-110 | Shares | [Air-to-air heat pumps and cooling](air-to-air.md#one-unit-with-electric-heaters-in-the-other-rooms) |
| AMB-111 | Rooms of part B | [Air-to-air heat pumps and cooling](air-to-air.md#one-unit-with-electric-heaters-in-the-other-rooms) |
| AMB-112 | A unit that is too small | [Air-to-air heat pumps and cooling](air-to-air.md#one-unit-with-electric-heaters-in-the-other-rooms) |
| AMB-113 | Bathrooms, and rooms without a heater | [Air-to-air heat pumps and cooling](air-to-air.md#one-unit-with-electric-heaters-in-the-other-rooms) |
| AMB-114 | Several units, and units that cool | [Air-to-air heat pumps and cooling](air-to-air.md#one-unit-with-electric-heaters-in-the-other-rooms) |
| AMB-115 | Emission and shortfalls | [Air-to-air heat pumps and cooling](air-to-air.md#one-unit-with-electric-heaters-in-the-other-rooms) |
| AMB-116 | A separate tank outside the heated rooms | [Hot water tanks and pipes](hot-water.md#a-tank-or-pipes-outside-the-heated-rooms) |
| AMB-117 | Hot-water pipes outside the heated rooms | [Hot water tanks and pipes](hot-water.md#a-tank-or-pipes-outside-the-heated-rooms) |
| AMB-118 | Cold air of a water heater in a garage | [Hot water tanks and pipes](hot-water.md#a-tank-or-pipes-outside-the-heated-rooms) |
| AMB-119 | Air ducts of a water heater in a garage | [Hot water tanks and pipes](hot-water.md#a-tank-or-pipes-outside-the-heated-rooms) |
| AMB-120 | From the test to the loop | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-121 | Conventional values of a kit | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-122 | An hour of the pump | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-123 | The highest temperature of the tank | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-124 | Unequal layers | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-125 | Where the element and its sensor sit | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-126 | When the element runs | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-127 | Losses once | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-128 | Air around the tank | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-129 | Sunlight on the collectors | [Heat pump and solar water heaters](water-heaters.md#solar-water-heater) |
| AMB-130 | Assessed values of a humidity-controlled system | [Mechanical ventilation](ventilation.md#heat-storage-and-mechanical-ventilation) |
| AMB-131 | Air inlets of a humidity-controlled system | [Mechanical ventilation](ventilation.md#heat-storage-and-mechanical-ventilation) |
| AMB-132 | Extra wet rooms in the BAHIA table | [Mechanical ventilation](ventilation.md#heat-storage-and-mechanical-ventilation) |
| AMB-133 | Probes, collectors and refrigerant | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-the-ground) |
| AMB-134 | The first hour after a rest | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-the-ground) |
| AMB-135 | The pump of the ground | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-the-ground) |
| AMB-136 | Refrigerant in the soil | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-the-ground) |
| AMB-137 | A house whose buffer tank is not declared | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-the-ground) |
| AMB-138 | The floor that is cooled with the ground | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-the-ground) |
| AMB-139 | One source for heat and cold | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-the-ground) |
| AMB-140 | Still a house without air conditioning | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-the-ground) |
| AMB-141 | Flows of blown-in air | [Mechanical ventilation](ventilation.md#air-that-is-only-blown-in) |
| AMB-142 | Outlets for blown-in air | [Mechanical ventilation](ventilation.md#air-that-is-only-blown-in) |
| AMB-143 | Fan, filter and preheating of blown-in air | [Mechanical ventilation](ventilation.md#air-that-is-only-blown-in) |
| AMB-144 | Open rooms beside an attic | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-145 | One roof over both | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-146 | Height of a zone with two ceilings | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-147 | Walls of several types | [Walls, ground and unheated spaces](walls.md#walls-and-what-meets-them) |
| AMB-148 | The edge where two wall types meet | [Walls, ground and unheated spaces](walls.md#walls-and-what-meets-them) |
| AMB-149 | An inner wall that meets an outer wall and interrupts its insulation is a junction « … | [Walls, ground and unheated spaces](walls.md#walls-and-what-meets-them) |
| AMB-150 | A pergola above a window | [Windows, daylight and what shades them](windows.md#pergolas-and-fixed-slats) |
| AMB-151 | What the rules do not see of a pergola | [Windows, daylight and what shades them](windows.md#pergolas-and-fixed-slats) |
| AMB-152 | A pergola or slats with another shade | [Windows, daylight and what shades them](windows.md#pergolas-and-fixed-slats) |
| AMB-153 | Fixed slats before a window | [Windows, daylight and what shades them](windows.md#pergolas-and-fixed-slats) |
| AMB-154 | Between the values of the tables | [Windows, daylight and what shades them](windows.md#pergolas-and-fixed-slats) |
| AMB-155 | Systems beside each other | [Mechanical ventilation](ventilation.md#several-extraction-systems) |
| AMB-156 | Two flows in a list | [Mechanical ventilation](ventilation.md#several-extraction-systems) |
| AMB-157 | A fan with a humidity switch and no evaluation | [Mechanical ventilation](ventilation.md#several-extraction-systems) |
| AMB-158 | Hour of a clock with set times | [Shutters and blinds](shutters.md#automatic-shutters-and-roller-blinds) |
| AMB-159 | Temperature of the control | [Shutters and blinds](shutters.md#automatic-shutters-and-roller-blinds) |
| AMB-160 | The hours of the night in the comfort limit | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-161 | Water temperature of the heating pipes in mild weather | [Radiators, electric heaters and heating pipes](emitters.md#radiators-and-heating-pipes) |
| AMB-162 | Exactly as warm outside as the limit | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-163 | Standby electricity when cooling is asked and none comes | [Air-to-air heat pumps and cooling](air-to-air.md#cooling) |
| AMB-164 | Hours in which the demand is not met | [Results and ceilings](results.md#results) |
| AMB-165 | Air inlets in the Bbio | [Opening the windows, and air through the envelope](openings.md#air-inlets-and-leaks) |
| AMB-166 | Between the two lines of Figure 62 | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-167 | Power at rest when heating follows hot water | [Heat pumps on water and on the ground](heat-pumps.md#heating-and-hot-water-with-one-heat-pump) |
| AMB-168 | Frost in a heat exchanger without a protection | [Mechanical ventilation](ventilation.md#air-that-is-only-blown-in) |
| AMB-169 | Lowest flow in a heating circuit with variable flow | [Radiators, electric heaters and heating pipes](emitters.md#radiators-and-heating-pipes) |
| AMB-170 | The one pressure of a zone holds at its floor | [Zones and groups that share their air](zones.md#pressure-and-height-of-a-zone) |
| AMB-171 | The air that reaches the machine | [Heat pump and solar water heaters](water-heaters.md#water-heater-on-extracted-air) |
| AMB-172 | Which ventilation can feed it | [Heat pump and solar water heaters](water-heaters.md#water-heater-on-extracted-air) |
| AMB-173 | The most heat that the air can give | [Heat pump and solar water heaters](water-heaters.md#water-heater-on-extracted-air) |
| AMB-174 | Electricity when the air is the limit | [Heat pump and solar water heaters](water-heaters.md#water-heater-on-extracted-air) |
| AMB-175 | One fan | [Heat pump and solar water heaters](water-heaters.md#water-heater-on-extracted-air) |
| AMB-176 | Values at the flow of the house | [Heat pump and solar water heaters](water-heaters.md#water-heater-on-extracted-air) |
| AMB-177 | A row of houses as its mean home | [Flats, rows of houses, shared areas and lifts](flats.md#the-mean-home) |
| AMB-178 | Emitter class 3 of a heat pump on radiators | [Heat pumps on water and on the ground](heat-pumps.md#values-of-a-heat-pump-in-a-study-file) |
| AMB-179 | Default opening ratio in a study file | [Opening the windows, and air through the envelope](openings.md#how-far-a-window-can-open) |
| AMB-180 | Flats as their mean flat | [Flats, rows of houses, shared areas and lifts](flats.md#the-mean-home) |
| AMB-181 | Hot water of a flat | [Flats, rows of houses, shared areas and lifts](flats.md#the-mean-home) |
| AMB-182 | Light of halls and stairs | [Flats, rows of houses, shared areas and lifts](flats.md#halls-stairs-and-car-parks) |
| AMB-183 | Electric heaters that follow the presence of people | [Radiators, electric heaters and heating pipes](emitters.md#electric-heaters) |
| AMB-184 | Heat pump water heater of a study file | [Heat pump and solar water heaters](water-heaters.md#heat-pump-water-heaters) |
| AMB-185 | Status of a tank loss in a study file | [Hot water tanks and pipes](hot-water.md#tanks-pipes-and-taps-of-a-study-file) |
| AMB-186 | Air-to-air machine of a study file | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-187 | Homes with different taps | [Hot water tanks and pipes](hot-water.md#tanks-pipes-and-taps-of-a-study-file) |
| AMB-188 | Gas boiler of a study file | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-189 | Homes with different extract ventilation in a study file | [Mechanical ventilation](ventilation.md#several-extraction-systems) |
| AMB-190 | Lowest water temperature of a condensing boiler in heating | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-191 | Horizon masks of a study file | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
| AMB-192 | Radiators of the gas boilers of a study file | [Radiators, electric heaters and heating pipes](emitters.md#radiators-and-heating-pipes) |
| AMB-193 | Several water heaters in one group | [Hot water tanks and pipes](hot-water.md#tanks-pipes-and-taps-of-a-study-file) |
| AMB-194 | Length of the hot-water pipes in a study file | [Hot water tanks and pipes](hot-water.md#tanks-pipes-and-taps-of-a-study-file) |
| AMB-195 | Hot water loop with a pump | [Hot water tanks and pipes](hot-water.md#hot-water-loop) |
| AMB-196 | Height for the wind pressure of a zone | [Zones and groups that share their air](zones.md#pressure-and-height-of-a-zone) |
| AMB-197 | Two zones of flats in one building | [Zones and groups that share their air](zones.md#two-zones-of-flats) |
| AMB-198 | Outlets without an evaluation in a study file | [Mechanical ventilation](ventilation.md#several-extraction-systems) |
| AMB-199 | Radiators of the heat pumps of a study file | [Radiators, electric heaters and heating pipes](emitters.md#radiators-and-heating-pipes) |
| AMB-200 | Self-regulating air inlets in a study file | [Mechanical ventilation](ventilation.md#several-extraction-systems) |
| AMB-201 | Wood stove of a study file | [Boilers and stoves of a home](boilers.md#wood-and-pellet-stoves) |
| AMB-202 | Three constants of a lift that the text gives twice | [Flats, rows of houses, shared areas and lifts](flats.md#lifts) |
| AMB-203 | Electricity of a lift | [Flats, rows of houses, shared areas and lifts](flats.md#lifts) |
| AMB-204 | Lifts of a study file | [Flats, rows of houses, shared areas and lifts](flats.md#lifts) |
| AMB-205 | Electric heaters of several kinds in one home | [Radiators, electric heaters and heating pipes](emitters.md#electric-heaters) |
| AMB-206 | DH and Cep of two zones of flats | [Zones and groups that share their air](zones.md#two-zones-of-flats) |
| AMB-207 | When the equipment follows the season of the group | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-208 | Homes with their own radiators and electric heater | [Radiators, electric heaters and heating pipes](emitters.md#radiators-beside-electric-heaters) |
| AMB-209 | An unknown code for the annual inertia in a study file | [Heat balance, people and heat storage](heat-balance.md#heat-storage) |
| AMB-210 | A roller blind worked by hand follows Figure 38 (p. 200) in Bbio, DH and Cep, with a … | [Shutters and blinds](shutters.md#worked-by-hand) |
| AMB-211 | Venetian blinds of a study file | [Shutters and blinds](shutters.md#venetian-blinds) |
| AMB-212 | Automatic Venetian blinds | [Shutters and blinds](shutters.md#venetian-blinds) |
| AMB-213 | Several water heaters on one ventilation unit | [Heat pump and solar water heaters](water-heaters.md#water-heater-on-extracted-air) |
| AMB-214 | A water heater with another connection than the heating | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-215 | A group that a study file marks as the Hall | [Zones and groups that share their air](zones.md#pressure-and-height-of-a-zone) |
| AMB-217 | Where a window starts to open | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-218 | One boiler for a building, with shared heating pipes | [Shared boilers and heat networks](shared-boilers.md#gas-boilers) |
| AMB-219 | Day and night where people overrule an automatic control | [Shutters and blinds](shutters.md#automatic-shutters-and-roller-blinds) |
| AMB-220 | Two zones of flats on one boiler | [Shared boilers and heat networks](shared-boilers.md#several-zones-buildings-or-houses-on-one-plant) |
| AMB-221 | A tank that the shared gas boiler warms | [Shared boilers and heat networks](shared-boilers.md#gas-boilers) |
| AMB-222 | Several equal boilers, and boilers that do not condense | [Shared boilers and heat networks](shared-boilers.md#gas-boilers) |
| AMB-223 | Shared gas boilers of a study file | [Shared boilers and heat networks](shared-boilers.md#gas-boilers) |
| AMB-224 | The solar panels of a building of flats cover a fraction of all its uses | [Solar panels](solar-panels.md#panels-of-a-building-and-of-a-study-file) |
| AMB-225 | Solar panels of a study file | [Solar panels](solar-panels.md#panels-of-a-building-and-of-a-study-file) |
| AMB-226 | One heat pump for all homes of a building, with its tanks | [Shared heat pumps](shared-heat-pumps.md#one-heat-pump-for-all-homes) |
| AMB-227 | A gas boiler as second heater behind a shared heat pump | [Shared heat pumps](shared-heat-pumps.md#a-boiler-behind-the-heat-pump) |
| AMB-228 | Shared heat pumps of a study file | [Shared heat pumps](shared-heat-pumps.md#one-heat-pump-for-all-homes) |
| AMB-229 | Fans of flats | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-230 | DH of several groups that share the air of a zone | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-231 | Tanks that serve several groups | [Hot water tanks and pipes](hot-water.md#tanks-pipes-and-taps-of-a-study-file) |
| AMB-232 | Finished values with a permit from May 2026 | [Walls, ground and unheated spaces](walls.md#walls-and-what-meets-them) |
| AMB-233 | Consumption of several groups that share the air of a zone | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-234 | Houses in a row on one generation | [Shared boilers and heat networks](shared-boilers.md#several-zones-buildings-or-houses-on-one-plant) |
| AMB-235 | Two zones of flats that air crosses alike in a study file | [Zones and groups that share their air](zones.md#two-zones-of-flats) |
| AMB-236 | Electric tanks of a study file, for DH | [Hot water tanks and pipes](hot-water.md#tanks-pipes-and-taps-of-a-study-file) |
| AMB-237 | The power of an inverter that nobody declared | [Solar panels](solar-panels.md#panels-of-a-building-and-of-a-study-file) |
| AMB-238 | Opening height in a study file and a described house | [Opening the windows, and air through the envelope](openings.md#how-far-a-window-can-open) |
| AMB-241 | A thermal bridge to an unheated space that a study file does not have | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-242 | Several values of airtightness in one zone of a study file | [Opening the windows, and air through the envelope](openings.md#air-inlets-and-leaks) |
| AMB-243 | A water heater with a compressor of variable speed | [Heat pump and solar water heaters](water-heaters.md#heat-pump-water-heaters) |
| AMB-246 | A sunlit unheated space in a study file | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-251 | The substation of a heat network | [Shared boilers and heat networks](shared-boilers.md#heat-networks) |
| AMB-252 | The substation of a heat network in a study file | [Shared boilers and heat networks](shared-boilers.md#heat-networks) |
| AMB-256 | Several buildings on one plant | [Shared boilers and heat networks](shared-boilers.md#several-zones-buildings-or-houses-on-one-plant) |
| AMB-257 | Several buildings of a study file on one plant | [Shared boilers and heat networks](shared-boilers.md#several-zones-buildings-or-houses-on-one-plant) |
| AMB-258 | Rooms without an emitter in a study file | [Radiators, electric heaters and heating pipes](emitters.md#electric-heaters) |
| AMB-261 | Reversible machines that serve all flats | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-262 | Indoor units with ducts and fans of their own | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-263 | A certified auxiliary power of 0 in a reversible machine | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-266 | Hot-water pipes to the taps outside the heated volume, in a study file | [Hot water tanks and pipes](hot-water.md#a-tank-or-pipes-outside-the-heated-rooms) |
| AMB-267 | Automatic shutters whose temperature limits nobody declared | [Shutters and blinds](shutters.md#automatic-shutters-and-roller-blinds) |
| AMB-270 | A coil that follows the need | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-271 | Several machines in a group, and machines of several groups | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-272 | Heaters of two sorts beside indoor units | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-273 | A default auxiliary power beside a written share | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-275 | A share of 0 for the second heater of a tank | [Hot water tanks and pipes](hot-water.md#tanks-pipes-and-taps-of-a-study-file) |
| AMB-276 | Radiators of one group in several unequal records | [Radiators, electric heaters and heating pipes](emitters.md#radiators-and-heating-pipes) |
| AMB-277 | Several kinds of electric heaters beside radiators | [Radiators, electric heaters and heating pipes](emitters.md#radiators-beside-electric-heaters) |
| AMB-278 | An air-to-air machine that only heats, in a study file | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-279 | A convective share that the study enters | [Radiators, electric heaters and heating pipes](emitters.md#electric-heaters) |
| AMB-280 | Wood boilers for a whole building | [Shared boilers and heat networks](shared-boilers.md#wood-boilers) |
| AMB-281 | Wood boilers of a study file | [Shared boilers and heat networks](shared-boilers.md#wood-boilers) |
| AMB-282 | A second tank for the boiler behind a heat pump | [Shared heat pumps](shared-heat-pumps.md#a-boiler-behind-the-heat-pump) |
| AMB-283 | A second tank in a study file | [Shared heat pumps](shared-heat-pumps.md#a-boiler-behind-the-heat-pump) |
| AMB-284 | The classes of annual inertia in a study file | [Heat balance, people and heat storage](heat-balance.md#heat-storage) |
| AMB-285 | Flats that air crosses in winter and not in summer, in a study file | [Zones and groups that share their air](zones.md#two-zones-of-flats) |
| AMB-286 | A water heater on the air of other flats, in a study file | [Heat pump and solar water heaters](water-heaters.md#water-heater-on-extracted-air) |
| AMB-287 | Emitter class and constant water temperature that contradict the radiators, in a study file | [Radiators, electric heaters and heating pipes](emitters.md#radiators-and-heating-pipes) |
| AMB-288 | Permits of 2022 and 2023 | [Results and ceilings](results.md#ceilings) |
| AMB-289 | Ceilings of a building of flats | [Results and ceilings](results.md#ceilings) |
| AMB-290 | A tank that stays below 55 °C for a week | [Heat pump and solar water heaters](water-heaters.md#heat-pump-water-heaters) |
| AMB-291 | A machine for the air of the rooms and hot water that never cools | [Air-to-air heat pumps and cooling](air-to-air.md#machines-of-a-study-file) |
| AMB-295 | Formulas and surface films of the crawl space | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-296 | Perimeter of the crawl space | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-297 | What belongs to the U of the floor | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-298 | The facts for the ceilings in a study file | [Results and ceilings](results.md#ceilings) |
| AMB-299 | Ceilings of flats in several zones | [Results and ceilings](results.md#ceilings) |
| AMB-300 | One outdoor unit for the rooms and the tank | [Air-to-air heat pumps and cooling](air-to-air.md#one-outdoor-unit-for-the-rooms-and-the-tank) |
| AMB-301 | The time that is left for the rooms | [Air-to-air heat pumps and cooling](air-to-air.md#one-outdoor-unit-for-the-rooms-and-the-tank) |
| AMB-302 | Power at rest beside hot water | [Air-to-air heat pumps and cooling](air-to-air.md#one-outdoor-unit-for-the-rooms-and-the-tank) |
| AMB-303 | Air units and heaters by their written shares | [Air-to-air heat pumps and cooling](air-to-air.md#one-outdoor-unit-for-the-rooms-and-the-tank) |
| AMB-304 | Written shares that are not those of the table | [Air-to-air heat pumps and cooling](air-to-air.md#one-outdoor-unit-for-the-rooms-and-the-tank) |
| AMB-305 | Cooling in a part of the floor | [Air-to-air heat pumps and cooling](air-to-air.md#one-outdoor-unit-for-the-rooms-and-the-tank) |
| AMB-306 | Such a machine in a study file | [Air-to-air heat pumps and cooling](air-to-air.md#one-outdoor-unit-for-the-rooms-and-the-tank) |
| AMB-307 | Boilers behind heat pumps among the heated rooms, in a study file | [Shared heat pumps](shared-heat-pumps.md#a-boiler-behind-the-heat-pump) |
| AMB-311 | The row of a default tank loss follows the file | [Hot water tanks and pipes](hot-water.md#tanks-pipes-and-taps-of-a-study-file) |
| AMB-312 | No second test beside a backup in the same tank | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-313 | The bath in a study file | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-314 | Hot water of a gas boiler outside the heating season | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-315 | Hot water of homes on the last day of the year | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-316 | Heat from the tank before the first hour | [Hot water tanks and pipes](hot-water.md#domestic-hot-water-and-storage) |
| AMB-317 | The heating clock after 31 December | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-318 | Power at rest of a reversible machine in cooling | [Air-to-air heat pumps and cooling](air-to-air.md#cooling) |
| AMB-319 | Heat stored over the year | [Heat balance, people and heat storage](heat-balance.md#heat-storage) |
| AMB-330 | Pipes of the radiators outside the heated volume, in a study file | [Radiators, electric heaters and heating pipes](emitters.md#radiators-and-heating-pipes) |
| AMB-331 | Radiators with the class of another emitter, in a study file | [Radiators, electric heaters and heating pipes](emitters.md#radiators-and-heating-pipes) |
| AMB-332 | Radiators that heat with computers | [Radiators, electric heaters and heating pipes](emitters.md#radiators-that-heat-with-computers) |
| AMB-333 | Radiators with computers beside other electric heaters | [Radiators, electric heaters and heating pipes](emitters.md#radiators-that-heat-with-computers) |
| AMB-334 | The emitter of a radiator with computers | [Radiators, electric heaters and heating pipes](emitters.md#radiators-that-heat-with-computers) |
| AMB-335 | A part of a radiator for the mean home | [Radiators, electric heaters and heating pipes](emitters.md#radiators-that-heat-with-computers) |
| AMB-336 | An exchange area of zero for the slow heat storage | [Heat balance, people and heat storage](heat-balance.md#heat-storage) |
| AMB-337 | A substation without a tank in a study file | [Shared boilers and heat networks](shared-boilers.md#heat-networks) |
| AMB-338 | Results in a study file without hot water | [Results and ceilings](results.md#results) |
| AMB-339 | The default loss at rest of wood boilers, closest to official results | [Shared boilers and heat networks](shared-boilers.md#wood-boilers) |
| AMB-345 | An electric tank beside heat pump water heaters | [Heat pump and solar water heaters](water-heaters.md#heat-pump-water-heaters) |
| AMB-346 | Electric towel rails with typology 5 in a study file | [Radiators, electric heaters and heating pipes](emitters.md#electric-heaters) |
| AMB-347 | Water heaters that serve both zones of a building, for Cep | [Heat pump and solar water heaters](water-heaters.md#heat-pump-water-heaters) |
| AMB-348 | One heat pump for the rooms of several homes, without a tank | [Shared heat pumps](shared-heat-pumps.md#a-heat-pump-that-only-heats-the-rooms) |
| AMB-349 | Electric heaters beside a heat pump that only heats | [Radiators, electric heaters and heating pipes](emitters.md#radiators-beside-electric-heaters) |
| AMB-350 | A heat pump for heated floors, without a tank, in a study file | [Shared heat pumps](shared-heat-pumps.md#a-heat-pump-that-only-heats-the-rooms) |
| AMB-351 | A heat pump that also cools the floors that it heats | [Shared heat pumps](shared-heat-pumps.md#a-heat-pump-that-also-cools-the-floors) |
| AMB-352 | Such a machine and its floors in a study file | [Shared heat pumps](shared-heat-pumps.md#a-heat-pump-that-also-cools-the-floors) |
| AMB-353 | Electricity of a boiler, closest to official results | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-360 | Shutters and blinds of offices without people | [Offices](offices.md#bbio-of-offices) |
| AMB-361 | Air of offices in a study file | [Offices](offices.md#bbio-of-offices) |
| AMB-362 | Parts of the floor in the lighting records | [Offices](offices.md#bbio-of-offices) |
| AMB-363 | Light of a meeting room | [Offices](offices.md#bbio-of-offices) |
| AMB-364 | Windows when people come home, closest to official results | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-365 | The horizon and walls, closest to official results | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
| AMB-366 | Air between the storeys of a home, closest to official results | [Opening the windows, and air through the envelope](openings.md#air-inlets-and-leaks) |
| AMB-367 | What the tanks in the homes of several groups lose | [Heat pump and solar water heaters](water-heaters.md#water-heater-on-extracted-air) |
| AMB-368 | The altitude correction of the outdoor humidity has no lower limit | [Heat balance, people and heat storage](heat-balance.md#initial-conditions-and-seasonal-controls) |
| AMB-370 | The gas boilers of the homes of two zones in one record | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-371 | A sunlit unheated space beside several zones or groups, for DH and Cep | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-372 | Homes of one group with different equipment | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-373 | A negative temperature coefficient of solar panels in a study file | [Solar panels](solar-panels.md#panels-of-a-building-and-of-a-study-file) |
| AMB-374 | Tests of a heat pump on extracted air | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-extracted-air) |
| AMB-375 | No limit on the heat of the extracted air | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-extracted-air) |
| AMB-376 | Part load of a heat pump on extracted air | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-extracted-air) |
| AMB-377 | Power at rest of a heat pump on extracted air | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-extracted-air) |
| AMB-378 | Outdoor air in the mixture | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-extracted-air) |
| AMB-379 | A heat pump on extracted air in a study file | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-extracted-air) |
| AMB-380 | How much water leaves two tanks in one step, closest to official results | [Shared heat pumps](shared-heat-pumps.md#a-boiler-behind-the-heat-pump) |
| AMB-381 | Fuel of a boiler at rest, and hot water of a wood boiler, closest to official results | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-385 | Heat of the installed lamps | [Offices](offices.md#dh-of-offices) |
| AMB-386 | Hours without air in a balanced unit | [Offices](offices.md#dh-of-offices) |
| AMB-387 | Extra ventilation | [Offices](offices.md#dh-of-offices) |
| AMB-388 | Water that evaporates in the stale air | [Offices](offices.md#dh-of-offices) |
| AMB-389 | Windows opened for fresh air | [Offices](offices.md#dh-of-offices) |
| AMB-390 | Heat of hot water | [Offices](offices.md#dh-of-offices) |
| AMB-391 | Start of the year in Th-C and Th-D | [Offices](offices.md#dh-of-offices) |
| AMB-392 | Codes for the equipment of offices in a study file | [Offices](offices.md#dh-of-offices) |
| AMB-393 | Heating and the winter side of the air unit in a study file | [Offices](offices.md#dh-of-offices) |
| AMB-394 | Windows of offices that open automatically | [Offices](offices.md#dh-of-offices) |
| AMB-395 | Extra ventilation of a system that only draws air out | [Offices](offices.md#dh-of-offices) |
| AMB-396 | Hot water of offices | [Offices](offices.md#cep-of-offices) |
| AMB-397 | Offices without hot water | [Offices](offices.md#cep-of-offices) |
| AMB-398 | The year of the energy of offices | [Offices](offices.md#cep-of-offices) |
| AMB-399 | Lump sum for cooling in offices | [Offices](offices.md#cep-of-offices) |
| AMB-400 | Fans with a thermostat, or fully automatic | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-401 | Those two controls in a study file | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-402 | Start of these fans, closest to official results | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-410 | Heaters of offices in a study file | [Offices](offices.md#cep-of-offices) |
| AMB-411 | Machines that warm the air of offices | [Offices](offices.md#cep-of-offices) |
| AMB-412 | Offices on a heat network | [Offices](offices.md#cep-of-offices) |
| AMB-413 | Solar panels of offices | [Offices](offices.md#cep-of-offices) |
| AMB-414 | Trees on the horizon of a study file | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
| AMB-415 | One machine for the heating, cooling and hot water of offices | [Offices](offices.md#cep-of-offices) |
| AMB-416 | A floor that heats and cools offices | [Offices](offices.md#cep-of-offices) |
| AMB-417 | The tank of that machine | [Offices](offices.md#cep-of-offices) |
| AMB-418 | Cooling cells of a study file that contradict its choice of temperatures | [Offices](offices.md#cep-of-offices) |
| AMB-419 | Water above 100 °C in a restart | [Offices](offices.md#cep-of-offices) |
| AMB-420 | Ducts of one unit in and out of the heated volume | [Offices](offices.md#cep-of-offices) |
| AMB-421 | Lifts of offices | [Offices](offices.md#cep-of-offices) |
| AMB-422 | Emitters of several kinds in one group of offices | [Offices](offices.md#cep-of-offices) |
| AMB-423 | Several circuits of water behind one generation of machines | [Offices](offices.md#cep-of-offices) |
| AMB-424 | Fans of fan coils that people set by hand, and the water that the coils take out of the air | [Offices](offices.md#cep-of-offices) |
| AMB-425 | Coils of water in the ventilation unit of offices | [Offices](offices.md#cep-of-offices) |
| AMB-430 | DH and Cep of two zones of which one or both have several groups | [Zones and groups that share their air](zones.md#several-groups-in-two-zones) |
| AMB-431 | Different heat pumps in the homes of one group | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-extracted-air) |
| AMB-432 | Balanced ventilation in each home of a study file | [Mechanical ventilation](ventilation.md#balanced-ventilation-in-a-study-file) |
| AMB-433 | The winter side of balanced ventilation that is not calculated | [Mechanical ventilation](ventilation.md#balanced-ventilation-in-a-study-file) |
| AMB-434 | Balanced ventilation beside extraction in one group | [Mechanical ventilation](ventilation.md#balanced-ventilation-in-a-study-file) |
| AMB-435 | Electric coils in the balanced ventilation of homes | [Mechanical ventilation](ventilation.md#balanced-ventilation-in-a-study-file) |
| AMB-436 | The electric coils of balanced ventilation in a study file | [Mechanical ventilation](ventilation.md#balanced-ventilation-in-a-study-file) |
| AMB-437 | A substation without a tank behind a hot-water loop | [Shared boilers and heat networks](shared-boilers.md#heat-networks) |
| AMB-438 | A substation without a tank that heats the water and not the rooms, in a study file | [Shared boilers and heat networks](shared-boilers.md#heat-networks) |
| AMB-440 | The horizon of a flat window | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
| AMB-441 | A surface of 0 m² in a study file | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-442 | An opening height above 15 m in a study file | [Opening the windows, and air through the envelope](openings.md#how-far-a-window-can-open) |
| AMB-443 | Fans without a part of the floor area in use | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-444 | Fans in every room in use | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-445 | An engine input written for hourly results | [Results and ceilings](results.md#results) |
| AMB-446 | The noise class of a window that does not open, in a study file | [Opening the windows, and air through the envelope](openings.md#how-far-a-window-can-open) |
| AMB-447 | Numbers in a field with one accepted value | [Results and ceilings](results.md#results) |
| AMB-448 | A tilt just beyond vertical or horizontal in a study file | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-460 | Homes and offices are calculated apart and added up | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-461 | Unheated spaces beside homes and offices | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-462 | Boilers or a heat network for several uses | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-463 | No Cep from a part alone | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-464 | No highest Bbio from the file | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-470 | Groups of offices that share their air | [Zones and groups that share their air](zones.md#pressure-and-height-of-a-zone) |
| AMB-471 | Timetables of teaching | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-472 | Rounded shares of rooms in offices | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-473 | Kinds of rooms in a study file | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-474 | Highest Bbio, Cep and Cep,nr of higher education | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-475 | Shutters and blinds of teaching | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-476 | A power at rest of exactly 0 in a study file | [Heat pumps on water and on the ground](heat-pumps.md#values-of-a-heat-pump-in-a-study-file) |
| AMB-477 | Light in passage rooms and toilets with hardly any daylight | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-478 | Rooms of schools and their light | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-479 | Highest Bbio, Cep and Cep,nr of schools | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-480 | Schools in July and August | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-481 | DH of offices in several groups | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-482 | Lamps in a room that needs less than 100 lux | [Offices](offices.md#bbio-of-offices) |
| AMB-483 | School canteens | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-484 | Highest Bbio of school canteens | [Teaching](teaching.md#bbio-of-teaching) |
| AMB-485 | DH of teaching | [Teaching](teaching.md#dh-of-teaching) |
| AMB-486 | One ventilation unit for several groups of offices or higher education | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-487 | Highest DH of teaching | [Teaching](teaching.md#dh-of-teaching) |
| AMB-488 | What contradicts itself or is not explained in a study file of offices or teaching | [Offices](offices.md#dh-of-offices) |
| AMB-489 | Cep of teaching | [Teaching](teaching.md#cep-of-teaching) |
| AMB-490 | Consumption of several groups of offices or higher education | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-491 | Schools, and lifts, with a permit from before 1 May 2026 | [Teaching](teaching.md#cep-of-teaching) |
| AMB-492 | Electric heaters and tanks for several groups of offices or higher education | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-493 | Lifts and solar panels of a zone of offices or higher education in several groups | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-494 | Offices with indoor units that heat and cool | [Offices](offices.md#cep-of-offices) |
| AMB-495 | Groups with and without cooling in one zone of offices or higher education | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-496 | Whether the share of a tank that its second heater warms was entered | [Hot water tanks and pipes](hot-water.md#tanks-pipes-and-taps-of-a-study-file) |
| AMB-497 | One substation for the rooms and one for hot water | [Shared boilers and heat networks](shared-boilers.md#heat-networks) |
| AMB-498 | Heat pumps on extracted air before a substation, in one tank | [Shared boilers and heat networks](shared-boilers.md#heat-networks) |
| AMB-499 | A tank of heating water, with an exchanger beside it that makes the hot water | [Shared boilers and heat networks](shared-boilers.md#heat-networks) |
| AMB-500 | Sports halls | [Sports halls](sports-halls.md#bbio-of-sports-halls) |
| AMB-501 | Which rooms a window lights | [Sports halls](sports-halls.md#bbio-of-sports-halls) |
| AMB-502 | Roof windows spread evenly over a hall | [Sports halls](sports-halls.md#bbio-of-sports-halls) |
| AMB-503 | Highest Bbio of sports halls | [Sports halls](sports-halls.md#bbio-of-sports-halls) |
| AMB-504 | Kinds of rooms of sports halls and canteens in a study file | [Sports halls](sports-halls.md#sports-halls-and-canteens-in-a-study-file) |
| AMB-505 | Which rooms a window lights in a study file | [Sports halls](sports-halls.md#sports-halls-and-canteens-in-a-study-file) |
| AMB-506 | Several uses in one building of a study file | [Sports halls](sports-halls.md#sports-halls-and-canteens-in-a-study-file) |
| AMB-510 | Daylight of a room in a group that it does not reach altogether | [Offices](offices.md#bbio-of-offices) |
| AMB-520 | A window on the limit of two wind sectors | [Opening the windows, and air through the envelope](openings.md#how-far-a-window-can-open) |
| AMB-530 | Windows in the heating season, closest to official results | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-531 | Closest rules in the DH and the Cep of offices and teaching | [Offices](offices.md#dh-of-offices) |
| AMB-540 | The hour in which lamps warm the rooms | [Heat balance, people and heat storage](heat-balance.md#heat-of-the-lamps) |
| AMB-541 | The solar factor of a window outside the summer, in DH | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
| AMB-542 | The hour at which the season changes | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-560 | One share of power at rest for all modes | [Air-to-air heat pumps and cooling](air-to-air.md#cooling) |
| AMB-570 | Equipment of a school in a study file | [Teaching](teaching.md#cep-of-teaching) |
| AMB-571 | A date without a category of external constraint | [Teaching](teaching.md#cep-of-teaching) |
| AMB-572 | The default airtightness in a study file | [Opening the windows, and air through the envelope](openings.md#air-inlets-and-leaks) |
| AMB-573 | Several balanced units for the same rooms | [Offices](offices.md#dh-of-offices) |
| AMB-574 | A boiler with more power at part load than at full load | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-575 | One part of a house before another | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
| AMB-576 | Where a roof has gables | [Walls, ground and unheated spaces](walls.md#ground-and-unheated-attic) |
| AMB-580 | The setpoint that shuts the windows in the Bbio | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-581 | The setpoints that decide on the seasons of the Bbio | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-584 | Own settings of windows that open automatically | [Offices](offices.md#dh-of-offices) |
| AMB-585 | Air inlets of offices and teaching | [Offices](offices.md#dh-of-offices) |
| AMB-586 | One extraction fan for several groups of offices or teaching | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-587 | Air handling units that blow air from the rooms in again | [Offices](offices.md#dh-of-offices) |
| AMB-590 | The first day of cooling, closest to official results | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-591 | Sun on a thermal bridge without an orientation, closest to official results | [Walls, ground and unheated spaces](walls.md#walls-and-what-meets-them) |
| AMB-595 | The air of handling units that follow the need of the rooms, before they heat or cool it | [Offices](offices.md#dh-of-offices) |
| AMB-600 | A blind with the air class of a window without one, in a study file | [Opening the windows, and air through the envelope](openings.md#air-inlets-and-leaks) |
| AMB-601 | A code of the air handling unit that the format does not explain | [Offices](offices.md#dh-of-offices) |
| AMB-605 | A sunlit unheated space without a floor, or with a surface that looks down | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-606 | Houses in several groups whose taps name them twice in a study file | [Zones and groups that share their air](zones.md#several-groups-in-one-zone) |
| AMB-607 | One home with several outlets in a study file | [Mechanical ventilation](ventilation.md#several-extraction-systems) |
| AMB-608 | Electricity of a balanced unit in hours without air | [Offices](offices.md#cep-of-offices) |
| AMB-620 | Windows while both seasons run | [Opening the windows, and air through the envelope](openings.md#when-a-window-opens) |
| AMB-621 | Several buildings on one generation of electric heaters | [Shared boilers and heat networks](shared-boilers.md#several-zones-buildings-or-houses-on-one-plant) |
| AMB-622 | The wind at windows below 60° | [Opening the windows, and air through the envelope](openings.md#how-far-a-window-can-open) |
| AMB-623 | Several groups without pipes in between | [Shared boilers and heat networks](shared-boilers.md#several-zones-buildings-or-houses-on-one-plant) |
| AMB-625 | The day on which heating starts in autumn, and again in spring, closest to official results | [Heating and cooling seasons](seasons.md#heating-and-cooling-seasons) |
| AMB-626 | Density of the air, closest to official results | [Opening the windows, and air through the envelope](openings.md#air-inlets-and-leaks) |
| AMB-627 | Flats that air crosses in winter as their file says, closest to official results | [Zones and groups that share their air](zones.md#two-zones-of-flats) |
| AMB-628 | Mass of the air that a unit blows in, closest to official results | [Mechanical ventilation](ventilation.md#heat-storage-and-mechanical-ventilation) |
| AMB-630 | Heated floors on two storeys | [Radiators, electric heaters and heating pipes](emitters.md#radiators-beside-electric-heaters) |
| AMB-631 | Floors on two storeys, cooled with the ground | [Heat pumps on water and on the ground](heat-pumps.md#a-heat-pump-on-the-ground) |
| AMB-632 | Buffer tank for heating | [Heat pumps on water and on the ground](heat-pumps.md#a-buffer-tank-in-the-heating-circuit) |
| AMB-633 | The cold from the ground goes past the buffer tank | [Heat pumps on water and on the ground](heat-pumps.md#a-buffer-tank-in-the-heating-circuit) |
| AMB-634 | A two-week class that stores less than the daily one | [Heat balance, people and heat storage](heat-balance.md#heat-storage) |
| AMB-635 | A heated floor and radiators on two circuits | [Radiators, electric heaters and heating pipes](emitters.md#radiators-beside-electric-heaters) |
| AMB-636 | Air inlets behind a sunspace | [Walls, ground and unheated spaces](walls.md#sunspaces-and-other-unheated-spaces) |
| AMB-638 | Where the heat of a boiler among the rooms goes, closest to official results | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-639 | Efficiency of a gas boiler in use, closest to official results | [Boilers and stoves of a home](boilers.md#gas-boilers) |
| AMB-640 | A window can have a second protection, a screen inside that only takes away glare … | [Shutters and blinds](shutters.md#screens-against-glare) |
| AMB-641 | How far and how often a lift moves, closest to official results | [Flats, rows of houses, shared areas and lifts](flats.md#lifts) |
| AMB-642 | Equipment of a school canteen in a study file | [Teaching](teaching.md#dh-and-cep-of-school-canteens) |
| AMB-643 | DH and Cep of sports halls | [Sports halls](sports-halls.md#dh-and-cep-of-sports-halls) |
| AMB-644 | Equipment of a sports hall in a study file | [Sports halls](sports-halls.md#sports-halls-and-canteens-in-a-study-file) |
| AMB-645 | What a tank of heating water owes, closest to official results | [Shared boilers and heat networks](shared-boilers.md#heat-networks) |
| AMB-646 | DH and Cep of school canteens | [Teaching](teaching.md#dh-and-cep-of-school-canteens) |
| AMB-647 | Each use by itself, and Cep and Cep,nr as the sum over all areas | [Zones and groups that share their air](zones.md#several-uses-in-one-building) |
| AMB-648 | Hot water of a building of which one use has none | [Zones and groups that share their air](zones.md#several-uses-in-one-building) |
| AMB-649 | The equipment of several uses in a study file | [Zones and groups that share their air](zones.md#several-uses-in-one-building) |
| AMB-650 | Gas and wood boilers of offices and teaching | [Offices](offices.md#cep-of-offices) |
| AMB-651 | A wood boiler at work, closest to official results | [Shared boilers and heat networks](shared-boilers.md#wood-boilers) |
| AMB-652 | Lifts and solar panels of several uses | [Zones and groups that share their air](zones.md#several-uses-in-one-building) |
| AMB-653 | Water that evaporates in the stale air, closest to official results | [Offices](offices.md#dh-of-offices) |
| AMB-654 | Extra ventilation in a unit without a bypass | [Offices](offices.md#dh-of-offices) |
| AMB-655 | Leaks of the ducts during extra ventilation | [Offices](offices.md#dh-of-offices) |
| AMB-656 | The area of the ducts of offices in a study file | [Offices](offices.md#dh-of-offices) |
| AMB-657 | The season of plants on walls and of trees | [Walls, ground and unheated spaces](walls.md#walls-and-what-meets-them) |
| AMB-658 | Air handling units that heat or cool the rooms by their need, in DH and Cep | [Offices](offices.md#dh-of-offices) |
| AMB-659 | Ceiling fans in offices, teaching, canteens and sports halls | [Ceiling fans](fans.md#ceiling-fans) |
| AMB-660 | Electric coils in the ventilation unit of offices and teaching | [Offices](offices.md#cep-of-offices) |
| AMB-661 | A humidifier for winter in the ventilation unit of offices and teaching | [Offices](offices.md#cep-of-offices) |
| AMB-662 | Restaurants and private sports buildings | [Uses that came in 2026](other-uses.md#bbio-dh-and-cep) |
| AMB-663 | Restaurants and private sports buildings in a study file | [Uses that came in 2026](other-uses.md#in-a-study-file) |
| AMB-664 | Shops | [Uses that came in 2026](other-uses.md#bbio-dh-and-cep) |
| AMB-665 | Shops in a study file | [Uses that came in 2026](other-uses.md#in-a-study-file) |
| AMB-666 | Libraries, crèches and changing rooms | [Uses that came in 2026](other-uses.md#bbio-dh-and-cep) |
| AMB-667 | Libraries, crèches and changing rooms in a study file | [Uses that came in 2026](other-uses.md#in-a-study-file) |
| AMB-668 | Hotels and health establishments by day, and airports | [Uses that came in 2026](other-uses.md#bbio-dh-and-cep) |
| AMB-669 | Hotels and health establishments by day, and airports in a study file | [Uses that came in 2026](other-uses.md#in-a-study-file) |
| AMB-670 | Industry and crafts | [Uses that came in 2026](other-uses.md#bbio-dh-and-cep) |
| AMB-671 | Industry in a study file | [Uses that came in 2026](other-uses.md#in-a-study-file) |
| AMB-672 | Hotels at night | [Uses that came in 2026](other-uses.md#bbio-dh-and-cep) |
| AMB-673 | Hotels at night in a study file | [Uses that came in 2026](other-uses.md#in-a-study-file) |
| AMB-674 | Care homes and hospitals at night | [Uses that came in 2026](other-uses.md#bbio-dh-and-cep) |
| AMB-675 | Care homes and hospitals at night in a study file | [Uses that came in 2026](other-uses.md#in-a-study-file) |
| AMB-676 | Radiators and a tank on machines on outdoor air, in offices, teaching and other uses | [Offices](offices.md#cep-of-offices) |
| AMB-677 | Heat pumps for several uses | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-678 | Highest Bbio, Cep and Cep,nr of offices | [Offices](offices.md#bbio-of-offices) |
| AMB-679 | Leak of the roof in a zone above 15 m where nobody sleeps | [Opening the windows, and air through the envelope](openings.md#air-inlets-and-leaks) |
| AMB-680 | Electric heaters behind the machines of offices | [Offices](offices.md#cep-of-offices) |
| AMB-681 | Electric heaters without a tank for the hot water of offices | [Offices](offices.md#cep-of-offices) |
| AMB-682 | Panels of a project with one building | [Solar panels](solar-panels.md#panels-of-a-building-and-of-a-study-file) |
| AMB-683 | A heat pump that heats and cools several uses | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-690 | Electric heaters behind a heat pump of several uses | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-691 | Gas boilers behind a heat pump of several uses | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-692 | A buffer tank behind a heat pump of several uses | [Zones and groups that share their air](zones.md#homes-and-offices-in-one-building) |
| AMB-720 | A small heat pump at −7 °C, closest to official results | [Air-to-air heat pumps and cooling](air-to-air.md#cooling) |
| AMB-721 | Overhangs and side fins on a wall of a study file | [Windows, daylight and what shades them](windows.md#obstacles-and-overhangs) |
