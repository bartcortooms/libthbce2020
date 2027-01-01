//! A storage tank of four zones, equal unless a second heater in it warms another part than half (p. 1091): `tank-losses` (pp. 1091 and 1092), `tank-draw` (pp. 1105 and 1106),
//! `tank-zones` (pp. 1093 to 1099), `tank-thermostat` (pp. 1109 to 1111), `tank-temperature-at-the-exchanger`
//! (pp. 1096 and 1097), `exchanger-of-a-tank-heater` (pp. 1149 to 1151), `tank-thermostat-of-a-backup` (pp. 1109 and 1110).
//!
//! A tank may have a second heater (Table 291, p. 1155): in it (`Type_prod_stockage` 1), or in a second tank behind it (2, `two-tanks-in-series`,
//! pp. 1161 and 1162, and `passes-of-a-tank`, pp. 1156 and 1157). That heater is an electric element, or a boiler that also heats the rooms.

use crate::hot_water_exchangers::{heat_of, litres_for, Through};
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

/// A second heater, in a tank with another heater or in a second tank. In the same tank it warms the upper half, so the four zones stay equal, unless `with_part` says otherwise (p. 1091).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Element {
    pub hours: TankHours,
    pub hysteresis: f64,
    /// Zones of its sensor and of its heat, 1 at the bottom to 4.
    pub sensor: usize,
    pub zone: usize,
    /// W. No limit for a boiler, whose own sheet has it.
    pub power: f64,
}

/// What a tank asks of a boiler that is its second heater.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct BackupAsks {
    /// Wh.
    pub q: f64,
    /// Mean temperature of the water along its exchanger, after the draws and before any heat (reading backup-before-or-after-the-base).
    pub meets: f64,
    pub exchanger: Exchanger,
    /// Of the tank in which the exchanger stands (reading volume-that-counts).
    pub litres: f64,
}

/// Eq. 1813: water was drawn, or the sensor is too cool, or on its way up and not yet at the setpoint.
#[inline]
fn wants(drawn: f64, now: f64, before: f64, set: f64, hysteresis: f64) -> bool {
    drawn > 0.0 || now < set - hysteresis || (now < set && before < now)
}

#[derive(Clone, Debug)]
pub struct Tank {
    /// Litres of each zone, from the bottom, and whether they are all the same.
    v: [f64; 4],
    equal: bool,
    /// Wh to warm each zone by 1 K.
    c: [f64; 4],
    pub ua: f64,
    u: [f64; 4],
    /// The most passes of a draw, if no second tank stands behind it (Eq. 1950).
    passes: u32,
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
    /// The element is a boiler with this exchanger, and what it is asked for in this hour.
    boiler: Option<BackupAsks>,
    /// The second tank, with the second heater as its element, and the most passes in an hour (Eq. 1950).
    behind: Option<(Box<Tank>, u32)>,
    /// By the rule DRAW_BY_THE_SECOND_TANK.
    by_the_second: bool,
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
            v: [v_z; 4],
            equal: true,
            c: [C_W * v_z; 4],
            ua,
            u: [ua * (v_z / d.litres); 4],
            passes: 4,
            data: *d,
            before: [50.0; 4],
            now: [50.0; 4],
            lost: [0.0; 4],
            theta_reg_1: 50.0,
            lost_reg_1: 0.0,
            drawn: 0.0,
            element: None,
            boiler: None,
            behind: None,
            by_the_second: false,
        })
    }

    pub fn with_element(mut self, e: Element) -> Result<Tank, String> {
        if !((1..=4).contains(&e.sensor) && (1..=4).contains(&e.zone) && (0.0..=20.0).contains(&e.hysteresis) && e.power > 0.0) {
            return Err("tank: the element has a power, a hysteresis of 0 to 20 K, and zones from 1 to 4".into());
        }
        self.element = Some((e, 50.0, false));
        Ok(self)
    }

    /// The part `f_aux` of the tank that its second heater warms, more than 0 and less than 1 (Table 290, p. 1153): at either end two zones would hold nothing. 0.5 is the default. The two upper zones share it and the two lower ones the rest (p. 1091),
    /// and a draw takes the smallest zone at most in a pass, as often as it goes into the tank (Eqs. 1949 and 1950, `passes-of-a-tank`). `heating_water`: the tank holds water of the heating and an exchanger beside it makes the hot water.
    /// Its zones are equal whatever the part is, and only the passes follow it (Eqs. 1874 and 1875, p. 1132, reading equal-zones-with-a-coil).
    pub fn with_part(mut self, f_aux: f64, heating_water: bool) -> Result<Tank, String> {
        if self.element.is_none() || !(f_aux > 0.0 && f_aux < 1.0) {
            return Err("tank: a second heater in it warms more than nothing of it and less than all (Table 290, p. 1153)".into());
        }
        // A limit of ours, so that a mistake does not ask for millions of passes.
        if f_aux.min(1.0 - f_aux) < 1e-4 {
            return Err("tank: a part of it under 1/10,000 is not calculated".into());
        }
        self.passes = (2.0 / f_aux.min(1.0 - f_aux) + 1e-9).floor() as u32;
        if f_aux != 0.5 && !heating_water {
            let (low, high) = ((1.0 - f_aux) / 2.0, f_aux / 2.0);
            let shares = [low, low, high, high];
            self.equal = false;
            self.v = shares.map(|s| s * self.data.litres);
            self.c = self.v.map(|v| C_W * v);
            self.u = shares.map(|s| s * self.ua);
        }
        Ok(self)
    }

    /// Height of a zone as a part of that of the tank.
    #[inline]
    fn height(&self, k: usize) -> f64 {
        if self.equal { 0.25 } else { self.v[k] / self.data.litres }
    }

    /// An exchanger in this tank does not reach out of its top (Eq. 1782, p. 1096).
    pub fn holds(&self, x: &Exchanger) -> Result<(), String> {
        x.check()?;
        if x.height > (x.zone - 1..4).map(|k| self.height(k)).sum::<f64>() + 1e-12 {
            return Err("tank: the exchanger does not fit into the tank".into());
        }
        Ok(())
    }

    /// The second heater is a boiler, with this exchanger from the bottom of its zone.
    pub fn with_boiler(mut self, exchanger: Exchanger) -> Result<Tank, String> {
        self.behind.as_ref().map_or(&self, |b| &b.0).holds(&exchanger)?;
        let Some((element, ..)) = self.element.as_mut().or(self.behind.as_mut().and_then(|b| b.0.element.as_mut())) else { return Err("tank: no second heater".into()) };
        if exchanger.zone != element.zone {
            return Err("tank: a boiler gives its heat in the zone of its exchanger".into());
        }
        element.power = f64::INFINITY;
        let asks = |litres| Some(BackupAsks { q: 0.0, meets: 50.0, exchanger, litres });
        match &mut self.behind {
            Some((second, _)) => second.boiler = asks(second.data.litres),
            None => self.boiler = asks(self.data.litres),
        }
        Ok(self)
    }

    /// `second`: a tank behind this one, with its only heater as its element (`two-tanks-in-series`).
    pub fn with_second(mut self, second: Tank) -> Result<Tank, String> {
        if self.element.is_some() || second.element.is_none() || second.behind.is_some() {
            return Err("tank: of two tanks each has one heater".into());
        }
        // Eqs. 1949 and 1950, with all eight zones equal within their tank (reading zones-of-the-second-tank).
        let least = self.v[0].min(second.v[0]);
        let passes = ((self.data.litres + second.data.litres) / least + 1e-9).floor() as u32;
        self.behind = Some((Box::new(second), passes));
        Ok(self)
    }

    /// A second tank stands behind it.
    pub fn in_two(&self) -> bool {
        self.behind.is_some()
    }
    /// A second heater works in this tank itself.
    pub fn has_element(&self) -> bool {
        self.element.is_some()
    }

    pub fn has_a_second_heater(&self) -> bool {
        self.in_two() || self.has_element()
    }

    /// The tank from which the hot water leaves.
    pub fn last(&self) -> &Tank {
        self.behind.as_ref().map_or(self, |b| &b.0)
    }

    /// Rule `DRAW_BY_THE_SECOND_TANK`: of two tanks a pass takes up to a quarter of the second one, from which the water leaves, if that is at most twice a quarter of the first. Otherwise Eq. 1949 (p. 1156) stays, and Eq. 1950 always does.
    /// The zones of the first tank keep their formula where more water passes than a zone holds: the lowest may get colder than the cold water for a moment, which is part of this rule and no more than a description, and up to twice a zone it stays stable.
    pub fn in_steps_of_the_second(&mut self) {
        self.by_the_second = self.behind.as_ref().is_some_and(|b| b.0.v[0] <= 2.0 * self.v[0]);
    }

    /// Most passes of a draw, and the most litres of one.
    pub fn passes(&self) -> (u32, f64) {
        self.behind.as_ref().map_or((self.passes, self.v[0].min(self.v[3])), |b| (b.1, if self.by_the_second { b.0.v[0] } else { self.v[0].min(b.0.v[0]) }))
    }

    /// W that it loses to air of `theta_amb` with all water as warm as in its lowest zone, as before the first hour.
    pub fn loses(&self, theta_amb: f64) -> f64 {
        self.ua * (self.now[0] - theta_amb) + self.behind.as_ref().map_or(0.0, |b| b.0.loses(theta_amb))
    }

    /// Begins an hour: component `tank-losses`. Gives the heat lost, Wh.
    #[inline]
    pub fn begin(&mut self, theta_amb: f64) -> f64 {
        for k in 0..4 {
            self.lost[k] = self.u[k] * (self.before[k] - theta_amb);
        }
        self.now = self.before;
        self.drawn = 0.0;
        let lost = self.lost[0] + self.lost[1] + self.lost[2] + self.lost[3];
        self.behind.as_mut().map_or(lost, |b| lost + b.0.begin(theta_amb))
    }

    /// The passes of `tank-draw`, at most four with equal zones, and `tank-zones` for `q` Wh, from zone `z_p` (0 to 3), with water of
    /// `theta_in` that enters zone `z_in`. Gives what the tank could not give. Of two tanks `z_p` is a zone of the second.
    #[inline]
    pub fn draw(&mut self, rules: &Rules, mut q: f64, z_p: usize, z_in: usize, theta_need: f64, theta_in: f64) -> f64 {
        let (passes, most) = self.passes();
        for _ in 0..passes {
            if q == 0.0 {
                break;
            }
            let top = self.last().now[z_p];
            let warm = if rules.exactly_warm == ExactlyWarm::AtLeast { top >= theta_need && top > theta_in } else { top > theta_need };
            if !warm {
                self.nothing_leaves();
                continue;
            }
            let v = (q / (C_W * (top - theta_in))).min(most);
            q -= C_W * v * (top - theta_in);
            if q.abs() <= 1e-9 {
                q = 0.0;
            }
            self.pass(v, z_in, z_p, theta_in);
        }
        q
    }

    /// The same with `tank-draw-with-a-separate-backup` (pp. 1106 to 1108), for a tank whose water a heater behind it warms further: lukewarm water leaves too, as much as would do at `theta_need`, and then the draw ends.
    pub fn draw_before_a_heater(&mut self, mut q: f64, z_p: usize, z_in: usize, theta_need: f64, theta_in: f64) -> f64 {
        let (passes, most) = self.passes();
        for _ in 0..passes {
            let top = self.last().now[z_p];
            if q == 0.0 || top <= theta_in {
                break;
            }
            let v = (q / (C_W * (top.max(theta_need) - theta_in))).min(most);
            q -= C_W * v * (top - theta_in);
            if q.abs() <= 1e-9 {
                q = 0.0;
            }
            self.pass(v, z_in, z_p, theta_in);
            if top < theta_need {
                break;
            }
        }
        q
    }

    /// Component `tank-warmed-through-pipes` (pp. 1097 to 1099), for a tank without a second heater in it, so with equal zones: what each zone gets of `q` Wh if the heater takes water from the bottom and sends it into the top at the setpoint. For `end`, which takes the losses off.
    pub fn through_pipes(&self, q: f64) -> [f64; 4] {
        let sent = self.data.setpoint;
        let cooled = [0, 1, 2, 3].map(|k| self.now[k] - self.lost[k] / self.c[k]);
        let (mut t, mut left) = (cooled, q);
        for _ in 0..4 {
            if !(left > 0.0 && t[0] < sent) {
                break;
            }
            // The water that leaves gets warmer with each zone (reading volume-after-a-whole-zone).
            let v = (left / (C_W * (sent - t[0]))).min(self.v[0]);
            left -= C_W * v * (sent - t[0]);
            for k in 0..4 {
                let above = if k == 3 { sent } else { t[k + 1] };
                t[k] = (v * above + (self.v[0] - v) * t[k]) / self.v[0];
            }
        }
        [0, 1, 2, 3].map(|k| self.c[k] * (t[k] - cooled[k]))
    }

    /// Its elements rest in this hour, whatever their thermostats say.
    pub fn elements_rest(&mut self) {
        if let Some((_, _, on)) = &mut self.element {
            *on = false;
        }
        if let Some((second, _)) = &mut self.behind {
            second.elements_rest();
        }
    }

    /// The passes that follow find the same tank, but for the mixing.
    fn nothing_leaves(&mut self) {
        self.mix();
        if let Some((second, _)) = &mut self.behind {
            second.mix();
        }
    }

    /// One pass of `v` litres through this tank, and through the second one behind it.
    #[inline]
    fn pass(&mut self, v: f64, z_in: usize, z_p: usize, theta_in: f64) {
        // p. 1162: the top of the first tank, as it was before this pass, enters the second one at the bottom.
        let between = self.now[3];
        self.push(v, z_in, if self.behind.is_some() { 3 } else { z_p }, theta_in);
        if let Some((second, _)) = &mut self.behind {
            second.push(v, 0, z_p, between);
        }
    }

    /// Component `tank-draw-through-an-exchanger` (pp. 1135 to 1137) with `tank-zones`: the passes for `q` Wh through an exchanger beside the tank, whose water leaves at the top and comes back at the bottom. Gives what is missing.
    pub fn draw_through(&mut self, t: &Through, mut q: f64) -> f64 {
        let (passes, most) = self.passes();
        for _ in 0..passes {
            if q <= 0.0 {
                break;
            }
            let top = self.last().now[3];
            if top < t.needs {
                self.nothing_leaves();
                continue;
            }
            q = self.pass_through(t, q, most);
        }
        q
    }

    /// The same by the rule TANK_EXCHANGER_BY_WHAT_IS_OWED: as many passes as it takes, as long as the top is warm enough.
    pub fn draw_all_through(&mut self, t: &Through, mut q: f64) -> f64 {
        let most = self.passes().1;
        while q > 0.0 && self.last().now[3] >= t.needs {
            q = self.pass_through(t, q, most);
        }
        q
    }

    /// One of these passes, of `most` litres. Gives what is missing of `q` Wh.
    fn pass_through(&mut self, t: &Through, mut q: f64, most: f64) -> f64 {
        let top = self.last().now[3];
        let enters = if t.mixed { t.needs } else { top };
        let back = enters - t.cools * (enters - t.cold);
        let v = litres_for(q, top - back).min(most);
        q -= heat_of(v, top - back);
        if q.abs() <= 1e-9 {
            q = 0.0;
        }
        self.pass(v, 0, 3, back);
        q
    }

    /// The most litres of the pass for a loop, and the temperature at the top from which they leave.
    fn for_a_loop(&self, apart: bool) -> (f64, f64) {
        (if apart { self.last().passes().1 } else { self.passes().1 }, self.last().now[3])
    }

    /// Component `tank-that-keeps-a-loop-warm` (pp. 1138 to 1140) with `tank-zones`: one pass for the `q` Wh that a loop behind the exchanger loses, whose water comes back with `back` °C. `apart`: into the upper half by a connection of its own, and of two tanks only through the second. Gives what is missing.
    /// `counts`: this water starts the heaters, as a draw does (reading `water-for-a-loop` of `tank-thermostat`). If not, they see the cooler zone in the next hour.
    pub fn keeps_a_loop_warm(&mut self, q: f64, back: f64, apart: bool, counts: bool) -> f64 {
        let (most, top) = self.for_a_loop(apart);
        if heat_of(most, top - back) < q {
            return q;
        }
        self.pass_for_a_loop(litres_for(q, top - back), back, apart, counts);
        0.0
    }

    /// The same by the rule TANK_EXCHANGER_BY_WHAT_IS_OWED: if the top is at `need` °C or above, the loop gets what one zone can give of `q` Wh.
    pub fn gives_a_loop(&mut self, q: f64, back: f64, need: f64, apart: bool, counts: bool) -> f64 {
        let (most, top) = self.for_a_loop(apart);
        if !(top >= need && top > back) {
            return q;
        }
        let given = q.min(heat_of(most, top - back));
        self.pass_for_a_loop(litres_for(given, top - back), back, apart, counts);
        q - given
    }

    fn pass_for_a_loop(&mut self, v: f64, back: f64, apart: bool, counts: bool) {
        let drawn = [self.drawn, self.last().drawn];
        match &mut self.behind {
            Some((second, _)) if apart => second.push(v, 0, 3, back),
            _ => self.pass(v, if apart { 2 } else { 0 }, 3, back),
        }
        if !counts {
            self.drawn = drawn[0];
            if let Some((second, _)) = &mut self.behind {
                second.drawn = drawn[1];
            }
        }
    }

    /// Component `tank-zones` in a draw: `v` litres of `theta_in` enter zone `z_in` and push as much out of zone `z_p`.
    #[inline]
    fn push(&mut self, v: f64, z_in: usize, z_p: usize, theta_in: f64) {
        self.drawn += v;
        let old = self.now;
        for z in z_in..=z_p {
            let from = if z == z_in { theta_in } else { old[z - 1] };
            self.now[z] = (old[z] * (self.v[z] - v) + from * v) / self.v[z];
        }
        self.mix();
    }

    /// Component `tank-thermostat`: heat asked of the only or the main heater, Wh. It also reads the sensor of the second heater.
    #[inline]
    pub fn asked(&mut self, rules: &Rules, hleg_deb: u8) -> f64 {
        let d = &self.data;
        let z = d.sensor - 1;
        let (reg, lost_reg) = (self.before[z], self.lost[z]);
        let set = d.setpoint;
        let wanted = wants(self.drawn, reg, self.theta_reg_1, set, d.hysteresis);
        let losses = if rules.thermostat_losses == ThermostatLosses::ThisHour { lost_reg } else { self.lost_reg_1 };
        // Eq. 1814 is only for a tank without a backup inside.
        let cold = self.element.is_some() || reg < set + losses / self.c[z];
        self.watch(hleg_deb);
        if let Some((second, _)) = &mut self.behind {
            second.watch(hleg_deb);
        }
        let d = &self.data;
        self.theta_reg_1 = reg;
        self.lost_reg_1 = lost_reg;
        if !(wanted && cold && d.hours.allowed(hleg_deb)) {
            return 0.0;
        }
        if !self.equal {
            // Eq. 1815 (p. 1110), each zone by its volume.
            return (0..4).map(|k| self.c[k] * (set - self.now[k]) + self.lost[k]).sum::<f64>().max(0.0);
        }
        let mean = (self.now[0] + self.now[1] + self.now[2] + self.now[3]) / 4.0;
        (4.0 * self.c[0] * (set - mean) + self.lost.iter().sum::<f64>()).max(0.0)
    }

    /// Component `tank-thermostat-of-a-backup`: whether the second heater is on in this hour.
    #[inline]
    fn watch(&mut self, hleg_deb: u8) {
        if let Some((e, before, on)) = &mut self.element {
            let at = self.before[e.sensor - 1];
            *on = e.hours.allowed(hleg_deb) && wants(self.drawn, at, *before, self.data.setpoint, e.hysteresis);
            *before = at;
        }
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
        while left > self.height(k) && k < 3 {
            sum += self.height(k) * mean(k);
            left -= self.height(k);
            k += 1;
        }
        (sum + left * mean(k)) / h
    }

    /// Ends the hour: `tank-zones` in the run `heating`, with heat for each zone. Then an element gives what its part of the tank
    /// still lacks, component `tank-thermostat-of-a-backup`. Gives the heat of the element, Wh. A boiler as the second heater comes after this,
    /// with `backup_asks` and `backup`, and that in every hour.
    #[inline]
    pub fn end(&mut self, heat: [f64; 4]) -> f64 {
        let meets = self.boiler.map(|b| self.at_exchanger(b.exchanger.zone, b.exchanger.height));
        for k in 0..4 {
            self.now[k] += (heat[k] - self.lost[k]) / self.c[k];
        }
        self.settle();
        let mut given = 0.0;
        // The losses are in the temperatures already (reading losses-already-taken).
        if let Some((e, _, true)) = self.element {
            let lacks = self.lacks(&e).max(0.0);
            match &mut self.boiler {
                Some(b) => b.q = lacks,
                None => {
                    given = lacks.min(e.power);
                    self.now[e.zone - 1] += given / self.c[e.zone - 1];
                    self.settle();
                }
            }
        } else if let Some(b) = &mut self.boiler {
            b.q = 0.0;
        }
        if let (Some(b), Some(t)) = (&mut self.boiler, meets) {
            b.meets = t;
        }
        self.before = self.now;
        if let Some((second, _)) = &mut self.behind {
            given += second.end_alone();
        }
        given
    }

    /// Heat that would bring the water from the zone of its heater upwards to the setpoint, Wh, below 0 if it is warmer.
    #[inline]
    fn lacks(&self, e: &Element) -> f64 {
        self.now.iter().zip(&self.c).skip(e.zone - 1).map(|(t, c)| c * (self.data.setpoint - t)).sum()
    }

    /// The end of the hour for a second tank. Its heater must make up for its losses, which leave in the same step (reading losses-of-the-second-tank).
    fn end_alone(&mut self) -> f64 {
        let Some((e, _, on)) = self.element else { return 0.0 };
        let q = if on { (self.lacks(&e) + self.lost[e.zone - 1..].iter().sum::<f64>()).max(0.0) } else { 0.0 };
        if self.boiler.is_some() {
            let meets = self.boiler.map_or(0.0, |b| self.at_exchanger(b.exchanger.zone, b.exchanger.height));
            self.boiler = self.boiler.map(|b| BackupAsks { q, meets, ..b });
            return 0.0;
        }
        self.warm_alone(q.min(e.power));
        q.min(e.power)
    }

    fn warm_alone(&mut self, q: f64) {
        if let Some((e, ..)) = self.element {
            self.now[e.zone - 1] += q / self.c[e.zone - 1];
        }
        for k in 0..4 {
            self.now[k] -= self.lost[k] / self.c[k];
        }
        self.settle();
        self.before = self.now;
    }

    /// What the tank asks of the boiler that is its second heater, after `end`.
    #[inline]
    pub fn backup_asks(&self) -> Option<BackupAsks> {
        self.last().boiler
    }

    /// The heat that this boiler gave, Wh. It goes into the zone of its exchanger, `tank-zones` in the run `heating`.
    pub fn backup(&mut self, q: f64) {
        if let Some((second, _)) = &mut self.behind {
            second.warm_alone(q);
        } else if let Some((e, ..)) = self.element {
            self.now[e.zone - 1] += q / self.c[e.zone - 1];
            self.settle();
            self.before = self.now;
        }
    }

    #[inline]
    fn mix(&mut self) {
        if self.equal {
            mix(&mut self.now, self.data.theta_max);
        } else {
            mix_by_volume(&mut self.now, &self.v, self.data.theta_max);
        }
    }

    /// Mixes the zones, with the rounding rule for the setpoint.
    #[inline]
    fn settle(&mut self) {
        self.mix();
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

/// The same for zones of two sizes, `tank-zones-of-two-sizes`: each counts by its volume.
pub fn mix_by_volume(t: &mut [f64; 4], v: &[f64; 4], max: f64) {
    // Layers from the bottom: temperature, litres and zones.
    let mut layers = [(0.0, 0.0, 0usize); 4];
    let mut n = 0;
    for z in 0..4 {
        let mut layer = (t[z], v[z], 1);
        while n > 0 && layers[n - 1].0 > layer.0 {
            n -= 1;
            let (t, v, zones) = layers[n];
            layer = ((t * v + layer.0 * layer.1) / (v + layer.1), v + layer.1, zones + layer.2);
        }
        layers[n] = layer;
        n += 1;
    }
    let mut z = 0;
    for (temperature, _, zones) in &layers[..n] {
        for _ in 0..*zones {
            t[z] = temperature.min(max);
            z += 1;
        }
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
    /// Without its place in a tank: `Tank::holds`.
    pub fn check(&self) -> Result<(), String> {
        if !(1..=4).contains(&self.zone) || !(self.height >= 0.0) {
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
