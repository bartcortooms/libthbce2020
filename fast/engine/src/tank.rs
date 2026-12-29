//! A storage tank of four equal zones: `tank-losses` (pp. 1091 and 1092), `tank-draw` (pp. 1105 and 1106),
//! `tank-zones` (pp. 1093 to 1099), `tank-thermostat` (pp. 1109 to 1111), `tank-temperature-at-the-exchanger`
//! (pp. 1096 and 1097), `exchanger-of-a-tank-heater` (pp. 1149 to 1151), `tank-thermostat-of-a-backup` (pp. 1109 and 1110).

use crate::pipes::C_W;
use crate::rules::*;

/// Loss coefficient of the whole tank, W/K.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Insulation {
    Certified(f64),
    Justified(f64),
    Default,
}

/// Row of Table 283 for a tank without a known loss.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TankRow {
    HorizontalElectric,
    VerticalElectric,
    Other,
}

/// Loss coefficient by component `tank-losses`.
pub fn tank_ua(litres: f64, ins: Insulation, row: TankRow) -> f64 {
    match ins {
        Insulation::Certified(u) => u,
        Insulation::Justified(u) => 1.1 * u,
        Insulation::Default => {
            let q = match row {
                TankRow::HorizontalElectric => 0.939 + 0.0104 * litres,
                TankRow::VerticalElectric if litres >= 75.0 => 0.224 + 0.0663 * litres.powf(2.0 / 3.0),
                TankRow::VerticalElectric => 0.1474 + 0.0719 * litres.powf(2.0 / 3.0),
                TankRow::Other => 0.189 * litres.powf(0.55),
            };
            q * (1000.0 / (45.0 * 24.0))
        }
    }
}

/// Hours at which the heater may work (Table 284).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TankHours {
    Permanent,
    Night,
    Day,
}

impl TankHours {
    #[inline]
    pub fn allowed(self, hleg_deb: u8) -> bool {
        match self {
            TankHours::Permanent => true,
            TankHours::Night => hleg_deb > 23 || hleg_deb < 5,
            TankHours::Day => hleg_deb > 10 && hleg_deb < 17,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct TankData {
    pub litres: f64,
    pub insulation: Insulation,
    pub row: TankRow,
    pub hours: TankHours,
    /// How far the water cools before the heater starts, K. Default 2.
    pub hysteresis: f64,
    /// Zone of the sensor, 1 at the bottom to 4.
    pub sensor: usize,
    pub theta_max: f64,
    /// Setpoint: 55 °C for hot water only.
    pub setpoint: f64,
    /// Temperature that hot water must have when it leaves.
    pub departure: f64,
}

/// An electric element inside a tank with another heater. It warms the upper half, so the four zones stay equal (p. 1091).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Element {
    pub hours: TankHours,
    pub hysteresis: f64,
    /// Zones of its sensor and of its heat, 1 at the bottom to 4.
    pub sensor: usize,
    pub zone: usize,
    pub power: f64,
}

/// Eq. 1813: water was drawn, or the sensor is too cool, or on its way up and not yet at the setpoint.
#[inline]
fn wants(drawn: f64, now: f64, before: f64, set: f64, hysteresis: f64) -> bool {
    drawn > 0.0 || now < set - hysteresis || (now < set && before < now)
}

#[derive(Clone, Debug)]
pub struct Tank {
    v_z: f64,
    /// Wh to warm one zone by 1 K.
    c_z: f64,
    pub ua: f64,
    u_z: f64,
    pub data: TankData,
    /// Temperatures at the end of the hour before, and now.
    pub before: [f64; 4],
    pub now: [f64; 4],
    pub lost: [f64; 4],
    /// Of the hour before: the temperature at the sensor and the loss of its zone. Then the litres drawn in this hour.
    pub theta_reg_1: f64,
    pub lost_reg_1: f64,
    pub drawn: f64,
    /// The element, the temperature at its sensor one hour earlier, and whether it is on.
    element: Option<(Element, f64, bool)>,
}

impl Tank {
    pub fn new(d: &TankData) -> Result<Tank, String> {
        let e = |t: String| Err(format!("tank: {t}"));
        if !(d.litres > 0.0) {
            return e("its volume must be above 0 L".into());
        }
        if !(1..=4).contains(&d.sensor) {
            return e("the sensor stands in one of the zones 1 to 4".into());
        }
        if !(0.0..=20.0).contains(&d.hysteresis) {
            return e("the hysteresis must lie between 0 and 20 K (Table 284)".into());
        }
        if d.departure > d.setpoint {
            return e(format!("hot water of {} °C cannot come from a tank that is kept at {} °C (p. 1156)", d.departure, d.setpoint));
        }
        if !(d.theta_max >= d.setpoint && d.theta_max <= 100.0) {
            return e("the highest temperature must lie between the setpoint and 100 °C".into());
        }
        let ua = tank_ua(d.litres, d.insulation, d.row);
        if !(ua >= 0.0) {
            return e("its heat loss is negative".into());
        }
        let v_z = d.litres / 4.0;
        Ok(Tank {
            v_z,
            c_z: C_W * v_z,
            ua,
            u_z: ua * (v_z / d.litres),
            data: *d,
            before: [50.0; 4],
            now: [50.0; 4],
            lost: [0.0; 4],
            theta_reg_1: 50.0,
            lost_reg_1: 0.0,
            drawn: 0.0,
            element: None,
        })
    }

    pub fn with_element(mut self, e: Element) -> Result<Tank, String> {
        if !((1..=4).contains(&e.sensor) && (1..=4).contains(&e.zone) && (0.0..=20.0).contains(&e.hysteresis) && e.power > 0.0) {
            return Err("tank: the element has a power, a hysteresis of 0 to 20 K, and zones from 1 to 4".into());
        }
        self.element = Some((e, 50.0, false));
        Ok(self)
    }

    /// Begins an hour: component `tank-losses`. Gives the heat lost, Wh.
    #[inline]
    pub fn begin(&mut self, theta_amb: f64) -> f64 {
        for k in 0..4 {
            self.lost[k] = self.u_z * (self.before[k] - theta_amb);
        }
        self.now = self.before;
        self.drawn = 0.0;
        self.lost[0] + self.lost[1] + self.lost[2] + self.lost[3]
    }

    /// At most four passes of `tank-draw` and `tank-zones` for `q` Wh, from zone `z_p` (0 to 3), with water of
    /// `theta_in` that enters zone `z_in`. Gives what the tank could not give.
    #[inline]
    pub fn draw(&mut self, rules: &Rules, mut q: f64, z_p: usize, z_in: usize, theta_need: f64, theta_in: f64) -> f64 {
        for _ in 0..4 {
            if q == 0.0 {
                break;
            }
            let top = self.now[z_p];
            let warm = if rules.exactly_warm == ExactlyWarm::AtLeast { top >= theta_need && top > theta_in } else { top > theta_need };
            if !warm {
                // Nothing leaves. The passes that follow find the same tank, but for the mixing.
                mix(&mut self.now, self.data.theta_max);
                continue;
            }
            let v = (q / (C_W * (top - theta_in))).min(self.v_z);
            q -= C_W * v * (top - theta_in);
            if q.abs() <= 1e-9 {
                q = 0.0;
            }
            self.drawn += v;
            let old = self.now;
            for z in z_in..=z_p {
                let from = if z == z_in { theta_in } else { old[z - 1] };
                self.now[z] = (old[z] * (self.v_z - v) + from * v) / self.v_z;
            }
            mix(&mut self.now, self.data.theta_max);
        }
        q
    }

    /// Component `tank-thermostat`: heat asked of the only or the main heater, Wh. It also reads the sensor of an element.
    #[inline]
    pub fn asked(&mut self, rules: &Rules, hleg_deb: u8) -> f64 {
        let d = &self.data;
        let z = d.sensor - 1;
        let (reg, lost_reg) = (self.before[z], self.lost[z]);
        let set = d.setpoint;
        let wanted = wants(self.drawn, reg, self.theta_reg_1, set, d.hysteresis);
        let losses = if rules.thermostat_losses == ThermostatLosses::ThisHour { lost_reg } else { self.lost_reg_1 };
        // Eq. 1814 is only for a tank without a backup inside.
        let cold = self.element.is_some() || reg < set + losses / self.c_z;
        if let Some((e, before, on)) = &mut self.element {
            let at = self.before[e.sensor - 1];
            *on = e.hours.allowed(hleg_deb) && wants(self.drawn, at, *before, set, e.hysteresis);
            *before = at;
        }
        self.theta_reg_1 = reg;
        self.lost_reg_1 = lost_reg;
        if !(wanted && cold && d.hours.allowed(hleg_deb)) {
            return 0.0;
        }
        let mean = (self.now[0] + self.now[1] + self.now[2] + self.now[3]) / 4.0;
        (4.0 * self.c_z * (set - mean) + self.lost.iter().sum::<f64>()).max(0.0)
    }

    /// Component `tank-temperature-at-the-exchanger`: an exchanger from the bottom of zone `z` over a share
    /// `h` of the height of the tank.
    #[inline]
    pub fn at_exchanger(&self, z: usize, h: f64) -> f64 {
        let mean = |k: usize| 0.5 * (self.before[k] + self.now[k]);
        if h == 0.0 {
            return mean(z - 1);
        }
        let (mut left, mut sum, mut k) = (h, 0.0, z - 1);
        while left > 0.25 && k < 3 {
            sum += 0.25 * mean(k);
            left -= 0.25;
            k += 1;
        }
        (sum + left * mean(k)) / h
    }

    /// Ends the hour: `tank-zones` in the run `heating`, with heat for each zone. Then an element gives what its part of the tank
    /// still lacks, component `tank-thermostat-of-a-backup`. Gives the heat of the element, Wh.
    #[inline]
    pub fn end(&mut self, heat: [f64; 4]) -> f64 {
        for k in 0..4 {
            self.now[k] += (heat[k] - self.lost[k]) / self.c_z;
        }
        self.settle();
        let mut given = 0.0;
        if let Some((e, _, true)) = self.element {
            let lacks: f64 = self.now[e.zone - 1..].iter().map(|t| self.c_z * (self.data.setpoint - t)).sum();
            given = lacks.max(0.0).min(e.power);
            self.now[e.zone - 1] += given / self.c_z;
            self.settle();
        }
        self.before = self.now;
        given
    }

    /// Mixes the zones, with the rounding rule for the setpoint.
    #[inline]
    fn settle(&mut self) {
        mix(&mut self.now, self.data.theta_max);
        for t in &mut self.now {
            if (*t - self.data.setpoint).abs() <= 1e-9 {
                *t = self.data.setpoint;
            }
        }
    }
}

/// Zones that are warmer than the one above mix with it (pp. 1094 and 1095), then the highest temperature.
#[inline]
pub fn mix(t: &mut [f64; 4], max: f64) {
    let [h1, h2, h3, h4] = *t;
    if !(h1 <= h2 && h2 <= h3 && h3 <= h4) {
        let (m12, m23, m34) = ((h1 + h2) / 2.0, (h2 + h3) / 2.0, (h3 + h4) / 2.0);
        let (m123, m234, all) = ((h1 + h2 + h3) / 3.0, (h2 + h3 + h4) / 3.0, (h1 + h2 + h3 + h4) / 4.0);
        t[0] = h1.min(m12).min(m123).min(all);
        t[1] = m12.min(m123).min(all).max(h2.min(m23).min(m234));
        t[2] = m123.min(all).max(m23.min(m234)).max(h3.min(m34));
        t[3] = all.max(m234).max(m34).max(h4);
    }
    for x in t {
        *x = x.min(max);
    }
}

/// How a heater without an element is joined to the tank.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Exchanger {
    /// Lowest zone, from 1, and the height as a share of the tank.
    pub zone: usize,
    pub height: f64,
    /// Known coefficient, W/K.
    pub ua: Option<f64>,
}

impl Exchanger {
    pub fn check(&self) -> Result<(), String> {
        if !(1..=4).contains(&self.zone) || !(self.height >= 0.0) || self.height > (5 - self.zone) as f64 / 4.0 + 1e-12 {
            return Err("tank: the exchanger does not fit into the tank".into());
        }
        if matches!(self.ua, Some(u) if !(u > 0.0)) {
            return Err("tank: the coefficient of the exchanger must be above 0 W/K".into());
        }
        Ok(())
    }
    /// Component `exchanger-of-a-tank-heater`: mean temperature of the water of the heater.
    #[inline]
    pub fn water(&self, rules: &Rules, theta_tank: f64, q: f64, p_max: f64, litres: f64) -> f64 {
        let ua = self.ua.unwrap_or(if rules.exchanger_ua == ExchangerUa::Fixed { 800.0 } else { 6.0 * litres });
        theta_tank + q.min(p_max) / ua
    }
}
