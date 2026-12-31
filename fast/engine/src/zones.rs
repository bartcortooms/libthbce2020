//! The rooms of all zones of a building in one hour, for the summer comfort (`flat_building_dh.rs`) and the use of energy (`flat_building_cep.rs`):
//! ventilation, the air of each zone, temperatures and needs, in the order of YEAR.md, and that of p. 134 for the hall.

use crate::air::*;
use crate::air_systems::*;
use crate::air_units::{After, Worked};
use crate::calendar::Hour;
use crate::climate::Climate;
use crate::rules::Rules;
use crate::year::*;
use std::ops::Range;

/// What does not change during the year.
pub(crate) struct Ground<'a> {
    pub rules: &'a Rules,
    pub hours: &'a [Hour],
    pub climate: &'a Climate,
    pub rooms: &'a [Rooms<'a>],
    /// The groups of each zone.
    pub ranges: &'a [Range<usize>],
    /// Whether the groups of each zone share their air.
    pub shares_air: &'a [bool],
    /// Of each group: air through windows in an empty and in an occupied hour, m³/h.
    pub aired: &'a [[f64; 2]],
}

/// What one hour leaves for the next, and room to work.
pub(crate) struct Walk<'a> {
    pub systems: Vec<Vec<AirSystem>>,
    pub moved: Vec<Moved>,
    guess: Vec<f64>,
    before: Vec<Before>,
    states: Vec<(&'a AirBalance, f64, f64, f64)>,
    flows: Vec<AirFlows>,
    hall: Vec<f64>,
    after: Vec<After>,
    more: Vec<[f64; 2]>,
}

impl<'a> Walk<'a> {
    pub fn new(x: &Ground<'a>, systems: Vec<Vec<AirSystem>>) -> Self {
        let n = x.rooms.len();
        Walk { systems, moved: vec![Moved::default(); n], guess: vec![FIRST_PRESSURE; n], before: Vec::with_capacity(n), states: Vec::with_capacity(n), flows: Vec::with_capacity(n), hall: Vec::with_capacity(n), after: Vec::new(), more: Vec::new() }
    }

    /// Hour `i`, after `Group::seasons` of all groups and up to their needs. `ran` gets what each system did, counted through the building.
    #[inline(always)]
    pub fn hour<P: Plant>(&mut self, x: &Ground<'a>, i: usize, gs: &mut [Group<'a>], plants: &mut [P], mut ran: impl FnMut(usize, SystemHour)) -> Result<(), String> {
        let (rules, air, hleg_deb) = (x.rules, &x.climate.air[i], x.hours[i].hleg_deb);
        let Walk { systems, moved, guess, before, states, flows, hall, .. } = self;
        let mut place = 0;
        for (z, range) in x.ranges.iter().enumerate() {
            let slot = &x.rooms[range.start].usage.schedule.slots[i];
            before.clear();
            for k in range.clone() {
                gs[k].begin(i);
                let (theta_i, omega) = gs[k].air();
                plants[k].air(i, theta_i, omega, gs[k].may_heat());
                before.push(Before { theta_i, omega, operative: gs[k].operative(), cooling_season: gs[k].cooling_season(), cools: gs[k].may_cool(), restarts: plants[k].starts_again(i, gs[k].may_heat(), gs[k].may_cool()) });
                let through = x.aired[k][(slot.i_vent > 0.0) as usize];
                moved[k] = Moved { q_aeration: if through > 0.0 { aired(through, air) } else { 0.0 }, ..Default::default() };
            }
            // The ventilation of the project. A unit has its heating season if one of its groups has: `season-of-a-network`.
            for s in &mut systems[z] {
                let season = s.groups.iter().any(|g| gs[range.start + g.group].may_heat());
                ran(place, s.hour(rules, air, hleg_deb, slot.i_vent > 0.0, season, before, &mut moved[range.clone()]));
                place += 1;
            }
            states.clear();
            states.extend(range.clone().map(|k| (&x.rooms[k].balance, before[k - range.start].theta_i, before[k - range.start].omega, moved[k].q_souffle + moved[k].q_repris)));
            if x.shares_air[z] {
                zone_air_balance(states, air.t_e, air.we, air.wind, guess[range.start], flows, hall);
                guess[range.start] = flows[0].p_ib;
            } else {
                flows.clear();
                hall.clear();
                for (s, guess) in states.iter().zip(&mut guess[range.clone()]) {
                    let f = s.0.solve(air.t_e, air.we, air.wind, s.1, s.2, s.3, *guess);
                    *guess = f.p_ib;
                    flows.push(f);
                    hall.push(0.0);
                }
            }
            for k in range.clone() {
                if hall[k - range.start] <= NO_FLOW {
                    gs[k].temperatures(i, &mut plants[k], moved[k], flows[k - range.start], None)?;
                }
            }
            if hall.iter().any(|q| *q > NO_FLOW) {
                let mix = imaginary_hall(range.clone().map(|k| (hall[k - range.start], gs[k].asked().now.i_end, before[k - range.start].omega)));
                for k in range.clone() {
                    let q = hall[k - range.start];
                    if q > NO_FLOW {
                        gs[k].temperatures(i, &mut plants[k], moved[k], flows[k - range.start], mix.map(|(theta, omega)| Arrival { q, theta, omega }))?;
                    }
                }
            }
        }
        Ok(())
    }

    /// The system at `place`, counted through the building, and the first group of its zone.
    pub fn system(&self, x: &Ground<'a>, mut place: usize) -> (usize, &AirSystem) {
        for (range, systems) in x.ranges.iter().zip(&self.systems) {
            match systems.get(place) {
                Some(s) => return (range.start, s),
                None => place -= systems.len(),
            }
        }
        unreachable!("the layout knows how many systems there are")
    }

    /// The second calculation of the units with coils, after `hour`. `left`: heat and cold that the generations of a unit did not give in the hour before.
    /// `again`: the moisture of the rooms follows the air of both calculations (Th-C). `worked` gets the unit, counted through the building, and its groups.
    pub fn coils(&mut self, x: &Ground<'a>, i: usize, gs: &mut [Group<'a>], left: impl Fn(usize) -> [bool; 2], again: bool, mut worked: impl FnMut(usize, usize, &[Served], &Worked)) {
        let mut place = 0;
        for (range, systems) in x.ranges.iter().zip(&mut self.systems) {
            for s in systems {
                if s.handler.is_some() {
                    let occupied = x.rooms[range.start].usage.schedule.slots[i].i_vent > 0.0;
                    self.after.clear();
                    let mut aut = [false; 2];
                    for g in &s.groups {
                        let g = &gs[range.start + g.group];
                        let (theta_end, omega) = g.air();
                        let a = g.asked();
                        self.after.push(After { theta_end, theta_i: a.now.i_mean, omega: (omega + g.moisture()) / 2.0, heat: a.need.q_sys_ch, cold: a.need.q_sys_fr });
                        aut = [aut[0] || g.may_heat(), aut[1] || g.may_cool()];
                    }
                    if let Some(w) = s.coils(x.rules, &x.climate.air[i], occupied, aut, left(place), &self.after, &mut self.more) {
                        if again {
                            for (g, more) in s.groups.iter().zip(&self.more) {
                                gs[range.start + g.group].enters_too(*more);
                            }
                        }
                        worked(place, range.start, &s.groups, &w);
                    }
                }
                place += 1;
            }
        }
    }
}
