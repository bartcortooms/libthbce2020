# Where official results differ from the text

**[Français](official-results.fr.md)**, which starts with what we do not understand yet, by priority · English

The calculation of this library follows the published text. In some places the results in real study files, which certified software wrote, point to another rule. This page lists those places. It says what the text says, what the results suggest, and how sure we are.

**These are our conclusions from results.** We have not seen the code of the official engine. A difference can be a mistake there, a choice that was made on purpose and never reached the text, or a passage that we read wrongly. Results alone cannot tell which.

## The differences

This table is made from the [register](../src/method/simulation/official-differences.ts) that the calculation itself uses.

<!-- differences: written by tools/differences.js -->
| Subject | The text, and this library | What official results suggest | How sure | Effect on our example house | In `closest` |
| --- | --- | --- | --- | --- | --- |
| Tanks behind a hot water loop, Cep. §9.14, equation 1951 | The water that comes back from the loop mixes with the cold water by flow, before both enter the tank. | Only cold water enters a tank when its hot water is drawn. What comes back from a loop with a pump still counts as heat asked of the tank, but not in the temperature of the water that enters. | Medium. It explains the electricity for hot water in one block of flats, the only one with such a loop that we compared. | None: it has no loop | Cep |
| Light of halls and stairs in flats, Cep. §7.2, equations 791 to 794, and §13.3.3, equation 2510 | It is part of the lighting: 2.19 W for each m² while people move about. | The light of halls and stairs is left out of the consumption. | High. The files print the light of car parks with the lifts. What they print as lighting leaves no room for halls and stairs in any block of flats we compared. | None: it is a house. In flats about 1.15 kWh less for each m² and year | Cep |
| Sun on walls and roof, DH. §5.17.3.3, equations 289–292 | The summer factor Sf-e applies during the adaptive comfort period. | Ordinary opaque surfaces keep the winter solar factor Sf-c all year. | High. With the rule for the sun on bridges it brings most DH values of the studies close to their files, also in studies that had no part in finding it. | DH 7 % lower | DH |
| Windows opened by hand, Bbio. §5.13.3.1.2, equation 244 | They stay shut on every day without the authorisation to cool. | Windows that open by hand can be opened all year to cool the house. Outside the cooling season the general rule holds: until it is 3 °C warmer outside than inside. In the heating season they start to open at 25 °C indoors, are fully open at 26 °C, and everybody who is at home opens them. | High. It explains the cooling need of spring in homes with windows that open. The part on the heating season has no source in the text. | Bbio 2.6 points lower | Bbio |
| Shade of the horizon on walls and roofs, DH. §3.2.1, p. 34 | The horizon shades windows, walls, roofs and thermal bridges. | The horizon shades windows alone. Walls and roofs get the sun as if it were free. | High. It fits the sun on the walls of one block of flats exactly and holds in a second. The effect on DH is small, and DH does not come closer with it on average. | None: it has a free horizon | DH |
| Heat of the day before, for shutters and blinds, DH. §5.9.3.2.1, equation 175 | The highest temperature is that of the day before, and the day ends at midnight. | The day whose highest temperature decides whether shutters stay open on the next night and day ends at 21 UTC: at 22:00 in winter and at 23:00 in summer. | High. It explains the night in two groups that we compared, but over 20 values of DH it brings as many closer as it moves away. | None | DH |
| Sun on thermal bridges without an orientation. §5.18.3, equation 298 | The length is shared equally between four vertical bridges facing the four cardinal directions. | The whole length of a simplified linear bridge receives the sun that falls on a horizontal surface. The solar factor stays as published. | High. Isolated in the Bbio. In DH it holds in studies that had no part in finding it. | Bbio 2.4 points higher, DH 4 % higher | Bbio, DH |
| Room around the tank of a heat pump water heater. §8.17.3.5.8 | The room is at 20 °C in the heating season and at 26 °C in the cooling season, otherwise at 23 °C. Equipment that heats water only has no season, so 23 °C (AMB-062). | The room around the tank is at 20 °C for the heat that the tank loses (equation 1770). | High. In 19 buildings of seven studies, calculated in 2022 to 2026, the heat that such tanks take in a year is within 0.2 % with it, and 2 to 4 % too low without. In DH the effect is small, and the studies do not show it by itself. | Not measured | Cep |
| Air between the storeys of a home. §5.6.3.1.4, equation 138, and §5.6.3.3.1 | In homes no air moves between storeys. The heights are counted within the lowest 3 m of the zone. | Air can move between the storeys of a home from 3 m of zone height, so the leaks of the walls stand at a quarter and three quarters of the zone height, counted up to 15 m, and the leak of the roof at its top. Air inlets keep one height of at most 2.76 m. | High. It explains nearly all of the difference in the heating of the Bbio. Above 15 m the text gives two heights for the leak of the roof (p. 152). The real one fits, in the three buildings that tall. For Cep it is less certain: heating comes closer in most studies and moves away in a few. DH hardly changes with it. | None: it has one storey. In 47 real buildings our heating was 1 to 19 % too low | Bbio, Cep |
| Wind on a sloped roof. §5.6.3.1.3, table 23 and the note under it | Every roof counts as a flat one, whatever its slope. | The pressure on the roof follows its slope: the mean slope of all roof surfaces of the zone, by area. It changes above 10° from the horizontal, and again from 30°. | Medium. It brings the heating of the buildings with such a roof to within 0.5 % of their files. Buildings with a flatter one fit the published rule. There are few with slopes well above 10°. | None: its roof is flat | Bbio |
| Heat through windows with an automatic Venetian blind. §5.10.3.5.2, equation 211, p. 232 | The window has the U-value of a covered one while the control has the blind down altogether, and for the part that people lower. | The blind does not change the U-value of its window, also when it is down. | Medium. It fits in one study with four buildings, the only one with such blinds that we compared. All have slats at 45°. For Cep nothing is compared. | None: it has no such blind | Bbio, DH |
| Automatic Venetian blinds, DH. §5.10.3.6.2, p. 234 and equation 213, p. 237, and §5.9.3.6, equation 205 and table 34, p. 218 | The slats are closed, at 90°. In the adaptive comfort period people at home lower 90 % in bright light. | The blinds work as in the Bbio. Slats that are fixed stand at 45° when the blind is down, and people who overrule the control lower as much as in the Bbio. | Medium. It fits in one study with four buildings, the only one with such blinds that we compared. Slats that follow the sun are not compared. | None: it has no such blind | DH |
| Automatic shutters without settings in the study file. §5.9.2, table 33, p. 181, and §5.9.3.2.8, figure 31, p. 193 | The text has no value for the two limits, so the caller assumes them. The control goes by the temperature of the hour before. Between the limits the room stays what it last was, warm or cool. | The room counts as warm above 25 °C and as cool below 24 °C, by the temperature of two hours before. Between the two it counts as warm while the temperature falls, and as cool while it rises. | High. Found by fitting to the summer of one study, rset-w. Then tested on 30 groups in five studies that had no part in it. DH was 2.8 % too high there on average, and in none within 1 %. With the rule it is 0.3 % too high, and 23 are within 1 %. One group gets further off. Bbio and Cep change by less than 1 %. Bbio comes a little closer on average, and Cep gets a little further off. Somebody else compared the rule with hourly results for two blocks of flats in zone H3, which are in none of our studies ([issue 412](https://github.com/bartcortooms/libthbce2020/issues/412)). In summer it fits in all 14,014 hours read, and the rule of the text in 89 to 96.5 %. No study gives the settings of its control, and no written source is known for the values | None: its shutters are worked by hand | Bbio, DH, Cep |
| First day of cooling, Bbio. §4.6.2, table 8, and §4.6.3.2, equations 82 to 84 and 88 | It starts at 40 °C·h. An hour with somebody home counts its own excess, from the seventh day on. | Cooling starts when the heat above the comfort limit over four weeks reaches 50 °C·h. An hour with somebody home counts the excess of the hour before. The first week of the year counts too. | Medium. The figure of 50 has no source in the text: it was found by fitting. The studies had no part in that. The rule changes 17 of their 62 buildings outside the study with Venetian blinds, in six studies, and nine of the 17 are in one study. The cooling need before July then fits the files in all 17, and the cooling of the year is on average about half as far off. The first week only matters in very light houses in a warm climate. For DH and Cep we found nothing that asks for it. | None: it warms up fast enough for both. In the 17 buildings Bbio changes by less than 0.7 %, nearly always downwards | Bbio |
| Several equal heat pumps on one tank, Cep. §8.23.3, equation 1293 | The heating gets the rest of the hour of each machine. | With several equal heat pumps on a tank, the time they take for hot water is multiplied by their number before the rest of the hour goes to the heating. Two machines that are busy for half an hour leave no time. | High. It fits exactly where we compared it, for two machines. Two other buildings with gas boilers behind the machines come much closer to their files. | None: it is electric. With several machines the heat pumps heat less and the backup more | Cep |
| Presence detection in a car park, Cep. §10.4.3, equations 2351 to 2353 | It does so in the given hours only. In the others the light burns at full power. | Presence detection controls the light of a car park at every hour, as soon as hours are given for it. | High. The files print a building with its car park and without. That difference fits in every building of two studies, which give the same short hours for every day. Perhaps the hours in the file mean something else than those of the text. | None: it has no car park. In the two studies Cep is 2 to 5 % lower with it | Cep |
| Windows opened by hand after hot days, DH. §5.13.3.1, equations 242 and 243, and §13.5.3.4, equation 2546 | They rise with the comfort limit, by what it is above the cooling setpoint. | The indoor temperatures at which windows open and shut stay those of the cooling setpoint, also after hot days. | Medium. Most studies come closer. One block of flats moves away. | With the next rule, DH 0.5 % higher. In other homes it can be lower | DH |
| Windows opened by hand at night, DH. §5.13.3.1, figure 62 | The figure holds in the hours 8 to 22. The library then keeps the last position until the morning (AMB-042). | People at home also open and shut windows by the indoor temperature at night, by the same figure as in the day. | Medium. Most studies come closer. One block of flats moves away. | With the rule before | DH |
| Opening height of a house, 4 m or less. §5.13.3.2.3, p. 266 | The height is 1.5 m, unless it is above 4 m in each dwelling. | A house keeps the opening height of its study file, also at 4 m or less. | Medium. In four rows of houses of one project DH comes within 0.2 % of the file with it, and is 2 % too high without. In 11 houses of another study it changes DH by less than 1 %, and nine come a little closer. The first houses have the flag for a default height, the 11 others do not. | None: it is no study file | Bbio, DH, Cep |
| Windows that open towards an unheated space. §5.13.1, p. 255 | Only windows on the outdoors can air a home against the heat. | Windows that open towards an unheated space count in the open area, as if they gave on the outdoors. | Medium. One study with two groups: DH comes within 2 % of the file with it, and is about 16 % too high without. No other study that we can read has such windows. | None: it has none | Bbio, DH, Cep |
| Heat stored over the year, DH. §5.21.3.10, equations 357 to 360, pp. 317 and 318 | The mass that stores heat over the year follows the mean temperature of the last two weeks. | From the third week of January the mass follows a mean that almost stands still. Only its last 14 hours move, and the other 322 stay those of the first two weeks of the year. | Medium. One study with two zones, the only one with such storage that we compared. DH was less than half of the file. With the rule it is 3 and 1 % below it. It was found on this study, so the study does not test it. Part of the fit in one zone can be luck. | None: it stores no more heat over the year. In the study DH is about twice as high with it | DH |
| Ceiling fans, DH. §8.32.3.2.4, equations 1646 and 1647 | They rise with the comfort limit, by what it is above the cooling setpoint. | The temperatures at which a ceiling fan starts, speeds up and stops stay those of the cooling setpoint, also after hot days. | Medium. It fits well, in one building. | DH 4 % lower, with one fan | DH |
| Heat pump on outdoor air with unknown performance, Cep. §8.23.3.3.1.3, table 151 | It has 0.50 of it. | At −7 °C a machine below 100 kW has 0.60 of its COP at 7 °C, as the table gives for larger ones. | Medium. It fits closely for one machine in two sizes, and a third size comes closer. The table for hot water keeps its 0.50, and other kinds of machines are not settled. | None: it is electric | Cep |
| Gas water heater with an unknown loss at rest, Cep. §8.20.3.3, equation 1123 and table 127 | It is 1.5 % of the nominal power. | The default loss at rest is zero. | High. It fits closely above 10 kW, for one house. Smaller heaters are not compared. A loss that is declared does count. | None: it is electric. Our example with such a heater would have a Cep about a tenth lower | Cep |
| Gas boiler that makes hot water outside the heating season, Cep. §8.19.3.3, equations 1092 to 1097 | It works on and off at part load, where it loses less heat, unless the hot water asks for more than that. | The boiler works at full load for the part of the hour that the hot water needs, and rests for the other part. That is what it does in the heating season. | Medium. In three blocks of flats with a boiler in each home it closes a gap of 3 to 4 % in the gas of the summer months, and changes nothing in winter, which fitted already. One was calculated in full. For the other two we compared summer with winter. | None: it is electric. With a boiler, 2 to 3 % more gas for hot water | Cep |
| First day of the heating and of the cooling season, Cep. §8.4.3, equations 839 to 841 | It follows at the start of the next day. | The equipment follows the season of the group in the hour in which it changes. | High. It fits in every home that we compared, with and without cooling, at the start and at the end of the season. | Cep at most 0.3 higher | Cep |
| Reversible air-to-air machine: power at rest in cooling, Cep. §8.23.3.6.1, equations 1277 to 1279, p. 808 | It takes the power at rest of its heating mode in cooling too: 2 % by default of the power that it absorbs in heating. | In cooling the machine takes the share of its own cooling mode, 1 % by default, of the power that it absorbs in cooling at its rating point. | Medium. In two studies the electricity for cooling was 7 and 13 % below the file while the need for cold agreed. With the rule both totals round to the figure in the file, which has one decimal. Both studies had a part in finding it. In one of two groups that share a machine it stays 3 % low. In a third study, which had no part in it, the rule moves the electricity for cooling the other way, down, and closer to the file. We knew the direction of that difference before the test. | None: it has no air conditioning. Our example with an air conditioner that heats and cools uses 2 % less electricity for cooling, and its Cep is 0.6 % lower | Cep |
| Solar panels: efficiency of an inverter without a known curve. §12.4.3, case 1 | It rises in a straight line to 90 % at a load of 20 %, and stays there. | The efficiency is read at the loads that the text lists for a measured curve (5, 10, 25, 50, 75 and 100 %), with straight lines between them. That gives less between 10 and 25 % of load. | High. With the next rule it explains the electricity of panels to within about 0.3 % of the year. | None: it has no panels. Panels give 1 to 2 % less with both rules | Cep |
| Solar panels: heat that a panel sends to the sky. §12.3.3.1, equations 2369 and 2370 | The factor for the sky is half of one plus the cosine of the tilt in degrees, for the panel and for the test at 30°. | The number of degrees of the tilt is taken as radians in both cosines. At 30° the panels then send less heat to the sky, so they are warmer and give less. | High. With it the production fits closely, at a tilt of 30°. Other tilts are not compared. | None: it has no panels. Panels give 1 to 2 % less with both rules | Cep |
<!-- end -->

The rules for windows and fans in DH look alike. In both, the comfort limit that rises after hot days seems to be used to count the discomfort and not to control the equipment.

The effects are for the electric example house with the teaching climate. They do not add up exactly.

[Validation](validation.md#known-differences-from-the-regulatory-engine) has the full list, with smaller differences and those where we see that results differ and do not know the rule.

### Solar panels

Official results have about 1 to 2 % less electricity from panels than this library. The two rules for solar panels above explain it together to within about 0.3 % of the year, for each status of the values and with and without an effect of temperature. Every case compared has a tilt of 30°. Cep only counts the part that the building uses itself, so it hardly changes.

## Calculate with these rules

`closestToOfficialResults(study)` gives the same study with those of these rules that can be calculated. The published method stays the default.

```js
import { closestToOfficialResults, compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const study = compile(house, teachingClimate(siteOf(house)))
const published = await simulate(study)
const closest = await simulate(closestToOfficialResults(study))
```

- The last column of the table says which calculations take a rule. The report names every rule it used.
- Cep also changes through the cooling that a high DH adds.
- Each calculation takes it by itself as well: `withBbioProfile(study, 'closest')`, `withComfortProfile` and `withEnergyProfile`. A declaration keeps that word. A later version can know more rules, so its `closest` can give other results. [The words](comfort-comparison.md#the-words) ask for the rules one by one.
- The [Atelier](studio.md#two-calculations) opens with these rules and can be set to the text.
- It is an estimate, and never proof of compliance.
- It is made of [the comparison profiles](comfort-comparison.md) and refuses what they refuse, such as vegetated walls.

## How close it comes

### Bbio

We compared 74 buildings of 27 studies with their files on 29 December 2026, all that the library can read. The [studies kept aside](validation.md#studies-kept-aside) are not among them. Several editions of one building count more than once.

| 74 buildings of 27 studies | Within 1 % | Within 2 % | Within 5 % | Furthest |
| --- | ---: | ---: | ---: | ---: |
| Published | 32 | 41 | 54 | 17 % |
| With the rules for Bbio | 73 | 74 | 74 | 1.5 % |

**Automatic shutters need their settings.** Files often leave them out. The figures here then assume 20,000 lux, with 26 and 25 °C as published and the rule `shutter-limits` with the others. [The Atelier](rsee.md#in-the-atelier) does the same. If such shutters are calculated as if people worked them, Bbio is 5 to 14 % too high with these rules.

**One building is further off**, by 1.5 %. It has automatic shutters without settings. Four buildings of one study have automatic Venetian blinds without limits. They are within 1 % with the [assumed limits](rsee.md#automatic-shutters) and the rule for their U-value. That study gave us both, so it does not test them.

Many of these studies helped to find the rules, so the counts show how well the rules describe them and not how well they predict another study. Before version 0.12.0, 27 of 34 buildings without such shutters were within 1 %. The rules for windows and roofs were corrected since then. [Three new projects](validation.md#three-new-projects-predicted-first) tested them: all eight buildings are within 1 %.

**The first day of cooling** is a rule of version 0.13.0. No study had a part in finding it. It changes 17 of the 62 buildings outside the study with Venetian blinds. In 12 of them Bbio comes closer to the file, and in five it moves away, by at most 0.4 percentage points. The need for cooling before July then fits in all 17. The counts within 1 and 2 % stay the same.

### DH

We compared 92 values of 68 buildings in 22 studies on 29 December 2026. A building has one for each group of homes.

| 92 values of 22 studies | Within 1 % | Within 3 % | Within 5 % | Furthest |
| --- | ---: | ---: | ---: | ---: |
| Published | 5 | 17 | 27 | 38 % |
| With the rules for DH | 57 | 87 | 91 | 5 % |

**Automatic shutters without settings were the largest cause of what was left.** They were in 31 of the values when we made the rule for them. With 26 and 25 °C, the other rules left them 2.8 % too high on average, and none was within 1 %. With the rule `shutter-limits` 23 are, and all are within 3 %. One of the 31 had a part in finding it.

**Heat stored over the year** counts in one study, `rset-u`, which is not among the 92 values: its class of yearly storage is not in the text, so the import refuses it ([AMB-284](choices-envelope.md)). Calculated apart, DH of its two zones is 3 and 1 % below the file with the rule `slow-storage`, and less than half of it without. The rule was found there and nothing else tests it.

The furthest are low values, where a few degree-hours weigh much. As published, DH of homes in flats came closer to some files when the opening height of the file was used. The text does not allow that height there (AMB-238). [Validation](validation.md#summer-comfort) has the details, and [the block of flats](validation.md#a-block-of-flats-predicted-first) with ceiling fans.

Many of these studies helped to find the rules, so the counts for DH show how well the rules describe them and not how well they predict another study. New studies can test that: the prediction is made with these rules before their results are read. The [first one](validation.md#another-block-of-flats-dh-predicted-with-the-closest-rules) came out 1.2 % above its file, and 6 % below it as published.

**DH needs less of the equipment than Cep.** When only DH is asked, a file or a described house may leave out its heating and hot water, and simple equipment then takes their place. The heat that tanks and pipes give the rooms is not the same with the real equipment, so DH of one home can differ between the two. In one house of these studies the difference was about 4 %.

### Cep

We compared 64 buildings of 19 studies with their files on 29 December 2026, all that the library can calculate from the file and that are not kept aside. Several editions of one building count more than once. Where a file has no date of the permit we assume one of 2025: the calculation is the same from January 2022 to April 2026.

| 64 buildings of 19 studies | Within 1 % | Within 2 % | Within 3 % | Furthest |
| --- | ---: | ---: | ---: | ---: |
| Published | 22 | 37 | 48 | 19 % |
| With the rules for DH and Cep | 58 | 62 | 62 | 5 % |

**The furthest are the two buildings of one study**, about 5 % too high. Heat pumps and a gas boiler make their hot water, each with a tank of its own. The energy for hot water is what differs, and we do not know why.

**With air conditioning the standby of the machine was missing.** In two studies the electricity for cooling was 7 and 13 % below the file, while the need for cold was within about 1 %. With the rule `cooling-standby` of version 0.15.0 both totals round to the figure in the file, which has one decimal, and Cep is within 0.5 %. What remains is one of two groups that share a machine, where it is still 3 % low: we do not know how the electricity of a machine is divided among its groups. Both studies had a part in finding the rule. In a third, `rset-af`, which had none, it lowers the electricity for cooling and brings it closer to the file.

**Cep,nr** differs from Cep where a building uses heat from wood or from a network. In six such buildings of two studies it is within 1 % with the rules. As published none of them is within 3 %.

**A close Cep as published often hides two differences.** In flats the light of halls and stairs makes it higher, and the missing air between storeys makes it lower. In 11 houses of one study our heating was too low and the light of their car park too high.

Before version 0.12.0 the counts with the rules were 24, 30 and 35 of the 35 buildings that we could read then. Three things changed. The importer now reads how long the ventilation runs at its high flow, the air inlets stay low when air moves between storeys, and the room around the tank of a heat pump water heater is at 20 °C. One study moved away, from 1.1 to 1.7 %. In version 0.13.0 the season reaches the equipment within the hour, which brings most of these buildings a little closer. None of those 35 has solar panels, a gas water heater alone, or a heat pump without measured values.

Many of these studies helped to find the rules, so the counts show how well the rules describe them. How well they predict is in [a test with fifteen buildings](validation.md#fifteen-buildings-cep-calculated-first): 13 are within 3 % of their file.
