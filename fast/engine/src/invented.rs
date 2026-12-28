//! The invented weather of `year/weather.json` of the specification, at 47° north and 2° east.
//! It is neither measured nor regulatory. With `hot` it has the hot spell of `year/house-dh.json`.

use crate::calendar::HOURS;
use crate::climate::Weather;
use std::f64::consts::PI;

pub fn weather(hot: bool) -> Weather {
    const CLOUD: [f64; 11] = [0.1, 0.6, 0.9, 1.0, 0.8, 0.3, 0.0, 0.7, 1.0, 0.5, 0.2];
    let mut w = Weather::default();
    let round = |x: f64, n: f64| (n * x + 0.5).floor() / n;
    for h in 1..=HOURS {
        let d = (h - 1) / 24;
        let day = d as f64;
        let clock = (h - 1) as f64 - 24.0 * day + 0.5;
        let spell = if hot && (203.0..=221.0).contains(&day) { (PI * (day - 203.0) / 18.0).sin().powi(2) } else { 0.0 };
        let c = if spell > 0.05 { 0.1 } else { CLOUD[d % 11] };
        let latitude = 47.0 * PI / 180.0;
        let declination = 23.45 * PI / 180.0 * (2.0 * PI * (285.0 + day) / 365.0).sin();
        let angle = 15.0 * PI / 180.0 * (clock + 2.0 / 15.0 - 12.0);
        let height = (latitude.sin() * declination.sin() + latitude.cos() * declination.cos() * angle.cos()).asin();
        let south = angle.cos() * latitude.sin() - declination.tan() * latitude.cos();
        let azimuth = 2.0 * (angle.sin() / ((angle.sin().powi(2) + south * south).sqrt() + south)).atan();
        let up = height.sin().max(0.0);
        let season = -(2.0 * PI * (day - 20.0) / 365.0).cos();
        let mean = 11.5 + 8.0 * season + 3.0 * (2.0 * PI * day / 9.3).sin() + 2.0 * (2.0 * PI * day / 23.0).sin() + 9.0 * spell;
        let swing = 2.0 + 1.5 * season + 3.0 * (1.0 - c);
        let air = mean + swing * (2.0 * PI * (clock - 14.5) / 24.0).cos();
        let coldest = mean - swing;
        let vapour = (6.11 * (10f64.ln() * 7.5 * coldest / (237.3 + coldest)).exp() * 0.95).min(25.0);
        w.te0.push(round(air, 100.0));
        w.we0.push(round(622.0 * vapour / (1013.25 - vapour), 1000.0));
        w.teau0.push(round(12.0 + 4.0 * season, 100.0));
        w.tciel.push(round(air - 20.0 + 15.0 * c, 100.0));
        w.dirn.push(if up > 0.02 { round(1000.0 * (-0.14 / up).exp() * (1.0 - c), 10.0) } else { 0.0 });
        w.diff.push(round(up * (90.0 + 260.0 * c * (1.0 - 0.35 * c)), 10.0));
        w.vent.push(round(3.0 + 1.5 * (2.0 * PI * day / 7.7).sin() + (2.0 * PI * (clock - 14.0) / 24.0).cos(), 100.0));
        w.gamma.push(round(height, 100000.0));
        w.psi.push(round(azimuth, 100000.0));
    }
    w
}
