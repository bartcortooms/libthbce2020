//! A solar water heater that was tested as a whole, with an electric element in its tank: `solar-water-heater-data` (pp. 1292 and 1293),
//! `solar-loop` (pp. 1163 to 1170), and the tank of `tank-draw`, `tank-zones` and `tank-thermostat-of-a-backup` with zones of two sizes
//! (p. 1091), in the order of pp. 1153 to 1163.

use crate::climate::Sun;
use crate::pipes::C_W;
use crate::rules::*;
use crate::solar::{sun_on_a_surface, Masks, Plane};
use crate::tank::TankHours;

/// The collectors and the pump of a tested kit.
#[derive(Clone, Debug)]
pub struct Collectors {
    pub area: f64,
    /// Optical efficiency, and first-order loss in W/(m²·K).
    pub eta_0: f64,
    pub a_1: f64,
    pub pump: f64,
    pub plane: Plane,
    /// Only distant obstacles. Fins and overhangs shade no collector (pp. 34, 42 and 44).
    pub masks: Masks,
}

impl Collectors {
    /// Component `solar-water-heater-data`: from the equivalent area AC* and its loss UC*. The pipes of a kit lose nothing apart.
    pub fn of_a_kit(area: f64, a_star: f64, u_star: f64, pump: f64, plane: Plane) -> Collectors {
        let eta_0 = a_star / (0.8 * area);
        Collectors { area, eta_0, a_1: u_star * eta_0, pump, plane, masks: Masks::default() }
    }

    /// Component `solar-loop` for a kit: heat for the tank and electricity of the pump, Wh. `sun` in W/m², `theta_b` the water along the exchanger.
    #[inline]
    pub fn hour(&self, sun: f64, theta_e: f64, theta_b: f64, theta_max: f64) -> (f64, f64) {
        // Table 292: 100 W/K of exchanger and a flow of 58 W/K for each m², and half of the power of the pump warms the liquid.
        let (u_hx, m_cp, from_pump) = (100.0, 58.0 * self.area, 0.5 * self.pump);
        // Eq. 1966, solved for the loop less the outdoor air.
        let above = (self.eta_0 * sun + from_pump / self.area + u_hx * (theta_b - theta_e)) / (self.a_1 + u_hx);
        let q = u_hx * self.area * (theta_e + above - theta_b);
        let rise = (2.0 * q - from_pump) / (2.0 * m_cp);
        // Eq. 2273: 2 K. The pump also stops when the tank has reached its highest temperature.
        // A mean of zones that are all at that temperature may come out a rounding below it.
        if theta_b >= theta_max - 1e-9 || rise < 2.0 { (0.0, 0.0) } else { (q, self.pump) }
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SolarTankData {
    pub litres: f64,
    pub ua: f64,
    /// Share of the tank that the element warms: its two upper zones.
    pub f_aux: f64,
    /// Top of the exchanger of the sun, as a share of the height of the tank.
    pub exchanger: f64,
    pub hours: TankHours,
    pub hysteresis: f64,
    pub power: f64,
    pub theta_max: f64,
    pub departure: f64,
}

/// What an hour of the heater gives, Wh.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct SolarWaterHour {
    /// Asked for the taps and not given.
    pub left: f64,
    pub lost: f64,
    pub from_sun: f64,
    pub pump: f64,
    pub element: f64,
}

/// Setpoint of a tank for hot water alone (Eq. 1948).
const SETPOINT: f64 = 55.0;

#[derive(Clone, Debug)]
pub struct SolarWater {
    pub collectors: Option<Collectors>,
    data: SolarTankData,
    /// Share of each zone in the volume, its litres and Wh/K.
    share: [f64; 4],
    v: [f64; 4],
    c: [f64; 4],
    passes: usize,
    pub now: [f64; 4],
    /// The sensor of the element one hour earlier.
    sensor_1: f64,
}

impl SolarWater {
    pub fn new(d: SolarTankData, collectors: Option<Collectors>) -> Result<SolarWater, String> {
        let bad = |t: &str| Err(format!("solar tank: {t}"));
        if !(d.litres > 0.0 && d.ua >= 0.0 && d.power > 0.0) {
            return bad("it needs a volume, a loss and an element");
        }
        if !(d.f_aux > 0.0 && d.f_aux < 1.0 && (0.0..=1.0).contains(&d.exchanger) && (0.0..=20.0).contains(&d.hysteresis)) {
            return bad("the element warms a part of it, and the hysteresis lies between 0 and 20 K");
        }
        if !(d.departure <= SETPOINT && (SETPOINT..=100.0).contains(&d.theta_max)) {
            return bad("its water does not suit the taps");
        }
        if matches!(&collectors, Some(c) if !(c.area > 0.0 && c.eta_0 >= 0.0 && c.eta_0 <= 1.0 + 1e-12 && c.a_1 >= 0.0 && c.pump > 0.0)) {
            return bad("the values of the collectors do not fit");
        }
        // P. 1091: the two upper zones share the part of the element, and the two lower ones the rest.
        let (low, high) = ((1.0 - d.f_aux) / 2.0, d.f_aux / 2.0);
        let share = [low, low, high, high];
        let v = share.map(|s| s * d.litres);
        // Eq. 1950: as often as the smallest zone goes into the tank.
        let passes = (2.0 / d.f_aux.min(1.0 - d.f_aux)).floor() as usize;
        Ok(SolarWater { collectors, data: d, share, v, c: v.map(|v| v * C_W), passes, now: [50.0; 4], sensor_1: 50.0 })
    }

    pub fn ua(&self) -> f64 {
        self.data.ua
    }

    /// Eqs. 1778 and 1779: zones that are warmer than the one above mix with it, by their volumes. Then the highest temperature.
    fn settle(&mut self) {
        let mut layers = [(0.0, 0.0, 0usize); 4];
        let mut n = 0;
        for z in 0..4 {
            let mut layer = (self.now[z], self.v[z], 1);
            while n > 0 && layers[n - 1].0 > layer.0 {
                n -= 1;
                let (t, v, zones) = layers[n];
                layer = ((t * v + layer.0 * layer.1) / (v + layer.1), v + layer.1, zones + layer.2);
            }
            layers[n] = layer;
            n += 1;
        }
        let mut z = 0;
        for (t, _, zones) in &layers[..n] {
            for _ in 0..*zones {
                self.now[z] = t.min(self.data.theta_max);
                z += 1;
            }
        }
    }

    /// `q` Wh for the taps leave at the top, and cold water comes in below. Gives what is missing and whether water was drawn.
    fn draw(&mut self, rules: &Rules, mut q: f64, cold: f64) -> (f64, bool) {
        let smallest = self.v[0].min(self.v[3]);
        let need = self.data.departure;
        let mut drawn = false;
        for _ in 0..self.passes {
            let top = self.now[3];
            let warm = if rules.exactly_warm == ExactlyWarm::AtLeast { top >= need } else { top > need };
            if q <= 0.0 || !warm || top <= cold {
                break;
            }
            let v = (q / (C_W * (top - cold))).min(smallest);
            q -= C_W * v * (top - cold);
            if q.abs() <= 1e-9 {
                q = 0.0;
            }
            drawn = true;
            let old = self.now;
            for z in 0..4 {
                let from = if z == 0 { cold } else { old[z - 1] };
                self.now[z] = old[z] + (from - old[z]) * v / self.v[z];
            }
            self.settle();
        }
        (q, drawn)
    }

    /// Component `tank-temperature-at-the-exchanger` (pp. 1096 and 1097), from the bottom up.
    fn along_the_exchanger(&self, before: &[f64; 4]) -> f64 {
        let mean = |z: usize| 0.5 * (before[z] + self.now[z]);
        let (mut left, mut sum) = (self.data.exchanger, 0.0);
        if left == 0.0 {
            return mean(0);
        }
        for z in 0..4 {
            let part = left.min(self.share[z]).max(0.0);
            sum += part * mean(z);
            left -= part;
        }
        sum / self.data.exchanger
    }

    /// One hour: the taps, the sun and the losses, then the element. `q` asked for the taps in Wh, `h` the hour of the year from 1, for trees that lose their leaves.
    pub fn hour(&mut self, rules: &Rules, q: f64, cold: f64, theta_amb: f64, sun: &Sun, theta_e: f64, h: usize, hleg_deb: u8) -> SolarWaterHour {
        let d = self.data;
        let before = self.now;
        let lost: [f64; 4] = std::array::from_fn(|z| d.ua * self.share[z] * (before[z] - theta_amb));
        let (left, drawn) = self.draw(rules, q, cold);
        let (from_sun, pump) = self.collectors.as_ref().map_or((0.0, 0.0), |c| {
            // Table 326 and p. 41: ground that reflects a fifth.
            let r = sun_on_a_surface(rules, sun, &c.plane, 0.2, 0.2);
            // An obstacle on the horizon hides the sun and nothing of the sky or the ground (`F_E_Az_dif` is 1, p. 49, and Eq. 25).
            let direct = if r.d > 0.0 { r.d * c.masks.direct(rules, sun, &c.plane, h) } else { 0.0 };
            c.hour(direct + r.f + r.r, theta_e, self.along_the_exchanger(&before), d.theta_max)
        });
        for z in 0..4 {
            self.now[z] += (if z == 0 { from_sun } else { 0.0 } - lost[z]) / self.c[z];
        }
        self.settle();
        // Eq. 1813 for the element, whose sensor and heat are in the third zone. Then Eq. 1815.
        let sensor = before[2];
        let wanted = drawn || sensor < SETPOINT - d.hysteresis || (sensor < SETPOINT && self.sensor_1 < sensor);
        self.sensor_1 = sensor;
        let mut element = 0.0;
        if wanted && d.hours.allowed(hleg_deb) {
            element = (self.c[2] * (SETPOINT - self.now[2]) + self.c[3] * (SETPOINT - self.now[3])).max(0.0).min(d.power);
            self.now[2] += element / self.c[2];
            self.settle();
        }
        for t in &mut self.now {
            if (*t - SETPOINT).abs() <= 1e-9 {
                *t = SETPOINT;
            }
        }
        SolarWaterHour { left, lost: lost.iter().sum(), from_sun, pump, element }
    }
}
