//! How far shutters and roller blinds are closed: `shutter-closing` (pp. 187 to 217) and
//! `shutter-automation` (pp. 181 to 210), for the families of uses of Figure 34 (p. 195).

use crate::rules::*;
use crate::seasons::Calc;
use crate::shutter_tables::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Protection {
    None,
    Shutter,
    RollerBlind,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Control {
    ByHand,
    Motor,
    Automatic(Automation),
}

/// The settings of an automatic control. The text prints no conventional value for the limits.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Automation {
    pub presence_detector: bool,
    /// How it tells day from night: always day, the light, or hours for winter, between seasons and summer.
    pub clock: Clock,
    pub eclim_auto: f64,
    pub toph_limh: f64,
    pub toph_limb: f64,
    pub vventlim_auto: f64,
    /// Nobody declared the two limits: the rule ASSUMED_SHUTTER_LIMITS may take others.
    pub assumed: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Clock {
    None,
    Twilight,
    SetTimes([f64; 3], [f64; 3]),
}

/// One window with a shutter, as the calculation of an hour needs it.
#[derive(Clone, Copy, Debug)]
pub struct Shutter {
    pub protection: Protection,
    pub outside: bool,
    pub control: Control,
    /// A second protection against glare inside.
    pub second: bool,
}

/// What an hour has for all shutters.
#[derive(Clone, Copy, Debug)]
pub struct ShutterHour {
    pub calc: Calc,
    pub adaptive: bool,
    pub saison: u8,
    pub i_occ: bool,
    pub i_occ_gpm: i8,
    pub wind: f64,
    pub topj_1_max: f64,
    /// Figure 34 (p. 195) for the use of the zone: `usage::Use`.
    pub family: usize,
    pub p_occ: f64,
    pub p_derog: f64,
}

/// Results of `shutter-closing`: the share moved by hand, and the closing ratio in it and in the rest.
#[derive(Clone, Copy, Debug, Default)]
pub struct Closing {
    pub part: f64,
    pub r_part: f64,
    pub r_rest: f64,
}

impl Closing {
    #[inline]
    pub fn ratio(&self) -> f64 {
        self.part * self.r_part + (1.0 - self.part) * self.r_rest
    }
}

/// Component `shutter-closing`, pp. 187 to 217. `etp` is the light on the window in lx.
#[inline]
pub fn shutter_closing(rules: &Rules, s: &Shutter, h: &ShutterHour, etp: f64, jour_auto: bool, rprot1_auto: f64) -> Closing {
    let p = (s.protection == Protection::RollerBlind) as usize;
    let u = h.family;
    // type-GPM: automatic with a detector, automatic, by hand, by a motor.
    let (kind, automatic) = match s.control {
        Control::Automatic(a) => (if a.presence_detector { 0 } else { 1 }, Some(a)),
        Control::ByHand => (2, None),
        Control::Motor => (3, None),
    };
    let saison_gpm = if h.saison == 3 { 1 } else if h.saison == 1 { 3 } else { 2 };
    let hot = h.topj_1_max >= 26.5;
    let in_period = h.calc == Calc::ThD && h.adaptive;
    let row = if hot && (saison_gpm == 3 || (rules.hot_day == HotDay::SummerRow && in_period)) { 3 } else { saison_gpm - 1 };
    let hot_d = in_period && hot && (rules.hot_day != HotDay::CoolingSeason || saison_gpm == 3);
    let jour = match automatic {
        Some(_) if rules.overruled_day == OverruledDay::Light => etp != 0.0,
        Some(_) => jour_auto,
        None => if h.i_occ_gpm == 1 { etp != 0.0 } else { h.i_occ_gpm == 0 },
    };
    let blind_outside = s.outside && (p == 1 || rules.shutter_wind == ShutterWind::LikeBlinds);
    let wind_manu = blind_outside && h.wind >= 10.0 && !(hot_d && rules.wind_hot_day == WindHotDay::NotRaised);
    let motor = kind == 3;
    let hot_night = |x: f64| {
        let (most, fixed) = HOT_NIGHT[p][u];
        if fixed { most } else { x.min(most) }
    };
    let mut c = Closing::default();
    if h.i_occ {
        c.part = if automatic.is_some() { h.p_occ * h.p_derog } else { h.p_occ };
        if !wind_manu {
            c.r_part = if !jour {
                if hot_d { hot_night(OCC_NIGHT[p][u][kind][row]) } else { OCC_NIGHT[p][u][kind][row] }
            } else if s.second && !hot_d {
                OCC_PM2[p][u][kind][row]
            } else {
                let r0 = if hot_d { HOT_DAY_OCC[u][motor as usize].max(OCC0[p][u][kind][row]) } else { OCC0[p][u][kind][row] };
                let e = ECL1[p][u][kind][row];
                if etp >= e { 1.0 } else { r0 + (1.0 - r0) * etp / e }
            };
        }
    }
    c.r_rest = match automatic {
        Some(a) => if blind_outside && h.wind >= a.vventlim_auto { 0.0 } else { rprot1_auto },
        None => {
            let empty_wind = wind_manu && (h.i_occ || rules.wind_empty == WindEmpty::Always);
            if empty_wind {
                0.0
            } else if jour {
                let x = INOCC_DAY[p][u][motor as usize][row];
                if hot_d { HOT_DAY_INOCC[u][motor as usize].max(x) } else { x }
            } else {
                let x = INOCC_NIGHT[p][u][motor as usize][row];
                if hot_d { hot_night(x) } else { x }
            }
        }
    };
    c
}

/// Rule ASSUMED_SHUTTER_LIMITS: whether the room counts as warm, from its temperature two and three hours before. Between 24 and
/// 25 °C a falling temperature has the warm column. An hour before the start of the year has no temperature.
pub fn warm_by_direction(two_before: Option<f64>, three_before: Option<f64>) -> bool {
    match two_before {
        Some(t) if t >= 24.0 => t > 25.0 || three_before.is_some_and(|b| t < b),
        _ => false,
    }
}

/// Component `shutter-automation`, pp. 181 to 210. `branch` is its memory: the room counts as warm. `homes`: family 0, whose table (Figure 44) differs from
/// that of all others (Figure 45) only in summer nights.
pub fn shutter_automation(rules: &Rules, a: &Automation, homes: bool, saison: u8, i_occ: bool, etp: f64, hleg: u8, hleg_deb: u8, theta_op_1: f64, branch: &mut bool) -> (bool, f64) {
    // [occupied][season][column: dark-ish day, bright day, night][cool, warm]
    const T: [[[[f64; 2]; 3]; 3]; 2] = [
        [
            [[0.0, 0.0], [0.0, 0.0], [1.0, 1.0]],
            [[0.0, 0.0], [0.0, 0.5], [1.0, 1.0]],
            [[0.75, 1.0], [0.75, 1.0], [0.5, 0.5]],
        ],
        [
            [[0.0, 0.0], [0.0, 0.0], [1.0, 1.0]],
            [[0.0, 0.0], [0.0, 0.5], [1.0, 1.0]],
            [[0.0, 0.5], [0.75, 1.0], [0.9, 0.5]],
        ],
    ];
    let s = if saison == 3 { 0 } else if saison == 1 { 2 } else { 1 };
    let clock = if rules.automation_clock == AutomationClock::Start { hleg_deb } else { hleg };
    let hour = if clock == 0 { 24.0 } else { clock as f64 };
    let jour = match a.clock {
        Clock::None => true,
        Clock::Twilight => etp != 0.0,
        Clock::SetTimes(from, to) => from[s] < hour && hour <= to[s],
    };
    let column = if !jour { 2 } else if etp >= a.eclim_auto { 1 } else { 0 };
    if theta_op_1 > a.toph_limh {
        *branch = true;
    } else if theta_op_1 < a.toph_limb {
        *branch = false;
    }
    let ratio = if s == 2 && column == 2 && !homes { 0.0 } else { T[i_occ as usize][s][column][*branch as usize] };
    (jour, ratio)
}
