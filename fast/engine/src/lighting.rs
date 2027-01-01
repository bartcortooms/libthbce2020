//! Component `artificial-lighting` for homes (pp. 475 to 501), and `rooms-and-lamps-of-other-uses` with `artificial-lighting-of-other-uses`
//! (pp. 471 to 499) for the others.

use crate::rules::*;
use crate::table_78::TABLE_78;

/// Weights of direct, diffuse and ground-reflected light in the mean light of the rooms, per lumen,
/// for a floor of 1 m² (pp. 483 and 484), by `type_baie_l`: 0 a window of a hall of large volume, 1 roof windows that are spread evenly over
/// it, 2 a window of any other room, also in a home (K1vn, K2vn and K3vn).
pub fn light_weights(kind: u8) -> (f64, f64, f64) {
    if kind != 2 {
        let mean = (0.2 + 0.5 * 0.5 + 0.5) / (2.0 + 0.5);
        let k = mean / (1.0 - mean) / 4.5;
        let (window, ceiling) = if kind == 1 { (0.8, 0.9) } else { (0.4, 0.8) };
        return (0.2 * k, window + k, 0.5 * ceiling + 0.5 * k);
    }
    let mean = (0.2 + 2.5 * 0.5 + 0.7) / (2.0 + 2.5);
    let k = mean / (1.0 - mean) / 4.5;
    (0.2 * k, 0.4 + k, 0.7 * 0.8 + 0.7 * k)
}

/// Power of the lamps in W, on average over an hour in which lighting is allowed (p. 500).
#[inline]
pub fn lamps(rules: &Rules, einat: f64, a_gr: f64) -> f64 {
    let (g, c) = if rules.light_curve == LightCurve::Table79 { (700.0, 0.3) } else { (200.0, 0.05) };
    let c2 = if einat <= 100.0 {
        1.0
    } else if einat <= g {
        1.0 + (einat - 100.0) / (g - 100.0) * (c - 1.0)
    } else if einat <= 2800.0 {
        c * (2800.0 - einat) / (2800.0 - g)
    } else {
        0.0
    };
    0.9 * c2 * a_gr
}

/// Rooms of one kind in a group of a use from 3 on.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Lit {
    /// `Ratio_local` and `Ratio_ecl_nat`: their share of the group, and the share of their floor that daylight reaches.
    pub share: f64,
    pub daylight: f64,
    /// A hall of large volume.
    pub hall: bool,
    /// W/m², and those of the control while the lamps are off.
    pub power: f64,
    pub idle: f64,
    /// Part of the time that the lamps are on without daylight.
    pub c1: f64,
    /// lx
    pub needed: f64,
    /// `Grad_ecl`, 0 to 4, and whether the part that daylight reaches has a control of its own.
    pub control: u8,
    pub divided: bool,
    /// Factor on the daylight of these rooms, 1 by the text: see `share_the_daylight`.
    pub gain: f64,
}

/// Component `rooms-and-lamps-of-other-uses` in the Bbio (p. 481): 2 W/m² for 100 lx, a switch and a clock, and people who look at the daylight.
/// `room` is a number of `table_78::ROOMS`. `None` if the use has no such rooms.
pub fn conventional_lamps(rules: &Rules, usage: u8, room: usize, share: f64, daylight: f64) -> Option<Lit> {
    // The table has no service rooms for a university: those of a library.
    let row = if usage == 7 && room == 12 { 6 } else { usage };
    let (_, printed, c1) = TABLE_78.get(row.checked_sub(3)? as usize)?.iter().find(|x| x.0 == room)?;
    // The table asks for 50 lx in the meeting rooms of an office building, and that of 2012 for 500 lx.
    let needed = if (usage, room) == (3, 1) && rules.office_meetings == OfficeMeetings::AsOthers { 500.0 } else { *printed };
    let hall = matches!((usage, room), (_, 29) | (_, 20) | (23 | 24, 25));
    Some(Lit { share, daylight, hall, power: 0.02 * needed, idle: 0.0, c1: c1[2], needed, control: 1, divided: false, gain: 1.0 })
}

/// The lamps of one kind of rooms as the project has them: the inputs of `rooms-and-lamps-of-other-uses` whose names end in `_projet`, and `Ei_proj`.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Installed {
    /// W/m² of all fixed lamps, and of their control while they are off.
    pub power: f64,
    pub idle: f64,
    /// `Gest_ecl`, 0 to 4, `Grad_ecl`, 0 to 4, and whether the part that daylight reaches has a control of its own (`Fr_Grad_ecl` 2).
    pub presence: u8,
    pub control: u8,
    pub divided: bool,
    /// Only for the offices of an office building: the light in lx that the project asks for, and W/m² of the fixed lamps for each lux.
    /// This may be 0, the least of Table 77 (p. 477): the light of fixed lamps, their power over it (p. 481), then has no limit, and people add none.
    pub wanted: f64,
    pub per_lux: f64,
}

/// Component `rooms-and-lamps-of-other-uses` for the energy use and the summer comfort (pp. 481 and 482, Eq. 782): the lamps of the project, with those
/// that people add in an office that has too little light. The bedrooms of hotels and of health establishments keep the lamps of the Bbio.
pub fn installed_lamps(rules: &Rules, usage: u8, room: usize, share: f64, daylight: f64, l: &Installed) -> Option<Lit> {
    let of_the_bbio = conventional_lamps(rules, usage, room, share, daylight)?;
    if matches!(usage, 8 | 9 | 19) && room == 13 {
        return Some(of_the_bbio);
    }
    let row = if usage == 7 && room == 12 { 6 } else { usage };
    let c1 = TABLE_78[row as usize - 3].iter().find(|x| x.0 == room)?.2;
    let added = if (usage, room) == (3, 0) && l.power < 10.0 && (l.power == 0.0 || l.power < l.wanted * l.per_lux) {
        (l.wanted - if l.power > 0.0 { l.power / l.per_lux } else { 0.0 }) * 0.01
    } else {
        0.0
    };
    let power = if usage == 17 && matches!(room, 19 | 20) { l.power.max(4.5) } else { l.power + added };
    let idle = if l.presence <= 2 && l.control <= 1 { 0.0 } else { l.idle };
    let c1 = match (usage, room, l.presence) {
        (_, _, 0) => 1.0,
        // A rest room with a switch alone.
        (4, 5, 1) if rules.school_rest == SchoolRest::AsOthers => 0.8,
        (_, _, p) => c1[p as usize],
    };
    Some(Lit { power, idle, c1, control: l.control, divided: l.divided, ..of_the_bbio })
}

/// Use of the lamps that remains with the light `e` of the day: Table 79, pp. 496 and 497.
fn remaining(control: u8, e: f64, needed: f64) -> f64 {
    let by_hand = |e: f64| {
        if e <= 100.0 {
            1.0
        } else if e <= 700.0 {
            1.0 + (e - 100.0) / (700.0 - 100.0) * (0.3 - 1.0)
        } else if e <= 2800.0 {
            0.3 * (2800.0 - e) / (2800.0 - 700.0)
        } else {
            0.0
        }
    };
    match control {
        0 => 1.0,
        1 => by_hand(e),
        2 if e <= needed.min(100.0) => 1.0,
        2 if e <= needed => 1.0 + (e - 100.0) / (needed - 100.0) * (0.15 - 1.0),
        2 => if e <= 2.0 * needed { 0.15 } else { 0.0 },
        3 => (e <= needed) as u8 as f64,
        _ if e > needed => 0.0,
        _ => if needed <= 100.0 { 1.0 } else { by_hand(e) },
    }
}

/// Rule `room_daylight`: the daylight of each kind of rooms is multiplied by the share of its floor that daylight reaches, over that share of the whole group. The text only divides
/// the light by the floor that daylight reaches (pp. 483 and 484). The factor has no sentence in it: it comes from comparisons with other calculations.
/// Uses with halls of large volume keep the text, because their halls and their other rooms have a daylight each. A shop is such a use only where the group has a sales area above 300 m², and industry (23, 24) only where it has a production area (p. 482).
pub fn share_the_daylight(rules: &Rules, usage: u8, rooms: &mut [Lit]) {
    let has_halls = match usage {
        17 | 23 | 24 => rooms.iter().any(|x| x.hall),
        _ => TABLE_78.get(usage as usize - 3).is_some_and(|t| t.iter().any(|x| matches!(x.0, 20 | 29))),
    };
    if rules.room_daylight == RoomDaylight::ByRoom && !has_halls {
        let all: f64 = rooms.iter().map(|x| x.share * x.daylight).sum();
        for x in rooms.iter_mut().filter(|_| all > 0.0) {
            x.gain = x.daylight / all;
        }
    }
}

/// The rooms of a group with their windows.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Lamps {
    pub rooms: Vec<Lit>,
    /// The halls have roof windows that are spread evenly: `baies_type_1`.
    pub spread: bool,
    /// `type_baie_l` of each window of the group.
    pub windows: Vec<u8>,
}

impl Lamps {
    /// Floor that daylight reaches in halls or in other rooms, m²: `A_eclnat_gv` and `A_eclnat2`.
    pub fn daylit(&self, hall: bool, a_gr: f64) -> f64 {
        self.rooms.iter().filter(|x| x.hall == hall).map(|x| a_gr * x.share * x.daylight).sum()
    }

    /// Component `artificial-lighting-of-other-uses`: use of the lamps of these rooms that remains where daylight reaches, and where it does not. `light`
    /// is the daylight in lx, in halls and in other rooms.
    #[inline]
    pub fn remaining(&self, x: &Lit, light: [f64; 2]) -> (f64, f64) {
        if x.daylight == 0.0 {
            return (1.0, 1.0);
        }
        let (e, r) = (light[!x.hall as usize] * x.gain, x.daylight);
        let even = x.hall && self.spread;
        let dark = if even { 1.0 } else if r > 0.7 { 2.5 * r - 1.5 } else if r > 0.2 { 0.5 * r - 0.1 } else { 0.0 };
        let far = remaining(x.control, dark * e, x.needed);
        (if x.divided && !even { remaining(x.control, e, x.needed) } else { far }, far)
    }

    /// Power of all lamps in W, on average over an hour. `allowed`: 1 or part of it, where lighting is allowed for a part of the hour.
    #[inline]
    pub fn power(&self, allowed: f64, light: [f64; 2], a_gr: f64) -> f64 {
        let of = |x: &Lit| {
            let (near, far) = self.remaining(x, light);
            (x.power * (allowed * x.c1) * (x.daylight * near + (1.0 - x.daylight) * far)).max(x.idle) * (a_gr * x.share)
        };
        self.rooms.iter().map(of).sum()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// An office that asks for 500 lx, with 6 W/m² of fixed lamps (pp. 481 and 482). With 0.02 W/m² for each lux they give 300 lx and people add 2 W/m². The less they need for a lux the less is added, from 0.012 on nothing, and at 0 too. Without fixed lamps people add all 5 W/m².
    #[test]
    fn lamps_that_people_add_in_an_office() {
        let power = |power: f64, per_lux: f64| installed_lamps(&Rules::default(), 3, 0, 1.0, 0.5, &Installed { power, idle: 0.0, presence: 1, control: 1, divided: false, wanted: 500.0, per_lux }).unwrap().power;
        for (fixed, per_lux, by_hand) in [(6.0, 0.02, 8.0), (6.0, 0.012, 6.0), (6.0, 1e-9, 6.0), (6.0, 0.0, 6.0), (0.0, 0.0, 5.0)] {
            assert!((power(fixed, per_lux) - by_hand).abs() < 1e-12);
        }
    }

    /// A group with 0.6 of sales area or offices with 0.7 of it in daylight, 0.2 circulation with 0.3, and showers without. Daylight reaches 0.42 + 0.06 = 0.48 of it.
    #[test]
    fn shops_and_industry_divide_their_daylight_only_without_a_hall() {
        let text = Rules::default();
        let by_room = Rules { room_daylight: RoomDaylight::ByRoom, ..text };
        let gains = |rules: &Rules, usage: u8, first: &str| {
            let mut rooms = [(first, 0.6, 0.7), ("circulation", 0.2, 0.3), ("showers", 0.2, 0.0)].map(|(name, share, daylight)| {
                let room = crate::table_78::ROOMS.iter().position(|x| *x == name).unwrap();
                conventional_lamps(rules, usage, room, share, daylight).unwrap()
            });
            share_the_daylight(rules, usage, &mut rooms);
            rooms.map(|x| x.gain)
        };
        for (usage, small, large) in [(17, "sales-area-up-to-300-m2", "sales-area-above-300-m2"), (23, "office", "production-area"), (24, "office", "production-area")] {
            assert_eq!(gains(&text, usage, small), [1.0; 3]);
            assert_eq!(gains(&by_room, usage, large), [1.0; 3]);
            for (gain, by_hand) in gains(&by_room, usage, small).iter().zip([1.458333333333, 0.625, 0.0]) {
                assert!((gain - by_hand).abs() < 1e-11);
            }
        }
    }
}
