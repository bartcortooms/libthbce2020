//! Component `long-heat-storage` (pp. 313 to 318): the masses that are slower than a day. Th-D only.

use crate::rules::*;

#[derive(Clone, Debug)]
pub struct Storage {
    h_seq: f64,
    h_ann: f64,
    rate_ms: f64,
    rate_ma: f64,
    ms: f64,
    ma: f64,
    /// The mass temperatures of the last 337 hours in a ring, with their sums over 24 and 336 hours.
    ring: Vec<f64>,
    at: usize,
    sum_24: f64,
    sum_336: f64,
    /// Rule SLOW_STORAGE_STANDS_STILL: how many temperatures came in, the sum of those of hours 15 to 336, and what it gains
    /// when these places fill up with the temperature of hour 336.
    count: usize,
    kept: f64,
    gain: f64,
    last_place: f64,
}

/// Classes of Table 54 (p. 313): capacity of the two-week mass per m², `None` for an unknown class.
pub fn two_week_capacity(rules: &Rules, class: &str, daily: f64) -> Option<f64> {
    Some(match class {
        "default" | "very-light" => daily,
        "light" => if rules.slow_light == SlowLight::ThBat { 260.0 } else { 250.0 },
        "medium" => 500.0,
        "heavy" => 850.0,
        _ => return None,
    })
}

impl Storage {
    /// Areas and capacities per m² of floor: of the day, of two weeks, of the year.
    pub fn new(rules: &Rules, a_gr: f64, a_mq: f64, c_mq: f64, a_ms: f64, c_ms: f64, a_ma: f64, c_ma: f64) -> Result<Storage, String> {
        if c_ms < c_mq || c_ma < c_ms {
            return Err("inertia: a slower mass may not hold less heat than a faster one (p. 314)".into());
        }
        let r = |a: f64| 1.0 / (9.1 * a * a_gr);
        let link = |a: f64| {
            let d = r(a) - r(a_mq);
            if rules.slow_area == SlowArea::OwnArea {
                1.0 / r(a)
            } else if d > 0.0 {
                1.0 / d
            } else {
                0.0
            }
        };
        let (k1, k2) = if rules.slow_step == SlowStep::OncePerPeriod { (24.0, 24.0 * 14.0) } else { (1.0, 1.0) };
        Ok(Storage {
            h_seq: link(a_ms),
            h_ann: link(a_ma),
            rate_ms: (c_ms - c_mq) * a_gr / (3.6 * k1),
            rate_ma: (c_ma - c_ms) * a_gr / (3.6 * k2),
            ms: 18.0,
            ma: 18.0,
            ring: vec![0.0; 337],
            at: 0,
            sum_24: 0.0,
            sum_336: 0.0,
            count: 0,
            kept: 0.0,
            gain: 0.0,
            last_place: 0.0,
        })
    }

    /// From conductances in W/K and what the slow masses hold beyond the faster ones, J/K.
    pub fn of(h_seq: f64, h_ann: f64, more_seq: f64, more_ann: f64) -> Storage {
        Storage { h_seq, h_ann, rate_ms: more_seq / 3600.0, rate_ma: more_ann / 3600.0, ms: 18.0, ma: 18.0, ring: vec![0.0; 337], at: 0, sum_24: 0.0, sum_336: 0.0, count: 0, kept: 0.0, gain: 0.0, last_place: 0.0 }
    }

    /// Sets the state, with the past of the daily mass, the most recent hour first.
    pub fn set(&mut self, ms: f64, ma: f64, past: &[f64]) {
        (self.ms, self.ma) = (ms, ma);
        for t in past.iter().rev() {
            self.push(*t);
        }
    }
    pub fn masses(&self) -> (f64, f64) {
        (self.ms, self.ma)
    }

    /// phi_mq_seq + phi_mq_ann of hour `h` (from 1), W.
    #[inline]
    pub fn hour(&mut self, rules: &Rules, h: usize) -> f64 {
        // The printed sums run from h-1-24 and h-1-336: one hour more than the divisor.
        let n = self.ring.len();
        let (one, all) = if rules.slow_means == SlowMeans::AsPrinted { (self.ring[(self.at + n - 25) % n], self.ring[self.at]) } else { (0.0, 0.0) };
        let day = if h <= 24 { 18.0 } else { (self.sum_24 + one) / 24.0 };
        let weeks = if h <= 336 {
            19.0
        } else if rules.slow_storage == SlowStorage::Published {
            (self.sum_336 + all) / 336.0
        } else if h <= 350 {
            (self.sum_336 + self.gain) / 336.0
        } else {
            // A new temperature goes to place 14.
            (self.kept + self.gain + (1..=14).map(|k| self.ring[(self.at + n - k) % n]).sum::<f64>()) / 336.0
        };
        let (drive_s, drive_a) = if rules.slow_drive == SlowDrive::Figure { (weeks, day) } else { (day, weeks) };
        let step = |t: &mut f64, link: f64, rate: f64, drive: f64| {
            if link == 0.0 {
                return 0.0;
            }
            let end = ((rate - 0.5 * link) * *t + link * drive) / (rate + 0.5 * link);
            let mean = 0.5 * (end + *t);
            *t = end;
            link * (mean - drive)
        };
        step(&mut self.ms, self.h_seq, self.rate_ms, drive_s) + step(&mut self.ma, self.h_ann, self.rate_ma, drive_a)
    }

    /// Takes the mass temperature at the end of an hour.
    pub fn push(&mut self, mq: f64) {
        let n = self.ring.len();
        // The first one is the temperature before hour 1.
        if (15..=336).contains(&self.count) {
            self.kept += mq;
        }
        if self.count == 336 {
            self.last_place = mq;
        }
        // Places 15 to 336 lose the temperature of 322 hours ago and repeat the last one, until all have that of hour 336.
        if (337..=657).contains(&self.count) {
            self.gain += self.last_place - self.ring[(self.at + n - 322) % n];
        }
        self.count += 1;
        self.sum_24 += mq - self.ring[(self.at + n - 24) % n];
        self.sum_336 += mq - self.ring[(self.at + 1) % n];
        self.ring[self.at] = mq;
        self.at = (self.at + 1) % n;
        if self.at == 0 {
            // Afresh, so that rounding does not add up over the year.
            self.sum_336 = self.ring[1..].iter().sum();
            self.sum_24 = self.ring[n - 24..].iter().sum();
        }
    }
}
