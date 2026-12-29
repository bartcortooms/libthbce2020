//! A floor that the water from the ground cools through an exchanger, without a compressor (sheet 8.31, pp. 971 to 988):
//! `permission-to-cool-with-the-ground`, `emitter-cooled-by-the-ground`, `return-from-emitters-cooled-by-the-ground` and
//! `pumps-of-cooling-with-the-ground`, for one floor in one house. Its pipes run through heated rooms.

use crate::emitters::NO_COOLING_RESTART;
use crate::room::{Emitter, HourBalance, NeedInput, need};
use crate::rules::Rules;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FloorPump {
    ConstantSpeed,
    ConstantPressure,
    ReducedPressure,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct CooledFloorData {
    /// Set value of the water that leaves for the floor, and the warmest water from the ground that still cools, °C.
    pub supply: f64,
    pub warmest: f64,
    /// W for each kelvin between room and water at the nominal flow and at 30 % of it, and the nominal flow in m³/h.
    pub k_100: f64,
    pub k_30: f64,
    pub flow: f64,
    /// Share of the heat in the water that comes from below the floor.
    pub below: f64,
    /// The exchanger, W/K, and the flow of the water from the ground through it, m³/h.
    pub ua: f64,
    pub flow_ground: f64,
    pub pump: FloorPump,
    pub power: f64,
    /// The pipes of one direction, W/K.
    pub ua_pipes: f64,
}

/// What the floor did in an hour.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct CooledFloorHour {
    /// Cold for the rooms, W, 0 or below.
    pub phi: f64,
    /// Heat that the cold pipes took from the rooms, which lose it in the next hour, Wh.
    pub pipes: f64,
    /// Heat into the ground, the most that the exchanger could pass, W, and its load.
    pub into: f64,
    pub able: f64,
    pub load: f64,
    pub pump: f64,
}

/// A floor gives 20 % of its cold to the air (Table 255). The sensor sees air and walls alike (§8.1.3.1.7). §8.31 names no variations.
const FLOOR: Emitter = Emitter { p_em: 0.2, p_sd: 0.5, delta_vs: 0.0, delta_vt: 0.0, delta_presence: 0.0, asked: 1.0 };
/// Table 254: Wh to warm a cubic metre of water by 1 K.
const WATER: f64 = 1006.0 * 4190.0 / 3600.0;

#[derive(Clone, Debug)]
pub struct CooledFloor {
    data: CooledFloorData,
    /// The coldest water that the exchanger could make in the hour before.
    coldest: f64,
    pub now: CooledFloorHour,
}

impl CooledFloor {
    pub fn new(d: CooledFloorData) -> Result<CooledFloor, String> {
        let fits = d.supply >= 15.0 && d.supply <= 25.0 && d.warmest < d.supply && d.k_30 > 0.0 && d.k_100 >= d.k_30 && d.flow > 0.0;
        if !(fits && (0.0..1.0).contains(&d.below) && d.ua > 0.0 && d.flow_ground > 0.0 && d.power >= 0.0 && d.ua_pipes >= 0.0 && d.ua_pipes <= 2.0 * WATER * d.flow) {
            return Err("cooled floor: its water, its size or its pipes do not fit".into());
        }
        Ok(CooledFloor { data: d, coldest: d.supply, now: CooledFloorHour::default() })
    }

    /// The cold for the rooms in this hour: to the air and to the surfaces, W. `ground` is the water that comes out of the ground.
    pub fn cool(&mut self, rules: &Rules, b: &HourBalance, theta_iifr: f64, season: bool, ground: f64) -> (f64, f64) {
        let d = self.data;
        let leaves = self.coldest.max(d.supply + 0.5);
        self.now = CooledFloorHour::default();
        self.coldest = d.supply;
        if season || ground >= d.warmest {
            return (0.0, 0.0);
        }
        let wanted = need(rules, b, &NeedInput { theta_iich: f64::NEG_INFINITY, theta_iifr: theta_iifr.min(NO_COOLING_RESTART), aut_ch: false, aut_fr: true, i_clim: true, theta_i_fin: b.free.i_mean, theta_rm_fin: b.free.rm_mean() }, &FLOOR, &FLOOR).fr_brut;
        let air = b.free.i_mean;
        let (h, ua) = (WATER * d.flow, d.ua_pipes);
        // Eqs. 1606 to 1616: the water at the floor, and the most it can do at the nominal flow and at 30 % of it.
        let enters = ((h - ua / 2.0) * leaves + ua * air) / (h + ua / 2.0);
        let room = FLOOR.p_em * air + (1.0 - FLOOR.p_em) * b.free.rm_mean();
        let most = |h: f64, k: f64| {
            let k = k / (1.0 - d.below);
            let out = ((h - k / 2.0) * enters + k * room) / (h + k / 2.0);
            (1.0 - d.below) * h * (enters - out)
        };
        let (nominal, low) = (most(h, d.k_100), most(0.3 * h, d.k_30));
        let phi = nominal.max(wanted).min(0.0);
        if phi == 0.0 {
            return (0.0, 0.0);
        }
        // Eqs. 1617 to 1621: the flow on the two lines of Figure 177, and the water on its way back.
        let part = if phi < low { 0.3 + 0.7 * (phi - low) / (nominal - low) } else { 0.3 * phi / low };
        let (q, h_eff) = (part * d.flow, part * h);
        let out = enters - phi / ((1.0 - d.below) * h_eff);
        let back = if h_eff < ua / 2.0 { air } else { ((h_eff - ua / 2.0) * out + ua * air) / (h_eff + ua / 2.0) };
        // Eqs. 1628 to 1641: the exchanger, for flows against each other.
        let (small, large) = (q.min(d.flow_ground), q.max(d.flow_ground));
        let (nut, c) = (d.ua / (WATER * small), small / large);
        // Eqs. 1637 and 1638. Written with 1 − e^x, which stays exact where the two flows are equal but for a rounding.
        let taken = -(-nut * (1.0 - c)).exp_m1();
        let epsilon = if c == 1.0 { nut / (nut + 1.0) } else { taken / (1.0 - c + c * taken) };
        self.coldest = back - epsilon * small / q * (back - ground);
        let (into, able) = (h_eff * (back - leaves), (h_eff * (back - self.coldest)).max(0.0));
        // Eqs. 1629 to 1631.
        let pump = d.power
            * match d.pump {
                FloorPump::ConstantSpeed => 1.0,
                FloorPump::ConstantPressure => part.powf(2.0 / 3.0),
                FloorPump::ReducedPressure => ((part + part * part) / 2.0).powf(2.0 / 3.0),
            };
        let load = if able > 0.0 { (into / able).abs().min(1.0) } else { 0.0 };
        self.now = CooledFloorHour { phi, pipes: h_eff * (enters - leaves + back - out), into, able, load, pump };
        (FLOOR.p_em * phi, (1.0 - FLOOR.p_em) * phi)
    }
}
