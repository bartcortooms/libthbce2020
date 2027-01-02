//! When a group may be heated and cooled: `season-day-totals`, `season-running-sums`, `season-of-the-day`
//! and `season-dates` (sheet 4.6, pp. 81 to 94). All of it happens at 9 h legal time.

use crate::rules::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Calc {
    ThB,
    ThC,
    ThD,
}

/// One day from nine to nine: component `season-day-totals`, pp. 86 to 92, and the permissions that held during it.
#[derive(Clone, Copy, Debug, Default)]
pub struct Day {
    pub nb_h_occ: f64,
    pub dh_ch: f64,
    pub dh_fr: f64,
    pub b_ch: f64,
    pub b_fr: f64,
    pub aut_ch_pro: bool,
    pub aut_ch_eff: bool,
}

/// The running sums that go from day to day.
#[derive(Clone, Copy, Debug, Default)]
pub struct Sums {
    pub jours_ch: f64,
    pub nb_j_integration_ch: f64,
    pub nb_h_occ_somme_ch: f64,
    pub mg_dh_ch: f64,
    pub nb_h_total_somme_ch: f64,
    pub mg_bch: f64,
    pub nb_j_integration_fr: f64,
    pub nb_h_occ_somme_fr: f64,
    pub mg_dh_fr: f64,
    pub nb_h_total_somme_fr: f64,
    pub mg_bfr: f64,
}

/// Whether the sum of cold runs on day `j` (p. 86): the heating is off and may start again. `days` as in `season_running_sums`.
pub fn cold_sum_runs(rules: &Rules, j: i64, days: &[Day]) -> bool {
    let day = |age: usize| days.get(age).copied().unwrap_or_default();
    let test = if rules.restart_sum == RestartSum::OneDay { day(0).aut_ch_eff } else { day(1).aut_ch_eff };
    !day(0).aut_ch_pro && (j >= 253 || ((57..=182).contains(&j) && !test))
}

/// Component `season-running-sums`, pp. 86 to 92. `days` holds the days that ended, the newest first.
pub fn season_running_sums(rules: &Rules, j: i64, a_gr: f64, days: &[Day], nb_redemarrage: f64, p: &Sums) -> Sums {
    let zero = Day::default();
    let day = |age: usize| days.get(age).unwrap_or(&zero);
    let (new, old) = (day(0), day(28));
    let first = |n: usize, f: fn(&Day) -> f64| days.iter().take(n).map(f).sum::<f64>();
    let mut s = Sums { jours_ch: days.iter().take(7).filter(|d| d.aut_ch_pro).count() as f64, ..Sums::default() };

    // Cold degree-hours, while the heating is off (p. 86).
    if cold_sum_runs(rules, j, days) {
        s.nb_j_integration_ch = (p.nb_j_integration_ch + 1.0).min(28.0);
        if s.nb_j_integration_ch == 1.0 {
            s.nb_h_occ_somme_ch = new.nb_h_occ;
            s.mg_dh_ch = new.dh_ch;
        } else if p.nb_j_integration_ch < 28.0 {
            s.nb_h_occ_somme_ch = p.nb_h_occ_somme_ch + new.nb_h_occ;
            s.mg_dh_ch = p.mg_dh_ch + new.dh_ch;
        } else {
            s.nb_h_occ_somme_ch = p.nb_h_occ_somme_ch + new.nb_h_occ - old.nb_h_occ;
            s.mg_dh_ch = p.mg_dh_ch + new.dh_ch - old.dh_ch;
        }
    }

    // Mean heating need, in spring while the heating is on (p. 87).
    let after_restart = nb_redemarrage > 0.0 && new.aut_ch_pro && !day(7).aut_ch_pro;
    if (57..=182).contains(&j) && new.aut_ch_pro && (nb_redemarrage == 0.0 || s.jours_ch == 7.0) {
        if j == 57 {
            s.nb_h_total_somme_ch = 672.0;
            s.mg_bch = first(28, |d| d.b_ch) / a_gr / 672.0;
        } else if after_restart {
            s.nb_h_total_somme_ch = 168.0;
            s.mg_bch = first(7, |d| d.b_ch) / a_gr / 168.0;
        } else {
            s.nb_h_total_somme_ch = (p.nb_h_total_somme_ch + 24.0).min(672.0);
            s.mg_bch = if p.nb_h_total_somme_ch < 672.0 {
                (p.nb_h_total_somme_ch * p.mg_bch + new.b_ch / a_gr) / s.nb_h_total_somme_ch
            } else {
                p.mg_bch + (new.b_ch - old.b_ch) / a_gr / s.nb_h_total_somme_ch
            };
        }
    }

    // Warm degree-hours, days 8 to 182 (pp. 91 and 92).
    let full = if rules.warm_sum == WarmSum::UntilFourWeeks { 8 + 27 } else { 8 + 21 };
    let start = if rules.warm_sum == WarmSum::UntilFourWeeks { 1 } else { 7 };
    if (8..=182).contains(&j) {
        s.nb_j_integration_fr = (start + j.min(full) - 8) as f64;
        if j == 8 {
            s.nb_h_occ_somme_fr = first(start as usize, |d| d.nb_h_occ);
            s.mg_dh_fr = first(start as usize, |d| d.dh_fr);
        } else {
            let leaves = if j <= full { &zero } else { old };
            s.nb_h_occ_somme_fr = p.nb_h_occ_somme_fr + new.nb_h_occ - leaves.nb_h_occ;
            s.mg_dh_fr = p.mg_dh_fr + new.dh_fr - leaves.dh_fr;
        }
    }

    // Mean cooling need, from day 246 (p. 92).
    if j >= 246 {
        s.nb_h_total_somme_fr = 672.0;
        s.mg_bfr = if j == 246 {
            first(28, |d| d.b_fr) / a_gr / 672.0
        } else {
            p.mg_bfr + (new.b_fr - old.b_fr) / a_gr / 672.0
        };
    }
    s
}

/// The hours of the year so far, for running sums over the last 672 hours in place of 28 days from 9 h to 9 h.
#[derive(Clone, Debug, Default)]
pub struct Past {
    pub occ: Vec<f64>,
    pub cold: Vec<f64>,
    pub warm: Vec<f64>,
    pub heat: Vec<f64>,
    pub cool: Vec<f64>,
    /// How many hours had passed at 9 h of each day, from day 1.
    nine: Vec<usize>,
    /// Hours that had passed where the sum of cold begins, while it runs: the same 9 h as in `season_running_sums`.
    cold_from: Option<usize>,
    started_again: Option<i64>,
}

impl Past {
    pub fn new() -> Past {
        let v = || Vec::with_capacity(8760);
        Past { occ: v(), cold: v(), warm: v(), heat: v(), cool: v(), nine: Vec::with_capacity(366), cold_from: None, started_again: None }
    }

    /// The sums at 9 h of day `j`, before the season of that day is known.
    pub fn sums(&mut self, rules: &Rules, j: i64, a_gr: f64, days: &[Day], y: &Season, p: &Sums) -> Sums {
        let now = self.occ.len();
        self.nine.push(now);
        let from = now.saturating_sub(672);
        let nine = |day: i64| if day < 1 { 0 } else { self.nine[day as usize - 1] };
        let sum = |v: &[f64], from: usize| v[from..now].iter().sum::<f64>();
        let mut s = Sums { jours_ch: days.iter().take(7).filter(|d| d.aut_ch_pro).count() as f64, ..Sums::default() };
        self.cold_from = cold_sum_runs(rules, j, days).then(|| self.cold_from.unwrap_or(nine(j - 1)));
        if let Some(begins) = self.cold_from {
            let from = from.max(begins);
            s.mg_dh_ch = sum(&self.cold, from);
            s.nb_h_occ_somme_ch = sum(&self.occ, from);
        }
        if (8..=182).contains(&j) {
            let first = nine(if rules.warm_sum == WarmSum::UntilFourWeeks { 7 } else { 1 });
            let from = from.max(first);
            s.mg_dh_fr = sum(&self.warm, from);
            s.nb_h_occ_somme_fr = sum(&self.occ, from);
        }
        if (57..=182).contains(&j) && y.aut_ch_pro {
            let whole = |hours: f64, from: usize| (hours, sum(&self.heat, from) / hours / a_gr);
            (s.nb_h_total_somme_ch, s.mg_bch) = match self.started_again {
                Some(d) if j < d + 7 => (p.nb_h_total_somme_ch, p.mg_bch),
                Some(d) if j == d + 7 => whole(168.0, nine(j - 7)),
                Some(_) if p.nb_h_total_somme_ch < 672.0 => {
                    let n = (p.nb_h_total_somme_ch + 24.0).min(672.0);
                    (n, (p.nb_h_total_somme_ch * p.mg_bch + sum(&self.heat, nine(j - 1)) / a_gr) / n)
                }
                _ => whole(672.0, from),
            };
        }
        if j >= 246 {
            s.mg_bfr = sum(&self.cool, from) / 672.0 / a_gr;
        }
        s
    }

    pub fn season(&mut self, j: i64, before: &Season, now: &Season) {
        if now.nb_redemarrage > before.nb_redemarrage {
            self.started_again = Some(j);
        }
    }
}

/// Rules `COOLING_START_THRESHOLD` and `COOLING_START_THRESHOLD_IN_OFFICES_AND_UNIVERSITIES`: when the cooling of homes, or of offices and universities, starts in the Bbio and in the Cep. The published text is that of `season-of-the-day` (pp. 91 to 93, Eqs. 82 to 84 and 88).
/// The sum begins on day 7 as in the text, runs over 27 days and not 28, and an hour compares its own limit with the temperature of the hour before.
#[derive(Clone, Debug)]
pub struct StartOfCooling {
    /// Occupied hours that are added to those of the 27 days, and the occupied hours of four weeks to which the text compares the sum.
    more: f64,
    usual: f64,
    /// K above the limit in every hour of the year so far, and whether people were there.
    over: Vec<(f64, bool)>,
    before: Option<f64>,
}

impl Default for StartOfCooling {
    /// For homes.
    fn default() -> Self {
        StartOfCooling { more: Self::MORE, usual: Self::USUAL, over: Vec::new(), before: None }
    }
}

impl StartOfCooling {
    /// For a use with so many occupied hours in its reference week (`Nb_h_occ_ref` of Eq. 88, p. 93). The added hours are those of homes, in proportion to this week and the 132 hours of a home.
    pub fn of_a_week(hours: f64) -> Self {
        StartOfCooling { more: Self::MORE * hours / (Self::USUAL / 4.0), usual: 4.0 * hours, ..Self::default() }
    }

    /// 27 days.
    const HOURS: usize = 648;
    /// 9 h legal time on day 7, where the sum of Eq. 82 begins.
    const FIRST: usize = 152;
    /// The occupied hours of four weeks to which the text compares those of the sum: 4 times 132.
    const USUAL: f64 = 528.0;
    /// Not in any text: found from the days on which real calculations start their cooling.
    const MORE: f64 = 152.0;

    /// The hour that ends: its mean operative temperature without power, the limit `room::warm_limit` of this hour, and whether people are there.
    #[inline]
    pub fn hour(&mut self, theta_op: f64, limit: f64, people: bool) {
        // Before the first hour no temperature is known, so that hour counts nothing.
        let over = self.before.filter(|_| people).map_or(0.0, |t| (t - limit).max(0.0));
        self.over.push((over, people));
        self.before = Some(theta_op);
    }

    /// The sum in °C·h and the one that starts the cooling, over the hours so far.
    pub fn sums(&self) -> (f64, f64) {
        let last = &self.over[self.over.len().saturating_sub(Self::HOURS).max(Self::FIRST).min(self.over.len())..];
        let people = last.iter().filter(|x| x.1).count() as f64;
        (last.iter().map(|x| x.0).sum(), 40.0 * if self.usual > 0.0 { f64::max(0.5, (people + self.more) / self.usual) } else { 0.5 })
    }

    pub fn warm_enough(&self) -> bool {
        let (sum, least) = self.sums();
        sum >= least
    }
}

/// Rule `HEATING_START_SUM`: the sum of cold that starts the heating again, for every use, in the Bbio and in the Cep. The published text is that of `season-running-sums`
/// (p. 86, Eqs. 68 to 70, with Eq. 60, p. 77), and the limit stays that of `season-of-the-day`.
/// The sum has 28 days more after its first, and only then does the day leave that began 28 days before the newest decision. So its first two days stay for good beside the last 27.
/// An hour compares its own setpoint with the temperature of the hour before, and the sum of cold ends an hour before the decision: its days run from 8 h to 8 h, those of the occupied hours from 9 h to 9 h.
#[derive(Clone, Debug, Default)]
pub struct StartOfHeating {
    /// K below the setpoint in every hour of the year so far, and whether people were there.
    under: Vec<(f64, bool)>,
    before: Option<f64>,
    /// Hours that had passed at the decision of the day before.
    yesterday: usize,
    /// The same where the sum begins, while it runs.
    begins: Option<usize>,
}

impl StartOfHeating {
    /// Two days that stay.
    const STAY: usize = 48;
    /// 27 days.
    const LAST: usize = 648;

    /// The hour that ends: its mean operative temperature without power, the setpoint of this hour, and whether people are there.
    #[inline]
    pub fn hour(&mut self, theta_op: f64, setpoint: f64, people: bool) {
        // Before the first hour no temperature is known, so that hour counts nothing.
        let under = self.before.filter(|_| people).map_or(0.0, |t| (setpoint - t).max(0.0));
        self.under.push((under, people));
        self.before = Some(theta_op);
    }

    /// At a decision, each day once: the cold in °C·h and the occupied hours. `runs`, from `cold_sum_runs`: the text adds up the cold on this day. The sum begins with the day before the first such decision.
    pub fn sums(&mut self, runs: bool) -> (f64, f64) {
        let now = self.under.len();
        self.begins = runs.then(|| self.begins.unwrap_or(self.yesterday));
        self.yesterday = now;
        let Some(b) = self.begins else { return (0.0, 0.0) };
        let middle = (b + Self::STAY).min(now);
        let (mut cold, mut people) = (0.0, 0.0);
        for (from, to) in [(b, middle), (middle.max(now.saturating_sub(Self::LAST)), now)] {
            cold += self.under[from.saturating_sub(1)..to.saturating_sub(1)].iter().map(|x| x.0).sum::<f64>();
            people += self.under[from..to].iter().filter(|x| x.1).count() as f64;
        }
        (cold, people)
    }
}

impl Sums {
    /// The rounding rule of YEAR.md: a trace below 0 becomes 0.
    pub fn settle(&mut self) -> Result<(), String> {
        for x in [&mut self.mg_dh_ch, &mut self.mg_dh_fr, &mut self.mg_bch, &mut self.mg_bfr] {
            if *x < 0.0 {
                if *x < -1e-9 {
                    return Err(format!("a sum of the seasons fell to {x}: an error of the program"));
                }
                *x = 0.0;
            }
        }
        Ok(())
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Season {
    pub aut_ch_pro: bool,
    pub aut_fr_pro: bool,
    /// 1 cooling, 2 between seasons, 3 heating, 4 both.
    pub saison: u8,
    pub nb_redemarrage: f64,
}

impl Season {
    /// Before 9 h on day 1: heating and no cooling (pp. 85 and 90).
    pub const FIRST: Season = Season { aut_ch_pro: true, aut_fr_pro: false, saison: 3, nb_redemarrage: 0.0 };
}

pub struct SeasonInput {
    pub calc: Calc,
    pub j: i64,
    pub i_clim: bool,
    pub adaptive: bool,
    pub nb_h_occ_ref: f64,
    /// Another rule decides whether it was warm enough for the cooling to start, `StartOfCooling`.
    pub warm_enough: Option<bool>,
    /// The heating really could run yesterday.
    pub aut_ch_eff_1: bool,
}

/// Component `season-of-the-day`, pp. 85 to 93.
pub fn season_of_the_day(rules: &Rules, i: &SeasonInput, s: &Sums, y: &Season) -> Season {
    let j = i.j;
    let comfort = i.calc == Calc::ThD && i.adaptive;
    let cooled = if i.calc == Calc::ThD { rules.summer_cooling_season == SummerCoolingSeason::EveryGroup } else { i.i_clim };
    let really_off = !(if i.calc == Calc::ThB { y.aut_ch_pro } else { i.aut_ch_eff_1 });
    let threshold = |least: f64, hours: f64| least * f64::max(0.5, if i.nb_h_occ_ref == 0.0 { 0.0 } else { hours / (4.0 * i.nb_h_occ_ref) });
    let cold = s.mg_dh_ch >= threshold(40.0, s.nb_h_occ_somme_ch);
    let try_heat = !comfort && !y.aut_ch_pro && (j >= 253 || ((57..=182).contains(&j) && really_off && y.nb_redemarrage < 1.0));
    let restarts = j <= 182 && try_heat && cold;
    let aut_ch_pro = if comfort || (183..=252).contains(&j) {
        false
    } else if j <= 56 {
        true
    } else if j <= 182 {
        if y.aut_ch_pro { !(s.mg_bch <= 2.0 && s.jours_ch == 7.0) } else { restarts }
    } else {
        y.aut_ch_pro || cold
    };
    let aut_fr_pro = if !cooled || j < 8 {
        false
    } else if j <= 182 {
        y.aut_fr_pro || comfort || i.warm_enough.unwrap_or(s.mg_dh_fr >= threshold(40.0, s.nb_h_occ_somme_fr))
    } else if j <= 245 {
        true
    } else {
        y.aut_fr_pro && !(s.mg_bfr <= 2.0 && (i.calc != Calc::ThD || !i.adaptive))
    };
    let saison = match (aut_ch_pro, aut_fr_pro) {
        (true, true) => 4,
        (true, false) => 3,
        (false, true) => 1,
        (false, false) => 2,
    };
    Season { aut_ch_pro, aut_fr_pro, saison, nb_redemarrage: y.nb_redemarrage + restarts as u8 as f64 }
}

/// Component `season-dates`, p. 94: the days of the last change of each kind, 0 for none.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Dates {
    pub debut_ch: i64,
    pub fin_ch: i64,
    pub debut_fr: i64,
    pub fin_fr: i64,
}

pub fn season_dates(j: i64, now: (bool, bool), yesterday: (bool, bool), d: &mut Dates) {
    if j == 1 {
        return;
    }
    match (yesterday.0, now.0) {
        (false, true) => d.debut_ch = j,
        (true, false) => d.fin_ch = j,
        _ => {}
    }
    match (yesterday.1, now.1) {
        (false, true) => d.debut_fr = j,
        (true, false) => d.fin_fr = j,
        _ => {}
    }
}
