//! What a building uses beside its rooms and heaters: the light of halls and stairs (`light-of-common-parts`, pp. 502 and 503), lifts (`lifts`, pp. 1295 to 1308),
//! and the light and fans of a car park (`car-park-light`, pp. 1327 to 1333, and `car-park-fans`, pp. 1318 to 1326).

use crate::calendar::Hour;

type R<T> = Result<T, String>;

/// Eqs. 791 to 793: Wh in an hour for the light of the common parts of a zone of flats, use 2, with `area` m² of reference area. Other uses have none.
#[inline]
pub fn light_of_common_parts(usage: u8, mobility: f64, area: f64) -> f64 {
    if usage == 2 { 2.19 * mobility * area } else { 0.0 }
}

/// Table 310 (pp. 1300 and 1301): trips that a person of a zone makes in a year, from use 2 on.
const TRIPS: [f64; 27] = [
    1582.4, 1731.9, 804.0, 1206.0, 1608.0, 1608.0, 2920.0, 2920.0, 2920.0, 2920.0, 924.0, 2190.0, 510.0, 1460.0, 1248.0, 4158.0, 402.0, 2190.0, 4380.0, 2920.0, 7665.0, 2190.0, 1040.0, 2680.0, 402.0, 1206.0, 2680.0,
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Drive {
    Geared,
    Gearless,
    Hydraulic,
    Other,
}

/// A lift as the project describes it.
#[derive(Clone, Debug, PartialEq)]
pub struct Lift {
    pub drive: Drive,
    /// kg, m/s, m, and the number of floors served without the lowest stop.
    pub load: f64,
    pub speed: f64,
    pub height: f64,
    pub floors: f64,
    /// `Cp`, if it is known. A hydraulic lift has its own.
    pub balance: Option<f64>,
    /// What was measured of the standby: `Pti` in W, then `dP1` in W and `T1` in s, then `dP2` and `T2`.
    pub standby: Option<[f64; 5]>,
}

/// A zone that the lift serves.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct LiftZone {
    pub usage: u8,
    /// The most people in the zone at any hour, and the sum of `Uk` over the year.
    pub people: f64,
    pub mobility_of_the_year: f64,
    /// Load of all lifts that serve the zone, with this one, kg.
    pub load_of_all: f64,
}

/// What a lift uses in the year.
#[derive(Clone, Debug, PartialEq)]
pub struct LiftYear {
    /// W while it waits, starts in a year, hours in motion a day, and J of the motor for one trip up and one down.
    pub waiting: f64,
    pub starts: f64,
    pub motion: f64,
    pub round_trip: f64,
    /// Wh in motion and standing still.
    pub moving: f64,
    pub still: f64,
    /// Share of this lift in the trips of each zone, and the use of the lift over the year.
    pub parts: Vec<f64>,
    use_of_the_year: f64,
}

impl Lift {
    /// Eqs. 2274 to 2304.
    pub fn year(&self, zones: &[LiftZone]) -> R<LiftYear> {
        let e = |t: &str| Err(format!("lift: {t}"));
        let Lift { load: q, speed: v, height, floors, .. } = *self;
        if !(q >= 75.0 && v > 0.0 && v <= 2.5 && height > 0.0) {
            return e("it carries 75 kg or more, goes up, and is not faster than 2.5 m/s (Tables 309 and 312)");
        }
        if !(floors >= 2.0 && floors.fract() == 0.0) {
            return e("it serves two floors or more above the lowest stop (Table 309, p. 1297)");
        }
        if self.balance.is_some_and(|c| !(-1.2..=0.5).contains(&c)) {
            return e("its balance lies between -1.2 and 0.5 (Table 309)");
        }
        if zones.is_empty() || zones.iter().any(|z| !(2..=28).contains(&z.usage) || !(z.people >= 0.0) || !(z.load_of_all >= q)) {
            return e("it serves one zone or more, none of them a house");
        }
        let cabin_light = if q <= 630.0 { 140.0 } else if q <= 1275.0 { 210.0 } else { 280.0 };
        let day = 86400.0;
        let [pti, dp1, t1, dp2, t2] = self.standby.unwrap_or([75.0 + (floors + 1.0) * 2.0 + 13.0 + 5.0 + cabin_light + 10.0, 0.0, day, 0.0, day]);
        if ![pti, dp1, t1, dp2, t2].iter().all(|x| *x >= 0.0) || dp1 + dp2 > pti {
            return e("a power or a time of its standby is not possible");
        }
        let parts: Vec<f64> = zones.iter().map(|z| q / z.load_of_all).collect();
        let sum = |f: &dyn Fn(&LiftZone) -> f64| parts.iter().zip(zones).map(|(p, z)| p * f(z)).sum::<f64>();
        let starts = sum(&|z| TRIPS[z.usage as usize - 2] * z.people) * 75.0 / (q * 0.2);
        let a = if v <= 1.0 { 0.5 } else if v <= 2.0 { 0.8 } else { 1.2 };
        let trip = (floors + 1.0) / (floors + 2.0) * 1.1 * height;
        let (efficiency, alpha, usual) = match self.drive {
            Drive::Geared | Drive::Other => (0.6, 6.0, 0.5),
            Drive::Gearless => (0.8, 0.0, 0.5),
            Drive::Hydraulic => (0.29, 0.0, -1.2),
        };
        let cp = if self.drive == Drive::Hydraulic { usual } else { self.balance.unwrap_or(usual) };
        let cabin = 1.2 * q;
        let g = cabin + cp * q;
        let inertia = alpha * (g + cabin);
        const YEAR: f64 = 365.0 * 24.0 * 3600.0;
        let moves = (trip / v + v / a) * starts;
        let motion = moves / (365.0 * 3600.0);
        if motion >= 24.0 {
            return e("more people take it than it can carry (Eq. 2307)");
        }
        let still = YEAR - moves;
        // Reading mean-night: 8 h a night for flats, 7,092 h a year for others.
        let night = sum(&|z| if z.usage == 2 { 8.0 * 365.0 } else { 12.0 * 365.0 + 52.0 * 48.0 + 9.0 * 24.0 }) * 3600.0 / parts.iter().sum::<f64>();
        let night = night.min(still);
        let by_day = (still - night).max(0.0);
        // Eqs. 2298 to 2301, with the readings weight-at-the-start, weight-when-braking and distance-at-steady-speed.
        let steady = trip - v * v / a;
        let ends = v * v / (2.0 * a);
        let work = |x: f64, up: f64| {
            let f = cabin + x * q;
            let (rub, lift, speed) = ((g + f) * 0.45, up * (f - g) * 9.81, (g + f + inertia) * v * v / 2.0);
            (rub * ends + lift * ends + speed).max(0.0) + ((rub + lift) * steady).max(0.0) + (rub * ends + lift * ends - speed).max(0.0)
        };
        let mean = |up: f64| 0.5 * work(0.0, up) + 0.3 * work(0.25, up) + 0.1 * work(0.5, up) + 0.1 * work(0.75, up);
        let round_trip = (mean(1.0) + mean(-1.0)) / efficiency;
        let moving = (round_trip * 0.9 * starts / 2.0 + 1188.0 * starts + pti * moves) / 3600.0;
        let steps = |all: f64, stops: f64| dp1 * all.min(t1 * stops) + dp2 * all.min((t1 + t2) * stops) + (pti - dp1 - dp2) * all;
        let standing = (steps(by_day, starts) + steps(night, 365.0)) / 3600.0;
        let use_of_the_year = sum(&|z| z.mobility_of_the_year);
        if !(use_of_the_year > 0.0) {
            return e("the timetables of its zones have no hour in which people move about");
        }
        Ok(LiftYear { waiting: pti, starts, motion, round_trip, moving, still: standing, parts, use_of_the_year })
    }
}

impl LiftYear {
    /// Eqs. 2305 to 2308: Wh in an hour. `mobility`: `Uk` of each zone that it serves.
    #[inline]
    pub fn hour(&self, mobility: impl Iterator<Item = f64>) -> f64 {
        let moves = self.parts.iter().zip(mobility).map(|(p, u)| p * u).sum::<f64>() / self.use_of_the_year;
        // Reading lift-without-passengers.
        let stands = (1.0 / 365.0 - self.motion * moves) / (24.0 - self.motion);
        stands * self.still + moves * self.moving
    }
}

/// Table 321 (p. 1324): cars that come or go in an hour for each space, by the end of the hour in legal time from 1 on. Offices, shops and homes.
const TRAFFIC: [[f64; 24]; 3] = [
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.308, 0.308, 0.308, 0.154, 0.0, 0.154, 0.154, 0.0, 0.308, 0.308, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.278, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.556, 0.278, 0.278, 0.0, 0.0],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.19, 0.19, 0.19, 0.095, 0.095, 0.095, 0.095, 0.095, 0.095, 0.19, 0.19, 0.19, 0.095, 0.095, 0.095, 0.0, 0.0],
];
/// Table 323 (p. 1330): need for light outdoors, by the end of the hour.
const DARK: [f64; 24] = [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.79, 0.48, 0.15, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.03, 0.2, 0.36, 0.5, 0.65, 0.84, 1.0, 1.0];

/// The fans of a closed car park.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum ParkFans {
    None,
    /// For homes: W for each space at 600 m³/h, and whether they follow the traffic.
    Homes { power: f64, control: bool },
    /// For others: m³/h of all fans at both speeds, and their W.
    Speeds { flows: [f64; 2], powers: [f64; 2] },
}

/// A car park for one kind of use.
#[derive(Clone, Debug, PartialEq)]
pub struct CarPark {
    /// 0 offices, 1 shops, 2 homes.
    pub kind: usize,
    pub inside: bool,
    pub spaces: f64,
    pub levels: f64,
    /// W of all light, and whether it stays on while the car park is closed.
    pub light: f64,
    pub always_lit: bool,
    /// From when and until when the light reacts to people, legal hours: from Monday to Friday, and at the weekend.
    pub detection: [Vec<[f64; 2]>; 2],
    pub fans: ParkFans,
}

impl CarPark {
    /// The default of the light, Eqs. 2349 and 2350.
    pub fn usual_light(inside: bool, spaces: f64) -> f64 {
        spaces * if inside { 75.0 } else { 8.0 }
    }
    /// The defaults of the fans, Eq. 2326.
    pub fn usual_fans(kind: usize, spaces: f64, control: bool) -> ParkFans {
        if kind == 2 { ParkFans::Homes { power: 40.0, control } } else { ParkFans::Speeds { flows: [450.0 * spaces, 900.0 * spaces], powers: [5.0 * spaces, 40.0 * spaces] } }
    }

    /// The light may have less than the 1 W at which Table 322 (p. 1328) begins: the part of one home in the light of a whole car park. So may its fans (Table 320, p. 1321).
    /// A range may end at 24, midnight. The hour at which a range ends is not in it, so with the 23 of Table 322 as its highest value no range would hold the last hour of the day.
    pub fn check(&self) -> R<()> {
        let hour = |x: f64, last: f64| x.fract() == 0.0 && (0.0..=last).contains(&x);
        if self.kind > 2 || !(self.spaces >= 1.0) || !(self.levels >= 1.0 && self.levels.fract() == 0.0) || !(self.light > 0.0) {
            return Err("car park: it has one space or more, one level or more, and light above 0 W".into());
        }
        if self.detection.iter().any(|l| l.len() > 3 || l.iter().any(|r| !hour(r[0], 23.0) || !hour(r[1], 24.0) || r[1] < r[0])) {
            return Err("car park: at most three ranges of whole hours for the detection, none past midnight (Table 322)".into());
        }
        let right = match self.fans {
            ParkFans::None => true,
            ParkFans::Homes { power, .. } => self.kind == 2 && power > 0.0,
            ParkFans::Speeds { flows, powers } => self.kind != 2 && flows[0] >= 1.0 && flows[1] >= flows[0] && powers[0] > 0.0 && powers[1] >= powers[0],
        };
        if right { Ok(()) } else { Err("car park: fans with a flow or a power that is not possible, or those of another use (Table 320)".into()) }
    }

    /// Eqs. 2347 to 2353: Wh of the light in an hour. Open from 9 to 19 h on weekdays for offices, from 7 to 22 h but on Sundays for shops, always for homes.
    pub fn light(&self, h: &Hour) -> f64 {
        let (start, weekend) = (h.hleg_deb as f64, h.jsem > 5);
        let open = match self.kind {
            0 => !weekend && (9.0..19.0).contains(&start),
            1 => h.jsem != 7 && (7.0..22.0).contains(&start),
            _ => true,
        };
        if !open {
            return if self.always_lit { self.light } else { 0.0 };
        }
        let detects = self.detection[weekend as usize].iter().any(|r| start >= r[0] && start < r[1]);
        let need = if self.inside { 1.0 } else { DARK[h.hleg_deb as usize] };
        self.light * need * if detects { 0.2 } else { 1.0 }
    }

    /// Eqs. 2327 to 2345: Wh of the fans in an hour.
    pub fn fans(&self, h: &Hour) -> f64 {
        let traffic = TRAFFIC[self.kind][h.hleg_deb as usize];
        match self.fans {
            _ if !self.inside => 0.0,
            ParkFans::None => 0.0,
            ParkFans::Homes { power, control } => power * self.spaces * if control { traffic } else { 1.0 },
            ParkFans::Speeds { flows, powers } => {
                let width = (12.0 * self.spaces / self.levels / 2.0).sqrt();
                let way = (2.0 * (2.0 * width) + 2.0 * width) * (self.levels / 4.0 + 0.25);
                // Eqs. 2335 to 2338: carbon monoxide, and the air that keeps it below 50 parts in a million.
                let air = 0.35 * (self.spaces * traffic) * (0.01 + way / 10000.0) / (0.00005 * 0.5);
                if air == 0.0 {
                    0.0
                } else if flows[0] > air {
                    air * powers[0] / flows[0]
                } else {
                    air * powers[1] / flows[1]
                }
            }
        }
    }
}
