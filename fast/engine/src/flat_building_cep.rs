//! The way in for the use of energy (Th-C: the Cep and the Cep,nr) of a building with one or more zones, as numbers. A house of one group keeps its own way in, `flat_cep.rs`.
//!
//! The rooms are those of `flat_building.rs` and the ventilation that of `flat_building_dh.rs`. The place must have the ordinary weather, flag 0 of `Place::new`.
//!
//! # The list of numbers
//!
//! All numbers are finite. A flag is 0 or 1. Areas are in m², flows in m³/h, lengths in m, losses of pipes in W/(m·K), powers in W and temperatures in °C if nothing else stands there.
//! A list begins with its number of elements. Groups count from 0 through the whole building, zones too.
//!
//! The building:
//! 1. `VERSION` of this file.
//! 2. The list of zones.
//! 3. The list of generations: heaters that serve several groups, or one group through pipes of the building. Behind it the list of generations that only cool, for the cold coils of ventilation units, also of balanced ones.
//! 4. The list of lifts, `lifts` (pp. 1295 to 1308). Each has:
//!    - `TechMac`: 0 geared, 1 gearless, 2 hydraulic, 3 other; `Q` in kg, `V` in m/s, `H` in m, and `netage`, the floors that it serves without the lowest stop;
//!    - flag: `Cp` is known, and then its value, 0 without;
//!    - flag: the standby is known, and with 1 `Pti` in W, `dP1` in W, `T1` in s, `dP2`, `T2`. For a step that is not known give 0 W and 86400 s;
//!    - the list of zones that it serves. For each: the zone; `NB`, the most people in it at any hour, for homes `N_adeq` of the whole zone; and `Q_z`, the load of all lifts that serve it, with this one, in kg.
//!      The timetables of these zones need `p_mob`.
//! 5. The list of car parks, `car-park-light` and `car-park-fans` (pp. 1318 to 1333), one for each kind of use. Each has:
//!    - `Typeusage`: 0 offices, 1 shops, 2 homes; flag: inside; `Npl`; `Net`; W of all its light, `Pecins`, any value above 0, also the part of one home, or 0 for the default of 75 W inside and 8 W outside for each space; `Ex`, a flag: the light stays on while it is closed;
//!    - the list of ranges with detection from Monday to Friday, at most three, each its first legal hour, 0 to 23, and the hour at which it ends, which is not in it, up to 24 for midnight, and that for the weekend;
//!    - its fans: 0 none, 1 those of the method, and then flag `Reg`; 2 those of the project for homes: `Pvent600` in W for each space and flag `Reg`; 3 those for other uses:
//!      `Dvent1`, `Dvent2` in m³/h and `Pvent1`, `Pvent2` in W of all fans. As with the light any power above 0 will do, for the part of one home. The flows are from 1 m³/h on, and stay those of the whole car park: only their powers are divided.
//! 6. Flag solar panels, and with 1 what they make in each of the 8760 hours, Wh. Those on the plot count only if no other building shares them (`own-electricity-of-a-building`, p. 1393).
//!    With 15 these are the panels on the plot of all its buildings, and those on a building stand there.
//! 7. For the lump sum for cooling, `cooling-lump-sum` (pp. 1382 to 1384): the climate zone, 0 H1a, 1 H1b, 2 H1c, 3 H2a, 4 H2b, 5 H2c, 6 H2d, 7 H3, and for each group its DH in °C·h, from `flat_building_dh.rs`,
//!    and `Seuil_haut`, the highest DH that the regulation allows it. A group with cooling gets no lump sum, and its two numbers have no effect. The altitude is that of its zone.
//! 8. May be left out, with nothing behind 7: the list of machines on outdoor air that warm and cool the air of several groups with indoor units, `air_machine.rs` (pp. 588 to 607 and 647 to 680).
//!    Each has:
//!    - the list of groups that it heats, each with 3 as the first number in its item 3, and the list of those that it cools, each with 2 in its item 9. Every such group is in exactly one machine;
//!    - flag `id_raccord_reseau` (Table 90, p. 552): the groups cannot be shut off alone, so each may be heated or cooled while the machine runs;
//!    - flag: its indoor units heat and cool independently (type 509, `heat-moved-between-rooms`). With 0 an hour in which cold is asked gives no heat;
//!    - flag: it heats, and with 1 the machine as `flat_plant::pump_use` reads it for warm air: 25 COP, 25 kW absorbed, W at rest, `D_fou0`, `LR`, `Ccp`, and its limits. The fans of the indoor units are in the kW (p. 912);
//!    - flag: it cools, and with 1 the same for cold air, as in `flat_plant::cooling`: 20 EER, 20 kW absorbed and so on.
//!    The numbers are those of all equal machines together. It has no backup heater.
//! 9. May be left out, with nothing behind it: the list of groups with fans inside their emitters, such as fan coils or indoor units whose fans are not in the power of a machine (pp. 524 to 527).
//!    Each has the number of the group, counted through the building, and the list of its emitters with fans, as `local_fans.rs` reads them. `flat_cep.rs` has the same list of emitters for a house.
//! 10. May be left out, with nothing behind it: the list of generations that cool rooms through pipes (pp. 578 to 609 and 664 to 680). Each has:
//!    - its number in the list of generations that only cool, behind 3. Its machine and its temperature stand there, and its list of pipes to ventilation units may then be empty. A generation with several networks beside each other, such as one for each building
//!      (pp. 588 and 603), stands here once for each, with the groups and the pipes of that network and the same flags;
//!    - the list of the groups that it cools, each with 3 or 5 in its item 9. Every such group is in exactly one list, and every other part of one with 5 and every part of one with 6 too: the parts have numbers of their own behind those of all groups, in the order in which they are read, apart from the
//!      numbers that the parts for the heating have in 3. Parts of one group may stand in the same list, where their circuits join in the shared pipes, in several lists or on several generations;
//!    - the shared pipes, `losses-of-the-shared-cooling-pipes` (p. 609): `L_vc`, `U_moyen_vc_fr`, `L_hvc`, `U_moyen_hvc_fr`, `b_therm`, their pump (0 none, 1 constant speed, 2 constant pressure, 3 reduced pressure) and its W. All 0 without such pipes;
//!    - flag `id_raccord_reseau` (Table 90, p. 552): the groups cannot be shut off alone, so each may be cooled while the generation runs, also one that is cooled only by a coil of its list behind 3, but not one without cooling;
//!    - flag: its machine is the first heater of a generation of 3, a heat pump on the same source. The number of that generation follows, or 0 without the flag. The machine makes hot water first, then cold, and heats only in an hour in which
//!      no cold is asked of it (pp. 674 to 681). It needs the same W at rest in both places, that of the heating (p. 808). Only with the rule OWN_REST_WHILE_COOLING its place among the generations that only cool may have that of its table for cooling:
//!      `Taux` of the cooling, 0.01 by default, times the W that it absorbs there at the pivot.
//!
//!    A machine that heats and whose cold goes only to the coils of ventilation units stands here too, once: its number, an empty list of groups, 0 for the pipes, the pump, its W, the first flag, and then the second flag with the number of the generation that heats. Its coils are
//!    those in its own list, behind 3. Then it is one machine, with one power at rest, by the same pages. Its seasons are those of the groups of these units. What the generation heats makes no difference: rooms through pipes, warm coils, or both.
//!
//!    One that only cools ventilation units and whose groups cannot be shut off alone stands here in the same way, with 1 as the first flag, and with 0 and 0 behind it if its machine does not heat. Without a place here each of its groups keeps its own season.
//! 11. May be left out: the list of what stands under the heat pumps of 3 that do not use outdoor air, as `Source::read` in `source.rs` reads each. Machines on one source share its heat and its pumps. One kind is the air that the ventilation draws out of groups, of one zone or of several.
//! 12. May be left out: the list of ventilation units with water in their air, 6 of `flat_building_dh.rs`. A humidifier with steam needs pipes like a warm coil, an electric one with lengths and a pump of 0.
//! 13. May be left out, after 12: the list of sunspaces, 3 of a building in `flat_building.rs`.
//! 14. May be left out, after 13: the list of equipment beside that of the groups, such as another kind of water heater, or electric heaters in the bathrooms beside heating with water: `beside.rs`.
//! 15. May be left out, after 14: several buildings on one plant, `buildings.rs`. Without it everything is one building. "The building" is then all of them together in the rest of this text:
//!    - the list of the building of each zone, in the order of the zones. Buildings count from 0, and none is without a zone. An empty list is one building, and then nothing follows. A ventilation system, the halls and the appliances go with their zone, and a lift with its zones, all in one building;
//!    - for each generation of 3 the building in which it stands. It serves any groups, but its own losses only warm those in that building (`floor-area-shares-of-a-generation`, Eqs. 988 and 989, p. 666). Without effect if it stands outside the heated volume.
//!      Generations that only cool have no such number;
//!    - for each car park of 5 the list of the zones that share it, of all buildings that use it, by their reference area (pp. 1326 and 1333);
//!    - for each building a flag: panels on it, and with 1 what they make in each of the 8760 hours, Wh.
//!
//!    Each group gets its part of what a generation, or a machine of 8, uses by what it asks of it in the hour, for each service apart, and by floor area if nobody asks (`demand-shares-of-a-generation` and `energy-of-a-generation-by-group`,
//!    pp. 666 to 669, 948 and 949). The pumps of shared pipes for the rooms follow the demand too, those of shared hot water and to ventilation units the area and the highest flows.
//! 16. May be left out, after 15: cooling by equipment of 14, such as a split unit that heats and cools a part of rooms whose other heat or cold comes from a generation: `beside::cooling`. To reach it without several buildings give an empty list for 15.
//! 17. May be left out, after 16: the list of coolers whose coils follow the need, `cooling-coils-of-the-emitters` (Eqs. 814 to 820, pp. 526 and 527), such as the indoor units of an air-to-air machine. Each has:
//!    - the number of the group, counted through the building;
//!    - the number of the cooler in the group: 0 for what cools it first, a machine in its item 4 or one of 8, or the water of its item 9 with the coil 2; then 1 and so on for the other parts of its cooling (5 in its item 9) with the coil 2, which all need their place here; then the next number for the first equipment of 16 in this group, in the order of that list. If only equipment of 16 cools the group it still begins with 1;
//!    - the list of its fans: their places, from 0, in the list of this group in 9. Each has a share of the cooling above 0 there, a part of that of its cooler, and belongs to one cooler.
//!
//!    Each of these emitters dries the air of its own part of the rooms with the air of its own fan, at a temperature that follows its need and is never below 9 °C with a refrigerant. What they leave of the cooling of a machine is for units that keep 9 °C, which need no flow of air (with the option only-with-declared-fans those without a fan in 9 dry nothing),
//!    as all units of a machine do that does not stand here. The water of item 9 with the coil 2 needs no place here if all other fans of the group only heat.
//! 18. May be left out, after 17: the list of shares of losses. What the equipment of a group and its tank lose in the heated volume warms that group. If tanks in several groups together serve them all, the text shares the losses of all of them by floor area
//!    (`Rat_surf`, Eq. 988, p. 666, and Eq. 2362, p. 1339), wherever each stands. Each has: the group; 0 for its first equipment, or 1, 2 and so on for that beside it in 14, in the order of that list; and the factor on the losses that warm the group, 0 or more, 1 without this list.
//!    For n_k equal tanks in group k the factor is (n_1 + n_2 + ...) / n_k times the part of group k in the floor of these groups. Then the sum stays that of all tanks: nobody checks that here. The same list is 12 in `flat_building_dh.rs`.
//!    A generation of 3 that serves one group alone, such as a heat pump with its tank in a home, may stand here too: 0 is that generation for a group without equipment of its own in 4, if it is the only one that serves this group alone. 1000 and more always names a generation, 1000 for the
//!    first in the list of 3. The factor is on what its heaters and its tank lose in the heated volume, and not on its pipes. A generation that serves several groups, also through ventilation units or with cold, is refused: it shares by floor already. Without effect for one that stands outside.
//!
//! 19. May be left out, after 18: flag: the answer has each zone too, 15 there.
//! 20. May be left out, after 19: the list of the parts of the floor that heating pipes serve (Eq. 890, p. 593), for a group whose emitters do not all lose the same part of their heat behind them: `beside::floors`. Each has the number of the group, or of a part of one as in the lists of
//!    the generations, and `Rat_eff_ch` of the emitters on these pipes, or on a machine of 8. It decides who warms up by the losses of common pipes and who pays for a generation while nobody asks for heat. To reach it without the zones give 0 for 19.
//!
//! Zones of different uses may stand on the same generations, such as homes above offices on one boiler: every zone has its own timetables, seasons, emitters, ventilation and hot water, and a generation has one state in each hour for all of them.
//! A zone may follow a set of rules of its own. Its first number is then its use and 100 for the first set that `flat_rules` gave (number 0), 200 for the second and so on: 302 is a zone of flats with the set 2. Without that it follows the set of the call.
//! That set of the call is also for what zones share: the generations of 3 with their pipes and sources, what only cools, the machines of 8 and the sunspaces. The seasons are those of the groups, each by the rules of its zone.
//!
//! A zone: the first seven items of a zone in `flat_building.rs`, from its use to its list of groups, and then the list of its ventilation systems as in `flat_building_dh.rs`. Behind each system comes its electricity:
//! - with a unit, also one with coils, `P_ech` of its exchanger, W while the air does not go past it. The power of the fans is in the unit already;
//! - without a unit three powers of the extract fan. In homes at the normal and at the high flow (`Pventbase`, `Pventpointe` of `extract-fan`, pp. 406 to 408, or of `low-pressure-extract-fan`, pp. 397 to 399).
//!   From use 3 on in empty and in occupied hours. Then with stronger ventilation, 0 without. A fan for several zones is given in each with its part.
//!
//! The use 2 needs timetables with `p_mob`: the light of its halls and stairs, `light-of-common-parts` (p. 502), follows it and is added without being asked for, unless the rule `NO_HALL_LIGHT` leaves it out. The timetables that are built in do not have it.
//!
//! A group: the items 1 to 4 of a group in `flat_building.rs`, where supply and extract have no effect. In item 4 each kind of rooms has the seven numbers for the lamps of the project behind its three, as in
//! `flat_building_dh.rs`. Then, without a number of elements before it:
//! 1. The emitter for heating, `equivalent-emitter-of-a-group` (pp. 505 to 530): `P_em_eq_ch`, `P_sd_eq_ch`, `delta_vs_eq_ch`, `delta_vt_eq_ch`, the part of it by a detector of presence, and the heat asked for each W to the rooms.
//! 2. The clock of the heating, `restart-of-heating` (pp. 559 to 561): 0 fixed times, 1 also by the temperature indoors, 2 an optimiser; and the outdoor temperature of the coldest day, `theta_base_ext`.
//! 3. What heats the rooms: 1 equipment of its own, 0 a generation of the building through pipes in the group, 2 the warm coil of a ventilation unit, or 3 a machine for the air of several groups. Then flag: equipment of its own makes the hot water, and not a generation.
//!    4 if parts of the group are on other generations than the rest, for the rooms, the hot water or both, such as some homes with another kind of heat pump: behind the 4 the list of these parts, `beside::links`, and then one of 0 to 3 for the rest and all that follows it. With 2 the unit heats what these parts and the equipment of 14 leave, such as the rest beside radiators.
//!    Exactly one generation must have the group in its list for each 0, and exactly one unit with a warm coil must serve it for a 2.
//! 4. If one of them is 1: a number n of equal homes, 1 for an office, and then the equipment of one of them, as `flat_plant::heaters` reads it (from the flag of the ground heat exchanger to the heaters), with its litres,
//!    and what cools its rooms, as `flat_plant::cooling` reads it. If a generation or a unit heats the rooms, give the heaters 0. If it makes the hot water, give 0 litres and the heater 4, an electric one without a tank, of any power.
//!    Each of the n homes gets the same part of the need.
//! 5. If a generation heats the rooms: the pipes in the group, the numbers of `flat_plant::network`, listed in part 7 of a group in `flat_building_dh.rs`: `temperatures-of-the-heating-pipes` and `losses-of-the-heating-pipes` (pp. 573 to 586). Here the W of the pump counts.
//! 6. If a generation makes the hot water: litres of water at 40 °C a week for the whole group, behind the correction for the taps; temperature of the water `theta_2nd_e`; what the pipes lose inside and outside in the first hour of a draw, W/K,
//!    `1.163 · 1000 · V · n` as in `flat_building_dh.rs`, and `b_therm` around those outside.
//! 7. The list of types of ceiling fans, as in `flat_building_dh.rs`. They count as ventilation.
//! 8. Only from use 3 on: the list of rooms that people air by opening windows, as in `flat_building_dh.rs`.
//! 9. What cools the rooms beside item 4: 0 nothing, 1 the cold coil of a ventilation unit, 2 a machine for the air of several groups, 3 a generation through pipes in the group, 4 only equipment beside the first, of 16 of the building, 5 as 3 with several circuits, 6 as 1 for a part of the cooling, with circuits for the rest. With 1 to 6 the emitter for cooling as in 1 and the clock of the cooling, 0 fixed times, 1 also by the temperature indoors, 2 none, so that it cools at the ordinary temperature all day.
//!    The group then has nothing in item 4 that cools. From another item it makes no difference what heats it.
//!    With 3 there follow the coil in the air of the rooms, `cooling-coils-of-the-emitters` (pp. 526 to 528): 0 none, as for a floor or panels, 1 with a constant flow of water, 2 with a flow that follows the need. With 2 each emitter
//!    in 9 of the building that cools dries the air of its own part of the rooms, its share of the cooling, with the air of its own fan (Eqs. 814, 819, 820 and 835, pp. 526, 527 and 549). At least one must stand there. What they leave of this cooling is for emitters without such a coil, and dries nothing.
//!    If fans in the emitters of equipment of 16 stand in 9 too, 17 says which are whose. Then the pipes in the group, the same numbers as those to a cold coil below, from the flow to `b_therm`. Here the W of the pump counts too.
//!    With 5 parts of the cooling have pipes and emitters of their own (Eqs. 796 to 810, pp. 519 to 524, and p. 656). Between the clock and the coil of 3 stands the list of the parts beside the first. Each has: `Rat_eff_fr`, its part of the cooling, above 0; the cold that it is asked for, for each W to the
//!    rooms of the group, `Rat_eff_fr / (1 - P_per)`; and its coil and its pipes as with 3, with the flows, lengths and W of its part. Then come the coil and the pipes of the first, which has the rest of both. The emitter above is that of all parts, and its last number the sum of what is asked of them.
//!    Each part dries the air of its own part of the rooms. Its fans stand in 9 of the building, with their shares of all the cooling of the group.
//!
//!    With 6 behind the clock only the list of parts of 5 follows, each with its coil and its pipes, such as fan coils. It may be empty if equipment of 16 has the rest, and with 1 such equipment may stand beside the unit too. The coil of the unit is what cools first: it has what they leave
//!    of the cooling. That is `Qsys_fr` of Table 61 (p. 344), what the emitter on the unit asks for: the same part of the need in every hour (Eq. 810, p. 524), also if the unit cannot give it. The unit dries the air that it blows in (p. 394). After that each other part dries the air of its
//!    own part of the rooms, with the air that the unit has then blown in (pp. 395 and 546 to 550). The number of a part in 10 is as with 5, and in 17 the first part is 1.
//!
//! A generation, `generation.rs`. It uses outdoor air, the ground or fuel, and only heats, unless 10 of the building says that its heat pump also cools.
//! 1. Flag: it stands inside the heated volume, and `b` of the space around it if not, 1 outdoors (`air-around-the-generation`, p. 670).
//! 2. Flag: it heats rooms. 2 if it does so through a buffer tank between its first heater, a heat pump, and all its pipes, with those to ventilation units: behind the 2 the numbers of `buffer.rs`, then the same as with 1. The tank stands where the generation does. Its heaters take turns (4): the first one warms this tank and, with 2
//!    or 6 as what makes the hot water, before that its tank of hot water. The others stand behind the buffer tank and warm its water further. Without such a tank 1, and then:
//!    - the list of its groups, each with 0 as the first number in item 3. It may be empty if the generation has pipes to ventilation units;
//!    - the shared pipes, `losses-of-the-shared-heating-pipes` (p. 608): `L_vc`, `U_moyen_vc_ch`, `L_hvc`, `U_moyen_hvc_ch`, `b_therm`, their pump (0 none, 1 constant speed, 2 constant pressure, 3 reduced pressure) and its W. All 0 without such pipes.
//!      A generation may have several such networks beside each other, each with groups of its own, such as one for each building (pp. 588, 603 and 626). Then the list of groups and the five numbers are those of the first. In the place of its pump stands 4, then the list of the others,
//!      each with its list of groups, its five numbers, its pump and its W, and behind that list the pump and the W of the first. What a network loses and its pump uses counts for its own groups. The warmest one decides about the water of the generation (Eq. 1010, p. 672).
//!      The text has no pipes that feed other networks between groups: give metres that all share to one of them, or divide them;
//!    - flag `id_raccord_reseau` (Table 90, p. 552): the groups cannot be shut off alone, so each may be heated while the generation runs, also one that it reaches only through the coil of a ventilation unit (Eqs. 839 and 840, pp. 553 and 554). With 0 each keeps its own season;
//!    - flag: the temperature in the heaters follows the pipes. With 0 it is constant, the number behind the flag. That number has no effect with 1;
//!    - the list of its pipes to ventilation units, for a warm coil, one against frost and one that warms the fresh air, `pipes-to-an-air-handling-unit` and `losses-of-the-pipes-to-an-air-handling-unit` (pp. 610 to 620). Each has the number of its unit, counted through the systems of the whole
//!      building, and the numbers of `flat_plant::network`. A unit with such a coil needs exactly one. For an electric coil make a generation with an electric heater, and pipes with lengths and a pump of 0.
//!      If the coils of a unit have different sources, each has pipes of its own in the list of its generation (p. 615: one network for each function). Add to the number of the unit 100,000 for its coil against frost, 200,000 for that which warms the supplied air, 400,000 for a
//!      humidifier with steam, or the sum for those that share pipes. Each that the unit has then needs them exactly once, and each network has its own losses, pump and generation;
//! 3. Flag: it makes hot water. With 1:
//!    - the list of its groups, each with 0 as its second flag;
//!    - the shared pipes, `hot-water-pipes-between-groups` (pp. 1078 to 1085): 0 none, 1 a loop, 2 a pipe with an electric wire; `U_prim_e`, length inside and outside, `b_therm`, W of the pumps of the loop,
//!      flag `Type_gest_circ_e`: the pumps stop in the holidays of a school, and flag `Is_rechauf_bcl_e`: an electric heater in the loop makes up for its losses.
//!      Several beside each other (pp. 626 and 1074): the list of groups is that of the first, and in the place of its kind stands 3, then the list of the others, each with its list of groups and the same numbers from its kind on, and behind that list the numbers of the first from its kind on.
//!      Their water enters the tank as one mixture, each with its flow (Eq. 1951, p. 1159);
//!      4 as kind, alone or in the list: the pipes bring heating water to equal modules with an exchanger, one in each home as a rule, `hot-water-substation-of-a-dwelling` and `pipes-to-the-hot-water-substations` (pp. 1526 to 1541). Behind the 4 in place of the seven numbers:
//!      flag: the modules stand in the heated volume, and `b_therm` around them if not; `Nb_mod`; `theta_in_prim_nom`, °C; `a`, 1/(W·K), `b`, 1/K, and `c`, W/K, of the exchanger, already times 0.9 (p. 1533; the default before that is -9.5502e-7, 0.07943663, -407.54714, which needs about 67 °C);
//!      flag: a small flow keeps each exchanger warm, with its m³/h and the temperature at which it leaves, 0 and 0 without; thickness of the insulation around the exchanger, m, and its conductivity, W/(m·K), above 0 also without insulation; the pipes in one module, W/(m·K) and m;
//!      `R_module`, m²·K/W; W of the electronics of one module while water is drawn, and while none is; the pump of the shared pipes (0 none, 1 constant speed, 2 constant pressure, 3 reduced pressure) and its W; `q_resid` and `q_nom`, m³/h;
//!      the main pipes: length inside, its W/(m·K), length outside, its W/(m·K), `b_therm`; and the pipes from these to all modules: length inside, its W/(m·K), length outside, its W/(m·K). Lengths are of both ways together.
//!      The temperature of the water of a group stays that of its own pipes, in 6. A tank gives this heating water from its top and gets the return at its bottom. Its setpoint is at least `theta_in_prim_nom`. With 4 below, the boiler meets the mean of these pipes in each hour and the number behind that 4 has no effect;
//!    - what makes the hot water. 0 an electric element in a tank: the tank as `flat_plant::tank` reads it, and W. 1 a tank that the first heater of the list below warms, a boiler or a heat network: the tank and its exchanger
//!      (lowest zone from 1 to 4, height as a part of the tank, W/K; 6 W/K for each litre is the default). 2 the same with a heat pump as the first heater: the tank, the exchanger, the table for hot water as `flat_plant::table` reads it for outdoor air,
//!      and the limits of use (0 none, 1 either, 2 both; the two temperatures). 3 a heat pump for hot water alone: the tank, the exchanger, and the machine as `flat_plant::pump_use` reads it. 4 the only heater of the list, a boiler or a heat network, or the second behind a heat pump, warms the water while it is drawn, with
//!      water of this mean temperature. 5 electric heaters without a tank, for any use: W, the sum of all that have no order among them. They lose nothing, and what they cannot give in the hour is asked in the next. 6 as 2 for a first heater of kind 4: behind the 6 the same number for what it stands on. 7 as 3 with a source: behind the 7 the three numbers of kind 4 below
//!      with its nominal power in W behind them. 8 a number of equal tanks (`Nb_assembl`, pp. 1153, 1159 and 1163): behind the 8 that number, from 1, then 0, 3 or 7 and the numbers of one of them, with its own heater and, with 7, the nominal power of its own machine.
//!      10 before any of 0 to 3 and 6 to 9: the tank holds heating water, and one plate exchanger beside it makes the hot water for the pipes of the building, sheet 9.12 (pp. 1125 to 1141). Behind the 10: `P_ech_ecs`, kW; `qv_prim_nom`, m³/h; flag: it serves several homes (60 °C in its test, 55 for one);
//!      flag: the speed of its pump follows the hot water, and then `Mod_min`, 0.3 by default, without effect for a constant speed; W of that pump; flag `Is_retour_boucle_separe`: a loop comes back in the upper half of the tank; `Pw_circ_prim_RB`, W of the pump while it warms the loop. With equal tanks (8) all of this is for one.
//!      Then the kind as without the 10 and its numbers. Such a tank may need a higher setpoint than one of hot water: if its top is cooler than the exchanger needs for the flow of the hour, no water leaves. If it owes heat for more than 12 hours on end the calculation ends with the error `TANK_OWES_HEAT` (p. 1140), also in the DH. Not together with modules in the homes.
//!      9 as 2 or 6 for n equal machines that warm t tanks: behind the 9 the whole numbers n and t, and then 2 or 6 with its numbers, which stay those of all machines and of the tank as without the 9. Only the rule HOT_WATER_TIME_PER_MACHINE looks at n and t.
//!      Of the tanks of 8 each gets the same part of the demand. What they use and lose, and the hot water that is missing, is that of all. Together they serve all groups of the list, also of several zones.
//!
//!    A tank may have a second heater: an element, or a boiler, in it or in a second tank behind it, as `flat_plant::tank` reads them. Where the 10 stands before the kind, the zones of a tank with another part than half stay equal (p. 1132). With the kinds 2 and 6 and the boiler of 2, 4 and 6 there the second heater of the list below must be a boiler, 1 or 5, 4 must be 1,
//!    and the generation heats rooms: the first heater warms the tank from below, the boiler adds what is missing in it, and then both heat the rooms one after the other (pp. 678 to 681 and 1160 to 1163).
//!    The kinds 1 and 4 may also have a heat pump as the first heater of the list, and the boiler or the heat network as the second, one after the other: the second then makes the hot water alone, first in the hour, and heats the rooms with what
//!    is left of it behind the heat pump. That is a hybrid of the kinds 1 and 2 on p. 1431.
//!    The kinds 3 and 7, a heat pump for hot water alone, may have a tank with a boiler as its second heater too, and 4 must be 1. Either the list below has that boiler alone and the generation heats no rooms; or the generation heats rooms
//!    with that boiler, which is then the first boiler of the list, alone or behind a heat pump for the rooms. In the place of the boiler alone the substations of a heat network may stand, 3 in the list: the tank is as with a boiler, 2 or 4 of `flat_plant::tank`.
//!    They give in the same hour what the upper part of the tank still lacks, with the water of their exchanger, and lose heat in every hour of the year, as they serve only hot water (`id_ECS_seule`, Eq. 1482, p. 940). Rooms on the same network then have a generation of their own.
//!    A generation that heats rooms cannot have the kinds 0 and 5, nor 3 and 7 without such a boiler: they are a generation of their own.
//! 4. Flag: the heaters start one after the other (`cascade`). 0 all together, each with its part of the nominal power, or one heater alone. It must be 1 with a tank that a heater of the list warms, and with a backup.
//! 5. The list of its heaters, the first one first. Give equal heaters one by one, or equal boilers as kind 6. Each has `P_ngen`, its nominal power in W, which only counts if they start together or stand on a source of 11, and its kind:
//!    - 0 electric: W. Behind a heat pump, for any use, it is the second of the list with the flag `cascade`: it gives what the heat pump cannot in the hour, and nothing in a restart;
//!    - 1 a gas boiler (`combustion-boiler`, pp. 695 to 708): kW at full and at part load, two efficiencies in percent of the higher heating value, W lost at rest, W at rest, at full and at part load; 0 to 2 for no fan, a fan and a damper;
//!    - 2 a heat pump on outdoor air that warms the water of the heating, as `flat_plant::pump_use` reads it: 25 COP, 25 kW absorbed, W at rest, `D_fou0`, `LR`, `Ccp`, and its limits;
//!    - 3 a heat network (`district-network-substation`, pp. 935 to 940): `type_reseau`, 0 water of low temperature, 1 of high temperature, 2 steam of low pressure, 3 of high pressure; `isolation_secondaire`, 1 to 4;
//!      `P_Ess` of one substation in kW, `R_dim`, how many equal ones there are, and `RatENR_rdch`, the renewable share of its heat from 0 to 1. The sheet has one share for the building: give the same one everywhere;
//!    - 4 a heat pump on a source of 11 of the building: the number of the source, from 0; what it stands on, 1 water in probes, 2 ground water, 3 refrigerant in the soil; and the machine as with 2, with the COP and the kW of its own table:
//!      with 1 for -6.5, -1.5, 3.5, 8.5 and 13.5 °C, with 2 for 3.5, 8.5, 13.5 and 18.5 °C, and with 3 for a bath of -4, 1.5, 4 and 6.5 °C (pp. 770, 772 and 778). The tables for hot water have the same temperatures (pp. 788, 790 and 792).
//!      On the stale air of the ventilation, kind 5 of 11, it stands on 4, 5 or 6, by its table: 4 the table for outdoor air, 25 COP and 25 kW as with 2, and for hot water 35 and 35; 5 only for hot water, 42 COP and 42 kW from stale air of 5 to 30 °C (Figure 127, p. 785), which the flow of the air limits (p. 929);
//!      6 the machine of sheet 16.6 (pp. 1448 to 1472) with extracted air alone, 25 and 25 for 5, 10, 15, 20 and 25 °C (Table 364) and for hot water 42 and 42 (Table 372), without that limit;
//!      7, only on kind 6 of 11, the same machine where it adds outdoor air from -5 to 10 °C outdoors: its two tables behind each other, first 25 and 25 as with 6, then 30 COP and 30 kW for the mixture of 0, 5, 10, 15, 20 and 25 °C (Table 363). For hot water 42 and 42, then 49 and 49 for 0 to 30 °C (Table 371). All tables
//!      are complete (`extract-air-heat-pump-performance-table` with the factors of `extract-air-heat-pump-at-full-load`). Its W at rest refer to the kW of the mixture at the pivot, 15 °C (reading nominal-power). It is a machine for one home, and its hot water (6 or 7 in 3) is from 7 too;
//!      A first heater that stands on 4 or 6 goes with hot water (6 in 3) from 4, 5 or 6. The general sheet has a table for stale air to the air that is blown in (`Sys_Thermo_Ch` 3), and none to water, so 4 for the rooms is the reading kinds-of-machine of `heat-pump-extract-air-limit`: the temperature of the stale air, and no limit;
//!    - 5 a wood boiler: the numbers of `flat_plant::wood_boiler`. It counts as a boiler wherever this text asks for one;
//!    - 6 several equal boilers as one heater (`R_dim`, pp. 695 and 704 to 708): their number, from 1, and then 1 or 5 and the numbers of one of them. They share the demand equally and always work together. All that follows from the power is that of one boiler: the default
//!      efficiencies, loss and electricity of Tables 118 and 119 (p. 701), and the part load. `P_ngen` in front is that of all of them. Boilers that start one after the other are given one by one.
//!
//! A generation that only cools, `generation.rs` (pp. 664 to 680). It stands outdoors, or with the machine of 10:
//! 1. The list of its pipes to the cold coils of ventilation units. Each has the number of its unit; flow (0 continuous, 1 intermittent, 2 variable), regulation (0 constant departure, 1 constant return), pump as above; departure and return at design
//!    in °C and how much warmer the water comes back, K, above 0; design flow and lowest flow in m³/h, W of the pump; metres and W/(m·K) inside, the same outside, and `b_therm` there.
//! 2. Flag: the temperature follows the pipes, and the constant temperature, as above.
//! 3. What cools: 0 a machine that gives its heat to outdoor air, as `flat_plant::pump_use` reads it for cold water: 25 EER and 25 kW absorbed (`cooling-machine-performance-table`, p. 794: a row for each mean temperature of the water, 4, 9.5, 15, 20.5 and 26 °C,
//!    with 5, 15, 25, 35 and 45 °C outdoors), W at rest, `D_fou0`, `LR`, `Ccp`, and its limits (0 none, 1 either, 2 both; the warmest air outdoors and the coldest water). 1 a cold network (`district-network-substation`): kW of all its substations and `RatENR_rdfr`.
//!    2 a machine that gives its heat to a source of 11: the number of the source, 1 for water in probes or 2 for ground water, its nominal power in W, and the machine as with 0, with its own table (`cooling-machine-on-water-table`, pp. 800 and 806):
//!    with 1 for 2.5, 12.5, 22.5, 32.5 and 42.5 °C, and with 2 for 7.5, 12.5, 17.5 and 22.5 °C. For soil the specification has none.
//!
//! # The answer
//!
//! kWh for each m² of the reference area of the building, if nothing else stands there.
//! 1. The Cep, the Cep,nr (`cep-of-a-building`, pp. 1371 to 1377), and the reference area in m².
//! 2. Electricity that the building uses, by use: heating, cooling, hot water, light, ventilation, distribution, lifts, appliances. The same as the grid gives it. The appliances are not in the Cep.
//! 3. Gas for heating, gas for hot water, wood for heating (that for hot water stands in 13), and energy of a network for heating, for hot water and for cooling.
//! 4. The lump sum for cooling. It is in the Cep, and not in 2.
//! 5. Electricity of the panels, and the part of it that the building uses.
//! 6. For each group: its lump sum for each of its own m²; hours in which its heating may run, and its cooling; of its own equipment the hours in which heat was missing, in which hot water was missing, and in which a heater did not count because of a
//!    restart, for one of its homes; flag: its own tank stayed below 55 °C for more than a week. With equipment of 14 the hours of the kind that has the most, and the flag for any of them.
//! 7. For each generation: kWh of heat asked of it, given, of hot water asked and given; hours in which heat was missing, and hot water; hours of a restart in which the last heater did not count; hours of its season; kWh lost by its tank;
//!    flag: that stayed below 55 °C for more than a week. Hot water that is missing for many hours shows a generation that is too small: 6 and 72 hours a year are the marks of p. 688 for a message.
//!    Then for each generation that only cools kWh of cold asked and given, and hours in which cold was missing.
//! 8. For each ventilation system the hours in which it runs, in which the air goes past the exchanger, and with stronger ventilation.
//! 9. kWh in the year, not for each m²: the light of the common parts of each zone, each lift, and the light and the fans of each car park.
//! 10. For each machine for the air of several groups: kWh of heat asked of it and given, hours in which it was missing, the same for cold, and hours in which the heat of the cooled rooms was enough for the others.
//! 11. For each group the hours in which water in pipes for it was colder than -50 or warmer than 100 °C, and 0 if that never happens, such as the water of a floor at a constant flow after a weekend. The method has no limit there: the power of the emitters
//!     counts as infinite (p. 576), and Table 95 (p. 571) prints no highest temperature. A boiler has one, 100 °C for the mean of its water (pp. 699 and 704), and there the year still stops.
//! 12. Only with 15, for each building 28 numbers, for each m² of its own reference area: its Cep, its Cep,nr, its reference area in m², its lump sum for cooling, the eight uses of 2 as used and as the grid gives them, the six energies of 3, and the two numbers of 5, with its
//!     part of the panels on the plot. Then 1 is their mean by reference area, and what one building makes and does not use is not passed on to another.
//! 13. Only if a wood boiler stands somewhere in the input: wood for hot water, for each m² as 3, and with 15 the same for each building. 3 has its wood for heating.
//!     What equipment of 16 uses for its cold stands with the cooling in 2.
//! 15. Only with 19, in front of 14: for each zone the 28 numbers of 12, for each m² of its own reference area, and behind them its wood for hot water, always (Eqs. 2430 to 2458, pp. 1373 to 1375). Each zone has what its groups have of the generations (Eqs. 2505 to 2515, pp. 1390 and 1391), a lift by
//!     Eq. 2309 (p. 1308), a car park by reference area and the light of its own halls. Of the electricity that the building makes itself every zone has the same share of what it uses (Eq. 2536, p. 1394). The mean of the zones by reference area is their building.
//! 14. If asked, as the last numbers, for every hour `LOOK_BUILDING` numbers in Wh: the eight uses of 2 as used, the six energies of 3, where the wood is that for heating and hot water together, and the two numbers of 5. Then for each group every hour with `LOOK_GROUP` numbers: air and operative temperature, need of heat and of cold in Wh,
//!     and flags: the heating may run, and the cooling.
//!
//! # What is refused
//!
//! These errors begin with a code that stays the same:
//! - `CEP-FROST-COIL`: a coil against frost in a balanced unit without pipes from a generation.
//! - `CEP-COLD-COIL`: a coil that cools the air of a unit of type 1 or 2, if nothing else cools a group of the unit. The text itself does not allow it (Eq. 389, p. 359, and p. 383).
//! - `CEP-COIL`: a coil of a ventilation unit without pipes from a generation, or pipes without such a coil.
//! - `AIR-UNIT`: a ventilation unit of type 2, 3 or 4 in homes.
//! - `CEP-NO-MOBILITY`: flats or a zone with a lift whose timetables have no `p_mob`.
//! - `CEP-HEATER`: heaters or a kind of hot water that do not go together, or that are given twice or not at all.
//! - `CEP-COOLED-FLOOR`: a floor that the ground cools, for more than one home.
//! - `BUILDINGS`: buildings of 15 that do not fit the zones, or a lift for zones of several buildings.
//! - `BESIDE`: equipment of 14 or 16 that does not fit its group.

use crate::air_machine::*;
use crate::air_systems::{airing, AirSystem};
use crate::air_units::Follows;
use crate::beside::{self, heats_nothing, warms_no_water, Beside, ColdLink, Cooled, Host, Link};
use crate::boiler::Boiler;
use crate::buildings::{cep, own_electricity, Book, Buildings, Shares};
use crate::calendar::HOURS;
use crate::climate::Climate;
use crate::common_parts::*;
use crate::emitters::{restart, restart_cooling, CoolingClock, Programmer, NO_COOLING_RESTART};
use crate::envelope::{heat_on_facets, Opaque};
use crate::fans::Fans;
use crate::flat::*;
use crate::flat_building::{make_schedules, use_of_a_zone, zone, ZonePart};
use crate::flat_building_dh::{groups_of_units, members, school_days, served_by_units, shares_of_a_unit, some_members, system, times, ventilators, water_in_units, warm_up, AirPower, SharedPipes, UnitHeat, UnitPipes};
use crate::flat_plant::*;
use crate::buffer::Buffer;
use crate::generation::*;
use crate::hot_water_exchangers::{MainPipes, Modules, Plate};
use crate::heat_network::Substation;
use crate::heat_pump::Machine;
use crate::house::lump_sum_of_a_use;
use crate::local_fans::LocalFan;
use crate::openings::windows_crossed;
use crate::pipes::*;
use crate::source::Source;
use crate::plant::{Equipment, HeatSource, HousePlant};
use crate::room::*;
use crate::rules::*;
use crate::schedule::{appliances, Schedule};
use crate::seasons::Calc;
use crate::sunspace::{self, Lit, Sunspace};
use crate::tank::{Exchanger, Tank};
use crate::usage::plugs;
use crate::year::*;
use crate::zones::{Ground, Walk};
use std::ops::Range;

/// Changes with every change of the layout above.
pub const VERSION: f64 = 3.0;
/// Values of one hour of the answer, for the building and for a group.
pub const LOOK_BUILDING: usize = 16;
pub const LOOK_GROUP: usize = 6;

/// Places of the uses of electricity.
const HEATING: usize = 0;
const COOLING: usize = 1;
const WATER: usize = 2;
const LIGHT: usize = 3;
const VENTILATION: usize = 4;
const DISTRIBUTION: usize = 5;
const LIFTS: usize = 6;
const APPLIANCES: usize = 7;

/// The equipment behind a group.
#[derive(Clone, Debug)]
pub struct Behind {
    pub heat: Emitter,
    /// Heat asked of what heats it for each W to the rooms: that of `heat` without the part of what stands beside it.
    pub asked: f64,
    pub cold: Option<Emitter>,
    pub programmer: Programmer,
    pub base: f64,
    /// The coils of a ventilation unit heat the rooms, and cool them.
    pub by_unit: [bool; 2],
    /// A machine that blows warm and cold air in several groups does.
    pub by_machine: [bool; 2],
    pub clock: CoolingClock,
    /// Of so many equal homes.
    pub own: Option<(f64, Equipment)>,
    /// Pipes of a shared generation, for heating with the coldest outdoor temperature, and for hot water with its litres.
    pub pipes: Option<(HeatingPipes, f64)>,
    pub taps: Option<(f64, TapLosses)>,
    pub fans: Vec<Fans>,
    /// Fans inside the emitters.
    pub local: Vec<LocalFan>,
    pub aired: [f64; 2],
    /// Parts of the group on other generations.
    pub links: Vec<Link>,
    /// What the losses of its own equipment count for, 1 as a rule.
    pub warms: f64,
    /// Only equipment beside the first cools the rooms.
    pub by_beside: bool,
    /// The first cooler and those beside it, if there are any beside it.
    pub coolers: Vec<ColdPart>,
    /// Pipes with cold water in the group, and the coil in the air of its rooms.
    pub cold_pipes: Option<(CoolingPipes, Option<Coil>)>,
    /// Other parts of its cooling on generations, each with pipes of its own. They are 1, 2 and so on in `coolers`.
    pub cold_links: Vec<ColdLink>,
    /// The coil of the first cooler, if 17 of the building says that it follows the need.
    pub by_need: Option<Coil>,
}

impl Behind {
    /// Something that is not in its own equipment cools it.
    fn shares_its_cooling(&self) -> bool {
        self.by_unit[1] || self.by_machine[1] || self.cold_pipes.is_some() || self.by_beside
    }
    /// What the first cooler of the group has of the rooms, and of the cold that is asked for.
    fn first_cools(&self) -> [f64; 2] {
        self.coolers.first().map_or([1.0; 2], |c| [c.rooms, c.cold])
    }
    /// The parts of the heat and the cold of the group that the coils of ventilation units are asked for. What stands beside them has the rest.
    fn of_the_units(&self) -> [f64; 2] {
        [if self.by_unit[0] { self.asked / self.heat.asked } else { 1.0 }, if self.by_unit[1] { self.first_cools()[1] } else { 1.0 }]
    }
    /// The cold that the first cooler gives, with that which dries the air, Wh, 0 or above.
    fn asks_for_cold(&self, a: &Asked) -> f64 {
        -(self.first_cools()[1] * a.need.q_sys_fr + a.latent)
    }
}

#[derive(Clone, Debug)]
pub struct CepZone {
    pub zone: ZonePart,
    pub behind: Vec<Behind>,
    pub systems: Vec<(AirSystem, AirPower)>,
}

#[derive(Clone, Debug)]
pub struct ServedByLift {
    pub zone: usize,
    pub people: f64,
    pub load_of_all: f64,
}

#[derive(Clone, Debug)]
pub struct CepBuilding {
    pub sunspaces: Vec<Sunspace>,
    pub beside: Vec<Beside>,
    pub zones: Vec<CepZone>,
    pub generations: Vec<Generation>,
    pub coolers: Vec<Cooler>,
    pub machines: Vec<AirMachine>,
    pub sources: Vec<Source>,
    pub lifts: Vec<(Lift, Vec<ServedByLift>)>,
    pub parks: Vec<CarPark>,
    pub panels: Vec<f64>,
    pub climate_zone: &'static str,
    /// DH and the highest DH of each group.
    pub summer: Vec<[f64; 2]>,
    pub buildings: Buildings,
    /// Each zone has its own results too.
    pub by_zone: bool,
    /// As in `flat_building_dh.rs`: the parts of the floors, `Rat_eff_ch`.
    pub floors: Vec<f64>,
}

fn heaters_error<T>(text: &str) -> R<T> {
    Err(format!("CEP-HEATER: {text}"))
}

fn behind(rules: &Rules, r: &mut Reader, usage: u8, area: f64) -> R<Behind> {
    let heat = emitter(r)?;
    let programmer = [Programmer::FixedHours, Programmer::FixedHoursIndoor, Programmer::Optimiser][r.index(2)?];
    let base = r.num()?;
    let (mut heats, mut asked, mut links) = (r.index(4)?, heat.asked, Vec::new());
    if heats == 4 {
        (links, asked) = beside::links(r, usage, &heat)?;
        heats = r.index(3)?;
    }
    let makes_water = r.flag()?;
    let (heats, warm_air, warm_machine) = (heats == 1, heats == 2, heats == 3);
    let (mut own, mut cold) = (None, None);
    if heats || makes_water {
        let homes = r.index(100_000)? as f64;
        let mut e = heaters(rules, r, &Emitter { asked, ..heat })?;
        let cools = cooling(r)?;
        e.taps = e.taps.plugs(plugs(usage));
        e.programmer = programmer;
        e.restart_base = Some(base);
        if homes < 1.0 {
            return heaters_error("equipment for no home");
        }
        if heats == heats_nothing(&e) {
            return heaters_error("a group has heaters of its own, or the heaters 0 if a generation heats its rooms");
        }
        if !makes_water && !warms_no_water(&e) {
            return heaters_error("a group whose hot water comes from a generation has 0 litres in its own equipment, and an electric heater without a tank");
        }
        if homes > 1.0 && e.ground.as_ref().is_some_and(|g| g.floor.is_some()) {
            return Err("CEP-COOLED-FLOOR: a floor that the ground cools, for more than one home".into());
        }
        cold = cools.as_ref().map(|c| c.1);
        e.cooling = cools.map(|c| c.0);
        if e.cooling.as_ref().is_some_and(|c| c.reversible) && !matches!(e.systems[0].source, HeatSource::Pump(_)) {
            return heaters_error("a machine that heats and cools is the heat pump of the group");
        }
        own = Some((homes, e));
    }
    let pipes = if heats || warm_air || warm_machine { None } else { Some(network(r)?) };
    let taps = if makes_water {
        None
    } else {
        let [litres, theta, inside, outside, b] = r.list()?;
        if litres < 0.0 || inside < 0.0 || outside < 0.0 {
            return Err("building: hot water below 0".into());
        }
        Some((litres, TapLosses::of(theta, inside, outside, b).plugs(plugs(usage))))
    };
    let fans = ventilators(r, usage, area)?;
    let aired = if usage > 2 { airing(&r.many(10_000, |r| r.list())?)? } else { [0.0; 2] };
    let mut clock = CoolingClock::None;
    let cooled = r.index(6)?;
    if cooled > 0 {
        if cold.is_some() {
            return heaters_error("a group is cooled by a machine of its own and by something else");
        }
        cold = Some(emitter(r)?);
        clock = [CoolingClock::FixedHours, CoolingClock::FixedHoursIndoor, CoolingClock::None][r.index(2)?];
    }
    let circuit = |r: &mut Reader| {
        let coil = r.index(2)?;
        let pipes = cooling_pipes(r)?;
        Ok::<_, String>((pipes, (coil > 0).then(|| Coil { theta: pipes.coldest() + pipes.rise / 2.0, modulated: coil == 2, direct: false })))
    };
    let mut cold_links = Vec::new();
    if let Some(emitter) = cold.filter(|_| cooled > 4) {
        cold_links = r.many(1000, |r| {
            let [rooms, asked] = r.list()?;
            if !(rooms > 0.0 && asked >= rooms) {
                return heaters_error("a part of the cooling of a group is above 0, and the cold for it is not below that part");
            }
            let (pipes, coil) = circuit(r)?;
            Ok(ColdLink { part: ColdPart { rooms, cold: asked / emitter.asked, coil }, pipes })
        })?;
    }
    let cold_pipes = if matches!(cooled, 3 | 5) { Some(circuit(r)?) } else { None };
    Ok(Behind { by_beside: cooled == 4, coolers: Vec::new(), cold_pipes, cold_links, by_need: None, links, warms: 1.0, asked, heat, cold, programmer, base, by_unit: [warm_air, matches!(cooled, 1 | 6)], by_machine: [warm_machine, cooled == 2], clock, own, pipes, taps, fans, local: Vec::new(), aired })
}

/// A tank with the exchanger of its first heater. `heating_water`: another exchanger beside it makes the hot water.
fn tank_and_exchanger(r: &mut Reader, heating_water: bool) -> R<(Tank, Exchanger)> {
    let tank = tank_with(r, heating_water)?;
    let x = Exchanger { zone: r.index(4)?, height: r.num()?, ua: Some(r.num()?) };
    tank.holds(&x)?;
    Ok((tank, x))
}

/// Modules in the homes with their pipes, item 3 of a generation.
fn modules(r: &mut Reader) -> R<Modules> {
    let inside = r.flag()?;
    let [b_modules, number, departure, a, b, c] = r.list()?;
    let keeps = r.flag()?;
    let [small, leaves, thick, conducts, u, metres, r_shell, drawing, waiting] = r.list()?;
    let pump = [Pump::None, Pump::ConstantSpeed, Pump::ConstantPressure, Pump::ReducedPressure][r.index(3)?];
    let [pump_power, q_resid, q_nom, l_in, u_in, l_out, u_out, b_pipes, s_in, su_in, s_out, su_out] = r.list()?;
    if number.fract() != 0.0 || !(conducts > 0.0) || [thick, u, metres, l_in, u_in, l_out, u_out, s_in, su_in, s_out, su_out].iter().any(|x| !(*x >= 0.0)) {
        return heaters_error("modules for hot water: a whole number of them, insulation with a conductivity above 0, and lengths and losses from 0");
    }
    let m = Modules {
        number,
        outside: (!inside).then_some(b_modules),
        departure,
        exchanger: [a, b, c],
        keeps_warm: keeps.then_some([small, leaves]),
        // 0.3 m² of exchanger (Eqs. 2853 to 2856, p. 1535).
        h_exchanger: 0.3 / (0.13 + thick / conducts),
        h_pipes: u * metres,
        r_shell,
        electronics: [drawing, waiting],
        q_resid,
        q_nom,
        pump,
        pump_power,
        pipes: MainPipes { main: [l_in * u_in, l_out * u_out], branches: [s_in * su_in, s_out * su_out], b: b_pipes },
    };
    m.check()?;
    Ok(m)
}

/// `piped`, `tapped`: whether each group has heating pipes, and hot water pipes, that wait for a generation. `heated`, `watered`: whether it has one.
pub(crate) fn generation(r: &mut Reader, piped: &[bool], tapped: &[bool], heated: &mut [bool], watered: &mut [bool], units: &mut [UnitHeat], on: &mut Vec<(usize, usize)>) -> R<Generation> {
    let place = place(r)?;
    let not_below = |l: &[f64]| if l.iter().all(|x| *x >= 0.0) { Ok(()) } else { Err("building: a length, a loss or a power of shared pipes is below 0".to_string()) };
    let rooms = r.index(2)?;
    let mut buffer = if rooms == 2 { Some(Buffer::read(r, None)?) } else { None };
    let heat = if rooms > 0 {
        let mut pipes = |r: &mut Reader| {
            let groups = some_members(r, piped.len(), heated)?;
            if groups.iter().any(|k| !piped[*k]) {
                return heaters_error("a generation heats a group that has heaters of its own");
            }
            let [inside, u_inside, outside, u_outside, b] = r.list()?;
            not_below(&[inside, u_inside, outside, u_outside])?;
            Ok(SharedPipes { groups, inside, u_inside, outside, u_outside, b })
        };
        let pumped = |r: &mut Reader, pipes: SharedPipes, kind: usize| {
            let pump = [Pump::None, Pump::ConstantSpeed, Pump::ConstantPressure, Pump::ReducedPressure][kind];
            let pump_power = r.num()?;
            not_below(&[pump_power])?;
            Ok::<_, String>(SharedNet { pipes, pump, pump_power })
        };
        let first = pipes(r)?;
        let mut more = Vec::new();
        let mut kind = r.index(4)?;
        if kind == 4 {
            more = r.many(1000, |r| {
                let p = pipes(r)?;
                if p.groups.is_empty() {
                    return heaters_error("a network of pipes without groups");
                }
                let kind = r.index(3)?;
                pumped(r, p, kind)
            })?;
            kind = r.index(3)?;
        }
        let mut nets = vec![pumped(r, first, kind)?];
        nets.append(&mut more);
        let (always_connected, follows, constant) = (r.flag()?, r.flag()?, r.num()?);
        let coils = r.many(1000, |r| UnitPipes::read(r, units)).map_err(|e| format!("CEP-COIL: {e}"))?;
        if nets[0].pipes.groups.is_empty() && (coils.is_empty() || nets.len() > 1) {
            return heaters_error("a generation heats no rooms");
        }
        Some(SharedHeat { coils, nets, always_connected, constant: (!follows).then_some(constant) })
    } else {
        None
    };
    // What the first heater stands on, by its hot water and by itself. 0 is outdoor air.
    let (mut water_from, mut first_from) = (0, None);
    let (mut tanks, mut machines_for_a_tank) = (1.0, 1.0);
    let mut plate = None;
    let water = if r.flag()? {
        let mut groups_of = |r: &mut Reader| {
            let list = members(r, tapped.len(), watered)?;
            if list.iter().any(|k| !tapped[*k]) { heaters_error("a generation makes the hot water of a group that has its own") } else { Ok(list) }
        };
        let pipes = |r: &mut Reader, groups: Vec<usize>, kind: usize| {
            if kind == 4 {
                let modules = Some(Box::new(modules(r)?));
                return Ok(Loop { modules, groups, kind: LoopKind::None, u: 0.0, inside: 0.0, outside: 0.0, b: 1.0, pump: 0.0, stops: false, own_heater: false });
            }
            let [u, inside, outside, b, pump] = r.list()?;
            not_below(&[u, inside, outside, pump])?;
            Ok::<_, String>(Loop { modules: None, groups, kind: [LoopKind::None, LoopKind::Loop, LoopKind::Traced][kind], u, inside, outside, b, pump, stops: r.flag()?, own_heater: r.flag()? })
        };
        let first = groups_of(r)?;
        let mut more = Vec::new();
        let mut kind = r.index(4)?;
        if kind == 3 {
            let one_of = |r: &mut Reader| r.index(4).and_then(|k| if k == 3 { heaters_error("the networks for hot water beside each other are one list") } else { Ok(k) });
            more = r.many(1000, |r| {
                let groups = groups_of(r)?;
                let kind = one_of(r)?;
                pipes(r, groups, kind)
            })?;
            kind = one_of(r)?;
        }
        let mut loops = vec![pipes(r, first, kind)?];
        loops.append(&mut more);
        let mut by = r.index(10)?;
        if by == 10 {
            let [kw, flow] = r.list()?;
            let (several, follows) = (r.flag()?, r.flag()?);
            let [least, pump] = r.list()?;
            plate = Some(Plate::new(kw, flow, several, follows.then_some(least), pump, r.flag()?, r.num()?)?);
            by = r.index(9)?;
        }
        if by == 8 {
            tanks = r.index(100_000)? as f64;
            by = r.index(7)?;
        } else if by == 9 {
            let [machines, warmed] = [r.index(100_000)?, r.index(100_000)?];
            by = r.index(6)?;
            if machines == 0 || warmed == 0 || by != 2 && by != 6 {
                return heaters_error("the number of equal machines and that of their tanks are 1 or more, for a heat pump that heats rooms and warms tanks");
            }
            machines_for_a_tank = machines as f64 / warmed as f64;
        }
        let heating_water = plate.is_some();
        let by = match by {
            0 => WaterBy::Element(tank_with(r, heating_water)?, r.num()?),
            1 => {
                let (tank, x) = tank_and_exchanger(r, heating_water)?;
                WaterBy::FirstBoiler(tank, x, 0.0)
            }
            2 => {
                let (tank, x) = tank_and_exchanger(r, heating_water)?;
                WaterBy::FirstPump(tank, x, table(r, Machine::HotWater)?, limits(r, false)?)
            }
            3 => {
                let (tank, x) = tank_and_exchanger(r, heating_water)?;
                WaterBy::OwnPump(tank, x, pump_use(r, Machine::HotWater)?, None)
            }
            4 => WaterBy::Direct(r.num()?),
            5 => {
                let watts = r.num()?;
                if watts < 0.0 {
                    return heaters_error("the power of an electric heater for the hot water is below 0");
                }
                WaterBy::Instant(watts)
            }
            6 => {
                water_from = r.index(7)?;
                let m = *HOT_WATER_FROM.get(water_from.wrapping_sub(1)).ok_or("CEP-HEATER: hot water from a source needs a number from 1 to 7")?;
                let (tank, x) = tank_and_exchanger(r, heating_water)?;
                WaterBy::FirstPump(tank, x, table(r, m)?, limits(r, false)?)
            }
            _ => {
                let (source, family) = on_a_source(r, on)?;
                let nominal = r.num()?;
                let (tank, x) = tank_and_exchanger(r, heating_water)?;
                WaterBy::OwnPump(tank, x, pump_use(r, HOT_WATER_FROM[family - 1])?, Some((source, nominal)))
            }
        };
        let behind_modules = loops.iter().any(|l: &Loop| l.modules.is_some());
        if plate.is_some() && (behind_modules || by.tank().is_none()) {
            return heaters_error("an exchanger for hot water stands beside a tank, or in the homes behind pipes with heating water, and not both");
        }
        if let Some(m) = loops.iter().filter_map(|l| l.modules.as_ref()).find(|m| by.tank().is_some_and(|t| m.departure > t.last().data.setpoint)) {
            return heaters_error(&format!("modules in the homes get water of {} °C from a tank that is kept cooler", m.departure));
        }
        Some((loops, by))
    } else {
        None
    };
    let in_turn = r.flag()?;
    let mut first_power = 0.0;
    let heaters = r.many(100, |r| {
        let nominal = r.num()?;
        let mut from = 0;
        let mut kind = r.index(6)?;
        let mut count = 1.0;
        if kind == 6 {
            count = r.index(100_000)? as f64;
            kind = r.index(5)?;
            if count < 1.0 || kind != 1 && kind != 5 {
                return heaters_error("equal boilers are 1 or more, for gas or for wood");
            }
        }
        let h = match kind {
            0 => Heater::Joule(r.num()?),
            1 => {
                let b = gas_boiler(r)?.times(count);
                if first_power == 0.0 {
                    first_power = b.power();
                }
                Heater::Boiler(b)
            }
            5 => {
                let b = wood_boiler(r)?.times(count);
                if first_power == 0.0 {
                    first_power = b.power();
                }
                Heater::Boiler(b)
            }
            2 => Heater::Pump(pump_use(r, Machine::HeatingWater)?, None),
            4 => {
                let (source, family) = on_a_source(r, on)?;
                from = family;
                if family == 5 {
                    return heaters_error("no table from stale air to the water of the heating but that of sheet 16.6 (6). Any other machine has the one for outdoor air (4)");
                }
                Heater::Pump(pump_use(r, HEATING_FROM[family - 1])?, Some(source))
            }
            _ => {
                let n = Substation::new(r.index(3)?, r.index(4)?, r.num()?, r.index(1000)?, r.num()?)?;
                if first_power == 0.0 {
                    first_power = n.power();
                }
                Heater::Network(n)
            }
        };
        first_from.get_or_insert(from);
        Ok((h, nominal))
    })?;
    let mut g = Generation { place, heat, water, tanks, machines_for_a_tank, warms: 1.0, plate, buffer: None, in_turn, heaters };
    if let Some(b) = &mut buffer {
        if !(g.in_turn && matches!(g.heaters.first(), Some((Heater::Pump(..), _)))) {
            return Err("BUFFER: the first heater of a generation with a buffer tank is a heat pump on water, and its heaters take turns".into());
        }
        b.heater_behind = g.heaters.len() > 1;
    }
    g.buffer = buffer;
    if tanks != 1.0 && !(tanks > 1.0 && matches!(&g.water, Some((_, WaterBy::Element(..) | WaterBy::OwnPump(..)))) && g.heaters.is_empty() && g.heat.is_none()) {
        return heaters_error("equal tanks are 1 or more, each with an element or a heat pump of its own. The text does not say how they share a heater of the generation");
    }
    let first = g.heaters.first().map(|h| &h.0);
    let fits = match g.water.as_ref().map(|w| &w.1) {
        None => g.heat.is_some(),
        // A heat pump in front of it only warms the rooms, as in a hybrid (kinds 1 and 2, p. 1431).
        Some(WaterBy::FirstBoiler(..) | WaterBy::Direct(_)) if matches!(first, Some(Heater::Pump(..))) => g.in_turn && g.heat.is_some() && matches!(g.heaters.get(1), Some((Heater::Boiler(_) | Heater::Network(_), _))),
        Some(WaterBy::FirstBoiler(..)) => g.in_turn && matches!(first, Some(Heater::Boiler(_) | Heater::Network(_))),
        Some(WaterBy::FirstPump(..)) => g.in_turn && g.heat.is_some() && matches!(first, Some(Heater::Pump(..))) && first_from.map(stands_on) == Some(stands_on(water_from)),
        Some(WaterBy::Direct(_)) => g.heaters.len() == 1 && matches!(first, Some(Heater::Boiler(_) | Heater::Network(_))),
        // Its tank may have a boiler as the second heater, alone or as one of those of the rooms, or a heat network alone.
        Some(WaterBy::OwnPump(tank, ..)) if tank.backup_asks().is_some() => g.in_turn && match g.heaters.get(g.helps_the_tank()) {
            Some((Heater::Boiler(_), _)) => true,
            // A heat network for the tank alone.
            Some((Heater::Network(_), _)) => g.heat.is_none(),
            _ => false,
        },
        Some(_) => g.heat.is_none() && g.heaters.is_empty(),
    };
    if !fits {
        return heaters_error("the hot water and the heaters of a generation do not go together, or it serves nobody");
    }
    if g.heat.is_some() == g.heaters.is_empty() && !matches!(g.water, Some((_, WaterBy::FirstBoiler(..) | WaterBy::Direct(_) | WaterBy::OwnPump(..)))) {
        return heaters_error("a generation that heats rooms needs heaters, and only that one");
    }
    if g.water.as_ref().and_then(|w| w.1.tank()).is_some_and(|t| t.backup_asks().is_some()) && !matches!(g.water, Some((_, WaterBy::OwnPump(..)))) && !(g.in_turn && g.heat.is_some() && matches!(g.heaters.get(1), Some((Heater::Boiler(_), _)))) {
        return heaters_error("a tank whose second heater is a boiler needs that boiler as the second heater of the generation, after the one that warms the tank, and rooms that they heat");
    }
    if g.heat.is_none() && g.heaters.len() > 1 {
        return heaters_error("more than one heater for hot water alone");
    }
    let alone = g.heaters.len() == 1 && g.buffer.is_none() && !g.water.as_ref().is_some_and(|w| w.1.tank().is_some());
    if g.in_turn && alone || !g.in_turn && g.heaters.len() > 1 && g.heaters.iter().any(|h| !(h.1 > 0.0)) || g.heaters.iter().any(|h| matches!(h.0, Heater::Joule(w) if !(w > 0.0))) {
        return heaters_error("one heater alone without a tank does not take turns, and heaters that start together need their nominal power");
    }
    if let Some((_, WaterBy::FirstBoiler(_, _, power))) = &mut g.water {
        *power = first_power;
    }
    Ok(g)
}

/// The pipes with cold water to one coil or in one group.
fn cooling_pipes(r: &mut Reader) -> R<CoolingPipes> {
    let flow = [FlowMode::Continuous, FlowMode::Intermittent, FlowMode::Variable][r.index(2)?];
    let by_return = r.flag()?;
    let pump = [Pump::None, Pump::ConstantSpeed, Pump::ConstantPressure, Pump::ReducedPressure][r.index(3)?];
    let [departure, ret, rise, q_nom, q_resid, pump_power, inside, u_inside, outside, u_outside, b] = r.list()?;
    let pipes = CoolingPipes { departure, ret, rise, flow, by_return, pump, pump_power, q_nom, q_resid, inside, u_inside, outside, u_outside, b };
    pipes.check()?;
    Ok(pipes)
}

/// The cold coils of a cooler of a group follow the need, and these are the fans of the group that blow through them.
fn coils_by_need(b: &mut Behind, cooler: usize, fans: &[usize]) -> R<()> {
    let water = if cooler == 0 { b.cold_pipes.and_then(|p| p.1) } else { b.cold_links.get(cooler - 1).and_then(|l| l.part.coil) }.filter(|c| c.modulated);
    let by_air = match cooler {
        0 => b.by_machine[1] || b.own.as_ref().is_some_and(|o| o.1.cooling.is_some()),
        k => k > b.cold_links.len() && k < b.coolers.len(),
    };
    if water.is_none() && !by_air || b.local.iter().any(|f| f.coil_of == Some(cooler)) {
        return heaters_error("a coil that follows the need belongs to a machine for the air of the group or to pipes with such a coil, each once");
    }
    let rooms = b.coolers.get(cooler).map_or(1.0, |c| c.rooms);
    let mut by_fans = 0.0;
    for f in fans {
        let Some(fan) = b.local.get_mut(*f).filter(|f| f.shares[1] > 0.0 && f.coil_of.is_none()) else {
            return heaters_error("a coil that follows the need has a fan that does not cool, that is not there, or that another coil has");
        };
        fan.coil_of = Some(cooler);
        by_fans += fan.shares[1];
    }
    if !(by_fans > 0.0 && by_fans <= rooms + 1e-9) {
        return heaters_error("coils that follow the need stand in emitters with fans, which have no more of the cooling together than what cools them. If others of the group have fans too, 17 of the building says which are whose");
    }
    let coil = water.unwrap_or(Coil::REFRIGERANT_BY_NEED);
    if let Some(c) = b.coolers.get_mut(cooler) {
        c.coil = Some(coil);
    }
    if cooler == 0 {
        b.by_need = Some(coil);
    }
    Ok(())
}

/// What cools rooms through pipes, and the pipes between its groups. `piped`: the pipes with cold water in each group, and then in each other part of one.
fn cools_rooms(rules: &Rules, r: &mut Reader, piped: &[Option<CoolingPipes>], cooled: &mut [bool], coolers: &mut [Cooler], generations: &[Generation]) -> R<()> {
    let k = r.index(coolers.len().max(1) - 1)?;
    let list = some_members(r, piped.len(), cooled)?;
    let [inside, u_inside, outside, u_outside, b] = r.list()?;
    let pump = [Pump::None, Pump::ConstantSpeed, Pump::ConstantPressure, Pump::ReducedPressure][r.index(3)?];
    let pump_power = r.num()?;
    if [inside, u_inside, outside, u_outside, pump_power].iter().any(|x| !(*x >= 0.0)) {
        return Err("building: a length, a loss or a power of shared pipes is below 0".into());
    }
    let (always_connected, reversible, with) = (r.flag()?, r.flag()?, r.index(generations.len().max(1) - 1)?);
    let taken = coolers.iter().any(|c| c.with == Some(with));
    let Some(c) = coolers.get_mut(k) else {
        return heaters_error("no such generation cools rooms");
    };
    if list.is_empty() {
        // One machine whose cold goes only to ventilation units.
        if c.coils.is_empty() || !(reversible || always_connected) || !c.rooms.is_empty() || c.with.is_some() || c.always_connected || inside + outside + pump_power > 0.0 || pump != Pump::None {
            return heaters_error("a place without groups among the generations that cool rooms is for one that only cools ventilation units, with the machine of a generation that heats or with groups that cannot be shut off, without shared pipes and given once");
        }
    } else if c.rooms.is_empty() && (c.with.is_some() || c.always_connected) {
        return heaters_error("a generation that cools rooms and ventilation units stands once without groups and once with them");
    }
    let another = match c.rooms.first() {
        Some(_) if c.always_connected != always_connected || c.with != reversible.then_some(with) => return heaters_error("the networks of a generation that cools do not say the same of it"),
        first => first.is_some(),
    };
    if list.iter().any(|k| piped[*k].is_none()) {
        return heaters_error("a generation cools a group through pipes that it does not have");
    }
    if !list.is_empty() {
        c.rooms.push(SharedCold { pipes: SharedPipes { groups: list, inside, u_inside, outside, u_outside, b }, pump, pump_power });
    }
    c.always_connected = always_connected;
    if reversible && !another {
        let first = generations.get(with).and_then(|g| g.heaters.first());
        let same = matches!((&c.by, first), (ColdBy::Machine(m, a, _), Some((Heater::Pump(p, b), _))) if a == b && (m.part.w_aux == p.part.w_aux || rules.rest_while_cooling == RestWhileCooling::Closest));
        if taken || !same || generations[with].heat.is_none() {
            return heaters_error("a machine that heats and cools is the first heater of one generation that heats rooms, on the same source and with the same power at rest");
        }
        c.with = Some(with);
    }
    Ok(())
}

/// The number of a source and what the machine on it stands on, for `on`.
fn on_a_source(r: &mut Reader, on: &mut Vec<(usize, usize)>) -> R<(usize, usize)> {
    let at = (r.index(1000)?, r.index(7)?);
    if at.1 == 0 {
        return heaters_error("a heat pump on a source stands on 1 water in probes, 2 ground water, 3 refrigerant in the soil, 4 to 6 stale air, or 7 stale air mixed with outdoor air");
    }
    on.push(at);
    Ok(at)
}
/// The list of sources, which may be left out. `on`: what stands on each. `systems`: the ventilation of the building.
pub(crate) fn sources(r: &mut Reader, on: &[(usize, usize)], systems: &[&AirSystem]) -> R<Vec<Source>> {
    let sources = if r.at < r.v.len() { r.many(1000, Source::read)? } else { Vec::new() };
    if on.iter().any(|(s, family)| !sources.get(*s).is_some_and(|s| s.fits(*family))) {
        return heaters_error("a heat pump stands on a source that is not in the list, or that is of another kind");
    }
    for d in sources.iter().flat_map(|s| &s.air).flat_map(|a| &a.of) {
        if !systems.get(d.system).is_some_and(|s| s.unit.is_none() && s.handler.is_none()) {
            return heaters_error("stale air under a heat pump comes from a ventilation system that only draws air out");
        }
    }
    Ok(sources)
}
/// From stale air (4 and 5) the general sheet has no table for the water of the heating, so the one for outdoor air stands there. 6 is sheet 16.6.
const HEATING_FROM: [Machine; 7] = [Machine::HeatingFromProbes, Machine::HeatingFromGroundWater, Machine::HeatingFromSoil, Machine::HeatingWater, Machine::HeatingWater, Machine::HeatingFromExtractedAir, Machine::HeatingFromMixedAir];
const HOT_WATER_FROM: [Machine; 7] = [Machine::HotWaterFromProbes, Machine::HotWaterFromGroundWater, Machine::HotWaterFromSoil, Machine::HotWater, Machine::HotWaterFromStaleAir, Machine::HotWaterFromExtractedAir, Machine::HotWaterFromMixedAir];
/// What a machine with the tables of a family stands on. For stale air alone they may differ between its two uses.
fn stands_on(family: usize) -> usize {
    if family == 7 { 7 } else { family.min(4) }
}

/// `units`: whether each system has a cold coil, and whether it has pipes already.
fn cooler(r: &mut Reader, units: &mut [(bool, bool)], on: &mut Vec<(usize, usize)>) -> R<Cooler> {
    let coils = r.many(1000, |r| {
        let system = r.index(units.len().max(1) - 1)?;
        if !units.get(system).is_some_and(|s| s.0) || std::mem::replace(&mut units[system].1, true) {
            return Err("CEP-COIL: cold pipes to a ventilation unit without a cold coil, or that has them already".into());
        }
        Ok(ColdCoil { system, pipes: cooling_pipes(r)? })
    })?;
    let (follows, constant) = (r.flag()?, r.num()?);
    let kind = r.index(2)?;
    let by = if kind == 1 {
        let [kw, renewable] = r.list()?;
        if !(kw > 0.0 && (0.0..=1.0).contains(&renewable)) {
            return heaters_error("a cold network without power, or with a renewable share that is not from 0 to 1");
        }
        ColdBy::Network { power: 1000.0 * kw, renewable }
    } else {
        let (source, machine, nominal) = if kind == 2 {
            let (source, family) = on_a_source(r, on)?;
            if family > 2 {
                return heaters_error("no table for a machine that cools water has refrigerant in the soil or stale air");
            }
            (Some(source), [Machine::CoolingToProbes, Machine::CoolingToGroundWater][family - 1], r.num()?)
        } else {
            (None, Machine::CoolingWater, 0.0)
        };
        ColdBy::Machine(pump_use(r, machine)?, source, nominal)
    };
    Ok(Cooler { coils, rooms: Vec::new(), with: None, always_connected: false, constant: (!follows).then_some(constant), by })
}

/// `taken`: whether a machine heats and cools each group already.
fn air_machine(r: &mut Reader, groups: &[&Behind], taken: &mut [Vec<bool>; 2]) -> R<AirMachine> {
    let [heated, cooled] = taken;
    let lists = [some_members(r, groups.len(), heated)?, some_members(r, groups.len(), cooled)?];
    let (always_connected, at_once) = (r.flag()?, r.flag()?);
    let heating = if r.flag()? { Some(pump_use(r, Machine::HeatingAir)?) } else { None };
    let cooling = if r.flag()? { Some(pump_use(r, Machine::CoolingAir)?) } else { None };
    if [&heating, &cooling].iter().zip(&lists).any(|(m, l)| m.is_none() != l.is_empty()) || heating.is_none() && cooling.is_none() {
        return heaters_error("a machine for the air of several groups needs its values for what it does, and groups for it");
    }
    if at_once && (heating.is_none() || cooling.is_none()) {
        return heaters_error("a machine that only heats or only cools cannot do both at once");
    }
    Ok(AirMachine { groups: lists, always_connected, at_once, heating, cooling })
}

fn lift(r: &mut Reader, zones: usize) -> R<(Lift, Vec<ServedByLift>)> {
    let drive = [Drive::Geared, Drive::Gearless, Drive::Hydraulic, Drive::Other][r.index(3)?];
    let [load, speed, height, floors] = r.list()?;
    let known = r.flag()?;
    let balance = r.num()?;
    let standby = if r.flag()? { Some(r.list()?) } else { None };
    let served = r.many(zones, |r| Ok(ServedByLift { zone: r.index(zones - 1)?, people: r.num()?, load_of_all: r.num()? }))?;
    Ok((Lift { drive, load, speed, height, floors, balance: known.then_some(balance), standby }, served))
}

fn car_park(r: &mut Reader) -> R<CarPark> {
    let (kind, inside) = (r.index(2)?, r.flag()?);
    let [spaces, levels, light] = r.list()?;
    let always_lit = r.flag()?;
    let mut ranges = || r.many(3, |r| r.list());
    let detection = [ranges()?, ranges()?];
    let fans = match r.index(3)? {
        0 => ParkFans::None,
        1 => CarPark::usual_fans(kind, spaces, r.flag()?),
        2 => ParkFans::Homes { power: r.num()?, control: r.flag()? },
        _ => ParkFans::Speeds { flows: r.list()?, powers: r.list()? },
    };
    let p = CarPark { kind, inside, spaces, levels, light: if light == 0.0 { CarPark::usual_light(inside, spaces) } else { light }, always_lit, detection, fans };
    p.check()?;
    Ok(p)
}

/// `sets`: those that a zone can name with its use.
pub fn read(rules: &Rules, sets: &[&Rules], v: &[f64]) -> R<CepBuilding> {
    let r = &mut Reader { v, at: 0 };
    if r.num()? != VERSION {
        return Err(format!("building: this program reads layout {VERSION} for the use of energy"));
    }
    let mut zones = r.many(1000, |r| {
        let mut all = Vec::new();
        let of_it = use_of_a_zone(rules, sets, r)?;
        let rules = of_it.2;
        let zone = zone(of_it, r, true, &mut |r, usage, g| {
            all.push(behind(rules, r, usage, g.flat.area)?);
            Ok(())
        })?;
        let mut served = vec![(0, false); zone.groups.len()];
        let by_unit: Vec<[bool; 2]> = all.iter().map(|b: &Behind| b.by_unit).collect();
        let systems = r.many(1000, |r| system(rules, r, &zone, &mut served, &by_unit, true))?;
        served_by_units(systems.iter().map(|s| &s.0), &by_unit)?;
        if systems.iter().any(|(s, _)| s.treatment().cold.is_some() && s.groups.iter().all(|g| all[g.group].cold.is_none())) {
            return Err("CEP-COLD-COIL: a ventilation unit with a coil that cools the fresh air, and no other cooling in its rooms (Eq. 389)".into());
        }
        if zone.usage == 1 && served.iter().any(|(n, default)| *n > 1 && *default) {
            return Err("building: a group of a house with several ventilation systems needs the area of the ducts of each".into());
        }
        Ok(CepZone { zone, behind: all, systems })
    })?;
    if zones.is_empty() {
        return Err("building: there is no zone".into());
    }
    let groups: Vec<&Behind> = zones.iter().flat_map(|z| &z.behind).collect();
    let links = groups.iter().flat_map(|g| &g.links).map(|l| (l.net.is_some(), l.taps.is_some()));
    let (piped, tapped): (Vec<bool>, Vec<bool>) = groups.iter().map(|g| (g.pipes.is_some(), g.taps.is_some())).chain(links).unzip();
    let (mut heated, mut watered) = (vec![false; piped.len()], vec![false; piped.len()]);
    let systems = || zones.iter().flat_map(|z| &z.systems).map(|s| &s.0);
    let mut units = vec![UnitHeat::default(); systems().count()];
    let mut on = Vec::new();
    let mut generations = r.many(1000, |r| generation(r, &piped, &tapped, &mut heated, &mut watered, &mut units, &mut on))?;
    let mut cold_units: Vec<(bool, bool)> = systems().map(|s| (s.handler.as_ref().is_some_and(|h| h.cold.is_some()) || s.treatment().cold.is_some(), false)).collect();
    let mut coolers = r.many(1000, |r| cooler(r, &mut cold_units, &mut on))?;
    if piped != heated || tapped != watered {
        return heaters_error("no generation heats a group that has only pipes, or makes its hot water");
    }
    let lifts = r.many(1000, |r| lift(r, zones.len()))?;
    let parks = r.many(100, car_park)?;
    let panels = if r.flag()? { (0..HOURS).map(|_| r.num()).collect::<R<Vec<_>>>()? } else { Vec::new() };
    let climate_zone = ["H1a", "H1b", "H1c", "H2a", "H2b", "H2c", "H2d", "H3"][r.index(7)?];
    let summer = groups.iter().map(|_| r.list()).collect::<R<Vec<_>>>()?;
    // Lists that came later may be left out.
    let mut taken = [vec![false; groups.len()], vec![false; groups.len()]];
    let machines = if r.at < r.v.len() { r.many(1000, |r| air_machine(r, &groups, &mut taken))? } else { Vec::new() };
    if groups.iter().enumerate().any(|(k, g)| g.by_machine != [taken[0][k], taken[1][k]]) {
        return heaters_error("a group and the machines for the air of several groups do not say the same of each other");
    }
    let total = groups.len();
    let local = if r.at < r.v.len() { r.many(total, |r| Ok((r.index(total - 1)?, r.many(100, LocalFan::read)?)))? } else { Vec::new() };
    let chilled: Vec<Option<CoolingPipes>> = groups.iter().map(|g| g.cold_pipes.map(|p| p.0)).chain(groups.iter().flat_map(|g| &g.cold_links).map(|l| Some(l.pipes))).collect();
    let mut cooled = vec![false; chilled.len()];
    if r.at < r.v.len() {
        r.many(coolers.len() + chilled.len(), |r| cools_rooms(rules, r, &chilled, &mut cooled, &mut coolers, &generations))?;
    }
    if chilled.iter().zip(&cooled).any(|(p, c)| p.is_some() != *c) {
        return heaters_error("no generation cools a group that has pipes for it");
    }
    let sources = sources(r, &on, &systems().collect::<Vec<_>>())?;
    if r.at < r.v.len() {
        water_in_units(r, zones.iter_mut().flat_map(|z| &mut z.systems).map(|s| &mut s.0).collect())?;
    }
    let systems = || zones.iter().flat_map(|z| &z.systems).map(|s| &s.0);
    if systems().zip(&units).any(|(s, u)| !u.piped[0] && s.unit.is_some_and(|x| x.exchanger.coil && (x.treatment.warm.is_none() || u.piped[1]))) {
        return Err("CEP-FROST-COIL: a coil against frost in a ventilation unit has no pipes from a generation".into());
    }
    if systems().zip(&units).any(|(s, u)| !u.fits(s) || s.takes_heat().iter().zip(u.piped).any(|(takes, piped)| *takes && !piped)) || cold_units.iter().any(|u| u.0 != u.1) {
        return Err("CEP-COIL: a coil or a humidifier of a ventilation unit has no pipes from a generation, or pipes without a coil".into());
    }
    for c in &coolers {
        let rooms: Vec<CoolingPipes> = c.rooms.iter().flat_map(|s| &s.pipes.groups).filter_map(|k| chilled[*k]).collect();
        if c.coils.is_empty() && rooms.is_empty() {
            return heaters_error("a generation cools nothing");
        }
        if c.constant.is_some_and(|t| t > c.coldest(&rooms)) {
            return heaters_error("a constant temperature for cooling above the coldest that its pipes need");
        }
    }
    // In the year the parts for the heating come first behind the groups.
    let warm_parts = piped.len() - total;
    coolers.iter_mut().flat_map(|c| &mut c.rooms).flat_map(|s| &mut s.pipes.groups).filter(|k| **k >= total).for_each(|k| *k += warm_parts);
    for (k, fans) in local {
        let Some(group) = zones.iter_mut().flat_map(|z| &mut z.behind).nth(k).filter(|g| g.local.is_empty()) else {
            return Err("building: the fans inside the emitters of a group are given twice".into());
        };
        group.local = fans;
    }
    let sunspaces = sunspace::read(r, zones.iter_mut().map(|z| &mut z.zone).collect())?;
    let hosts = zones.iter_mut().flat_map(|z| z.behind.iter_mut().map(|b| (z.zone.usage, z.zone.set.map_or(rules, |k| sets[k]), b)));
    let hosts = hosts.map(|(usage, rules, b)| Host { usage, rules, heat: &b.heat, asked: &mut b.asked, own: b.own.as_mut().map(|o| &mut o.1) });
    let beside = beside::read(r, hosts.collect(), true)?;
    let mut buildings = Buildings::read(r, zones.len(), generations.len(), parks.len())?;
    buildings.read_energy(r)?;
    let mut beside = beside;
    let cooled: Vec<Cooled> = zones.iter().flat_map(|z| &z.behind).map(|b| Cooled {
        cold: b.cold.as_ref(), alone: b.by_beside, clock: b.own.as_ref().and_then(|o| o.1.cooling.as_ref()).map_or(b.clock, |c| c.clock),
        coil: if b.by_unit[1] { None } else { b.cold_pipes.map_or(Some(Coil::REFRIGERANT), |p| p.1) }, links: &b.cold_links,
    }).collect();
    let coolers_of = beside::cooling(r, &mut beside, &cooled)?;
    for (b, l) in zones.iter_mut().flat_map(|z| &mut z.behind).zip(coolers_of) {
        b.coolers = l;
    }
    let mut first = 0;
    for z in &zones {
        let groups = first..first + z.behind.len();
        first = groups.end;
        let cools = z.behind.iter().any(|b| b.cold.is_some());
        if cools && (z.behind.iter().any(|b| b.own.as_ref().is_some_and(|o| o.1.has_computers())) || beside.iter().any(|b| groups.contains(&b.group) && b.equipment.has_computers())) {
            return heaters_error("radiators with computers in a zone with cooling (p. 1663)");
        }
    }
    if r.at < r.v.len() {
        r.many(total * 10, |r| {
            let (k, cooler) = (r.index(total - 1)?, r.index(1000)?);
            let group = zones.iter_mut().flat_map(|z| &mut z.behind).nth(k).ok_or("building: no such group")?;
            let fans = r.many(100, |r| r.index(1000))?;
            coils_by_need(group, cooler, &fans)
        })?;
    }
    let host: Vec<usize> = (0..total).chain(zones.iter().flat_map(|z| &z.behind).enumerate().flat_map(|(k, b)| b.links.iter().map(move |_| k))).chain(zones.iter().flat_map(|z| &z.behind).enumerate().flat_map(|(k, b)| b.cold_links.iter().map(move |_| k))).collect();
    let units = groups_of_units(zones.iter().map(|z| (z.behind.len(), z.systems.iter().map(|s| &s.0).collect())));
    let alone: Vec<Option<usize>> = generations.iter().enumerate().map(|(m, g)| {
        let cools = || coolers.iter().filter(move |c| c.with == Some(m));
        let coils = g.heat.iter().flat_map(|h| &h.coils).map(|c| c.system).chain(cools().flat_map(|c| &c.coils).map(|c| c.system));
        g.only_group(&host, coils.flat_map(|s| units[s].iter().copied()).chain(cools().flat_map(|c| &c.rooms).flat_map(|s| &s.pipes.groups).map(|k| host[*k])))
    }).collect();
    beside::shares_of_losses(r, zones.iter_mut().flat_map(|z| &mut z.behind).map(|b| b.own.is_some().then_some(&mut b.warms)).collect(), &mut beside, &mut generations, &alone)?;
    let by_zone = r.at < r.v.len() && r.flag()?;
    let heats: Vec<&Behind> = zones.iter().flat_map(|z| &z.behind).collect();
    let asked: Vec<f64> = heats.iter().map(|b| b.asked / b.heat.asked).chain(heats.iter().flat_map(|b| b.links.iter().map(|l| l.asked / b.heat.asked))).collect();
    let floors = beside::floors(r, &host[..asked.len()], asked)?;
    for b in zones.iter_mut().flat_map(|z| &mut z.behind) {
        if b.cold_pipes.is_some_and(|p| p.1.is_some_and(|c| c.modulated)) && b.local.iter().all(|f| f.coil_of != Some(0)) {
            // All fans that no other cooler has.
            let fans: Vec<usize> = (0..b.local.len()).filter(|f| b.local[*f].shares[1] > 0.0 && b.local[*f].coil_of.is_none()).collect();
            coils_by_need(b, 0, &fans)?;
        }
        if b.cold_links.iter().enumerate().any(|(k, l)| l.part.coil.is_some_and(|c| c.modulated) && b.local.iter().all(|f| f.coil_of != Some(k + 1))) {
            return heaters_error("a part of the cooling with a coil that follows the need has no fans in 17 of the building");
        }
    }
    r.end()?;
    if lifts.iter().any(|(_, served)| served.iter().any(|z| buildings.of_zone[z.zone] != buildings.of_zone[served[0].zone])) {
        return Err("BUILDINGS: a lift serves zones of several buildings".into());
    }
    Ok(CepBuilding { floors, by_zone, buildings, sunspaces, beside, zones, generations, coolers, machines, sources, lifts, parks, panels, climate_zone, summer })
}

/// What stands behind a group during the year. Its answer in `Given` is for the group alone, without a generation that it shares.
struct GroupPlant<'a> {
    rules: &'a Rules,
    climate: &'a Climate,
    schedule: &'a Schedule,
    own: Option<(HousePlant<'a>, f64)>,
    of: &'a Behind,
    theta_iich_plus: f64,
    theta_iifr_plus: f64,
    again: f64,
    again_fr: f64,
    drawn: f64,
    /// A ventilation unit with coils serves the group, and one that follows the need of the rooms.
    by_handler: [bool; 2],
    /// The water in its heating pipes, and the heat for its hot water with the losses in its pipes, Wh.
    water: Water,
    q_2nd: f64,
    /// The water in its cooling pipes.
    cold_water: Water,
}

/// Component `recovered-losses` (pp. 1338 and 1339): half of it goes to the air of the next hour.
fn recovered(heat: f64) -> Given {
    Given { recup_conv: 0.5 * heat, recup_rad: 0.5 * heat, ..Default::default() }
}

impl GroupPlant<'_> {
    /// Component `restart-of-heating` with the clock of the group.
    fn heats_again(&self, i: usize, aut_ch_eff: bool) -> f64 {
        restart(self.rules, self.of.programmer, &self.schedule.slots, i, aut_ch_eff, self.climate.air[i].t_e, self.of.base, self.theta_iich_plus, self.again)
    }
    fn cools_again(&self, i: usize, aut_fr_eff: bool) -> f64 {
        let clock = self.own.as_ref().and_then(|(p, _)| p.cooling_clock()).or(self.of.shares_its_cooling().then_some(self.of.clock));
        clock.map_or(NO_COOLING_RESTART, |clock| restart_cooling(self.rules, clock, &self.schedule.slots, i, aut_fr_eff, self.theta_iifr_plus, self.again_fr))
    }
    /// `i_relance` of the group, for what it shares.
    fn restarts(&self) -> bool {
        self.again > 0.0 || self.again_fr < NO_COOLING_RESTART
    }
}

impl Plant for GroupPlant<'_> {
    fn air(&mut self, i: usize, theta_i: f64, omega_i: f64, aut_ch: bool) -> Moved {
        if let Some((p, _)) = &mut self.own {
            p.air(i, theta_i, omega_i, aut_ch);
        }
        Moved::default()
    }
    #[inline]
    fn restart(&mut self, i: usize, aut_ch_eff: bool, h: &HourBalance, mq: f64) -> f64 {
        self.again = match &mut self.own {
            Some((p, _)) => p.restart(i, aut_ch_eff, h, mq),
            None => self.heats_again(i, aut_ch_eff),
        };
        self.again
    }
    #[inline]
    fn restart_cooling(&mut self, i: usize, aut_fr_eff: bool) -> f64 {
        self.again_fr = match &mut self.own {
            _ if self.of.shares_its_cooling() => self.cools_again(i, aut_fr_eff),
            Some((p, _)) => p.restart_cooling(i, aut_fr_eff),
            None => NO_COOLING_RESTART,
        };
        self.again_fr
    }
    #[inline]
    fn starts_again(&self, i: usize, aut_ch_eff: bool, aut_fr_eff: bool) -> bool {
        // Whatever unit it is: only one with coils looks at it, and the others have no group that a unit heats or cools.
        self.by_handler[0] && (self.heats_again(i, aut_ch_eff) > 0.0 || self.cools_again(i, aut_fr_eff) < NO_COOLING_RESTART)
    }
    fn cool_the_floor(&mut self, i: usize, season: bool, h: &HourBalance, theta_iifr: f64) -> Result<(f64, f64), String> {
        self.own.as_mut().map_or(Ok((0.0, 0.0)), |(p, _)| p.cool_the_floor(i, season, h, theta_iifr))
    }
    fn dries(&self) -> bool {
        !self.of.coolers.is_empty() || self.of.by_machine[1] || self.of.cold_pipes.is_some_and(|p| p.1.is_some()) || self.own.as_ref().is_some_and(|(p, _)| p.dries())
    }
    fn dries_later(&self) -> bool {
        self.by_handler[1]
    }
    fn has_pipes(&self) -> bool {
        self.of.pipes.is_some() || self.own.as_ref().is_some_and(|(p, _)| p.has_pipes())
    }
    fn tank(&self) -> [f64; 4] {
        self.own.as_ref().map_or([f64::NAN; 4], |(p, _)| p.tank())
    }
    fn before(&mut self) -> Given {
        self.own.as_mut().map_or(Given::default(), |(p, homes)| times(p.before(), *homes))
    }
    fn hour(&mut self, a: &Asked) -> Result<Given, String> {
        let mut out = Given::default();
        if let Some((p, homes)) = &mut self.own {
            let mut one = *a;
            let n = &mut one.need;
            if self.of.shares_its_cooling() {
                (n.q_sys_fr, one.latent) = (0.0, 0.0);
            }
            n.q_sys_fr *= self.of.first_cools()[1];
            let n = &mut one.need;
            if self.of.pipes.is_some() || self.of.by_unit[0] || self.of.by_machine[0] {
                (n.conv, n.rad, n.q_sys_ch) = (0.0, 0.0, 0.0);
            }
            if *homes != 1.0 {
                for x in [&mut n.conv, &mut n.rad, &mut n.q_sys_ch, &mut n.q_sys_fr, &mut one.latent] {
                    *x /= *homes;
                }
            }
            out = times(p.hour(&one)?, *homes);
        }
        let air = &self.climate.air[a.i];
        let theta_i = a.now.i_mean;
        if let Some((pipes, coldest)) = &self.of.pipes {
            // Components temperatures-of-the-heating-pipes and losses-of-the-heating-pipes.
            let need = if a.need.q_sys_ch > 0.0 { self.of.asked * (a.need.conv + a.need.rad) } else { 0.0 };
            self.water = pipes.hour(need, theta_i, air.t_e, *coldest);
            out.extreme |= extreme("the water of the heating", &self.water)?;
            out.used[2] += self.water.w_pump;
            warm_up(&mut out, recovered(self.water.lost_inside + 0.6 * 0.5 * self.water.w_pump));
        }
        if let Some((pipes, _)) = &self.of.cold_pipes {
            // Components temperatures-of-the-cooling-pipes and losses-of-the-cooling-pipes, with the cold that dries the air.
            self.cold_water = pipes.hour(self.of.asks_for_cold(a), theta_i, air.t_e);
            out.extreme |= extreme("the cold water in a group", &self.cold_water)?;
            out.used[2] += self.cold_water.w_pump;
            warm_up(&mut out, recovered(0.6 * 0.5 * self.cold_water.w_pump - self.cold_water.lost_inside));
        }
        if let Some((litres, taps)) = &self.of.taps {
            // Components hot-water-needs and hot-water-pipes-of-a-group.
            let q_w = C_W * (40.0 - air.theta_cw) * litres * self.schedule.slots[a.i].ah;
            let (inside, outside) = taps.hour(self.rules, q_w, self.drawn, theta_i, air.t_e);
            self.drawn = q_w;
            self.q_2nd = q_w + inside + outside;
            warm_up(&mut out, recovered(0.6 * inside));
        }
        Ok(out)
    }
}

/// What the year of a group shows.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct GroupCep {
    /// kWh for each m² of the group.
    pub lump_sum: f64,
    pub hours_of_season: u32,
    pub hours_of_cooling: u32,
    pub hours_heat_missing: u32,
    pub hours_water_missing: u32,
    pub restarts: u32,
    pub cold_tank: bool,
    /// Hours with water in pipes for it that `room::extreme` names.
    pub hours_extreme: u32,
}

/// Wh of the year, if nothing else stands there.
#[derive(Clone, Debug, Default)]
pub struct CepOfBuilding {
    /// kWh/m² of primary energy, and that which is not renewable.
    pub cep: f64,
    pub cep_nr: f64,
    pub reference: f64,
    pub used: [f64; 8],
    pub bought: [f64; 8],
    /// Gas for heating and for hot water, wood for heating, energy of a network for heating, hot water and cooling, and wood for hot water.
    pub fuels: [f64; 7],
    /// That of the networks which is not renewable.
    pub network_nr: f64,
    /// kWh/m².
    pub lump_sum: f64,
    pub panels: [f64; 2],
    pub groups: Vec<GroupCep>,
    pub generations: Vec<GenerationYear>,
    pub coolers: Vec<CoolerYear>,
    pub machines: Vec<AirMachineYear>,
    pub systems: Vec<[u32; 3]>,
    pub halls: Vec<f64>,
    pub lifts: Vec<f64>,
    pub parks: Vec<[f64; 2]>,
    pub buildings: Vec<OneBuilding>,
    /// Each zone, if that was asked.
    pub zones: Vec<OneBuilding>,
}

/// One of several buildings, or a zone: the same as of all together.
#[derive(Clone, Debug, Default)]
pub struct OneBuilding {
    pub cep: f64,
    pub cep_nr: f64,
    pub reference: f64,
    pub lump_sum: f64,
    pub used: [f64; 8],
    pub bought: [f64; 8],
    pub fuels: [f64; 7],
    pub network_nr: f64,
    pub panels: [f64; 2],
}

impl OneBuilding {
    /// An hour. `own`: the part of its electricity that the building makes itself.
    fn add(&mut self, used: &[f64; 8], fuels: &[f64; 7], network_nr: f64, own: f64) {
        for (k, wh) in used.iter().enumerate() {
            self.used[k] += wh;
            self.bought[k] += wh * (1.0 - own);
        }
        self.fuels.iter_mut().zip(fuels).for_each(|(sum, wh)| *sum += wh);
        self.network_nr += network_nr;
    }
}

impl CepBuilding {
    fn has_a_wood_boiler(&self) -> bool {
        let of = |e: &Equipment| e.boiler.as_ref().is_some_and(Boiler::burns_wood);
        self.generations.iter().flat_map(|g| &g.heaters).any(|h| matches!(&h.0, Heater::Boiler(b) if b.burns_wood())) || self.beside.iter().any(|o| of(&o.equipment)) || self.zones.iter().flat_map(|z| &z.behind).any(|b| b.own.as_ref().is_some_and(|o| of(&o.1)))
    }
}

/// One zone during the year, beside its rooms.
struct ZoneYear<'a> {
    rules: &'a Rules,
    schedule: &'a Schedule,
    usage: u8,
    reference: f64,
    /// W of the appliances by the hour.
    appliances: Vec<f64>,
}

/// What equipment of a group used in an hour, as `Given` has it, by use and by fuel.
fn add_up(of: &[f64; 6], wood: [bool; 2], book: &mut Book, building: usize) {
    let (used, fuels) = (&mut book.used[building], &mut book.fuels[building]);
    for (place, wh) in [(HEATING, 0), (WATER, 1), (DISTRIBUTION, 2), (COOLING, 5)] {
        used[place] += of[wh];
    }
    fuels[if wood[0] { 2 } else { 0 }] += of[3];
    fuels[if wood[1] { 6 } else { 1 }] += of[4];
}

/// The year of all zones side by side. `zones.rs` has their rooms.
fn year<'a>(x: &Ground<'a>, b: &'a CepBuilding, zones: &[ZoneYear], warm: &[Option<Vec<bool>>], plus: &[f64], lifts: &[LiftYear], look: &mut impl FnMut(usize, usize, &[f64])) -> R<CepOfBuilding> {
    // Those of the call are for what the zones share, and the rooms of a zone have its own.
    let rules = x.rules;
    let n = x.rooms.len();
    let mut parts: Vec<&Behind> = b.zones.iter().flat_map(|z| &z.behind).collect();
    // Behind the groups come their parts on other generations. They have a place in `parts`, `plants`, `given`, `at` and `host`, which gives the group whose rooms they heat.
    let mut host: Vec<usize> = (0..n).collect();
    let mut links = Vec::new();
    for (k, p) in parts.iter().enumerate() {
        for l in &p.links {
            host.push(k);
            links.push(Behind {
                heat: p.heat, asked: l.asked, cold: None, programmer: p.programmer, base: p.base, by_unit: [false; 2], by_machine: [false; 2], clock: p.clock, own: None, pipes: l.net, taps: l.taps, fans: Vec::new(), local: Vec::new(),
                aired: [0.0; 2], links: Vec::new(), warms: 1.0, by_beside: false, coolers: Vec::new(), cold_pipes: None, cold_links: Vec::new(), by_need: None,
            });
        }
    }
    // Then those for the cooling, each with its number in `Behind::coolers`.
    let from_cold = host.len();
    let mut cooler_of = Vec::new();
    for (k, p) in parts.iter().enumerate() {
        for (j, l) in p.cold_links.iter().enumerate() {
            host.push(k);
            cooler_of.push(j + 1);
            links.push(Behind {
                heat: p.heat, asked: 0.0, cold: None, programmer: p.programmer, base: p.base, by_unit: [false; 2], by_machine: [false; 2], clock: p.clock, own: None, pipes: None, taps: None, fans: Vec::new(), local: Vec::new(),
                aired: [0.0; 2], links: Vec::new(), warms: 1.0, by_beside: false, coolers: vec![l.part], cold_pipes: Some((l.pipes, l.part.coil)), cold_links: Vec::new(), by_need: None,
            });
        }
    }
    parts.extend(&links);
    let (parts, host) = (parts, &host);
    let mut equipment: Vec<Option<Equipment>> = parts.iter().map(|s| s.own.as_ref().map(|o| o.1.clone())).collect();
    for ((e, r), plus) in equipment.iter_mut().zip(x.rooms).zip(plus) {
        if let Some(e) = e {
            e.theta_iich_plus = *plus;
            if let Some(c) = &mut e.cooling {
                c.theta_iifr_plus = r.usage.theta_iifr_plus;
            }
        }
    }
    // Each system with the first group of its zone, and what heats and cools its coils.
    let units: Vec<(usize, &AirSystem)> = x.ranges.iter().zip(&b.zones).flat_map(|(r, z)| z.systems.iter().map(|s| (r.start, &s.0))).collect();
    let units = &units;
    let behind_unit = |place: usize| units[place].1.groups.iter().map(move |g| units[place].0 + g.group);
    let mut handled = vec![[false; 2]; n];
    for (place, h) in units.iter().enumerate().filter_map(|(p, u)| u.1.handler.as_ref().map(|h| (p, h))) {
        behind_unit(place).for_each(|k| handled[k] = [true, handled[k][1] || h.follows != Follows::Nothing]);
    }
    let mut plants: Vec<GroupPlant> = equipment
        .iter_mut()
        .enumerate()
        .map(|(k, e)| {
            let rooms = host[k];
            let (rules, schedule) = (x.rooms[rooms].rules, x.rooms[rooms].usage.schedule);
            let homes = parts[k].own.as_ref().map_or(1.0, |o| o.0);
            let own = e.as_mut().map(|e| {
                let mut plant = HousePlant::new(rules, Calc::ThC, x.hours, schedule, x.climate, e);
                plant.warms = parts[k].warms;
                (plant, homes)
            });
            GroupPlant { rules, climate: x.climate, schedule, own, of: parts[k], theta_iich_plus: plus[rooms], theta_iifr_plus: x.rooms[rooms].usage.theta_iifr_plus, again: 0.0, again_fr: NO_COOLING_RESTART, drawn: 0.0, by_handler: handled[rooms], water: Water::default(), q_2nd: 0.0, cold_water: Water::default() }
        })
        .collect();
    let area = |k: &usize| x.rooms[host[*k]].room.a_gr;
    // What is used has a place for each building, or for each zone if their results are asked too. The place of each zone and of each group, and the building of each place.
    let count = if b.by_zone { zones.len() } else { b.buildings.count };
    let place_of: Vec<usize> = if b.by_zone { (0..count).collect() } else { b.buildings.of_zone.clone() };
    let building_of: Vec<usize> = if b.by_zone { b.buildings.of_zone.clone() } else { (0..count).collect() };
    let of_groups: Vec<usize> = x.ranges.iter().zip(&place_of).flat_map(|(r, place)| r.clone().map(move |_| *place)).collect();
    let at: Vec<usize> = host.iter().map(|k| of_groups[*k]).collect();
    let (at, one) = (&at, count == 1);
    let coils_of = |g: &Generation| g.heat.iter().flat_map(|h| &h.coils).flat_map(|c| behind_unit(c.system)).collect::<Vec<usize>>();
    let mut makers: Vec<Running> = b
        .generations
        .iter()
        .map(|g| {
            let nets: Vec<HeatingPipes> = g.heated().iter().filter_map(|k| parts[*k].pipes.map(|p| p.0)).collect();
            let taps: Vec<f64> = g.water.iter().flat_map(|w| &w.0).map(|l| l.groups.iter().filter_map(|k| parts[*k].taps.map(|t| t.1.theta)).fold(f64::MIN, f64::max)).collect();
            Running::new(rules, Calc::ThC, g, &nets, &taps)
        })
        .collect();
    // Eq. 890 (p. 593): the floor area that the pipes to a group serve, without the part of what stands beside them.
    let warmed_area = |k: usize| area(&k) * b.floors[k];
    let cooled_area = |k: usize| area(&k) * parts[k].first_cools()[0];
    // The groups that each serves with either service, one network after the other, with their part of that network: for heating by the floor that it serves, for hot water by the whole floor. Then all of them by their floor (Eqs. 988 and 989).
    let shares = |l: &[usize]| beside::shares_of_floor(l, host, |k| area(&k));
    let served: Vec<[Vec<(usize, f64)>; 3]> = b.generations.iter().enumerate().map(|(m, g)| [g.heat.iter().flat_map(|h| &h.nets).flat_map(|n| beside::shares_of_pipes(&n.pipes.groups, host, |k| area(&k), warmed_area)).collect(), g.water.iter().flat_map(|w| &w.0).flat_map(|l| shares(&l.groups)).collect(), {
        // With those that its heat pump cools.
        let mut all = coils_of(g);
        for c in b.coolers.iter().filter(|c| c.with == Some(m)) {
            all.extend(c.rooms.iter().flat_map(|s| &s.pipes.groups).copied());
            all.extend(c.coils.iter().flat_map(|c| behind_unit(c.system)));
        }
        // Eqs. 988 and 989: those in the building where it stands.
        let mut warmed: Vec<usize> = g.groups(&all).into_iter().map(|k| host[k]).collect();
        warmed.sort_unstable();
        warmed.dedup();
        warmed.retain(|k| building_of[at[*k]] == b.buildings.of_generation[m]);
        shares(&warmed).into_iter().map(|(k, share)| (k, share * g.warms)).collect()
    }]).collect();
    let mut beside = b.beside.clone();
    let mut others: Vec<beside::Running> = beside.iter_mut().map(|b| beside::Running::new(x, Calc::ThC, b)).collect();
    let mut first: Vec<Given> = plants.iter_mut().map(|p| p.before()).collect();
    others.iter_mut().for_each(|o| warm_up(&mut first[o.group], o.before()));
    for (m, served) in makers.iter().zip(&served) {
        let heat = m.before(x.climate.air[0].t_e);
        for (k, share) in &served[2] {
            warm_up(&mut first[*k], recovered(0.6 * share * heat));
        }
    }
    let mut gs: Vec<Group> = x.rooms.iter().zip(first).map(|(r, g)| Group::new(r, g)).collect();
    let mut walk = Walk::new(x, b.zones.iter().map(|z| z.systems.iter().map(|s| s.0.clone()).collect()).collect());
    let powers: Vec<(usize, AirPower)> = b.zones.iter().enumerate().flat_map(|(z, s)| s.systems.iter().map(move |s| (z, s.1))).collect();
    let wood: Vec<[bool; 2]> = parts.iter().map(|p| p.own.as_ref().map_or([false; 2], |o| o.1.burns_wood())).collect();
    let mut out = CepOfBuilding { groups: vec![GroupCep::default(); n], systems: vec![[0; 3]; powers.len()], halls: vec![0.0; zones.len()], lifts: vec![0.0; lifts.len()], parks: vec![[0.0; 2]; b.parks.len()], ..Default::default() };
    let mut given = vec![Given::default(); host.len()];
    let mut cold = vec![0u32; n];
    // The groups with heating pipes in such a part.
    let linked: Vec<bool> = parts[..n].iter().map(|p| p.links.iter().any(|l| l.net.is_some())).collect();
    let mut asking: Vec<Asking> = vec![Asking::default(); makers.len()];

    let pipes_of = |c: &Cooler| c.rooms.iter().flat_map(|s| &s.pipes.groups).filter_map(|k| parts[*k].cold_pipes.map(|p| p.0)).collect::<Vec<CoolingPipes>>();
    let mut coolers: Vec<Cooling> = b.coolers.iter().map(|c| Cooling::new(rules, c, &pipes_of(c))).collect();
    let cooled_rooms: Vec<Vec<Vec<(usize, f64)>>> = b.coolers.iter().map(|c| c.rooms.iter().map(|s| beside::shares_of_pipes(&s.pipes.groups, host, |k| area(&k), cooled_area)).collect()).collect();
    // The cooler that is the first heat pump of each generation, and the generations and coolers on each source.
    let also_cools: Vec<Option<usize>> = (0..makers.len()).map(|m| b.coolers.iter().position(|c| c.with == Some(m))).collect();
    let mut sources = b.sources.clone();
    // For stale air under heat pumps: the rooms at the end of the hour before, and the systems with stronger ventilation.
    let on_air = sources.iter().any(|s| s.air.is_some());
    let (mut rooms_before, mut extra_now) = (Vec::new(), vec![false; units.len()]);
    let on_source: Vec<[Vec<usize>; 2]> = (0..sources.len())
        .map(|s| {
            let heats = |g: &Generation| g.heaters.iter().any(|h| matches!(h.0, Heater::Pump(_, Some(at)) if at == s));
            [b.generations.iter().enumerate().filter(|g| heats(g.1)).map(|g| g.0).collect(), b.coolers.iter().enumerate().filter(|c| matches!(c.1.by, ColdBy::Machine(_, Some(at), _) if at == s)).map(|c| c.0).collect()]
        })
        .collect();
    let mut machines: Vec<RunningAir> = b.machines.iter().map(|m| RunningAir::new(rules, m)).collect();
    // What could not be given is asked again by the coils that follow the need, so the source of a coil against frost alone does not count.
    let (mut warmed_by, mut cooled_by) = (vec![None; units.len()], vec![None; units.len()]);
    for (m, g) in b.generations.iter().enumerate() {
        g.heat.iter().flat_map(|h| &h.coils).filter(|c| c.warms()).for_each(|c| warmed_by[c.system] = Some(m));
    }
    for (m, g) in b.coolers.iter().enumerate() {
        g.coils.iter().for_each(|c| cooled_by[c.system] = Some(m));
    }
    let with_coils = units.iter().any(|u| u.1.handler.is_some());
    // Heat for each of `AirSystem::takes_heat` and cold that the coils of each system ask of their pipes.
    let mut asks = vec![([0.0; 3], 0.0); units.len()];
    let mut nets: Vec<(CoolingPipes, Water)> = Vec::new();

    let mut book = Book::new(count);
    // The parts of these places in each generation for heating and hot water, in each that cools, and of a service at hand.
    let mut warm_parts = vec![[Shares::new(count), Shares::new(count)]; makers.len()];
    let mut cold_parts = vec![Shares::new(count); coolers.len()];
    let (mut parts_now, mut cold_now) = (Shares::new(count), Shares::new(count));
    // The generation, or what only cools, behind each load of each source.
    let mut owners: Vec<Vec<(bool, usize)>> = vec![Vec::new(); sources.len()];
    let park_parts: Vec<Shares> = b.buildings.park_zones.iter().map(|l| {
        let mut s = Shares::new(count);
        l.iter().for_each(|z| s.add(place_of[*z], 0.0, zones[*z].reference, 1.0));
        s
    }).collect();
    out.buildings = vec![OneBuilding::default(); b.buildings.count];
    if b.by_zone {
        out.zones = vec![OneBuilding::default(); count];
    }
    // Whether each group is in its own heating season, and in its cooling season, by what its equipment follows.
    let mut held = vec![[false; 2]; n];
    // The seasons of the generations from which it cannot be shut off, if there are any.
    let mut tied = vec![[None::<bool>; 2]; n];

    for (i, h) in x.hours.iter().enumerate() {
        let air = &x.climate.air[i];
        book.clear();
        owners.iter_mut().for_each(Vec::clear);
        for g in &mut gs {
            g.seasons(i)?;
        }
        // Components season-of-a-generation and running-season-of-a-group. The groups of zones with other rules may follow at another hour.
        let mut follow = false;
        for (g, held) in gs.iter().zip(&mut held).filter(|x| x.0.equipment_follows(i)) {
            (follow, *held) = (true, [g.own_heating_season(), g.own_cooling_season()]);
        }
        if follow {
            // Eq. 839 (p. 554): a generation is in season with any group that it serves, through emitters or through the coil of a ventilation unit. Eq. 840: a group that cannot be shut off has the longest season of such generations.
            tied.fill([None; 2]);
            let mut ties = |k: usize, service: usize, season: bool| tied[k][service] = Some(tied[k][service].unwrap_or(false) || season);
            for (g, a) in b.generations.iter().zip(&mut asking) {
                if let Some(heat) = &g.heat {
                    let groups = || heat.groups().map(|k| host[*k]).chain(heat.coils.iter().flat_map(|c| behind_unit(c.system)));
                    a.season = groups().any(|k| held[k][0]);
                    if heat.always_connected {
                        groups().for_each(|k| ties(k, 0, a.season));
                    }
                }
            }
            for m in &mut machines {
                m.season = [m.m.groups[0].iter().any(|k| held[*k][0]), m.m.groups[1].iter().any(|k| held[*k][1])];
                if m.m.always_connected {
                    (0..2).for_each(|service| m.m.groups[service].iter().for_each(|k| ties(*k, service, m.season[service])));
                }
            }
            for m in &mut coolers {
                let groups = || m.c.rooms.iter().flat_map(|s| &s.pipes.groups).map(|k| host[*k]).chain(m.c.coils.iter().flat_map(|c| behind_unit(c.system)));
                m.season = groups().any(|k| held[k][1]);
                if m.c.always_connected {
                    groups().for_each(|k| ties(k, 1, m.season));
                }
            }
            for (g, [warm, cold]) in gs.iter_mut().zip(&tied) {
                if let Some(season) = warm {
                    g.heats_with(i, *season);
                }
                if let Some(season) = cold {
                    g.cools_with(*season);
                }
            }
        }
        if on_air {
            rooms_before.clear();
            rooms_before.extend(gs.iter().map(Group::air));
        }
        walk.hour(x, i, &mut gs, &mut plants, |place, a| {
            extra_now[place] = a.extra;
            let (z, w) = &powers[place];
            let occupied = zones[*z].schedule.slots[i].i_vent > 0.0;
            book.used[place_of[*z]][VENTILATION] += if a.extra { w.extra } else { w.fans[occupied as usize] } + if a.past { 0.0 } else { w.exchanger } + a.pump;
            for (n, yes) in out.systems[place].iter_mut().zip([a.runs, a.past, a.extra]) {
                *n += yes as u32;
            }
            asks[place] = (a.heat, a.cold);
        })?;
        if with_coils {
            let left = |place: usize| [warmed_by[place].is_some_and(|m| makers[m].left_over()), cooled_by[place].is_some_and(|m| coolers[m].left_over())];
            walk.coils(x, i, &mut gs, left, |k| parts[k].of_the_units(), true, |place, _, _, w| {
                book.used[at[units[place].0]][VENTILATION] += w.fans;
                asks[place] = (w.heat, w.cold);
            });
            for (g, _) in gs.iter_mut().zip(&plants).filter(|x| x.1.dries_later() && x.1.dries()) {
                g.dries_after_the_unit();
            }
        }

        // The equipment of the groups, and then what they share. Its losses warm the rooms in the next hour.
        for k in 0..n {
            let g = plants[k].hour(gs[k].asked())?;
            add_up(&g.used, wood[k], &mut book, at[k]);
            given[k] = g;
        }
        for k in n..host.len() {
            let mut asked = *gs[host[k]].asked();
            if k >= from_cold {
                asked.latent = gs[host[k]].latents()[cooler_of[k - from_cold]];
            }
            given[k] = plants[k].hour(&asked)?;
            add_up(&given[k].used, [false; 2], &mut book, at[k]);
        }
        for o in &mut others {
            o.air(i, &gs[o.group]);
            let more = o.hour(gs[o.group].asked(), [plants[o.group].again, plants[o.group].again_fr], gs[o.group].latents())?;
            add_up(&more.used, o.wood, &mut book, at[o.group]);
            given[o.group].q_req_gen_ch += more.q_req_gen_ch;
            given[o.group].q_req_gen_fr += more.q_req_gen_fr;
            warm_up(&mut given[o.group], more);
        }
        let outside = Outside { theta_e: air.t_e, theta_cw: air.theta_cw, hleg_deb: h.hleg_deb };
        // What is asked of the coolers.
        for ((m, networks), parts_of_it) in coolers.iter_mut().zip(&cooled_rooms).zip(&mut cold_parts) {
            parts_of_it.clear();
            m.asks.nets.clear();
            (m.asks.season, m.asks.restart) = (m.season, false);
            for (shared, floors) in m.c.rooms.iter().zip(networks) {
                nets.clear();
                nets.extend(floors.iter().filter_map(|(k, _)| parts[*k].cold_pipes.map(|p| (p.0, plants[*k].cold_water))));
                let y = shared.hour(&nets, air.t_e);
                parts_now.clear();
                let all: f64 = nets.iter().map(|n| n.1.q).sum();
                let served_area = floors.iter().map(|f| cooled_area(f.0)).sum();
                for ((k, floor), (_, w)) in floors.iter().zip(&nets) {
                    m.asks.restart |= plants[host[*k]].restarts();
                    let g = &mut given[*k];
                    let part = if all > 0.0 { w.q / all } else { *floor };
                    g.q_req_gen_fr += y.water.q * part;
                    parts_now.add(at[*k], y.water.q, served_area, part);
                    parts_of_it.add(at[*k], y.water.q, served_area, part);
                    if y.lost_inside != 0.0 {
                        warm_up(g, recovered(-0.6 * floor * y.lost_inside));
                    }
                }
                book.used(DISTRIBUTION, y.pump, &parts_now);
                m.asks.nets.push(y.water);
            }
            for c in &m.c.coils {
                let w = c.pipes.hour(asks[c.system].1, 26.0, air.t_e);
                let too_far = extreme("the cold water for a ventilation unit", &w)?;
                let (first, s) = walk.system(x, c.system);
                // A unit serves one zone.
                book.used[at[first]][DISTRIBUTION] += w.w_pump;
                if !one {
                    parts_of_it.add(at[first], w.q, shares_of_a_unit(s).map(|(g, size, _)| size * area(&(first + g))).sum(), 1.0);
                }
                for (g, size, flow) in shares_of_a_unit(s) {
                    let k = first + g;
                    m.asks.restart |= plants[k].restarts();
                    let g = &mut given[k];
                    g.extreme |= too_far;
                    g.q_req_gen_fr += w.q * if w.runs { flow } else { size };
                    warm_up(g, recovered(0.6 * size * (0.5 * w.w_pump - w.lost_inside)));
                }
                m.asks.nets.push(w);
            }
        }
        for (s, [heat, cool]) in sources.iter_mut().zip(&on_source) {
            let season = heat.iter().any(|m| asking[*m].season);
            s.breathes(air.t_e, &rooms_before, |place| {
                let (first, system) = walk.system(x, place);
                (first, system, x.rooms[first].usage.schedule.slots[i].i_vent > 0.0, extra_now[place])
            });
            s.begin(h.imois as usize, [season, cool.iter().any(|m| coolers[*m].asks.season)])?;
        }
        for (number, ((((m, a), served), cools), [warm_part, water_part])) in makers.iter_mut().zip(&mut asking).zip(&served).zip(&also_cools).zip(&mut warm_parts).enumerate() {
            a.nets.clear();
            a.nets.extend(served[0].iter().map(|(k, _)| plants[*k].water));
            a.restart = served[0].iter().any(|(k, _)| plants[host[*k]].restarts());
            a.coils.clear();
            warm_part.clear();
            water_part.clear();
            for c in m.g.heat.iter().flat_map(|h| &h.coils) {
                let w = c.hour(c.asked(asks[c.system].0), air.t_e)?;
                let too_far = extreme("the water for a ventilation unit", &w)?;
                a.restart |= behind_unit(c.system).any(|k| plants[k].restarts());
                let (first, s) = walk.system(x, c.system);
                book.used[at[first]][DISTRIBUTION] += w.w_pump;
                if !one {
                    warm_part.add(at[first], w.q, shares_of_a_unit(s).map(|(g, size, _)| size * area(&(first + g))).sum(), 1.0);
                }
                for (g, size, flow) in shares_of_a_unit(s) {
                    let g = &mut given[first + g];
                    g.extreme |= too_far;
                    g.q_req_gen_ch += w.q * if w.runs { flow } else { size };
                    warm_up(g, recovered(0.6 * size * (w.lost_inside + 0.5 * w.w_pump)));
                }
                a.coils.push(w);
            }
            a.water.clear();
            a.water.extend(m.g.water.iter().flat_map(|w| &w.0).map(|l| (l.groups.iter().map(|k| plants[*k].q_2nd).sum(), l.groups.iter().any(|k| warm[host[*k]].as_ref().is_none_or(|w| w[i])))));
            a.drawn.clear();
            if m.g.needs_the_draws() {
                let of = |k: &usize| (plants[*k].drawn, plants[*k].q_2nd, parts[*k].taps.map_or(0.0, |t| t.1.theta));
                a.drawn.extend(m.g.water.iter().flat_map(|w| &w.0).map(|l| drawn(l.groups.iter().map(of), &outside)));
            }
            let o = m.hour(a, &outside, cools.map(|c| &mut coolers[c]), &mut sources)?;
            // Component demand-of-a-group-on-the-generators.
            let mut from = 0;
            for net in &m.nets {
                let waters = &a.nets[from..from + net.groups];
                let all: f64 = waters.iter().map(|w| w.q).sum();
                let list = &served[0][from..from + net.groups];
                from += net.groups;
                parts_now.clear();
                for ((k, floor), w) in list.iter().zip(waters) {
                    let part = if all > 0.0 { w.q / all } else { *floor };
                    given[*k].q_req_gen_ch += net.heat * part;
                    if net.inside != 0.0 {
                        warm_up(&mut given[*k], recovered(0.6 * floor * net.inside));
                    }
                    parts_now.add(at[*k], w.q, warmed_area(*k), 1.0);
                }
                if !one {
                    // Each network of the rooms, with its losses, beside those of the ventilation units (Eqs. 996 and 999). Its pump is for its own groups.
                    let served_area = list.iter().map(|(k, _)| warmed_area(*k)).sum();
                    (0..count).for_each(|b| warm_part.add(b, net.heat, served_area, parts_now.of(b)));
                    book.used(DISTRIBUTION, net.pump, &parts_now);
                }
            }
            let mut from = 0;
            for (l, (_, y)) in m.g.water.iter().flat_map(|w| &w.0).zip(&m.loops) {
                let list = &served[1][from..from + l.groups.len()];
                from += l.groups.len();
                if y.inside != 0.0 {
                    list.iter().for_each(|(k, floor)| warm_up(&mut given[*k], recovered(0.6 * floor * y.inside)));
                }
                if !one {
                    // Each network of the hot water, whose pumps follow the floor area (Eq. 1750, p. 1081).
                    parts_now.clear();
                    list.iter().for_each(|(k, _)| parts_now.add(at[*k], 0.0, area(k), 1.0));
                    book.used(DISTRIBUTION, y.distribution, &parts_now);
                    parts_now.clear();
                    list.iter().for_each(|(k, _)| parts_now.add(at[*k], plants[*k].q_2nd, area(k), 1.0));
                    let served_area = list.iter().map(|(k, _)| area(k)).sum();
                    (0..count).for_each(|b| water_part.add(b, y.asks, served_area, parts_now.of(b)));
                }
            }
            if one {
                book.used[0][DISTRIBUTION] += o.distribution[0] + o.distribution[1];
            }
            for (service, (part, place)) in [(&*warm_part, HEATING), (&*water_part, WATER)].into_iter().enumerate() {
                book.used(place, o.electricity[service], part);
                book.fuel(service, o.gas[service], part);
                book.fuel([2, 6][service], o.wood[service], part);
                book.fuel(3 + service, o.network[service], part);
                book.not_renewable(o.network_nr[service], part);
            }
            for (list, s) in owners.iter_mut().zip(&sources) {
                list.resize(s.loads.len(), (false, number));
            }
            if o.inside != 0.0 {
                for (k, floor) in &served[2] {
                    warm_up(&mut given[*k], recovered(0.6 * floor * o.inside));
                }
            }
        }
        for (m, c) in coolers.iter_mut().enumerate() {
            // The first heat pump of a generation has run there already.
            if c.c.with.is_none() {
                c.hour(1.0, false, air.t_e, &mut sources)?;
                for (list, s) in owners.iter_mut().zip(&sources) {
                    list.resize(s.loads.len(), (true, m));
                }
            }
            book.used(COOLING, c.used[0], &cold_parts[m]);
            book.fuel(5, c.used[1], &cold_parts[m]);
            if let ColdBy::Network { renewable, .. } = b.coolers[m].by {
                book.not_renewable((1.0 - renewable) * c.used[1], &cold_parts[m]);
            }
        }
        for (s, owners) in sources.iter_mut().zip(&owners) {
            // Each machine has its part of the pumps in its own energy (Eq. 1055, p. 687).
            s.end_with(rules, |k, [warm, water, cold]| match owners[k] {
                (true, m) => book.used(COOLING, cold, &cold_parts[m]),
                (false, m) => {
                    book.used(HEATING, warm, &warm_parts[m][0]);
                    book.used(WATER, water, &warm_parts[m][1]);
                    // Without a cooler this part is 0.
                    if let Some(c) = also_cools[m] {
                        book.used(COOLING, cold, &cold_parts[c]);
                    }
                }
            });
        }
        for m in &mut machines {
            parts_now.clear();
            let mut heat = AirAsked::default();
            for k in &m.m.groups[0] {
                let a = gs[*k].asked();
                let q = if a.need.q_sys_ch > 0.0 { parts[*k].asked * (a.need.conv + a.need.rad) } else { 0.0 };
                given[*k].q_req_gen_ch += q;
                heat.add(q, a.now.i_mean, warmed_area(*k));
                parts_now.add(at[*k], q, warmed_area(*k), 1.0);
            }
            cold_now.clear();
            let mut cold = AirAsked::default();
            for k in &m.m.groups[1] {
                // Component cooling-need-with-drying: with the cold that dries the air.
                let a = gs[*k].asked();
                let q = parts[*k].asks_for_cold(a);
                given[*k].q_req_gen_fr += q;
                cold.add(q, a.now.i_mean, cooled_area(*k));
                cold_now.add(at[*k], q, cooled_area(*k), 1.0);
            }
            let [warm, cool] = m.hour(&heat, &cold, air.t_e)?;
            book.used(HEATING, warm, &parts_now);
            book.used(COOLING, cool, &cold_now);
        }
        for k in n..host.len() {
            let more = given[k];
            given[host[k]].q_req_gen_ch += more.q_req_gen_ch;
            given[host[k]].q_req_gen_fr += more.q_req_gen_fr;
            warm_up(&mut given[host[k]], more);
        }
        for (k, g) in gs.iter_mut().enumerate() {
            let tank = plants[k].tank();
            cold[k] = if tank[3] < 55.0 { cold[k] + 1 } else { 0 };
            let y = &mut out.groups[k];
            y.cold_tank |= cold[k] > 168 || plants[k].own.as_ref().is_some_and(|o| o.0.cold_buffer());
            y.hours_of_season += g.may_heat() as u32;
            y.hours_extreme += given[k].extreme as u32;
            g.end(i, given[k], plants[k].has_pipes() || linked[k], tank, &mut |t: &Trace| {
                book.used[at[k]][LIGHT] += t.asked.lamps;
                book.used[at[k]][VENTILATION] += t.fans;
                y.hours_of_cooling += (t.asked.aut_fr_eff && x.rooms[k].i_clim) as u32;
                look(k + 1, i, &[t.asked.now.i_end, t.asked.now.op_end(x.rooms[k].rules) - t.asked.need.delta_op, (t.asked.need.conv + t.asked.need.rad).max(0.0), -t.asked.need.q_sys_fr, t.asked.aut_ch_eff as u8 as f64, (t.asked.aut_fr_eff && x.rooms[k].i_clim) as u8 as f64]);
            })?;
        }

        // What the building uses beside its rooms.
        for ((z, place), sum) in zones.iter().zip(&place_of).zip(&mut out.halls) {
            let used = &mut book.used[*place];
            if z.usage == 2 && z.rules.hall_light == HallLight::Published {
                let wh = light_of_common_parts(z.usage, z.schedule.mobility[i], z.reference);
                used[LIGHT] += wh;
                *sum += wh;
            }
            used[APPLIANCES] += z.appliances[i];
        }
        for ((l, (_, served)), sum) in lifts.iter().zip(&b.lifts).zip(&mut out.lifts) {
            let wh = l.hour(served.iter().map(|s| zones[s.zone].schedule.mobility[i]));
            if b.by_zone {
                // Eq. 2309 (p. 1308): by the load of all lifts that serve each zone.
                let all: f64 = served.iter().map(|s| s.load_of_all).sum();
                served.iter().for_each(|s| book.used[s.zone][LIFTS] += wh * s.load_of_all / all);
            } else {
                book.used[place_of[served[0].zone]][LIFTS] += wh;
            }
            *sum += wh;
        }
        for ((p, part), sum) in b.parks.iter().zip(&park_parts).zip(&mut out.parks) {
            let (light, fans) = (p.light(h), p.fans(h));
            book.used(LIGHT, light, part);
            book.used(VENTILATION, fans, part);
            sum[0] += light;
            sum[1] += fans;
        }

        // Component own-electricity-of-a-building (pp. 1392 to 1394): the panels serve every use of the hour alike, also the appliances.
        let uses = |place: usize| book.used[place].iter().sum::<f64>();
        let plot = b.panels.get(i).copied().unwrap_or(0.0);
        let all: f64 = (0..count).map(uses).sum();
        let mut line = [0.0; LOOK_BUILDING];
        for (n, y) in out.buildings.iter_mut().enumerate() {
            let its = || (0..count).filter(|place| building_of[*place] == n);
            let (all_of_it, own) = (its().map(uses).sum(), b.buildings.panels[n].get(i).copied().unwrap_or(0.0));
            // One building has the panels on the plot too, also in an hour in which it uses nothing.
            let [made, own] = if b.buildings.count == 1 { own_electricity(all_of_it, own + plot, 0.0, 0.0) } else { own_electricity(all_of_it, own, plot, all) };
            let share = if all_of_it > 0.0 { own / all_of_it } else { 0.0 };
            for place in its() {
                let (used, fuels) = (&book.used[place], &book.fuels[place]);
                y.add(used, fuels, book.network_nr[place], share);
                used.iter().enumerate().for_each(|(k, wh)| line[k] += wh);
                // Wood for hot water stands with that for heating.
                fuels.iter().enumerate().for_each(|(k, wh)| line[8 + if k == 6 { 2 } else { k }] += wh);
                if let Some(z) = out.zones.get_mut(place) {
                    // Eqs. 2532 to 2536 (p. 1394): every zone has the same share of its electricity from the building, and by the reading sun-of-a-zone its part of what the panels make follows what it uses.
                    z.add(used, fuels, book.network_nr[place], share);
                    let part = if all_of_it > 0.0 { uses(place) / all_of_it } else { 0.0 };
                    z.panels[0] += made * part;
                    z.panels[1] += own * part;
                }
            }
            y.panels[0] += made;
            y.panels[1] += own;
            line[14] += made;
            line[15] += own;
        }
        look(0, i, &line);
    }
    for y in &out.buildings {
        for (sum, wh) in out.used.iter_mut().chain(&mut out.bought).chain(&mut out.fuels).chain(&mut out.panels).zip(y.used.iter().chain(&y.bought).chain(&y.fuels).chain(&y.panels)) {
            *sum += wh;
        }
        out.network_nr += y.network_nr;
    }
    for (y, p) in out.groups.iter_mut().zip(&plants) {
        if let Some((p, _)) = &p.own {
            (y.hours_heat_missing, y.hours_water_missing, y.restarts) = (p.counts.hours_heat_missing, p.counts.hours_water_missing, p.counts.restarts);
        }
    }
    for o in &others {
        let (y, n) = (&mut out.groups[o.group], &o.plant.counts);
        for (most, hours) in [(&mut y.hours_heat_missing, n.hours_heat_missing), (&mut y.hours_water_missing, n.hours_water_missing), (&mut y.restarts, n.restarts)] {
            *most = hours.max(*most);
        }
        y.cold_tank |= o.cold_tank;
    }
    out.generations = makers.iter().map(|m| m.year).collect();
    out.coolers = coolers.iter().map(|m| m.year).collect();
    out.machines = machines.iter().map(|m| m.year).collect();
    Ok(out)
}

impl Desk {
    /// The Cep of a building. `look` gets 0 for the building or the number of a group from 1, the hour, and its numbers.
    pub fn cep_of_building(&mut self, place: usize, rules: usize, b: &CepBuilding, mut look: impl FnMut(usize, usize, &[f64])) -> R<CepOfBuilding> {
        let r = &self.rules.get(rules).ok_or("flat: no such set of rules")?.1;
        for z in &b.zones {
            let set = z.zone.rules(rules);
            make_schedules(set, &self.rules.get(set).ok_or("flat: no such set of rules")?.1, [z.zone.timetables].into_iter(), &self.timetables, &self.others, &self.hours, &mut self.schedules)?;
        }
        let rules_of = |z: &ZonePart| &self.rules[z.rules(rules)].1;
        let p = self.places.get_mut(place).and_then(Option::as_mut).ok_or("flat: no such place")?;
        let (mut sun, mut panes, mut balances, mut ranges, mut warm, mut plus, mut zones) = (Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new());
        for (n, z) in b.zones.iter().enumerate() {
            let r = rules_of(&z.zone);
            let (t, usage) = z.zone.usage(z.zone.rules(rules), &self.timetables, &self.others, &self.schedules)?;
            for g in &z.zone.groups {
                let f = &g.flat;
                sun.push(Opaque { h: f.h, a_facade: f.facade, a_roof: f.roof, phi_sh: heat_on_facets(r, &mut p.suns, &p.climate, &f.facets, GROUND) });
                panes.push(p.panes_of(r, Calc::ThC, f, g.lamps.as_ref()));
                warm.push(school_days(r, z.zone.usage, t, &self.hours));
                plus.push(t.theta_iich[0]);
            }
            if usage.schedule.mobility.is_empty() && (z.zone.usage == 2 || b.lifts.iter().any(|l| l.1.iter().any(|s| s.zone == n))) {
                return Err(format!("CEP-NO-MOBILITY: the timetables of zone {n} have no p_mob"));
            }
            balances.push(z.zone.balances(r, true)?);
            let from = ranges.last().map_or(0, |x: &Range<usize>| x.end);
            ranges.push(from..from + z.zone.groups.len());
            let area: f64 = z.zone.groups.iter().map(|g| g.flat.area).sum();
            let mut appliances = appliances(r, t, &self.hours);
            appliances.iter_mut().for_each(|w| *w *= area);
            zones.push(ZoneYear { rules: r, schedule: usage.schedule, usage: z.zone.usage, reference: z.zone.groups.iter().map(|g| g.flat.reference).sum(), appliances });
        }
        let spaces: Vec<Lit> = b.sunspaces.iter().map(|s| Lit::new(r, Calc::ThC, p, s)).collect();
        let climate = &p.climate;
        let mut rooms = Vec::with_capacity(sun.len());
        let mut ready = sun.iter().zip(&panes);
        for (z, balances) in b.zones.iter().zip(&balances) {
            let r = rules_of(&z.zone);
            let usage = z.zone.usage(z.zone.rules(rules), &self.timetables, &self.others, &self.schedules)?.1;
            for ((g, s), balance) in z.zone.groups.iter().zip(&z.behind).zip(balances) {
                let f = &g.flat;
                let (opaque, panes) = ready.next().ok_or("building: a group without its sun")?;
                let glass: f64 = f.windows.iter().map(|w| w.area).sum();
                let [air, mass, moisture] = f.start;
                rooms.push(Rooms {
                    rules: r,
                    calc: Calc::ThC,
                    hours: &self.hours,
                    usage,
                    climate,
                    opaque,
                    windows: &f.windows,
                    panes,
                    room: Room::new(f.area, f.inertia.0, f.inertia.1, f.h, glass)?,
                    balance: balance.clone(),
                    volume: f.volume,
                    n_adeq: f.adults,
                    lamps: g.lamps.as_ref(),
                    i_clim: s.cold.is_some(),
                    crossed: windows_crossed(z.zone.usage, g.crossed),
                    httf: f.draught[(r.house_height == HouseHeight::Closest) as usize],
                    heat: s.heat,
                    cold: s.cold.unwrap_or(Emitter::BBIO),
                    fans: &s.fans,
                    local: &s.local,
                    coil: s.by_need.or(s.cold_pipes.and_then(|p| p.1)).unwrap_or(Coil::REFRIGERANT),
                    coolers: &s.coolers,
                    limits: None,
                    storage: None,
                    omega_first: None,
                    start: Some([air, air, mass, moisture]),
                    op_start: 19.0,
                    inner: &f.inner,
                    h_bays: f.h_bays,
                    follow: None,
                    first_hour_only: false,
                });
            }
        }
        let lifts = b
            .lifts
            .iter()
            .map(|(l, served)| l.year(&served.iter().map(|s| LiftZone { usage: zones[s.zone].usage, people: s.people, mobility_of_the_year: zones[s.zone].schedule.mobility.iter().sum(), load_of_all: s.load_of_all }).collect::<Vec<_>>()))
            .collect::<R<Vec<_>>>()?;
        let exchange: Vec<Exchange> = b.zones.iter().map(|z| z.zone.exchange).collect();
        let aired: Vec<[f64; 2]> = b.zones.iter().flat_map(|z| &z.behind).map(|s| s.aired).collect();
        let mut out = year(&Ground { rules: r, hours: &self.hours, climate, rooms: &rooms, ranges: &ranges, exchange: &exchange, aired: &aired, spaces: &spaces }, b, &zones, &warm, &plus, &lifts, &mut look)?;

        // Components cooling-lump-sum and cep-of-a-building.
        out.reference = zones.iter().map(|z| z.reference).sum();
        for (z, k) in zones.iter().zip(&b.buildings.of_zone) {
            out.buildings[*k].reference += z.reference;
        }
        out.zones.iter_mut().zip(&zones).for_each(|(y, z)| y.reference = z.reference);
        let groups = b.zones.iter().zip(&b.buildings.of_zone).enumerate().flat_map(|(n, (z, k))| z.zone.groups.iter().zip(&z.behind).map(move |(g, s)| ((&z.zone, *k, n), g.flat.reference, s.cold.is_some())));
        for ((y, [dh, most]), ((zone, building, n), reference, cooled)) in out.groups.iter_mut().zip(&b.summer).zip(groups) {
            y.lump_sum = if cooled { 0.0 } else { lump_sum_of_a_use(rules_of(zone), zone.usage, *dh, *most, b.climate_zone, zone.z)? };
            out.lump_sum += y.lump_sum * reference / out.reference;
            let its = &mut out.buildings[building];
            its.lump_sum += y.lump_sum * reference / its.reference;
            if let Some(its) = out.zones.get_mut(n) {
                its.lump_sum += y.lump_sum * reference / its.reference;
            }
        }
        [out.cep, out.cep_nr] = cep(&out.bought, &out.fuels, out.network_nr, out.lump_sum, out.reference);
        for y in out.buildings.iter_mut().chain(&mut out.zones) {
            [y.cep, y.cep_nr] = cep(&y.bought, &y.fuels, y.network_nr, y.lump_sum, y.reference);
        }
        Ok(out)
    }

    /// The same with the numbers described above, in and out. `follow` is there for the form of the other ways in and must be empty.
    pub fn building_cep(&mut self, place: usize, rules: usize, v: &[f64], follow: &[f64], every_hour: bool) -> R<Vec<f64>> {
        if !follow.is_empty() {
            return Err("building: it cannot follow another calculation".into());
        }
        let sets: Vec<&Rules> = self.rules.iter().map(|x| &x.1).collect();
        let b = read(sets.get(rules).ok_or("flat: no such set of rules")?, &sets, v)?;
        let mut hours = vec![Vec::new(); 1 + b.summer.len()];
        let a = self.cep_of_building(place, rules, &b, |k, _, h| {
            if every_hour {
                hours[k].extend_from_slice(h);
            }
        })?;
        let per = 1000.0 * a.reference;
        let mut out = vec![a.cep, a.cep_nr, a.reference];
        out.extend(a.used.iter().chain(&a.bought).chain(&a.fuels[..6]).map(|wh| wh / per));
        out.push(a.lump_sum);
        out.extend(a.panels.map(|wh| wh / per));
        for g in &a.groups {
            out.push(g.lump_sum);
            out.extend([g.hours_of_season, g.hours_of_cooling, g.hours_heat_missing, g.hours_water_missing, g.restarts, g.cold_tank as u32].map(f64::from));
        }
        for g in &a.generations {
            out.extend(g.numbers());
        }
        for c in &a.coolers {
            out.extend([c.asked / 1000.0, c.given / 1000.0, c.hours_missing as f64]);
        }
        out.extend(a.systems.iter().flatten().map(|n| *n as f64));
        out.extend(a.halls.iter().chain(&a.lifts).chain(a.parks.iter().flatten()).map(|wh| wh / 1000.0));
        for m in &a.machines {
            for k in 0..2 {
                out.extend([m.asked[k] / 1000.0, m.given[k] / 1000.0, m.hours_missing[k] as f64]);
            }
            out.push(m.hours_moved as f64);
        }
        out.extend(a.groups.iter().map(|g| g.hours_extreme as f64));
        let numbers = |y: &OneBuilding| {
            let per = 1000.0 * y.reference;
            [y.cep, y.cep_nr, y.reference, y.lump_sum].into_iter().chain(y.used.iter().chain(&y.bought).chain(&y.fuels[..6]).chain(&y.panels).map(|wh| wh / per)).collect::<Vec<f64>>()
        };
        out.extend(a.buildings.iter().filter(|_| b.buildings.given).flat_map(numbers));
        if b.has_a_wood_boiler() {
            out.push(a.fuels[6] / per);
            out.extend(a.buildings.iter().filter(|_| b.buildings.given).map(|y| y.fuels[6] / (1000.0 * y.reference)));
        }
        for y in &a.zones {
            out.extend(numbers(y));
            out.push(y.fuels[6] / (1000.0 * y.reference));
        }
        out.extend(hours.into_iter().flatten());
        Ok(out)
    }
}
