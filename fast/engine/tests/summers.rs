//! The summer comfort of buildings with several groups and of other uses: whole years of the specification, and those of `other-summers.json`, which `other_summers.py`
//! calculated with the program of the specification. Everything goes in as numbers, by the layout of `flat_building_dh.rs`.

mod common;
use common::{a_network_for_each, boilers_for_the_hot_water, air_unit_rooms, air_units, block_boiler, block_generation, home_with, home_with_a_boiler, home_with_a_heat_pump, home_with_little_water, hot_weather, joined, list, listed, near, num, own_timetables, one_machine_for_air_and_water, plant_of_several_uses, quiet_plant, read, second_heaters, room_kinds, small_tank_and_radiators, split_unit, two_kinds_of_water_heater, warm_floor_and_electric_heaters, warm_pipes, work_unit, Kinds, Numbers, OneHome, PlainPump, AIR_UNITS, CANTEEN_ROOMS, FLOOR, AIRPORT_ROOMS, CARE_ROOMS, HOSPITAL_ROOMS, CHANGING_ROOMS, FLOOR_AIR, OFFICE_ROOMS, RESTAURANT_ROOMS, SCHOOL_ROOMS, SHOP_ROOMS, SPORTS_ROOMS};
use thbce::flat_dh::LOOK_DH;
use thbce::{flat::Desk, flat_building_dh::VERSION, json::Json, pipes::{tap_correction, Bath}, schedule};

const BUILDINGS: &str = "../../spec/year/buildings";
const BLOCK: &str = "block-of-flats-with-a-shared-boiler";
const OFFICE: &str = "office-with-electric-radiators";

struct Site {
    desk: Desk,
    place: usize,
    rules: usize,
    moisture: f64,
}
fn site() -> Site {
    let mut desk = Desk::new(schedule::read(&read("../../spec/year/scenarios.json")).unwrap());
    let w = hot_weather();
    let place = desk.place(&w).unwrap();
    let rules = desk.rules("specification").unwrap();
    Site { desk, place, rules, moisture: w[3] }
}
impl Site {
    fn timetables(&mut self, name: &str) -> usize {
        self.desk.timetables(&std::fs::read_to_string(format!("{BUILDINGS}/{name}-timetables.json")).unwrap()).unwrap()
    }
    fn run(&mut self, v: &[f64]) -> Vec<f64> {
        self.desk.building_dh(self.place, self.rules, v, &[], false).unwrap()
    }
}
/// What stands behind the rooms of a group: the areas in the sun, the windows, the slow masses, the emitter and the ceiling fans.
/// A daily inertia of the class medium, a light one for two weeks and the default for a year.
fn summer(g: &Json, area: f64, windows: [f64; 10], variation: f64, fans: &[Vec<f64>]) -> Vec<f64> {
    let mut v: Vec<f64> = list(g, "walls").iter().filter(|w| !common::buffered(w)).map(|w| num(w, "A_k") * num(w, "S_f_c_k")).collect();
    v.extend(list(g, "bridges").iter().filter(|b| !common::buffered(b)).map(|b| num(b, "l_l") * num(b, "S_f_c_l")));
    for _ in list(g, "windows") {
        v.extend(windows);
    }
    v.extend(slow(area));
    v.extend([0.7, 0.5, 0.2, variation, 0.0, 1.0]);
    v.extend(listed(fans));
    v
}
fn slow(area: f64) -> [f64; 4] {
    let (mq, c_mq) = thbce::room::daily_inertia("medium").unwrap();
    let r = |a: f64| 1.0 / (9.1 * a * area);
    let link = if mq > 2.0 { 1.0 / (r(2.0) - r(mq)) } else { 0.0 };
    // 260 kJ/(m²·K) for the class light, and no more for the year.
    [link, link, (260.0 - c_mq) * 1000.0 * area, 0.0]
}

/// The two groups of the block of flats, each with the numbers for its heating pipes and its hot water, and without its ventilation.
fn block_group(s: &Site, i: usize, fans: &[Vec<f64>]) -> Vec<f64> {
    let j = read(&format!("{BUILDINGS}/{BLOCK}-house.json"));
    let house = j.get("house").unwrap();
    let g = &list(&j, "groups")[i];
    let own = g.get("house").unwrap();
    let area = num(own, "A_gr");
    let windows = [0.42, 0.05, 0.0, 0.6, 0.0, 0.01, 0.04, 0.0, 0.0, 0.0];
    let numbers = Numbers {
        area, reference: num(own, "SHAB_gr"), volume: num(own, "V"), adults: schedule::adult_equivalents_of_flats(&Default::default(), 480.0, 8.0) * area / 480.0, q4: 0.8, flows: [0.0; 2],
        u: [1.3, 1.0], u_roof: [1.6, 1.3], factors: windows, shutter: [1.0, 1.0, 1.0], opens: 0.4, noise: 0.0,
    };
    // Four homes in each group.
    let n_max = 1.75 + 0.3 * (0.035 * area / 4.0 - 1.75);
    let people = 4.0 * if area / 4.0 < 50.0 { 1.75 - 0.01875 * (50.0 - area / 4.0) } else { n_max };
    let litres = people * f64::min(392.0, 40.0 * area / people) * tap_correction(1.0, 0.0, 0.0, [Bath::Standard, Bath::Showers][i]).unwrap();
    let (inlets, flow, rest, metres) = [([360.0, 180.0], 0.8, 0.04, 100.0), ([240.0, 120.0], 0.5, 0.025, 70.0)][i];
    let pipes = 6.0 * area / 80.0 * std::f64::consts::PI * 0.007 * 0.007;
    joined(&[
        &[(i == 0) as u8 as f64, 1.0, inlets[0], inlets[1], 20.0, 100.0, 1.0],
        &common::part(house, g, s.moisture, &numbers),
        &summer(g, area, windows, 0.4, fans),
        &[0.0, litres, 53.0, 1163.0 * pipes * 3.0, 0.0, 1.0],
        // Water of 55 and 45 °C that follows the weather, down to -9.5 °C, with a flow that changes and no pump.
        &[1.0, 2.0, 2.0, 0.0, 55.0, 45.0, 10.0, 20.0, 15.0, -9.5, flow, rest, 0.0, metres, 0.25, 0.0, 0.0, 1.0],
    ])
}
/// The shared pipes for the heating and the loop for the hot water of the block.
const BLOCK_PIPES: &[f64] = &[1.0, 2.0, 0.0, 1.0, 24.0, 0.25, 12.0, 0.2, 1.0, 1.0, 2.0, 0.0, 1.0, 0.0, 0.2, 24.0, 0.0];
/// The outlets of its flats: high and normal flow.
const OUTLETS: [&[(f64, f64)]; 2] = [&[(105.0, 45.0), (30.0, 30.0), (15.0, 15.0)], &[(90.0, 45.0), (30.0, 15.0)]];

/// Ducts of an unknown class with default sizes, and four times these terminals.
fn homes_side(terminals: &[Vec<f64>]) -> Vec<f64> {
    joined(&[&[3.0, 0.0, 0.0], &listed(&(0..4).flat_map(|_| terminals.to_vec()).collect::<Vec<_>>())])
}
fn block_outlets(i: usize) -> Vec<Vec<f64>> {
    OUTLETS[i].iter().map(|(high, normal)| vec![*high, 0.0, *normal, 1.0, 0.0, 1.15, 0.0, 0.0]).collect()
}
/// The one extract fan of the block.
fn block_fan() -> Vec<f64> {
    joined(&[&[0.0, 0.0, 0.0, 2.0, 0.0], &homes_side(&block_outlets(0)), &[1.0], &homes_side(&block_outlets(1))])
}
fn block(timetables: usize, groups: &[Vec<f64>], systems: &[Vec<f64>], pipes: &[f64]) -> Vec<f64> {
    joined(&[&[VERSION, 1.0, 2.0, timetables as f64, 1.0, 0.0, 100.0, 0.3], &listed(groups), &listed(systems), pipes])
}

/// `block-of-flats-with-a-shared-boiler.json`, calculation Th-D: two groups that share their air through a hall and their pipes, with one extract fan.
#[test]
fn the_block_of_flats() {
    let mut s = site();
    let t = s.timetables(BLOCK);
    let groups = [block_group(&s, 0, &[]), block_group(&s, 1, &[])];
    let v = block(t, &groups, &[block_fan()], BLOCK_PIPES);
    let a = s.run(&v);
    println!("block of flats: {a:?}");
    timed("block of flats", || drop(s.run(&v)));
    let j = read(&format!("{BUILDINGS}/{BLOCK}.json"));
    let d = j.get("calculations").unwrap().get("Th-D").unwrap();
    compare(&a, d.get("year").unwrap(), &["crossing-flats", "one-sided-flats"]);
    for (i, name) in ["crossing-flats", "one-sided-flats"].iter().enumerate() {
        assert_eq!(a[2 + 7 * i + 5], num(d.get("checks").unwrap(), &format!("hours with a window open, {name}")));
    }
}

/// The DH and the three numbers of hours of each group, and which one is the highest.
fn compare(a: &[f64], year: &Json, groups: &[&str]) {
    let mut highest: f64 = 0.0;
    for (at, name) in a[2..].chunks(7).zip(groups) {
        let g = year.get(&format!("summer-degree-hours@{name}")).unwrap();
        near(at[0], num(g, "DH"), 1e-9);
        for (x, k) in at[1..4].iter().zip(["Nbh_inconf", "Nbh_inconf_1C", "Nbh_inconf_2C"]) {
            assert_eq!(*x, num(g, k), "{k}");
        }
        highest = highest.max(at[0]);
    }
    assert!(highest > 100.0, "a year that tests nothing");
    assert_eq!(a[0], highest);
    assert_eq!(a[2 + 7 * a[1] as usize], highest);
}

fn timed(name: &str, mut f: impl FnMut()) {
    let mut t: Vec<f64> = (0..15)
        .map(|_| {
            let start = std::time::Instant::now();
            f();
            start.elapsed().as_secs_f64() * 1e3
        })
        .collect();
    t.sort_by(f64::total_cmp);
    println!("{name}: {:.2} ms", t[7]);
}

/// A building of one group with the walls of the office, its electric radiators and a small tank with an element.
/// `litres` of water at 40 °C a week, `plugs` an hour in its pipes, and the UA of its tank in W/K.
struct Work<'a> {
    usage: u8,
    timetables: usize,
    rooms: Kinds<'a>,
    spread: bool,
    q4: f64,
    shutter: [f64; 3],
    noise: f64,
    /// Share of every window that opens, `Rouvmax_b`.
    opens: f64,
    fans: Vec<Vec<f64>>,
    aired: Vec<Vec<f64>>,
    litres: f64,
    plugs: f64,
    system: Vec<f64>,
}
fn work(s: &Site, j: &Json, w: &Work) -> Vec<f64> {
    let house = j.get("house").unwrap();
    let area = num(house, "A_gr");
    let windows = [0.42, 0.05, 0.0, 0.6, 0.0, 0.04, 0.03, 0.0, 0.05, 0.02];
    let numbers = Numbers { area, reference: num(house, "SU_gr"), volume: num(house, "V"), adults: 0.0, q4: w.q4, flows: [0.0; 2], u: [1.3, 1.2], u_roof: [1.6, 1.5], factors: windows, shutter: w.shutter, opens: w.opens, noise: w.noise };
    let mut v = vec![VERSION, 1.0, w.usage as f64, w.timetables as f64, 1.0, 0.0, 100.0, 0.3, 1.0];
    v.extend([0.0, 0.0, 0.0, 0.0, 20.0, 100.0, 1.0]);
    v.extend(common::part(house, j, s.moisture, &numbers));
    v.push(w.spread as u8 as f64);
    v.extend(room_kinds(w.rooms));
    v.extend(list(j, "windows").iter().map(|w| w.get("type_baie_l").map_or(2.0, |x| x.num().unwrap())));
    v.extend(summer(j, area, windows, 1.8, &w.fans));
    v.extend(listed(&w.aired));
    // One system for the whole group. The tank stands inside: 15 litres, warm all the time, with 5 K of hysteresis, a sensor in the lowest part and 2 kW.
    v.extend([1.0, 1.0]);
    v.extend(small_tank_and_radiators(area, w.litres, w.plugs));
    v.push(1.0);
    v.extend(&w.system);
    v.extend([0.0; 3]);
    v
}
fn office(s: &Site, timetables: usize) -> Vec<f64> {
    office_with(s, timetables, work_unit([0.0; 2], [0.0; 2], &[0.0]))
}
fn office_with(s: &Site, timetables: usize, system: Vec<f64>) -> Vec<f64> {
    let j = read(&format!("{BUILDINGS}/{OFFICE}-house.json"));
    let litres = 1.25 * 480.0 * (1.0 - 0.5 * 0.05) * (1.0 - 0.05);
    work(s, &j, &Work { usage: 3, timetables, rooms: OFFICE_ROOMS, spread: false, q4: 1.0, shutter: [2.0, 1.0, 0.0], noise: 0.0, opens: 0.3, fans: vec![], aired: vec![], litres, plugs: 2.0, system })
}

/// `office-with-electric-radiators.json`, calculation Th-D: a balanced unit with an exchanger and a bypass, and the lamps of the project.
#[test]
fn the_office() {
    let mut s = site();
    let t = s.timetables(OFFICE);
    let v = office(&s, t);
    let a = s.run(&v);
    println!("office: {a:?}");
    timed("office", || drop(s.run(&v)));
    let j = read(&format!("{BUILDINGS}/{OFFICE}.json"));
    let d = j.get("calculations").unwrap().get("Th-D").unwrap();
    compare(&a, d.get("year").unwrap(), &["group"]);
    let checks = d.get("checks").unwrap();
    assert_eq!([a[7], a[9], a[10]], ["hours with a window open", "hours of the unit", "hours with the bypass open"].map(|k| num(checks, k)));
}

/// The rule for the leak in the roof of a tall zone, as in `uses.rs`.
#[test]
fn the_roof_leak_of_a_tall_office() {
    let mut s = site();
    let t = s.timetables(OFFICE);
    let v = office(&s, t);
    let [low, same, list, tables] = [(12.0, ""), (12.0, ",ROOF_LEAK_AT_ZONE_HEIGHT"), (24.0, ""), (24.0, ",ROOF_LEAK_AT_ZONE_HEIGHT")].map(|(height, rule)| {
        s.rules = s.desk.rules(&format!("specification{rule}")).unwrap();
        s.run(&common::of_height(&v, 6.0, height))
    });
    println!("DH of an office of 24 m: {} and {}", list[0], tables[0]);
    assert!(low == same && list[0] != tables[0] && (tables[0] / list[0] - 1.0).abs() < 0.2);
}

/// The rules about the density of the air in the office with its balanced unit. That about the start of the heating is not for the summer comfort.
#[test]
fn rules_for_an_office() {
    let mut s = site();
    let t = s.timetables(OFFICE);
    let v = office(&s, t);
    let [text, dry, start, supply] = ["", ",AIR_DENSITY_WITHOUT_HUMIDITY", ",HEATING_START_SUM", ",SUPPLY_AIR_DENSITY_AT_20C"].map(|more| {
        s.rules = s.desk.rules(&format!("specification{more}")).unwrap();
        s.run(&v)[0]
    });
    println!("DH of an office: {text} without moisture {dry} supply {supply}");
    assert!(start == text && dry != text && supply != text && supply != dry);
    // Water in the stale air of its unit from 23 °C in the rooms.
    let wet = joined(&[&v, &[1.0, 0.0, 0.0, 0.0, 2.0, 23.0, 0.0, 0.0]]);
    let [water, printed] = ["", ",EVAPORATION_AS_PRINTED"].map(|more| {
        s.rules = s.desk.rules(&format!("specification{more}")).unwrap();
        s.run(&wet)[0]
    });
    println!("DH of an office with water in its stale air: {water}, as printed {printed}");
    assert!(water < text && printed < water);
    // The unit runs faster in summer nights. Without a bypass its exchanger warms the night air with one rule, and with the other one more air comes in through the leaks.
    let faster = work_unit([2000.0, 2200.0], [700.0, 800.0], &[1.0, 22.0, 6.0, 24.0, 21.0, 2.0, 10.0, 22.0, 6.0, 24.0, 21.0, 2.0, 10.0]);
    let n = faster.len();
    let without = joined(&[&faster[..n - 7], &[0.0], &faster[n - 2..]]);
    let [with_bypass, without] = [faster, without].map(|unit| {
        let v = office_with(&s, t, unit);
        ["", ",EXCHANGER_WITHOUT_BYPASS_STAYS_ON", ",DUCTS_LEAK_IN_EXTRA_VENTILATION"].map(|more| {
            s.rules = s.desk.rules(&format!("specification{more}")).unwrap();
            s.run(&v)[0]
        })
    });
    println!("DH of an office with air at night: {with_bypass:?}, without a bypass {without:?}");
    assert!(with_bypass[1] == with_bypass[0] && without[1] > without[0] && without[2] != without[0]);
}

/// The unit of `an_office_with_mixed_air`. `cold`: the flag of its cold coil, and what follows it.
fn mixing_unit(cold: &[f64]) -> Vec<f64> {
    let side = |terminals: [[f64; 3]; 2]| joined(&[&[1.0, 0.0, 0.0], &listed(&terminals.map(|[all, fresh, faster]| vec![all, fresh, 0.0, 1.0, 1.15, faster, 0.0]))]);
    let nights = [22.0, 6.0, 24.0, 21.0, 2.0, 10.0];
    joined(&[
        &[2.0, 0.0, 1.0], &nights, &nights, &[1.0, 0.0],
        &side([[150.0, 150.0, 150.0], [1650.0, 850.0, 2350.0]]), &side([[1000.0, 600.0, 1300.0], [900.0, 500.0, 1200.0]]),
        &[0.6, 0.6, 600.0, 700.0, 0.0, 0.0, 0.0, 0.0, 900.0, 1000.0],
        &[1.0, 0.75, 2.0, 0.0, 0.0, 1.0, 12.0, 24.0, 12.0, 22.0],
        &[1.0, 1.0, -5.0, 14.0, 1.0, 14.0, 21.0],
        cold,
    ])
}

/// The office with a unit of type 2: it mixes its air with that of the rooms, warms it to 21 °C below 14 °C outdoors with an electric coil, and runs faster in summer nights.
#[test]
fn an_office_with_mixed_air() {
    let mut s = site();
    let t = s.timetables(OFFICE);
    let j = read("tests/other-summers.json");
    let y = j.get("buildings").unwrap().get("office-with-mixed-air").unwrap();
    let house = read(&format!("{BUILDINGS}/{OFFICE}-house.json"));
    let litres = 1.25 * 480.0 * (1.0 - 0.5 * 0.05) * (1.0 - 0.05);
    let v = work(&s, &house, &Work { usage: 3, timetables: t, rooms: OFFICE_ROOMS, spread: false, q4: 1.0, shutter: [2.0, 1.0, 0.0], noise: 0.0, opens: 0.3, fans: vec![], aired: vec![], litres, plugs: 2.0, system: mixing_unit(&[0.0]) });
    let a = s.run(&v);
    println!("office with mixed air: {a:?}");
    compare(&a, y.get("year").unwrap(), &["group"]);
    let checks = y.get("checks").unwrap();
    assert_eq!([a[7], a[11]], ["hours with a window open", "hours of stronger ventilation"].map(|k| num(checks, k)));
}

/// The office with a control on every window, which people can overrule, with settings of its own for each season (`other-summers.json`).
#[test]
fn an_office_whose_windows_open_by_themselves() {
    let mut s = site();
    let t = s.timetables(OFFICE);
    let j = read("tests/other-summers.json");
    let y = j.get("buildings").unwrap().get("office-with-windows-that-open-by-themselves").unwrap();
    let mut v = office(&s, t);
    // Behind the noise class of each window: open, opens, closes and shut in the cooling season, between the seasons, and in the heating season without and with cooling, and what each asks of the air outdoors.
    let own = [[25.0, 23.0, 22.5, 21.0, 9.0, 16.0, 1.0], [24.0, 22.5, 22.0, 20.5, 11.0, 19.0, 2.0], [26.0, 25.0, 24.0, 23.0, 12.0, 20.0, 3.0], [27.0, 25.5, 25.0, 24.0, 13.0, 21.0, 4.0]].concat();
    let ends = |i: f64| [0.0, 0.3, 0.0, 1.0, i];
    for i in 1..=4 {
        let at = v.windows(5).position(|x| x == ends(i as f64)).expect("a window of the office") + 2;
        v[at] = 9.0;
        v.splice(at + 1..at + 1, own.iter().copied());
    }
    let a = s.run(&v);
    println!("office with automatic windows: {a:?}");
    compare(&a, y.get("year").unwrap(), &["group"]);
    assert_eq!(a[7], num(y.get("checks").unwrap(), "hours with a window open"));
}

/// The office with venetian blinds (`other-summers.json`), whose slats are vertical in this calculation, and which people and the bright light lower in the adaptive comfort period. `other-uses.json` has their settings.
#[test]
fn an_office_with_venetian_blinds() {
    let mut s = site();
    let t = s.timetables(OFFICE);
    let mut v = office(&s, t);
    common::venetian_blinds(&mut v, read("tests/other-uses.json").get("buildings").unwrap().get("office-with-venetian-blinds").unwrap(), 0.3, true, false);
    let y = other("office-with-venetian-blinds");
    let a = s.run(&v);
    println!("office with venetian blinds: {a:?}");
    compare(&a, y.get("year").unwrap(), &["group"]);
    assert_eq!(a[7], check(&y, "hours with a window open"));
    // A screen against glare inside takes light away, and with these blinds nothing else: the heat of the lamps stays.
    let b = s.run(&common::with_screens(&v));
    println!("with screens {}", b[0]);
    assert!(b[0] > a[0]);
}

/// The rule BLIND_AS_IN_BBIO: an hour of each automatic blind of that office by hand, in the cooling season. The slats follow the sun on the south side and are fixed on the west side, and the 14 factors of vertical slats do not count.
/// Of people 0.5 x 0.25 overrule the control, and they lower a blind over 0.7 of the window in bright light as in the Bbio, not over 0.9. The control lowers it over the whole window.
#[test]
fn a_blind_as_in_the_bbio() {
    let mut s = site();
    let t = s.timetables(OFFICE);
    let all = read("tests/other-uses.json");
    let j = all.get("buildings").unwrap().get("office-with-venetian-blinds").unwrap();
    let with = |s: &Site, heights: bool| {
        let mut v = office(s, t);
        common::venetian_blinds(&mut v, j, 0.3, true, heights);
        v
    };
    let v = with(&s, true);
    let starts: Vec<usize> = (0..v.len() - 35).filter(|k| v[k + 5..k + 10] == [0.42, 0.05, 0.0, 0.6, 0.0] && v[k + 15] == 3.0).collect();
    assert_eq!(starts.len(), 4);
    let rule = s.desk.rules("specification,BLIND_AS_IN_BBIO=closest").unwrap();
    let hours = thbce::calendar::year();
    let w = hot_weather();
    // The first sunny hour with little wind that ends at 17 h by the clock on a working day in July.
    let row = |i: usize| &w[1 + i * 11..][..11];
    let i = (0..8760).position(|i| hours[i].imois == 7 && hours[i].jsem <= 5 && hours[i].hleg == 17 && row(i)[4] > 500.0 && row(i)[3] * 0.9 < 7.0).unwrap();
    let x = row(i);
    let (i_dn, i_di, gamma, psi) = (x[4], x[5], x[6], x[7]);
    for (k, alpha) in [(0, 0f64), (1, 90.0)] {
        // This window alone, without its overhang: the others have no size.
        let mut v = v.clone();
        for (n, at) in starts.iter().enumerate() {
            v[*at] = if n == k { 40.0 } else { 0.0 };
            v[at + 34] = 0.0;
        }
        let run = |s: &mut Site, rules: usize, v: &[f64]| -> Vec<f64> {
            let a = s.desk.building_dh(s.place, rules, v, &[], true).unwrap();
            a[a.len() - 8760 * LOOK_DH + i * LOOK_DH..][..LOOK_DH].to_vec()
        };
        let y = run(&mut s, rule, &v);
        assert_eq!(y[23], 1.0, "not in the cooling season");
        let cos = (psi - alpha.to_radians()).cos();
        let height = (gamma.tan() / cos).atan().to_degrees();
        let window = &list(j, "windows")[k];
        let table = |name: &str| {
            let l = window.get(name).or(j.get("every_window").unwrap().get(name)).unwrap().arr().unwrap();
            let at = |n: usize| l[n].num().unwrap();
            let n = (height / 15.0) as usize;
            if n > 4 { at(5) } else { at(n) + (at(n + 1) - at(n)) * (height / 15.0 - n as f64) }
        };
        let sun = [i_dn * gamma.cos() * cos, i_di / 2.0, (i_dn * gamma.sin() + i_di) * 0.2 / 2.0];
        let down = 0.125 * 0.7 + 0.875;
        let through = |way: &str| ["dir", "dif", "ref"].iter().zip(sun).map(|(by, w)| table(&format!("{way}_ap_{by}_s")) * w).sum::<f64>();
        let want = [40.0 * ((1.0 - down) * 0.42 * sun.iter().sum::<f64>() + down * through("Sw1")), 40.0 * down * through("Sw3")];
        println!("window {k}: height {height}, sun {sun:?}, {want:?} against {} and {}", y[6], y[8]);
        near(y[6], want[0], 1e-9);
        near(y[8], want[1], 1e-9);
        // Without the rule people have it down over 0.9, and the slats are vertical.
        let plain = s.rules;
        let y = run(&mut s, plain, &v);
        let down = 0.125 * 0.9 + 0.875;
        let vertical = |way: &str| ["dir", "dif", "ref"].iter().zip(sun).map(|(by, w)| num(j.get("every_window").unwrap(), &format!("{way}_ap_{by}_90")) * w).sum::<f64>();
        near(y[6], 40.0 * ((1.0 - down) * 0.42 * sun.iter().sum::<f64>() + down * vertical("Sw1")), 1e-9);
    }
    // The 6 x 14 factors change nothing without the rule. With it they have to be there.
    let zeros = with(&s, false);
    assert_eq!(s.run(&zeros), s.run(&v));
    let e = s.desk.building_dh(s.place, rule, &zeros, &[], false).unwrap_err();
    assert!(e.contains("BLIND_AS_IN_BBIO"), "{e}");
    // Blinds that people work by hand stay as they are, and need no such factors.
    let mut by_hand = zeros;
    for at in starts {
        by_hand[at + 17] = 0.0;
    }
    let plain = s.run(&by_hand);
    assert_eq!(s.desk.building_dh(s.place, rule, &by_hand, &[], false).unwrap(), plain);
}

/// The office with 19 °C in the mass of a day at the start, as in the air. The temperatures at the end of hours 1 and 48, of the air, the mass and as people feel them, are those of the
/// program of the specification with 19 for `theta_mq_first`. The difference is gone long before the summer, so the DH is the same.
#[test]
fn an_office_that_starts_warm() {
    let mut s = site();
    let t = s.timetables(OFFICE);
    let v = office(&s, t);
    s.rules = s.desk.rules("specification,group-heat-balance.start-of-the-summer-year=19-degrees-in-the-mass-too").unwrap();
    let a = s.desk.building_dh(s.place, s.rules, &v, &[], true).unwrap();
    let hours: Vec<_> = a[a.len() - 8760 * LOOK_DH..].chunks(LOOK_DH).collect();
    for (h, want) in [(1, [18.363862530993416, 18.730054228950387, 18.445519654977367]), (48, [20.1996475681996, 20.566423163214367, 20.29016971232753])] {
        let x = hours[h - 1];
        for (got, want) in [x[14], x[16], x[17]].into_iter().zip(want) {
            near(got, want, 1e-9);
        }
    }
    near(a[2], 420.31416964300973, 1e-9);
}

/// `office-heated-and-cooled-by-its-air-units.json`, calculation Th-D: three groups whose air two units heat, with water of a boiler outdoors.
#[test]
fn the_office_with_air_units() {
    office_with_air_units("");
}

/// The same with the meeting rooms as the real hall of the zone, and a glazed space before the west side of two of its groups (`other-summers.json`).
#[test]
fn an_office_with_a_hall_and_a_sunspace() {
    office_with_air_units("office-with-a-hall-and-a-sunspace");
}

/// The same office with one extract fan that serves the two groups of its first unit, beside that unit, and with air inlets (`other-summers.json`).
#[test]
fn an_office_with_an_extraction_beside_its_unit() {
    office_with_air_units("office-with-an-extraction-beside-its-unit");
}

/// `changed`: a building of `other-summers.json`, or nothing for that of the specification.
fn office_with_air_units(changed: &str) {
    let (hall, fan) = (changed.contains("hall"), changed.contains("extraction"));
    let mut s = site();
    let t = s.timetables(OFFICE);
    let mut j = read(&format!("{BUILDINGS}/{AIR_UNITS}-house.json"));
    if hall {
        j = common::behind_glass(&j, &["west", "floor and roof, west"]);
    }
    let house = j.get("house").unwrap();
    let factors = [0.42, 0.05, 0.0, 0.6, 0.0, 0.04, 0.03, 0.0, 0.05, 0.02];
    let groups: Vec<Vec<f64>> = (0..3)
        .map(|i| {
            let g = &list(&j, "groups")[i];
            let own = g.get("house").unwrap();
            let area = num(own, "A_gr");
            let numbers = Numbers { area, reference: area, volume: num(own, "V"), adults: 0.0, q4: [1.0, 1.0, 1.2][i], flows: [0.0; 2], u: [1.3, 1.2], u_roof: [1.6, 1.5], factors, shutter: [2.0, 1.0, 0.0], opens: 0.3, noise: 0.0 };
            let mut behind = summer(g, area, factors, 1.8, &[]);
            // Warm air.
            let at = behind.len() - 7;
            behind[at..at + 3].copy_from_slice(&[0.95, 0.5, 0.0]);
            joined(&[if fan { [[0.0, 1.0, 90.0, 45.0, 20.0, 100.0, 0.5], [0.0, 1.0, 0.0, 0.0, 20.0, 100.0, 1.0], [0.0, 1.0, 60.0, 30.0, 20.0, 100.0, 1.0]][i].as_slice() } else { &[0.0, 0.0, 0.0, 0.0, 20.0, 100.0, 1.0] }, &common::part(house, g, s.moisture, &numbers), &[0.0], &room_kinds(air_unit_rooms(i)), &vec![2.0; list(g, "windows").len()], &behind, &[0.0], &[0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 2.0]])
        })
        .collect();
    let glass = [[91.0, 90.0, 90.0, 1.8, 0.55, 0.1, 0.65, 0.1, 0.4], [71.75, 90.0, 10.0, 1.7, 0.5, 0.1, 0.65, 0.1, 0.1], [5.6, 0.0, 90.0, 1.8, 0.55, 0.1, 0.65, 0.1, 0.0]];
    let space = common::space(&glass, [70.0, 0.4, 70.0, 2.2, 2.0, 4.0, 0.3], &if hall { vec![1, 2] } else { vec![] }.into_iter().map(|k| (k, &list(&j, "groups")[k])).collect::<Vec<_>>());
    let mut units = air_units(false);
    if fan {
        // 250 m³/h, less by presence and 30 in empty hours, and 180 by a clock, through ducts of an unknown class with default sizes.
        units[0] += 1.0;
        units.extend([0.0, 0.0, 0.0, 2.0, 0.0, 3.0, 0.0, 0.0, 1.0, 250.0, 30.0, 0.9, 1.3, 0.0, 0.0, 1.0, 3.0, 0.0, 0.0, 1.0, 180.0, 0.0, 1.0, 1.15, 0.0, 0.0]);
    }
    let v = joined(&[&[VERSION, 1.0, 3.0, t as f64, if hall { 4.0 } else { 1.0 }, 0.0, 100.0, 0.3], &listed(&groups), &units, &[0.0, 0.0], &warm_pipes(), &if hall { joined(&[&[0.0, 1.0], &space]) } else { vec![] }]);
    let a = s.run(&v);
    println!("office with air units: {a:?}");
    timed("office with air units", || drop(s.run(&v)));
    let d = if !changed.is_empty() { other(changed) } else { read(&format!("{BUILDINGS}/{AIR_UNITS}.json")).get("calculations").unwrap().get("Th-D").unwrap().clone() };
    compare(&a, d.get("year").unwrap(), &["east", "west", "meeting-rooms"]);
    let checks = d.get("checks").unwrap();
    if !changed.is_empty() {
        assert_eq!(a[7], num(checks, "hours with a window open"));
        return;
    }
    assert_eq!([a[7], a[23], a[24], a[25], a[26]], ["hours with a window open", "hours of the unit for the sides", "hours with the bypass open, sides", "hours of stronger ventilation", "hours of the unit for the meeting rooms"].map(|k| num(checks, k)));

    // Several sets of ducts in a group: two alike are one, and two that differ are not one with the mean of both.
    let [[one, alike], [mean, apart]] = [[0.45; 2], [0.0, 0.9]].map(|shares| [false, true].map(|apart| s.run(&common::sets_of_ducts(&v, shares, apart))));
    println!("sets of ducts: {:?} {:?} {:?} {:?}", &one[..2], &alike[..2], &mean[..2], &apart[..2]);
    for (x, y) in alike.iter().zip(&one) {
        near(*x, *y, 1e-8);
    }
    assert!((apart[0] - mean[0]).abs() > 1e-3);

    // Radiators on pipes without a loss give 0.4 of the heat of the meeting rooms, and their unit the rest. The pipes to the unit carry less and lose less, which the summer hardly feels.
    let by_unit = [0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 2.0];
    let mut groups = groups;
    let at = groups[2].len() - by_unit.len();
    groups[2].truncate(at);
    groups[2].extend(joined(&[&[4.0, 1.0, 0.4, 2.0, 0.0, 0.0, 50.0, 40.0, 10.0, 20.0, 15.0, -9.5, 0.6, 0.05, 0.0, 0.0, 0.2, 0.0, 0.2, 1.0, 0.0], &by_unit]));
    let b = s.run(&joined(&[&[VERSION, 1.0, 3.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&groups), &units, &[1.0, 1.0, 3.0], &[0.0; 5], &[0.0], &warm_pipes()]));
    println!("with radiators beside one unit: {b:?}");
    assert!(b != a);
    for (x, y) in b.iter().zip(&a) {
        near(*x, *y, 1e-6);
    }
}

/// One of the buildings of `other-summers.json`, with its walls and windows from the office or the block.
fn other(name: &str) -> Json {
    thbce::json::parse(&std::fs::read_to_string("tests/other-summers.json").unwrap()).unwrap().get("buildings").unwrap().get(name).unwrap().clone()
}
fn check(j: &Json, k: &str) -> f64 {
    num(j.get("checks").unwrap(), k)
}
/// The office with another use, other sizes and another system.
fn other_work(name: &str, changes: impl FnOnce(&mut Work)) -> (Vec<f64>, Json) {
    let mut s = site();
    let found = other(name);
    let timetables = match own_timetables(name) {
        Some(t) => s.desk.timetables(&t).unwrap(),
        None => s.timetables(OFFICE),
    };
    let Json::Obj(mut j) = read(&format!("{BUILDINGS}/{OFFICE}-house.json")) else { panic!() };
    for (k, v) in &mut j {
        if k == "house" {
            *v = found.get("house").unwrap().clone();
        }
    }
    let usage = found.get("house").unwrap().get("Usage_number").unwrap().str().unwrap().parse().unwrap();
    let mut w = Work { usage, timetables, rooms: &[], spread: false, q4: 1.0, shutter: [2.0, 1.0, 0.0], noise: 0.0, opens: 0.3, fans: vec![], aired: vec![], litres: 480.0 * 0.92625, plugs: 2.0, system: work_unit([0.0; 2], [0.0; 2], &[0.0]) };
    changes(&mut w);
    let v = work(&s, &Json::Obj(j), &w);
    let a = s.run(&v);
    println!("{name}: {a:?}");
    compare(&a, found.get("year").unwrap(), &["group"]);
    if w.aired.is_empty() {
        // The specification also counts the hours in which people only air the rooms.
        assert_eq!(a[7], check(&found, "hours with a window open"));
    }
    (a, found)
}

/// Extraction alone, which follows presence and does not stop, and rooms that people air by opening windows.
#[test]
fn a_school() {
    other_work("school", |w| {
        w.rooms = SCHOOL_ROOMS;
        w.noise = 1.0;
        w.litres *= 0.2;
        w.plugs = 3.0;
        w.aired = vec![vec![500.0, 100.0, 60.0, 60.0], vec![0.0, 60.0, 10.0, 0.0]];
        w.system = vec![0.0, 0.0, 0.0, 1.0, 0.0, 3.0, 0.0, 0.0, 2.0, 300.0, 20.0, 0.9, 1.3, 0.0, 0.0, 120.0, 0.0, 1.0, 1.15, 0.0, 0.0];
    });
}

/// The office as a place where young children are looked after (use 12), with its unit.
#[test]
fn a_nursery() {
    const ROOMS: Kinds = &[
        ("playroom", 0.5, 0.9, [7.0, 0.2, 3.0, 3.0, 1.0, 0.0, 0.0]), ("rest-room", 0.2, 0.6, [5.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]), ("office", 0.06, 0.7, [6.0, 0.1, 1.0, 1.0, 1.0, 0.0, 0.0]),
        ("circulation", 0.16, 0.2, [3.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]), ("toilets-and-changing-rooms", 0.08, 0.3, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),
    ];
    other_work("nursery", |w| {
        w.rooms = ROOMS;
        w.noise = 1.0;
        w.litres *= 0.714;
        w.system = work_unit([0.0; 2], [0.0; 2], &[0.0]);
    });
}

/// A unit that runs faster at night against heat, with other settings outside the cooling season.
#[test]
fn a_canteen() {
    let (a, found) = other_work("canteen", |w| {
        w.rooms = CANTEEN_ROOMS;
        w.noise = 2.0;
        w.litres *= 4.5;
        w.system = work_unit([2000.0, 2200.0], [700.0, 800.0], &[2.0, 22.0, 6.0, 24.0, 21.0, 2.0, 10.0, 1.0, 5.0, 25.0, 23.0, 4.0, 12.0]);
    });
    assert_eq!(a[11], check(&found, "hours of stronger ventilation"));
}

/// 8 m high, with ceiling fans.
#[test]
fn a_sports_hall() {
    other_work("sports-hall", |w| {
        w.rooms = SPORTS_ROOMS;
        w.litres *= 13.2;
        w.fans = vec![vec![6.0, 0.45 * 480.0, 1.0, 1.0, 1.0, 2.0, 0.0, 0.0, 90.0, 0.0, 25000.0, 1.0], vec![3.0, 0.2 * 480.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 60.0, 2.0, 16000.0, 2.0]];
    });
}

/// Open until midnight (use 13), with the ceiling fans of the sports hall: 0.7 of the floor is in use by day and by night (Table 257, p. 996).
#[test]
fn a_restaurant() {
    other_work("restaurant", |w| {
        w.rooms = RESTAURANT_ROOMS;
        w.noise = 1.0;
        w.litres *= 19.5;
        w.fans = vec![vec![6.0, 0.45 * 480.0, 1.0, 1.0, 1.0, 2.0, 0.0, 0.0, 90.0, 0.0, 25000.0, 1.0], vec![3.0, 0.2 * 480.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 60.0, 2.0, 16000.0, 2.0]];
    });
}

/// Use 17: lamps of 3 W/m² in a sales area count as 4.5 (p. 481), an hour with half of the light and the ventilation, default leaks and windows with air through the group.
#[test]
fn a_shop() {
    other_work("shop", |w| {
        w.rooms = SHOP_ROOMS;
        w.q4 = 3.0;
        w.litres *= 0.24;
    });
}

/// Use 18.
#[test]
fn changing_rooms() {
    other_work("changing-rooms", |w| {
        w.rooms = CHANGING_ROOMS;
        w.litres *= 79.0;
    });
}

/// Use 22: 0.24 L/m² a week, and people on every day.
#[test]
fn an_airport() {
    other_work("airport", |w| {
        w.rooms = AIRPORT_ROOMS;
        w.q4 = 3.0;
        w.opens = 0.1;
        w.litres *= 0.24;
    });
}

/// Use 19: the limit of comfort does not adapt at night (p. 1401), and beside a bed no fan runs at full speed, and one that people set by hand stays as it is (p. 1000).
#[test]
fn a_care_home() {
    other_work("care-home", |w| {
        w.rooms = CARE_ROOMS;
        w.litres *= 2.8;
        // Its hot water pipes have the default length of homes, 6 m for 80 m² in place of 0.05 m/m² (Eq. 1729, p. 1071), which holds 1.5 times as much water.
        w.plugs *= 6.0 / 80.0 / 0.05;
        w.fans = vec![vec![6.0, 0.3 * 480.0, 0.0, 1.0, 1.0, 2.0, 0.0, 0.0, 90.0, 0.0, 25000.0, 1.0], vec![3.0, 0.2 * 480.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 60.0, 2.0, 16000.0, 2.0]];
    });
}

/// Use 20: people sleep there, and the limit of comfort adapts at night all the same (p. 1401, reading uses-with-a-night). Its bedrooms have the lamps of the project.
#[test]
fn a_hospital_by_night() {
    other_work("hospital", |w| {
        w.rooms = HOSPITAL_ROOMS;
        w.noise = 1.0;
        w.litres *= 1.68;
    });
}

/// One balanced unit for both groups of the block. The kitchens follow humidity, with a mean flow.
#[test]
fn flats_with_one_unit() {
    let mut s = site();
    let t = s.timetables(BLOCK);
    let found = other("flats");
    // Without inlets in the walls.
    let groups = [0, 1].map(|i| {
        let mut g = block_group(&s, i, &[]);
        g[2..4].fill(0.0);
        g
    });
    // High flow, 1 for a mean flow, normal or mean flow, and switches a day by hand and by a clock.
    let side = |terminals: &[[f64; 5]]| {
        let mut v = homes_side(&terminals.iter().map(|t| [t.as_slice(), &[1.15, 0.0, 0.0]].concat()).collect::<Vec<_>>());
        v[0] = 1.0;
        v
    };
    let unit = joined(&[
        &[1.0, 0.0, 0.0, 2.0, 0.0],
        &side(&[[105.0, 1.0, 40.0, 1.0, 0.0], [30.0, 0.0, 30.0, 1.0, 0.0], [15.0, 0.0, 15.0, 1.0, 0.0]]),
        &side(&[[90.0, 0.0, 50.0, 1.0, 0.0], [60.0, 0.0, 40.0, 1.0, 0.0]]),
        &[0.6, 0.6, 1.0],
        &side(&[[90.0, 1.0, 35.0, 0.0, 1.0], [30.0, 0.0, 15.0, 1.0, 0.0]]),
        &side(&[[120.0, 0.0, 60.0, 1.0, 1.0]]),
        &[1.2, 1.2, 95.0, 100.0, 190.0, 205.0, 0.0, 0.0, 0.7, 0.8, 1.0, 0.0, 0.0, 1.0, 12.0, 24.0, 12.0, 22.0, 0.0, 0.0],
    ]);
    let a = s.run(&block(t, &groups, &[unit], BLOCK_PIPES));
    println!("flats: {a:?}");
    compare(&a, found.get("year").unwrap(), &["crossing-flats", "one-sided-flats"]);
    assert_eq!(a[17], check(&found, "hours with the bypass open"));
}

/// One home as a building gives what the way in for a house gives, also with the first hour repeated as `flat_dh.rs` does. A group of two such homes gives it too.
#[test]
fn one_home_and_two() {
    let mut s = site();
    s.rules = s.desk.rules("").unwrap();
    let j = read(&format!("{BUILDINGS}/{BLOCK}-house.json"));
    let g = &list(&j, "groups")[1];
    let windows = [0.42, 0.05, 0.0, 0.6, 0.0, 0.01, 0.04, 0.0, 0.0, 0.0];
    let numbers = Numbers { area: 180.0, reference: 180.0, volume: 450.0, adults: 3.8, q4: 0.6, flows: [0.0; 2], u: [1.3, 1.0], u_roof: [1.6, 1.3], factors: windows, shutter: [1.0, 1.0, 1.0], opens: 0.4, noise: 0.0 };
    let part = common::part(j.get("house").unwrap(), g, s.moisture, &numbers);
    let inlets = [1.0, 60.0, 30.0, 20.0, 100.0, 1.0];
    let fans = vec![vec![2.0, 40.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 40.0, 0.0, 6000.0, 0.0]];
    let behind = summer(g, 180.0, windows, 0.4, &fans);
    // No ground heat exchanger, a tank with an element for so many litres and electric radiators.
    let equipment = |n: f64| [0.0, 600.0 / n, 600.0 / n, 53.0, 6.0 / n, 0.0, 1.0, 1.0, 0.0, 0.0, 300.0 / n, 2.0 / n, 0.0, 5.0, 1.0, 80.0, 55.0, 53.0, 0.0, 3000.0 / n, 3.0, 9000.0 / n];
    let cut = behind.len() - 10 - 1 - 12;
    let house = joined(&[&part, &behind[..cut], &inlets, &behind[cut..cut + 10], &[0.0, 0.0, 0.0], &equipment(1.0), &behind[cut + 10..]]);
    let want = s.desk.dh(s.place, s.rules, &house, &[], false).unwrap();
    let mut building = |n: f64| {
        let v = joined(&[&[VERSION, 1.0, 1.0, 0.0, 1.0, 0.0, 100.0, 0.3, 1.0, 0.0], &inlets, &part, &behind, &[1.0, n], &equipment(n), &[0.0; 4]]);
        s.run(&v)
    };
    let (one, two) = (building(1.0), building(2.0));
    println!("one home: {:?} {one:?}", &want[..5]);
    near(one[0], want[0], 1e-9);
    assert_eq!(one[3..6], want[1..4]);
    near(two[0], one[0], 1e-9);
    assert!(one[0] > 100.0);
    // One of the two in the group, and its equal beside it with half of the heating.
    let v = joined(&[&[VERSION, 1.0, 1.0, 0.0, 1.0, 0.0, 100.0, 0.3, 1.0, 0.0], &inlets, &part, &behind, &[1.0, 1.0], &equipment(2.0), &[0.0; 6], &[1.0, 0.0, 0.5, 1.0], &equipment(2.0)]);
    let halves = s.run(&v)[0];
    near(halves, one[0], 1e-9);
    // The rule for the air around an electric tank is not for the summer comfort.
    s.rules = s.desk.rules("ELECTRIC_TANK_ROOM_20C").unwrap();
    assert_eq!(s.run(&v)[0], halves);
}

/// A house of the specification.
struct House {
    file: String,
    area: f64,
    q4: f64,
    inlets: [f64; 2],
    outlets: Vec<Vec<f64>>,
    /// Thickness of its floors, and the height between its highest and its lowest opening, m.
    heights: [f64; 2],
}
fn known_house() -> House {
    let outlets = [(120.0, 45.0), (30.0, 30.0), (15.0, 15.0)].map(|(high, normal)| vec![high, 0.0, normal, 1.0, 0.0, 1.15, 0.0, 0.0]).to_vec();
    House { file: "../../spec/year/house.json".into(), area: 100.0, q4: 0.5, inlets: [120.0, 60.0], outlets, heights: [0.3, 2.0] }
}
/// It with its own equipment, one extract fan and `beside`, the last list of the building. `emitter` is what heats its rooms.
fn house_with(s: &Site, house: &House, emitter: &[f64; 6], own: &[f64], beside: &[f64]) -> Vec<f64> {
    let (j, area) = (read(&house.file), house.area);
    let windows = [0.42, 0.05, 0.0, 0.6, 0.0, 0.01, 0.04, 0.0, 0.0, 0.0];
    let numbers = Numbers {
        area, reference: area, volume: 2.5 * area, adults: schedule::adult_equivalents(&Default::default(), area, 1.0), q4: house.q4, flows: [0.0; 2], u: [1.3, 1.0], u_roof: [1.6, 1.2],
        factors: windows, shutter: [1.0, 1.0, 1.0], opens: 0.4, noise: 0.0,
    };
    let mut behind = summer(&j, area, windows, 1.8, &[]);
    let at = behind.len() - 7;
    behind[at..at + 6].copy_from_slice(emitter);
    let mut part = common::part(j.get("house").unwrap(), &j, s.moisture, &numbers);
    part[15..17].fill(thbce::openings::draught_height(&Default::default(), true, house.heights[1]));
    joined(&[
        &[VERSION, 1.0, 1.0, 0.0, 1.0, 0.0, 100.0, house.heights[0], 1.0],
        &[0.0, 1.0], &house.inlets, &[20.0, 100.0, 1.0], &part, &behind, &[1.0, 1.0], own,
        &[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 3.0, 0.0, 0.0], &listed(&house.outlets),
        &[0.0; 5], beside,
    ])
}

/// A sunspace between two zones in the summer comfort: their order does not matter, and between two equal homes a space of twice the size does what each would have with its own.
#[test]
fn a_sunspace_between_two_zones() {
    let mut s = site();
    let taps = [0.0, 700.0, 700.0, 53.0, 6.0, 0.0, 1.0, 1.0, 0.0, 4.0, 1.0, 3.0, 9000.0];
    let v = house_with(&s, &known_house(), &[0.95, 0.5, 0.0, 0.4, 0.0, 1.0], &taps, &[]);
    let zone = |more: f64| {
        let mut z = v[2..v.len() - 5].to_vec();
        // Behind the seven items of the zone and the seven of the group.
        z[7 + 7 + 7] *= more;
        z
    };
    let mut run = |zones: &[Vec<f64>], sides: &[(usize, f64)], size: f64| s.run(&joined(&[&[VERSION], &listed(zones), &[0.0; 4], &[1.0], &common::space_beside(size, sides)]));
    let (one, two) = (zone(1.0), zone(1.5));
    let (a, b) = (run(&[one.clone(), two.clone()], &[(0, 8.0), (1, 14.0)], 1.0), run(&[two, one.clone()], &[(1, 8.0), (0, 14.0)], 1.0));
    println!("a sunspace between two zones {a:?}");
    // Behind the highest DH and its group: seven numbers of each group.
    let of = |a: &[f64], k: usize| a[2 + 7 * k..9 + 7 * k].to_vec();
    assert_eq!((of(&a, 0), of(&a, 1)), (of(&b, 1), of(&b, 0)));
    let (twins, single) = (run(&[one.clone(), one.clone()], &[(0, 8.0), (1, 8.0)], 2.0), run(&[one.clone()], &[(0, 8.0)], 1.0));
    for k in 0..2 {
        for (x, y) in of(&twins, k).iter().zip(&of(&single, 0)) {
            near(*x, *y, 1e-9);
        }
    }
    assert_ne!(single, s.run(&joined(&[&[VERSION], &listed(&[one]), &[0.0; 3]])));
}

/// A sunspace before two flats in one zone on a common generation: each has the DH of one with its own boiler and a space of half the size. Inlets that take its air make the summer warmer.
#[test]
fn a_sunspace_before_flats_on_one_generation() {
    let mut s = site();
    s.rules = s.desk.rules("specification").unwrap();
    let home = home_with_a_boiler();
    let v = house_with(&s, &known_house(), &[0.95, 0.5, 0.0, 0.4, 0.0, 1.0], &home.own, &[]);
    let own = joined(&[&[1.0, 1.0], &home.own]);
    let at = v.windows(own.len()).position(|x| x == own).unwrap();
    let (g, boiler) = (&home.generation, block_boiler());
    let n = g.len();
    let two = joined(&[&g[..4], &[2.0, 0.0, 1.0], &g[6..18], &[2.0, 0.0, 1.0], &g[20..n - 11], &[2.0 * boiler[0], 6.0, 2.0], &boiler[1..]]);
    // The group from behind the number of groups, its heaters, and the fan of the zone, which gets the same terminals for the second.
    let on_pipes = joined(&[&v[9..at], &[0.0], &home.taps, &[1.0], &home.pipes]);
    let fan = &v[at + own.len()..v.len() - 5];
    let head = |n: f64| joined(&[&[VERSION, 1.0], &v[2..8], &[n]]);
    let mut answers = Vec::new();
    for inlets in [false, true] {
        let space = |n: usize| {
            let all: Vec<f64> = (0..n).map(|k| k as f64).collect();
            common::space_with_inlets(n as f64, &(0..n).map(|k| (k, 8.0)).collect::<Vec<_>>(), if inlets { &all } else { &[] }, None)
        };
        let one = s.run(&joined(&[&v[..v.len() - 5], &[0.0; 4], &[1.0], &space(1)]));
        // One system for each group.
        let mut second = fan[1..].to_vec();
        assert_eq!(second[3..5], [1.0, 0.0]);
        second[4] = 1.0;
        let both = s.run(&joined(&[&head(2.0), &on_pipes, &on_pipes, &[2.0], &fan[1..], &second, &[0.0; 4], &[1.0], &space(2), &[0.0], &two]));
        println!("flats behind a sunspace, inlets {inlets}: {both:?} {one:?}");
        for k in 0..2 {
            for (x, y) in both[2 + 7 * k..7 + 7 * k].iter().zip(&one[2..7]) {
                near(*x, *y, 1e-9);
            }
        }
        answers.push(one[2]);
    }
    assert!(answers[1] > answers[0] + 1.0);
}

/// The same heaters in one home and as a generation of the building give the same DH: a heat pump with a tank, a boiler that warms the water while it is drawn, and a tank with an element
/// beside electric radiators, which stay in the group. All stand inside. The first also with what the tank loses before the first hour.
#[test]
fn one_home_on_a_shared_generation() {
    let mut s = site();
    let emitter = [0.95, 0.5, 0.0, 0.4, 0.0, 1.0];
    let behind_pipes = |home: OneHome| {
        let group = joined(&[&[0.0], &home.taps, &[1.0], &home.pipes]);
        (home.own, group, home.generation)
    };
    let (taps, tank, radiators) = ([0.0, 700.0, 700.0, 53.0, 6.0, 0.0, 1.0, 1.0, 0.0], [300.0, 2.0, 0.0, 5.0, 1.0, 80.0, 55.0, 53.0, 0.0, 3000.0], [3.0, 9000.0]);
    let electric = (
        joined(&[&taps, &[0.0], &tank, &radiators]),
        joined(&[&[1.0, 1.0], &taps, &[4.0, 1.0], &radiators]),
        joined(&[&[1.0, 1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 8], &[0.0], &tank, &[0.0, 0.0]]),
    );
    // The last one follows the specification: with the published rules a rounding of 1e-9 Wh between the two ways opens a window in another hour in June.
    let [_, in_the_tank, second_tank, behind_it] = second_heaters().map(|(tank, backup)| behind_pipes(home_with(tank, &backup, |_| ())));
    let [behind_it_all, behind_a_heater] = boilers_for_the_hot_water().map(behind_pipes);
    for (name, rules, (own, group, generation)) in [("boiler that warms the tank", "specification", behind_it_all), ("boiler behind a water heater", "specification", behind_a_heater), ("boiler in the tank", "", in_the_tank), ("second tank", "", second_tank), ("second tank with a boiler", "specification", behind_it), ("heat pump", "", behind_pipes(home_with_a_heat_pump())), ("boiler", "specification", behind_pipes(home_with_a_boiler())), ("tank", "specification", electric)] {
        s.rules = s.desk.rules(rules).unwrap();
        let v = house_with(&s, &known_house(), &emitter, &own, &[]);
        let own = joined(&[&[1.0, 1.0], &own]);
        let at = v.windows(own.len()).position(|x| x == own).unwrap();
        // The group without these heaters, no equipment beside it, and the generation. Then the same outside.
        let mut shared = v.clone();
        shared.splice(at..at + own.len(), group);
        let place = shared.len() + 2;
        shared.extend(joined(&[&[0.0], &generation]));
        let (a, b) = (s.run(&v), s.run(&shared));
        (shared[place], shared[place + 1]) = (0.0, 1.0);
        let c = s.run(&shared);
        println!("one home on a shared {name}: {a:?} {b:?}, outside {}", c[0]);
        near(b[0], a[0], 1e-9);
        assert_eq!(b[3..6], a[3..6]);
        assert_eq!(b[7..12], a[7..12]);
        assert!(b[0] > c[0] + 1.0 && c[0] > 100.0);
    }
}

/// The rules for gas boilers and hot water at full load in summer: together they make a home with a boiler in it warmer, as its equipment and as a generation. Behind a heat pump they change nothing.
#[test]
fn a_gas_boiler_in_summer_with_the_rules_closest_to_official_results() {
    let mut s = site();
    let emitter = [0.95, 0.5, 0.0, 0.4, 0.0, 1.0];
    let [_, _, _, behind] = second_heaters().map(|(tank, backup)| home_with(tank, &backup, |_| ()));
    let rules = ["", ",HOT_WATER_AT_FULL_LOAD=closest", ",BOILER_HEAT_BY_SERVICE=closest", ",BOILER_EFFICIENCY_IN_USE=closest", ",HOT_WATER_AT_FULL_LOAD=closest,BOILER_HEAT_BY_SERVICE=closest,BOILER_EFFICIENCY_IN_USE=closest"];
    let [for_the_tank, for_both] = boilers_for_the_hot_water();
    for (home, pump) in [(home_with_a_boiler(), false), (behind, true), (for_the_tank, true), (for_both, true)] {
        let v = house_with(&s, &known_house(), &emitter, &home.own, &[]);
        let own = joined(&[&[1.0, 1.0], &home.own]);
        let at = v.windows(own.len()).position(|x| x == own).unwrap();
        let mut shared = v.clone();
        shared.splice(at..at + own.len(), joined(&[&[0.0], &home.taps, &[1.0], &home.pipes]));
        shared.extend(joined(&[&[0.0], &home.generation]));
        let dh = rules.map(|r| {
            s.rules = s.desk.rules(&format!("specification{r}")).unwrap();
            let (a, b) = (s.run(&v), s.run(&shared));
            near(b[0], a[0], 1e-9);
            a[0]
        });
        println!("gas boiler in summer, behind a heat pump {pump}: {dh:?}");
        if pump {
            assert!(dh.iter().all(|x| *x == dh[0]));
        } else {
            assert!(dh[1..].iter().all(|x| *x != dh[0]) && dh[2] > dh[0] && dh[4] > dh[2]);
        }
    }
}

/// Plants on the roof of a house in the summer comfort. Both factors with leaves count: that of the adaptive comfort period on its days, and the other one on the days before and after them.
#[test]
fn a_house_with_a_planted_roof() {
    let mut s = site();
    let v = house_with(&s, &known_house(), &[0.95, 0.5, 0.0, 0.4, 0.0, 1.0], &home_with_a_boiler().own, &[]);
    let bare = s.run(&v);
    // The same factors with and without leaves.
    assert_eq!(s.run(&common::planted_roof(&v, [0.8, 0.8, 2161.0, 6553.0])), bare);
    let [both, hot, other] = [[0.0, 0.0], [0.8, 0.0], [0.0, 0.8]].map(|[c, e]| s.run(&common::planted_roof(&v, [c, e, 2161.0, 6553.0]))[0]);
    println!("planted roof: {} {both} {hot} {other}", bare[0]);
    assert!(both < hot && hot < bare[0] && both < other && other <= bare[0]);
    // Walls that take no sunlight in the adaptive comfort period. The rule gives them their other factor then, and the roof too: with leaves it takes the 0.8 that it takes without them, and so the house is the bare one.
    let mut white = common::planted_roof(&v, [0.8, 0.0, 2161.0, 6553.0]);
    let walls = [17.0, 21.0, 23.0, 21.0].map(|a| a * 0.012);
    let at = white.windows(4).position(|x| x.iter().zip(&walls).all(|(a, b)| (a - b).abs() < 1e-9)).unwrap();
    white[at..at + 4].fill(0.0);
    assert!(s.run(&white)[0] < hot);
    s.rules = s.desk.rules("specification,OPAQUE_WINTER_FACTOR=closest").unwrap();
    assert_eq!(s.run(&white), s.run(&v));
    // Its factor with leaves still counts, in and out of the period, and the one of the text for the period does not.
    let [shade, same] = [0.0, 0.8].map(|e| s.run(&common::planted_roof(&v, [0.0, e, 2161.0, 6553.0]))[0]);
    assert!(shade == same && shade < s.run(&v)[0]);
}

/// The summer of `year/house-buffer.json`: a buffer tank inside, kept warm all year, makes the rooms warmer. Once with its heat pump, as equipment of the home and as a generation, and once with a heater that is not described.
#[test]
fn a_buffer_tank_in_summer() {
    let mut s = site();
    let emitter = [0.7, 0.5, 0.2, 1.8, 0.0, 1.0];
    // The electric tank for the hot water of that year.
    let water = [0.0, 774.2, 774.2, 53.0, 1163.0 * 7.5 * std::f64::consts::PI * 0.007 * 0.007 * 3.0, 0.0, 1.0, 1.0, 0.0, 0.0, 200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 2000.0];
    let pipes = [2.0, 2.0, 2.0, 50.0, 42.0, 8.0, 20.0, 15.0, -9.5, 0.55, 0.05, 30.0, 40.0, 0.25, 0.0, 0.0, 1.0];
    let machine = common::heat_pump(2).0;
    let described = joined(&[&water, &[7.0, 1.0, 1.0], &pipes, &[1.0, 0.0], &machine, &[0.0, 1.0, 1.0, 0.0], &common::BUFFER]);
    let only_the_tank = joined(&[&water, &[8.0, 1.0, 0.0], &common::BUFFER]);
    let [a, b] = [&described, &only_the_tank].map(|own| s.run(&house_with(&s, &known_house(), &emitter, own, &[]))[0]);
    println!("a buffer tank in summer: {a} and {b}");
    near(a, 480.651, 1e-3);
    near(b, a, 1e-9);

    // The heat pump that also makes the hot water, for a floor and radiators on circuits of their own, in two ways.
    let plain = home_with_a_heat_pump();
    let circuits = common::floor_and_radiators(0.4);
    let home = common::home_with_a_buffer(&plain, &circuits, Some(&common::BUFFER));
    let v = house_with(&s, &known_house(), &emitter, &home.own, &[]);
    let own = joined(&[&[1.0, 1.0], &home.own]);
    let at = v.windows(own.len()).position(|x| x == own).unwrap();
    let mut shared = v.clone();
    shared.splice(at..at + own.len(), joined(&[&[4.0, 1.0, circuits[1].0 * emitter[5]], &circuits[1].1, &[0.0, 0.0], &home.taps, &[1.0], &circuits[0].1]));
    shared.extend(joined(&[&[0.0], &home.generation]));
    let [without, a, b] = [&house_with(&s, &known_house(), &emitter, &plain.own, &[]), &v, &shared].map(|v| s.run(v)[0]);
    println!("beside a tank for hot water: {without}, and with a buffer tank {a} and {b}");
    near(a, b, 1e-9);
    assert!(a > without + 5.0);

    // On probes in the ground, whose water also cools the floor: that cold goes past the buffer tank. Here the tank stands outside and rests in summer, so nothing of it reaches the rooms, and what the floor does is the same.
    s.rules = s.desk.rules("specification,tank-thermostat.days-without-hot-water=switched-off").unwrap();
    let probes = |own: &[f64], floor: bool| {
        let cold: &[f64] = if floor { &[1.0, 18.0, 16.0, 300.0, 230.0, 0.9, 0.1, 800.0, 1.0, 26.0, 3.0, 2.0] } else { &[0.0] };
        joined(&[&[1.0, 8.0, 14.0, 2.0, 0.1, 100.0, 5.0, 1.0, 50.0], cold, &own[1..]])
    };
    let at = home.own.len() - common::BUFFER.len() - 2;
    let mut outside = home.own.clone();
    outside[at..at + 2].copy_from_slice(&[0.0, 1.0]);
    let [warm, cooled, buffered] = [probes(&plain.own, false), probes(&plain.own, true), probes(&outside, true)].map(|own| s.run(&house_with(&s, &known_house(), &emitter, &own, &[]))[0]);
    println!("on probes {warm}, with a cooled floor {cooled}, and with a buffer tank too {buffered}");
    assert!(warm > cooled + 50.0);
    near(buffered, cooled, 0.01 * (warm - cooled));
}

/// An element for another part of the tank of a heat pump than half, as in `energy.rs`. What the tank loses warms the rooms.
#[test]
fn a_tank_with_an_element_for_a_part_of_it() {
    let mut s = site();
    let emitter = [0.95, 0.5, 0.0, 0.4, 0.0, 1.0];
    let [half, same, small] = [&[1.0][..], &[5.0, 0.5], &[5.0, 0.3]].map(|kind| {
        let own = common::home_with_a_second_heater(&joined(&[kind, &[0.0, 2.0, 3.0, 3.0, 500.0]])).own;
        s.run(&house_with(&s, &known_house(), &emitter, &own, &[]))
    });
    println!("summer with an element for half of the tank {} and for 30 % {}", half[0], small[0]);
    assert!(half == same && small[0] != half[0] && (small[0] / half[0] - 1.0).abs() < 0.01);
}

/// Water above 100 °C as in `energy.rs`: the year goes on, and its last number counts these hours, which is 0 elsewhere.
#[test]
fn heating_water_above_100_degrees() {
    let mut s = site();
    let emitter = [0.95, 0.5, 0.0, 0.4, 0.0, 1.0];
    let home = home_with_little_water(0.02);
    let v = house_with(&s, &known_house(), &emitter, &home.own, &[]);
    let own = joined(&[&[1.0, 1.0], &home.own]);
    let at = v.windows(own.len()).position(|x| x == own).unwrap();
    let mut shared = v.clone();
    shared.splice(at..at + own.len(), joined(&[&[0.0], &home.taps, &[1.0], &home.pipes]));
    shared.extend(joined(&[&[0.0], &home.generation]));
    let (a, b) = (s.run(&v), s.run(&shared));
    println!("summer with water above 100 °C: {a:?} {b:?}");
    near(b[0], a[0], 1e-9);
    assert!(*a.last().unwrap() > 10.0 && a.last() == b.last());
    // One number for the only group behind the two for the building, its seven and the three of its system.
    assert_eq!(a.len(), 2 + 7 + 3 + 1);
    let usual = s.run(&house_with(&s, &known_house(), &emitter, &home_with_a_heat_pump().own, &[]));
    assert_eq!((usual.len(), *usual.last().unwrap()), (a.len(), 0.0));
}

/// Half of the home has a heat pump and the other half a gas boiler: as its own equipment, and as two generations, of which one heats a part of the group. Then the share of losses of `energy.rs`.
#[test]
fn a_group_on_two_generations() {
    let mut s = site();
    s.rules = s.desk.rules("specification").unwrap();
    let emitter = [0.95, 0.5, 0.0, 0.4, 0.0, 1.0];
    let (pump, mut boiler) = (home_with_a_heat_pump(), home_with_a_boiler());
    let v = house_with(&s, &known_house(), &emitter, &pump.own, &joined(&[&[1.0, 0.0, 0.5, 1.0], &boiler.own]));
    let own = joined(&[&[1.0, 1.0], &pump.own]);
    let at = v.windows(own.len()).position(|x| x == own).unwrap();
    let mut shared = v[..v.len() - 4 - boiler.own.len()].to_vec();
    shared.splice(at..at + own.len(), joined(&[&[4.0, 1.0, 0.5], &boiler.pipes, &[1.0], &boiler.taps, &[0.0], &pump.taps, &[1.0], &pump.pipes]));
    (boiler.generation[5], boiler.generation[19]) = (1.0, 1.0);
    shared.extend(joined(&[&[0.0, 2.0], &pump.generation[1..], &boiler.generation[1..]]));
    let (a, b) = (s.run(&v), s.run(&shared));
    println!("two kinds in a group: {a:?} {b:?}");
    near(b[0], a[0], 1e-9);
    assert_eq!(b[3..6], a[3..6]);
    // Nothing of what the tank behind the heat pump gives back, as its own equipment and as the first of two generations of this group.
    let [of_own, of_first] = [joined(&[&v, &[0.0; 3], &[1.0, 0.0, 0.0, 0.0]]), joined(&[&shared, &[0.0; 2], &[1.0, 0.0, 1000.0, 0.0]])].map(|v| s.run(&v)[0]);
    println!("without the losses of the heat pump: {of_own} {of_first}");
    near(of_first, of_own, 1e-9);
    assert!(of_own < a[0] - 1.0);
    // Two generations serve it alone, so 0 does not say which.
    assert!(s.desk.building_dh(s.place, s.rules, &joined(&[&shared, &[0.0; 2], &[1.0, 0.0, 0.0, 0.0]]), &[], false).unwrap_err().contains("share of losses"));

    let tank = [0.0, 700.0, 700.0, 53.0, 6.0, 0.0, 1.0, 1.0, 1.0, 0.0, 300.0, 2.0, 0.0, 5.0, 1.0, 80.0, 55.0, 53.0, 0.0, 3000.0];
    let v = house_with(&s, &known_house(), &emitter, &joined(&[&tank, &[3.0, 9000.0]]), &joined(&[&[1.0, 0.0, 0.0, 1.0], &tank, &[0.0]]));
    let with = |first: f64, other: f64| joined(&[&v, &[0.0; 3], &[2.0, 0.0, 0.0, first, 0.0, 1.0, other]]);
    let [plain, moved, none] = [v.clone(), with(2.0, 0.0), with(0.0, 0.0)].map(|v| s.run(&v)[0]);
    println!("losses of two tanks: {plain} {moved}, without them {none}");
    near(moved, plain, 1e-9);
    assert!(none < plain - 1.0);
}

/// The same with a water heater on the stale air of the home: its seven numbers of the air are then a source of the building, with the system of the ventilation and its fan.
#[test]
fn hot_water_from_the_stale_air_by_a_generation() {
    let mut s = site();
    let (_, first, _) = two_kinds_of_water_heater();
    let radiators = [3.0, 9000.0];
    let own = joined(&[&first[..121], &radiators]);
    let v = house_with(&s, &known_house(), &[0.95, 0.5, 0.0, 0.4, 0.0, 1.0], &own, &[]);
    let whole = joined(&[&[1.0, 1.0], &own]);
    let at = v.windows(whole.len()).position(|x| x == whole).unwrap();
    let air = &first[23..30];
    let mut shared = v.clone();
    shared.splice(at..at + whole.len(), joined(&[&[1.0, 1.0], &first[..9], &[4.0, 1.0], &radiators]));
    let generation = joined(&[&[1.0, 1.0, 0.0, 0.0, 1.0, 1.0], &[0.0; 9], &[7.0, 0.0, 5.0, 500.0], &first[10..22], &first[30..121], &[0.0, 0.0]]);
    let source = [1.0, 5.0, 1.0, 0.0, air[4], air[5], air[3], air[3], 0.0, 1.0, air[6]];
    let with = |generation: &[f64]| joined(&[&shared, &[0.0], generation, &source]);
    let (a, b) = (s.run(&v), s.run(&with(&generation)));
    println!("hot water from stale air: {a:?} {b:?}");
    near(b[0], a[0], 1e-9);
    // A heat network as the second heater of the same tank. It loses nothing to the rooms. If the machine on stale air never works it gives what it gives as the only heater.
    let substations = [1.0, 1.0, 16000.0, 3.0, 0.0, 2.0, 8.0, 2.0, 0.4];
    let (tank, exchanger, machine) = (&first[10..18], &first[19..22], &first[30..121]);
    let mut stopped = machine.to_vec();
    let n = stopped.len();
    stopped[n - 3..].copy_from_slice(&[1.0, 60.0, 0.0]);
    let head = &generation[..15];
    let second = |place: f64, machine: &[f64]| joined(&[head, &[7.0, 0.0, 5.0, 500.0], tank, &[2.0, 0.0, 2.0, place, place], &exchanger[1..], exchanger, machine, &substations]);
    let only = joined(&[head, &[1.0], tank, &[0.0], exchanger, &substations]);
    let plain = s.run(&joined(&[&shared, &[0.0], &only]))[0];
    let [never, works] = [second(exchanger[0], &stopped), second(3.0, machine)].map(|g| s.run(&with(&g))[0]);
    println!("with a heat network: {plain} alone, {never} behind nothing, {works} behind the machine");
    near(never, plain, 1e-9);
    near(works, b[0], 0.02 * b[0]);
    // One exchanger beside the tank loses no heat, and the tank stands at other temperatures. A module in the home gives half of its losses to the rooms, and outside nothing.
    let pipes = |p: &[f64], more: &[f64]| joined(&[&generation[..7], p, more, &generation[15..]]);
    let plate = s.run(&with(&pipes(&[0.0; 8], &[10.0, 35.0, 1.0, 0.0, 0.0, 0.3, 40.0, 0.0, 0.0])))[0];
    // With a loop of 10 W/K in the home. The heaters may wait for the sensor after it. The rule for what is owed is for the energy use alone. An exchanger that is too small ends the calculation.
    let looped = |kw: f64| with(&pipes(&[1.0, 1.0, 10.0, 0.0, 1.0, 20.0, 0.0, 0.0], &[10.0, kw, 1.0, 1.0, 0.0, 0.3, 40.0, 0.0, 15.0]));
    let text = s.rules;
    let [by_the_text, waits, owes] = ["", ",tank-thermostat.water-for-a-loop=does-not-count", ",TANK_EXCHANGER_BY_WHAT_IS_OWED=closest"].map(|r| {
        s.rules = s.desk.rules(&format!("specification{r}")).unwrap();
        s.run(&looped(35.0))[0]
    });
    s.rules = text;
    println!("behind an exchanger with a loop: {by_the_text}, with heaters that wait {waits}");
    assert!(by_the_text == owes && waits != by_the_text);
    near(waits, by_the_text, 0.02);
    let e = s.desk.building_dh(s.place, s.rules, &looped(5.0), &[], false).unwrap_err();
    assert!(e.starts_with("TANK_OWES_HEAT"), "{e}");
    let mut module = |place: [f64; 2]| {
        let p = joined(&[&[4.0], &place, &[1.0, 54.0, 0.0, 0.0, 9000.0, 1.0, 0.01, 45.0, 0.0, 1.0, 0.24, 1.4, 0.0, 2.0, 2.0], &[0.0; 13]]);
        s.run(&with(&pipes(&p, &[])))[0]
    };
    let (inside, outside) = (module([1.0, 0.0]), module([0.0, 1.0]));
    println!("behind an exchanger: {plate}, in modules {inside} {outside}");
    near(plate, b[0], 0.02 * b[0]);
    assert!(inside > outside + 1.0);
}

/// The boiler, the tank, the pipes and the loop of the block of flats as a generation. Outside the heated volume it gives what the pipes alone give, which is the year of the specification.
/// Inside it warms both groups (`other-summers.json`).
#[test]
fn the_block_with_its_boiler() {
    let mut s = site();
    let t = s.timetables(BLOCK);
    let groups = [block_group(&s, 0, &[]), block_group(&s, 1, &[])];
    let with = |more: &[f64]| block(t, &groups, &[block_fan()], more);
    let boiler = |place: [f64; 2]| with(&joined(&[&[0.0; 6], &[1.0], &block_generation(place, &block_boiler())]));
    let (pipes, outside, inside) = (s.run(&with(BLOCK_PIPES)), s.run(&boiler([0.0, 1.0])), s.run(&boiler([1.0, 0.0])));
    println!("block with its boiler: {outside:?} {inside:?}");
    timed("block with its boiler", || drop(s.run(&boiler([1.0, 0.0]))));
    for (x, y) in outside.iter().zip(&pipes[..pipes.len() - 2]) {
        near(*x, *y, 1e-9);
    }
    let found = other("block-with-its-boiler-inside");
    let names = ["crossing-flats", "one-sided-flats"];
    compare(&inside, found.get("year").unwrap(), &names);
    for (at, name) in inside[2..].chunks(7).zip(names) {
        assert_eq!(at[5], check(&found, &format!("hours with a window open, {name}")));
    }
}

/// The loop of the block in two, one for each group with its part of the metres by floor: the same as one loop for both, whose losses go by floor. With all metres for the first that group is warmer and the other cooler.
#[test]
fn a_loop_for_each_group() {
    let mut s = site();
    let t = s.timetables(BLOCK);
    let groups = [block_group(&s, 0, &[]), block_group(&s, 1, &[])];
    let common = block(t, &groups, &[block_fan()], &joined(&[&[0.0; 6], &[1.0], &block_generation([0.0, 1.0], &block_boiler())]));
    let house = read(&format!("{BUILDINGS}/{BLOCK}-house.json"));
    let [a, b] = [0, 1].map(|i| num(list(&house, "groups")[i].get("house").unwrap(), "A_gr"));
    let [once, apart, first] = [common.clone(), a_network_for_each(&common, 0.5, a / (a + b)), a_network_for_each(&common, 0.5, 1.0)].map(|v| s.run(&v));
    println!("a loop for each: {once:?} {apart:?} {first:?}");
    for k in [2, 9] {
        near(apart[k], once[k], 1e-3);
    }
    assert!(first[2] > once[2] + 1.0 && first[9] < once[9] - 1.0);
}

/// A tank for two groups from which nobody draws. It loses 10 W/K x (55 - 23) K = 320 W, and each group gets that by its floor. A loop of 1 W/(m K) for one group alone, with water of
/// 53 °C that comes back at 48 °C, loses 30.5 W for each metre in rooms of 20 °C. So as many metres as 320 W times its part of the floor give each group the same.
/// The tank is so large that it stays within 0.0003 K of 55 °C.
#[test]
fn a_tank_for_two_groups() {
    let mut s = site();
    let t = s.timetables(BLOCK);
    let groups = [0, 1].map(|i| {
        let mut g = block_group(&s, i, &[]);
        let at = g.len() - 23;
        assert!(g[at] > 1000.0 && g[at + 1] == 53.0);
        g[at] = 0.0;
        g
    });
    let house = read(&format!("{BUILDINGS}/{BLOCK}-house.json"));
    let areas = [0, 1].map(|i| num(list(&house, "groups")[i].get("house").unwrap(), "A_gr"));
    let heating = &BLOCK_PIPES[..9];
    // Two tanks in a row that lose the same together give each group as much.
    let known = [1e6, 10.0, 0.0, 0.0, 1.0, 90.0, 55.0, 53.0, 0.0];
    let two = [6e5, 6.0, 0.0, 0.0, 1.0, 90.0, 55.0, 53.0, 3.0, 4e5, 4.0, 90.0, 55.0, 0.0, 0.0, 1.0, 1.0, 1e7];
    let tank = [1.0, 1.0, 0.0, 0.0, 1.0, 2.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1e6, 10.0, 0.0, 0.0, 1.0, 90.0, 55.0, 53.0, 0.0, 1e7, 0.0, 0.0];
    let shared = s.run(&block(t, &groups, &[], &joined(&[heating, &[0.0; 5], &tank])));
    let at = tank.windows(9).position(|x| x == known).unwrap();
    let in_a_row = s.run(&block(t, &groups, &[], &joined(&[heating, &[0.0; 5], &tank[..at], &two, &tank[at + 9..]])));
    for (a, b) in in_a_row.iter().zip(&shared) {
        near(*a, *b, 1e-6);
    }
    let metres = areas.map(|a| 320.0 * a / (areas[0] + areas[1]) / 30.5);
    let mut loops = |metres: [f64; 2]| s.run(&block(t, &groups, &[], &joined(&[heating, &[2.0, 1.0, 0.0, 0.0, 1.0, metres[0], 1.0, 1.0, 0.0, 1.0, metres[1], 0.0]])));
    let (by_hand, none) = (loops(metres), loops([0.0; 2]));
    println!("tank for {areas:?} m2: {shared:?} {by_hand:?} {none:?}");
    for k in [2, 9] {
        near(shared[k], by_hand[k], 0.01);
        assert!(by_hand[k] > none[k] + 1.0);
    }
    // kWh of the year, from 50 °C in the first hour.
    near(shared[shared.len() - 2 - 2], 320.0 * 8.76, 0.1);
    assert_ne!(areas[0], areas[1]);
    // The same with a building for each group, a zone each (11 of the layout). The tank stands in the first, so that one gets all of its 320 W and the other nothing (Eqs. 988 and 989).
    let apart = |s: &mut Site, more: &[f64]| s.run(&joined(&[&[VERSION, 2.0], &[2.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&groups[..1]), &[0.0], &[2.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&groups[1..]), &[0.0], more]));
    let in_the_first = apart(&mut s, &joined(&[heating, &[0.0; 5], &tank, &[0.0, 2.0, 0.0, 1.0, 0.0]]));
    let by_hand = apart(&mut s, &joined(&[heating, &[2.0, 1.0, 0.0, 0.0, 1.0, 320.0 / 30.5, 1.0, 1.0, 0.0, 1.0, 0.0, 0.0]]));
    near(in_the_first[2], by_hand[2], 1e-4);
    near(in_the_first[9], by_hand[9], 1e-9);
    assert_eq!(in_the_first[10..16], by_hand[10..16]);
}

/// Two kinds of water heater on the stale air of one home with split units (`other-summers.json`). Three equal ones of the second kind serve four of its six small dwellings.
#[test]
fn a_home_with_two_kinds_of_water_heater() {
    let mut s = site();
    let (emitter, first, second) = two_kinds_of_water_heater();
    let v = house_with(&s, &known_house(), &emitter, &first, &joined(&[&[1.0], &second]));
    let a = s.run(&v);
    println!("two kinds of water heater: {a:?}");
    timed("two kinds of water heater", || drop(s.run(&v)));
    let found = other("two-kinds-of-water-heater");
    compare(&a, found.get("year").unwrap(), &["group"]);
    assert_eq!(a[7], check(&found, "hours with a window open"));

    let mut refused = |more: &[f64], why: &str| {
        let e = s.desk.building_dh(s.place, s.rules, &house_with(&s, &known_house(), &emitter, &first, more), &[], false).unwrap_err();
        assert!(e.contains(why), "{e}");
    };
    let mut none = second.clone();
    none[2] = 0.0;
    refused(&joined(&[&[1.0], &none]), "a number of 1 or more");
    refused(&[1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0, 0.0], "neither heats nor makes hot water");
}

/// The machine that warms the air of a home and its tank. Nothing of its heating counts in the summer comfort, so the same tank stands in the same air if the machine is not described (source 0), and if electric heaters stand beside it.
#[test]
fn one_machine_for_the_air_and_the_tank() {
    let mut s = site();
    let warm = joined(&[&[4.0], &split_unit()[0]]);
    let mut home = |heating: Option<&[f64]>, beside: &[f64]| {
        let (emitter, own) = one_machine_for_air_and_water(heating);
        let v = house_with(&s, &known_house(), &emitter, &own, beside);
        s.desk.building_dh(s.place, s.rules, &v, &[], false)
    };
    let [alone, first, unknown] = [Some(&warm[..]), None, Some(&[0.0][..])].map(|heating| home(heating, &[]).unwrap());
    println!("one machine for the air and the tank: {alone:?}");
    assert!(alone[0] > 100.0);
    assert_eq!(alone, unknown);
    assert_eq!(first, unknown);
    // A tank of another heat pump stands at 23 °C all year (the reading season-of-the-generation), and not at 20 °C while the rooms are heated. It loses less then.
    let mut own = one_machine_for_air_and_water(None).1;
    own[9] = 1.0;
    own.insert(22, 0.0);
    let limits = own[93..96].to_vec();
    own.splice(93.., split_unit()[0][50..54].iter().copied().chain(limits).chain([3.0, 9000.0]));
    let v = house_with(&s, &known_house(), &one_machine_for_air_and_water(None).0, &own, &[]);
    let other = s.desk.building_dh(s.place, s.rules, &v, &[], false).unwrap();
    println!("a machine for the tank alone: {other:?}");
    assert!(other[0] != alone[0] && (other[0] - alone[0]).abs() < 5.0);
    // Equipment beside the first that heats nothing has no machine for its rooms.
    let v = house_with(&s, &known_house(), &one_machine_for_air_and_water(None).0, &own, &joined(&[&[1.0, 0.0, 0.0, 1.0], &one_machine_for_air_and_water(Some(&[0.0])).1]));
    assert!(s.desk.building_dh(s.place, s.rules, &v, &[], false).unwrap_err().contains("does not heat them"));
}

/// A heat pump warms the floor below, and electric heaters the rooms above (`other-summers.json`).
#[test]
fn a_house_with_a_warm_floor_and_electric_heaters() {
    let mut s = site();
    let (emitter, pump, heaters) = warm_floor_and_electric_heaters();
    let house = House { file: format!("{BUILDINGS}/{FLOOR}-house.json"), area: 108.0, q4: 0.4, inlets: FLOOR_AIR.0, outlets: vec![FLOOR_AIR.1.to_vec()], heights: [0.2, 4.9] };
    let a = s.run(&house_with(&s, &house, &emitter, &pump, &joined(&[&[1.0], &heaters])));
    println!("warm floor and electric heaters: {a:?}");
    compare(&a, other("warm-floor-and-electric-heaters").get("year").unwrap(), &["group"]);

    let mut refused = |at: usize, value: f64, why: &str| {
        let mut more = heaters.clone();
        more[at] = value;
        let e = s.desk.building_dh(s.place, s.rules, &house_with(&s, &house, &emitter, &pump, &joined(&[&[1.0], &more])), &[], false).unwrap_err();
        assert!(e.contains(why), "{e}");
    };
    refused(1, 1.1, "leave nothing for the first");
    refused(1, 0.0, "or neither");
    refused(1, -0.1, "not below 0");
}

/// Zones do not touch each other: an office above flats gives what it gives alone, and the highest DH is that of the building.
#[test]
fn flats_and_an_office() {
    let mut s = site();
    let (homes, desks) = (s.timetables(BLOCK), s.timetables(OFFICE));
    let groups = [block_group(&s, 0, &[]), block_group(&s, 1, &[])];
    let below = block(homes, &groups, &[], BLOCK_PIPES);
    let above = office(&s, desks);
    let zones = |v: &[f64], pipes: usize| v[2..v.len() - pipes].to_vec();
    let both = joined(&[&[VERSION, 2.0], &zones(&below, BLOCK_PIPES.len()), &zones(&above, 3), BLOCK_PIPES]);
    let (a, b, c) = (s.run(&below), s.run(&above), s.run(&both));
    assert_eq!(c[2..16], a[2..16]);
    assert_eq!(c[16..26], b[2..12]);
    assert_eq!(c[0], a[0].max(b[0]));
}

/// The block and the office on one plant in the summer comfort. Outside it changes nothing in either: each group has the DH that it has with a plant for its zone alone, and the flag `id_raccord_reseau` says nothing here.
/// A tank inside loses 320 W, and each group gets its part by floor area (Eqs. 988 and 989, p. 666), as with a loop in its zone that loses that part.
#[test]
fn homes_and_an_office_on_one_plant() {
    let mut s = site();
    let (homes, desks) = (s.timetables(BLOCK), s.timetables(OFFICE));
    let below = block(homes, &[block_group(&s, 0, &[]), block_group(&s, 1, &[])], &[block_fan()], &[]);
    let v = office(&s, desks);
    let litres = 1.25 * 480.0 * (1.0 - 0.5 * 0.05) * (1.0 - 0.05);
    let own = joined(&[&[1.0, 1.0], &small_tank_and_radiators(480.0, litres, 2.0)]);
    let at = v.windows(own.len()).position(|x| x == own).unwrap();
    let pipes = [1.0, 2.0, 2.0, 0.0, 55.0, 45.0, 10.0, 20.0, 15.0, -9.5, 1.5, 0.08, 0.0, 100.0, 0.25, 0.0, 0.0, 1.0];
    let above = joined(&[&v[2..at], &[0.0, litres, 53.0, 3.0, 0.0, 1.0], &pipes, &v[at + own.len()..v.len() - 3]]);
    let below = below[2..].to_vec();
    let mut run = |zones: &[&[f64]], plant: &[f64]| {
        let a = s.run(&joined(&[&[VERSION, zones.len() as f64], &zones.concat(), &[0.0; 6], plant]));
        let groups: usize = zones.iter().map(|z| if z.len() == below.len() { 2 } else { 1 }).sum();
        a[2..2 + 7 * groups].to_vec()
    };
    let apart = [run(&[&below], &plant_of_several_uses(&[0.0, 1.0], false)), run(&[&above], &plant_of_several_uses(&[0.0], false))].concat();
    for connected in [false, true] {
        assert_eq!(run(&[&below, &above], &plant_of_several_uses(&[0.0, 1.0, 2.0], connected)), apart);
    }
    // The flats by other rules, such as another first hour and other hours for the seasons: what they give alone by these rules, and the office stays as it was.
    let (call, other) = (s.rules, s.desk.rules("specification,SEASON_AT_8_UTC,window-opening.start-of-opening=one-degree,group-heat-balance.start-of-the-summer-year=steady-in-the-first-hour").unwrap());
    let by_rules = |s: &mut Site, zones: &[&[f64]], groups: &[f64], rules: usize| {
        let a = s.desk.building_dh(s.place, rules, &joined(&[&[VERSION, zones.len() as f64], &zones.concat(), &[0.0; 6], &plant_of_several_uses(groups, false)]), &[], true).unwrap();
        (a[2..2 + 7 * groups.len()].to_vec(), a[a.len() - 8760 * LOOK_DH * groups.len()..].to_vec())
    };
    let alone = [by_rules(&mut s, &[&below], &[0.0, 1.0], other), by_rules(&mut s, &[&above], &[0.0], call)];
    let own = joined(&[&[below[0] + 100.0 * (other + 1) as f64], &below[1..]]);
    let both = by_rules(&mut s, &[&own, &above], &[0.0, 1.0, 2.0], call);
    // The first hour is repeated until no zone changes any more, so a little more often with the office beside them, and slow masses come a little closer to their end.
    for (x, y) in both.0.iter().chain(&both.1).zip(alone[0].0.iter().chain(&alone[1].0).chain(&alone[0].1).chain(&alone[1].1)).filter(|(x, y)| !(x.is_nan() && y.is_nan())) {
        // NaN is what an hour has no number for.
        near(*x, *y, 1e-6);
    }
    assert!((both.0[0] - apart[0]).abs() > 1.0 && both.0[14..] == apart[14..]);

    let mut run = |zones: &[&[f64]], plant: &[f64]| {
        let a = s.run(&joined(&[&[VERSION, zones.len() as f64], &zones.concat(), &[0.0; 6], plant]));
        let groups: usize = zones.iter().map(|z| if z.len() == below.len() { 2 } else { 1 }).sum();
        a[2..2 + 7 * groups].to_vec()
    };
    let (below_at_rest, above_at_rest) = (common::without_draws(&below), common::without_draws(&above));
    assert!(below_at_rest != below && above_at_rest != above);
    let inside = run(&[&below_at_rest, &above_at_rest], &quiet_plant(&[0.0, 1.0, 2.0], true, 0.0));
    // A loop for both zones that loses as much as that tank.
    let looped = run(&[&below_at_rest, &above_at_rest], &quiet_plant(&[0.0, 1.0, 2.0], false, 320.0 / 30.5));
    let mut loops = |metres: f64| [run(&[&below_at_rest], &quiet_plant(&[0.0, 1.0], false, metres)), run(&[&above_at_rest], &quiet_plant(&[0.0], false, metres))].concat();
    let (by_hand, none) = (loops(320.0 * 480.0 / 960.0 / 30.5), loops(0.0));
    println!("DH of homes and an office with a tank inside: {inside:?} {by_hand:?} {none:?}");
    for k in [0, 7, 14] {
        near(inside[k], by_hand[k], 1e-3);
        near(looped[k], by_hand[k], 1e-9);
        assert!(by_hand[k] > none[k] + 0.5);
    }
}

/// The office on one heat pump with two circuits and a tank. Its rooms have in every hour of the summer comfort what they have with a machine for the rooms and one for the tank. With water of a constant 47 °C a machine that gives 2 % less for each kelvin above 42.5 °C is one with 0.91 of its power.
#[test]
fn an_office_with_several_circuits_and_a_tank_on_one_heat_pump() {
    let mut s = site();
    // As printed a machine with a tank gives no heat in a restart (p. 670), and one without a tank does.
    s.rules = s.desk.rules("specification,heat-of-several-heaters.only-heater-in-a-restart=not-for-a-single-heater").unwrap();
    let desks = s.timetables(OFFICE);
    let v = office(&s, desks);
    let litres = 1.25 * 480.0 * (1.0 - 0.5 * 0.05) * (1.0 - 0.05);
    let own = joined(&[&[1.0, 1.0], &small_tank_and_radiators(480.0, litres, 2.0)]);
    let at = v.windows(own.len()).position(|x| x == own).unwrap();
    let circuit = |part: f64| [2.0, 2.0, 2.0, 50.0, 42.0, 8.0, 20.0, 15.0, -9.5, 1.5 * part, 0.08 * part, 0.0, 50.0 * part, 0.2, 0.0, 0.0, 1.0];
    let zone = joined(&[&v[2..at], &[4.0, 1.0, 0.4], &circuit(0.4), &[0.0, 0.0, litres, 53.0, 3.0, 0.0, 1.0, 1.0], &circuit(0.6), &v[at + own.len()..v.len() - 3]]);
    // The seven numbers of the group, what the generation asks, gives and misses, and every hour of the group.
    let mut year = |kw: f64, falls: f64, constant: Option<f64>, apart: bool| {
        let plant = PlainPump { kw, cop: 3.0, falls: [0.0, falls], constant, rooms: &[0.0, 1.0], units: &[0.0], water: &[0.0] }.plant(apart, &[]);
        let mut a = s.desk.building_dh(s.place, s.rules, &joined(&[&[VERSION, 1.0], &zone, &[0.0; 6], &plant]), &[], true).unwrap();
        let hours = a.split_off(a.len() - 8760 * LOOK_DH);
        println!("DH on a heat pump: {a:?}");
        (a[2..9].to_vec(), a[12..].to_vec(), hours)
    };
    // NaN is what an hour has no number for.
    let same = |x: &[f64], y: &[f64]| x.len() == y.len() && x.iter().zip(y).all(|(x, y)| x.is_nan() && y.is_nan() || (x - y).abs() < 1e-6);
    let [one, two] = [false, true].map(|apart| year(40.0, 0.0, None, apart));
    assert!(same(&one.0, &two.0) && same(&one.2, &two.2));
    // The two machines stand behind each other in the answer, the one for the tank last.
    assert!(one.1[0] > 1000.0 && one.1[2] > 100.0 && same(&one.1[..2], &two.1[..2]) && same(&one.1[2..4], &two.1[12..14]));
    let [weak, constant, by_hand] = [year(1.0, 0.0, None, false), year(1.0, 0.02, Some(47.0), false), year(0.91, 0.0, None, false)];
    assert!(same(&constant.0, &by_hand.0) && same(&constant.1, &by_hand.1) && same(&constant.2, &by_hand.2));
    assert!(!same(&constant.1, &weak.1));

    // A heat pump of 1 kW for the rooms alone, without and with an electric heater of 1 MW behind it, and electric heaters without a tank for the hot water, which ask for no more than what is drawn with its pipes.
    let mut behind = |heater: f64| {
        let plant = PlainPump { kw: 1.0, cop: 3.0, falls: [0.0; 2], constant: None, rooms: &[0.0, 1.0], units: &[0.0], water: &[0.0] }.with_a_heater_behind(heater, 500.0);
        s.desk.building_dh(s.place, s.rules, &joined(&[&[VERSION, 1.0], &zone, &[0.0; 6], &plant]), &[], false).unwrap()
    };
    let [alone, with] = [0.0, 1e6].map(&mut behind);
    println!("DH with a heater behind a heat pump: {:?} {:?}", &alone[..32], &with[..32]);
    // Heat asked and given, and the hours in which it is missing. The heater is never at rest, since this calculation has no restart of the heating.
    let (alone, with) = (&alone[12..32], &with[12..32]);
    assert!(alone[1] < alone[0] && alone[4] > 1000.0);
    near(with[1], with[0], 1e-9);
    assert_eq!((with[4], with[6], with[5]), (0.0, 0.0, 0.0));
    near(with[13], with[12], 1e-6);
    near(with[12], alone[12], 1e-6);
    near(with[12], one.1[2], 1e-6);
}

#[test]
fn what_is_refused() {
    let mut s = site();
    let t = s.timetables(OFFICE);
    let good = office(&s, t);
    let units = work_unit([0.0; 2], [0.0; 2], &[0.0]);
    let mut refused = |v: &[f64], why: &str| {
        let e = s.desk.building_dh(s.place, s.rules, v, &[], false).unwrap_err();
        assert!(e.contains(why), "{e}");
    };
    refused(&good[..good.len() - 1], "too short");
    // The eight lists that may be left out, empty, and one number more.
    refused(&[good.clone(), vec![0.0; 9]].concat(), "in place of");
    let at = good.len() - 3 - units.len();
    let with = |unit: &[f64], pipes: &[f64]| joined(&[&good[..at], unit, pipes]);
    refused(&with(&work_unit([0.0; 2], [0.0; 2], &[1.0, 25.0, 6.0, 24.0, 21.0, 2.0, 10.0, 22.0, 6.0, 24.0, 21.0, 2.0, 10.0]), &[0.0; 3]), "Table 75");
    let mut low = units.clone();
    low[1] = 1.0;
    refused(&with(&low, &[0.0; 3]), "low pressure");
    // A cold coil that works from 14 °C on, as the warm one does below it (Eq. 387).
    refused(&with(&mixing_unit(&[1.0, 14.0, 14.0, 9.5]), &[0.0; 3]), "while the warm one may heat");
    refused(&with(&units, &[1.0, 1.0, 0.0, 10.0, 0.2, 0.0, 0.0, 1.0, 0.0]), "no heater of their own");
}
