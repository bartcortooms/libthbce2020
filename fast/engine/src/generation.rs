//! Heaters that serve several groups, a generation (p. 653), with what stands between them and the groups. `flat_building_cep.rs` reads it.
//!
//! One hour in the order of YEAR.md: the shared pipes for heating (`pipes-between-groups`, `losses-of-the-shared-heating-pipes`, pp. 588 to 608), the shared
//! pipes for hot water (`hot-water-pipes-between-groups`, pp. 1078 to 1085), and then the generation (`generation-control`, `demand-on-one-of-several-heaters`,
//! `heat-of-several-heaters` and `temperature-of-a-generation`, pp. 653 to 681): the draws from the tank, its heater, and the heating with what hot water leaves.
//! The sheet of each heater is in `heat_pump.rs` and `boiler.rs`.

use crate::boiler::*;
use crate::buffer::Buffer;
use crate::flat_building_dh::{SharedPipes, UnitPipes};
use crate::heat_network::Substation;
use crate::heat_pump::*;
use crate::hot_water_exchangers::{Modules, Plate};
use crate::pipes::*;
use crate::plant::{Place, PumpUse};
use crate::rules::*;
use crate::seasons::Calc;
use crate::source::{Load, Source};
use crate::tank::*;

type R<T> = Result<T, String>;

#[derive(Clone, Debug)]
#[allow(clippy::large_enum_variant)]
pub enum Heater {
    /// Electric, W.
    Joule(f64),
    Boiler(Boiler),
    /// A heat pump that warms the water of the heating: on outdoor air, or on one of the sources of the building.
    Pump(PumpUse, Option<usize>),
    /// Substations of a heat network.
    Network(Substation),
}

/// One network between the generation and its groups, `dp` of the text (pp. 588 and 603). Without shared pipes its lengths are 0.
#[derive(Clone, Debug)]
pub struct SharedNet {
    pub pipes: SharedPipes,
    pub pump: Pump,
    pub pump_power: f64,
}

/// How a generation heats rooms.
#[derive(Clone, Debug)]
pub struct SharedHeat {
    /// The networks beside each other, such as one for each building, at least one. A group belongs to one.
    pub nets: Vec<SharedNet>,
    /// `id_raccord_reseau`: the groups cannot be shut off alone, so they may be heated while the generation runs.
    pub always_connected: bool,
    /// Constant mean temperature of the water in the heaters. `None` follows the pipes.
    pub constant: Option<f64>,
    /// The pipes to the coils of ventilation units, each a network of its own.
    pub coils: Vec<UnitPipes>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LoopKind {
    None,
    Loop,
    Traced,
}

/// Hot water pipes that several groups share.
#[derive(Clone, Debug)]
pub struct Loop {
    pub groups: Vec<usize>,
    pub kind: LoopKind,
    pub u: f64,
    pub inside: f64,
    pub outside: f64,
    pub b: f64,
    pub pump: f64,
    /// The pump also stops in the holidays of a school.
    pub stops: bool,
    /// An electric heater in the loop makes up for its losses.
    pub own_heater: bool,
    /// The pipes bring heating water to modules in the homes, which make the hot water there. Then the numbers above do not count.
    pub modules: Option<Box<Modules>>,
}

/// An hour of shared hot water pipes, Wh and °C.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct LoopHour {
    /// Heat asked of the generation, and the temperature of the water that enters its tank.
    pub asks: f64,
    pub enters: f64,
    /// For Eq. 1951 with other networks: the cold water that replaces what is drawn, the water that comes back from a loop, Wh/K, and its temperature.
    pub cold: f64,
    pub back: f64,
    pub returns: f64,
    /// Heat lost inside the heated volume and outside.
    pub inside: f64,
    pub outside: f64,
    /// Electricity of a heater in the loop, and of its pumps or of the wire.
    pub heater: f64,
    pub distribution: f64,
    /// Mean temperature of the heating water in the pipes to modules.
    pub mean: f64,
}

impl SharedHeat {
    /// The groups of all its networks, one network after the other.
    pub fn groups(&self) -> impl Iterator<Item = &usize> + '_ {
        self.nets.iter().flat_map(|n| &n.pipes.groups)
    }
}

impl Loop {
    /// Component `hot-water-pipes-between-groups` for groups that ask for `q` Wh. `departure`: the warmest water of its groups. `on`: hot water is on in one of them.
    pub fn hour(&self, q: f64, departure: f64, on: bool, o: &Outside) -> LoopHour {
        let mut y = LoopHour { asks: q, enters: o.theta_cw, cold: if departure > o.theta_cw { q / (departure - o.theta_cw) } else { 0.0 }, ..Default::default() };
        if on && self.kind != LoopKind::None {
            // Eqs. 1740 to 1745 and 1753 to 1757: a loop comes back 5 K colder.
            let warm = if self.kind == LoopKind::Loop { departure - 2.5 } else { departure };
            y.inside = self.u * self.inside * (warm - 20.0);
            y.outside = self.u * self.outside * (warm - (20.0 + self.b * (o.theta_e - 20.0)));
            let all = y.inside + y.outside;
            if self.kind == LoopKind::Traced {
                y.distribution = all.max(0.0);
            } else if self.own_heater {
                y.heater = all.max(0.0);
            } else {
                y.asks += all;
                if all > 0.0 && departure > o.theta_cw {
                    // Eq. 1951: the water that comes back mixes with the cold water.
                    (y.back, y.returns) = (all / 5.0, departure - 5.0);
                    y.enters = (y.cold * o.theta_cw + y.back * y.returns) / (y.cold + y.back);
                }
            }
        }
        if self.kind == LoopKind::Loop && (on || !self.stops) {
            y.distribution = self.pump;
        }
        y
    }
}

/// What makes the hot water.
#[derive(Clone, Debug)]
#[allow(clippy::large_enum_variant)]
pub enum WaterBy {
    /// Heaters for hot water alone.
    Element(Tank, f64),
    /// With a source its number and the nominal power of the machine, W.
    OwnPump(Tank, Exchanger, PumpUse, Option<(usize, f64)>),
    Instant(f64),
    /// The first heater of the generation: a heat pump with its table and limits for hot water, or a boiler or a heat network, W.
    FirstPump(Tank, Exchanger, Table, UseLimits),
    FirstBoiler(Tank, Exchanger, f64),
    /// The boiler or the heat network while the water is drawn, with water of this mean temperature.
    Direct(f64),
}

impl WaterBy {
    pub fn tank(&self) -> Option<&Tank> {
        match self {
            WaterBy::Element(t, _) | WaterBy::OwnPump(t, ..) | WaterBy::FirstPump(t, ..) | WaterBy::FirstBoiler(t, ..) => Some(t),
            _ => None,
        }
    }
    fn tank_mut(&mut self) -> Option<&mut Tank> {
        match self {
            WaterBy::Element(t, _) | WaterBy::OwnPump(t, ..) | WaterBy::FirstPump(t, ..) | WaterBy::FirstBoiler(t, ..) => Some(t),
            _ => None,
        }
    }
    /// It uses the first heater of the generation.
    pub fn first(&self) -> bool {
        matches!(self, WaterBy::FirstPump(..) | WaterBy::FirstBoiler(..) | WaterBy::Direct(_))
    }
}

#[derive(Clone, Debug)]
pub struct Generation {
    pub place: Place,
    pub heat: Option<SharedHeat>,
    /// The networks for hot water beside each other, at least one, and what warms it.
    pub water: Option<(Vec<Loop>, WaterBy)>,
    /// So many equal tanks, each with its own heater as in `water`: `Nb_assembl` of `tank-draw` and `tank-totals` (pp. 1159 and 1163). 1 without a tank.
    pub tanks: f64,
    /// Equal machines for each tank, by the rule HOT_WATER_TIME_PER_MACHINE: their number divided by that of the tanks.
    pub machines_for_a_tank: f64,
    /// What the losses of its heaters and its tank in the heated volume count for, 1 as a rule: `beside::shares_of_losses`. Only for a generation of one group.
    pub warms: f64,
    /// Each tank holds heating water, and this exchanger beside it makes the hot water.
    pub plate: Option<Plate>,
    /// A tank of heating water between its first heater, a heat pump, and its networks to the rooms.
    pub buffer: Option<Buffer>,
    /// One after the other, or all together, each with its part of the nominal power.
    pub in_turn: bool,
    /// With their nominal power, W.
    pub heaters: Vec<(Heater, f64)>,
}

impl Generation {
    /// The place in the list of the heater that makes the hot water, if it is a boiler or a network: the first one, or behind a heat pump that has no part in it the second (p. 1431).
    pub fn makes_the_water(&self) -> usize {
        matches!(self.heaters.first(), Some((Heater::Pump(..), _))) as usize
    }
    /// The place of the boiler that is the second heater of a tank. Behind a heat pump for hot water alone it is the only boiler, or without one the heat network, and else the second heater of the rooms.
    pub fn helps_the_tank(&self) -> usize {
        if matches!(self.water, Some((_, WaterBy::OwnPump(..)))) { self.heaters.iter().position(|h| matches!(h.0, Heater::Boiler(_))).unwrap_or(0) } else { 1 }
    }
    /// The groups that it heats through pipes, and those whose hot water it makes, one network after the other.
    pub fn heated(&self) -> Vec<usize> {
        self.heat.iter().flat_map(SharedHeat::groups).copied().collect()
    }
    pub fn watered(&self) -> Vec<usize> {
        self.water.iter().flat_map(|w| &w.0).flat_map(|l| &l.groups).copied().collect()
    }
    /// `Asking::drawn` counts for it.
    pub fn needs_the_draws(&self) -> bool {
        self.plate.is_some() || self.water.iter().flat_map(|w| &w.0).any(|l| l.modules.is_some())
    }
    /// Every group that it serves, once. `coils`: those behind ventilation units.
    pub fn groups(&self, coils: &[usize]) -> Vec<usize> {
        let mut l: Vec<usize> = self.heated().into_iter().chain(self.watered()).chain(coils.iter().copied()).collect();
        l.sort_unstable();
        l.dedup();
        l
    }
}

impl Generation {
    /// The group that it serves, if it is the only one. `host`: the group of each number in its lists, `more`: groups that it reaches in another way, through ventilation units or with cold.
    pub(crate) fn only_group(&self, host: &[usize], more: impl Iterator<Item = usize>) -> Option<usize> {
        let mut all = self.heated().into_iter().chain(self.watered()).map(|k| host[k]).chain(more);
        let first = all.next()?;
        all.all(|k| k == first).then_some(first)
    }
}

/// What the groups say in an hour.
#[derive(Clone, Debug, Default)]
pub struct Asking {
    /// Water of the heating pipes of each group, in the order of `Generation::heated`.
    pub nets: Vec<Water>,
    /// The water to each ventilation unit.
    pub coils: Vec<Water>,
    /// For each network of hot water the heat for its groups with the losses in their pipes, Wh, and whether hot water is on in one of them.
    pub water: Vec<(f64, bool)>,
    /// Only for an exchanger beside the tank or modules in the homes, for each of these networks: litres at 40 °C that its groups draw, and the sum of their heat in `water` times the temperature of their water.
    pub drawn: Vec<[f64; 2]>,
    pub season: bool,
    pub restart: bool,
}

/// Outdoor air, cold water, °C, and the legal hour that begins.
#[derive(Clone, Copy, Debug)]
pub struct Outside {
    pub theta_e: f64,
    pub theta_cw: f64,
    pub hleg_deb: u8,
}

/// `Asking::drawn` of a network. `groups`: for each the heat of its water at the taps, that with the losses in its pipes, Wh, and the temperature of this water.
pub fn drawn(groups: impl Iterator<Item = (f64, f64, f64)>, o: &Outside) -> [f64; 2] {
    let (q, warmth) = groups.fold((0.0, 0.0), |(q, w), (taps, with, theta)| (q + taps, w + with * theta));
    [q / (C_W * (40.0 - o.theta_cw)), warmth]
}

/// Wh of an hour.
#[derive(Clone, Copy, Debug, Default)]
pub struct GenerationHour {
    /// Electricity for heating and hot water, and gas and wood for both.
    pub electricity: [f64; 2],
    pub gas: [f64; 2],
    pub wood: [f64; 2],
    /// Heat of a network for both, and that of it which is not renewable.
    pub network: [f64; 2],
    pub network_nr: [f64; 2],
    /// Of the shared pipes for heating and for hot water.
    pub distribution: [f64; 2],
    /// Heat asked of the generation for the pipes of the groups, with the losses of the shared pipes, and that of the hot water.
    pub heat: f64,
    pub water: f64,
    /// Lost inside the heated volume by the heaters with their tank. What the pipes lose is in `Running::nets` and `loops`.
    pub inside: f64,
}

/// A network to the rooms during the year, and its last hour in Wh.
pub struct RunningNet {
    /// How many groups it has, and their design flows together and lowest flow each, m³/h.
    pub groups: usize,
    q_nom: f64,
    q_resid: Vec<f64>,
    /// Heat asked of the generation with the losses, heat lost inside the heated volume, and electricity of the pump.
    pub heat: f64,
    pub inside: f64,
    pub pump: f64,
}

/// Checks of the year.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct GenerationYear {
    pub heat_asked: f64,
    pub heat_given: f64,
    pub water_asked: f64,
    pub water_given: f64,
    pub hours_heat_missing: u32,
    pub hours_water_missing: u32,
    /// Hours of a restart in which the last heater did not count.
    pub restarts: u32,
    pub hours_of_season: u32,
    pub tank_lost: f64,
    pub cold_tank: bool,
}

impl GenerationYear {
    /// The ten numbers of item 7 of the answer in `flat_building_cep.rs`.
    pub fn numbers(&self) -> [f64; 10] {
        [
            self.heat_asked / 1000.0, self.heat_given / 1000.0, self.water_asked / 1000.0, self.water_given / 1000.0,
            self.hours_heat_missing as f64, self.hours_water_missing as f64, self.restarts as f64, self.hours_of_season as f64,
            self.tank_lost / 1000.0, self.cold_tank as u8 as f64,
        ]
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Demand {
    pub asked: f64,
    pub given: f64,
}

impl Demand {
    pub fn rest(&self) -> f64 {
        (self.asked - self.given).max(0.0)
    }
    /// Within 1e-9 Wh all of it is given (reading remainder-of-rounding).
    pub fn set(&mut self, asked: f64, given: f64) {
        *self = Demand { asked, given: if (asked - given).abs() <= 1e-9 { asked } else { given } };
    }
}

/// A generation during the year.
pub struct Running<'a> {
    rules: &'a Rules,
    calc: Calc,
    pub g: Generation,
    pub year: GenerationYear,
    /// Its networks to the rooms, and those for hot water: the warmest water of the groups of each, °C, and its last hour.
    pub nets: Vec<RunningNet>,
    pub loops: Vec<(f64, LoopHour)>,
    /// Highest temperature of its heating water at design, and the warmest hot water of all its groups.
    theta_max: f64,
    /// Warmest departure at design, for a buffer tank.
    warmest: f64,
    /// Flow, departure and return of its networks in this hour, for a buffer tank.
    flows: Vec<[f64; 3]>,
    theta_taps: f64,
    heat: Demand,
    water: Demand,
    /// Mean temperature of its water for the rooms in the last hour, °C.
    pub theta: f64,
    boilers: Vec<BoilerState>,
    cold: u32,
    /// By the rule TANK_EXCHANGER_BY_WHAT_IS_OWED, for one tank: the heat owed to the taps and to the loop, Wh, and the most that its heat pump could give in the hour before, W.
    owed: [f64; 2],
    could: Option<f64>,
    /// Hours on end in which a tank with an exchanger beside it owes heat.
    owing: u32,
}

impl<'a> Running<'a> {
    /// `nets`: the pipes of its groups, in the order of `Generation::heated`. `taps`: the warmest hot water of the groups of each network for it, °C. `homes`: all that it serves are homes, the uses 1 and 2. Some rules for boilers hold only there.
    pub fn new(rules: &'a Rules, calc: Calc, homes: bool, g: &Generation, nets: &[HeatingPipes], taps: &[f64]) -> Self {
        let mut g = g.clone();
        if calc == Calc::ThC {
            if rules.draw_steps == DrawSteps::Closest {
                g.water.iter_mut().filter_map(|w| w.1.tank_mut()).for_each(Tank::in_steps_of_the_second);
            }
        }
        let behind_a_pump = g.heaters.iter().any(|h| matches!(h.0, Heater::Pump(..))) || matches!(&g.water, Some((_, WaterBy::OwnPump(tank, ..))) if tank.backup_asks().is_some());
        for h in &mut g.heaters {
            if let Heater::Boiler(b) = &mut h.0 {
                *b = b.with_rules(rules, calc, homes, behind_a_pump);
            }
        }
        let mut left = nets;
        let of_rooms = g.heat.iter().flat_map(|h| &h.nets).map(|n| {
            let (of_it, others) = left.split_at(n.pipes.groups.len());
            left = others;
            RunningNet { groups: of_it.len(), q_nom: of_it.iter().map(|n| n.q_nom).sum(), q_resid: of_it.iter().map(|n| n.q_resid).collect(), heat: 0.0, inside: 0.0, pump: 0.0 }
        });
        Running {
            nets: of_rooms.collect(),
            loops: taps.iter().map(|t| (*t, LoopHour::default())).collect(),
            rules,
            calc,
            year: GenerationYear::default(),
            // Eq. 949: for a ventilation unit the departure counts, and not the mean.
            theta_max: nets.iter().map(HeatingPipes::theta_max).chain(g.heat.iter().flat_map(|h| &h.coils).map(|c| c.pipes.theta_max() + c.pipes.drop / 2.0)).fold(f64::MIN, f64::max),
            warmest: nets.iter().map(HeatingPipes::warmest).chain(g.heat.iter().flat_map(|h| &h.coils).map(|c| c.pipes.warmest())).fold(f64::MIN, f64::max),
            flows: Vec::new(),
            theta_taps: g.water.iter().flat_map(|w| &w.0).map(|l| &l.modules).chain(std::iter::repeat(&None)).zip(taps).map(|(m, t)| m.as_ref().map_or(*t, |m| m.departure)).fold(f64::MIN, f64::max),
            heat: Demand::default(),
            water: Demand::default(),
            theta: 50.0,
            boilers: vec![BoilerState::default(); g.heaters.len()],
            cold: 0,
            owed: [0.0; 2],
            could: None,
            owing: 0,
            g,
        }
    }

    /// Heat was left over in the hour before, for `active-flows-of-an-air-handling-unit`.
    pub fn left_over(&self) -> bool {
        self.heat.rest() > 1e-9 * self.heat.asked
    }

    /// The rule ELECTRIC_TANK_ROOM_20C of the energy use, for a tank in the heated volume that only an electric element heats. Such a generation heats no rooms, so it has no season.
    fn electric_tank_at_20(&self) -> bool {
        self.rules.electric_tank_room == ElectricTankRoom::Closest && self.calc == Calc::ThC && self.g.place.is_inside() && matches!(self.g.water, Some((_, WaterBy::Element(..))))
    }

    /// Heat of a tank in the hour before the first, Wh inside, by the rule `recovered-losses.before-the-first-hour`.
    pub fn before(&self, theta_e: f64) -> f64 {
        if self.rules.recovery_start != RecoveryStart::Tank || !self.g.place.is_inside() {
            return 0.0;
        }
        let around = self.g.place.air(self.g.heat.is_some(), false, theta_e);
        self.g.water.as_ref().and_then(|w| w.1.tank()).map_or(0.0, |t| self.g.tanks * t.loses(around)) + self.g.buffer.as_ref().map_or(0.0, |b| b.tank.loses(around))
    }

    /// `cooler`: what cools with the first heat pump of this generation, with what it is asked in `Cooling::asks`.
    pub fn hour(&mut self, a: &Asking, o: &Outside, mut cooler: Option<&mut Cooling>, sources: &mut [Source]) -> R<GenerationHour> {
        let rules = self.rules;
        let mut out = GenerationHour::default();
        let season = a.season && self.g.heat.is_some();
        let inside = self.g.place.is_inside();
        // The service of its first heater for the rooms: with a buffer tank all year.
        let serves = season || self.g.buffer.is_some() && Buffer::in_service(rules, season);
        if let Some(b) = self.g.buffer.as_ref().filter(|b| b.tank.last().data.setpoint < self.warmest) {
            return Err(format!("BUFFER: a tank that is kept at {} °C is cooler than the {} °C that its pipes need at design (p. 1156)", b.tank.last().data.setpoint, self.warmest));
        }
        self.flows.clear();
        // The cooling season of a generation that also cools.
        let cold_season = cooler.as_ref().is_some_and(|c| c.asks.season);
        let summer = cold_season && rules.cooling_air == CoolingAir::Counts;
        let from = |source: Option<usize>, sources: &[Source]| source.map_or(o.theta_e, |s| sources[s].theta);
        let full = |source: Option<usize>, sources: &[Source], table: &Table, aval: f64| source.map_or_else(|| table.full_load(o.theta_e, aval), |s| sources[s].full_load(table, aval));
        let mut first_load = Load { left: 1.0, does: [true, false, cooler.is_some()], season: [season, cold_season], ..Default::default() };
        self.year.hours_of_season += season as u32;

        // The shared pipes for heating.
        let (mut q, mut mean) = (0.0, 20.0);
        if let Some(h) = &self.g.heat {
            let (mut left, mut warmest) = (&a.nets[..], f64::MIN);
            for (net, now) in h.nets.iter().zip(&mut self.nets) {
                let (waters, others) = left.split_at(now.groups);
                left = others;
                let resid: f64 = now.q_resid.iter().zip(waters).map(|(q, w)| lowest_flow(rules, *q, w)).sum();
                let (mut heat, theta) = shared_pipes(waters, resid);
                if self.g.buffer.is_some() {
                    self.flows.extend(shared_flow(waters, resid));
                }
                (now.inside, now.pump) = (0.0, 0.0);
                // Eq. 907: nothing flows in the shared pipes while all networks stand still.
                if waters.iter().any(|w| w.runs) {
                    let on = waters.iter().map(|w| w.mod_losses).fold(0.0, f64::max);
                    let (lost, outside) = net.pipes.losses(on, theta, o.theta_e);
                    heat += lost + outside;
                    now.inside = lost;
                    now.pump = net.pump_power * on * net.pump.share(waters.iter().map(|w| w.q_eff).sum::<f64>().max(resid) / now.q_nom);
                }
                now.heat = heat;
                q += heat;
                out.distribution[0] += now.pump;
                // Eq. 1010: the warmest network counts.
                warmest = warmest.max(theta);
            }
            mean = warmest;
        }
        out.heat = q;
        for w in &a.coils {
            q += w.q;
            mean = mean.max((w.departure + w.ret) / 2.0);
            if self.g.buffer.is_some() && w.runs {
                self.flows.push([w.q_eff, w.departure, w.ret]);
            }
        }

        // The shared pipes for hot water, and what they ask of the generation.
        let (mut asked, mut enters) = (0.0, o.theta_cw);
        // With an exchanger beside the tank: the heat for the loops, and the temperature at which they come back.
        let (mut keeps, mut returns) = (0.0, o.theta_cw);
        let mut modules = None;
        if let Some((loops, _)) = &self.g.water {
            // Eq. 1951 (p. 1159) for all networks: each water counts with its flow.
            let (mut flow, mut warmth) = ([0.0; 2], 0.0);
            for (k, ((l, (theta, now)), (q, on))) in loops.iter().zip(&mut self.loops).zip(&a.water).enumerate() {
                let y = match &l.modules {
                    Some(m) => m.hour(*q, a.drawn[k][1] / *q, o)?,
                    None => l.hour(*q, *theta, *on, o),
                };
                if l.modules.is_some() {
                    modules = Some(modules.map_or(y.mean, |t: f64| t.max(y.mean)));
                }
                keeps += y.asks - q;
                asked += y.asks;
                flow = [flow[0] + y.cold, flow[1] + y.back];
                warmth += y.back * y.returns;
                // The heater in the loop belongs to the generation (p. 687).
                out.electricity[1] += y.heater;
                out.distribution[1] += y.distribution;
                *now = y;
            }
            if flow[1] > 0.0 {
                returns = warmth / flow[1];
            }
            if flow[1] > 0.0 && (modules.is_some() || !(rules.tank_refill == TankRefill::Closest && self.calc == Calc::ThC)) {
                enters = (flow[0] * o.theta_cw + warmth) / (flow[0] + flow[1]);
            }
            out.water = asked;
        }
        let w_req = asked + self.water.rest();
        // Eqs. 1952, 1960 and 1961: each of the equal tanks gets its part of the demand, and what one of them uses, loses and leaves over counts for all.
        let tanks = self.g.tanks;
        let (mut left, mut tank_heat) = (0.0, 0.0);
        let own_pump = matches!(self.g.water, Some((_, WaterBy::OwnPump(..))));
        let cool = own_pump && rules.tank_room == TankRoom::Closest || self.electric_tank_at_20();
        let need = self.theta_taps;
        let owes = self.g.plate.is_some() && rules.tank_exchanger == TankExchanger::Closest && self.calc == Calc::ThC;
        let counts = rules.loop_water == LoopWater::Counts;
        if let Some(tank) = self.g.water.as_mut().and_then(|w| w.1.tank_mut()) {
            let around = self.g.place.air(season || cool, summer, o.theta_e);
            let lost = tanks * tank.begin(around);
            self.year.tank_lost += lost;
            if inside {
                out.inside += lost;
            }
            let need = tank.data.departure.max(need);
            left = match &mut self.g.plate {
                None => tanks * tank.draw(rules, w_req / tanks, 3, 0, need, enters),
                Some(plate) if owes => {
                    let keeps = keeps.max(0.0);
                    out.electricity[1] += tanks * plate.hour_by_what_is_owed(tank, [(asked - keeps) / tanks, keeps / tanks], &mut self.owed, o.theta_cw, need, returns, counts);
                    tanks * (self.owed[0] + self.owed[1])
                }
                Some(plate) => {
                    // The heat for the loops comes after the draws (Eq. 1883).
                    let keeps = keeps.max(0.0);
                    let draws = plate.draws(a.drawn.iter().map(|d| d[0]).sum::<f64>() / tanks, o.theta_cw, need);
                    let through = plate.hour(&draws, w_req > 0.0);
                    out.electricity[1] += tanks * through.electricity;
                    let mut left = tank.draw_through(&through, (w_req - keeps) / tanks);
                    if keeps > 0.0 {
                        out.electricity[1] += tanks * plate.pumps_for_the_loop(&draws);
                        left += tank.keeps_a_loop_warm(keeps / tanks, returns, plate.loop_apart, counts);
                    }
                    tanks * left
                }
            };
            tank_heat = tank.asked(rules, o.hleg_deb);
        }

        // The heaters for hot water. The boiler and the heat network come with the heating below.
        let mut free = 1.0;
        // Its first heat pump counts its power at rest with the hot water or with the cooling in this hour.
        let mut rests_elsewhere = false;
        let mut first_water = (0.0, 0.0);
        if let Some((_, by)) = &mut self.g.water {
            match by {
                WaterBy::Element(tank, power) => {
                    let q = tank_heat.min(*power);
                    out.electricity[1] += tanks * (q + tank.end([q, 0.0, 0.0, 0.0]));
                }
                WaterBy::OwnPump(tank, exchanger, m, source) => {
                    let at = source.map(|s| s.0);
                    let am = from(at, sources);
                    let t = tank.at_exchanger(exchanger.zone, exchanger.height);
                    let aval = if tank_heat > 0.0 { exchanger.water(rules, t, tank_heat, self.could.filter(|_| owes && tank.has_a_second_heater()).unwrap_or_else(|| full(at, sources, &m.table, t).1), tank.data.litres) } else { t };
                    if owes {
                        self.could = Some(full(at, sources, &m.table, aval).1);
                    }
                    let m = in_an_hour(rules, &m.part, &m.limits, full(at, sources, &m.table, aval), am, aval, tank_heat, true, 1.0)?;
                    if let Some((s, nominal)) = *source {
                        sources[s].loads.push(Load { nominal: tanks * nominal, does: [false, true, false], water: m.tau, left: 1.0 - m.tau, into: -tanks * m.taken, ..Default::default() });
                    }
                    out.electricity[1] += tanks * (m.q_cons + tank.end([m.q_fou, 0.0, 0.0, 0.0]));
                }
                WaterBy::Instant(power) => {
                    let q = w_req.min(*power);
                    left = w_req - q;
                    out.electricity[1] += q;
                }
                WaterBy::FirstPump(tank, exchanger, table, limits) => {
                    let Some((Heater::Pump(first, source), _)) = self.g.heaters.first() else { return Err("building: the first heater has no heat pump".into()) };
                    let am = from(*source, sources);
                    let t = tank.at_exchanger(exchanger.zone, exchanger.height);
                    let aval = if tank_heat > 0.0 { exchanger.water(rules, t, tank_heat, self.could.filter(|_| owes && tank.has_a_second_heater()).unwrap_or_else(|| full(*source, sources, table, t).1), tank.data.litres) } else { t };
                    if owes {
                        self.could = Some(full(*source, sources, table, aval).1);
                    }
                    // Its power at rest counts once: outside the seasons of the rooms with the hot water (p. 819), also while it keeps a buffer tank warm.
                    rests_elsewhere = !(season || cold_season && rules.water_alone == WaterAlone::NeitherSeason);
                    let m = hot_water_first(first.part.w_aux, limits, full(*source, sources, table, aval), am, aval, tank_heat, !rests_elsewhere);
                    free = if rules.water_time == WaterTime::Closest && self.calc == Calc::ThC { (1.0 - m.tau * self.g.machines_for_a_tank).max(0.0) } else { 1.0 - m.tau };
                    first_load = Load { does: [true, true, first_load.does[2]], water: m.tau, left: free, into: -m.taken, ..first_load };
                    out.electricity[1] += m.q_cons + tank.end([m.q_fou, 0.0, 0.0, 0.0]);
                }
                WaterBy::FirstBoiler(tank, exchanger, power) => {
                    let t = tank.at_exchanger(exchanger.zone, exchanger.height);
                    first_water = (tank_heat, exchanger.water(rules, t, tank_heat, *power, tank.data.litres));
                }
                WaterBy::Direct(theta) => first_water = (w_req, modules.unwrap_or(*theta)),
            }
        }

        // The cooling of the first heat pump, before its heating (pp. 674 to 681). Asked for cold it gives no heat in this hour, also if it cannot give that cold.
        let mut cold = ColdHour::default();
        if let Some(c) = &mut cooler {
            cold = c.hour(free, season, o.theta_e, sources)?;
            rests_elsewhere |= cold.keeps_its_rest;
            first_load = Load { cooling: cold.tau, asked_for_cold: cold.asked, into: first_load.into + cold.into, ..first_load };
        }

        // The heating: what is asked, at which temperature, and each heater in its turn.
        let mut rest = self.heat.rest();
        if !season && rules.waiting_demand == WaitingDemand::Dropped {
            rest = 0.0;
        }
        let all = q + rest;
        if let Some(h) = &self.g.heat {
            self.theta = generation_temperature(rules, h.constant, a.restart, self.theta_max, q, all, mean, self.theta);
        }
        let n = self.g.heaters.len();
        // Eq. 1026: the others share what a machine leaves that is asked for cold.
        let power: f64 = self.g.heaters.iter().skip(cold.asked as usize).map(|h| h.1).sum();
        let mut open = if season { all } else { 0.0 };
        let mut given = 0.0;
        // The heater of the hot water, if one of these makes it alone, and the one that helps a heat pump in its tank.
        let (water_at, backup_at) = (self.g.makes_the_water(), self.g.helps_the_tank());
        for (k, (heater, nominal)) in self.g.heaters.iter().enumerate() {
            // The last heater of a cascade, or the only one, does not count in a restart.
            let left_out = self.g.in_turn && a.restart && season && k + 1 == n && (n > 1 || rules.single_restart == SingleRestart::AsPrinted);
            let cooled = k == 0 && cold.asked;
            let mut asks = if cooled && !self.g.in_turn { 0.0 } else if self.g.in_turn { open } else if season { all * nominal / power } else { 0.0 };
            if left_out {
                self.year.restarts += 1;
                asks = 0.0;
            }
            let free = if k == 0 { free } else { 1.0 };
            let mut gives = 0.0;
            // The first heater warms the buffer tank, at the temperature of that tank, and the pipes get their heat from it (pp. 1160 and 1161).
            let (mut at, mut from_tank, mut service) = (self.theta, None, season);
            if let (0, Some(buffer)) = (k, &mut self.g.buffer) {
                let lost = buffer.tank.begin(self.g.place.air(season, summer, o.theta_e));
                self.year.tank_lost += lost;
                if inside {
                    out.inside += lost;
                }
                let (left, wants) = buffer.draw(rules, asks, self.flows.iter().copied(), serves && !left_out, o.hleg_deb);
                from_tank = Some(asks - left);
                at = buffer.water(rules, wants, |t| if let Heater::Pump(m, source) = heater { full(*source, sources, &m.table, t).1 } else { f64::INFINITY });
                (asks, service) = (wants, serves);
            }
            // This heater may also be the second one of the tank (step 4, p. 1161). The first one has ended its part above.
            let backup = if k == backup_at { self.g.water.as_ref().and_then(|w| w.1.tank()).and_then(Tank::backup_asks) } else { None };
            if let (Some(x), Some(power)) = (backup, match heater { Heater::Boiler(b) => Some(b.power()), Heater::Network(n) => Some(n.power()), _ => None }) {
                first_water = (x.q, if x.q > 0.0 { x.exchanger.water(rules, x.meets, x.q, power, x.litres) } else { x.meets });
            }
            let makes_water = k == water_at && matches!(self.g.water, Some((_, WaterBy::FirstBoiler(..) | WaterBy::Direct(_))));
            match heater {
                Heater::Joule(w) => {
                    gives = asks.min(*w);
                    out.electricity[0] += gives;
                }
                Heater::Pump(m, source) => {
                    let mut load = if k == 0 { first_load } else { Load { left: 1.0, does: [true, false, false], season: [season, false], ..Default::default() } };
                    load.nominal = *nominal;
                    if cooled {
                        // It cannot give the cold, and only rests, in what the hot water left of the hour (Eqs. 1325 and 1326, p. 819).
                        out.electricity[0] += if service && cold.rests && !(rests_elsewhere && k == 0) && !(left_out && from_tank.is_some()) { m.part.w_aux * free } else { 0.0 };
                    } else if !left_out && free > 0.0 {
                        let am = from(*source, sources);
                        let m = in_an_hour(rules, &m.part, &m.limits, full(*source, sources, &m.table, at), am, at, asks, service, free)?;
                        gives = m.q_fou;
                        out.electricity[0] += if rests_elsewhere && k == 0 { m.run } else { m.q_cons };
                        // Out of season it may still warm the buffer tank.
                        load = Load { heating: m.tau, into: load.into - m.taken, season: [load.season[0] || m.tau > 0.0 && from_tank.is_some(), load.season[1]], ..load };
                    }
                    if let Some(s) = source {
                        sources[*s].loads.push(load);
                    }
                }
                Heater::Network(n) => {
                    let around = self.g.place.air(season, summer, o.theta_e);
                    let mut free = free;
                    let mut taken = [0.0; 2];
                    if makes_water || backup.is_some() {
                        // Hot water first (p. 674). Without a tank only on a day with hot water, and with one whenever the tank asks, also for nothing.
                        let tank = self.g.water.as_mut().and_then(|w| w.1.tank_mut());
                        let runs = tank.is_some() || a.water.iter().any(|w| w.1);
                        let y = if runs { n.hour(first_water.0, first_water.1, around, 1.0, |load| if season { load } else { 1.0 }) } else { Default::default() };
                        taken[1] = y.taken;
                        free = 1.0 - y.load;
                        match tank {
                            Some(tank) if backup.is_some() => tank.backup(y.given),
                            Some(tank) => out.electricity[1] += tank.end([y.given, 0.0, 0.0, 0.0]),
                            None => left = w_req - y.given,
                        }
                    }
                    if season && !left_out && free > 0.0 {
                        let y = n.hour(asks, self.theta, around, free, |_| free);
                        gives = y.given;
                        taken[0] = y.taken;
                    }
                    for ((sum, nr), wh) in out.network.iter_mut().zip(&mut out.network_nr).zip(taken) {
                        *sum += wh;
                        *nr += (1.0 - n.renewable) * wh;
                    }
                }
                Heater::Boiler(b) => {
                    let makes_water = makes_water || backup.is_some();
                    let y = b.hour(
                        &BoilerInput {
                            heats: self.g.heat.is_some(),
                            makes_water,
                            q_req_ecs: if makes_water { first_water.0 } else { 0.0 },
                            q_req_ch: asks,
                            theta_ecs: if makes_water { first_water.1 } else { 0.0 },
                            theta_ch: self.theta,
                            theta_amb: self.g.place.air(season, summer, o.theta_e),
                            aut_ch: season,
                            inside,
                            one_line: rules.boiler_electricity == BoilerElectricity::Closest,
                            loss_at_70: rules.wood_loss == WoodLoss::At70Degrees,
                        },
                        &mut self.boilers[k],
                    )?;
                    gives = y.q_fou_ch;
                    out.electricity[1] += y.w_ecs;
                    let fuel = if b.burns_wood() { &mut out.wood } else { &mut out.gas };
                    fuel[1] += y.fuel_ecs;
                    if !left_out {
                        out.electricity[0] += y.w_ch;
                        fuel[0] += y.fuel_ch;
                    }
                    // Reading fuel-at-rest-in-a-restart: nor do its losses for the rooms warm them.
                    out.inside += y.phi_vc - if left_out && rules.restart_losses == RestartLosses::TakenOff { y.phi_vc_ch } else { 0.0 };
                    if let (Some(_), Some(tank)) = (backup, self.g.water.as_mut().and_then(|w| w.1.tank_mut())) {
                        tank.backup(y.q_fou_ecs);
                    }
                    match &mut self.g.water {
                        Some((_, WaterBy::FirstBoiler(tank, ..))) if makes_water => out.electricity[1] += tank.end([y.q_fou_ecs, 0.0, 0.0, 0.0]),
                        Some((_, WaterBy::Direct(_))) if makes_water => left = w_req - y.q_fou_ecs,
                        _ => {}
                    }
                }
            }
            if let (Some(q), Some(buffer)) = (from_tank, &mut self.g.buffer) {
                out.electricity[0] += buffer.end(gives);
                self.year.cold_tank |= buffer.cold_week;
                gives = q;
            }
            given += gives;
            open = (open - gives).max(0.0);
        }
        self.heat.set(all, given);
        self.water.set(w_req, w_req - left);
        // §9.12.3.2.4.3 (p. 1140), `tank-that-keeps-a-loop-warm`: the calculation ends with an error if such a tank owes heat for more than 12 hours on end.
        if self.g.plate.is_some() {
            self.owing = if self.water.rest() > 0.0 { self.owing + 1 } else { 0 };
            if self.owing > 12 {
                return Err("TANK_OWES_HEAT: a tank with an exchanger beside it lacks heat for the hot water for more than 12 hours on end, and the method ends the calculation (p. 1140)".into());
            }
        }
        let y = &mut self.year;
        y.heat_asked += q;
        y.heat_given += given;
        y.water_asked += asked;
        y.water_given += self.water.given;
        y.hours_heat_missing += (season && self.heat.rest() > 0.0) as u32;
        y.hours_water_missing += (self.water.rest() > 0.0) as u32;
        // p. 1162: more than a week below 55 °C is a message.
        if let Some(tank) = self.g.water.as_ref().and_then(|w| w.1.tank()) {
            self.cold = if tank.last().now[3] < 55.0 { self.cold + 1 } else { 0 };
            y.cold_tank |= self.cold > 168;
        }
        Ok(out)
    }
}

/// Pipes with cold water to the coil of a ventilation unit.
#[derive(Clone, Debug)]
pub struct ColdCoil {
    pub system: usize,
    pub pipes: CoolingPipes,
}

/// What makes the cold.
#[derive(Clone, Debug)]
#[allow(clippy::large_enum_variant)]
pub enum ColdBy {
    /// A machine that gives its heat to outdoor air, or with a number to one of the sources of the building. With its nominal power, W, which only counts there.
    Machine(PumpUse, Option<usize>, f64),
    /// Substations of a cold network, W of all of them, and its renewable share (`district-network-substation`, pp. 935 to 940).
    Network { power: f64, renewable: f64 },
}

/// Pipes with cold water that several groups share, or one alone, with lengths of 0 if there are none.
#[derive(Clone, Debug)]
pub struct SharedCold {
    pub pipes: SharedPipes,
    pub pump: Pump,
    pub pump_power: f64,
    /// `id_raccord_reseau`: the groups cannot be shut off alone.
    pub always_connected: bool,
}

/// An hour of the shared pipes: the water at their start, Wh with their losses, the cold that they lose inside and the electricity of their pump.
#[derive(Clone, Copy, Debug, Default)]
pub struct SharedColdHour {
    pub water: Water,
    pub lost_inside: f64,
    pub pump: f64,
}

impl SharedCold {
    /// Components `cooling-pipes-between-groups` (pp. 593 to 602) and `losses-of-the-shared-cooling-pipes` (pp. 601 to 609). `nets`: the pipes in the groups with their water. The rooms around count with 26 °C.
    pub fn hour(&self, nets: &[(CoolingPipes, Water)], theta_e: f64) -> SharedColdHour {
        let q: f64 = nets.iter().map(|n| n.1.q).sum();
        if !nets.iter().any(|n| n.1.runs) {
            return SharedColdHour { water: Water { departure: 26.0, ret: 26.0, q, ..Default::default() }, ..Default::default() };
        }
        // Eq. 916: the coldest departure counts, also that of a network at rest.
        let departure = nets.iter().map(|n| n.1.departure).fold(f64::MAX, f64::min);
        let resid: f64 = nets.iter().map(|n| n.0.q_resid).sum();
        let asked: f64 = nets.iter().map(|n| n.1.q_eff).sum();
        let q_eff = asked.max(resid);
        let ret = (nets.iter().map(|n| n.1.q_eff * n.1.ret).sum::<f64>() + (resid - asked).max(0.0) * departure) / q_eff;
        let on = nets.iter().map(|n| n.1.mod_losses).fold(0.0, f64::max);
        let (p, mean) = (&self.pipes, (departure + ret) / 2.0);
        let lost_inside = on * p.u_inside * p.inside * (26.0 - mean).max(0.0);
        let lost_outside = on * p.u_outside * p.outside * (p.b * theta_e + (1.0 - p.b) * 26.0 - mean).max(0.0);
        let mod_pump = on * self.pump.share(q_eff / nets.iter().map(|n| n.0.q_nom).sum::<f64>());
        let pump = mod_pump * self.pump_power;
        SharedColdHour { water: Water { runs: true, q_eff, departure, ret, mod_losses: on, mod_pump, lost_inside, lost_outside, w_pump: pump, q: q + lost_inside + lost_outside }, lost_inside, pump }
    }
}

/// What cools with one machine. Alone it stands outdoors or loses nothing.
#[derive(Clone, Debug)]
pub struct Cooler {
    /// The rooms that it cools through pipes, with one network or several beside each other.
    pub rooms: Vec<SharedCold>,
    /// The generation whose first heat pump it is.
    pub with: Option<usize>,
    pub coils: Vec<ColdCoil>,
    /// Constant mean temperature of the water. `None` follows the pipes.
    pub constant: Option<f64>,
    pub by: ColdBy,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct CoolerYear {
    /// Wh.
    pub asked: f64,
    pub given: f64,
    pub hours_missing: u32,
}

impl Cooler {
    /// Lowest temperature of its water at design (Eq. 910, p. 600). `rooms`: the pipes in the groups.
    pub fn coldest(&self, rooms: &[CoolingPipes]) -> f64 {
        self.coils.iter().map(|c| c.pipes.coldest()).chain(rooms.iter().map(|p| p.coldest() + p.rise / 2.0)).fold(f64::MAX, f64::min)
    }
}

/// The mean temperature of the water in the coolers (Eqs. 1011 and 1013, p. 672). `new` and `all`: the cold asked in this hour, and with what was left over. `before`: the temperature of the hour before. `nets`: that of each network that runs.
pub fn temperature_of_the_cold(constant: Option<f64>, restart: bool, coldest: f64, (new, all): (f64, f64), before: f64, nets: impl Iterator<Item = f64>) -> f64 {
    if let Some(t) = constant {
        t
    } else if restart {
        coldest
    } else if new == 0.0 && all > 0.0 {
        before
    } else {
        nets.reduce(f64::max).unwrap_or(26.0)
    }
}

/// What is asked of a cooler in an hour: the water of its networks at their start, the season, and whether a group restarts.
#[derive(Clone, Debug, Default)]
pub struct ColdAsked {
    pub nets: Vec<Water>,
    pub season: bool,
    pub restart: bool,
}

/// What it does in an hour.
#[derive(Clone, Copy, Debug, Default)]
pub struct ColdHour {
    /// It was asked for cold, so that it gives no heat.
    pub asked: bool,
    /// It gave none, and by the rule for its rest that counts as heating.
    pub rests: bool,
    /// It is the machine of the heating, outside the season of that, so its power at rest counts with the cooling (p. 819).
    pub keeps_its_rest: bool,
    pub tau: f64,
    /// Heat into its source, W.
    pub into: f64,
}

/// A cooler during the year.
pub struct Cooling<'a> {
    rules: &'a Rules,
    pub c: &'a Cooler,
    pub year: CoolerYear,
    pub asks: ColdAsked,
    /// The season of its generation, if it cools rooms through pipes (Eq. 839, p. 554).
    pub season: bool,
    /// Wh of electricity in this hour, and of the network.
    pub used: [f64; 2],
    cold: Demand,
    theta: f64,
    coldest: f64,
}

impl<'a> Cooling<'a> {
    /// `rooms`: the pipes in the groups that it cools.
    pub fn new(rules: &'a Rules, c: &'a Cooler, rooms: &[CoolingPipes]) -> Self {
        Cooling { rules, c, year: CoolerYear::default(), asks: ColdAsked::default(), season: false, used: [0.0; 2], cold: Demand::default(), theta: 26.0, coldest: c.coldest(rooms) }
    }

    pub fn left_over(&self) -> bool {
        self.cold.rest() > 1e-9 * self.cold.asked
    }

    /// Components `demand-and-temperature-for-cooling` (pp. 664 to 673), `demand-on-a-machine-that-cools` (pp. 673 to 680) and that of the machine, with what stands in `asks`.
    /// `left`: the part of the hour after the hot water of the same machine. `warms`: that machine is in its heating season. A buffer tank that it keeps warm outside it does not count (p. 819, reading by-the-season of reversible-machine-at-rest).
    pub fn hour(&mut self, left: f64, warms: bool, theta_e: f64, sources: &mut [Source]) -> R<ColdHour> {
        let (rules, nets, season) = (self.rules, &self.asks.nets, self.asks.season);
        let q: f64 = nets.iter().map(|w| w.q).sum();
        let all = q + self.cold.rest();
        self.theta = temperature_of_the_cold(self.c.constant, self.asks.restart, self.coldest, (q, all), self.theta, nets.iter().filter(|w| w.runs).map(|w| (w.departure + w.ret) / 2.0));
        let asks = if season { all } else { 0.0 };
        let mut out = ColdHour { asked: asks > 0.0, ..Default::default() };
        let (given, used) = match &self.c.by {
            ColdBy::Machine(m, source, nominal) => {
                let am = source.map_or(theta_e, |s| sources[s].theta);
                let left = if rules.change_over == ChangeOver::AfterWater { left } else { 1.0 };
                let y = cool_in_an_hour(rules, &m.part, &m.limits, m.table.full_load(am, self.theta), am, self.theta, asks, season, left)?;
                out = ColdHour { rests: y.q_fou == 0.0 && rules.reversible_rest == ReversibleRest::ByHeat, keeps_its_rest: self.c.with.is_some() && season && !warms, tau: y.tau, into: y.q_fou + y.run, ..out };
                if let (Some(s), None) = (source, self.c.with) {
                    sources[*s].loads.push(Load { nominal: *nominal, does: [false, false, true], season: [false, season], left: 1.0, cooling: y.tau, asked_for_cold: out.asked, into: out.into, ..Default::default() });
                }
                // On a day with both seasons the power at rest of a machine for both counts as heating (reading rest-of-a-reversible-machine).
                let idle = if rules.reversible_rest == ReversibleRest::ByDemand { all == 0.0 } else { y.q_fou == 0.0 };
                (y.q_fou, [if self.c.with.is_some() && warms && idle { 0.0 } else { y.q_cons }, 0.0])
            }
            ColdBy::Network { power, .. } => (asks.min(*power), [0.0, asks.min(*power)]),
        };
        self.used = used;
        self.cold.set(all, given);
        self.year.asked += q;
        self.year.given += given;
        self.year.hours_missing += (season && self.cold.rest() > 0.0) as u32;
        Ok(out)
    }
}
