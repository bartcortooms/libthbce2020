# Where our choice could reasonably change

The official text of Th-BCE 2020 leaves questions open. We chose an answer to each. This page lists the choices for which there is **real evidence for another answer** and shows those that change a result most. The [full entries](#the-full-entries) are in other files. Use it to decide what to change when new evidence arrives, for example about the official engine.

- **A doubt is about the evidence, not about the size of the effect.** The two are shown apart.
- **The effect** is the change in the yearly results of invented houses when only this answer changes. It says where an answer matters, never which answer is right. Bbio is the need for heating, cooling and light in points, Cep the use of primary energy in kWh/m², DH the discomfort in summer in degree-hours. “Cep +0.09 on 81” means that a Cep of 81 becomes 81.09.
- **Not measured** means that our buildings do not have the equipment. **Not calculated** means that no formula exists for that answer. Neither means that there is no effect.
- **Nothing here is measured against the official engine or against any other program**, our own library included. Every number compares this specification with itself, with one answer changed. What is known of the official engine stands on a page of its own, [Which readings do official results fit?](../docs/readings-and-results.md). It changes no choice here.
- **A reader or judge** is an AI agent that saw only the official pages. All are language models of one family.
- **Changes together** names the readings that rest on the same question. The effect is then that of all of them, as far as our houses use them and they have a formula.

This page and the folder `doubts` are written by `tools/doubts.py`. Change the component, [questions.yaml](questions.yaml) or the measurement, not these files. [PROCESS.md](PROCESS.md#doubt) has the rule for the levels.

Of 3,107 readings 666 have a doubt: 193 high and 473 medium. Readings that rest on the same question count as one here, which leaves 595.

## Which of these change a result?

32 of the 595 change a yearly result of one of our buildings by 1% or more. These are the 20 largest. The number in the first column leads to the full entry. **Another building can react otherwise**, above all one with other equipment.

| Entry | Question | Doubt | Largest change |
| --- | --- | --- | --- |
| [9](doubts/clear-effect.md#summer-comfort-limit.same-as-the-comfort-indicators) | Page 1400 says that the summer comfort limit is strictly identical to an earlier sheet (4.5), but the two print different rules. Which holds?<br>[Summer comfort limit of one hour](components/summer-comfort-limit.yaml) | medium | DH in the house heavy: −228 on 242 (−94 %) |
| [10](doubts/clear-effect.md#long-heat-storage.step-of-the-slow-masses) | Heavy walls store heat over two weeks and over the year. Is this stored heat calculated anew every hour, or once a day and once every 14 days?<br>[Heat stored over two weeks and over the year](components/long-heat-storage.yaml) | medium | DH in the house heavy: +103 on 242 (+43 %) |
| [11](doubts/clear-effect.md#window-airflow.sors-in-table-41) | Air blows through a home when windows are open on several sides. How do their open areas together give the area that counts for this draught?<br>[Outdoor air through open windows](components/window-airflow.yaml) | medium | DH in the house heavy: −103 on 242 (−43 %) |
| [12](doubts/clear-effect.md#long-heat-storage.which-mean-drives-which-mass) | Heat stored over two weeks and heat stored over the year each follow an average of the past. Which average belongs to which?<br>[Heat stored over two weeks and over the year](components/long-heat-storage.yaml) | medium | DH with a stove and solar hot water in the house heavy: +47 on 272 (+17 %) |
| [1](doubts/clear-effect.md#sun-and-sky-on-a-surface.unit-of-the-sun-height-in-the-illuminance) | How much light comes with a watt of direct sunshine depends on the height of the sun. Does that formula take the height in radians or in degrees?<br>[Sun and sky on an unshaded surface](components/sun-and-sky-on-a-surface.yaml) | high | DH in the house large-windows: +53 on 426 (+13 %) |
| [13](doubts/clear-effect.md#venetian-blinds.empty-rooms-of-an-occupied-zone) | People are in a part of the building only. Do the blinds of the empty rooms follow the light outside?<br>[How far venetian blinds are lowered](components/venetian-blinds.yaml) | medium | DH in the house large-windows: +36 on 426 (+8.3 %) |
| [14](doubts/clear-effect.md#group-heat-balance.operative-temperature-weight) | The temperature that people feel is a mix of the air and of the surfaces around them. Which temperature stands for the surfaces?<br>[Hourly heat balance of a group](components/group-heat-balance.yaml) | medium | DH in the house heavy: −20 on 242 (−8.1 %) |
| [2](doubts/clear-effect.md#rooms-and-lamps-of-other-uses.meeting-room-in-an-office-building) | How much light does a meeting room in an office building need?<br>[Rooms and lamps of a group in a building that is no home](components/rooms-and-lamps-of-other-uses.yaml) | high | Bbio of an office: +7.03 on 91 (+7.7 %) |
| [15](doubts/clear-effect.md#occupants-and-internal-gains.formula-of-houses-and-of-flats) | The number of people follows from the living area by two formulas. Which one is for houses and which for flats?<br>[People, heat and moisture inside a group in one hour](components/occupants-and-internal-gains.yaml) | medium | DH in the house large-windows: +33 on 426 (+7.7 %) |
| [16](doubts/clear-effect.md#artificial-lighting.curve-for-dwellings) | In a home with ordinary switches, at how much daylight do people stop using the lamps?<br>[Artificial lighting of a group of dwelling rooms](components/artificial-lighting.yaml) | medium | DH in the house large-windows: +30 on 426 (+7.0 %) |
| [17](doubts/clear-effect.md#long-heat-storage.slow-mass-with-more-exchange-area) | What is the resistance between the daily mass and a slow mass, when the printed difference can be 0 or negative?<br>[Heat stored over two weeks and over the year](components/long-heat-storage.yaml) | medium | DH in the house large-windows: +29 on 426 (+6.9 %) |
| [18](doubts/clear-effect.md#temperature-of-a-generation.new-demand-with-a-rest) | A heater could not give all the heat in the hour before, and now there is new demand too. Does it work at the water temperature of this hour or at that of the hour before?<br>[Temperature at which the heaters must work](components/temperature-of-a-generation.yaml) | medium | Cep of flats: +5.98 on 89 (+6.7 %) |
| [19](doubts/clear-effect.md#season-of-the-day.cooling-season-in-summer-comfort) | When it is only the summer comfort that is judged, or when a home has no cooling system, does the home still have a cooling season?<br>[Heating season, cooling season or neither](components/season-of-the-day.yaml) | medium | DH of the second group of flats: +52 on 825 (+6.3 %) |
| [20](doubts/clear-effect.md#exchanger-of-a-tank-heater.heater-without-an-exchanger) | At which temperature does a heater work that is connected to the tank by pipes?<br>[Temperature that a heater meets when it warms a tank through an exchanger](components/exchanger-of-a-tank-heater.yaml) | medium | Cep with a tank for the heating: −5.77 on 92 (−6.3 %) |
| [21](doubts/clear-effect.md#extract-ventilation-of-a-dwelling.area-of-the-ducts) | If nobody has measured the ducts of the extract ventilation, how much duct does a house have for each m² of living area? Ducts leak, so more duct means more air to move.<br>[Air that the installed extract ventilation draws out of a dwelling](components/extract-ventilation-of-a-dwelling.yaml) | medium | DH in the house large-windows: +27 on 426 (+6.3 %) |
| [22](doubts/clear-effect.md#window-opening.start-of-opening) | People open a window more and more as the room gets warmer. How far below the temperature of a fully open window do they start?<br>[How far a window is opened against the heat](components/window-opening.yaml) | medium | DH in the house large-windows: +25 on 426 (+5.9 %) |
| [23](doubts/clear-effect.md#occupancy-for-shutters.words-or-loops) | Which empty hours count as an absence by day?<br>[Whether an empty zone counts as empty by day or by night](components/occupancy-for-shutters.yaml) | medium | DH of an office: −24 on 420 (−5.6 %) |
| [24](doubts/clear-effect.md#wood-stove.heat-of-the-fan) | Does the electricity of the fan, or a part of the losses, warm the room?<br>[Wood stove or insert that heats a house](components/wood-stove.yaml) | medium | Cep with a stove and solar hot water: −3.98 on 90 (−4.4 %) |
| [25](doubts/clear-effect.md#combustion-boiler.figure-of-the-correction) | Does warmer water make the boiler better or worse?<br>[Gas, oil or wood boiler for heating and hot water](components/combustion-boiler.yaml) | medium | Cep with a boiler: −3.28 on 83 (−3.9 %) |
| [26](doubts/clear-effect.md#group-gains.window-loss-of-the-light-walls) | Does heat on the light walls lose a part through the windows, as heat on the windows does?<br>[Where the heat gains of a group go](components/group-gains.yaml) | medium | DH with a stove and solar hot water in the house large-windows: −18 on 475 (−3.7 %) |

The others:

| Questions | What we know of the effect |
| --- | --- |
| 37 | Measured: less than 1% in every building |
| 62 | Measured, but none of our buildings comes where it matters |
| 205 | No number: none of our buildings has this equipment or this use |
| 180 | No number: it is about an input, which the project or the program gives |
| 19 | No number: the difference lies in another component |
| 58 | No number: the other answer has no formula |
| 2 | No number: with the other answer the calculation stops |

## What the levels mean

| Level | Sign | Meaning | Readings |
| --- | --- | --- | --- |
| high | `second-reader` | A second reader chose otherwise, or we call our own choice uncertain | 58 |
| high | `probable-misprint` | We follow the print, but something else was probably meant | 30 |
| high | `conflict` | Another passage in force says otherwise about the same thing, and at most one says what we follow | 105 |
| medium | `judged-again` | It was a high doubt, and a judge who saw only the pages chose as we do, at least 80 % sure | 70 |
| medium | `outvoted` | One passage in force says otherwise about the same thing, two or more say what we follow | 226 |
| medium | `medium-confidence` | We state medium confidence ourselves | 36 |
| medium | `inferred-both-ways` | No passage says it directly, and one elsewhere points the other way | 137 |
| medium | `other-document` | Only the method of 2012 or the preparatory report of 2019 points to an answer, and to the other one | 4 |

Measured: three invented houses in invented weather. base is the house of YEAR.md, heavy the same with thick walls that store much heat, large-windows the same with windows of twice the size. The results with a stove are those of the home of house-stove.json: a pellet stove, electric radiators, sun for the hot water, and solar panels. And seven more invented buildings in invented weather, for the options with a doubt only: a home with cooling, one with a tank for the heating, a small block of flats (YEAR.md), and the four of year/buildings: an office with electric radiators, and homes with a boiler, a reversible heat pump and a solar tank. In the last three only the doubts that the first three houses do not reach were measured.

**13 components have changed since:** air-around-the-generation 0.1.5, cooling-pipes-between-groups 0.1.0, losses-of-the-shared-cooling-pipes 0.1.0, losses-of-the-shared-heating-pipes 0.1.0, night-control-of-a-backup 0.1.4, occupancy-for-shutters 0.1.4, pipes-between-groups 0.3.2, recovered-losses 0.1.6, tank-thermostat 0.6.2, tank-thermostat-of-a-backup 0.2.0, tank-zones-of-two-sizes 0.1.0, unglazed-buffer-space 0.1.2, zone-schedules 0.1.4. Measure again with `tools/option_effects.py`.

## The full entries

<a id="strong-evidence-for-another-answer-and-a-clear-effect"></a><a id="weaker-evidence-and-a-clear-effect"></a>**[A clear effect](doubts/clear-effect.md):** all 32, 8 with strong evidence and 24 with weaker evidence. Each has the evidence, the effect and the readings that change together.

<a id="a-clear-effect-but-no-evidence-for-the-other-answer"></a>**[A clear effect, but no evidence for the other answer](doubts/no-evidence.md):** 59 options. We see no real doubt there, but a wrong answer would cost most.

<a id="strong-evidence-effect-unknown"></a><a id="small-effect-or-none-in-our-buildings"></a><a id="weaker-evidence-effect-unknown"></a>**The other 563** are in tables by chapter. A question about several components stands under one of them.

| Sheets | About | Strong evidence, effect unknown | Small effect, or none in our buildings | Weaker evidence, effect unknown |
| --- | --- | --- | --- | --- |
| 3.1 to 4.7 | [Weather, surroundings, timetables and indoor conditions](doubts/3-weather-and-timetables.md) | 5 | 12 | 15 |
| 5.3 to 5.21 | [The building](doubts/5-building.md) | 12 | 22 | 33 |
| 6.1 to 6.5 | [Ventilation: air handling units and fans](doubts/6-air-handling-and-fans.md) | 10 | 6 | 32 |
| 6.6 to 6.12 | [Ventilation: natural ventilation, the ground, and extra ventilation](doubts/6-natural-ventilation-and-ground-ducts.md) | 4 | 1 | 20 |
| 7.1 and 7.2 | [Lighting](doubts/7-lighting.md) | 3 | 3 | 4 |
| 8.1 to 8.16 | [Heating and cooling: emission, seasons and pipes](doubts/8-emission-and-pipes.md) | 14 | 14 | 23 |
| 8.17 to 8.22 | [Heating and cooling: control, boilers and stoves](doubts/8-control-boilers-and-stoves.md) | 11 | 6 | 24 |
| 8.23 to 8.33 | [Heating and cooling: heat pumps, networks, cooling with the ground, and ceiling fans](doubts/8-heat-pumps-and-other.md) | 24 | 7 | 27 |
| 9.5 to 9.14 | [Hot water: needs, pipes and tanks](doubts/9-pipes-and-tanks.md) | 4 | 13 | 20 |
| 9.15 to 9.24 | [Hot water: sun, waste water, and data from tests](doubts/9-solar-and-waste-water.md) | 12 | 2 | 19 |
| 10.1 to 13.6 | [Lifts, car parks, recovered losses, solar electricity and results](doubts/10-to-13-other-uses-and-results.md) | 7 | 10 | 17 |
| 16.1 to 16.11 | [Named products and special systems, 16.1 to 16.11](doubts/16-named-products-1.md) | 18 | – | 34 |
| 16.12 to 16.24 | [Named products and special systems, 16.12 to 16.24](doubts/16-named-products-2.md) | 20 | 3 | 36 |
| Annexe II | [Greenhouse gas of the energy](doubts/annexe-ii-greenhouse-gas.md) | – | – | 2 |
| Th-Bat rules | [Unheated spaces, verandas and shades](doubts/th-bat.md) | 6 | – | 8 |
