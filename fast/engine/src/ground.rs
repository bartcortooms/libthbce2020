//! The ground as the source of a heat pump: `ground-temperature-of-the-month` (p. 920), `heat-pump-water-source` (pp. 919 to 926) for water in
//! probes, `heat-pump-soil-source` (pp. 933 and 934) for pipes with refrigerant, `heat-pump-source-pumps` (pp. 926 to 928) and
//! `source-electricity-by-use` (p. 687).

use crate::cooled_floor::CooledFloor;
use std::f64::consts::PI;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GroundPump {
    Permanent,
    OnDemand,
    /// It follows the load, but gives at least 30 % while it runs.
    Variable,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum GroundPipes {
    /// Water that cools by so many K in the machine, and its pump in W.
    Water { cooling: f64, pump: GroundPump, power: f64 },
    Refrigerant,
}

#[derive(Clone, Debug)]
pub struct Ground {
    pub pipes: GroundPipes,
    /// Undisturbed ground of each month, °C.
    months: [f64; 12],
    /// K for each W that goes into the ground: the resistance of a metre over the length.
    r: f64,
    /// Heat that went into the ground in the hour before, W. Below 0 where the machine took it.
    into: f64,
    /// The part of it that the exchanger of a cooled floor gave.
    into_by_floor: f64,
    pub floor: Option<CooledFloor>,
}

/// Table 245: temperature of the soil, and of the test bath in which a machine does the same.
const SOIL: [f64; 4] = [-5.0, 0.0, 5.0, 10.0];
const BATH: [f64; 4] = [-4.0, 1.5, 4.0, 6.5];

/// What a machine for heating and hot water did in an hour.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct GroundLoad {
    /// Part of the hour for hot water, part that it left for the heating, and load of the heating in that part.
    pub water: f64,
    pub free: f64,
    pub heating: f64,
    /// Heat taken out of the ground, Wh.
    pub taken: f64,
    /// It only heats rooms: outside the season its pump counts nowhere (reading hours-in-which-it-counts).
    pub rooms_only: bool,
}

/// Component `ground-temperature-of-the-month`, Eqs. 1408 and 1409 (p. 920), for the months from January.
pub(crate) fn months(coldest: f64, warmest: f64, coldest_month: f64) -> [f64; 12] {
    let (a, b) = ((coldest + warmest) / 2.0, (warmest - coldest) / 2.0);
    std::array::from_fn(|m| a + b * (2.0 * PI * (m + 1) as f64 / 12.0 + PI * (1.5 - coldest_month / 6.0)).sin())
}

/// Eq. 1464 (p. 934): the test bath that stands for soil of this temperature.
#[inline]
pub(crate) fn bath(fluid: f64) -> f64 {
    let i = SOIL[1..3].iter().filter(|s| fluid > **s).count();
    let share = ((fluid - SOIL[i]) / (SOIL[i + 1] - SOIL[i])).clamp(0.0, 1.0);
    BATH[i] + share * (BATH[i + 1] - BATH[i])
}

impl Ground {
    pub fn new(pipes: GroundPipes, coldest: f64, warmest: f64, coldest_month: f64, r_b: f64, length: f64) -> Result<Ground, String> {
        let fits = warmest >= coldest && (1.0..=12.0).contains(&coldest_month) && r_b >= 0.0 && length > 0.0;
        if !fits || matches!(pipes, GroundPipes::Water { cooling, power, .. } if !(cooling >= 0.0 && power >= 0.0)) {
            return Err("ground: the temperatures, the pipes and their pump do not fit".into());
        }
        Ok(Ground { pipes, months: months(coldest, warmest, coldest_month), r: r_b / length, into: 0.0, into_by_floor: 0.0, floor: None })
    }

    /// The fluid that comes out of the ground, in a month from 1.
    #[inline]
    pub fn fluid(&self, month: usize) -> Result<f64, String> {
        let fluid = self.months[month - 1] + self.into * self.r;
        if !(-50.0..=100.0).contains(&fluid) {
            return Err("ground: the pipes are too short for the machine".into());
        }
        Ok(fluid)
    }

    /// The temperature with which the tables of the machine are read.
    #[inline]
    pub fn source(&self, month: usize) -> Result<f64, String> {
        let fluid = self.fluid(month)?;
        Ok(match self.pipes {
            GroundPipes::Water { cooling, .. } if self.into < 0.0 => fluid - cooling / 2.0,
            // P. 978: water that cools a floor comes back 3 K warmer.
            GroundPipes::Water { .. } if self.into > 0.0 => fluid + 1.5,
            GroundPipes::Water { .. } => fluid,
            GroundPipes::Refrigerant => bath(fluid),
        })
    }

    /// Ends the hour. `nominal` is the power of the machine at the pivot of its table, W. Gives the electricity of the pump for the heating, for
    /// the hot water and for the cooled floor, Wh.
    #[inline]
    pub fn end(&mut self, of: &GroundLoad, season: bool, nominal: f64) -> (f64, f64, f64) {
        let machine = of.water + of.free * of.heating;
        let (mut load, mut to_floor) = (machine, 0.0);
        let (by_floor, by_machine) = (self.into_by_floor, self.into - self.into_by_floor);
        self.into = 0.0 - of.taken;
        if let Some(f) = &self.floor {
            let now = &f.now;
            // Eq. 1441: loads count by nominal power. Eq. 1452: the pump by the heat of the hour before, or by power if there was none.
            if now.able > 0.0 {
                load = (machine * nominal + now.load * now.able) / (nominal + now.able);
            }
            let before = by_floor.abs() + by_machine.abs();
            to_floor = if before > 0.0 { by_floor.abs() / before } else { now.able / (now.able + nominal) };
            self.into_by_floor = now.into;
            self.into += now.into;
        }
        let all = match self.pipes {
            GroundPipes::Refrigerant => 0.0,
            GroundPipes::Water { pump: GroundPump::Permanent, power, .. } => power,
            _ if load == 0.0 => 0.0,
            GroundPipes::Water { pump: GroundPump::OnDemand, power, .. } => power,
            GroundPipes::Water { power, .. } => power * load.max(0.3),
        };
        // Eq. 1055: hot water by its share of the time. An hour of rest counts for the heating in its season.
        let floor = all * to_floor;
        let rest = if of.rooms_only && !season && machine == 0.0 { 0.0 } else { all - floor };
        let water = if machine > 0.0 { rest * of.water / machine } else if season { 0.0 } else { rest };
        (rest - water, water, floor)
    }
}
