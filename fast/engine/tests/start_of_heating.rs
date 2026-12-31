//! Rule `HEATING_START_SUM`: `StartOfHeating` against numbers worked out by hand. The specification does not have this rule.

use thbce::seasons::*;

/// Days of 24 hours in which somebody is home for the first 16, all at one temperature. The setpoint is 19 °C.
fn days(s: &mut StartOfHeating, n: usize, theta: f64) {
    (0..24 * n).for_each(|i| s.hour(theta, 19.0, i % 24 < 16));
}

#[test]
fn the_hour_before_counts_and_the_last_hour_does_not() {
    let mut s = StartOfHeating::default();
    days(&mut s, 1, 20.0);
    assert_eq!(s.sums(false), None);
    [17.0, 16.0, 18.0, 15.0].iter().for_each(|t| s.hour(*t, 19.0, true));
    // The four hours count 0 (it was 20 °C before), 2, 3 and 1. The last of them is left out.
    assert_eq!(s.sums(true), Some((5.0, 4.0)));
}

#[test]
fn the_first_two_days_stay() {
    let mut s = StartOfHeating::default();
    days(&mut s, 10, 20.0);
    assert_eq!(s.sums(false), None);
    // Every day of 18 °C has 16 hours at 1 K. The first hour of the first day still sees 20 °C.
    let mut sums = Vec::new();
    for _ in 0..40 {
        days(&mut s, 1, 18.0);
        sums.push(s.sums(true).unwrap());
    }
    assert_eq!(sums[0], (15.0, 16.0));
    // It grows for 29 days.
    assert_eq!(sums[28], (29.0 * 16.0 - 1.0, 29.0 * 16.0));
    // Then as many hours leave as come, and the first two days are still there.
    assert_eq!(sums[39], sums[28]);
    days(&mut s, 30, 20.0);
    // Decided a month later, only the first two days are cold.
    assert_eq!(s.sums(true), Some((31.0, 29.0 * 16.0)));
    // When the sum stops it is empty, and begins again at the last decision.
    assert_eq!(s.sums(false), None);
    days(&mut s, 1, 18.0);
    assert_eq!(s.sums(true), Some((15.0, 16.0)));
}
