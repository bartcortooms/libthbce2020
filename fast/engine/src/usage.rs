//! What the use of a zone decides (Table 4, p. 57): its timetables and setpoints, the people and what they do with shutters and
//! windows, appliances and lamps. The groups of a zone share it. Everything else about a group is in `year::Rooms`.

use crate::lighting::lamps;
use crate::rules::Rules;
use crate::schedule::{Schedule, Slot, Timetables};

#[derive(Clone, Copy, Debug)]
pub struct Use<'a> {
    /// Component `zone-schedules`, pp. 57 to 63: when people are there, setpoints, and when lighting is allowed.
    pub schedule: &'a Schedule,
    pub theta_iifr_plus: f64,
    /// Component `occupants-and-internal-gains`, pp. 58 to 61: heat of a person in W and moisture in kg/h, and those of appliances per m².
    pub q_occ: f64,
    pub w_occ: f64,
    pub q_proc: f64,
    pub w_proc: f64,
    /// Figure 34 (p. 195): share of the windows whose shutters, and panes, people move themselves, and the part of it that overrules a control.
    pub p_occ: f64,
    pub p_derog: f64,
}

impl<'a> Use<'a> {
    /// Use 1: houses.
    pub fn house(t: &Timetables, schedule: &'a Schedule) -> Use<'a> {
        Use { schedule, theta_iifr_plus: t.theta_iifr[0], q_occ: t.q_max_occ, w_occ: t.w_max_occ, q_proc: t.q_max_proc, w_proc: t.w_max_proc, p_occ: 0.5, p_derog: 0.25 }
    }

    /// Heat of people and appliances in an hour that goes to the air, W, and as much is radiant. `people` are adult equivalents in the group, `area` its floor.
    #[inline(always)]
    pub fn heat(&self, slot: &Slot, people: f64, area: f64) -> f64 {
        0.5 * (people * slot.people) * self.q_occ + 0.5 * area * self.q_proc * slot.appliances
    }

    /// The moisture they make, kg/h.
    #[inline(always)]
    pub fn moisture(&self, slot: &Slot, people: f64, area: f64) -> f64 {
        people * slot.people * self.w_occ + area * self.w_proc * slot.moisture
    }

    /// Power of the lamps in W, by the mean daylight in lx.
    #[inline(always)]
    pub fn lamps(&self, rules: &Rules, slot: &Slot, light: f64, area: f64) -> f64 {
        if slot.i_ecl { lamps(rules, light, area) } else { 0.0 }
    }
}
