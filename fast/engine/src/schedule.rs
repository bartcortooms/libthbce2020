//! The timetables and setpoints of a zone, hour by hour.
//! Components `zone-schedules` (pp. 57 to 63), `occupancy-for-shutters` (p. 62),
//! `occupants-and-internal-gains` (pp. 60 and 61) and `weekly-occupied-hours` (p. 85).

use std::borrow::Cow;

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
    /// Share of the zone that the rooms above take. 1 in a house, and 0 in another use than homes, whose rooms are all in `other_rooms`.
    pub share: f64,
    /// The other kinds of rooms of the zone: in collective housing halls and stairs.
    pub other_rooms: Vec<Local>,
    /// `p_vent`: the hours of the ventilation. Only for other uses than homes.
    pub vent: Option<Table>,
    /// `p_mob`: how much people move about, for the lifts and the light of the common parts. The house itself does not need it.
    pub mob: Option<Table>,
}

impl Timetables {
    /// Reading `half-a-week`: what a week of one half for the occupation (Table 6), heating or cooling (Table 5, p. 58) stands for. Its light, air, hot water, people and appliances stay the shares that they are. Nothing else here changes.
    pub fn settled(&self, rules: &Rules) -> Result<Cow<'_, Timetables>, String> {
        let half = |t: &Table| t.year.iter().flatten().any(|x| *x == 0.5);
        if ![&self.occ, &self.ch, &self.fr].into_iter().any(half) {
            return Ok(Cow::Borrowed(self));
        }
        let (there, comfort) = match rules.half_week {
            HalfWeek::Undefined => return Err("timetables: a week of the year has 0.5 for the occupation, heating or cooling, which the text does not define: choose an option of zone-schedules.half-a-week".into()),
            HalfWeek::WholeWeek => (1.0, 1.0),
            HalfWeek::Holidays => (0.0, -1.0),
        };
        let mut t = self.clone();
        for (table, x) in [(&mut t.occ, there), (&mut t.ch, comfort), (&mut t.fr, comfort)] {
            table.year.iter_mut().flatten().filter(|y| **y == 0.5).for_each(|y| *y = x);
        }
        Ok(Cow::Owned(t))
    }

    /// They are for the uses 1 and 2.
    pub fn of_homes(&self) -> bool {
        self.vent.is_none()
    }
}

/// A kind of rooms that is no dwelling: its share of the zone, the heat of appliances in W/m² and their moisture in kg/h per m² with their timetables.
#[derive(Clone, Debug, PartialEq)]
pub struct Local {
    pub share: f64,
    /// The people, in other uses than homes: heat in W and moisture in kg/h per m² when all are there (`N_occ_nom` times `Q_max_occ` and `w_max_occ`), and when they are.
    pub people: Option<([f64; 2], Table)>,
    pub q_max_proc: f64,
    pub w_max_proc: f64,
    pub t_ch: Table,
    pub t_w: Table,
}

/// What one hour of the year has from the timetables.
#[derive(Clone, Copy, Debug, Default)]
pub struct Slot {
    pub i_occ: bool,
    /// 1 occupied, 0 empty by day, -1 night or holidays.
    pub i_occ_gpm: i8,
    /// Lighting is allowed: 1 or 0, and in other uses than homes also a share of the hour.
    pub i_ecl: f64,
    /// Share of the ventilation of occupied hours. Not used for homes.
    pub i_vent: f64,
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
    /// Heat and moisture of the other kinds of rooms in each hour, W and kg/h per m² of the zone. Empty in a home without such rooms.
    pub other_rooms: Vec<[f64; 2]>,
    /// `Uk` of each hour (Eq. 31, p. 60). Empty if the timetables do not have it.
    pub mobility: Vec<f64>,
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
    adults(rules.people_formula == PeopleFormula::Figure, a_z, nb_lgt)
}

/// Those of collective housing, Eqs. 33 to 36 (p. 60). `a_hab` is the area of the dwelling rooms, without halls and stairs.
pub fn adult_equivalents_of_flats(rules: &Rules, a_hab: f64, nb_lgt: f64) -> f64 {
    adults(rules.people_formula == PeopleFormula::Equations, a_hab, nb_lgt)
}

fn adults(flats: bool, area: f64, nb_lgt: f64) -> f64 {
    let a = area / nb_lgt;
    // 30 and 70 m² with 0.025 for houses, 10 and 50 m² with 0.035 for flats. The figure prints them the other way round.
    let (a1, a2, n) = if flats { (10.0, 50.0, 0.035) } else { (30.0, 70.0, 0.025) };
    let n_max = if a < a1 { 1.0 } else if a <= a2 { 1.75 - 0.01875 * (a2 - a) } else { n * a };
    nb_lgt * if n_max < 1.75 { n_max } else { 1.75 + 0.3 * (n_max - 1.75) }
}

/// Component `zone-schedules`, pp. 57 to 63, for all hours, with the parts of the internal gains.
pub fn schedule(rules: &Rules, t: &Timetables, hours: &[Hour]) -> Schedule {
    let mut slots = Vec::with_capacity(HOURS);
    let mut other_rooms = Vec::new();
    let mut mobility = Vec::with_capacity(if t.mob.is_some() { HOURS } else { 0 });
    let pick = |v: &[f64; 3], p: i8| if p == -1 { v[2] } else if p == 0 { v[1] } else { v[0] };
    for h in hours {
        // Reading last-day-of-the-year: the last 25 hours take week 1 of January.
        let (m, s) = if h.m == 0 { (0, 0) } else { (h.m as usize - 1, h.s as usize - 1) };
        let (d, k) = (h.jsem as usize - 1, h.hleg_deb as usize);
        let ordinary = h.m == 0 && rules.last_day == LastDay::OrdinaryForAll;
        let a = |x: &Table| if ordinary { 1.0 } else { x.year[m][s] };
        let w = |x: &Table| x.week[d][k];
        let i_occ = a(&t.occ) * w(&t.occ) == 1.0;
        let p_ch = a(&t.ch).min(w(&t.ch)) as i8;
        let p_fr = a(&t.fr).min(w(&t.fr)) as i8;
        slots.push(Slot {
            i_occ,
            i_occ_gpm: occupancy_for_shutters(rules, a(&t.occ), &t.occ.week[d], k + 1),
            i_ecl: a(&t.light) * w(&t.light),
            i_vent: t.vent.as_ref().map_or(0.0, |v| a(v) * w(v)),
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
        if let Some(x) = &t.mob {
            mobility.push(a(x) * w(x));
        }
        if !t.other_rooms.is_empty() {
            let add = |sum: [f64; 2], l: &Local| {
                let [q, m] = match &l.people {
                    Some((most, there)) if i_occ => most.map(|x| l.share * x * (a(there) * w(there))),
                    _ => [0.0; 2],
                };
                [sum[0] + q + l.share * l.q_max_proc * (a(&l.t_ch) * w(&l.t_ch)), sum[1] + m + l.share * l.w_max_proc * (a(&l.t_w) * w(&l.t_w))]
            };
            other_rooms.push(t.other_rooms.iter().fold([0.0; 2], add));
        }
    }
    // Component `weekly-occupied-hours`, p. 85.
    let nb_h_occ_ref = t.occ.week.iter().flatten().sum();
    Schedule { slots, nb_h_occ_ref, other_rooms, mobility }
}

/// Component `electricity-of-appliances`: W of the appliances for each m² of the zone, by the hour. `schedule` adds their heat to that of the people.
pub fn appliances(rules: &Rules, t: &Timetables, hours: &[Hour]) -> Vec<f64> {
    hours
        .iter()
        .map(|h| {
            let (m, s) = if h.m == 0 { (0, 0) } else { (h.m as usize - 1, h.s as usize - 1) };
            let ordinary = h.m == 0 && rules.last_day == LastDay::OrdinaryForAll;
            let on = |x: &Table| (if ordinary { 1.0 } else { x.year[m][s] }) * x.week[h.jsem as usize - 1][h.hleg_deb as usize];
            t.share * t.q_max_proc * on(&t.t_ch) + t.other_rooms.iter().map(|l| l.share * l.q_max_proc * on(&l.t_ch)).sum::<f64>()
        })
        .collect()
}

fn table(v: &Json, name: &str, ok: impl Fn(f64) -> bool) -> Result<Table, String> {
    table_of(v.get(name).ok_or_else(|| format!("timetables: {name} is missing"))?, name, &ok, &ok)
}

/// The table of one kind of rooms: `rooms` holds one for each, or all have the same.
fn table_of_rooms(v: &Json, name: &str, room: usize, ok: impl Fn(f64) -> bool) -> Result<Table, String> {
    let t = v.get(name).ok_or_else(|| format!("timetables: {name} is missing"))?;
    match t.get("rooms").and_then(Json::arr) {
        Some(l) => table_of(l.get(room).ok_or_else(|| format!("timetables: {name}: a kind of rooms has no table"))?, name, &ok, &ok),
        None => table_of(t, name, &ok, &ok),
    }
}

/// `ok` for the hours of the week, and `ok_year` for the factors of the weeks of the year.
fn table_of(t: &Json, name: &str, ok: impl Fn(f64) -> bool, ok_year: impl Fn(f64) -> bool) -> Result<Table, String> {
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
        let row: Option<Vec<f64>> = row.iter().map(|x| x.num().filter(|x| ok_year(*x))).collect();
        out.year.push(row.ok_or_else(|| bad("a week of the year has no admissible value"))?);
    }
    Ok(out)
}

/// Reads the timetables of a zone in the form of `year/scenarios.json` of the specification. Rat_loc, is_hab, Q_max_occ, w_max_occ, Q_max_proc
/// and w_max_proc have one value for each kind of rooms, and t_occ, t_ch and t_w then have `rooms`, a list of tables in the same order. Without
/// Rat_loc there is one kind. With is_hab 0 for every kind it is another use than homes: then N_occ_nom and p_vent are read too, p_light may be a share,
/// and a week of the year may have 0.5 in p_occ, p_ch and p_fr (`Timetables::settled`).
pub fn read(v: &Json) -> Result<Timetables, String> {
    let part = |x: f64| (0.0..=1.0).contains(&x);
    let bit = |x: f64| x == 0.0 || x == 1.0;
    let sign = |x: f64| x == 0.0 || x == 1.0 || x == -1.0;
    let values = v.get("values").ok_or("timetables: values is missing")?;
    let of = |k: &str, room: usize| values.get(k).and_then(|x| match x { Json::Arr(l) => l.get(room).and_then(Json::num), x => x.num() }).ok_or_else(|| format!("timetables: values.{k} is missing"));
    let num = |k: &str| of(k, 0);
    let kinds = values.get("Rat_loc").and_then(Json::arr).map_or(1, |l| l.len());
    let (mut home, mut share) = (0, 1.0);
    let homes_none = values.get("is_hab").is_some() && (0..kinds).all(|i| of("is_hab", i) == Ok(0.0));
    let adds_up = || -> Result<(), String> {
        let shares = (0..kinds).map(|i| of("Rat_loc", i)).collect::<Result<Vec<_>, _>>()?;
        if shares.iter().any(|x| *x < 0.0) || (shares.iter().sum::<f64>() - 1.0).abs() > 1.0 / 900.0 {
            return Err("timetables: the shares of the kinds of rooms do not add up to 1".into());
        }
        Ok(())
    };
    if homes_none {
        adds_up()?;
        share = 0.0;
    } else if kinds != 1 {
        // The conditions of the component occupants-and-internal-gains.
        let homes: Vec<usize> = (0..kinds).filter(|i| of("is_hab", *i) == Ok(1.0)).collect();
        if kinds != 2 || homes.len() != 1 {
            return Err("timetables: a zone with homes has dwelling rooms, and at most one other kind of rooms".into());
        }
        adds_up()?;
        home = homes[0];
        share = of("Rat_loc", home)?;
    }
    let tables = v.get("tables").unwrap_or(v);
    // In other uses than homes a week may be one half: see `Timetables::settled`.
    let weeks = |name: &str, ok: &dyn Fn(f64) -> bool| table_of(tables.get(name).ok_or_else(|| format!("timetables: {name} is missing"))?, name, ok, |x| ok(x) || homes_none && x == 0.5);
    let t = Timetables {
        occ: weeks("p_occ", &bit)?,
        ch: weeks("p_ch", &sign)?,
        fr: weeks("p_fr", &sign)?,
        light: table(tables, "p_light", |x| if homes_none { part(x) } else { bit(x) })?,
        ecs: table(tables, "p_ECS", |x| x >= 0.0)?,
        t_occ: table_of_rooms(tables, "t_occ", home, part)?,
        t_ch: table_of_rooms(tables, "t_ch", home, part)?,
        t_w: table_of_rooms(tables, "t_w", home, part)?,
        theta_iich: [num("theta_iich_plus")?, num("theta_iich_0")?, num("theta_iich_minus")?],
        theta_iifr: [num("theta_iifr_plus")?, num("theta_iifr_0")?, num("theta_iifr_minus")?],
        q_max_occ: of("Q_max_occ", home)?,
        w_max_occ: of("w_max_occ", home)?,
        q_max_proc: of("Q_max_proc", home)?,
        w_max_proc: of("w_max_proc", home)?,
        share,
        other_rooms: (0..kinds)
            .filter(|i| homes_none || *i != home)
            .map(|i| {
                let people = if homes_none {
                    let n = of("N_occ_nom", i)?;
                    Some(([n * of("Q_max_occ", i)?, n * of("w_max_occ", i)?], table_of_rooms(tables, "t_occ", i, part)?))
                } else {
                    None
                };
                Ok(Local { share: of("Rat_loc", i)?, people, q_max_proc: of("Q_max_proc", i)?, w_max_proc: of("w_max_proc", i)?, t_ch: table_of_rooms(tables, "t_ch", i, part)?, t_w: table_of_rooms(tables, "t_w", i, part)? })
            })
            .collect::<Result<_, String>>()?,
        vent: if homes_none { Some(table(tables, "p_vent", part)?) } else { None },
        mob: if tables.get("p_mob").is_some() { Some(table(tables, "p_mob", part)?) } else { None },
    };
    if [t.q_max_occ, t.w_max_occ, t.q_max_proc, t.w_max_proc].iter().any(|x| *x < 0.0) || t.other_rooms.iter().any(|l| l.q_max_proc < 0.0 || l.w_max_proc < 0.0 || l.people.as_ref().is_some_and(|p| p.0.iter().any(|x| *x < 0.0))) {
        return Err("timetables: a heat or moisture is negative".into());
    }
    for c in t.theta_iich {
        if t.theta_iifr.iter().any(|f| *f < c) {
            return Err("timetables: a cooling setpoint is below a heating setpoint".into());
        }
    }
    Ok(t)
}
