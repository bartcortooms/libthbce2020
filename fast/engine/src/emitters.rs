//! What heats the rooms: `equivalent-emitter-of-a-group` (pp. 505 to 520) and `restart-of-heating` (pp. 559 to 561).

use crate::room::Emitter;
use crate::rules::{RestartYearEnd, Rules};
use crate::schedule::Slot;

/// Classes of the variation in space (Table 82, p. 513).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SpaceClass {
    A,
    B1,
    B2,
    B3,
    C,
}

/// The variation in time, K.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum TimeVariation {
    /// Table 87: 1.8 K if the control can stop the emitter fully, else 2 K.
    Default { full_stop: bool },
    Certified(f64),
    /// A measured value, to which 0.5 K comes.
    Tested(f64),
}

/// An emitter with the rooms that it serves.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct EmitterData {
    /// Share of the floor area, and of the heat in those rooms.
    pub rat_s: f64,
    pub rat_t: f64,
    pub joule: bool,
    /// Share of the heat to the air: Table 85, p. 515.
    pub convective: f64,
    pub class: SpaceClass,
    /// Height of the ceiling, m.
    pub height: f64,
    pub time: TimeVariation,
    pub presence_detection: bool,
    /// Heat lost behind a floor, wall or ceiling that is heated: R_i × U_e.
    pub lost: f64,
}

/// Table 82, p. 513.
pub fn variation_in_space(class: SpaceClass, h: f64) -> f64 {
    let k = if h < 4.0 { 0 } else if h < 6.0 { 1 } else if h <= 8.0 { 2 } else { 3 };
    match class {
        SpaceClass::A => 0.0,
        SpaceClass::B1 => [0.0, 0.0, 0.5, 1.0][k],
        SpaceClass::B2 => [0.0, 0.6, 1.7, 2.8][k],
        SpaceClass::B3 => [0.2, 0.8, 1.2, 1.6][k],
        SpaceClass::C => [0.4, 1.2, 2.0, 2.8][k],
    }
}

/// Component `equivalent-emitter-of-a-group`: the emitter that stands for all, and the share of each.
pub fn equivalent_emitter(list: &[EmitterData]) -> Result<(Emitter, Vec<f64>), String> {
    let mut e = Emitter { p_em: 0.0, p_sd: 0.0, delta_vs: 0.0, delta_vt: 0.0, delta_presence: 0.0, asked: 0.0 };
    let total: f64 = list.iter().map(|x| x.rat_s * x.rat_t).sum();
    if !(total > 0.0) {
        return Err("heating: no emitter heats the rooms".into());
    }
    if total > 1.0 + 1e-9 {
        return Err("heating: the shares of the emitters are more than the whole house".into());
    }
    let mut shares = Vec::with_capacity(list.len());
    for x in list {
        let unit = 0.0..=1.0;
        if !(unit.contains(&x.rat_s) && unit.contains(&x.rat_t) && x.height > 0.0) {
            return Err("heating: a share of an emitter must lie between 0 and 1, and its ceiling above 0 m".into());
        }
        if !(x.lost >= 0.0 && x.lost < 1.0) {
            return Err("heating: a heated floor, wall or ceiling loses all its heat behind it (R_i times U_e, p. 517)".into());
        }
        let vt = match x.time {
            TimeVariation::Default { full_stop } => if full_stop { 1.8 } else { 2.0 },
            TimeVariation::Certified(v) => {
                let least = if x.joule { 0.2 } else { 0.4 };
                if !(v >= least) {
                    return Err(format!("heating: a certified variation in time below {least} K is not allowed (p. 517)"));
                }
                v
            }
            TimeVariation::Tested(v) if v >= 0.0 => v + 0.5,
            TimeVariation::Tested(_) => return Err("heating: a measured variation in time is negative".into()),
        };
        let share = x.rat_s * x.rat_t / total;
        shares.push(share);
        e.p_sd += share * 0.5;
        e.p_em += share * x.convective;
        e.delta_vt += share * vt;
        e.delta_vs += share * variation_in_space(x.class, x.height);
        e.delta_presence += if x.presence_detection { share * -0.15 } else { 0.0 };
        e.asked += share / (1.0 - x.lost);
    }
    Ok((e, shares))
}

/// Programmer of the heating (p. 559).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Programmer {
    /// A clock with fixed times.
    FixedHours,
    /// A clock that also looks at the temperature indoors.
    FixedHoursIndoor,
    Optimiser,
}

/// Component `restart-of-heating`: hours before the return, and the setpoint of a restart or 0 °C.
/// `now` is the setpoint of the hour before.
#[inline]
pub fn restart(rules: &Rules, kind: Programmer, slots: &[Slot], i: usize, aut: bool, theta_ext: f64, theta_base_ext: f64, plus: f64, now: f64) -> f64 {
    let p = |k: usize| slot_ahead(rules, slots, i, k, |s| s.p_ch);
    if !aut || p(0) == 1 {
        return 0.0;
    }
    if now >= plus {
        return now;
    }
    let ahead = if p(0) == 0 {
        if kind == Programmer::Optimiser { 1 } else { 2 }
    } else {
        match kind {
            Programmer::FixedHours => 6,
            Programmer::FixedHoursIndoor => 4,
            Programmer::Optimiser => {
                let line = 3.0 / (theta_base_ext - 15.0) * (theta_ext - 15.0);
                (line + 0.5).floor().clamp(0.0, 3.0) as usize
            }
        }
    };
    if ahead > 0 && p(ahead) == 1 && p(ahead - 1) < 1 { plus } else { 0.0 }
}

/// The clock of the cooling (p. 559).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CoolingClock {
    FixedHours,
    FixedHoursIndoor,
    /// It cools at the ordinary temperature all day.
    None,
}

/// The cooling setpoint that stands for no restart, °C (Eq. 845).
pub const NO_COOLING_RESTART: f64 = 100.0;

/// The same component for cooling, Eq. 847 and Table 93, with the hours of the cooling.
pub fn restart_cooling(rules: &Rules, clock: CoolingClock, slots: &[Slot], i: usize, aut: bool, plus: f64, now: f64) -> f64 {
    let p = |k: usize| slot_ahead(rules, slots, i, k, |s| s.p_fr);
    if !aut || p(0) == 1 {
        return NO_COOLING_RESTART;
    }
    let ahead = match (clock, p(0)) {
        (CoolingClock::None, _) => return plus,
        _ if now <= plus => return now,
        (_, 0) => 1,
        (CoolingClock::FixedHours, _) => 3,
        _ => 2,
    };
    if p(ahead) == 1 && p(ahead - 1) < 1 { plus } else { NO_COOLING_RESTART }
}

/// What heating or cooling does `k` hours after hour `i`, also past the end of the year.
fn slot_ahead(rules: &Rules, slots: &[Slot], i: usize, k: usize, of: impl Fn(&Slot) -> i8) -> i8 {
    match (i + k).checked_sub(slots.len()) {
        Some(n) if rules.restart_year_end == RestartYearEnd::Night => (n >= 5) as i8,
        _ => of(&slots[(i + k) % slots.len()]),
    }
}
