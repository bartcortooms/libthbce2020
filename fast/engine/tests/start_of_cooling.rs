//! Rule `COOLING_START_THRESHOLD`: `StartOfCooling` against numbers worked out by hand. The specification does not have this rule.

use thbce::{room::warm_limit, rules::Rules, seasons::*};

fn close(a: (f64, f64), b: (f64, f64)) {
    assert!((a.0 - b.0).abs() < 1e-9 && (a.1 - b.1).abs() < 1e-9, "{a:?} and not {b:?}");
}

/// At 9 h on day 7, where the sum begins, after days that were cold.
fn from_day_7() -> StartOfCooling {
    let mut s = StartOfCooling::default();
    (0..152).for_each(|_| s.hour(20.0, 26.0, false));
    s
}

#[test]
fn the_hours_before_day_7_do_not_count() {
    // Two degrees too warm, with people, from the first hour of the year.
    let mut s = StartOfCooling::default();
    (0..152).for_each(|_| s.hour(28.0, 26.0, true));
    close(s.sums(), (0.0, 20.0));
    // 112 more hours reach a half: 40 · (112 + 152) / 528.
    (0..112).for_each(|_| s.hour(28.0, 26.0, true));
    close(s.sums(), (224.0, 20.0));
    (0..66).for_each(|_| s.hour(28.0, 26.0, true));
    close(s.sums(), (356.0, 25.0));
}

#[test]
fn the_limit_of_an_hour() {
    let rules = Rules::default();
    // 0.33 · 15 + 20.8 = 25.75 is below the setpoint, and 0.33 · 20 + 20.8 = 27.4 above it. An empty house has 30.
    for (setpoint, mean, limit) in [(26.0, 15.0, 26.0), (26.0, 20.0, 27.4), (30.0, 20.0, 30.0)] {
        assert!((warm_limit(&rules, setpoint, mean) - limit).abs() < 1e-12);
    }
}

#[test]
fn the_hour_before_counts_against_the_limit_of_this_hour() {
    let mut s = from_day_7();
    // Temperature, limit and people of each hour, and what it adds.
    for (t, limit, people, adds) in [
        (29.0, 26.0, true, 0.0),   // it was cold in the hour before
        (27.0, 26.0, true, 3.0),   // 29 - 26
        (31.0, 27.4, true, 0.0),   // 27 is below 27.4
        (28.0, 26.0, false, 0.0),  // nobody is there
        (20.0, 26.5, true, 1.5),   // 28 - 26.5
        (33.0, 26.0, true, 0.0),   // 20 is below 26
    ] {
        let before = s.sums().0;
        s.hour(t, limit, people);
        assert!((s.sums().0 - before - adds).abs() < 1e-12);
    }
    // 5 hours with people: (5 + 152) / 528 is below a half.
    close(s.sums(), (4.5, 20.0));
}

#[test]
fn it_adds_up_27_days() {
    // One degree too warm in every hour with people, 16 of 24.
    let mut s = from_day_7();
    let hours = |s: &mut StartOfCooling, n: std::ops::Range<usize>| n.for_each(|i| s.hour(27.0, 26.0, i % 24 < 16));
    hours(&mut s, 0..10);
    // Ten hours have passed, and the first adds nothing.
    close(s.sums(), (9.0, 20.0));
    hours(&mut s, 10..648);
    // 27 · 16 = 432 hours: 40 · (432 + 152) / 528.
    close(s.sums(), (431.0, 40.0 * 584.0 / 528.0));
    hours(&mut s, 648..672);
    close(s.sums(), (432.0, 40.0 * 584.0 / 528.0));
}

#[test]
fn it_starts_when_the_sum_is_reached() {
    // With 376 hours with people the sum to reach is 40. 40 hours of one degree come first, or 39.
    let year = |warm: usize| {
        let mut s = from_day_7();
        (0..648).for_each(|i| s.hour(if i < warm { 27.0 } else { 20.0 }, 26.0, i < 376));
        s
    };
    close(year(40).sums(), (40.0, 40.0));
    let day = |s: &StartOfCooling, calc, j| {
        let input = SeasonInput { calc, j, i_clim: true, adaptive: false, nb_h_occ_ref: 132.0, warm_enough: Some(s.warm_enough()), aut_ch_eff_1: true };
        season_of_the_day(&Rules::default(), &input, &Sums { mg_bch: 9.0, ..Sums::default() }, &Season::FIRST).aut_fr_pro
    };
    for calc in [Calc::ThB, Calc::ThC] {
        assert!(day(&year(40), calc, 100) && !day(&year(39), calc, 100));
        // Not before the eighth day.
        assert!(day(&year(40), calc, 8) && !day(&year(40), calc, 7));
    }
}
