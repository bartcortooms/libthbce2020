//! The ventilation of a zone with several groups or of another use than homes, as it is installed: for the summer comfort.
//! - `ventilation-flows-outside-homes` (pp. 331 to 341, 465 and 468), and the flows of a dwelling in `extract-ventilation-of-a-dwelling` and
//!   `balanced-ventilation-flows` (pp. 327 to 341), with `ducts-for-extra-ventilation` (p. 465).
//! - `extra-ventilation` (pp. 461 to 468): stronger ventilation against heat.
//! - A balanced unit for one or more groups: `flows-of-a-balanced-ventilation-unit` (pp. 343 to 372), `stale-air-of-an-air-unit` (pp. 360 and 371 to 375),
//!   `exchanger-of-an-air-unit` (pp. 360, 361, 377 to 380 and 469), `supply-fan-of-an-air-unit` (p. 380) and `supply-ducts-of-an-air-unit` (pp. 155 and 385).
//! - `airing-flow-outside-homes` (pp. 331 to 341) with `ventilation-by-opening-windows` (pp. 156, 430 and 431).
//!
//! `balanced.rs` has the unit of one home with constant flows. All flows here are positive, those out of the rooms too, but for `Moved`.
//! `air_units.rs` has the units whose coils heat or cool the rooms. Not here: humidifiers, ground ducts, and ventilation without fans.

use crate::air::rho_moist;
use crate::air_units::{After, Handler, Worked};
use crate::balanced::Bypass;
use crate::climate::Air;
use crate::rules::*;
use crate::ventilation::{rho_room, Outlet};
use crate::year::Moved;

type R<T> = Result<T, String>;
const C_PA: f64 = 1006.0;
/// Share of the power of a fan that warms the air.
const FAN_HEAT: f64 = 0.8;
/// m² of duct for each m³/h, but for houses.
const DUCT_BY_FLOW: f64 = 0.05;

/// An outlet or an inlet.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Terminal {
    /// Mean flow with the excess Cdep in an hour that counts as empty and in one that counts as occupied, m³/h.
    pub flows: [f64; 2],
    /// Its high flow, or that of occupied hours, before any reduction and excess.
    pub largest: f64,
    /// While the system runs faster against heat (`q_spec_rafnoc`).
    pub extra: f64,
    /// Outer area of its duct in the project, m².
    pub area: f64,
    /// Hours a week at the high flow. 0 but in homes.
    pub switched: f64,
}

impl Terminal {
    /// In a home, where people switch it: Eqs. 387 to 390 and 403.
    pub fn home(rules: &Rules, o: &Outlet, extra: f64, area: f64) -> R<Terminal> {
        let (mean, switched) = o.mean(rules)?;
        Terminal { flows: [mean; 2], largest: o.peak, extra, area, switched }.checked()
    }

    /// In another use: Eqs. 383 to 386, 400 to 402, 412 and 413. `reduction`: Crdbnr of Table 57 (p. 335), which holds in occupied hours only.
    pub fn other(occupied: f64, empty: f64, reduction: f64, excess: f64, extra: f64, area: f64) -> R<Terminal> {
        if !(occupied >= 0.0 && empty >= 0.0 && excess >= 0.0 && (0.0..=1.0).contains(&reduction)) {
            return Err("ventilation: a flow, a reduction or an excess of an outlet or inlet is not possible".into());
        }
        Terminal { flows: [excess * empty, excess * (reduction * occupied)], largest: occupied, extra, area, switched: 0.0 }.checked()
    }

    fn checked(self) -> R<Terminal> {
        if self.extra >= 0.0 && self.area >= 0.0 { Ok(self) } else { Err("ventilation: a flow against heat or the area of a duct is negative".into()) }
    }
}

/// What Table 60 (p. 340) decides by the use.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Building {
    /// With the living area that these ducts serve, m².
    House(f64),
    Flats,
    Other,
}

/// The outlets or the inlets of a system in one group, with their ducts: `q_spec`, `q_cond`, `A_cond` and `Ratfuitevc`.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Side {
    /// m³/h through the terminals and the leaks of all their ducts, empty and occupied.
    pub flows: [f64; 2],
    pub leaks: [f64; 2],
    pub extra: f64,
    /// m² of duct, and the share of it in the heated volume.
    pub area: f64,
    pub inside: f64,
}

impl Side {
    /// `leak`: Table 59, m³/(s·m²) at 1 Pa. `inside`: the share in the heated volume, if the project gives the ducts. `low`: an extraction at low pressure.
    pub fn new(terminals: &[Terminal], building: Building, leak: f64, inside: Option<f64>, low: bool) -> R<Side> {
        if inside.is_some_and(|x| !(0.0..=1.0).contains(&x)) {
            return Err("ventilation: the share of the ducts inside is not between 0 and 1".into());
        }
        let (usual, pressure) = match building {
            Building::House(_) => (0.25, 80.0),
            Building::Flats => (0.5, 160.0),
            Building::Other => (0.75, 250.0),
        };
        let pressure: f64 = if low { 20.0 } else { pressure };
        let by_flow = |t: &Terminal| t.largest.max(t.extra) * DUCT_BY_FLOW;
        // Eqs. 421 to 425, 760 and 761. The text has no area by flow for a house.
        let area = match (building, inside) {
            (Building::House(living), None) => 0.05 * living,
            (Building::House(_), Some(_)) => terminals.iter().map(|t| t.area).sum(),
            (_, None) => terminals.iter().map(by_flow).sum(),
            (_, Some(_)) => terminals.iter().map(|t| if t.extra <= t.largest { t.area } else { by_flow(t) }).sum(),
        };
        let flows = [0, 1].map(|k| terminals.iter().map(|t| t.flows[k]).sum::<f64>());
        // Eqs. 419 and 420. An hour without flow has no pressure in the ducts.
        let leaks = flows.map(|q| if q == 0.0 { 0.0 } else { 3600.0 * leak * area * pressure.powf(0.667) });
        Ok(Side { flows, leaks, extra: terminals.iter().map(|t| t.extra).sum(), area, inside: inside.unwrap_or(usual) })
    }

    /// Eqs. 428 to 431 and 775: m³/h out of or into the rooms, and through the fan.
    #[inline]
    pub fn hour(&self, occupied: bool, extra: bool) -> (f64, f64) {
        let q = if extra { self.extra } else { self.flows[occupied as usize] };
        let leaks = self.leaks[occupied as usize];
        (q + self.inside * leaks, q + leaks)
    }

    /// W/K of the ducts outside the heated volume, with a resistance around them in m²·K/W (Eq. 395).
    pub fn conductance(&self, resistance: f64) -> f64 {
        (1.0 - self.inside) * self.area / (resistance + 0.02)
    }
}

/// When a system runs faster against heat: `extra-ventilation`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Extra {
    /// `Is_rafnoc`, 1 to 4: at night in summer, at night all year, day and night in summer, day and night all year.
    pub kind: u8,
    /// First in the cooling season and then outside it: legal time at the start of the first and of the last hour, start and stop temperature of the
    /// rooms in °C, by how many K the air outdoors must be cooler, and the coldest air outdoors in °C.
    pub settings: [[f64; 6]; 2],
    /// The rooms asked for it in the hour before.
    pub called: bool,
}

impl Extra {
    pub fn new(kind: u8, settings: [[f64; 6]; 2]) -> R<Extra> {
        let hour = |x: f64| x.fract() == 0.0 && (0.0..=23.0).contains(&x);
        let ok = settings.iter().all(|s| hour(s[0]) && hour(s[1]) && s[2..].iter().all(|x| (-20.0..=50.0).contains(x)));
        if ok && (1..=4).contains(&kind) { Ok(Extra { kind, settings, called: false }) } else { Err("ventilation: a setting of the stronger ventilation is outside Table 75 (p. 463)".into()) }
    }

    /// `season`: all groups are in their cooling season. `rooms`: operative temperature of the coldest and of the warmest group at the end of the hour before.
    #[inline]
    pub fn hour(&mut self, hleg_deb: u8, theta_an: f64, season: bool, rooms: (f64, f64)) -> bool {
        let all_year = self.kind == 2 || self.kind == 4;
        let [from, to, start, stop, cooler, coldest] = self.settings[(all_year && !season) as usize];
        let h = hleg_deb as f64;
        let time = self.kind >= 3 || if to >= from { h >= from && h <= to } else { h >= from || h <= to };
        self.called = rooms.0 >= stop && (rooms.1 >= start || self.called);
        (all_year || season) && time && theta_an >= coldest && theta_an <= rooms.1 - cooler && self.called
    }
}

/// The exchanger of a unit, described by its efficiency.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct AirExchanger {
    /// The efficiency that counts (Eqs. 396 to 398), 0 without an exchanger.
    pub efficiency: f64,
    /// The coldest stale air behind it, °C, and whether a coil warms the fresh air against frost.
    pub coldest: f64,
    pub coil: bool,
    pub bypass: Option<Bypass>,
}

/// What the exchanger does in an hour.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Exchanged {
    /// The fresh air goes past it.
    pub past: bool,
    pub efficiency: f64,
    /// Fresh air behind the coil, and behind the exchanger, °C.
    pub warmed: f64,
    pub fresh: f64,
}

impl AirExchanger {
    /// `stale`: temperature in front of the exchanger, of the rooms for the bypass, and kg/s. `fresh`: temperature and kg/s.
    #[inline]
    pub fn hour(&self, rules: &Rules, (theta_s, theta_rooms, q_s): (f64, f64, f64), (theta_an, q_n): (f64, f64), aut_ch: bool, extra: bool) -> Exchanged {
        // Eqs. 492 to 495 and 776.
        let past = extra || self.bypass.is_some_and(|b| {
            let (outdoor, indoor) = if aut_ch { (b[0], b[1]) } else { (b[2], b[3]) };
            theta_an < theta_rooms && theta_an > outdoor && theta_rooms > indoor
        });
        let mut e = if past || q_s == 0.0 || q_n == 0.0 { 0.0 } else { self.efficiency };
        let mut warmed = theta_an;
        if e > 0.0 {
            let ratio = if rules.unequal_flows == UnequalFlows::AsPrinted { 1.0 } else { q_s / q_n };
            if rules.unequal_flows == UnequalFlows::WithLimit {
                e = e.min(ratio);
            }
            // Eqs. 506 to 511.
            let least = theta_s + (self.coldest - theta_s) * ratio / e;
            if self.coil && aut_ch {
                warmed = theta_an.max(least);
            } else if theta_an < least {
                let stops = match rules.exchanger_frost {
                    ExchangerFrost::Stops => true,
                    ExchangerFrost::Never => false,
                    ExchangerFrost::HeatingSeason => aut_ch,
                    ExchangerFrost::WithBypass => self.bypass.is_some(),
                };
                if stops {
                    e = 0.0;
                }
            }
        }
        Exchanged { past, efficiency: e, warmed, fresh: warmed + e * (theta_s - warmed) }
    }
}

/// A balanced unit of type 1: it blows in fresh air alone.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Unit {
    /// W of the extract and of the supply fan in an hour that counts as empty and in one that counts as occupied, and while it runs faster.
    pub fans: [[f64; 2]; 2],
    pub fans_extra: [f64; 2],
    /// How cold it is around the ducts outside the heated volume: 0 as in the rooms, 1 as outdoors.
    pub b_et: f64,
    pub exchanger: AirExchanger,
    pub treatment: Treatment,
}

/// What stands behind the supply fan of a unit that does not follow the needs of the rooms, type 1 or 2.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Treatment {
    pub warm: Option<WarmCoil>,
    /// Only in the energy calculation.
    pub cold: Option<ColdCoil>,
}

/// The air behind it with its moisture, and the heat and the cold that its coils give, Wh, both above 0.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Treated {
    pub t: f64,
    pub omega: f64,
    pub heat: f64,
    pub cold: f64,
}

impl Treatment {
    /// `q` kg/s of air behind the fan. `season`: that of the heating, and whether something may cool a group of the unit. Not for an hour of stronger ventilation, in which all of it rests (Eq. 778, p. 469).
    #[inline]
    pub fn hour(&self, (t, omega): (f64, f64), q: f64, t_e: f64, season: [bool; 2]) -> Treated {
        let mut y = Treated { t, omega, ..Default::default() };
        if let Some(c) = self.warm.filter(|c| season[0] && t_e < c.below) {
            (y.t, y.heat) = c.hour(y.t, q);
        }
        // Component cooling-season-of-an-air-unit, for a unit with cooled groups.
        if let Some(c) = self.cold.filter(|c| season[1] && t_e > c.above) {
            (y.t, y.omega, y.cold) = c.hour((y.t, y.omega), q);
        }
        y
    }
}

/// The preheating coil of `winter-treatment-of-an-air-unit` (pp. 380 and 381), behind the supply fan: it warms the air to `to` °C while it is colder outdoors than `below`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WarmCoil {
    pub below: f64,
    pub to: f64,
}

impl WarmCoil {
    /// The air behind it, and its heat in Wh.
    pub fn hour(&self, t: f64, q: f64) -> (f64, f64) {
        let to = self.to.max(t);
        (to, C_PA * q * (to - t))
    }
}

/// Component `precooling-coil-of-an-air-unit` (pp. 383 and 384): it cools the air to `to` °C while it is warmer outdoors than `above`. `water`: mean temperature of its water at design.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ColdCoil {
    pub above: f64,
    pub to: f64,
    pub water: f64,
}

impl ColdCoil {
    /// Temperature and moisture of the air behind it, and its cold in Wh, above 0.
    pub fn hour(&self, (t, omega): (f64, f64), q: f64) -> (f64, f64, f64) {
        let (to, less) = (self.to.min(t), dried(self.to, t, omega, self.water));
        (to, omega + less, q * (C_PA * (t - to) - L_V * less))
    }
}

/// Eqs. 540 to 542 and 606 to 608: how much moister air of `t` °C becomes, 0 or below, if a coil brings it to `to`. The coil is 2 K warmer than its water, and a part of the air passes it by.
pub(crate) fn dried(to: f64, t: f64, omega: f64, water: f64) -> f64 {
    let cold = water + 2.0;
    let by = if t > cold { ((to - cold) / (t - cold)).min(1.0) } else { 1.0 };
    (1e-3 * (18.8161 - 4110.34 / (cold + 235.0)).exp() - omega).min(0.0) * (1.0 - by)
}
pub(crate) const L_V: f64 = 2_501_000.0;

/// The fans of a home, by their power at the normal and at the high flow, extract first: Eqs. 390 to 394. `switched`: hours a week at the high flow.
pub fn fans_of_homes(normal: [f64; 2], high: [f64; 2], switched: f64) -> [f64; 2] {
    [0, 1].map(|k| ((168.0 - switched) * normal[k] + switched * high[k]) / 168.0)
}

/// What a system does in one group.
#[derive(Clone, Copy, Debug)]
pub struct Served {
    /// Place of the group in its zone.
    pub group: usize,
    pub extract: Side,
    pub supply: Side,
    /// W/K of the ducts outside the heated volume.
    pub h_extract: f64,
    pub h_supply: f64,
    /// Density of the air blown in during the hour before, kg/m³. The first value is 1.2.
    pub rho: f64,
    /// Sum of the highest flows of its inlets without stronger ventilation, and the flow of this hour, m³/h: the share of the group in the pipes to the coils (Eqs. 941 to 948, pp. 615 and 616).
    pub most: f64,
    pub blown: f64,
    /// The coils of this unit heat its rooms, and cool them.
    pub heats: bool,
    pub cools: bool,
}

/// The rooms of a group at the end of the hour before.
#[derive(Clone, Copy, Debug)]
pub struct Before {
    pub theta_i: f64,
    pub omega: f64,
    pub operative: f64,
    pub cooling_season: bool,
    /// Something cools it, and may run.
    pub cools: bool,
    /// Its heating or its cooling starts again after an absence (Eq. 848, p. 561). Only for groups that such a unit serves.
    pub restarts: bool,
}

/// What a system did in an hour.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct SystemHour {
    /// Air is blown in or drawn out.
    pub runs: bool,
    /// The fresh air goes past the exchanger.
    pub past: bool,
    /// The ventilation runs faster against heat.
    pub extra: bool,
    /// Heat for the coils in front of the exchanger and behind the fan, Wh. For a unit of `air_units.rs` only that against frost, of the first calculation.
    pub heat: f64,
    /// Cold for the coil behind the fan, above 0.
    pub cold: f64,
}

/// Ventilation with fans for some groups of one zone. Without a `unit` it only draws air out.
#[derive(Clone, Debug)]
pub struct AirSystem {
    pub groups: Vec<Served>,
    pub extra: Option<Extra>,
    pub unit: Option<Unit>,
    /// A unit with coils, in place of `unit`.
    pub handler: Option<Box<Handler>>,
}

/// Eqs. 412 and 564.
pub(crate) fn rho_dry(theta: f64) -> f64 {
    1.2 * 293.0 / (273.0 + theta)
}

/// How much of the difference with its surroundings the air in a duct loses.
#[inline]
fn lost(h: f64, q: f64) -> f64 {
    1.0 - (-h / (C_PA * q)).exp()
}

/// Component `stale-air-of-an-air-unit`: the air of all groups in front of the exchanger and that of the rooms for the bypass, °C, and its flow in kg/s. `groups`: kg/s out of
/// the rooms and through the fan, air temperature, that around the ducts, and W/K of the ducts. `fan` in W.
#[inline]
pub fn stale_air_of_a_unit(groups: impl Iterator<Item = (f64, f64, f64, f64, f64)>, fan: f64) -> (f64, f64, f64) {
    let (mut q, mut sum, mut rooms, mut n, mut plain, mut plain_rooms) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
    for (spec, cond, theta_i, around, h) in groups {
        let t = if cond == 0.0 {
            theta_i
        } else {
            let mixed = (spec * theta_i + (cond - spec) * around) / cond;
            mixed - (mixed - around) * lost(h, cond)
        };
        q += cond;
        sum += cond * t;
        rooms += cond * theta_i;
        n += 1.0;
        plain += t;
        plain_rooms += theta_i;
    }
    let (t, rooms) = if q == 0.0 { (plain / n, plain_rooms / n) } else { (sum / q, rooms / q) };
    (if q < 1e-6 { t } else { t + FAN_HEAT * fan / (C_PA * q) }, rooms, q)
}

/// Components `supply-fan-of-an-air-unit` and `supply-ducts-of-an-air-unit`: fresh air of `t` °C behind a fan of `fan` W that moves `q` kg/s.
#[inline]
pub fn behind_the_fan(t: f64, fan: f64, q: f64) -> f64 {
    t + if q >= 1e-6 { FAN_HEAT * fan / (C_PA * q) } else { 0.0 }
}

/// The air at the end of a supply duct, °C, and its density as the next hour counts it.
#[inline]
pub fn behind_the_duct(t: f64, around: f64, h: f64, q: f64) -> (f64, f64) {
    let t = if q == 0.0 { t } else { t - (t - around) * lost(h, q) };
    (t, rho_dry(t))
}

impl AirSystem {
    /// The coils behind the supply fan of a unit of type 1 or 2.
    pub fn treatment(&self) -> Treatment {
        self.handler.as_ref().map(|h| h.treatment).or(self.unit.map(|u| u.treatment)).unwrap_or_default()
    }

    /// The air of an hour, added to `moved` for the groups of the zone. `occupied`: `I_vent` is above 0. `aut_ch`: a group of the unit is in its heating season.
    #[inline]
    pub fn hour(&mut self, rules: &Rules, air: &Air, hleg_deb: u8, occupied: bool, aut_ch: bool, rooms: &[Before], moved: &mut [Moved]) -> SystemHour {
        let extra = match &mut self.extra {
            None => false,
            Some(x) => {
                let (mut season, mut range) = (true, (f64::INFINITY, f64::NEG_INFINITY));
                for g in &self.groups {
                    let r = &rooms[g.group];
                    season &= r.cooling_season;
                    range = (range.0.min(r.operative), range.1.max(r.operative));
                }
                x.hour(hleg_deb, air.t_e, season, range)
            }
        };
        if let Some(h) = &mut self.handler {
            return h.hour(rules, air, occupied, aut_ch, extra, &mut self.groups, rooms, moved);
        }
        let mut runs = false;
        for g in &self.groups {
            let r = &rooms[g.group];
            let (q, _) = g.extract.hour(occupied, extra);
            runs |= q > 0.0;
            moved[g.group].q_repris -= rho_room(r.theta_i, r.omega) * q / 3600.0;
        }
        let Some(u) = &self.unit else { return SystemHour { runs, extra, ..Default::default() } };
        let [fan_extract, fan_supply] = if extra { u.fans_extra } else { u.fans[occupied as usize] };
        let around = |theta_i: f64| (1.0 - u.b_et) * theta_i + u.b_et * air.t_e;
        let stale = stale_air_of_a_unit(
            self.groups.iter().map(|g| {
                let theta_i = rooms[g.group].theta_i;
                let rho = rho_dry(theta_i) / 3600.0;
                let (spec, cond) = g.extract.hour(occupied, extra);
                (rho * spec, rho * cond, theta_i, around(theta_i), g.h_extract)
            }),
            fan_extract,
        );
        let fresh: f64 = self.groups.iter().map(|g| g.rho * g.supply.hour(occupied, extra).1 / 3600.0).sum();
        let x = u.exchanger.hour(rules, stale, (air.t_e, fresh), aut_ch, extra);
        let mut y = Treated { t: behind_the_fan(x.fresh, fan_supply, fresh), omega: air.we, ..Default::default() };
        if !extra {
            y = u.treatment.hour((y.t, y.omega), fresh, air.t_e, [aut_ch, self.groups.iter().any(|g| rooms[g.group].cools)]);
        }
        let heat = C_PA * fresh * (x.warmed - air.t_e) + y.heat;
        for g in &mut self.groups {
            let (spec, cond) = g.supply.hour(occupied, extra);
            g.blown = spec;
            let t;
            (t, g.rho) = behind_the_duct(y.t, around(rooms[g.group].theta_i), g.h_supply, g.rho * cond / 3600.0);
            let q = rho_moist(t, y.omega) * spec / 3600.0;
            if q > 0.0 {
                runs = true;
                moved[g.group].blow(q, t, y.omega);
            }
        }
        SystemHour { runs, past: x.past, extra, heat, cold: y.cold }
    }

    /// The second calculation of a unit with coils: see `Handler::coils`.
    #[allow(clippy::too_many_arguments)]
    pub fn coils(&mut self, rules: &Rules, air: &Air, occupied: bool, aut: [bool; 2], left: [bool; 2], rooms: &[After], more: &mut Vec<[f64; 2]>) -> Option<Worked> {
        let h = self.handler.as_mut()?;
        Some(h.coils(rules, air, occupied, aut, left, &mut self.groups, rooms, more))
    }
}

/// Component `airing-flow-outside-homes`: m³/h that enter through the windows in an empty and in an occupied hour. For each room: fresh air to supply and stale air
/// to draw out while the building is in use, and the same while it is empty. A room that must lose more than it gets counts for nothing (reading rooms-that-must-lose-air).
pub fn airing(rooms: &[[f64; 4]]) -> R<[f64; 2]> {
    if rooms.iter().flatten().any(|q| !(*q >= 0.0)) {
        return Err("ventilation: a flow of a room that is aired by hand is negative".into());
    }
    let all = |supply: usize| rooms.iter().map(|q| if q[supply] >= q[supply + 1] { 1.7 * q[supply] } else { 0.0 }).sum();
    Ok([all(2), all(0)])
}

/// Component `ventilation-by-opening-windows`: the same in kg/s of outdoor air.
#[inline]
pub fn aired(q: f64, air: &Air) -> f64 {
    rho_moist(air.t_e, air.we) * q / 3600.0
}
