//! Extract ventilation of a home: `extract-ventilation-of-a-dwelling` (pp. 327 to 341) and
//! `extract-fan` (pp. 407 and 408).

use crate::room::C_A;
use crate::rules::*;

/// Hours.
pub(crate) const WEEK: f64 = 168.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum BaseFlow {
    /// Normal flow under the rules on hygiene, m³/h.
    Hygiene(f64),
    /// Mean flow of an assessment of a humidity-controlled system, Qvarepspec, m³/h.
    Assessment(f64),
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Outlet {
    /// High flow (Table 56), m³/h.
    pub peak: f64,
    pub base: BaseFlow,
    /// Devices that switch the outlet to its high flow, by hand and those that switch back by themselves.
    pub manual: f64,
    pub timed: f64,
    /// Excess of flow Cdep: 1.3 default, 1.15 self-regulating (Table 58) or that of the assessment.
    pub excess: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Ducts {
    /// Table 60: 5 % of the living area, a quarter of the leaks inside.
    Default,
    /// Outer area in m² and the share of it in the heated volume.
    Entered { area: f64, inside: f64 },
}

#[derive(Clone, Debug, PartialEq)]
pub struct Extract {
    pub outlets: Vec<Outlet>,
    /// Leaks of the ducts by class, m³/(s·m²) at 1 Pa: Table 59.
    pub leak: f64,
    pub low_pressure: bool,
    pub ducts: Ducts,
    /// Electric power at the normal and at the high flow, W.
    pub fan_base: f64,
    pub fan_peak: f64,
}

/// Table 59, p. 339.
pub fn duct_class(class: &str) -> Option<f64> {
    Some(match class {
        "A" => 0.000027,
        "B" => 0.000009,
        "C" => 0.000003,
        "default" => 0.0000675,
        _ => return None,
    })
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct ExtractFlows {
    /// Air drawn out of the rooms and through the fan, m³/h, negative.
    pub q_spec: f64,
    pub q_cond: f64,
    /// Mean electric power of the fan, W.
    pub fan: f64,
    pub a_cond: f64,
    pub inside: f64,
}

impl Outlet {
    /// Its mean flow over a week with the excess, m³/h, and the hours a week at the high flow (Eqs. 387 to 412).
    pub fn mean(&self, rules: &Rules) -> Result<(f64, f64), String> {
        let o = self;
        let dugd = 14.0 * o.manual + 7.0 * o.timed;
        let ok = o.peak >= 0.0 && o.manual >= 0.0 && o.timed >= 0.0 && o.excess >= 0.0 && dugd <= WEEK;
        if !ok {
            return Err("ventilation: a flow, an excess or a number of switches of an outlet is not possible".into());
        }
        let base = match o.base {
            BaseFlow::Hygiene(q) if q >= 0.0 => q,
            BaseFlow::Assessment(q) if q >= 0.0 && dugd < WEEK => {
                let base = (WEEK * q - dugd * o.peak) / (WEEK - dugd);
                if rules.negative_base == NegativeBase::Zero { base.max(0.0) } else { base }
            }
            _ => return Err("ventilation: the normal flow of an outlet is not possible".into()),
        };
        Ok((o.excess * (o.peak * dugd + base * (WEEK - dugd)) / WEEK, dugd))
    }
}

/// Flows and fan power of the whole year: nothing here changes from hour to hour.
pub fn extract_flows(rules: &Rules, x: &Extract, shab: f64) -> Result<ExtractFlows, String> {
    let (mut dep, mut dugd_max) = (0.0, 0.0f64);
    if x.outlets.is_empty() {
        return Err("ventilation: an extract system needs at least one outlet".into());
    }
    for o in &x.outlets {
        let (mean, dugd) = o.mean(rules)?;
        dep -= mean;
        dugd_max = dugd_max.max(dugd);
    }
    let (a_cond, inside) = match x.ducts {
        Ducts::Default => (0.05 * shab, 0.25),
        Ducts::Entered { area, inside } => (area, inside),
    };
    if !(a_cond >= 0.0 && (0.0..=1.0).contains(&inside)) {
        return Err("ventilation: the area of the ducts or its share inside is not possible".into());
    }
    let dp: f64 = if dep == 0.0 { 0.0 } else if x.low_pressure { 20.0 } else { 80.0 };
    let leaks = -3600.0 * x.leak * a_cond * dp.powf(0.667);
    let q_spec = dep + inside * leaks;
    if q_spec >= 0.0 {
        return Err("ventilation: the system draws no air out of the rooms".into());
    }
    if !(x.fan_base >= 0.0 && x.fan_peak >= 0.0) {
        return Err("ventilation: the power of the fan is negative".into());
    }
    let fan = (x.fan_peak * dugd_max + x.fan_base * (WEEK - dugd_max)) / WEEK;
    Ok(ExtractFlows { q_spec, q_cond: dep + leaks, fan, a_cond, inside })
}

/// Density of the moist air of the rooms, kg/m³ (p. 142).
#[inline]
pub fn rho_room(theta_i: f64, omega: f64) -> f64 {
    1.2 * 292.0 / (273.0 + theta_i) * ((1.0 + omega) / (1.0 + omega * (28.976 / 18.0)))
}

/// Temperature, kg/s and kg/kg of the stale air behind the fan: component `extract-fan`, p. 408.
pub fn stale_air(f: &ExtractFlows, r_ducts: f64, b: f64, theta_i: f64, omega: f64, theta_e: f64) -> (f64, f64, f64) {
    let mass = rho_room(theta_i, omega) * f.q_cond.abs();
    let around = (1.0 - b) * theta_i + b * theta_e;
    let mixed = (f.q_spec * theta_i + (f.q_cond - f.q_spec) * around) / f.q_cond;
    let h = (1.0 - f.inside) * f.a_cond / (r_ducts + 0.02);
    let end = mixed - (mixed - around) * (1.0 - (-3600.0 * h / (C_A * mass)).exp());
    (end + 3600.0 * 0.8 * f.fan / (C_A * mass), mass / 3600.0, omega)
}
