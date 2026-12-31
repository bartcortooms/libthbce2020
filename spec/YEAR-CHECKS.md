# How the years were checked

[YEAR.md](YEAR.md) says how to join the components into a year. This page has the tests of those years, what they do not show, and results that look odd. You do not need it to build a program.

Agents and programs share the components and the order of the steps. **So agreement shows that the parts fit, not that a reading is right.** No result has been compared with the official engine.

## The Bbio

The results changed on 28 December 2026: the direct sun gives more daylight, because its height counts in degrees (reading `unit-of-the-sun-height-in-the-illuminance` of sun-and-sky-on-a-surface). The Bbio went from 68.705 to 68.745. `year.py` and the Rust program agree on the new year to less than a thousandth of what is allowed.

They also changed on 23 December 2026, when an audit brought several choices back to the printed text: the Bbio went from 68.690 to 68.705. Two programs, in Python and in Rust, agree on the new year to 1e-13 points. The other tests below were made with the version before it, and their figures are those of that version.

- **The formulas.** 37 of the 38 components in this year also exist as programs that were written from the component alone. With those in place of the formulas of `year.py`, the year gives the same Bbio to 1e-13 points and the same season dates. group-heat-balance has no such program for the whole component.
- **The arithmetic.** `year.py --exact 300` repeats the calculations of 300 hours in exact arithmetic. None of the 23,464 results lies further from the exact one than 6e-12. That takes a minute and a half.
- **The joining.** `year.py --links` follows every `from` in the components through the whole year: 249 links to inputs and states (on 24 December 2026) each hold the value that their link names, of the right run and the right hour. It cannot follow the needs into the months, nor anything that comes from the timetables or the weather.
- **Built again from YEAR.md.** A second AI agent that had only YEAR.md, FORMAT.md, the components and the three data files, but neither `year.py` nor `expected.json`, wrote the year anew. The Bbio agrees to 3e-14 points, with the same changes of season and the same first open window, and the hourly needs of days 36 and 199 to 4e-9 W. It had to guess, and three guesses mattered: the slope of the thermal bridges, the height of the overhang, and whether the overhang shades the south wall. Another guess would have moved the Bbio by up to 1.8 points. YEAR.md and `house.json` now state them. A third agent then built the year from the corrected text, without results or programs, and got the same Bbio to 1e-13 points.
- **Another program.** The same `year.py`, given this house with other weather and the official timetables, which are not in this repository, was compared with the library in `src/`. The library used other readings than ours in two places at that time: `nights-and-absences=every-occupied-hour` of window-opening and `unit-of-the-sun-height-in-the-illuminance=degrees` of sun-and-sky-on-a-surface. With those two in both, and half of the warm gap, which comfort-gaps now chooses too, the Bbio is 53.863104 here and 53.863103 there. The library cannot take the timetables of `scenarios.json`, because its own are fixed in the code. So no test repeats this. Since 28 December we also take the degrees, for the reason in the component.
- **Not shown.** One house in one invented year. The order of the hour has not been compared with an official example, because we know of none.

We then planted 14 faults in the joining. `expected.json` notices 12:

| Fault | The expected results | `--links` |
| --- | --- | --- |
| Both old operative temperatures replaced at once | Bbio +0.046, end of heating | Notices |
| Mass temperature passed on from the run without power | All of it | Notices |
| Temperatures passed on from the run without power, fourth run left out | All of it | Notices |
| Gaps to comfort from the run with convective power | Bbio −0.65, both dates of heating | Notices |
| Air through the windows with the shutters of the hour before | Bbio +0.010, day 199 | Notices |
| Mean air temperature passed on instead of that at the end | Bbio −0.029, every day | Notices |
| Air drawn out with the humidity of outdoors | Bbio +0.002, every day | Notices |
| Months of the timetables instead of the calendar | The months only | No |
| Seasons decided one hour early | Bbio −0.047, end of heating. No single day | No |
| Timetables read by the hour in UTC | Bbio +0.022, every day | No |
| Last 25 hours of the year in the last week of December | Bbio −0.12, December | No |
| Sun of the hour before | The year stops: a component refuses sun from below the horizon | No |
| **Seasons decided from the needs after the season** | **Missed: nothing changes in this house** | Notices, from day 115 on |
| **First hour of each day with the running mean of the day before** | **Missed: nothing changes in this house** | Notices |

## Energy use and summer comfort

**The results changed on 28 December 2026** with the daylight, as in the Bbio. The DH went from 476.058 to 461.331 °C·h, and the Cep from 81.268 to 81.188 and from 55.002 to 54.921. Heating rises and lamps and the lump sum for cooling fall. Only the Rust program calculated the new results of these years and of the four more homes. With the old reading it still gives all the old results and states, so nothing else changed. The odd results and the counts below are those of the version before.

**They changed on 24 December 2026,** when 23 choices were corrected (see the [journal](JOURNAL.md)). The DH went from 487.667 to 476.058 °C·h, the Cep from 81.397 to 81.268 and from 55.130 to 55.002. In the same night another AI agent built all six years, those of `cooled` and `buffer` too, from this folder with the results and the programs removed. Its first results agree with these to 1e-12, except for `buffer`. There it had let the losses of the tank warm the rooms twice. It found that by itself, by listing the source of every input, and its corrected result agrees as well. It calculated with the unrounded `DH` where our data have it to one decimal, which makes up to 0.0005 in the Cep. What follows was tested with the version before.

**How far to trust them.** Two programs, written apart from each other, gave the same Cep, the same DH and the same hours to rounding. This shows that the parts fit, not that a reading or a rule of ours is right. For the `DH` of the energy house one of them let the heating restart, which the reading `other-calculations` of restart-of-heating excludes. With the readings of 23 December that gave 496.712 instead of 496.699.

On 23 December 2026 an AI agent built the first four years again from this folder alone, with the results and the programs removed. Every total agreed to rounding. It had to guess in about ten places and guessed as we do. YEAR.md, the data and [`given.json`](year/given.json) now answer those questions. The agent of 24 December worked from the text with those answers.

Not shown: one invented house in one invented year. No published Cep or DH has been compared.

**Our rules matter little here, some readings a lot.** One change at a time, those of the Cep with an earlier version of the components:

| Another choice | Changes |
| --- | --- |
| The generators follow the season at 9 h at once | Cep −0.018 and −0.017 |
| Operative temperatures from the run `real-power` | Cep +0.079 in both runs |
| A tank that starts at 20 °C instead of 50 | Cep +0.146 and +0.053 |
| `nights-and-absences` of window-opening: `shut` | DH +598 |
| `cooling-season-in-summer-comfort` of season-of-the-day: `never` | DH +9 |
| `same-as-the-comfort-indicators` of summer-comfort-limit: `sheet-4-5` | DH −282 |

## Four more homes

**The results of `flats` changed on 31 December 2026.** Its file took `Pocc`, the share of the windows that people can reach, from the house: 0.5. Figure 34 (p. 195) gives 0.7 for flats. The windows open further: the two `DH` went from 506.831 and 858.110 to 504.759 and 825.090 °C·h, and the Cep from 88.714 to 88.877. What the table and the text below say of `flats` was measured before that.

**What looks odd, and why**

| What | Where it comes from | The other choice gives |
| --- | --- | --- |
| `cooled`: the windows stay shut during the whole cooling season, though 47 % of the cold is made while it is cooler outdoors than in the rooms (`theta_i_mean` of the run `real-power`) | Page 255 says it in words, and no equation has it. Our choice: `cooled-groups` of window-opening, doubt medium | Windows open as in the equations: Cep +0.604 |
| `cooled`: the fans run at 90 W in every hour of a restart, in 216 hours without any need | The page is clear: high speed is imposed in a restart (pp. 524 and 525). No doubt | Those hours count for 0.45 of the Cep |
| `cooled`: 193 of these hours are restarts of the heating, some of them in warm weather | Our choice: `limit-for-the-fixed-hours` of restart-of-heating, doubt medium | No restart above 15 °C outdoors: Cep −0.181 |
| `cooled`: on day 183 the windows shut at 9 h, and the cooling starts on the next day in UTC | Page 88 changes the season of the group at 9 h, p. 554 that of the equipment in the first hour of a day. Our choice: `hour-of-the-change` of season-of-a-generation, doubt high. That the windows follow the group is part of `cooled-groups` | Equipment at 9 h: Cep +0.011. Windows with the equipment: −0.059 |
| `buffer`: the tank gives nothing in the 904 hours of a restart | A tank needs a cascade (p. 673), whose last heater does not count in a restart (p. 670). Our choice for a single heater: `only-heater-in-a-restart` of heat-of-several-heaters, doubt high | It counts: Cep +1.531 |
| `buffer`: heat is owed for hours while the tank is warm | All draws of an hour come before the heat pump warms the tank, so an hour gives at most its content: about 7 kWh, and often less because its lowest zone is still cool. After an absence the rooms ask for more | |
| `buffer`: the heat pump warms the tank all summer, 80 kWh of electricity | Our choice: `days-without-hot-water` of tank-thermostat, doubt medium | Switched off: Cep −1.764, before the lower `DH` |
| `flats`: the second group is heated for 1713 hours, with 2292 of its 5013 kWh, outside its own heating season. That season ends on day 141 and never comes back | The network cannot be shut off for one group, so the season of the first group holds for both (Eqs. 839 and 840). The second group then never gets cold enough for a season of its own (Eq. 81). See `autumn-in-a-group-heated-by-others` of season-running-sums | Networks that can be shut off (data): its season comes back on day 260, Cep −0.572. Windows and shutters that follow the generation: −0.034 |
| `flats`: heat is owed in 812 hours, up to 73 kWh, while the second heat pump rests | In a restart the last heater of a cascade does not count (p. 670). 478 of these hours belong to a restart. After an absence the rooms ask for 35 kWh in one hour, and the first heat pump has less than 7 kW | The last heater counts: Cep +1.824 |
| `flats`: the first heat pump warms the tank in every hour of the year | The loop loses 1547 kWh, against 4360 kWh that the flats ask for. It always runs (p. 1080), and 5 K is all that its water cools (Eq. 1742) | |
| `flats`: the two heat pumps use electricity in the season without giving heat to the rooms | A heater that is called without a demand draws its power at rest. Our choice: `heater-without-demand` of demand-on-one-of-several-heaters | Not calculated without a demand: Cep −1.251 |
| `flats`: 40 % of the losses of the tank and of the loop indoors warm nobody | recovered-losses counts 60 % of them for the rooms, as in the other homes | |
| `stove`: the radiators rest for two hours while the stove still owes heat | After an absence the rooms ask for 18.7 kW in one hour, and stove and radiators have 11.5 kW together. They are two generations, so each makes up only for its own share, 68.5 % and 31.5 % | |
| `stove`: the fan and the losses of the stove warm nobody, though it stands in the room | The page prints 0 (Eq. 1235, p. 747). Our choice: `heat-of-the-fan` of wood-stove, doubt medium | The electricity warms the room: Cep −0.720. The losses too: −3.941 |
| `stove`: heating stops in spring on day 158, ten days later than in `element` | It stops when the mean need of four weeks falls to 2 Wh/m² (Eq. 78, p. 88, and Table 8, p. 82). At 9 h of day 148 it is 1.880 in `element` and 2.138 here: 17.4 kWh more in the four weeks, all of it between 1 h and 6 h, when the rooms warm up after the night. A stove has a variation in space of 0.9 K (Table 83, p. 514), so with the radiators it is 0.68 K, against 0.2 K. On day 156 the mean is still 2.0021. No choice of ours | With the variations of `element`, in space and in time, it stops on day 147 |
| `stove`: the pipes of the collectors warm the house only while the pump runs | Our choice: `losses-while-the-pump-stands-still` of solar-loop | As printed, in every hour: Cep −0.900 with the same `DH`, and the `DH` +6.114 |
| `stove`: the tank reaches 90 °C and sheds heat, 0.5 kWh in 3 hours, and 16 kWh in its summer year. In hot weather the pump then runs every second hour | The pump stops for an hour that starts at 90 °C, not in the middle of one. Our choice: `tank-at-its-highest-temperature` of solar-loop, doubt medium | The pump never stops for this: Cep +0.000, `DH` +1.296 |
| `stove`: the inverter gives on average 0.89 of what the panels make, and not the 0.96 of its label | Below a fifth of its power its efficiency falls to 0 in a straight line. 19 % of the electricity of the panels comes in such hours | |

The tank of `buffer` costs more than the heat that it loses: the heat pump works for water of 55 °C and not for the 25 to 50 °C of the radiators.

**How far to trust them.** Each home was calculated by the Rust program and by an AI agent that had only this folder, without programs or results of the new home. For `cooled`, 536 results of each of the 8760 hours agree within 4e-11. For `buffer` the two first differed: the Rust program had left out the cascade, and the agent had read it in the components. Then 538 of 541 results agree within 2e-10, with one and the same Cep. The other three are what the thermostat of the tank asks in hours in which the tank is not called, where one program kept it and the other wrote 0. Without the cascade both had found 93.466 on their own. In both homes the heat of the year balances to less than 0.001 Wh. As before, this shows that the parts fit, not that a reading is right. The option for the switched-off tank (−1.764) was calculated by the agent alone, and those for the hour of the change by the Rust program alone.

For `flats` both programs were finished before either saw the other. They found 88.503 and 89.201, and one thing made the whole difference: the water that comes back from the loop into the tank. The components wanted the mixture of Eq. 1951, and none gave the flow. The Rust program had taken cold water, against that reading, and the agent had derived the flow from the losses and said that this was its least sure guess. Its year with cold water agrees with the Rust program in 1012 results of each hour within 4e-11, and so does the summer year. This part was found blind. Since then hot-water-pipes-between-groups gives the mixture as the agent had derived it, and both programs have 88.996 and the two `DH` with the components as they are now. That flow was not found blind. The only other difference is what a heat pump could give in hours in which it is not called: one program keeps it and the other writes 0.

Over the year of `flats` the heat asked, lost, given and owed balances to less than 0.001 Wh, for the pipes of each group, the shared pipes, the loop and the tank. The shares of the groups add up to the whole, for the electricity too. The air of the hall is the exception: a group loses it at its mean temperature of the hour and the hall takes it at the end (p. 134), which makes 4 kWh in the year. The −0.034, the +1.824 and the summer rule were calculated by one program alone.

The second group of `flats` has almost twice the `DH` of the first. Its windows all face west, and no air crosses its flats. The first has windows in the south and the north, and its flats are crossed. That fits, but we did not calculate how much each difference does.

In `stove` the sun gives the tank 1499 kWh in the year and the element 324 kWh. Hot water takes 1317 kWh, the losses 507 kWh. The pump uses 92 kWh. The panels make 2222 kWh, of which the home uses 765 kWh itself. That lowers the Cep by 17.6. The Cep is still above that of `element`, whose rooms are warmed by a heat pump. The heating of `stove` counts for 74.1 of its Cep, and that of `element` for 31.8.

For `stove` both programs were finished before either saw the other, and their first results were the same: one Cep and one `DH` to 13 digits, and more than 1150 results in each of the 8760 hours of both years within 1e-8. Nothing had to be explained. This is weaker than it sounds. The house file had told both which emitter belongs to which generation, which amounts are added in which order, that the generation for hot water has two heaters, and the 55 °C of the tank. Both also wrote down the same gaps in the texts, among them that no field gives the shares of the stove twice. The components say it now. With the need of all emitters for each network, a program gives a Cep of 188.80 and no error. The heat of the rooms balances to less than 0.001 Wh over the year, and that of the tank in every hour but the three in which it sheds heat. The four options of `stove` in the table were calculated by both programs.

Not tested by these homes: heat and cold asked in the same hour, and cold that stays owed. Neither happens here. Groups in two zones and light in common parts are not tested either. A sunspace and automatic shutters are in [a house of `year/buildings`](YEAR.md#a-house-with-a-sunspace-and-automatic-shutters), which only one program has calculated.
