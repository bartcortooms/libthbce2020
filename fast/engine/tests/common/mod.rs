#![allow(dead_code)]
use thbce::{air::wind_band, flat, flat_building, house::*, invented, json::{self, Json}, project, room::daily_inertia, rules::Rules, schedule};

pub fn read(p: &str) -> Json {
    json::parse(&std::fs::read_to_string(p).unwrap_or_else(|e| panic!("{p}: {e}"))).unwrap_or_else(|e| panic!("{p}: {e}"))
}
pub fn engine(rules: Rules) -> Engine {
    let mut e = Engine::new(rules, schedule::read(&read("../../spec/year/scenarios.json")).unwrap());
    e.set_weather(false, invented::weather(false)).unwrap();
    e.set_weather(true, invented::weather(true)).unwrap();
    e
}
pub fn house(name: &str) -> House {
    project::read(&read(&format!("examples/{name}.json"))).unwrap()
}

pub fn num(v: &Json, k: &str) -> f64 {
    v.get(k).and_then(Json::num).unwrap_or_else(|| panic!("no {k}"))
}
pub fn list<'a>(v: &'a Json, k: &str) -> &'a [Json] {
    v.get(k).and_then(Json::arr).unwrap()
}
pub fn near(a: f64, b: f64, by: f64) {
    assert!((a - b).abs() <= by * b.abs().max(1.0), "{a} and not {b}");
}

/// The invented winter year as `Place::new` takes it.
pub fn weather() -> Vec<f64> {
    weather_of(false)
}
/// That with the hot spell, for the summer comfort.
pub fn hot_weather() -> Vec<f64> {
    weather_of(true)
}
fn weather_of(hot: bool) -> Vec<f64> {
    let c = invented::weather(hot).climate(&Rules::default(), 100.0, "45").unwrap();
    let mut v = vec![hot as u8 as f64];
    for (a, s) in c.air.iter().zip(&c.sun) {
        v.extend([a.t_e, a.t_sky, a.we, a.wind / 0.9, s.i_dn, s.i_di, s.gamma, s.psi, s.e_dn, s.e_di, a.theta_cw]);
    }
    v
}

/// What the buildings of the specification have for all windows of a group, and what depends on its use.
pub struct Numbers {
    pub area: f64,
    pub reference: f64,
    pub volume: f64,
    pub adults: f64,
    pub q4: f64,
    pub flows: [f64; 2],
    /// U of a window with its shutter open and closed.
    pub u: [f64; 2],
    /// The same for a window in a flat roof.
    pub u_roof: [f64; 2],
    /// Sw1, Sw2, Sw3, Tli and Tlid, first open and then closed.
    pub factors: [f64; 10],
    /// 1 shutter or 2 roller blind, outside, and 0 by hand or 1 by a motor.
    pub shutter: [f64; 3],
    pub opens: f64,
    /// 0 to 2 for the noise classes BR1 to BR3.
    pub noise: f64,
}

/// The list of one group for `Flat::part`, from the walls, bridges and windows of a building of `year/buildings`.
pub fn part(house: &Json, g: &Json, moisture: f64, n: &Numbers) -> Vec<f64> {
    let (a_mq, c_mq) = daily_inertia("medium").unwrap();
    let (walls, bridges, windows) = (list(g, "walls"), list(g, "bridges"), list(g, "windows"));
    let slope = |w: &Json| w.get("beta_b").map_or(90.0, |x| x.num().unwrap());
    let glass = |roof: bool| windows.iter().filter(|w| (slope(w) < 60.0) == roof).map(|w| num(w, "A_b")).sum::<f64>();
    let opaque = |kind: &str| walls.iter().filter(|w| w.get("Incl_k").unwrap().str() == Some(kind)).map(|w| num(w, "A_k")).sum::<f64>();
    let h = walls.iter().map(|w| num(w, "A_k") * num(w, "U_k")).sum::<f64>() + bridges.iter().map(|b| num(b, "l_l") * num(b, "Psi_l")).sum::<f64>();
    let height = num(house, "h_zone");
    let mut v = vec![flat::VERSION, n.area, n.reference, n.volume, n.adults, a_mq, c_mq, h, 0.0, n.q4, opaque("vertical") + glass(false), opaque("upward") + glass(true), 0.0, height];
    v.extend([wind_band(height, num(house, "h_plancher")) as f64, 1.5, 1.5, n.flows[0], n.flows[1], 19.0, 18.0, moisture]);
    // Masks: one for each window.
    v.push(windows.len() as f64);
    for w in windows {
        v.extend([num(w, "l_p"), num(w, "h_p"), 0.0, 0.0, 0.0, 0.0, num(w, "d_hm"), num(w, "d_hp"), 0.0, 0.0, 0.0]);
    }
    v.push((walls.len() + bridges.len()) as f64);
    for w in walls {
        let a = num(w, "A_k");
        v.extend([a * num(w, "S_f_c_k"), a * num(w, "U_k"), w.get("alpha").and_then(Json::num).unwrap_or(0.0), num(w, "beta_k"), 0.0, 0.0, 0.0]);
    }
    for b in bridges {
        let l = num(b, "l_l");
        v.extend([l * num(b, "S_f_c_l"), l * num(b, "Psi_l"), num(b, "alpha"), num(b, "beta"), 0.0, 1.0, 0.0]);
    }
    v.push(windows.len() as f64);
    for (i, w) in windows.iter().enumerate() {
        v.extend([num(w, "A_b"), num(w, "alpha_b"), slope(w)]);
        v.extend(if slope(w) < 30.0 { n.u_roof } else { n.u });
        v.extend(n.factors);
        v.extend(n.shutter);
        v.extend([0.0; 12]);
        // Not assumed, how far it opens, its noise class, what the shutter lets pass, and its mask.
        v.extend([0.0, n.opens, n.noise, 1.0, i as f64 + 1.0]);
    }
    v.push(0.0);
    v
}

/// The list of a building of `flat_building.rs`.
pub fn building(zones: &[Vec<f64>]) -> Vec<f64> {
    let mut v = vec![flat_building::VERSION, zones.len() as f64];
    v.extend(zones.iter().flatten());
    v
}
