//! Windows that people or a control open against the heat: `window-opening` (pp. 253 to 264) and
//! `window-airflow` (pp. 265 to 271).

use crate::rules::*;
use crate::seasons::Calc;

/// Windows that open alike share one state.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct OpeningKind {
    pub automatic: bool,
    pub override_possible: bool,
    /// Noise class BR1, BR2 or BR3.
    pub br: u8,
    /// Own settings of the control for each season of p. 82: cooling, between, heating, and heating with cooling allowed (p. 264).
    /// Room open from, starts to open, starts to close, shut, and outdoors: from, full, cooler by.
    pub own: Option<[[f64; 7]; 4]>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct OpeningState {
    pub man: f64,
    pub auto: f64,
    pub branch_man: bool,
    pub branch_auto: bool,
    /// Nobody was there in the hour before. Only the rule WINDOWS_ON_RETURN uses it.
    pub was_empty: bool,
}

#[derive(Clone, Copy, Debug)]
pub struct OpeningHour {
    pub calc: Calc,
    pub cooled: bool,
    pub hleg: u8,
    pub hleg_deb: u8,
    pub saison: u8,
    pub aut_fr_pro: bool,
    pub i_occ: bool,
    pub pocc: f64,
    pub theta_ext: f64,
    pub theta_iifr_plus: f64,
    pub theta_iifr: f64,
    pub dtheta_conf_adapt: f64,
    pub theta_op_1: f64,
    pub theta_op_2: f64,
}

struct Limits {
    ouv1: f64,
    ouv2: f64,
    fer1: f64,
    fer2: f64,
}

fn mod_ext(rules: &Rules, theta: f64, low: f64, high: f64, limit: f64) -> f64 {
    let ramp = |h: f64| (theta - low) / (h - low);
    if theta <= low || (theta == limit && rules.opening_exact == OpeningExact::Shut) {
        return 0.0;
    }
    match rules.cool_room {
        CoolRoom::ShutAbove => if theta > limit { 0.0 } else if theta >= high { 1.0 } else { ramp(high) },
        CoolRoom::RampToLimit => {
            let h = high.min(limit);
            if theta > limit { 0.0 } else if theta >= h { 1.0 } else { ramp(h) }
        }
        CoolRoom::RampFirst => if theta <= high { ramp(high) } else if theta <= limit { 1.0 } else { 0.0 },
    }
}

/// The opening ratio by the temperature of the room, Figure 37 (p. 262).
fn by_room(rules: &Rules, theta: f64, before: f64, ratio: f64, branch: bool, l: &Limits) -> f64 {
    let up = ((theta - l.ouv1) / (l.ouv2 - l.ouv1)).clamp(0.0, 1.0);
    let down = ((theta - l.fer2) / (l.fer1 - l.fer2)).clamp(0.0, 1.0);
    match rules.opening_path {
        OpeningPath::Direction => {
            if theta <= l.fer2 {
                0.0
            } else if theta >= l.ouv2 {
                1.0
            } else if before <= theta {
                if theta <= l.ouv1 { ratio } else { ((theta - l.ouv1) / (l.ouv2 - l.ouv1)).max(ratio) }
            } else if theta >= l.fer1 {
                ratio
            } else {
                ((theta - l.fer2) / (l.fer1 - l.fer2)).min(ratio)
            }
        }
        OpeningPath::Between => down.min(ratio.max(up)),
        OpeningPath::Branch => if before < theta { up } else if before > theta { down } else { down.min(ratio.max(up)) },
        OpeningPath::Loop => if branch { down } else { up },
    }
}

/// Component `window-opening`, pp. 253 to 264. Returns Rouv_b and replaces the state, whose old values
/// belong to the hour before.
pub fn window_opening(rules: &Rules, k: &OpeningKind, h: &OpeningHour, st: &mut OpeningState) -> f64 {
    let thb = h.calc == Calc::ThB;
    // Rule WINDOWS_WITH_BOTH_SEASONS: with both seasons the windows have that of the heating, and a cooled group may open them.
    let both = h.saison == 4 && rules.windows_both_seasons == WindowsBothSeasons::Closest;
    let saison = if both { 3 } else { h.saison };
    let by_hand_only = thb || !k.automatic;
    let clock_table = if rules.opening_clock == OpeningClock::End { h.hleg } else { h.hleg_deb };
    let clock_awake = if rules.opening_clock == OpeningClock::Start { h.hleg_deb } else { h.hleg };
    let cpr = if !h.i_occ {
        0.0
    } else if saison == 3 {
        0.3
    } else if k.br == 1 {
        1.0
    } else if (7..=21).contains(&clock_table) {
        0.7
    } else {
        0.3
    };
    let sign = if saison == 3 { 1.0 } else { -1.0 };
    let start = if rules.opening_start == OpeningStart::OneDegree { 1.0 } else { 2.0 };
    // Rule WINDOWS_ALL_YEAR: also in the heating season, by all occupants, from the lower temperature.
    let all_year = thb && rules.windows_all_year == WindowsAllYear::Closest;
    let whole_year = all_year && saison == 3;
    // Rule WINDOWS_IN_HEATING_SEASON: the same in the summer comfort and the energy use. They shut where the text has it. All occupants also overrule automatic windows then.
    let lower = whole_year || (!thb && rules.windows_heating_season == WindowsHeatingSeason::Closest && saison == 3);
    let printed = h.theta_iifr_plus + h.dtheta_conf_adapt + sign;
    let ouv2 = if lower { printed - 1.0 } else { printed };
    let pocc = if lower { 1.0 } else { h.pocc };
    let man = Limits { ouv1: ouv2 - start, ouv2, fer1: printed - 2.0, fer2: printed - 3.0 };
    let old = *st;
    st.was_empty = !h.i_occ;
    // Rule WINDOWS_ON_RETURN: people come home to a room that cools down. Outside the Bbio the memory runs on while nobody is there.
    let on_return = rules.windows_on_return == WindowsOnReturn::Closest;
    let returning = on_return && old.was_empty && h.theta_op_1 < h.theta_op_2;
    // By hand.
    let mod_man = if thb && !h.aut_fr_pro && !all_year {
        0.0
    } else {
        let (mut limit, mut high) = (h.theta_op_1 + 3.0, 18.0f64);
        if thb && h.aut_fr_pro {
            limit = limit.min(h.theta_iifr - 1.0);
            high = high.min(h.theta_iifr - 1.0);
        }
        mod_ext(rules, h.theta_ext, 10.0, high, limit)
    };
    let awake = match rules.opening_nights {
        _ if !thb && rules.windows_night == WindowsNight::Closest => h.i_occ,
        OpeningNights::EveryHour => true,
        OpeningNights::EveryOccupiedHour => h.i_occ,
        OpeningNights::BbioOccupied if thb => h.i_occ,
        _ => h.i_occ && clock_awake > 7 && clock_awake < 23,
    };
    st.man = if thb && !h.i_occ {
        0.0
    } else if returning && (awake || !h.i_occ) {
        if h.theta_op_1 >= man.ouv2 {
            1.0
        } else if h.theta_op_1 >= man.fer1 {
            0.5
        } else {
            old.man.min((h.theta_op_1 - man.fer2).max(0.0))
        }
    } else if awake || (on_return && !h.i_occ) {
        by_room(rules, h.theta_op_1, h.theta_op_2, old.man, old.branch_man, &man)
    } else if rules.opening_nights == OpeningNights::Shut {
        0.0
    } else {
        old.man
    };
    st.branch_man = if st.man == 1.0 { true } else if st.man == 0.0 { false } else { old.branch_man };
    // By a control.
    let mut share_auto = 0.0;
    if !by_hand_only {
        let o = k.own.map(|o| o[h.saison as usize - 1]);
        let ouv2 = h.theta_iifr_plus + sign;
        let l = match o {
            Some(o) => Limits { ouv2: o[0], ouv1: o[1], fer1: o[2], fer2: o[3] },
            None => Limits { ouv1: ouv2 - start, ouv2, fer1: ouv2 - 2.0, fer2: ouv2 - 3.0 },
        };
        let (low, high, cooler) = o.map_or((10.0, 18.0, 2.0), |o| (o[4], o[5], o[6]));
        if awake || rules.opening_auto_night == OpeningAutoNight::EveryHour {
            st.auto = by_room(rules, h.theta_op_1, h.theta_op_2, old.auto, old.branch_auto, &l);
        }
        share_auto = mod_ext(rules, h.theta_ext, low, high, h.theta_op_1 - cooler) * st.auto;
    }
    st.branch_auto = if st.auto == 1.0 { true } else if st.auto == 0.0 { false } else { old.branch_auto };
    if !thb && h.cooled && h.aut_fr_pro && !both {
        return 0.0;
    }
    let occ = h.i_occ as u8 as f64;
    if by_hand_only {
        return occ * pocc * cpr * mod_man * st.man;
    }
    let p_auto = if h.i_occ && k.override_possible { (1.0 - pocc) + pocc * 0.5 } else { 1.0 };
    let part = (1.0 - p_auto) * occ * if rules.opening_share == OpeningShare::Once { 1.0 } else { pocc };
    part * cpr * mod_man * st.man + p_auto * share_auto
}

/// Table 40 (p. 253): share of the air that passes a closed protection of type 0 to 5.
pub const PASSAGE: [f64; 6] = [0.0, 0.1, 0.25, 0.5, 0.75, 1.0];

/// Area that is really open, m² (pp. 254, 267 and 268).
#[inline]
pub fn open_area(rouv_b: f64, aouvmax_b: f64, rprot: f64, passage: f64) -> f64 {
    let behind = aouvmax_b * (rprot * passage + (1.0 - rprot));
    if behind == 0.0 { 0.0 } else { (rouv_b * aouvmax_b / behind).min(1.0) * behind }
}

/// A direction this near to a limit stands on it, in degrees. The library has the same figure.
const ON_THE_LIMIT: f64 = 1e-4;

/// The direction of a flat window that has none: three whole turns, so that only the wind tells it from a direction of 0° (AMB-622).
pub const NO_DIRECTION: f64 = 1080.0;

/// The two ways of p. 270 to put a direction in one of four groups, for the windows of one group of rooms.
pub struct Quadrants {
    limit_before: bool,
    /// ROOF_WINDOWS_IN_WIND_SECTORS: windows below 60° have a sector too.
    roof: bool,
    /// Counted from the first window, so that façades at right angles keep the order of the sum and so its last digits.
    shift: Option<[usize; 2]>,
}
impl Quadrants {
    pub fn new(rules: &Rules) -> Self {
        Quadrants { limit_before: rules.wind_sector_limit == WindSectorLimit::Closest, roof: rules.roof_windows == RoofWindows::Closest, shift: None }
    }
    /// None for a window in the roof as published, and always for a flat one without a direction.
    pub fn of(&mut self, alpha: f64, beta: f64) -> Option<(usize, usize)> {
        if beta < 60.0 && (!self.roof || alpha == NO_DIRECTION) {
            return None;
        }
        let at = |alpha: f64| {
            let a = alpha.rem_euclid(360.0);
            [((a + 45.0).rem_euclid(360.0) / 90.0) as usize, (a / 90.0) as usize]
        };
        let after = at(alpha);
        if !self.limit_before {
            return Some((after[0], after[1]));
        }
        let before = at(alpha - ON_THE_LIMIT);
        let shift = self.shift.get_or_insert([0, 1].map(|k| (after[k] + 4 - before[k]) % 4));
        Some(((before[0] + shift[0]) % 4, (before[1] + shift[1]) % 4))
    }
}

/// Table 43 (p. 265): whether air can cross a group through its open windows, by the use of the zone. `flats`: it holds flats with windows on
/// more than one side. Only read for use 2.
pub fn windows_crossed(usage: u8, flats: bool) -> bool {
    match usage {
        2 => flats,
        1 | 17 | 18 | 22..=25 | 28 => true,
        _ => false,
    }
}

/// Component `window-airflow`, pp. 265 to 271. `crossed` comes from `windows_crossed`. The areas are those of
/// the four directions in both divisions. Returns the mass flow Qma_j in kg/s.
pub fn window_airflow(rules: &Rules, crossed: bool, total: f64, a1: &[f64; 4], a2: &[f64; 4], httf: f64, wind: f64, theta_ext: f64, theta_i_fin: f64) -> (f64, f64) {
    if total <= 0.0 {
        return (0.0, 0.0);
    }
    let draught = 0.0035 * httf * (theta_ext - theta_i_fin).abs();
    let rho_ext = 1.2 * 292.0 / (273.0 + theta_ext);
    // Eq. 251 (p. 269).
    let one_side = || 3600.0 * (total / 2.0) * (0.001 * wind * wind).max(draught).sqrt();
    if !crossed {
        let qv = one_side();
        return (qv, qv / 3600.0 * rho_ext);
    }
    let sors = |a: &[f64; 4]| {
        if rules.crossing_table == CrossingTable::Table41 {
            return (a[0] * (a[1] + a[2] + a[3]) + a[1] * (a[2] + a[3]) + a[2] * a[3]).sqrt();
        }
        a.iter()
            .map(|x| if *x == 0.0 || *x == total { 0.0 } else { 1.0 / (1.0 / (x * x) + 1.0 / ((total - x) * (total - x))).sqrt() })
            .sum::<f64>()
            / 4.0
    };
    let sors = sors(a1).min(sors(a2));
    let qv = if rules.one_side == OneSide::NotCrossed && sors <= 0.0 {
        one_side()
    } else {
        3600.0 * (0.6 * sors * wind.min(3.0) * 0.75f64.sqrt()).max(total / 2.0 * draught.sqrt())
    };
    (qv, qv / 3600.0 * rho_ext)
}

/// Height of the draught, m (p. 266). `dz_ouv` runs from the bottom of the lowest to the top of the highest opening.
pub fn draught_height(rules: &Rules, tall: bool, dz_ouv: f64) -> f64 {
    if rules.draught == Draught::AsPrinted && tall && dz_ouv > 4.0 { dz_ouv.min(15.0) } else { 1.5 }
}
