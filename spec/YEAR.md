# How the components make a year

A component is one calculation. This page joins them: what an hour does, what happens once a day, what the next hour receives, and how to test a whole year. It covers the Bbio of one zone with one group. Buffer spaces, automatic blinds, air inlets, a second group, energy use (Th-C) and summer comfort (Th-D) are not in it.

[`tools/year.py`](tools/year.py) does what this page says. It reads the formulas from `components/` and holds none of its own, and takes about 12 seconds for a year:

```sh
python3 spec/tools/year.py             # the needs per month, the seasons and the Bbio
python3 spec/tools/year.py --day 199   # one day, hour by hour
python3 spec/tools/year.py --reading window-opening.nights-and-absences=every-occupied-hour
```

The last line gives the same year with another option of a reading, and the difference. An option that has no formula of its own is refused, with what the component says about it.

**Ours** marks a rule that we found on no page.

## One hour

The text gives this order nowhere as a whole. It follows from what each calculation needs, and from the `from` of its inputs. Whatever would make a circle takes a value of the hour before.

1. **The clock.** legal-time gives the day, the legal hour and the place in the timetables.
2. **At 9 h legal time only,** before the hour that starts then: the seasons, see below.
3. **The people.** zone-schedules, occupancy-for-shutters and occupants-and-internal-gains.
4. **The weather.** outdoor-climate. In the first hour of a day in UTC also running-mean-outdoor-temperature, from the 24 hours of the day before. Then yesterdays-highest-temperature.
5. **Every wall, thermal bridge and window.** sun-and-sky-on-a-surface, shading-by-horizon, shading-by-masks. Then opaque-walls and thermal-bridges.
6. **Every window.** shutter-closing, window-heat-and-light, window-opening. Then all windows together: window-airflow, group-windows and artificial-lighting.
7. **The air.** bbio-ventilation-flows, bbio-ventilation, zone-air-balance, air-entering-a-group. In the first hour also zone-wind-leaks, before zone-air-balance.

   air-entering-a-group gets four flows in this house. `hall` and `group` are left out, because a zone with one group has no hall (reading `imaginary-hall` of zone-air-balance). Its `q_m_hall` is then 0 but for rounding.

   | `origin` | `q_m` | `theta_o` and `omega_o` |
   | --- | --- | --- |
   | `leaks` | `q_m_neuf_def` of zone-air-balance | Not used |
   | `inlets` | `q_m_neuf_EA` of zone-air-balance, 0 in the Bbio | `theta_ext` and not used |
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

## Once a day

**In the first hour of a day in UTC** the running mean takes the 24 values `T_e` of the day before and the running mean of that day. On day 1 it is 0 (reading `first-hour-or-first-day` of running-mean-outdoor-temperature). It holds for 24 hours. The highest temperature of the day changes hands at the same moment, inside yesterdays-highest-temperature.

**At 9 h legal time,** which is 8 h UTC in winter and 7 h in summer (pp. 88 and 92), for the group:

1. season-day-totals closes the day that ran from nine to nine. It takes the gaps of comfort-gaps, and the needs *before* the season, `Q_sys_ch_brut` and `Q_sys_fr_brut`.
2. season-running-sums takes the last 29 such days, the newest first.
3. season-of-the-day decides whether the group may be heated and cooled until 9 h the next day.
4. season-dates notes the days on which that changed.

The first day of nine to nine starts at 9 h on day 1. At that moment no day has ended: leave out season-day-totals, and give season-running-sums an empty list of days. The other steps run as usual. On day 2 the list has one day, and from day 30 on 29. Before 9 h on day 1 nothing has been decided: the hours take the values of day 1, which are heating allowed, cooling not, season 3 (how_to_use of season-of-the-day). All sums start at 0. The last day never ends and enters nothing.

"At 9 h" is before the hour with `Hleg_deb` = 9. In this calculation the permission that the generators give (`Aut_ch_eff`) is that of the group (`Aut_ch_pro`). In the list of days it is the permission that held during that day of nine to nine.

Floating-point numbers can leave a sum just below 0, and season-of-the-day refuses that. Take it as 0 (how_to_use of season-running-sums), and pass that 0 to the next day too. That second part is ours.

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

- **Overhang.** Only the south window has one, 0.5 m deep and level with the top of the window (`d_hp` = 0). It does not shade the south wall or a thermal bridge. That is a choice for this house and not a rule.
- **Thermal bridges** are vertical (`beta` = 90), also those of the roof and the floor.
- All four windows can open.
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

### How far to trust it

The results changed on 23 December 2026, when an audit brought several choices back to the printed text: the Bbio went from 68.690 to 68.705. Two programs, in Python and in Rust, agree on the new year to 1e-13 points. The other tests below were made with the version before it, and their figures are those of that version.

- **The formulas.** 37 of the 38 components in this year also exist as programs that were written from the component alone. With those in place of the formulas of `year.py`, the year gives the same Bbio to 1e-13 points and the same season dates. group-heat-balance has no such program for the whole component.
- **The arithmetic.** `year.py --exact 300` repeats the calculations of 300 hours in exact arithmetic. None of the 23,464 results lies further from the exact one than 6e-12. That takes a minute and a half.
- **The joining.** `year.py --links` follows every `from` in the components through the whole year: 242 inputs and states each hold the value that their link names, of the right run and the right hour. It cannot follow the needs into the months, nor anything that comes from the timetables or the weather.
- **Built again from this page.** A second AI agent that had only this page, FORMAT.md, the components and the three data files, but neither `year.py` nor `expected.json`, wrote the year anew. The Bbio agrees to 3e-14 points, with the same changes of season and the same first open window, and the hourly needs of days 36 and 199 to 4e-9 W. But it had to guess, and the guesses happened to be ours. Three mattered:

  | Not stated then | Another guess gives |
  | --- | --- |
  | Slope of the thermal bridges | Bbio +1.28 if they are horizontal, and heating first stops on day 115 |
  | Height of the overhang above the south window: called an input without effect | Bbio −1.8 with 0.5 m, and other season dates |
  | Whether the overhang shades the south wall | Bbio +0.20 if it does, and heating stops on day 137 |

  This page and `house.json` now state them, and what else was missing. Nobody has built the year from the corrected text yet.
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
