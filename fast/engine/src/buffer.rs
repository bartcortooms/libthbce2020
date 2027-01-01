//! A buffer tank: heating water between a heat pump and the pipes to the emitters, `Id_fousto` 1 of sheet 9.14 (pp. 1142 to 1163). The tank itself is in `tank.rs`.
//!
//! In each hour (pp. 1159 to 1161) the pipes take warm water from one zone and send it back cooler into another, at most all of its water once (`heating-water-at-a-tank`, p. 1160, and `tank-draw`, pp. 1105 and 1106, or
//! `tank-draw-with-a-separate-backup`, pp. 1106 to 1108, if a heater behind the tank warms that water further). Then the thermostat asks for the heat that brings the whole tank to its setpoint (`tank-thermostat`, pp. 1109 and 1110), and the heat pump
//! works at the temperature of the tank and not at that of the pipes (`exchanger-of-a-tank-heater`, pp. 1149 to 1151, and p. 671). What the tank could not give is asked again in the next hour (p. 1160).
//!
//! The tank stays warm all year (reading days-without-hot-water of `tank-thermostat`), so its heat pump is in service all year too. In a restart of the heating a generation with a tank leaves its last heater out (p. 670): without a heater behind it
//! the tank gives nothing then, and its heat pump rests. It loses heat in every hour.
//!
//! Cold never passes through this tank. `Id_fousto` is 1 for heating, 3 for hot water or 4 for both (Tables 281, p. 1088, and 290, p. 1153), and the water that the ground cools goes from its exchanger, or from the probes themselves, to the pipes of the emitters
//! (sheet 8.31, p. 971). So a floor that the ground cools goes past the tank.
//!
//! # The list of numbers
//!
//! 1. The tank as `flat_plant::tank` reads it: litres; W/K that it loses; the hours of its heater, 0 always, 1 at night, 2 by day; its hysteresis, 2 K by default; the zone of its sensor from 1 at the bottom to 4 (1 if nobody knows); its highest temperature; its setpoint, °C,
//!    `θc_base`, at least the warmest departure of the pipes at design (p. 1156) and better above it, because water that is no warmer than the departure of the hour does not leave (Eq. 1794); then 0 in the place of the temperature of hot water, which the pipes decide here;
//!    and its second heater: 0 none, 1 or 5 an electric element in it, or 3 one in a second tank behind it. Their electricity counts with the heating.
//! 2. `zp,ch`, the zone from which the pipes take their water, and `zinj,ch`, that into which it comes back, from 1 to 4, usually 4 and 1. Of two tanks the first is a zone of the second tank and the other one of the first. In one tank the first is not below the other (p. 1093).
//! 3. How the heat pump is connected, `Type_Raccordement_Base` (p. 1155): 0 by pipes at the bottom and the top, without an element in the same tank (p. 1098), or 1 by an exchanger in the tank, and then its lowest zone, its height as a part of the tank, and W/K (6 for each litre is the default).

use crate::flat::{Reader, R};
use crate::flat_plant::tank;
use crate::rules::*;
use crate::tank::{Exchanger, Tank};

#[derive(Clone, Debug)]
pub struct Buffer {
    pub tank: Tank,
    /// `None` for pipes at the bottom and the top.
    exchanger: Option<Exchanger>,
    /// Zones from which the water leaves for the pipes and into which it comes back, from 0.
    leaves: usize,
    returns: usize,
    /// Another heater stands behind the tank, so that lukewarm water is of use.
    pub heater_behind: bool,
    /// Departure and return of the last hour in which water flowed (reading networks-that-stand-still).
    water: [f64; 2],
    /// Hours in a row in which the top is below the setpoint, and whether they were ever more than a week (p. 1162).
    cold: u32,
    pub cold_week: bool,
}

/// Component `exchanger-of-a-tank-heater` without an exchanger, connected by pipes (pp. 1149 and 1155): half way between what the heater takes from the bottom, `t`, and what it sends into the top (reading heater-without-an-exchanger). Without a demand it is `t`.
pub fn half_way(t: f64, setpoint: f64, asks: f64) -> f64 {
    if asks > 0.0 { t + (setpoint.max(t) - t) / 2.0 } else { t }
}

/// Component `heating-water-at-a-tank` (Eq. 1955, p. 1160, with Table 290, p. 1152): the warmest departure of the networks in which water flows, and the mean of what comes back. Nothing if all stand still: then those of the last hour with water count (p. 1108).
pub fn joined(nets: impl Iterator<Item = [f64; 3]>) -> Option<[f64; 2]> {
    let [flow, warmest, back] = nets.filter(|n| n[0] > 0.0).fold([0.0, f64::MIN, 0.0], |[q, d, b], [flow, departure, ret]| [q + flow, d.max(departure), b + flow * ret]);
    (flow > 0.0).then(|| [warmest, back / flow])
}

impl Buffer {
    /// `warmest`: the highest departure of its pipes at design, if they are described.
    pub(crate) fn read(r: &mut Reader, warmest: Option<f64>) -> R<Buffer> {
        let tank = tank(r)?;
        let e = |t: &str| Err(format!("BUFFER: {t}"));
        let (leaves, returns) = (r.index(4)?, r.index(4)?);
        let exchanger = if r.flag()? { Some(Exchanger { zone: r.index(4)?, height: r.num()?, ua: Some(r.num()?) }) } else { None };
        if let Some(x) = &exchanger {
            tank.holds(x)?;
        }
        if leaves == 0 || returns == 0 || !tank.in_two() && leaves < returns {
            return e("the water for the heating leaves and comes back in zones from 1 to 4, and in one tank it does not leave below the zone of its return (p. 1093)");
        }
        if tank.backup_asks().is_some() {
            return e("the second heater of a tank of heating water is an electric element here, and no boiler");
        }
        if exchanger.is_none() && tank.has_element() {
            return e("a tank with an element in it is not warmed through pipes at its bottom and top (p. 1098)");
        }
        if let Some(t) = warmest.filter(|t| *t > tank.last().data.setpoint) {
            return e(&format!("its setpoint is below the {t} °C that its pipes need at design (p. 1156)"));
        }
        Ok(Buffer { tank, exchanger, leaves: leaves - 1, returns: returns - 1, heater_behind: false, water: [20.0; 2], cold: 0, cold_week: false })
    }

    /// Begins the hour and takes the heat for the rooms out of the tank. `q`: Wh asked of it. `nets`: flow, departure and return of each network with water in this hour. `called`: its heaters are in service. Gives what is missing, and what its heat pump is asked for.
    pub fn draw(&mut self, rules: &Rules, q: f64, nets: impl Iterator<Item = [f64; 3]>, called: bool, hleg_deb: u8) -> (f64, f64) {
        self.water = joined(nets).unwrap_or(self.water);
        let [departure, ret] = self.water;
        let left = match (q > 0.0, self.heater_behind) {
            (false, _) => 0.0,
            (_, true) => self.tank.draw_before_a_heater(q, self.leaves, self.returns, departure, ret),
            _ => self.tank.draw(rules, q, self.leaves, self.returns, departure, ret),
        };
        let asks = self.tank.asked(rules, hleg_deb);
        if !called {
            self.tank.elements_rest();
        }
        (left, if called { asks } else { 0.0 })
    }

    /// The mean temperature of the water in the heat pump, after the draws. `power`: W that it gives at full load with water of this temperature.
    pub fn water(&self, rules: &Rules, asks: f64, power: impl FnOnce(f64) -> f64) -> f64 {
        let Some(x) = &self.exchanger else {
            return half_way(self.tank.at_exchanger(1, 0.0), self.tank.data.setpoint, asks);
        };
        let t = self.tank.at_exchanger(x.zone, x.height);
        if asks > 0.0 { x.water(rules, t, asks, power(t), self.tank.data.litres) } else { t }
    }

    /// Ends the hour with `q` Wh of the heat pump. Gives the electricity of an element.
    pub fn end(&mut self, q: f64) -> f64 {
        let heat = if self.exchanger.is_some() { [q, 0.0, 0.0, 0.0] } else { self.tank.through_pipes(q) };
        let element = self.tank.end(heat);
        let last = self.tank.last();
        self.cold = if last.now[3] < last.data.setpoint { self.cold + 1 } else { 0 };
        self.cold_week |= self.cold > 168;
        element
    }

    /// Whether its heat pump is in service in this hour.
    pub fn in_service(rules: &Rules, season: bool) -> bool {
        season || rules.summer_buffer == SummerBuffer::StaysWarm
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Two hours worked out by hand: 200 litres at 50 °C that lose nothing, kept at 55 °C. A quarter holds 50 × 1.163 = 58.15 Wh/K.
    #[test]
    fn two_hours_by_hand() {
        let near = |x: f64, y: f64| assert!((x - y).abs() < 1e-9, "{x} and not {y}");
        let rules = Rules::default();
        let mut b = Buffer::read(&mut Reader { v: &[200.0, 0.0, 0.0, 2.0, 1.0, 90.0, 55.0, 0.0, 0.0, 4.0, 1.0, 0.0], at: 0 }, Some(40.0)).unwrap();
        // 1163 Wh from 50 to 30 °C are 50 litres, one quarter: the lowest is then at 30 °C, and the whole tank lacks 58.15 × (25 + 3 × 5) Wh.
        assert_eq!(b.tank.begin(20.0), 0.0);
        // Two networks, and one at rest that does not count: together 30 °C comes back.
        let (left, asks) = b.draw(&rules, 1163.0, [[0.1, 40.0, 34.0], [0.2, 38.0, 28.0], [0.0, 54.0, 20.0]].into_iter(), true, 12);
        near(left, 0.0);
        near(asks, 2326.0);
        // The lowest quarter was at 50 and is at 30 °C. What leaves the heat pump is at 55.
        near(b.water(&rules, asks, |_| f64::NAN), 47.5);
        // It gives half of that: 1163 / (1.163 × 25) = 40 litres at 55 °C go in at the top, and each quarter gets 40 from the one above it.
        b.end(1163.0);
        for (t, want) in b.tank.now.iter().zip([46.0, 50.0, 50.0, 54.0]) {
            near(*t, want);
        }
        // Water of 60 °C is needed, with a heater behind the tank. 1046.7 Wh would be 30 litres from 30 to 60 °C. They leave at 54 °C with 837.36 Wh.
        b.heater_behind = true;
        b.tank.begin(20.0);
        let (left, _) = b.draw(&rules, 1046.7, [[0.3, 60.0, 30.0]].into_iter(), true, 12);
        near(left, 209.34);
        // Nothing flows, and heat is owed: the water of the last hour counts. Without a heater behind it the tank is too cold for it. Out of service it asks for nothing.
        b.heater_behind = false;
        b.end(0.0);
        b.tank.begin(20.0);
        assert_eq!(b.draw(&rules, 209.34, std::iter::empty(), false, 12), (209.34, 0.0));
    }
}
