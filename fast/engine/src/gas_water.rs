//! A gas water heater without a tank: component `gas-water-heater` (pp. 710 to 726).
use crate::boiler::Flue;

#[derive(Clone, Copy, Debug)]
pub struct GasHeater {
    /// Greatest power, W.
    p_max: f64,
    /// Efficiency at full power, in percent of the lower heating value.
    r_pn: f64,
    /// Loss at rest with water 30 K above the air, then the electricity at full power and at rest, W.
    q_po_30: f64,
    w_nom: f64,
    w_rest: f64,
    /// Whether it stays connected when it does not work.
    permanent: bool,
    share_rest: f64,
    /// Temperature of the water, not below the lowest one (Eq. 1119).
    theta: f64,
}

/// What the heater keeps from the hour before.
#[derive(Clone, Copy, Debug, Default)]
pub struct GasHeaterState {
    worked: bool,
    r_ecs: f64,
    q_p0: f64,
}

#[derive(Clone, Copy, Debug)]
pub struct GasHeaterHour {
    pub q_fou: f64,
    /// Gas on the lower heating value, and electricity, Wh.
    pub gas: f64,
    pub w_aux: f64,
    /// Losses and electricity that warm the house.
    pub phi_vc: f64,
}

/// Higher heating value of natural gas divided by the lower one (Table 125).
const PCSI: f64 = 1.11;

impl GasHeater {
    /// Power in W, efficiency in percent of the lower heating value, loss at rest, electricity at full power and at rest in W, and the temperature of the water.
    pub fn of([p_max, r_pn, q_po_30, w_nom, w_rest, theta]: [f64; 6], permanent: bool, flue: Flue) -> Result<GasHeater, String> {
        if !(p_max > 0.0 && q_po_30 >= 0.0 && w_nom >= 0.0 && w_rest >= 0.0) {
            return Err("gas water heater: the power must lie above 0, and no loss or electricity below it".into());
        }
        // Eq. 1120, by the reading percent-in-the-test.
        if !(r_pn > 1.5 && r_pn / (100.0 * PCSI) < 1.0) {
            return Err("gas water heater: the efficiency is in percent of the lower heating value, and stays below 111".into());
        }
        if theta > 100.0 {
            return Err("gas water heater: the water would be warmer than 100 °C (p. 716)".into());
        }
        let share_rest = match flue {
            Flue::NoFan => 0.5,
            Flue::Fan => 0.75,
            Flue::Damper => 1.0,
        };
        Ok(GasHeater { p_max, r_pn, q_po_30, w_nom, w_rest, permanent, share_rest, theta })
    }

    #[inline]
    pub fn hour(&self, q_req: f64, theta_amb: f64, inside: bool, s: &mut GasHeaterState) -> GasHeaterHour {
        // Eq. 1127.
        let q_p0 = 100.0 * self.q_po_30 / self.r_pn * ((self.theta - theta_amb).max(0.0) / 30.0).powf(1.25);
        let works = q_req > 0.0;
        let q_fou = q_req.min(self.p_max);
        let r = q_fou / self.p_max;
        let (lost, gas, w_aux) = if works {
            // Eqs. 1144 to 1146.
            let rest = (1.0 - r) * q_p0;
            ((100.0 - self.r_pn / PCSI) * q_fou * PCSI / self.r_pn + rest, 100.0 * q_fou / self.r_pn + rest, r * self.w_nom + (1.0 - r) * self.w_rest)
        } else {
            // Eqs. 1157 to 1163.
            let lost = match (self.permanent, s.worked) {
                (true, true) => q_p0.max(s.q_p0),
                (true, false) => q_p0,
                (false, true) => s.r_ecs * s.q_p0,
                (false, false) => 0.0,
            };
            (lost, lost, self.w_rest)
        };
        let phi_vc = if inside { lost * if works { 0.3 } else { self.share_rest } + w_aux } else { 0.0 };
        *s = GasHeaterState { worked: works, r_ecs: r, q_p0: if works { q_p0 } else { s.q_p0 } };
        GasHeaterHour { q_fou, gas, w_aux, phi_vc }
    }
}
