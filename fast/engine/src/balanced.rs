//! Balanced ventilation of a home, with a heat exchanger: component `balanced-ventilation-of-a-dwelling`, pp. 340 to 386, for one group.
//! Not here: stronger ventilation against heat.

use crate::air::{density, dry_air, supply_density};
use crate::rules::*;
use crate::year::Moved;

const C_PA: f64 = 1006.0;
const FAN_HEAT: f64 = 0.8;

/// When the fresh air goes past the exchanger, °C: above the outdoor and the indoor temperature, first in the heating season.
pub type Bypass = [f64; 4];

/// The unit, its ducts and the density of the air that it blew in.
#[derive(Clone, Debug, PartialEq)]
pub struct Balanced {
    /// m³/h into the rooms and through the fan.
    pub supply: [f64; 2],
    /// The same out of the rooms, negative.
    pub extract: [f64; 2],
    /// W/K of the ducts outside the heated volume.
    pub h_supply: f64,
    pub h_extract: f64,
    /// Mean power of the fans, W.
    pub fan_supply: f64,
    pub fan_extract: f64,
    /// The efficiency that counts (Eqs. 396 to 398), the power of the exchanger in W and the coldest air behind it, °C.
    pub efficiency: f64,
    pub power: f64,
    pub coldest: f64,
    pub bypass: Option<Bypass>,
    /// How cold the place of the ducts is, 0 as the rooms and 1 as outdoors.
    pub b_et: f64,
    /// Density of the air blown in during the hour before, kg/m³.
    pub rho: f64,
}

/// What a unit does in an hour, beside the air of the rooms.
#[derive(Clone, Copy, Debug, Default)]
pub struct UnitHour {
    pub moved: Moved,
    /// Stale air behind the exchanger, °C.
    pub rejected: f64,
}

/// Eqs. 412 and 564.
fn rho_dry(theta: f64) -> f64 {
    1.2 * 293.0 / (273.0 + theta)
}

impl Balanced {
    pub fn check(&self) -> Result<(), String> {
        let ok = self.supply.iter().all(|q| *q > 0.0) && self.extract.iter().all(|q| *q < 0.0) && self.h_supply >= 0.0 && self.h_extract >= 0.0
            && self.fan_supply >= 0.0 && self.fan_extract >= 0.0 && self.power >= 0.0 && (0.0..=1.0).contains(&self.efficiency) && self.rho > 0.0;
        if ok { Ok(()) } else { Err("ventilation: a flow, a duct, a fan or the exchanger of the unit is not possible".into()) }
    }

    /// `aut_ch`: the unit is in its heating season.
    pub fn hour(&mut self, rules: &Rules, theta_e: f64, we: f64, theta_i: f64, omega_i: f64, aut_ch: bool) -> UnitHour {
        let dry = dry_air(rules);
        let [q_supply, q_supply_fan] = self.supply;
        let [q_extract, q_extract_fan] = self.extract;
        let around = (1.0 - self.b_et) * theta_i + self.b_et * theta_e;
        let fresh = self.rho * q_supply_fan / 3600.0;
        // The stale air, on its way through the leaks, the ducts and the fan: Eqs. 443 to 474.
        let rho_i = rho_dry(theta_i);
        let stale = rho_i * q_extract_fan / 3600.0;
        let out_of_rooms = (stale - rho_i * (q_extract_fan - q_extract) / 3600.0).min(0.0);
        let mixed = (out_of_rooms * theta_i + (stale - out_of_rooms) * around) / stale;
        let c = C_PA * stale.abs();
        let at_unit = mixed - (mixed - around) * (1.0 - (-self.h_extract / c).exp());
        let after_fan = at_unit + FAN_HEAT * self.fan_extract / c;
        // The exchanger, its bypass and the frost: Eqs. 494 to 513.
        let past = self.bypass.is_some_and(|[outdoor_winter, indoor_winter, outdoor_summer, indoor_summer]| {
            let (outdoor, indoor) = if aut_ch { (outdoor_winter, indoor_winter) } else { (outdoor_summer, indoor_summer) };
            theta_e < theta_i && theta_e > outdoor && theta_i > indoor
        });
        let mut e = if past { 0.0 } else { self.efficiency };
        let ratio = if rules.unequal_flows == UnequalFlows::AsPrinted { 1.0 } else { stale.abs() / fresh };
        if rules.unequal_flows == UnequalFlows::WithLimit {
            e = e.min(ratio);
        }
        let freezes = rules.exchanger_runs == ExchangerRuns::Published && e > 0.0 && theta_e < after_fan + (self.coldest - after_fan) * ratio / e;
        let stops = match rules.exchanger_frost {
            ExchangerFrost::Stops => freezes,
            ExchangerFrost::Never => false,
            ExchangerFrost::HeatingSeason => freezes && aut_ch,
            ExchangerFrost::WithBypass => freezes && self.bypass.is_some(),
        };
        if stops {
            e = 0.0;
        }
        let after_exchanger = theta_e + e * (after_fan - theta_e);
        let rejected = after_fan - e * (after_fan - theta_e) / ratio;
        // The fresh air, through the fan and the ducts: Eqs. 519 to 564.
        let c = C_PA * fresh;
        let leaves = after_exchanger + if fresh >= 1e-6 { FAN_HEAT * self.fan_supply / c } else { 0.0 };
        let t = leaves - (leaves - around) * (1.0 - (-self.h_supply / c).exp());
        self.rho = rho_dry(t);
        let electricity = self.fan_supply + self.fan_extract + if past { 0.0 } else { self.power };
        let moved = Moved {
            q_souffle: supply_density(rules, dry, t, we) * q_supply / 3600.0,
            t_souffle: t,
            omega_souffle: we,
            q_repris: density(dry, theta_i, omega_i) * q_extract / 3600.0,
            electricity,
            ..Default::default()
        };
        UnitHour { moved, rejected }
    }
}
