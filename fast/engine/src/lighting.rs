//! Component `artificial-lighting` for homes (pp. 475 to 501).

use crate::rules::*;

/// Weights of direct, diffuse and ground-reflected light in the mean light of the rooms, per lumen,
/// for a floor of 1 m² (K1vn, K2vn and K3vn, pp. 483 and 484).
pub fn light_weights() -> (f64, f64, f64) {
    let mean = (0.2 + 2.5 * 0.5 + 0.7) / (2.0 + 2.5);
    let k = mean / (1.0 - mean) / 4.5;
    (0.2 * k, 0.4 + k, 0.7 * 0.8 + 0.7 * k)
}

/// Power of the lamps in W, on average over an hour in which lighting is allowed (p. 500).
#[inline]
pub fn lamps(rules: &Rules, einat: f64, a_gr: f64) -> f64 {
    let (g, c) = if rules.light_curve == LightCurve::Table79 { (700.0, 0.3) } else { (200.0, 0.05) };
    let c2 = if einat <= 100.0 {
        1.0
    } else if einat <= g {
        1.0 + (einat - 100.0) / (g - 100.0) * (c - 1.0)
    } else if einat <= 2800.0 {
        c * (2800.0 - einat) / (2800.0 - g)
    } else {
        0.0
    };
    0.9 * c2 * a_gr
}
