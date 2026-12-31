//! Component `ceiling-fans` (pp. 989 to 1002): the fans of a group in one hour, for the summer comfort and the energy use.

use crate::calendar::Hour;
use crate::rules::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FanUse {
    Night,
    Day,
    /// In a home where rooms for the day and for the night are not told apart.
    Both,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum FanControl {
    /// By hand: Table 258.
    Manual,
    /// Below the start, above the start, and above the comfort limit, K.
    Thermostat([f64; 3]),
    /// The same with a temperature of its own in place of the comfort limit, °C.
    Automatic([f64; 3], f64),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Proven {
    Certified,
    Justified,
    Declared,
}

/// One type of fan with one use and one control.
#[derive(Clone, Copy, Debug)]
pub struct Fans {
    pub count: f64,
    /// m² of the closed rooms with fans of this type.
    pub rooms: f64,
    pub used: FanUse,
    pub control: FanControl,
    /// W and m³/h of one fan at full speed.
    pub power: (f64, Proven),
    pub flow: (f64, Proven),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
enum Position {
    #[default]
    Off,
    Middle,
    Full,
}

/// What the fans feel and what they are allowed.
#[derive(Clone, Copy, Debug)]
pub struct FanHour {
    pub season: bool,
    pub occupied: bool,
    pub theta_iifr_plus: f64,
    pub dtheta_conf_adapt: f64,
    /// Operative, air and mean radiant temperature at the end of the previous hour.
    pub theta_op_1: f64,
    pub theta_i_1: f64,
    pub theta_rm_1: f64,
}

/// All fans of a group, with their positions of the hour before.
pub struct AllFans<'a> {
    types: &'a [Fans],
    at: Vec<Position>,
    area: f64,
    volume: f64,
    /// Share of the area that is occupied by night, by day, and where the two are not told apart: `usage::FAN_SHARES`.
    shares: [f64; 3],
    /// People stay the night: they do not want full speed then, and do not touch a fan that they work by hand.
    sleeps: bool,
}

impl<'a> AllFans<'a> {
    pub fn new(types: &'a [Fans], area: f64, volume: f64, shares: [f64; 3], sleeps: bool) -> Self {
        AllFans { types, at: vec![Position::Off; types.len()], area, volume, shares, sleeps }
    }

    /// How much warmer people accept the room, K, and the electricity, W, which all becomes heat of the air in the next hour.
    pub fn hour(&mut self, rules: &Rules, h: &Hour, x: &FanHour) -> (f64, f64) {
        // Eqs. 1652, 1653 and 1661, and the hours in which people asleep do not touch a fan (p. 1000).
        let hleg = if rules.fan_night == FanNight::Start { h.hleg_deb } else { h.hleg };
        let night = hleg > 22 || hleg <= 6;
        let asleep = hleg <= 6;
        let (mut warmer, mut electricity) = (0.0, 0.0);
        for (fan, at) in self.types.iter().zip(&mut self.at) {
            let off = !x.season || !x.occupied || (fan.used == FanUse::Day && night) || (fan.used == FanUse::Night && !night);
            let limit = x.theta_iifr_plus + x.dtheta_conf_adapt;
            let ([below, above, start], from) = match fan.control {
                FanControl::Manual => ([2.0, 4.0, 1.0], limit),
                FanControl::Thermostat(k) => (k, limit),
                FanControl::Automatic(k, own) => (k, own),
            };
            let v1 = from + start;
            let quiet = self.sleeps && fan.used != FanUse::Day && night;
            *at = if off {
                Position::Off
            } else if quiet && fan.control == FanControl::Manual && asleep {
                *at
            } else {
                // Eq. 1654.
                let wanted = if x.theta_op_1 < v1 - below {
                    Position::Off
                } else if x.theta_op_1 < v1 {
                    *at
                } else if x.theta_op_1 < v1 + above && *at != Position::Full {
                    Position::Middle
                } else {
                    Position::Full
                };
                if quiet && wanted == Position::Full { Position::Middle } else { wanted }
            };
            let speed = match *at {
                Position::Off => continue,
                Position::Middle => 0.6,
                Position::Full => 1.0,
            };
            let power = fan.power.0 * [1.0, 1.1, 1.2][fan.power.1 as usize];
            let flow = fan.flow.0 * [1.0, 0.9, 0.8][fan.flow.1 as usize];
            electricity += speed * power * fan.count;
            // Eqs. 1656 to 1661.
            let share = (15.0 * fan.count).min(fan.rooms) / self.area;
            let v = 0.0032 * speed * flow * fan.count / (self.volume * share);
            if v > 0.2 {
                let d = x.theta_rm_1 - x.theta_i_1;
                let felt = 1.8322 * (0.0361 * d).exp() * v.ln() + 3.0498 * (0.0368 * d).exp();
                warmer += share * felt / self.shares[fan.used as usize];
            }
        }
        (warmer, electricity)
    }
}
