//! The ventilation of a zone with several groups or of another use than homes, as it is installed: for the summer comfort.
//! - `ventilation-flows-outside-homes` (pp. 331 to 341, 465 and 468), and the flows of a dwelling in `extract-ventilation-of-a-dwelling` and
//!   `balanced-ventilation-flows` (pp. 327 to 341), with `ducts-for-extra-ventilation` (p. 465).
//! - `extra-ventilation` (pp. 461 to 468): stronger ventilation against heat.
//! - A balanced unit for one or more groups: `flows-of-a-balanced-ventilation-unit` (pp. 343 to 372), `stale-air-of-an-air-unit` (pp. 360 and 371 to 375),
//!   `exchanger-of-an-air-unit` (pp. 360, 361, 377 to 380 and 469), `supply-fan-of-an-air-unit` (p. 380) and `supply-ducts-of-an-air-unit` (pp. 155 and 385).
//! - `airing-flow-outside-homes` (pp. 331 to 341) with `ventilation-by-opening-windows` (pp. 156, 430 and 431).
//!
//! `balanced.rs` has the unit of one home with constant flows. All flows here are positive, those out of the rooms too, but for `Moved`.
//! `air_units.rs` has the units whose coils heat or cool the rooms. Not here: ground ducts, and ventilation without fans.

use crate::air::{density, supply_density};
use crate::air_units::{After, Handler, Worked};
use crate::balanced::Bypass;
use crate::climate::Air;
use crate::rules::*;
use crate::ventilation::Outlet;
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
    /// What the ducts lose at the pressure of Table 60, m³/h, and whether they also do so against heat where the usual flow of the hour is 0.
    pub leak: f64,
    pub leaks_when_faster: bool,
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
        let leak = 3600.0 * leak * area * pressure.powf(0.667);
        let leaks = flows.map(|q| if q == 0.0 { 0.0 } else { leak });
        Ok(Side { flows, leaks, leak, leaks_when_faster: false, extra: terminals.iter().map(|t| t.extra).sum(), area, inside: inside.unwrap_or(usual) })
    }

    /// Eqs. 428 to 431 and 775: m³/h out of or into the rooms, and through the fan. By the text the leaks of an hour with stronger ventilation are those of its usual flow.
    /// With the rule `DUCTS_LEAK_IN_EXTRA_VENTILATION` the stronger flow makes them too.
    #[inline]
    pub fn hour(&self, occupied: bool, extra: bool) -> (f64, f64) {
        let q = if extra { self.extra } else { self.flows[occupied as usize] };
        let leaks = if extra && self.leaks_when_faster && self.extra > 0.0 { self.leak } else { self.leaks[occupied as usize] };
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
    /// `stale`: temperature in front of the exchanger, of the rooms for the bypass, and kg/s. `fresh`: temperature and kg/s. `wet`: water cools the stale air, so the fresh air must meet it.
    #[inline]
    pub fn hour(&self, rules: &Rules, (theta_s, theta_rooms, q_s): (f64, f64, f64), (theta_an, q_n): (f64, f64), aut_ch: bool, extra: bool, wet: bool) -> Exchanged {
        // Eqs. 490 to 495 and 776.
        let stays_on = extra && self.bypass.is_none() && rules.exchanger_stays_on == ExchangerStaysOn::Closest;
        let past = extra && !stays_on || !wet && self.bypass.is_some_and(|b| {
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
            if stays_on {
                // All protection rests (Eq. 778, p. 469).
            } else if self.coil && aut_ch {
                warmed = theta_an.max(least);
            } else if theta_an < least && (self.coil || rules.exchanger_runs == ExchangerRuns::Published) {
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

/// What prepares the air of a unit by the season and the weather. A unit of type 3 or 4 can only have `water`.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Treatment {
    pub warm: Option<WarmCoil>,
    /// Behind the warm coil, in the heating season.
    pub moist: Option<Moistener>,
    /// Only in the energy calculation.
    pub cold: Option<ColdCoil>,
    pub water: Option<WaterCooler>,
    /// The project has a precooling coil, also where it does not work.
    pub precools: bool,
}

/// The winter humidifier of `winter-treatment-of-an-air-unit` (pp. 381 and 382): steam, or else water that evaporates, up to `to` kg of water per kg of dry air.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Moistener {
    pub steam: bool,
    pub to: f64,
}

/// Evaporative cooling, `evaporative-cooler-of-an-air-unit` (pp. 375, 376, 384 and 385): in the supply air (`direct`), or in the stale air in front of the exchanger.
/// `base`: `theta_i_base`, °C, and the two widths with which a unit of type 4 follows it (Figure 73, p. 366), K.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WaterCooler {
    pub direct: bool,
    pub base: f64,
    pub widths: [f64; 2],
}

impl WaterCooler {
    /// Below 22 °C the base counts as 22 °C (p. 363).
    pub fn base(&self) -> f64 {
        self.base.max(22.0)
    }
}

/// Eqs. 480, 526 and 552: moisture of saturated air, kg per kg.
pub fn saturated(theta: f64) -> f64 {
    1e-3 * (18.8161 - 4110.34 / (theta + 235.0)).exp()
}

/// The procedure FADIAB (Eqs. 476 and 477, p. 375): how much water air of `theta` °C takes up without heat from outside, in kg per kg, in steps of 0.1 g and a straight line between the last two.
fn most_water(theta: f64, omega: f64) -> f64 {
    let g = 1000.0 * omega.max(1e-5);
    let rest = |d: f64| (theta + 235.0 - 2.5 * d) * (18.8161 - (g + d).ln()) - 4110.34;
    let first = (0.2545 * theta - 0.3636 * g).max(0.0);
    let (mut n, mut before, mut now) = (0.0, 0.0, rest(first));
    while now > 0.0 {
        n += 1.0;
        (before, now) = (now, rest(first + 0.1 * n));
    }
    (if n == 0.0 { first } else { first + 0.1 * n - 0.1 * now / (now - before) }) / 1000.0
}

/// Eqs. 566 and 568: W of the pump of a humidifier whose air takes up `q` kg/s of water.
fn pump_of_a_humidifier(q: f64) -> f64 {
    (-0.0057 * q * q - 0.7842 * q + 18778.0) * (q / 3600.0) / (-3e-7 * q * q + 0.0004 * q + 0.0031)
}

/// Air of `t` °C behind an evaporative cooler that works, its moisture, and W of the pump, for `q` kg/s.
pub fn evaporated((t, omega): (f64, f64), q: f64) -> (f64, f64, f64) {
    let to = omega.max((omega + 0.8 * most_water(t, omega)).min(0.8 * saturated(t)));
    (t - L_V / C_PA * (to - omega), to, pump_of_a_humidifier(q * (to - omega)))
}

/// The same in the stale air in front of the exchanger, Eqs. 476 to 486 (pp. 375 and 376).
/// Rule `EVAPORATION_AS_PRINTED`: Eq. 478 adds the grams of Eq. 476 to kg. The sum is then above the limit of Eq. 479 in practice, so the air always comes out with that limit, 0.8 of saturated air of `t` °C. Air that was more humid comes out drier and warmer, and takes no water from the pump.
pub fn stale_air_evaporated(rules: &Rules, (t, omega): (f64, f64), q: f64) -> (f64, f64, f64) {
    if rules.evaporation == Evaporation::Published {
        return evaporated((t, omega), q);
    }
    let to = 0.8 * saturated(t);
    (t - L_V / C_PA * (to - omega), to, pump_of_a_humidifier(q * (to - omega).max(0.0)))
}

impl Moistener {
    /// Air of `t` °C behind it, its moisture, the heat that it asks for in Wh and W of its pump.
    pub fn hour(&self, (t, omega): (f64, f64), q: f64) -> (f64, f64, f64, f64) {
        let most = if self.steam { saturated(t) } else { omega + 0.8 * most_water(t, omega) };
        let to = most.min(omega.max(self.to));
        let water = q * (to - omega).max(0.0);
        if self.steam { (t, to, water * L_V, 0.0) } else { (t - L_V / C_PA * (to - omega), to, 0.0, pump_of_a_humidifier(water)) }
    }
}

/// When a unit prepares its air: its heating season, its cooling season, and whether water may cool the stale air and the supply air in this hour (`cooling-season-of-an-air-unit`, p. 363).
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Works {
    pub heats: bool,
    pub cools: bool,
    /// `Aut_adiab`: warm rooms in the cooling season.
    pub warm_rooms: bool,
    pub stale: bool,
    pub supply: bool,
}

/// Component `cooling-season-of-an-air-unit`. A unit with cooled groups has their season, another one that of its groups as if a machine cooled them. `theta`: mean temperature of the groups at the end of the hour before.
pub fn when_a_unit_works(water: Option<WaterCooler>, aut_ch: bool, extra: bool, theta: f64, rooms: impl Iterator<Item = Before> + Clone) -> Works {
    let cooled = rooms.clone().any(|r| r.cooled);
    let cools = rooms.clone().any(|r| if cooled { r.cools } else { r.cooling_season });
    let Some(w) = water else { return Works { heats: aut_ch, cools, ..Default::default() } };
    let warm_rooms = theta > w.base() && cools && !extra;
    Works { heats: aut_ch, cools, warm_rooms, stale: warm_rooms && !w.direct, supply: warm_rooms && w.direct && rooms.clone().all(|r| r.omega < 0.7 * saturated(r.theta_i)) }
}

/// The air behind it with its moisture, the heat and the cold that it asks for, Wh, both above 0, and W of the pumps of its humidifiers.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Treated {
    pub t: f64,
    pub omega: f64,
    pub heat: f64,
    /// Heat for the steam of a humidifier.
    pub steam: f64,
    pub cold: f64,
    pub pump: f64,
}

impl Treatment {
    /// `q` kg/s of air behind the fan. Not for an hour of stronger ventilation, in which all of it rests (Eq. 778, p. 469).
    #[inline]
    pub fn hour(&self, (t, omega): (f64, f64), q: f64, t_e: f64, works: &Works) -> Treated {
        let mut y = Treated { t, omega, ..Default::default() };
        if let Some(c) = self.warm.filter(|c| works.heats && t_e < c.below) {
            (y.t, y.heat) = c.hour(y.t, q);
        }
        if let Some(m) = self.moist.filter(|_| works.heats) {
            (y.t, y.omega, y.steam, y.pump) = m.hour((y.t, y.omega), q);
        }
        if let Some(c) = self.cold.filter(|c| works.cools && t_e > c.above) {
            (y.t, y.omega, y.cold) = c.hour((y.t, y.omega), q);
        }
        if works.supply {
            let pump;
            (y.t, y.omega, pump) = evaporated((y.t, y.omega), q);
            y.pump += pump;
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

/// What a system does in one group, or with one set of its ducts there: a group with several has one of these for each, side by side (reading several-ducts-in-a-group of `stale-air-of-an-air-unit`).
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
    /// The coils of this unit heat its rooms, and cool them. Only in the first set of ducts of a group.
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
    /// The project cools it.
    pub cooled: bool,
    /// Something cools it, and may run.
    pub cools: bool,
    /// Its heating or its cooling starts again after an absence (Eq. 848, p. 561). Only for groups that such a unit serves.
    pub restarts: bool,
    /// Its air has the density of `air::dry_air`.
    pub dry: bool,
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
    /// Heat for each of `takes_heat`, Wh. For a unit of `air_units.rs` only that against frost, of the first calculation.
    pub heat: [f64; 3],
    /// Cold for the coil behind the fan, above 0.
    pub cold: f64,
    /// W of the pumps of its humidifiers. Not for a unit of `air_units.rs`.
    pub pump: f64,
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
    /// What takes heat from pipes, or could: a coil against frost, one that warms the supplied air, and a humidifier with steam (`id_antigel`, `id_prechaud` and `id_chaudHR`, p. 615).
    pub fn takes_heat(&self) -> [bool; 3] {
        let t = self.treatment();
        let h = self.handler.as_ref();
        [self.unit.is_some_and(|u| u.exchanger.coil) || h.is_some_and(|h| h.exchanger.coil), t.warm.is_some() || h.is_some_and(|h| h.warm.is_some()), t.moist.is_some_and(|m| m.steam)]
    }

    /// What prepares the air of a unit.
    pub fn treatment(&self) -> Treatment {
        self.handler.as_ref().map(|h| h.treatment).or(self.unit.map(|u| u.treatment)).unwrap_or_default()
    }

    /// For the rule `DUCTS_LEAK_IN_EXTRA_VENTILATION`, in a unit that blows in and draws out.
    pub fn leak_when_faster(&mut self) {
        if self.unit.is_some() {
            self.groups.iter_mut().flat_map(|g| [&mut g.extract, &mut g.supply]).for_each(|s| s.leaks_when_faster = true);
        }
        if let Some(h) = &mut self.handler {
            h.sides.iter_mut().flat_map(|s| s.extract.iter_mut().chain(&mut s.supply)).for_each(|s| s.leaks_when_faster = true);
        }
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
            moved[g.group].q_repris -= density(r.dry, r.theta_i, r.omega) * q / 3600.0;
        }
        let Some(u) = &self.unit else { return SystemHour { runs, extra, ..Default::default() } };
        let [fan_extract, fan_supply] = if extra { u.fans_extra } else { u.fans[occupied as usize] };
        let around = |theta_i: f64| (1.0 - u.b_et) * theta_i + u.b_et * air.t_e;
        let mut stale = stale_air_of_a_unit(
            self.groups.iter().map(|g| {
                let theta_i = rooms[g.group].theta_i;
                let rho = rho_dry(theta_i) / 3600.0;
                let (spec, cond) = g.extract.hour(occupied, extra);
                (rho * spec, rho * cond, theta_i, around(theta_i), g.h_extract)
            }),
            fan_extract,
        );
        let fresh: f64 = self.groups.iter().map(|g| g.rho * g.supply.hour(occupied, extra).1 / 3600.0).sum();
        let works = when_a_unit_works(u.treatment.water, aut_ch, extra, stale.1, self.groups.iter().map(|g| rooms[g.group]));
        let mut pump = 0.0;
        if works.stale {
            // Eqs. 472 and 473: the moisture of the groups by their flow.
            let (mut q, mut sum, mut plain) = (0.0, 0.0, 0.0);
            for g in &self.groups {
                let (r, cond) = (&rooms[g.group], g.extract.hour(occupied, extra).1);
                let m = rho_dry(r.theta_i) / 3600.0 * cond;
                q += m;
                sum += m * r.omega;
                plain += r.omega;
            }
            (stale.0, _, pump) = stale_air_evaporated(rules, (stale.0, if q > 0.0 { sum / q } else { plain / self.groups.len() as f64 }), stale.2);
        }
        let x = u.exchanger.hour(rules, stale, (air.t_e, fresh), aut_ch, extra, works.stale);
        let mut y = Treated { t: behind_the_fan(x.fresh, fan_supply, fresh), omega: air.we, ..Default::default() };
        if !extra {
            y = u.treatment.hour((y.t, y.omega), fresh, air.t_e, &works);
        }
        let heat = [C_PA * fresh * (x.warmed - air.t_e), y.heat, y.steam];
        for g in &mut self.groups {
            let (spec, cond) = g.supply.hour(occupied, extra);
            g.blown = spec;
            let t;
            (t, g.rho) = behind_the_duct(y.t, around(rooms[g.group].theta_i), g.h_supply, g.rho * cond / 3600.0);
            let q = supply_density(rules, rooms[g.group].dry, t, y.omega) * spec / 3600.0;
            if q > 0.0 {
                runs = true;
                moved[g.group].blow(q, t, y.omega);
            }
        }
        SystemHour { runs, past: x.past, extra, heat, cold: y.cold, pump: pump + y.pump }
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

/// Component `ventilation-by-opening-windows`: the same in kg/s of outdoor air, with the density of `air::dry_air`.
#[inline]
pub fn aired(dry: bool, q: f64, air: &Air) -> f64 {
    density(dry, air.t_e, air.we) * q / 3600.0
}
