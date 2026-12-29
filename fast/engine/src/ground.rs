//! The ground as the source of a heat pump: `ground-temperature-of-the-month` (p. 920), `heat-pump-water-source` (pp. 919 to 926) for water in
//! probes, `heat-pump-soil-source` (pp. 933 and 934) for pipes with refrigerant, `heat-pump-source-pumps` (pp. 926 to 928) and
//! `source-electricity-by-use` (p. 687).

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
}

impl Ground {
    pub fn new(pipes: GroundPipes, coldest: f64, warmest: f64, coldest_month: f64, r_b: f64, length: f64) -> Result<Ground, String> {
        let fits = warmest >= coldest && (1.0..=12.0).contains(&coldest_month) && r_b >= 0.0 && length > 0.0;
        if !fits || matches!(pipes, GroundPipes::Water { cooling, power, .. } if !(cooling >= 0.0 && power >= 0.0)) {
            return Err("ground: the temperatures, the pipes and their pump do not fit".into());
        }
        let (a, b) = ((coldest + warmest) / 2.0, (warmest - coldest) / 2.0);
        let months = std::array::from_fn(|m| a + b * (2.0 * PI * (m + 1) as f64 / 12.0 + PI * (1.5 - coldest_month / 6.0)).sin());
        Ok(Ground { pipes, months, r: r_b / length, into: 0.0 })
    }

    /// The temperature with which the tables of the machine are read, in a month from 1.
    #[inline]
    pub fn source(&self, month: usize) -> Result<f64, String> {
        let fluid = self.months[month - 1] + self.into * self.r;
        if !(-50.0..=100.0).contains(&fluid) {
            return Err("ground: the pipes are too short for the machine".into());
        }
        Ok(match self.pipes {
            GroundPipes::Water { cooling, .. } if self.into < 0.0 => fluid - cooling / 2.0,
            GroundPipes::Water { .. } => fluid,
            GroundPipes::Refrigerant => {
                let i = SOIL[1..3].iter().filter(|s| fluid > **s).count();
                let share = ((fluid - SOIL[i]) / (SOIL[i + 1] - SOIL[i])).clamp(0.0, 1.0);
                BATH[i] + share * (BATH[i + 1] - BATH[i])
            }
        })
    }

    /// Ends the hour. Gives the electricity of the pump for the heating and for the hot water, Wh.
    #[inline]
    pub fn end(&mut self, of: &GroundLoad, season: bool) -> (f64, f64) {
        self.into = 0.0 - of.taken;
        let load = of.water + of.free * of.heating;
        let all = match self.pipes {
            GroundPipes::Refrigerant => 0.0,
            GroundPipes::Water { pump: GroundPump::Permanent, power, .. } => power,
            _ if load == 0.0 => 0.0,
            GroundPipes::Water { pump: GroundPump::OnDemand, power, .. } => power,
            GroundPipes::Water { power, .. } => power * load.max(0.3),
        };
        // Eq. 1055: hot water by its share of the time. An hour of rest counts for the heating in its season.
        let water = if load > 0.0 { all * of.water / load } else if season { 0.0 } else { all };
        (all - water, water)
    }
}
