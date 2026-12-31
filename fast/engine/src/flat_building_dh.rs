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
//!
//! A boiler or a tank for several groups must stand outside the heated volume, and is then left out: none of its heat reaches the rooms, and the season only looks at the heat
//! that is asked of it. One that stands inside is not calculated.
//!
//! A zone: the first seven items of a zone in `flat_building.rs`, from its use to its list of groups, and then the list of its ventilation systems.
//!
//! A group: the items 1 to 4 of a group in `flat_building.rs`, where supply, extract and start have no effect. In item 4 each kind of rooms has seven more numbers behind its three, the lamps
//! of the project (`rooms-and-lamps-of-other-uses`): `P_ecl_tot_projet` and `P_ecl_aux_projet` in W/m², `Gest_ecl_projet` 0 to 4, `Grad_ecl_projet` 0 to 4, `Fr_Grad_ecl_projet` 0 to 2,
//! `Ei_proj` in lx and `Eff_ecl_immo_projet` in W/m² for each lux. The last two count only in the offices of use 3. Then, without a number of elements before it:
//! 1. For each facet: the m² that take the sunlight in the adaptive comfort period, area times `S_f_e_k`, or length times `S_f_e_l`. As in `flat_dh.rs`.
//! 2. For each window ten numbers: `Sw1`, `Sw2`, `Sw3`, `Tli` and `Tlid` with the shutter open, and the same with it closed, under summer conditions (`_e`).
//! 3. The slow masses, `long-heat-storage` (p. 313): conductances of that of two weeks and that of a year in W/K, `1 / (1/(9.1 A_ms) - 1/(9.1 A_mq))` with the areas of the whole group or 0
//!    if that is not above 0, and what they hold more than the mass of a day and than that of two weeks, J/K: `(C_ms - C_mq) A_gr` and `(C_ma - C_ms) A_gr`, with the C for 1 m² in J/K.
//! 4. The emitter, `equivalent-emitter-of-a-group` (pp. 524 to 530): `P_em_eq_ch`, `P_sd_eq_ch`, `delta_vs_eq_ch`, `delta_vt_eq_ch`, the part of it by a detector of presence, and the heat asked for each W to the rooms.
//! 5. The list of types of ceiling fans, `ceiling-fans` (p. 990): number of fans, area of their rooms in m², use (0 night, 1 day, 2 both), control (0 by hand, 1 thermostat, 2 automatic), `Dtheta_op_1` to `_3` in K, not below 0,
//!    `theta_op_dec_br_p_aut` in °C, W of one fan and its proof (0 certified, 1 justified, 2 declared), m³/h of one fan and its proof. As in `flat_dh.rs`.
//! 6. Only from use 3 on: the list of rooms that people air by opening windows because no system does, `airing-flow-outside-homes` (p. 331): `q_fournir_occ`, `q_extraire_occ`, `q_fournir_inocc`, `q_extraire_inocc`.
//! 7. What heats the rooms and the water. First its kind.
//!    - 0: pipes only. Litres of water at 40 °C a week for the whole group; temperature of the water in its hot water pipes `theta_2nd_e`; what these lose inside and outside in the first hour of a draw in W/K,
//!      `1.163 · 1000 · V · n` with their content V in m³ and the number of plugs n of Table 279 (p. 1072: 3 in homes and schools, 2 in offices, canteens and sports halls), and `b_therm` around those outside (`hot-water-pipes-of-a-group`, pp. 1070 to 1073); flag heating pipes, and with 1 the numbers of `flat_plant::network`:
//!      flow (0 continuous, 1 intermittent, 2 variable), regulation (0 constant departure, 1 constant return, 2 outdoor temperature), pump (0 none, 1 constant speed, 2 constant pressure, 3 reduced pressure),
//!      departure, return and drop at design, lowest departure, outdoor temperature at which it is reached, temperature of the coldest day (°C, K), design flow and lowest flow in m³/h, W of the pump, metres and
//!      W/(m·K) inside, the same outside, and `b_therm` there. Without heating pipes the heaters lose nothing, such as electric ones.
//!    - 1: equipment of the group alone. A number n of equal homes, 1 for an office, and then the equipment of one of them as `flat_plant::heaters` reads it: what `flat_dh.rs` takes for a house, from the flag of the ground heat exchanger to the heaters.
//!      Its hot water pipes have the losses of the n plugs above, and not always of 3.
//!      Each of the n homes gets the same part of the heat, and gives off the same.
//!
//! A ventilation system serves groups of its zone. A unit for several zones is given in each zone with its part of the power of the fans by floor area (p. 321, reading unit-for-several-zones).
//! A system without fans is not here, and a fan that only blows air in is one with a unit and no outlets.
//! 1. Flag: a balanced unit, which also blows air in. 0 for extraction alone.
//! 2. Flag: extraction at low pressure (Table 60, p. 340). Only for extraction in homes.
//! 3. Stronger ventilation against heat, `Is_rafnoc` of `extra-ventilation` (p. 462): 0 none, 1 to 4. With 1 to 4 twelve numbers, first those of the cooling season: `hleg_deb`, `hleg_fin`, `theta_sd_dec`,
//!    `theta_sd_arr`, `Dtheta_lim` and `theta_ext`, and then those outside it. Give the first six twice for 1 and 3. It counts in the summer comfort only here, and not in `flat_dh.rs`.
//! 4. The list of its groups. For each its place in the zone, its outlets, and with a unit its inlets, the resistance in m²·K/W around the extract ducts and that around the supply ducts, `R_rep` and `R_sou`.
//!    Outlets or inlets:
//!    - airtightness of the ducts: 0 to 2 for the classes A to C, 3 for the default (Table 59, p. 339);
//!    - flag: the project gives the ducts, and then their share in the heated volume `Ratfuitevc_projet`, 0 with the default. A house with several systems in a group needs them;
//!    - the list of terminals. In homes: high flow `conv_pointe`; flag 0 normal flow `q_base_hygiene` or 1 mean flow `Qvarep_spec` of an assessment, and that flow; `n_manual`; `n_timed`; `Cdep`, 1.3, 1.15 or of the assessment.
//!      From use 3 on: `q_spec_occ`, `q_spec_inocc`, `Crdbnr` (Table 57, p. 335: 1 none, 0.9 presence, 0.8 count or CO2), `Cdep`. Then for both `q_spec_rafnoc`, 0 without stronger ventilation, and `A_cond_projet` in m², 0 with the default.
//! 5. Only with a unit:
//!    - W of the extract and of the supply fan: in homes at the normal flow and then of both at the high flow, from use 3 on in empty hours and then of both in occupied hours; and of both with stronger ventilation, 0 without;
//!    - `b_et`: how cold it is around the ducts outside the heated volume, 0 as in the rooms and 1 as outdoors;
//!    - `epsilon_saisi`, 0 without an exchanger, and 0 declared, 1 justified or 2 certified; `theta_s_ech_rep_LIM` in °C; flag: a coil against frost (`Is_antigel`);
//!    - flag bypass, and with 1 `theta_ext_bypass_hiver`, `theta_int_bypass_hiver`, `theta_ext_bypass_ete` and `theta_int_bypass_ete`.
//!
//! # The answer
//!
//! 1. The highest DH of all groups, and the number of its group. The text judges each group by itself: the building has no DH (`summer-degree-hours`).
//! 2. For each group: DH in °C·h; hours with people in the adaptive comfort period in which the limit is reached, and 1 and 2 K above it; flag: its tank stayed below 55 °C for more than a week, where `flat_dh.rs`
//!    gives an error unless a heat pump heats it; hours with a window open against heat, without those for fresh air of part 6; hours in which the heating may run.
//! 3. For each system, zone by zone: hours in which it runs, in which the air goes past the exchanger, and with stronger ventilation.
//! 4. If asked, every hour of the first group, `flat_dh::LOOK_DH` numbers each, then those of the next group.
//!
//! The first hour follows the rule `group-heat-balance.start-of-the-summer-year`: 19 °C and 18 °C in the mass, or repeated for the whole building until it ends as it began. `flat_dh.rs` always repeats it.

use crate::air::*;
use crate::air_systems::*;
use crate::calendar::Hour;
use crate::climate::Climate;
use crate::envelope::Opaque;
use crate::fans::{FanControl, FanUse, Fans};
use crate::flat::*;
use crate::flat_building::{make_schedules, zone, ZonePart};
use crate::flat_dh::{look_at_dh, summer_heat, LOOK_DH};
use crate::flat_plant::{emitter, fans, heaters, network};
use crate::openings::windows_crossed;
use crate::pipes::*;
use crate::plant::{Equipment, HousePlant};
use crate::room::*;
use crate::rules::*;
use crate::schedule::Schedule;
use crate::seasons::Calc;
use crate::storage::Storage;
use crate::summer::Limits;
use crate::usage::{fan_shares, of_homes, plugs, teaches};
use crate::ventilation::{duct_class, BaseFlow, Outlet};
use crate::year::*;
use std::ops::Range;

/// Changes with every change of the layout above.
pub const VERSION: f64 = 1.0;

/// What heats the rooms and the water of a group.
#[derive(Clone, Debug)]
#[allow(clippy::large_enum_variant)]
pub enum Heaters {
    Pipes { litres: f64, taps: TapLosses, net: Option<(HeatingPipes, f64)> },
    /// The same equipment in each of so many homes.
    Own { homes: f64, equipment: Equipment },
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
    pub heaters: Heaters,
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
}

fn ventilators(r: &mut Reader, usage: u8, area: f64) -> R<Vec<Fans>> {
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
    for w in &mut g.flat.windows {
        w.sp[1] = factors(r)?;
        w.ap[1] = factors(r)?;
    }
    let slow: [f64; 4] = r.list()?;
    if slow.iter().any(|x| *x < 0.0) {
        return Err("building: a slow mass with a conductance or a capacity below 0".into());
    }
    let heat = emitter(r)?;
    let fans = ventilators(r, usage, g.flat.area)?;
    let aired = if usage > 2 { airing(&r.many(10_000, |r| r.list())?)? } else { [0.0; 2] };
    let heaters = if r.flag()? {
        let homes = r.index(100_000)? as f64;
        let mut equipment = heaters(rules, r, &heat)?;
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
        Heaters::Pipes { litres, taps: TapLosses::of(theta, inside, outside, b).plugs(plugs(usage)), net: if r.flag()? { Some(network(r)?) } else { None } }
    };
    Ok(Summer { facets, slow, heat, fans, aired, heaters })
}

/// The outlets or inlets of a system in one group, the most hours a week that one of them is at its high flow, and whether they have the default ducts.
fn side(rules: &Rules, r: &mut Reader, usage: u8, living: f64, low: bool) -> R<(Side, f64, bool)> {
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
    Ok((Side::new(&terminals, building, leak, project.then_some(share), low)?, switched, !project && !terminals.is_empty()))
}

/// `served`: how many systems each group has, and whether one of them has the default ducts.
fn system(rules: &Rules, r: &mut Reader, zone: &ZonePart, served: &mut [(u32, bool)]) -> R<AirSystem> {
    let (balanced, low) = (r.flag()?, r.flag()?);
    if low && (balanced || zone.usage > 2) {
        return Err("building: low pressure is for extraction in homes".into());
    }
    let kind = r.index(4)? as u8;
    let extra = if kind == 0 { None } else { Some(Extra::new(kind, [r.list()?, r.list()?])?) };
    if extra.is_some() && low {
        return Err("building: a system at low pressure has no stronger ventilation against heat".into());
    }
    let mut most: f64 = 0.0;
    let groups = r.many(zone.groups.len(), |r| {
        let group = r.index(zone.groups.len() - 1)?;
        let living = zone.groups[group].flat.reference;
        let (extract, a, default) = side(rules, r, zone.usage, living, low)?;
        let mut s = Served { group, extract, supply: Side::default(), h_extract: 0.0, h_supply: 0.0, rho: 1.2 };
        most = most.max(a);
        served[group].0 += 1;
        served[group].1 |= default;
        if balanced {
            let (supply, b, default) = side(rules, r, zone.usage, living, false)?;
            most = most.max(b);
            served[group].1 |= default;
            let [r_extract, r_supply] = r.list()?;
            if r_extract < 0.0 || r_supply < 0.0 {
                return Err("building: ducts with a resistance below 0".into());
            }
            (s.supply, s.h_extract, s.h_supply) = (supply, extract.conductance(r_extract), supply.conductance(r_supply));
        }
        Ok(s)
    })?;
    if groups.is_empty() || (1..groups.len()).any(|k| groups[..k].iter().any(|g| g.group == groups[k].group)) {
        return Err("building: a ventilation system needs groups, each of them once".into());
    }
    let unit = if balanced {
        let first: [f64; 2] = r.list()?;
        let second: [f64; 2] = r.list()?;
        let fans_extra: [f64; 2] = r.list()?;
        let [b_et, given] = r.list()?;
        let proof = r.index(2)?;
        let coldest = r.num()?;
        let coil = r.flag()?;
        let bypass = if r.flag()? { Some(r.list()?) } else { None };
        if first.iter().chain(&second).chain(&fans_extra).any(|p| *p < 0.0) || !(0.0..=1.0).contains(&given) || !(-10.0..=10.0).contains(&coldest) {
            return Err("building: a fan or the exchanger of a ventilation unit is not possible".into());
        }
        // Eqs. 396 to 398.
        let efficiency = [(0.8 * given).min(0.5), 0.9 * given, given][proof];
        let fans = if zone.usage > 2 { [first, second] } else { [fans_of_homes(first, second, most); 2] };
        Some(Unit { fans, fans_extra, b_et, exchanger: AirExchanger { efficiency, coldest, coil, bypass } })
    } else {
        None
    };
    Ok(AirSystem { groups, extra, unit })
}

/// Groups of the building, each once in the list and in `taken`.
fn members(r: &mut Reader, total: usize, taken: &mut [bool]) -> R<Vec<usize>> {
    let l = r.many(total, |r| r.index(total - 1))?;
    if l.is_empty() || l.iter().any(|k| std::mem::replace(&mut taken[*k], true)) {
        return Err("building: shared pipes need groups, and a group belongs to one network of each kind".into());
    }
    Ok(l)
}

pub fn read(rules: &Rules, v: &[f64]) -> R<DhBuilding> {
    let r = &mut Reader { v, at: 0 };
    if r.num()? != VERSION {
        return Err(format!("building: this program reads layout {VERSION} for the summer comfort"));
    }
    let zones = r.many(1000, |r| {
        let mut all = Vec::new();
        let zone = zone(r, true, &mut |r, usage, g| {
            all.push(summer(rules, r, usage, g)?);
            Ok(())
        })?;
        let mut served = vec![(0, false); zone.groups.len()];
        let systems = r.many(1000, |r| system(rules, r, &zone, &mut served))?;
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
    let mut taken = vec![false; own.len()];
    let pipes = r.many(1000, |r| {
        let groups = members(r, own.len(), &mut taken)?;
        if groups.iter().any(|k| !matches!(own[*k], Heaters::Pipes { net: Some(_), .. })) {
            return Err("building: shared heating pipes serve groups that have heating pipes and no heater of their own".into());
        }
        let [inside, u_inside, outside, u_outside, b] = r.list()?;
        if inside < 0.0 || u_inside < 0.0 || outside < 0.0 || u_outside < 0.0 {
            return Err("building: shared pipes with a length or a loss below 0".into());
        }
        Ok(SharedPipes { groups, inside, u_inside, outside, u_outside, b })
    })?;
    let mut taken = vec![false; own.len()];
    let taps = r.many(1000, |r| {
        let groups = members(r, own.len(), &mut taken)?;
        let traced = r.flag()?;
        let [u, inside] = r.list()?;
        if u < 0.0 || inside < 0.0 { Err("building: shared pipes with a length or a loss below 0".into()) } else { Ok(SharedTaps { groups, traced, u, inside }) }
    })?;
    r.end()?;
    Ok(DhBuilding { zones, pipes, taps })
}

/// The equipment of a group during the year.
#[allow(clippy::large_enum_variant)]
enum Running<'a> {
    Pipes { rules: &'a Rules, climate: &'a Climate, schedule: &'a Schedule, asked: f64, litres: f64, taps: TapLosses, net: Option<(HeatingPipes, f64)>, drawn: f64, water: Water },
    Own(HousePlant<'a>, f64),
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
            Running::Pipes { rules, climate, schedule, asked, litres, taps, net, drawn, water } => {
                let air = &climate.air[a.i];
                let theta_i = a.now.i_mean;
                // Components hot-water-needs, hot-water-pipes-of-a-group, temperatures-of-the-heating-pipes and losses-of-the-heating-pipes.
                let q_w = C_W * (40.0 - air.theta_cw) * *litres * schedule.slots[a.i].ah;
                let (lost, _) = taps.hour(rules, q_w, *drawn, theta_i, air.t_e);
                *drawn = q_w;
                let need = if a.need.q_sys_ch > 0.0 { *asked * (a.need.conv + a.need.rad) } else { 0.0 };
                *water = match net {
                    Some((pipes, coldest)) => pipes.hour(need, theta_i, air.t_e, *coldest),
                    None => Water { q: need, ..Water::default() },
                };
                possible("the water of the heating", water.departure)?;
                possible("the water of the heating", water.ret)?;
                Ok(Given { q_req_gen_ch: water.q, ..recovered(rules, water.lost_inside + 0.6 * (0.5 * water.w_pump + lost)) })
            }
        }
    }
}

fn times(g: Given, homes: f64) -> Given {
    if homes == 1.0 { g } else { Given { recup_conv: g.recup_conv * homes, recup_rad: g.recup_rad * homes, q_req_gen_ch: g.q_req_gen_ch * homes, q_req_gen_fr: g.q_req_gen_fr * homes, used: g.used.map(|x| x * homes) } }
}

/// Component `recovered-losses` (pp. 1338 and 1339): half of it goes to the air of the next hour.
fn recovered(rules: &Rules, heat: f64) -> Given {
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
}

#[derive(Clone, Debug, Default)]
pub struct DhOfBuilding {
    /// All groups, zone by zone.
    pub groups: Vec<GroupDh>,
    /// Hours in which each system runs, in which the air goes past its exchanger, and with stronger ventilation.
    pub systems: Vec<[u32; 3]>,
    /// The state after the first hour, if only that was asked for: that of each group, its operative temperature, and the density of the air that each system blew into each of its groups.
    end: Vec<([f64; 4], f64)>,
    rho: Vec<f64>,
}

/// What does not change during the year.
struct Ground<'a> {
    rules: &'a Rules,
    hours: &'a [Hour],
    climate: &'a Climate,
    building: &'a DhBuilding,
    rooms: &'a [Rooms<'a>],
    /// The groups of each zone.
    ranges: &'a [Range<usize>],
    /// The hot water of the zone of each group is on, by the hour: not in the holidays of schools (Eq. 47, p. 62).
    warm: &'a [Option<Vec<bool>>],
}

/// The year of all zones side by side: they touch each other only through pipes that they share. An hour has the order of YEAR.md, and that of p. 134 for the hall.
fn year(x: &Ground, rho: &[f64], mut look: impl FnMut(usize, &Trace)) -> R<DhOfBuilding> {
    let (rules, building) = (x.rules, x.building);
    let n = x.rooms.len();
    let parts: Vec<&Summer> = building.zones.iter().flat_map(|z| &z.summer).collect();
    let mut equipment: Vec<Option<Equipment>> = parts.iter().map(|s| if let Heaters::Own { equipment, .. } = &s.heaters { Some(equipment.clone()) } else { None }).collect();
    let mut plants: Vec<Running> = equipment
        .iter_mut()
        .zip(&parts)
        .zip(x.rooms)
        .map(|((e, s), r)| match (&s.heaters, e) {
            (Heaters::Own { homes, .. }, Some(e)) => Running::Own(HousePlant::new(rules, Calc::ThD, x.hours, r.usage.schedule, x.climate, e), *homes),
            (Heaters::Pipes { litres, taps, net }, _) => Running::Pipes { rules, climate: x.climate, schedule: r.usage.schedule, asked: s.heat.asked, litres: *litres, taps: *taps, net: *net, drawn: 0.0, water: Water::default() },
            _ => unreachable!("equipment is cloned above"),
        })
        .collect();
    let mut systems: Vec<Vec<AirSystem>> = building.zones.iter().map(|z| z.systems.clone()).collect();
    for (g, rho) in systems.iter_mut().flatten().flat_map(|s| &mut s.groups).zip(rho) {
        g.rho = *rho;
    }
    let mut gs: Vec<Group> = x.rooms.iter().zip(&mut plants).map(|(r, p)| Group::new(r, p.before())).collect();
    let mut guess = vec![FIRST_PRESSURE; n];
    let mut moved = vec![Moved::default(); n];
    let mut given = vec![Given::default(); n];
    let mut before: Vec<Before> = Vec::with_capacity(n);
    let (mut states, mut flows, mut hall) = (Vec::with_capacity(n), Vec::with_capacity(n), Vec::with_capacity(n));
    let mut out = DhOfBuilding { groups: vec![GroupDh::default(); n], systems: vec![[0; 3]; systems.iter().map(Vec::len).sum()], ..Default::default() };
    let mut cold = vec![0u32; n];
    let mut waters = Vec::new();
    // Eqs. 1740 to 1745: the loss of a loop is the same in every hour in which it is warm.
    let theta_of = |k: &usize| match &parts[*k].heaters {
        Heaters::Pipes { taps, .. } => taps.theta,
        Heaters::Own { equipment, .. } => equipment.taps.theta,
    };
    let loops: Vec<(f64, f64)> = building.taps.iter().map(|l| (l.loss(l.groups.iter().map(theta_of).fold(f64::MIN, f64::max)), l.groups.iter().map(|k| x.rooms[*k].room.a_gr).sum())).collect();

    for (i, h) in x.hours.iter().enumerate() {
        let air = &x.climate.air[i];
        let mut place = 0;
        for (z, range) in x.ranges.iter().enumerate() {
            let slot = &x.rooms[range.start].usage.schedule.slots[i];
            before.clear();
            for k in range.clone() {
                gs[k].seasons(i)?;
                gs[k].begin(i);
                let (theta_i, omega) = gs[k].air();
                plants[k].air(i, theta_i, omega, gs[k].may_heat());
                before.push(Before { theta_i, omega, operative: gs[k].operative(), cooling_season: gs[k].cooling_season() });
                let through = parts[k].aired[(slot.i_vent > 0.0) as usize];
                moved[k] = Moved { q_aeration: if through > 0.0 { aired(through, air) } else { 0.0 }, ..Default::default() };
            }
            // The ventilation of the project. A unit has its heating season if one of its groups has: `season-of-a-network`.
            for s in &mut systems[z] {
                let season = s.groups.iter().any(|g| gs[range.start + g.group].may_heat());
                let a = s.hour(rules, air, h.hleg_deb, slot.i_vent > 0.0, season, &before, &mut moved[range.clone()]);
                for (n, yes) in out.systems[place].iter_mut().zip([a.runs, a.past, a.extra]) {
                    *n += yes as u32;
                }
                place += 1;
            }
            states.clear();
            states.extend(range.clone().map(|k| (&x.rooms[k].balance, before[k - range.start].theta_i, before[k - range.start].omega, moved[k].q_souffle + moved[k].q_repris)));
            if building.zones[z].zone.shares_air {
                zone_air_balance(&states, air.t_e, air.we, air.wind, guess[range.start], &mut flows, &mut hall);
                guess[range.start] = flows[0].p_ib;
            } else {
                flows.clear();
                hall.clear();
                for (s, guess) in states.iter().zip(&mut guess[range.clone()]) {
                    let f = s.0.solve(air.t_e, air.we, air.wind, s.1, s.2, s.3, *guess);
                    *guess = f.p_ib;
                    flows.push(f);
                    hall.push(0.0);
                }
            }
            for k in range.clone() {
                if hall[k - range.start] <= NO_FLOW {
                    gs[k].temperatures(i, &mut plants[k], moved[k], flows[k - range.start], None)?;
                }
            }
            if hall.iter().any(|q| *q > NO_FLOW) {
                let mix = imaginary_hall(range.clone().map(|k| (hall[k - range.start], gs[k].asked().now.i_end, before[k - range.start].omega)));
                for k in range.clone() {
                    let q = hall[k - range.start];
                    if q > NO_FLOW {
                        gs[k].temperatures(i, &mut plants[k], moved[k], flows[k - range.start], mix.map(|(theta, omega)| Arrival { q, theta, omega }))?;
                    }
                }
            }
        }
        // The equipment, whose losses warm the rooms in the next hour.
        for k in 0..n {
            given[k] = plants[k].hour(gs[k].asked())?;
        }
        for p in &building.pipes {
            // Components pipes-between-groups, losses-of-the-shared-heating-pipes and demand-of-a-group-on-the-generators.
            let (mut resid, mut area) = (0.0, 0.0);
            waters.clear();
            for k in &p.groups {
                if let Running::Pipes { net: Some((net, _)), water, .. } = &plants[*k] {
                    resid += net.q_resid;
                    area += x.rooms[*k].room.a_gr;
                    waters.push(*water);
                }
            }
            let (q, mean) = shared_pipes(&waters, resid);
            // Eq. 907: nothing flows in the shared pipes while all networks stand still.
            let on = if waters.iter().any(|w| w.runs) { waters.iter().map(|w| w.mod_losses).fold(0.0, f64::max) } else { 0.0 };
            let (inside, outside) = p.losses(on, mean, air.t_e);
            for (k, w) in p.groups.iter().zip(&waters) {
                let floor = x.rooms[*k].room.a_gr / area;
                given[*k].q_req_gen_ch = (q + inside + outside) * if q > 0.0 { w.q / q } else { floor };
                warm_up(&mut given[*k], recovered(rules, 0.6 * (floor * inside)));
            }
        }
        for (l, (loss, area)) in building.taps.iter().zip(&loops) {
            if l.groups.iter().any(|k| x.warm[*k].as_ref().is_none_or(|w| w[i])) {
                for k in &l.groups {
                    warm_up(&mut given[*k], recovered(rules, 0.6 * (x.rooms[*k].room.a_gr / area * loss)));
                }
            }
        }
        for (k, g) in gs.iter_mut().enumerate() {
            let tank = plants[k].tank();
            cold[k] = if tank[3] < 55.0 { cold[k] + 1 } else { 0 };
            out.groups[k].cold_tank |= cold[k] > 168;
            out.groups[k].hours_of_season += g.may_heat() as u32;
            g.end(i, given[k], plants[k].has_pipes(), tank, &mut |t: &Trace| look(k, t))?;
        }
        if x.rooms[0].first_hour_only {
            out.end = gs.iter().map(|g| (g.out.end, g.out.end_op)).collect();
            out.rho = systems.iter().flatten().flat_map(|s| &s.groups).map(|g| g.rho).collect();
            return Ok(out);
        }
    }
    for (a, g) in out.groups.iter_mut().zip(gs) {
        (a.dh, a.hours, a.hours_open) = (g.out.dh, g.out.nbh, g.out.hours_open);
    }
    Ok(out)
}

fn warm_up(g: &mut Given, more: Given) {
    g.recup_conv += more.recup_conv;
    g.recup_rad += more.recup_rad;
}

impl Desk {
    /// The DH of every group. `look` gets the number of the group and `LOOK_DH` numbers of every hour.
    pub fn dh_of_building(&mut self, place: usize, rules: usize, b: &DhBuilding, mut look: impl FnMut(usize, &[f64; LOOK_DH])) -> R<DhOfBuilding> {
        let r = &self.rules.get(rules).ok_or("flat: no such set of rules")?.1;
        make_schedules(rules, r, b.zones.iter().map(|z| z.zone.timetables), &self.timetables, &self.others, &self.hours, &mut self.schedules)?;
        let p = self.places.get_mut(place).and_then(Option::as_mut).ok_or("flat: no such place")?;
        let (mut sun, mut panes, mut balances, mut ranges, mut warm) = (Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new());
        for z in &b.zones {
            for (g, s) in z.zone.groups.iter().zip(&z.summer) {
                let f = &g.flat;
                sun.push(Opaque { h: f.h, a_facade: f.facade, a_roof: f.roof, phi_sh: summer_heat(r, p, &f.facets, &s.facets) });
                panes.push(p.panes_of(r, Calc::ThD, f, g.lamps.as_ref()));
            }
            balances.push(z.zone.balances(r, true)?);
            let from = ranges.last().map_or(0, |x: &Range<usize>| x.end);
            ranges.push(from..from + z.zone.groups.len());
        }
        let climate = &p.climate;
        let mut rooms = Vec::with_capacity(sun.len());
        let mut ready = sun.iter().zip(&panes);
        for (z, balances) in b.zones.iter().zip(&balances) {
            let (t, usage) = z.zone.usage(rules, &self.timetables, &self.others, &self.schedules)?;
            // Eqs. 47 and 48: 0 in the holidays of a school.
            let holidays = teaches(z.zone.usage).then(|| self.hours.iter().map(|h| if h.m == 0 { true } else { t.occ.year[h.m as usize - 1][h.s as usize - 1] != 0.0 }).collect::<Vec<bool>>());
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
        let mut rho = vec![1.2; b.zones.iter().flat_map(|z| &z.systems).map(|s| s.groups.len()).sum()];
        let ground = |rooms: &[Rooms], rho: &[f64], look: &mut dyn FnMut(usize, &Trace)| year(&Ground { rules: r, hours: &self.hours, climate, building: b, rooms, ranges: &ranges, warm: &warm }, rho, look);
        if r.summer_start == SummerStart::Steady {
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
            }
        }
        ground(&rooms, &rho, &mut |k, t| look(k, &look_at_dh(r, t)))
    }

    /// The same with the numbers described above, in and out. `follow` is there for the form of the other ways in and must be empty.
    pub fn building_dh(&mut self, place: usize, rules: usize, v: &[f64], follow: &[f64], every_hour: bool) -> R<Vec<f64>> {
        if !follow.is_empty() {
            return Err("building: it cannot follow another calculation".into());
        }
        let b = read(&self.rules.get(rules).ok_or("flat: no such set of rules")?.1, v)?;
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
        out.extend(hours.into_iter().flatten());
        Ok(out)
    }
}
