//! The equipment of a house in the energy use (Th-C) and the summer comfort (Th-D), in the order of
//! YEAR.md, "The year of energy use". One hour of ventilation, heating and hot water.

use crate::air::{density, dry_air};
use crate::balanced::Balanced;
use crate::boiler::*;
use crate::buffer::Buffer;
use crate::calendar::Hour;
use crate::climate::Climate;
use crate::computers::Computers;
use crate::emitters::*;
use crate::gas_water::*;
use crate::ground::{Ground, GroundLoad};
use crate::heat_pump::*;
use crate::pipes::*;
use crate::solar_water::SolarWater;
use crate::rules::*;
use crate::schedule::Schedule;
use crate::seasons::Calc;
use crate::tank::*;
use crate::ventilation::*;
use crate::year::*;
use crate::room::{extreme, HourBalance};

/// Where a heater stands. The factor is that of the space around it, 1 outdoors.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Place {
    Inside,
    Outside(f64),
}

impl Place {
    /// Component `air-around-the-generation`, p. 670.
    #[inline]
    pub fn air(self, heating_season: bool, cooling_season: bool, theta_e: f64) -> f64 {
        let inside = match (heating_season, cooling_season) {
            (true, false) => 20.0,
            (false, true) => 26.0,
            _ => 23.0,
        };
        match self {
            Place::Inside => inside,
            Place::Outside(b) => b * theta_e + (1.0 - b) * inside,
        }
    }
    pub(crate) fn is_inside(self) -> bool {
        self == Place::Inside
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct PumpUse {
    pub table: Table,
    pub part: PartLoad,
    pub limits: UseLimits,
    /// Power of fans that push the outdoor air through ducts, W.
    pub duct_fan: f64,
}

/// An air conditioner for all rooms, on outdoor air.
#[derive(Clone, Debug)]
pub struct Cooling {
    pub machine: PumpUse,
    /// The machine also heats: the heat pump of the first heating system. It never does both in one hour.
    pub reversible: bool,
    pub clock: CoolingClock,
    /// Cooling setpoint in normal occupation, °C.
    pub theta_iifr_plus: f64,
}

#[derive(Clone, Debug)]
pub enum HeatSource {
    /// Electric heaters, W in all.
    Joule(f64),
    /// Component `wood-stove`, pp. 744 to 747: W at full power, Wh of wood for each Wh of heat, and W of its fan at full power.
    Stove { power: f64, wood: f64, fan: f64 },
    /// Electric radiators with computers in them.
    Computers(Computers),
    Pump(PumpUse),
    Boiler,
}

#[derive(Clone, Debug)]
pub struct HeatingSystem {
    /// Electric heater that gives what the heat pump could not, W.
    pub backup: Option<f64>,
    /// The boiler of the house gives what the heat pump could not, and may be the second heater of its tank.
    pub then_boiler: bool,
    /// Places of its emitters in the list of the house.
    pub emitters: Vec<usize>,
    /// Networks of pipes, each with the places of its emitters. Empty for heaters without water.
    pub nets: Vec<(HeatingPipes, Vec<usize>)>,
    /// Constant mean water temperature of the heater, or `None` if it follows the networks.
    pub constant: Option<f64>,
    pub source: HeatSource,
}

/// The stale air of the ventilation as the source of a heat pump.
#[derive(Clone, Debug)]
pub struct StaleAir {
    pub flows: ExtractFlows,
    /// Resistance of the ducts outside the heated volume, m²·K/W, and how cold it is around them: 1 outdoors.
    pub r_ducts: f64,
    pub b: f64,
    /// The machine does not cool the air below this temperature, °C.
    pub lowest: f64,
}

#[derive(Clone, Debug)]
pub enum WaterSource {
    Element { tank: Tank, power: f64 },
    /// A heat pump water heater of its own.
    Pump { tank: Tank, exchanger: Exchanger, machine: PumpUse, stale: Option<StaleAir> },
    /// The heat pump of the first heating system. `table` is that for hot water.
    /// `counted`: how many times the time of the hot water is taken from the heating. 1 in the text (Eq. 1293).
    HeatingPump { tank: Tank, exchanger: Exchanger, table: Table, limits: UseLimits, counted: f64 },
    BoilerTank { tank: Tank, exchanger: Exchanger },
    /// The boiler heats the water while it is drawn, with water of this mean temperature.
    BoilerDirect { theta: f64 },
    /// An electric heater without a tank.
    Instant(f64),
    /// A gas heater without a tank that stands alone.
    Gas(GasHeater),
    /// Collectors that warm a tank, with an electric element in it.
    Solar(SolarWater),
}

/// The equipment, ready for the year.
#[derive(Clone, Debug)]
pub struct Equipment {
    pub flows: ExtractFlows,
    /// Air also blown in, in place of `flows`.
    pub balanced: Option<Balanced>,
    /// Shares and heat asked for 1 W to the rooms of each emitter.
    pub shares: Vec<f64>,
    pub asked: Vec<f64>,
    pub systems: Vec<HeatingSystem>,
    pub cooling: Option<Cooling>,
    /// A tank of heating water between the heater of the first heating system and its pipes, and where it stands.
    pub buffer: Option<(Buffer, Place)>,
    /// The ground below the heat pump of the first heating system. Without it that machine stands on the outdoor air.
    pub ground: Option<Ground>,
    pub boiler: Option<Boiler>,
    /// Nominal power of the boiler, W.
    pub boiler_power: f64,
    pub boiler_place: Place,
    pub water: WaterSource,
    pub water_place: Place,
    /// Litres of water at 40 °C a week, after and before the correction for the taps.
    pub litres: f64,
    pub litres_gross: f64,
    pub taps: TapLosses,
    pub programmer: Programmer,
    pub theta_iich_plus: f64,
    /// What a library checkpoint holds before the first hour: whether the losses of the tank come on top, heat to the air and to the surfaces, W,
    /// and the temperature of the water of the heating, °C. `None` takes the first values of the specification.
    pub first: Option<(bool, [f64; 3])>,
    /// Outdoor temperature of the coldest day for the restart, °C. `None` takes that of the climate.
    pub restart_base: Option<f64>,
    /// Outdoor temperature of the coldest day for the water of the heating, °C. `None` takes that of the climate.
    pub coldest: Option<f64>,
}

impl WaterSource {
    /// Gives the tank the heat of the boiler, Wh. Without a tank it answers that heat, and then what an electric heater in the tank adds.
    fn of_the_boiler(&mut self, q: f64) -> (Option<f64>, f64) {
        match self {
            WaterSource::BoilerTank { tank, .. } => return (None, tank.end([q, 0.0, 0.0, 0.0])),
            WaterSource::HeatingPump { tank, .. } | WaterSource::Pump { tank, .. } if tank.backup_asks().is_some() => tank.backup(q),
            WaterSource::BoilerDirect { .. } => return (Some(q), 0.0),
            _ => {}
        }
        (None, 0.0)
    }
}

impl Equipment {
    /// Its boiler heats the rooms, alone or behind a heat pump.
    pub fn boiler_heats(&self) -> bool {
        self.systems.iter().any(|s| s.then_boiler || matches!(s.source, HeatSource::Boiler))
    }
    /// What a boiler that is the second heater of a tank is asked for there, behind a heat pump for that tank: Wh, and the temperature of its water (step 4, p. 1161).
    fn backup_water(&self, rules: &Rules, b: &Boiler) -> Option<(f64, f64)> {
        let (WaterSource::HeatingPump { tank, .. } | WaterSource::Pump { tank, .. }) = &self.water else { return None };
        tank.backup_asks().map(|x| (x.q, if x.q > 0.0 { x.exchanger.water(rules, x.meets, x.q, b.power(), x.litres) } else { x.meets }))
    }
    /// The heaters of a tank are those of the rooms, or one of them is: one generation makes both, as a cascade, and its season is that of the rooms.
    fn water_with_the_rooms(&self) -> bool {
        match &self.water {
            WaterSource::HeatingPump { .. } | WaterSource::BoilerTank { .. } => true,
            WaterSource::Pump { tank, .. } => tank.backup_asks().is_some() && self.boiler_heats(),
            _ => false,
        }
    }
    /// The boiler, that of the hot water too.
    fn wood_boiler(&self) -> bool {
        self.boiler.as_ref().is_some_and(Boiler::burns_wood)
    }
    /// Some of its heaters are radiators with computers, which a zone with cooling cannot have (p. 1663).
    pub fn has_computers(&self) -> bool {
        self.systems.iter().any(|s| matches!(s.source, HeatSource::Computers(_)))
    }
    /// The fuel of its heating, and that of its hot water, is wood and not gas.
    pub fn burns_wood(&self) -> [bool; 2] {
        let by_the_boiler = match &self.water {
            WaterSource::BoilerTank { .. } | WaterSource::BoilerDirect { .. } => true,
            WaterSource::HeatingPump { tank, .. } | WaterSource::Pump { tank, .. } => tank.backup_asks().is_some(),
            _ => false,
        };
        let stove = self.systems.iter().any(|s| matches!(s.source, HeatSource::Stove { .. }));
        [stove || self.wood_boiler(), self.wood_boiler() && by_the_boiler]
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct MonthUse {
    /// Electricity for cooling, Wh.
    pub fr: f64,
    /// Electricity, then fuel, Wh.
    pub ch: [f64; 2],
    pub ecs: [f64; 2],
    pub fans: f64,
    pub pumps: f64,
    /// Need for hot water before the correction of the taps.
    pub b_ecs: f64,
}

/// Checks of the year that a caller may show.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Counts {
    pub heat_asked: f64,
    pub heat_given: f64,
    pub hours_heat_missing: u32,
    pub hours_water_missing: u32,
    pub tank_lost: f64,
    pub water_asked: f64,
    pub water_given: f64,
    pub restarts: u32,
    /// With water in the pipes that `room::extreme` names.
    pub hours_extreme: u32,
}

#[derive(Clone, Copy, Debug, Default)]
struct Demand {
    ar: f64,
    fou: f64,
    theta: f64,
}

pub struct HousePlant<'a> {
    pub rules: &'a Rules,
    pub calc: Calc,
    pub hours: &'a [Hour],
    pub schedule: &'a Schedule,
    pub climate: &'a Climate,
    pub e: &'a mut Equipment,
    pub months: [MonthUse; 12],
    pub counts: Counts,
    demands: Vec<Demand>,
    cold: Demand,
    again_fr: f64,
    water: Demand,
    /// What the heat counts for that its tank and heaters lose in the heated volume: a share by floor of the losses of several tanks (Eqs. 988 and 2362), and not only of its own. 1 as a rule.
    pub warms: f64,
    /// The same of its hot water without these losses, in the hour calculated last.
    pub(crate) q_w_before: f64,
    /// Heat for the hot water of this hour with the losses in its pipes, Wh.
    pub q_2nd: f64,
    boiler: BoilerState,
    gas: GasHeaterState,
    again: f64,
    nets: Vec<Water>,
    rho_q: f64,
    /// Air temperature and moisture of the rooms at the end of the hour before.
    rooms: (f64, f64),
    /// Electricity of the ventilation in this hour, Wh.
    fans: f64,
}

#[inline]
fn settle(x: f64) -> f64 {
    if x.abs() <= 1e-9 { 0.0 } else { x }
}

/// An hour of the boiler, `combustion-boiler`, with what it uses. `water`: Wh for hot water and the temperature for it, if it makes any. `when`: the heating
/// season, whether it does not count for the rooms because of a restart, and the outdoor temperature. Also gives its heat to the rooms around it.
#[allow(clippy::too_many_arguments)]
fn run_boiler(rules: &Rules, b: &Boiler, e: &Equipment, state: &mut BoilerState, heats: bool, water: Option<(f64, f64)>, req: f64, aval: f64, when: (bool, bool, f64), month: &mut MonthUse) -> Result<(BoilerHour, f64), String> {
    let (season, left_out, theta_e) = when;
    let (q_req_ecs, theta_ecs) = water.unwrap_or_default();
    let i = BoilerInput {
        heats,
        makes_water: water.is_some(),
        q_req_ecs,
        q_req_ch: req,
        theta_ecs,
        theta_ch: aval,
        theta_amb: e.boiler_place.air(season, false, theta_e),
        aut_ch: season,
        inside: e.boiler_place.is_inside(),
        one_line: rules.boiler_electricity == BoilerElectricity::Closest,
        loss_at_70: rules.wood_loss == WoodLoss::At70Degrees,
    };
    let o = b.hour(&i, state)?;
    // What the boiler uses for the rooms in an hour of a restart does not count either.
    if !left_out {
        month.ch[0] += o.w_ch;
        month.ch[1] += o.fuel_ch;
    }
    month.ecs[0] += o.w_ecs;
    month.ecs[1] += o.fuel_ecs;
    // Reading fuel-at-rest-in-a-restart: nor do its losses for them warm the rooms.
    let lost = o.phi_vc - if left_out && rules.restart_losses == RestartLosses::TakenOff { o.phi_vc_ch } else { 0.0 };
    Ok((o, lost))
}

impl<'a> HousePlant<'a> {
    /// `homes`: it serves homes, the uses 1 and 2. Some rules for boilers hold only there.
    #[allow(clippy::too_many_arguments)]
    pub fn new(rules: &'a Rules, calc: Calc, homes: bool, hours: &'a [Hour], schedule: &'a Schedule, climate: &'a Climate, e: &'a mut Equipment) -> Self {
        let (n, water) = (e.systems.len(), e.first.map_or(50.0, |f| f.1[2]));
        if calc == Calc::ThC {
            if rules.draw_steps == DrawSteps::Closest {
                if let WaterSource::Element { tank, .. } | WaterSource::HeatingPump { tank, .. } | WaterSource::Pump { tank, .. } | WaterSource::BoilerTank { tank, .. } = &mut e.water {
                    tank.in_steps_of_the_second();
                }
            }
        }
        let behind_a_pump = e.systems.iter().any(|s| s.then_boiler) || matches!(&e.water, WaterSource::HeatingPump { tank, .. } | WaterSource::Pump { tank, .. } if tank.backup_asks().is_some());
        e.boiler = e.boiler.map(|b| b.with_rules(rules, calc, homes, behind_a_pump));
        HousePlant {
            rules, calc, hours, schedule, climate, e,
            months: Default::default(),
            counts: Default::default(),
            demands: vec![Demand { theta: water, ..Default::default() }; n],
            cold: Demand::default(),
            again_fr: NO_COOLING_RESTART,
            water: Demand::default(),
            q_w_before: 0.0,
            q_2nd: 0.0,
            warms: 1.0,
            boiler: BoilerState::default(),
            gas: GasHeaterState::default(),
            again: 0.0,
            nets: Vec::with_capacity(4),
            rho_q: 0.0,
            rooms: (0.0, 0.0),
            fans: 0.0,
        }
    }
}

impl HousePlant<'_> {
    /// The setpoints of a restart of the group, for heating and for cooling, for equipment beside its first.
    pub fn restarts_with(&mut self, [again, again_fr]: [f64; 2]) {
        (self.again, self.again_fr) = (again, again_fr);
    }
    /// The top of its buffer tank was below the setpoint for more than a week (p. 1162).
    pub fn cold_buffer(&self) -> bool {
        self.e.buffer.as_ref().is_some_and(|b| b.0.cold_week)
    }
    /// The clock of the cooling, if something cools.
    pub fn cooling_clock(&self) -> Option<crate::emitters::CoolingClock> {
        self.e.cooling.as_ref().map(|c| c.clock)
    }
}

/// The rule ELECTRIC_TANK_ROOM_20C: in the energy use the air around a tank with only an electric element is at 20 °C all year, if it stands in the heated volume.
#[inline]
fn electric_tank_at_20(rules: &Rules, calc: Calc, e: &Equipment) -> bool {
    rules.electric_tank_room == ElectricTankRoom::Closest && calc == Calc::ThC && e.water_place.is_inside() && matches!(e.water, WaterSource::Element { .. })
}

impl Plant for HousePlant<'_> {
    fn dries(&self) -> bool {
        self.e.cooling.is_some()
    }
    fn has_pipes(&self) -> bool {
        self.e.systems.iter().any(|s| !s.nets.is_empty())
    }

    fn tank(&self) -> [f64; 4] {
        match &self.e.water {
            WaterSource::Element { tank, .. } | WaterSource::Pump { tank, .. } | WaterSource::HeatingPump { tank, .. } | WaterSource::BoilerTank { tank, .. } => tank.last().now,
            WaterSource::Solar(heater) => heater.now,
            _ => [f64::NAN; 4],
        }
    }

    #[inline]
    fn air(&mut self, i: usize, theta_i: f64, omega_i: f64, aut_ch: bool) -> Moved {
        self.rooms = (theta_i, omega_i);
        if let Some(unit) = &mut self.e.balanced {
            let air = &self.climate.air[i];
            let moved = unit.hour(self.rules, air.t_e, air.we, theta_i, omega_i, aut_ch).moved;
            self.fans = moved.electricity;
            return moved;
        }
        self.rho_q = density(dry_air(self.rules), theta_i, omega_i) / 3600.0 * self.e.flows.q_spec;
        self.fans = self.e.flows.fan;
        Moved { q_repris: self.rho_q, electricity: self.fans, ..Default::default() }
    }

    fn before(&mut self) -> Given {
        let e = &self.e;
        let (with_tank, [conv, rad, _]) = e.first.unwrap_or((true, [0.0; 3]));
        if !with_tank {
            return Given { recup_conv: conv, recup_rad: rad, ..Default::default() };
        }
        let own = !e.water_with_the_rooms();
        let mut half = 0.0;
        if let WaterSource::Element { tank, .. } | WaterSource::Pump { tank, .. } | WaterSource::HeatingPump { tank, .. } | WaterSource::BoilerTank { tank, .. } = &e.water {
            if self.rules.recovery_start == RecoveryStart::Tank && e.water_place.is_inside() {
                half = 0.5 * 0.6 * tank.loses(e.water_place.air(!own, false, self.climate.air[0].t_e));
            }
        }
        if let WaterSource::Solar(heater) = &e.water {
            if self.rules.recovery_start == RecoveryStart::Tank && e.water_place.is_inside() {
                half = 0.5 * 0.6 * heater.ua() * (heater.now[0] - e.water_place.air(false, false, self.climate.air[0].t_e));
            }
        }
        if let Some((tank, place)) = e.buffer.as_ref().filter(|b| self.rules.recovery_start == RecoveryStart::Tank && b.1.is_inside()) {
            half += 0.5 * 0.6 * tank.tank.loses(place.air(true, false, self.climate.air[0].t_e));
        }
        half *= self.warms;
        Given { recup_conv: conv + half, recup_rad: rad + half, ..Default::default() }
    }

    #[inline]
    fn restart(&mut self, i: usize, aut_ch_eff: bool, _h: &HourBalance, _mq: f64) -> f64 {
        // Th-C only (reading other-calculations).
        if self.calc == Calc::ThC {
            let a = &self.climate.air[i];
            self.again = restart(self.rules, self.e.programmer, &self.schedule.slots, i, aut_ch_eff, a.t_e, self.e.restart_base.unwrap_or(self.climate.theta_base_ext), self.e.theta_iich_plus, self.again);
        }
        self.again
    }

    #[inline]
    fn restart_cooling(&mut self, i: usize, aut_fr_eff: bool) -> f64 {
        if let (Calc::ThC, Some(c)) = (self.calc, &self.e.cooling) {
            self.again_fr = restart_cooling(self.rules, c.clock, &self.schedule.slots, i, aut_fr_eff, c.theta_iifr_plus, self.again_fr);
        }
        self.again_fr
    }

    fn cool_the_floor(&mut self, i: usize, season: bool, b: &HourBalance, theta_iifr: f64) -> Result<(f64, f64), String> {
        let Some(g) = &mut self.e.ground else { return Ok((0.0, 0.0)) };
        let water = g.fluid(self.hours[i].imois as usize)?;
        Ok(g.floor.as_mut().map_or((0.0, 0.0), |f| f.cool(self.rules, b, theta_iifr, season, water)))
    }

    fn hour(&mut self, a: &Asked) -> Result<Given, String> {
        let rules = self.rules;
        let h = &self.hours[a.i];
        let air = &self.climate.air[a.i];
        let (theta_i, theta_e, base) = (a.now.i_mean, air.t_e, self.e.coldest.unwrap_or(self.climate.theta_base_ext));
        let season = a.aut_ch_eff;
        // `i_relance` of the group holds for a restart of the heating and for one of the cooling (Eq. 848, p. 561). The second counts on a day with both seasons.
        let relance = self.again > 0.0 || self.again_fr < NO_COOLING_RESTART;
        let e = &mut *self.e;
        let month = &mut self.months[h.imois as usize - 1];
        let before = [month.ch[0], month.ecs[0], month.pumps, month.ch[1], month.ecs[1], month.fr];
        let phi = a.need.conv + a.need.rad;
        let mut asked_of_all = 0.0;
        let (mut recup_pipes, mut recup_pumps, mut recup_gen) = (0.0, 0.0, 0.0);

        // The demand for hot water: hot-water-needs, hot-water-pipes-of-a-group and generation-control.
        let ah = self.schedule.slots[a.i].ah;
        let warm = C_W * (40.0 - air.theta_cw);
        let q_w = warm * e.litres * ah;
        month.b_ecs += warm * e.litres_gross * ah;
        let (w_in, w_out) = e.taps.hour(rules, q_w, self.q_w_before, theta_i, theta_e);
        self.q_w_before = q_w;
        let w_asked = q_w + w_in + w_out;
        self.q_2nd = w_asked;
        let w_req = w_asked + (self.water.ar - self.water.fou).max(0.0);

        // A tank before its heater.
        let mut tank_heat = 0.0;
        let mut water_left = 0.0;
        let own = !e.water_with_the_rooms();
        let pumped = matches!(e.water, WaterSource::Pump { .. });
        let electric = electric_tank_at_20(rules, self.calc, e);
        let taps_at = e.taps.theta;
        // The cooling season of the heat pump that heats the rooms, if it also cools them.
        let cold_season = a.aut_fr_eff && e.cooling.as_ref().is_some_and(|c| c.reversible);
        // Its service for the rooms: with a buffer tank all year.
        let serves = season || e.buffer.is_some() && Buffer::in_service(rules, season);
        if let WaterSource::Element { tank, .. } | WaterSource::Pump { tank, .. } | WaterSource::HeatingPump { tank, .. } | WaterSource::BoilerTank { tank, .. } = &mut e.water {
            // The generation for hot water alone has no season (YEAR.md).
            // A heat pump water heater stands in a room at 20 °C by the rule TANK_ROOM_20C.
            let cool = electric || pumped && rules.tank_room == TankRoom::Closest;
            let lost = tank.begin(e.water_place.air(cool || !own && season, !own && cold_season && rules.cooling_air == CoolingAir::Counts, theta_e));
            self.counts.tank_lost += lost;
            if e.water_place.is_inside() {
                recup_gen += lost;
            }
            water_left = tank.draw(rules, w_req, 3, 0, tank.data.departure.max(taps_at), air.theta_cw);
            tank_heat = tank.asked(rules, h.hleg_deb);
        }

        // The heaters for hot water that do not heat the rooms, and the heat pump that makes hot water first.
        let mut free = 1.0;
        // A heat pump for several services counts its power at rest once, by the season and also while it keeps a buffer tank warm (p. 819): outside the heating season with the cooling if that is in season, and otherwise with the hot water.
        let mut rests_elsewhere = false;
        // The upstream temperature of the heat pump that heats the rooms.
        let from = if let Some(g) = &e.ground { g.source(h.imois as usize)? } else { theta_e };
        let mut load = GroundLoad::default();
        let mut boiler_water = (0.0, 0.0);
        let mut w_fou = 0.0;
        match &mut e.water {
            WaterSource::Element { tank, power } => {
                let q = tank_heat.min(*power);
                month.ecs[0] += q;
                tank.end([q, 0.0, 0.0, 0.0]);
            }
            WaterSource::Pump { tank, exchanger, machine, stale } => {
                let air = stale.as_ref().map(|s| stale_air(&s.flows, s.r_ducts, s.b, self.rooms.0, self.rooms.1, theta_e));
                let source = air.map_or(theta_e, |(t, ..)| t);
                let full_at = |aval: f64| {
                    let full = machine.table.full_load(source, aval);
                    if let (Some(s), Some((t, mass, _))) = (stale.as_ref(), air) { limited_by_air(full, (t, mass), s.lowest) } else { full }
                };
                let t = tank.at_exchanger(exchanger.zone, exchanger.height);
                let aval = if tank_heat > 0.0 { exchanger.water(rules, t, tank_heat, full_at(t).1, tank.data.litres) } else { t };
                let m = in_an_hour(rules, &machine.part, &machine.limits, full_at(aval), source, aval, tank_heat, true, 1.0)?;
                month.ecs[0] += m.q_cons + machine.duct_fan * m.tau;
                month.ecs[0] += tank.end([m.q_fou, 0.0, 0.0, 0.0]);
            }
            WaterSource::HeatingPump { tank, exchanger, table, limits, counted } => {
                let (w_aux, duct_fan) = match &e.systems[0].source {
                    HeatSource::Pump(machine) => (machine.part.w_aux, machine.duct_fan),
                    // The summer comfort counts no electricity, and the heat for the tank does not depend on the power at rest.
                    HeatSource::Joule(power) if power.is_infinite() && self.calc == Calc::ThD => (0.0, 0.0),
                    _ => return Err("hot water: the energy use needs the heat pump of the rooms, which also warms the tank".into()),
                };
                let t = tank.at_exchanger(exchanger.zone, exchanger.height);
                let aval = if tank_heat > 0.0 { exchanger.water(rules, t, tank_heat, table.full_load(from, t).1, tank.data.litres) } else { t };
                rests_elsewhere = !(season || cold_season && rules.water_alone == WaterAlone::NeitherSeason);
                let m = hot_water_first(w_aux, limits, table.full_load(from, aval), from, aval, tank_heat, !rests_elsewhere);
                month.ecs[0] += m.q_cons + duct_fan * m.tau;
                free = (1.0 - m.tau * *counted).max(0.0);
                load = GroundLoad { water: m.tau, taken: m.taken, ..load };
                month.ecs[0] += tank.end([m.q_fou, 0.0, 0.0, 0.0]);
            }
            WaterSource::BoilerTank { tank, exchanger } => {
                let t = tank.at_exchanger(exchanger.zone, exchanger.height);
                boiler_water = (tank_heat, exchanger.water(rules, t, tank_heat, e.boiler_power, tank.data.litres));
            }
            WaterSource::BoilerDirect { theta } => boiler_water = (w_req, *theta),
            WaterSource::Instant(power) => {
                w_fou = w_req.min(*power);
                water_left = w_req - w_fou;
                month.ecs[0] += w_fou;
            }
            WaterSource::Gas(heater) => {
                // The generation for hot water alone has no season, so the air around it is that of the months without one.
                let o = heater.hour(w_req, e.water_place.air(false, false, theta_e), e.water_place.is_inside(), &mut self.gas);
                w_fou = o.q_fou;
                water_left = w_req - w_fou;
                month.ecs[0] += o.w_aux;
                month.ecs[1] += o.gas;
                recup_gen += o.phi_vc;
            }
            WaterSource::Solar(heater) => {
                let o = heater.hour(rules, w_req, air.theta_cw, e.water_place.air(false, false, theta_e), &self.climate.sun[a.i], theta_e, a.i + 1, h.hleg_deb);
                water_left = o.left;
                self.counts.tank_lost += o.lost;
                // Eq. 1972: the pump of a tank for hot water alone counts with the hot water.
                month.ecs[0] += o.pump + o.element;
                if e.water_place.is_inside() {
                    recup_gen += o.lost;
                }
            }
        }

        // The cooling: `demand-on-a-machine-that-cools` and `heat-pump-in-an-hour`. What a machine cannot give is asked again in the next hour.
        let cold_asked = -(a.need.q_sys_fr + a.latent);
        let (mut cools, mut rests) = (false, true);
        if let Some(c) = &e.cooling {
            let ar = cold_asked + (self.cold.ar - self.cold.fou).max(0.0);
            let mut fou = 0.0;
            if a.aut_fr_eff {
                let left = if c.reversible && rules.change_over == ChangeOver::AfterWater { free } else { 1.0 };
                let m = cool_in_an_hour(rules, &c.machine.part, &c.machine.limits, c.machine.table.full_load(theta_e, theta_i), theta_e, theta_i, ar, true, left)?;
                fou = m.q_fou;
                // On a day with both seasons the power at rest of a machine for both counts as heating (reading rest-of-a-reversible-machine).
                let idle = if rules.reversible_rest == ReversibleRest::ByDemand { ar == 0.0 } else { fou == 0.0 };
                if !(c.reversible && season && idle) {
                    month.fr += m.q_cons;
                    rests_elsewhere |= c.reversible && !season;
                }
                cools = c.reversible && ar > 0.0;
                rests = fou == 0.0 && rules.reversible_rest == ReversibleRest::ByHeat;
            }
            self.cold.ar = ar;
            self.cold.fou = settle(fou);
            if settle(ar - fou) == 0.0 {
                self.cold.fou = ar;
            }
        }

        // The heating, one generation after the other.
        let mut too_far = false;
        let mut warms_out_of_season = false;
        let makes_water = matches!(e.water, WaterSource::BoilerTank { .. } | WaterSource::BoilerDirect { .. });
        for (k, s) in e.systems.iter().enumerate() {
            let demand = &mut self.demands[k];
            let need_of = |list: &[usize]| list.iter().map(|m| e.asked[*m]).sum::<f64>() * if a.need.q_sys_ch > 0.0 { phi } else { 0.0 };
            let water = !s.nets.is_empty();
            let mut flow = None;
            let (q, mean, theta_max) = if water {
                self.nets.clear();
                let (mut resid, mut top) = (0.0, f64::MIN);
                for (pipes, list) in &s.nets {
                    let n = pipes.hour(need_of(list), theta_i, theta_e, base);
                    too_far |= extreme("the water of the heating", &n)?;
                    recup_pipes += n.lost_inside;
                    recup_pumps += 0.5 * n.w_pump;
                    month.pumps += n.w_pump;
                    resid += lowest_flow(rules, pipes.q_resid, &n);
                    top = top.max(pipes.theta_max());
                    self.nets.push(n);
                }
                flow = shared_flow(&self.nets, resid);
                let (q, mean) = shared_pipes(&self.nets, resid);
                (q, mean, top)
            } else {
                (need_of(&s.emitters), theta_i, theta_i)
            };
            asked_of_all += q;
            self.counts.heat_asked += q;

            // Components generation-control and temperature-of-a-generation.
            let mut rest = (demand.ar - demand.fou).max(0.0);
            if !season && rules.waiting_demand == WaitingDemand::Dropped {
                rest = 0.0;
            }
            let ar = q + rest;
            let mut aval = if water { generation_temperature(rules, s.constant, relance, theta_max, q, ar, mean, demand.theta) } else { theta_i };
            demand.theta = aval;
            // With a tank or a backup in the generation the heaters are a cascade, and its last heater does not count in a restart.
            let buffered = k == 0 && e.buffer.is_some();
            let cascade = k == 0 && (e.water_with_the_rooms() || buffered);
            let left_out = cascade && relance && (season || !buffered) && s.backup.is_none() && !s.then_boiler && rules.single_restart == SingleRestart::AsPrinted;
            let mut req = if season { ar } else { 0.0 };
            let mut fou = 0.0;
            // With a buffer tank: what the pipes get from it, and then what it asks of the heat pump, at its own temperature (pp. 1160 and 1161).
            let (asked, of_the_networks) = (req, aval);
            let (service, mut from_tank) = (if buffered { serves } else { season }, 0.0);
            if let (true, Some((buffer, place))) = (buffered, &mut e.buffer) {
                let lost = buffer.tank.begin(place.air(season, cold_season && rules.cooling_air == CoolingAir::Counts, theta_e));
                self.counts.tank_lost += lost;
                if place.is_inside() {
                    recup_gen += lost;
                }
                if left_out {
                    req = 0.0;
                }
                let (left, asks) = buffer.draw(rules, req, flow.into_iter(), service && !left_out, h.hleg_deb);
                from_tank = req - left;
                aval = buffer.water(rules, asks, |t| if let HeatSource::Pump(m) = &s.source { m.table.full_load(from, t).1 } else { f64::INFINITY });
                req = asks;
            }
            match &s.source {
                HeatSource::Joule(power) => {
                    if buffered && self.calc == Calc::ThC {
                        return Err("BUFFER: the energy use needs the heat pump that warms the tank".into());
                    }
                    fou = req.min(*power);
                    month.ch[0] += fou;
                }
                HeatSource::Computers(c) => {
                    let y = c.hour(req, season);
                    fou = y.given;
                    month.ch[0] += y.counted;
                }
                HeatSource::Stove { power, wood, fan } => {
                    // Eqs. 1226 to 1234. Its losses go up the chimney and warm no room (Eq. 1235).
                    fou = req.min(*power);
                    month.ch[1] += fou * wood;
                    month.ch[0] += fou / power * fan;
                }
                HeatSource::Pump(machine) if cools && k == 0 => {
                    if service && rests && !rests_elsewhere && !(buffered && left_out) {
                        // Asked for cold that it cannot give, it only rests, in what the hot water left of the hour (Eqs. 1325 and 1326, p. 819). It gives nothing, so RestBesideWater does not matter.
                        month.ch[0] += machine.part.w_aux * free;
                    }
                }
                HeatSource::Pump(machine) => {
                    if !left_out && free > 0.0 {
                        let m = in_an_hour(rules, &machine.part, &machine.limits, machine.table.full_load(from, aval), from, aval, req, service, free)?;
                        load = GroundLoad { free, heating: m.tau, taken: load.taken + m.taken, ..load };
                        fou = m.q_fou;
                        month.ch[0] += if rests_elsewhere && k == 0 { m.run } else { m.q_cons } + machine.duct_fan * m.tau * free;
                    }
                }
                HeatSource::Boiler => {
                    let Some(b) = &e.boiler else { return Err("heating: the boiler is not described".into()) };
                    if left_out {
                        req = 0.0;
                    }
                    let water = if makes_water { Some(boiler_water) } else { e.backup_water(rules, b) };
                    let (o, lost) = run_boiler(rules, b, e, &mut self.boiler, true, water, req, aval, (season, left_out, theta_e), month)?;
                    fou = o.q_fou_ch;
                    recup_gen += lost;
                    let (given, element) = e.water.of_the_boiler(o.q_fou_ecs);
                    month.ecs[0] += element;
                    if let Some(given) = given {
                        w_fou = given;
                        water_left = w_req - w_fou;
                    }
                }
            }
            warms_out_of_season |= buffered && fou > 0.0;
            if let (true, Some((buffer, _))) = (buffered, &mut e.buffer) {
                // The heaters behind the tank get what it left of the demand, for the water of the networks.
                month.ch[0] += buffer.end(fou);
                (fou, req, aval) = (from_tank, asked, of_the_networks);
            }
            // A boiler behind the heat pump (pp. 678 to 681): its hot water and its heating in one call. In a restart it does not count for the rooms.
            // The hot water may be that of a tank for which it is the second heater, or all of it, of which the heat pump then has no part (p. 1431).
            if let (true, Some(b)) = (s.then_boiler, &e.boiler) {
                let water = if makes_water { Some(boiler_water) } else { e.backup_water(rules, b) };
                let more = if relance { 0.0 } else { (req - fou).max(0.0) };
                let (o, lost) = run_boiler(rules, b, e, &mut self.boiler, true, water, more, aval, (season, relance, theta_e), month)?;
                fou += o.q_fou_ch;
                recup_gen += lost;
                let (given, element) = e.water.of_the_boiler(o.q_fou_ecs);
                month.ecs[0] += element;
                if let Some(given) = given {
                    w_fou = given;
                    water_left = w_req - w_fou;
                }
            }
            // Components demand-on-one-of-several-heaters, joule-generator and heat-of-several-heaters.
            if let (Some(power), false) = (s.backup, relance) {
                let more = (req - fou).max(0.0).min(power);
                fou += more;
                month.ch[0] += more;
            }
            demand.ar = ar;
            demand.fou = settle(fou);
            if settle(ar - fou) == 0.0 {
                demand.fou = ar;
            }
            self.counts.heat_given += fou;
            self.counts.restarts += (left_out && req > 0.0) as u32;
            self.counts.hours_heat_missing += (season && ar - demand.fou > 0.0) as u32;
        }

        // A boiler that only helps the heat pump for hot water alone, in a generation without a season (step 4, p. 1161).
        if let (Some(b), false) = (&e.boiler, e.boiler_heats()) {
            let water = e.backup_water(rules, b);
            let (o, lost) = run_boiler(rules, b, e, &mut self.boiler, false, water, 0.0, 0.0, (false, false, theta_e), month)?;
            recup_gen += lost;
            e.water.of_the_boiler(o.q_fou_ecs);
        }

        if let Some(g) = &mut e.ground {
            // The power of the machine at its pivot, water of 32.5 °C and a source of -1.5 °C. It only counts beside a cooled floor.
            let nominal = match (&g.floor, &e.systems[0].source) {
                (Some(_), HeatSource::Pump(machine)) => machine.table.full_load(-1.5, 32.5).1,
                _ => 0.0,
            };
            load.rooms_only = !matches!(e.water, WaterSource::HeatingPump { .. }) && rules.ground_pump == GroundPumpHours::InSeason;
            let (heating, water, floor) = g.end(&load, season || warms_out_of_season, nominal);
            month.ch[0] += heating;
            month.ecs[0] += water;
            if let Some(f) = &g.floor {
                // Eqs. 1644 and 1645: both pumps count as those of the pipes. Eq. 1632: the rooms lose the heat of the cold pipes in the next hour.
                month.pumps += floor + f.now.pump;
                recup_pipes -= f.now.pipes;
            }
        }

        // What the taps got.
        let _ = w_fou;
        self.water.ar = w_req;
        self.water.fou = settle(w_req - water_left);
        if settle(water_left) == 0.0 {
            self.water.fou = w_req;
        }
        self.counts.water_asked += w_asked;
        self.counts.water_given += self.water.fou;
        self.counts.hours_water_missing += (w_req - self.water.fou > 0.0) as u32;

        // Component recovered-losses: for the next hour, half to the air (pp. 1338 and 1339).
        month.fans += self.fans;
        let recup = if self.calc == Calc::ThD && rules.recovery == Recovery::ThCOnly {
            0.0
        } else {
            recup_pipes + 0.6 * (recup_pumps + w_in + recup_gen * self.warms)
        };
        self.counts.hours_extreme += too_far as u32;
        Ok(Given { extreme: too_far, recup_conv: 0.5 * recup, recup_rad: 0.5 * recup, q_req_gen_ch: asked_of_all, q_req_gen_fr: cold_asked, used: [month.ch[0] - before[0], month.ecs[0] - before[1], month.pumps - before[2], month.ch[1] - before[3], month.ecs[1] - before[4], month.fr - before[5]] })
    }
}
