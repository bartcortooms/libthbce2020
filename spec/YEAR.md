# How the components make a year

A component is one calculation. This page joins them: what an hour does, what happens once a day, what the next hour receives, and how to test a whole year. It begins with a house of one zone and one group: first its Bbio, then its [energy use](#the-year-of-energy-use-and-its-cep) (Th-C, the Cep) and its [summer comfort](#the-year-of-summer-comfort-and-its-dh) (Th-D, the DH). Then comes [how to do it for a new building](#a-new-building), and last [what a builder still has to decide](#what-a-builder-still-has-to-decide). Cooling equipment, a tank for the heating, a second group, a wood stove and the sun on the roof come in [four more homes](#four-more-homes). A [sunspace and automatic shutters](#a-house-with-a-sunspace-and-automatic-shutters) come last. Several zones are not in it.

[`tools/year.py`](tools/year.py) does what this page says for the Bbio. It reads the formulas from `components/` and holds none of its own, and takes less than a minute for a year:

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

`IMOIS` of legal-time says in which month an hour counts. It is the calendar month in UTC, not the month `m` of the timetables. monthly-needs-of-a-group takes `Q_sys_ch` and `Q_sys_fr`, the needs *after* the season, and `C_ECL_GR`. It runs after the last hour of the month is calculated in full, so that this hour counts too. Run it earlier and twelve hours a year are lost without a warning: a second program did, and with our timetables nothing shows it, because heating is off in those hours. Then bbio-of-a-group and bbio-of-a-zone-or-building.

The last 25 hours of the year have no week in the timetables. They take week 1 of January. That is ours: reading `last-day-of-the-year` of zone-schedules, which has three other answers.

## A year to test with

**The results on this page changed on 28 December 2026,** when the height of the sun in the light of the direct sun went from radians to degrees (reading `unit-of-the-sun-height-in-the-illuminance` of sun-and-sky-on-a-surface). Lamps burn less, so the rooms need a little more heat and less cold. What a mistake or another choice changes, here and in [the checks](YEAR-CHECKS.md), was measured before that, against the results of that time.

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
- **The glass of the south window is flush with the wall.** So no reveal stands beside it, which could count as a fin where there is an overhang: see the reading `reveal-with-a-fin-or-overhang` of window-factors.
- **Thermal bridges** are vertical (`beta` = 90), also those of the roof and the floor.
- All four windows can open.
- One number for an input that has `per`, such as `S_f_c_v_k` or `i_clim`, holds for every element.
- A key without a letter at the end, such as `alpha`, `beta` or `d_hm`, is the input of sun-and-sky-on-a-surface, shading-by-horizon and shading-by-masks. `beta_k` and `beta_b` go there as `beta` too, and `alpha_b` as `alpha`.

`tools/year.py --house` checks this file: it leaves out and changes each value in turn. The year needs every value, and those in `without_effect` change nothing. Some facts in the other parts change nothing either, because the Bbio does not use them (the solar factors under conditions e, all names that end in `_e` and `S_f_e_k`, `S_f_e_l`), or because this house has no use for them (the size of a window without overhang or fins).

In this year heating stops twice and starts twice, and cooling starts once and stops once. Each change holds from 9 h legal time on that day:

| Day | Heating | Cooling |
| --- | --- | --- |
| 1 | On | Off |
| 114 | Off | Off |
| 124 | Off | On |
| 128 | On | On |
| 135 | Off | On |
| 246 | Off | Off |
| 291 | On | Off |

season-dates keeps only the last change of each kind, so days 114 and 128 are in none of its results. `changes_of_season` in `expected.json` has them all. Windows open from day 124 on, and the shutters move. The five days are:

| Day | What it shows |
| --- | --- |
| 1 | The first values |
| 36 | Heating with reduced setpoints at night and in an empty house |
| 135 | The last heating, open windows, and the season that changes at 9 h |
| 199 | Cooling, open windows and shutters against the sun |
| 291 | Heating is allowed again at 9 h |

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

**Before the totals, compare the counts.** [`checks.json`](year/checks.json) has 7 or 8 numbers for the years without equipment and about twenty for each other year: hours of heating, of cooling and of open windows, hours of a restart, heat asked, given and owed, starts of a tank, and what goes into a tank and comes out. A wrong source seldom stops a program. The total stays plausible and every balance closes, but one of these numbers moves. An outsider's first year of `cooled` was 0.60 too high, and only such counts showed it. Two programs written apart from each other give all of them.

[How the years were checked](YEAR-CHECKS.md#the-bbio) says how far to trust it, and which faults in the joining these results do not notice.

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
| Last | recovered-losses, whose heat warms the rooms in the **next** hour (p. 1339). The first hour of the year gets 0 (**ours**, reading `first-hour` of group-gains). electricity-of-appliances, energy-use-of-a-zone-or-building, own-electricity-of-a-building |

Heating and hot water take nothing from each other within an hour, so their order has no effect. All their components run in every hour, also out of season. The generation for heating then has `en_service` 0 and is asked for nothing.

- **Operative temperatures.** Those that windows use later are those in `theta` of heating-and-cooling-need, with the variations of the emitter taken off. The seasons use the mean of the run `without-power`, through comfort-gaps. The run `real-power` gives them without that. In the list `temperature_kind` only `theta_op_mean` and `theta_op_end` are `operative`.
- **The four draws.** The first takes what is asked in this hour, each later one what the draw before it could not give, from the zones as that draw left them. In this house the first always suffices, so its results do not show an error here. [`joins.json`](year/joins.json) has a small case with a second draw, and `run.sh` also calculates a tank of 100 L, whose heat must balance. What is missing after the fourth waits for the next hour. The losses count once, in the run `heating`.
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

`DH`, the discomfort of the summer, is given there: 469.15. It comes from a summer year of this same house with its pipes and its tank: 469.151 with the electric element and 469.146 with the heat pump. The next part has another house, without them, and its DH is another one. Each degree-hour more adds 0.011 to the Cep.

[`expected-cep.json`](year/expected-cep.json) has the results in full, with the months and nine days hour by hour. In kWh/m² for the year:

| | `element` | `heat-pump` |
| --- | --- | --- |
| Heating | 13.991 | 14.006 |
| Cooling, lump sum | 0.570 | 0.570 |
| Hot water | 16.979 | 5.543 |
| Light | 1.978 | 1.978 |
| Fans | 1.387 | 1.387 |
| Pumps | 0.394 | 0.395 |
| Final energy | 35.299 | 23.879 |
| **Cep = Cep,nr** | **81.188** | **54.921** |

In both runs heating is switched off at 9 h on day 148, on at 161, off at 168 and on at 259. The radiators follow a day later. The first window opens in hour 1217.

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
| Heating | 13.991 | 12.789 | 18.556 | 17.706 | 54.686, of which wood 39.190 |
| Cooling | 0.570 (lump sum) | 2.802 | 0.625 (lump sum) | 1.353 (lump sum) | 0.657 (lump sum) |
| Hot water | 16.979 | 16.979 | 16.979 | 14.340 | 3.228 |
| Light | 1.978 | 2.001 | 1.978 | 2.107 | 1.933 |
| Fans | 1.387 | 3.344 | 1.387 | 1.624 | 0.930 |
| Pumps | 0.394 | 0.445 | 0.381 | 1.512 | 0 |
| **Cep** | **81.188** | **88.227** | **91.783** | **88.877** | **90.352** |
| `DH` of its own summer year | 469.151 | 469.151 | 480.651 | 504.759 and 825.090 | 487.391 |

Cep,nr is the Cep in the first four. In `stove` it is 51.162, because it leaves out the wood.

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

**Results that look odd,** such as windows that stay shut or a tank that gives nothing for hours, have their reasons in [how the years were checked](YEAR-CHECKS.md#four-more-homes). Heat and cold asked in the same hour, cold that stays owed, groups in two zones and light in common parts do not occur in these homes, so they are not tested.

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
| **DH** | **461.331 °C·h** |
| Occupied hours at or above the limit, by 1 °C, by 2 °C | 166, 133, 103 |
| Adaptive period | Days 145 to 267 |
| Heating off, on again, at 9 h | Days 145 and 268 |
| First hour with a window open | 1838 |

Days 207 to 217 give 458 of the 461, so DH hangs almost entirely on eleven days.

A summer year of a house with pipes and a tank, as for the `DH` above, adds the steps for heating and hot water of the energy year. **Two files then have the same inputs:** the equipment and `not_there` are those of `house-cep.json` and of the file of the home. Its part `replaced` counts only if `in` names Th-D: that of `flats` does, because it describes the building, and that of `cooled` does not. From `house-dh.json` come only the weather, the part `replaced`, and the inputs of a component that `house-cep.json` does not have. Its generation for heating takes the season of the group, and with several groups it is on if one of them has a season (**ours**: season-of-a-generation is for Th-C only). That is its `Aut_ch`. Its `Aut_fr` is 0 in every hour, because nothing cools.

## Which value counts

A name can stand in several places: in a link, in the file of a home and in `house.json`. **Ours:** the first of these places that has a value counts, for every input and state, in every year. No file has a rule of its own.

1. **[`given.json`](year/given.json),** if an entry names this component, this input, this run and this year. Its last list, `in_place_of_a_component`, is easy to miss. It has the results of components that do not run, such as the season before 9 h on day 1.
2. **A link that holds:** its source is calculated in this home, `serves` names the run and the words of `only_with` are true ([FORMAT.md](FORMAT.md#links)). **What belongs comes first:** sources, and elements of a list or sum, whose word is not true are taken away, and only then does `take` choose among the rest. In the first step a state has no earlier result, and the next places count.
3. **A value under the name of this component,** in the files with equipment. The part for the thing (`heating`, `hot-water`, `second`, `cooling`) comes before that of the group in `flats`, and that before `house`. `second` and `cooling` fall back on `heating`. The part of the heater, `heat-pump` in the years with a heat pump on the tank and `element` in all others, belongs to the thing `hot-water` and comes before the part `hot-water`. Within a part the file of the home comes before `house-cep.json`. `not_there` is no place of its own: `not_there: house` belongs to `house`.
4. **A value of the wall, thermal bridge or window itself,** then of `every_wall`, `every_bridge` or `every_window`. Likewise the `plane` of collectors or panels, and in `flats` the `house` of the group.
5. **The timetables and the weather** of the hour.
6. **`initial`,** in the first step of a state.
7. **A value of the whole house:** `house`, `bbio`, `not_there` or `without_effect` of `house.json`, or `values` of `scenarios.json`. `bbio` counts in all calculations, not in the Bbio alone. A name stands in only one of them.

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

`run.sh` compares the order with every calculation of the Rust program in all fourteen years, and `order.py --with-year.py` with those of `year.py`. For another building the order must be made anew: [A new building](#a-new-building) says how. Some buildings have one, with their data: see [FORMAT.md](FORMAT.md#buildings-with-data). The file is an example, and the check of the links shows what comes too late.

## Comparing the years of energy use and summer comfort

As in the Bbio, compare the hours of a day from the state that the file gives for it.

| Compare | Allow |
| --- | --- |
| Hours of a day, from its given state, permissions and running mean | 1e-6 in the unit of each column, 1e-3 for the columns in W or Wh |
| Energies per month | 1e-3 kWh for the house |
| Energies of the year and Cep | 1e-5 kWh/m² |
| DH | 1e-5 °C·h |
| Changes of season, first hour with a window open, hours above the limit, adaptive period | Equal |

Two right programs can differ by some tenths of a kelvin for a few weeks in late spring. A window that is partly open reacts to the temperature that it causes, so rounding grows there and fades again. In one comparison it went from 1e-11 to 0.3 K and back, with no effect on the Cep. That is why hours are compared from a given state.

[How the years were checked](YEAR-CHECKS.md#energy-use-and-summer-comfort) says how far to trust them, and what some other choices would change.

## A new building

The file `order.yaml` is for the known homes. This is how to make the order and the given values for another one. An AI agent went this way on 24 December 2026, for the boiler of [`year/buildings`](year/buildings), without its order, its rules and its results. All results then agreed with the published ones to 1e-9. On the same day it put together a house that nobody had calculated: [`house-with-floor-heating-and-radiators`](year/buildings/house-with-floor-heating-and-radiators.yaml), with two storeys and one heat pump for the rooms and a tank. Below it is called the two-storey house. Its own program, written before it saw the answer of `join.py`, and `join.py` then gave the same Cep and the same DH, but only after one mistake in its order was found. Both were still wrong: both had the trial power of the known home, 1000 W, in their data. The right values were a Cep of 46.43 and a DH of 481.00, and since 28 December 2026 they are 46.41 and 466.01. So two programs that agree say nothing about data that they share. That tests the way and the fit of the parts. It does not test a reading.

**1. Take the nearest known home.** Its rooms, emitters, pipes, ventilation and taps stay. Take its steps up to `extract-fan` as they are. You only have to order the equipment. These are the nearest for some equipment:

| The building has | Look at |
| --- | --- |
| One tank for the rooms and hot water | `buffer`, and the boiler in [`year/buildings`](year/buildings) |
| One heat pump that heats the rooms directly and warms a tank for hot water | The reversible heat pump in `year/buildings`, without its cooling |
| Several groups, or two heat pumps in turn | `flats` |
| Several emitters in one group | `stove` |

**Decide how many groups there are.** A group is a set of rooms that work in the same way (p. 161). Annexe II (page numbered 12) gives three reasons to divide a zone: the temperatures of the main rooms go very different ways, for example because some are cooled and others are not; you want to keep apart needs of rooms between which a system moves energy; and, in a block of flats, some flats can be aired from two sides and others not. Two storeys are not a reason. So a house of two storeys, heated in the same way and cooled nowhere or everywhere, is one group.

**Go through every value that you keep.** Nothing asks for a new one. These belong to the size of the known home, 100 m² on one floor. Give each of them for your own building:

| Where | Values |
| --- | --- |
| `given.json` | The trial power, 1000 W in `phi_sys_conv` of group-heat-balance and in `phi_sys_rad` of group-gains. It is 10 W/m² × `A_gr` (p. 319) |
| `house.json`: areas and volume | `A_gr`, `A_z`, `SU_gr`, `SHAB_gr`, `V`, `Nb_lgt`, and the walls, bridges and windows |
| `house.json`: heights | `h_zone`, `h_plancher`, `dz_ouv`. The last runs from the bottom of the lowest window to the top of the highest one in the home, so over both storeys |
| `house.json`: air of the Bbio | The four `q_spec_…`, which depend on the number of main rooms, bathrooms and toilets |
| `house-cep.json` and `house-dh.json`: air | The flows of the outlets, one for each, `M` and `M_prime` of the inlets, and the two powers of extract-fan. The inlets count in the Bbio too. Without them there the two-storey house has 56.0 in place of 59.0, and nothing stops |
| `house-cep.json`: areas and heights | `h_sp`, the height of the ceiling, for each emitter. `A_l` of electricity-of-appliances, `A_gr` of pipes-between-groups, and in a home with a stove `S_A`, `S_B` and `S_SDB` |
| `house-cep.json`: pipes | `L_vc`, `L_hvc`, `q_nom_ch`, `q_resid`, `q_resid_ds` and `P_aux_ch`. Those for cooling are in `house-cooled.json` |
| `house-cep.json`: hot water | `Nb_lgt_e`, `App_ecs` (the largest bath or shower), and the volume and losses of the tank |
| `house-cep.json`: machines | `P_ngen` and the powers in the performance tables |
| `house-cep.json`: a result | `DH` of cooling-lump-sum. Calculate the summer year of your own building first |

Values for each m² or m³ stay as they are, such as `Q_4Pa_mesure`.

**2. List the things and their words.** A thing is a generation, a tank, a heater. `arrangements.yaml` says what each word means, and [FORMAT.md](FORMAT.md#buildings-on-paper) says of which thing it is asked. Some words count for one service only: a tank with one heater is `in-a-cascade` for the heating and `not-in-a-cascade` for the hot water.

**3. List the calculations.** One line for each component, thing and run. Some run once for the heating and once for the hot water, such as generation-control. Others run once for both, such as generation-totals. `runs` and `how_to_use` say so.

A floor heating and radiators in one group are two emitters on two networks. temperatures-of-the-heating-pipes and losses-of-the-heating-pipes run once for each network, and each run gets the demand of its own emitter only. pipes-between-groups then runs once, with a list of two in the same order everywhere. Both elements take the restart and the temperature of the one group. The links add up what belongs to one group, so these lists need rules: see `given` of the two-storey house.

**4. Put them in order.** `how_to_use` gives the order inside a group of components, such as a tank. Between groups the links decide: a link without `step` needs a source higher up.

**The links do not give the whole order.** Two rules no program can find in them:

- **The seasons come first in the hour that starts at 9 h,** before the shutters and windows. They take `Saison_gr` with `step: run`, so the season of the day before satisfies the link too. In the two-storey house this mistake changed one hour of shutters. The DH was 481.008 in place of 481.004, and no check noticed.
- **A first value can be a result.** `omega_i_first` is `we` of hour 1. So outdoor-climate comes before the ventilation, which has no link to it.

For a tank with one heater, in every hour:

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

**8. Calculate the year and compare the heat.** For each tank, what goes in is what goes out plus the losses. What is given is what is asked, or the text says why not. These planted mistakes in the boiler show what that finds. The right Cep was 82.90 then, and is 83.25 now:

| Mistake | Cep | Heat that the balance of the tank misses |
| --- | --- | --- |
| tank-zones starts every draw from the hour before | 26.72 | 5935 kWh |
| tank-draw reads the zones of the hour before | 80.37 | 272 kWh |
| The rule for the restart is missing in tank-totals | 82.59 | 2904 kWh |
| The rule for the restart is missing everywhere | 80.45 | **None** |

Then compare the heat of the pipes: what is asked of the generation for the rooms is what the emitters ask plus the losses of the pipes. These mistakes in the two-storey house leave the tank in balance, and what is given is what is asked. The right Cep was 46.43 then, and is 46.41 now:

| Mistake | Cep | What notices it |
| --- | --- | --- |
| Three outlets that follow humidity, each with the flow of the assessment for all | 62.33 | The flow of the fan: three times that of the assessment |
| Each network gets the demand of both emitters | 60.72 | The heat of the pipes: 5986 kWh asked in place of 3016 |
| The generation with the tank is `without-priority` and not a cascade | 48.05 | **Nothing** |
| `dz_ouv` of the known house, 2.0 m in place of 4.9 m | 46.77, and a DH of 511 | **Nothing** |
| The trial power of the known house, 1000 W in place of 10 W/m² × 108 m² | 46.55 | Two programs agreed, because both had it. But `theta_i_mean` of `real-power` must equal the first number in `theta` of heating-and-cooling-need. Here it was 0.07 K off in a cold hour and 0.29 K in a restart |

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

### A block of flats with one boiler room

[`block-of-flats-with-a-shared-boiler`](year/buildings/block-of-flats-with-a-shared-boiler.yaml) is one zone with two groups: flats that air can cross, and flats that it cannot. One gas boiler heats all rooms and one tank for hot water. The Bbio is 50.9, the DH 462 and 714, one for each group, and the Cep 108.5. Before 28 December 2026, when the tables below were made, they were 52.3, 465 and 784, and 108.6. All values are invented, the timetables too. Two programs, the second written without the results, agree to 1e-8: on all results of nine hours, on the results of the three years, and on the temperature, humidity and heating of both groups in every hour.

**The groups meet at five places,** and there the order counts: the air of the zone and the hall, the shared heating pipes, the loop for hot water, the boiler room, and the shares of its energy. In between, each group is calculated by itself. In about half of the hours the first group gives air to the hall, in the others the second one does. The group that gives comes first, so the order changes from hour to hour.

**Compare these sums over the year:**

| One side | Other side | Difference |
| --- | --- | --- |
| Air through the leaks, inlets and outlets of a group, and from the hall | 0 | none |
| Heat that both groups ask, with the losses of the shared pipes | Heat of the boiler for the rooms | none |
| Hot water that both groups ask, with the losses of the loop | What the tank gives | none |
| Heat of the boiler for the tank | What the tank gives and loses | 3 kWh |
| Energy of the boiler room that counts | Shares of both groups | none |
| Gas that the boiler burns | Gas that counts | 561 kWh |

The 561 kWh, 1.2 kWh/m², are the losses of the boiler at rest for the heating, in the 888 hours of a restart. In such an hour the boiler works for the hot water only, and nothing of its heating counts (p. 670). The heat is asked again later, this gas is not. No page says so in as many words: see the reading `fuel-at-rest-in-a-restart` of heat-of-several-heaters.

**What changes the results without a warning:**

| Mistake | Effect |
| --- | --- |
| The air of the hall is left out as a flow into the group that takes it, in the Bbio too | Bbio +2.6, DH −2 and +29, Cep +0.9 |
| The first group always comes first, and the hall has the air of the hour before | Bbio +0.1, DH −0.2 and +0.9, Cep +0.1 |
| 1000 W in the trial runs for both groups. They need 10 W/m² of their own area, here 3000 and 1800 W | Bbio +3.6, Cep +3.0 |
| Each group gets the losses of the whole hot water loop, not its share by area | DH +10 and +30, Cep −0.6 |
| The draws 2 to 4 start from the tank of the hour before | Cep +0.2, and hot water is missing in 8005 hours, not in 1 |
| The boiler also gets the demand of the rooms in the hours of a restart | Cep the same, but the boiler burns 46704 kWh and not 34610 |
| The people of the whole zone, which `N_adeq` already counts, are added up again over the two groups for the lift | Cep +0.3 |
| The summer comfort with `weather.json` alone, without the hot spell | DH 14 and 74 |

**People must move about in the timetables.** With `p_mob` 0 in every hour, as in `scenarios.json`, the light of the halls is 0 without a warning. Here it takes 5.3 kWh/m² of electricity, 2,556 kWh, more than twice the 1,146 of all lamps in the flats. That is our timetable, which has more movement than a real house, and not the sheet: see light-of-common-parts. The lift refuses to calculate: its use in the year would be 0.

## An office that its ventilation units heat and cool

[`office-heated-and-cooled-by-its-air-units`](year/buildings/office-heated-and-cooled-by-its-air-units.yaml) has one zone with three groups: rooms on the east side, rooms on the west side, and meeting rooms. One unit serves both sides and changes its flow with the need. Another, with a constant flow, serves the meeting rooms. A gas boiler and a cooling machine feed the coils of both, through four networks of pipes. There are no radiators. The building is invented, and hot water is left out.

Its Bbio is 111.9 points. Its DH is 210.6 (east), 190.3 (west) and 299.4 (meeting rooms). Its Cep is 110.4. Before 28 December 2026, when the tables below were made, they were 117.6, 254.6, 219.1 and 313.3, and 112.4.

**The order of an hour** in Th-C, where it differs from the homes above:

1. restart-of-heating of every group, before the units. hours-of-an-air-handling-unit takes `i_relance` of its groups.
2. The first calculation of both units, with the run `neutral`: hours, flows, fans, exchanger, supply air.
3. The air balance of the zone with the hall, then each group up to heating-and-cooling-need.
4. The second calculation of a unit, with the run `active`, only if its groups ask for heat or cold: flows, exchanger, fans, supply air, coils. In the other hours the results of the first one count.
5. The water balance of each group, with the air that the unit really blew in.
6. The pipes of each unit, the boiler and the machine, then the energy.

**Balances.** In every hour of the year these agree to rounding: the air of each group with the hall, the water of each group, the need of the rooms and what the air brings them, the coils and their pipes, the pipes with their losses and the boiler or the machine, and gas and electricity by group and by use. The Bbio has no equipment. There the air and the water of each group close too, and the needs and the light of all hours and groups add up to those of the building. Over the year of Th-C:

| | Heat, kWh | Cold, kWh |
| --- | --- | --- |
| The rooms need | 13 820 | 3 471 |
| The coils give | 14 912 | 4 524, of which 627 dry the air |
| With the losses of the pipes, asked of the boiler or the machine | 15 578 | 4 670 |
| Energy used | 15 948 gas | 1 335 electricity |

The fans use 7 199 kWh, more than the cooling and the light together. In 51 hours the boiler cannot give all that is asked, and the rest waits for the next hour. Nothing is left at the end of the year.

**What changes the results without a warning.** Two spells of eleven days, in winter and in summer, each from the same state. Two numbers are winter and summer, one number is the season in which it counts most. Effects on the Cep and the DH are those of the whole year, against 112.4 and 254.6, 219.1 and 313.3.

| Mistake | Effect |
| --- | --- |
| The groups in the air drawn out in the order of the links, meeting rooms first. `q_m_spec_souffle` and `q_m_spec_repris` name the units in different orders | Winter: gas +1.5 %. Summer: need for cold −1.4 %. Cep of the year +0.22 |
| The unit for both sides has type 4. Only the fans get type 3 | Cep +66.2, DH +49.2, +45.2 and −0.9 |
| Only the supply air gets type 3 | Cep +34.9, DH unchanged |
| Only the flows get type 3 | Gas +13 %, electricity of the machine −20 % |
| `calcul: first` in the second calculation of the stale air | Gas +4.7 %, machine −1.5 % |
| The water balance gets the air of the first calculation, not that behind the coils | Machine +14 % |
| The pipes of a unit that changes its flow get the word `balanced` | Cep −31.2, DH unchanged |
| The unit for both sides has the fan powers of the other unit in the second calculation only | Fans −28 % and −16 % |
| Air is used again in one of the two groups of a unit only | Gas +4.6 %, machine +3.2 % |
| `Is_froid` 0 in the unit for both sides | Cep −10.6, DH unchanged |
| The temperatures of the pipes of one unit follow what both units ask | Pumps +70 %, gas +1.1 %. The links now name the unit |
| The losses of the pipes take the shares of both networks | Pumps +100 %. The links now name the network |
| extra-ventilation gets the temperature of the first group for both | Cep of the year −0.11, DH +1.4, −0.5 and −2.7 |

The calculation stops by itself if the coils have the wrong `sens`, if a unit that mixes air has `boite_melange` 0, if the pipes do not know their coil, or if restart-of-heating runs after the units.

**How far to trust it.** An AI agent wrote a second program from this folder. It got the building and the state at the start of nine hours, but no results and no order. The nine hours agreed at once. The years of Th-D and Th-C did not: it found a Cep of 112.394 and we had 112.284. **The second program was right.** Ours gave extra-ventilation of the unit for both sides the temperature of the east side twice, and never that of the west side. The nine hours could not show it, because their start values came from the same program. After the repair the 30 million hourly results that both programs give agree to 5e-9, and all results of the years to 1e-8. So compare whole years too, not single hours alone. This shows that the parts fit. It does not show that a reading is right.

The cooling lump sum is 0 here, because the groups are cooled. So nothing tests the way from the DH to the Cep.

### A house with a sunspace and automatic shutters

[`house-with-a-sunspace-and-automatic-shutters`](year/buildings/house-with-a-sunspace-and-automatic-shutters.yaml) is the two-storey house with two things added. A glazed space without heating, 8 m by 2.5 m, stands before the lower half of its south side: before 15 m² of wall, a window of 6 m² and the edge of the slab. And every shutter has an automatic control. Only `join.py` calculated it. The Rust program knows the known homes only. So nothing but the checks below speaks against a mistake in the joining.

**The order.** The sunspace needs the conductance of what lies behind it (Eq. 106, p. 123), and the walls need the factor `b_therm` of the sunspace. That is no circle: the conductance of Eqs. 296 and 305 is without the sunspace. In each hour:

1. the sun on each outer face of the sunspace;
2. opaque-walls and thermal-bridges with a factor of 1, for the conductance;
3. buffer-space-heated-side, glazed-buffer-space-control, glazed-buffer-space;
4. opaque-walls and thermal-bridges again, with the factor of this hour;
5. for each window shutter-automation, then shutter-closing and the rest.

**The window behind the sunspace** airs the house no more, because only windows on the outdoors do (p. 255). Its `Rouvmax_b` is 0.

The numbers here were calculated before 28 December 2026. The building of the file now has a Bbio of 51.5, a Cep of 42.8 and a DH of 363. Each row adds one thing to the row before it, but for the last, which has the shutters without the sunspace:

| Change | Bbio, points | Cep, kWh/m² | DH, °C·h |
| --- | --- | --- | --- |
| None, the two-storey house | 59.0 | 46.4 | 481 |
| The lower south window opens no more | 59.7 | 47.2 | 567 |
| The sunspace before it, without blinds, and its glass cannot open | 56.3 | 46.5 | 667 |
| Its glass can open | 56.0 | 45.7 | 533 |
| Blinds inside it | 57.3 | 46.1 | 518 |
| Automatic shutters on all windows. This is the building of the file | 53.0 | 43.8 | 435 |
| Only the automatic shutters, without the sunspace | 53.9 | 44.4 | 426 |

- **The closed sunspace** saves 13 % of the heating of the energy year and makes the summer worse. Without an opening or blind it reaches 92 °C in the hot spell of the DH. No equation limits that.
- **With glass that opens** the highest temperature is 68 °C, on a sunny day in April with 11 °C outdoors. In the heating season the glass seldom opens. The summer gets much better and the heating a little worse.
- **The blinds** also close in the heating season, so they cost some heat of the sun. They make the summer a little better.
- **The automatic shutters** are open by day in the heating season (1 % closed, 16 % by hand) and closed at night (98 %, 84 % by hand). In the Bbio that saves 8 % of the heating. In the cooling season they are closed further by day. The limits of the control are invented: 20,000 lx, 26 °C and 24 °C.

**Does the heat add up?** In the sunspace it does, in every hour: what the sun and the house bring is what goes outdoors and what the floor stores. Between house and sunspace it does not add up exactly, and the pages make it so. In the Bbio of the building the sunspace gets 226 kWh in a year from the house, and the house loses 259 kWh to it. For the closed sunspace without blinds it gives 964 kWh, and the house gets 757. These are the reasons:

- `b_therm` stays between −15 and 1 (p. 127). If it is warmer outdoors than in the rooms, and warmer still in the sunspace, the house gets only the heat of the outdoor air. When the rooms and the outdoors are nearly as warm, −15 cuts the heat off. In the closed sunspace this loses 158 kWh.
- While the glass is open the windows get a factor of 1 (p. 178), and the sunspace still counts them as if they lay at it. See the reading `windows-while-the-space-is-open`.
- The sunspace counts the window with its shutter open. The house counts it as it is.
- The sunspace sees the rooms as they were at the end of the hour before.

**A sunspace that reaches nothing.** The file of a house says 1 for each factor. If that number stays, the sunspace is calculated and changes nothing in the house, and the calculation runs to its end without an error: the Bbio is then 54.4, the Cep 44.7 and the DH 470. `join.py --sources` refuses it. The opposite, its factor for every wall and window, stops in hour 1: opaque-walls, thermal-bridges and window-heat-and-light take a factor other than 1 only with `other_side: buffer`.

### A home with a water heater in its attic

[`home-with-a-water-heater-on-the-air-of-an-attic`](year/buildings/home-with-a-water-heater-on-the-air-of-an-attic.yaml) has a space without heating and without glass. It is the home with split units, and its tank and heat pump now stand in the attic and take their heat from the air there, not from the stale air of the ventilation. Everything about the attic is invented. Only `join.py` calculated it.

**The order** is that of the sunspace: opaque-walls with a factor of 1, buffer-space-heated-side, unglazed-buffer-space, then opaque-walls again. unheated-space-factor comes once, before the year. The heat that the machine took in the hour before makes the factor of this hour (Eq. 109, p. 124).

The Cep is 75.5 kWh/m² and the DH 354 °C·h. The attic is colder than outdoors in 2,430 hours of the energy year, because the machine cools it. The tank loses 543 kWh, and its heat balances to 1 kWh. A separate program took the results of every hour and solved the heat balance of the attic itself. Its temperature agrees to 1e-12 K.

**The factor has no limit here** (Eq. 111), where that of a sunspace stays between −15 and 1. When it is nearly as warm outdoors as in the rooms it becomes very large: it is more than 1 away from its usual 0.95 in 176 hours. The temperature of the attic stays right. What uses the factor with another difference does not: the ceiling uses the rooms of this hour, and the factor those of the hour before. In one hour the outdoors is 0.005 K colder than the rooms were. The factor is then 310, the tank loses 1,127 W and not about 50, and the ceiling is 980 W off. That is what the page prints. See the reading `limits-of-the-factor`.

### A house with venetian blinds

[`house-with-venetian-blinds`](year/buildings/house-with-venetian-blinds.yaml) is the two-storey house with blinds with slats on the outside, in place of its shutters. An automatic control moves the two on the south, and their slats follow the sun. People move the other three, and their slats stay at 45°. The factors of the glass with the blind are invented. Only `join.py` calculated it.

**What changes in the order.** venetian-blinds stands in the place of shutter-closing. An automatic blind needs shutter-automation before it, but only for its clock, `Jour_auto`. And **window-factors runs in every hour,** because its factors follow the sun. It takes `gamma_p_b` from sun-and-sky-on-a-surface, where the house with shutters gives 0.

| | Bbio, points | Cep, kWh/m² | DH, °C·h |
| --- | --- | --- | --- |
| The two-storey house, with shutters | 59.2 | 46.4 | 466 |
| The same with venetian blinds | 57.3 | 45.5 | 384 |

A separate program, written from the pages, took the sun, light, wind, season and presence of every hour of the energy year. For one blind of each kind it gives the same factors, the same share that people move and the same closing ratios, to the last digit.

**When the sun is behind the window,** its corrected height is 90° (see the reading `sun-behind-a-window`). Slats that follow the sun then lie as flat as the table allows, and let in the most diffuse light. That holds in 769 of the 4,380 light hours on the south side. With Eq. 6 as printed they would be closed instead, and the Bbio 57.6. Taking the nearest height of the table, and not a straight line between two, changes the Bbio by 0.003.

**What this year does not test:** the wind never reaches the 10 m/s at which people raise a blind. No blind hangs inside, and none has a second protection behind it.

### What one change does to an ordinary house

The two-storey house has 108 m², a heat pump, shutters, and its large windows to the south. Each row changes one thing and nothing else, not even the size of the heat pump. Less is better in all three columns. House, weather and timetables are invented, so the numbers say nothing about a real house, nor whether it meets the limits. All come from the calculation, none is estimated. Two programs agree on the first two rows. The one in Go alone gave the next three, and `join.py` alone the last. They were calculated before 28 December 2026. The house of the first row now has a Bbio of 59.2, a Cep of 46.4 and a DH of 466.

| Change | Bbio, points | Cep, kWh/m² | DH, °C·h |
| --- | --- | --- | --- |
| None | 59.0 | 46.4 | 481 |
| 5 cm less insulation (0.035 W/(m·K)) in walls, roof and floor | 75.5 | 52.5 | 529 |
| The house turned round, so its large windows face north | 70.1 | 49.4 | 463 |
| No shutters | 58.5 | 48.0 | 653 |
| Air inlets of 120 m³/h in place of 60 | 62.5 | 47.0 | 482 |
| In place of the heat pump the gas boiler and its 300 L tank of `boiler-with-one-tank-for-both-services` | 59.0 | 62.3 | 495 |

## What a builder still has to decide

No field of the components says this. For the invented house this page or the data do. What must be known of a house of your own, and who gives it, is in [INPUTS.md](INPUTS.md).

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
