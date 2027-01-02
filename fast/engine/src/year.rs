//! The year of the rooms, hour by hour, in the order of `year/order.yaml` of the specification.

use crate::air::*;
use crate::calendar::Hour;
use crate::climate::Climate;
use crate::envelope::*;
use crate::fans::*;
use crate::openings::*;
use crate::room::*;
use crate::lighting::Lamps;
use crate::local_fans::*;
use crate::emitters::NO_COOLING_RESTART;
use crate::rules::*;
use crate::schedule::Schedule;
use crate::seasons::*;
use crate::shutters::*;
use crate::storage::Storage;
use crate::sunspace::{Lit, Neighbour, Reduced, State as SpaceState};
use crate::usage::Use;

/// Everything about one group of rooms that is known before the first hour.
pub struct Rooms<'a> {
    pub rules: &'a Rules,
    pub calc: Calc,
    pub hours: &'a [Hour],
    pub usage: Use<'a>,
    pub climate: &'a Climate,
    pub opaque: &'a Opaque,
    pub windows: &'a [Window],
    pub panes: &'a [std::rc::Rc<WindowYear>],
    pub room: Room,
    pub balance: AirBalance,
    pub volume: f64,
    /// Adult equivalents in the group. 0 in other uses than homes, whose people are in the timetables.
    pub n_adeq: f64,
    /// The rooms with their lamps, for the uses from 3 on. Homes have none here.
    pub lamps: Option<&'a Lamps>,
    pub i_clim: bool,
    /// Air can cross the group through its open windows: `openings::windows_crossed`.
    pub crossed: bool,
    pub httf: f64,
    pub heat: Emitter,
    pub cold: Emitter,
    /// Upper bound of the summer comfort for each hour of a day with the running mean: Th-D only.
    pub limits: Option<crate::summer::Limits>,
    /// Ceiling fans. They raise that bound and warm the air of the next hour.
    pub fans: &'a [Fans],
    /// Fans inside the emitters, for the energy use.
    pub local: &'a [LocalFan],
    /// The coil that dries the air while it cools, if there is one.
    pub coil: Coil,
    /// If more than one source cools the group: each with its part, the first the one of `coil`. Empty for one source.
    pub coolers: &'a [ColdPart],
    pub storage: Option<Storage>,
    /// Moisture indoors before the first hour, kg/kg. `None` takes that of the first hour outdoors.
    pub omega_first: Option<f64>,
    /// Air, radiant temperature, mass and moisture before the first hour, instead of the first values of YEAR.md.
    pub start: Option<[f64; 4]>,
    /// Operative temperature before the first hour.
    pub op_start: f64,
    /// Windows towards unheated spaces, which count only by the rule WINDOWS_TO_UNHEATED_SPACES. They have no shutter.
    pub inner: &'a [InnerWindow],
    /// Conductance of roller boxes in the windows, W/K.
    pub h_bays: f64,
    /// For a comparison: air, surface, mass and moisture at the end of every hour of another calculation. Each hour then starts from them.
    pub follow: Option<&'a [[f64; 4]]>,
    /// Stop after the first hour.
    pub first_hour_only: bool,
}

/// A window towards an unheated space: only the area that opens, m².
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct InnerWindow {
    pub alpha: f64,
    pub beta: f64,
    pub opens: f64,
    pub opening: OpeningKind,
}

/// The air that systems move in an hour. kg/s, the extracted air negative.
#[derive(Clone, Copy, Debug, Default)]
pub struct Moved {
    pub q_souffle: f64,
    pub t_souffle: f64,
    pub omega_souffle: f64,
    pub q_repris: f64,
    /// Outdoor air through windows that people open for fresh air, `q_m_aeration` of `ventilation-by-opening-windows`: not in homes.
    pub q_aeration: f64,
    /// Electricity of the fans and of the exchanger, Wh.
    pub electricity: f64,
}

impl Moved {
    /// `q` kg/s more blown in. Several systems may blow air into one group: what enters is then one flow with the heat and the moisture of all of them (`Entering::add`).
    #[inline]
    pub fn blow(&mut self, q: f64, t: f64, omega: f64) {
        if q > 0.0 {
            let all = self.q_souffle + q;
            let (mut a, mut b) = (self.q_souffle, q);
            // Two systems that blow in the same air, such as that outdoors: no rounding.
            if a == 0.0 || self.omega_souffle == omega {
                self.omega_souffle = omega;
            } else {
                let mixed = (a * self.omega_souffle + b * omega) / all;
                a *= C_A + C_V * self.omega_souffle;
                b *= C_A + C_V * omega;
                self.omega_souffle = mixed;
            }
            self.t_souffle = (a * self.t_souffle + b * t) / (a + b);
            self.q_souffle = all;
        }
    }
}

/// One of several coolers of a group: `equivalent-cooling-emitter-of-a-group` (Eqs. 796 and 797, pp. 519 and 520) and `water-balance-with-drying` (pp. 544 to 550).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ColdPart {
    /// `Rat_eff_fr`: its part of the cooling, and of the rooms whose air it dries. The parts add up to 1.
    pub rooms: f64,
    /// Its part of the cold that is asked for, with what is lost behind the emitters (Eq. 810, p. 524). These add up to 1 too.
    pub cold: f64,
    /// `None` for one that dries no air, such as a cooled floor.
    pub coil: Option<Coil>,
}

/// The part of the units that keep their temperature that has a declared fan, by the cooling, for the option only-with-declared-fans of `cooling-coils-of-the-emitters` (p. 527). Units that follow the need name their fans. What they leave of a machine with a refrigerant keeps its temperature too.
/// `coil`: that of the only cooler, if `coolers` is empty.
fn declared(all: &[LocalFan], coil: &Coil, coolers: &[ColdPart]) -> f64 {
    let of = |cooler: Option<usize>| all.iter().filter(|f| f.coil_of == cooler).map(|f| f.shares[1]).sum::<f64>();
    let keeps = |k: usize, coil: &Coil, rooms: f64| if !coil.modulated { rooms } else if coil.direct { (rooms - of(Some(k))).max(0.0) } else { 0.0 };
    let fans = of(None);
    let units: f64 = if coolers.is_empty() { keeps(0, coil, 1.0) } else { coolers.iter().enumerate().filter_map(|(k, c)| c.coil.map(|coil| keeps(k, &coil, c.rooms))).sum() };
    if fans >= units - 1e-9 { 1.0 } else { fans / units }
}

/// What an hour of the rooms gives to the equipment.
#[derive(Clone, Copy, Debug, Default)]
pub struct Asked {
    /// Hour of the year from 0.
    pub i: usize,
    pub need: Need,
    /// Cold for the water that condenses, beside that of `need`, Wh, 0 or below. In a group with several coolers that of the first: `Group::latent` has the others.
    pub latent: f64,
    pub now: Temperatures,
    pub aut_ch_eff: bool,
    pub aut_fr_eff: bool,
    pub lamps: f64,
    pub conductance: f64,
}

/// What the equipment gives back: heat that warms the rooms in the next hour, and what the generation is asked for.
#[derive(Clone, Copy, Debug, Default)]
pub struct Given {
    pub recup_conv: f64,
    pub recup_rad: f64,
    pub q_req_gen_ch: f64,
    pub q_req_gen_fr: f64,
    /// Electricity for heating, hot water and pumps, gas for heating and hot water, and electricity for cooling in the hour, Wh.
    pub used: [f64; 6],
    /// Water in its pipes was colder than -50 or warmer than 100 °C: `room::extreme`.
    pub extreme: bool,
}

/// The equipment of the house, or the conventional one of the Bbio.
pub trait Plant {
    /// `aut_ch`: the heating may run.
    fn air(&mut self, i: usize, theta_i: f64, omega_i: f64, aut_ch: bool) -> Moved;
    /// Heating setpoint of a restart, or 0 °C.
    fn restart(&mut self, _i: usize, _aut_ch_eff: bool, _h: &HourBalance, _mq_previous: f64) -> f64 {
        0.0
    }
    /// Cooling setpoint of a restart, or 100 °C.
    fn restart_cooling(&mut self, _i: usize, _aut_fr_eff: bool) -> f64 {
        crate::emitters::NO_COOLING_RESTART
    }
    /// Whether heating or cooling starts again in this hour (Eq. 848, p. 561), for the ventilation, which comes before `restart`. Only a group that a unit with coils serves says so.
    fn starts_again(&self, _i: usize, _aut_ch_eff: bool, _aut_fr_eff: bool) -> bool {
        false
    }
    /// Cold that a floor gives to the air and to the surfaces without air conditioning, W, 0 or below. `season`: that of the heating.
    fn cool_the_floor(&mut self, _i: usize, _season: bool, _h: &HourBalance, _theta_iifr: f64) -> Result<(f64, f64), String> {
        Ok((0.0, 0.0))
    }
    /// A cold coil in the air of the rooms cools them, and can dry their air.
    fn dries(&self) -> bool {
        false
    }
    /// It does so only after the second calculation of a ventilation unit: `Group::dries_after_the_unit`.
    fn dries_later(&self) -> bool {
        false
    }
    /// Heating water runs through pipes: their losses count in the need of the season.
    fn has_pipes(&self) -> bool {
        false
    }
    /// Temperatures of the tank at the end of the hour.
    fn tank(&self) -> [f64; 4] {
        [f64::NAN; 4]
    }
    /// Heat from the hour before the first one.
    fn before(&mut self) -> Given {
        Given::default()
    }
    fn hour(&mut self, _a: &Asked) -> Result<Given, String> {
        Ok(Given::default())
    }
}

/// The conventional ventilation of the Bbio (p. 325).
pub struct BbioPlant<'a> {
    pub climate: &'a Climate,
    /// Air blown in and drawn out in m³/h, both positive: in an hour that counts as empty and in one that counts as occupied (`Slot::i_vent`).
    flows: [[f64; 2]; 2],
    schedule: Option<&'a Schedule>,
    /// See `density`.
    dry: bool,
}

impl<'a> BbioPlant<'a> {
    /// The flows of a home, the same in every hour.
    pub fn constant(rules: &Rules, climate: &'a Climate, q_souffle: f64, q_repris: f64) -> Self {
        BbioPlant { climate, flows: [[q_souffle, q_repris]; 2], schedule: None, dry: dry_air(rules) }
    }

    /// Those of a use from 3 on, by the hours of its ventilation: `bbio_flows_of_other_uses`, as much in as out.
    pub fn by_hours(rules: &Rules, climate: &'a Climate, schedule: &'a Schedule, (empty, occupied): (f64, f64)) -> Self {
        BbioPlant { climate, flows: [[empty; 2], [occupied; 2]], schedule: Some(schedule), dry: dry_air(rules) }
    }
}

impl Plant for BbioPlant<'_> {
    #[inline]
    fn air(&mut self, i: usize, theta_i: f64, omega_i: f64, _aut_ch: bool) -> Moved {
        let a = &self.climate.air[i];
        let [q_souffle, q_repris] = self.flows[self.schedule.is_some_and(|s| s.slots[i].i_vent > 0.0) as usize];
        let (t, s, r) = bbio_ventilation(self.dry, a.t_e, a.we, q_souffle, q_repris, theta_i, omega_i);
        Moved { q_souffle: s, t_souffle: t, omega_souffle: a.we, q_repris: r, ..Default::default() }
    }
}

#[derive(Clone, Debug, Default)]
pub struct RoomsResult {
    /// Heating, cooling and lamps of each month, Wh.
    pub months: [[f64; 3]; 12],
    pub dates: Dates,
    /// Every day on which a permission changed: day, heating, cooling.
    pub changes: Vec<(i64, bool, bool)>,
    /// First hour of the year with a window open, 0 if none.
    pub first_open: usize,
    pub dh: f64,
    pub nbh: [f64; 3],
    pub hours_heating: u32,
    pub hours_cooling: u32,
    pub hours_open: u32,
    /// The state after the first hour, if the caller wanted only that: with the operative temperature of that hour.
    pub end: [f64; 4],
    pub end_op: f64,
}

/// What a caller may look at in an hour.
pub struct Trace<'a> {
    pub input: &'a HourInput,
    pub gains: &'a Gains,
    pub free: &'a Temperatures,
    /// Of each window: heat of the sun in its three ways and light, W and lm; the share of the shutter; the open area, m²; lux.
    pub bays: &'a [[f64; 7]],
    pub flows: &'a AirFlows,
    pub aut_fr: bool,
    pub open_flow: f64,
    /// Open area of all windows, also those towards unheated spaces, m².
    pub open_area: f64,
    pub moved: &'a Moved,
    pub limit: (f64, f64),
    pub i: usize,
    pub asked: &'a Asked,
    pub used: &'a [f64; 6],
    /// Electricity of the ceiling fans, Wh.
    pub fans: f64,
    pub rouv: f64,
    pub saison: u8,
    pub p_ib: f64,
    pub omega: f64,
    pub tank: [f64; 4],
    /// Heat of the sun through the first window in its three ways, W.
    pub sun_first: f64,
    /// Its shutter, 1 closed.
    pub shut_first: f64,
}

/// A flow of air from another part of the building: kg/s, °C and kg/kg.
#[derive(Clone, Copy, Debug)]
pub struct Arrival {
    pub q: f64,
    pub theta: f64,
    pub omega: f64,
}

impl Arrival {
    /// The air that several groups give, as one flow with their heat and their water. `None` if none gives any.
    pub fn together(from: impl Iterator<Item = Arrival>) -> Option<Arrival> {
        let (mut q, mut heat, mut water) = (0.0, 0.0, 0.0);
        for a in from {
            q += a.q;
            heat += a.q * (C_A + C_V * a.omega) * a.theta;
            water += a.q * a.omega;
        }
        (q > 0.0).then(|| Arrival { q, theta: heat / (C_A * q + C_V * water), omega: water / q })
    }
}

/// How the groups of a zone exchange air (pp. 133, 134 and 158).
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Exchange {
    /// Each has a balance of its own.
    None,
    /// Through a hall that only mixes what some give and others take, `imaginary-hall`.
    Imaginary,
    /// Through the group at this place, a real hall: a "groupe de circulation".
    Real(usize),
}

/// The temperatures of the groups of a zone in the order of p. 134: those that give air to the hall, the hall, and those that take from it. `hall`: q_m_hall of each group, `omega`: moisture at the end of the hour before.
/// A real hall is a group like the others. It gets the air of each group that gives, at its temperature at the end of this hour, and gives its own (`air-entering-a-group`, p. 159).
#[allow(clippy::too_many_arguments)]
pub(crate) fn temperatures_by_the_hall<P: Plant>(i: usize, exchange: Exchange, gs: &mut [Group], plants: &mut [P], moved: &[Moved], flows: &[AirFlows], hall: &[f64], omega: impl Fn(usize) -> f64) -> Result<(), String> {
    let real = if let Exchange::Real(h) = exchange { Some(h) } else { None };
    for k in 0..gs.len() {
        if hall[k] <= NO_FLOW && real != Some(k) {
            gs[k].temperatures(i, &mut plants[k], moved[k], flows[k], None)?;
        }
    }
    let mix = if let Some(h) = real {
        let given = Arrival::together((0..gs.len()).filter(|k| *k != h && hall[*k] < -NO_FLOW).map(|k| Arrival { q: -hall[k], theta: gs[k].asked().now.i_end, omega: omega(k) }));
        gs[h].temperatures(i, &mut plants[h], moved[h], flows[h], given)?;
        Some((gs[h].asked().now.i_end, omega(h)))
    } else if hall.iter().any(|q| *q > NO_FLOW) {
        imaginary_hall((0..gs.len()).map(|k| (hall[k], gs[k].asked().now.i_end, omega(k))))
    } else {
        return Ok(());
    };
    for k in 0..gs.len() {
        if hall[k] > NO_FLOW && real != Some(k) {
            gs[k].temperatures(i, &mut plants[k], moved[k], flows[k], mix.map(|(theta, omega)| Arrival { q: hall[k], theta, omega }))?;
        }
    }
    Ok(())
}

/// What `Group::begin` found for its hour.
#[derive(Default)]
struct Begun {
    h_ges: f64,
    s1: f64,
    s2: f64,
    s3: f64,
    /// Open area of the windows, and of those in the façades by direction in both divisions, m².
    total: f64,
    a1: [f64; 4],
    a2: [f64; 4],
    lamps: f64,
    limit: (f64, f64),
    fans_wh: f64,
    saison: u8,
    sun_first: f64,
    shut_first: f64,
}

/// What stands behind sunspaces in an hour.
struct Behind {
    /// Losses of walls and bridges, W/K, and sun on them, W.
    h: f64,
    sun: f64,
    windows: Vec<Option<Reduced>>,
}

/// What `Group::temperatures` found for its hour.
#[derive(Default)]
struct Warmed {
    asked: Asked,
    input: HourInput,
    gains: Gains,
    free: Temperatures,
    op_free: f64,
    flows: AirFlows,
    open_flow: f64,
    moved: Moved,
    water: f64,
    /// The air that entered, the moisture that people and things made in kg/h.
    entering: Entering,
    made: f64,
    /// Electricity of the fans inside the emitters, Wh.
    local: f64,
}

/// One group of rooms during the year. An hour has the steps `seasons`, `begin`, `temperatures` and `end`, so that something can stand between them for all groups at once:
/// after `begin` the ventilation and the balance of the air of the zone (`zone-air-balance`), after `temperatures` a hall that mixes the
/// air of the groups that end their hour first (`imaginary-hall`) and the equipment, and `end` replaces the state.
pub struct Group<'a> {
    r: &'a Rooms<'a>,
    pub out: RoomsResult,
    // Windows. Those that open alike share their state.
    kinds: Vec<OpeningKind>,
    kind_of: Vec<usize>,
    shutters: Vec<Shutter>,
    parts: Vec<([usize; 2], bool, f64, f64)>,
    inner: Vec<(usize, Option<(usize, usize)>, f64)>,
    opening: Vec<OpeningState>,
    rouv: Vec<f64>,
    branch: Vec<bool>,
    bays: Vec<[f64; 7]>,
    // Temperatures and moisture at the end of the hour before.
    theta_i: f64,
    theta_rm_fin: f64,
    mq: f64,
    op1: f64,
    op2: f64,
    /// Two and three hours before, as long as the year had begun.
    two_before: Option<f64>,
    three_before: Option<f64>,
    omega: f64,
    /// Cold for the water that condenses on each of `Rooms::coolers`, Wh, 0 or below.
    latents: Vec<f64>,
    given: Given,
    topj: f64,
    topj_1: f64,
    storage: Option<Storage>,
    fans: AllFans<'a>,
    fan_heat: f64,
    /// The fans inside the emitters: their speeds, and whether people were there in the hour before.
    speeds: Vec<Speed>,
    occupied: bool,
    lamps_before: f64,
    /// The season that a group without cooling would have with it: only its fans follow it in Th-C (p. 993).
    passive_season: bool,
    // Seasons.
    season: Season,
    eff: [bool; 367],
    aut_ch_eff: bool,
    aut_fr_eff: bool,
    sums: Sums,
    past: Vec<Day>,
    hourly: Past,
    by_hours: bool,
    at_once: bool,
    start_of_cooling: Option<StartOfCooling>,
    start_of_heating: Option<StartOfHeating>,
    today: Day,
    opened: bool,
    /// `None` for a group without a sunspace, which is nearly every one.
    behind: Option<Box<Behind>>,
    /// Temperature of the air of a sunspace that its inlets take in this hour.
    theta_an: Option<f64>,
    // The hour that is being calculated.
    b: Begun,
    w: Warmed,
}

impl<'a> Group<'a> {
    /// `given`: what the equipment gave in the hour before the first.
    pub fn new(r: &'a Rooms<'a>, given: Given) -> Self {
        let rules = r.rules;
        let calc = r.calc;
        let nw = r.windows.len();
        // Windows that open alike share their state.
        let mut kinds: Vec<OpeningKind> = Vec::new();
        let mut kind_of = vec![0usize; nw];
        let mut shutters = Vec::with_capacity(nw);
        let mut parts: Vec<([usize; 2], bool, f64, f64)> = Vec::with_capacity(nw);
        let mut sectors = Quadrants::new(rules);
        for (k, w) in r.windows.iter().enumerate() {
            kind_of[k] = kinds.iter().position(|x| *x == w.opening).unwrap_or_else(|| {
                kinds.push(w.opening);
                kinds.len() - 1
            });
            shutters.push(Shutter { protection: w.protection, outside: w.outside, control: w.control, second: w.second });
            let q = sectors.of(w.alpha, w.beta);
            parts.push(([q.map_or(0, |q| q.0), q.map_or(0, |q| q.1)], q.is_some(), w.area * w.rouvmax, PASSAGE[w.passage]));
        }
        let inner = if rules.buffer_windows == BufferWindows::Closest { r.inner } else { &[] };
        let inner: Vec<_> = inner
            .iter()
            .map(|w| {
                let k = kinds.iter().position(|x| *x == w.opening).unwrap_or_else(|| {
                    kinds.push(w.opening);
                    kinds.len() - 1
                });
                (k, sectors.of(w.alpha, w.beta), w.opens)
            })
            .collect();
        let opening = vec![OpeningState::default(); kinds.len()];
        let rouv = vec![0.0; kinds.len()];
        let branch = vec![false; nw];
        let bays = vec![[0.0; 7]; nw];

        // States, with the first values of YEAR.md.
        let mass = if calc == Calc::ThD && rules.summer_start == SummerStart::WarmMass { 19.0 } else { 18.0 };
        let [theta_i, theta_rm_fin, mq, omega] = r.start.unwrap_or([19.0, 19.0, mass, r.omega_first.unwrap_or(r.climate.air[0].we)]);
        let mut storage = r.storage.clone();
        if let Some(s) = &mut storage {
            s.push(mq);
        }
        let by_hours = rules.season_windows == SeasonWindows::Hours;
        let start_of_cooling = match calc {
            Calc::ThD => None,
            _ if r.usage.homes && rules.cooling_start == CoolingStart::Closest => Some(StartOfCooling::default()),
            _ if r.usage.cools_by_week && rules.cooling_start_by_week == CoolingStartByWeek::Closest => Some(StartOfCooling::of_a_week(r.usage.schedule.nb_h_occ_ref)),
            _ => None,
        };
        let at_once = calc != Calc::ThC || rules.season_at_once == SeasonAtOnce::Closest;
        Group {
            r, out: RoomsResult::default(), kinds, kind_of, shutters, parts, inner, opening, rouv, branch, bays,
            theta_i, theta_rm_fin, mq, op1: r.op_start, op2: r.op_start, two_before: None, three_before: None, omega, given,
            topj: 0.0, topj_1: 0.0, storage, fans: AllFans::new(r.fans, r.room.a_gr, r.volume, r.usage.fan_shares, r.usage.sleeps), fan_heat: 0.0, speeds: vec![Speed::Stopped; r.local.len()], occupied: false, lamps_before: 0.0, latents: vec![0.0; r.coolers.len()], passive_season: false,
            season: Season::FIRST, eff: [true; 367], aut_ch_eff: true, aut_fr_eff: false, sums: Sums::default(), past: Vec::with_capacity(400),
            hourly: if by_hours { Past::new() } else { Past::default() }, by_hours, at_once, start_of_cooling,
            start_of_heating: (calc != Calc::ThD && rules.heating_start == HeatingStart::Closest).then(StartOfHeating::default), today: Day::default(), opened: false, behind: None, theta_an: None, b: Begun::default(), w: Warmed::default(),
        }
    }

    /// Air temperature and moisture at the end of the hour before.
    #[inline(always)]
    pub fn air(&self) -> (f64, f64) {
        (self.theta_i, self.omega)
    }

    /// Operative temperature at the end of the hour before, without the variations of the emitter.
    #[inline(always)]
    pub fn operative(&self) -> f64 {
        self.op1
    }

    /// A machine cools it, in the use of energy.
    pub fn cooled(&self) -> bool {
        self.r.i_clim && self.r.calc == Calc::ThC
    }

    /// Whether the group is in its cooling season, or without cooling in the one that it would have with it: for what cools without a machine (p. 363, and the readings `season-of-an-uncooled-group` of
    /// `extra-ventilation` and `season-without-cooling` of `cooling-season-of-an-air-unit`). Known after `seasons`.
    #[inline(always)]
    pub fn cooling_season(&self) -> bool {
        self.passive_season
    }

    /// Whether the group is in its own heating season, `Aut_ch_pro`. Known after `seasons`.
    #[inline(always)]
    pub fn own_heating_season(&self) -> bool {
        self.season.aut_ch_pro
    }

    /// Whether the group is in its own cooling season with something that cools it. Known after `seasons`.
    #[inline(always)]
    pub fn own_cooling_season(&self) -> bool {
        self.r.i_clim && self.season.aut_fr_pro
    }

    /// What a sunspace needs of it in hour `i`. Known after `seasons`.
    pub fn beside_a_space(&self, i: usize) -> Neighbour {
        Neighbour { heats: self.season.aut_ch_pro, cools: self.season.aut_fr_pro, sleeps: self.r.usage.sleeps, occupied: self.r.usage.schedule.slots[i].i_occ, operative: self.op1 }
    }

    /// Walls of `h` W/K that take `sun` W without the space, and the windows with these numbers, stand behind a sunspace in this hour. For each of its sunspaces, before `begin`.
    pub fn stands_behind(&mut self, b: Reduced, h: f64, sun: f64, windows: &[usize]) {
        let all = self.behind.get_or_insert_with(|| Box::new(Behind { h: 0.0, sun: 0.0, windows: vec![None; self.r.windows.len()] }));
        all.h += h * b.walls;
        all.sun += sun * b.sun;
        for k in windows {
            all.windows[*k] = Some(b);
        }
    }

    /// Its air inlets take the air of a sunspace, with this temperature in this hour (T_AN, p. 142).
    pub fn breathes_from(&mut self, theta: f64) {
        self.theta_an = Some(theta);
    }

    #[inline(always)]
    pub fn air_at_the_inlets(&self) -> Option<f64> {
        self.theta_an
    }

    /// Whether the equipment takes over the season in hour `i`, as `seasons` does it: at the first hour of a day in Th-C.
    #[inline(always)]
    pub fn equipment_follows(&self, i: usize) -> bool {
        let h = &self.r.hours[i];
        let decides = if self.r.rules.season_hour == SeasonHour::Closest { h.ihj == 9 } else { h.hleg_deb == 9 };
        self.r.calc == Calc::ThC && h.ihj == 1 || self.at_once && (decides || i == 0)
    }

    /// Component `running-season-of-a-group`: the season of the generation for a group that is always connected to it. Between `seasons` and `begin` of an
    /// hour in which `equipment_follows`.
    pub fn heats_with(&mut self, i: usize, season: bool) {
        self.aut_ch_eff = season;
        self.eff[self.r.hours[i].j as usize] = season;
    }

    /// The same for the cooling.
    pub fn cools_with(&mut self, season: bool) {
        self.aut_fr_eff = season;
    }

    /// The cold that dries the air for each of `Rooms::coolers`, Wh, 0 or below.
    pub fn latents(&self) -> &[f64] {
        &self.latents
    }

    /// What the equipment is asked for in this hour. Known after `temperatures`.
    #[inline(always)]
    pub fn asked(&self) -> &Asked {
        &self.w.asked
    }

    /// Whether the heating may run in this hour. Known after `begin`.
    #[inline(always)]
    pub fn may_heat(&self) -> bool {
        self.aut_ch_eff
    }

    /// Whether the cooling may run in this hour. Known after `begin`.
    #[inline(always)]
    pub fn may_cool(&self) -> bool {
        self.r.i_clim && self.aut_fr_eff
    }

    /// Moisture of the air at the end of this hour. Known after `temperatures`.
    #[inline(always)]
    pub fn moisture(&self) -> f64 {
        self.w.water
    }

    /// Component `air-for-the-balance-of-water`: `more` kg/s of air and of water in it enter than `temperatures` had, below 0 for less. It changes the moisture alone. What dries the air comes after it: `dries_after_the_unit`.
    pub fn enters_too(&mut self, more: [f64; 2]) {
        let w = &mut self.w;
        w.entering.q += more[0];
        w.entering.q_omega += more[1];
        w.water = water_balance(&w.entering, w.made, self.r.volume, w.flows.rho_int, self.omega);
    }

    /// Components `cooling-coils-of-the-emitters` and `water-balance-with-drying`: the moisture at the end of the hour in a group with a cold coil in the air of its rooms, and the cold for the water that condenses on the first one, Wh, 0 or below. `latents` gets that of each.
    /// `q_sys_fr`: the cold that the group needs, 0 or below. `theta_i`: the mean temperature of its air.
    /// `speeds`: of the local fans.
    fn dried(r: &Rooms, omega: f64, speeds: &[Speed], latents: &mut [f64], (e, made, rho_int): (&Entering, f64, f64), q_sys_fr: f64, theta_i: f64) -> (f64, f64) {
        let by_fans = r.rules.drying == Drying::DeclaredFans;
        if r.i_clim && q_sys_fr < 0.0 && (!by_fans || r.local.iter().any(|f| f.shares[1] > 0.0)) {
            // With that rule only units with a declared fan dry the air, each of its own part of the rooms. The fans that do not say whose they are belong to the units that keep their temperature, all in the same part.
            let with_fans = if by_fans { declared(r.local, &r.coil, r.coolers) } else { 1.0 };
            // `cooler`: its number in the group, whose coils the fans name if they follow the need.
            let dried = |cooler: usize, part: f64, coil: &Coil, cold: f64| {
                if !coil.modulated {
                    let (end, cold) = water_balance_with_drying(e, made, r.volume, rho_int, omega, part * with_fans, coil.air(cold * with_fans, theta_i, 0.0), true);
                    return if with_fans == 1.0 { (end, cold) } else { (with_fans * end + (1.0 - with_fans) * water_balance(e, made, r.volume, rho_int, omega), cold) };
                }
                let fans = r.local.iter().zip(speeds).filter(|f| f.0.coil_of == Some(cooler)).map(|(f, speed)| (f.shares[1], f.flow(*speed)));
                water_balance_of_units(e, made, r.volume, rho_int, omega, part, coil, cold, theta_i, fans, with_fans)
            };
            if r.coolers.is_empty() {
                dried(0, 1.0, &r.coil, q_sys_fr)
            } else {
                // Each cools rooms of its own for the hour, and the next one begins with the mean of all (Eq. 837, p. 550).
                let mut mean = 0.0;
                for (k, (c, latent)) in r.coolers.iter().zip(latents.iter_mut()).enumerate() {
                    let (end, cold) = match &c.coil {
                        Some(coil) if c.rooms > 0.0 => dried(k, c.rooms, coil, c.cold * q_sys_fr),
                        _ => (water_balance(e, made, r.volume, rho_int, omega), 0.0),
                    };
                    mean += c.rooms * end;
                    *latent = cold;
                }
                (mean, latents[0])
            }
        } else {
            latents.fill(0.0);
            (water_balance(e, made, r.volume, rho_int, omega), 0.0)
        }
    }

    /// The same after the second calculation of a ventilation unit, with the air of `enters_too`: the order of `air-for-the-balance-of-water`.
    pub fn dries_after_the_unit(&mut self) {
        let w = &self.w;
        let (entering, made, rho, asked) = (w.entering, w.made, w.flows.rho_int, w.asked);
        (self.w.water, self.w.asked.latent) = Self::dried(self.r, self.omega, &self.speeds, &mut self.latents, (&entering, made, rho), asked.need.q_sys_fr, asked.now.i_mean);
    }

    /// Hour `i`, from 0: whether the group may be heated and cooled. It comes before `begin`.
    #[inline(always)]
    pub fn seasons(&mut self, i: usize) -> Result<(), String> {
        let r = self.r;
        let (rules, calc) = (r.rules, r.calc);
        let h = &r.hours[i];
        let j = h.j as usize;
        let adaptive = r.climate.adaptive[j - 1];
        let midnight = h.ihj == 1;

        // The permission of the generation follows at midnight in Th-C, at 9 h in Th-D and with the season in Th-B.
        if midnight && calc == Calc::ThC {
            self.aut_ch_eff = self.season.aut_ch_pro;
            self.aut_fr_eff = self.season.aut_fr_pro;
            self.eff[j] = self.aut_ch_eff;
        }
        // Rule SEASON_AT_8_UTC: the hour of winter time, also in summer time.
        let decides = if rules.season_hour == SeasonHour::Closest { h.ihj == 9 } else { h.hleg_deb == 9 };
        if decides {
            // Components season-day-totals to season-dates.
            if self.opened {
                self.today.aut_ch_pro = self.season.aut_ch_pro;
                self.today.aut_ch_eff = self.eff[j - 1];
                self.past.insert(0, self.today);
                self.past.truncate(29);
            }
            self.today = Day::default();
            self.opened = true;
            let mut s = if self.by_hours {
                self.hourly.sums(rules, j as i64, r.room.a_gr, &self.past, &self.season, &self.sums)
            } else {
                season_running_sums(rules, j as i64, r.room.a_gr, &self.past, self.season.nb_redemarrage, &self.sums)
            };
            s.settle()?;
            self.sums = s;
            let input = SeasonInput {
                calc,
                j: j as i64,
                i_clim: r.i_clim || (calc == Calc::ThC && r.usage.homes && rules.summer_season == SummerSeason::Closest),
                adaptive,
                nb_h_occ_ref: r.usage.schedule.nb_h_occ_ref,
                warm_enough: self.start_of_cooling.as_ref().map(StartOfCooling::warm_enough),
                aut_ch_eff_1: self.eff[j - 1],
            };
            // Only this decision sees the sum of the rule: the next day goes on from the sums of the text.
            if let Some(x) = &mut self.start_of_heating {
                (s.mg_dh_ch, s.nb_h_occ_somme_ch) = x.sums(cold_sum_runs(rules, j as i64, &self.past));
            }
            let new = season_of_the_day(rules, &input, &s, &self.season);
            self.passive_season = if r.i_clim || calc == Calc::ThD {
                new.aut_fr_pro
            } else {
                season_of_the_day(rules, &SeasonInput { i_clim: true, ..input }, &self.sums, &Season { aut_fr_pro: self.passive_season, ..self.season }).aut_fr_pro
            };
            if j > 1 && (new.aut_ch_pro, new.aut_fr_pro) != (self.season.aut_ch_pro, self.season.aut_fr_pro) {
                self.out.changes.push((j as i64, new.aut_ch_pro, new.aut_fr_pro));
            }
            season_dates(j as i64, (new.aut_ch_pro, new.aut_fr_pro), (self.season.aut_ch_pro, self.season.aut_fr_pro), &mut self.out.dates);
            self.hourly.season(j as i64, &self.season, &new);
            self.season = new;
        }
        if calc == Calc::ThB || (self.at_once && (decides || i == 0)) {
            self.aut_ch_eff = self.season.aut_ch_pro;
            self.aut_fr_eff = self.season.aut_fr_pro;
            self.eff[j] = self.aut_ch_eff;
        }
        Ok(())
    }

    /// The shutters, the windows that people open, sun, light and lamps of hour `i`.
    #[inline(always)]
    pub fn begin(&mut self, i: usize) {
        let r = self.r;
        let (rules, calc) = (r.rules, r.calc);
        let thd = calc == Calc::ThD;
        let nw = r.windows.len();
        let h = &r.hours[i];
        let slot = &r.usage.schedule.slots[i];
        let air = &r.climate.air[i];
        let j = h.j as usize;
        let adaptive = r.climate.adaptive[j - 1];
        let theta_rm = r.climate.theta_rm[j - 1];
        let midnight = h.ihj == 1;

        let mut saison = self.season.saison;
        if thd && adaptive && self.season.aut_ch_pro && rules.heat_in_period == HeatInPeriod::FirstHour {
            self.aut_ch_eff = false;
            saison = if self.season.aut_fr_pro { 1 } else { 2 };
        }

        // Component yesterdays-highest-temperature, p. 187.
        let highest = self.topj.max(self.op1);
        if thd && rules.shutter_day == ShutterDay::Closest {
            // The day of the shutters ends at 21 h UTC, and the hour that has just ended belongs to the new one.
            let rolls = i % 24 == 21;
            if rolls {
                self.topj_1 = self.topj;
            }
            self.topj = if rolls || i == 0 { self.op1 } else { highest };
        } else if midnight && j > 1 {
            self.topj_1 = highest;
            self.topj = 0.0;
        } else {
            self.topj = highest;
        }

        let mut limit = match &r.limits {
            Some(l) => l.hour(rules, h, theta_rm, adaptive),
            None => (0.0, 0.0),
        };
        let mut fans_wh = 0.0;
        if !r.fans.is_empty() {
            let (warmer, electricity) = self.fans.hour(rules, h, &FanHour {
                season: if thd { adaptive } else { self.passive_season },
                occupied: slot.i_occ,
                theta_iifr_plus: r.usage.theta_iifr_plus,
                dtheta_conf_adapt: if rules.fans_setpoint == FansSetpoint::Closest { 0.0 } else { limit.1 },
                theta_op_1: self.op1,
                theta_i_1: self.theta_i,
                theta_rm_1: self.theta_rm_fin,
            });
            limit.0 += warmer;
            fans_wh = electricity;
        }

        // Windows: how far shutters are closed and panes open.
        let sh = ShutterHour { calc, adaptive, saison, i_occ: slot.i_occ, i_occ_gpm: slot.i_occ_gpm, wind: air.wind, topj_1_max: self.topj_1, family: r.usage.family, p_occ: r.usage.p_occ, p_derog: r.usage.p_derog };
        let oh = OpeningHour {
            calc,
            cooled: r.i_clim && calc == Calc::ThC,
            hleg: h.hleg,
            hleg_deb: h.hleg_deb,
            // P. 90: without cooling the group has no season for it, so its windows know only that it is heated. Rule SUMMER_SEASON_WITHOUT_COOLING changes that for shutters alone.
            saison: if calc == Calc::ThC && !r.i_clim && saison == 4 { 3 } else { saison },
            aut_fr_pro: self.season.aut_fr_pro,
            i_occ: slot.i_occ,
            pocc: r.usage.p_occ,
            theta_ext: air.t_e,
            theta_iifr_plus: r.usage.theta_iifr_plus,
            theta_iifr: slot.theta_iifr,
            dtheta_conf_adapt: if thd && rules.windows_setpoint == WindowsSetpoint::Closest { 0.0 } else { limit.1 },
            theta_op_1: self.op1,
            theta_op_2: self.op2,
        };
        // Bound once, so that the loop need not look them up again for every window.
        let (kinds, kind_of, shutters, parts, inner) = (&self.kinds[..], &self.kind_of[..nw], &self.shutters[..nw], &self.parts[..nw], &self.inner[..]);
        let (opening, rouv, branch, bays) = (&mut self.opening[..kinds.len()], &mut self.rouv[..kinds.len()], &mut self.branch[..nw], &mut self.bays[..nw]);
        let (op1, two_before, three_before) = (self.op1, self.two_before, self.three_before);
        let panes = &r.panes[..nw];
        let behind = self.behind.as_deref();
        let mut open = false;
        for (k, kind) in kinds.iter().enumerate() {
            rouv[k] = window_opening(rules, kind, &oh, &mut opening[k]);
            open |= rouv[k] > 0.0;
        }
        let (mut h_ges, mut s1, mut s2, mut s3, mut light) = (r.h_bays, 0.0, 0.0, 0.0, 0.0);
        let (mut sun_first, mut shut_first) = (0.0, 0.0);
        let (mut total, mut a1, mut a2) = (0.0, [0.0; 4], [0.0; 4]);
        for k in 0..nw {
            let y = &panes[k];
            let mut p = &y.panes[i];
            // Component window-heat-and-light: b_therm_b, b_solaire_b and b_ecl_b. The shutters see the light behind the space too.
            let reduced;
            let space = behind.and_then(|b| b.windows[k]);
            if let Some(b) = space {
                let times = |x: [f64; 2], by: f64| [x[0] * by, x[1] * by];
                reduced = Pane { s1: times(p.s1, b.sun), s2: times(p.s2, b.sun), s3: times(p.s3, b.sun), light: times(p.light, b.light), etp: p.etp * b.light };
                p = &reduced;
            }
            let mut c = Closing::default();
            let mut automatic = false;
            if shutters[k].protection == Protection::Venetian {
                let mut jour = false;
                if let Control::Automatic(a) = &shutters[k].control {
                    automatic = true;
                    jour = day_of_the_control(rules, a, saison, p.etp, h.hleg, h.hleg_deb);
                }
                c = venetian_blinds(rules, &shutters[k], &sh, p.etp, jour);
            } else if shutters[k].protection != Protection::None {
                let (mut jour, mut auto) = (false, 0.0);
                if let Control::Automatic(a) = &shutters[k].control {
                    automatic = true;
                    let settled;
                    let a = if a.assumed && rules.assumed_limits == AssumedLimits::Closest {
                        branch[k] = warm_by_direction(two_before, three_before);
                        // The branch is known: no limit may change it.
                        settled = Automation { toph_limh: f64::INFINITY, toph_limb: f64::NEG_INFINITY, ..*a };
                        &settled
                    } else {
                        a
                    };
                    let x = shutter_automation(rules, a, r.usage.family == 0, saison, slot.i_occ, p.etp, h.hleg, h.hleg_deb, op1, &mut branch[k]);
                    jour = x.0;
                    auto = x.1;
                }
                c = shutter_closing(rules, &shutters[k], &sh, p.etp, jour, auto);
            }
            let q = c.ratio();
            let o = 1.0 - q;
            let lost = window_conductance(&y.h, automatic, &c);
            h_ges += space.map_or(lost, |b| lost * b.windows);
            s1 += o * p.s1[0] + q * p.s1[1];
            s2 += o * p.s2[0] + q * p.s2[1];
            s3 += o * p.s3[0] + q * p.s3[1];
            let lit = if shutters[k].second { light_behind_a_screen(p.light, y.screen * p.etp, &c, glare_protection(&shutters[k], &sh, p.etp)) } else { o * p.light[0] + q * p.light[1] };
            light += lit;
            bays[k] = [o * p.s1[0] + q * p.s1[1], o * p.s2[0] + q * p.s2[1], o * p.s3[0] + q * p.s3[1], lit, q, 0.0, p.etp];
            if k == 0 {
                sun_first = s1 + s2 + s3;
                shut_first = q;
            }
            if open && rouv[kind_of[k]] > 0.0 {
                let (d, facade, max, passage) = parts[k];
                let a = open_area(rouv[kind_of[k]], max, q, passage);
                total += a;
                bays[k][5] = a;
                if facade {
                    a1[d[0]] += a;
                    a2[d[1]] += a;
                }
            }
        }
        for (k, facade, opens) in inner {
            let a = rouv[*k] * opens;
            total += a;
            if let Some(d) = facade {
                a1[d.0] += a;
                a2[d.1] += a;
            }
        }
        if open {
            self.out.hours_open += 1;
            if self.out.first_open == 0 {
                self.out.first_open = i + 1;
            }
        }
        let lamps = match r.lamps {
            None => r.usage.lamps(rules, slot, light, r.room.a_gr),
            Some(l) => {
                let mut by_room = [0.0; 2];
                for (b, kind) in bays.iter().zip(&l.windows) {
                    by_room[(*kind == 2) as usize] += b[3];
                }
                l.power(slot.i_ecl, by_room, r.room.a_gr)
            }
        };
        self.b = Begun { h_ges, s1, s2, s3, total, a1, a2, lamps, limit, fans_wh, saison, sun_first, shut_first };
    }

    /// The temperatures, the need of heat and cold and the moisture. `flows` are the leaks and inlets of this group, `hall` the air that it takes from a hall.
    #[inline(always)]
    pub fn temperatures<P: Plant>(&mut self, i: usize, plant: &mut P, moved: Moved, flows: AirFlows, hall: Option<Arrival>) -> Result<(), String> {
        let r = self.r;
        let rules = r.rules;
        let b = &self.b;
        let slot = &r.usage.schedule.slots[i];
        let air = &r.climate.air[i];
        let (theta_i, theta_rm_fin, mq, omega, aut_ch_eff, aut_fr_eff) = (self.theta_i, self.theta_rm_fin, self.mq, self.omega, self.aut_ch_eff, self.aut_fr_eff);
        let mut e = Entering::default();
        match self.theta_an {
            None => e.add(flows.q_m_neuf_def + flows.q_m_neuf_ea, air.t_e, air.we),
            // Reading air-from-a-buffer-space of `air-entering-a-group`: at the temperature of the space, with the moisture of outdoors.
            Some(t) => {
                e.add(flows.q_m_neuf_def, air.t_e, air.we);
                e.add(flows.q_m_neuf_ea, t, air.we);
            }
        }
        let mut open_flow = 0.0;
        if b.total > 0.0 {
            open_flow = window_airflow(rules, r.crossed, b.total, &b.a1, &b.a2, r.httf, air.wind, air.t_e, theta_i).1;
        }
        // Eq. 256 (p. 271): the larger of the two, not their sum.
        if moved.q_aeration > open_flow {
            open_flow = moved.q_aeration;
        }
        if open_flow > 0.0 {
            e.add(open_flow, air.t_e, air.we);
        }
        if moved.q_souffle > 0.0 {
            e.add(moved.q_souffle, moved.t_souffle, moved.omega_souffle);
        }
        if let Some(a) = hall {
            e.add(a.q, a.theta, a.omega);
        }

        // The temperatures.
        let (h_gei, theta_ei_eq) = e.equivalent(air.t_e);
        // Rule LAMPS_WARM_NEXT_HOUR: the rooms get the heat of the lamps an hour later.
        let warm = if rules.lamps_next_hour == LampsNextHour::Closest { self.lamps_before } else { b.lamps };
        self.lamps_before = b.lamps;
        let heat = r.usage.heat(i, r.n_adeq, r.room.a_gr) + 0.5 * warm;
        let gains = Gains { f_s1: b.s1, f_s3: b.s3, conv: heat + self.given.recup_conv + self.fan_heat, rad: heat + self.given.recup_rad };
        // Behind a sunspace the walls lose something else in every hour.
        let behind = self.behind.as_mut().map(|b| (std::mem::take(&mut b.h), std::mem::take(&mut b.sun)));
        let changed;
        let (room, on_walls) = match behind {
            None => (&r.room, 0.0),
            Some((h, sun)) => {
                changed = r.room.with_walls(r.room.h_th_kpt + h)?;
                (&changed, sun)
            }
        };
        let slow = match &mut self.storage {
            Some(s) => s.hour(rules, i + 1),
            None => 0.0,
        };
        let input = HourInput {
            h_gei,
            theta_ei_eq,
            theta_e: air.t_e,
            h_ges: b.h_ges,
            phi_sl: b.s2,
            phi_sh: r.opaque.phi_sh[i] + on_walls,
            phi_slow: slow,
            theta_mq_previous: mq,
        };
        // With wind outside and open shutters this may hold in one hour and not in the next.
        r.room.check_windows(b.h_ges)?;
        let y = hour_balance(rules, room, &input, group_gains(rules, room, &gains));
        let op_free = y.free.op_mean(rules);
        let again = plant.restart(i, aut_ch_eff, &y, mq);
        let again_fr = plant.restart_cooling(i, r.i_clim && aut_fr_eff);
        let mut n = need(
            rules,
            &y,
            &NeedInput {
                theta_iich: slot.theta_iich.max(again),
                theta_iifr: slot.theta_iifr.min(again_fr),
                aut_ch: aut_ch_eff,
                aut_fr: r.i_clim && aut_fr_eff,
                i_clim: r.i_clim,
                theta_i_fin: theta_i,
                theta_rm_fin: theta_rm_fin,
            },
            &r.heat,
            &r.cold,
        );
        let floor = plant.cool_the_floor(i, aut_ch_eff, &y, slot.theta_iifr)?;
        n.conv += floor.0;
        n.rad += floor.1;
        let now = y.with_power(n.conv, n.rad);
        // The trials for the first hour may start from anywhere.
        if !r.first_hour_only {
            y.free.check()?;
            now.check()?;
        }

        // Component fans-of-the-emitters, after the need and before the air is dried.
        let mut local = 0.0;
        if !r.local.is_empty() && r.calc == Calc::ThC {
            let cools = r.i_clim && aut_fr_eff;
            let h = LocalHour { season: [aut_ch_eff, cools], restart: again > 0.0 || again_fr < NO_COOLING_RESTART, occupied: slot.i_occ, occupied_before: self.occupied, needs: n.q_sys_ch > 0.0 || n.q_sys_fr < 0.0, area: r.room.a_gr };
            // A fan coil loses no heat behind it, so that it gives its share of what the rooms get.
            let heat = if n.q_sys_ch > 0.0 { n.conv + n.rad } else { 0.0 };
            for (f, speed) in r.local.iter().zip(&mut self.speeds) {
                *speed = f.speed(&h, f.shares[0] * heat, f.shares[1] * -n.q_sys_fr, *speed);
                local += f.electricity(*speed);
            }
            self.occupied = slot.i_occ;
        }

        let made = r.usage.moisture(i, r.n_adeq, r.room.a_gr);
        // What dries the air changes neither the temperatures nor the need of this hour (component cooling-need-with-drying, p. 528).
        let (water, latent) = if plant.dries() && !plant.dries_later() {
            Self::dried(r, omega, &self.speeds, &mut self.latents, (&e, made, flows.rho_int), n.q_sys_fr, now.i_mean)
        } else {
            self.latents.fill(0.0);
            (water_balance(&e, made, r.volume, flows.rho_int, omega), 0.0)
        };

        // The equipment, whose losses warm the rooms in the next hour.
        let asked = Asked { i, need: n, latent, now, aut_ch_eff: aut_ch_eff, aut_fr_eff: r.i_clim && aut_fr_eff, lamps: b.lamps, conductance: 0.0 };
        self.w = Warmed { asked, input, gains, free: y.free, op_free, flows, open_flow, moved, water, entering: e, made, local };
        Ok(())
    }

    /// Adds up the hour and replaces the state. `given` comes from the equipment, `pipes` says whether heating water runs through pipes.
    #[inline(always)]
    pub fn end(&mut self, i: usize, given: Given, pipes: bool, tank: [f64; 4], look: &mut impl FnMut(&Trace)) -> Result<(), String> {
        let r = self.r;
        let (rules, calc) = (r.rules, r.calc);
        let thd = calc == Calc::ThD;
        let h = &r.hours[i];
        let slot = &r.usage.schedule.slots[i];
        let adaptive = r.climate.adaptive[h.j as usize - 1];
        let theta_rm = r.climate.theta_rm[h.j as usize - 1];
        let (b, w) = (&self.b, &self.w);
        let (n, now) = (w.asked.need, w.asked.now);
        let own = own_need(rules, calc, pipes);
        self.given = given;
        if self.by_hours {
            let (cold, warm) = comfort_gaps(rules, w.op_free, slot.theta_iich, slot.theta_iifr, theta_rm);
            let occ = slot.i_occ as u8 as f64;
            self.hourly.occ.push(occ);
            self.hourly.cold.push(occ * cold);
            self.hourly.warm.push(occ * warm);
            self.hourly.heat.push(if own { n.ch_brut } else { self.given.q_req_gen_ch });
            self.hourly.cool.push(if own { -n.fr_brut } else { self.given.q_req_gen_fr });
        }
        if let Some(s) = &mut self.start_of_cooling {
            s.hour(w.op_free, warm_limit(rules, slot.theta_iifr, theta_rm), slot.i_occ);
        }
        if let Some(s) = &mut self.start_of_heating {
            s.hour(w.op_free, slot.theta_iich, slot.i_occ);
        }
        if slot.i_occ {
            let (cold, warm) = comfort_gaps(rules, w.op_free, slot.theta_iich, slot.theta_iifr, theta_rm);
            self.today.nb_h_occ += 1.0;
            self.today.dh_ch += cold;
            self.today.dh_fr += warm;
        }
        if own {
            self.today.b_ch += n.ch_brut;
            self.today.b_fr -= n.fr_brut;
        } else {
            self.today.b_ch += self.given.q_req_gen_ch;
            self.today.b_fr += self.given.q_req_gen_fr;
        }
        let month = &mut self.out.months[h.imois as usize - 1];
        month[0] += n.q_sys_ch;
        month[1] -= n.q_sys_fr;
        month[2] += b.lamps;
        self.out.hours_heating += (n.q_sys_ch > 0.0) as u32;
        self.out.hours_cooling += (n.q_sys_fr < 0.0) as u32;
        let op_end = now.op_end(rules);
        if thd && adaptive && slot.i_occ {
            // Component summer-degree-hours, p. 1403.
            let over = op_end - b.limit.0;
            self.out.dh += over.max(0.0);
            for (k, n) in self.out.nbh.iter_mut().enumerate() {
                *n += (op_end >= b.limit.0 + k as f64) as u8 as f64;
            }
        }
        look(&Trace { input: &w.input, gains: &w.gains, free: &w.free, bays: &self.bays, flows: &w.flows, aut_fr: self.season.aut_fr_pro, open_flow: w.open_flow, open_area: b.total, moved: &w.moved, limit: b.limit, i, asked: &w.asked, used: &self.given.used, fans: b.fans_wh + w.local, rouv: self.rouv.first().copied().unwrap_or(0.0), saison: b.saison, p_ib: w.flows.p_ib, omega: w.water, tank, sun_first: b.sun_first, shut_first: b.shut_first });

        let (mut now, mut water, mut op_end) = (now, w.water, op_end);
        if let Some(f) = r.follow {
            [now.i_end, now.s_end, now.mq_end] = [f[i][0], f[i][1], f[i][2]];
            if !f[i][3].is_nan() {
                water = f[i][3];
            }
            op_end = now.op_end(rules);
        }
        // Only now the state is replaced.
        self.fan_heat = b.fans_wh + w.local;
        self.theta_i = now.i_end;
        self.theta_rm_fin = now.rm_end();
        self.mq = now.mq_end;
        self.three_before = self.two_before;
        self.two_before = Some(self.op1);
        self.op2 = self.op1;
        self.op1 = op_end - n.delta_op;
        self.omega = water;
        if let Some(s) = &mut self.storage {
            s.push(self.mq);
        }
        if r.first_hour_only {
            self.out.end = [self.theta_i, self.theta_rm_fin, self.mq, self.omega];
            self.out.end_op = self.op1;
            return Ok(());
        }
        if !(self.theta_i.is_finite() && self.mq.is_finite() && self.omega.is_finite()) {
            return Err(format!("the calculation left the numbers in hour {} of the year", i + 1));
        }
        Ok(())
    }
}

/// The year of a group that shares its air and its equipment with no other.
pub fn run<P: Plant>(r: &Rooms, plant: &mut P, mut look: impl FnMut(&Trace)) -> Result<RoomsResult, String> {
    let mut g = Group::new(r, plant.before());
    // Any pressure would do. This one stands near the answer.
    let mut pressure = FIRST_PRESSURE;
    let pipes = plant.has_pipes();
    for i in 0..r.hours.len() {
        g.seasons(i)?;
        g.begin(i);
        let air = &r.climate.air[i];
        let (theta_i, omega) = g.air();
        let moved = plant.air(i, theta_i, omega, g.may_heat());
        let flows = r.balance.solve_behind(g.theta_an, air.t_e, air.we, air.wind, theta_i, omega, moved.q_souffle + moved.q_repris, pressure);
        pressure = flows.p_ib;
        g.temperatures(i, plant, moved, flows, None)?;
        // The equipment, whose losses warm the rooms in the next hour.
        let given = plant.hour(g.asked())?;
        g.end(i, given, pipes, plant.tank(), &mut look)?;
        if r.first_hour_only {
            break;
        }
    }
    Ok(g.out)
}

/// The year of the groups of zones that stand together: a zone whose groups share their air, or zones with a sunspace between them, which takes heat from all of them in the same hour. A zone has one pressure for all
/// its groups (`zone-air-balance`), and a hall, or with `Exchange::None` one for each group. Each group has its own equipment. The order in an hour is that of p. 134. `zones`: how many groups each has, and how they
/// share their air. `spaces`: the sunspaces before these groups, whose first one is `first` in the building. `look` also gets the number of the group.
pub(crate) fn run_zones<P: Plant>(groups: &[Rooms], zones: &[(usize, Exchange)], (spaces, first): (&[&Lit], usize), plants: &mut [P], mut look: impl FnMut(usize, &Trace)) -> Result<Vec<RoomsResult>, String> {
    let n = groups.len();
    if n == 0 || plants.len() != n || zones.iter().map(|z| z.0).sum::<usize>() != n || zones.iter().any(|z| z.0 == 0) {
        return Err("a zone needs at least one group, and each group its equipment".into());
    }
    let (hours, climate) = (groups[0].hours, groups[0].climate);
    let mut gs: Vec<Group> = groups.iter().zip(plants.iter_mut()).map(|(r, p)| Group::new(r, p.before())).collect();
    let mut guess = vec![FIRST_PRESSURE; n];
    let (mut moved, mut states, mut flows, mut hall) = (vec![Moved::default(); n], Vec::with_capacity(n), Vec::with_capacity(n), Vec::with_capacity(n));
    let mut between = vec![SpaceState::default(); spaces.len()];
    for i in 0..hours.len() {
        states.clear();
        for g in &mut gs {
            g.seasons(i)?;
        }
        for (x, s) in spaces.iter().zip(&mut between) {
            x.hour(i, hours, climate, s, &mut gs, first);
        }
        for (k, g) in gs.iter_mut().enumerate() {
            g.begin(i);
            let (theta_i, omega) = g.air();
            moved[k] = plants[k].air(i, theta_i, omega, g.may_heat());
            states.push((&groups[k].balance, theta_i, omega, moved[k].q_souffle + moved[k].q_repris, g.theta_an));
        }
        let air = &climate.air[i];
        let mut from = 0;
        for &(size, exchange) in zones {
            let r = from..from + size;
            from = r.end;
            if exchange == Exchange::None {
                for k in r {
                    let s = &states[k];
                    let f = s.0.solve_behind(s.4, air.t_e, air.we, air.wind, s.1, s.2, s.3, guess[k]);
                    guess[k] = f.p_ib;
                    gs[k].temperatures(i, &mut plants[k], moved[k], f, None)?;
                }
                continue;
            }
            zone_air_balance(&states[r.clone()], air.t_e, air.we, air.wind, guess[r.start], &mut flows, &mut hall);
            guess[r.start] = flows[0].p_ib;
            temperatures_by_the_hall(i, exchange, &mut gs[r.clone()], &mut plants[r.clone()], &moved[r.clone()], &flows, &hall, |k| states[r.start + k].2)?;
        }
        for (k, g) in gs.iter_mut().enumerate() {
            let given = plants[k].hour(g.asked())?;
            g.end(i, given, plants[k].has_pipes(), plants[k].tank(), &mut |t: &Trace| look(k, t))?;
        }
    }
    Ok(gs.into_iter().map(|g| g.out).collect())
}

/// Where the search for the pressure indoors starts in the first hour, Pa.
pub const FIRST_PRESSURE: f64 = 9.81 * 100.0 * 0.05;

/// Whether the season looks at the need of the rooms, and not at what the generation is asked for, with the losses of the pipes.
fn own_need(rules: &Rules, calc: Calc, has_pipes: bool) -> bool {
    match calc {
        Calc::ThB => true,
        Calc::ThC => false,
        Calc::ThD => rules.summer_needs == SummerNeeds::Emitters && !has_pipes,
    }
}
