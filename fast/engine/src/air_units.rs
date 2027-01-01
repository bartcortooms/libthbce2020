//! The air handling units that can blow air of the rooms in again, pp. 341 to 395: those of types 3 (constant flow, temperature that varies) and 4 (variable flow), whose coils heat or cool the rooms,
//! and those of type 2, with a constant flow that is only prepared by the temperature outdoors.
//! `air_systems.rs` has the ducts, the exchanger and the stronger ventilation, and calls this for them.
//!
//! An hour has two calculations. The first moves the air that the unit moves without a need (`hours-of-an-air-handling-unit`, `flows-of-an-air-handling-unit`,
//! `fresh-air-of-an-air-handling-unit`, `fans-of-an-air-handling-unit`, then the stale air, the exchanger, the supply fan and the ducts as for any unit), and the temperatures of the rooms follow from it.
//! The second comes once their need is known, in an hour in which a coil works (`active-flows-of-an-air-handling-unit`, `active-supply-air-of-an-air-handling-unit`,
//! `active-coils-of-an-air-handling-unit`), and `results-of-an-air-handling-unit` weighs the two. A unit of type 2 has only the first, with its coils as in a unit of type 1 behind the fan.
//!
//! Water can cool the stale or the supply air of all three (`evaporative-cooler-of-an-air-unit`). The flow of a unit of type 4 then also follows the temperature of the rooms (Figure 73, p. 366).
//!
//! Not here: coils for a ground water loop. The text gives a message if the supply air is above 60 °C or colder
//! than the coil can make it for more than 6 hours in a row (pp. 393 and 394). This program does not.

use crate::air::{density, supply_density};
use crate::air_systems::*;
use crate::climate::Air;
use crate::rules::Rules;
use crate::year::Moved;

const C_PA: f64 = 1006.0;
const C_PV: f64 = 1830.0;

/// The ducts of a unit in one group, while it heats or cools (`CH`) and for the fresh air alone (`ZN`).
#[derive(Clone, Copy, Debug)]
pub struct HandlerSide {
    pub extract: [Side; 2],
    pub supply: [Side; 2],
    /// `Taux_AN_min` in an empty and in an occupied hour: the least fresh air as a part of all that the unit then moves.
    pub least: [f64; 2],
}

/// How much fresh air a unit with a mixing box takes in: all of it above `all` (`T_ENF`), the least below `least` (`T_ENC`), °C.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct FreshControl {
    pub optimised: bool,
    pub least: f64,
    pub all: f64,
}

/// What a unit changes by the needs of the rooms (`Type_ventilation_mecaniq`, p. 353).
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Follows {
    /// Type 2: nothing. It moves all its air while it is in use.
    Nothing,
    /// Type 3: the temperature. It moves all its air while it is in use.
    Temperature,
    /// Type 4: the flow. Outside the hours with a need it only moves the fresh air.
    Flow,
}

#[derive(Clone, Debug)]
pub struct Handler {
    pub follows: Follows,
    /// In the order of the groups of the system.
    pub sides: Vec<HandlerSide>,
    /// W of the extract and of the supply fan: with all the air, with the fresh air in use, the same outside use, and against heat.
    pub fans: [[f64; 2]; 4],
    pub b_et: f64,
    pub exchanger: AirExchanger,
    /// With a mixing box, which blows air of the rooms in again.
    pub mixing: Option<FreshControl>,
    /// The warm coil and its nominal supply temperature, and the cold coil with that and the design temperature of its water, `theta_dim_fr`, °C.
    pub warm: Option<f64>,
    pub cold: Option<[f64; 2]>,
    /// What prepares the air. With type 3 or 4 only evaporative cooling.
    pub treatment: Treatment,
    /// The hour before was empty, and rooms needed heat or cold in it.
    empty_before: bool,
    needed: bool,
    extra: bool,
    /// The first calculation of this hour: W of the fans, heat of the coil against frost, heat and cold of the coils and heat for the steam of type 2, and for each group what it blew in.
    watts: f64,
    frost: f64,
    prepared: [f64; 3],
    /// When it prepares its air in this hour, and W of the pumps of its humidifiers in the first calculation.
    works: Works,
    pump: f64,
    /// Of the first calculation of the hour before: kg/s through the supply and the extract fan for each group, and the mean temperature with which it was steered.
    last: Vec<[f64; 2]>,
    mean_before: f64,
    first: Vec<FirstAir>,
    lines: Vec<Line>,
}

#[derive(Clone, Copy, Debug, Default)]
struct FirstAir {
    /// kg/s of dry air as the unit counts it, and as the balance of the rooms does.
    unit: f64,
    rooms: f64,
    t: f64,
    omega: f64,
    /// Density of the supply air of the hour before, kg/m³.
    rho_before: f64,
}

/// What the unit moves for one group, kg/s, and its rooms.
#[derive(Clone, Copy, Debug)]
pub struct Line {
    /// Through the supply fan, and the least fresh air in it.
    pub supply: f64,
    pub least: f64,
    /// Out of the rooms, and through the extract fan.
    pub stale: f64,
    pub extract: f64,
    pub theta_i: f64,
    pub omega: f64,
    /// Air temperature at the end of the hour before, for the bypass.
    pub theta_end: f64,
    /// W/K of the extract ducts outside.
    pub h_extract: f64,
}

/// Air behind the supply fan.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Through {
    /// Fresh air, and stale air that leaves the building, kg/s.
    pub fresh: f64,
    pub thrown_out: f64,
    pub t: f64,
    pub omega: f64,
    pub past: bool,
    /// Heat against frost, W, and W of the pump that cools the stale air.
    pub frost: f64,
    pub pump: f64,
}

/// The four temperatures of Figure 73 (p. 366) with which a unit of type 4 with evaporative cooling follows the rooms (Eq. 426), and the temperature now.
#[derive(Clone, Copy, Debug)]
pub struct Steered {
    pub at: [f64; 4],
    pub theta: f64,
    pub rises: bool,
}

impl Steered {
    /// `before`: the temperature one hour earlier.
    pub fn new(w: &WaterCooler, theta: f64, before: f64) -> Steered {
        let (base, [one, two]) = (w.base(), w.widths);
        Steered { at: [base + one, base + one + two, base + two, base], theta, rises: before <= theta }
    }

    /// Eqs. 426, 427 and 449: a flow between the neutral and the active one. The hour before moved `before`.
    pub fn flow(&self, neutral: f64, full: f64, before: f64) -> f64 {
        let ([rise, top, fall, base], theta) = (self.at, self.theta);
        let before = before.max(neutral).min(full);
        let between = |from: f64, to: f64| neutral + (full - neutral) * ((theta - from) / (to - from));
        if theta <= base {
            neutral
        } else if theta >= top {
            full
        } else if self.rises {
            if theta <= rise { before } else { before.max(between(rise, top)) }
        } else if theta >= fall {
            before
        } else {
            before.min(between(base, fall))
        }
    }
}

/// Eq. 466: the power of a fan by how far its flow stands between the neutral and the active one.
pub fn fan_between([neutral, full]: [f64; 2], flows: [f64; 2], q: f64) -> f64 {
    let r = if flows[1] == flows[0] { 0.0 } else { (q - flows[0]) / (flows[1] - flows[0]) };
    neutral + (full - neutral) * (0.6315 * r * r * r + 0.1966 * r * r + 0.1719 * r)
}

/// Component `fresh-air-of-an-air-handling-unit`: kg/s of fresh air among `supply`, at least `least`. `theta_i`: the stale air.
pub fn fresh_air(c: Option<FreshControl>, supply: f64, least: f64, theta_an: f64, theta_i: f64, occupied: bool, all: bool) -> f64 {
    // Without a mixing box all of it is fresh.
    let Some(c) = c else { return supply };
    if all {
        supply
    } else if !occupied || theta_an <= c.least {
        least
    } else if theta_an < c.all {
        least + (supply - least) * ((theta_an - c.least) / (c.all - c.least))
    } else if c.optimised && theta_an < theta_i {
        supply
    } else {
        least
    }
}

/// The sheets from the fresh air to the supply fan. `fans` in W. `extra`: the ventilation runs faster against heat. `wet`: water cools the stale air.
#[allow(clippy::too_many_arguments)]
fn through(rules: &Rules, h: (&AirExchanger, f64, Option<FreshControl>), lines: &[Line], air: &Air, [fan_extract, fan_supply]: [f64; 2], occupied: bool, aut_ch: bool, extra: bool, wet: bool) -> Through {
    let (exchanger, b_et, mixing) = h;
    let n = lines.len() as f64;
    let sum = |f: &dyn Fn(&Line) -> f64| lines.iter().map(f).sum::<f64>();
    let (supply, least, extract) = (sum(&|l| l.supply), sum(&|l| l.least), sum(&|l| l.extract));
    let mean = |f: &dyn Fn(&Line) -> f64| if extract > 0.0 { sum(&|l| l.extract * f(l)) / extract } else { sum(f) / n };
    let fresh = fresh_air(mixing, supply, least, air.t_e, mean(&|l| l.theta_i), occupied, extra || wet);
    // Eqs. 454 to 456. What is blown in again is drawn out first.
    let again = if fresh < supply { supply - fresh } else { 0.0 };
    let drawn = extract.max(again);
    let thrown_out = drawn - again;
    let (t, _, _) = stale_air_of_a_unit(lines.iter().map(|l| (l.stale, l.extract, l.theta_i, (1.0 - b_et) * l.theta_i + b_et * air.t_e, l.h_extract)), 0.0);
    let stale = behind_the_fan(t, fan_extract, drawn);
    let (cooled, _, pump) = if wet { stale_air_evaporated(rules, (stale, mean(&|l| l.omega)), drawn) } else { (stale, 0.0, 0.0) };
    let x = exchanger.hour(rules, (cooled, mean(&|l| l.theta_end), thrown_out), (air.t_e, fresh), aut_ch, extra, wet);
    let (mut t, mut omega) = (x.fresh, air.we);
    if again > 0.0 {
        t = (again * stale + fresh * t) / supply;
        omega = (again * mean(&|l| l.omega) + fresh * omega) / supply;
    }
    Through { fresh, thrown_out, t: behind_the_fan(t, fan_supply, supply), omega, past: x.past, frost: C_PA * fresh * (x.warmed - air.t_e), pump }
}

/// The second calculation for one coil.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Coil {
    /// Part of the hour in which it works.
    pub part: f64,
    /// Heat, or cold below 0, that it gives to the air, and the part of it that dries it, Wh.
    pub gives: f64,
    pub dries: f64,
    pub omega: f64,
}

/// One group in the second calculation: kg/s through the fan, its part `1 - expH` of the difference with its surroundings that the duct loses, those surroundings, and kg/s into the rooms with their mean temperature.
#[derive(Clone, Copy, Debug)]
pub struct Active {
    pub cond: f64,
    pub kept: f64,
    pub around: f64,
    pub spec: f64,
    pub theta_i: f64,
}

/// Component `active-supply-air-of-an-air-handling-unit`: part of the hour in which the coil works, and the temperature behind it. `need` in Wh, below 0 for cold. `beside`: what the first calculation brought the rooms, W.
/// `(t, omega)`: air in front of the coil. `nominal`: supply temperature. `whole`: type 3, or heat or cold that was left over.
pub fn supply_air(groups: &[Active], cools: bool, need: f64, beside: f64, (t, omega): (f64, f64), nominal: f64, whole: bool) -> (f64, f64) {
    let sum = |f: &dyn Fn(&Active) -> f64| groups.iter().map(f).sum::<f64>();
    let (spec, cond) = (sum(&|g| g.spec), sum(&|g| g.cond));
    let rooms = sum(&|g| g.spec * g.theta_i) / spec;
    let c = (C_PA + C_PV * omega) * spec;
    // Eqs. 585 to 594.
    let chosen = if cools { nominal.min(sum(&|g| g.cond * (t - (t - g.around) * (1.0 - g.kept))) / cond) } else { nominal };
    let most = c * (chosen - rooms) - beside;
    let whole = whole || if cools { need <= most } else { need >= most };
    let (part, outlets) = if whole { (1.0, rooms + (need + beside) / c) } else { (need / most, chosen) };
    (part, sum(&|g| g.cond * ((outlets - g.around * (1.0 - g.kept)) / g.kept)) / cond)
}

/// Component `active-coils-of-an-air-handling-unit`, for `cond` kg/s. `water`: design temperature of the cold water, for the coil that cools.
pub fn coil(need: f64, (part, behind): (f64, f64), (t, omega): (f64, f64), cond: f64, water: Option<f64>) -> Coil {
    // Where the coil has nothing to do, Eqs. 590, 591 and 595 lead back to the air in front of it. What rounding leaves of that is no cold, and starts no pump.
    let more = if (behind - t).abs() < 1e-9 { 0.0 } else { behind - t };
    let passes = part * (C_PA + C_PV * omega) * cond * more;
    let Some(water) = water else { return Coil { part, gives: if need > 0.0 { passes.max(0.0) } else { 0.0 }, dries: 0.0, omega } };
    let dry = if need < 0.0 { passes.min(0.0) } else { 0.0 };
    let less = if dry < 0.0 { dried(behind, t, omega, water) } else { 0.0 };
    let dries = part * cond * L_V * less;
    Coil { part, gives: dry + dries, dries, omega: omega + less }
}

/// The rooms of a group once their need is known.
#[derive(Clone, Copy, Debug, Default)]
pub struct After {
    /// Air temperature at the end of the hour before and the mean of this one, and the mean moisture of this one.
    pub theta_end: f64,
    pub theta_i: f64,
    pub omega: f64,
    /// Heat, and cold below 0, that the rooms ask of the emitter on the unit that heats or cools them, and of all their emitters if none does.
    pub heat: f64,
    pub cold: f64,
}

/// What an hour of a unit comes to. For each group, `more` has kg/s of air and of water in it that enter beside those of the first calculation.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Worked {
    pub heats: bool,
    pub cools: bool,
    /// W of the fans, and of the pumps of the humidifiers.
    pub fans: f64,
    /// Heat for each of `AirSystem::takes_heat`, and cold asked by the cold coil, above 0, Wh.
    pub heat: [f64; 3],
    pub cold: f64,
}

impl Handler {
    #[allow(clippy::too_many_arguments)]
    pub fn new(follows: Follows, sides: Vec<HandlerSide>, fans: [[f64; 2]; 4], b_et: f64, exchanger: AirExchanger, mixing: Option<FreshControl>, warm: Option<f64>, cold: Option<[f64; 2]>, treatment: Treatment) -> Result<Handler, String> {
        let e = |t: &str| Err(format!("ventilation: {t}"));
        if (warm.is_some() || cold.is_some()) && !(sides.iter().map(|s| s.supply[0].flows[0].min(s.supply[0].flows[1])).sum::<f64>() > 0.0) {
            return e("a unit with a coil blows no air while it heats or cools");
        }
        if mixing.is_some_and(|m| !(m.all > m.least)) {
            return e("the temperature from which a unit takes in only fresh air is not above that with the least of it");
        }
        if fans.iter().flatten().any(|w| *w < 0.0) {
            return e("a fan with a power below 0");
        }
        let n = sides.len();
        Ok(Handler { follows, sides, fans, b_et, exchanger, mixing, warm, cold, treatment, prepared: [0.0; 3], works: Works::default(), pump: 0.0, last: vec![[0.0; 2]; n], mean_before: f64::NEG_INFINITY, empty_before: true, needed: false, extra: false, watts: 0.0, frost: 0.0, first: vec![FirstAir::default(); n], lines: Vec::with_capacity(n) })
    }

    /// The first calculation. It adds the air to `moved` and keeps the density of what it blew in.
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn hour(&mut self, rules: &Rules, air: &Air, occupied: bool, aut_ch: bool, extra: bool, groups: &mut [Served], rooms: &[Before], moved: &mut [Moved]) -> SystemHour {
        // Component hours-of-an-air-handling-unit.
        let in_use = occupied || groups.iter().any(|g| rooms[g.group].restarts) || self.empty_before && self.needed;
        self.empty_before = !occupied;
        self.extra = extra;
        let set = if in_use && self.follows != Follows::Flow { 0 } else { 1 };
        let mut fans = self.fans[if extra { 3 } else if !in_use { 2 } else { set }];
        let through_of = |s: &[Side; 2]| if extra { s[0].hour(occupied, true) } else { s[set].hour(occupied, false) };
        // Eq. 427: the mean of the groups by the air that the hour before drew out of them.
        let drawn: f64 = self.last.iter().map(|q| q[1]).sum();
        let theta = if drawn > 0.0 { groups.iter().zip(&self.last).map(|(g, q)| q[1] * rooms[g.group].theta_i).sum::<f64>() / drawn } else { groups.iter().map(|g| rooms[g.group].theta_i).sum::<f64>() / groups.len() as f64 };
        self.works = when_a_unit_works(self.treatment.water, aut_ch, extra, theta, groups.iter().map(|g| rooms[g.group]));
        let steered = self.treatment.water.filter(|_| self.follows == Follows::Flow && in_use && self.works.warm_rooms).map(|w| Steered::new(&w, theta, self.mean_before));
        self.mean_before = theta;
        self.lines.clear();
        let mut runs = false;
        let mut volumes = [[0.0; 3]; 2];
        for ((g, s), last) in groups.iter().zip(&self.sides).zip(&mut self.last) {
            let r = &rooms[g.group];
            let (mut stale, extract) = through_of(&s.extract);
            let supply = through_of(&s.supply).1;
            let mut neutral = supply == s.supply[1].hour(occupied, false).1;
            let of = g.rho / 3600.0;
            let full = s.supply[0].hour(occupied, false).1;
            let rho = rho_dry(r.theta_i) / 3600.0;
            let mut masses = [of * supply, rho * extract];
            if let Some(x) = &steered {
                for (k, (side, rho)) in [(&s.supply, of), (&s.extract, rho)].into_iter().enumerate() {
                    let (least, all) = (side[1].hour(occupied, false).1, side[0].hour(occupied, false).1);
                    masses[k] = x.flow(rho * least, rho * all, last[k]);
                    volumes[k] = [volumes[k][0] + least, volumes[k][1] + all, volumes[k][2] + masses[k] / rho];
                }
                neutral = masses[0] == of * s.supply[1].hour(occupied, false).1;
                let (into, all) = s.extract[0].hour(occupied, false);
                stale = (masses[1] / rho - (all - into)).max(0.0);
            }
            *last = masses;
            self.lines.push(Line { supply: masses[0], least: if neutral { masses[0] } else { masses[0].min(of * (s.least[occupied as usize] * full)) }, stale: rho * stale, extract: masses[1], theta_i: r.theta_i, omega: r.omega, theta_end: r.theta_i, h_extract: g.h_extract });
            // Also when the ducts lose all of it.
            runs |= masses[0] > 0.0 || masses[1] > 0.0;
        }
        if steered.is_some() {
            fans = [1, 0].map(|k| fan_between([self.fans[1][1 - k], self.fans[0][1 - k]], [volumes[k][0], volumes[k][1]], volumes[k][2]));
        }
        let y = through(rules, (&self.exchanger, self.b_et, self.mixing), &self.lines, air, fans, occupied, aut_ch, extra, self.works.stale);
        self.watts = fans[0] + fans[1];
        self.frost = y.frost;
        let mut leaves = Treated { t: y.t, omega: y.omega, ..Default::default() };
        if !extra {
            leaves = self.treatment.hour((y.t, y.omega), self.lines.iter().map(|l| l.supply).sum(), air.t_e, &self.works);
        }
        self.pump = y.pump + leaves.pump;
        self.prepared = [leaves.heat, leaves.cold, leaves.steam];
        for (((g, s), first), l) in groups.iter_mut().zip(&self.sides).zip(&mut self.first).zip(&self.lines) {
            let r = &rooms[g.group];
            let mut volume = through_of(&s.supply).0;
            if steered.is_some() {
                let (into, all) = s.supply[0].hour(occupied, false);
                volume = (3600.0 / g.rho * l.supply - (all - into)).max(0.0);
            }
            let rho_before = g.rho;
            let t;
            (t, g.rho) = behind_the_duct(leaves.t, (1.0 - self.b_et) * r.theta_i + self.b_et * air.t_e, g.h_supply, l.supply);
            let q = supply_density(rules, r.dry, t, leaves.omega) * volume / 3600.0;
            *first = FirstAir { unit: rho_before * volume / 3600.0, rooms: q, t, omega: leaves.omega, rho_before };
            g.blown = volume;
            let m = &mut moved[g.group];
            // Eqs. 156 and 159: a unit of type 4 draws out what it blows in.
            m.q_repris -= if self.follows == Follows::Flow { q } else { density(r.dry, r.theta_i, r.omega) * through_of(&s.extract).0 / 3600.0 };
            m.blow(q, t, leaves.omega);
        }
        SystemHour { runs, past: y.past, extra, heat: [y.frost, 0.0, 0.0], ..Default::default() }
    }

    /// The second calculation, with the rooms of its groups. `aut`: heating and cooling season of the unit. `left`: heat and cold that the generations did not give in the hour before.
    /// `more` gets for each group the air and its water that enter beside those of the first calculation, kg/s.
    pub(crate) fn coils(&mut self, rules: &Rules, air: &Air, occupied: bool, aut: [bool; 2], left: [bool; 2], groups: &mut [Served], rooms: &[After], more: &mut Vec<[f64; 2]>) -> Worked {
        more.clear();
        self.needed = rooms.iter().any(|r| r.heat > 0.0 || r.cold < 0.0);
        let heat: f64 = rooms.iter().zip(&*groups).map(|(r, g)| if g.heats { r.heat } else { 0.0 }).sum();
        let cold: f64 = rooms.iter().zip(&*groups).map(|(r, g)| if g.cools { r.cold } else { 0.0 }).sum();
        // With water in the supply air there is no second calculation in the cooling season (p. 387).
        let may = !self.extra && !(self.works.cools && self.treatment.water.is_some_and(|w| w.direct));
        let heats = may && self.warm.is_some() && aut[0] && (heat > 0.0 || left[0]);
        let cools = may && self.cold.is_some() && aut[1] && (cold < 0.0 || left[1]);
        if !heats && !cools {
            return Worked { fans: self.watts + self.pump, heat: [self.frost, self.prepared[0], self.prepared[2]], cold: self.prepared[1], ..Default::default() };
        }
        // Component active-flows-of-an-air-handling-unit.
        self.lines.clear();
        let mut outlets = Vec::with_capacity(groups.len());
        for (((g, s), first), r) in groups.iter_mut().zip(&self.sides).zip(&self.first).zip(rooms) {
            let ((stale, extract), (spec, cond)) = (s.extract[0].hour(occupied, false), s.supply[0].hour(occupied, false));
            let supply = g.rho * cond / 3600.0;
            let (rho, rho_end) = (rho_dry(r.theta_i) / 3600.0, rho_dry(r.theta_end) / 3600.0);
            let neutral = cond == s.supply[1].hour(occupied, false).1;
            self.lines.push(Line {
                supply,
                least: if neutral { supply } else { supply.min(s.least[occupied as usize] * supply) },
                stale: (rho * extract - rho_end * (extract - stale)).max(0.0),
                extract: rho * extract,
                theta_i: r.theta_i,
                omega: r.omega,
                theta_end: r.theta_end,
                h_extract: g.h_extract,
            });
            outlets.push(Active {
                cond: supply,
                kept: if supply > 0.0 { (-g.h_supply / (C_PA * supply)).exp() } else { 1.0 },
                around: (1.0 - self.b_et) * r.theta_i + self.b_et * air.t_e,
                spec: (supply - first.rho_before * (cond - spec) / 3600.0).max(0.0),
                theta_i: r.theta_i,
            });
            g.blown = spec;
        }
        let y = through(rules, (&self.exchanger, self.b_et, self.mixing), &self.lines, air, self.fans[0], occupied, aut[0], false, self.works.stale);
        let beside: f64 = self.first.iter().zip(rooms).map(|(f, r)| (C_PA + C_PV * f.omega) * f.unit * (f.t - r.theta_i)).sum();
        let (air_in, all) = ((y.t, y.omega), outlets.iter().map(|o| o.cond).sum::<f64>());
        let warm = match self.warm {
            Some(t) if heats => coil(heat, supply_air(&outlets, false, heat, beside, air_in, t, self.follows != Follows::Flow || left[0]), air_in, all, None),
            _ => Coil::default(),
        };
        let chill = match self.cold {
            Some([t, water]) if cools => coil(cold, supply_air(&outlets, true, cold, beside, air_in, t, self.follows != Follows::Flow || left[1]), air_in, all, Some(water)),
            _ => Coil::default(),
        };
        // Component results-of-an-air-handling-unit.
        let both = warm.part + chill.part;
        let part = both.min(1.0);
        let omega = (warm.part * warm.omega + chill.part * chill.omega) / both.max(1.0);
        more.extend(outlets.iter().zip(&self.first).map(|(o, f)| {
            let q = part * o.spec + (1.0 - part) * f.rooms;
            [q - f.rooms, omega * o.spec + (1.0 - part) * f.rooms * f.omega - f.rooms * f.omega]
        }));
        Worked { heats, cools, fans: part * (self.fans[0][0] + self.fans[0][1] + y.pump) + (1.0 - part) * (self.watts + self.pump), heat: [y.frost, warm.gives, 0.0], cold: -chill.gives }
    }
}
