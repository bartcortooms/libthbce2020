//! The weather of the site: `outdoor-climate` (pp. 28 to 31), `running-mean-outdoor-temperature` (p. 32)
//! and `adaptive-comfort-period` (pp. 32 and 33).

use crate::calendar::HOURS;
use crate::rules::*;

/// The weather file, 8760 hours that begin on 1 January at 0 h UTC.
#[derive(Clone, Debug, PartialEq, Default)]
pub struct Weather {
    /// Outdoor air at sea level, °C (Te0).
    pub te0: Vec<f64>,
    /// Moisture at sea level, g/kg dry air (we0).
    pub we0: Vec<f64>,
    /// Cold water, °C (Teau0).
    pub teau0: Vec<f64>,
    /// Sky, °C (Teciel).
    pub tciel: Vec<f64>,
    /// Direct sunlight on a plane facing the sun, W/m² (RdirnDn).
    pub dirn: Vec<f64>,
    /// Diffuse sunlight on a horizontal plane, W/m² (Rdiff).
    pub diff: Vec<f64>,
    /// Wind at 10 m, m/s (Vent).
    pub vent: Vec<f64>,
    /// Height of the sun, radians (gamma).
    pub gamma: Vec<f64>,
    /// Azimuth of the sun, radians, 0 south, west positive (psi).
    pub psi: Vec<f64>,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Air {
    pub t_e: f64,
    /// kg/kg
    pub we: f64,
    pub theta_cw: f64,
    pub t_sky: f64,
    pub wind: f64,
}

/// The sun of one hour with what every surface needs of it.
#[derive(Clone, Copy, Debug, Default)]
pub struct Sun {
    pub i_dn: f64,
    pub i_di: f64,
    pub e_dn: f64,
    pub e_di: f64,
    pub sin_g: f64,
    pub cos_g: f64,
    pub sin_p: f64,
    pub cos_p: f64,
    pub gamma: f64,
    pub psi: f64,
}

#[derive(Clone, Debug)]
pub struct Climate {
    pub air: Vec<Air>,
    pub sun: Vec<Sun>,
    /// Running mean of each day, from day 1.
    pub theta_rm: Vec<f64>,
    /// Days in the adaptive comfort period.
    pub adaptive: Vec<bool>,
    pub theta_base_ext: f64,
}

/// Correction for the altitude, m (p. 29).
pub fn altcorr(alt: f64) -> f64 {
    if alt <= 400.0 { 100.0 } else if alt <= 800.0 { 500.0 } else { 900.0 }
}

/// Base temperature of the département at sea level (table on p. 29). `None` for an unknown département.
pub fn theta_base_ext_0(departement: &str) -> Option<f64> {
    const M9: &str = "01 02 03 05 08 10 14 15 19 21 23 25 27 28 38 39 42 43 45 51 52 54 55 57 58 59 60 61 62 63 67 68 69 70 71 73 74 75 76 77 78 80 87 88 89 90 91 92 93 94 95";
    const M6: &str = "04 07 09 12 16 17 18 22 24 26 29 31 32 33 35 36 37 40 41 44 46 47 48 49 50 53 56 64 65 72 79 82 81 84 85 86";
    const M3: &str = "06 11 13 2A 2B 30 34 66 83";
    let has = |l: &str| l.split(' ').any(|d| d == departement);
    if has(M9) { Some(-9.0) } else if has(M6) { Some(-6.0) } else if has(M3) { Some(-3.0) } else { None }
}

/// Component `outdoor-climate`, pp. 28 to 31, one hour.
pub fn outdoor_air(w: &Weather, i: usize, alt: f64) -> Air {
    let c = altcorr(alt);
    Air {
        t_e: w.te0[i] - 0.005 * c,
        we: (w.we0[i] - 0.0025 * c) / 1000.0,
        theta_cw: w.teau0[i] - 0.005 * c,
        t_sky: w.tciel[i],
        wind: w.vent[i] * 0.9,
    }
}

/// The part of `sun-and-sky-on-a-surface` that is the same for every surface: the illuminances of p. 32.
pub fn sun_of_the_hour(rules: &Rules, i_dn: f64, i_di: f64, gamma: f64, psi: f64) -> Sun {
    let g = if rules.light_sun_height == LightSunHeight::Degrees { gamma.to_degrees() } else { gamma };
    let k_dn = ((((((-1.03753210E-08 * g + 2.90312257E-06) * g - 3.31804423E-04) * g + 1.99283162E-02) * g
        - 6.72171072E-01) * g + 1.24650445E+01) * g) + 2.38954889E+00;
    let k_di = if i_dn < 1.0 { 124.0 } else if i_dn > 120.0 { 128.0 } else { 116.0 };
    let (sin_g, cos_g) = gamma.sin_cos();
    let (sin_p, cos_p) = psi.sin_cos();
    Sun { i_dn, i_di, e_dn: i_dn * k_dn, e_di: k_di * i_di, sin_g, cos_g, sin_p, cos_p, gamma, psi }
}

/// Component `running-mean-outdoor-temperature`, p. 32: the mean of day `j` from the 24 hours of the day before.
pub fn running_mean(j: usize, previous: f64, yesterday: &[f64]) -> f64 {
    if j == 1 { 0.0 } else { 0.8 * previous + 0.2 * (yesterday.iter().sum::<f64>() / 24.0) }
}

/// Component `adaptive-comfort-period`, pp. 32 and 33.
pub fn adaptive_comfort_period(rules: &Rules, theta_rm: &[f64]) -> Vec<bool> {
    if rules.period_days == PeriodDays::EachDay {
        return theta_rm.iter().map(|t| *t >= 16.0).collect();
    }
    let first = theta_rm.iter().position(|t| *t >= 16.0);
    let last = theta_rm.iter().rposition(|t| *t >= 16.0);
    (0..theta_rm.len()).map(|d| matches!((first, last), (Some(a), Some(b)) if a <= d && d <= b)).collect()
}

impl Weather {
    pub fn check(&self) -> Result<(), String> {
        let named = [
            ("Te0", &self.te0), ("we0", &self.we0), ("Teau0", &self.teau0), ("T_eciel_0", &self.tciel),
            ("RdirnDn", &self.dirn), ("Rdiff", &self.diff), ("Vent", &self.vent), ("gamma", &self.gamma), ("psi", &self.psi),
        ];
        for (n, v) in named {
            if v.len() != HOURS {
                return Err(format!("weather: {n} has {} hours in place of 8760", v.len()));
            }
            if v.iter().any(|x| !x.is_finite()) {
                return Err(format!("weather: {n} has an hour without a number"));
            }
        }
        for i in 0..HOURS {
            let h = i + 1;
            if self.we0[i] < 0.0 || self.dirn[i] < 0.0 || self.diff[i] < 0.0 || self.vent[i] < 0.0 {
                return Err(format!("weather, hour {h}: moisture, sunlight and wind may not be negative"));
            }
            if self.te0[i] < -60.0 || self.te0[i] > 60.0 {
                return Err(format!("weather, hour {h}: an air temperature of {} °C", self.te0[i]));
            }
            if self.gamma[i].abs() > std::f64::consts::FRAC_PI_2 {
                return Err(format!("weather, hour {h}: the height of the sun is in radians, between -pi/2 and pi/2"));
            }
            if self.gamma[i] < 0.0 && self.dirn[i] > 0.0 {
                return Err(format!("weather, hour {h}: direct sunlight with the sun below the horizon"));
            }
        }
        Ok(())
    }

    pub fn climate(&self, rules: &Rules, alt: f64, departement: &str) -> Result<Climate, String> {
        self.check()?;
        let base = theta_base_ext_0(departement).ok_or_else(|| format!("site: the département \"{departement}\" is not in the table of p. 29"))?;
        let air: Vec<Air> = (0..HOURS).map(|i| outdoor_air(self, i, alt)).collect();
        let sun = (0..HOURS).map(|i| sun_of_the_hour(rules, self.dirn[i], self.diff[i], self.gamma[i], self.psi[i])).collect();
        let mut theta_rm = Vec::with_capacity(365);
        let mut last = 0.0;
        for j in 1..=365 {
            let mut day = [0.0; 24];
            if j > 1 {
                for (k, x) in day.iter_mut().enumerate() {
                    *x = air[(j - 2) * 24 + k].t_e;
                }
            }
            last = running_mean(j, last, &day);
            theta_rm.push(last);
        }
        let adaptive = adaptive_comfort_period(rules, &theta_rm);
        Ok(Climate { air, sun, theta_rm, adaptive, theta_base_ext: base - 0.005 * altcorr(alt) })
    }
}
