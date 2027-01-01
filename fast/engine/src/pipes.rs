//! Hot water at the taps and in its pipes (`hot-water-taps` pp. 1045 to 1048, `hot-water-needs` pp. 1055 to 1057,
//! `hot-water-pipes-of-a-group` pp. 1070 to 1073) and the water of the heating
//! (`temperatures-of-the-heating-pipes` pp. 573 to 580, `losses-of-the-heating-pipes` pp. 585 and 586,
//! `pipes-between-groups` pp. 588 to 608, `temperature-of-a-generation` pp. 664 to 672).

use crate::rules::*;

pub const C_W: f64 = 1.163;

/// The least favourable shower or bath (Table 275).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Bath {
    Showers,
    Small,
    Standard,
    Large,
    None,
}

/// Component `hot-water-taps` for a home. Shares of the water through ordinary taps, thermostatic or
/// economical mixers and timed or electronic taps.
pub fn tap_correction(ordinary: f64, mixer: f64, timed: f64, bath: Bath) -> Result<f64, String> {
    let unit = 0.0..=1.0;
    if !(unit.contains(&ordinary) && unit.contains(&mixer) && unit.contains(&timed)) || (ordinary + mixer + timed - 1.0).abs() > 1.0 / 900.0 {
        return Err("hot water: the three shares of the taps must lie between 0 and 1 and add up to 1 (p. 1047)".into());
    }
    let gain = match bath {
        Bath::Showers | Bath::None => 0.05,
        Bath::Small => 0.025,
        Bath::Standard => 0.0,
        Bath::Large => -0.025,
    };
    Ok((1.0 - 0.8 * gain) * (1.0 - (mixer * 0.05 + timed * 0.07)))
}

/// Component `hot-water-needs`: litres of water at 40 °C a week for a house, before the correction of the taps.
/// The adults count here by the equations of the sheet, whatever the reading for the heat of the people is.
pub fn weekly_litres(area: f64) -> f64 {
    let most = if area < 30.0 {
        1.0
    } else if area < 70.0 {
        1.75 - 0.01875 * (70.0 - area)
    } else {
        0.025 * area
    };
    let n = if most < 1.75 { most } else { 1.75 + 0.3 * (most - 1.75) };
    f64::min(392.0, 40.0 * area / n) * n
}

/// Hot water pipes of a house.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct TapPipes {
    pub theta: f64,
    /// Inside diameter, m, and lengths, m. `None` takes the default of 6 m for 80 m² (p. 1071).
    pub diameter: f64,
    pub inside: Option<f64>,
    pub outside: f64,
    pub b: f64,
}

/// Component `hot-water-pipes-of-a-group` with what does not change taken together.
#[derive(Clone, Copy, Debug)]
pub struct TapLosses {
    pub theta: f64,
    vc: f64,
    hvc: f64,
    b: f64,
    /// What an hour loses that follows one with a draw, as a part of the first.
    again: f64,
}

impl TapPipes {
    pub fn losses(&self, area: f64) -> Result<TapLosses, String> {
        if !(self.diameter >= 0.0 && self.inside.unwrap_or(0.0) >= 0.0 && self.outside >= 0.0) {
            return Err("hot water: a length or the diameter of the pipes is negative".into());
        }
        let volume = |l: f64| l * (std::f64::consts::PI * self.diameter * self.diameter / 4.0) * 1000.0;
        let l = self.inside.unwrap_or(6.0 * (area / 80.0));
        Ok(TapLosses { theta: self.theta, vc: C_W * volume(l) * 3.0, hvc: C_W * volume(self.outside) * 3.0, b: self.b, again: 2.0 / 3.0 })
    }
}

impl TapLosses {
    /// From what the pipes inside and outside lose in the first hour of a draw, W/K.
    pub fn of(theta: f64, inside: f64, outside: f64, b: f64) -> TapLosses {
        TapLosses { theta, vc: inside, hvc: outside, b, again: 2.0 / 3.0 }
    }
    /// With another number of cold plugs an hour than the 3 of homes (`usage::plugs`). `of` got the losses of all of them.
    pub fn plugs(self, n: f64) -> TapLosses {
        TapLosses { again: (n - 1.0) / n, ..self }
    }
    /// Heat lost inside and outside in an hour, Wh.
    #[inline]
    pub fn hour(&self, rules: &Rules, q: f64, q_before: f64, theta_i: f64, theta_e: f64) -> (f64, f64) {
        let again = if q == 0.0 {
            // Eq. 1731: an hour without a draw loses nothing. The option counts one plug less after a draw.
            if q_before == 0.0 || rules.water_after_draw == WaterAfterDraw::NoLoss {
                return (0.0, 0.0);
            }
            self.again
        } else if q_before == 0.0 {
            1.0
        } else {
            self.again
        };
        let around = self.b * theta_e + (1.0 - self.b) * theta_i;
        (self.vc * (self.theta - theta_i) * again, self.hvc * (self.theta - around).max(0.0) * again)
    }
}

/// How the heat of a network follows the demand (Table 95).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FlowMode {
    Continuous,
    Intermittent,
    Variable,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Regulation {
    ConstantDeparture,
    ConstantReturn,
    OutdoorTemperature,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Pump {
    None,
    ConstantSpeed,
    ConstantPressure,
    ReducedPressure,
}

impl Pump {
    /// Eq. 908 (p. 599), and the same for the pipes of a group: its power as a share of that at the design flow, for the part `x` of that flow.
    #[inline(always)]
    pub fn share(self, x: f64) -> f64 {
        match self {
            Pump::None => 0.0,
            Pump::ConstantSpeed => 1.0,
            Pump::ConstantPressure => x.powf(2.0 / 3.0),
            Pump::ReducedPressure => (0.5 * x + 0.5 * x * x).powf(2.0 / 3.0),
        }
    }
}

/// A network of heating pipes.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct HeatingPipes {
    pub departure: f64,
    pub ret: f64,
    pub drop: f64,
    pub flow: FlowMode,
    pub regulation: Regulation,
    pub pump: Pump,
    pub pump_power: f64,
    pub q_nom: f64,
    pub q_resid: f64,
    pub departure_min: f64,
    pub outdoor_limit: f64,
    pub inside: f64,
    pub u_inside: f64,
    pub outside: f64,
    pub u_outside: f64,
    pub b: f64,
}

/// A network in one hour.
#[derive(Clone, Copy, Debug, Default)]
pub struct Water {
    pub runs: bool,
    pub q_eff: f64,
    pub departure: f64,
    pub ret: f64,
    pub mod_losses: f64,
    pub mod_pump: f64,
    /// Heat lost inside, electricity of the pump and heat asked of the generation, Wh.
    pub lost_inside: f64,
    pub lost_outside: f64,
    pub w_pump: f64,
    pub q: f64,
}

impl HeatingPipes {
    pub fn check(&self, theta_base_ext: f64) -> Result<(), String> {
        let e = |t: &str| Err(format!("heating pipes: {t}"));
        if !(self.q_nom > 0.0) {
            return e("the design flow must be above 0 m³/h");
        }
        if !(self.drop > 0.0) {
            return e("the design drop in temperature must be above 0 K");
        }
        if !(self.q_resid >= 0.0 && self.inside >= 0.0 && self.outside >= 0.0 && self.u_inside >= 0.0 && self.u_outside >= 0.0 && self.pump_power >= 0.0) {
            return e("a flow, a length, a loss or the power of the pump is negative");
        }
        if self.regulation == Regulation::OutdoorTemperature && !(self.outdoor_limit > theta_base_ext) {
            return e("the outdoor temperature at which the control reaches its lowest value is not above that of the coldest day");
        }
        Ok(())
    }

    /// The mean water temperature under design conditions that is kept (p. 597).
    pub fn theta_max(&self) -> f64 {
        (self.departure - self.drop / 2.0).max(self.ret + self.drop / 2.0)
    }

    /// The departure at design, `theta_dep_dim_ch`.
    pub fn warmest(&self) -> f64 {
        if self.regulation == Regulation::ConstantReturn { self.ret + self.drop } else { self.departure }
    }

    /// Components `temperatures-of-the-heating-pipes` and `losses-of-the-heating-pipes`.
    #[inline]
    pub fn hour(&self, q: f64, theta_i: f64, theta_e: f64, theta_base_ext: f64) -> Water {
        if !(q > 0.0) {
            return Water { departure: theta_i, ret: theta_i, ..Water::default() };
        }
        const HEAT: f64 = 998.0 * C_W;
        let q_eff = if self.flow == FlowMode::Variable { (q / (HEAT * self.drop)).max(self.q_resid) } else { self.q_nom };
        let drop = if self.flow == FlowMode::Intermittent { self.drop } else { q / (HEAT * q_eff) };
        let mod_losses = if self.flow == FlowMode::Intermittent { (q / (HEAT * self.q_nom * drop)).min(1.0) } else { 1.0 };
        let departure = match self.regulation {
            Regulation::ConstantDeparture => self.departure,
            Regulation::ConstantReturn => self.ret + drop,
            Regulation::OutdoorTemperature => {
                if theta_e >= self.outdoor_limit {
                    (theta_i + drop).max(self.departure_min)
                } else if theta_e <= theta_base_ext {
                    self.departure
                } else {
                    let slope = (self.departure_min - self.departure) / (self.outdoor_limit - theta_base_ext);
                    (theta_i + drop).max(self.departure + slope * (theta_e - theta_base_ext))
                }
            }
        };
        let ret = departure - drop;
        let x = q_eff / self.q_nom;
        let mod_pump = mod_losses * self.pump.share(x);
        let mean = (ret + departure) / 2.0;
        let around = self.b * theta_e + (1.0 - self.b) * theta_i;
        let lost_inside = mod_losses * self.u_inside * self.inside * (mean - theta_i).max(0.0);
        let lost_outside = mod_losses * self.u_outside * self.outside * (mean - around).max(0.0);
        Water {
            runs: true,
            q_eff,
            departure,
            ret,
            mod_losses,
            mod_pump,
            lost_inside,
            lost_outside,
            w_pump: mod_pump * self.pump_power,
            q: q + lost_inside + lost_outside,
        }
    }
}

/// Pipes with cold water: `temperatures-of-the-cooling-pipes` (pp. 578 to 580) with `losses-of-the-cooling-pipes` (pp. 585 to 587). Everything but the temperatures is positive here.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct CoolingPipes {
    /// Temperatures at design, and how much warmer the water comes back, K.
    pub departure: f64,
    pub ret: f64,
    pub rise: f64,
    pub flow: FlowMode,
    /// It keeps the return constant, and not the departure.
    pub by_return: bool,
    pub pump: Pump,
    pub pump_power: f64,
    pub q_nom: f64,
    pub q_resid: f64,
    pub inside: f64,
    pub u_inside: f64,
    pub outside: f64,
    pub u_outside: f64,
    pub b: f64,
}

impl CoolingPipes {
    pub fn check(&self) -> Result<(), String> {
        let ok = self.q_nom > 0.0 && self.rise > 0.0 && [self.q_resid, self.inside, self.outside, self.u_inside, self.u_outside, self.pump_power].iter().all(|x| *x >= 0.0);
        if ok { Ok(()) } else { Err("cooling pipes: the design flow and the rise in temperature must be above 0, and nothing below 0".into()) }
    }

    /// The coldest departure at design, which counts in a restart.
    pub fn coldest(&self) -> f64 {
        if self.by_return { self.ret - self.rise } else { self.departure }
    }

    /// For `q` Wh of cold, with air of `theta_i` °C around the pipes inside. `lost_inside` is the cold that the rooms get from them.
    #[inline]
    pub fn hour(&self, q: f64, theta_i: f64, theta_e: f64) -> Water {
        if !(q > 0.0) {
            return Water { departure: theta_i, ret: theta_i, ..Water::default() };
        }
        const HEAT: f64 = 998.0 * C_W;
        let q_eff = if self.flow == FlowMode::Variable { (q / (HEAT * self.rise)).max(self.q_resid) } else { self.q_nom };
        let rise = if self.flow == FlowMode::Intermittent { self.rise } else { q / (HEAT * q_eff) };
        let mod_losses = if self.flow == FlowMode::Intermittent { (q / (HEAT * self.q_nom * rise)).min(1.0) } else { 1.0 };
        let departure = if self.by_return { self.ret - rise } else { self.departure };
        let ret = departure + rise;
        let mod_pump = mod_losses * self.pump.share(q_eff / self.q_nom);
        let mean = (ret + departure) / 2.0;
        let around = self.b * theta_e + (1.0 - self.b) * theta_i;
        let lost_inside = mod_losses * self.u_inside * self.inside * (theta_i - mean).max(0.0);
        let lost_outside = mod_losses * self.u_outside * self.outside * (around - mean).max(0.0);
        Water { runs: true, q_eff, departure, ret, mod_losses, mod_pump, lost_inside, lost_outside, w_pump: mod_pump * self.pump_power, q: q + lost_inside + lost_outside }
    }
}

/// The lowest flow of a network in the sum of Eq. 903 (reading lowest-flow-of-the-others).
#[inline]
pub fn lowest_flow(rules: &Rules, q_resid: f64, now: &Water) -> f64 {
    if now.runs || rules.lowest_flow == LowestFlow::All { q_resid } else { 0.0 }
}

/// Component `pipes-between-groups` for a house, whose shared network has no length: heat asked and the mean
/// temperature of the water of all its networks.
#[inline]
pub fn shared_pipes(nets: &[Water], q_resid: f64) -> (f64, f64) {
    let q: f64 = nets.iter().map(|n| n.q).sum();
    (q, shared_flow(nets, q_resid).map_or(20.0, |[_, departure, ret]| (ret + departure) / 2.0))
}

/// The same water where the networks join: its flow, m³/h, its departure and its return, °C. Nothing while all stand still.
#[inline]
pub fn shared_flow(nets: &[Water], q_resid: f64) -> Option<[f64; 3]> {
    if !nets.iter().any(|n| n.runs) {
        return None;
    }
    // As printed, the highest departure counts also those that stand still (reading networks-at-rest).
    let departure = nets.iter().map(|n| n.departure).fold(f64::MIN, f64::max);
    let flow: f64 = nets.iter().map(|n| n.q_eff).sum();
    let total = flow.max(q_resid);
    let back: f64 = nets.iter().map(|n| n.q_eff * n.ret).sum();
    Some([total, departure, (back + (q_resid - flow).max(0.0) * departure) / total])
}

/// Component `temperature-of-a-generation`: the mean water temperature that the heater sees.
#[inline]
#[allow(clippy::too_many_arguments)]
pub fn generation_temperature(rules: &Rules, constant: Option<f64>, restart: bool, theta_max: f64, asked: f64, asked_with_rest: f64, mean: f64, before: f64) -> f64 {
    if let Some(t) = constant {
        t
    } else if restart {
        theta_max
    } else if asked == 0.0 && asked_with_rest > 0.0 || rules.rest_temperature == RestTemperature::WithAnyRest && asked_with_rest > asked {
        before
    } else {
        mean
    }
}
