//! The air of the house: `zone-wind-leaks` (pp. 144 to 152), `zone-air-balance` (pp. 142 to 160),
//! `bbio-ventilation-flows` and `bbio-ventilation` (pp. 324 to 341).

use crate::rules::*;

/// Density of moist air, kg/m³ (p. 142).
#[inline]
pub fn rho_moist(theta: f64, omega: f64) -> f64 {
    1.2 * 292.0 / (273.0 + theta) * ((1.0 + omega) / (1.0 + omega * (28.976 / 18.0)))
}

/// The same for the air that enters and leaves the rooms (Eqs. 131 to 133, p. 142): outdoors, in the rooms and blown in. `dry`, from `dry_air`: without the factor for its moisture.
/// The balance of water and the sheets of fans, ducts and coils keep their own density.
#[inline]
pub fn density(dry: bool, theta: f64, omega: f64) -> f64 {
    if dry { 1.2 * 292.0 / (273.0 + theta) } else { rho_moist(theta, omega) }
}

/// Rule `SUPPLY_AIR_DENSITY_AT_20C`: the same for the air that a unit with supply and extraction blows in, at its own temperature in this hour. `closest`: without moisture and with 1.2 kg/m³ at 20 °C, as the unit itself counts it (Eqs. 412 and 564), and not at 19 °C.
/// The Bbio has no such unit, and does not ask for it.
#[inline]
pub fn supply_density(rules: &Rules, dry: bool, theta: f64, omega: f64) -> f64 {
    if rules.supply_density == SupplyDensity::Closest { 1.2 * 293.0 / (273.0 + theta) } else { density(dry, theta, omega) }
}

/// Rule `AIR_DENSITY_WITHOUT_HUMIDITY`, for every use.
pub fn dry_air(rules: &Rules) -> bool {
    rules.air_density == AirDensity::Closest
}

/// What the leaks and the wind have the whole year.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Leaks {
    pub cp_v: f64,
    pub cp_s: f64,
    pub cp_t: f64,
    pub c_def_facade: f64,
    pub c_def_toit: f64,
    pub vertical: bool,
    /// The rule AIR_BETWEEN_STOREYS: height of the leaks in the roof above the floor. The inlets then stay together, as in one storey.
    pub roof_at: Option<f64>,
}

/// Table 23 (p. 146), an ordinary site, for a zone that air crosses: wind, lee and roof. Band 0 up to 15 m, 1 up to 50 m, 2 above.
pub fn pressure_coefficients(band: usize) -> (f64, f64, f64) {
    [(0.25, -0.5, -0.6), (0.45, -0.5, -0.6), (0.8, -0.7, -0.7)][band]
}

/// Row of Table 23 for the middle of the zone, m above the ground (p. 145).
pub fn wind_band(h_zone: f64, h_plancher: f64) -> usize {
    let h_moy = h_plancher + 0.5 * h_zone;
    if h_moy <= 15.0 { 0 } else if h_moy <= 50.0 { 1 } else { 2 }
}

/// Table 24 (p. 145): the coefficients of a zone that air cannot cross.
pub const NOT_CROSSED: (f64, f64, f64) = (0.05, -0.05, 0.0);

/// Table 22 (p. 143): whether air crosses a zone, by its use. `flats`: all flats go through and their inside doors leave a gap. Only read for use 2.
pub fn air_crosses(usage: u8, flats: bool) -> bool {
    match usage {
        2 => flats,
        8 | 9 | 19 => false,
        _ => true,
    }
}

/// Façade and roof of one group with their windows, m², and the leaks at 4 Pa in m³/h per m² after the corrections of p. 153.
#[derive(Clone, Copy, Debug, Default)]
pub struct Skin {
    pub facade: f64,
    pub roof: f64,
    pub q_4pa_surf: f64,
}

/// Eq. 150 with pp. 153 and 154: leaks at 4 Pa in m³/h per m² for uses 1 to 28. `measured` gives the result of a test and whether it was made on a
/// sample; without one Table 30 gives the value, to which nothing is added. `unfinished`: work that can still make leaks remains to be done.
pub fn q_4pa_surf(usage: u8, measured: Option<(f64, bool)>, unfinished: bool) -> f64 {
    match measured {
        Some((q, sampled)) => (if sampled { 1.2 * q } else { q }) + if unfinished { 0.3 } else { 0.0 },
        None => match usage {
            1 => 0.6,
            2 => 1.0,
            17 | 22..=24 => 3.0,
            _ => 1.7,
        },
    }
}

/// Eqs. 139, 140 and 150 (pp. 146 and 151): the leaks of the zone, shared out over its groups by area. Coefficients of façade and roof for each group.
/// The reading groups-with-different-permeability: every group then has the same leaks per m².
pub fn shared_leaks(groups: &[Skin]) -> Vec<(f64, f64)> {
    let k = 4f64.powf(2.0 / 3.0);
    let share = |area: fn(&Skin) -> f64| {
        let all: f64 = groups.iter().map(area).sum();
        let leaks: f64 = groups.iter().map(|g| area(g) * g.q_4pa_surf / k).sum();
        groups.iter().map(move |g| if all > 0.0 { area(g) / all * leaks } else { 0.0 }).collect::<Vec<_>>()
    };
    share(|g| g.facade).into_iter().zip(share(|g| g.roof)).collect()
}

/// Component `zone-wind-leaks`, pp. 143 to 154, for all groups of a zone. `sleeps`: people live or stay the night there. `crossed` comes from `air_crosses`.
pub fn leaks_of_a_zone(h_zone: f64, h_plancher: f64, sleeps: bool, crossed: bool, groups: &[Skin]) -> Vec<Leaks> {
    let (cp_v, cp_s, cp_t) = if crossed { pressure_coefficients(wind_band(h_zone, h_plancher)) } else { NOT_CROSSED };
    let vertical = !sleeps && h_zone >= 3.0;
    shared_leaks(groups).into_iter().map(|(c_def_facade, c_def_toit)| Leaks { cp_v, cp_s, cp_t, c_def_facade, c_def_toit, vertical, roof_at: None }).collect()
}

/// The same for a house of one group: air crosses it and people sleep in it.
/// Areas in m² of facade (within 30° of the vertical) and roof, with the windows in them.
pub fn zone_wind_leaks(h_zone: f64, h_plancher: f64, q_4pa_surf: f64, a_facade: f64, a_roof: f64) -> Leaks {
    leaks_of_a_zone(h_zone, h_plancher, true, true, &[Skin { facade: a_facade, roof: a_roof, q_4pa_surf }])[0]
}

/// The air inlets of the house together (pp. 147 to 150).
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Inlets {
    pub self_regulating: bool,
    pub m: f64,
    pub m_prime: f64,
    pub dp_1: f64,
    pub dp_2: f64,
    /// What remains of the flow when it goes backward.
    pub r: f64,
}

impl Inlets {
    /// Flow in m³/s at 1 Pa for a module of 1 m³/h.
    fn unit() -> f64 {
        0.68 * (2.0f64 / 1.2).sqrt() * (1e-4 * 0.5f64.sqrt())
    }
}

/// The balance with what does not change in the year worked out.
#[derive(Clone, Copy, Debug)]
pub struct AirBalance {
    leaks: Leaks,
    inlets: Inlets,
    /// Heights of the leaks low, high and in the roof, and of the inlets low and high, m.
    z: [f64; 5],
    k_facade: f64,
    k_roof: f64,
    k_in: f64,
    k_out: f64,
    line_a: f64,
    line_b: f64,
    k_above: f64,
    dry: bool,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct AirFlows {
    pub p_ib: f64,
    pub q_m_def: f64,
    pub q_m_ea: f64,
    pub q_m_neuf_def: f64,
    pub q_m_neuf_ea: f64,
    pub rho_int: f64,
}

impl AirBalance {
    pub fn new(rules: &Rules, leaks: Leaks, inlets: Inlets, z: f64, h_plancher: f64, h_zone: f64) -> Result<Self, String> {
        if leaks.c_def_facade + leaks.c_def_toit <= 0.0 {
            return Err("envelope: a house without any leak has no air balance in this program: give a permeability above 0".into());
        }
        Self::of_a_group(rules, leaks, inlets, z, h_plancher, h_zone)
    }

    /// A group that shares the pressure of its zone. It may be without leaks, but not the whole zone.
    pub fn of_a_group(rules: &Rules, leaks: Leaks, inlets: Inlets, z: f64, h_plancher: f64, h_zone: f64) -> Result<Self, String> {
        let h = h_zone.min(if leaks.vertical { 15.0 } else { 3.0 });
        let split = leaks.vertical && leaks.roof_at.is_none();
        let h_in = if split { h } else { h_zone.min(3.0) };
        let z0 = match rules.altitudes {
            Altitudes::AsPrinted => z + h_plancher,
            Altitudes::Floor => 0.0,
            Altitudes::Ground => h_plancher,
        };
        let mut leak = [0.25, 0.75];
        let mut inlet = if split { [0.25, 0.75] } else { [0.92, 0.92] };
        match rules.opening_heights {
            OpeningHeights::EachItsOwn => {}
            OpeningHeights::Leaks => inlet = leak,
            OpeningHeights::Inlets => leak = inlet,
        }
        let k = Inlets::unit();
        let (m, m2) = (k * inlets.m, k * inlets.m_prime);
        let (mut line_a, mut line_b) = (0.0, 0.0);
        if inlets.self_regulating {
            if inlets.dp_1 < 0.0 || inlets.dp_1 >= inlets.dp_2 {
                return Err("ventilation: the regulation of the inlets needs 0 <= dP_1 < dP_2".into());
            }
            if inlets.m_prime * inlets.m_prime * inlets.dp_2 < inlets.m * inlets.m * inlets.dp_1 {
                return Err("ventilation: the inlets would let through less air at dP_2 than at dP_1 (p. 150)".into());
            }
            let (q1, q2) = (m * inlets.dp_1.sqrt(), m2 * inlets.dp_2.sqrt());
            line_a = (q2 - q1) / (inlets.dp_2 - inlets.dp_1);
            line_b = (q2 * inlets.dp_1 - q1 * inlets.dp_2) / (inlets.dp_2 - inlets.dp_1);
        }
        Ok(AirBalance {
            leaks,
            inlets,
            z: [z0 + leak[0] * h, z0 + leak[1] * h, z0 + leaks.roof_at.unwrap_or(h), z0 + inlet[0] * h_in, z0 + inlet[1] * h_in],
            k_facade: leaks.c_def_facade / 4.0 / 3600.0,
            k_roof: leaks.c_def_toit / 3600.0,
            k_in: m / 4.0,
            k_out: m / 4.0 * inlets.r,
            line_a: line_a / 4.0,
            line_b: line_b / 4.0,
            k_above: m2 / 4.0,
            dry: false,
        })
    }

    /// With the densities of `dry_air`.
    pub fn with_dry_air(self, dry: bool) -> Self {
        AirBalance { dry, ..self }
    }

    /// One inlet of the four places: flow in m³/s and its slope.
    #[inline(always)]
    fn inlet(&self, dp: f64) -> (f64, f64) {
        if self.k_in == 0.0 && self.k_above == 0.0 {
            return (0.0, 0.0);
        }
        if dp < 0.0 {
            let q = self.k_out * (-dp).sqrt();
            return (-q, 0.5 * q / -dp);
        }
        let i = &self.inlets;
        if !i.self_regulating || dp <= i.dp_1 {
            let q = self.k_in * dp.sqrt();
            (q, if dp > 0.0 { 0.5 * q / dp } else { 0.0 })
        } else if dp <= i.dp_2 {
            let q = self.line_a * dp - self.line_b;
            (q.abs(), if q < 0.0 { -self.line_a } else { self.line_a })
        } else {
            let q = self.k_above * dp.sqrt();
            (q, 0.5 * q / dp)
        }
    }

    /// Component `zone-air-balance`, pp. 142 to 160, for a house of one group. `mech` is all the air that
    /// ventilation blows in less what it draws out, kg/s. `guess` is any pressure to start from.
    #[inline]
    pub fn solve(&self, theta_ext: f64, we: f64, wind: f64, theta_i: f64, omega_i: f64, mech: f64, guess: f64) -> AirFlows {
        self.solve_behind(None, theta_ext, we, wind, theta_i, omega_i, mech, guess)
    }

    /// The same with the temperature `theta_an` of the air at the inlets, if they take it from a sunspace.
    #[inline]
    #[allow(clippy::too_many_arguments)]
    pub fn solve_behind(&self, theta_an: Option<f64>, theta_ext: f64, we: f64, wind: f64, theta_i: f64, omega_i: f64, mech: f64, guess: f64) -> AirFlows {
        let o = self.openings(density(self.dry, theta_ext, we), theta_an.map(|t| density(self.dry, t, we)), wind, theta_i, omega_i);
        let p = pressure(
            |p| {
                let mut net = (mech, 0.0);
                o.add(p, &mut net);
                net
            },
            guess,
        );
        o.flows(p)
    }

    /// The openings of a group in one hour, with the pressures outside them. `rho_an`: the density of the air at the inlets if it is not that of outdoors (Eq. 134, p. 142). The pressures keep the full wind and the outdoor air
    /// (reading inlets-behind-a-buffer-space).
    #[inline(always)]
    fn openings(&self, rho_e: f64, rho_an: Option<f64>, wind: f64, theta_i: f64, omega_i: f64) -> Openings<'_> {
        let rho_i = density(self.dry, theta_i, omega_i);
        let q = 0.5 * rho_e * wind * wind;
        let g = 9.81 * (rho_i - rho_e);
        let (v, s, t) = (self.leaks.cp_v * q, self.leaks.cp_s * q, self.leaks.cp_t * q);
        let z = &self.z;
        let same = z[3] == z[4];
        Openings {
            b: self,
            rho_e,
            rho_an: rho_an.unwrap_or(rho_e),
            rho_i,
            rho_int: if self.dry { rho_moist(theta_i, omega_i) } else { rho_i },
            leak: [v + g * z[0], v + g * z[1], s + g * z[0], s + g * z[1], t + g * z[2]],
            inlet: [v + g * z[3], s + g * z[3], v + g * z[4], s + g * z[4]],
            n_in: if self.k_in == 0.0 && self.k_above == 0.0 { 0 } else if same { 2 } else { 4 },
            twice: if same { 2.0 } else { 1.0 },
        }
    }
}

/// The openings of one group in one hour: the pressures P_n of pp. 143, 149 and 152, Pa, and the density of the air outdoors and indoors.
struct Openings<'a> {
    b: &'a AirBalance,
    rho_e: f64,
    /// Density of the air that enters through the inlets.
    rho_an: f64,
    rho_i: f64,
    /// Density of the air indoors with its moisture, for the balance of water.
    rho_int: f64,
    leak: [f64; 5],
    inlet: [f64; 4],
    n_in: usize,
    twice: f64,
}

impl Openings<'_> {
    /// Adds the net mass flow into the group at a pressure, and its slope. It falls when the pressure rises.
    #[inline(always)]
    fn add(&self, p: f64, net: &mut (f64, f64)) {
        let b = self.b;
        let c = cube_roots_of(&self.leak, p);
        for (i, pn) in self.leak.iter().enumerate() {
            let dp = pn - p;
            let c = c[i];
            let k = if i == 4 { b.k_roof } else { b.k_facade };
            let rho = if dp > 0.0 { self.rho_e } else { self.rho_i };
            net.0 += rho * k * c * c * dp.signum();
            net.1 -= rho * k * (2.0 / 3.0) / c.max(1e-7);
        }
        for pn in &self.inlet[..self.n_in] {
            let dp = pn - p;
            let (q, s) = b.inlet(dp);
            let rho = if dp > 0.0 { self.rho_an } else { self.rho_i };
            net.0 += self.twice * rho * q;
            net.1 -= self.twice * rho * s;
        }
    }

    /// The flows at the pressure that was found.
    #[inline(always)]
    fn flows(&self, p: f64) -> AirFlows {
        let b = self.b;
        let mut out = AirFlows { p_ib: p, rho_int: self.rho_int, ..Default::default() };
        let c = cube_roots_of(&self.leak, p);
        for (i, pn) in self.leak.iter().enumerate() {
            let dp = pn - p;
            let c = c[i];
            let m = (if dp > 0.0 { self.rho_e } else { -self.rho_i }) * if i == 4 { b.k_roof } else { b.k_facade } * c * c;
            out.q_m_def += m;
            out.q_m_neuf_def += m.max(0.0);
        }
        for pn in &self.inlet[..self.n_in] {
            let dp = pn - p;
            let m = self.twice * if dp > 0.0 { self.rho_an } else { self.rho_i } * b.inlet(dp).0;
            out.q_m_ea += m;
            out.q_m_neuf_ea += m.max(0.0);
        }
        out
    }
}

/// The pressure at which `net`, a mass flow with its slope, is 0. It falls when the pressure rises.
/// Newton while it halves the error. Where the pressure on an opening is nearly 0 its flow is so steep that Newton
/// jumps to and fro: there a chord between two pressures of which one is too low and the other too high, or their middle.
#[inline(always)]
fn pressure(net: impl Fn(f64) -> (f64, f64), guess: f64) -> f64 {
    let (mut lo, mut hi) = ((f64::NEG_INFINITY, 0.0), (f64::INFINITY, 0.0));
    let mut p = guess;
    let mut before = f64::INFINITY;
    let mut step = 1.0;
    let mut chord = false;
    for _ in 0..200 {
        let (f, d) = net(p);
        if f > 0.0 {
            lo = (p, f);
        } else if f < 0.0 {
            hi = (p, f);
        } else {
            break;
        }
        let mut next = p - f / d;
        let inside = next > lo.0 && next < hi.0;
        if !inside || f.abs() > 0.5 * before {
            if lo.0.is_finite() && hi.0.is_finite() {
                chord = !chord;
                let c = (lo.0 * hi.1 - hi.0 * lo.1) / (hi.1 - lo.1);
                next = if chord && c > lo.0 && c < hi.0 { c } else { 0.5 * (lo.0 + hi.0) };
            } else if !inside {
                step *= 4.0;
                next = if lo.0.is_finite() { lo.0 + step } else { hi.0 - step };
            }
        }
        before = f.abs();
        let moved = (next - p).abs();
        p = next;
        if moved < 1e-11 * p.abs().max(1.0) || hi.0 - lo.0 < 1e-11 {
            break;
        }
    }
    p
}

/// What `zone_air_balance` needs of a group: its openings, its air in °C and its moisture at the end of the hour before, the air that the ventilation blows in less what it draws out in kg/s, and the temperature of the air at its inlets if it
/// comes from a sunspace.
pub type GroupAir<'a> = (&'a AirBalance, f64, f64, f64, Option<f64>);

/// Component `zone-air-balance`, pp. 142 to 160, for a zone of several groups: one pressure for all of them (Eq. 167, p. 157).
/// `groups`: the balance of each, its air temperature and moisture at the end of the hour before, and what ventilation blows in less what
/// it draws out, kg/s. Into `flows` come those of each group and into `hall` q_m_hall (Eqs. 168 and 170): kg/s that the group takes from the hall, negative if it gives.
pub fn zone_air_balance(groups: &[GroupAir], theta_ext: f64, we: f64, wind: f64, guess: f64, flows: &mut Vec<AirFlows>, hall: &mut Vec<f64>) {
    // All groups of a zone have the same use.
    let rho_e = density(groups.first().is_some_and(|g| g.0.dry), theta_ext, we);
    let openings: Vec<Openings> = groups.iter().map(|(b, theta, omega, _, theta_an)| b.openings(rho_e, theta_an.map(|t| density(b.dry, t, we)), wind, *theta, *omega)).collect();
    let mech: f64 = groups.iter().map(|g| g.3).sum();
    let p = pressure(
        |p| {
            let mut net = (mech, 0.0);
            for o in &openings {
                o.add(p, &mut net);
            }
            net
        },
        guess,
    );
    flows.clear();
    hall.clear();
    for (o, g) in openings.iter().zip(groups) {
        let f = o.flows(p);
        hall.push(-(f.q_m_def + f.q_m_ea + g.3));
        flows.push(f);
    }
}

/// A flow into or out of the hall below this is a trace of the solution and counts as nothing, kg/s (how_to_use of `imaginary-hall`).
pub const NO_FLOW: f64 = 1e-9;

/// Component `imaginary-hall`, pp. 133, 134 and 158: temperature and moisture of the air that the groups give to a hall that only mixes it. For each
/// group q_m_hall, its air temperature at the end of this hour and its moisture at the end of the hour before. `None` if no group gives any.
pub fn imaginary_hall(groups: impl Iterator<Item = (f64, f64, f64)>) -> Option<(f64, f64)> {
    let (mut q, mut theta, mut omega) = (0.0, 0.0, 0.0);
    for (q_m_hall, theta_i, omega_i) in groups {
        let given = if q_m_hall < -NO_FLOW { -q_m_hall } else { 0.0 };
        if given > 0.0 {
            q += given;
            theta += theta_i * given;
            omega += omega_i * given;
        }
    }
    (q > 0.0).then(|| (theta / q, omega / q))
}

/// Cube root of a number from 0, right to about 1e-14 of itself: a first guess from the bits, then Halley twice.
/// The one of the standard library takes three quarters of the time of a Bbio in WebAssembly.
#[inline]
pub fn cube_root(a: f64) -> f64 {
    let mut y = f64::from_bits(a.to_bits() / 3 + 0x2A9F_7893_0000_0000);
    for _ in 0..2 {
        let r = y * y * y;
        y *= (r + 2.0 * a) / (2.0 * r + a);
    }
    y
}

/// `cube_root` of the size of each difference with `p`. The first four go side by side, which gives the same numbers sooner.
#[inline(always)]
fn cube_roots_of(at: &[f64; 5], p: f64) -> [f64; 5] {
    let a = [(at[0] - p).abs(), (at[1] - p).abs(), (at[2] - p).abs(), (at[3] - p).abs()];
    let mut y = a.map(|a| f64::from_bits(a.to_bits() / 3 + 0x2A9F_7893_0000_0000));
    for _ in 0..2 {
        for (y, a) in y.iter_mut().zip(&a) {
            let r = *y * *y * *y;
            *y *= (r + 2.0 * a) / (2.0 * r + a);
        }
    }
    [y[0], y[1], y[2], y[3], cube_root((at[4] - p).abs())]
}

/// The conventional balanced ventilation of the Bbio for a home: `bbio-ventilation-flows`, pp. 332 to 338.
/// Mean of 14 hours a week at the high flow and the rest at the normal flow. m³/h, extracted air positive.
pub fn bbio_ventilation_flow(pointe: f64, base: f64) -> f64 {
    (pointe * 14.0 + base * (168.0 - 14.0)) / 168.0
}

/// Component `bbio-ventilation`, pp. 324, 325 and 155: temperature of the supplied air, and the mass flows
/// supplied and extracted in kg/s (the latter negative). `dry`: see `density`.
#[inline]
pub fn bbio_ventilation(dry: bool, theta_ext: f64, we: f64, q_souffle: f64, q_repris: f64, theta_i: f64, omega_i: f64) -> (f64, f64, f64) {
    let t = theta_ext + 0.5 * (theta_i - theta_ext);
    (t, density(dry, t, we) * q_souffle / 3600.0, -density(dry, theta_i, omega_i) * q_repris / 3600.0)
}

#[test]
fn cube_roots() {
    assert!(cube_root(0.0) < 1e-90);
    let mut a = 1e-15;
    while a < 1e6 {
        assert!((cube_root(a) / a.cbrt() - 1.0).abs() < 3e-14, "{a} {}", cube_root(a) / a.cbrt() - 1.0);
        a *= 1.0137;
    }
}

/// Table 56-1 (pp. 334 and 335): air in m³/h per m² of reference area in occupied hours and in empty ones, for the uses 3 to 28.
const AIR_BY_USE: [(f64, f64); 26] = [
    (4.0, 0.42), (7.2, 0.38), (4.7, 0.38), (5.6, 0.46), (7.4, 0.6), (3.0, 3.0), (2.0, 2.2), (8.0, 0.0), (7.0, 0.0), (4.7, 0.75), (10.0, 0.5), (10.0, 0.5), (10.0, 0.5),
    (10.0, 0.5), (3.7, 0.0), (6.7, 6.7), (4.5, 4.5), (4.5, 4.5), (4.5, 0.0), (4.0, 0.3), (3.1, 0.0), (3.1, 0.0), (3.0, 0.0), (8.0, 0.3), (8.0, 0.3), (3.0, 0.0),
];

/// `bbio-ventilation-flows` for the uses 3 to 28 (p. 334): the flow in m³/h of an empty hour and of an occupied one, as much in as out. `sref`: `SREF_gr`.
/// The least flow of 60 m³/h is that of each group (reading floor-of-60).
pub fn bbio_flows_of_other_uses(usage: u8, sref: f64) -> (f64, f64) {
    let (occupied, empty) = AIR_BY_USE[usage as usize - 3];
    ((empty * sref).max(60.0), occupied * sref)
}
