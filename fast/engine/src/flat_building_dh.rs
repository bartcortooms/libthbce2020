//! The way in for the summer comfort (Th-D, the DH) of a building with one or more zones, as numbers: homes and the other uses of `usage::KNOWN`.
//! A house of one group keeps its own way in, `flat_dh.rs`.
//!
//! The rooms are those of `flat_building.rs`, with what only the summer comfort needs behind each group. The ventilation is that of the project. Nothing cools
//! (`summer-comfort-limit`, p. 1399): leave out cooling equipment. The place must have the weather with the hot spell, flag 1 of `Place::new`.
//!
//! # The list of numbers
//!
//! All numbers are finite. A flag is 0 or 1. Areas are in m², flows of air in m³/h, always positive. A list begins with its number of elements. Groups and zones count from 0.
//!
//! The building:
//! 1. `VERSION` of this file.
//! 2. The list of zones.
//! 3. The list of heating pipes that several groups share, `losses-of-the-shared-heating-pipes` (p. 608), which here only carry heat for the rooms. Each has:
//!    - the list of its groups, counted through the whole building. Each of them has heating pipes of its own (part 7 below, kind 0), and shares only one network;
//!    - `L_vc` in m, `U_moyen_vc_ch` in W/(m·K), `L_hvc`, `U_moyen_hvc_ch`, and `b_therm` around the pipes outside the heated volume. No pump: its heat warms no rooms (p. 608).
//! 4. The list of hot water pipes that several groups share, `hot-water-pipes-between-groups` (pp. 1078 to 1085). Each has:
//!    - the list of its groups, as in 3;
//!    - flag: 0 a loop with a pump, 1 a pipe with an electric wire; `U_prim_e` in W/(m·K), and the length inside the heated volume in m. What is outside warms no rooms.
//!      A loop behind a central tank with backup heaters in the homes (`depart_ballon`) is not here.
//! 5. The list of pipes to the warm coils of ventilation units, also to the coils of a unit of type 1, against frost and for the fresh air, `pipes-to-an-air-handling-unit` and `losses-of-the-pipes-to-an-air-handling-unit` (pp. 610 to 620). Each has
//!    the number of its unit, counted through the systems of the whole building, and the numbers of `flat_plant::network` (part 7 of a group). A warm coil
//!    needs them, also an electric one, with lengths and a pump of 0. The coils of a balanced unit do not: without them they are electric, and lose nothing. What a generation could not give in the hour before is not asked again here: this calculation has no generation.
//!    A humidifier with steam (6) can have them too.
//!    Pipes serve all of these that the unit has, and then it has them once. If its coils have different sources (p. 615), add to the number of the unit 100,000 for its coil against frost, 200,000 for that which warms the supplied air, 400,000 for the steam, or the sum for those that share pipes.
//!    None may have pipes twice. A coil against frost or steam without pipes is electric and loses nothing. The same numbers stand in the pipes of the generations.
//! 6. May be left out: the list of ventilation units with water in their air. Each has the number of its unit as in 5; for winter 0 nothing, 1 steam or 2 water that evaporates (`winter-treatment-of-an-air-unit`, p. 381, only types 1 and 2),
//!    and `omega_cons`, the moisture that it aims at in kg of water per kg of dry air, 0 without; for summer 0 nothing, 1 direct, in the supply air, or 2 indirect, in the stale air in front of the exchanger (`evaporative-cooler-of-an-air-unit`,
//!    pp. 375 and 384); `theta_i_base` in °C, above which the rooms call for it, raised to 22; and the two widths in K of Figure 73 (p. 366), `delta_theta_1` and `delta_theta_2`, which only a unit of type 4 uses, 0 otherwise.
//!    Evaporative cooling and a coil that cools the fresh air exclude each other (Eq. 388).
//! 7. May be left out, after 6: the list of sunspaces, 3 of a building in `flat_building.rs`.
//! 8. May be left out, after 7: the list of equipment beside that of the groups, such as another kind of water heater, or electric heaters in the bathrooms beside heating with water: `beside.rs`.
//!
//! 9. May be left out, after 8: the list of generations, heaters and tanks that serve several groups, or one group through pipes of the building. Each has the numbers of a generation in `flat_building_cep.rs` (3 of its building), in the same order and with
//!    the same conditions: first the flag that it stands inside the heated volume and `b`, then what it heats and its hot water, with their shared pipes and the pipes to ventilation units, and then its heaters. Its pipes are not given again in 3, 4 and 5, so none of
//!    its groups is there for the same service. What it does here:
//!    - it heats groups of kind 0 with heating pipes, and makes the hot water of groups of kind 0, or of kind 1 whose equipment has the heater 4, an electric one without a tank. That heater then stands for the water of the generation, and its W have no effect.
//!      A group of kind 0 whose water has other heaters has 0 litres and those in 8;
//!    - the flag `id_raccord_reseau` has no effect: the seasons of the groups stay their own, and the generation may heat while one of them may (YEAR.md, the year of summer comfort). No restart of the heating comes in this calculation either, and nothing cools.
//! 10. May be left out, after 9: the list of what stands under the heat pumps of 9 that do not use outdoor air, 11 of a building in `flat_building_cep.rs`.
//! 11. May be left out, after 10: several buildings on one plant: the list of the building of each zone, from 0, and for each generation of 9 the building in which it stands, as the first two parts of 15 in `flat_building_cep.rs`.
//!     Its losses then only warm its groups in that building (Eqs. 988 and 989, p. 666).
//! 12. May be left out, after 11: the list of shares of the losses of tanks, 18 in `flat_building_cep.rs`, also for a generation of 9 that serves one group alone.
//! 13. May be left out, after 12: the list of the parts of the floor that heating pipes serve, 20 in `flat_building_cep.rs`: `beside::floors`.
//!
//! A generation outside the heated volume may be left out, with its pipes in 3, 4 and 5: none of its own heat reaches the rooms, and the season only looks at the heat that is asked of it. In 9 it gives the same. One that stands inside must be in 9: 60 % of what its
//! heaters and its tank lose warms its groups in the next hour, by their floor areas (`recovered-losses`, Eq. 2362, p. 1339, `floor-area-shares-of-a-generation`, p. 666), in every hour of the year. The text does not say that this holds in the summer comfort: the reading
//! `recovered-losses.in-which-calculations` decides it for all losses together.
//!
//! A zone: the first seven items of a zone in `flat_building.rs`, from its use to its list of groups, and then the list of its ventilation systems.
//!
//! A group: the items 1 to 4 of a group in `flat_building.rs`, where supply, extract and start have no effect. In item 4 each kind of rooms has seven more numbers behind its three, the lamps
//! of the project (`rooms-and-lamps-of-other-uses`): `P_ecl_tot_projet` and `P_ecl_aux_projet` in W/m², `Gest_ecl_projet` 0 to 4, `Grad_ecl_projet` 0 to 4, `Fr_Grad_ecl_projet` 0 to 2,
//! `Ei_proj` in lx and `Eff_ecl_immo_projet` in W/m² for each lux. The last two count only in the offices of use 3. Then, without a number of elements before it:
//! 1. For each facet: the m² that take the sunlight in the adaptive comfort period, area times `S_f_e_k`, or length times `S_f_e_l`. As in `flat_dh.rs`. Of a wall with plants: without leaves, `flat::facet` has the other.
//! 2. For each window ten numbers: `Sw1`, `Sw2`, `Sw3`, `Tli` and `Tlid` with the shutter open, and the same with it closed, under summer conditions (`_e`).
//! 3. The slow masses, `long-heat-storage` (p. 313): conductances of that of two weeks and that of a year in W/K, `1 / (1/(9.1 A_ms) - 1/(9.1 A_mq))` with the areas of the whole group or 0
//!    if that is not above 0, and what they hold more than the mass of a day and than that of two weeks, J/K: `(C_ms - C_mq) A_gr` and `(C_ma - C_ms) A_gr`, with the C for 1 m² in J/K.
//! 4. The emitter, `equivalent-emitter-of-a-group` (pp. 524 to 530): `P_em_eq_ch`, `P_sd_eq_ch`, `delta_vs_eq_ch`, `delta_vt_eq_ch`, the part of it by a detector of presence, and the heat asked for each W to the rooms.
//! 5. The list of types of ceiling fans, `ceiling-fans` (p. 990): number of fans, area of their rooms in m², use (0 night, 1 day, 2 both), control (0 by hand, 1 thermostat, 2 automatic), `Dtheta_op_1` to `_3` in K, not below 0,
//!    `theta_op_dec_br_p_aut` in °C, W of one fan and its proof (0 certified, 1 justified, 2 declared), m³/h of one fan and its proof. As in `flat_dh.rs`.
//! 6. Only from use 3 on: the list of rooms that people air by opening windows because no system does, `airing-flow-outside-homes` (p. 331): `q_fournir_occ`, `q_extraire_occ`, `q_fournir_inocc`, `q_extraire_inocc`.
//! 7. What heats the rooms and the water. First its kind.
//!    - 0: pipes only. Litres of water at 40 °C a week for the whole group; temperature of the water in its hot water pipes `theta_2nd_e`; what these lose inside and outside in the first hour of a draw in W/K,
//!      `1.163 · 1000 · V · n` with their content V in m³ and the number of plugs n of Table 279 (p. 1072: 3 in homes, secondary schools, libraries, universities and the restaurants of use 16, 4 in the hotels of uses 8 and 9, 2 in the other uses, `usage::plugs`. Pipes without a length of their own have `6/80` m for each m² of floor in the uses 1, 2 and 19, and 0.05 in the others: Eq. 1729, p. 1071), and `b_therm` around those outside (`hot-water-pipes-of-a-group`, pp. 1070 to 1073); 0 no heating pipes, 2 the warm coil of a ventilation unit heats the rooms, or what the parts of 4 and the equipment of `beside.rs` leave of them, or 1 heating pipes, and with 1 the numbers of `flat_plant::network`:
//!      flow (0 continuous, 1 intermittent, 2 variable), regulation (0 constant departure, 1 constant return, 2 outdoor temperature), pump (0 none, 1 constant speed, 2 constant pressure, 3 reduced pressure),
//!      departure, return and drop at design, lowest departure, outdoor temperature at which it is reached, temperature of the coldest day (°C, K), design flow and lowest flow in m³/h, W of the pump, metres and
//!      W/(m·K) inside, the same outside, and `b_therm` there. Without heating pipes the heaters lose nothing, such as electric ones.
//!    - 4: parts of the group are on other generations than the rest. Behind it the list of these parts, `beside::links`, and then 0 or 1 and its numbers for the rest. The parts count behind all groups in the lists 3, 4 and 9 too.
//!    - 1: equipment of the group alone. A number n of equal homes, 1 for an office, and then the equipment of one of them as `flat_plant::heaters` reads it: what `flat_dh.rs` takes for a house, from the flag of the ground heat exchanger to the heaters.
//!      Its hot water pipes have the losses of the n plugs above, and not always of 3.
//!      Each of the n homes gets the same part of the heat, and gives off the same.
//!
//! A ventilation system serves groups of its zone. A unit for several zones is given in each zone with its part of the power of the fans by floor area (p. 321, reading unit-for-several-zones).
//! A system without fans is not here, and a fan that only blows air in is one with a unit and no outlets.
//! 1. What it is, by `Type_ventilation_mecaniq`: 0 extraction alone, 1 a balanced unit, which also blows air in, 3 a unit whose coils heat or cool the rooms, with a constant flow and a temperature that varies, 4 the same with a flow that varies.
//!    2 is a unit with a constant flow whose air follows the temperature outdoors, as in 1, and which can blow air of the rooms in again. 2, 3 and 4 are for the uses from 3 on, and have their own numbers in 4 and 5.
//! 2. Flag: extraction at low pressure (Table 60, p. 340). Only for extraction in homes.
//! 3. Stronger ventilation against heat, `Is_rafnoc` of `extra-ventilation` (p. 462): 0 none, 1 to 4. With 1 to 4 twelve numbers, first those of the cooling season: `hleg_deb`, `hleg_fin`, `theta_sd_dec`,
//!    `theta_sd_arr`, `Dtheta_lim` and `theta_ext`, and then those outside it. Give the first six twice for 1 and 3. It counts in the summer comfort only here, and not in `flat_dh.rs`.
//! 4. The list of its groups. For each its place in the zone, its outlets, and with a unit its inlets, the resistance in m²·K/W around the extract ducts and that around the supply ducts, `R_rep` and `R_sou`.
//!    A group whose outlets or inlets do not all have the same ducts stands here once for each set of ducts, one place directly behind the other: with the outlets and the inlets of that set alone, its class, its share in the heated volume and its resistances.
//!    Each set then has its own loss and leaks (Eqs. 395, 469, 470 and 562, reading several-ducts-in-a-group). A list of outlets or of inlets may be empty, so the two sides need not be divided in the same way. The W of the fans stay those of the whole unit.
//!    Outlets or inlets:
//!    - airtightness of the ducts: 0 to 2 for the classes A to C, 3 for the default (Table 59, p. 339);
//!    - flag: the project gives the ducts, and then their share in the heated volume `Ratfuitevc_projet`, 0 with the default. A house with several systems in a group needs them;
//!    - the list of terminals. In homes: high flow `conv_pointe`; flag 0 normal flow `q_base_hygiene` or 1 mean flow `Qvarep_spec` of an assessment, and that flow; `n_manual`; `n_timed`; `Cdep`, 1.3, 1.15 or of the assessment.
//!      From use 3 on: `q_spec_occ`, `q_spec_inocc`, `Crdbnr` (Table 57, p. 335: 1 none, 0.9 presence, 0.8 count or CO2), `Cdep`. Then for both `q_spec_rafnoc`, 0 without stronger ventilation, and `A_cond_projet` in m², 0 with the default.
//! 5. Only with a unit:
//!    - W of the extract and of the supply fan: in homes at the normal flow and then of both at the high flow, from use 3 on in empty hours and then of both in occupied hours; and of both with stronger ventilation, 0 without;
//!    - `b_et`: how cold it is around the ducts outside the heated volume, 0 as in the rooms and 1 as outdoors;
//!    - `epsilon_saisi`, 0 without an exchanger, and 0 declared, 1 justified or 2 certified; `theta_s_ech_rep_LIM` in °C; flag: a coil against frost (`Is_antigel`);
//!    - flag bypass, and with 1 `theta_ext_bypass_hiver`, `theta_int_bypass_hiver`, `theta_ext_bypass_ete` and `theta_int_bypass_ete`;
//!    - flag: a coil that warms the fresh air by the temperature outdoors, `winter-treatment-of-an-air-unit` (p. 381), and with 1 `T_ex_prechaud` and `T_cons_prechaud` in °C;
//!    - flag: one that cools it, `precooling-coil-of-an-air-unit` (p. 383), and with 1 `T_ex_prefroid`, `T_cons_prefroid` and `theta_dim_fr` in °C. It has no effect in the summer comfort.
//!
//! For 2, 3 and 4, `air_units.rs` (pp. 331 to 395):
//! - in 4 each terminal has `q_CH`, the flow while the unit heats or cools, `q_ZN_occ` and `q_ZN_inocc`, the fresh air that the rooms need, `Crdbnr`, 1 with a mixing box, `Cdep`, `q_rafnoc` and `A_cond_projet`;
//! - in 5 the W of the extract and of the supply fan at `q_CH`, at `q_ZN_occ`, at `q_ZN_inocc` and with stronger ventilation; then `b_et`, the exchanger and the bypass as above; flag mixing box, and with 1 flag `Type_regul_AN` optimised,
//!   `T_ENC` and `T_ENF` in °C (`fresh-air-of-an-air-handling-unit`, p. 368); flag warm coil, and with 1 its nominal supply temperature `theta_nom`, which counts for 4 only; flag cold coil, and with 1 its `theta_nom` and `theta_dim_fr`, the mean temperature of its water at design.
//!   In a unit of type 2 the two flags have what they have in a balanced unit: with 1 `T_ex_prechaud` and `T_cons_prechaud`, and with 1 `T_ex_prefroid`, `T_cons_prefroid` and `theta_dim_fr`. Its warm coil may be without pipes, and is then electric.
//!   A cold coil has no effect in the summer comfort.
//!
//! # The answer
//!
//! 1. The highest DH of all groups, and the number of its group. The text judges each group by itself: the building has no DH (`summer-degree-hours`).
//! 2. For each group: DH in °C·h; hours with people in the adaptive comfort period in which the limit is reached, and 1 and 2 K above it; flag: its tank stayed below 55 °C for more than a week, where `flat_dh.rs`
//!    gives an error unless a heat pump heats it; hours with a window open against heat, without those for fresh air of part 6; hours in which the heating may run.
//! 3. For each system, zone by zone: hours in which it runs, in which the air goes past the exchanger, and with stronger ventilation.
//! 4. For each generation of 9 the ten numbers of 7 in the answer of `flat_building_cep.rs`: kWh asked and given, hours in which something was missing, kWh lost by its tank, and whether that was cold.
//! 5. For each group the hours in which water in pipes for it was colder than -50 or warmer than 100 °C, and 0 if that never happens. The method has no limit there (p. 576, Table 95, p. 571).
//! 6. If asked, as the last numbers, every hour of the first group, `flat_dh::LOOK_DH` numbers each, then those of the next group.
//!
//! A zone may follow a set of rules of its own, with 100 and more added to its use as in `flat_building_cep.rs`. The set of the call is for what zones share. On a plant or a loop inside the heated volume the zones are not independent: its losses follow what all draw, and warm them all
//! (`recovered-losses`, reading th-c-and-th-d, and Eqs. 988 and 989, p. 666). So give all zones on it together.
//!
//! The first hour follows the rule `group-heat-balance.start-of-the-summer-year`: 19 °C and 18 °C in the mass, 19 °C in the mass of a day too, or repeated for the whole building until it ends as it began, where a zone with the other rule then begins with 19 and 18 °C. `flat_dh.rs` always repeats it.

use crate::emitters::NO_COOLING_RESTART;
use crate::air_systems::*;
use crate::air_units::{Follows, FreshControl, Handler, HandlerSide};
use crate::beside::{self, Beside, Host, Link};
use crate::buildings::Buildings;
use crate::climate::Climate;
use crate::envelope::Opaque;
use crate::fans::{FanControl, FanUse, Fans};
use crate::flat::*;
use crate::flat_building::{make_schedules, use_of_a_zone, zone, ZonePart};
use crate::flat_building_cep::{generation, sources};
use crate::flat_dh::{look_at_dh, summer_heat, LOOK_DH};
use crate::flat_plant::{emitter, fans, heaters, network};
use crate::generation::{self, Asking, Generation, GenerationYear, Outside};
use crate::openings::windows_crossed;
use crate::pipes::*;
use crate::plant::{Equipment, HousePlant, WaterSource};
use crate::room::*;
use crate::rules::*;
use crate::calendar::Hour;
use crate::schedule::{Schedule, Timetables};
use crate::seasons::Calc;
use crate::source::Source;
use crate::storage::Storage;
use crate::sunspace::{self, Lit, Sunspace};
use crate::summer::Limits;
use crate::usage::{fan_shares, of_homes, plugs, teaches};
use crate::ventilation::{duct_class, BaseFlow, Outlet};
use crate::year::*;
use crate::zones::{Ground, Walk};
use std::ops::Range;

/// Changes with every change of the layout above.
pub const VERSION: f64 = 3.0;

/// What heats the rooms and the water of a group.
#[derive(Clone, Debug)]
#[allow(clippy::large_enum_variant)]
pub enum Heaters {
    Pipes { litres: f64, taps: TapLosses, net: Option<(HeatingPipes, f64)>, by_unit: bool },
    /// The same equipment in each of so many homes.
    Own { homes: f64, equipment: Equipment },
}

impl Heaters {
    /// Temperature of the water in its hot water pipes, °C.
    fn theta(&self) -> f64 {
        match self {
            Heaters::Pipes { taps, .. } => taps.theta,
            Heaters::Own { equipment, .. } => equipment.taps.theta,
        }
    }
}

/// What the summer comfort needs of a group beside its rooms.
#[derive(Clone, Debug)]
pub struct Summer {
    pub facets: Vec<f64>,
    pub slow: [f64; 4],
    pub heat: Emitter,
    pub fans: Vec<Fans>,
    /// Air through windows in an empty and in an occupied hour, m³/h.
    pub aired: [f64; 2],
    /// Heat asked of `heaters` for each W to the rooms: that of `heat` without the part of what stands beside them.
    pub asked: f64,
    pub heaters: Heaters,
    /// Parts of the group on other generations.
    pub links: Vec<Link>,
    /// What the losses of its own equipment count for, 1 as a rule.
    pub warms: f64,
}

impl Summer {
    /// The part of the heat of the group that the warm coil of a ventilation unit is asked for. What stands beside it has the rest: `beside.rs`.
    fn of_the_unit(&self) -> f64 {
        if matches!(self.heaters, Heaters::Pipes { by_unit: true, .. }) { self.asked / self.heat.asked } else { 1.0 }
    }
}

/// Pipes for heating that several groups share: metres, W/(m·K) and the surroundings.
#[derive(Clone, Debug)]
pub struct SharedPipes {
    pub groups: Vec<usize>,
    pub inside: f64,
    pub u_inside: f64,
    pub outside: f64,
    pub u_outside: f64,
    pub b: f64,
}

impl SharedPipes {
    /// Eqs. 922 to 925 (p. 608): Wh lost inside and outside the heated volume in an hour of which the part `on` counts, with water of `mean` °C.
    #[inline]
    pub fn losses(&self, on: f64, mean: f64, theta_e: f64) -> (f64, f64) {
        let around = self.b * theta_e + (1.0 - self.b) * 20.0;
        (on * self.u_inside * self.inside * (mean - 20.0).max(0.0), on * self.u_outside * self.outside * (mean - around).max(0.0))
    }
}

/// Hot water pipes that several groups share.
#[derive(Clone, Debug)]
pub struct SharedTaps {
    pub groups: Vec<usize>,
    /// Kept warm by an electric wire, and not a loop.
    pub traced: bool,
    pub u: f64,
    pub inside: f64,
}

impl SharedTaps {
    /// Eqs. 1740 to 1763: Wh lost inside in an hour in which they are warm. `departure`: the warmest water of its groups, °C.
    pub fn loss(&self, departure: f64) -> f64 {
        self.u * self.inside * (if self.traced { departure } else { (departure + (departure - 5.0)) / 2.0 } - 20.0)
    }
}

#[derive(Clone, Debug)]
pub struct DhZone {
    pub zone: ZonePart,
    pub summer: Vec<Summer>,
    pub systems: Vec<AirSystem>,
}

#[derive(Clone, Debug)]
pub struct DhBuilding {
    pub zones: Vec<DhZone>,
    pub pipes: Vec<SharedPipes>,
    pub taps: Vec<SharedTaps>,
    pub coils: Vec<UnitPipes>,
    pub sunspaces: Vec<Sunspace>,
    pub beside: Vec<Beside>,
    pub generations: Vec<Generation>,
    pub sources: Vec<Source>,
    pub buildings: Buildings,
    /// For each group and then for each part of one on another generation the part of its floor that its heating pipes serve, `Rat_eff_ch`: `beside::floors`.
    pub floors: Vec<f64>,
}

/// Water pipes to the coils of a ventilation unit: its place among all systems, the pipes, and the outdoor temperature of the coldest day for their water.
#[derive(Clone, Debug)]
pub struct UnitPipes {
    pub system: usize,
    /// Which of `AirSystem::takes_heat` they serve. `None`: all that the unit has.
    pub only: Option<[bool; 3]>,
    pub pipes: HeatingPipes,
    pub coldest: f64,
}

impl UnitPipes {
    /// The number of the unit, and what the pipes serve: 100,000 more for the coil against frost, 200,000 for that which warms the supplied air, 400,000 for the steam, and the sum for several. Without any of these the pipes serve all that the unit has (p. 615).
    /// `systems`: what has pipes already in each system. The caller compares it with what each has once all is read, with `UnitHeat::fits`.
    pub(crate) fn read(r: &mut Reader, systems: &mut [UnitHeat]) -> R<UnitPipes> {
        let n = r.index(7 * SERVICE + systems.len().clamp(1, SERVICE) - 1)?;
        let (system, services) = (n % SERVICE, n / SERVICE);
        let only = (services > 0).then(|| [1, 2, 4].map(|bit| services & bit > 0));
        let serves = only.unwrap_or([true; 3]);
        let Some(s) = systems.get_mut(system).filter(|s| s.piped.iter().zip(serves).all(|(has, more)| !(*has && more))) else {
            return Err("building: pipes to a ventilation unit that is not there, or for a coil or a humidifier that has them already".into());
        };
        for k in 0..3 {
            s.piped[k] |= serves[k];
            s.named[k] |= only.is_some() && serves[k];
        }
        let (pipes, coldest) = network(r)?;
        Ok(UnitPipes { system, only, pipes, coldest })
    }

    /// Eqs. 939 and 940 (p. 615): what these pipes are asked for, of the heat for each of `AirSystem::takes_heat`.
    pub fn asked(&self, heat: [f64; 3]) -> f64 {
        let [frost, warm, steam] = self.only.map_or(heat, |only| [0, 1, 2].map(|k| if only[k] { heat[k] } else { 0.0 }));
        frost + (warm + steam)
    }

    /// Whether they serve the coil that warms the supplied air.
    pub fn warms(&self) -> bool {
        self.only.is_none_or(|only| only[1])
    }

    /// The water of an hour in which the coils ask for `q` Wh. The rooms count as 20 °C.
    #[inline]
    pub fn hour(&self, q: f64, theta_e: f64) -> R<Water> {
        Ok(self.pipes.hour(q, 20.0, theta_e, self.coldest))
    }
}

/// What `UnitPipes::read` adds to the number of a unit for pipes that do not serve all of it.
const SERVICE: usize = 100_000;

/// Which of `AirSystem::takes_heat` of a unit has pipes, and which of them the pipes name.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct UnitHeat {
    pub piped: [bool; 3],
    pub named: [bool; 3],
}

impl UnitHeat {
    /// The pipes name only what the unit has, and it has something for them.
    pub(crate) fn fits(&self, s: &AirSystem) -> bool {
        let takes = s.takes_heat();
        (0..3).all(|k| takes[k] || !self.named[k]) && (self.piped == [false; 3] || takes.contains(&true))
    }
}

pub(crate) fn ventilators(r: &mut Reader, usage: u8, area: f64) -> R<Vec<Fans>> {
    let l = fans(r)?;
    let sum = |used: FanUse| l.iter().filter(|f| f.used == used).map(|f| f.rooms / area).sum::<f64>();
    // The conditions of the component, pp. 994 to 998.
    if l.iter().any(|f| matches!(f.control, FanControl::Thermostat(k) | FanControl::Automatic(k, _) if k.iter().any(|x| *x < 0.0))) {
        return Err("building: a setting of the control of a ceiling fan is below 0".into());
    }
    for (used, share) in [FanUse::Night, FanUse::Day, FanUse::Both].into_iter().zip(fan_shares(usage)) {
        if sum(used) > share + 1e-9 {
            return Err(format!("building: the ceiling fans serve more than the {share} of the floor that is occupied then (Table 257)"));
        }
    }
    if sum(FanUse::Both) > 0.0 && l.iter().any(|f| f.used != FanUse::Both) {
        return Err("building: ceiling fans for day and night beside others in one group (p. 994)".into());
    }
    Ok(l)
}

fn summer(rules: &Rules, r: &mut Reader, usage: u8, g: &mut crate::flat_building::GroupPart) -> R<Summer> {
    let facets = (0..g.flat.facets.len()).map(|_| r.num()).collect::<R<Vec<_>>>()?;
    summer_factors(rules, r, &mut g.flat.windows)?;
    let slow: [f64; 4] = r.list()?;
    if slow.iter().any(|x| *x < 0.0) {
        return Err("building: a slow mass with a conductance or a capacity below 0".into());
    }
    let heat = emitter(r)?;
    let fans = ventilators(r, usage, g.flat.area)?;
    let aired = if usage > 2 { airing(&r.many(10_000, |r| r.list())?)? } else { [0.0; 2] };
    let (mut kind, mut asked, mut links) = (r.index(4)?, heat.asked, Vec::new());
    if kind == 4 {
        (links, asked) = beside::links(r, usage, &heat)?;
        kind = r.index(1)?;
    }
    if kind > 1 {
        return Err("building: what heats a group is 0, 1 or 4".into());
    }
    let heaters = if kind == 1 {
        let homes = r.index(100_000)? as f64;
        let mut equipment = heaters(rules, r, &Emitter { asked, ..heat })?;
        equipment.taps = equipment.taps.plugs(plugs(usage));
        if homes < 1.0 || homes > 1.0 && equipment.ground.as_ref().is_some_and(|g| g.floor.is_some()) {
            return Err("building: equipment for no home, or a floor that the ground cools for more than one".into());
        }
        Heaters::Own { homes, equipment }
    } else {
        let [litres, theta, inside, outside, b] = r.list()?;
        if litres < 0.0 || inside < 0.0 || outside < 0.0 {
            return Err("building: hot water below 0".into());
        }
        let by = r.index(2)?;
        Heaters::Pipes { litres, taps: TapLosses::of(theta, inside, outside, b).plugs(plugs(usage)), net: if by == 1 { Some(network(r)?) } else { None }, by_unit: by == 2 }
    };
    Ok(Summer { facets, slow, asked, heat, fans, aired, heaters, links, warms: 1.0 })
}

/// The outlets or inlets of a system in one group, the most hours a week that one of them is at its high flow, whether they have the default ducts, and the sum of their highest flows.
fn side(rules: &Rules, r: &mut Reader, usage: u8, living: f64, low: bool) -> R<(Side, f64, bool, f64)> {
    let leak = duct_class(["A", "B", "C", "default"][r.index(3)?]).ok_or("building: no such class of ducts")?;
    let project = r.flag()?;
    let share = r.num()?;
    let terminals = r.many(100_000, |r| {
        if usage > 2 {
            let [occupied, empty, reduction, excess, extra, area] = r.list()?;
            return Terminal::other(occupied, empty, reduction, excess, extra, area);
        }
        let peak = r.num()?;
        let assessed = r.flag()?;
        let [flow, manual, timed, excess, extra, area] = r.list()?;
        let base = if assessed { BaseFlow::Assessment(flow) } else { BaseFlow::Hygiene(flow) };
        Terminal::home(rules, &Outlet { peak, base, manual, timed, excess }, extra, area)
    })?;
    let building = match usage {
        1 => Building::House(living),
        2 => Building::Flats,
        _ => Building::Other,
    };
    let switched = terminals.iter().map(|t| t.switched).fold(0.0, f64::max);
    Ok((Side::new(&terminals, building, leak, project.then_some(share), low)?, switched, !project && !terminals.is_empty(), terminals.iter().map(|t| t.largest).sum()))
}

/// The outlets or inlets of a unit with coils in one group: with all its air and with the fresh air alone, and the raw flows of both, the second in an empty and in an occupied hour.
fn side_of_a_unit(r: &mut Reader) -> R<([Side; 2], f64, [f64; 2])> {
    let leak = duct_class(["A", "B", "C", "default"][r.index(3)?]).ok_or("building: no such class of ducts")?;
    let project = r.flag()?;
    let share = r.num()?;
    let (mut all, mut least) = (0.0, [0.0; 2]);
    let terminals = r.many(100_000, |r| {
        let [high, occupied, empty, reduction, excess, extra, area] = r.list()?;
        all += high;
        least = [least[0] + empty, least[1] + occupied];
        let active = Terminal::other(high, high, reduction, excess, extra, area)?;
        // Its duct is made for the highest flow.
        Ok([active, Terminal { largest: high, ..Terminal::other(occupied, empty, reduction, excess, extra, area)? }])
    })?;
    let of = |k: usize| Side::new(&terminals.iter().map(|t| t[k]).collect::<Vec<_>>(), Building::Other, leak, project.then_some(share), false);
    Ok(([of(0)?, of(1)?], all, least))
}

/// The exchanger of a unit as the list has it, with `b_et` before it.
fn unit_exchanger(r: &mut Reader) -> R<(f64, AirExchanger)> {
    let [b_et, given] = r.list()?;
    let proof = r.index(2)?;
    let coldest = r.num()?;
    let coil = r.flag()?;
    let bypass = if r.flag()? { Some(r.list()?) } else { None };
    if !(0.0..=1.0).contains(&given) || !(-10.0..=10.0).contains(&coldest) {
        return Err("building: a fan or the exchanger of a ventilation unit is not possible".into());
    }
    // Eqs. 396 to 398.
    let efficiency = [(0.8 * given).min(0.5), 0.9 * given, given][proof];
    Ok((b_et, AirExchanger { efficiency, coldest, coil, bypass }))
}

/// What prepares the air of a unit of type 1 or 2 by the temperature outdoors. `power`: the use of energy, in which its cold coil works.
fn treatment(r: &mut Reader, power: bool) -> R<Treatment> {
    let warm = if r.flag()? { Some(WarmCoil { below: r.num()?, to: r.num()? }) } else { None };
    let cold = if r.flag()? { Some(ColdCoil { above: r.num()?, to: r.num()?, water: r.num()? }) } else { None };
    if cold.is_some_and(|c| c.to < c.water + 2.0) || warm.is_some_and(|w| cold.is_some_and(|c| c.above <= w.below)) {
        return Err("building: a cold coil that cannot be as cold as it is set, or that cools while the warm one may heat".into());
    }
    Ok(Treatment { warm, precools: cold.is_some(), cold: cold.filter(|_| power), ..Default::default() })
}

/// The last list of a building, for the units that have water in their air: a humidifier for winter (`winter-treatment-of-an-air-unit`, p. 381) and evaporative cooling (`evaporative-cooler-of-an-air-unit`, pp. 375 and 384).
pub(crate) fn water_in_units(r: &mut Reader, mut systems: Vec<&mut AirSystem>) -> R<()> {
    let e = |t: &str| Err(format!("building: {t}"));
    let mut seen = vec![false; systems.len()];
    r.many(1000, |r| {
        let place = r.index(systems.len().max(1) - 1)?;
        let (winter, to, summer, base) = (r.index(2)?, r.num()?, r.index(2)?, r.num()?);
        let widths: [f64; 2] = r.list()?;
        if seen.get(place) != Some(&false) {
            return e("water in the air of a ventilation unit that is not there, or that has it already");
        }
        seen[place] = true;
        let s = &mut *systems[place];
        let follows = s.handler.as_ref().map_or(Follows::Nothing, |h| h.follows);
        let t = match (&mut s.unit, &mut s.handler) {
            (Some(u), _) => &mut u.treatment,
            (_, Some(h)) => &mut h.treatment,
            _ => return e("water in the air of an extraction"),
        };
        if winter > 0 {
            if follows != Follows::Nothing {
                return e("a humidifier for winter in a unit of type 3 or 4 (p. 380)");
            }
            if !(0.0..0.1).contains(&to) {
                return e("a humidifier for more water than the air can hold");
            }
            t.moist = Some(Moistener { steam: winter == 1, to });
        }
        if summer > 0 {
            if t.precools {
                return e("AIR-UNIT-WATER: a coil that cools the fresh air beside evaporative cooling (Eq. 388)");
            }
            if follows == Follows::Flow && !(widths[0] >= 0.0 && widths[1] >= 0.0) {
                return e("the temperatures of a unit whose flow follows them for evaporative cooling have a width below 0 (Table 61)");
            }
            t.water = Some(WaterCooler { direct: summer == 1, base, widths });
        }
        Ok(())
    })?;
    Ok(())
}

/// A unit of type 2, 3 or 4 behind its stronger ventilation. `by_unit`: whether the coils of a unit heat each group of the zone, and cool it.
fn handling_unit(r: &mut Reader, zone: &ZonePart, follows: Follows, extra: Option<Extra>, by_unit: &[[bool; 2]], power: bool) -> R<AirSystem> {
    let mut sides = Vec::new();
    let mut raw = Vec::new();
    let mut groups = r.many(1000 * zone.groups.len(), |r| {
        let group = r.index(zone.groups.len() - 1)?;
        let (extract, _, _) = side_of_a_unit(r)?;
        let (supply, all, least) = side_of_a_unit(r)?;
        let [r_extract, r_supply] = r.list()?;
        if r_extract < 0.0 || r_supply < 0.0 {
            return Err("building: ducts with a resistance below 0".into());
        }
        raw.push((all, least));
        let s = Served { group, extract: Side::default(), supply: Side::default(), h_extract: extract[0].conductance(r_extract), h_supply: supply[0].conductance(r_supply), rho: 1.2, most: all, blown: 0.0, heats: false, cools: false };
        sides.push(HandlerSide { extract, supply, least: [1.0; 2] });
        Ok(s)
    })?;
    let fans = [r.list()?, r.list()?, r.list()?, r.list()?];
    let (b_et, exchanger) = unit_exchanger(r)?;
    let mixing = if r.flag()? { Some(FreshControl { optimised: r.flag()?, least: r.num()?, all: r.num()? }) } else { None };
    if mixing.is_some() {
        // Eqs. 393, 397, 408 and 411: the least fresh air follows the flows of each group.
        for (s, (all, least)) in sides.iter_mut().zip(&raw) {
            s.least = least.map(|q| if *all == 0.0 { 1.0 } else { (q / all).min(1.0) });
        }
    }
    let (mut warm, mut cold, mut prepares) = (None, None, Treatment::default());
    if follows == Follows::Nothing {
        prepares = treatment(r, power)?;
    } else {
        warm = if r.flag()? { Some(r.num()?) } else { None };
        cold = if r.flag()? { Some(r.list()?) } else { None };
    }
    let mut before = None;
    for g in &mut groups {
        // The need of a group counts once, in the first of its sets of ducts.
        let [heats, cools] = if before.replace(g.group) == Some(g.group) { [false; 2] } else { by_unit[g.group] };
        (g.heats, g.cools) = (heats && warm.is_some(), cools && cold.is_some());
    }
    let handler = Handler::new(follows, sides, fans, b_et, exchanger, mixing, warm, cold, prepares)?;
    Ok(AirSystem { groups, extra, unit: None, handler: Some(Box::new(handler)) })
}

/// Whether each group that waits for a ventilation unit with a coil has exactly one, for heat and for cold.
pub(crate) fn served_by_units<'a>(systems: impl Iterator<Item = &'a AirSystem>, by_unit: &[[bool; 2]]) -> R<()> {
    let mut n = vec![[0; 2]; by_unit.len()];
    for g in systems.flat_map(|s| &s.groups) {
        n[g.group][0] += g.heats as u32;
        n[g.group][1] += g.cools as u32;
    }
    if n.iter().zip(by_unit).any(|(n, by)| n[0] != by[0] as u32 || n[1] != by[1] as u32) {
        return Err("building: rooms that a ventilation unit heats or cools need one unit with such a coil".into());
    }
    Ok(())
}

/// The shares of the groups of a unit in the pipes to it by their highest flows, and by what it blows into them in this hour if that is not nothing: Eqs. 941 to 948.
pub(crate) fn shares_of_a_unit(s: &AirSystem) -> impl Iterator<Item = (usize, f64, f64)> + '_ {
    let (most, blown): (f64, f64) = s.groups.iter().fold((0.0, 0.0), |a, g| (a.0 + g.most, a.1 + g.blown));
    s.groups.iter().map(move |g| (g.group, g.most / most, if blown > 0.0 { g.blown / blown } else { g.most / most }))
}

/// Electricity of a system, W: of all fans in an empty hour, in an occupied one, and while they run faster, and of the exchanger while the air goes through it.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct AirPower {
    pub fans: [f64; 2],
    pub extra: f64,
    pub exchanger: f64,
}

/// `served`: how many systems each group has, and whether one of them has the default ducts. `power`: what the use of energy needs follows, as `flat_building_cep.rs` describes it.
pub(crate) fn system(rules: &Rules, r: &mut Reader, zone: &ZonePart, served: &mut [(u32, bool)], by_unit: &[[bool; 2]], power: bool) -> R<(AirSystem, AirPower)> {
    let (mut s, used) = system_by_the_text(rules, r, zone, served, by_unit, power)?;
    if rules.extra_leaks == ExtraLeaks::Closest {
        s.leak_when_faster();
    }
    Ok((s, used))
}
/// The same without the rule for the leaks of stronger ventilation.
fn system_by_the_text(rules: &Rules, r: &mut Reader, zone: &ZonePart, served: &mut [(u32, bool)], by_unit: &[[bool; 2]], power: bool) -> R<(AirSystem, AirPower)> {
    let what = r.index(4)?;
    if what > 1 && zone.usage < 3 {
        return Err("AIR-UNIT: a unit of type 2, 3 or 4 in homes".into());
    }
    let (balanced, low) = (what == 1, r.flag()?);
    if low && (what > 0 || zone.usage > 2) {
        return Err("building: low pressure is for extraction in homes".into());
    }
    let kind = r.index(4)? as u8;
    let extra = if kind == 0 { None } else { Some(Extra::new(kind, [r.list()?, r.list()?])?) };
    if extra.is_some() && low {
        return Err("building: a system at low pressure has no stronger ventilation against heat".into());
    }
    if what > 1 {
        let s = handling_unit(r, zone, [Follows::Nothing, Follows::Temperature, Follows::Flow][what - 2], extra, by_unit, power)?;
        once(&s.groups)?;
        for g in &s.groups {
            served[g.group].0 += 1;
        }
        let used = if power { AirPower { exchanger: r.num()?, ..Default::default() } } else { AirPower::default() };
        return if used.exchanger < 0.0 { Err("building: a ventilation system with a power below 0".into()) } else { Ok((s, used)) };
    }
    let mut most: f64 = 0.0;
    let groups = r.many(1000 * zone.groups.len(), |r| {
        let group = r.index(zone.groups.len() - 1)?;
        let living = zone.groups[group].flat.reference;
        let (extract, a, default, _) = side(rules, r, zone.usage, living, low)?;
        let mut s = Served { group, extract, supply: Side::default(), h_extract: 0.0, h_supply: 0.0, rho: 1.2, most: 0.0, blown: 0.0, heats: false, cools: false };
        most = most.max(a);
        served[group].0 += 1;
        served[group].1 |= default;
        if balanced {
            let (supply, b, default, highest) = side(rules, r, zone.usage, living, false)?;
            most = most.max(b);
            served[group].1 |= default;
            let [r_extract, r_supply] = r.list()?;
            if r_extract < 0.0 || r_supply < 0.0 {
                return Err("building: ducts with a resistance below 0".into());
            }
            (s.supply, s.h_extract, s.h_supply) = (supply, extract.conductance(r_extract), supply.conductance(r_supply));
            s.most = highest;
        }
        Ok(s)
    })?;
    once(&groups)?;
    let unit = if balanced {
        let first: [f64; 2] = r.list()?;
        let second: [f64; 2] = r.list()?;
        let fans_extra: [f64; 2] = r.list()?;
        let (b_et, exchanger) = unit_exchanger(r)?;
        let treatment = treatment(r, power)?;
        if first.iter().chain(&second).chain(&fans_extra).any(|p| *p < 0.0) {
            return Err("building: a fan or the exchanger of a ventilation unit is not possible".into());
        }
        let fans = if zone.usage > 2 { [first, second] } else { [fans_of_homes(first, second, most); 2] };
        Some(Unit { fans, fans_extra, b_et, exchanger, treatment })
    } else {
        None
    };
    let mut used = AirPower::default();
    if let (true, Some(u)) = (power, &unit) {
        used = AirPower { fans: u.fans.map(|f| f[0] + f[1]), extra: u.fans_extra[0] + u.fans_extra[1], exchanger: r.num()? };
    } else if power {
        // Component `extract-fan`, Eqs. 640 to 645 and 779, and `low-pressure-extract-fan` with the same mean (pp. 397 to 408).
        let [low, high, extra] = r.list()?;
        let week = fans_of_homes([low; 2], [high; 2], most)[0];
        used = AirPower { fans: if zone.usage > 2 { [low, high] } else { [week; 2] }, extra, exchanger: 0.0 };
    }
    if used.fans.iter().chain([&used.extra, &used.exchanger]).any(|w| *w < 0.0) {
        return Err("building: a ventilation system with a power below 0".into());
    }
    Ok((AirSystem { groups, extra, unit, handler: None }, used))
}

/// Each group once, or once for each set of its ducts without another group between them.
fn once(groups: &[Served]) -> R<()> {
    if groups.is_empty() || (1..groups.len()).any(|k| groups[k - 1].group != groups[k].group && groups[..k].iter().any(|g| g.group == groups[k].group)) {
        return Err("building: a ventilation system needs groups, each of them once or with its sets of ducts behind each other".into());
    }
    Ok(())
}

/// Groups of the building, each once in the list and in `taken`.
pub(crate) fn members(r: &mut Reader, total: usize, taken: &mut [bool]) -> R<Vec<usize>> {
    let l = some_members(r, total, taken)?;
    if l.is_empty() { Err("building: shared pipes need groups".into()) } else { Ok(l) }
}

/// The same, or none.
pub(crate) fn some_members(r: &mut Reader, total: usize, taken: &mut [bool]) -> R<Vec<usize>> {
    let l = r.many(total, |r| r.index(total - 1))?;
    if l.iter().any(|k| std::mem::replace(&mut taken[*k], true)) {
        return Err("building: a group belongs to one network of each kind".into());
    }
    Ok(l)
}

/// `sets`: those that a zone can name with its use.
pub fn read(rules: &Rules, sets: &[&Rules], v: &[f64]) -> R<DhBuilding> {
    let r = &mut Reader { v, at: 0 };
    if r.num()? != VERSION {
        return Err(format!("building: this program reads layout {VERSION} for the summer comfort"));
    }
    let mut zones = r.many(1000, |r| {
        let mut all = Vec::new();
        let of_it = use_of_a_zone(rules, sets, r)?;
        let rules = of_it.2;
        let zone = zone(of_it, r, true, &mut |r, usage, g| {
            all.push(summer(rules, r, usage, g)?);
            Ok(())
        })?;
        let mut served = vec![(0, false); zone.groups.len()];
        let by_unit: Vec<[bool; 2]> = all.iter().map(|s: &Summer| [matches!(s.heaters, Heaters::Pipes { by_unit: true, .. }), false]).collect();
        let systems = r.many(1000, |r| Ok(system(rules, r, &zone, &mut served, &by_unit, false)?.0))?;
        served_by_units(systems.iter(), &by_unit)?;
        // By default each would have the ducts of all the living area.
        if zone.usage == 1 && served.iter().any(|(n, default)| *n > 1 && *default) {
            return Err("building: a group of a house with several ventilation systems needs the area of the ducts of each".into());
        }
        Ok(DhZone { zone, summer: all, systems })
    })?;
    if zones.is_empty() {
        return Err("building: there is no zone".into());
    }
    let own: Vec<&Heaters> = zones.iter().flat_map(|z| z.summer.iter().map(|s| &s.heaters)).collect();
    // The groups, and behind them their parts on other generations.
    let links: Vec<Link> = zones.iter().flat_map(|z| &z.summer).flat_map(|s| s.links.clone()).collect();
    let total = own.len() + links.len();
    let has_pipes = |k: usize| own.get(k).map_or_else(|| links[k - own.len()].net.is_some(), |h| matches!(h, Heaters::Pipes { net: Some(_), .. }));
    let mut heated = vec![false; total];
    let pipes = r.many(1000, |r| {
        let groups = members(r, total, &mut heated)?;
        if groups.iter().any(|k| !has_pipes(*k)) {
            return Err("building: shared heating pipes serve groups that have heating pipes and no heater of their own".into());
        }
        let [inside, u_inside, outside, u_outside, b] = r.list()?;
        if inside < 0.0 || u_inside < 0.0 || outside < 0.0 || u_outside < 0.0 {
            return Err("building: shared pipes with a length or a loss below 0".into());
        }
        Ok(SharedPipes { groups, inside, u_inside, outside, u_outside, b })
    })?;
    let mut watered = vec![false; total];
    let taps = r.many(1000, |r| {
        let groups = members(r, total, &mut watered)?;
        if groups.iter().any(|k| *k >= own.len() && links[k - own.len()].taps.is_none()) {
            return Err("building: a part of a group without hot water has no shared pipes for it".into());
        }
        let traced = r.flag()?;
        let [u, inside] = r.list()?;
        if u < 0.0 || inside < 0.0 { Err("building: shared pipes with a length or a loss below 0".into()) } else { Ok(SharedTaps { groups, traced, u, inside }) }
    })?;
    let mut systems = vec![UnitHeat::default(); zones.iter().map(|z| z.systems.len()).sum()];
    let coils = r.many(1000, |r| UnitPipes::read(r, &mut systems))?;
    if r.at < r.v.len() {
        water_in_units(r, zones.iter_mut().flat_map(|z| &mut z.systems).collect())?;
    }
    let sunspaces = sunspace::read(r, zones.iter_mut().map(|z| &mut z.zone).collect())?;
    let hosts = zones.iter_mut().flat_map(|z| z.summer.iter_mut().map(|s| (z.zone.usage, z.zone.set.map_or(rules, |k| sets[k]), s)));
    let hosts = hosts.map(|(usage, rules, s)| {
        let own = if let Heaters::Own { equipment, .. } = &mut s.heaters { Some(equipment) } else { None };
        Host { usage, rules, heat: &s.heat, asked: &mut s.asked, own }
    });
    let mut beside = beside::read(r, hosts.collect(), false)?;
    let own = || zones.iter().flat_map(|z| z.summer.iter().map(|s| &s.heaters));
    let piped: Vec<bool> = own().map(|h| matches!(h, Heaters::Pipes { net: Some(_), .. })).chain(links.iter().map(|l| l.net.is_some())).collect();
    let tapped: Vec<bool> = own().map(|h| !matches!(h, Heaters::Own { equipment, .. } if !matches!(equipment.water, WaterSource::Instant(_)))).chain(links.iter().map(|l| l.taps.is_some())).collect();
    let mut on = Vec::new();
    let mut generations = if r.at < r.v.len() { r.many(1000, |r| generation(r, &piped, &tapped, &mut heated, &mut watered, &mut systems, &mut on))? } else { Vec::new() };
    let sources = sources(r, &on, &zones.iter().flat_map(|z| &z.systems).collect::<Vec<_>>())?;
    if zones.iter().flat_map(|z| &z.systems).zip(&systems).any(|(s, x)| s.handler.as_ref().is_some_and(|h| h.warm.is_some()) && !x.piped[1]) {
        return Err("building: the warm coil of a ventilation unit has no pipes".into());
    }
    if zones.iter().flat_map(|z| &z.systems).zip(&systems).any(|(s, x)| !x.fits(s)) {
        return Err("building: pipes to a ventilation unit without such a warm coil".into());
    }
    let buildings = Buildings::read(r, zones.len(), generations.len(), 0)?;
    let host: Vec<usize> = (0..piped.len() - links.len()).chain(zones.iter().flat_map(|z| &z.summer).enumerate().flat_map(|(k, s)| s.links.iter().map(move |_| k))).collect();
    let units = groups_of_units(zones.iter().map(|z| (z.summer.len(), z.systems.iter().collect())));
    let alone: Vec<Option<usize>> = generations.iter().map(|g| g.only_group(&host, g.heat.iter().flat_map(|h| &h.coils).flat_map(|c| units[c.system].iter().copied()))).collect();
    beside::shares_of_losses(r, zones.iter_mut().flat_map(|z| &mut z.summer).map(|s| matches!(s.heaters, Heaters::Own { .. }).then_some(&mut s.warms)).collect(), &mut beside, &mut generations, &alone)?;
    let heats: Vec<&Summer> = zones.iter().flat_map(|z| &z.summer).collect();
    let asked = heats.iter().map(|s| s.asked / s.heat.asked).chain(heats.iter().flat_map(|s| s.links.iter().map(|l| l.asked / s.heat.asked))).collect();
    let floors = beside::floors(r, &host, asked)?;
    r.end()?;
    Ok(DhBuilding { floors, buildings, zones, pipes, taps, coils, sunspaces, beside, generations, sources })
}

/// The groups behind each ventilation unit, both counted through the building. For each zone: how many groups, and its systems.
pub(crate) fn groups_of_units<'a>(zones: impl Iterator<Item = (usize, Vec<&'a AirSystem>)>) -> Vec<Vec<usize>> {
    let (mut first, mut all) = (0, Vec::new());
    for (groups, systems) in zones {
        all.extend(systems.iter().map(|s| s.groups.iter().map(|g| first + g.group).collect::<Vec<usize>>()));
        first += groups;
    }
    all
}

/// The equipment of a group during the year.
#[allow(clippy::large_enum_variant)]
enum Running<'a> {
    Pipes { rules: &'a Rules, climate: &'a Climate, schedule: &'a Schedule, asked: f64, litres: f64, taps: TapLosses, net: Option<(HeatingPipes, f64)>, by_unit: bool, drawn: f64, water: Water, q_2nd: f64 },
    Own(HousePlant<'a>, f64),
}

impl Running<'_> {
    /// Heat for the hot water of the group in this hour with the losses in its pipes, Wh.
    fn q_2nd(&self) -> f64 {
        match self {
            Running::Own(p, homes) => p.q_2nd * homes,
            Running::Pipes { q_2nd, .. } => *q_2nd,
        }
    }
    /// The same at the taps, without these losses.
    fn at_the_taps(&self) -> f64 {
        match self {
            Running::Own(p, homes) => p.q_w_before * homes,
            Running::Pipes { drawn, .. } => *drawn,
        }
    }
}

impl Plant for Running<'_> {
    /// Only for a heat pump that takes heat from the stale air: the ventilation is in the systems of the zone.
    fn air(&mut self, i: usize, theta_i: f64, omega_i: f64, aut_ch: bool) -> Moved {
        if let Running::Own(p, _) = self {
            p.air(i, theta_i, omega_i, aut_ch);
        }
        Moved::default()
    }
    fn cool_the_floor(&mut self, i: usize, season: bool, h: &HourBalance, theta_iifr: f64) -> Result<(f64, f64), String> {
        match self {
            Running::Own(p, _) => p.cool_the_floor(i, season, h, theta_iifr),
            _ => Ok((0.0, 0.0)),
        }
    }
    fn has_pipes(&self) -> bool {
        match self {
            Running::Own(p, _) => p.has_pipes(),
            Running::Pipes { net, .. } => net.is_some(),
        }
    }
    fn tank(&self) -> [f64; 4] {
        match self {
            Running::Own(p, _) => p.tank(),
            _ => [f64::NAN; 4],
        }
    }
    fn before(&mut self) -> Given {
        match self {
            Running::Own(p, homes) => times(p.before(), *homes),
            _ => Given::default(),
        }
    }
    fn hour(&mut self, a: &Asked) -> Result<Given, String> {
        match self {
            Running::Own(p, homes) => {
                let mut one = *a;
                if *homes != 1.0 {
                    let n = &mut one.need;
                    for x in [&mut n.conv, &mut n.rad, &mut n.q_sys_ch, &mut n.q_sys_fr] {
                        *x /= *homes;
                    }
                }
                Ok(times(p.hour(&one)?, *homes))
            }
            Running::Pipes { rules, climate, schedule, asked, litres, taps, net, by_unit, drawn, water, q_2nd } => {
                let air = &climate.air[a.i];
                let theta_i = a.now.i_mean;
                // Components hot-water-needs, hot-water-pipes-of-a-group, temperatures-of-the-heating-pipes and losses-of-the-heating-pipes.
                let q_w = C_W * (40.0 - air.theta_cw) * *litres * schedule.slots[a.i].ah;
                let (lost, outside) = taps.hour(rules, q_w, *drawn, theta_i, air.t_e);
                *drawn = q_w;
                *q_2nd = q_w + lost + outside;
                let need = if a.need.q_sys_ch > 0.0 && !*by_unit { *asked * (a.need.conv + a.need.rad) } else { 0.0 };
                *water = match net {
                    Some((pipes, coldest)) => pipes.hour(need, theta_i, air.t_e, *coldest),
                    None => Water { q: need, ..Water::default() },
                };
                Ok(Given { extreme: extreme("the water of the heating", water)?, q_req_gen_ch: water.q, ..recovered(rules, water.lost_inside + 0.6 * (0.5 * water.w_pump + lost)) })
            }
        }
    }
}

pub(crate) fn times(g: Given, homes: f64) -> Given {
    if homes == 1.0 { g } else { Given { recup_conv: g.recup_conv * homes, recup_rad: g.recup_rad * homes, q_req_gen_ch: g.q_req_gen_ch * homes, q_req_gen_fr: g.q_req_gen_fr * homes, used: g.used.map(|x| x * homes), extreme: g.extreme } }
}

/// Component `recovered-losses` (pp. 1338 and 1339): half of it goes to the air of the next hour.
pub(crate) fn recovered(rules: &Rules, heat: f64) -> Given {
    let half = if rules.recovery == Recovery::ThCOnly { 0.0 } else { 0.5 * heat };
    Given { recup_conv: half, recup_rad: half, ..Default::default() }
}

/// The DH of a group and what else its year shows.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct GroupDh {
    pub dh: f64,
    pub hours: [f64; 3],
    pub cold_tank: bool,
    pub hours_open: u32,
    pub hours_of_season: u32,
    /// With water that `room::extreme` names.
    pub hours_extreme: u32,
}

#[derive(Clone, Debug, Default)]
pub struct DhOfBuilding {
    /// All groups, zone by zone.
    pub groups: Vec<GroupDh>,
    /// Hours in which each system runs, in which the air goes past its exchanger, and with stronger ventilation.
    pub systems: Vec<[u32; 3]>,
    pub generations: Vec<GenerationYear>,
    /// The state after the first hour, if only that was asked for: that of each group, its operative temperature, and the density of the air that each system blew into each of its groups.
    end: Vec<([f64; 4], f64)>,
    rho: Vec<f64>,
}

/// A generation in the year, with the groups that it heats, those whose water it makes, and all of them with those behind ventilation units. Each with its part of the floor of its network, and then of all.
struct Maker<'a> {
    run: generation::Running<'a>,
    asking: Asking,
    heated: Vec<(usize, f64)>,
    watered: Vec<(usize, f64)>,
    all: Vec<(usize, f64)>,
    coils: Vec<usize>,
}

impl<'a> Maker<'a> {
    /// `coils`: the groups behind the ventilation units whose coils it warms. `here`: whether a group is in the building where it stands.
    /// `warmed`: the floor that the heating pipes of a part serve.
    /// `parts`: for each group and then for each part of one the pipes in it, and the temperature of its hot water.
    fn new(rules: &'a Rules, g: &Generation, parts: &[(Option<HeatingPipes>, f64)], host: &[usize], coils: Vec<usize>, area: impl Fn(usize) -> f64, warmed: impl Fn(usize) -> f64, here: impl Fn(usize) -> bool) -> Self {
        let nets: Vec<HeatingPipes> = g.heated().iter().filter_map(|k| parts[*k].0).collect();
        let loops = || g.water.iter().flat_map(|w| &w.0);
        let taps: Vec<f64> = loops().map(|l| l.groups.iter().map(|k| parts[*k].1).fold(f64::MIN, f64::max)).collect();
        // Eqs. 988 and 989.
        let shares = |l: &[usize]| beside::shares_of_floor(l, host, &area);
        let mut all: Vec<usize> = g.groups(&coils).into_iter().map(|k| host[k]).filter(|k| here(*k)).collect();
        all.sort_unstable();
        all.dedup();
        Maker { run: generation::Running::new(rules, Calc::ThD, g, &nets, &taps), asking: Asking::default(), heated: g.heat.iter().flat_map(|h| &h.nets).flat_map(|n| beside::shares_of_pipes(&n.pipes.groups, host, &area, &warmed)).collect(), watered: loops().flat_map(|l| shares(&l.groups)).collect(), all: shares(&all).into_iter().map(|(k, share)| (k, share * g.warms)).collect(), coils }
    }
    /// It is on while one of the groups that it heats has a heating season (YEAR.md, the year of summer comfort).
    fn may_heat(&self, gs: &[Group], host: &[usize]) -> bool {
        self.heated.iter().map(|x| &x.0).chain(&self.coils).any(|k| gs[host[*k]].may_heat())
    }
    /// One of its heat pumps for the rooms stands on this source.
    fn stands_on(&self, source: usize) -> bool {
        self.run.g.heaters.iter().any(|h| matches!(h.0, generation::Heater::Pump(_, Some(at)) if at == source))
    }
}

/// An hour of the pipes to the coils of the unit `s`, which ask `heat` Wh for each of `AirSystem::takes_heat`, and what its groups get of it. `given` begins with the first group of its zone.
fn pipes_to_a_unit(rules: &Rules, c: &UnitPipes, s: &AirSystem, heat: [f64; 3], theta_e: f64, given: &mut [Given]) -> R<Water> {
    let w = c.hour(c.asked(heat), theta_e)?;
    let too_far = extreme("the water for a ventilation unit", &w)?;
    for (g, size, flow) in shares_of_a_unit(s) {
        let g = &mut given[g];
        g.extreme |= too_far;
        g.q_req_gen_ch += w.q * if w.runs { flow } else { size };
        warm_up(g, recovered(rules, 0.6 * size * (w.lost_inside + 0.5 * w.w_pump)));
    }
    Ok(w)
}

/// The year of all zones side by side: they touch each other only through pipes that they share. `zones.rs` has their rooms.
fn year<'a>(x: &Ground<'a>, building: &DhBuilding, warm: &[Option<Vec<bool>>], rho: &[f64], mut look: impl FnMut(usize, &Trace)) -> R<DhOfBuilding> {
    // Those of the call are for what the zones share, and the rooms of a zone have its own.
    let rules = x.rules;
    let n = x.rooms.len();
    let parts: Vec<&Summer> = building.zones.iter().flat_map(|z| &z.summer).collect();
    let mut equipment: Vec<Option<Equipment>> = parts.iter().map(|s| if let Heaters::Own { equipment, .. } = &s.heaters { Some(equipment.clone()) } else { None }).collect();
    let mut plants: Vec<Running> = equipment
        .iter_mut()
        .zip(&parts)
        .zip(x.rooms)
        .map(|((e, s), r)| match (&s.heaters, e) {
            (Heaters::Own { homes, .. }, Some(e)) => {
                let mut plant = HousePlant::new(r.rules, Calc::ThD, x.hours, r.usage.schedule, x.climate, e);
                plant.warms = s.warms;
                Running::Own(plant, *homes)
            }
            (Heaters::Pipes { litres, taps, net, by_unit }, _) => Running::Pipes { rules: r.rules, climate: x.climate, schedule: r.usage.schedule, asked: s.asked, litres: *litres, taps: *taps, net: *net, by_unit: *by_unit, drawn: 0.0, water: Water::default(), q_2nd: 0.0 },
            _ => unreachable!("equipment is cloned above"),
        })
        .collect();
    // Behind the groups come their parts on other generations. They have a place in `plants`, `given`, `waters_of` and `host`, which gives the group whose rooms they heat.
    let mut host: Vec<usize> = (0..n).collect();
    let mut waters_of: Vec<(Option<HeatingPipes>, f64)> = parts.iter().map(|s| (if let Heaters::Pipes { net: Some(net), .. } = &s.heaters { Some(net.0) } else { None }, s.heaters.theta())).collect();
    for (k, l) in parts.iter().enumerate().flat_map(|(k, s)| s.links.iter().map(move |l| (k, l))) {
        let (litres, taps) = l.taps.unwrap_or((0.0, TapLosses::of(20.0, 0.0, 0.0, 1.0)));
        host.push(k);
        waters_of.push((l.net.map(|n| n.0), taps.theta));
        plants.push(Running::Pipes { rules: x.rooms[k].rules, climate: x.climate, schedule: x.rooms[k].usage.schedule, asked: l.asked, litres, taps, net: l.net, by_unit: false, drawn: 0.0, water: Water::default(), q_2nd: 0.0 });
    }
    let (host, waters_of) = (&host, &waters_of);
    let area_of = |k: usize| x.rooms[host[k]].room.a_gr;
    // Eq. 890 (p. 593).
    let warmed_area = |k: usize| area_of(k) * building.floors[k];
    let recovered = |k: usize, heat: f64| recovered(x.rooms[host[k]].rules, heat);
    let mut systems: Vec<Vec<AirSystem>> = building.zones.iter().map(|z| z.systems.clone()).collect();
    // What the coils of each system ask, and the groups with pipes to one.
    let mut asks = vec![[0.0; 3]; systems.iter().map(Vec::len).sum()];
    let mut piped: Vec<bool> = parts.iter().map(|s| s.links.iter().any(|l| l.net.is_some())).collect();
    let places: Vec<(usize, &AirSystem)> = x.ranges.iter().zip(&systems).flat_map(|(r, l)| l.iter().map(|s| (r.start, s))).collect();
    for c in &building.coils {
        let (first, s) = places[c.system];
        s.groups.iter().for_each(|g| piped[first + g.group] = true);
    }
    let at = building.buildings.of_groups(x.ranges);
    let mut makers: Vec<Maker> = building
        .generations
        .iter()
        .zip(&building.buildings.of_generation)
        .map(|(g, stands)| {
            let coils: Vec<usize> = g.heat.iter().flat_map(|h| &h.coils).flat_map(|c| places[c.system].1.groups.iter().map(move |s| (c.system, s.group))).map(|(c, group)| places[c].0 + group).collect();
            coils.iter().for_each(|k| piped[*k] = true);
            Maker::new(rules, g, waters_of, host, coils, area_of, warmed_area, |k| at[k] == *stands)
        })
        .collect();
    let mut sources = building.sources.clone();
    // For stale air under heat pumps: the rooms at the end of the hour before, and the systems with stronger ventilation.
    let on_air = sources.iter().any(|s| s.air.is_some());
    let (mut rooms_before, mut extra_now) = (Vec::new(), vec![false; asks.len()]);
    for (g, rho) in systems.iter_mut().flatten().flat_map(|s| &mut s.groups).zip(rho) {
        g.rho = *rho;
    }
    let mut beside = building.beside.clone();
    let mut others: Vec<beside::Running> = beside.iter_mut().map(|b| beside::Running::new(x, Calc::ThD, b)).collect();
    others.iter().for_each(|o| piped[o.group] |= o.plant.has_pipes());
    let mut first: Vec<Given> = plants.iter_mut().map(|p| p.before()).collect();
    others.iter_mut().for_each(|o| warm_up(&mut first[o.group], o.before()));
    for m in &makers {
        let heat = m.run.before(x.climate.air[0].t_e);
        m.all.iter().for_each(|(k, share)| warm_up(&mut first[*k], recovered(*k, 0.6 * (share * heat))));
    }
    let mut gs: Vec<Group> = x.rooms.iter().zip(first).map(|(r, g)| Group::new(r, g)).collect();
    let mut given = vec![Given::default(); host.len()];
    let mut out = DhOfBuilding { groups: vec![GroupDh::default(); n], systems: vec![[0; 3]; systems.iter().map(Vec::len).sum()], ..Default::default() };
    let mut walk = Walk::new(x, systems);
    let mut cold = vec![0u32; n];
    let mut waters = Vec::new();
    // Eqs. 1740 to 1745: the loss of a loop is the same in every hour in which it is warm.
    let theta_of = |k: &usize| waters_of[*k].1;
    let loops: Vec<(f64, f64)> = building.taps.iter().map(|l| (l.loss(l.groups.iter().map(theta_of).fold(f64::MIN, f64::max)), l.groups.iter().map(|k| area_of(*k)).sum())).collect();

    let floors_of: Vec<_> = building.pipes.iter().map(|p| beside::shares_of_pipes(&p.groups, host, area_of, warmed_area)).collect();

    for i in 0..x.hours.len() {
        let air = &x.climate.air[i];
        for g in &mut gs {
            g.seasons(i)?;
        }
        if on_air {
            rooms_before.clear();
            rooms_before.extend(gs.iter().map(Group::air));
        }
        walk.hour(x, i, &mut gs, &mut plants, |place, a| {
            extra_now[place] = a.extra;
            for (n, yes) in out.systems[place].iter_mut().zip([a.runs, a.past, a.extra]) {
                *n += yes as u32;
            }
            asks[place] = a.heat;
        })?;
        // The equipment, whose losses warm the rooms in the next hour.
        for k in 0..host.len() {
            given[k] = plants[k].hour(gs[host[k]].asked())?;
        }
        // The generation below says what it is asked for these.
        makers.iter().flat_map(|m| &m.heated).for_each(|(k, _)| given[*k].q_req_gen_ch = 0.0);
        for (p, floors) in building.pipes.iter().zip(&floors_of) {
            // Components pipes-between-groups, losses-of-the-shared-heating-pipes and demand-of-a-group-on-the-generators.
            let mut resid = 0.0;
            waters.clear();
            for k in &p.groups {
                if let Running::Pipes { net: Some((net, _)), water, .. } = &plants[*k] {
                    resid += lowest_flow(rules, net.q_resid, water);
                    waters.push(*water);
                }
            }
            let (q, mean) = shared_pipes(&waters, resid);
            // Eq. 907: nothing flows in the shared pipes while all networks stand still.
            let on = if waters.iter().any(|w| w.runs) { waters.iter().map(|w| w.mod_losses).fold(0.0, f64::max) } else { 0.0 };
            let (inside, outside) = p.losses(on, mean, air.t_e);
            for ((k, floor), w) in floors.iter().zip(&waters) {
                given[*k].q_req_gen_ch = (q + inside + outside) * if q > 0.0 { w.q / q } else { *floor };
                warm_up(&mut given[*k], recovered(*k, 0.6 * (floor * inside)));
            }
        }
        for o in &mut others {
            o.air(i, &gs[o.group]);
            let more = o.hour(gs[o.group].asked(), [0.0, NO_COOLING_RESTART], &[])?;
            given[o.group].q_req_gen_ch += more.q_req_gen_ch;
            warm_up(&mut given[o.group], more);
        }
        // The coils of the ventilation units, and the pipes to them. Nothing cools, and the moisture stays that of the first calculation (how_to_use of `air-for-the-balance-of-water`).
        walk.coils(x, i, &mut gs, |_| [false; 2], |k| [parts[k].of_the_unit(), 1.0], false, |place, _, _, w| asks[place] = w.heat);
        for c in &building.coils {
            let (first, s) = walk.system(x, c.system);
            pipes_to_a_unit(x.rooms[first].rules, c, s, asks[c.system], air.t_e, &mut given[first..])?;
        }
        for (l, (loss, area)) in building.taps.iter().zip(&loops) {
            if l.groups.iter().any(|k| warm[host[*k]].as_ref().is_none_or(|w| w[i])) {
                for k in &l.groups {
                    warm_up(&mut given[*k], recovered(*k, 0.6 * (area_of(*k) / area * loss)));
                }
            }
        }
        // The generations, with their pipes. Without a cooler nothing else stands on a source.
        for (s, source) in sources.iter_mut().enumerate() {
            let season = makers.iter().any(|m| m.stands_on(s) && m.may_heat(&gs, host));
            source.breathes(air.t_e, &rooms_before, |place| {
                let (first, system) = walk.system(x, place);
                (first, system, x.rooms[first].usage.schedule.slots[i].i_vent > 0.0, extra_now[place])
            });
            source.begin(x.hours[i].imois as usize, [season, false])?;
        }
        for m in &mut makers {
            let a = &mut m.asking;
            a.nets.clear();
            a.nets.extend(m.heated.iter().filter_map(|(k, _)| if let Running::Pipes { water, .. } = &plants[*k] { Some(*water) } else { None }));
            a.coils.clear();
            for c in m.run.g.heat.iter().flat_map(|h| &h.coils) {
                let (first, s) = walk.system(x, c.system);
                a.coils.push(pipes_to_a_unit(x.rooms[first].rules, c, s, asks[c.system], air.t_e, &mut given[first..])?);
            }
            a.water.clear();
            a.water.extend(m.run.g.water.iter().flat_map(|w| &w.0).map(|l| (l.groups.iter().map(|k| plants[*k].q_2nd()).sum(), l.groups.iter().any(|k| warm[host[*k]].as_ref().is_none_or(|w| w[i])))));
            let outside = Outside { theta_e: air.t_e, theta_cw: air.theta_cw, hleg_deb: x.hours[i].hleg_deb };
            a.drawn.clear();
            if m.run.g.needs_the_draws() {
                let of = |k: &usize| (plants[*k].at_the_taps(), plants[*k].q_2nd(), waters_of[*k].1);
                a.drawn.extend(m.run.g.water.iter().flat_map(|w| &w.0).map(|l| generation::drawn(l.groups.iter().map(of), &outside)));
            }
            m.asking.season = m.may_heat(&gs, host);
            let o = m.run.hour(&m.asking, &outside, None, &mut sources)?;
            // Component demand-of-a-group-on-the-generators.
            let mut from = 0;
            for net in &m.run.nets {
                let waters = &m.asking.nets[from..from + net.groups];
                let all: f64 = waters.iter().map(|w| w.q).sum();
                for ((k, floor), w) in m.heated[from..].iter().zip(waters) {
                    given[*k].q_req_gen_ch += net.heat * if all > 0.0 { w.q / all } else { *floor };
                    warm_up(&mut given[*k], recovered(*k, 0.6 * (floor * net.inside)));
                }
                from += net.groups;
            }
            let of_loops = m.run.g.water.iter().flat_map(|w| &w.0).zip(&m.run.loops).flat_map(|(l, (_, y))| l.groups.iter().map(|_| y.inside));
            for ((k, floor), heat) in m.watered.iter().zip(of_loops).chain(m.all.iter().map(|x| (x, o.inside))) {
                warm_up(&mut given[*k], recovered(*k, 0.6 * (floor * heat)));
            }
        }
        for s in &mut sources {
            s.end(rules);
        }
        for k in n..host.len() {
            let more = given[k];
            given[host[k]].q_req_gen_ch += more.q_req_gen_ch;
            warm_up(&mut given[host[k]], more);
        }
        for (k, g) in gs.iter_mut().enumerate() {
            let tank = plants[k].tank();
            cold[k] = if tank[3] < 55.0 { cold[k] + 1 } else { 0 };
            out.groups[k].cold_tank |= cold[k] > 168 || matches!(&plants[k], Running::Own(p, _) if p.cold_buffer());
            out.groups[k].hours_of_season += g.may_heat() as u32;
            out.groups[k].hours_extreme += given[k].extreme as u32;
            g.end(i, given[k], plants[k].has_pipes() || piped[k], tank, &mut |t: &Trace| look(k, t))?;
        }
        if x.rooms[0].first_hour_only {
            out.end = gs.iter().map(|g| (g.out.end, g.out.end_op)).collect();
            out.rho = walk.systems.iter().flatten().flat_map(|s| &s.groups).map(|g| g.rho).collect();
            return Ok(out);
        }
    }
    for (a, g) in out.groups.iter_mut().zip(gs) {
        (a.dh, a.hours, a.hours_open) = (g.out.dh, g.out.nbh, g.out.hours_open);
    }
    others.iter().for_each(|o| out.groups[o.group].cold_tank |= o.cold_tank);
    out.generations = makers.iter().map(|m| m.run.year).collect();
    Ok(out)
}

pub(crate) fn warm_up(g: &mut Given, more: Given) {
    g.recup_conv += more.recup_conv;
    g.recup_rad += more.recup_rad;
    g.extreme |= more.extreme;
}

/// Eqs. 47 and 48: whether the hot water of a school is on, by the hour. It is off in the holidays. Nothing for another use, where it is always on.
pub(crate) fn school_days(rules: &Rules, usage: u8, t: &Timetables, hours: &[Hour]) -> Option<Vec<bool>> {
    let on = |h: &Hour| match h.m {
        // The last 25 hours, as in `schedule`.
        0 => rules.last_day == LastDay::OrdinaryForAll || t.occ.year[0][0] != 0.0,
        m => match t.occ.year[m as usize - 1][h.s as usize - 1] {
            0.5 => rules.half_week == HalfWeek::WholeWeek,
            x => x != 0.0,
        },
    };
    teaches(usage).then(|| hours.iter().map(on).collect())
}

impl Desk {
    /// The DH of every group. `look` gets the number of the group and `LOOK_DH` numbers of every hour.
    pub fn dh_of_building(&mut self, place: usize, rules: usize, b: &DhBuilding, mut look: impl FnMut(usize, &[f64; LOOK_DH])) -> R<DhOfBuilding> {
        let r = &self.rules.get(rules).ok_or("flat: no such set of rules")?.1;
        for z in &b.zones {
            let set = z.zone.rules(rules);
            make_schedules(set, &self.rules.get(set).ok_or("flat: no such set of rules")?.1, [z.zone.timetables].into_iter(), &self.timetables, &self.others, &self.hours, &mut self.schedules)?;
        }
        let rules_of = |z: &ZonePart| &self.rules[z.rules(rules)].1;
        let p = self.places.get_mut(place).and_then(Option::as_mut).ok_or("flat: no such place")?;
        let (mut sun, mut panes, mut balances, mut ranges, mut warm) = (Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new());
        for z in &b.zones {
            let r = rules_of(&z.zone);
            for (g, s) in z.zone.groups.iter().zip(&z.summer) {
                let f = &g.flat;
                sun.push(Opaque { h: f.h, a_facade: f.facade, a_roof: f.roof, phi_sh: summer_heat(r, p, &f.facets, &s.facets) });
                panes.push(p.panes_of(r, Calc::ThD, f, g.lamps.as_ref()));
            }
            balances.push(z.zone.balances(r, true)?);
            let from = ranges.last().map_or(0, |x: &Range<usize>| x.end);
            ranges.push(from..from + z.zone.groups.len());
        }
        let spaces: Vec<Lit> = b.sunspaces.iter().map(|s| Lit::new(r, Calc::ThD, p, s)).collect();
        let climate = &p.climate;
        let mut rooms = Vec::with_capacity(sun.len());
        let mut ready = sun.iter().zip(&panes);
        for (z, balances) in b.zones.iter().zip(&balances) {
            let r = rules_of(&z.zone);
            let (t, usage) = z.zone.usage(z.zone.rules(rules), &self.timetables, &self.others, &self.schedules)?;
            let holidays = school_days(r, z.zone.usage, t, &self.hours);
            for ((g, s), balance) in z.zone.groups.iter().zip(&z.summer).zip(balances) {
                let f = &g.flat;
                let (opaque, panes) = ready.next().ok_or("building: a group without its sun")?;
                let glass: f64 = f.windows.iter().map(|w| w.area).sum();
                warm.push(holidays.clone());
                rooms.push(Rooms {
                    rules: r,
                    calc: Calc::ThD,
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
                    i_clim: false,
                    crossed: windows_crossed(z.zone.usage, g.crossed),
                    httf: f.draught[(r.house_height == HouseHeight::Closest) as usize],
                    heat: s.heat,
                    cold: Emitter::BBIO,
                    fans: &s.fans,
                    local: &[],
                    coil: Coil::REFRIGERANT,
                    coolers: &[],
                    limits: Some(Limits { theta_iifr_plus: usage.theta_iifr_plus, correction: 0.0, home: of_homes(z.zone.usage) }),
                    storage: Some(Storage::of(s.slow[0], s.slow[1], s.slow[2], s.slow[3])),
                    omega_first: None,
                    start: None,
                    op_start: 19.0,
                    inner: &f.inner,
                    h_bays: f.h_bays,
                    follow: None,
                    first_hour_only: false,
                });
            }
        }
        let exchange: Vec<Exchange> = b.zones.iter().map(|z| z.zone.exchange).collect();
        let aired: Vec<[f64; 2]> = b.zones.iter().flat_map(|z| &z.summer).map(|s| s.aired).collect();
        let mut rho = vec![1.2; b.zones.iter().flat_map(|z| &z.systems).map(|s| s.groups.len()).sum()];
        let ground = |rooms: &[Rooms], rho: &[f64], look: &mut dyn FnMut(usize, &Trace)| year(&Ground { rules: r, hours: &self.hours, climate, rooms, ranges: &ranges, exchange: &exchange, aired: &aired, spaces: &spaces }, b, &warm, rho, look);
        if rooms.iter().any(|x| x.rules.summer_start == SummerStart::Steady) {
            // The first hour is repeated until it ends as it began.
            let mut state = vec![([19.0, 19.0, 18.0, climate.air[0].we], 19.0); rooms.len()];
            for _ in 0..20_000 {
                for (x, s) in rooms.iter_mut().zip(&state) {
                    (x.start, x.op_start, x.first_hour_only) = (Some(s.0), s.1, true);
                }
                let a = ground(&rooms, &rho, &mut |_, _| {})?;
                let change = a.end.iter().zip(&state).flat_map(|(a, b)| a.0.iter().zip(&b.0)).chain(a.rho.iter().zip(&rho)).map(|(a, b)| (a - b).abs()).fold(0.0, f64::max);
                (state, rho) = (a.end, a.rho);
                if change < 1e-13 {
                    break;
                }
            }
            for (x, s) in rooms.iter_mut().zip(&state) {
                (x.start, x.op_start, x.first_hour_only) = (Some(s.0), s.1, false);
                // A zone with another rule only took part for what it shares.
                if x.rules.summer_start != SummerStart::Steady {
                    (x.start, x.op_start) = (None, 19.0);
                }
            }
            let of_zones = b.zones.iter().flat_map(|z| z.systems.iter().flat_map(move |s| s.groups.iter().map(move |_| &z.zone)));
            rho.iter_mut().zip(of_zones).filter(|(_, z)| rules_of(z).summer_start != SummerStart::Steady).for_each(|(rho, _)| *rho = 1.2);
        }
        ground(&rooms, &rho, &mut |k, t| look(k, &look_at_dh(rooms[k].rules, t)))
    }

    /// The same with the numbers described above, in and out. `follow` is there for the form of the other ways in and must be empty.
    pub fn building_dh(&mut self, place: usize, rules: usize, v: &[f64], follow: &[f64], every_hour: bool) -> R<Vec<f64>> {
        if !follow.is_empty() {
            return Err("building: it cannot follow another calculation".into());
        }
        let sets: Vec<&Rules> = self.rules.iter().map(|x| &x.1).collect();
        let b = read(sets.get(rules).ok_or("flat: no such set of rules")?, &sets, v)?;
        let mut hours = vec![Vec::new(); b.zones.iter().map(|z| z.summer.len()).sum()];
        let a = self.dh_of_building(place, rules, &b, |k, h| {
            if every_hour {
                hours[k].extend_from_slice(h);
            }
        })?;
        let highest = (0..a.groups.len()).fold(0, |best, k| if a.groups[k].dh > a.groups[best].dh { k } else { best });
        let mut out = vec![a.groups[highest].dh, highest as f64];
        for g in &a.groups {
            out.extend([g.dh, g.hours[0], g.hours[1], g.hours[2], g.cold_tank as u8 as f64, g.hours_open as f64, g.hours_of_season as f64]);
        }
        out.extend(a.systems.iter().flatten().map(|n| *n as f64));
        out.extend(a.generations.iter().flat_map(|g| g.numbers()));
        out.extend(a.groups.iter().map(|g| g.hours_extreme as f64));
        out.extend(hours.into_iter().flatten());
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::air_systems::{Served, Side};
    use crate::pipes::{FlowMode, Pump, Regulation};

    /// Two hours of pipes to the coils of ventilation units (Eqs. 941 to 948 and 968 to 971, pp. 615 to 620), worked out by hand: 0.5 m³/h of water leave at 50 °C and cool by q / (998 · 4.18 / 3.6 · 0.5) K. 12 m with 0.2 W/(m·K) lose heat to 20 °C and 8 m with 0.3 W/(m·K) to 5 °C.
    /// One unit for two groups divides one network, and two units for one group have a network each.
    #[test]
    fn pipes_to_the_coils_of_units() {
        let pipes = HeatingPipes {
            departure: 50.0, ret: 40.0, drop: 10.0, flow: FlowMode::Continuous, regulation: Regulation::ConstantDeparture, pump: Pump::ConstantSpeed, pump_power: 40.0, q_nom: 0.5, q_resid: 0.0,
            departure_min: 20.0, outdoor_limit: 20.0, inside: 12.0, u_inside: 0.2, outside: 8.0, u_outside: 0.3, b: 1.0,
        };
        let c = UnitPipes { system: 0, only: None, pipes, coldest: -5.0 };
        let unit = |flows: &[(f64, f64)]| {
            let served = |(group, &(most, blown)): (usize, &(f64, f64))| Served { group, extract: Side::default(), supply: Side::default(), h_extract: 0.0, h_supply: 0.0, rho: 1.2, most, blown, heats: true, cools: false };
            AirSystem { groups: flows.iter().enumerate().map(served).collect(), extra: None, unit: None, handler: None }
        };
        let near = |a: f64, b: f64| assert!((a - b).abs() < 2e-6, "{a} {b}");
        let warms = |g: &Given| {
            near(g.recup_conv, g.recup_rad);
            g.recup_conv + g.recup_rad
        };
        let rules = Rules::default();
        let mut two = [Given::default(); 2];
        let w = pipes_to_a_unit(&rules, &c, &unit(&[(600.0, 300.0), (200.0, 200.0)]), [0.0, 1500.0, 0.0], 5.0, &mut two).unwrap();
        for (a, b) in [(w.ret, 47.415295), (w.lost_inside, 68.898354), (w.lost_outside, 104.898354), (w.w_pump, 40.0), (w.q, 1673.796708), (two[0].q_req_gen_ch, 1004.278025), (two[1].q_req_gen_ch, 669.518683), (warms(&two[0]), 40.004259), (warms(&two[1]), 13.334753)] {
            near(a, b);
        }
        // Only for the coil against frost, which asks for the same 1500 Wh: that in front of the rooms and the steam ask others for theirs (Eq. 939).
        let frost = UnitPipes { only: Some([true, false, false]), ..c.clone() };
        let y = pipes_to_a_unit(&rules, &frost, &unit(&[(600.0, 300.0), (200.0, 200.0)]), [1500.0, 700.0, 90.0], 5.0, &mut [Given::default(); 2]).unwrap();
        assert_eq!((y.q, y.ret), (w.q, w.ret));
        assert_eq!([None, Some([false, true, true])].map(|only| UnitPipes { only, ..c.clone() }.asked([1500.0, 700.0, 90.0])), [2290.0, 790.0]);
        let mut one = [Given::default()];
        let [a, b] = [900.0, 600.0].map(|q| pipes_to_a_unit(&rules, &c, &unit(&[(400.0, 300.0)]), [0.0, q, 0.0], 5.0, &mut one).unwrap());
        for (a, b) in [(a.ret, 48.449177), (b.ret, 48.966118), (a.lost_inside + b.lost_inside, 140.898354), (a.lost_outside + b.lost_outside, 212.898354), (a.q, 1076.278025), (one[0].q_req_gen_ch, 1853.796708), (warms(&one[0]), 108.539012)] {
            near(a, b);
        }
    }
}
