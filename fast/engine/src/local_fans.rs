//! Component `fans-of-the-emitters` (Eqs. 811 to 816, pp. 524 to 527): the fans inside the units that warm or cool the air of a group, such as fan coils and indoor units.
//! Only in the energy use (p. 524). Fans whose electricity is already in the power of a machine do not stand here (p. 912).

use crate::flat::{Reader, R};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LocalControl {
    /// People set the speed as they arrive.
    Manual,
    /// The speed follows the need and the fan never stops. With the flag it has a super low speed.
    AlwaysOn(bool),
    /// It also stops at the setpoint.
    WithStop,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum Speed {
    #[default]
    Stopped,
    SuperLow,
    Low,
    Middle,
    High,
}

/// The fans of one emitter, all its units together.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct LocalFan {
    /// Share of the emitter in the heating and in the cooling of the group, 0 if it does not heat or cool.
    pub shares: [f64; 2],
    pub control: LocalControl,
    /// W at super low, low, middle and high speed.
    pub watts: [f64; 4],
    /// m³/h of air of the room at low, middle and high speed. Only a coil that follows the need looks at it.
    pub flows: [f64; 3],
    /// It blows through a cold coil that follows the need: the number of its cooler in the group, 0 for the first. The list of numbers of `read` does not say it.
    pub coil_of: Option<usize>,
}

/// What all fans of a group look at in an hour.
#[derive(Clone, Copy, Debug, Default)]
pub struct LocalHour {
    /// The heating and the cooling may run today.
    pub season: [bool; 2],
    pub restart: bool,
    pub occupied: bool,
    pub occupied_before: bool,
    /// The group is heated or cooled in this hour.
    pub needs: bool,
    pub area: f64,
}

/// Table 81, p. 507: Wh for each m² that the emitter serves, above which its fan runs at middle speed.
const MIDDLE_FROM: f64 = 20.0;

impl LocalFan {
    /// Eqs. 811 and 812. `heat` and `cold` are what this emitter gives, Wh, 0 or above, without the cold that dries the air.
    #[inline]
    pub fn speed(&self, h: &LocalHour, heat: f64, cold: f64, before: Speed) -> Speed {
        if !(self.shares[0] > 0.0 && h.season[0] || self.shares[1] > 0.0 && h.season[1]) {
            return Speed::Stopped;
        }
        if h.restart {
            return Speed::High;
        }
        let much = heat > self.shares[0] * h.area * MIDDLE_FROM || cold > self.shares[1] * h.area * MIDDLE_FROM;
        let wanted = if much { Speed::Middle } else { Speed::Low };
        match self.control {
            LocalControl::Manual if h.occupied && !h.occupied_before => wanted,
            LocalControl::Manual => before,
            LocalControl::WithStop if !h.needs => Speed::Stopped,
            LocalControl::AlwaysOn(true) if !h.needs => Speed::SuperLow,
            _ => wanted,
        }
    }

    /// Wh in an hour at this speed, which all become heat of the air in the next one (Eqs. 813 and 2355).
    #[inline]
    pub fn electricity(&self, speed: Speed) -> f64 {
        if speed == Speed::Stopped { 0.0 } else { self.watts[speed as usize - 1] }
    }

    /// m³/h of air of the room through the emitter.
    #[inline]
    pub fn flow(&self, speed: Speed) -> f64 {
        if speed as usize > 1 { self.flows[speed as usize - 2] } else { 0.0 }
    }

    /// Eleven numbers: shares of the heating and the cooling of the group; control 1 manual, 2 automatic without a stop, 3 automatic with a stop, as in Table 81 (p. 507);
    /// flag: super low speed, only looked at with 2; W at high, middle, low and super low speed; m³/h of air at high, middle and low speed.
    pub(crate) fn read(r: &mut Reader) -> R<LocalFan> {
        let shares: [f64; 2] = r.list()?;
        let control = r.index(3)?;
        let slow = r.flag()?;
        let [w_high, w_middle, w_low, w_super_low, high, middle, low]: [f64; 7] = r.list()?;
        let fan = LocalFan {
            shares,
            control: match control {
                1 => LocalControl::Manual,
                2 => LocalControl::AlwaysOn(slow),
                3 => LocalControl::WithStop,
                _ => return Err("fans of the emitters: an emitter without fans does not stand in this list".into()),
            },
            watts: [w_super_low, w_low, w_middle, w_high],
            flows: [low, middle, high],
            coil_of: None,
        };
        if !(shares.iter().all(|x| (0.0..=1.0).contains(x)) && fan.watts.iter().chain(&fan.flows).all(|x| *x >= 0.0)) {
            return Err("fans of the emitters: a share is not between 0 and 1, or a power or a flow is below 0".into());
        }
        Ok(fan)
    }
}
