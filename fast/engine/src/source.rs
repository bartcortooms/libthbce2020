//! What stands under heat pumps that several groups share: the ground around probes, ground water with or without an exchanger, or soil with pipes for the refrigerant.
//! Also the air that the ventilation draws out of their rooms: `heat-pump-air-source` (p. 919) with `extract-fan` (pp. 406 to 408), and `heat-pump-extract-air-limit` (p. 929).
//! Components `ground-temperature-of-the-month` (p. 920), `heat-pump-ground-water-exchanger` (pp. 919 to 922), `heat-pump-water-source` (pp. 919 to 926), `heat-pump-soil-source` (pp. 933 and 934),
//! `heat-pump-source-pumps` (pp. 926 to 928) and `source-electricity-by-use` (p. 687). `ground.rs` has the ground below the heat pump of one home.

use crate::air_systems::AirSystem;
use crate::flat::{Reader, R};
use crate::ground::{bath, months, GroundPump};
use crate::heat_pump::{limited_by_air, Table};
use crate::room::C_A;
use crate::rules::*;
use crate::ventilation::rho_room;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Flows {
    Against,
    SideBySide,
    Crossed,
}

/// The exchanger between ground water and a second circuit, with the nominal flows of both in kg/s and the specific heat of the second fluid.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct GroundWaterExchanger {
    pub ground: f64,
    pub second: f64,
    pub heat: f64,
    pub ua: f64,
    pub flows: Flows,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum SourceKind {
    /// K for each W that goes in: the resistance of a metre over the length of all probes.
    Probes(f64),
    GroundWater,
    Exchanger(GroundWaterExchanger),
    /// Refrigerant in the soil, with the same number as for probes.
    Soil(f64),
    /// The air that ventilation systems draw out of the rooms, in `Source::air`.
    StaleAir,
}

/// The air of one ventilation system that only draws air out.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Drawn {
    /// Its place among all systems of the building.
    pub system: usize,
    /// m²·K/W around its ducts outside the heated volume, and `b` of the space there.
    pub r_ducts: f64,
    pub b: f64,
    /// W of its fan in an empty and in an occupied hour, and with stronger ventilation.
    pub fan: [f64; 3],
}

/// The stale air of several groups under one or several machines.
#[derive(Clone, Debug, PartialEq)]
pub struct StaleAirSource {
    pub of: Vec<Drawn>,
    /// `R_dim`: equal machines that share the air (Eq. 1453, p. 929), and the lowest temperature to which they may cool it, °C.
    pub machines: f64,
    pub lowest: f64,
    /// Only for the machine of sheet 16.6: it can add outdoor air, and whether it does in this hour.
    pub can_mix: bool,
    pub mixes: bool,
    /// kg/s in this hour.
    mass: f64,
}

/// Component `extract-air-heat-pump-source` (pp. 1458 and 1478 to 1480): the temperature in front of a machine that adds outdoor air until 350 m³/h pass, from -5 to 10 °C outdoors, both included. `None` if it adds none then.
/// `stale`: °C and kg/s of the extracted air. `density`: that of the rooms, the mean of several groups, kg/m³. More extracted air than that stays alone.
pub fn mixed_air(theta_e: f64, stale: (f64, f64), density: f64) -> Option<f64> {
    (-5.0..=10.0).contains(&theta_e).then(|| {
        let outdoors = (350.0 / 3600.0 * density - stale.1).max(0.0);
        (stale.0 * stale.1 + theta_e * outdoors) / (stale.1 + outdoors)
    })
}

/// What a system draws out in an hour: m³/h out of the rooms and through the fan, and W/K of the ducts, for each group with its air and moisture at the end of the hour before.
pub type DrawnHour = (f64, f64, f64, f64, f64);

impl StaleAirSource {
    /// Eqs. 647 to 654 (pp. 407 and 408) for all systems, whose air meets in front of the machines: °C and kg/s. `groups`: what each system draws out of its groups, with its fan in W.
    /// Without any flow the temperature is the mean of the rooms, and the limit of p. 929 is 0.
    pub fn hour<I: Iterator<Item = DrawnHour>>(systems: impl Iterator<Item = (Drawn, f64, I)>, theta_e: f64) -> (f64, f64) {
        let (mut mass, mut sum, mut heat, mut plain, mut n) = (0.0, 0.0, 0.0, 0.0, 0.0);
        for (d, fan, groups) in systems {
            let before = mass;
            for (spec, cond, h, theta_i, omega) in groups {
                plain += theta_i;
                n += 1.0;
                if cond > 0.0 {
                    let m = rho_room(theta_i, omega) * cond;
                    let around = (1.0 - d.b) * theta_i + d.b * theta_e;
                    let mixed = (spec * theta_i + (cond - spec) * around) / cond;
                    sum += m * (mixed - (mixed - around) * (1.0 - (-3600.0 * h / (C_A * m)).exp()));
                    mass += m;
                }
            }
            if mass > before {
                heat += 3600.0 * 0.8 * fan / C_A;
            }
        }
        if mass > 0.0 { ((sum + heat) / mass, mass / 3600.0) } else { (plain / n, 0.0) }
    }
}

/// What one machine did in an hour.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Load {
    /// Nominal power, W.
    pub nominal: f64,
    /// What the machine is for: heating, hot water, cooling.
    pub does: [bool; 3],
    /// The seasons of its generation for heating and cooling.
    pub season: [bool; 2],
    /// Load for hot water, the part of the hour that it left, and the loads for heating and cooling in that part.
    pub water: f64,
    pub left: f64,
    pub heating: f64,
    pub cooling: f64,
    pub asked_for_cold: bool,
    /// Heat into the source, W. Below 0 where the machine took it.
    pub into: f64,
}

impl Load {
    fn all(&self) -> f64 {
        self.water + self.left * self.cooling + self.left * self.heating
    }

    /// Component `source-electricity-by-use`, Eq. 1055 (p. 687): the parts of the electricity of its source for heating, hot water and cooling.
    pub fn parts(&self, always: bool) -> [f64; 3] {
        let [heats, washes, cools] = self.does;
        let [warm, cold] = self.season;
        let all = self.all();
        if self.asked_for_cold {
            [0.0, 0.0, 1.0]
        } else if all > 0.0 {
            [1.0 - self.water / all, self.water / all, 0.0]
        } else {
            let water_alone = washes && !heats && !cools;
            let water = water_alone || !warm && (always || heats && washes);
            [(warm && (heats || always && !water_alone)) as u8 as f64, water as u8 as f64, (!always && cools && cold && !washes && !(heats && warm)) as u8 as f64]
        }
    }
}

#[derive(Clone, Debug)]
pub struct Source {
    pub kind: SourceKind,
    months: [f64; 12],
    /// By how much its water cools in a machine that heats, and warms in one that cools, K.
    pub cools: f64,
    pub warms: f64,
    pub control: GroundPump,
    /// W of the pump in the ground, and of that between the exchanger and the machines.
    pub powers: [f64; 2],
    /// Heat of each machine in the hour before, W, and the load of all.
    before: Vec<f64>,
    load: f64,
    /// Water that left the machines for the exchanger.
    departure: f64,
    seasons: [bool; 2],
    started: bool,
    /// The temperature with which the tables of the machines are read in this hour.
    pub theta: f64,
    pub loads: Vec<Load>,
    /// Only for `SourceKind::StaleAir`.
    pub air: Option<StaleAirSource>,
}

const FIRST_DEPARTURE: f64 = 12.0;

/// Component `heat-pump-ground-water-exchanger`: the water that comes back to the machines, and that leaves them. `part`: of the nominal flows in the hour before. `into`: heat of the machines then, W.
pub fn through_the_exchanger(e: &GroundWaterExchanger, theta_b: f64, departure: f64, part: f64, into: f64) -> (f64, f64) {
    let (ground, second) = (e.ground * part * 4180.0, e.second * part * e.heat);
    let least = ground.min(second);
    if !(least > 0.0) {
        return (departure, departure);
    }
    let (c, nut) = (least / ground.max(second), e.ua / least);
    let epsilon = match e.flows {
        // Eqs. 1418 to 1421.
        Flows::Against if c == 1.0 => nut / (nut + 1.0),
        Flows::Against => (1.0 - (-nut * (1.0 - c)).exp()) / (1.0 - c * (-nut * (1.0 - c)).exp()),
        Flows::SideBySide => (1.0 - (-nut * (1.0 + c)).exp()) / (1.0 + c),
        Flows::Crossed => 1.0 / (1.0 / (1.0 - (-nut).exp()) + c / (1.0 - (-nut * c).exp()) - 1.0 / nut),
    };
    let back = departure + epsilon * (theta_b - departure) * (least / second);
    (back, back + into / second)
}

impl Source {
    pub fn new(kind: SourceKind, [coldest, warmest, month]: [f64; 3], [cools, warms]: [f64; 2], control: GroundPump, powers: [f64; 2]) -> R<Source> {
        let fits = match kind {
            SourceKind::Probes(r) | SourceKind::Soil(r) => r.is_finite() && r >= 0.0,
            SourceKind::GroundWater | SourceKind::StaleAir => true,
            SourceKind::Exchanger(e) => [e.ground, e.second, e.heat, e.ua].iter().all(|x| *x > 0.0),
        };
        if !(fits && warmest >= coldest && (1.0..=12.0).contains(&month) && [cools, warms, powers[0], powers[1]].iter().all(|x| *x >= 0.0)) {
            return Err("a source of heat pumps: the temperatures, the pipes, the exchanger or the pumps do not fit".into());
        }
        Ok(Source { kind, months: months(coldest, warmest, month), cools, warms, control, powers, before: Vec::new(), load: 0.0, departure: FIRST_DEPARTURE, seasons: [false; 2], started: false, theta: 0.0, loads: Vec::new(), air: None })
    }

    /// Stale air as a source. It has no pumps: what moves the air is the fan of the ventilation.
    pub fn of_air(of: Vec<Drawn>, machines: f64, lowest: f64) -> R<Source> {
        if of.is_empty() || !(machines >= 1.0) || of.iter().any(|d| !(d.r_ducts >= 0.0 && d.fan.iter().all(|w| *w >= 0.0))) {
            return Err("a source of heat pumps: stale air needs a ventilation system, 1 machine or more, and ducts and fans that are not below 0".into());
        }
        let air = Some(StaleAirSource { of, machines, lowest, can_mix: false, mixes: false, mass: 0.0 });
        Ok(Source { air, ..Source::new(SourceKind::StaleAir, [0.0, 0.0, 1.0], [0.0; 2], GroundPump::OnDemand, [0.0; 2])? })
    }

    /// The same for the machine of sheet 16.6 that can add outdoor air. Its flow of 350 m³/h is that of the one machine of a home.
    pub fn of_mixed_air(of: Vec<Drawn>, machines: f64, lowest: f64) -> R<Source> {
        if machines != 1.0 {
            return Err("a source of heat pumps: air that is mixed up to 350 m³/h is for one machine (p. 1479)".into());
        }
        let mut s = Source::of_air(of, machines, lowest)?;
        s.air.iter_mut().for_each(|a| a.can_mix = true);
        Ok(s)
    }

    /// The stale air of this hour, before `begin`. `system`: the first group of a system by its place, the system, and whether it is an occupied hour and one with stronger ventilation. `rooms`: the air and its moisture in each group at the end of the hour before.
    pub fn breathes<'s>(&mut self, theta_e: f64, rooms: &[(f64, f64)], system: impl Fn(usize) -> (usize, &'s AirSystem, bool, bool)) {
        let Some(air) = &mut self.air else { return };
        (self.theta, air.mass) = StaleAirSource::hour(
            air.of.iter().map(|d| {
                let (first, s, occupied, extra) = system(d.system);
                let groups = s.groups.iter().map(move |g| {
                    let ((spec, cond), (theta_i, omega)) = (g.extract.hour(occupied, extra), rooms[first + g.group]);
                    (spec, cond, g.extract.conductance(d.r_ducts), theta_i, omega)
                });
                (*d, if extra { d.fan[2] } else { d.fan[occupied as usize] }, groups)
            }),
            theta_e,
        );
        if air.can_mix {
            let drawn = air.of.iter().flat_map(|d| {
                let (first, s, ..) = system(d.system);
                // A group counts once, also with several sets of ducts.
                s.groups.iter().enumerate().filter(|(k, g)| *k == 0 || s.groups[k - 1].group != g.group).map(move |(_, g)| rooms[first + g.group])
            });
            let (sum, n) = drawn.fold((0.0, 0.0), |(sum, n), (theta_i, omega)| (sum + rho_room(theta_i, omega), n + 1.0));
            let mixture = mixed_air(theta_e, (self.theta, air.mass), sum / n);
            air.mixes = mixture.is_some();
            self.theta = mixture.unwrap_or(self.theta);
        }
    }

    /// Full load of a machine on it, with the limit of its stale air.
    #[inline]
    pub fn full_load(&self, table: &Table, aval: f64) -> (f64, f64) {
        let table = match (&self.air, &table.mixed) {
            (Some(a), Some(mixed)) if a.mixes => mixed,
            _ => table,
        };
        let full = table.full_load(self.theta, aval);
        match &self.air {
            Some(a) if table.limited => limited_by_air(full, (self.theta, a.mass / a.machines), a.lowest),
            _ => full,
        }
    }

    /// What the pumps move on average in an hour with this load, as a part of their nominal flow, and the power for it.
    pub fn runs(&self, load: f64) -> f64 {
        match self.control {
            GroundPump::Permanent => 1.0,
            _ if load == 0.0 => 0.0,
            GroundPump::OnDemand => 1.0,
            GroundPump::Variable => load.max(0.3),
        }
    }

    /// Begins an hour of a month from 1. `seasons`: those of the generations on it for heating and cooling.
    pub fn begin(&mut self, month: usize, seasons: [bool; 2]) -> R<()> {
        self.loads.clear();
        if self.air.is_some() {
            return Ok(());
        }
        let theta_b = self.months[month - 1];
        let into: f64 = self.before.iter().sum();
        let fluid = match &self.kind {
            SourceKind::Probes(r) | SourceKind::Soil(r) => theta_b + into * r,
            SourceKind::GroundWater | SourceKind::StaleAir => theta_b,
            SourceKind::Exchanger(e) => {
                // Note on p. 922: 12 °C and no heat of the hour before in the first hour of each season.
                let first = !self.started || seasons[0] && !self.seasons[0] || seasons[1] && !self.seasons[1];
                let (departure, into) = if first { (FIRST_DEPARTURE, 0.0) } else { (self.departure, into) };
                let (back, leaves) = through_the_exchanger(e, theta_b, departure, self.runs(self.load), into);
                self.departure = leaves;
                back
            }
        };
        (self.seasons, self.started) = (seasons, true);
        if !(-50.0..=100.0).contains(&fluid) {
            return Err("a source of heat pumps: its pipes are too short, or its flows too small, for the machines".into());
        }
        self.theta = match self.kind {
            SourceKind::Soil(_) => bath(fluid),
            // Eqs. 1427 and 1440: by the heat of all machines in the hour before.
            _ if into < 0.0 => fluid - self.cools / 2.0,
            _ if into > 0.0 => fluid + self.warms / 2.0,
            _ => fluid,
        };
        Ok(())
    }

    /// Ends the hour, with a load of every machine in `loads`, always in the same order. Wh of electricity of the pumps for heating, hot water and cooling.
    pub fn end(&mut self, rules: &Rules) -> [f64; 3] {
        let mut out = [0.0; 3];
        self.end_with(rules, |_, wh| out.iter_mut().zip(wh).for_each(|(sum, x)| *sum += x));
        out
    }

    /// The same, with the part of each machine to `each`, by its place in `loads`.
    pub fn end_with(&mut self, rules: &Rules, mut each: impl FnMut(usize, [f64; 3])) {
        if self.air.is_some() {
            return;
        }
        let nominal: f64 = self.loads.iter().map(|l| l.nominal).sum();
        // Eqs. 1441 and 1444 to 1448. In the soil no pump runs (Eq. 1465).
        self.load = self.loads.iter().map(|l| l.all() * l.nominal / nominal).sum();
        let all = if matches!(self.kind, SourceKind::Soil(_)) { 0.0 } else { (self.powers[0] + self.powers[1]) * self.runs(self.load) };
        let before: f64 = self.before.iter().map(|x| x.abs()).sum();
        for (k, l) in self.loads.iter().enumerate() {
            // Eq. 1452: by the heat of the hour before, or by power if there was none.
            let share = if before > 0.0 { self.before[k].abs() / before } else { l.nominal / nominal };
            each(k, l.parts(rules.ground_pump == GroundPumpHours::Always).map(|part| all * share * part));
        }
        self.before.clear();
        self.before.extend(self.loads.iter().map(|l| l.into));
    }

    /// Kind: 1 probes, 2 ground water that goes through the machines, 3 ground water with an exchanger, 4 soil with pipes for the refrigerant.
    /// Then the coldest and the warmest temperature of the ground in a year, °C, and the coldest month, 1 to 12.
    /// With 1 and 4 the resistance `R_b` of a metre, K·m/W, and the length of all pipes, m. With 1 to 3 how much the water cools in a machine that heats and warms in one that cools, K, 5 without better knowledge (p. 923);
    /// its pump: 0 in every hour of the season, 1 on demand, 2 on demand and following the load; and W of that pump.
    /// With 3 also W of the second pump, m³/h of ground water and of the second circuit, kg/m³ and J/(kg·K) of the fluid there, W/K of the exchanger, and how its flows run: 0 against each other, 1 side by side, 2 crossed.
    ///
    /// Kind 5, the air that the ventilation draws out of the groups, `heat-pump-air-source` (p. 919) and `extract-fan` (pp. 406 to 408), has other numbers behind it:
    /// - the list of its ventilation systems, whose air meets in front of the machines. Each has its number, counted through the systems of the whole building, and must only draw air out, without a unit; the thermal resistance around its ducts outside the heated volume, m²·K/W, and `b` of the
    ///   space there, 1 outdoors; W of its fan in an empty hour, in an occupied hour and with stronger ventilation. For homes the first two are both the mean of the week, `Pvent` of Eq. 641. A fan for several zones is given in each with its part. Its electricity stays where the systems have it. The flows, the leaks and the area of the ducts are those of
    ///   the system;
    /// - `R_dim`, how many equal machines share the air (Eq. 1453, p. 929), 1 if one table stands for all of them. With the kind 8 of the hot water, equal tanks with a machine each, it is their number;
    /// - the lowest temperature to which a machine may cool the air, `T_air_lim`, °C, -99 without one. Only a machine with a table from stale air to hot water (5) has this limit.
    ///
    /// Kind 6, the same air for the machine of sheet 16.6 that adds outdoor air to it (`extract-air-heat-pump-source`, pp. 1478 to 1480): the same numbers, with 1 for `R_dim`. The lowest temperature has no effect: the sheet has no such limit.
    /// From -5 to 10 °C outdoors 350 m³/h pass the machine, and what the rooms do not give comes from outdoors. Otherwise it gets the stale air alone. Only machines with the two tables of 7 stand on it. Its fans count in the kW of the tables.
    ///
    /// Machines of several generations may stand on it, and each gets all the air, as the reading air-for-several-uses says.
    pub(crate) fn read(r: &mut Reader) -> R<Source> {
        let kind = r.index(6)?;
        if kind > 4 {
            let of = r.many(1000, |r| Ok(Drawn { system: r.index(100_000)?, r_ducts: r.num()?, b: r.num()?, fan: r.list()? }))?;
            let (machines, lowest) = (r.index(100_000)? as f64, r.num()?);
            return if kind == 6 { Source::of_mixed_air(of, machines, lowest) } else { Source::of_air(of, machines, lowest) };
        }
        let year = r.list()?;
        let resistance = if kind == 1 || kind == 4 {
            let [r_b, length] = r.list()?;
            if length > 0.0 { r_b / length } else { f64::NAN }
        } else {
            0.0
        };
        if kind == 4 {
            return Source::new(SourceKind::Soil(resistance), year, [0.0; 2], GroundPump::OnDemand, [0.0; 2]);
        }
        let steps = r.list()?;
        let control = [GroundPump::Permanent, GroundPump::OnDemand, GroundPump::Variable][r.index(2)?];
        let power = r.num()?;
        match kind {
            1 => Source::new(SourceKind::Probes(resistance), year, steps, control, [power, 0.0]),
            2 => Source::new(SourceKind::GroundWater, year, steps, control, [power, 0.0]),
            3 => {
                let [second_power, ground, second, density, heat, ua] = r.list()?;
                let flows = [Flows::Against, Flows::SideBySide, Flows::Crossed][r.index(2)?];
                let e = GroundWaterExchanger { ground: ground * 1000.0 / 3600.0, second: second * density / 3600.0, heat, ua, flows };
                Source::new(SourceKind::Exchanger(e), year, steps, control, [power, second_power])
            }
            _ => Err("a source of heat pumps: its kind is a number from 1 to 6".into()),
        }
    }

    /// Whether machines with the tables of a family fit: 1 water in probes, 2 ground water, 3 refrigerant in the soil, and for stale air 4 that of outdoor air, 5 stale air to hot water, 6 that of sheet 16.6. 7 that of the same sheet for air that can be mixed with outdoor air.
    pub fn fits(&self, family: usize) -> bool {
        if let Some(a) = &self.air {
            return if a.can_mix { family == 7 } else { (4..=6).contains(&family) };
        }
        family == match self.kind {
            SourceKind::Probes(_) => 1,
            SourceKind::GroundWater | SourceKind::Exchanger(_) => 2,
            SourceKind::Soil(_) => 3,
            SourceKind::StaleAir => 4,
        }
    }
}
