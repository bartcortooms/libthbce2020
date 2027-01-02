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
//!    what the parts here leave of it is for the first equipment of the group, or for the generation, the pipes, the machine for air or the warm coil of a ventilation unit that heats the group. Of such a coil it is
//!    `Qsys_ch` of Table 61 (p. 344), what the emitter on the unit asks for: the same part of the need in every hour (Eq. 810, p. 524), also in an hour in which the unit cannot give it. The heat that is then missing waits for the generation of the coil.
//! 3. The number n of equal ones, a whole number from 1 on. It is that of this kind alone, and may differ from the number of homes of the group and of the other kinds.
//! 4. The equipment of one of them, as `flat_plant::heaters` reads it, from the flag of the ground heat exchanger to the heaters. Everything is of one: litres a week, what the hot water pipes lose (W/K), the tank, powers, pipes and flows.
//!    With 0 in 2 give the heaters 0. If it makes no hot water give 0 litres and the heater 4, an electric one without a tank, as in item 4 of a group in `flat_building_cep.rs`.
//!
//! The first equipment of the group follows the same rules: without hot water of its own it has 0 litres and the heater 4, and its own number n. Of two kinds of tank one stands in the group and the other here, or both here.
//!
//! A generation that heats several groups may be the first heater of a group here, also where the equipment here cools it. Such a group has 0 as what heats it (item 3 in `flat_building_cep.rs`) with its pipes, of no length for electric heaters,
//! and 4 in its item 9 if only the equipment here cools it. The generation gets what the parts here leave of the heat, adds up its groups, and its power is the limit for that sum (`generation-control`, pp. 653 to 681).
//!
//! A machine on the stale air of the ventilation takes the flow, the ducts and the fan of one machine: those of its ventilation system, divided by the number of equal machines on it (`R_dim`, Eq. 1453, p. 929). Another kind of machine
//! on the same system does not count in that number: the reading air-for-several-uses of `heat-pump-extract-air-limit` gives each kind all the air. The air has the temperature of the rooms of this group.
//!
//! Nothing here cools the rooms, unless `cooling` below says so: item 16 of `flat_building_cep.rs`.

use crate::flat::{Reader, R};
use crate::flat_building_dh::times;
use crate::emitters::CoolingClock;
use crate::flat_plant::{heaters, network, pump_use};
use crate::generation::Generation;
use crate::heat_pump::Machine;
use crate::pipes::{CoolingPipes, HeatingPipes, TapLosses};
use crate::plant::{Cooling, Equipment, HeatSource, HousePlant, WaterSource};
use crate::room::{Coil, Emitter};
use crate::rules::Rules;
use crate::seasons::Calc;
use crate::usage::plugs;
use crate::year::{Asked, ColdPart, Given, Group, Plant};
use crate::zones::Ground;

/// Equipment that stands beside the first of a group.
#[derive(Clone, Debug)]
pub struct Beside {
    pub group: usize,
    /// So many equal ones, and the equipment of one.
    pub count: f64,
    pub equipment: Equipment,
    /// What its losses in the heated volume count for in this group, 1 as a rule: `shares_of_losses`.
    pub warms: f64,
    /// If it also cools: its number among the coolers of the group (`year::ColdPart`), and its part of the cold.
    pub cold: Option<(usize, f64)>,
}

impl Beside {
    /// It neither heats nor makes hot water, so that it must cool.
    fn only_cools(&self) -> bool {
        heats_nothing(&self.equipment) && warms_no_water(&self.equipment)
    }
}

/// A part of a group on another generation of the building than the rest: some of its homes have another kind of heat pump, or only their hot water comes from elsewhere. It has pipes of its own in the group.
#[derive(Clone, Debug)]
pub struct Link {
    /// Heat asked of it for each W to the rooms, 0 for hot water alone.
    pub asked: f64,
    /// Heating pipes with the outdoor temperature of the coldest day, and litres at 40 °C a week with what the pipes of the hot water lose.
    pub net: Option<(HeatingPipes, f64)>,
    pub taps: Option<(f64, TapLosses)>,
}

/// The parts of a group on other generations, behind the 4 as its kind of heaters, and the heat asked for each W to the rooms that they leave for the rest.
///
/// Each kind is a set of emitters with its own share `Rat_eff_ch` and its own network (Eqs. 796 to 810, pp. 520 to 524, and p. 656), as for the equipment of this file.
/// The list, each with: the part of the heat for the rooms that it is asked for, as 2 above, or 0; if it is not 0 the pipes in its part of the group, the numbers of `flat_plant::network`; flag: it gives hot water, and with 1 the litres a week of its part,
/// `theta_2nd_e`, what the pipes lose inside and outside, W/K, and `b_therm`, as for a group whose hot water comes from a generation. Flows, lengths and powers are those of its part.
///
/// In the lists of groups of the generations such a part has a number of its own, behind those of all groups: with 6 groups (0 to 5) the first part in the building is 6, the next one 7, in the order in which they are read.
/// What the group does not get from these parts it gets from what follows the list: its kind and its numbers as without the 4. The whole floor of the group counts where a generation shares its own losses by floor (Eq. 988, p. 666, reading which-floor-area).
/// Common heating pipes share by the floor that they serve, the part of this list times that floor (`shares_of_pipes`), and the loops of the hot water by the whole floor, once for each loop.
///
/// Several parts of one group, and the rest of it, may stand on the same generation, in one of its networks or in different ones. Each keeps its own circuit: the returns mix in the common pipes, and the warmest decides about the water.
/// Equipment of 14 of the building, such as an electric heater, takes its part of the heat from the rest too. Example, one group (0) with four sets of fan coils and a floor: kind 4 with a list of four parts, for the fan coils 2 to 4 and the floor, and then 0 with the pipes
/// of the fan coils 1. The generation has the networks [0, 1, 2, 3] and [4].
pub(crate) fn links(r: &mut Reader, usage: u8, heat: &Emitter) -> R<(Vec<Link>, f64)> {
    let all = r.many(1000, |r| {
        let part = r.num()?;
        let net = if part > 0.0 { Some(network(r)?) } else { None };
        let taps = if r.flag()? {
            let [litres, theta, inside, outside, b] = r.list()?;
            if litres < 0.0 || inside < 0.0 || outside < 0.0 {
                return Err("building: hot water below 0".into());
            }
            Some((litres, TapLosses::of(theta, inside, outside, b).plugs(plugs(usage))))
        } else {
            None
        };
        if !(part >= 0.0) || net.is_none() && taps.is_none() {
            return Err("BESIDE: a part of a group on another generation gets heat for its rooms, hot water or both".into());
        }
        Ok(Link { asked: part, net, taps })
    })?;
    let left = heat.asked - all.iter().map(|l| l.asked).sum::<f64>();
    if !(left > 1e-9) {
        return Err("BESIDE: the parts of the heating leave nothing for what heats the rest of the group".into());
    }
    Ok((all, left))
}

/// A part of the cooling of a group on a generation of the building, with pipes of its own in the group and its own emitters.
#[derive(Clone, Copy, Debug)]
pub struct ColdLink {
    /// Its parts of the cooling and of the cold that is asked for, and the coil in the air of its rooms.
    pub part: ColdPart,
    pub pipes: CoolingPipes,
}

/// The parts of a network in what it shares by floor area (Eqs. 988 and 989, p. 666). A group with several parts in the network counts once, and its parts divide that. `host`: the group of each part, a group its own.
pub(crate) fn shares_of_floor(l: &[usize], host: &[usize], area: impl Fn(usize) -> f64) -> Vec<(usize, f64)> {
    let of = |k: usize| area(k) / l.iter().filter(|x| host[**x] == host[k]).count() as f64;
    let all: f64 = l.iter().map(|k| of(*k)).sum();
    l.iter().map(|k| (*k, of(*k) / all)).collect()
}

/// The parts of heating or cooling pipes that several groups share, by the floor that they serve in each: `Rat_surf_dess` of Eqs. 890 to 892 (p. 593), which those equations also give to `Rat_surf`, by which Eq. 2360 (p. 1338) shares
/// what the pipes and their pump give to the rooms. The words on p. 1338 name the whole floor of the groups. `served`: the floor of the group times `Rat_eff` of the emitters on these pipes (Eq. 797, p. 520).
/// Without any, by the floor.
pub(crate) fn shares_of_pipes(l: &[usize], host: &[usize], area: impl Fn(usize) -> f64, served: impl Fn(usize) -> f64) -> Vec<(usize, f64)> {
    let all: f64 = l.iter().map(|k| served(*k)).sum();
    if all > 0.0 { l.iter().map(|k| (*k, served(*k) / all)).collect() } else { shares_of_floor(l, host, area) }
}

/// The parts `Rat_eff_ch` of the heating that the pipes to a group, or to a part of one, give it (Eq. 797, p. 520). Eq. 890 (p. 593) counts the floor of the group by them, for the losses of common pipes, and for what a generation uses while nobody asks for heat (Eqs. 990 to 1001, pp. 666 to 669).
/// The list may be left out: 20 of `flat_building_cep.rs` and 13 of `flat_building_dh.rs`. Each has the number of the group, or of a part of one, as in the lists of the generations (`links`); and `Rat_eff_ch` of its emitters, above 0 and up to 1, the sum if it has several.
/// A group or a part that is not here has its part of the heat that is asked for, `Rat_eff_ch / (1 - P_per)` in that of all emitters. That is the same if all emitters of the group lose the same part behind them, so only a group with others needs to be here, such as electric heaters
/// beside a floor that loses heat downwards. The shares of a group are those of all its heating, and add up to 1 with those of what stands beside it, also if some rooms have no emitter (reading rooms-without-heating of `equivalent-emitter-of-a-group`).
/// Without effect for what a ventilation unit heats. `asked`: the part of the heat asked for of each group and then of each part. It answers the part of the floor of each.
pub(crate) fn floors(r: &mut Reader, host: &[usize], asked: Vec<f64>) -> R<Vec<f64>> {
    let mut of = asked.clone();
    if r.at < r.v.len() {
        let mut given = vec![false; of.len()];
        r.many(of.len(), |r| {
            let (k, part) = (r.index(asked.len() - 1)?, r.num()?);
            if given[k] || !(part > 0.0 && part <= 1.0 + 1e-9) || asked[k] == 0.0 {
                return Err("BESIDE: a part of the floor that is not above 0 and up to 1, given twice, or for what gets no heat".into());
            }
            (given[k], of[k]) = (true, part);
            Ok(())
        })?;
        for g in 0..host.len() {
            let parts = || (0..host.len()).filter(|k| host[*k] == g && given[*k]);
            if parts().map(|k| of[k]).sum::<f64>() > 1.0 + 1e-9 {
                return Err("BESIDE: the parts of the floor of a group are more than all of it".into());
            }
        }
    }
    Ok(of)
}

/// What the losses of a tank and its heaters in the heated volume count for in their group, item 18 of `flat_building_cep.rs` and 12 of `flat_building_dh.rs`. `of`: the place for it in the first equipment of each group, if it has any.
/// `alone`: for each generation the group that it serves, if that is the only one.
pub(crate) fn shares_of_losses(r: &mut Reader, mut of: Vec<Option<&mut f64>>, beside: &mut [Beside], generations: &mut [Generation], alone: &[Option<usize>]) -> R<()> {
    if r.at == r.v.len() {
        return Ok(());
    }
    let last = of.len() - 1;
    r.many(10_000, |r| {
        let (group, which, factor) = (r.index(last)?, r.index(1999)?, r.num()?);
        let its = || alone.iter().enumerate().filter(|a| *a.1 == Some(group)).map(|a| a.0);
        let place = if which >= 1000 {
            its().find(|m| *m == which - 1000).map(|m| &mut generations[m].warms)
        } else if which == 0 && of[group].is_none() {
            its().next().filter(|_| its().count() == 1).map(|m| &mut generations[m].warms)
        } else if which == 0 {
            of[group].as_deref_mut()
        } else { beside.iter_mut().filter(|b| b.group == group).nth(which - 1).map(|b| &mut b.warms) };
        match place {
            Some(x) if factor >= 0.0 => *x = factor,
            _ => return Err("BESIDE: a share of losses that is below 0, or of equipment that is not there, or of a generation that serves several groups".into()),
        }
        Ok(())
    })?;
    Ok(())
}

/// What `cooling` must know of a group.
pub(crate) struct Cooled<'a> {
    /// The emitter for cooling, `equivalent-cooling-emitter-of-a-group`, if something cools the group.
    pub cold: Option<&'a Emitter>,
    /// Only equipment beside the first cools the group.
    pub alone: bool,
    pub clock: CoolingClock,
    /// The coil in the air of the rooms of what cools it first.
    pub coil: Option<Coil>,
    /// Its other parts on generations.
    pub links: &'a [ColdLink],
}

/// Cooling by equipment beside the first of a group. The list may be left out. Each has:
/// 1. The number of the equipment in the list above, from 0, each at most once. A machine that only cools stands there too: with 0 as its part of the heat, the heaters 0, 0 litres and the heater 4.
/// 2. `Rat_eff_fr` of its emitter: its part of the cooling of the group, above 0. It also dries this part of the rooms.
/// 3. The part of the cold for the rooms that it is asked for: `Rat_eff_fr / (1 - P_per)`, as in 2 of the list above. The cold asked for each W to the rooms, the last number of the emitter for cooling of the group, is the sum over all its emitters.
///    What the parts here leave of 2 and 3 is for what cools the group in its items 4 or 9. With 4 in item 9 nothing else does, and the parts leave nothing.
/// 4. Flag: it is the machine that heats, a heat pump, and then heats only in an hour in which no cold is asked of it. 0 for a machine that only cools.
/// 5. The machine for cold air of one of the n equal ones, as `flat_plant::cooling` reads it: 20 EER, 20 kW absorbed, W at rest, `D_fou0`, `LR`, `Ccp`, and its limits.
///
/// The clock of the cooling is that of the group. Each machine gives its own part only: what it lacks no other one gives (pp. 1389 and 673). The refrigerant evaporates in the unit at 9 °C, so it also dries the air of its rooms, whatever the others do.
/// Fans inside its emitters stand in 9 of the building, with their shares of all cold of the group.
///
/// It answers the coolers of each group, none for a group with one: the first, then its other parts on generations (5 in item 9 of a group), then the equipment here.
pub(crate) fn cooling(r: &mut Reader, beside: &mut [Beside], groups: &[Cooled]) -> R<Vec<Vec<ColdPart>>> {
    let with_links = |g: &Cooled| {
        let mut l: Vec<ColdPart> = Vec::new();
        if !g.links.is_empty() {
            let [rooms, cold] = [|p: &ColdPart| p.rooms, |p: &ColdPart| p.cold].map(|f| 1.0 - g.links.iter().map(|x| f(&x.part)).sum::<f64>());
            l.push(ColdPart { rooms, cold, coil: g.coil });
            l.extend(g.links.iter().map(|x| x.part));
        }
        l
    };
    let mut parts: Vec<Vec<ColdPart>> = groups.iter().map(with_links).collect();
    if r.at < r.v.len() {
        let last = beside.len().max(1) - 1;
        r.many(beside.len(), |r| {
            let at = r.index(last)?;
            let [rooms, asked] = r.list()?;
            let reversible = r.flag()?;
            let machine = pump_use(r, Machine::CoolingAir)?;
            let b = &mut beside[at];
            let of = &groups[b.group];
            let Some(cold) = of.cold.filter(|_| b.cold.is_none()) else {
                return Err("BESIDE: equipment cools twice, or in a group without an emitter for cooling".into());
            };
            if !(rooms > 0.0 && asked >= rooms) {
                return Err("BESIDE: equipment that cools needs a part of the cooling above 0, and cold for it that is not below that part".into());
            }
            if reversible && !b.equipment.systems.first().is_some_and(|s| matches!(s.source, HeatSource::Pump(_))) {
                return Err("BESIDE: a machine that heats and cools is the heat pump of the same equipment".into());
            }
            let l = &mut parts[b.group];
            if l.is_empty() {
                l.push(ColdPart { rooms: 1.0, cold: 1.0, coil: of.coil });
            }
            let part = asked / cold.asked;
            l[0].rooms -= rooms;
            l[0].cold -= part;
            l.push(ColdPart { rooms, cold: part, coil: Some(Coil::REFRIGERANT) });
            b.cold = Some((l.len() - 1, part));
            b.equipment.cooling = Some(Cooling { machine, reversible, clock: of.clock, theta_iifr_plus: 26.0 });
            Ok(())
        })?;
    }
    if beside.iter().any(|b| b.only_cools() && b.cold.is_none()) {
        return Err("BESIDE: equipment that neither heats nor cools nor makes hot water".into());
    }
    for (l, g) in parts.iter_mut().zip(groups) {
        let left = l.first().map_or([1.0; 2], |p| [p.rooms, p.cold]);
        if g.alone && left.iter().any(|x| x.abs() > 1e-9) || !g.alone && left.iter().any(|x| !(*x > 1e-9)) {
            return Err("BESIDE: the parts of the cooling leave nothing for the first cooler of the group, or something where there is none".into());
        }
        if g.alone {
            l[0] = ColdPart { rooms: 0.0, cold: 0.0, coil: None };
        }
    }
    Ok(parts)
}

/// What the reader must know of a group.
pub(crate) struct Host<'a> {
    pub usage: u8,
    /// Those of its zone.
    pub rules: &'a Rules,
    pub heat: &'a Emitter,
    /// The heat asked of the first equipment for each W to the rooms. The reader takes the parts of the others off.
    pub asked: &'a mut f64,
    /// Its first equipment.
    pub own: Option<&'a mut Equipment>,
}

/// Heaters without an end: those that the numbers of `flat_plant::heaters` have for no heating.
pub(crate) fn heats_nothing(e: &Equipment) -> bool {
    e.buffer.is_none() && matches!(e.systems[..], [ref s] if matches!(s.source, HeatSource::Joule(p) if p.is_infinite()))
}
pub(crate) fn warms_no_water(e: &Equipment) -> bool {
    e.litres == 0.0 && matches!(e.water, WaterSource::Instant(_))
}

/// `cools`: `cooling` comes behind it, so that a machine that only cools may stand here.
pub(crate) fn read(r: &mut Reader, mut groups: Vec<Host>, cools: bool) -> R<Vec<Beside>> {
    if r.at == r.v.len() {
        return Ok(Vec::new());
    }
    let last = groups.len() - 1;
    let all = r.many(1000, |r| {
        let group = r.index(last)?;
        let part = r.num()?;
        let count = r.index(100_000)? as f64;
        let host = &mut groups[group];
        let mut equipment = heaters(host.rules, r, &Emitter { asked: part, ..*host.heat })?;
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
        if !cools && part == 0.0 && warms_no_water(&equipment) {
            return Err("BESIDE: equipment that neither heats nor makes hot water".into());
        }
        if equipment.ground.as_ref().is_some_and(|g| g.floor.is_some()) {
            return Err("BESIDE: a floor that the ground cools stands in the first equipment of a group".into());
        }
        if part > 0.0 {
            let left = *host.asked - part;
            if !(left > 1e-9) {
                return Err("BESIDE: the parts of the heating leave nothing for the first equipment of the group".into());
            }
            *host.asked = left;
        }
        Ok(Beside { group, count, equipment, warms: 1.0, cold: None })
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
    cold_part: Option<(usize, f64)>,
    /// It burns wood, and not gas, for the rooms and for the hot water.
    pub wood: [bool; 2],
    /// Hours in a row in which the top of its tank is below 55 °C, and whether they were ever more than a week.
    cold: u32,
    pub cold_tank: bool,
}

impl<'a> Running<'a> {
    pub fn new(x: &Ground<'a>, calc: Calc, b: &'a mut Beside) -> Self {
        let wood = b.equipment.burns_wood();
        let mut plant = HousePlant::new(x.rooms[b.group].rules, calc, x.hours, x.rooms[b.group].usage.schedule, x.climate, &mut b.equipment);
        plant.warms = b.warms;
        Running { group: b.group, plant, count: b.count, cold_part: b.cold, wood, cold: 0, cold_tank: false }
    }
    pub fn before(&mut self) -> Given {
        times(self.plant.before(), self.count)
    }
    /// The air of the rooms at the end of the hour before, for a machine on their stale air.
    pub fn air(&mut self, i: usize, g: &Group) {
        let (theta_i, omega) = g.air();
        self.plant.air(i, theta_i, omega, g.may_heat());
    }
    /// `again`: the setpoints of a restart of the group, for heating and for cooling. `latent`: the cold that dries the air for each cooler of the group.
    pub fn hour(&mut self, a: &Asked, again: [f64; 2], latent: &[f64]) -> R<Given> {
        let mut one = *a;
        let n = &mut one.need;
        for x in [&mut n.conv, &mut n.rad, &mut n.q_sys_ch] {
            *x /= self.count;
        }
        (n.q_sys_fr, one.latent) = self.cold_part.map_or((0.0, 0.0), |(at, part)| (part * n.q_sys_fr / self.count, latent[at] / self.count));
        self.plant.restarts_with(again);
        let given = self.plant.hour(&one)?;
        self.cold = if self.plant.tank()[3] < 55.0 { self.cold + 1 } else { 0 };
        self.cold_tank |= self.cold > 168 || self.plant.cold_buffer();
        Ok(times(given, self.count))
    }
}

#[cfg(test)]
mod tests {
    /// Eqs. 890 and 891 (p. 593). A group of 100 m² with half of its heat from common pipes, in two circuits of 0.2 and 0.3, and one of 50 m² with all of it: 20, 30 and 50 m² of 100.
    #[test]
    fn pipes_count_the_floor_that_they_serve() {
        let (host, area) = ([0, 1, 0], |k: usize| [100.0, 50.0, 100.0][k]);
        let shares = super::shares_of_pipes(&[0, 1, 2], &host, area, |k| [20.0, 50.0, 30.0][k]);
        for ((k, share), (group, by_hand)) in shares.iter().zip([(0, 0.2), (1, 0.5), (2, 0.3)]) {
            assert!(*k == group && (share - by_hand).abs() < 1e-15);
        }
    }

    /// Of two groups the first has half of its heat from a part on another generation, which loses heat behind it: it is asked for 0.625 of 1.125, and serves half of the floor. What is not given stays as it is asked.
    #[test]
    fn a_part_of_the_floor_is_not_that_of_the_heat() {
        let host = [0, 1, 0];
        let read = |v: &[f64]| super::floors(&mut crate::flat::Reader { v, at: 0 }, &host, vec![0.5 / 1.125, 1.0, 0.625 / 1.125]);
        assert_eq!(read(&[]).unwrap(), [0.5 / 1.125, 1.0, 0.625 / 1.125]);
        assert_eq!(read(&[2.0, 0.0, 0.5, 2.0, 0.5]).unwrap(), [0.5, 1.0, 0.5]);
        for wrong in [&[2.0, 0.0, 0.6, 2.0, 0.5][..], &[1.0, 1.0, 0.0], &[1.0, 1.0, 1.2], &[2.0, 1.0, 0.5, 1.0, 0.5]] {
            assert!(read(wrong).is_err());
        }
    }

    /// A group of 100 m² with two parts in a network, and one of 50 m²: the first counts once, for two thirds.
    #[test]
    fn a_group_with_two_parts_counts_once() {
        let shares = super::shares_of_floor(&[0, 1, 2], &[0, 1, 0], |k| [100.0, 50.0, 100.0][k]);
        for ((k, share), group) in shares.iter().zip(0..) {
            assert!(*k == group && (share - 1.0 / 3.0).abs() < 1e-15);
        }
    }
}
