//! The temperatures of the rooms: `group-exchanges` (pp. 312 to 316), `group-gains` (pp. 316 to 320),
//! `group-heat-balance` (pp. 317 to 319), `heating-and-cooling-need` (pp. 509 to 529),
//! `water-balance-of-a-group` (pp. 544 to 548) and `comfort-gaps` (pp. 75 to 77).

use crate::pipes::Water;
use crate::rules::*;

const H_CI: f64 = 2.5;
const H_RS: f64 = 6.6;
const H_IS: f64 = H_CI + H_RS;
pub const C_A: f64 = 1006.0;
pub const C_V: f64 = 1830.0;
const H_FG: f64 = 2_500_000.0;

/// Classes of the daily inertia (Table 53, p. 313): heavy surface and heat capacity per m² of floor.
pub fn daily_inertia(class: &str) -> Option<(f64, f64)> {
    Some(match class {
        "very-light" => (2.5, 80.0),
        "light" => (2.5, 110.0),
        "medium" => (2.5, 165.0),
        "heavy" => (3.0, 260.0),
        "very-heavy" => (3.5, 370.0),
        _ => return None,
    })
}

/// The entering air added up: the parts of `air-entering-a-group` and `group-exchanges` (Eqs. 331 to 338).
#[derive(Clone, Copy, Debug, Default)]
pub struct Entering {
    pub q: f64,
    pub q_omega: f64,
    q_h: f64,
}

impl Entering {
    #[inline]
    pub fn add(&mut self, q: f64, theta: f64, omega: f64) {
        self.q += q;
        self.q_omega += q * omega;
        self.q_h += q * ((C_A + C_V * omega) * theta + H_FG * omega);
    }
    /// H_gei in W/K and theta_ei_eq.
    #[inline]
    pub fn equivalent(&self, theta_e: f64) -> (f64, f64) {
        if self.q == 0.0 {
            return (0.0, theta_e);
        }
        let omega = self.q_omega / self.q;
        let c = C_A + C_V * omega;
        (self.q * c, (self.q_h / self.q - H_FG * omega) / c)
    }
}

/// What a room has the whole year.
#[derive(Clone, Copy, Debug)]
pub struct Room {
    pub a_gr: f64,
    a_tparois: f64,
    a_baies: f64,
    pub h_gis: f64,
    pub h_gmqs: f64,
    rate: f64,
    pub h_th_kpt: f64,
    pub h_gemq: f64,
    f_rl: f64,
    f_rm: f64,
    f_rld: f64,
    f_rmd: f64,
}

impl Room {
    /// `h_th_kpt` is the conductance of walls and thermal bridges, W/K.
    pub fn new(a_gr: f64, a_mq_surf: f64, c_mq_surf: f64, h_th_kpt: f64, a_baies: f64) -> Result<Room, String> {
        let a_tparois = 4.5 * a_gr;
        let a_mq = a_mq_surf * a_gr;
        let h_gmqs = H_IS * a_mq;
        if a_baies >= a_tparois {
            return Err("envelope: the windows are larger than all inner surfaces, 4.5 times the floor (p. 312)".into());
        }
        if h_th_kpt >= h_gmqs {
            return Err("envelope: the walls lose more heat than the rooms can give them (Eq. 339, p. 315)".into());
        }
        Ok(Room {
            a_gr,
            a_tparois,
            a_baies,
            h_gis: a_tparois / (1.0 / H_CI - 1.0 / H_IS),
            h_gmqs,
            rate: c_mq_surf * a_gr / 3.6,
            h_th_kpt,
            h_gemq: h_th_kpt * h_gmqs / (h_gmqs - h_th_kpt),
            f_rl: a_baies / a_tparois,
            f_rm: a_mq / a_tparois,
            f_rld: (a_tparois - a_mq - a_baies) / (a_tparois - a_baies),
            f_rmd: a_mq / (a_tparois - a_baies),
        })
    }

    /// The same room in an hour in which its walls and bridges lose another W/K, behind a sunspace.
    pub fn with_walls(&self, h_th_kpt: f64) -> Result<Room, String> {
        if h_th_kpt >= self.h_gmqs {
            return Err("envelope: the walls lose more heat than the rooms can give them (Eq. 339, p. 315)".into());
        }
        Ok(Room { h_th_kpt, h_gemq: h_th_kpt * self.h_gmqs / (self.h_gmqs - h_th_kpt), ..*self })
    }

    /// Windows cannot lose more heat than the rooms give them (Eq. 361, p. 318).
    #[inline]
    pub fn check_windows(&self, h_ges: f64) -> Result<(), String> {
        if h_ges > self.a_baies * H_IS { Err(format!("envelope: the windows lose {h_ges:.0} W/K, more than the rooms can give them (Eq. 361, p. 318)")) } else { Ok(()) }
    }
}

/// The heat that reaches a room in an hour, without its emitters. W.
#[derive(Clone, Copy, Debug, Default)]
pub struct Gains {
    pub f_s1: f64,
    pub f_s3: f64,
    /// Convective and radiant heat of people, appliances, light and recovered losses.
    pub conv: f64,
    pub rad: f64,
}

/// Shares of the heat: component `group-gains`, pp. 316 to 320. phi_i, phi_l, phi_la and phi_mq.
#[inline]
pub fn group_gains(rules: &Rules, r: &Room, g: &Gains) -> (f64, f64, f64, f64) {
    let after = if rules.light_wall_sun == LightWallSun::AllSunlight { 1.0 } else { 0.9 };
    (
        0.1 * g.f_s1 + g.f_s3 + g.conv,
        r.f_rl * g.rad,
        r.f_rld * after * g.f_s1 + (1.0 - r.f_rl - r.f_rm) * g.rad,
        r.f_rmd * 0.9 * g.f_s1 + r.f_rm * g.rad,
    )
}

/// The temperatures at the end of an hour and their means.
#[derive(Clone, Copy, Debug, Default)]
pub struct Temperatures {
    pub i_mean: f64,
    pub s_mean: f64,
    pub i_end: f64,
    pub s_end: f64,
    pub mq_end: f64,
}

const P_TRM: f64 = 1.0 + H_CI / H_RS;

/// The library takes no temperature below -50 or above 100 °C, with 0.2 K to spare, and stops on it. So this has no answer there either.
#[inline]
pub fn possible(what: &str, theta: f64) -> Result<(), String> {
    if (-50.2..=100.2).contains(&theta) { Ok(()) } else { Err(format!("{what}: a temperature of {theta:.1} °C, outside the range from -50 to 100 °C")) }
}

/// Whether the water in the pipes to emitters or ventilation units leaves the range from -50 to 100 °C, with 0.2 K to spare. The method has no limit there: the power of the emitters counts as infinite, whatever the temperature
/// of the water (p. 576), and Tables 95 (p. 571) and that of p. 612 let the temperatures at design run from -∞ to +∞. So the year goes on, and its answer tells it. At a constant flow the water of an hour with much heat may
/// be that warm (Eqs. 857 and 860). A boiler behind the pipes has a limit of its own, 100 °C for the water in it (pp. 699 and 704).
#[inline]
pub fn extreme(what: &str, w: &Water) -> Result<bool, String> {
    if !(w.departure.is_finite() && w.ret.is_finite()) {
        return Err(format!("{what}: no temperature"));
    }
    Ok([w.departure, w.ret].iter().any(|theta| !(-50.2..=100.2).contains(theta)))
}

impl Temperatures {
    #[inline]
    pub fn check(&self) -> Result<(), String> {
        for theta in [self.i_mean, self.s_mean, self.i_end, self.s_end, self.mq_end] {
            possible("the rooms", theta)?;
        }
        Ok(())
    }
    #[inline]
    pub fn rm_mean(&self) -> f64 {
        P_TRM * self.s_mean + (1.0 - P_TRM) * self.i_mean
    }
    #[inline]
    pub fn rm_end(&self) -> f64 {
        P_TRM * self.s_end + (1.0 - P_TRM) * self.i_end
    }
    #[inline]
    pub fn op_mean(&self, rules: &Rules) -> f64 {
        0.5 * self.i_mean + 0.5 * if rules.operative_weight == OperativeWeight::Surface { self.s_mean } else { self.rm_mean() }
    }
    #[inline]
    pub fn op_end(&self, rules: &Rules) -> f64 {
        0.5 * self.i_end + 0.5 * if rules.operative_weight == OperativeWeight::Surface { self.s_end } else { self.rm_end() }
    }
}

/// The heat balance of one hour: component `group-heat-balance`, pp. 317 to 319. It is linear in the power
/// of the emitters, so one free run and two answers to 1 W stand for the runs of p. 319.
#[derive(Clone, Copy, Debug)]
pub struct HourBalance {
    /// Without any power.
    pub free: Temperatures,
    /// What 1 W to the air changes.
    pub conv: Temperatures,
    /// What 1 W of radiant heat changes.
    pub rad: Temperatures,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct HourInput {
    pub h_gei: f64,
    pub theta_ei_eq: f64,
    pub theta_e: f64,
    pub h_ges: f64,
    /// F_s2 + F_tvc of the windows and phi_sh of walls and bridges, W.
    pub phi_sl: f64,
    pub phi_sh: f64,
    /// phi_mq_seq + phi_mq_ann of the slow masses, W.
    pub phi_slow: f64,
    pub theta_mq_previous: f64,
}

#[inline]
pub fn hour_balance(rules: &Rules, r: &Room, i: &HourInput, gains: (f64, f64, f64, f64)) -> HourBalance {
    let (phi_i, phi_l, phi_la, phi_mq) = gains;
    let phi_s = if r.a_baies == 0.0 { 0.0 } else { (1.0 - i.h_ges / (r.a_baies * H_IS)) * phi_l } + phi_la;
    let sum_air = r.h_gis + i.h_gei;
    let u1 = r.h_gis * i.h_gei / sum_air;
    let u2 = u1 + i.h_ges;
    let sum_s = r.h_gmqs + u2;
    let u3 = r.h_gmqs * u2 / sum_s;
    let share = r.h_gmqs / sum_s;
    let den = r.rate + 0.5 * (u3 + r.h_gemq);
    let to_surface = r.h_gis / sum_air;
    // H_ges θes = H_ges θe + phi_sl, and H_gemq θem likewise.
    let windows = i.h_ges * i.theta_e + i.phi_sl;
    let walls = if r.h_th_kpt == 0.0 { 0.0 } else { r.h_gemq * (i.theta_e + i.phi_sh / r.h_th_kpt) };
    let air = i.h_gei * i.theta_ei_eq + phi_i;
    let at_surface = phi_s + windows + to_surface * air;
    let mq_end = (i.theta_mq_previous * (r.rate - 0.5 * (u3 + r.h_gemq)) + phi_mq + walls + share * at_surface + i.phi_slow) / den;
    let mq_mean = 0.5 * (i.theta_mq_previous + mq_end);
    let temps = |mq_mean: f64, mq_end: f64, at_surface: f64, air: f64| {
        let s_mean = (r.h_gmqs * mq_mean + at_surface) / sum_s;
        let s_end = (r.h_gmqs * mq_end + at_surface) / sum_s;
        Temperatures {
            i_mean: (r.h_gis * s_mean + air) / sum_air,
            s_mean,
            i_end: (r.h_gis * s_end + air) / sum_air,
            s_end,
            mq_end,
        }
    };
    let free = temps(mq_mean, mq_end, at_surface, air);
    let d = share * to_surface / den;
    let conv = temps(0.5 * d, d, to_surface, 1.0);
    // Share of the radiant heat for the surface point, net of the windows (p. 320).
    let f_rs = match rules.emitter_surface {
        EmitterSurface::NetOfWindows => 1.0 - r.f_rm - i.h_ges / (H_IS * r.a_tparois),
        EmitterSurface::AllButMass => 1.0 - r.f_rm,
        EmitterSurface::WindowsOnly => r.f_rl,
        EmitterSurface::LightWallsOnly => 1.0 - r.f_rl - r.f_rm,
    };
    let d = (r.f_rm + share * f_rs) / den;
    let rad = temps(0.5 * d, d, f_rs, 0.0);
    HourBalance { free, conv, rad }
}

impl HourBalance {
    /// The run with the real power.
    #[inline]
    pub fn with_power(&self, conv: f64, rad: f64) -> Temperatures {
        let f = |a: f64, b: f64, c: f64| a + conv * b + rad * c;
        let (a, b, c) = (&self.free, &self.conv, &self.rad);
        Temperatures {
            i_mean: f(a.i_mean, b.i_mean, c.i_mean),
            s_mean: f(a.s_mean, b.s_mean, c.s_mean),
            i_end: f(a.i_end, b.i_end, c.i_end),
            s_end: f(a.s_end, b.s_end, c.s_end),
            mq_end: f(a.mq_end, b.mq_end, c.mq_end),
        }
    }
}

/// The equivalent emitter of the group, for heating and for cooling.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Emitter {
    /// Share of the power that goes straight to the air.
    pub p_em: f64,
    /// Share of the air temperature in what the thermostat sees.
    pub p_sd: f64,
    pub delta_vs: f64,
    pub delta_vt: f64,
    pub delta_presence: f64,
    /// Σ of the shares over 1 less the part lost behind each emitter: heat asked for 1 W to the rooms.
    pub asked: f64,
}

impl Emitter {
    /// The one conventional emitter of the Bbio, p. 513.
    pub const BBIO: Emitter = Emitter { p_em: 0.5, p_sd: 0.5, delta_vs: 0.0, delta_vt: 0.0, delta_presence: 0.0, asked: 1.0 };
}

pub struct NeedInput {
    /// Setpoints with the restart: the higher one for heating, the lower one for cooling.
    pub theta_iich: f64,
    pub theta_iifr: f64,
    pub aut_ch: bool,
    pub aut_fr: bool,
    pub i_clim: bool,
    /// Air and mean radiant temperature at the end of the hour before. Only one option uses them.
    pub theta_i_fin: f64,
    pub theta_rm_fin: f64,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Need {
    /// Before the season, Wh. Cooling is negative.
    pub ch_brut: f64,
    pub fr_brut: f64,
    /// Heat and cold asked of the emitters, Wh.
    pub q_sys_ch: f64,
    pub q_sys_fr: f64,
    pub conv: f64,
    pub rad: f64,
    /// What the operative temperatures lose again: the variations of the emitter.
    pub delta_op: f64,
}

/// Component `heating-and-cooling-need`, pp. 509 to 529.
#[inline]
pub fn need(rules: &Rules, b: &HourBalance, i: &NeedInput, heat: &Emitter, cold: &Emitter) -> Need {
    let set_ch = i.theta_iich + heat.delta_vs + heat.delta_vt + heat.delta_presence;
    let set_fr = i.theta_iifr + cold.delta_vs + cold.delta_vt;
    let (air, rm) = (b.free.i_mean, b.free.rm_mean());
    let sees = |p: f64| p * air + (1.0 - p) * rm;
    let at_start = rules.thermostat_moment == ThermostatMoment::Start;
    let test = |p: f64| if at_start { p * i.theta_i_fin + (1.0 - p) * i.theta_rm_fin } else { sees(p) };
    let heating = test(heat.p_sd) < set_ch;
    let cooling = !heating && test(cold.p_sd) > set_fr;
    if !heating && !cooling {
        return Need::default();
    }
    let (e, set) = if heating { (heat, set_ch) } else { (cold, set_fr) };
    let answer = |t: &Temperatures| e.p_sd * t.i_mean + (1.0 - e.p_sd) * t.rm_mean();
    let per_watt = e.p_em * answer(&b.conv) + (1.0 - e.p_em) * answer(&b.rad);
    let mut phi = (set - sees(e.p_sd)) / per_watt;
    if !i.i_clim || (at_start && heating) {
        phi = phi.max(0.0);
    }
    if at_start && cooling {
        phi = phi.min(0.0);
    }
    let mut n = Need { ch_brut: phi.max(0.0), fr_brut: phi.min(0.0), ..Default::default() };
    if (heating && i.aut_ch) || (cooling && i.aut_fr) {
        n.conv = e.p_em * phi;
        n.rad = (1.0 - e.p_em) * phi;
        if phi > 0.0 {
            n.q_sys_ch = phi * heat.asked;
            n.delta_op = heat.delta_vt + heat.delta_vs;
        } else if phi < 0.0 {
            n.q_sys_fr = phi * cold.asked;
            n.delta_op = cold.delta_vs + cold.delta_vt;
        }
    }
    n
}

/// Eq. 58, p. 76: the operative temperature above which an hour is too warm, that of category 1.
#[inline]
pub fn warm_limit(rules: &Rules, theta_iifr: f64, theta_rm: f64) -> f64 {
    if rules.hot_gap_limit == HotGapLimit::Setpoint { theta_iifr } else { theta_iifr.max(0.33 * theta_rm + 18.8 + 2.0) }
}

/// Component `comfort-gaps`, pp. 75 to 77: the cold gap and the warm gap of an occupied hour, K.
#[inline]
pub fn comfort_gaps(rules: &Rules, theta_op: f64, theta_iich: f64, theta_iifr: f64, theta_rm: f64) -> (f64, f64) {
    let limit = warm_limit(rules, theta_iifr, theta_rm);
    let half = if rules.warm_gap == WarmGap::Whole { 1.0 } else { 0.5 };
    // Eq. 61 as printed takes the factor of the cold indicator, which is 0 in a warm hour.
    ((theta_iich - theta_op).max(0.0), half * (theta_op - limit).max(0.0))
}

/// Component `water-balance-of-a-group`, pp. 544 to 548. Moisture made in the rooms in kg/h.
#[inline]
pub fn water_balance(e: &Entering, made: f64, volume: f64, rho_int: f64, omega: f64) -> f64 {
    let a_int = made / 3600.0;
    let m_air = volume * rho_int;
    if e.q > 0.0 {
        let a = (e.q_omega + a_int) / e.q - omega;
        omega + a * (1.0 - (-e.q / m_air * 3600.0).exp())
    } else {
        omega + a_int * 3600.0 / m_air
    }
}

/// Component `cooling-coils-of-the-emitters`, pp. 526 to 528: a cold coil in the air of the rooms.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Coil {
    /// Its temperature at design: halfway between the water that enters and leaves.
    pub theta: f64,
    /// The flow of its water follows the need, and so its temperature does.
    pub modulated: bool,
    /// A refrigerant evaporates in it. Where it has no fan of its own that is given, it keeps its temperature.
    pub direct: bool,
}

impl Coil {
    /// The refrigerant of an air conditioner evaporates in the unit, by convention at 9 °C.
    pub const REFRIGERANT: Coil = Coil { theta: 9.0, modulated: false, direct: true };
    /// The same, if the unit follows the need: as warm as the need allows, and never colder than 9 °C (Eqs. 817, 819 and 820, p. 527).
    pub const REFRIGERANT_BY_NEED: Coil = Coil { modulated: true, ..Coil::REFRIGERANT };

    /// The air that it cools to its temperature, kg/s, and the moisture of saturated air there. `q_sys_fr` is the cold in Wh, 0 or below, `theta_i` the mean temperature of the air of the rooms, and
    /// `blown` what its fans move, kg/s.
    pub fn air(&self, q_sys_fr: f64, theta_i: f64, blown: f64) -> (f64, f64) {
        let (air, theta) = if self.modulated {
            let air = 0.8 * blown;
            (air, if air > 0.0 { self.theta.max(theta_i + q_sys_fr / (C_A * air)) } else { self.theta })
        } else {
            (if theta_i > self.theta { -q_sys_fr / (C_A * (theta_i - self.theta)) } else { 0.0 }, self.theta)
        };
        (air, 1e-3 * (18.8161 - 4110.34 / (theta + 235.0)).exp())
    }
}

/// The moisture at the end of the hour in the rooms with this `part` of the cooling of a group, and the cold in Wh that condensed the water, 0 or below, for coils whose temperature follows the need. Each of them has its share of the
/// cooling of the group, its own rooms, and the air of its own fan, m³/h: `fans` (Eqs. 814 to 820 and 835 to 838, pp. 526, 527, 549 and 550). `cold`: that of them all in Wh, 0 or below. The moisture is their mean by share.
/// What the fans leave of the part are emitters without such a coil: units with a refrigerant that keep 9 °C, or with water none that dries. `dries`: the part of those with a refrigerant that dries the air, by the air that their cold needs (Eqs. 817 and 822, p. 527).
#[allow(clippy::too_many_arguments)]
pub fn water_balance_of_units(e: &Entering, made: f64, volume: f64, rho_int: f64, omega: f64, part: f64, coil: &Coil, cold: f64, theta_i: f64, fans: impl Iterator<Item = (f64, f64)>, dries: f64) -> (f64, f64) {
    let unit = |share: f64, coil: &Coil, blown: f64| water_balance_with_drying(e, made, volume, rho_int, omega, share, coil.air(cold * (share / part), theta_i, rho_int * blown / 3600.0), true);
    let (mut left, mut sum, mut latent) = (part, 0.0, 0.0);
    for (share, blown) in fans {
        let (end, more) = unit(share, coil, blown);
        left -= share;
        sum += share * end;
        latent += more;
    }
    let keeps = if coil.direct { dries * left } else { 0.0 };
    if keeps > 1e-9 {
        let (end, more) = unit(keeps, &Coil { modulated: false, ..*coil }, 0.0);
        left -= keeps;
        sum += keeps * end;
        latent += more;
    }
    if left > 1e-9 {
        sum += left * water_balance(e, made, volume, rho_int, omega);
    }
    (sum / part, latent)
}

/// Component `water-balance-with-drying`, pp. 544 to 550, for the rooms of one emitter with this `part` of the group: their moisture at the end of the hour, and the cold in Wh
/// that condensed the water, 0 or below. `coil`: the air that it cools and the moisture of that air. `cools`: the group is cooled in this hour.
pub fn water_balance_with_drying(e: &Entering, made: f64, volume: f64, rho_int: f64, omega: f64, part: f64, (coil, dry): (f64, f64), cools: bool) -> (f64, f64) {
    const HOUR: f64 = 3600.0;
    let without = water_balance(e, made, volume, rho_int, omega);
    if !cools || !(coil > 0.0) || !(part > 0.0) {
        return (without, 0.0);
    }
    let vapour = e.q_omega + made / HOUR;
    let m_air = volume * rho_int;
    // Eqs. 831 to 833: how far the moisture would go, and which part of the air is renewed or dried each second.
    let far = |coil: f64, from: f64| (part * vapour + coil * dry) / (part * e.q + coil) - from;
    let pace = |coil: f64| (part * e.q + coil) / (part * m_air);
    let after = |coil: f64, time: f64, from: f64| if e.q > 0.0 || coil > 0.0 { from - far(coil, from) * (-pace(coil) * time).exp_m1() } else { from + vapour * time / m_air };
    let mean = |time: f64, from: f64| {
        let x = pace(coil) * time;
        // For a short time the mean of Eq. 832 by its series.
        from + far(coil, from) * if x < 1e-4 { x / 2.0 - x * x / 6.0 } else { 1.0 + (-x).exp_m1() / x }
    };
    let time_to = |coil: f64, from: f64| if e.q > 0.0 || coil > 0.0 { -(-(dry - from) / far(coil, from)).ln_1p() / pace(coil) } else { (dry - from) * m_air / vapour };
    let (end, time, moist) = if omega >= dry {
        let all_the_time = after(coil, HOUR, omega);
        if vapour >= e.q * dry || all_the_time >= dry {
            (all_the_time, HOUR, mean(HOUR, omega))
        } else {
            // It stops once the air is as dry as the coil makes it.
            let time = time_to(coil, omega);
            (after(0.0, HOUR - time, dry), time, mean(time, omega))
        }
    } else if without <= dry {
        return (without, 0.0);
    } else {
        let time = HOUR - time_to(0.0, omega);
        (after(coil, time, dry), time, mean(time, dry))
    };
    // Eq. 836, with 2500 kJ for each kg.
    (end, -2500.0 / 3.6 * time * coil * (moist - dry).max(0.0))
}
