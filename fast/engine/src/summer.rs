//! Component `summer-comfort-limit` (pp. 1401 to 1403): from which temperature a summer hour is too warm.

use crate::calendar::Hour;
use crate::rules::*;

#[derive(Clone, Copy, Debug)]
pub struct Limits {
    pub theta_iifr_plus: f64,
    /// Higher limit through ceiling fans, K.
    pub correction: f64,
    /// Homes, and health establishments with beds: at night the limit does not adapt (p. 1401). `usage::of_homes`.
    pub home: bool,
}

impl Limits {
    /// The corrected limit theta_op_conf_ch_corr, and dtheta_conf_adapt for the windows.
    #[inline]
    pub fn hour(&self, rules: &Rules, h: &Hour, theta_rm: f64, adaptive: bool) -> (f64, f64) {
        let plus = self.theta_iifr_plus;
        let c1 = plus.max(0.33 * theta_rm + 18.8 + 2.0);
        let day_limit = match rules.summer_minimum {
            SummerMinimum::PlusTwo => c1.min(plus + 2.0),
            SummerMinimum::NoMaximum => c1,
            SummerMinimum::AlwaysPlusTwo => plus + 2.0,
        };
        let hour = if rules.summer_day == SummerDay::Start { h.hleg_deb } else { h.hleg };
        let day = hour > 6 && hour <= 22 || !self.home;
        let limit = if rules.summer_limit == SummerLimit::Sheet45 { c1 } else if day { day_limit } else { plus };
        (limit + self.correction, if adaptive || rules.summer_outside == SummerOutside::AsCalculated { (limit - plus).max(0.0) } else { 0.0 })
    }
}
