//! Heaters that serve several groups, a generation (p. 653), with what stands between them and the groups. `flat_building_cep.rs` reads it.
//!
//! One hour in the order of YEAR.md: the shared pipes for heating (`pipes-between-groups`, `losses-of-the-shared-heating-pipes`, pp. 588 to 608), the shared
//! pipes for hot water (`hot-water-pipes-between-groups`, pp. 1078 to 1085), and then the generation (`generation-control`, `demand-on-one-of-several-heaters`,
//! `heat-of-several-heaters` and `temperature-of-a-generation`, pp. 653 to 681): the draws from the tank, its heater, and the heating with what hot water leaves.
//! The sheet of each heater is in `heat_pump.rs` and `boiler.rs`.

use crate::boiler::*;
use crate::flat_building_dh::{SharedPipes, UnitPipes};
use crate::heat_network::Substation;
use crate::heat_pump::*;
use crate::pipes::*;
use crate::plant::{Place, PumpUse};
use crate::rules::*;
use crate::tank::*;

type R<T> = Result<T, String>;

#[derive(Clone, Debug)]
#[allow(clippy::large_enum_variant)]
pub enum Heater {
    /// Electric, W.
    Joule(f64),
    Boiler(Boiler),
    /// A heat pump on outdoor air that warms the water of the heating.
    Pump(PumpUse),
    /// Substations of a heat network.
    Network(Substation),
}

/// How a generation heats rooms.
#[derive(Clone, Debug)]
pub struct SharedHeat {
    /// The groups and the pipes to them. Without shared pipes their lengths are 0.
    pub pipes: SharedPipes,
    pub pump: Pump,
    pub pump_power: f64,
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
}

/// An hour of shared hot water pipes, Wh and °C.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct LoopHour {
    /// Heat asked of the generation, and the temperature of the water that enters its tank.
    pub asks: f64,
    pub enters: f64,
    /// Heat lost inside the heated volume and outside.
    pub inside: f64,
    pub outside: f64,
    /// Electricity of a heater in the loop, and of its pumps or of the wire.
    pub heater: f64,
    pub distribution: f64,
}

impl Loop {
    /// Component `hot-water-pipes-between-groups` for groups that ask for `q` Wh. `departure`: the warmest water of its groups. `on`: hot water is on in one of them.
    pub fn hour(&self, q: f64, departure: f64, on: bool, o: &Outside) -> LoopHour {
        let mut y = LoopHour { asks: q, enters: o.theta_cw, ..Default::default() };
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
                    let (cold, back) = (q / (departure - o.theta_cw), all / 5.0);
                    y.enters = (cold * o.theta_cw + back * (departure - 5.0)) / (cold + back);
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
    OwnPump(Tank, Exchanger, PumpUse),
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
    pub water: Option<(Loop, WaterBy)>,
    /// One after the other, or all together, each with its part of the nominal power.
    pub in_turn: bool,
    /// With their nominal power, W.
    pub heaters: Vec<(Heater, f64)>,
}

impl Generation {
    /// Every group that it serves, once. `coils`: those behind ventilation units.
    pub fn groups(&self, coils: &[usize]) -> Vec<usize> {
        let mut l: Vec<usize> = self.heat.iter().flat_map(|h| &h.pipes.groups).chain(self.water.iter().flat_map(|w| &w.0.groups)).chain(coils).copied().collect();
        l.sort_unstable();
        l.dedup();
        l
    }
}

/// What the groups say in an hour.
#[derive(Clone, Debug, Default)]
pub struct Asking {
    /// Water of the heating pipes of each group, in the order of `SharedHeat`.
    pub nets: Vec<Water>,
    /// The water to each ventilation unit.
    pub coils: Vec<Water>,
    /// Heat for hot water of all groups with the losses in their pipes, Wh, and whether hot water is on in one of them.
    pub water: f64,
    pub on: bool,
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

/// Wh of an hour.
#[derive(Clone, Copy, Debug, Default)]
pub struct GenerationHour {
    /// Electricity for heating and hot water, gas for both, and electricity for distribution.
    pub electricity: [f64; 2],
    pub gas: [f64; 2],
    /// Heat of a network for both, and that of it which is not renewable.
    pub network: [f64; 2],
    pub network_nr: f64,
    pub distribution: f64,
    /// Heat asked of the generation for the pipes of the groups, with the losses of the shared pipes.
    pub heat: f64,
    /// Lost inside the heated volume: by the shared heating pipes, the loop, and the heaters with their tank.
    pub inside: [f64; 3],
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
    pub g: Generation,
    pub year: GenerationYear,
    /// Highest temperature of its heating water at design, flows at design and at least, and the warmest hot water of its groups.
    theta_max: f64,
    q_nom: f64,
    q_resid: f64,
    theta_taps: f64,
    heat: Demand,
    water: Demand,
    theta: f64,
    boilers: Vec<BoilerState>,
    cold: u32,
}

impl<'a> Running<'a> {
    /// `nets`: the pipes of its groups. `theta_taps`: the warmest hot water of its groups, °C.
    pub fn new(rules: &'a Rules, g: &Generation, nets: &[HeatingPipes], theta_taps: f64) -> Self {
        Running {
            rules,
            year: GenerationYear::default(),
            // Eq. 949: for a ventilation unit the departure counts, and not the mean.
            theta_max: nets.iter().map(HeatingPipes::theta_max).chain(g.heat.iter().flat_map(|h| &h.coils).map(|c| c.pipes.theta_max() + c.pipes.drop / 2.0)).fold(f64::MIN, f64::max),
            q_nom: nets.iter().map(|n| n.q_nom).sum(),
            q_resid: nets.iter().map(|n| n.q_resid).sum(),
            theta_taps,
            heat: Demand::default(),
            water: Demand::default(),
            theta: 50.0,
            boilers: vec![BoilerState::default(); g.heaters.len()],
            cold: 0,
            g: g.clone(),
        }
    }

    /// Heat was left over in the hour before, for `active-flows-of-an-air-handling-unit`.
    pub fn left_over(&self) -> bool {
        self.heat.rest() > 1e-9 * self.heat.asked
    }

    /// Heat of a tank in the hour before the first, Wh inside, by the rule `recovered-losses.before-the-first-hour`.
    pub fn before(&self, theta_e: f64) -> f64 {
        match self.g.water.as_ref().and_then(|w| w.1.tank()) {
            Some(tank) if self.rules.recovery_start == RecoveryStart::Tank && self.g.place.is_inside() => tank.ua * (tank.now[0] - self.g.place.air(self.g.heat.is_some(), false, theta_e)),
            _ => 0.0,
        }
    }

    pub fn hour(&mut self, a: &Asking, o: &Outside) -> R<GenerationHour> {
        let rules = self.rules;
        let mut out = GenerationHour::default();
        let season = a.season && self.g.heat.is_some();
        let inside = self.g.place.is_inside();
        self.year.hours_of_season += season as u32;

        // The shared pipes for heating.
        let (mut q, mut mean) = (0.0, 20.0);
        if let Some(h) = &self.g.heat {
            (q, mean) = shared_pipes(&a.nets, self.q_resid);
            // Eq. 907: nothing flows in the shared pipes while all networks stand still.
            if a.nets.iter().any(|w| w.runs) {
                let on = a.nets.iter().map(|w| w.mod_losses).fold(0.0, f64::max);
                let (lost, outside) = h.pipes.losses(on, mean, o.theta_e);
                q += lost + outside;
                out.inside[0] = lost;
                out.distribution += h.pump_power * on * h.pump.share(a.nets.iter().map(|w| w.q_eff).sum::<f64>().max(self.q_resid) / self.q_nom);
            }
        }
        out.heat = q;
        for w in &a.coils {
            // Eq. 1010: the warmest network counts.
            q += w.q;
            mean = mean.max((w.departure + w.ret) / 2.0);
        }

        // The shared pipes for hot water, and what they ask of the generation.
        let (mut asked, mut enters) = (0.0, o.theta_cw);
        if let Some((l, _)) = &self.g.water {
            let y = l.hour(a.water, self.theta_taps, a.on, o);
            (asked, enters) = (y.asks, y.enters);
            out.inside[1] = y.inside;
            // The heater in the loop belongs to the generation (p. 687).
            out.electricity[1] += y.heater;
            out.distribution += y.distribution;
        }
        let w_req = asked + self.water.rest();
        let (mut left, mut tank_heat) = (0.0, 0.0);
        let own_pump = matches!(self.g.water, Some((_, WaterBy::OwnPump(..))));
        if let Some(tank) = self.g.water.as_mut().and_then(|w| w.1.tank_mut()) {
            let around = self.g.place.air(season || own_pump && rules.tank_room == TankRoom::Closest, false, o.theta_e);
            let lost = tank.begin(around);
            self.year.tank_lost += lost;
            if inside {
                out.inside[2] += lost;
            }
            left = tank.draw(rules, w_req, 3, 0, tank.data.departure.max(self.theta_taps), enters);
            tank_heat = tank.asked(rules, o.hleg_deb);
        }

        // The heaters for hot water. The boiler and the heat network come with the heating below.
        let mut free = 1.0;
        let mut first_water = (0.0, 0.0);
        if let Some((_, by)) = &mut self.g.water {
            match by {
                WaterBy::Element(tank, power) => {
                    let q = tank_heat.min(*power);
                    out.electricity[1] += q + tank.end([q, 0.0, 0.0, 0.0]);
                }
                WaterBy::OwnPump(tank, exchanger, m) => {
                    let t = tank.at_exchanger(exchanger.zone, exchanger.height);
                    let aval = if tank_heat > 0.0 { exchanger.water(rules, t, tank_heat, m.table.full_load(o.theta_e, t).1, tank.data.litres) } else { t };
                    let m = in_an_hour(rules, &m.part, &m.limits, m.table.full_load(o.theta_e, aval), o.theta_e, aval, tank_heat, true, 1.0)?;
                    out.electricity[1] += m.q_cons + tank.end([m.q_fou, 0.0, 0.0, 0.0]);
                }
                WaterBy::Instant(power) => {
                    let q = w_req.min(*power);
                    left = w_req - q;
                    out.electricity[1] += q;
                }
                WaterBy::FirstPump(tank, exchanger, table, limits) => {
                    let Some((Heater::Pump(first), _)) = self.g.heaters.first() else { return Err("building: the first heater has no heat pump".into()) };
                    let t = tank.at_exchanger(exchanger.zone, exchanger.height);
                    let aval = if tank_heat > 0.0 { exchanger.water(rules, t, tank_heat, table.full_load(o.theta_e, t).1, tank.data.litres) } else { t };
                    let m = hot_water_first(first.part.w_aux, limits, table.full_load(o.theta_e, aval), o.theta_e, aval, tank_heat, season);
                    free = 1.0 - m.tau;
                    out.electricity[1] += m.q_cons + tank.end([m.q_fou, 0.0, 0.0, 0.0]);
                }
                WaterBy::FirstBoiler(tank, exchanger, power) => {
                    let t = tank.at_exchanger(exchanger.zone, exchanger.height);
                    first_water = (tank_heat, exchanger.water(rules, t, tank_heat, *power, tank.data.litres));
                }
                WaterBy::Direct(theta) => first_water = (w_req, *theta),
            }
        }

        // The heating: what is asked, at which temperature, and each heater in its turn.
        let mut rest = self.heat.rest();
        if !season && rules.waiting_demand == WaitingDemand::Dropped {
            rest = 0.0;
        }
        let all = q + rest;
        if let Some(h) = &self.g.heat {
            self.theta = generation_temperature(h.constant, a.restart, self.theta_max, q, all, mean, self.theta);
        }
        let n = self.g.heaters.len();
        let power: f64 = self.g.heaters.iter().map(|h| h.1).sum();
        let mut open = if season { all } else { 0.0 };
        let mut given = 0.0;
        for (k, (heater, nominal)) in self.g.heaters.iter().enumerate() {
            // The last heater of a cascade, or the only one, does not count in a restart.
            let left_out = self.g.in_turn && a.restart && season && k + 1 == n && (n > 1 || rules.single_restart == SingleRestart::AsPrinted);
            let mut asks = if self.g.in_turn { open } else if season { all * nominal / power } else { 0.0 };
            if left_out {
                self.year.restarts += 1;
                asks = 0.0;
            }
            let free = if k == 0 { free } else { 1.0 };
            let mut gives = 0.0;
            let makes_water = k == 0 && matches!(self.g.water, Some((_, WaterBy::FirstBoiler(..) | WaterBy::Direct(_))));
            match heater {
                Heater::Joule(w) => {
                    gives = asks.min(*w);
                    out.electricity[0] += gives;
                }
                Heater::Pump(m) => {
                    if !left_out && free > 0.0 {
                        let m = in_an_hour(rules, &m.part, &m.limits, m.table.full_load(o.theta_e, self.theta), o.theta_e, self.theta, asks, season, free)?;
                        gives = m.q_fou;
                        out.electricity[0] += m.q_cons;
                    }
                }
                Heater::Network(n) => {
                    let around = self.g.place.air(season, false, o.theta_e);
                    let mut free = free;
                    let mut taken = [0.0; 2];
                    if makes_water {
                        // Hot water first (p. 674). Without a tank only on a day with hot water, and with one whenever the tank asks, also for nothing.
                        let tank = self.g.water.as_mut().and_then(|w| w.1.tank_mut());
                        let runs = tank.is_some() || a.on;
                        let y = if runs { n.hour(first_water.0, first_water.1, around, 1.0, |load| if season { load } else { 1.0 }) } else { Default::default() };
                        taken[1] = y.taken;
                        free = 1.0 - y.load;
                        match tank {
                            Some(tank) => out.electricity[1] += tank.end([y.given, 0.0, 0.0, 0.0]),
                            None => left = w_req - y.given,
                        }
                    }
                    if season && !left_out && free > 0.0 {
                        let y = n.hour(asks, self.theta, around, free, |_| free);
                        gives = y.given;
                        taken[0] = y.taken;
                    }
                    for (sum, wh) in out.network.iter_mut().zip(taken) {
                        *sum += wh;
                        out.network_nr += (1.0 - n.renewable) * wh;
                    }
                }
                Heater::Boiler(b) => {
                    let y = b.hour(
                        &BoilerInput {
                            heats: self.g.heat.is_some(),
                            makes_water,
                            q_req_ecs: if makes_water { first_water.0 } else { 0.0 },
                            q_req_ch: asks,
                            theta_ecs: if makes_water { first_water.1 } else { 0.0 },
                            theta_ch: self.theta,
                            theta_amb: self.g.place.air(season, false, o.theta_e),
                            aut_ch: season,
                            inside,
                            full_load: rules.summer_boiler == SummerBoiler::Closest,
                            one_line: rules.boiler_electricity == BoilerElectricity::Closest,
                        },
                        &mut self.boilers[k],
                    )?;
                    gives = y.q_fou_ch;
                    out.electricity[1] += y.w_ecs;
                    out.gas[1] += y.fuel_ecs;
                    if !left_out {
                        out.electricity[0] += y.w_ch;
                        out.gas[0] += y.fuel_ch;
                    }
                    // Reading fuel-at-rest-in-a-restart: nor do its losses for the rooms warm them.
                    out.inside[2] += y.phi_vc - if left_out && rules.restart_losses == RestartLosses::TakenOff { y.phi_vc_ch } else { 0.0 };
                    match &mut self.g.water {
                        Some((_, WaterBy::FirstBoiler(tank, ..))) if k == 0 => out.electricity[1] += tank.end([y.q_fou_ecs, 0.0, 0.0, 0.0]),
                        Some((_, WaterBy::Direct(_))) if k == 0 => left = w_req - y.q_fou_ecs,
                        _ => {}
                    }
                }
            }
            given += gives;
            open = (open - gives).max(0.0);
        }
        self.heat.set(all, given);
        self.water.set(w_req, w_req - left);
        let y = &mut self.year;
        y.heat_asked += q;
        y.heat_given += given;
        y.water_asked += asked;
        y.water_given += self.water.given;
        y.hours_heat_missing += (season && self.heat.rest() > 0.0) as u32;
        y.hours_water_missing += (self.water.rest() > 0.0) as u32;
        // p. 1162: more than a week below 55 °C is a message.
        if let Some(tank) = self.g.water.as_ref().and_then(|w| w.1.tank()) {
            self.cold = if tank.now[3] < 55.0 { self.cold + 1 } else { 0 };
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
    /// A machine that gives its heat to outdoor air.
    Machine(PumpUse),
    /// Substations of a cold network, W of all of them, and its renewable share (`district-network-substation`, pp. 935 to 940).
    Network { power: f64, renewable: f64 },
}

/// A generation that only cools, with one machine. It stands outdoors or loses nothing.
#[derive(Clone, Debug)]
pub struct Cooler {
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
    /// Lowest temperature of its water at design.
    pub fn coldest(&self) -> f64 {
        self.coils.iter().map(|c| c.pipes.coldest()).fold(f64::MAX, f64::min)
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

/// A cooler during the year.
pub struct Cooling<'a> {
    rules: &'a Rules,
    pub c: &'a Cooler,
    pub year: CoolerYear,
    cold: Demand,
    theta: f64,
}

impl<'a> Cooling<'a> {
    pub fn new(rules: &'a Rules, c: &'a Cooler) -> Self {
        Cooling { rules, c, year: CoolerYear::default(), cold: Demand::default(), theta: 26.0 }
    }

    pub fn left_over(&self) -> bool {
        self.cold.rest() > 1e-9 * self.cold.asked
    }

    /// Components `demand-and-temperature-for-cooling` (pp. 664 to 673), `demand-on-a-machine-that-cools` (pp. 673 to 680) and that of the machine: Wh of electricity, and of the network.
    pub fn hour(&mut self, nets: &[Water], season: bool, restart: bool, theta_e: f64) -> R<(f64, f64)> {
        let q: f64 = nets.iter().map(|w| w.q).sum();
        let all = q + self.cold.rest();
        self.theta = temperature_of_the_cold(self.c.constant, restart, self.c.coldest(), (q, all), self.theta, nets.iter().filter(|w| w.runs).map(|w| (w.departure + w.ret) / 2.0));
        let asks = if season { all } else { 0.0 };
        let (given, used) = match &self.c.by {
            ColdBy::Machine(m) => {
                let y = in_an_hour(self.rules, &m.part, &m.limits, m.table.full_load(theta_e, self.theta), theta_e, self.theta, asks, season, 1.0)?;
                (y.q_fou, (y.q_cons, 0.0))
            }
            ColdBy::Network { power, .. } => (asks.min(*power), (0.0, asks.min(*power))),
        };
        self.cold.set(all, given);
        self.year.asked += q;
        self.year.given += given;
        self.year.hours_missing += (season && self.cold.rest() > 0.0) as u32;
        Ok(used)
    }
}
