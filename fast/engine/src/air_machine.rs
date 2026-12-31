//! A machine on outdoor air that warms and cools the air of several groups with an indoor unit in each room: a multi-split, or a system with a variable flow of refrigerant.
//! `flat_building_cep.rs` reads it. Its refrigerant pipes count as a network without water, which loses nothing (Table 99, p. 590). The reading `one-shared-network-or-several` gives all groups one such network.
//! Machines that are equal count as one.
//!
//! One hour: `pipes-between-groups` and `cooling-pipes-between-groups` with air (pp. 588 to 607), `demand-and-temperature-for-cooling` (pp. 664 to 673), `demand-on-a-machine-that-cools`
//! (pp. 673 to 680), `heat-pump-in-an-hour`, `generation-control`, and for a system that heats some rooms while it cools others `heat-moved-between-rooms` (pp. 647 to 652).

use crate::generation::Demand;
use crate::heat_pump::{cool_in_an_hour, in_an_hour, MachineHour};
use crate::plant::PumpUse;
use crate::rules::*;

#[derive(Clone, Debug)]
pub struct AirMachine {
    /// The groups that it heats and cools, counted through the building.
    pub groups: [Vec<usize>; 2],
    /// `id_raccord_reseau`: no group can be shut off alone.
    pub always_connected: bool,
    /// Its indoor units heat and cool independently (type 509).
    pub at_once: bool,
    pub heating: Option<PumpUse>,
    pub cooling: Option<PumpUse>,
}

/// Checks of the year, Wh, first for heat and then for cold.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct AirMachineYear {
    pub asked: [f64; 2],
    pub given: [f64; 2],
    pub hours_missing: [u32; 2],
    /// Hours in which the heat of the cooled rooms was enough for the others.
    pub hours_moved: u32,
}

/// What the groups of a machine ask for in an hour, with the temperature of their air.
#[derive(Clone, Copy, Debug, Default)]
pub struct AirAsked {
    /// Wh, 0 or above.
    pub q: f64,
    area: f64,
    by_area: f64,
    by_demand: f64,
}

impl AirAsked {
    #[inline]
    pub fn add(&mut self, q: f64, theta: f64, area: f64) {
        self.q += q;
        self.area += area;
        self.by_area += area * theta;
        self.by_demand += q * theta;
    }

    /// Components `pipes-between-groups` and `cooling-pipes-between-groups`, Eq. 898 (p. 595), and `temperature-of-a-generation` and `demand-and-temperature-for-cooling`,
    /// Eqs. 996, 997, 1012 and 1013 (pp. 669 and 672). Without demand the floor areas count (Eqs. 990 and 991, p. 666).
    pub fn theta(&self, by_demand: bool) -> f64 {
        if by_demand && self.q > 0.0 {
            self.by_demand / self.q
        } else {
            self.by_area / self.area
        }
    }
}

pub struct RunningAir<'a> {
    rules: &'a Rules,
    pub m: &'a AirMachine,
    pub year: AirMachineYear,
    /// The seasons of the machine for heating and cooling (Eq. 839, p. 554).
    pub season: [bool; 2],
    heat: Demand,
    cold: Demand,
}

/// Component `heat-moved-between-rooms`, Eqs. 978 and 979 (pp. 650 to 652): whether the machine works for the heating, and the heat it then gives.
/// `cold` is its run for cooling and `rest` the power at rest in it. `warm` is the run for heating with all of `asked`, if the heating is called.
pub fn heat_moved(cold: &MachineHour, rest: f64, asked: f64, warm: Option<&MachineHour>) -> (bool, f64) {
    let sets_free = cold.q_fou + 0.6 * (cold.q_cons - rest);
    match warm {
        Some(w) if asked > sets_free || asked == 0.0 && sets_free == 0.0 => (true, w.q_fou),
        Some(_) => (false, asked),
        None => (false, 0.0),
    }
}

impl<'a> RunningAir<'a> {
    pub fn new(rules: &'a Rules, m: &'a AirMachine) -> Self {
        RunningAir { rules, m, year: AirMachineYear::default(), season: [true, false], heat: Demand::default(), cold: Demand::default() }
    }

    /// Wh of electricity for heating and for cooling.
    pub fn hour(&mut self, heat: &AirAsked, cold: &AirAsked, theta_e: f64) -> Result<[f64; 2], String> {
        let rules = self.rules;
        let [warms, cools] = self.season;
        let all_cold = cold.q + self.cold.rest();
        let rest = if !warms && rules.waiting_demand == WaitingDemand::Dropped { 0.0 } else { self.heat.rest() };
        let all_heat = heat.q + rest;
        let mut used = [0.0; 2];

        // The cooling comes first. On a day with both seasons an hour without demand is one of the heating.
        let mut c = MachineHour::default();
        let mut called = false;
        if let Some(p) = &self.m.cooling {
            called = cools && (all_cold > 0.0 || !(warms && self.m.heating.is_some()));
            if called {
                let theta = cold.theta(rules.air_networks_that_cool == ColdAirNetworks::OneEach);
                c = cool_in_an_hour(rules, &p.part, &p.limits, p.table.full_load(theta_e, theta), theta_e, theta, all_cold, true, 1.0)?;
                used[1] = c.q_cons;
            }
        }
        let mut given = 0.0;
        if let Some(p) = self.m.heating.as_ref().filter(|_| warms) {
            let theta = heat.theta(rules.air_networks_that_heat == WarmAirNetworks::OneEach);
            let run = |asked: f64| in_an_hour(rules, &p.part, &p.limits, p.table.full_load(theta_e, theta), theta_e, theta, asked, true, 1.0);
            if self.m.at_once {
                let w = run(all_heat)?;
                let at_rest = if called { self.m.cooling.as_ref().map_or(0.0, |p| p.part.w_aux) } else { 0.0 };
                let for_heating;
                (for_heating, given) = heat_moved(&c, at_rest, all_heat, Some(&w));
                if for_heating {
                    used = [w.q_cons, 0.0];
                } else {
                    self.year.hours_moved += (all_heat > 0.0) as u32;
                }
            } else if !(called && all_cold > 0.0) {
                let w = run(all_heat)?;
                (used[0], given) = (w.q_cons, w.q_fou);
            } else if c.q_fou == 0.0 && rules.reversible_rest == ReversibleRest::ByHeat {
                // Asked for cold that it cannot give, it only rests, and that counts as heating.
                used = [p.part.w_aux, 0.0];
            }
        }
        self.heat.set(all_heat, given);
        self.cold.set(all_cold, c.q_fou);
        let y = &mut self.year;
        for (k, (asked, given, left)) in [(heat.q, given, warms && self.heat.rest() > 0.0), (cold.q, c.q_fou, cools && self.cold.rest() > 0.0)].into_iter().enumerate() {
            y.asked[k] += asked;
            y.given[k] += given;
            y.hours_missing[k] += left as u32;
        }
        Ok(used)
    }
}
