//! The air of the house: `zone-wind-leaks` (pp. 144 to 152), `zone-air-balance` (pp. 142 to 160),
//! `bbio-ventilation-flows` and `bbio-ventilation` (pp. 324 to 341).

use crate::rules::*;

/// Density of moist air, kg/m³ (p. 142).
#[inline]
pub fn rho_moist(theta: f64, omega: f64) -> f64 {
    1.2 * 292.0 / (273.0 + theta) * ((1.0 + omega) / (1.0 + omega * (28.976 / 18.0)))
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

/// Component `zone-wind-leaks`, pp. 144 to 152, for a house: air crosses it and people sleep in it.
/// Areas in m² of facade (within 30° of the vertical) and roof, with the windows in them.
pub fn zone_wind_leaks(h_zone: f64, h_plancher: f64, q_4pa_surf: f64, a_facade: f64, a_roof: f64) -> Leaks {
    let h_moy = h_plancher + 0.5 * h_zone;
    let (cp_v, cp_s, cp_t) = pressure_coefficients(if h_moy <= 15.0 { 0 } else if h_moy <= 50.0 { 1 } else { 2 });
    let k = 4f64.powf(2.0 / 3.0);
    Leaks { cp_v, cp_s, cp_t, c_def_facade: a_facade * q_4pa_surf / k, c_def_toit: a_roof * q_4pa_surf / k, vertical: false, roof_at: None }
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
        if leaks.c_def_facade + leaks.c_def_toit <= 0.0 {
            return Err("envelope: a house without any leak has no air balance in this program: give a permeability above 0".into());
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
        })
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
        let rho_e = rho_moist(theta_ext, we);
        let rho_i = rho_moist(theta_i, omega_i);
        let q = 0.5 * rho_e * wind * wind;
        let g = 9.81 * (rho_i - rho_e);
        let (v, s, t) = (self.leaks.cp_v * q, self.leaks.cp_s * q, self.leaks.cp_t * q);
        let z = &self.z;
        let leak = [v + g * z[0], v + g * z[1], s + g * z[0], s + g * z[1], t + g * z[2]];
        let same = z[3] == z[4];
        let inlet = [v + g * z[3], s + g * z[3], v + g * z[4], s + g * z[4]];
        let n_in = if self.k_in == 0.0 && self.k_above == 0.0 { 0 } else if same { 2 } else { 4 };
        let twice = if same { 2.0 } else { 1.0 };
        // Net mass flow into the house and its slope. It falls when the pressure rises.
        let net = |p: f64| {
            let (mut f, mut d) = (mech, 0.0);
            let c = cube_roots_of(&leak, p);
            for (i, pn) in leak.iter().enumerate() {
                let dp = pn - p;
                let c = c[i];
                let k = if i == 4 { self.k_roof } else { self.k_facade };
                let rho = if dp > 0.0 { rho_e } else { rho_i };
                f += rho * k * c * c * dp.signum();
                d -= rho * k * (2.0 / 3.0) / c.max(1e-7);
            }
            for pn in &inlet[..n_in] {
                let dp = pn - p;
                let (q, s) = self.inlet(dp);
                let rho = if dp > 0.0 { rho_e } else { rho_i };
                f += twice * rho * q;
                d -= twice * rho * s;
            }
            (f, d)
        };
        // Newton while it halves the error. Where the pressure on an opening is nearly 0 its flow is so steep that Newton
        // jumps to and fro: there a chord between two pressures of which one is too low and the other too high, or their middle.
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
        let mut out = AirFlows { p_ib: p, rho_int: rho_i, ..Default::default() };
        let c = cube_roots_of(&leak, p);
        for (i, pn) in leak.iter().enumerate() {
            let dp = pn - p;
            let c = c[i];
            let m = (if dp > 0.0 { rho_e } else { -rho_i }) * if i == 4 { self.k_roof } else { self.k_facade } * c * c;
            out.q_m_def += m;
            out.q_m_neuf_def += m.max(0.0);
        }
        for pn in &inlet[..n_in] {
            let dp = pn - p;
            let m = twice * if dp > 0.0 { rho_e } else { rho_i } * self.inlet(dp).0;
            out.q_m_ea += m;
            out.q_m_neuf_ea += m.max(0.0);
        }
        out
    }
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
/// supplied and extracted in kg/s (the latter negative).
#[inline]
pub fn bbio_ventilation(theta_ext: f64, we: f64, q_souffle: f64, q_repris: f64, theta_i: f64, omega_i: f64) -> (f64, f64, f64) {
    let t = theta_ext + 0.5 * (theta_i - theta_ext);
    (t, rho_moist(t, we) * q_souffle / 3600.0, -rho_moist(theta_i, omega_i) * q_repris / 3600.0)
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
