//! A house and its three calculations. What a change does not touch is kept from the calculation before.

use crate::air::*;
use crate::calendar::Hour;
use crate::climate::{Climate, Weather};
use crate::emitters::*;
use crate::envelope::*;
use crate::heat_pump::*;
use crate::openings::draught_height;
use crate::pipes::*;
use crate::plant::*;
use crate::room::*;
use crate::rules::{BbioInlets, LumpLimit, LumpTable, Rules, SmallPumpInFrost};
use crate::schedule::{adult_equivalents, schedule, Schedule, Timetables};
use crate::seasons::Calc;
use crate::storage::{two_week_capacity, Storage};
use crate::summer::Limits;
use crate::tank::*;
use crate::ventilation::*;
use crate::usage::Use;
use crate::year::*;
use std::rc::Rc;

#[derive(Clone, Debug, PartialEq)]
pub struct Site {
    pub departement: String,
    pub altitude: f64,
    /// H1a to H3.
    pub zone: String,
    pub ground: [f64; 2],
}

/// Classes of heat storage (Tables 53 and 54), with the exchange area per m² of the two slow masses.
#[derive(Clone, Debug, PartialEq)]
pub struct Inertia {
    pub daily: String,
    pub two_weeks: (String, f64),
    pub year: f64,
}

/// All that the Bbio depends on.
#[derive(Clone, Debug, PartialEq)]
pub struct Shell {
    pub site: Site,
    /// SHAB, m².
    pub area: f64,
    pub volume: f64,
    pub height: f64,
    pub above_ground: f64,
    /// From the bottom of the lowest to the top of the highest window, m.
    pub openings: f64,
    pub inertia: Inertia,
    /// m³/h per m² of wall and roof at 4 Pa.
    pub leak: f64,
    pub walls: Vec<Wall>,
    pub bridges: Vec<Bridge>,
    pub windows: Vec<Window>,
    pub inlets: Inlets,
    /// Conventional flows for the Bbio at the high and at the normal flow, m³/h.
    pub bbio_flows: (f64, f64),
    pub omega_first: Option<f64>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct PumpProduct {
    pub known: Known,
    pub rest: RestShare,
    pub compressor: Compressor,
    pub limits: UseLimits,
    pub duct_fan: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Generator {
    /// Power of all electric heaters, W.
    Joule(f64),
    /// The heat pump and the weight of its emitters, 1 to 4 (Table 216).
    Pump(PumpProduct, u8),
    /// The boiler of the house.
    Boiler,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Heating {
    pub generator: Generator,
    pub emitters: Vec<usize>,
    pub nets: Vec<(HeatingPipes, Vec<usize>)>,
    pub constant: Option<f64>,
}

#[derive(Clone, Debug, PartialEq)]
pub enum WaterHeater {
    Element { tank: TankData, power: f64 },
    Pump { tank: TankData, exchanger: Exchanger, machine: PumpProduct },
    HeatingPump { tank: TankData, exchanger: Exchanger, known: Known, limits: UseLimits },
    BoilerTank { tank: TankData, exchanger: Exchanger },
    BoilerDirect { theta: f64 },
    Instant { power: f64 },
}

#[derive(Clone, Debug, PartialEq)]
pub struct Systems {
    pub extract: Extract,
    pub emitters: Vec<EmitterData>,
    pub heating: Vec<Heating>,
    pub programmer: Programmer,
    pub boiler: Option<crate::boiler::BoilerData>,
    pub boiler_place: Place,
    pub water: WaterHeater,
    pub water_place: Place,
    pub pipes: TapPipes,
    pub taps: (f64, f64, f64, Bath),
    /// Highest DH that the regulation allows, for the lump sum of the cooling.
    pub dh_max: f64,
    /// Higher comfort limit through ceiling fans, K.
    pub fans: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct House {
    pub shell: Shell,
    pub systems: Option<Systems>,
}

/// Result of one calculation with its equipment.
#[derive(Clone, Debug, Default)]
pub struct Year {
    pub rooms: RoomsResult,
    pub uses: [MonthUse; 12],
    pub counts: Counts,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Energy {
    /// Final energy in kWh/m²: electricity and fuel.
    pub heating: [f64; 2],
    pub hot_water: [f64; 2],
    pub lighting: f64,
    pub fans: f64,
    pub pumps: f64,
    pub cooling_lump: f64,
    pub cep: f64,
    pub cep_nr: f64,
}

/// Component `cooling-lump-sum`, pp. 1379 to 1383, final electricity in kWh/m².
pub fn cooling_lump_sum(rules: &Rules, dh: f64, most: f64, zone: &str, altitude: f64) -> Result<f64, String> {
    lump_sum_of_a_use(rules, 1, dh, most, zone, altitude)
}

/// The same for a group of any use, by Table 335 (pp. 1383 and 1384). The struck-out table above it has homes, offices and schools, and differs for the secondary ones alone.
pub fn lump_sum_of_a_use(rules: &Rules, usage: u8, dh: f64, most: f64, zone: &str, altitude: f64) -> Result<f64, String> {
    let by_use = match usage {
        1 | 2 => 0.011,
        4 => 0.016,
        5 if rules.lump_table == LumpTable::StruckOut => 0.016,
        _ => 0.009,
    };
    let k = if altitude <= 400.0 { 0 } else if altitude <= 800.0 { 1 } else { 2 };
    let coef = match zone {
        "H1a" => [0.8, 0.6, 0.4],
        "H1b" | "H1c" | "H2b" => [1.0, 0.8, 0.6],
        "H2a" => [0.7, 0.5, 0.3],
        "H2c" => [1.1, 0.9, 0.7],
        "H2d" | "H3" => [1.2, 1.0, 0.8],
        _ => return Err(format!("site: \"{zone}\" is not a climate zone")),
    }[k];
    if rules.lump_limit == LumpLimit::None && dh > most {
        return Ok(0.0);
    }
    Ok(by_use * (dh.min(most) - 350.0).max(0.0) * coef / 2.3)
}

type Key<T> = Option<T>;

/// Kept results. Each layer has the inputs that it was worked out from.
pub struct Engine {
    pub rules: Rules,
    pub hours: Vec<Hour>,
    pub timetables: Timetables,
    pub schedule: Schedule,
    /// Weather of the typical year and that with the hot spell.
    weather: [Option<Weather>; 2],
    climates: [Key<((String, f64), Rc<Climate>)>; 2],
    suns: [Suns; 2],
    opaque: [Key<(Vec<Wall>, Vec<Bridge>, [f64; 2], Rc<Opaque>)>; 2],
    panes: [Vec<(Window, [f64; 2], f64, Rc<WindowYear>)>; 2],
    bbio: Key<(Shell, Rc<Year>)>,
    dh: Key<(House, Rc<Year>)>,
    cep: Key<(House, Rc<Year>)>,
    /// Loops of a year that ran since the start, for tests and measurements.
    pub loops: u32,
    /// For a comparison: the states of another calculation, which each hour starts from.
    pub follow: Option<Vec<[f64; 4]>>,
}

impl Engine {
    pub fn new(rules: Rules, timetables: Timetables) -> Engine {
        let hours = crate::calendar::year();
        let schedule = schedule(&rules, &timetables, &hours);
        Engine {
            rules, hours, timetables, schedule,
            weather: [None, None],
            climates: [None, None],
            suns: Default::default(),
            opaque: [None, None],
            panes: Default::default(),
            bbio: None,
            dh: None,
            cep: None,
            loops: 0,
            follow: None,
        }
    }

    /// The weather of the typical year or, with `hot`, that of the summer comfort.
    pub fn set_weather(&mut self, hot: bool, w: Weather) -> Result<(), String> {
        w.check()?;
        let k = hot as usize;
        self.weather[k] = Some(w);
        self.climates[k] = None;
        self.forget_climate(k);
        Ok(())
    }

    pub fn take_weather(&mut self) -> [Option<Weather>; 2] {
        self.weather.each_mut().map(|w| w.take())
    }

    /// Other answers to the open questions of the text: everything is worked out again.
    pub fn set_rules(&mut self, rules: Rules) {
        self.schedule = schedule(&rules, &self.timetables, &self.hours);
        self.rules = rules;
        self.forget();
    }

    fn forget_climate(&mut self, k: usize) {
        self.suns[k].clear();
        self.opaque[k] = None;
        self.panes[k].clear();
        if k == 1 {
            self.dh = None;
        } else {
            self.bbio = None;
            self.cep = None;
        }
    }

    pub fn forget(&mut self) {
        self.climates = [None, None];
        self.forget_climate(0);
        self.forget_climate(1);
    }

    fn climate(&mut self, k: usize, site: &Site) -> Result<Rc<Climate>, String> {
        let key = (site.departement.clone(), site.altitude);
        if let Some((old, c)) = &self.climates[k] {
            if *old == key {
                return Ok(c.clone());
            }
        }
        let w = self.weather[k].as_ref().ok_or(if k == 1 { "weather: the year for the summer comfort is missing" } else { "weather: the typical year is missing" })?;
        let c = Rc::new(w.climate(&self.rules, site.altitude, &site.departement)?);
        self.forget_climate(k);
        self.climates[k] = Some((key, c.clone()));
        Ok(c)
    }

    fn year(&mut self, calc: Calc, shell: &Shell, systems: Option<&Systems>, look: &mut dyn FnMut(&Trace, f64)) -> Result<Year, String> {
        let k = (calc == Calc::ThD) as usize;
        let climate = self.climate(k, &shell.site)?;
        let alb = shell.site.ground;
        let glass: f64 = shell.windows.iter().map(|w| w.area).sum();
        let opaque_year = match &self.opaque[k] {
            Some((w, b, a, o)) if *w == shell.walls && *b == shell.bridges && *a == alb => o.clone(),
            _ => {
                let o = Rc::new(opaque(&self.rules, &mut self.suns[k], &climate, calc, &shell.walls, &shell.bridges, alb)?);
                self.opaque[k] = Some((shell.walls.clone(), shell.bridges.clone(), alb, o.clone()));
                o
            }
        };
        let mut kept = Vec::with_capacity(shell.windows.len());
        for w in &shell.windows {
            let y = match self.panes[k].iter().find(|(o, a, g, _)| same_glass(o, w) && *a == alb && *g == shell.area) {
                Some(x) => x.3.clone(),
                None => Rc::new(window_year(&self.rules, &mut self.suns[k], &climate, calc, w, alb, Daylight::home(shell.area))),
            };
            kept.push((w.clone(), alb, shell.area, y));
        }
        let panes: Vec<Rc<WindowYear>> = kept.iter().map(|x| x.3.clone()).collect();
        self.panes[k] = kept;

        let rules = &self.rules;
        let t = &self.timetables;
        let (a_mq, c_mq) = daily_inertia(&shell.inertia.daily).ok_or("inertia: unknown daily class")?;
        let facade: f64 = shell.windows.iter().filter(|w| (60.0..=120.0).contains(&w.beta)).map(|w| w.area).sum();
        let roof: f64 = shell.windows.iter().filter(|w| w.beta < 60.0).map(|w| w.area).sum();
        let leaks = zone_wind_leaks(shell.height, shell.above_ground, shell.leak, opaque_year.a_facade + facade, opaque_year.a_roof + roof);
        let n_adeq = adult_equivalents(rules, shell.area, 1.0);
        let mut heat = Emitter::BBIO;
        let mut limits = None;
        let mut storage = None;
        let mut equipment = None;
        if calc != Calc::ThB {
            let s = systems.ok_or("the equipment of the house is not described")?;
            let (e, eq) = prepare(rules, calc, shell, s, &climate, t.theta_iich[0])?;
            heat = e;
            equipment = Some(eq);
            if calc == Calc::ThD {
                limits = Some(Limits { theta_iifr_plus: t.theta_iifr[0], correction: s.fans, home: true });
                let c_ms = two_week_capacity(rules, &shell.inertia.two_weeks.0, c_mq).ok_or("inertia: unknown class over two weeks")?;
                storage = Some(Storage::new(rules, shell.area, a_mq, c_mq, shell.inertia.two_weeks.1, c_ms, shell.inertia.year, c_ms)?);
            }
        }
        // The reading bbio-ventilation.inlets-of-the-project.
        let none = Inlets { self_regulating: false, m: 0.0, m_prime: 0.0, ..shell.inlets };
        let inlets = if calc == Calc::ThB && rules.bbio_inlets == BbioInlets::None { none } else { shell.inlets };
        let mut rooms = Rooms {
            fans: &[],
            local: &[],
            coil: Coil::REFRIGERANT,
            coolers: &[],
            rules,
            calc,
            hours: &self.hours,
            usage: Use::house(t, &self.schedule),
            climate: &climate,
            opaque: &opaque_year,
            windows: &shell.windows,
            panes: &panes,
            room: Room::new(shell.area, a_mq, c_mq, opaque_year.h, glass)?,
            balance: AirBalance::new(rules, leaks, inlets, shell.site.altitude, shell.above_ground, shell.height)?.with_dry_air(dry_air(rules)),
            volume: shell.volume,
            n_adeq,
            lamps: None,
            i_clim: calc == Calc::ThB,
            crossed: true,
            httf: draught_height(rules, true, shell.openings),
            heat,
            cold: Emitter::BBIO,
            limits,
            storage,
            omega_first: shell.omega_first,
            start: None,
            op_start: 19.0,
            inner: &[],
            h_bays: 0.0,
            follow: None,
            first_hour_only: false,
        };
        if let (Some(e), Calc::ThD, crate::rules::SummerStart::Steady) = (&equipment, calc, rules.summer_start) {
            // The first hour is repeated until it ends as it began.
            rooms.first_hour_only = true;
            let mut state = [19.0, 19.0, 18.0, shell.omega_first.unwrap_or(climate.air[0].we)];
            for _ in 0..20_000 {
                rooms.start = Some(state);
                let mut e = e.clone();
                let mut plant = HousePlant::new(rules, calc, &self.hours, &self.schedule, &climate, &mut e);
                let end = run(&rooms, &mut plant, |_| {})?.end;
                let change = (0..4).map(|k| (end[k] - state[k]).abs()).fold(0.0, f64::max);
                state = end;
                if change < 1e-13 {
                    break;
                }
            }
            rooms.start = Some(state);
            rooms.first_hour_only = false;
        }
        rooms.follow = self.follow.as_deref();
        self.loops += 1;
        if let Some(e) = &mut equipment {
            let mut plant = HousePlant::new(rules, calc, &self.hours, &self.schedule, &climate, e);
            let r = run(&rooms, &mut plant, |t| look(t, f64::NAN))?;
            Ok(Year { rooms: r, uses: plant.months, counts: plant.counts })
        } else {
            let q = bbio_ventilation_flow(shell.bbio_flows.0, shell.bbio_flows.1);
            let mut plant = BbioPlant::constant(rules, &climate, q, q);
            Ok(Year { rooms: run(&rooms, &mut plant, |t| look(t, f64::NAN))?, ..Default::default() })
        }
    }

    pub fn bbio(&mut self, shell: &Shell) -> Result<Rc<Year>, String> {
        if let Some((s, y)) = &self.bbio {
            if s == shell {
                return Ok(y.clone());
            }
        }
        let y = Rc::new(self.year(Calc::ThB, shell, None, &mut |_, _| {})?);
        self.bbio = Some((shell.clone(), y.clone()));
        Ok(y)
    }

    pub fn dh(&mut self, house: &House) -> Result<Rc<Year>, String> {
        if let Some((s, y)) = &self.dh {
            if s == house {
                return Ok(y.clone());
            }
        }
        let y = Rc::new(self.year(Calc::ThD, &house.shell, house.systems.as_ref(), &mut |_, _| {})?);
        self.dh = Some((house.clone(), y.clone()));
        Ok(y)
    }

    pub fn cep(&mut self, house: &House) -> Result<Rc<Year>, String> {
        if let Some((s, y)) = &self.cep {
            if s == house {
                return Ok(y.clone());
            }
        }
        let y = Rc::new(self.year(Calc::ThC, &house.shell, house.systems.as_ref(), &mut |_, _| {})?);
        self.cep = Some((house.clone(), y.clone()));
        Ok(y)
    }

    /// The hours of one calculation, for a comparison.
    pub fn look(&mut self, calc: Calc, house: &House, mut f: impl FnMut(&Trace)) -> Result<Year, String> {
        self.year(calc, &house.shell, house.systems.as_ref(), &mut |t, _| f(t))
    }

    /// Components `cep-of-a-building` (pp. 1383 to 1390) and `cooling-lump-sum`.
    pub fn energy(&self, house: &House, cep: &Year, dh: f64) -> Result<Energy, String> {
        let s = house.systems.as_ref().ok_or("the equipment of the house is not described")?;
        let a = 1000.0 * house.shell.area;
        let mut e = Energy { cooling_lump: cooling_lump_sum(&self.rules, dh, s.dh_max, &house.shell.site.zone, house.shell.site.altitude)?, ..Default::default() };
        for (m, r) in cep.uses.iter().zip(&cep.rooms.months) {
            for k in 0..2 {
                e.heating[k] += m.ch[k] / a;
                e.hot_water[k] += m.ecs[k] / a;
            }
            e.lighting += r[2] / a;
            e.fans += m.fans / a;
            e.pumps += m.pumps / a;
        }
        let electricity = e.heating[0] + e.hot_water[0] + e.lighting + e.fans + e.pumps + e.cooling_lump;
        e.cep = 2.3 * electricity + e.heating[1] + e.hot_water[1];
        e.cep_nr = e.cep;
        Ok(e)
    }
}

/// Bbio in points: component `bbio-of-a-group`, pp. 1359 and 1360. The needs in kWh/m².
pub fn bbio_points(y: &Year, area: f64) -> ([f64; 3], f64) {
    let b = [0, 1, 2].map(|k| y.rooms.months.iter().map(|m| m[k]).sum::<f64>() / (1000.0 * area));
    (b, 2.0 * b[0] + 2.0 * b[1] + 5.0 * b[2])
}

fn pump(frost: SmallPumpInFrost, p: &PumpProduct, m: Machine, heaviness: Option<u8>) -> Result<PumpUse, String> {
    p.limits.check()?;
    if !(p.duct_fan >= 0.0) {
        return Err("heat pump: the power of its fans is negative".into());
    }
    let table = performance_table_by(frost, m, &p.known)?;
    let part = part_load(table.pabs_pivot, p.rest, p.compressor, heaviness)?;
    Ok(PumpUse { table, part, limits: p.limits, duct_fan: p.duct_fan })
}

/// The equipment before the first hour.
fn prepare(rules: &Rules, calc: Calc, shell: &Shell, s: &Systems, climate: &Climate, theta_iich_plus: f64) -> Result<(Emitter, Equipment), String> {
    let frost = if calc == Calc::ThC { rules.small_pump_in_frost } else { SmallPumpInFrost::Published };
    let (emitter, shares) = equivalent_emitter(&s.emitters)?;
    let asked = shares.iter().zip(&s.emitters).map(|(r, e)| r / (1.0 - e.lost)).collect::<Vec<_>>();
    let mut served = vec![0; s.emitters.len()];
    let mut systems = Vec::new();
    for h in &s.heating {
        for (p, list) in &h.nets {
            p.check(climate.theta_base_ext)?;
            if list.iter().any(|m| !h.emitters.contains(m)) || h.emitters.iter().any(|m| !h.nets.iter().any(|n| n.1.contains(m))) {
                return Err("heating: a network and its generator do not serve the same emitters".into());
            }
        }
        for m in &h.emitters {
            *served.get_mut(*m).ok_or("heating: a generator serves an emitter that is not there")? += 1;
        }
        let water = !h.nets.is_empty();
        let source = match &h.generator {
            Generator::Joule(p) if *p > 0.0 && !water => HeatSource::Joule(*p),
            Generator::Joule(_) => return Err("heating: electric heaters need a power above 0 W and have no water".into()),
            Generator::Pump(p, weight) => HeatSource::Pump(pump(frost, p, if water { Machine::HeatingWater } else { Machine::HeatingAir }, Some(*weight))?),
            Generator::Boiler if water => HeatSource::Boiler,
            Generator::Boiler => return Err("heating: a boiler needs a network of water".into()),
        };
        systems.push(HeatingSystem { backup: None, then_boiler: false, emitters: h.emitters.clone(), nets: h.nets.clone(), constant: h.constant, source });
    }
    if served.iter().any(|n| *n != 1) {
        return Err("heating: each emitter needs exactly one generator".into());
    }
    let boilers = s.heating.iter().filter(|h| h.generator == Generator::Boiler).count();
    if boilers > 1 {
        return Err("heating: more than one boiler is not supported".into());
    }
    let flows = extract_flows(rules, &s.extract, shell.area)?;
    let taps = s.pipes.losses(shell.area)?;
    let theta = s.pipes.theta;
    let tank = |t: &TankData, x: Option<&Exchanger>| -> Result<Tank, String> {
        let tank = Tank::new(&TankData { departure: theta, ..*t })?;
        x.map_or(Ok(()), |x| tank.holds(x))?;
        Ok(tank)
    };
    let with_boiler = || if boilers == 1 { Ok(()) } else { Err("hot water by a boiler is only supported if the boiler heats the rooms too".to_string()) };
    let water = match &s.water {
        WaterHeater::Element { tank: t, power } if *power > 0.0 => WaterSource::Element { tank: tank(t, None)?, power: *power },
        WaterHeater::Instant { power } if *power > 0.0 => WaterSource::Instant(*power),
        WaterHeater::Element { .. } | WaterHeater::Instant { .. } => return Err("hot water: the power of the electric heater must be above 0 W".into()),
        WaterHeater::Pump { tank: t, exchanger, machine } => {
            WaterSource::Pump { tank: tank(t, Some(exchanger))?, exchanger: *exchanger, machine: pump(frost, machine, Machine::HotWater, None)?, stale: None }
        }
        WaterHeater::HeatingPump { tank: t, exchanger, known, limits } => {
            limits.check()?;
            if s.heating.len() != 1 || !matches!(s.heating[0].generator, Generator::Pump(..)) || s.heating[0].nets.is_empty() {
                return Err("hot water by the heat pump of the heating is only supported if this air-to-water machine is the only heater".into());
            }
            WaterSource::HeatingPump { tank: tank(t, Some(exchanger))?, exchanger: *exchanger, table: performance_table(Machine::HotWater, known)?, limits: *limits, counted: 1.0 }
        }
        WaterHeater::BoilerTank { tank: t, exchanger } => {
            with_boiler()?;
            if s.heating.len() != 1 {
                return Err("a boiler with a tank beside another heater is not supported".into());
            }
            WaterSource::BoilerTank { tank: tank(t, Some(exchanger))?, exchanger: *exchanger }
        }
        WaterHeater::BoilerDirect { theta: t } => {
            with_boiler()?;
            if *t < theta {
                return Err("hot water: the boiler gives water that is colder than that in the pipes".into());
            }
            WaterSource::BoilerDirect { theta: *t }
        }
    };
    let gross = weekly_litres(shell.area);
    let boiler = match (&s.boiler, boilers) {
        (Some(b), 1) => Some(crate::boiler::boiler(b)?),
        (None, 0) => None,
        _ => return Err("heating: a boiler is named but not described, or described but not used".into()),
    };
    if !(s.fans >= 0.0 && s.dh_max > 350.0) {
        return Err("summer: the highest DH must be above 350 and the effect of fans not below 0 K".into());
    }
    Ok((
        emitter,
        Equipment {
            flows,
            balanced: None,
            shares,
            asked,
            cooling: None,
            buffer: None,
            ground: None,
            systems,
            boiler,
            boiler_power: s.boiler.as_ref().map_or(0.0, |b| 1000.0 * b.p_nom),
            boiler_place: s.boiler_place,
            water,
            water_place: s.water_place,
            litres: gross * tap_correction(s.taps.0, s.taps.1, s.taps.2, s.taps.3)?,
            litres_gross: gross,
            taps,
            programmer: s.programmer,
            theta_iich_plus,
            first: None,
            restart_base: None,
            coldest: None,
        },
    ))
}
