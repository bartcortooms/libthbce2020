#![allow(dead_code)]
use std::f64::consts::PI;
use thbce::boiler::*;
use thbce::heat_pump::*;
use thbce::pipes::{tap_correction, weekly_litres, Bath};
use thbce::ventilation::{duct_class, extract_flows, BaseFlow, Ducts, Extract, Outlet};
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

/// A wall, bridge or window of the specification between the rooms and a sunspace.
pub fn buffered(x: &Json) -> bool {
    x.get("other_side").and_then(Json::str) == Some("buffer")
}
/// The same group with these walls, bridges and windows behind a sunspace.
pub fn behind_glass(g: &Json, names: &[&str]) -> Json {
    match g {
        Json::Arr(a) => Json::Arr(a.iter().map(|x| behind_glass(x, names)).collect()),
        Json::Obj(o) => {
            let mut o: Vec<_> = o.iter().map(|(k, v)| (k.clone(), behind_glass(v, names))).collect();
            if g.get("name").and_then(Json::str).is_some_and(|n| names.contains(&n)) {
                o.push(("other_side".into(), Json::Str("buffer".into())));
            }
            Json::Obj(o.into_iter().collect())
        }
        x => x.clone(),
    }
}
fn conductance(walls: &[&Json], bridges: &[&Json]) -> f64 {
    walls.iter().map(|w| num(w, "A_k") * num(w, "U_k")).sum::<f64>() + bridges.iter().map(|b| num(b, "l_l") * num(b, "Psi_l")).sum::<f64>()
}
/// A sunspace as `sunspace::read` takes it. `faces`: area, alpha, beta, U, the factors for sun and light and the share that opens. `more`: floor, its U, its air, the height of the draught, blinds, wind limit, and the share that stays open at night.
/// `groups`: with their number.
pub fn space(faces: &[[f64; 9]], more: [f64; 7], groups: &[(usize, &Json)]) -> Vec<f64> {
    let faces: Vec<Vec<f64>> = faces.iter().map(|f| joined(&[f, &[0.0]])).collect();
    let sides: Vec<Vec<f64>> = groups.iter().map(|(k, g)| {
        let of = |k: &str| list(g, k).iter().filter(|x| buffered(x)).collect::<Vec<_>>();
        let (walls, bridges) = (of("walls"), of("bridges"));
        let facet = |x: &Json, size: &str, end: &str, bridge: f64| vec![num(x, size) * num(x, &format!("S_f_c_{end}")), num(x, size) * num(x, &format!("S_f_e_{end}")), x.get("alpha").and_then(Json::num).unwrap_or(0.0), 90.0, 0.0, bridge, 0.0];
        let facets: Vec<_> = walls.iter().map(|w| facet(w, "A_k", "k", 0.0)).chain(bridges.iter().map(|b| facet(b, "l_l", "l", 1.0))).collect();
        let windows: Vec<_> = list(g, "windows").iter().enumerate().filter(|w| buffered(w.1)).map(|w| vec![w.0 as f64]).collect();
        joined(&[&[*k as f64, conductance(&walls, &bridges)], &listed(&facets), &listed(&windows)])
    }).collect();
    joined(&[&[0.0], &listed(&faces), &more, &listed(&sides)])
}

/// A glazed space with blinds before walls of groups that it takes nothing from: of each its number and W/K. Each side has 2 m² of a dark wall in the south that takes the sun. `size`: 1 for 12 m² of glass and 15 m² of floor.
pub fn space_beside(size: f64, sides: &[(usize, f64)]) -> Vec<f64> {
    let glass = [[9.0 * size, 0.0, 90.0, 1.8, 0.55, 0.2, 0.65, 0.2, 0.4], [3.0 * size, 90.0, 90.0, 1.8, 0.55, 0.2, 0.65, 0.2, 0.0]];
    let mut v = space(&glass, [15.0 * size, 0.5, 15.0 * size, 2.0, 1.0, 15.0, 0.3], &[]);
    v.pop();
    v.extend(listed(&sides.iter().map(|(k, h)| vec![*k as f64, *h, 1.0, 1.2, 1.2, 0.0, 90.0, 0.0, 0.0, 0.0, 0.0]).collect::<Vec<_>>()));
    v
}

/// The same space, whose air the inlets of these groups take. `air`: m³/h that always pass through it, if not its own.
pub fn space_with_inlets(size: f64, sides: &[(usize, f64)], inlets: &[f64], air: Option<f64>) -> Vec<f64> {
    let mut v = space_beside(size, sides);
    // The number of masks and of faces, and ten numbers of each face.
    let at = 2 + 2 * 10;
    v[at + 2] = air.unwrap_or(v[at + 2]);
    v[at + 4] += 3.0;
    joined(&[&v, &[inlets.len() as f64], inlets])
}

/// The list of one group for `Flat::part`, from the walls, bridges and windows of a building of `year/buildings`.
pub fn part(house: &Json, g: &Json, moisture: f64, n: &Numbers) -> Vec<f64> {
    let (a_mq, c_mq) = daily_inertia("medium").unwrap();
    let (walls, bridges, windows) = (list(g, "walls"), list(g, "bridges"), list(g, "windows"));
    let slope = |w: &Json| w.get("beta_b").map_or(90.0, |x| x.num().unwrap());
    let glass = |roof: bool| windows.iter().filter(|w| (slope(w) < 60.0) == roof).map(|w| num(w, "A_b")).sum::<f64>();
    let opaque = |kind: &str| walls.iter().filter(|w| w.get("Incl_k").unwrap().str() == Some(kind)).map(|w| num(w, "A_k")).sum::<f64>();
    // What stands behind a sunspace is in the list of `space`.
    let (walls, bridges): (Vec<&Json>, Vec<&Json>) = (walls.iter().filter(|x| !buffered(x)).collect(), bridges.iter().filter(|x| !buffered(x)).collect());
    let h = conductance(&walls, &bridges);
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
        // The settings of an automatic shutter: twilight, 20000 lx, 26 and 24 °C.
        v.extend(if n.shutter[2] == 2.0 { [0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 20000.0, 26.0, 24.0, 10.0] } else { [0.0; 12] });
        // Not assumed, how far it opens, its noise class, what the shutter lets pass, and its mask.
        v.extend([0.0, if buffered(w) { 0.0 } else { n.opens }, n.noise, 1.0, i as f64 + 1.0]);
    }
    v.push(0.0);
    v
}

/// A building whose roof of `year/house.json`, 100 m² with a factor of 0.008, has plants with these numbers: `flat::facet`.
pub fn planted_roof(v: &[f64], plants: [f64; 4]) -> Vec<f64> {
    let roof = [0.8, 13.0, 0.0, 0.0, 0.0, 0.0, 0.0];
    let at = v.windows(7).position(|x| x.iter().zip(&roof).all(|(a, b)| (a - b).abs() < 1e-9)).unwrap();
    joined(&[&v[..at + 5], &[2.0], &plants, &v[at + 6..]])
}

/// The list of a building of `flat_building.rs`.
/// Gives each window of an office its venetian blind, as `office-with-venetian-blinds` of `other-uses.json` describes it: `flat::slatted`. `v` is a building with these windows, `opens` the share of them that opens. `heights`: with the 6 x 14 factors, which the summer comfort has no use for
/// without the rule BLIND_AS_IN_BBIO.
pub fn venetian_blinds(v: &mut Vec<f64>, building: &Json, opens: f64, summer: bool, heights: bool) {
    let factors = [0.42, 0.05, 0.0, 0.6, 0.0, 0.04, 0.03, 0.0, 0.05, 0.02];
    // The 14 factors of one position of the slats.
    let names = |end: &'static str| {
        let sun = ["dir", "dif", "ref"].into_iter().flat_map(move |by| ["Sw1", "Sw2", "Sw3"].map(|k| format!("{k}_ap_{by}_{end}")));
        sun.chain(["Tli_ap_dir", "Tlid_ap_dir", "Tld_ap_dif", "Tld_ap_ref", "Tlid_ap_ref"].map(|k| format!("{k}_{end}")))
    };
    let every = building.get("every_window").unwrap();
    let mut at = 0;
    let windows = list(building, "windows");
    for (i, w) in windows.iter().enumerate() {
        let get = |k: &str| w.get(k).or(every.get(k)).unwrap_or_else(|| panic!("no {k}"));
        let n = |k: &str| get(k).num().unwrap();
        let is = |k: &str, what: &str| (get(k).str() == Some(what)) as u8 as f64;
        // The factors of the window, its protection with the settings, how it opens, and its mask.
        at += v[at..].windows(35).position(|x| x[5..15] == factors && x[30..] == [0.0, opens, 0.0, 1.0, i as f64 + 1.0]).expect("a window of the office");
        v[at + 10..at + 15].fill(0.0);
        v[at + 15..at + 18].copy_from_slice(&[3.0, is("side", "outside"), 2.0 * is("management", "automatic")]);
        let clock = is("type_horl", "twilight") + 2.0 * is("type_horl", "set-times");
        let hours = ["Hj_debut_1", "Hj_debut_2", "Hj_debut_3", "Hj_fin_1", "Hj_fin_2", "Hj_fin_3"].map(n);
        v[at + 18..at + 30].copy_from_slice(&joined(&[&[0.0, clock], &hours, &[n("Eclim_auto_sv"), 0.0, 0.0, n("Vventlim_auto_sv")]]));
        at += 35;
        let heights = if !heights { vec![0.0; 84] } else { (0..6).flat_map(|h| names("s").map(move |k| get(&k).arr().unwrap()[h].num().unwrap())).collect() };
        v.splice(at..at, heights);
        at += 84;
    }
    if summer {
        for _ in windows {
            at += v[at..].windows(10).position(|x| *x == factors).expect("the factors of the conditions e") + 10;
            v.splice(at..at, names("90").map(|k| num(every, &k)));
            at += 14;
        }
    }
}
pub fn building(zones: &[Vec<f64>]) -> Vec<f64> {
    let mut v = vec![flat_building::VERSION, zones.len() as f64];
    v.extend(zones.iter().flatten());
    v
}

pub fn joined(parts: &[&[f64]]) -> Vec<f64> {
    parts.concat()
}
/// A list with its length before it.
pub fn listed(parts: &[Vec<f64>]) -> Vec<f64> {
    let mut v = vec![parts.len() as f64];
    v.extend(parts.iter().flatten());
    v
}

/// Kinds of rooms: name, share of the group and of daylight, and the seven numbers of its lamps.
/// Rooms with the height of this zone in place of `old`, m, and its row of Table 23 behind it. Every group of a building has both.
#[allow(dead_code)]
pub fn of_height(v: &[f64], old: f64, height: f64) -> Vec<f64> {
    let (mut v, mut found) = (v.to_vec(), 0);
    for i in 0..v.len() - 3 {
        if v[i..i + 4] == [old, 0.0, 1.5, 1.5] {
            v[i..i + 2].copy_from_slice(&[height, wind_band(height, 0.3) as f64]);
            found += 1;
        }
    }
    assert!(found > 0);
    v
}
pub type Kinds<'a> = &'a [(&'a str, f64, f64, [f64; 7])];
pub const OFFICE_ROOMS: Kinds = &[
    ("office", 0.62, 0.8, [5.0, 0.1, 1.0, 2.0, 2.0, 500.0, 0.012]),
    ("meeting-room", 0.12, 0.7, [6.0, 0.1, 4.0, 2.0, 1.0, 0.0, 0.0]),
    ("circulation", 0.22, 0.15, [3.0, 0.1, 3.0, 1.0, 1.0, 0.0, 0.0]),
    ("toilets", 0.04, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),
];

/// The same as numbers, with how many there are before them.
pub fn room_kinds(rooms: Kinds) -> Vec<f64> {
    listed(&rooms.iter().map(|(name, share, daylight, lamps)| joined(&[&[thbce::table_78::ROOMS.iter().position(|x| x == name).unwrap() as f64, *share, *daylight], lamps])).collect::<Vec<_>>())
}
/// Equipment as `flat_plant::heaters` reads it: electric radiators of 24 kW, and a tank with an element that stands inside, 15 litres, warm all the time,
/// with 5 K of hysteresis, a sensor in the lowest part and 2 kW. `litres` of water at 40 °C a week, and `plugs` an hour in its pipes.
pub fn small_tank_and_radiators(area: f64, litres: f64, plugs: f64) -> Vec<f64> {
    let volume = 0.05 * area * std::f64::consts::PI * 0.007 * 0.007;
    let ua = (0.1474 + 0.0719 * 15f64.powf(2.0 / 3.0)) * 1000.0 / (45.0 * 24.0);
    vec![0.0, litres, litres, 53.0, 1163.0 * volume * plugs, 0.0, 1.0, 1.0, 0.0, 0.0, 15.0, ua, 0.0, 5.0, 1.0, 100.0, 55.0, 53.0, 0.0, 2000.0, 3.0, 24000.0]
}
/// Ducts of an unknown class with default sizes. Each terminal: flow while in use, Crdbnr, and flow against heat.
pub fn work_side(terminals: &[(f64, f64, f64)]) -> Vec<f64> {
    joined(&[&[3.0, 0.0, 0.0], &listed(&terminals.iter().map(|(q, c, extra)| vec![*q, 0.0, *c, 1.15, *extra, 0.0]).collect::<Vec<_>>())])
}
/// The unit of the office, with the first numbers of `extra` for the terminals and the fans, and then its settings.
pub fn work_unit(more: [f64; 2], fans: [f64; 2], settings: &[f64]) -> Vec<f64> {
    part_unit(0.0, 1.0, more, fans, settings)
}
/// The same for the group at `place` in the zone, with a part of the flows and the powers.
pub fn part_unit(place: f64, part: f64, more: [f64; 2], fans: [f64; 2], settings: &[f64]) -> Vec<f64> {
    let share = |q: f64, all: f64, more: f64| more * q / all;
    joined(&[
        &[1.0, 0.0],
        settings,
        &[1.0, place],
        &work_side(&[(150.0 * part, 1.0, share(150.0, 1000.0, more[0])), (850.0 * part, 1.0, share(850.0, 1000.0, more[0]))]),
        &work_side(&[(600.0 * part, 1.0, share(600.0, 1100.0, more[1])), (500.0 * part, 0.8, share(500.0, 1100.0, more[1]))]),
        &[0.6, 0.6, 0.0, 0.0, 350.0 * part, 385.0 * part],
        &fans,
        &[1.0, 0.75, 2.0, 0.0, 0.0, 1.0, 12.0, 24.0, 12.0, 22.0, 0.0, 0.0],
    ])
}
pub const SCHOOL_ROOMS: Kinds = &[
    ("classroom", 0.6, 0.85, [7.0, 0.2, 3.0, 2.0, 2.0, 0.0, 0.0]), ("office", 0.08, 0.7, [6.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]), ("documentation-centre", 0.07, 0.6, [8.0, 0.1, 4.0, 3.0, 1.0, 0.0, 0.0]),
    ("circulation", 0.2, 0.3, [3.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("toilets", 0.05, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),
];
pub const CANTEEN_ROOMS: Kinds = &[("restaurant", 0.7, 0.8, [9.0, 0.2, 4.0, 4.0, 1.0, 0.0, 0.0]), ("kitchen", 0.22, 0.3, [11.0, 0.1, 1.0, 2.0, 2.0, 0.0, 0.0]), ("service-room", 0.08, 0.0, [5.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0])];
pub const SPORTS_ROOMS: Kinds = &[("sports-hall", 0.75, 1.0, [8.0, 0.2, 4.0, 3.0, 1.0, 0.0, 0.0]), ("showers", 0.15, 0.4, [5.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("circulation", 0.1, 0.25, [3.0, 0.1, 3.0, 1.0, 1.0, 0.0, 0.0])];
/// The timetables of a building of `other-uses.json` that has its own.
#[allow(dead_code)]
pub fn own_timetables(name: &str) -> Option<String> {
    Some(read("tests/other-uses.json").get("buildings")?.get(name)?.get("timetables")?.text())
}
/// For the uses 13 to 16.
pub const RESTAURANT_ROOMS: Kinds = &[("restaurant", 0.66, 0.8, [9.0, 0.2, 4.0, 4.0, 1.0, 0.0, 0.0]), ("kitchen", 0.24, 0.2, [11.0, 0.1, 1.0, 2.0, 2.0, 0.0, 0.0]), ("service-room", 0.1, 0.0, [5.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0])];
/// The lamps of the large sales area have 3 W/m².
pub const SHOP_ROOMS: Kinds = &[
    ("sales-area-above-300-m2", 0.5, 0.4, [3.0, 0.1, 1.0, 3.0, 2.0, 0.0, 0.0]), ("sales-area-up-to-300-m2", 0.2, 0.7, [12.0, 0.2, 2.0, 2.0, 1.0, 0.0, 0.0]), ("circulation", 0.2, 0.3, [3.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),
    ("service-room", 0.06, 0.0, [4.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]), ("toilets", 0.04, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),
];
pub const CHANGING_ROOMS: Kinds = &[("toilets", 0.5, 0.3, [5.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("showers", 0.3, 0.1, [6.0, 0.1, 3.0, 1.0, 1.0, 0.0, 0.0]), ("circulation", 0.2, 0.5, [3.0, 0.1, 4.0, 4.0, 2.0, 0.0, 0.0])];
#[allow(dead_code)]
pub const AIRPORT_ROOMS: Kinds = &[("passenger-area", 0.6, 0.6, [8.0, 0.2, 2.0, 3.0, 1.0, 0.0, 0.0]), ("shop", 0.1, 0.1, [12.0, 0.1, 1.0, 0.0, 1.0, 0.0, 0.0]), ("security-check", 0.08, 0.0, [9.0, 0.1, 1.0, 0.0, 1.0, 0.0, 0.0]), ("office", 0.07, 0.9, [6.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]), ("circulation", 0.1, 0.3, [3.0, 0.1, 3.0, 1.0, 1.0, 0.0, 0.0]), ("toilets-and-changing-rooms", 0.05, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),];
#[allow(dead_code)]
pub const HEALTH_ROOMS: Kinds = &[("waiting-and-consulting-room", 0.35, 0.8, [9.0, 0.2, 3.0, 3.0, 1.0, 0.0, 0.0]), ("production-area", 0.15, 0.3, [10.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]), ("office", 0.1, 0.8, [6.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]), ("meeting-room", 0.05, 0.7, [6.0, 0.1, 4.0, 2.0, 1.0, 0.0, 0.0]), ("showers", 0.05, 0.0, [5.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("circulation", 0.25, 0.3, [3.0, 0.1, 3.0, 1.0, 1.0, 0.0, 0.0]), ("toilets", 0.05, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),];
#[allow(dead_code)]
pub const WORKSHOP_ROOMS: Kinds = &[
    ("production-area", 0.75, 0.9, [10.0, 0.2, 2.0, 3.0, 2.0, 0.0, 0.0]), ("office", 0.08, 0.8, [6.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]), ("service-room", 0.04, 0.0, [5.0, 0.1, 1.0, 0.0, 1.0, 0.0, 0.0]),
    ("circulation", 0.08, 0.2, [3.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("toilets-and-changing-rooms", 0.03, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("showers", 0.02, 0.0, [5.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),
];
#[allow(dead_code)]
pub const CARE_ROOMS: Kinds = &[("bedroom", 0.5, 0.8, [9.0, 0.2, 4.0, 4.0, 1.0, 0.0, 0.0]), ("common-room", 0.15, 0.9, [8.0, 0.1, 3.0, 2.0, 1.0, 0.0, 0.0]), ("circulation", 0.2, 0.2, [3.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("office", 0.05, 0.8, [6.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]), ("toilets", 0.05, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("service-room", 0.05, 0.0, [5.0, 0.1, 1.0, 0.0, 1.0, 0.0, 0.0]),];
#[allow(dead_code)]
pub const HOSPITAL_ROOMS: Kinds = &[("bedroom", 0.45, 0.8, [9.0, 0.2, 4.0, 4.0, 1.0, 0.0, 0.0]), ("care-room", 0.15, 0.3, [12.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]), ("waiting-and-consulting-room", 0.05, 0.5, [8.0, 0.1, 2.0, 2.0, 1.0, 0.0, 0.0]), ("circulation", 0.25, 0.2, [3.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("toilets", 0.05, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("showers", 0.05, 0.0, [5.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),];
#[allow(dead_code)]
pub const HOTEL_ROOMS: Kinds = &[("bedroom", 0.7, 0.7, [9.0, 0.2, 4.0, 4.0, 1.0, 0.0, 0.0]), ("circulation", 0.2, 0.1, [3.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("toilets", 0.06, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("service-room", 0.04, 0.0, [5.0, 0.1, 1.0, 0.0, 1.0, 0.0, 0.0]),];

/// `office-heated-and-cooled-by-its-air-units`: the rooms on the east and on the west side, which share a unit of type 4, and the meeting rooms with one of type 3.
pub const AIR_UNITS: &str = "office-heated-and-cooled-by-its-air-units";
pub fn air_unit_rooms(group: usize) -> Kinds<'static> {
    const SIDE: Kinds = &[("office", 0.76, 0.8, [5.0, 0.1, 1.0, 2.0, 2.0, 500.0, 0.012]), ("circulation", 0.2, 0.0, [3.0, 0.1, 3.0, 1.0, 1.0, 0.0, 0.0]), ("toilets", 0.04, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0])];
    const MEETINGS: Kinds = &[("meeting-room", 0.85, 0.8, [6.0, 0.1, 4.0, 2.0, 1.0, 0.0, 0.0]), ("circulation", 0.15, 0.0, [3.0, 0.1, 3.0, 1.0, 1.0, 0.0, 0.0])];
    [SIDE, SIDE, MEETINGS][group]
}
/// The list of its two units. `energy`: with the W of their exchangers, as the Cep reads them.
pub fn air_units(energy: bool) -> Vec<f64> {
    // Ducts of class B with default sizes. Each terminal: all its air, the fresh air with people, and the flow against heat.
    let side = |terminals: &[[f64; 3]]| joined(&[&[1.0, 0.0, 0.0], &listed(&terminals.iter().map(|[all, fresh, extra]| vec![*all, *fresh, 0.0, 1.0, 1.15, *extra, 0.0]).collect::<Vec<_>>())]);
    let bypass = [1.0, 12.0, 24.0, 12.0, 22.0];
    let sides = joined(&[
        // Faster from 23 h to 6 h, from 24 °C on, down to 21 °C, with 3 K outdoors and at least 12 °C there.
        &[4.0, 0.0, 1.0, 23.0, 6.0, 24.0, 21.0, 3.0, 12.0, 23.0, 6.0, 24.0, 21.0, 3.0, 12.0, 2.0, 0.0],
        &side(&[[900.0, 170.0, 900.0]; 2]),
        &side(&[[1900.0, 400.0, 1900.0]]),
        &[0.6, 0.6, 1.0],
        &side(&[[1000.0, 230.0, 1000.0]; 2]),
        &side(&[[1900.0, 400.0, 1900.0]]),
        &[0.6, 0.6, 1300.0, 1500.0, 110.0, 130.0, 0.0, 0.0, 1300.0, 1500.0],
        // The rotary exchanger, and a mixing box with an optimised control.
        &[1.0, 0.75, 2.0, -5.0, 0.0],
        &bypass,
        &[1.0, 1.0, -5.0, 14.0, 1.0, 38.0, 1.0, 16.0, 9.5],
        if energy { &[40.0] } else { &[] },
    ]);
    let meetings = joined(&[
        &[3.0, 0.0, 0.0, 1.0, 2.0],
        &side(&[[850.0, 330.0, 0.0]]),
        &side(&[[500.0, 200.0, 0.0], [400.0, 150.0, 0.0]]),
        &[0.6, 0.6, 300.0, 350.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
        &[1.0, 0.7, 2.0, 0.0, 0.0],
        &bypass,
        &[1.0, 0.0, -5.0, 14.0, 1.0, 0.0, 1.0, 0.0, 9.5],
        if energy { &[0.0] } else { &[] },
    ]);
    listed(&[sides, meetings])
}
/// The warm water to both: 50 and 40 °C, a flow that changes and a pump that keeps the pressure.
pub fn warm_pipes() -> Vec<f64> {
    listed(&[(0.0, 2.2, 60.0, 30.0, 12.0), (1.0, 0.6, 25.0, 10.0, 8.0)].map(|(unit, flow, pump, inside, outside)| vec![unit, 2.0, 0.0, 2.0, 50.0, 40.0, 10.0, 20.0, 15.0, -9.5, flow, 0.05, pump, inside, 0.2, outside, 0.2, 1.0]))
}

/// What the numbers of a table of the engine give at its own temperatures: COP, then kW.
pub fn cells(t: &Table, aval: &[f64], amont: &[f64]) -> Vec<f64> {
    let at: Vec<(f64, f64)> = aval.iter().flat_map(|v| amont.iter().map(|m| t.full_load(*m, *v))).collect();
    at.iter().map(|x| x.1 / x.0).chain(at.iter().map(|x| x.0 / 1000.0)).collect()
}

/// The numbers of a table that is a line in both directions: the value at the pivot, what a kelvin more at the source adds to it as a part, and a kelvin more on the other side.
pub fn lines(aval: &[f64], amont: &[f64], pivot: (f64, f64), cop: [f64; 3], power: [f64; 3]) -> Vec<f64> {
    [cop, power].iter().flat_map(|[value, source, side]| aval.iter().flat_map(move |v| amont.iter().map(move |m| value * (1.0 + source * (m - pivot.0)) * (1.0 + side * (v - pivot.1))))).collect()
}

/// The reversible heat pump of `home-with-split-units-and-a-water-heater-on-stale-air.yaml`, from outdoor air to that of the rooms, as `flat_plant::pump_use` reads it: as it heats, and as it cools.
pub fn split_unit() -> [Vec<f64>; 2] {
    let table = |m, aval: f64, points: &[[f64; 3]]| {
        performance_table(m, &Known::Measured(points.iter().map(|[amont, cop, pabs]| Cell { amont: *amont, aval, cop: *cop, pabs: *pabs, proof: Proof::Certified }).collect())).unwrap()
    };
    let part = |pabs: f64| part_load(pabs, RestShare::Known(0.01, Proof::Certified), Compressor::Continuous { load: 0.25, ratio: 1.1, proof: Proof::Certified }, Some(4)).map(|p| [p.w_aux, p.d_fou0, p.lr, p.ccp]).unwrap();
    let warm = table(Machine::HeatingAir, 20.0, &[[-7.0, 2.6, 1.45], [2.0, 3.3, 1.3], [7.0, 4.2, 1.2]]);
    let cold = table(Machine::CoolingAir, 27.0, &[[25.0, 4.8, 1.0], [35.0, 3.5, 1.2]]);
    [
        joined(&[&cells(&warm, &[5.0, 10.0, 15.0, 20.0, 25.0], &[-15.0, -7.0, 2.0, 7.0, 20.0]), &part(warm.pabs_pivot), &[1.0, -20.0, 30.0]]),
        joined(&[&cells(&cold, &[22.0, 27.0, 32.0, 37.0], &[5.0, 15.0, 25.0, 35.0, 45.0]), &part(cold.pabs_pivot), &[1.0, 46.0, 10.0]]),
    ]
}

/// The home of that file with two kinds of water heater on the stale air, of `two_of_a_kind.py`: its emitter for heating, the equipment of its first kind as `flat_plant::heaters` reads it, and the second in the list of `beside.rs`.
pub fn two_kinds_of_water_heater() -> ([f64; 6], Vec<f64>, Vec<f64>) {
    let outlet = |peak, base| Outlet { peak, base: BaseFlow::Hygiene(base), manual: 1.0, timed: 0.0, excess: 1.15 };
    let fan = Extract { outlets: vec![outlet(120.0, 45.0), outlet(30.0, 30.0), outlet(15.0, 15.0)], leak: duct_class("default").unwrap(), low_pressure: false, ducts: Ducts::Default, fan_base: 15.0, fan_peak: 25.0 };
    let air = extract_flows(&Default::default(), &fan, 100.0).unwrap();
    // Litres a week, those before the correction, what the pipes lose, the tank, and the machine. `machines` share the air.
    let heater = |of_the_floor: f64, homes: f64, bath, pipes: [f64; 2], tank: [f64; 2], pivot: [f64; 2], machines: f64, lowest: f64| {
        let gross = homes * weekly_litres(100.0 * of_the_floor / homes) / machines;
        // The default of 6 m for 80 m² is the length for all homes together (default-length-of-several-networks), and so is the one here.
        let [metres, inside] = pipes;
        let lost = 1163.0 * metres * PI * inside * inside / 4.0 * 3.0 / machines;
        let part = part_load(pivot[1], RestShare::Known(0.0, Proof::Certified), Compressor::OnOff, None).unwrap();
        joined(&[
            &[0.0, gross * tap_correction(1.0, 0.0, 0.0, bath).unwrap(), gross, 53.0, lost, 0.0, 1.0, 1.0, 0.0, 1.0],
            &[tank[0], tank[1], 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.5, 6.0 * tank[0]],
            &[1.0, -air.q_spec / machines, -air.q_cond / machines, (1.0 - air.inside) * air.a_cond / machines, air.fan / machines, 0.6, 1.0, lowest],
            // The columns `dhw-extract` of `heat-pump-performance-table`, which are lines (p. 785).
            &lines(&[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0], &[5.0, 10.0, 15.0, 20.0, 25.0, 30.0], (20.0, 45.0), [pivot[0], 0.02, -0.02], [pivot[1], 0.01, -0.01]),
            &[part.w_aux, part.d_fou0, part.lr, part.ccp, 1.0, 0.0, 65.0],
        ])
    };
    // The unit heats 75 m² alone and 40 % of 17 m² more; electric radiators heat the rest (p. 532).
    let unit = 0.75 + 0.17 * 0.4;
    let rest = 1.0 - unit;
    let rooms = joined(&[&[5.0, 2.0, unit, 2.0], &split_unit()[0], &[rest, 0.0, 2000.0]]);
    let first = heater(0.4, 2.0, Bath::Standard, [3.0, 0.014], [200.0, 1.5], [3.3, 0.35], 1.0, 5.0);
    let second = heater(0.6, 4.0, Bath::Showers, [8.0, 0.012], [100.0, 1.1], [3.0, 0.25], 3.0, 7.0);
    ([0.95 * unit + 0.7 * rest, 0.5, 0.2 * rest, 1.8, 0.0, 1.0], joined(&[&first, &rooms]), joined(&[&[0.0, 0.0, 3.0], &second, &[0.0]]))
}

/// The house of `year/buildings/house-with-floor-heating-and-radiators.yaml` with electric heaters in place of the radiators, of `two_of_a_kind.py`: its emitter for heating, the heat pump with its tank and the pipes of the floor
/// as `flat_plant::heaters` reads them, and the electric heaters in the list of `beside.rs`.
/// The emitters of that home, and its equipment with one machine for the air and a tank of 180 litres. `heating` is the way in `flat_plant::heaters` that heats its rooms: its unit with electric heaters beside it if nothing is given.
pub fn one_machine_for_air_and_water(heating: Option<&[f64]>) -> ([f64; 6], Vec<f64>) {
    let (emitter, first, _) = two_kinds_of_water_heater();
    let litres = weekly_litres(100.0);
    let lost = 1163.0 * 6.0 * 100.0 / 80.0 * PI * 0.007 * 0.007 * 3.0;
    let water = performance_table(Machine::HotWater, &Known::Declared { cop: 2.7, pabs: 1.6 }).unwrap();
    let own = joined(&[
        &[0.0, litres * tap_correction(1.0, 0.0, 0.0, Bath::Standard).unwrap(), litres, 53.0, lost, 0.0, 1.0, 1.0, 0.0, 2.0],
        &[180.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.4, 1080.0],
        &cells(&water, &[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0], &[-7.0, 2.0, 7.0, 20.0, 35.0]), &[1.0, -15.0, 63.0, 1.0],
        heating.unwrap_or(&first[first.len() - 64..]),
    ]);
    (emitter, own)
}
pub fn warm_floor_and_electric_heaters() -> ([f64; 6], Vec<f64>, Vec<f64>) {
    let (floor, rest) = (56.0 / 108.0, 52.0 / 108.0);
    let litres = weekly_litres(108.0);
    let lost = 1163.0 * 6.0 * 108.0 / 80.0 * PI * 0.007 * 0.007 * 3.0;
    let measured = [(-7.0, [2.9, 2.3], [2.0, 2.35]), (2.0, [3.7, 2.9], [1.8, 2.15]), (7.0, [4.9, 3.7], [1.7, 2.05])];
    let known = measured.iter().flat_map(|(amont, cop, pabs)| (0..2).map(move |k| Cell { amont: *amont, aval: [32.5, 42.5][k], cop: cop[k], pabs: pabs[k], proof: Proof::Certified })).collect();
    let table = performance_table(Machine::HeatingWater, &Known::Measured(known)).unwrap();
    let part = part_load(table.pabs_pivot, RestShare::Known(0.01, Proof::Certified), Compressor::Continuous { load: 0.3, ratio: 1.1, proof: Proof::Certified }, Some(1)).unwrap();
    let water = performance_table(Machine::HotWater, &Known::Declared { cop: 2.6, pabs: 1.7 }).unwrap();
    let pump = joined(&[
        &[0.0, litres, litres, 53.0, lost, 0.0, 1.0, 1.0, 0.0, 2.0],
        &[190.0, 1.5, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.35, 1140.0],
        &cells(&water, &[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0], &[-7.0, 2.0, 7.0, 20.0, 35.0]), &[1.0, -20.0, 63.0, 1.0],
        // Water of 35 and 30 °C that follows the weather, with a constant flow and a pump of 45 W.
        &[1.0, 0.0, 2.0, 1.0, 35.0, 30.0, 5.0, 20.0, 15.0, -9.5, 0.4, 0.0, 45.0, 8.0, 0.25, 0.0, 0.0, 1.0, 1.0, 0.0],
        &cells(&table, &[23.5, 32.5, 42.5, 51.0, 60.0], &[-15.0, -7.0, 2.0, 7.0, 20.0]), &[part.w_aux, part.d_fou0, part.lr, part.ccp, 1.0, -20.0, 60.0, 0.0],
    ]);
    let heaters = [0.0, rest, 1.0, 0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0, 3.0, 3000.0];
    ([0.5 * floor + 0.7 * rest, 0.5, 0.2 * rest, 1.8, 0.0, floor / (1.0 - 0.22 * 0.19) + rest], pump, heaters.to_vec())
}
/// The numbers and the inlets of that house, and its extract terminal.
pub const FLOOR: &str = "house-with-floor-heating-and-radiators";
pub const FLOOR_AIR: ([f64; 2], [f64; 8]) = ([60.0, 30.0], [135.0, 1.0, 60.0, 1.0, 0.0, 1.1, 0.0, 0.0]);

/// The machine of `year/house-cep.json` as `flat_plant::pump_use` reads it, and what it does for hot water: its table and its limits.
pub fn heat_pump(heaviness: u8) -> (Vec<f64>, Vec<f64>) {
    let measured = [(-7.0, [2.8, 2.2], [1.7, 2.0]), (2.0, [3.5, 2.8], [1.55, 1.85]), (7.0, [4.6, 3.6], [1.5, 1.8])];
    let known = measured.iter().flat_map(|(amont, cop, pabs)| (0..2).map(move |k| Cell { amont: *amont, aval: [32.5, 42.5][k], cop: cop[k], pabs: pabs[k], proof: Proof::Certified })).collect();
    let table = performance_table(Machine::HeatingWater, &Known::Measured(known)).unwrap();
    let part = part_load(table.pabs_pivot, RestShare::Known(0.01, Proof::Certified), Compressor::Continuous { load: 0.3, ratio: 1.1, proof: Proof::Certified }, Some(heaviness)).unwrap();
    let machine = joined(&[&cells(&table, &[23.5, 32.5, 42.5, 51.0, 60.0], &[-15.0, -7.0, 2.0, 7.0, 20.0]), &[part.w_aux, part.d_fou0, part.lr, part.ccp, 1.0, -20.0, 58.0]]);
    let water = performance_table(Machine::HotWater, &Known::Declared { cop: 2.9, pabs: 1.9 }).unwrap();
    (machine, joined(&[&cells(&water, &[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0], &[-7.0, 2.0, 7.0, 20.0, 35.0]), &[1.0, -10.0, 62.0]]))
}

/// Its gas boiler as a heater of a generation: the nominal power, the kind, and the boiler.
pub fn block_boiler() -> Vec<f64> {
    let b = boiler(&BoilerData { kind: BoilerKind::Condensing, fuel: Fuel::NaturalGas, loading: Loading::ByHand, p_nom: 40.0, p_int: 12.0, r_nom: Efficiency::Certified(87.5), r_int: Efficiency::Certified(97.0), q_po_30: None, w_rest: None, w_nom: None, w_int: None, flue: Flue::Fan }).unwrap();
    vec![40000.0, 1.0, 40.0, 12.0, b.r_nom, b.r_int, b.q_po_30, b.w_rest, b.w_nom, b.w_int, 1.0]
}
/// The generation of `block-of-flats-with-a-shared-boiler`, with its pipes and its tank, that stands at `place`: the flag inside, and `b`.
pub fn block_generation(place: [f64; 2], heater: &[f64]) -> Vec<f64> {
    joined(&[
        &place,
        // 24 m of shared pipes inside and 12 m outside, with a pump of 45 W that keeps the pressure. The groups stay connected and the water follows them.
        &[1.0, 2.0, 0.0, 1.0, 24.0, 0.25, 12.0, 0.2, 1.0, 2.0, 45.0, 1.0, 1.0, 0.0, 0.0],
        &[1.0, 2.0, 0.0, 1.0, 1.0, 0.2, 24.0, 12.0, 1.0, 20.0, 0.0, 0.0],
        &[1.0, 500.0, 2.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.5, 3000.0],
        &[1.0, 1.0],
        heater,
    ])
}

/// The list of generations with `block_generation` alone, outside, for these groups, with the flag `id_raccord_reseau` and twice the boiler, and with no metres of pipe that the groups share.
pub fn plant_of_several_uses(groups: &[f64], connected: bool) -> Vec<f64> {
    let mut v = block_generation([0.0, 1.0], &[&[80000.0][..], &block_boiler()[1..]].concat());
    (v[6], v[8], v[23], v[24], v[13]) = (0.0, 0.0, 0.0, 0.0, connected as u8 as f64);
    for at in [18, 3] {
        v.splice(at..at + 3, joined(&[&[groups.len() as f64], groups]));
    }
    joined(&[&[1.0], &v])
}
/// A heat pump on outdoor air for several circuits and a tank of 500 litres of hot water, for tests by hand: outdoors it gives the same at every temperature, it uses nothing at rest, and a part load costs nothing.
pub struct PlainPump<'a> {
    /// kW absorbed for heating and its COP with water of 42.5 °C, and the part by which each falls for a kelvin more.
    pub kw: f64,
    pub cop: f64,
    pub falls: [f64; 2],
    /// Constant temperature of the water for the rooms.
    pub constant: Option<f64>,
    /// The groups, and the parts of groups, that its heating circuits serve; its pipes to ventilation units; and the groups of the tank.
    pub rooms: &'a [f64],
    pub units: &'a [f64],
    pub water: &'a [f64],
}
/// For hot water it absorbs 4 kW and gives 12 kW.
#[allow(dead_code)]
impl PlainPump<'_> {
    /// Outdoors: what the generation heats, with its pipes; the groups of the hot water, without pipes between them; and the machine in its list of heaters.
    fn parts(&self) -> [Vec<f64>; 3] {
        let rooms = lines(&[23.5, 32.5, 42.5, 51.0, 60.0], &[-15.0, -7.0, 2.0, 7.0, 20.0], (7.0, 42.5), [self.cop, 0.0, -self.falls[0]], [self.kw, 0.0, -self.falls[1]]);
        [
            joined(&[&[0.0, 1.0, 1.0, self.rooms.len() as f64], self.rooms, &[0.0; 7], &[0.0, self.constant.is_none() as u8 as f64, self.constant.unwrap_or(0.0)], self.units]),
            joined(&[&[1.0, self.water.len() as f64], self.water, &[0.0; 8]]),
            joined(&[&[30000.0, 2.0], &rooms, &[0.0, 1e12, 0.3, 1.0], &[0.0; 3]]),
        ]
    }
    /// The list of generations, outdoors. `apart`: a second machine with the same table for hot water warms the tank. `times`: in front of the kind of the hot water.
    pub fn plant(&self, apart: bool, times: &[f64]) -> Vec<f64> {
        let plain = [0.0, 1e12, 0.3, 1.0];
        let no_limit = [0.0, 0.0, 0.0];
        let [heats, taps, machine] = self.parts();
        let water = lines(&[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0], &[-7.0, 2.0, 7.0, 20.0, 35.0], (7.0, 45.0), [3.0, 0.0, 0.0], [4.0, 0.0, 0.0]);
        let tank = [500.0, 2.0, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.3, 3000.0];
        if apart {
            joined(&[&[2.0], &heats, &[0.0, 0.0, 1.0], &machine, &[0.0, 1.0, 0.0], &taps, &[3.0], &tank, &water, &plain, &no_limit, &[0.0, 0.0]])
        } else {
            joined(&[&[1.0], &heats, &taps, times, &[2.0], &tank, &water, &no_limit, &[1.0, 1.0], &machine])
        }
    }
    /// The same machine for the rooms alone, with an electric heater of `heater` W behind it if that is above 0, and a second generation: electric heaters without a tank, of `taps` W together, for the hot water.
    pub fn with_a_heater_behind(&self, heater: f64, taps: f64) -> Vec<f64> {
        let [heats, waters, machine] = self.parts();
        let heaters = if heater > 0.0 { joined(&[&[1.0, 2.0], &machine, &[heater, 0.0, heater]]) } else { joined(&[&[0.0, 1.0], &machine]) };
        joined(&[&[2.0], &heats, &[0.0], &heaters, &[0.0, 1.0, 0.0], &waters, &[5.0, taps], &[0.0, 0.0]])
    }
}

/// An electric heater outside for the rooms, and a tank with an element, so large that it stays at 55 °C. It loses 10 W/K, so 320 W. It stands inside, or else a loop of these metres does, whose water of 53 °C comes back at 48 °C: each metre loses 30.5 W.
pub fn quiet_plant(groups: &[f64], inside: bool, metres: f64) -> Vec<f64> {
    let groups = joined(&[&[groups.len() as f64], groups]);
    joined(&[
        &[2.0],
        &[0.0, 1.0, 1.0], &groups, &[0.0; 7], &[0.0, 1.0, 0.0, 0.0], &[0.0], &[0.0, 1.0, 1e7, 0.0, 1e7],
        &if inside { [1.0, 0.0] } else { [0.0, 1.0] }, &[0.0, 1.0], &groups, &[1.0, 1.0, metres, 0.0, 1.0, 0.0, 0.0, 0.0],
        &[0.0, 1e6, 10.0, 0.0, 0.0, 1.0, 90.0, 55.0, 53.0, 0.0, 1e7], &[0.0, 0.0],
    ])
}
/// The zone of a list for which nobody draws hot water of 53 °C.
pub fn without_draws(zone: &[f64]) -> Vec<f64> {
    let mut v = zone.to_vec();
    for i in 1..v.len() {
        if v[i] == 53.0 && v[i - 1] > 100.0 {
            v[i - 1] = 0.0;
        }
    }
    v
}

/// Equipment of one home, and the same as a generation of the building.
pub struct OneHome {
    pub own: Vec<f64>,
    /// The heating pipes, and what the pipes of the hot water lose, of the group whose heaters are elsewhere.
    pub pipes: Vec<f64>,
    pub taps: [f64; 5],
    /// The list of generations, with this one. It has no pipes between groups and stands inside.
    pub generation: Vec<f64>,
}
const HOME_PIPES: [f64; 17] = [2.0, 2.0, 2.0, 50.0, 42.0, 8.0, 20.0, 15.0, -9.5, 0.6, 0.05, 25.0, 60.0, 0.25, 0.0, 0.0, 1.0];
const HOME_TAPS: [f64; 5] = [900.0, 53.0, 5.0, 0.0, 1.0];
/// A heat pump for the rooms and the tank, with 1 kW of backup.
pub fn home_with_a_heat_pump() -> OneHome {
    let (machine, water) = heat_pump(2);
    let tank = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.3, 1200.0];
    // No ground, the litres with those before the correction, inside, a tank with the heat pump of the rooms, then the heating with its backup.
    let own = joined(&[&[0.0, 900.0], &HOME_TAPS, &[1.0, 0.0, 2.0], &tank, &water, &[1.0, 1.0], &HOME_PIPES, &[1.0, 0.0], &machine, &[1.0, 1000.0]]);
    let generation = joined(&[
        &[1.0],
        &[1.0, 0.0, 1.0, 1.0, 0.0],
        &[0.0; 7],
        &[0.0, 1.0, 0.0, 0.0],
        &[1.0, 1.0, 0.0, 0.0],
        &[0.0; 7],
        &[2.0],
        &tank,
        &water,
        &[1.0, 2.0, 6900.0, 2.0],
        &machine,
        &[1000.0, 0.0, 1000.0],
    ]);
    OneHome { own, pipes: HOME_PIPES.to_vec(), taps: HOME_TAPS, generation }
}
/// The same with a heat pump that warms the tank at night alone, and a second heater in the tank by day too, in the place of the number that says that there is none.
#[allow(dead_code)]
pub fn home_with_a_second_heater(second: &[f64]) -> OneHome {
    let mut home = home_with_a_heat_pump();
    for list in [&mut home.own, &mut home.generation] {
        let at = list.windows(3).position(|x| x == [90.0, 55.0, 53.0]).unwrap() + 3;
        list[at - 6] = 1.0;
        list.splice(at..at + 1, second.iter().copied());
    }
    home
}
/// The same heat pump for the rooms alone, and a solar water heater with 4 m² of collectors to the south at 45°: `obstacles` is what stands behind the number of the tank that says whether there are collectors, without their own six numbers.
#[allow(dead_code)]
pub fn home_with_collectors(kind: f64, obstacles: &[f64]) -> Vec<f64> {
    let mut own = home_with_a_heat_pump().own;
    let heating = own.windows(HOME_PIPES.len()).position(|x| x == HOME_PIPES).unwrap() - 1;
    own.drain(9..heating);
    own.splice(9..9, joined(&[&[6.0, 300.0, 1.9, 0.5, 0.4, 2.0, 1800.0, 90.0, 53.0, 0.0, kind, 4.0, 2.4, 4.5, 30.0, 0.0, 45.0], obstacles]));
    own
}
/// A screen against glare inside beside each venetian blind of `venetian_blinds`.
#[allow(dead_code)]
pub fn with_screens(v: &[f64]) -> Vec<f64> {
    let windows: Vec<usize> = (0..v.len() - 35).filter(|k| v[k + 5..k + 10] == [0.42, 0.05, 0.0, 0.6, 0.0] && v[k + 15] == 3.0).collect();
    assert!(!windows.is_empty());
    let mut v = v.to_vec();
    windows.iter().for_each(|k| v[k + 15] = 7.0);
    v
}
/// A buffer tank of 200 litres and 1.8 W/K inside, kept at 55 °C with the sensor in the second zone. Its water leaves at the top and comes back at the bottom, and its heat pump is connected by pipes, as in `year/house-buffer.json`.
pub const BUFFER: [f64; 12] = [200.0, 1.8, 0.0, 2.0, 2.0, 90.0, 55.0, 0.0, 0.0, 4.0, 1.0, 0.0];
/// A home whose heat pump of the rooms, alone or with the backup of 1 kW, stands before such a tank: `circuits` in the place of its one network, each with its part, and `heaters` as what makes the hot water.
pub fn home_with_a_buffer(own: &OneHome, circuits: &[(f64, Vec<f64>)], buffer: Option<&[f64]>) -> OneHome {
    // In the equipment: the kind, the list of circuits, and the tank at the end.
    let at = own.own.windows(own.pipes.len()).position(|x| x == own.pipes).unwrap();
    let listed = listed(&circuits.iter().map(|(part, pipes)| joined(&[&[*part], pipes])).collect::<Vec<_>>());
    let tank = buffer.map_or(vec![0.0], |b| joined(&[&[1.0, 1.0, 0.0], b]));
    let mut kind = own.own[..at].to_vec();
    *kind.last_mut().unwrap() = 7.0;
    let mine = joined(&[&kind, &listed, &own.own[at + own.pipes.len()..], &tank]);
    // In the generation: behind the 1 for the rooms, and the heaters in turn. The groups of its network are all circuits.
    let mut generation = own.generation.clone();
    assert_eq!(generation[3..6], [1.0, 1.0, 0.0]);
    if let Some(b) = buffer {
        generation[3] = 2.0;
        generation.splice(4..4, b.iter().copied());
    }
    let groups = 4 + buffer.map_or(0, |b| b.len());
    generation.splice(groups..groups + 2, joined(&[&[circuits.len() as f64], &(0..circuits.len()).map(|k| k as f64).collect::<Vec<_>>()]));
    OneHome { own: mine, pipes: own.pipes.clone(), taps: own.taps, generation }
}
/// A heated floor and radiators in the home of a heat pump, each on a circuit of its own: `floor` is the part of the heat for the first. Their pipes together lose what those of the one network lose.
pub fn floor_and_radiators(floor: f64) -> [(f64, Vec<f64>); 2] {
    // Departure, return and drop at design, °C and K, and m³/h.
    [(1.0 - floor, [50.0, 42.0, 8.0, 0.6]), (floor, [35.0, 28.0, 7.0, 0.8])].map(|(part, water)| {
        let mut p = HOME_PIPES.to_vec();
        p[3..6].copy_from_slice(&water[..3]);
        p[9] = water[3] * part;
        p[10..13].iter_mut().for_each(|x| *x *= part);
        (part, p)
    })
}
/// The group of a home on a generation: its pipes, or the first circuit and behind it, as a part of its heaters, the second one, which has `asked` W for each W to the rooms.
pub fn group_of_circuits(home: &OneHome, circuits: &[(f64, Vec<f64>)], asked: f64) -> Vec<f64> {
    match circuits {
        [(_, one)] => joined(&[&[0.0, 0.0], one, &home.taps]),
        [(_, first), (part, second)] => joined(&[&[4.0, 1.0, part * asked], second, &[0.0, 0.0, 0.0], first, &home.taps]),
        _ => panic!(),
    }
}
/// That home with a small and constant flow of `m3h` through its emitters, which comes back at 42 °C: in an hour with much heat its water is warmer than 100 °C.
pub fn home_with_little_water(m3h: f64) -> OneHome {
    let home = home_with_a_heat_pump();
    let mut pipes = home.pipes.clone();
    (pipes[0], pipes[1], pipes[9], pipes[10]) = (0.0, 1.0, m3h, 0.0);
    let at = home.own.windows(home.pipes.len()).position(|x| x == home.pipes).unwrap();
    let mut own = home.own.clone();
    own[at..at + pipes.len()].copy_from_slice(&pipes);
    OneHome { own, pipes, ..home }
}
/// The boiler of the block for the rooms, which also warms the water while it is drawn.
pub fn home_with_a_boiler() -> OneHome {
    let boiler = block_boiler();
    let own = joined(&[&[0.0, 900.0], &HOME_TAPS, &[1.0, 0.0, 3.0, 53.0, 2.0], &HOME_PIPES, &[1.0, 0.0], &boiler[2..], &[1.0, 0.0]]);
    let generation = joined(&[&[1.0, 1.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 7], &[0.0, 1.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0], &[0.0; 7], &[4.0, 53.0, 0.0, 1.0], &boiler]);
    OneHome { own, pipes: HOME_PIPES.to_vec(), taps: HOME_TAPS, generation }
}

/// The home with a heat pump, whose tank and rooms get another second heater. `tank`: what `flat_plant::tank` reads after the first tank, and `backup`: what stands behind the heat pump. `change` gets the list up to there. As the equipment of the home, and as a generation.
pub fn home_with(tank: &[f64], backup: &[Vec<f64>; 2], change: impl Fn(&mut [f64])) -> OneHome {
    let mut home = home_with_a_heat_pump();
    for (list, backup) in [&mut home.own, &mut home.generation].into_iter().zip(backup) {
        let known = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0];
        let at = list.windows(9).position(|x| x == known).unwrap() + 8;
        list.splice(at..at + 1, tank.iter().copied());
        list.truncate(list.len() - if list.last() == Some(&1000.0) && list[list.len() - 2] == 1.0 { 2 } else { 3 });
        change(list);
        list.extend_from_slice(backup);
    }
    home
}
/// The boiler of the block as what stands behind the heat pump, in both layouts.
pub fn boiler_behind() -> [Vec<f64>; 2] {
    let b = block_boiler();
    [joined(&[&[2.0], &b[2..], &[1.0, 0.0]]), b]
}
/// Second heaters for that home, each with what stands behind the heat pump: an element or a boiler in the tank, and the same in a second tank of 100 L.
pub fn second_heaters() -> [(&'static [f64], [Vec<f64>; 2]); 4] {
    let electric = || [vec![1.0, 1000.0], vec![1000.0, 0.0, 1000.0]];
    [
        (&[1.0, 0.0, 2.0, 3.0, 3.0, 1500.0], electric()),
        (&[2.0, 0.0, 2.0, 3.0, 3.0, 0.25, 1200.0], boiler_behind()),
        (&[3.0, 100.0, 1.0, 90.0, 55.0, 0.0, 2.0, 1.0, 1.0, 1500.0], electric()),
        (&[4.0, 100.0, 1.0, 90.0, 55.0, 0.0, 2.0, 1.0, 1.0, 0.25, 600.0], boiler_behind()),
    ]
}

/// That home with a boiler that makes the hot water. In the first it warms the tank alone, behind a heat pump for the rooms. In the second it is the second heater of the tank, behind a heat pump for hot water alone, and heats the rooms.
pub fn boilers_for_the_hot_water() -> [OneHome; 2] {
    let of = home_with_a_heat_pump();
    let (machine, water) = heat_pump(2);
    let [own_boiler, boiler] = boiler_behind();
    let (tank, exchanger, upper) = ([200.0, 1.4, 1.0, 2.0, 2.0, 90.0, 55.0, 53.0], [1.0, 0.3, 1200.0], [2.0, 0.0, 2.0, 3.0, 3.0, 0.25, 1200.0]);
    let heater = joined(&[&water[..70], &[8.0, 3.0, 0.4, 1.0], &water[70..73]]);
    let home = |own: &[f64], heating: &[f64], shared: &[f64], heaters: &[f64]| OneHome {
        own: joined(&[&of.own[..9], own, &heating[..1], &of.pipes, &[1.0, 0.0], &heating[1..]]),
        pipes: of.pipes.clone(),
        taps: of.taps,
        generation: joined(&[&[1.0, 1.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 7], &[0.0, 1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 8], shared, &[1.0], heaters]),
    };
    [
        home(&joined(&[&[7.0], &tank, &[0.0], &exchanger]), &joined(&[&[1.0], &machine, &own_boiler]), &joined(&[&[1.0], &tank, &[0.0], &exchanger]), &joined(&[&[2.0, 6900.0, 2.0], &machine, &boiler])),
        home(&joined(&[&[1.0], &tank, &upper, &exchanger, &[0.0], &heater]), &joined(&[&[2.0], &own_boiler[1..]]), &joined(&[&[3.0], &tank, &upper, &exchanger, &heater]), &joined(&[&[1.0], &boiler])),
    ]
}

/// A building with `block_generation` whose shared pipes are two networks beside each other, one for each group: the first with the part `heating` or `water` of all metres and watts, and the second with the rest.
pub fn a_network_for_each(v: &[f64], heating: f64, water: f64) -> Vec<f64> {
    let at = v.windows(5).position(|x| x == [1.0, 2.0, 0.0, 1.0, 24.0]).unwrap();
    let (rooms, taps) = (&v[at + 4..at + 11], &v[at + 19..at + 27]);
    let of_rooms = |p: f64| [24.0 * p, rooms[1], 12.0 * p, rooms[3], rooms[4], rooms[5], rooms[6] * p];
    let of_taps = |p: f64| [taps[0], taps[1], taps[2] * p, taps[3] * p, taps[4], taps[5] * p, taps[6], taps[7]];
    let (first, second) = (of_rooms(heating), of_rooms(1.0 - heating));
    joined(&[
        &v[..at],
        &[1.0, 1.0, 0.0],
        &first[..5],
        &[4.0, 1.0, 1.0, 1.0],
        &second,
        &first[5..],
        &v[at + 11..at + 16],
        &[1.0, 0.0],
        &[3.0, 1.0, 1.0, 1.0],
        &of_taps(1.0 - water),
        &of_taps(water),
        &v[at + 27..],
    ])
}

/// A building with `air_units` whose ducts the project gives, 5 % of the highest flow in m². The groups 0 and 1 have two sets of ducts in the first unit, each with an outlet of 900 m³/h and half of the inlet, and the meeting rooms have two inlets in the second, of 500 and 400 m³/h.
/// `shares`: the parts of the first and the second duct of each side in the heated volume. `apart`: each set by itself, or else all as one with the mean of the shares by flow.
pub fn sets_of_ducts(v: &[f64], shares: [f64; 2], apart: bool) -> Vec<f64> {
    let side = |known: Option<f64>, terminals: &[[f64; 3]]| {
        let of = |[all, fresh, extra]: &[f64; 3]| vec![*all, *fresh, 0.0, 1.0, 1.15, *extra, if known.is_some() { 0.05 * all } else { 0.0 }];
        joined(&[&[1.0, known.is_some() as u8 as f64, known.unwrap_or(0.0)], &listed(&terminals.iter().map(of).collect::<Vec<_>>())])
    };
    let set = |place: f64, known: [Option<f64>; 2], out: &[[f64; 3]], into: &[[f64; 3]]| joined(&[&[place], &side(known[0], out), &side(known[1], into), &[0.6, 0.6]]);
    let (first, mean) = ([900.0, 170.0, 900.0], (shares[0] + shares[1]) / 2.0);
    let sets = |place: f64| {
        if apart {
            shares.iter().flat_map(|x| set(place, [Some(*x); 2], &[first], &[[950.0, 200.0, 950.0]])).collect()
        } else {
            set(place, [Some(mean); 2], &[first; 2], &[[950.0, 200.0, 950.0]; 2])
        }
    };
    let (out, into) = ([[850.0, 330.0, 0.0]], [[500.0, 200.0, 0.0], [400.0, 150.0, 0.0]]);
    let meetings = if apart { joined(&[&set(2.0, [Some(0.5), Some(shares[0])], &out, &into[..1]), &set(2.0, [Some(0.0), Some(shares[1])], &[], &into[1..])]) } else { set(2.0, [Some(0.5), Some((5.0 * shares[0] + 4.0 * shares[1]) / 9.0)], &out, &into) };
    let old = set(2.0, [None; 2], &out, &into);
    let at = v.windows(old.len()).position(|x| x == old).unwrap();
    let begins = v.windows(5).position(|x| x == [12.0, 2.0, 0.0, 1.0, 0.0]).unwrap();
    let ends = begins + v[begins..].windows(4).position(|x| x == [0.6, 0.6, 1300.0, 1500.0]).unwrap() + 2;
    let n = if apart { 2.0 } else { 1.0 };
    joined(&[&v[..=begins], &[2.0 * n], &sets(0.0), &sets(1.0), &v[ends..at - 1], &[n], &meetings, &v[at + old.len()..]])
}
