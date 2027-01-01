//! Rule `HEATING_START_SUM`: `StartOfHeating` against numbers worked out by hand. The specification does not have this rule.

mod common;
use thbce::{calendar, rules::Rules, schedule, seasons::*};

fn rules(keys: &[(&str, &str)]) -> Rules {
    let mut r = Rules::default();
    keys.iter().for_each(|(k, v)| r.set(k, v).unwrap());
    r
}
const SPRING: &str = "season-running-sums.start-of-the-restart-sum";

/// At 9 h on day 252, after days of 19 °C in which the heating of homes was off.
fn autumn() -> StartOfHeating {
    let mut s = StartOfHeating::default();
    (0..240).for_each(|_| s.hour(19.0, 19.0, true));
    assert_eq!(s.sums(false), (0.0, 0.0));
    s
}

/// A day from 9 h to 9 h with people all day and a setpoint of 19 °C, with this temperature in each hour. Then the sums at the decision.
fn day(s: &mut StartOfHeating, t: impl Fn(usize) -> f64) -> (f64, f64) {
    (0..24).for_each(|h| s.hour(t(h), 19.0, true));
    s.sums(true)
}

#[test]
fn the_hour_before_counts_against_the_setpoint_of_this_hour() {
    let mut s = autumn();
    // Temperature, setpoint and people of each hour, and what it adds.
    let hours = [(15.0, 19.0, true, 0.0), (18.0, 16.0, true, 1.0), (17.0, 19.0, true, 1.0), (16.0, 19.0, false, 0.0), (19.0, 19.0, true, 3.0), (10.0, 19.0, true, 0.0), (19.0, 19.0, true, 9.0)];
    hours.iter().for_each(|(t, setpoint, people, _)| s.hour(*t, *setpoint, *people));
    // The last hour, with 9, is the one before the decision: the sum leaves it out, and its people count.
    assert_eq!(s.sums(true), (hours[..6].iter().map(|h| h.3).sum(), 6.0));
}

#[test]
fn the_cold_is_an_hour_earlier_than_the_people() {
    // Every day people are there only from 8 h to 9 h, 1 K too cold on the first day, 2 on the second and so on. The day before the sum has 50 K.
    let mut s = StartOfHeating::default();
    let at_8 = |s: &mut StartOfHeating, cold: f64| (0..24).for_each(|h| s.hour(if h == 22 { 19.0 - cold } else { 19.0 }, 19.0, h == 23));
    at_8(&mut s, 50.0);
    s.sums(false);
    // The hour from 8 h to 9 h before the sum is the first of the cold.
    at_8(&mut s, 1.0);
    assert_eq!(s.sums(true), (50.0, 1.0));
    at_8(&mut s, 2.0);
    assert_eq!(s.sums(true), (51.0, 2.0));
}

/// Eqs. 68 to 70 as printed: 28 days more, and then the third day is the first that leaves.
#[test]
fn two_days_stay_beside_the_last_27() {
    let mut s = autumn();
    // On day n it is n K too cold in one hour in the middle of the day.
    for n in 1..=40 {
        let (cold, people) = day(&mut s, |h| if h == 12 { 19.0 - n as f64 } else { 19.0 });
        let sum = |a: i32, b: i32| (a..=b).sum::<i32>() as f64;
        let want = if n <= 29 { (sum(1, n), 24.0 * n as f64) } else { (3.0 + sum(n - 26, n), 696.0) };
        assert!((cold - want.0).abs() < 1e-9 && people == want.1, "day {n}: {cold} {people} and not {want:?}");
    }
    // As long as the text lets the heating be, the sum stands still. Then it starts afresh.
    assert_eq!(s.sums(false), (0.0, 0.0));
    assert_eq!(day(&mut s, |h| if h == 12 { 14.0 } else { 19.0 }), (5.0, 24.0));
}

fn decides(r: &Rules, calc: Calc, j: i64, (mg_dh_ch, nb_h_occ_somme_ch): (f64, f64), aut_ch_eff_1: bool) -> bool {
    let input = SeasonInput { calc, j, i_clim: false, adaptive: false, nb_h_occ_ref: 132.0, warm_enough: None, aut_ch_eff_1 };
    season_of_the_day(r, &input, &Sums { mg_dh_ch, nb_h_occ_somme_ch, ..Sums::default() }, &Season { aut_ch_pro: false, ..Season::FIRST }).aut_ch_pro
}

/// Nine hours of 1 K on each of the first two days stay in the sum, 18 °C·h, which starts nothing. On day 284 the limit is 40 · 696 / 528 = 52.73 °C·h: 18 hours of 2 K on the last day reach it
/// with them and 17 do not.
#[test]
fn a_start_in_autumn_after_more_than_30_days() {
    let r = Rules::default();
    for (calc, cold_hours, starts) in [(Calc::ThB, 18, true), (Calc::ThB, 17, false), (Calc::ThC, 18, true), (Calc::ThC, 17, false)] {
        let mut s = autumn();
        for j in 253..=284 {
            let sums = day(&mut s, |h| match j {
                253 | 254 if h < 9 => 18.0,
                284 if h < cold_hours => 17.0,
                _ => 19.0,
            });
            let want = if j == 284 { 18.0 + 2.0 * cold_hours as f64 } else { 9.0 * (j - 252).min(2) as f64 };
            assert_eq!(sums, (want, 24.0 * (j - 252).min(29) as f64), "day {j}");
            assert_eq!(decides(&r, calc, j, sums, false), starts && j == 284, "day {j}");
        }
    }
    // The last 28 days alone, as in the published text, have 36 °C·h and no more.
    assert!(!decides(&r, Calc::ThB, 284, (36.0, 672.0), false));
}

/// The heating stops on day 100, and from then on it is 1 K too cold with people all day: 24 °C·h in a day, above the least limit of 20.
#[test]
fn a_start_in_spring() {
    for (calc, option, begins) in [(Calc::ThB, "one-day-after", 100), (Calc::ThC, "one-day-after", 101), (Calc::ThB, "two-days-after", 101), (Calc::ThC, "two-days-after", 102)] {
        let r = rules(&[("HEATING_START_SUM", "closest"), (SPRING, option)]);
        let mut s = StartOfHeating::default();
        // Up to the decision of day 100.
        (0..240).for_each(|_| s.hour(18.0, 19.0, true));
        s.sums(false);
        let mut days = vec![Day { aut_ch_pro: true, aut_ch_eff: true, ..Day::default() }];
        let mut started = None;
        for j in 101..=106 {
            // In the Cep the equipment stops at midnight, so on day 100 it has not.
            days.insert(0, Day { aut_ch_pro: false, aut_ch_eff: calc == Calc::ThC && j == 101, ..Day::default() });
            (0..24).for_each(|_| s.hour(18.0, 19.0, true));
            let sums = s.sums(cold_sum_runs(&r, j, &days));
            let n = (j - begins).max(0) as f64;
            assert_eq!(sums, (24.0 * n, 24.0 * n), "{calc:?} {option} day {j}");
            if started.is_none() && decides(&r, calc, j, sums, days[0].aut_ch_eff) {
                started = Some(j);
            }
        }
        assert_eq!(started, Some(begins + 1), "{calc:?} {option}");
    }
}

/// The day on which the heating of a whole year starts in autumn, from its temperatures. The summer comfort does not have the rule.
#[test]
fn the_start_of_a_year() {
    let r = rules(&[("HEATING_START_SUM", "closest")]);
    let hours = calendar::year();
    let t = common::read("../../spec/year/scenarios.json");
    let times = schedule::schedule(&r, &schedule::read(&t).unwrap(), &hours);
    for (calc, name) in [(Calc::ThB, "invented-bbio"), (Calc::ThC, "invented-element")] {
        let h = common::house(name);
        let mut e = common::engine(r.clone());
        let mut op = Vec::new();
        e.look(calc, &h, |t| op.push(t.free.op_mean(&r))).unwrap();
        let year = if calc == Calc::ThB { e.bbio(&h.shell).unwrap() } else { e.cep(&h).unwrap() };
        let nine: Vec<usize> = (0..hours.len()).filter(|i| hours[*i].hleg_deb == 9).collect();
        let begins = nine[251];
        let day = (253..=365).find(|j| {
            let now = nine[j - 1];
            let counts = |i: usize, a: usize| i >= a && (i < a + 48 || i + 648 >= now - (begins - a)) && i < now - (begins - a);
            let cold: f64 = (0..now).filter(|i| times.slots[*i].i_occ && counts(*i, begins - 1)).map(|i| (times.slots[i].theta_iich - op[i - 1]).max(0.0)).sum();
            let people = (0..now).filter(|i| times.slots[*i].i_occ && counts(*i, begins)).count() as f64;
            cold >= 40.0 * f64::max(0.5, people / (4.0 * times.nb_h_occ_ref))
        });
        let start = year.rooms.changes.iter().find(|c| c.0 >= 253 && c.1).map(|c| c.0 as usize);
        println!("{calc:?}: heating from day {start:?}");
        // In the Bbio the sum has run for more than 30 days by then.
        assert!(calc != Calc::ThB || start > Some(283));
        assert!(start.is_some() && start == day, "{start:?} and not {day:?}");
    }
    let h = common::house("invented-panels");
    let dh = |r: Rules| common::engine(r).dh(&h).unwrap().rooms.dh;
    assert_eq!(dh(r), dh(Rules::default()));
}
