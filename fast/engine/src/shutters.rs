//! How far shutters and blinds are closed: `shutter-closing` (pp. 187 to 217), `venetian-blinds` (pp. 179 to 218) and
//! `shutter-automation` (pp. 181 to 210), for the families of uses of Figure 34 (p. 195).

use crate::rules::*;
use crate::seasons::Calc;
use crate::shutter_tables::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Protection {
    None,
    Shutter,
    RollerBlind,
    /// With slats: `venetian_blinds`, and `envelope::Slats` for what it lets through.
    Venetian,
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

/// Component `glare-protection-of-a-window`, pp. 214 to 216: how far the screen is closed, as a part of what the first protection leaves bare where people move it. `etp` is the light on the window in lx.
pub fn glare_protection(s: &Shutter, h: &ShutterHour, etp: f64) -> f64 {
    // `Ecl2_occ1` of Figures 35 to 43-3 (pp. 197 to 204), the same behind a shutter and a roller blind: [moved by a control, by hand, by a motor][winter, between, summer]. Behind a venetian blind it is always that by hand.
    const HOMES: [[f64; 3]; 3] = [[100000.0, 60000.0, 30000.0], [100000.0, 80000.0, 30000.0], [100000.0, 60000.0, 20000.0]];
    const WORK: [[f64; 3]; 3] = [[80000.0, 80000.0, 20000.0], [60000.0, 80000.0, 40000.0], [60000.0, 80000.0, 30000.0]];
    // Eq. 201 (p. 216): switched off after a hot day in the adaptive comfort period, in any season of the group.
    if !s.second || !h.i_occ || h.calc == Calc::ThD && h.adaptive && h.topj_1_max >= 26.5 {
        return 0.0;
    }
    let by = match s.control {
        _ if s.protection == Protection::Venetian => 1,
        Control::Automatic(_) => 0,
        Control::ByHand => 1,
        Control::Motor => 2,
    };
    let season = if h.saison == 3 { 0 } else if h.saison == 1 { 2 } else { 1 };
    let closed = match h.family {
        0 => HOMES[by][season],
        5 => 200000.0,
        _ => WORK[by][season],
    };
    (etp / closed).min(1.0)
}

/// Component `window-heat-and-light`, Eqs. 235 to 237 (p. 244): the light through a window with a screen against glare. It gives `lit` with the first protection open and closed, and `screen` behind the screen alone,
/// which covers `r_prot2` of what the first protection leaves bare where people move it.
pub fn light_behind_a_screen(lit: [f64; 2], screen: f64, c: &Closing, r_prot2: f64) -> f64 {
    let q = c.ratio();
    (1.0 - q) * lit[0] + q * lit[1] + c.part * (1.0 - c.r_part) * r_prot2 * (screen - lit[0])
}

/// Rule ASSUMED_SHUTTER_LIMITS: whether the room counts as warm, from its temperature two and three hours before. Between 24 and
/// 25 °C a falling temperature has the warm column. An hour before the start of the year has no temperature.
pub fn warm_by_direction(two_before: Option<f64>, three_before: Option<f64>) -> bool {
    match two_before {
        Some(t) if t >= 24.0 => t > 25.0 || three_before.is_some_and(|b| t < b),
        _ => false,
    }
}

/// Component `venetian-blinds`, pp. 179 to 218. `jour_auto` is that of `day_of_the_control`. A blind has no memory, and its control asks nothing of the temperature: of its settings only the clock, the
/// light and the wind count. Slats that follow the sun and fixed ones close alike. No option of `shutter-closing` counts here: the component has readings of its own. This is the one it chose for each, and
/// `BlindDay` offers another for its day.
pub fn venetian_blinds(rules: &Rules, s: &Shutter, h: &ShutterHour, etp: f64, jour_auto: bool) -> Closing {
    // Table 33 (p. 182): the limits of people for light and wind.
    const BRIGHT: f64 = 15000.0;
    const WIND: f64 = 10.0;
    // Table 34 (p. 218), on every day of the adaptive comfort period: bright light, in occupied and in empty rooms.
    const COMFORT: [f64; 2] = [0.9, 0.7];
    // [winter, between, summer][little light, bright]: the same for every family, and the ratio of empty rooms by day.
    const OCC_DAY: [[f64; 2]; 3] = [[0.2, 0.6], [0.1, 0.4], [0.2, 0.7]];
    const INOCC_DAY: [f64; 3] = [0.4, 0.2, 0.4];
    // [family][winter, between, summer]
    const OCC_NIGHT: [[f64; 3]; 6] = [[0.8; 3], [0.2, 0.1, 0.2], [0.2, 0.1, 0.2], [0.2, 0.1, 0.2], [0.8; 3], [0.2, 0.1, 0.2]];
    const INOCC_NIGHT: [[f64; 3]; 6] = [[0.7; 3], [0.4, 0.2, 0.4], [0.9; 3], [0.4, 0.2, 0.4], [0.7; 3], [0.4, 0.2, 0.4]];
    let season = if h.saison == 3 { 0 } else if h.saison == 1 { 2 } else { 1 };
    let automatic = if let Control::Automatic(a) = &s.control { Some(a) } else { None };
    // Eqs. 184 and 185: the day of people, and the one that counts where they move the blind themselves. Where they overrule a control that is its clock, or by `BlindDay` their own.
    let jour_manu = if h.i_occ_gpm == 1 { etp != 0.0 } else { h.i_occ_gpm == 0 };
    let jour = if automatic.is_some() && rules.blind_day == BlindDay::Clock { jour_auto } else { jour_manu };
    let bright = etp >= BRIGHT;
    let as_in_bbio = automatic.is_some() && rules.blind_as_in_bbio == BlindAsInBbio::Closest;
    let comfort = h.calc == Calc::ThD && h.adaptive && bright && jour && !as_in_bbio;
    let wind = s.outside && h.wind >= WIND;
    let mut c = Closing::default();
    if h.i_occ {
        c.part = if automatic.is_some() { h.p_occ * h.p_derog } else { h.p_occ };
        c.r_part = if wind { 0.0 } else if comfort { COMFORT[0] } else if jour { OCC_DAY[season][bright as usize] } else { OCC_NIGHT[h.family][season] };
    }
    c.r_rest = match automatic {
        Some(a) if s.outside && h.wind >= a.vventlim_auto => 0.0,
        // Figures 46 and 47 (pp. 205 and 206): only a summer night differs, between homes and the other uses.
        Some(a) => match (season, jour_auto) {
            (0 | 1, false) => 1.0,
            (_, false) => if h.family == 0 { 0.5 } else { 0.0 },
            (0, _) => 0.0,
            (1, _) => if etp >= a.eclim_auto { 0.5 } else { 0.0 },
            _ => 1.0,
        },
        // Eq. 197: in an empty zone the wind raises nothing.
        None if wind && h.i_occ => 0.0,
        None if comfort => COMFORT[1],
        None => if jour { INOCC_DAY[season] } else { INOCC_NIGHT[h.family][season] },
    };
    c
}

/// `Jour_auto` of `shutter-automation`, pp. 181 to 210: whether the clock of an automatic control says that it is day.
pub fn day_of_the_control(rules: &Rules, a: &Automation, saison: u8, etp: f64, hleg: u8, hleg_deb: u8) -> bool {
    let s = if saison == 3 { 0 } else if saison == 1 { 2 } else { 1 };
    let clock = if rules.automation_clock == AutomationClock::Start { hleg_deb } else { hleg };
    let hour = if clock == 0 { 24.0 } else { clock as f64 };
    match a.clock {
        Clock::None => true,
        Clock::Twilight => etp != 0.0,
        Clock::SetTimes(from, to) => from[s] < hour && hour <= to[s],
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
    let jour = day_of_the_control(rules, a, saison, etp, hleg, hleg_deb);
    let column = if !jour { 2 } else if etp >= a.eclim_auto { 1 } else { 0 };
    if theta_op_1 > a.toph_limh {
        *branch = true;
    } else if theta_op_1 < a.toph_limb {
        *branch = false;
    }
    let ratio = if s == 2 && column == 2 && !homes { 0.0 } else { T[i_occ as usize][s][column][*branch as usize] };
    (jour, ratio)
}
