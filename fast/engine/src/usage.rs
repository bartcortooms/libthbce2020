//! What the use of a zone decides (Table 4, p. 57): its timetables and setpoints, the people and what they do with shutters and
//! windows, appliances and lamps. The groups of a zone share it. Everything else about a group is in `year::Rooms`.

use crate::lighting::lamps;
use crate::rules::Rules;
use crate::schedule::{Schedule, Slot, Timetables};
use crate::shutter_tables::{FAMILY, PDEROG, POCC};

/// The uses that this program calculates, by their number in Table 4 (p. 57).
pub const KNOWN: &[(u8, &str)] = &[(1, "houses"), (2, "collective housing"), (3, "offices"), (4, "primary schools"), (5, "secondary schools"), (6, "libraries"), (7, "universities"),
    (8, "hotels with one or two stars, by night"), (9, "hotels with three to five stars, by night"), (10, "hotels with one or two stars, by day"), (11, "hotels with three to five stars, by day"), (12, "nurseries"), (13, "restaurants open all day"), (14, "restaurants with one meal on five days"),
    (15, "restaurants with two meals on seven days"), (16, "restaurants with two meals on six days"), (17, "shops"), (18, "changing rooms alone"), (19, "health establishments with beds"), (20, "health establishments by night"), (21, "health establishments by day"), (22, "airport terminals"), (23, "industry and crafts day and night"), (24, "industry and crafts from 8 to 18 o'clock"),
    (25, "municipal and school sports halls"), (26, "school canteens with one meal a day"), (27, "school canteens with three meals a day"), (28, "private sports halls")];

/// Table 4: people live or stay the night there (`i_hebergement`).
pub fn sleeps(usage: u8) -> bool {
    matches!(usage, 1 | 2 | 8 | 9 | 19 | 20)
}

/// The uses that p. 1401 names as homes for the summer comfort limit: houses, flats and health establishments with beds.
pub fn of_homes(usage: u8) -> bool {
    matches!(usage, 1 | 2 | 19)
}

/// Table 4: teaching (`i_enseignement`), whose hot water circuit stops in the holidays (Eq. 47, p. 62).
pub fn teaches(usage: u8) -> bool {
    matches!(usage, 4 | 5 | 7 | 26 | 27)
}

/// Table 279 (pp. 1072 and 1073): how often an hour with draws fills cold hot water pipes again.
pub fn plugs(usage: u8) -> f64 {
    match usage {
        1 | 2 | 5 | 6 | 7 | 16 => 3.0,
        8 | 9 => 4.0,
        _ => 2.0,
    }
}

/// Table 257 (pp. 995 and 996): share of the floor that is occupied by night and by day, for the ceiling fans in uses 1 to 28.
const FAN_SHARES: [[f64; 2]; 28] = [
    [0.4, 0.6], [0.36, 0.54], [0.0, 0.7], [0.0, 0.85], [0.0, 0.75], [0.0, 0.75], [0.0, 0.75], [0.728, 0.728], [0.728, 0.728], [0.0, 0.5179],
    [0.0, 0.79], [0.0, 0.728], [0.7, 0.7], [0.0, 0.7], [0.0, 0.7], [0.0, 0.7], [0.0, 0.93], [0.0, 0.75], [0.5, 0.6], [0.45, 0.75],
    [0.0, 0.65], [0.0, 1.0], [0.6, 0.7], [0.0, 0.7], [0.0, 0.75], [0.0, 0.7], [0.0, 0.7], [0.0, 0.75],
];

/// The same with 1 for fans in rooms where day and night are not told apart.
pub fn fan_shares(usage: u8) -> [f64; 3] {
    let [night, day] = FAN_SHARES[usage as usize - 1];
    [night, day, 1.0]
}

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
    /// Figure 34 (p. 195): the family of uses, from 0 (`shutter_tables`), share of the windows whose shutters, and panes, people move themselves, and the part of it that overrules a control.
    pub family: usize,
    pub p_occ: f64,
    pub p_derog: f64,
    /// Share of the floor of each group that `q_proc` and `w_proc` are for. The other kinds of rooms are in `schedule.other_rooms`.
    pub share: f64,
    /// What ceiling fans need to know: `fan_shares` and `sleeps`.
    pub fan_shares: [f64; 3],
    pub sleeps: bool,
    /// The uses 1 and 2.
    pub homes: bool,
    /// Offices and universities, the uses 3 and 7: the rule `COOLING_START_THRESHOLD_IN_OFFICES_AND_UNIVERSITIES` is for them.
    pub cools_by_week: bool,
}

impl<'a> Use<'a> {
    /// Use 1: houses.
    pub fn house(t: &Timetables, schedule: &'a Schedule) -> Use<'a> {
        Use { schedule, theta_iifr_plus: t.theta_iifr[0], q_occ: t.q_max_occ, w_occ: t.w_max_occ, q_proc: t.q_max_proc, w_proc: t.w_max_proc, family: 0, p_occ: 0.5, p_derog: 0.25, share: t.share, fan_shares: fan_shares(1), sleeps: true, homes: true, cools_by_week: false }
    }

    /// Use 2: collective housing. What people do with shutters and windows differs from a house only in how many of them they reach, and their ceiling fans in how much of the floor is occupied.
    pub fn flats(t: &Timetables, schedule: &'a Schedule) -> Use<'a> {
        Use { p_occ: 0.7, fan_shares: fan_shares(2), ..Use::house(t, schedule) }
    }

    /// Uses 3 to 28: also those where people sleep. What the rooms give off is in `schedule.other_rooms`, people too. The lamps are in `year::Rooms`.
    pub fn other(usage: u8, t: &Timetables, schedule: &'a Schedule) -> Use<'a> {
        let u = usage as usize - 1;
        Use { schedule, theta_iifr_plus: t.theta_iifr[0], q_occ: 0.0, w_occ: 0.0, q_proc: 0.0, w_proc: 0.0, family: FAMILY[u], p_occ: POCC[u], p_derog: PDEROG[u], share: 0.0, fan_shares: fan_shares(usage), sleeps: sleeps(usage), homes: false, cools_by_week: matches!(usage, 3 | 7) }
    }

    /// Heat of people and appliances in hour `i` that goes to the air, W, and as much is radiant. `people` are the adult equivalents in the group, its
    /// part by area of those in the zone, and `area` is its floor.
    #[inline(always)]
    pub fn heat(&self, i: usize, people: f64, area: f64) -> f64 {
        let slot = &self.schedule.slots[i];
        let heat = 0.5 * (people * slot.people) * self.q_occ + 0.5 * (area * self.share) * self.q_proc * slot.appliances;
        match self.schedule.other_rooms.get(i) {
            Some(o) => heat + 0.5 * area * o[0],
            None => heat,
        }
    }

    /// The moisture they make, kg/h.
    #[inline(always)]
    pub fn moisture(&self, i: usize, people: f64, area: f64) -> f64 {
        let slot = &self.schedule.slots[i];
        let made = people * slot.people * self.w_occ + area * self.share * self.w_proc * slot.moisture;
        match self.schedule.other_rooms.get(i) {
            Some(o) => made + area * o[1],
            None => made,
        }
    }

    /// Power of the lamps of a home in W, by the mean daylight in lx.
    #[inline(always)]
    pub fn lamps(&self, rules: &Rules, slot: &Slot, light: f64, area: f64) -> f64 {
        if slot.i_ecl != 0.0 { lamps(rules, light, area) } else { 0.0 }
    }
}
