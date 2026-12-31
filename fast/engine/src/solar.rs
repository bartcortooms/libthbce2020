//! The sun on a surface and what shades it: `sun-and-sky-on-a-surface` (pp. 39 to 41),
//! `shading-by-horizon` (pp. 49 and 50) and `shading-by-masks` (pp. 42 to 51).
//! No angle is calculated for an hour here: the sines and cosines of the sun are in `climate::Sun`.

use crate::climate::Sun;
use crate::rules::*;

/// Slope and direction of a surface.
#[derive(Clone, Copy, Debug)]
pub struct Plane {
    pub sin_a: f64,
    pub cos_a: f64,
    pub sin_b: f64,
    pub cos_b: f64,
    pub vertical: bool,
    pub alpha: f64,
}

/// Sunlight in W/m² and daylight in lx: direct, diffuse from the sky, reflected by the ground.
#[derive(Clone, Copy, Debug, Default)]
pub struct Rays {
    pub d: f64,
    pub f: f64,
    pub r: f64,
    pub ed: f64,
    pub ef: f64,
    pub er: f64,
}

/// What shades a surface. Depths, distances and heights in m. All 0 and none: nothing shades it.
#[derive(Clone, Debug, PartialEq, Default)]
pub struct Masks {
    /// Width and height of the surface.
    pub l_p: f64,
    pub h_p: f64,
    /// Depth of the left fin and its distance from the edge, seen from outdoors.
    pub d_vg: f64,
    pub d_pg: f64,
    pub d_vd: f64,
    pub d_pd: f64,
    /// Depth of the overhang and its height above the upper edge.
    pub d_hm: f64,
    pub d_hp: f64,
    /// Depth of the reveal, from the outer face of the wall to the glass. A fin and an overhang start at that face.
    pub reveal: f64,
    /// Distant building: distance and height above the centre of the surface.
    pub d_e: f64,
    pub hp_e: f64,
    /// Height of the horizon in degrees in 36 sectors around the surface, and that of deciduous trees.
    pub horizon: Option<Vec<f64>>,
    pub trees: Option<Vec<f64>>,
    /// Trees with their own dates: a horizon that counts strictly between two times, in hours since the start of the year.
    pub leaves: Vec<(f64, f64, Vec<f64>)>,
}

pub fn plane(alpha: f64, beta: f64) -> Plane {
    let (sin_a, cos_a) = alpha.to_radians().sin_cos();
    let (sin_b, cos_b) = beta.to_radians().sin_cos();
    Plane { sin_a, cos_a, sin_b, cos_b, vertical: beta == 90.0, alpha }
}

/// Component `sun-and-sky-on-a-surface`, pp. 39 to 41, without the exchange with the sky.
#[inline]
pub fn sun_on_a_surface(rules: &Rules, s: &Sun, p: &Plane, alb: f64, alb_ecl: f64) -> Rays {
    let cos_pa = s.cos_p * p.cos_a + s.sin_p * p.sin_a;
    let cos_theta = (s.cos_g * p.sin_b * cos_pa + s.sin_g * p.cos_b).max(0.0);
    let sky = 0.5 * (1.0 + p.cos_b);
    let ground = 0.5 * (1.0 - if rules.ground_from_below == GroundFromBelow::View { p.cos_b } else { p.cos_b.abs() });
    Rays {
        d: cos_theta * s.i_dn,
        f: s.i_di * sky,
        r: (s.i_dn * s.sin_g + s.i_di) * alb * ground,
        ed: cos_theta * s.e_dn,
        ef: s.e_di * sky,
        er: (s.e_dn * s.sin_g + s.e_di) * alb_ecl * ground,
    }
}

/// Height of the sun in degrees, seen in the vertical plane at right angles to a window: `gamma_p_b` of `sun-and-sky-on-a-surface` (Eq. 6, p. 40), and 90 when the sun is behind it as in Eq. 4.
pub fn profile_height(s: &Sun, p: &Plane) -> f64 {
    let cos = s.cos_p * p.cos_a + s.sin_p * p.sin_a;
    if cos <= 0.0 { 90.0 } else { (s.sin_g / s.cos_g / cos).atan().to_degrees() }
}

/// Heat exchanged with the sky, W/m² (Eq. 17, p. 41).
#[inline]
pub fn sky_exchange(p: &Plane, t_sky: f64, t_e: f64) -> f64 {
    5.5 * (t_sky - t_e) * p.cos_b.max(0.0)
}

/// Whole billionths of a degree. An angle that was given in hundredths of a degree is the same number here, however it was turned into radians and back.
fn billionths(degrees: f64) -> i64 {
    (degrees * 1e9).round() as i64
}

/// Component `shading-by-horizon`, pp. 49 and 50: 1 if the sun stands above the horizon of its sector. On the edge itself it is in the shade, and on the
/// edge of two sectors it belongs to the next one.
pub fn above_horizon(s: &Sun, alpha: f64, sectors: &[f64]) -> f64 {
    const DEGREE: i64 = 1_000_000_000;
    let behind = (billionths(s.psi.to_degrees() - alpha) + 180 * DEGREE).rem_euclid(360 * DEGREE);
    let edge = sectors.get((behind / (10 * DEGREE)) as usize).copied().unwrap_or(0.0);
    if billionths(s.gamma.to_degrees()) > billionths(edge) { 1.0 } else { 0.0 }
}

/// The trees have leaves in the hours 2162 to 6552 (p. 50).
pub fn in_leaf(h: usize) -> bool {
    2161 < h && h < 6553
}

impl Masks {
    pub fn is_clear(&self) -> bool {
        self.d_vg == 0.0 && self.d_vd == 0.0 && self.d_hm == 0.0 && self.hp_e == 0.0 && self.horizon.is_none() && self.trees.is_none() && self.leaves.is_empty()
    }

    /// Factor for the diffuse light below an overhang (p. 46).
    pub fn diffuse(&self, rules: &Rules, p: &Plane) -> f64 {
        let sky = |depth: f64, gap: f64| if p.vertical && depth > 0.0 { ((gap + self.h_p / 2.0) / depth).atan().to_degrees() / 90.0 } else { 1.0 };
        let own = if rules.reveal_edges == RevealEdges::EachEdge { self.reveal } else { 0.0 };
        sky(if self.d_hm > 0.0 { self.d_hm + self.reveal } else { 0.0 }, self.d_hp).min(sky(own, 0.0))
    }

    /// Component `shading-by-masks`, pp. 42 to 51: the factor FfDir for direct light in hour `h` (from 1).
    pub fn direct(&self, rules: &Rules, s: &Sun, p: &Plane, h: usize) -> f64 {
        const COS_MIN: f64 = 0.00001;
        let cos = s.cos_p * p.cos_a + s.sin_p * p.sin_a;
        let sin = s.sin_p * p.cos_a - s.cos_p * p.sin_a;
        let mut f = 1.0;
        if cos >= COS_MIN {
            if p.vertical {
                // The reading window-factors.reveal-with-a-fin-or-overhang: the reveal may shade from the three edges itself.
                let r = self.reveal;
                let own = if rules.reveal_edges == RevealEdges::EachEdge { r } else { 0.0 };
                let edge = |depth: f64, shade: f64, gap: f64, length: f64| {
                    let one = |d: f64, g: f64| if d > 0.0 { (1.0 - ((d * shade).max(0.0) - g) / length).clamp(0.0, 1.0) } else { 1.0 };
                    one(if depth > 0.0 { depth + r } else { 0.0 }, gap).min(one(own, 0.0))
                };
                f *= edge(self.d_vg, sin / cos, self.d_pg, self.l_p);
                f *= edge(self.d_vd, -sin / cos, self.d_pd, self.l_p);
                f *= edge(self.d_hm, s.sin_g / s.cos_g / cos, self.d_hp, self.h_p);
            }
            if self.hp_e > 0.0 && self.d_e * (s.sin_g / s.cos_g) / cos < self.hp_e {
                f = 0.0;
            }
        }
        if let Some(v) = &self.horizon {
            f *= above_horizon(s, p.alpha, v);
        }
        if let (Some(v), true) = (&self.trees, in_leaf(h)) {
            f *= above_horizon(s, p.alpha, v);
        }
        for (from, to, v) in &self.leaves {
            let t = (h - 1) as f64;
            if *from < t && t < *to {
                f *= above_horizon(s, p.alpha, v);
            }
        }
        f
    }
}

/// The sun of the whole year on one surface, after shading.
pub fn year_on_a_surface(rules: &Rules, sun: &[Sun], alpha: f64, beta: f64, masks: &Masks, alb: f64, alb_ecl: f64) -> Vec<Rays> {
    let p = plane(alpha, beta);
    let clear = masks.is_clear();
    let dif = masks.diffuse(rules, &p);
    let mut out = Vec::with_capacity(sun.len());
    for (i, s) in sun.iter().enumerate() {
        if s.i_dn == 0.0 && s.i_di == 0.0 {
            out.push(Rays::default());
            continue;
        }
        let mut r = sun_on_a_surface(rules, s, &p, alb, alb_ecl);
        if !clear {
            if r.d > 0.0 {
                let f = masks.direct(rules, s, &p, i + 1);
                r.d *= f;
                r.ed *= f;
            }
            r.f *= dif;
            r.ef *= dif;
        }
        out.push(r);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::PI;

    /// The answer may not hang on the way in which degrees became radians.
    #[test]
    fn the_sun_on_an_edge() {
        for radians in [|x: f64| x.to_radians(), |x: f64| x * PI / 180.0, |x: f64| x / 180.0 * PI] {
            let sun = |gamma: f64, psi: f64| Sun { gamma: radians(gamma), psi: radians(psi), ..Sun::default() };
            assert_eq!(above_horizon(&sun(3.72, 0.0), 0.0, &[3.72; 36]), 0.0);
            assert_eq!(above_horizon(&sun(3.73, 0.0), 0.0, &[3.72; 36]), 1.0);
            // 10° to 170° from the direction of the surface: the edges of the sectors 20 to 36.
            for k in 19..36 {
                let mut sectors = [90.0; 36];
                sectors[k] = 0.0;
                assert_eq!(above_horizon(&sun(30.0, 10.0 * (k as f64 - 18.0) - 23.41), -23.41, &sectors), 1.0);
            }
        }
    }
}
