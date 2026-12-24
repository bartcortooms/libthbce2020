# How the components make a year

A component is one calculation. This page joins them: what an hour does, what happens once a day, what the next hour receives, and how to test a whole year. It covers one house with one zone and one group: first its Bbio, then its [energy use](#the-year-of-energy-use-and-its-cep) (Th-C, the Cep) and its [summer comfort](#the-year-of-summer-comfort-and-its-dh) (Th-D, the DH). Last comes [what a builder still has to decide](#what-a-builder-still-has-to-decide). Cooling equipment, a tank for the heating, a second group, a wood stove and the sun on the roof come in [four more homes](#four-more-homes). Buffer spaces and automatic blinds are not in it.

[`tools/year.py`](tools/year.py) does what this page says for the Bbio. It reads the formulas from `components/` and holds none of its own, and takes about 12 seconds for a year:

```sh
python3 spec/tools/year.py             # the needs per month, the seasons and the Bbio
python3 spec/tools/year.py --day 199   # one day, hour by hour
python3 spec/tools/year.py --reading window-opening.nights-and-absences=every-occupied-hour
```

The last line gives the same year with another option of a reading, and the difference. An option that has no formula of its own is refused, with what the component says about it.

**Ours** marks a rule that we found on no page.

## One hour

The text gives this order nowhere as a whole. It follows from what each calculation needs, and from the `from` of its inputs. Whatever would make a circle takes a value of the hour before. [`year/order.yaml`](year/order.yaml) holds the same order for a program, see [the order as data](#the-order-as-data).

1. **The clock.** legal-time gives the day, the legal hour and the place in the timetables.
2. **At 9 h legal time only,** before the hour that starts then: the seasons, see below.
3. **The people.** zone-schedules, occupancy-for-shutters and occupants-and-internal-gains.
4. **The weather.** outdoor-climate. In the first hour of a day in UTC also running-mean-outdoor-temperature, from the 24 hours of the day before. Then yesterdays-highest-temperature.
5. **Every wall, thermal bridge and window.** sun-and-sky-on-a-surface, shading-by-horizon, shading-by-masks. Then opaque-walls and thermal-bridges.
6. **Every window.** shutter-closing, glare-protection-of-a-window if it has a screen against glare, window-heat-and-light, window-opening. Then all windows together: window-airflow, group-windows and artificial-lighting.
7. **The air.** bbio-ventilation-flows, bbio-ventilation, zone-air-balance, air-entering-a-group. In the first hour also zone-wind-leaks, before zone-air-balance.

   air-entering-a-group gets four flows in this house. `hall` and `group` are left out, because a zone with one group has no hall (component imaginary-hall). Its `q_m_hall` is then 0 but for rounding.

   | `origin` | `q_m` | `theta_o` and `omega_o` |
   | --- | --- | --- |
   | `leaks` | `q_m_neuf_def` of zone-air-balance | Not used |
   | `inlets` | `q_m_neuf_EA` of zone-air-balance. It is 0 here because this house has no inlets. Inlets do count in the Bbio (`inlets-of-the-project` of bbio-ventilation): 120 m³/h would give 76.2 points | `theta_ext` and not used |
   | `windows` | `Qma_j` of window-airflow | Not used |
   | `system` | `q_m_spec_souffle` of bbio-ventilation | `T_air_souffle` and `omega_air_souffle` |
8. **The temperatures.** group-exchanges, then group-gains and group-heat-balance four times:

   | Run | Power of the emitters | What uses it |
   | --- | --- | --- |
   | `without-power` | None | comfort-gaps (the mean operative temperature) and heating-and-cooling-need |
   | `convective-power` | 10 W/m² × `A_gr`, all to the air: `phi_sys_conv` | heating-and-cooling-need |
   | `radiant-power` | 10 W/m² × `A_gr`, all radiant: `phi_sys_rad` | heating-and-cooling-need |
   | `real-power` | What heating-and-cooling-need found | The next hour. Nothing else |

   group-gains gets the `phi_sys_rad` of the same run, so 0 in the first two. All four start from the same mass temperature. The first three are on p. 319. The fourth is ours: heating-and-cooling-need already gives the same temperatures.
9. **The water.** water-balance-of-a-group, after heating and cooling (p. 548).
10. **Only now the state is replaced,** all of it together.

`how_often` of every component says when it runs. Four run only once in this house:

- reference-area, before the first hour. bbio-ventilation-flows takes `SREF_gr` from it.
- weekly-occupied-hours, before the first hour.
- window-factors, before the first hour, for each window. Its `how_often` is `hour`, but without a venetian blind once is enough. Its input `gamma_p_b` then has no effect: give 0.
- zone-wind-leaks, at step 7 of the first hour. It takes areas from opaque-walls and group-windows, and `i_hebergement` from zone-schedules, which do not change either.

The floor above the crawl space sees no sun and no sky: opaque-walls gets 0 for its irradiances and its `Q_er_k` (its how_to_use).

## What the next hour receives

Windows, fans, leaks and water all want the values from the end of the hour before. If one of them is replaced too early, the calculation still runs and is a little wrong.

| State | Is | Before the first hour | Where that comes from |
| --- | --- | --- | --- |
| `theta_i_fin` | `theta_i_end` of the run `real-power` | 19 °C | Table 19, p. 119, which says it for the sheet on buffer spaces. That it holds here is ours: reading `first-hour` of zone-air-balance |
| `theta_mq_previous` | `theta_mq_end` of that run | 18 °C | The notes on pp. 317 and 318 give it for slower masses. That it holds here is ours: reading `first-hour` of group-heat-balance |
| `theta_op_1` | `theta_op_end` of that run | 19 °C | Ours, equal to the air. The readings `first-hour` of window-opening and yesterdays-highest-temperature ask for the first known temperature |
| `theta_op_2` | `theta_op_1` of the hour before | 19 °C | The same |
| `omega_i_fin` | `omega_i_end` of the water balance | `we` of the first hour | Ours: reading `first-hour` of water-balance-of-a-group |
| `Rouv_op_man_1`, `Rouv_op_auto_1`, `Rouv_b_1` | Each window's own `Rouv_op_man`, `Rouv_op_auto` and `Rouv_b` | 0, shut | Ours: reading `first-hour` of window-opening |
| `theta_rm_fin`, `branche_man_1`, `branche_auto_1` | `theta_rm_end` of the run `real-power`, and each window's own `branche_man` and `branche_auto` | 19 °C and 0 | Only options use them: `start` of moment-that-the-thermostat-sees in heating-and-cooling-need, and `whole-loop` of path-between-the-branches in window-opening |
| `Topjmax_previous`, `Topj_1_max_previous` | `Topjmax`, `Topj_1_max` | 0 °C | Reading `first-hour` of yesterdays-highest-temperature, and the note on p. 187 for the day before |

The air starts warmer than the mass. No component explains why, because the two numbers come from two sheets.

The link of `theta_op_1` and `theta_op_2` goes to `theta` of heating-and-cooling-need, in every calculation. In the Bbio that is `theta_op_end` of the run `real-power`, because the conventional emitter has no variations. With equipment it is not: take `theta`, its element for `theta_op_end` and not the one for the mean.

## Once a day

**In the first hour of a day in UTC** the running mean takes the 24 values `T_e` of the day before and the running mean of that day. On day 1 it is 0 (reading `first-hour-or-first-day` of running-mean-outdoor-temperature). It holds for 24 hours. The highest temperature of the day changes hands at the same moment, inside yesterdays-highest-temperature.

**At 9 h legal time,** which is 8 h UTC in winter and 7 h in summer (pp. 88 and 92), for the group:

1. season-day-totals closes the day that ran from nine to nine. It takes the gaps of comfort-gaps, and the needs *before* the season, `Q_sys_ch_brut` and `Q_sys_fr_brut`.
2. season-running-sums takes the last 29 such days, the newest first.
3. season-of-the-day decides whether the group may be heated and cooled until 9 h the next day.
4. season-dates notes the days on which that changed.

A sum that [rounding](#rounding) left just below 0 becomes 0 before step 3.

The first day of nine to nine starts at 9 h on day 1. At that moment no day has ended: leave out season-day-totals, and give season-running-sums an empty list of days. The other steps run as usual. On day 2 the list has one day, and from day 30 on 29. Before 9 h on day 1 nothing has been decided: the hours take the values of day 1, which are heating allowed, cooling not, season 3 (how_to_use of season-of-the-day). All sums start at 0. The last day never ends and enters nothing.

"At 9 h" is before the hour with `Hleg_deb` = 9. In this calculation the permission that the generators give (`Aut_ch_eff`) is that of the group (`Aut_ch_pro`). In the list of days, a day has the permission that was decided at the 9 h that opened it.

## Once a month and once a year

`IMOIS` of legal-time says in which month an hour counts. It is the calendar month in UTC, not the month `m` of the timetables. monthly-needs-of-a-group takes `Q_sys_ch` and `Q_sys_fr`, the needs *after* the season, and `C_ECL_GR`. Then bbio-of-a-group and bbio-of-a-zone-or-building.

The last 25 hours of the year have no week in the timetables. They take week 1 of January. That is ours: reading `last-day-of-the-year` of zone-schedules.

## A year to test with

[`year/`](year) holds one house. **Everything in it is invented:** the house, the weather and the timetables. It contains no regulatory weather and none of the official timetables (the workbook of p. 1409), so its Bbio says nothing about a real house.

| File | Holds |
| --- | --- |
| [`house.json`](year/house.json) | Every other input that no component calculates, see below |
| [`scenarios.json`](year/scenarios.json) | Timetables and setpoints, in the same form as the official ones. `t_ch` is the heat of appliances, not of heating, and `t_w` the moisture |
| [`weather.json`](year/weather.json) | Formulas for the weather of hour 1 to 8760, in the notation of [FORMAT.md](FORMAT.md). The results are rounded, so that every program starts from the same numbers. Check yours against `T_e` in the days below |
| [`expected.json`](year/expected.json) | The results: the year, each month, the dates of the seasons, and five days hour by hour |

The parts of `house.json`:

| Part | Holds |
| --- | --- |
| `house` | The zone and its only group |
| `walls`, `bridges`, `windows` | One entry each. `every_wall`, `every_bridge` and `every_window` hold for all of that kind |
| `not_there` | Values that say that something is absent, such as trees. They are not free to choose: a fin or trees with a height change the result |
| `bbio` | What the Bbio fixes |
| `without_effect` | Values that a component wants although nothing here uses them. Any other admissible value gives the same result in this house |

[`given.json`](year/given.json) lists the inputs that neither a link nor these files give, for this year and those below, each with its value or the rule for it. **No year can be joined without it.** [Which value counts](#which-value-counts) says what to do when a value stands in several places.

- **Overhang.** Only the south window has one, 0.5 m deep and level with the top of the window (`d_hp` = 0). It does not shade the south wall or a thermal bridge. That is a choice for this house and not a rule.
- **Thermal bridges** are vertical (`beta` = 90), also those of the roof and the floor.
- All four windows can open.
- One number for an input that has `per`, such as `S_f_c_v_k` or `i_clim`, holds for every element.
- A key without a letter at the end, such as `alpha`, `beta` or `d_hm`, is the input of sun-and-sky-on-a-surface, shading-by-horizon and shading-by-masks. `beta_k` and `beta_b` go there as `beta` too, and `alpha_b` as `alpha`.

`tools/year.py --house` checks this file: it leaves out and changes each value in turn. The year needs every value, and those in `without_effect` change nothing. Some facts in the other parts change nothing either, because the Bbio does not use them (the solar factors under conditions e, all names that end in `_e` and `S_f_e_k`, `S_f_e_l`), or because this house has no use for them (the size of a window without overhang or fins).

In this year heating stops twice and starts twice, and cooling starts once and stops once. Each change holds from 9 h legal time on that day:

| Day | Heating | Cooling |
| --- | --- | --- |
| 1 | On | Off |
| 112 | Off | Off |
| 124 | Off | On |
| 126 | On | On |
| 133 | Off | On |
| 246 | Off | Off |
| 292 | On | Off |

season-dates keeps only the last change of each kind, so days 112 and 126 are in none of its results. `changes_of_season` in `expected.json` has them all. Windows open from day 124 on, and the shutters move. The five days are:

| Day | What it shows |
| --- | --- |
| 1 | The first values |
| 36 | Heating with reduced setpoints at night and in an empty house |
| 133 | The last heating, open windows, and the season that changes at 9 h |
| 199 | Cooling, open windows and shutters against the sun |
| 292 | Heating is allowed again at 9 h |

**What the numbers in `expected.json` mean.** A day is the day `j` in UTC, 1 to 365, so hour 1 of day 36 is hour 841 of the year. `Q_sys_ch` and `Q_sys_fr` are the needs of the group after the season, in Wh for the hour (the same number as the mean power in W). Cooling is negative or 0 there. In the months and the year it is positive, in kWh/m². `first_hour_with_a_window_open` is the first hour of the year in which `Rouv_b` of window-opening is above 0 for any window. Here it is hour 2968: hour 16 of day 124.

### What to compare

**The hours of a day: start from the state that the file gives for it.** Do not compare them in one run through the year. When windows open, the calculation magnifies tiny differences: a window opens at a certain temperature, and the opening changes the temperature. We calculated the year again with outdoor air one billionth of a degree warmer. Before the first window opened the hours never differed by more than 1e-9 K. After that they differed by up to 1e-5 K, and in the same house with other timetables by up to 0.04 K. So two correct programs can disagree on a summer hour, while each day from a given state agrees closely.

| Compare | Allow |
| --- | --- |
| Hours of a day, from its given state, seasons and running mean | 1e-6 in the unit of each column, 1e-3 W for the needs |
| Hours in a run through the year | The same for days 1 and 36. Do not compare later days |
| Needs per month and per year, and Bbio | 1e-5 kWh/m² or points |
| All changes of season with their dates, first hour with a window open | Equal |

These limits suit a program in double precision that finds the pressure of zone-air-balance to 1e-9 Pa. We added a random error of up to 1e-9 to every result of every component, three times: the Bbio moved by at most 3e-7 points and the needs of a day by 6e-5 W.

**A program that uses the whole accuracy of each component is not close enough for a year.** With errors that large (1e-9 almost everywhere, but 1e-6 in zone-air-balance) single summer hours differed by up to 2 K, the Bbio by up to 0.008 points, and in two of four trials the season dates changed. The needs of a day from its given state moved by up to 0.03 W.

**Before the totals, compare the counts.** [`checks.json`](year/checks.json) has about twenty numbers for each year: hours of heating, of cooling and of open windows, hours of a restart, heat asked, given and owed, starts of a tank, and what goes into a tank and comes out. A wrong source seldom stops a program. The total stays plausible and every balance closes, but one of these numbers moves. An outsider's first year of `cooled` was 0.60 too high, and only such counts showed it. Two programs written apart from each other give all of them.

### How far to trust it

The results changed on 23 December 2026, when an audit brought several choices back to the printed text: the Bbio went from 68.690 to 68.705. Two programs, in Python and in Rust, agree on the new year to 1e-13 points. The other tests below were made with the version before it, and their figures are those of that version.

- **The formulas.** 37 of the 38 components in this year also exist as programs that were written from the component alone. With those in place of the formulas of `year.py`, the year gives the same Bbio to 1e-13 points and the same season dates. group-heat-balance has no such program for the whole component.
- **The arithmetic.** `year.py --exact 300` repeats the calculations of 300 hours in exact arithmetic. None of the 23,464 results lies further from the exact one than 6e-12. That takes a minute and a half.
- **The joining.** `year.py --links` follows every `from` in the components through the whole year: 242 inputs and states each hold the value that their link names, of the right run and the right hour. It cannot follow the needs into the months, nor anything that comes from the timetables or the weather.
- **Built again from this page.** A second AI agent that had only this page, FORMAT.md, the components and the three data files, but neither `year.py` nor `expected.json`, wrote the year anew. The Bbio agrees to 3e-14 points, with the same changes of season and the same first open window, and the hourly needs of days 36 and 199 to 4e-9 W. It had to guess, and three guesses mattered: the slope of the thermal bridges, the height of the overhang, and whether the overhang shades the south wall. Another guess would have moved the Bbio by up to 1.8 points. This page and `house.json` now state them. A third agent then built the year from the corrected text, without results or programs, and got the same Bbio to 1e-13 points.
- **Another program.** The same `year.py`, given this house with other weather and the official timetables, which are not in this repository, was compared with the library in `src/`. The library uses other readings in two places: `nights-and-absences=every-occupied-hour` of window-opening and `unit-of-the-sun-height-in-the-illuminance=degrees` of sun-and-sky-on-a-surface. With those two in both, and half of the warm gap, which comfort-gaps now chooses too, the Bbio is 53.863104 here and 53.863103 there. The library cannot take the timetables of `scenarios.json`, because its own are fixed in the code. So no test repeats this.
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

## The year of energy use and its Cep

The same house with equipment, in the calculation Th-C: extract ventilation with air inlets, water radiators on an electric heat pump on outdoor air, and a tank for hot water. In run `element` an electric element heats the tank, in run `heat-pump` a second heat pump does. There is no cooling, no backup heater and no solar panel.

This part and the next say only what differs from the Bbio above. The formulas, pages and first values are in the components. [`tools/rust/`](tools/rust) calculates both years, `year.py` does not. [Four more homes](#four-more-homes) follow below: one with cooling, one with a tank for the heating, a small block of flats, and a house with a pellet stove, a solar water heater and solar panels.

### Before the first hour

1. reference-area, equivalent-emitter-of-a-group and hot-water-taps. The emitter replaces the conventional one of the Bbio.
2. heat-pump-performance-table and heat-pump-part-load-data for the heating.
3. Run `heat-pump` only: heat-pump-water-heater-data, and from its results the two components of step 2 once more, for the hot water.
4. setpoint-of-a-tank for the tank of hot water, and in the home `buffer` below also for the tank of the heating.
5. legal-time and zone-schedules for all 8760 hours, because restart-of-heating looks up to six hours ahead. After hour 8760 come hours 1 to 6 of the same year (**ours**).

### One hour

| Step | Components, in this order |
| --- | --- |
| First hour of a day in UTC, after the clock | season-of-a-generation for each of the two generations, then running-season-of-a-group. They take the decision that holds then, so that of 9 h the day before |
| 9 h legal time | The seasons, with `calculation` Th-C and `i_clim` 0, or 1 in `cooled` below. season-day-totals takes `Q_req_gen_ch` of demand-of-a-group-on-the-generators. In the list of days, `Aut_ch_eff` of the day that opened at 9 h on day j − 1 is the value set in the first hour in UTC of day j − 1. A decision of 9 h reaches the radiators in the first hour of the next day in UTC |
| 7. The air | extract-ventilation-of-a-dwelling in place of the two components of the Bbio. In air-entering-a-group `inlets` now carries air, and there is no `system` |
| 8. The temperatures | group-exchanges, restart-of-heating, the three trial runs, comfort-gaps, heating-and-cooling-need, the run `real-power` |
| 9. The water in the air | water-balance-of-a-group, then extract-fan |
| Heating | temperatures-of-the-heating-pipes, losses-of-the-heating-pipes, pipes-between-groups (one network, no length), demand-of-a-group-on-the-generators, generation-control, temperature-of-a-generation, heat-pump-air-source, heat-pump-at-full-load, heat-pump-in-an-hour, source-electricity-by-use, heat-pump-air-source-fans, generation-totals |
| Hot water | hot-water-needs, hot-water-pipes-of-a-group, generation-control, air-around-the-generation, tank-losses, then four times tank-draw and tank-zones, tank-thermostat, the heater, tank-zones (run `heating`), tank-totals, generation-totals |
| Last | recovered-losses, whose heat warms the rooms in the **next** hour (**ours**: otherwise the hour would need its own result). electricity-of-appliances, energy-use-of-a-zone-or-building, own-electricity-of-a-building |

Heating and hot water take nothing from each other within an hour, so their order has no effect. All their components run in every hour, also out of season. The generation for heating then has `en_service` 0 and is asked for nothing.

- **Operative temperatures.** Those that windows use later are those in `theta` of heating-and-cooling-need, with the variations of the emitter taken off. The seasons use the mean of the run `without-power`, through comfort-gaps. The run `real-power` gives them without that. In the list `temperature_kind` only `theta_op_mean` and `theta_op_end` are `operative`.
- **The four draws.** The first takes what is asked in this hour, each later one what the draw before it could not give, from the zones as that draw left them. In this house the first always suffices, so its results do not show an error here. `run.sh` therefore also calculates a tank of 100 L, whose heat must balance. What is missing after the fourth waits for the next hour. The losses count once, in the run `heating`.
- **The heater of the tank** is joule-generator in run `element`. In run `heat-pump` it is, in this order:
  1. heat-pump-air-source and tank-temperature-at-the-exchanger;
  2. heat-pump-at-full-load, with `theta_b_moy_ech` as `theta_aval`;
  3. exchanger-of-a-tank-heater, with that power as `P_max`;
  4. heat-pump-at-full-load again, with the `theta_aval` of step 3. Only this pass counts from here on;
  5. heat-pump-in-an-hour, source-electricity-by-use and heat-pump-air-source-fans.
- **Rounding** needs care here, more than anywhere else: see [the rules](#rounding).

**Once a year,** add up the eight results `W_elec_IMP` of own-electricity-of-a-building, each for its use. Then cooling-lump-sum and cep-of-a-building, with the areas of reference-area. The plugs do not count in the Cep.

**For each month,** energy-by-use-and-kind and monthly-needs-with-equipment take the sums of its hours, with the month `IMOIS` of legal-time. The lump sum for cooling belongs to the year alone (**ours**), so the twelve months and the lump sum make the year. The Rust program prints this table for every year of energy use, in the lines that begin with `month.`.

### The data and the results

Everything not named in [`house-cep.json`](year/house-cep.json) is that of the files above. It is invented too. Its part `house` holds what is calculated once, `heating` and `hot-water` what belongs to one of the two generations, and `element` or `heat-pump` what only that run has.

`DH`, the discomfort of the summer, is given there: 485.0. It comes from a summer year of this same house with its pipes and its tank: 485.042 with the electric element and 485.042 with the heat pump. The next part has another house, without them, and its DH is another one. Each degree-hour more adds 0.011 to the Cep.

[`expected-cep.json`](year/expected-cep.json) has the results in full, with the months and nine days hour by hour. In kWh/m² for the year:

| | `element` | `heat-pump` |
| --- | --- | --- |
| Heating | 13.846 | 13.861 |
| Cooling, lump sum | 0.646 | 0.646 |
| Hot water | 16.978 | 5.543 |
| Light | 2.088 | 2.088 |
| Fans | 1.387 | 1.387 |
| Pumps | 0.389 | 0.389 |
| Final energy | 35.334 | 23.914 |
| **Cep = Cep,nr** | **81.268** | **55.002** |

In both runs heating is switched off at 9 h on day 148, on at 159, off at 166 and on at 261. The radiators follow a day later. The first window opens in hour 1217.

`phi_recup_conv` and `phi_recup_rad` in the hours are what the **next** hour receives. In run `element` the columns of the second heat pump (`theta_aval_ecs`, `COP_pc_ecs`, `phi_rejet_ecs`) mean nothing.

Two things look wrong and are not faults of a program:

- **The rooms are warm before the heat is made.** heating-and-cooling-need knows no limit of the heat pump. After an absence it asks for 16.7 kW and the heat pump gives 5.7 kW. The rest is made in the hours after it.
- **The tank sometimes gives nothing for an hour.** It may cool to just below 53 °C, and a draw needs more than that. The water is drawn later. This happens in 3 hours with the element and in 182 with the heat pump.

### Four more homes

`cooled` and `buffer` are the house of run `element`, each with one other piece of equipment. `flats` is a small block of flats with two groups of rooms. `stove` is the house of run `element` with other equipment throughout, and without heating pipes. The four files hold only what differs from `house-cep.json`, in the same parts. `flats` also has a part for each group, and its `about` says how to read them. `cooling` holds the inputs of the heat pump in its run for cooling. [`expected-homes.json`](year/expected-homes.json) has the results, with the months and three or four days hour by hour. In `stove` the panels make part of the electricity. The table shows what is still imported.

| | `element` | `cooled` | `buffer` | `flats` | `stove` |
| --- | --- | --- | --- | --- | --- |
| Data | `house-cep.json` | [`house-cooled.json`](year/house-cooled.json) | [`house-buffer.json`](year/house-buffer.json) | [`house-flats.json`](year/house-flats.json) | [`house-stove.json`](year/house-stove.json) |
| What differs | | Fan coils, and the heat pump also cools | A tank of 200 L between the heat pump and the radiators, connected by pipes at its top and bottom | Four flats, 200 m². Two heat pumps for all, a loop for hot water with a tank of 400 L, one fan | Pellet stove, electric radiators, 4 m² of collectors and an element on a tank of 300 L, 2.4 kW of panels |
| Heating | 13.846 | 12.677 | 18.382 | 17.461 | 54.165, of which wood 38.801 |
| Cooling | 0.646 (lump sum) | 2.992 | 0.701 (lump sum) | 1.512 (lump sum) | 0.734 (lump sum) |
| Hot water | 16.978 | 16.979 | 16.979 | 14.342 | 3.228 |
| Light | 2.088 | 2.113 | 2.088 | 2.254 | 2.000 |
| Fans | 1.387 | 3.354 | 1.387 | 1.624 | 0.930 |
| Pumps | 0.389 | 0.446 | 0.376 | 1.501 | 0 |
| **Cep** | **81.268** | **88.692** | **91.800** | **88.996** | **89.989** |
| `DH` of its own summer year | 485.042 | 485.045 | 496.597 | 508.866 and 902.025 | 503.472 |

Cep,nr is the Cep in the first four. In `stove` it is 51.188, because it leaves out the wood.

**A link goes before a value in a house file,** as [everywhere](#which-value-counts). `house-cep.json` gives 0 for what its house does not have, and in another home a component may calculate it. The value then counts only in the runs that no link serves. `given_by_a_link` in the four files lists the values that no longer count, and `run.sh` checks the list. With 0 for the heat of the fans in `phi_vent_loc_vc` the Cep of `cooled` would be 0.66 higher.

**Arrangements.** `arrangements` in the house files lists the words of `only_with` ([FORMAT.md](FORMAT.md#links)) that are true of the house, of each generation and of the heater of the tank. The words of `house` hold for everything in it, also for a tank or a generation. A link whose word is not there is not followed, and the value comes from `not_there`. So recovered-losses takes no `phi_dec_vc_sto` here, although tank-totals calculates it: that is for tanks in the homes, and these losses are in `phi_vc_tot` already. Counted twice, they would give `buffer` a DH of 522.97 and a Cep of 90.003, not 496.60 and 91.800. In `flats` the two heat pumps have a list each, `heating` and `second`, and `generation` is for what they give together. The first heat pump heats rooms and also warms the tank, but `heats-rooms` is not in the list `hot-water`: there it would say that the tank heats rooms. A forgotten word does not always stop a program. Without `run-of-the-main-heater` the 0 of `not_there` takes the place of the heat of the heater and of the losses of the tank, and the Cep of `flats` is 168.24, not 88.996.

**The hour of `cooled`.** Before the year also equivalent-cooling-emitter-of-a-group, cooling-machine-performance-table and heat-pump-part-load-data for cooling. In the hour:

1. After the run `real-power`: fans-of-the-emitters, cooling-coils-of-the-emitters, water-balance-with-drying in place of water-balance-of-a-group, cooling-need-with-drying.
2. The heating pipes, then the same three components for the cooling pipes. demand-of-a-group-on-the-generators gets two networks.
3. Cooling first: demand-and-temperature-for-cooling, demand-on-a-machine-that-cools, heat-pump-air-source, heat-pump-at-full-load, heat-pump-in-an-hour. Then generation-control and the run for heating. heat-pump-air-source runs once for the machine, and both runs take its result.

The summer year has no cooling (`i_clim` 0), so it leaves all of this out.

**The hour of `buffer`,** after generation-control for the heating:

1. heating-water-at-a-tank, air-around-the-generation and tank-losses. heat-of-several-heaters tells in a first pass whether the tank is called at all.
2. tank-draw and tank-zones four times, in the runs `rooms-1` to `rooms-4`. Then tank-thermostat.
3. The heat pump in the five steps of [the hot water](#one-hour-1), with the zones after `rooms-4`.
4. tank-warmed-through-pipes, tank-zones in the run `heating`, tank-totals, heat-of-several-heaters, generation-totals.

A link that names `draw-4` or the run `hot-water` stands for `rooms-4` and `heating` here, as `meaning` says. The rounding rule for 55 °C holds for this tank too.

**The hour of `flats`.** What belongs to a group runs once for each group: walls, windows, light, people, temperatures, needs, seasons, restart, emitters, its own pipes and recovered-losses. The rest runs once.

1. zone-air-balance takes both groups. The group that gives air to the hall comes first, up to its run `real-power`. Then imaginary-hall, then the group that takes that air, with `hall` as a fourth origin in air-entering-a-group (p. 134).
2. The heating pipes of each group, pipes-between-groups and losses-of-the-shared-heating-pipes. The hot-water pipes of each group and hot-water-pipes-between-groups.
3. Hot water first. The tank as above, with `theta_entrant_prim_e` in place of the cold water, and heat-pump-hot-water-before-heating for the first heat pump. It takes `W_aux_0` of the same machine from the run for heating.
4. The rooms: heat-of-several-heaters in a first pass, to know whether the last heat pump counts. Then demand-on-one-of-several-heaters, heat-pump-at-full-load and heat-pump-in-an-hour for the first heat pump, with the time that the hot water leaves, and for the second (run `second/heating`) with what the first leaves over. A heat pump that is not called, or does not count, gives 0 for everything.
5. source-electricity-by-use for each heat pump. generation-totals once. demand-shares-of-a-generation and energy-of-a-generation-by-group for each use.

In its summer year the generation has a season if either group has one (**ours**).

**The hour of `stove`.** Before the year: emitter-shares-with-a-stove, then equivalent-emitter-of-a-group with four emitters: the stove in the day rooms and again in the night rooms, the radiators in the night rooms, and that of the bathroom. setpoint-of-a-backup and passes-of-a-tank take the place of setpoint-of-a-tank. There are three generations: stove, radiators and hot water. In the hour:

1. After extract-fan: pipes-between-groups for the stove and for the radiators, each with the need of its own emitters. demand-of-a-group-on-the-generators once, with both.
2. For the stove and then for the radiators: generation-control, temperature-of-a-generation, wood-stove or joule-generator, heat-of-several-heaters, generation-totals. Neither helps the other.
3. The sun on the plane of the collectors and on that of the panels: sun-and-sky-on-a-surface, shading-by-horizon, shading-by-masks.
4. The hot water as above, up to the four draws. Then tank-temperature-at-the-exchanger, solar-loop, tank-zones in the run `base` with the heat of the sun and the losses, tank-thermostat-of-a-backup, joule-generator, tank-zones in the run `heating` with the element, tank-totals, generation-totals. The sun comes first, so the element makes only what is still missing.
5. recovered-losses, electricity-of-appliances, energy-use-of-a-zone-or-building, solar-panels, solar-inverter, own-electricity-of-a-building. The wood is not reduced by the electricity of the panels.

After the year also wood-by-heater-and-fuel and own-electricity-by-month, and energy-by-use-and-kind a second time, for what the home uses with that of its panels. The rounding rule for 55 °C holds after the run `heating` only, not after `base`. In the summer year the stove and the radiators have the season of the group and the hot water has none, as in the other homes.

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

Not tested by these homes: heat and cold asked in the same hour, and cold that stays owed. Neither happens here. Groups in two zones and light in common parts are not tested either.

## The year of summer comfort and its DH

The same house in the calculation Th-D: the ventilation of the energy year, electric radiant panels, and hot water from taps without a tank in the rooms. There is no cooling and no ceiling fan. The weather is that of `weather.json` with an invented hot spell. The result is DH, the degree-hours of discomfort.

**Before the first hour:** reference-area, equivalent-emitter-of-a-group and hot-water-taps. Then the clock, running-mean-outdoor-temperature and outdoor-climate for all 8760 hours, and adaptive-comfort-period, which needs later days to decide about earlier ones. The running mean starts again at 0 for the year itself.

| Step | What differs from the Bbio |
| --- | --- |
| 2. The seasons | `calculation` is Th-D and `i_clim` 0. The group has a cooling season all the same, for its shutters and windows (reading cooling-season-in-summer-comfort). season-day-totals takes the needs of demand-of-a-group-on-the-generators. running-season-of-a-group follows at once, at 9 h, and gets no generation. It also runs in the first hour of the year, with the values of day 1 |
| 4. The weather | After outdoor-climate: summer-comfort-limit, **before the windows**, because window-opening needs it |
| 7. The air | As in the energy year |
| 8. The temperatures | After group-exchanges: long-heat-storage, once. All four runs take its `phi_mq_seq` and `phi_mq_ann`. There is no restart |
| Last | hot-water-needs, hot-water-pipes-of-a-group and recovered-losses, for the next hour, and demand-of-a-group-on-the-generators |

long-heat-storage takes `theta_mq_end` of the run `real-power` in the hours before, the newest first, with `age` 1, 2, 3 and so on. 337 are enough. **Once a year** summer-degree-hours takes the lists of all hours, with `theta_op_end` of the run `real-power`. Windows take `theta` of heating-and-cooling-need and the seasons comfort-gaps, as in the energy year. The two are equal while the heating is off.

[`house-dh.json`](year/house-dh.json) holds the data, in the same parts as `house-cep.json`. Its part `weather` changes two equations of `weather.json` and adds one: the daily mean outdoors rises by up to 9 K between days 204 and 220. [`expected-dh.json`](year/expected-dh.json) has the results in full, with DH of each day and five days hour by hour.

| | |
| --- | --- |
| **DH** | **476.058 °C·h** |
| Occupied hours at or above the limit, by 1 °C, by 2 °C | 167, 135, 103 |
| Adaptive period | Days 145 to 267 |
| Heating off, on again, at 9 h | Days 145 and 268 |
| First hour with a window open | 1837 |

Days 207 to 217 give 471 of the 476, so DH hangs almost entirely on eleven days.

A summer year of a house with pipes and a tank, as for the `DH` above, adds the steps for heating and hot water of the energy year. **Two files then have the same inputs:** the equipment and `not_there` are those of `house-cep.json` and of the file of the home. Its part `replaced` counts only if `in` names Th-D: that of `flats` does, because it describes the building, and that of `cooled` does not. From `house-dh.json` come only the weather, the part `replaced`, and the inputs of a component that `house-cep.json` does not have. Its generation for heating takes the season of the group, and with several groups it is on if one of them has a season (**ours**: season-of-a-generation is for Th-C only). That is its `Aut_ch`. Its `Aut_fr` is 0 in every hour, because nothing cools.

## Which value counts

A name can stand in several places: in a link, in the file of a home and in `house.json`. **Ours:** the first of these places that has a value counts, for every input and state, in every year. No file has a rule of its own.

1. **[`given.json`](year/given.json),** if an entry names this component, this input, this run and this year. Its last list, `in_place_of_a_component`, is easy to miss. It has the results of components that do not run, such as the season before 9 h on day 1.
2. **A link that holds:** its source is calculated in this home, `serves` names the run and the words of `only_with` are true ([FORMAT.md](FORMAT.md#links)). **What belongs comes first:** sources, and elements of a list or sum, whose word is not true are taken away, and only then does `take` choose among the rest. In the first step a state has no earlier result, and the next places count.
3. **A value under the name of this component,** in the files with equipment. The part for the thing (`heating`, `hot-water`, `second`, `cooling`) comes before that of the group in `flats`, and that before `house`. `second` and `cooling` fall back on `heating`. The part of the heater, `heat-pump` in the years with a heat pump on the tank and `element` in all others, belongs to the thing `hot-water` and comes before the part `hot-water`. Within a part the file of the home comes before `house-cep.json`. `not_there` is no place of its own: `not_there: house` belongs to `house`.
4. **A value of the wall, thermal bridge or window itself,** then of `every_wall`, `every_bridge` or `every_window`. Likewise the `plane` of collectors or panels, and in `flats` the `house` of the group.
5. **The timetables and the weather** of the hour.
6. **`initial`,** in the first step of a state.
7. **A value of the whole house:** `house`, `bbio`, `not_there` or `without_effect` of `house.json`, or `values` of `scenarios.json`. A name stands in only one of them.

**`replaced`** is not in this list, because it is done before anything is looked up. Each value under it takes the place of the value with the same name in `house.json`, and what stands under `every_window` there takes the place of a value under `every_window`. `in` says in which calculations. First comes `replaced` of `house-cep.json` or `house-dh.json`, then that of the home. `given_by_a_link` decides nothing. It lists where place 2 wins from place 3.

An example: `cooled` of window-opening is `no` under `every_window` of `house.json`, and `yes` in the year `cooled`, because `house-cooled.json` replaces it there for Th-C. In the summer year `dh-cooled` it is `no` again.

```sh
python3 spec/tools/values.py --year cooled window-opening@w0    # every input of this calculation: the place that counts, its value, and the places that do not
```

Without an argument `values.py` looks for a name that stands twice where no rule decides, a replacement of something that is not there, and an input for which nothing brings a value, also because a word is missing in `arrangements`. `run.sh` compares every value that the Rust program takes from the files with this rule.

## The order as data

[`order.yaml`](year/order.yaml) says for each of the fourteen years (eight, and six more summer years) what is calculated when: `ahead` over all hours before the year, `once` before the first hour, `hour`, and `end`. The sections above give the reasons.

A step is a component. After an @ stands its run, or for a component without `runs` the thing that it is calculated for, as in `heat-pump-air-source@heating`. Steps are done from top to bottom. A group of steps has `do` and says when it counts:

| Key | The steps count |
| --- | --- |
| `in` | In these calculations: Th-B, Th-C or Th-D |
| `homes` | For these homes |
| `at` | In these hours. `midnight` is the first hour of a day in UTC, `nine` the hour that starts at 9 h legal time |
| `if` | If this is so, by the results of the hour so far |
| `each` | Once for each group, wall, window, generation or month, all steps for the first and then all for the next |
| `for` | For this thing, which stands after the @ in an address |

**What the next hour receives** has no list there: it is the `state` of every component that runs, and all of it changes together at the end of the hour. Every link without `step` takes a result from higher up in the same hour, or the last result of a component that runs less often. Only what stands under `exceptions` does not.

```sh
python3 spec/tools/order.py                                      # against the links of the components
python3 spec/tools/order.py --year buffer --hour 2 --sources     # one hour written out, and where each link goes. Hour 0 is before the year, 8761 its end
```

`run.sh` compares the order with every calculation of the Rust program in all fourteen years, and `order.py --with-year.py` with those of `year.py`. For another building the order must be made anew: [A new building](#a-new-building) says how. Three buildings have one, with their data: see [FORMAT.md](FORMAT.md#buildings-with-data). The file is an example, and the check of the links shows what comes too late.

## Comparing the years of energy use and summer comfort

As in the Bbio, compare the hours of a day from the state that the file gives for it.

| Compare | Allow |
| --- | --- |
| Hours of a day, from its given state, permissions and running mean | 1e-6 in the unit of each column, 1e-3 for the columns in W or Wh |
| Energies per month | 1e-3 kWh for the house |
| Energies of the year and Cep | 1e-5 kWh/m² |
| DH | 1e-5 °C·h |
| Changes of season, first hour with a window open, hours above the limit, adaptive period | Equal |

**The results changed on 24 December 2026,** when 23 choices were corrected (see the [journal](JOURNAL.md)). The DH went from 487.667 to 476.058 °C·h, the Cep from 81.397 to 81.268 and from 55.130 to 55.002. In the same night another AI agent built all six years, those of `cooled` and `buffer` too, from this folder with the results and the programs removed. Its first results agree with these to 1e-12, except for `buffer`. There it had let the losses of the tank warm the rooms twice. It found that by itself, by listing the source of every input, and its corrected result agrees as well. It calculated with the unrounded `DH` where our data have it to one decimal, which makes up to 0.0005 in the Cep. What follows was tested with the version before.

**How far to trust them.** Two programs, written apart from each other, gave the same Cep, the same DH and the same hours to rounding. They share the components and the order of the steps above, so this shows that the parts fit, not that a reading or a rule of ours is right. For the `DH` of the energy house one of them let the heating restart, which the reading `other-calculations` of restart-of-heating excludes. With the readings of 23 December that gave 496.712 instead of 496.699.

On 23 December 2026 an AI agent built the first four years again from this folder alone, with the results and the programs removed. Every total agreed to rounding. It had to guess in about ten places and guessed as we do. This page, the data and [`given.json`](year/given.json) now answer those questions. The agent of 24 December worked from the text with those answers.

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

## A new building

The file `order.yaml` is for the known homes. This is how to make the order and the given values for another one. An AI agent went this way on 24 December 2026, for the boiler of [`year/buildings`](year/buildings), without its order, its rules and its results. All results then agreed with the published ones to 1e-9. That tests the way and the fit of the parts. It does not test a reading.

**1. Take the nearest known home.** Its rooms, emitters, pipes, ventilation and taps stay. Take its steps up to `extract-fan` as they are. You only have to order the equipment. For one tank that serves two purposes `buffer` is the nearest.

**2. List the things and their words.** A thing is a generation, a tank, a heater. `arrangements.yaml` says what each word means, and [FORMAT.md](FORMAT.md#buildings-on-paper) says of which thing it is asked. Some words count for one service only: a tank with one heater is `in-a-cascade` for the heating and `not-in-a-cascade` for the hot water.

**3. List the calculations.** One line for each component, thing and run. Some run once for the heating and once for the hot water, such as generation-control. Others run once for both, such as generation-totals. `runs` and `how_to_use` say so.

**4. Put them in order.** `how_to_use` gives the order inside a group of components, such as a tank. Between groups the links decide: a link without `step` needs a source higher up. For a tank with one heater, in every hour:

1. what the rooms and taps ask, with the losses of the pipes;
2. generation-control for each service, temperature-of-a-generation, and the losses of the tank;
3. each draw: tank-draw, then tank-zones, and only then the next draw. First those for hot water, then those for the rooms;
4. the thermostat, the exchanger and the heater;
5. tank-zones with the run `heating`, then tank-totals;
6. generation-totals, recovered-losses, and the energy of the building.

At the end of the year come the yearly sums and the Cep.

**5. Resolve what comes too late.** Sometimes two components need each other. Then one of these holds, and the text says which:

- The input has a `step`. It takes an earlier result, and there is no problem.
- A component runs twice in the hour. In the first pass the missing input has a given value. With one tank for both services heat-of-several-heaters does this: `Q_fou`, `Q_cef_50` and `Q_cef_engen` are 0 at first.

Do not take a value of the hour before because it is at hand. Nothing would stop.

**6. List the source of every input,** before you calculate an hour. Each has a link that holds, a value in the data, or a rule. What is left needs a rule in `given`. For the boiler these were:

- 0 for what was drawn before the first draw, for hot water and for the rooms;
- the temperatures of the tank before a later draw, which are those after the draw before it;
- the values of a first pass, as above;
- lists in the order of their words, such as the fuels of `Q_cef_gen_gr`;
- sums over the year, for the Cep.

**7. Read `how_to_use` of each component once more, for rules that no input shows.** In an hour in which a restart does not count, the boiler's tank gets a `Q_req_CH` of 0. This belongs in tank-draw and in tank-totals. No list of sources shows that this rule is missing.

**8. Calculate the year and compare the heat.** For each tank, what goes in is what goes out plus the losses. What is given is what is asked, or the text says why not. These planted mistakes in the boiler show what that finds. The right Cep is 82.90:

| Mistake | Cep | Heat that the balance of the tank misses |
| --- | --- | --- |
| tank-zones starts every draw from the hour before | 26.72 | 5935 kWh |
| tank-draw reads the zones of the hour before | 80.37 | 272 kWh |
| The rule for the restart is missing in tank-totals | 82.59 | 2904 kWh |
| The rule for the restart is missing everywhere | 80.45 | **None** |

**What helps.** Three programs do a part of this. They need the building as data ([FORMAT.md](FORMAT.md#buildings-with-data)), but you can calculate with a program of your own.

```sh
python3 spec/tools/follow.py NAME            # steps 2 and 3, from buildings/NAME.yaml alone: a source that is missing or there twice
python3 spec/tools/join.py NAME --sources    # steps 4 to 6, with year/buildings/NAME.yaml: no value, a source that comes too late, a list without names
python3 spec/tools/join.py NAME --write      # step 8: calculates the year and writes it
```

A quick way to the rules of step 6: leave `given` empty and run `join.py NAME --sources`. For the boiler it then names 30 inputs. It does not name the 0 before the first draw, because the start value of the state stands in, and it does not name the restart. `order.py` checks the known years only.

**Three small cases test the joining itself:** [`joins.json`](year/joins.json). They need no year. Each shows from which earlier result an input comes, and what a wrong guess gives: a second draw in one hour, the hours after the end of the year, and a permission of the day before.

```sh
python3 -m unittest discover -s spec/tools -p test_joins.py
```

## What a builder still has to decide

No field of the components says this. For the invented house this page or the data do.

- **The order** of the components within an hour, and that all states are replaced together at its end. For the known years [`order.yaml`](year/order.yaml) has it.
- **Which components a project has,** which words of `arrangements.yaml` are true of it, and what is absent: 0, 1 or an empty list for equipment that it does not have, as in the part `not_there`.
- **Inputs that no source serves in this run,** what each element of a list stands for, lists that count, and first values that have only a name. [`given.json`](year/given.json) has every one of them for this house. `tools/rust/run.sh` checks that the Rust program gives these and no others.
- **The end of the year** for what looks ahead. Here hour 1 follows hour 8760. [`joins.json`](year/joins.json) has a case for it.
- **Which DH belongs to the Cep:** that of the same house.

### Rounding

In exact arithmetic none of these rules would be needed. The limit of 1e-9 is **ours** in each.

| What | Rule | When |
| --- | --- | --- |
| The sums `MG_dh_ch`, `MG_dh_fr`, `MG_bch` and `MG_bfr` of season-running-sums | Between −1e-9 and 0 they become 0, also for the next day. A lower one is an error, not rounding | At 9 h, before season-of-the-day |
| `Q_w_sto_unit_report` of tank-draw | Within 1e-9 Wh of 0, on either side, it becomes 0 | After every draw, also those for the rooms, so also before the next hour |
| `Q_fou_ECS` and `Q_fou_CH` of tank-totals, `Q_fou_tot` and `Q_rep` of heat-of-several-heaters, and `Q_rep_ch`, which is `Q_req_tot_ar` less `Q_fou` | The same | At the end of the hour |
| `theta_b1` to `theta_b4` of tank-zones | Within 1e-9 °C of the setpoint of the tank (`theta_c_base`, or `theta_c_ap` if the sun is the main heater. 55 °C in the known homes) they take its value | After the run `heating`, all four zones. Not after a draw |

The last one matters. A tank that was heated completely stands exactly at the limit of the thermostat, and floating-point numbers can put it a trace below. Without the rule the heater starts an hour earlier or later: an earlier version of these years then had a Cep 0.016 lower in run `element` and 0.012 lower in run `heat-pump`.
