//! The two ways to add up what starts the heating again, `season-running-sums.window-after-a-clock-change`: whole days, or the last 672 hours.

use thbce::{rules::Rules, seasons::*};

/// The heating stops on day 100. Then it is 1 K too cold on that day, 2 K on the next and so on, with people in one hour of each day. Without a change of the clock both ways are the same, and begin on the same day:
/// Eq. 68 (p. 86) asks that the heating could not run on day j - 2, or with the other option on day j - 1. In the Cep it still can on day 100, until midnight.
#[test]
fn both_begin_on_the_same_day() {
    for (calc, option, begins) in [(Calc::ThB, "one-day-after", 100), (Calc::ThC, "one-day-after", 101), (Calc::ThB, "two-days-after", 101), (Calc::ThC, "two-days-after", 102)] {
        let mut r = Rules::default();
        r.set("season-running-sums.start-of-the-restart-sum", option).unwrap();
        let (mut hours, mut days) = (Past::new(), Vec::new());
        let (mut by_hours, mut by_days) = (Sums::default(), Sums::default());
        let mut season = Season::FIRST;
        for j in 1..=140 {
            if j > 1 {
                let yesterday = j - 1;
                let cold = (yesterday - 99).max(0) as f64;
                (0..24).for_each(|h| {
                    hours.occ.push((h == 12) as u8 as f64);
                    hours.cold.push(if h == 12 { cold } else { 0.0 });
                    hours.warm.push(0.0);
                    hours.heat.push(0.0);
                    hours.cool.push(0.0);
                });
                days.insert(0, Day { aut_ch_pro: yesterday < 100, aut_ch_eff: yesterday < 100 || calc == Calc::ThC && yesterday == 100, nb_h_occ: 1.0, dh_ch: cold, ..Day::default() });
                days.truncate(29);
            }
            by_hours = hours.sums(&r, j, 100.0, &days, &season, &by_hours);
            by_days = season_running_sums(&r, j, 100.0, &days, 0.0, &by_days);
            season.aut_ch_pro = j < 100;
            // The days from `begins` to yesterday, 28 at most.
            let first = begins.max(j - 28);
            let want = (first..j).map(|d| (d - 99) as f64).sum::<f64>();
            for s in [&by_hours, &by_days] {
                assert_eq!((s.mg_dh_ch, s.nb_h_occ_somme_ch), (want, (j - first).max(0) as f64), "{calc:?} {option} day {j}");
            }
        }
    }
}
