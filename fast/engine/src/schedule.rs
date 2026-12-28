//! The timetables and setpoints of a home, hour by hour.
//! Components `zone-schedules` (pp. 57 to 63), `occupancy-for-shutters` (p. 62),
//! `occupants-and-internal-gains` (pp. 60 and 61) and `weekly-occupied-hours` (p. 85).

use crate::calendar::{Hour, HOURS};
use crate::json::Json;
use crate::rules::*;

/// One timetable: 7 weekdays of 24 hours in legal time, and one factor for each week of the year.
#[derive(Clone, Debug, PartialEq)]
pub struct Table {
    pub week: [[f64; 24]; 7],
    /// 12 months of 4 or 5 weeks.
    pub year: Vec<Vec<f64>>,
}

/// The timetables of the workbook that p. 1409 refers to, for one kind of use.
#[derive(Clone, Debug, PartialEq)]
pub struct Timetables {
    pub occ: Table,
    pub ch: Table,
    pub fr: Table,
    pub light: Table,
    pub ecs: Table,
    pub t_occ: Table,
    pub t_ch: Table,
    pub t_w: Table,
    pub theta_iich: [f64; 3],
    pub theta_iifr: [f64; 3],
    pub q_max_occ: f64,
    pub w_max_occ: f64,
    pub q_max_proc: f64,
    pub w_max_proc: f64,
}

/// What one hour of the year has from the timetables.
#[derive(Clone, Copy, Debug, Default)]
pub struct Slot {
    pub i_occ: bool,
    /// 1 occupied, 0 empty by day, -1 night or holidays.
    pub i_occ_gpm: i8,
    pub i_ecl: bool,
    pub theta_iich: f64,
    pub theta_iifr: f64,
    pub p_ch: i8,
    pub p_fr: i8,
    pub p_ch_s: i8,
    pub p_fr_s: i8,
    /// Share of the weekly hot water in this hour.
    pub ah: f64,
    /// Occupation times presence, for one adult equivalent.
    pub people: f64,
    pub appliances: f64,
    pub moisture: f64,
}

#[derive(Clone, Debug)]
pub struct Schedule {
    pub slots: Vec<Slot>,
    pub nb_h_occ_ref: f64,
}

/// Component `occupancy-for-shutters`, p. 62. `day` holds the 24 hours of this weekday, `h_jour` is 1 to 24.
pub fn occupancy_for_shutters(rules: &Rules, p_a_occ: f64, day: &[f64; 24], h_jour: usize) -> i8 {
    let present = day[h_jour - 1] == 1.0;
    let hour = if present {
        1
    } else if rules.shutter_occupancy == ShutterOccupancy::Words {
        if (7..=22).contains(&h_jour) { 0 } else { -1 }
    } else {
        let last = (1..h_jour).rev().find(|h| day[h - 1] == 1.0).unwrap_or(0);
        let next = (h_jour + 1..=24).find(|h| day[h - 1] == 1.0).unwrap_or(25);
        if last + 1 >= 7 && next - 1 <= 22 { 0 } else { -1 }
    };
    hour.min(if p_a_occ == 1.0 { 1 } else { -1 })
}

/// Adult equivalents of a house: component `occupants-and-internal-gains`, p. 60.
pub fn adult_equivalents(rules: &Rules, a_z: f64, nb_lgt: f64) -> f64 {
    let a = a_z / nb_lgt;
    // 30 and 70 m² with 0.025 for houses. The figure prints those of flats there.
    let (a1, a2, n) = match rules.people_formula {
        PeopleFormula::Equations => (30.0, 70.0, 0.025),
        PeopleFormula::Figure => (10.0, 50.0, 0.035),
    };
    let n_max = if a < a1 { 1.0 } else if a <= a2 { 1.75 - 0.01875 * (a2 - a) } else { n * a };
    nb_lgt * if n_max < 1.75 { n_max } else { 1.75 + 0.3 * (n_max - 1.75) }
}

/// Component `zone-schedules`, pp. 57 to 63, for all hours, with the parts of the internal gains.
pub fn schedule(rules: &Rules, t: &Timetables, hours: &[Hour]) -> Schedule {
    let mut slots = Vec::with_capacity(HOURS);
    let pick = |v: &[f64; 3], p: i8| if p == -1 { v[2] } else if p == 0 { v[1] } else { v[0] };
    for h in hours {
        // Reading last-day-of-the-year: the last 25 hours take week 1 of January.
        let (m, s) = if h.m == 0 { (0, 0) } else { (h.m as usize - 1, h.s as usize - 1) };
        let (d, k) = (h.jsem as usize - 1, h.hleg_deb as usize);
        let a = |x: &Table| x.year[m][s];
        let w = |x: &Table| x.week[d][k];
        let i_occ = a(&t.occ) * w(&t.occ) == 1.0;
        let p_ch = a(&t.ch).min(w(&t.ch)) as i8;
        let p_fr = a(&t.fr).min(w(&t.fr)) as i8;
        slots.push(Slot {
            i_occ,
            i_occ_gpm: occupancy_for_shutters(rules, a(&t.occ), &t.occ.week[d], k + 1),
            i_ecl: a(&t.light) * w(&t.light) != 0.0,
            theta_iich: pick(&t.theta_iich, p_ch),
            theta_iifr: pick(&t.theta_iifr, p_fr),
            p_ch,
            p_fr,
            p_ch_s: w(&t.ch) as i8,
            p_fr_s: w(&t.fr) as i8,
            ah: if h.m == 0 && rules.last_day == LastDay::Ordinary { 1.0 } else { a(&t.ecs) } * w(&t.ecs),
            people: if i_occ { a(&t.t_occ) * w(&t.t_occ) } else { 0.0 },
            appliances: a(&t.t_ch) * w(&t.t_ch),
            moisture: a(&t.t_w) * w(&t.t_w),
        });
    }
    // Component `weekly-occupied-hours`, p. 85.
    let nb_h_occ_ref = t.occ.week.iter().flatten().sum();
    Schedule { slots, nb_h_occ_ref }
}

fn table(v: &Json, name: &str, ok: impl Fn(f64) -> bool) -> Result<Table, String> {
    let t = v.get(name).ok_or_else(|| format!("timetables: {name} is missing"))?;
    let bad = |what: &str| format!("timetables: {name}: {what}");
    let week = t.get("week").and_then(Json::arr).ok_or_else(|| bad("week is missing"))?;
    if week.len() != 7 {
        return Err(bad("week needs 7 days, Monday first"));
    }
    let mut out = Table { week: [[0.0; 24]; 7], year: Vec::new() };
    for (d, day) in week.iter().enumerate() {
        let day = day.arr().filter(|x| x.len() == 24).ok_or_else(|| bad("a day needs 24 hours"))?;
        for (h, x) in day.iter().enumerate() {
            out.week[d][h] = x.num().filter(|x| ok(*x)).ok_or_else(|| bad("an hour of the week has no admissible value"))?;
        }
    }
    let year = t.get("year").and_then(Json::arr).filter(|x| x.len() == 12).ok_or_else(|| bad("year needs 12 months"))?;
    for (m, row) in year.iter().enumerate() {
        let n = [4, 4, 5, 4, 5, 4, 4, 5, 4, 4, 5, 4][m];
        let row = row.arr().filter(|x| x.len() == n).ok_or_else(|| bad("a month needs 4 or 5 weeks (p. 56)"))?;
        let row: Option<Vec<f64>> = row.iter().map(|x| x.num().filter(|x| ok(*x))).collect();
        out.year.push(row.ok_or_else(|| bad("a week of the year has no admissible value"))?);
    }
    Ok(out)
}

/// Reads the timetables in the form of `year/scenarios.json` of the specification.
pub fn read(v: &Json) -> Result<Timetables, String> {
    let share = |x: f64| (0.0..=1.0).contains(&x);
    let bit = |x: f64| x == 0.0 || x == 1.0;
    let sign = |x: f64| x == 0.0 || x == 1.0 || x == -1.0;
    let values = v.get("values").ok_or("timetables: values is missing")?;
    let num = |k: &str| values.get(k).and_then(|x| match x { Json::Arr(l) if l.len() == 1 => l[0].num(), x => x.num() }).ok_or_else(|| format!("timetables: values.{k} is missing"));
    let tables = v.get("tables").unwrap_or(v);
    let t = Timetables {
        occ: table(tables, "p_occ", bit)?,
        ch: table(tables, "p_ch", sign)?,
        fr: table(tables, "p_fr", sign)?,
        light: table(tables, "p_light", bit)?,
        ecs: table(tables, "p_ECS", |x| x >= 0.0)?,
        t_occ: table(tables, "t_occ", share)?,
        t_ch: table(tables, "t_ch", share)?,
        t_w: table(tables, "t_w", share)?,
        theta_iich: [num("theta_iich_plus")?, num("theta_iich_0")?, num("theta_iich_minus")?],
        theta_iifr: [num("theta_iifr_plus")?, num("theta_iifr_0")?, num("theta_iifr_minus")?],
        q_max_occ: num("Q_max_occ")?,
        w_max_occ: num("w_max_occ")?,
        q_max_proc: num("Q_max_proc")?,
        w_max_proc: num("w_max_proc")?,
    };
    if [t.q_max_occ, t.w_max_occ, t.q_max_proc, t.w_max_proc].iter().any(|x| *x < 0.0) {
        return Err("timetables: a heat or moisture is negative".into());
    }
    for c in t.theta_iich {
        if t.theta_iifr.iter().any(|f| *f < c) {
            return Err("timetables: a cooling setpoint is below a heating setpoint".into());
        }
    }
    Ok(t)
}
