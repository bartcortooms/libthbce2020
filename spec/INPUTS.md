# What must be known of a building

The components calculate nearly everything from each other. This page lists the rest: every input that somebody or something outside the components must give for an ordinary house, with its unit and where it comes from.

"Ordinary house" stands for the invented homes of [YEAR.md](YEAR.md): heating by a heat pump, electric radiators, a stove or a boiler, a tank for hot water, extract or balanced ventilation, and if wanted cooling, a sunspace, automatic shutters, solar water and solar panels. No house needs all of it. For other equipment and other uses, look at the `inputs` without `from` in the component ([FORMAT.md](FORMAT.md#links)).

| Who gives it | What that means |
| --- | --- |
| Project | Drawings, the choice of equipment and its settings |
| Product | The maker, a certificate or a test |
| Th-Bat rules | Worked out from materials and products by the Th-Bat rules, Annexe IV of the arrêté. Some of them [have components here](COVERAGE.md) |
| Timetable | The official workbook, [below](#the-timetables) |
| Weather | The official weather files, [below](#the-weather-files) |
| Regulation | A value that an official text fixes |

**The column says who gives it, and is ours.** The text has no such list. Its tables of inputs only tell what a component takes from other components, what it is given and what is fixed. Where a row says that a value has no default, the calculation cannot start without it. A value that a table prints as conventional must be used, see [FORMAT.md](FORMAT.md).

Not in the tables:

- **What depends on the calculation or the run,** such as `calculation` (Th-B, Th-C or Th-D), `id_fonction` or the number of the hour. [YEAR.md](YEAR.md) says what to give.
- **The start of the year.** [`given.json`](year/given.json) has it.
- **What says that something is absent,** and values that have no effect. The parts `not_there` and `without_effect` of [`house.json`](year/house.json) and [`house-cep.json`](year/house-cep.json) show them.
- **The words of `only_with`,** which say how the parts of the building are arranged: [arrangements.yaml](arrangements.yaml).

## The timetables

Footnote 14 on p. 1409 gives the address of the workbook with the conventional timetables:

`https://rt-re-batiment.developpement-durable.gouv.fr/IMG/xlsx/2026-04-29_scenarios_conventionnels.xlsx`

What follows describes the file with SHA-256 `d5a1444ac9ae5adf20c0e696418b5c5a9364ff4cc5233558284b56d162f79d7c`. It is not in this repository: take it from there.

It has 28 sheets, one for each use, in the order of Table 4 (p. 57). `MI` is houses, `LC` flats, `BUR` offices. A sheet has pairs of tables. **The weekly one** has a row for each day, 1 (Monday) to 7, and in columns C to Z the hours 1 to 24 in legal time. **The yearly one** has a row for each week of the month, 1 to 5, and in columns C to N the months 1 to 12. The factor of an hour is the product of the two, except for the setpoints: see zone-schedules.

| What | Weekly table, row of its heading | Yearly table, row of its heading | Inputs of zone-schedules |
| --- | --- | --- | --- |
| Movement (« Mobilité ») | 12 | 22 | `p_s_mob`, `p_a_mob` |
| People there (« Occupation ») | 30 | 40 | `p_s_occ`, `p_a_occ` |
| Heating | 48 | 58 | `p_s_ch`, `p_a_ch` |
| Cooling | 66 | 76 | `p_s_fr`, `p_a_fr` |
| Ventilation | 84 | 94 | `p_s_vent`, `p_a_vent` |
| Lighting | 102 | 112 | `p_s_light`, `p_a_light` |
| Hot water | 123 | 133 | `p_s_ECS`, `p_a_ECS` |

The values start in the row below the heading. The setpoints are in rows 7 to 9, heating in column D and cooling in column E: normal, reduced for less than 48 hours, reduced for longer. They are `theta_iich_plus`, `theta_iich_0` and `theta_iich_minus`, and the same with `fr`.

Then comes a block for each kind of room, « Local N°1 » from row 141. For `MI` and `LC`:

| What | Where | Inputs of occupants-and-internal-gains |
| --- | --- | --- |
| Share of the area, « Ratel » | C144 | `Rat_loc` |
| Heat and moisture of one adult equivalent | C149, C150 | `Q_max_occ`, `w_max_occ` |
| How many of the people are there | Rows 153 and 163 | `t_s_occ`, `t_a_occ` |
| Heat of appliances for each m² | C173 | `Q_max_proc` |
| Its part in the hour and the week | Rows 176 and 186 | `t_s_ch`, `t_a_ch` |
| Other moisture for each m² | C196 | `w_max_proc` |
| Its part in the hour and the week | Rows 199 and 209 | `t_s_w`, `t_a_w` |

`LC` has a second kind of room further down, the circulation, and other uses have more. Find each by its heading and not by the number of its row.

**[`scenarios.json`](year/scenarios.json) has the same form with invented values.** A program that reads it needs no other structure for the official ones.

## The weather files

Annexe III calls them « fichiers météorologiques » (p. 1049) and gives no address. By Annexe II (part 2.2.1.1) they are typical years, one for each of eight climate zones, made from measurements of Météo-France from 2000 to 2018. We found no page that describes how the file is laid out. outdoor-climate needs from it, for each hour, the seven values marked Weather below, and the position of the sun (Table 1, pp. 28 and 29). Two things to check in the file that you have:

- **the unit of the angles of the sun.** The components take radians, as Table 1 prints;
- **the unit of the temperature of the sky.** See the reading `unit-of-the-sky-temperature` of sun-and-sky-on-a-surface.

Table 1 (p. 28) counts one hour in UTC + 1 and the others in UTC: see the readings of legal-time and `moment-of-the-sun-position` of sun-and-sky-on-a-surface.

## Values that a builder looks for in vain

| What | Where it comes from |
| --- | --- |
| High threshold of the degree-hours, `Seuil_haut` of cooling-lump-sum | Not in Annexe III. It is `DH_max`, the maximum of the regulation: annex of article R. 172-4 of the Code de la construction et de l'habitation. For houses it is 1250 °C·h in category 1 and 1850 in category 2. For flats it depends on more. Take the text of the date of the building permit. See the reading `value-of-the-high-threshold` |
| Limits of automatic shutters: `Eclim_auto`, `Toph_1limh_auto`, `Toph_1limb_auto`, `Vventlim_auto`, and the six hours `Hj_debut` and `Hj_fin` | The settings of the installed control. Table 33 (p. 181) prints no conventional value |
| Limits of a heat pump: `Lim_theta`, `theta_min_am`, `theta_max_av` | The maker. `Lim_theta` can say that there are none (p. 751) |
| Height of the exchanger in a tank, `z_ech` and `hrel_ech` | The maker's drawing of the tank. No default is printed: see its reading `no-height-known`. For the main heater the zone is 1 (Eq. 1947) |
| Kind of programmer, `Type_pgrm_ch` and `Type_pgrm_fr` of restart-of-heating | The control that the project installs. No conventional value is printed (p. 559) |

## Every input

A name that means the same thing everywhere has one row, with all components that take it. Else a name can stand in several rows, once for each component or machine. Units are those of [FORMAT.md](FORMAT.md): `1` is a number without a unit, `choice` one of the words that the component lists.

<!-- inputs: written by tools/inputs.py -->

### Place and weather

The weather files give one value for each of the 8,760 hours, at sea level.

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `departement` | choice | Project | The French département of the site | [outdoor-climate](components/outdoor-climate.yaml) |
| `Alt` | m | Project | Altitude of the site above sea level | [outdoor-climate](components/outdoor-climate.yaml), [cooling-lump-sum](components/cooling-lump-sum.yaml) |
| `Te0` | degC | Weather | Dry-bulb temperature of the outdoor air at sea level, as an ordinary thermometer shows it | [outdoor-climate](components/outdoor-climate.yaml) |
| `we0` | g/kg | Weather | Grams of water vapour per kg of dry air at sea level | [outdoor-climate](components/outdoor-climate.yaml) |
| `Teau0` | degC | Weather | Temperature of the cold water that supplies the hot water system, at altitude 0 | [outdoor-climate](components/outdoor-climate.yaml) |
| `T_eciel_0` | degC | Weather | Temperature of the sky in the weather file | [outdoor-climate](components/outdoor-climate.yaml) |
| `RdirnDn` | W/m**2 | Weather | Direct solar irradiance on a plane facing the sun | [outdoor-climate](components/outdoor-climate.yaml) |
| `Rdiff` | W/m**2 | Weather | Diffuse solar irradiance on a horizontal plane | [outdoor-climate](components/outdoor-climate.yaml) |
| `Vent` | m/s | Weather | Wind speed at a height of 10 m in the weather file, not yet multiplied by Cvent | [outdoor-climate](components/outdoor-climate.yaml) |
| `gamma` | 1 | Weather | Height of the sun above the horizon in radians: 0 at the horizon, π/2 overhead | [sun-and-sky-on-a-surface](components/sun-and-sky-on-a-surface.yaml), [shading-by-horizon](components/shading-by-horizon.yaml), [shading-by-masks](components/shading-by-masks.yaml) |
| `psi` | 1 | Weather | Azimuth of the sun in radians: 0 in the south, negative in the morning (east), positive in the afternoon (west) | [sun-and-sky-on-a-surface](components/sun-and-sky-on-a-surface.yaml), [shading-by-horizon](components/shading-by-horizon.yaml), [shading-by-masks](components/shading-by-masks.yaml) |
| `alpha` | 1 | Project | Direction that the surface faces, in degrees: 0 south, 90 west, 180 north, 270 or −90 east | [sun-and-sky-on-a-surface](components/sun-and-sky-on-a-surface.yaml), [shading-by-horizon](components/shading-by-horizon.yaml), [shading-by-masks](components/shading-by-masks.yaml) |
| `beta` | 1 | Project | Slope in degrees: 0 faces up, 90 is vertical, 180 faces down | [sun-and-sky-on-a-surface](components/sun-and-sky-on-a-surface.yaml), [shading-by-masks](components/shading-by-masks.yaml), [solar-panels](components/solar-panels.yaml) |
| `alb`, `alb_ecl` | 1 | Regulation | Share of the sunlight that the ground reflects. 0.2 by convention (Table 2, p. 35). `alb_ecl`: the same for visible light, also 0.2 by convention | [sun-and-sky-on-a-surface](components/sun-and-sky-on-a-surface.yaml) |
| `horizon` | choice | Project | Whether the surface has a horizon by sectors (E_AZ in the list of masks, p. 50) | [shading-by-horizon](components/shading-by-horizon.yaml) |
| `trees` | choice | Project | Whether it has deciduous trees (E_Az_cad, p. 50) | [shading-by-horizon](components/shading-by-horizon.yaml) |
| `gamma_i`, `gamma_i_cad` | 1 | Project | Height of the horizon in this sector in degrees, seen from the centre of the surface, with the natural and built masks that exist or are planned. `gamma_i_cad`: the same for the deciduous trees in leaf | [shading-by-horizon](components/shading-by-horizon.yaml) |
| `l_p` | m | Project | Width of the surface (lpb in Table 2) | [shading-by-masks](components/shading-by-masks.yaml) |
| `h_p` | m | Project | Height of the surface (hpb in Table 2) | [shading-by-masks](components/shading-by-masks.yaml) |
| `d_pg` | m | Project | Distance along the wall between the left edge of the surface and the left fin | [shading-by-masks](components/shading-by-masks.yaml) |
| `d_pd` | m | Project | Distance along the wall between the right edge of the surface and the right fin | [shading-by-masks](components/shading-by-masks.yaml) |
| `d_hm` | m | Project | How far the overhang sticks out. 0 if there is none | [shading-by-masks](components/shading-by-masks.yaml) |
| `d_hp` | m | Project | Height of the overhang above the upper edge of the surface (Figure 8) | [shading-by-masks](components/shading-by-masks.yaml) |
| `d_E` | m | Project | Horizontal distance between the surface and the distant vertical plane | [shading-by-masks](components/shading-by-masks.yaml) |

### Timetables

For the use of the building. The next section says where the file is and how to read it.

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `Usage_number` | choice | Project | Use of the zone, by its number in Table 4 (p. 57): 1 houses, 2 flats, 3 offices, 4 to 7 teaching and libraries, 8 to 11 hotels and so on | [zone-schedules](components/zone-schedules.yaml), [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml), [reference-area](components/reference-area.yaml), [monthly-needs-of-a-group](components/monthly-needs-of-a-group.yaml), [window-airflow](components/window-airflow.yaml), [shutter-closing](components/shutter-closing.yaml), [shutter-automation](components/shutter-automation.yaml), [zone-wind-leaks](components/zone-wind-leaks.yaml), [bbio-ventilation-flows](components/bbio-ventilation-flows.yaml), [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml), [summer-comfort-limit](components/summer-comfort-limit.yaml), [hot-water-pipes-of-a-group](components/hot-water-pipes-of-a-group.yaml), [light-of-common-parts](components/light-of-common-parts.yaml), [cooling-lump-sum](components/cooling-lump-sum.yaml) |
| `p_a_occ` | 1 | Timetable | 1 in a week in which the zone is used, 0 in holidays | [zone-schedules](components/zone-schedules.yaml), [occupancy-for-shutters](components/occupancy-for-shutters.yaml) |
| `p_s_occ` | 1 | Timetable | 1 in an hour of the week in which people are there, otherwise 0 | [zone-schedules](components/zone-schedules.yaml), [weekly-occupied-hours](components/weekly-occupied-hours.yaml), [occupancy-for-shutters](components/occupancy-for-shutters.yaml) |
| `p_a_mob`, `p_s_mob` | 1 | Timetable | Factor of the week for the use of lifts and shared rooms. `p_s_mob`: the same for the hour of the week | [zone-schedules](components/zone-schedules.yaml), [light-of-common-parts](components/light-of-common-parts.yaml) |
| `p_a_ch` | 1 | Timetable | Heating in this week: 1 as in the weekly table, 0 reduced for less than 48 hours, −1 reduced for longer | [zone-schedules](components/zone-schedules.yaml) |
| `p_s_ch` | 1 | Timetable | Heating in this hour of the week: 1 normal, 0 reduced for less than 48 hours, −1 reduced for longer | [zone-schedules](components/zone-schedules.yaml) |
| `p_a_fr` | 1 | Timetable | The same as p_a_ch for cooling | [zone-schedules](components/zone-schedules.yaml) |
| `p_s_fr` | 1 | Timetable | The same as p_s_ch for cooling | [zone-schedules](components/zone-schedules.yaml) |
| `p_a_vent`, `p_s_vent` | 1 | Timetable | Factor of the week for ventilation. `p_s_vent`: the same for the hour of the week. 1 is the flow for an occupied zone | [zone-schedules](components/zone-schedules.yaml) |
| `p_a_light`, `p_s_light` | 1 | Timetable | Factor of the week for lighting. `p_s_light`: the same for the hour of the week. 1 if lighting is allowed | [zone-schedules](components/zone-schedules.yaml) |
| `p_a_ECS` | 1 | Timetable | Factor of the week for hot water | [zone-schedules](components/zone-schedules.yaml), [hot-water-needs](components/hot-water-needs.yaml) |
| `p_s_ECS` | 1 | Timetable | Share of the weekly hot water that falls in this hour of the week | [zone-schedules](components/zone-schedules.yaml), [hot-water-needs](components/hot-water-needs.yaml) |
| `theta_iich_plus` | degC | Timetable | Heating setpoint in normal occupation | [zone-schedules](components/zone-schedules.yaml), [restart-of-heating](components/restart-of-heating.yaml) |
| `theta_iich_0` | degC | Timetable | Heating setpoint when reduced for less than 48 hours | [zone-schedules](components/zone-schedules.yaml) |
| `theta_iich_minus` | degC | Timetable | Heating setpoint when reduced for more than 48 hours | [zone-schedules](components/zone-schedules.yaml) |
| `theta_iifr_plus` | degC | Timetable | Cooling setpoint in normal occupation | [zone-schedules](components/zone-schedules.yaml), [window-opening](components/window-opening.yaml), [restart-of-heating](components/restart-of-heating.yaml), [summer-comfort-limit](components/summer-comfort-limit.yaml) |
| `theta_iifr_0` | degC | Timetable | Cooling setpoint when reduced for less than 48 hours | [zone-schedules](components/zone-schedules.yaml) |
| `theta_iifr_minus` | degC | Timetable | Cooling setpoint when reduced for more than 48 hours | [zone-schedules](components/zone-schedules.yaml) |
| `A_z` | m**2 | Project | Useful floor area of the zone, the sum of those of its groups (Eq. 28, p. 58) | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `A_gr` | m**2 | Project | Useful floor area of the group | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml), [group-exchanges](components/group-exchanges.yaml), [long-heat-storage](components/long-heat-storage.yaml), [season-running-sums](components/season-running-sums.yaml), [heating-and-cooling-need](components/heating-and-cooling-need.yaml), [fans-of-the-emitters](components/fans-of-the-emitters.yaml), [pipes-between-groups](components/pipes-between-groups.yaml), [cooling-pipes-between-groups](components/cooling-pipes-between-groups.yaml), [losses-of-the-shared-heating-pipes](components/losses-of-the-shared-heating-pipes.yaml), [floor-area-shares-of-a-generation](components/floor-area-shares-of-a-generation.yaml), [hot-water-needs](components/hot-water-needs.yaml), [artificial-lighting](components/artificial-lighting.yaml) |
| `Nb_lgt` | 1 | Project | Number of dwellings in the zone, for uses 1 and 2 | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `Rat_loc` | 1 | Timetable | Share of the kind of room in the useful area of the zone | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `is_hab` | 1 | Project | 1 for the dwelling rooms and 0 for the circulation, for uses 1 and 2 | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `N_occ_nom` | 1/m**2 | Timetable | Most people per m² of this kind of room | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `Q_max_occ` | W | Timetable | Heat of one person, in homes of one adult equivalent | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `w_max_occ` | kg/h | Timetable | Moisture of one person | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `Q_max_proc` | W/m**2 | Timetable | Most heat of appliances and other uses per m² of this kind of room | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml), [electricity-of-appliances](components/electricity-of-appliances.yaml) |
| `w_max_proc` | kg/(h*m**2) | Timetable | The same for moisture | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `t_a_occ`, `t_s_occ` | 1 | Timetable | Part of the people who are there, factor of the week, for this kind of room (Table 3, p. 53; Eqs. 37 and 38 print no index for it). `t_s_occ`: the same, factor of the hour | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `t_a_ch`, `t_s_ch` | 1 | Timetable | Part of the heat of appliances, factor of the week. `t_s_ch`: the same, factor of the hour | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml), [electricity-of-appliances](components/electricity-of-appliances.yaml) |
| `t_a_w`, `t_s_w` | 1 | Timetable | Part of the other moisture, factor of the week. `t_s_w`: the same, factor of the hour | [occupants-and-internal-gains](components/occupants-and-internal-gains.yaml) |
| `A_l` | m**2 | Project | Useful area of this kind of room in the zone: A_z * Rat_loc, as in Eq. 29 (p. 58) and occupants-and-internal-gains | [electricity-of-appliances](components/electricity-of-appliances.yaml) |

### Areas, walls and heat storage

The areas follow the definitions of the regulation. The heat that passes a wall, and the class of heat storage, are worked out by the Th-Bat rules.

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `SHAB_gr` | m**2 | Project | Living area of the group | [reference-area](components/reference-area.yaml), [monthly-needs-of-a-group](components/monthly-needs-of-a-group.yaml), [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml), [hot-water-needs](components/hot-water-needs.yaml) |
| `SU_gr` | m**2 | Project | Useful area of the group | [reference-area](components/reference-area.yaml), [monthly-needs-of-a-group](components/monthly-needs-of-a-group.yaml) |
| `inertia` | choice | Th-Bat rules | Daily inertia class | [group-exchanges](components/group-exchanges.yaml) |
| `A_mq_surf_entered` | 1 | Th-Bat rules | m² of heavy surface per m² of floor, for the class custom | [group-exchanges](components/group-exchanges.yaml) |
| `C_mq_surf_entered` | kJ/(m**2*K) | Th-Bat rules | Daily heat capacity per m² of floor, for the class custom | [group-exchanges](components/group-exchanges.yaml) |
| `inertia_seq` | choice | Th-Bat rules | Class of the two-week storage, printed 0 to 5 in this order (Table 54, p. 313) | [long-heat-storage](components/long-heat-storage.yaml) |
| `C_ms_surf_custom` | kJ/(K*m**2) | Th-Bat rules | Two-week heat capacity per m² of floor, used only for the class custom | [long-heat-storage](components/long-heat-storage.yaml) |
| `A_ms_surf` | 1 | Th-Bat rules | Exchange area of the two-week mass per m² of floor. The Th-Bat rules give it: A_mq_surf for the classes default and very-light, 2 for light, 2.5 for medium, 3 for heavy (Tables 89 and 110, pp. 318 and 367) | [long-heat-storage](components/long-heat-storage.yaml) |
| `inertia_ann` | choice | Th-Bat rules | Class of the yearly storage, printed 0 and 1 in this order (p. 313) | [long-heat-storage](components/long-heat-storage.yaml) |
| `C_ma_surf_custom` | kJ/(K*m**2) | Th-Bat rules | Yearly heat capacity per m² of floor, used only for the class custom | [long-heat-storage](components/long-heat-storage.yaml) |
| `A_ma_surf` | 1 | Th-Bat rules | Exchange area of the yearly mass per m² of floor | [long-heat-storage](components/long-heat-storage.yaml) |
| `other_side` | choice | Project | What the wall separates the group from: outdoors, or a buffer space (an unheated space between the group and outdoors) | [opaque-walls](components/opaque-walls.yaml) |
| `A_k` | m**2 | Project | Area | [opaque-walls](components/opaque-walls.yaml) |
| `U_k` | W/(m**2*K) | Th-Bat rules | Thermal transmittance as declared, surface resistances included, for the position Incl_k | [opaque-walls](components/opaque-walls.yaml) |
| `Incl_k` | choice | Project | The position for which U_k was calculated: vertical, horizontal with upward heat flow (a roof) or horizontal with downward heat flow (a floor) | [opaque-walls](components/opaque-walls.yaml) |
| `beta_k` | 1 | Project | Real slope in degrees: 0 faces up, 90 is vertical, 180 faces down | [opaque-walls](components/opaque-walls.yaml) |
| `Type_vegetal` | 1 | Project | 1 for a planted wall or roof, otherwise 0 | [opaque-walls](components/opaque-walls.yaml) |
| `S_f_c_k` | 1 | Th-Bat rules | Solar factor in conditions c: the share of the sunlight on the wall that enters as heat | [opaque-walls](components/opaque-walls.yaml) |
| `S_f_e_k` | 1 | Th-Bat rules | Solar factor in conditions e | [opaque-walls](components/opaque-walls.yaml) |
| `S_f_c_v_k` | 1 | Th-Bat rules | The same as S_f_c_k while the plants grow | [opaque-walls](components/opaque-walls.yaml) |
| `S_f_e_v_k` | 1 | Th-Bat rules | The same as S_f_e_k while the plants grow | [opaque-walls](components/opaque-walls.yaml) |
| `b_therm_k` | 1 | Project | Reduction of the heat loss by a buffer space (Eq. 111 or 126) | [opaque-walls](components/opaque-walls.yaml) |
| `b_solaire_k` | 1 | Project | Reduction of the solar heat by a buffer space (Eq. 112 or 127). 1 without a buffer space | [opaque-walls](components/opaque-walls.yaml) |
| `other_side` | choice | Project | What the bridge leads to: outdoors, or a buffer space (an unheated space between the group and outdoors) | [thermal-bridges](components/thermal-bridges.yaml) |
| `l_l` | m | Project | Length | [thermal-bridges](components/thermal-bridges.yaml) |
| `Psi_l` | W/(m*K) | Th-Bat rules | Linear thermal transmittance | [thermal-bridges](components/thermal-bridges.yaml) |
| `S_f_c_l` | m | Th-Bat rules | Solar factor in conditions c | [thermal-bridges](components/thermal-bridges.yaml) |
| `S_f_e_l` | m | Th-Bat rules | Solar factor in conditions e | [thermal-bridges](components/thermal-bridges.yaml) |
| `b_therm_l` | 1 | Project | Reduction of the heat loss by a buffer space (Eqs. 110 and 111, or Eq. 126) | [thermal-bridges](components/thermal-bridges.yaml) |
| `b_solaire_l` | 1 | Project | Reduction of the solar heat by a buffer space (Eq. 112 or 127). 1 without a buffer space | [thermal-bridges](components/thermal-bridges.yaml) |
| `V` | m**3 | Project | Volume of the group (Table 89, p. 544) | [water-balance-of-a-group](components/water-balance-of-a-group.yaml), [water-balance-with-drying](components/water-balance-with-drying.yaml) |

### Windows

One set for each window. A window without the thing that a row describes still needs a value: the invented house has one for each.

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `type_baie_l` | 1 | Project | Kind of window for the calculation of daylight (Table 35, p. 225, and p. 230). 0: in a large volume, vertical, or horizontal without lighting the volume evenly. 1: horizontal and lighting a large volume evenly. 2: in any other room, such as those of a house | [group-windows](components/group-windows.yaml) |
| `A_b` | m**2 | Project | Area of the window (p. 225) | [group-windows](components/group-windows.yaml), [window-factors](components/window-factors.yaml), [window-heat-and-light](components/window-heat-and-light.yaml) |
| `alpha_b` | 1 | Project | Direction the window faces, in degrees: 0 south, 90 west, 180 north, 270 east (Table 45, p. 273) | [group-windows](components/group-windows.yaml), [window-airflow](components/window-airflow.yaml) |
| `beta_b` | 1 | Project | Slope in degrees: 0 faces up, 90 is vertical (p. 225) | [group-windows](components/group-windows.yaml), [window-heat-and-light](components/window-heat-and-light.yaml), [window-airflow](components/window-airflow.yaml) |
| `protection` | choice | Project | The first movable protection | [window-factors](components/window-factors.yaml), [window-heat-and-light](components/window-heat-and-light.yaml), [shutter-closing](components/shutter-closing.yaml) |
| `slats` | choice | Project | How the slats of a venetian blind stand in Th-B and Th-C (p. 234) | [window-factors](components/window-factors.yaml) |
| `bare_factors_c` | choice | Project | Whether the solar factors of the bare window under conditions c are known, or follow from those under conditions e (Eq. 215). Give the parts of the Th-S rules if you can: see the reading parts-of-the-default | [window-factors](components/window-factors.yaml) |
| `Sw1_sp_c` | 1 | Th-Bat rules | Bare window, conditions c: share of the sunlight that enters as short-wave radiation. The three have no effect where the default is used | [window-factors](components/window-factors.yaml) |
| `Sw2_sp_c` | 1 | Th-Bat rules | Bare window, conditions c: share of the sunlight that the window gives to the room by long-wave radiation and convection | [window-factors](components/window-factors.yaml) |
| `Sw3_sp_c` | 1 | Th-Bat rules | Bare window, conditions c: share of the sunlight that comes in through a ventilated air gap on the inside | [window-factors](components/window-factors.yaml) |
| `Sw1_sp_e` | 1 | Th-Bat rules | The same as Sw1_sp_c under conditions e | [window-factors](components/window-factors.yaml) |
| `Sw2_sp_e` | 1 | Th-Bat rules | The same as Sw2_sp_c under conditions e | [window-factors](components/window-factors.yaml) |
| `Sw3_sp_e` | 1 | Th-Bat rules | The same as Sw3_sp_c under conditions e | [window-factors](components/window-factors.yaml) |
| `Sw1_ap_c` | 1 | Th-Bat rules | The same as Sw1_sp_c with a shutter or a roller blind in place | [window-factors](components/window-factors.yaml) |
| `Sw2_ap_c` | 1 | Th-Bat rules | The same as Sw2_sp_c with a shutter or a roller blind in place | [window-factors](components/window-factors.yaml) |
| `Sw3_ap_c` | 1 | Th-Bat rules | The same as Sw3_sp_c with a shutter or a roller blind in place | [window-factors](components/window-factors.yaml) |
| `Sw1_ap_e` | 1 | Th-Bat rules | The same as Sw1_ap_c under conditions e | [window-factors](components/window-factors.yaml) |
| `Sw2_ap_e` | 1 | Th-Bat rules | The same as Sw2_ap_c under conditions e | [window-factors](components/window-factors.yaml) |
| `Sw3_ap_e` | 1 | Th-Bat rules | The same as Sw3_ap_c under conditions e | [window-factors](components/window-factors.yaml) |
| `Tli_ap` | 1 | Th-Bat rules | Light transmission of the window with a shutter or a roller blind in place, the same for direct, diffuse and reflected light (Eqs. 214 and 217) | [window-factors](components/window-factors.yaml) |
| `Tlid_ap` | 1 | Th-Bat rules | The part of Tli_ap that turns direct light into diffuse light. 0 if it is not known (Eq. 218, p. 239) | [window-factors](components/window-factors.yaml) |
| `Sw1_ap_dir_s` | 1 | Th-Bat rules | Venetian blind, conditions c: share of the direct sunlight that enters as short-wave radiation | [window-factors](components/window-factors.yaml) |
| `Sw2_ap_dir_s` | 1 | Th-Bat rules | Venetian blind, conditions c: share of the direct sunlight that the window gives to the room by long-wave radiation and convection | [window-factors](components/window-factors.yaml) |
| `Sw3_ap_dir_s` | 1 | Th-Bat rules | Venetian blind, conditions c: share of the direct sunlight that comes in through a ventilated air gap on the inside | [window-factors](components/window-factors.yaml) |
| `Sw1_ap_dif_s` | 1 | Th-Bat rules | The same as Sw1_ap_dir_s for diffuse sunlight | [window-factors](components/window-factors.yaml) |
| `Sw2_ap_dif_s` | 1 | Th-Bat rules | The same as Sw2_ap_dir_s for diffuse sunlight | [window-factors](components/window-factors.yaml) |
| `Sw3_ap_dif_s` | 1 | Th-Bat rules | The same as Sw3_ap_dir_s for diffuse sunlight | [window-factors](components/window-factors.yaml) |
| `Sw1_ap_ref_s` | 1 | Th-Bat rules | The same as Sw1_ap_dir_s for sunlight reflected by the ground | [window-factors](components/window-factors.yaml) |
| `Sw2_ap_ref_s` | 1 | Th-Bat rules | The same as Sw2_ap_dir_s for sunlight reflected by the ground | [window-factors](components/window-factors.yaml) |
| `Sw3_ap_ref_s` | 1 | Th-Bat rules | The same as Sw3_ap_dir_s for sunlight reflected by the ground | [window-factors](components/window-factors.yaml) |
| `Tli_ap_dir_s` | 1 | Th-Bat rules | Venetian blind: transmission of direct light | [window-factors](components/window-factors.yaml) |
| `Tlid_ap_dir_s` | 1 | Th-Bat rules | The part of Tli_ap_dir_s that turns direct light into diffuse light | [window-factors](components/window-factors.yaml) |
| `Tld_ap_dif_s` | 1 | Th-Bat rules | Venetian blind: transmission of diffuse light | [window-factors](components/window-factors.yaml) |
| `Tld_ap_ref_s` | 1 | Th-Bat rules | Venetian blind: transmission of light reflected by the ground | [window-factors](components/window-factors.yaml) |
| `Tlid_ap_ref_s` | 1 | Th-Bat rules | The part of Tld_ap_ref_s that turns this light into diffuse light | [window-factors](components/window-factors.yaml) |
| `Sw1_ap_dir_90` | 1 | Th-Bat rules | Venetian blind with vertical slats, conditions e: share of the direct sunlight that enters as short-wave radiation | [window-factors](components/window-factors.yaml) |
| `Sw2_ap_dir_90` | 1 | Th-Bat rules | Venetian blind with vertical slats, conditions e: share of the direct sunlight that the window gives to the room by long-wave radiation and convection | [window-factors](components/window-factors.yaml) |
| `Sw3_ap_dir_90` | 1 | Th-Bat rules | Venetian blind with vertical slats, conditions e: share of the direct sunlight that comes in through a ventilated air gap on the inside | [window-factors](components/window-factors.yaml) |
| `Sw1_ap_dif_90` | 1 | Th-Bat rules | Venetian blind with vertical slats, conditions e: share of the diffuse sunlight that enters as short-wave radiation | [window-factors](components/window-factors.yaml) |
| `Sw2_ap_dif_90` | 1 | Th-Bat rules | The same as Sw2_ap_dir_90 for diffuse sunlight | [window-factors](components/window-factors.yaml) |
| `Sw3_ap_dif_90` | 1 | Th-Bat rules | The same as Sw3_ap_dir_90 for diffuse sunlight | [window-factors](components/window-factors.yaml) |
| `Sw1_ap_ref_90` | 1 | Th-Bat rules | Venetian blind with vertical slats, conditions e: share of the sunlight reflected by the ground that enters as short-wave radiation | [window-factors](components/window-factors.yaml) |
| `Sw2_ap_ref_90` | 1 | Th-Bat rules | The same as Sw2_ap_dir_90 for sunlight reflected by the ground | [window-factors](components/window-factors.yaml) |
| `Sw3_ap_ref_90` | 1 | Th-Bat rules | The same as Sw3_ap_dir_90 for sunlight reflected by the ground | [window-factors](components/window-factors.yaml) |
| `Tli_ap_dir_90` | 1 | Th-Bat rules | Venetian blind with vertical slats: transmission of direct light | [window-factors](components/window-factors.yaml) |
| `Tlid_ap_dir_90` | 1 | Th-Bat rules | The part of Tli_ap_dir_90 that turns direct light into diffuse light | [window-factors](components/window-factors.yaml) |
| `Tld_ap_dif_90` | 1 | Th-Bat rules | The same as Tli_ap_dir_90 for diffuse light | [window-factors](components/window-factors.yaml) |
| `Tld_ap_ref_90` | 1 | Th-Bat rules | The same as Tli_ap_dir_90 for light reflected by the ground | [window-factors](components/window-factors.yaml) |
| `Tlid_ap_ref_90` | 1 | Th-Bat rules | The part of Tld_ap_ref_90 that turns this light into diffuse light | [window-factors](components/window-factors.yaml) |
| `Rouvmax_b` | 1 | Project | Largest share of this area that can be opened (p. 228). Page 267 says that it refers to the same area, fixed parts included, and Table 44 there gives default values | [window-factors](components/window-factors.yaml) |
| `U_sp_vert`, `U_sp_horiz` | W/(m**2*K) | Th-Bat rules | Thermal transmittance of the window without its protection in place, in vertical position. `U_sp_horiz`: the same in horizontal position | [window-heat-and-light](components/window-heat-and-light.yaml) |
| `U_ap_vert`, `U_ap_horiz` | W/(m**2*K) | Th-Bat rules | Thermal transmittance of the window with its first protection in place, in vertical position. `U_ap_horiz`: the same in horizontal position | [window-heat-and-light](components/window-heat-and-light.yaml) |
| `other_side` | choice | Project | What is on the other side of the window: outdoors, or a buffer space (an unheated space between the group and outdoors) | [window-heat-and-light](components/window-heat-and-light.yaml) |
| `b_therm_b` | 1 | Project | Reduction of the heat loss by a buffer space (Eq. 111 or 126) | [window-heat-and-light](components/window-heat-and-light.yaml) |
| `b_solaire_b` | 1 | Project | Reduction of the solar heat by a buffer space (Eq. 112 or 127). 1 without a buffer space | [window-heat-and-light](components/window-heat-and-light.yaml) |
| `b_ecl_b` | 1 | Project | Reduction of the light by a buffer space (Eq. 113 or 129). 1 without a buffer space | [window-heat-and-light](components/window-heat-and-light.yaml), [shutter-closing](components/shutter-closing.yaml), [shutter-automation](components/shutter-automation.yaml) |
| `management` | choice | Project | Who moves the first protection | [window-heat-and-light](components/window-heat-and-light.yaml), [window-opening](components/window-opening.yaml), [shutter-closing](components/shutter-closing.yaml) |
| `second_protection` | choice | Project | Whether the window has a second protection, against glare | [window-heat-and-light](components/window-heat-and-light.yaml), [shutter-closing](components/shutter-closing.yaml) |
| `Tli_sp` | 1 | Th-Bat rules | Light transmission of the bare window | [window-heat-and-light](components/window-heat-and-light.yaml) |
| `Tlid_sp` | 1 | Th-Bat rules | The part of Tli_sp that turns direct light into diffuse light. 0 for clear glass, and where it is not known (Eq. 218, p. 239) | [window-heat-and-light](components/window-heat-and-light.yaml) |
| `flats_crossed` | choice | Project | For flats only: whether air can cross the group | [window-airflow](components/window-airflow.yaml) |
| `tall` | choice | Project | Whether the group is one of the two exceptions on p. 266: houses, or tall rooms | [window-airflow](components/window-airflow.yaml) |
| `dz_ouv` | m | Project | Difference in height between the bottom of the lowest opening part and the top of the highest one | [window-airflow](components/window-airflow.yaml) |
| `Typo_PM` | choice | Product | How well the first protection lets air through when closed (Table 40, p. 253): 0 insulating, or the default, and then a closed one lets no air through, 1 less than 10 % open, 2 from 10 to 30 %, 3 from 30 to 50 %, 4 more than 50 % or pushed outwards, 5 no protection | [window-airflow](components/window-airflow.yaml) |
| `settings` | choice | Project | Whether the automatic control has the default settings or its own (p. 264) | [window-opening](components/window-opening.yaml) |
| `expo_BR` | choice | Project | Noise class of the window, BR1 the quietest | [window-opening](components/window-opening.yaml) |
| `Pocc` | 1 | Regulation | Share of the windows, in an occupied group, where an occupant can act | [window-opening](components/window-opening.yaml) |
| `own_ouv2` | degC | Project | Own settings: room temperature from which the control opens the window fully | [window-opening](components/window-opening.yaml) |
| `own_ouv1` | degC | Project | Own settings: room temperature at which it starts to open | [window-opening](components/window-opening.yaml) |
| `own_fer1` | degC | Project | Own settings: room temperature at which it starts to close | [window-opening](components/window-opening.yaml) |
| `own_fer2` | degC | Project | Own settings: room temperature at which it is shut | [window-opening](components/window-opening.yaml) |
| `own_seuil_bas` | degC | Project | Own settings: outdoor temperature up to which the window stays shut | [window-opening](components/window-opening.yaml) |
| `own_seuil_haut` | degC | Project | Own settings: outdoor temperature from which it may open fully | [window-opening](components/window-opening.yaml) |
| `own_dtheta_ext_int` | K | Project | Own settings: how much cooler than the room it must be outside | [window-opening](components/window-opening.yaml) |
| `side` | choice | Project | Where it hangs | [shutter-closing](components/shutter-closing.yaml) |
| `drive` | choice | Project | Type-GPM 2 (moved by hand) or 3 (by a motor that a person switches) | [shutter-closing](components/shutter-closing.yaml) |
| `presence_detector` | choice | Project | Printed as detec_pres | [shutter-closing](components/shutter-closing.yaml) |
| `Vventlim_auto` | m/s | Project | Wind speed from which the automatic control raises a roller blind on the outside. Table 33 (p. 181) prints no conventional value, so the project must give it | [shutter-closing](components/shutter-closing.yaml) |
| `type_horl` | choice | Project | How the control tells day from night: not at all, by the light, or by hours that the project gives | [shutter-automation](components/shutter-automation.yaml) |
| `Hj_debut_1`, `Hj_debut_2`, `Hj_debut_3` | h | Project | Legal time at which the day starts in winter, with set times (Figure 29, p. 191, printed empty). `Hj_debut_2`: the same between seasons. `Hj_debut_3`: the same in summer | [shutter-automation](components/shutter-automation.yaml) |
| `Hj_fin_1`, `Hj_fin_2`, `Hj_fin_3` | h | Project | Legal time at which the day ends in winter. `Hj_fin_2`: the same between seasons. `Hj_fin_3`: the same in summer | [shutter-automation](components/shutter-automation.yaml) |
| `Eclim_auto` | lx | Project | Light on the window from which it counts as bright. Table 33 (p. 181) prints no conventional value | [shutter-automation](components/shutter-automation.yaml) |
| `Toph_1limh_auto` | degC | Project | Operative temperature above which the room counts as warm. No conventional value | [shutter-automation](components/shutter-automation.yaml) |
| `Toph_1limb_auto` | degC | Project | Operative temperature below which it counts as cool. No conventional value | [shutter-automation](components/shutter-automation.yaml) |

### Air through the building and its vents

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `logements_traversants_ete` | 1 | Project | 1 if the flats of the zone count as crossing for summer comfort (p. 143), otherwise 0 | [zone-wind-leaks](components/zone-wind-leaks.yaml) |
| `portes_detalonnees` | 1 | Project | 1 if the inside doors on the way from one facade to the other leave a gap underneath (p. 143), otherwise 0 | [zone-wind-leaks](components/zone-wind-leaks.yaml) |
| `h_zone` | m | Project | Height between the lowest and the highest point of the zone (Table 21) | [zone-wind-leaks](components/zone-wind-leaks.yaml), [zone-air-balance](components/zone-air-balance.yaml) |
| `h_plancher` | m | Project | Height of the lowest point of the zone above the ground outside (Table 21) | [zone-wind-leaks](components/zone-wind-leaks.yaml), [zone-air-balance](components/zone-air-balance.yaml) |
| `origine_Q_4Pa` | choice | Project | Where the permeability comes from: a test of this building or an approved quality procedure (measured), a test of a sample (sampled), or Table 30 (default). The default is only for buildings to which article 19 of the arrêté sets no requirement (p. 154) | [zone-wind-leaks](components/zone-wind-leaks.yaml) |
| `travaux_restants` | 1 | Project | 1 if work that can make a dwelling leakier remains to be done after delivery and nothing was prepared to avoid it (p. 153), otherwise 0 | [zone-wind-leaks](components/zone-wind-leaks.yaml) |
| `Q_4Pa_mesure` | m**3/(h*m**2) | Project | Measured leakage at 4 Pa per m² of envelope without the lowest floor, before the two corrections. With default it is not used: pass any number that is not negative | [zone-wind-leaks](components/zone-wind-leaks.yaml) |
| `inclinaison_toit` | choice | Project | Angle of the roof from the vertical in degrees, by the columns of Table 23 (p. 145): a flat roof is above-80 | [zone-wind-leaks](components/zone-wind-leaks.yaml) |
| `z` | m | Project | Altitude of the site above sea level (Table 21), the input Alt of outdoor-climate | [zone-air-balance](components/zone-air-balance.yaml) |
| `regulation` | choice | Product | Kind of the inlets, the same in the whole zone, as p. 150 wants one dP_1 and one dP_2 | [zone-air-balance](components/zone-air-balance.yaml) |
| `dP_1` | Pa | Product | Pressure difference at which regulation starts (Table 21) | [zone-air-balance](components/zone-air-balance.yaml) |
| `dP_2` | Pa | Product | Pressure difference at which regulation ends (Table 21) | [zone-air-balance](components/zone-air-balance.yaml) |
| `M` | m**3/h | Product | Module of all air inlets of the group together (Table 21). 0 without inlets | [zone-air-balance](components/zone-air-balance.yaml) |
| `M_prime` | m**3/h | Product | Module of their regulation defect (Table 21, printed M′) | [zone-air-balance](components/zone-air-balance.yaml) |
| `r` | 1 | Product | What remains of the flow when it goes backward through the inlets of the group (Eq. 146, p. 148). 1 without an anti-backflow device, 0 when it closes fully | [zone-air-balance](components/zone-air-balance.yaml) |
| `Dugd_projet` | h | Project | Hours per week at the high flow for the installed devices, by the second Table 57 (p. 336) and note 3 (p. 337) | [bbio-ventilation-flows](components/bbio-ventilation-flows.yaml) |
| `q_spec_rep_conv_pointe` | m**3/h | Project | High flow drawn out of the group, homes only, not negative (Table 56, p. 327) | [bbio-ventilation-flows](components/bbio-ventilation-flows.yaml) |
| `q_spec_rep_conv_base` | m**3/h | Project | Normal flow drawn out, likewise | [bbio-ventilation-flows](components/bbio-ventilation-flows.yaml) |
| `q_spec_souffle_conv_pointe` | m**3/h | Project | High flow blown into the group, likewise | [bbio-ventilation-flows](components/bbio-ventilation-flows.yaml) |
| `q_spec_souffle_conv_base` | m**3/h | Project | Normal flow blown in, likewise (Table 56, p. 328) | [bbio-ventilation-flows](components/bbio-ventilation-flows.yaml) |
| `q_spec_rep_conv_pointe` | m**3/h | Project | High flow of the outlet, not negative (Table 56, p. 327) | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `debit_de_base` | choice | Project | Where the normal flow comes from: chosen for hygiene, or from the assessment of a system that follows humidity | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `q_base_hygiene` | m**3/h | Project | Normal flow of the outlet under the rules on hygiene, not negative (Table 56, p. 327, printed qspec,rep,conv_base) | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `Qvarep_spec` | m**3/h | Product | The value Qvarepspec of the assessment (p. 332) | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `n_manual`, `n_timed` | 1 | Project | Number of manual devices that switch this outlet to the high flow. Give 1 if nothing is known (Table 57, p. 336). `n_timed`: the same for devices that switch back by themselves | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `composants` | choice | Product | Line of Table 58: default, certified self-regulating, or certified humidity-controlled with an assessment | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `Cdep_eval` | 1 | Product | Cdep in the assessment | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `Cletres` | choice | Project | Airtightness class of the ducts, DEF if unknown | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `pression` | choice | Project | Pressure in the ducts by Table 60 (p. 340). low is for mechanical extraction at low pressure, the system of sheet 6.4 (p. 396) | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `Is_surf_cond_def` | choice | Project | 1 if the ducts have the default values, 0 if the project gives A_cond_projet and Ratfuitevc_projet | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `A_cond_projet` | m**2 | Project | Outer area of all extract ducts | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `Ratfuitevc_projet` | 1 | Project | Share of these ducts inside the heated volume, 0 to 1 | [extract-ventilation-of-a-dwelling](components/extract-ventilation-of-a-dwelling.yaml) |
| `Pventbase` | W | Product | Electric power of the fan at the normal flow (Table 64, p. 402) | [extract-fan](components/extract-fan.yaml) |
| `Pventpointe` | W | Product | Electric power of the fan at the high flow (Table 64, p. 402) | [extract-fan](components/extract-fan.yaml) |
| `P_vent_rafnoc_rep` | W | Product | Electric power of the extract fan while that function runs (Table 75, p. 463), at the flow that then passes the fan | [extract-fan](components/extract-fan.yaml) |
| `R_rep` | m**2*K/W | Project | Thermal resistance of the ducts outside the heated volume (Table 64, p. 402). The text gives no default value | [extract-fan](components/extract-fan.yaml) |
| `b` | 1 | Project | How cold the surroundings of these ducts are: 0 as warm as the group, 1 as cold as outdoors (Table 64, p. 402) | [extract-fan](components/extract-fan.yaml) |
| `R_rep`, `R_sou` | m**2*K/W | Project | Thermal resistance of the extract ducts outside the heated volume (Table 61, p. 344). We saw no default value. `R_sou`: the same for the supply ducts | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `Dugd` | h | Project | Hours per week at the high flow (Table 61, p. 344) | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `Pvent_base_rep`, `Pvent_pointe_rep` | W | Product | Electric power of the extract fan at the normal flow (Table 61, p. 344). `Pvent_pointe_rep`: the same at the high flow | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `P_vent_rafnoc_rep` | W | Product | Electric power of the extract fan while that function runs (Table 75, p. 463), at the flow that then passes the fan | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `P_vent_rafnoc_souf` | W | Product | Electric power of the supply fan while that function runs (Table 75, p. 463), at the flow that then passes the fan | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `epsilon_saisi` | 1 | Product | Efficiency of the exchanger as documented, 0 to 1 (Table 61, p. 346): the share of the temperature difference that the fresh air recovers | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `statut_echangeur` | choice | Product | What supports that value. Printed idstatut_echangeur 0, 1 and 2. declared if nothing is known (Table 61, p. 346) | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `P_ech` | W | Product | Electric power of the exchanger, for the motor of a rotary one (Table 61, p. 346) | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `theta_s_ech_rep_LIM` | degC | Product | Lowest temperature allowed for the stale air behind the exchanger, −10 to 10 (Table 61, p. 347). Table 62 (p. 379) has a default of 5 °C for homes, as "autres cas" | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `isbypass` | choice | Product | 1 if the exchanger has a bypass, or can stop if it is rotary (p. 377) | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `theta_ext_bypass_hiver`, `theta_ext_bypass_ete` | degC | Product | The bypass can open only above this outdoor temperature, in the heating season (Table 61, p. 345). We saw no default. `theta_ext_bypass_ete`: the same in the rest of the year | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `theta_int_bypass_hiver`, `theta_int_bypass_ete` | degC | Product | The bypass can open only above this indoor temperature, in the heating season (Table 61, p. 345). `theta_int_bypass_ete`: the same in the rest of the year | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |
| `b_et` | 1 | Project | How cold the place with the ducts is: 0 as warm as the group, 1 as cold as outdoors (bet, Table 61, p. 343) | [balanced-ventilation-of-a-dwelling](components/balanced-ventilation-of-a-dwelling.yaml) |

### Heating and cooling in the rooms

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `i_clim` | 1 | Project | 1 if the group has a cooling system, otherwise 0 (p. 90) | [season-of-the-day](components/season-of-the-day.yaml), [heating-and-cooling-need](components/heating-and-cooling-need.yaml), [season-of-a-generation](components/season-of-a-generation.yaml), [running-season-of-a-group](components/running-season-of-a-group.yaml) |
| `id_em_chaud` | 1 | Project | 1 if the emitter can heat, otherwise 0 (p. 506) | [heating-and-cooling-need](components/heating-and-cooling-need.yaml), [fans-of-the-emitters](components/fans-of-the-emitters.yaml) |
| `id_em_froid` | 1 | Project | 1 if it can cool, otherwise 0 | [heating-and-cooling-need](components/heating-and-cooling-need.yaml), [fans-of-the-emitters](components/fans-of-the-emitters.yaml) |
| `Type_pgrm_ch` | choice | Project | Programmer for heating (p. 559): 1 a clock with fixed times, 2 such a clock with a control by the room, 3 an optimiser. It comes from the project: Table 91 (p. 557) prints no conventional value | [restart-of-heating](components/restart-of-heating.yaml) |
| `Type_pgrm_fr` | choice | Project | Programmer for cooling (p. 559): 1 and 2 as for heating, 3 no clock. No conventional value either | [restart-of-heating](components/restart-of-heating.yaml) |
| `Rat_s_ch` | 1 | Project | Floor area of the rooms that the emitter heats, divided by the floor area of the group | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `Rat_t_ch` | 1 | Project | Part of the heating of those rooms that this emitter provides. 1 if it is alone there, and no link gives that 1: the emitter of a bathroom beside a stove has it (p. 533) | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `appliance` | choice | Product | Stove-or-insert has its own tables, also if it burns gas (p. 535). joule is direct electric heating, for which p. 517 allows a lower certified value | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `convection` | choice | Product | Row of Table 85, p. 515. warm-air: convectors, fan coils, unit heaters. radiant-on-wall: radiant panels and hot water radiators. floor-or-stove: heated floors, low temperature gas radiant tubes, luminous gas panels, inserts and wood stoves that do not store heat. heated-wall-or-ceiling-panel: heated walls, radiant ceiling panels, radiant cassettes at low or medium temperature, stoves that store heat. heated-ceiling-or-infrared: heated ceilings and electric medium or short infrared | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `spatial_source` | choice | Product | Where the variation in space comes from: the class of the emitter, or a value that can be justified (p. 513) | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `class_em` | choice | Product | Class of the emitter (p. 513) | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `h_sp` | m | Project | Height of the ceiling of the rooms that the emitter heats | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `levels` | choice | Project | Storeys that a stove or insert heats | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `delta_vs_own` | K | Product | Justified variation in space | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `temporal_source` | choice | Product | Where the variation in time comes from: Table 87, a certified value, or a test by an accredited laboratory (p. 517) | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `full_stop` | choice | Product | Whether the control and the emitter together can stop the heat completely. No effect unless temporal_source is default, or on a stove or insert | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `stove_control` | choice | Product | Control of a stove or insert | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `delta_vt_own` | K | Product | Certified or tested variation in time, as measured: the 0.5 K for a tested one is added here. No effect with the default | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `Id_detection_presence` | 1 | Project | 1 if all emitters in the rooms that this one serves follow the presence of people, room by room, otherwise 0 (p. 508) | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `loses_behind` | choice | Project | Whether the emitter is built into a floor, wall or ceiling with outdoors, the ground, a crawl space or an unheated space on the other side | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `R_i` | m**2*K/W | Th-Bat rules | Thermal resistance between the heating layer and the room, surface resistance R_si included | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `U_e` | W/(m**2*K) | Th-Bat rules | Equivalent thermal transmittance of that floor | [equivalent-emitter-of-a-group](components/equivalent-emitter-of-a-group.yaml) |
| `Rat_s_fr` | 1 | Project | Floor area of the rooms that the emitter cools, divided by the floor area of the group. 0 if it only heats | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `Rat_t_fr` | 1 | Project | Part of the cooling of those rooms that this emitter provides. 1 if it is alone there | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `convection` | choice | Product | Row of Table 86, p. 517. cold-air: air that is blown, as by fan coils. cooled-ceiling: also cooled panels on a ceiling | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `spatial_source` | choice | Product | Where the variation in space comes from: the class of the emitter, or a value that can be justified (p. 515) | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `class_em` | choice | Product | Class of the emitter for cooling (p. 515), which is not its class for heating | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `h_sp` | m | Project | Height of the ceiling of the rooms that the emitter cools | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `delta_vs_own` | K | Product | Justified variation in space, with the sign of Table 84: see the reading sign-of-the-variation-in-space | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `temporal_source` | choice | Product | Where the variation in time comes from: Table 87, a certified value, or a test by an accredited laboratory (p. 517) | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `full_stop` | choice | Product | Whether the control and the emitter together can stop the cooling completely. No effect unless temporal_source is default | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `delta_vt_own` | K | Product | Certified or tested variation in time, a negative number. No effect with the default | [equivalent-cooling-emitter-of-a-group](components/equivalent-cooling-emitter-of-a-group.yaml) |
| `poele` | choice | Product | Kind of stove or insert. wood-with-thermostat: it can be stopped by hand and controls itself by the indoor temperature (p. 532). wood-by-hand: any other wood stove | [emitter-shares-with-a-stove](components/emitter-shares-with-a-stove.yaml) |
| `S_A` | m**2 | Project | Floor area of part A, the day rooms where the stove stands | [emitter-shares-with-a-stove](components/emitter-shares-with-a-stove.yaml) |
| `S_B` | m**2 | Project | Floor area of part B, the other rooms that the stove serves | [emitter-shares-with-a-stove](components/emitter-shares-with-a-stove.yaml) |
| `S_SDB` | m**2 | Project | Floor area of the bathrooms | [emitter-shares-with-a-stove](components/emitter-shares-with-a-stove.yaml) |
| `S_hors` | m**2 | Project | Floor area of the rooms that the stove does not serve: those above the limit of 100 m² and those that its heat cannot reach | [emitter-shares-with-a-stove](components/emitter-shares-with-a-stove.yaml) |
| `Gest_VCV` | choice | Product | Control of the fans | [fans-of-the-emitters](components/fans-of-the-emitters.yaml) |
| `i_spv` | 1 | Product | 1 if the fan has a super low speed that it takes by itself, otherwise 0 | [fans-of-the-emitters](components/fans-of-the-emitters.yaml) |
| `P_VCV_GV`, `P_VCV_MV`, `P_VCV_PV`, `P_VCV_SPV` | W | Product | Electric power of the fans of the emitter at high speed. `P_VCV_MV`: the same at middle speed. `P_VCV_PV`: the same at low speed. `P_VCV_SPV`: the same at super low speed | [fans-of-the-emitters](components/fans-of-the-emitters.yaml) |
| `Q_v_recirc_GV`, `Q_v_recirc_MV`, `Q_v_recirc_PV` | m**3/h | Product | Air of the room that passes the emitter at high speed. `Q_v_recirc_MV`: the same at middle speed. `Q_v_recirc_PV`: the same at low speed | [fans-of-the-emitters](components/fans-of-the-emitters.yaml) |
| `batterie` | choice | Project | The cooling coil, printed idregul_batt (Table 81, p. 507). modulated (0): the flow of water follows the need, so the temperature of the coil changes. constant (1): any other coil | [cooling-coils-of-the-emitters](components/cooling-coils-of-the-emitters.yaml) |
| `id_type` | choice | Project | Network that brings the cold (not the heat) to the emitter, printed idtype with 2nd above (p. 527; Table 81, p. 509). fictitious (0): none, as in an air conditioner whose refrigerant evaporates in the coil | [cooling-coils-of-the-emitters](components/cooling-coils-of-the-emitters.yaml) |
| `id_gest_fr` | choice | Project | Which temperature of that network is kept constant when it cools: 1 or 2 | [cooling-coils-of-the-emitters](components/cooling-coils-of-the-emitters.yaml) |
| `theta_dep_dim_fr` | degC | Project | Design temperature of the water that goes to the emitters (Table 81, p. 509) | [cooling-coils-of-the-emitters](components/cooling-coils-of-the-emitters.yaml), [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml), [cooling-pipes-between-groups](components/cooling-pipes-between-groups.yaml) |
| `theta_ret_dim_fr` | degC | Project | Design temperature of the water that comes back | [cooling-coils-of-the-emitters](components/cooling-coils-of-the-emitters.yaml), [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml), [cooling-pipes-between-groups](components/cooling-pipes-between-groups.yaml) |
| `dtheta_em_dim_fr` | K | Project | Design difference between the two, printed Δθem_dim_fr | [cooling-coils-of-the-emitters](components/cooling-coils-of-the-emitters.yaml), [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml), [cooling-pipes-between-groups](components/cooling-pipes-between-groups.yaml) |

### Pipes for heating and cooling

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `id_debit_ch` | choice | Project | How the heat is adjusted to the demand (Table 95, p. 570). continuous (1): constant flow in the whole hour, and the drop in temperature changes. intermittent (2): constant flow, switched on and off. variable (3): the flow changes | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) |
| `id_gest_ch` | choice | Project | What the control keeps to (p. 576): a constant departure temperature (1), a constant return temperature (2), or a departure temperature that follows the weather (3) | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) |
| `id_circ_ch` | choice | Project | Pump of these pipes (Table 95, p. 571): none (0), constant speed (1), variable speed that keeps the pressure difference constant (2), variable speed that lowers it (3) | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) |
| `theta_dep_dim_ch` | degC | Project | Design departure temperature | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml), [pipes-between-groups](components/pipes-between-groups.yaml) |
| `theta_ret_dim_ch` | degC | Project | Design return temperature | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml), [pipes-between-groups](components/pipes-between-groups.yaml) |
| `theta_dep_ch_min` | degC | Regulation | Lowest departure temperature while the water flows, 20 °C by convention (Table 95, p. 571) | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) |
| `theta_ext_lim_ch` | degC | Regulation | Outdoor temperature from which the departure temperature is at its lowest, 15 °C by convention (Table 95, p. 571) | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) |
| `dtheta_em_dim_ch` | K | Project | Design drop in temperature between departure and return, printed Δθem_dim_ch | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml), [pipes-between-groups](components/pipes-between-groups.yaml) |
| `q_nom_ch` | m**3/h | Project | Design flow of the network | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) |
| `q_resid` | m**3/h | Project | Lowest flow while the water flows | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) |
| `id_fonction_dp` | choice | Project | Function of the shared network to which these pipes are connected (Table 99, p. 590): heating (1) or cooling (2) | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) |
| `id_type_dp` | choice | Project | Type of that shared network (Table 99, p. 590): fictitious (0), collective pipes with water (1), or only individual networks with water (2) | [temperatures-of-the-heating-pipes](components/temperatures-of-the-heating-pipes.yaml) |
| `id_debit_fr` | choice | Project | How the cold is adjusted to the demand (Table 95, p. 570). continuous (1): constant flow in the whole hour, and the change in temperature varies. intermittent (2): constant flow, switched on and off. variable (3): the flow changes | [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml) |
| `id_gest_fr` | choice | Project | What the control keeps to (p. 579): a constant departure temperature (1) or a constant return temperature (2) | [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml) |
| `id_circ_fr` | choice | Project | Pump of these pipes (Table 95, p. 571): none (0), constant speed (1), variable speed that keeps the pressure difference constant (2), variable speed that lowers it (3) | [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml) |
| `q_nom_fr` | m**3/h | Project | Design flow of the network | [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml) |
| `q_resid` | m**3/h | Project | Lowest flow while the water flows | [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml) |
| `id_fonction_dp` | choice | Project | Function of the shared network to which these pipes are connected (Table 99, p. 590): heating (1) or cooling (2) | [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml) |
| `id_type_dp` | choice | Project | Type of that shared network (Table 99, p. 590): fictitious (0), collective pipes with water (1), or only individual networks with water (2) | [temperatures-of-the-cooling-pipes](components/temperatures-of-the-cooling-pipes.yaml) |
| `b_therm` | 1 | Project | Reduction factor of the space through which the pipes outside the heated volume run | [losses-of-the-heating-pipes](components/losses-of-the-heating-pipes.yaml) |
| `L_vc`, `L_hvc` | m | Project | Length of the pipes inside the heated volume, supply and return together. It has no default. `L_hvc`: the same outside the heated volume. It has no default | [losses-of-the-heating-pipes](components/losses-of-the-heating-pipes.yaml) |
| `U_moyen_vc_ch`, `U_moyen_hvc_ch` | W/(m*K) | Project | Average heat loss of these pipes per metre inside the heated volume. It has no default. `U_moyen_hvc_ch`: the same outside the heated volume. It has no default | [losses-of-the-heating-pipes](components/losses-of-the-heating-pipes.yaml) |
| `P_aux_ch` | W | Product | Electric power of the pump of these pipes | [losses-of-the-heating-pipes](components/losses-of-the-heating-pipes.yaml) |
| `b_therm` | 1 | Project | Reduction factor of the space through which the pipes outside the heated volume run | [losses-of-the-cooling-pipes](components/losses-of-the-cooling-pipes.yaml) |
| `L_vc`, `L_hvc` | m | Project | Length of the pipes inside the heated volume, supply and return together. It has no default. `L_hvc`: the same outside the heated volume. It has no default | [losses-of-the-cooling-pipes](components/losses-of-the-cooling-pipes.yaml) |
| `U_moyen_vc_fr`, `U_moyen_hvc_fr` | W/(m*K) | Project | Average heat that these pipes take up per metre and per degree inside the heated volume. It has no default. `U_moyen_hvc_fr`: the same outside the heated volume. It has no default | [losses-of-the-cooling-pipes](components/losses-of-the-cooling-pipes.yaml) |
| `P_aux_fr` | W | Product | Electric power of the pump of these pipes | [losses-of-the-cooling-pipes](components/losses-of-the-cooling-pipes.yaml) |
| `id_type` | choice | Project | Kind of shared network (Table 99, p. 590): fictitious (0), for heaters that warm the air, or water (1 and 2) | [pipes-between-groups](components/pipes-between-groups.yaml) |
| `q_resid_ds` | m**3/h | Project | Lowest flow of the network while it runs, the same q_resid as in temperatures-of-the-heating-pipes | [pipes-between-groups](components/pipes-between-groups.yaml) |
| `id_type` | choice | Project | Kind of shared network (Table 99, p. 590): fictitious (0), for coolers that cool the air, or water (1 and 2) | [cooling-pipes-between-groups](components/cooling-pipes-between-groups.yaml) |
| `q_resid_ds` | m**3/h | Project | Lowest flow of the network while it runs, the same q_resid as in temperatures-of-the-cooling-pipes | [cooling-pipes-between-groups](components/cooling-pipes-between-groups.yaml) |
| `q_nom_ch_ds` | m**3/h | Project | Design flow of the network, q_nom_ch of temperatures-of-the-heating-pipes | [losses-of-the-shared-heating-pipes](components/losses-of-the-shared-heating-pipes.yaml) |
| `b_therm` | 1 | Project | Reduction factor of the space through which the pipes outside the heated volume run, or 1 outdoors | [losses-of-the-shared-heating-pipes](components/losses-of-the-shared-heating-pipes.yaml) |
| `L_vc`, `L_hvc` | m | Project | Length of the shared pipes inside the heated volume, supply and return together. `L_hvc`: the same outside the heated volume | [losses-of-the-shared-heating-pipes](components/losses-of-the-shared-heating-pipes.yaml) |
| `U_moyen_vc_ch`, `U_moyen_hvc_ch` | W/(m*K) | Project | Average heat loss of these pipes per metre inside the heated volume. `U_moyen_hvc_ch`: the same outside the heated volume | [losses-of-the-shared-heating-pipes](components/losses-of-the-shared-heating-pipes.yaml) |
| `id_circ_ch` | choice | Project | Pump of the shared pipes (Table 99, p. 590): none (0), constant speed (1), variable speed that keeps the pressure difference constant (2), variable speed that lowers it (3) | [losses-of-the-shared-heating-pipes](components/losses-of-the-shared-heating-pipes.yaml) |
| `P_aux_ch` | W | Product | Electric power of the pump of the shared pipes | [losses-of-the-shared-heating-pipes](components/losses-of-the-shared-heating-pipes.yaml) |

### Heaters and coolers

One set for each machine.

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `id_desservi_ch`, `id_desservi_fr` | 1 | Project | 1 if this generation heats the group, otherwise 0 (Table 90, p. 552). `id_desservi_fr`: the same for cooling | [season-of-a-generation](components/season-of-a-generation.yaml), [running-season-of-a-group](components/running-season-of-a-group.yaml) |
| `id_raccord_reseau` | 1 | Project | 1 if its networks are always connected, 0 if each can be shut off at the generation (Table 90, p. 552, and p. 551) | [running-season-of-a-group](components/running-season-of-a-group.yaml) |
| `Rat_surf_dess` | 1 | Project | Share of the group in the floor area that the shared network serves (Eqs. 891 and 892, p. 593) | [demand-of-a-group-on-the-generators](components/demand-of-a-group-on-the-generators.yaml) |
| `dans_batiment` | choice | Project | Whether the group lies in the building where the generation stands, printed bat | [floor-area-shares-of-a-generation](components/floor-area-shares-of-a-generation.yaml) |
| `id_type` | choice | Project | What the heaters warm: the air (fictitious networks, idtype = 0) or water (1) | [temperature-of-a-generation](components/temperature-of-a-generation.yaml) |
| `id_gestion_ch` | choice | Project | Whether the heaters keep a constant temperature all heating season (1) or follow the networks (2) (Table 110, p. 658) | [temperature-of-a-generation](components/temperature-of-a-generation.yaml) |
| `theta_wm_ch` | degC | Project | Constant temperature of the heaters, the average of departure and return (Table 110, p. 658, and p. 671) | [temperature-of-a-generation](components/temperature-of-a-generation.yaml) |
| `collecteurs_partages` | choice | Project | Whether this is an installation of solar collectors shared by several homes (sheets 9.16 and 9.17) | [air-around-the-generation](components/air-around-the-generation.yaml) |
| `position` | choice | Project | Where the generation stands, printed id_pos: in the heated volume (1) or outside it (0) (Table 110, p. 658) | [air-around-the-generation](components/air-around-the-generation.yaml) |
| `b_therm` | 1 | Project | Reduction factor of the space around the generation | [air-around-the-generation](components/air-around-the-generation.yaml) |
| `id_type_priorite` | choice | Project | How the heaters work together (Table 110, p. 658): 1, they share the demand by their power, or 2, one after the other | [demand-on-one-of-several-heaters](components/demand-on-one-of-several-heaters.yaml), [heat-of-several-heaters](components/heat-of-several-heaters.yaml), [demand-on-a-machine-that-cools](components/demand-on-a-machine-that-cools.yaml) |
| `id_fougen` | choice | Project | What this heater can do (Table 110, p. 657): 1, 3, 4 or 5 | [demand-on-one-of-several-heaters](components/demand-on-one-of-several-heaters.yaml) |
| `id_hivernal` | choice | Project | Months in which a heater for hot water alone works (Table 110, p. 657): 1, 2 or 3 | [demand-on-one-of-several-heaters](components/demand-on-one-of-several-heaters.yaml) |
| `id_priorite`, `id_priorite_autre` | 1 | Project | Place of this heater in the order for this service, a whole number from 1 (idpriorite_ch or idpriorite_ecs, p. 657). `id_priorite_autre`: the same for each other heater | [demand-on-one-of-several-heaters](components/demand-on-one-of-several-heaters.yaml) |
| `R_dim` | 1 | Project | Number of equal heaters that count as this one (Table 110, p. 658) | [demand-on-one-of-several-heaters](components/demand-on-one-of-several-heaters.yaml) |
| `P_ngen` | W | Product | Nominal power of one of them, for heating and hot water alike (p. 657 and the note on p. 674) | [demand-on-one-of-several-heaters](components/demand-on-one-of-several-heaters.yaml) |
| `R_dim_autre` | 1 | Project | Number of equal heaters that count as the other one | [demand-on-one-of-several-heaters](components/demand-on-one-of-several-heaters.yaml) |
| `P_ngen_autre` | W | Product | Nominal power of one of them | [demand-on-one-of-several-heaters](components/demand-on-one-of-several-heaters.yaml) |
| `id_priorite` | 1 | Project | Place of the heater in the order for this service, a whole number from 1 (p. 657) | [heat-of-several-heaters](components/heat-of-several-heaters.yaml) |
| `id_fougen` | choice | Project | What this machine can do (Table 110, p. 657): 2 or 5 | [demand-on-a-machine-that-cools](components/demand-on-a-machine-that-cools.yaml) |
| `id_priorite_fr`, `id_priorite_fr_autre` | 1 | Project | Place of this machine in the order for cooling, a whole number from 1 (p. 657). `id_priorite_fr_autre`: the same for each other machine | [demand-on-a-machine-that-cools](components/demand-on-a-machine-that-cools.yaml) |
| `R_dim` | 1 | Project | Number of equal machines that count as this one (Table 110, p. 658) | [demand-on-a-machine-that-cools](components/demand-on-a-machine-that-cools.yaml) |
| `P_ngen_fr` | W | Product | Nominal power of one of them for cooling (Table 110, p. 658) | [demand-on-a-machine-that-cools](components/demand-on-a-machine-that-cools.yaml) |
| `R_dim_autre` | 1 | Project | Number of equal machines that count as the other one | [demand-on-a-machine-that-cools](components/demand-on-a-machine-that-cools.yaml) |
| `P_ngen_fr_autre` | W | Product | Nominal power for cooling of one of them | [demand-on-a-machine-that-cools](components/demand-on-a-machine-that-cools.yaml) |
| `id_type` | choice | Project | What the coolers cool: the air of the rooms (fictitious networks, idtype = 0) or water (1) | [demand-and-temperature-for-cooling](components/demand-and-temperature-for-cooling.yaml) |
| `id_gestion_fr` | choice | Project | Whether the coolers keep a constant temperature (1) or follow the networks (2) (Table 110, p. 658) | [demand-and-temperature-for-cooling](components/demand-and-temperature-for-cooling.yaml) |
| `theta_wm_fr` | degC | Project | Constant temperature of the coolers, the average of departure and return (Table 110, p. 658, and p. 671) | [demand-and-temperature-for-cooling](components/demand-and-temperature-for-cooling.yaml) |
| `id_fougen` | choice | Project | What the heater is for: rooms (1) or hot water (3) | [joule-generator](components/joule-generator.yaml) |
| `P_ngen` | W | Product | Nominal power of the heater, or of all equal heaters together | [joule-generator](components/joule-generator.yaml) |
| `Sys_Thermo` | choice | Product | Type of machine and use | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `Statut_donnees` | choice | Product | Whether certified or justified values exist, printed Statut_données_PC: 1 is measured, 2 is none (p. 750) | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `Statut_val_pivot` | choice | Product | Without measured values: whether the maker declares a COP at the pivot (1) or not (2) (p. 750) | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `Val_COP` | 1 | Product | COP at the pivot that the maker declares, before any correction | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `Val_Pabs` | kW | Product | Power absorbed at the pivot, needed if Statut_donnees is none. There is no default for it | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `M_aval`, `M_amont` | 1 | Product | Number of rows for which values are entered. `M_amont`: the same for the columns (table rang_amont) | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `theta_aval` | choice | Product | Downstream temperature of the row in °C: the mean of the water that leaves and returns (for store-co2 the water of the bottom of the tank, and entered values are for water that leaves at 65 °C or more, p. 1800), or the air that enters (p. 758), which is fresh air for a machine in a ventilation unit | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `Performance_1`, `Performance_2`, `Performance_3`, `Performance_4`, `Performance_5`, `Performance_6` | 1 | Product | COP measured at full load, at the temperature of this row and of column 1, before any correction. 0 if the cell is empty | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `COR_1`, `COR_2`, `COR_3`, `COR_4`, `COR_5`, `COR_6` | choice | Product | Status of the COP in column 1: certified (1), justified (2), or none for an empty cell | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `Pabs_1`, `Pabs_2`, `Pabs_3`, `Pabs_4`, `Pabs_5`, `Pabs_6` | kW | Product | Power absorbed at full load in the same cell, with the compressor, the auxiliaries inside the machine, and all or part of the power that moves the air and water outside it, by type of machine (p. 758). 0 if the cell is empty | [heat-pump-performance-table](components/heat-pump-performance-table.yaml) |
| `N_amont` | 1 | Product | Number of columns, printed Nθamont. 5 for outdoor air, brine, a water loop and a heater on extracted air (p. 768), 4 for ground water, soil and the machine of sheet 16.12, 3 for waste water (sheet 16.13), and 6 for a water heater on extracted or ambient air and for store-water | [heat-pump-at-full-load](components/heat-pump-at-full-load.yaml) |
| `Val_theta_amont_1`, `Val_theta_amont_2`, `Val_theta_amont_3`, `Val_theta_amont_4`, `Val_theta_amont_5`, `Val_theta_amont_6` | degC | Product | Upstream temperature of column 1, the coldest, printed Valθamont(1) | [heat-pump-at-full-load](components/heat-pump-at-full-load.yaml) |
| `Val_theta_aval` | degC | Product | Downstream temperature of the row, printed Valθaval(i) | [heat-pump-at-full-load](components/heat-pump-at-full-load.yaml) |
| `several_uses` | choice | Project | Yes if the machine is reversible or serves two or three uses | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `Pabs_pivot_ch` | kW | Product | The same for heating: Pabs_pivot of the table of this machine for heating, in every run, also in that for cooling (p. 808) | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `Statut_taux` | choice | Product | Where Taux comes from. A value that is only declared by the maker counts as default | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `Taux` | 1 | Product | Power that the machine uses at rest, divided by the power absorbed at the pivot, before any correction. No effect if Statut_taux is default, for example 0 | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `Statut_fonct_part` | choice | Product | Whether anything is known about part load (p. 751): declared is 1 and default 0 | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `Fonc_compr` | choice | Product | Whether the compressor can slow down (1) or only switches on and off (2) (p. 751). No effect if Statut_fonct_part is default | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `Statut_fonct_continu` | choice | Product | Where LRcontmin and Ccp come from: 0, 1 or 2 (pp. 751, 809 and 810) | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `LRcontmin` | 1 | Product | Smallest load at which the machine runs without stopping, as a share of full load, before any correction | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `Ccp` | 1 | Product | COP or EER at that load divided by the one at full load, before any correction, printed CcpLRcontmin | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `Typo_emetteur` | choice | Project | How heavy the emitters are, for the heating or the cooling of this run: 1 floor or ceiling built into the structure, 2 radiators or ceiling of medium inertia, 3 fan coils, or floor or ceiling of low inertia, 4 air (p. 752; p. 809 leaves out that floor). Type 3 is also the default for water (p. 809) | [heat-pump-part-load-data](components/heat-pump-part-load-data.yaml) |
| `air` | choice | Project | Where the air comes from, printed idamont-air-type: 1, 2 or 3 (Table 243, p. 915) | [heat-pump-air-source](components/heat-pump-air-source.yaml) |
| `air` | choice | Project | Where the air comes from, as in heat-pump-air-source, or waste-water for a machine on waste water (sheet 16.13) | [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml) |
| `R_puis_dispo` | 1 | Project | Part of the hour in which the machine is free for this use, 1 minus Rat_Fonct_ECS in Eq. 1293 (pp. 677 and 749). 1 for a machine that makes no hot water, and then no other component is needed | [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml) |
| `R_dim` | 1 | Project | Number of equal machines (p. 752) | [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml) |
| `Pfou_source_amont_maxi` | W | Project | Greatest heat that one machine can give with the extracted air, or with its waste water, for a whole hour | [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml) |
| `Lim_theta` | choice | Product | Whether there are limits of use (p. 751): 0 none, 1 the machine stops if one of the two temperatures is past its limit, 2 only if both are | [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml) |
| `theta_min_am` | degC | Product | Lowest temperature of the source, for example the air, at which the machine heats rooms or water | [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml) |
| `theta_max_av` | degC | Product | Highest temperature on the side of the heat, for heating rooms or water | [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml) |
| `theta_max_am` | degC | Product | Highest temperature of the source, for example the air outside, at which the machine cools | [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml) |
| `theta_min_av` | degC | Product | Lowest temperature of what is cooled at which the machine cools | [heat-pump-in-an-hour](components/heat-pump-in-an-hour.yaml) |
| `ducted` | choice | Project | Whether ducts connect the machine with the air it takes heat from (p. 926) | [heat-pump-air-source-fans](components/heat-pump-air-source-fans.yaml) |
| `P_vent_gaine` | W | Project | Power of the fans that serves to push the air through these ducts, for all machines on the source together. It has no default | [heat-pump-air-source-fans](components/heat-pump-air-source-fans.yaml) |
| `P_ngen` | W | Product | Nominal power of the machine | [heat-pump-air-source-fans](components/heat-pump-air-source-fans.yaml) |
| `services` | choice | Project | What the machine does: heat rooms and make hot water (double service, Table 148, p. 760), or cool the rooms too (triple service, Table 149, p. 761) | [heat-pump-hot-water-before-heating](components/heat-pump-hot-water-before-heating.yaml) |
| `R_dim` | 1 | Project | Number of equal machines (p. 752) | [heat-pump-hot-water-before-heating](components/heat-pump-hot-water-before-heating.yaml) |
| `Lim_theta` | choice | Product | Whether the maker sets limits of use (p. 751): 0 none, 1 the machine stops if one of the two temperatures is past its limit, 2 only if both are | [heat-pump-hot-water-before-heating](components/heat-pump-hot-water-before-heating.yaml) |
| `theta_min_am` | degC | Product | Lowest temperature of the source at which the machine works | [heat-pump-hot-water-before-heating](components/heat-pump-hot-water-before-heating.yaml) |
| `theta_max_av` | degC | Product | Highest temperature on the side of the heat | [heat-pump-hot-water-before-heating](components/heat-pump-hot-water-before-heating.yaml) |
| `Sys_Thermo_Fr` | choice | Product | Type of machine: outdoor air to water (1) or outdoor air to the air of the rooms (2) | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `Statut_donnees` | choice | Product | Whether certified or justified values exist for cooling, printed Statut_données_PC_fr: 1 is measured, 2 is none (p. 750) | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `Statut_val_pivot` | choice | Product | Without measured values: whether the maker declares an EER at the pivot (1) or not (2) (p. 751) | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `Val_EER` | 1 | Product | EER at the pivot that the maker declares, before any correction | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `Val_Pabs` | kW | Product | Power absorbed at the pivot, needed if Statut_donnees is none. There is no default for it, and it is used as it is, also if it is only declared (p. 758) | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `M_aval`, `M_amont` | 1 | Product | Number of rows for which values are entered. `M_amont`: the same for the columns (table rang_amont) | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `theta_aval` | choice | Product | Downstream temperature of the row in °C: the mean of the water that leaves and returns, or the air of the room that enters the machine (p. 758) | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `Performance_1`, `Performance_2`, `Performance_3`, `Performance_4`, `Performance_5` | 1 | Product | EER measured at full load, at the temperature of this row and of column 1, before any correction. 0 if the cell is empty | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `COR_1`, `COR_2`, `COR_3`, `COR_4`, `COR_5` | choice | Product | Status of the EER in column 1: certified (1), justified (2), or none for an empty cell | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `Pabs_1`, `Pabs_2`, `Pabs_3`, `Pabs_4`, `Pabs_5` | kW | Product | Power absorbed at full load in the same cell: the compressor, the auxiliaries inside the machine, and all or part of what moves the air and water outside it (p. 758). 0 if the cell is empty | [cooling-machine-performance-table](components/cooling-machine-performance-table.yaml) |
| `id_fougen` | choice | Project | What the machine can do (Table 110, p. 657): 1, 2, 3, 4 or 5 | [source-electricity-by-use](components/source-electricity-by-use.yaml) |
| `R_pui_dispo` | 1 | Project | Part of the hour that hot water left for heating or cooling | [source-electricity-by-use](components/source-electricity-by-use.yaml) |
| `type_combustible` | choice | Product | Fuel | [boiler-performance](components/boiler-performance.yaml) |
| `alim_bois` | choice | Product | How a wood boiler is loaded, by hand or by itself, and whether a fan moves its air, printed Alim_Chaudière_Bois, 0 to 3 (p. 696). It counts only for the default electric powers of a wood boiler (p. 702) | [boiler-performance](components/boiler-performance.yaml) |
| `P_ngen` | kW | Product | Useful nominal power of one boiler, in high-temperature operation (Table 114, p. 695, printed Pn_gen) | [boiler-performance](components/boiler-performance.yaml) |
| `P_int` | kW | Product | Useful power of one boiler at 30 % load, in low-temperature operation (Table 114, p. 696) | [boiler-performance](components/boiler-performance.yaml) |
| `statut_R_pn` | choice | Product | Where R_pn comes from (p. 700): certified by an accredited body, measured by an independent accredited laboratory (justifiée), declared by the maker, or unknown | [boiler-performance](components/boiler-performance.yaml) |
| `R_pn_saisi` | 1 | Product | Efficiency at nominal power as entered, in percent on PCS. No effect with the status default | [boiler-performance](components/boiler-performance.yaml) |
| `statut_R_pint` | choice | Product | The same for R_pint | [boiler-performance](components/boiler-performance.yaml) |
| `R_pint_saisi` | 1 | Product | Efficiency at the power P_int as entered, in percent on PCS. No effect with the status default | [boiler-performance](components/boiler-performance.yaml) |
| `statut_Q_po_30` | choice | Product | Where Q_po_30 comes from (pp. 700–701) | [boiler-performance](components/boiler-performance.yaml) |
| `Q_po_30_saisi` | W | Product | Loss while idle as entered, with water 30 K warmer than the air. No effect with the status default | [boiler-performance](components/boiler-performance.yaml) |
| `statut_Wveille` | choice | Product | Where Wveille comes from (p. 701) | [boiler-performance](components/boiler-performance.yaml) |
| `Wveille_saisi` | W | Product | Electric power without load as entered. No effect with the status default | [boiler-performance](components/boiler-performance.yaml) |
| `statut_Waux_nom` | choice | Product | Where Waux_nom comes from (p. 701) | [boiler-performance](components/boiler-performance.yaml) |
| `Waux_nom_saisi` | W | Product | Electric power at full load as entered. No effect with the status default | [boiler-performance](components/boiler-performance.yaml) |
| `statut_Waux_int` | choice | Product | Where Waux_int comes from (p. 701, which prints Waut_int) | [boiler-performance](components/boiler-performance.yaml) |
| `Waux_int_saisi` | W | Product | Electric power at the power P_int as entered. No effect with the status default | [boiler-performance](components/boiler-performance.yaml) |
| `type_chaudiere` | choice | Product | Kind of boiler (Table 115, p. 699). classic and condensing are for gas and oil | [combustion-boiler](components/combustion-boiler.yaml) |
| `id_fougen` | choice | Project | What the boiler is for: 1, 3 or 4 (Table 114, p. 695, and p. 665). hot-water for a boiler that only warms a tank, also if that tank heats the rooms too: see the reading service-that-the-heater-is-called-for of tank-thermostat | [combustion-boiler](components/combustion-boiler.yaml) |
| `R_dim` | 1 | Project | Number of equal boilers (Table 114, p. 695). 1 if nothing else is known | [combustion-boiler](components/combustion-boiler.yaml) |
| `id_pos_gen` | 1 | Project | 1 if the boiler is in the heated volume, 0 if not (Table 114, p. 695) | [combustion-boiler](components/combustion-boiler.yaml) |
| `id_pertes_parois` | choice | Product | What keeps air from passing through the boiler at rest (Table 121, p. 708): nothing (1), a fan in the path of the air or the flue gas (2), or a damper in the flue (3) | [combustion-boiler](components/combustion-boiler.yaml) |
| `P_ngen` | kW | Product | Useful nominal power of one boiler, the same as in boiler-performance | [combustion-boiler](components/combustion-boiler.yaml) |
| `P_int` | kW | Product | Useful power of one boiler at 30 % load, the same as in boiler-performance | [combustion-boiler](components/combustion-boiler.yaml) |
| `P_ngen` | kW | Product | Nominal power of one stove, measured by the standard for its kind: NF EN 13240 for stoves, NF EN 13229 for inserts, NF EN 14785 for pellets, NF EN 15250 for slow release of heat (p. 744). The sheet has no default | [wood-stove](components/wood-stove.yaml) |
| `eta_H_sys_n` | 1 | Product | Average efficiency in percent, measured by the same standard: 80 and not 0.8, which would be accepted and would mean 0.8 %. The sheet has no default | [wood-stove](components/wood-stove.yaml) |
| `P_aux_vent` | W | Product | Electric power of the auxiliaries of one stove while it burns. The sheet has no default | [wood-stove](components/wood-stove.yaml) |
| `R_dim` | 1 | Project | Number of equal stoves | [wood-stove](components/wood-stove.yaml) |
| `Rat_surf_gen` | 1 | Project | Floor area of this group divided by that of all groups that the generation serves, for all services together | [recovered-losses](components/recovered-losses.yaml) |

### Hot water and tanks

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `Usage_zone` | choice | Project | Use of the zone: houses, attached or not (use 1), collective housing (use 2), offices (use 3), or another. lodging-or-sport is the night part of a hotel, a lodging or a sports building. nursery is day care of small children | [hot-water-taps](components/hot-water-taps.yaml), [hot-water-needs](components/hot-water-needs.yaml) |
| `part_melangeur` | 1 | Project | Share of the hot water that runs through ordinary taps: two-handle taps, ordinary mixer taps, and all that is in neither of the next two groups | [hot-water-taps](components/hot-water-taps.yaml) |
| `part_mitigeur` | 1 | Project | Share that runs through thermostatic mixer taps, or through mechanical mixer taps that give cold water in the middle position (type C3 or CH3 of the ECAU or EChAU classes, p. 1046) | [hot-water-taps](components/hot-water-taps.yaml) |
| `part_temporisateur` | 1 | Project | Share that runs through electronic taps and through taps that close by themselves | [hot-water-taps](components/hot-water-taps.yaml) |
| `App_ecs` | choice | Project | The least favourable shower or bath on this hot water system: showers if there is no bath, small-bath up to 125 litres (baignoire sabot), standard-bath above 125 and up to 175 litres, and for whatever other kind of bath, large-bath above 175 litres. none if there is neither shower nor bath | [hot-water-taps](components/hot-water-taps.yaml) |
| `Rat_eme` | 1 | Project | Share of that area which the emitter serves | [hot-water-needs](components/hot-water-needs.yaml) |
| `Nb_lgt_e` | 1 | Project | Number of dwellings that the emitter serves | [hot-water-needs](components/hot-water-needs.yaml) |
| `b_therm` | 1 | Project | Reduction factor of the space through which the pipes outside the heated volume run | [hot-water-pipes-of-a-group](components/hot-water-pipes-of-a-group.yaml) |
| `theta_2nd_e` | degC | Project | Temperature of the water in the pipes, the same along the whole length | [hot-water-pipes-of-a-group](components/hot-water-pipes-of-a-group.yaml), [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) |
| `D_int_2nd_e` | m | Project | Inside diameter of the pipes, in metres (p. 1071). It has no default | [hot-water-pipes-of-a-group](components/hot-water-pipes-of-a-group.yaml) |
| `delta_lvc` | 1 | Project | 1 if the length inside the heated volume is entered, 0 for the default length (Table 278, p. 1068) | [hot-water-pipes-of-a-group](components/hot-water-pipes-of-a-group.yaml) |
| `L_vc_saisie` | m | Project | Length entered for the pipes inside the heated volume, of one network (Table 278, p. 1068) | [hot-water-pipes-of-a-group](components/hot-water-pipes-of-a-group.yaml) |
| `L_hvc_2nd_e` | m | Project | Length of the pipes outside the heated volume, of one network. It has no default | [hot-water-pipes-of-a-group](components/hot-water-pipes-of-a-group.yaml) |
| `nb_dist_2nd_e` | 1 | Project | Number of identical networks that serve the emitter | [hot-water-pipes-of-a-group](components/hot-water-pipes-of-a-group.yaml) |
| `Type_reseau` | choice | Project | Kind of shared network, printed Typeréseauintergroupe-e: no shared pipes (0), a loop with a pump (1) or a pipe with an electric wire (2) (Table 280, p. 1075) | [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) |
| `b_therm` | 1 | Project | Reduction factor of the space through which the pipes outside the heated volume run, in this hour | [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) |
| `U_prim_e` | W/(m*K) | Project | Heat that one metre of pipe loses per kelvin | [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) |
| `L_vc_prim_bcl_e`, `L_hvc_prim_bcl_e` | m | Project | Length of the loop inside the heated volume. `L_hvc_prim_bcl_e`: the same outside the heated volume | [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) |
| `Is_rechauf_bcl_e` | 1 | Project | 1 if an electric heater in the loop makes up for its losses, otherwise 0 | [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) |
| `Type_gest_circ_e` | 1 | Project | 1 if the pump stops in the holidays, otherwise 0 | [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) |
| `P_circ_e` | W | Project | Electric power of all pumps of the loop | [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) |
| `depart_ballon` | 1 | Project | 1 if the loop leaves a central tank and backup heaters in the homes do the rest (CESCAI and the like, p. 1079), otherwise 0 | [hot-water-pipes-between-groups](components/hot-water-pipes-between-groups.yaml) |
| `id_fou_sto` | choice | Project | What the tank serves, printed idfousto (Table 290, p. 1153): 1 heating, 3 hot water, 4 both | [setpoint-of-a-tank](components/setpoint-of-a-tank.yaml) |
| `theta_c_saisi` | degC | Project | Setpoint that the user enters, from 0 to 110 °C. Table 284 (p. 1102) gives 55 °C as its conventional value, so take that if the project says nothing | [setpoint-of-a-tank](components/setpoint-of-a-tank.yaml) |
| `theta_max_ecs` | degC | Project | Highest temperature at which hot water leaves for the pipes in the year, printed θmax,ECSgen: the highest theta_depart_prim_e of hot-water-pipes-between-groups, over the shared networks of the generation (Eq. 982, p. 665) and, our reading, over the hours | [setpoint-of-a-tank](components/setpoint-of-a-tank.yaml) |
| `theta_max_ch` | degC | Project | Highest departure temperature of the heating networks behind the tank, printed θmax,CHgen: the highest theta_dep_dim_ch of pipes-between-groups | [setpoint-of-a-tank](components/setpoint-of-a-tank.yaml) |
| `id_fou_sto` | choice | Project | What the tanks serve, printed idfousto (Table 290, p. 1153), as in setpoint-of-a-tank | [setpoint-of-a-backup](components/setpoint-of-a-backup.yaml) |
| `theta_c_ap_saisi` | degC | Project | Setpoint of the backup that the user enters, from 0 to 110 °C. Table 284 (p. 1102) gives 55 °C as its conventional value, so take that if the project says nothing | [setpoint-of-a-backup](components/setpoint-of-a-backup.yaml) |
| `theta_c_base` | degC | Project | Setpoint of the main heater, printed θc_base | [setpoint-of-a-backup](components/setpoint-of-a-backup.yaml) |
| `theta_max_ecs` | degC | Project | Highest temperature at which hot water leaves for the pipes in the year, printed θmax,ECSgen, as in setpoint-of-a-tank | [setpoint-of-a-backup](components/setpoint-of-a-backup.yaml) |
| `theta_max_ch` | degC | Project | Highest departure temperature of the heating networks behind the tank, printed θmax,CHgen, as in setpoint-of-a-tank | [setpoint-of-a-backup](components/setpoint-of-a-backup.yaml) |
| `type_prod_stockage` | choice | Project | The arrangement, printed Type_prod_stockage (Table 291, p. 1155): 0 one tank with one heater, 1 a backup heater inside the tank, 2 a backup heater in a second tank behind the first, 3 a separate heater that warms the water as it flows | [passes-of-a-tank](components/passes-of-a-tank.yaml) |
| `V_tot` | L | Product | Volume of the tank, or of the first of two, printed Vtot^principal | [passes-of-a-tank](components/passes-of-a-tank.yaml) |
| `V_tot_secondaire` | L | Product | Volume of the second tank, printed Vtot^secondaire | [passes-of-a-tank](components/passes-of-a-tank.yaml) |
| `f_aux` | 1 | Product | Entered, or given by that component for a kit tested as a whole | [passes-of-a-tank](components/passes-of-a-tank.yaml) |
| `Nb_assembl` | 1 | Project | Number of identical tanks, each with its heater | [tank-draw](components/tank-draw.yaml) |
| `theta_depart_aval_ECS` | degC | Project | Temperature that the water must have when it leaves for the pipes, printed θdépart,aval,ECS | [tank-draw](components/tank-draw.yaml) |
| `z_p_ch` | 1 | Product | Zone from which the heating takes its water, from 1 at the bottom to 4 at the top, printed zp,ch (Table 284, p. 1102), as in tank-zones. The table gives no conventional value | [tank-draw](components/tank-draw.yaml) |
| `theta_c_base` | degC | Project | Temperature that the heater of the tank aims at | [tank-draw](components/tank-draw.yaml) |
| `V_tot` | L | Product | Volume of the whole tank. The page sets no upper limit, also not for the default | [tank-losses](components/tank-losses.yaml) |
| `Statut_UA` | choice | Product | Where the loss coefficient comes from (Table 281, p. 1088): certified (0), justified by a test in an accredited laboratory (1) or default (2) | [tank-losses](components/tank-losses.yaml) |
| `UA_S` | W/K | Product | Loss coefficient of the whole tank, entered by the user. No effect if Statut_UA is default, but it must still be a number that is not negative, for example 0 | [tank-losses](components/tank-losses.yaml) |
| `position` | choice | Project | How a tank for hot water with an electric element stands or hangs, solar-tank for one that the sun warms (Table 283, p. 1092), or other-tank for every other tank, such as one that holds heating water (rows of Table 282, p. 1091). It matters only for the default | [tank-losses](components/tank-losses.yaml) |
| `z_ech` | 1 | Product | Number of the lowest zone that holds the exchanger, from 1 at the bottom to 4 at the top | [tank-temperature-at-the-exchanger](components/tank-temperature-at-the-exchanger.yaml) |
| `hrel_ech` | 1 | Product | Height of the exchanger, from the bottom of zone z_ech up, as a share of the height of the tank: hrel_ech_base or hrel_ech_ap, from 0 to 1 (Table 281, p. 1088). 0 stands for an exchanger in one zone only (Eq. 1781) | [tank-temperature-at-the-exchanger](components/tank-temperature-at-the-exchanger.yaml) |
| `type_prod_stockage` | choice | Project | The arrangement of the tank, as in passes-of-a-tank (Table 291, p. 1155): base-only for a tank with one heater and none behind it. backup-inside-night-control, a name of ours, is backup-inside with night-control-of-a-backup for the element | [tank-thermostat](components/tank-thermostat.yaml) |
| `type_gest_base` | choice | Project | Hours at which the heater may work (Table 284, p. 1101): 0 always, 1 at night only, 2 by day only | [tank-thermostat](components/tank-thermostat.yaml) |
| `Statut_dtheta` | choice | Product | Whether the hysteresis is entered (1) or the default (2) (Table 284, p. 1102) | [tank-thermostat](components/tank-thermostat.yaml) |
| `dtheta_base` | K | Product | Hysteresis: how far the water may cool below the setpoint before the thermostat reacts. No effect with default | [tank-thermostat](components/tank-thermostat.yaml) |
| `z_reg_base` | 1 | Product | Zone with the temperature sensor, from 1 at the bottom to 4 at the top | [tank-thermostat](components/tank-thermostat.yaml) |
| `type_prod_stockage` | choice | Project | The arrangement, as in passes-of-a-tank (Table 291, p. 1155): backup-inside for a backup in the same tank as the main heater, second-tank for one in a tank of its own | [tank-thermostat-of-a-backup](components/tank-thermostat-of-a-backup.yaml) |
| `type_gest_ap` | choice | Project | Hours at which the backup may work (Table 284, p. 1101): 0 always, 1 at night only, 2 by day only | [tank-thermostat-of-a-backup](components/tank-thermostat-of-a-backup.yaml) |
| `Statut_dtheta` | choice | Product | Whether the hysteresis is entered (1) or the default (2) (Table 284, p. 1102) | [tank-thermostat-of-a-backup](components/tank-thermostat-of-a-backup.yaml) |
| `dtheta_ap` | K | Product | Hysteresis: how far the water may cool below the setpoint before the thermostat reacts, from 0 to 20 K (Table 284, p. 1102). No effect with default | [tank-thermostat-of-a-backup](components/tank-thermostat-of-a-backup.yaml) |
| `z_ap` | 1 | Product | Zone in which the backup gives its heat, from 1 at the bottom to 4 at the top | [tank-thermostat-of-a-backup](components/tank-thermostat-of-a-backup.yaml) |
| `z_reg_ap` | 1 | Product | Zone with the temperature sensor of the backup, from 1 to 4. The table has no conventional value (p. 1102), so it must be entered | [tank-thermostat-of-a-backup](components/tank-thermostat-of-a-backup.yaml) |
| `id_fou_sto` | choice | Project | What the tank serves, printed idfousto (Table 290, p. 1153), as in setpoint-of-a-tank | [tank-totals](components/tank-totals.yaml) |
| `id_engen` | choice | Project | Main energy of the heater, printed Idengen: electricity for an element or a heat pump, or another one, such as gas, oil or wood | [tank-totals](components/tank-totals.yaml) |
| `Nb_assembl` | 1 | Project | Number of identical tanks, each with its heater | [tank-totals](components/tank-totals.yaml) |
| `Id_pos_gen` | 1 | Project | 1 if the generation, and so the tank, is in the heated volume, 0 if not (Table 290, p. 1153) | [tank-totals](components/tank-totals.yaml) |
| `z_p_ch` | 1 | Product | Zone from which the heating takes its water, from 1 at the bottom to 4 at the top, printed zp,ch (Table 281, p. 1089). The table gives no conventional value: take 4 if the project says nothing, which is our choice | [tank-zones](components/tank-zones.yaml) |
| `z_inj_ch` | 1 | Product | Zone in which the water of the heating comes back, printed zinj,ch (Table 281, p. 1088) | [tank-zones](components/tank-zones.yaml) |
| `z_ap` | 1 | Product | Zone in which the backup gives its heat, from 1 at the bottom to 4 at the top (Table 284, p. 1102) | [tank-zones](components/tank-zones.yaml) |
| `theta_max` | degC | Product | Highest temperature that the tank allows, entered by the user between 0 and 100 °C. Table 281 (p. 1088) prints no conventional value, see the reading value-of-the-maximum | [tank-zones](components/tank-zones.yaml) |
| `Type_Raccordement_Base` | choice | Product | How the heater is connected to the tank (Table 281, p. 1088): 0 an exchanger in the lower part, 1 pipes at the top and the bottom | [exchanger-of-a-tank-heater](components/exchanger-of-a-tank-heater.yaml) |
| `source_limitee` | choice | Project | Whether the source of the machine limits its power: limited for a heat pump on extracted air (p. 813) or on waste water (p. 1634), unlimited for any other heater | [exchanger-of-a-tank-heater](components/exchanger-of-a-tank-heater.yaml) |
| `Pfou_source_amont_maxi` | W | Project | Greatest heat that one machine can give with its extracted air or waste water, for a whole hour, calculated with theta_b_moy_ech as P_max is | [exchanger-of-a-tank-heater](components/exchanger-of-a-tank-heater.yaml) |
| `R_dim` | 1 | Project | Number of equal machines that warm this one tank together (2012, p. 989) | [exchanger-of-a-tank-heater](components/exchanger-of-a-tank-heater.yaml) |
| `origine_UA_hx` | choice | Product | Whether the coefficient of the exchanger is entered | [exchanger-of-a-tank-heater](components/exchanger-of-a-tank-heater.yaml) |
| `UA_hx_saisi` | W/K | Product | Coefficient of the exchanger that the user enters: heat that passes for each kelvin between the fluid of the heater and the tank, printed UAhx (Figure 197, p. 1150) | [exchanger-of-a-tank-heater](components/exchanger-of-a-tank-heater.yaml) |
| `V_tot` | L | Product | Volume of the whole tank, as in tank-losses | [exchanger-of-a-tank-heater](components/exchanger-of-a-tank-heater.yaml) |
| `Type_source_chaleur` | choice | Product | Where the machine takes its heat (Table 304, p. 1270): from outdoor air, with the machine inside the house (0) or outside (1), from indoor air (2) or from extracted air (3) | [heat-pump-water-heater-data](components/heat-pump-water-heater-data.yaml) |
| `Statut_essai` | choice | Product | Proof of the test results: certified by an accredited body, or justified by a test in an accredited laboratory (pp. 1287 and 1288) | [heat-pump-water-heater-data](components/heat-pump-water-heater-data.yaml) |
| `Is_aux` | choice | Product | Whether the test counted the auxiliaries of the heat pump, such as its electronics (Table 304, p. 1270): 0 no, 1 yes | [heat-pump-water-heater-data](components/heat-pump-water-heater-data.yaml) |
| `V_tot_IdCET` | L | Product | Volume of the tank | [heat-pump-water-heater-data](components/heat-pump-water-heater-data.yaml) |
| `UA_S_IdCET` | W/K | Product | Loss coefficient of the whole tank that IdCET finds, printed UAS,util | [heat-pump-water-heater-data](components/heat-pump-water-heater-data.yaml) |
| `Val_COP_pivot` | 1 | Product | COP at the pivot that IdCET finds | [heat-pump-water-heater-data](components/heat-pump-water-heater-data.yaml) |
| `Val_Pabs_pivot` | kW | Product | Electric power absorbed at the pivot that IdCET finds | [heat-pump-water-heater-data](components/heat-pump-water-heater-data.yaml) |
| `theta_aval` | choice | Product | Downstream temperature of the row in °C (p. 1281) | [heat-pump-water-heater-data](components/heat-pump-water-heater-data.yaml) |

### Light, sun and the final figures

| Input | Unit | Who gives it | What it is | Component |
| --- | --- | --- | --- | --- |
| `Ratio_ecl_nat_projet` | 1 | Project | Share of the floor that daylight reaches, as declared (Ratio_écl_nat in Table 77, p. 476) | [artificial-lighting](components/artificial-lighting.yaml) |
| `P_ecl_projet` | W/m**2 | Project | Power of the lamps that is in use at once, per m² of floor, as declared | [artificial-lighting](components/artificial-lighting.yaml) |
| `t_a_occ`, `t_s_occ` | 1 | Timetable | Factor of the week that Table 80 lists for the light of the common parts. `t_s_occ`: the same for the hour of the week | [light-of-common-parts](components/light-of-common-parts.yaml) |
| `theta_max` | degC | Product | Highest temperature that the tank allows, the same value as in tank-zones | [solar-loop](components/solar-loop.yaml) |
| `echangeur` | choice | Product | Whether an exchanger separates the liquid of the loop from the water of the tank (pp. 1167–1168) | [solar-loop](components/solar-loop.yaml) |
| `A` | m**2 | Project | Aperture area of the collectors (superficie d’entrée) | [solar-loop](components/solar-loop.yaml) |
| `type_capteur` | choice | Product | Kind of collector (Table 293, p. 1167). It counts only with default | [solar-loop](components/solar-loop.yaml) |
| `voie_capteur` | choice | Product | Whether the three values of the collector are certified and entered, or not known (p. 1167). The page does not say that certified and default values may be mixed, nor gives a default for the area | [solar-loop](components/solar-loop.yaml) |
| `eta_0_saisi` | 1 | Product | Optical efficiency of the collectors: the share of the sunlight that becomes heat when they are as warm as the air. No effect with default | [solar-loop](components/solar-loop.yaml) |
| `a_1_saisi` | W/(m**2*K) | Product | Loss coefficient of the first order. No effect with default | [solar-loop](components/solar-loop.yaml) |
| `a_2_saisi` | W/(m**2*K**2) | Product | Loss coefficient of the second order. No effect with default | [solar-loop](components/solar-loop.yaml) |
| `K_theta` | 1 | Product | Factor for the angle of the sunlight, from 0 to 1. The sheet has no default | [solar-loop](components/solar-loop.yaml) |
| `UA_te`, `UA_ti` | W/K | Product | Heat that the pipes lose to the outdoor air for each degree. The sheet has no default. `UA_ti`: the same inside the building. The sheet has no default | [solar-loop](components/solar-loop.yaml) |
| `UA_hx` | W/K | Product | Heat that the exchanger passes for each degree. 100 W/K for each m² of collector by convention (Table 292) | [solar-loop](components/solar-loop.yaml) |
| `P_np` | W | Product | Nominal electric power of the pump. The sheet has no default | [solar-loop](components/solar-loop.yaml) |
| `alpha_p` | 1 | Regulation | Share of the power of the pump that warms the liquid, 0.5 by convention (Table 292) | [solar-loop](components/solar-loop.yaml) |
| `type_regul_BS` | choice | Product | What the control of the pump looks at (p. 1169): temperature (0) or sunlight (1) | [solar-loop](components/solar-loop.yaml) |
| `installation` | choice | Project | Homes: the loop serves only houses or flats. other: it serves another use too | [solar-loop](components/solar-loop.yaml) |
| `I_sr_min` | W/m**2 | Product | Sunlight at which the pump starts, 200 W/m² by convention (Table 292) | [solar-loop](components/solar-loop.yaml) |
| `techno` | choice | Product | Technology of the panels (Table 328, p. 1349): monocrystalline or multicrystalline silicon, CdTe, CIS, amorphous silicon or another | [solar-panels](components/solar-panels.yaml) |
| `face_arriere` | choice | Product | Back of the panels (p. 1351): free to the air, closed in, something else, or not known | [solar-panels](components/solar-panels.yaml) |
| `voie_Pc`, `voie_mu`, `voie_NOCT` | choice | Product | What supports the peak power (p. 1349): a certificate, a test by an accredited laboratory, only a statement, or nothing. `voie_mu`: the same for the loss of power per degree. `voie_NOCT`: the same for the NOCT | [solar-panels](components/solar-panels.yaml) |
| `Pc_saisie` | W | Product | Guaranteed peak power of one panel as entered, after the tolerance of the maker (Table 327, p. 1347) | [solar-panels](components/solar-panels.yaml) |
| `mu_saisie` | 1/K | Product | Loss of power per degree as entered | [solar-panels](components/solar-panels.yaml) |
| `NOCT_saisie` | degC | Product | Temperature of the panel in the test with 800 W/m² of sun, as entered | [solar-panels](components/solar-panels.yaml) |
| `S` | m**2 | Product | Sunlit area of one panel (Table 327, p. 1348) | [solar-panels](components/solar-panels.yaml) |
| `N` | 1 | Project | Number of panels on the inverter | [solar-panels](components/solar-panels.yaml) |
| `N` | 1 | Project | Number of panels on the inverter, as in solar-panels | [solar-inverter](components/solar-inverter.yaml) |
| `P_ACNOM_connue` | choice | Product | Whether the nominal power of the inverter is known | [solar-inverter](components/solar-inverter.yaml) |
| `P_ACNOM_saisie` | W | Product | Nominal power of the inverter on the side of the grid | [solar-inverter](components/solar-inverter.yaml) |
| `cas_rendement` | choice | Product | What is known about the efficiency (p. 1354): nothing, the European efficiency only, or the whole curve | [solar-inverter](components/solar-inverter.yaml) |
| `eta_EU` | 1 | Product | European efficiency of the inverter (Table 330, p. 1353) | [solar-inverter](components/solar-inverter.yaml) |
| `X_i` | 1 | Product | Load of the point: power of the panels divided by the nominal power | [solar-inverter](components/solar-inverter.yaml) |
| `eta_i` | 1 | Product | Efficiency at that load, printed ηi | [solar-inverter](components/solar-inverter.yaml) |
| `Groupe_is_climatise` | 1 | Project | 1 if the group has cooling in the project, otherwise 0 | [cooling-lump-sum](components/cooling-lump-sum.yaml) |
| `Seuil_haut` | K*h | Regulation | High threshold of the degree-hours, in °C.h | [cooling-lump-sum](components/cooling-lump-sum.yaml) |
| `zone_climatique` | choice | Regulation | Climate zone, which follows from the département (p. 1381) | [cooling-lump-sum](components/cooling-lump-sum.yaml) |
| `RatENR_rdch`, `RatENR_rdfr` | 1 | Regulation | Renewable and recovered share of the energy of the district heating network, from 0 to 1. 0 if there is none. `RatENR_rdfr`: the same for the district cooling network | [cep-of-a-building](components/cep-of-a-building.yaml) |
| `Is_Generateur_Poele` | choice | Product | Whether the heater is a wood stove or an insert (p. 1367) | [wood-by-heater-and-fuel](components/wood-by-heater-and-fuel.yaml) |
| `Type_Combustible_Bois` | choice | Product | Fuel of the heater: logs, wood chips or pellets (p. 1367) | [wood-by-heater-and-fuel](components/wood-by-heater-and-fuel.yaml) |
<!-- end -->
