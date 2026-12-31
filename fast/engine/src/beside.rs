//! More equipment in a group of `flat_building_dh.rs` and `flat_building_cep.rs`, beside its first: other kinds of water heater, and heaters for a part of its rooms.
//!
//! Each kind is a set of emitters with a generation of its own (Eq. 2497, p. 1389, and the reading own-generation of `generation-control`): what one cannot give no other one does, and the group gets the heat that all of them lose.
//! - Hot water: `hot-water-needs` and `hot-water-pipes-of-a-group` give each kind the litres and the pipes of its own part of the floor. All its equal tanks together serve that part: each gets `1 / n` of it
//!   (`tank-draw`, Eq. 1952, p. 1159), and `n` times its electricity and losses count (`tank-totals`, Eqs. 1960 and 1961, p. 1163). So n is the number of tanks, and not that of the homes: 7 tanks can serve 8 homes.
//! - Heating: each kind gets its share of the need, `Rat_eff_ch`, with what is lost behind its emitter (`equivalent-emitter-of-a-group`, Eqs. 796 to 798, pp. 520 to 522, and Eq. 810, p. 524).
//!
//! # The list of numbers
//!
//! May be left out: the list of equipment beside that of the groups. Each has:
//! 1. The number of its group, counted from 0 through the whole building. A group can have several.
//! 2. The part of the heat for the rooms that it is asked for: `Rat_eff_ch / (1 - P_per)` of its emitter, 0 if it only makes hot water. The heat asked for each W to the rooms, the last number of the emitter of the group, is the sum over all its emitters:
//!    what the parts here leave of it is for the first equipment of the group, or for the generation, the pipes or the machine for air that heats the group.
//! 3. The number n of equal ones, a whole number from 1 on. It is that of this kind alone, and may differ from the number of homes of the group and of the other kinds.
//! 4. The equipment of one of them, as `flat_plant::heaters` reads it, from the flag of the ground heat exchanger to the heaters. Everything is of one: litres a week, what the hot water pipes lose (W/K), the tank, powers, pipes and flows.
//!    With 0 in 2 give the heaters 0. If it makes no hot water give 0 litres and the heater 4, an electric one without a tank, as in item 4 of a group in `flat_building_cep.rs`.
//!
//! The first equipment of the group follows the same rules: without hot water of its own it has 0 litres and the heater 4, and its own number n. Of two kinds of tank one stands in the group and the other here, or both here.
//!
//! A machine on the stale air of the ventilation takes the flow, the ducts and the fan of one machine: those of its ventilation system, divided by the number of equal machines on it (`R_dim`, Eq. 1453, p. 929). Another kind of machine
//! on the same system does not count in that number: the reading air-for-several-uses of `heat-pump-extract-air-limit` gives each kind all the air. The air has the temperature of the rooms of this group.
//!
//! Nothing here cools the rooms: that stays with the first equipment.

use crate::flat::{Reader, R};
use crate::flat_building_dh::times;
use crate::flat_plant::heaters;
use crate::plant::{Equipment, HeatSource, HousePlant, WaterSource};
use crate::room::Emitter;
use crate::rules::Rules;
use crate::seasons::Calc;
use crate::usage::plugs;
use crate::year::{Asked, Given, Group, Plant};
use crate::zones::Ground;

/// Equipment that stands beside the first of a group.
#[derive(Clone, Debug)]
pub struct Beside {
    pub group: usize,
    /// So many equal ones, and the equipment of one.
    pub count: f64,
    pub equipment: Equipment,
}

/// What the reader must know of a group.
pub(crate) struct Host<'a> {
    pub usage: u8,
    pub heat: &'a Emitter,
    /// The heat asked of the first equipment for each W to the rooms. The reader takes the parts of the others off.
    pub asked: &'a mut f64,
    /// Its first equipment.
    pub own: Option<&'a mut Equipment>,
    /// The coil of a ventilation unit heats the rooms.
    pub by_unit: bool,
}

/// Heaters without an end: those that the numbers of `flat_plant::heaters` have for no heating.
pub(crate) fn heats_nothing(e: &Equipment) -> bool {
    matches!(e.systems[..], [ref s] if matches!(s.source, HeatSource::Joule(p) if p.is_infinite()))
}
pub(crate) fn warms_no_water(e: &Equipment) -> bool {
    e.litres == 0.0 && matches!(e.water, WaterSource::Instant(_))
}

pub(crate) fn read(rules: &Rules, r: &mut Reader, mut groups: Vec<Host>) -> R<Vec<Beside>> {
    if r.at == r.v.len() {
        return Ok(Vec::new());
    }
    let last = groups.len() - 1;
    let all = r.many(1000, |r| {
        let group = r.index(last)?;
        let part = r.num()?;
        let count = r.index(100_000)? as f64;
        let host = &mut groups[group];
        let mut equipment = heaters(rules, r, &Emitter { asked: part, ..*host.heat })?;
        equipment.taps = equipment.taps.plugs(plugs(host.usage));
        if count < 1.0 || !(part >= 0.0) {
            return Err("BESIDE: equipment beside that of a group needs a number of 1 or more, and a part of the heating that is not below 0".into());
        }
        if (part == 0.0) != heats_nothing(&equipment) {
            return Err("BESIDE: equipment has a part of the heating and heaters, or neither, with the heaters 0".into());
        }
        if part == 0.0 && matches!(equipment.water, WaterSource::HeatingPump { .. }) {
            return Err("BESIDE: hot water of the heat pump of the rooms, in equipment that does not heat them".into());
        }
        if part == 0.0 && warms_no_water(&equipment) {
            return Err("BESIDE: equipment that neither heats nor makes hot water".into());
        }
        if equipment.ground.as_ref().is_some_and(|g| g.floor.is_some()) {
            return Err("BESIDE: a floor that the ground cools stands in the first equipment of a group".into());
        }
        if part > 0.0 {
            if host.by_unit {
                return Err("BESIDE: heaters beside the warm coil of a ventilation unit, whose part of the heating is not known".into());
            }
            let left = *host.asked - part;
            if !(left > 1e-9) {
                return Err("BESIDE: the parts of the heating leave nothing for the first equipment of the group".into());
            }
            *host.asked = left;
        }
        Ok(Beside { group, count, equipment })
    })?;
    // The heaters of the first equipment keep their shares of what is left.
    for h in groups {
        if let Some(e) = h.own.filter(|_| *h.asked != h.heat.asked) {
            e.asked = e.shares.iter().map(|share| share * *h.asked).collect();
        }
    }
    Ok(all)
}

/// One kind during the year.
pub(crate) struct Running<'a> {
    pub group: usize,
    pub plant: HousePlant<'a>,
    count: f64,
    /// It burns wood, and not gas, for the rooms and for the hot water.
    pub wood: [bool; 2],
    /// Hours in a row in which the top of its tank is below 55 °C, and whether they were ever more than a week.
    cold: u32,
    pub cold_tank: bool,
}

impl<'a> Running<'a> {
    pub fn new(x: &Ground<'a>, calc: Calc, b: &'a mut Beside) -> Self {
        let wood = b.equipment.burns_wood();
        Running { group: b.group, plant: HousePlant::new(x.rules, calc, x.hours, x.rooms[b.group].usage.schedule, x.climate, &mut b.equipment), count: b.count, wood, cold: 0, cold_tank: false }
    }
    pub fn before(&mut self) -> Given {
        times(self.plant.before(), self.count)
    }
    /// The air of the rooms at the end of the hour before, for a machine on their stale air.
    pub fn air(&mut self, i: usize, g: &Group) {
        let (theta_i, omega) = g.air();
        self.plant.air(i, theta_i, omega, g.may_heat());
    }
    /// `again`: the setpoint of a restart of the group, 0 without.
    pub fn hour(&mut self, a: &Asked, again: f64) -> R<Given> {
        let mut one = *a;
        let n = &mut one.need;
        for x in [&mut n.conv, &mut n.rad, &mut n.q_sys_ch] {
            *x /= self.count;
        }
        // The first equipment of the group cools.
        (n.q_sys_fr, one.latent) = (0.0, 0.0);
        self.plant.restarts_with(again);
        let given = self.plant.hour(&one)?;
        self.cold = if self.plant.tank()[3] < 55.0 { self.cold + 1 } else { 0 };
        self.cold_tank |= self.cold > 168;
        Ok(times(given, self.count))
    }
}
