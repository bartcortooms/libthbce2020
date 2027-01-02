//! The use of energy of buildings with several groups: whole years of the specification. Everything goes in as numbers, by the layout of `flat_building_cep.rs`.

mod common;
use common::{a_network_for_each, air_unit_rooms, air_units, block_boiler, block_generation, boiler_behind, cells, heat_pump, home_with, home_with_a_boiler, home_with_a_heat_pump, home_with_little_water, joined, lines, list, listed, near, num, own_timetables, one_machine_for_air_and_water, plant_of_several_uses, quiet_plant, part_unit, read, room_kinds, second_heaters, small_tank_and_radiators, split_unit, two_kinds_of_water_heater, venetian_blinds, warm_floor_and_electric_heaters, warm_pipes, weather, work_unit, Kinds, Numbers, OneHome, PlainPump, AIR_UNITS, CANTEEN_ROOMS, FLOOR, CHANGING_ROOMS, HEALTH_ROOMS, HOTEL_ROOMS, WORKSHOP_ROOMS, FLOOR_AIR, OFFICE_ROOMS, RESTAURANT_ROOMS, SCHOOL_ROOMS, SHOP_ROOMS, SPORTS_ROOMS};
use thbce::air_units::{coil, supply_air, Active};
use thbce::{boiler::*, flat::Desk, flat_building_cep::{LOOK_BUILDING, LOOK_GROUP, VERSION}, heat_pump::*, json::Json, pipes::{tap_correction, weekly_litres, Bath}, schedule};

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
    let w = weather();
    let place = desk.place(&w).unwrap();
    let rules = desk.rules("specification").unwrap();
    Site { desk, place, rules, moisture: w[3] }
}
impl Site {
    fn run(&mut self, v: &[f64]) -> Vec<f64> {
        self.desk.building_cep(self.place, self.rules, v, &[], false).unwrap()
    }
    fn refused(&mut self, v: &[f64], why: &str) {
        let e = self.desk.building_cep(self.place, self.rules, v, &[], false).unwrap_err();
        assert!(e.contains(why), "{e}");
    }
}
fn per_year(year: &Json, k: &str) -> f64 {
    num(year, &format!("O_{k}_annuel"))
}

/// A group of flats: air crosses it, its rooms, and what stands behind them up to the two flags for its own equipment.
/// `variation`: that in time of its radiators, K. The clock has fixed times.
fn rooms(house: &Json, g: &Json, s: &Site, crossed: bool, inlets: [f64; 2], people: f64, variation: f64) -> Vec<f64> {
    let own = g.get("house").unwrap();
    let area = num(own, "A_gr");
    let numbers = Numbers {
        area, reference: num(own, "SHAB_gr"), volume: num(own, "V"), adults: people, q4: 0.8, flows: [0.0; 2], u: [1.3, 1.0], u_roof: [1.6, 1.3],
        factors: [0.42, 0.05, 0.0, 0.6, 0.0, 0.01, 0.04, 0.0, 0.0, 0.0], shutter: [1.0, 1.0, 1.0], opens: 0.4, noise: 0.0,
    };
    let part = common::part(house, g, s.moisture, &numbers);
    joined(&[&[crossed as u8 as f64, 1.0, inlets[0], inlets[1], 20.0, 100.0, 1.0], &part, &[0.7, 0.5, 0.2, variation, 0.0, 1.0, 0.0, -9.5]])
}
/// Litres a week and the hot water pipes inside of `homes` flats, all with the same bath.
fn hot_water(area: f64, homes: f64, bath: Bath) -> [f64; 5] {
    let people = schedule::adult_equivalents_of_flats(&Default::default(), area, homes);
    let litres = people * f64::min(392.0, 40.0 * area / people) * tap_correction(1.0, 0.0, 0.0, bath).unwrap();
    [litres, 53.0, 1163.0 * 6.0 * area / 80.0 * std::f64::consts::PI * 0.007 * 0.007 * 3.0, 0.0, 1.0]
}
/// One extract fan for both groups, with ducts of the class `ducts`: high and normal flow of each terminal, and the powers of the fan.
fn extraction(ducts: f64, homes: usize, terminals: [&[(f64, f64)]; 2], fan: [f64; 2]) -> Vec<f64> {
    let side = |k: usize| joined(&[&[k as f64, ducts, 0.0, 0.0], &listed(&(0..homes).flat_map(|_| terminals[k].iter().map(|(high, normal)| vec![*high, 0.0, *normal, 1.0, 0.0, 1.15, 0.0, 0.0])).collect::<Vec<_>>())]);
    joined(&[&[0.0, 0.0, 0.0, 2.0], &side(0), &side(1), &fan, &[0.0]])
}

/// The block with its one boiler: `more` stands between the generations and the panels, lifts and car parks.
fn block(s: &mut Site, more: &[f64]) -> Vec<f64> {
    block_with(s, &block_boiler(), more)
}
/// The same with this heater.
fn block_with(s: &mut Site, heater: &[f64], more: &[f64]) -> Vec<f64> {
    let t = s.desk.timetables(&std::fs::read_to_string(format!("{BUILDINGS}/{BLOCK}-timetables.json")).unwrap()).unwrap();
    let j = read(&format!("{BUILDINGS}/{BLOCK}-house.json"));
    let house = j.get("house").unwrap();
    let adults = schedule::adult_equivalents_of_flats(&Default::default(), 480.0, 8.0);
    let groups: Vec<Vec<f64>> = (0..2)
        .map(|i| {
            let g = &list(&j, "groups")[i];
            let area = num(g.get("house").unwrap(), "A_gr");
            let (inlets, flow, rest, metres) = [([360.0, 180.0], 0.8, 0.04, 100.0), ([240.0, 120.0], 0.5, 0.025, 70.0)][i];
            joined(&[
                &rooms(house, g, s, i == 0, inlets, adults * area / 480.0, 0.4),
                &[0.0, 0.0],
                // Water of 55 and 45 °C that follows the weather, with a flow that changes and no pump.
                &[2.0, 2.0, 0.0, 55.0, 45.0, 10.0, 20.0, 15.0, -9.5, flow, rest, 0.0, metres, 0.25, 0.0, 0.0, 1.0],
                &hot_water(area, 4.0, [Bath::Standard, Bath::Showers][i]),
                &[0.0, 0.0],
            ])
        })
        .collect();
    let fan = extraction(3.0, 4, [&[(105.0, 45.0), (30.0, 30.0), (15.0, 15.0)], &[(90.0, 45.0), (30.0, 15.0)]], [90.0, 140.0]);
    joined(&[&[VERSION, 1.0, 2.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&groups), &[1.0], &fan, &[1.0], &block_generation([0.0, 1.0], heater), &[0.0], more, &[1.0, 461.713945039, 1250.0, 713.80392007, 1250.0]])
}

/// `block-of-flats-with-a-shared-boiler.json`, calculation Th-C: a gas boiler that heats two groups and their tank, a loop, a lift, and the light of the halls.
#[test]
fn the_block_of_flats() {
    let mut s = site();
    let adults = schedule::adult_equivalents_of_flats(&Default::default(), 480.0, 8.0);
    let v = block(&mut s, &[1.0, 1.0, 630.0, 1.0, 8.4, 3.0, 0.0, 0.0, 0.0, 1.0, 0.0, adults, 630.0, 0.0, 0.0]);
    let a = s.run(&v);
    println!("block of flats: {a:?}");
    timed("block of flats", || drop(s.run(&v)));
    let j = read(&format!("{BUILDINGS}/{BLOCK}.json"));
    let d = j.get("calculations").unwrap().get("Th-C").unwrap();
    let year = d.get("year").unwrap().get("cep-of-a-building@building").unwrap();
    let checks = |k: &str| num(d.get("checks").unwrap(), k);
    let by = 1e-8;
    near(a[0], per_year(year, "Cep"), by);
    near(a[1], per_year(year, "Cepnr"), by);
    assert_eq!(a[2], 480.0);
    let parts: Vec<f64> = list(year, "O_Cef_imp").iter().map(|x| x.num().unwrap()).collect();
    // The order there: heating, cooling, hot water, light, fans, distribution, lifts, appliances, then the gas.
    for k in 0..8 {
        near(a[3 + k], parts[k], by);
        assert_eq!(a[3 + k], a[11 + k]);
    }
    near(a[19], parts[8], by);
    near(a[20], parts[9], by);
    near(a[25], per_year(year, "Cef_imp_fr"), by);
    let (groups, generation, rest) = (&a[28..42], &a[42..52], &a[52..]);
    near(groups[0], 0.534284084969, by);
    near(groups[7], 1.73993179164, by);
    // Each group may be heated while the boiler runs.
    assert_eq!([groups[1], groups[8], generation[7]], [checks("heating season of the boiler"); 3]);
    for (x, k) in generation.iter().zip(["heating asked of the boiler, kWh", "heating given by the boiler, kWh", "hot water asked of the tank, kWh", "hot water given by the tank, kWh"]) {
        near(*x, checks(k), by);
    }
    assert_eq!([generation[5], generation[6]], [checks("hours with hot water missing"), checks("hours of a restart that do not count")]);
    near(generation[8], checks("losses of the tank, kWh"), by);
    near(rest[3], checks("electricity of the halls, kWh"), by);
    near(rest[4], checks("electricity of the lift, kWh"), by);
}

/// Two blocks of flats on one boiler for the rooms and the tank, a zone each: the rooms of the two groups of the block above. `twins`: the first one twice. `metres`: of all pipes for the heating, as a part of what they are there.
/// `more`: from the lists of lifts and of car parks to the panels. `buildings`: what stands behind the empty lists of 8 to 14.
fn two_blocks(s: &mut Site, twins: bool, metres: f64, inside: f64, more: &[f64], buildings: &[f64]) -> Vec<f64> {
    let t = s.desk.timetables(&std::fs::read_to_string(format!("{BUILDINGS}/{BLOCK}-timetables.json")).unwrap()).unwrap();
    let j = read(&format!("{BUILDINGS}/{BLOCK}-house.json"));
    let house = j.get("house").unwrap();
    let zones: Vec<Vec<f64>> = [0, !twins as usize]
        .into_iter()
        .map(|i| {
            let g = &list(&j, "groups")[i];
            let area = num(g.get("house").unwrap(), "A_gr");
            let adults = schedule::adult_equivalents_of_flats(&Default::default(), area, 4.0);
            let group = joined(&[
                &rooms(house, g, s, i == 0, [360.0, 180.0], adults, 0.4),
                &[0.0, 0.0],
                &[2.0, 2.0, 0.0, 55.0, 45.0, 10.0, 20.0, 15.0, -9.5, 0.8, 0.04, 0.0, 100.0 * metres, 0.25, 0.0, 0.0, 1.0],
                &hot_water(area, 4.0, Bath::Standard),
                &[0.0, 0.0],
            ]);
            let outlets = listed(&(0..4).flat_map(|_| [(105.0, 45.0), (30.0, 30.0)]).map(|(high, normal)| vec![high, 0.0, normal, 1.0, 0.0, 1.15, 0.0, 0.0]).collect::<Vec<_>>());
            joined(&[&[2.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&[group]), &[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 3.0, 0.0, 0.0], &outlets, &[45.0, 70.0, 0.0]])
        })
        .collect();
    let mut generation = block_generation([inside, 1.0], &block_boiler());
    // Metres of the shared pipes for the heating.
    generation[6] *= metres;
    generation[8] *= metres;
    joined(&[&[VERSION], &listed(&zones), &[1.0], &generation, &[0.0], more, &[1.0, 461.713945039, 1250.0, 713.80392007, 1250.0], &if buildings.is_empty() { vec![] } else { joined(&[&[0.0; 7], buildings]) }])
}
/// The 28 numbers of each building, with nothing asked for the hours.
fn by_building(a: &[f64], n: usize) -> Vec<&[f64]> {
    a[a.len() - 28 * n..].chunks(28).collect()
}
/// A year of the building is the mean of its parts by reference area: 1 to 5 of the answer.
fn parts_make_the_whole(a: &[f64], n: usize) {
    let parts = by_building(a, n);
    near(parts.iter().map(|p| p[2]).sum(), a[2], 1e-12);
    // The place of each number in the answer for all.
    let all = [0, 1].into_iter().chain([25]).chain(3..25).chain([26, 27]);
    for (k, place) in [0, 1].into_iter().chain(3..28).zip(all) {
        near(parts.iter().map(|p| p[k] * p[2]).sum::<f64>() / a[2], a[place], 1e-9);
    }
}
const NOTHING_MORE: [f64; 3] = [0.0; 3];

/// One building says the same as the input without buildings, bit by bit, and its own numbers are those of all.
#[test]
fn one_building_among_several() {
    let mut s = site();
    let v = two_blocks(&mut s, false, 1.0, 1.0, &NOTHING_MORE, &[]);
    let alone = s.run(&v);
    let v = two_blocks(&mut s, false, 1.0, 1.0, &NOTHING_MORE, &[2.0, 0.0, 0.0, 0.0, 0.0]);
    let one = s.run(&v);
    assert_eq!(alone[..], one[..alone.len()]);
    assert_eq!(one.len(), alone.len() + 28);
    parts_make_the_whole(&one, 1);
}

/// Two equal buildings on a boiler outside both have the same Cep, that of all. With the boiler in the first one its losses only warm that one, which then asks for less (Eqs. 988 and 989).
#[test]
fn two_equal_buildings() {
    let mut s = site();
    let v = two_blocks(&mut s, true, 1.0, 0.0, &NOTHING_MORE, &[2.0, 0.0, 1.0, 0.0, 0.0, 0.0]);
    let a = s.run(&v);
    parts_make_the_whole(&a, 2);
    let parts = by_building(&a, 2);
    // The lump sums are those of two different summers, 2.3 kWh of primary energy for 1 kWh.
    let without = |p: &[f64]| p[0] - 2.3 * p[3];
    near(without(parts[0]), without(parts[1]), 1e-9);
    near(parts[0][20], a[19], 1e-9);
    let v = two_blocks(&mut s, true, 1.0, 1.0, &NOTHING_MORE, &[2.0, 0.0, 1.0, 0.0, 0.0, 0.0]);
    let warmed = s.run(&v);
    parts_make_the_whole(&warmed, 2);
    let [here, there] = by_building(&warmed, 2)[..] else { panic!() };
    assert!(here[20] < there[20] - 1.0, "gas for heating {} and {}", here[20], there[20]);
}

/// Two unequal buildings, worked out beside the engine from the hours. Heating pipes without a length lose nothing, so that the gas for the rooms follows what the rooms ask, and the floor area in an hour in which none does.
/// The first building has panels that make more than it can use. It then imports nothing, and passes nothing on. A car park for both goes by reference area, and a lift to the second.
#[test]
fn two_unequal_buildings() {
    let mut s = site();
    // A lift for the second zone, a car park inside for homes without fans, and no panels on the plot.
    let more = joined(&[&[1.0, 1.0, 630.0, 1.0, 8.4, 3.0, 0.0, 0.0, 0.0, 1.0, 1.0, 8.0, 630.0], &[1.0, 2.0, 1.0, 10.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0], &[0.0]]);
    let panels = [vec![1.0], vec![50000.0; 8760], vec![0.0]].concat();
    let v = two_blocks(&mut s, false, 0.0, 0.0, &more, &joined(&[&[2.0, 0.0, 1.0, 0.0, 2.0, 0.0, 1.0], &panels]));
    let a = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
    let hours = a.len() - 8760 * (16 + 2 * 6);
    let (a, hours) = a.split_at(hours);
    parts_make_the_whole(a, 2);
    let [first, second] = by_building(a, 2)[..] else { panic!() };
    let all = &hours[..8760 * 16];
    let group = |k: usize, i: usize| hours[8760 * (16 + 6 * k) + 6 * i + 2];
    let areas = [first[2], second[2]];
    let mut gas = 0.0;
    for i in 0..8760 {
        let (one, two) = (group(0, i), group(1, i));
        gas += all[16 * i + 8] * if one + two > 0.0 { one / (one + two) } else { areas[0] / (areas[0] + areas[1]) };
    }
    near(first[20] * areas[0] * 1000.0, gas, 1e-9);
    // Imports of the first are nothing, and those of the second all that it uses.
    assert!(first[12..20].iter().all(|x| x.abs() < 1e-12));
    assert_eq!(second[4..12], second[12..20]);
    near(first[26] * areas[0], 50.0 * 8760.0, 1e-12);
    near(first[27], first[4..12].iter().sum(), 1e-9);
    assert_eq!([first[10], second[26], second[27]], [0.0; 3]);
    let checks = &a[a.len() - 2 * 28 - 2 - 5..];
    near(second[10] * areas[1], checks[2], 1e-9);
    // The same car park for the second building alone moves only its light.
    let v = two_blocks(&mut s, false, 0.0, 0.0, &more, &joined(&[&[2.0, 0.0, 1.0, 0.0, 1.0, 1.0], &panels]));
    let b = s.run(&v);
    let moved = by_building(&b, 2)[1][7] - second[7];
    near(moved * areas[1], checks[3] * areas[0] / (areas[0] + areas[1]), 1e-8);

    let refused = |s: &mut Site, more: &[f64], why: &str| {
        let v = two_blocks(s, false, 0.0, 0.0, &NOTHING_MORE, more);
        s.refused(&v, why);
    };
    refused(&mut s, &[1.0, 0.0, 0.0, 0.0], "every zone needs its building");
    refused(&mut s, &[2.0, 1.0, 1.0, 0.0, 0.0, 0.0], "a building without a zone");
}

/// The part of one home in the light of a car park inside, which burns all year: 0.25 W more are 0.25 W · 8760 h, and below 0 W is refused. The same for fans that do not follow the traffic.
#[test]
fn the_light_of_a_part_of_a_car_park() {
    let mut s = site();
    let park = |light: f64| [0.0, 1.0, 2.0, 1.0, 1.0, 1.0, light, 1.0, 0.0, 0.0, 0.0, 0.0];
    let [some, more] = [0.25, 0.5].map(|light| {
        let v = block(&mut s, &park(light));
        s.run(&v)
    });
    near((more[6] - some[6]) * more[2], 0.25 * 8.76, 1e-9);
    // Detection in the last hour of every day: a fifth of the light, so 0.8 · 1 W less for 365 hours.
    let [until_23, until_24] = [23.0, 24.0].map(|end| {
        let v = block(&mut s, &[0.0, 1.0, 2.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 20.0, end, 1.0, 20.0, end, 0.0, 0.0]);
        s.run(&v)
    });
    near((until_23[6] - until_24[6]) * until_24[2], 0.8 * 0.365, 1e-9);
    // The fans follow no traffic, and count as ventilation.
    let [some, more] = [0.25, 0.5].map(|fans| {
        let v = block(&mut s, &[0.0, 1.0, 2.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.0, 0.0, 2.0, fans, 0.0, 0.0]);
        s.run(&v)
    });
    near((more[7] - some[7]) * more[2], 0.25 * 8.76, 1e-9);
    let v = block(&mut s, &park(-0.25));
    s.refused(&v, "light above 0 W");
}

/// The rule NO_HALL_LIGHT in the same block, with a car park and with panels that make more than the building uses in the first 28 days, and then nothing.
/// The movement of its timetable adds up to 7.2 on a weekday and 6 on a day of the weekend, so to 48 in a week. The year has 52 weeks, of which 5 with a factor of 0.7, and one Monday:
/// 50.5 x 48 + 7.2 = 2431.2. The light is 2.19 W/m2 times that. The panels gave the part of the first four weeks, 192, and the grid the rest.
#[test]
fn a_block_without_the_light_of_its_halls() {
    let mut s = site();
    let adults = schedule::adult_equivalents_of_flats(&Default::default(), 480.0, 8.0);
    let lift = [1.0, 1.0, 630.0, 1.0, 8.4, 3.0, 0.0, 0.0, 0.0, 1.0, 0.0, adults, 630.0];
    // Ten places inside for homes, with 75 W each, no detection and no fans.
    let park = [1.0, 2.0, 1.0, 10.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0];
    let panels: Vec<f64> = (0..8760).map(|i| if i < 28 * 24 { 1e6 } else { 0.0 }).collect();
    let v = block(&mut s, &joined(&[&lift, &park, &[1.0], &panels]));
    let a = s.run(&v);
    s.rules = s.desk.rules("specification,NO_HALL_LIGHT").unwrap();
    let b = s.run(&v);
    println!("light of the halls: {:?} {:?}", &a[52..], &b[52..]);
    let (all, first) = (2.19 * 2431.2 / 1000.0, 2.19 * 192.0 / 1000.0);
    // The Cep and the Cep,nr, the light as used and as bought, what the panels cover, and the kWh of the halls.
    for (k, step) in [(0, 2.3 * (all - first)), (1, 2.3 * (all - first)), (6, all), (14, all - first), (27, first), (55, all * 480.0)] {
        near(a[k] - b[k], step, 1e-8);
    }
    assert_eq!(b[55], 0.0);
    // The lift, the light of the car park, and everything else.
    assert!(b[56] > 0.0 && b[57] > 0.0);
    for k in (0..a.len()).filter(|k| ![0, 1, 6, 14, 27, 55].contains(k)) {
        near(b[k], a[k], 1e-9);
    }
}

/// The same with a pellet boiler with the default values, by the program of the specification (`other_energy.py`). The efficiencies of Table 118 (p. 701) for 40 kW: (91 + 2 log 40) / 1.08 and (88 + 2 log 40) / 1.08,
/// the loss at rest 140 · 40^0.72 W, and 74 W with 10.5 W for each kW of Table 119.
#[test]
fn flats_on_wood() {
    let mut s = site();
    let adults = schedule::adult_equivalents_of_flats(&Default::default(), 480.0, 8.0);
    let given = |s: &mut Site, numbers: [f64; 7]| {
        let mut v = block_with(s, &joined(&[&[40000.0, 5.0, 1.0, 3.0, 40.0], &numbers, &[1.0]]), &[1.0, 1.0, 630.0, 1.0, 8.4, 3.0, 0.0, 0.0, 0.0, 1.0, 0.0, adults, 630.0, 0.0, 0.0]);
        let n = v.len();
        (v[n - 4], v[n - 2]) = (500.0, 500.0);
        v
    };
    let v = given(&mut s, [-1.0; 7]);
    let a = s.run(&v);
    println!("on wood: {a:?}");
    let log = 40f64.log10();
    let known = given(&mut s, [12.0, (91.0 + 2.0 * log) / 1.08, (88.0 + 2.0 * log) / 1.08, 140.0 * 40f64.powf(0.72), 20.0, 74.0 + 10.5 * 40.0, 74.0 + 10.5 * 12.0]);
    let known = s.run(&known);
    for (x, y) in a.iter().zip(&known) {
        near(*x, *y, 1e-10);
    }
    let found = other("flats-on-wood");
    let year = found.get("year").unwrap().get("cep-of-a-building@building").unwrap();
    near(a[0], per_year(year, "Cep"), 1e-8);
    near(a[1], per_year(year, "Cepnr"), 1e-8);
    let parts: Vec<f64> = list(year, "O_Cef_imp").iter().map(|x| x.num().unwrap()).collect();
    for k in 0..8 {
        near(a[3 + k], parts[k], 1e-8);
    }
    // Wood for the rooms stands with the other energies, that for the hot water at the end, and neither counts in the Cep,nr.
    near(a[21], parts[8], 1e-8);
    near(*a.last().unwrap(), parts[9], 1e-8);
    assert_eq!([a[19], a[20]], [0.0; 2]);
    near(a[0] - a[1], parts[8] + parts[9], 1e-8);
    // By WOOD_BOILER_IN_USE_OF_2012 only the wood changes.
    s.rules = s.desk.rules("specification,WOOD_BOILER_IN_USE_OF_2012=closest").unwrap();
    let b = s.run(&v);
    println!("on wood, in use as in 2012: {} and {} for {} and {}", b[21], b.last().unwrap(), a[21], a.last().unwrap());
    assert!(b[21] != a[21] && b.last() != a.last());
    near(b[1], a[1], 1e-12);
}

/// `flats-on-a-heat-network` of `other-energy.json`: two substations of 8 kW in place of the boiler.
#[test]
fn flats_on_a_heat_network() {
    let mut s = site();
    let adults = schedule::adult_equivalents_of_flats(&Default::default(), 480.0, 8.0);
    let mut v = block_with(&mut s, &[16000.0, 3.0, 0.0, 2.0, 8.0, 2.0, 0.4], &[1.0, 1.0, 630.0, 1.0, 8.4, 3.0, 0.0, 0.0, 0.0, 1.0, 0.0, adults, 630.0, 0.0, 0.0]);
    let n = v.len();
    (v[n - 4], v[n - 2]) = (500.0, 500.0);
    let a = s.run(&v);
    println!("on a heat network: {a:?}");
    let found = other("flats-on-a-heat-network");
    let year = found.get("year").unwrap().get("cep-of-a-building@building").unwrap();
    near(a[0], per_year(year, "Cep"), 1e-8);
    near(a[1], per_year(year, "Cepnr"), 1e-8);
    let parts: Vec<f64> = list(year, "O_Cef_imp").iter().map(|x| x.num().unwrap()).collect();
    for k in 0..8 {
        near(a[3 + k], parts[k], 1e-8);
    }
    near(a[22], parts[8], 1e-8);
    near(a[23], parts[9], 1e-8);
    let checks = found.get("checks").unwrap();
    near((a[22] + a[23]) * 480.0, num(checks, "heat of the network, kWh"), 1e-8);
    assert_eq!([a[47], a[48]], [num(checks, "hours with hot water missing"), num(checks, "hours of a restart that do not count")]);
}

/// The flats of `year/house-flats.json`: two heat pumps in turn, of which the first also warms the tank.
fn flats(s: &mut Site) -> Vec<f64> {
    let j = read("../../spec/year/house-flats.json");
    let t = s.desk.timetables(&std::fs::read_to_string("../../spec/year/scenarios.json").unwrap()).unwrap();
    let Json::Obj(mut house) = read("../../spec/year/house.json").get("house").unwrap().clone() else { panic!() };
    house.iter_mut().find(|(k, _)| k == "h_zone").unwrap().1 = Json::Num(5.0);
    let house = Json::Obj(house);
    let adults = schedule::adult_equivalents_of_flats(&Default::default(), 200.0, 4.0);
    let groups: Vec<Vec<f64>> = (0..2)
        .map(|i| {
            let area = [120.0, 80.0][i];
            joined(&[
                &rooms(&house, &list(&j, "groups")[i], s, i == 0, [[180.0, 90.0], [90.0, 45.0]][i], adults * area / 200.0, 1.8),
                &[0.0, 0.0],
                &[&[2.0, 2.0, 2.0, 50.0, 42.0, 8.0, 20.0, 15.0, -9.5, 0.6, 0.05, 25.0, 60.0, 0.25, 0.0, 0.0, 1.0], &[2.0, 2.0, 0.0, 45.0, 38.0, 7.0, 20.0, 15.0, -9.5, 0.4, 0.03, 0.0, 40.0, 0.25, 0.0, 0.0, 1.0]][i][..],
                &hot_water(area, 2.0, [Bath::Standard, Bath::Showers][i]),
                &[0.0, 0.0],
            ])
        })
        .collect();
    let fan = extraction(3.0, 2, [&[(105.0, 45.0), (30.0, 30.0), (15.0, 15.0)], &[(90.0, 45.0), (30.0, 15.0)]], [35.0, 60.0]);
    let (machine, water) = heat_pump(2);
    let machine = joined(&[&[6900.0, 2.0], &machine]);
    let generation = joined(&[
        &[1.0, 1.0],
        &[1.0, 2.0, 0.0, 1.0, 12.0, 0.25, 10.0, 0.2, 1.0, 2.0, 45.0, 1.0, 1.0, 0.0, 0.0],
        &[1.0, 2.0, 0.0, 1.0, 1.0, 0.2, 16.0, 10.0, 1.0, 20.0, 0.0, 0.0],
        &[2.0, 400.0, 2.2, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.3, 2400.0],
        &water,
        &[1.0, 2.0],
        &machine,
        &machine,
    ]);
    joined(&[&[VERSION, 1.0, 2.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&groups), &[1.0], &fan, &[1.0], &generation, &[0.0, 0.0, 0.0, 0.0, 1.0, 504.76, 1250.0, 825.09, 1250.0]])
}

/// `flats` of `year/expected-homes.json`: the whole year. Nobody walks through its halls: their light is 0.
#[test]
fn flats_with_two_heat_pumps() {
    let mut s = site();
    let v = flats(&mut s);
    let a = s.run(&v);
    println!("flats: {a:?}");
    let j = read("../../spec/year/expected-homes.json");
    let year = j.get("runs").unwrap().get("flats").unwrap().get("year").unwrap();
    for (at, k) in [(0, "Cep"), (1, "Cepnr"), (3, "Cef_imp_ch"), (5, "Cef_imp_ecs"), (6, "Cef_imp_ecl"), (7, "Cef_imp_auxvent"), (8, "Cef_imp_auxdist"), (10, "Cef_imp_mobilier"), (25, "Cef_imp_fr")] {
        near(a[at], per_year(year, k), 1e-8);
    }
}

/// The numbers of the house of `year/house.json`.
const HOUSE: Numbers = Numbers {
    area: 100.0, reference: 100.0, volume: 250.0, adults: f64::NAN, q4: 0.5, flows: [0.0; 2], u: [1.3, 1.0], u_roof: [1.6, 1.2],
    factors: [0.42, 0.05, 0.0, 0.6, 0.0, 0.01, 0.04, 0.0, 0.0, 0.0], shutter: [1.0, 1.0, 1.0], opens: 0.4, noise: 0.0,
};
/// A house, with the thickness of its floors and the height between its highest and its lowest opening, with one extract fan of these two powers and equipment of its own: `emitter`, the equipment and what cools, and `beside`, the last list of the building.
fn house_with(s: &Site, file: &str, numbers: Numbers, heights: [f64; 2], air: ([f64; 2], Vec<Vec<f64>>, [f64; 2]), emitter: &[f64; 6], own: &[f64], beside: &[f64]) -> Vec<f64> {
    house_of(s, file, numbers, heights, air, emitter, &joined(&[&[1.0, 1.0], own, &[0.0, 0.0]]), &joined(&[&[0.0; 6], beside]))
}
/// The same with items 3 to 9 of its group, and with 8 and what follows of the building.
fn house_of(s: &Site, file: &str, numbers: Numbers, heights: [f64; 2], air: ([f64; 2], Vec<Vec<f64>>, [f64; 2]), emitter: &[f64; 6], served: &[f64], last: &[f64]) -> Vec<f64> {
    let j = read(file);
    let mut part = common::part(j.get("house").unwrap(), &j, s.moisture, &Numbers { adults: schedule::adult_equivalents(&Default::default(), numbers.area, 1.0), ..numbers });
    part[15..17].fill(thbce::openings::draught_height(&Default::default(), true, heights[1]));
    let (inlets, outlets, fan) = air;
    joined(&[
        &[VERSION, 1.0, 1.0, 0.0, 1.0, 0.0, 100.0, heights[0], 1.0],
        &[0.0, 1.0], &inlets, &[20.0, 100.0, 1.0], &part, emitter, &[0.0, -9.5], served,
        &[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 3.0, 0.0, 0.0], &listed(&outlets), &fan, &[0.0],
        // No generation, lift, car park or panels, and the climate zone with a DH.
        &[0.0; 5], &[1.0, 500.0, 1250.0],
        last,
    ])
}

/// Two kinds of water heater on the stale air of one home with split units (`other-energy.json`). Three equal ones of the second kind serve four of its six small dwellings.
#[test]
fn a_home_with_two_kinds_of_water_heater() {
    let mut s = site();
    let (emitter, first, second) = two_kinds_of_water_heater();
    let own = joined(&[&[1.0], &first, &[1.0, 0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 0.0, 1.0], &split_unit()[1]]);
    let outlets = [(120.0, 45.0), (30.0, 30.0), (15.0, 15.0)].map(|(high, normal)| vec![high, 0.0, normal, 1.0, 0.0, 1.15, 0.0, 0.0]).to_vec();
    let v = house_with(&s, "../../spec/year/house.json", HOUSE, [0.3, 2.0], ([120.0, 60.0], outlets, [15.0, 25.0]), &emitter, &own, &joined(&[&[1.0], &second]));
    let a = s.run(&v);
    println!("two kinds of water heater: {a:?}");
    timed("two kinds of water heater", || drop(s.run(&v)));
    let j = other("two-kinds-of-water-heater");
    same_uses(&a, j.get("year").unwrap().get("cep-of-a-building@building").unwrap());
    let checks = |k: &str| num(j.get("checks").unwrap(), k);
    assert_eq!(a[29], checks("hours in which heating may run"));
    // The kind that has the most of them.
    assert_eq!(a[32], checks("hours with hot water missing").max(checks("hours with hot water missing, the second kind")));
    // Plants on its roof, with a season of no hour and with leaves from April to September, which take the sunlight from the rooms. The factor of the adaptive comfort period has no part in it.
    assert_eq!(s.run(&common::planted_roof(&v, [0.0, 9.0, 3000.0, 3000.0])), a);
    let green = s.run(&common::planted_roof(&v, [0.0, 9.0, 2161.0, 6553.0]));
    println!("with plants on its roof: {green:?}");
    assert!(green[3] > a[3]);
    assert_eq!(s.run(&common::planted_roof(&v, [0.0, 0.0, 2161.0, 6553.0])), green);
    s.refused(&common::planted_roof(&v, [0.0, 0.0, 2161.0, 8761.0]), "PLANTED_WALL");
}

const SPLIT_COLD: [f64; 9] = [1.0, 0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 0.0, 1.0];
/// The air of `year/house.json`: its inlets, outlets and fan.
fn known_air() -> ([f64; 2], Vec<Vec<f64>>, [f64; 2]) {
    let outlets = [(120.0, 45.0), (30.0, 30.0), (15.0, 15.0)].map(|(high, normal)| vec![high, 0.0, normal, 1.0, 0.0, 1.15, 0.0, 0.0]).to_vec();
    ([120.0, 60.0], outlets, [15.0, 25.0])
}

/// The outdoor unit of a home with split units also warms its tank: hot water first, then cold, then heat in what is left of the hour. Electric heaters beside it heat the rooms that it does not reach (`other-energy.json`).
#[test]
fn one_machine_for_the_air_and_the_tank() {
    let mut s = site();
    let home = |s: &Site, (emitter, own): ([f64; 6], Vec<f64>), cold: &[f64]| house_with(s, "../../spec/year/house.json", HOUSE, [0.3, 2.0], known_air(), &emitter, &joined(&[&[1.0], &own, cold]), &[0.0]);
    let cold = joined(&[&SPLIT_COLD, &split_unit()[1]]);
    let v = home(&s, one_machine_for_air_and_water(None), &cold);
    let a = s.run(&v);
    println!("one machine for air and water: {a:?}");
    timed("one machine for air and water", || drop(s.run(&v)));
    let j = other("one-machine-for-air-and-water");
    same_uses(&a, j.get("year").unwrap().get("cep-of-a-building@building").unwrap());
    let checks = |k: &str| num(j.get("checks").unwrap(), k);
    assert_eq!([a[29], a[32]], [checks("hours in which heating may run"), checks("hours with hot water missing")]);

    // The power at rest for the whole hour beside hot water: more for heating and cooling, by at most the 12 W of the machine in every hour, and nothing else.
    s.rules = s.desk.rules("specification,heat-pump-in-an-hour.power-at-rest-beside-hot-water=whole-hour").unwrap();
    let whole = s.run(&v);
    assert!(whole[3] > a[3] && whole[4] > a[4] && whole[3] + whole[4] < a[3] + a[4] + 0.012 * 8760.0 / 100.0 / 4.0, "{whole:?}");
    assert_eq!(whole[5..11], a[5..11]);

    // Without hot water, and with a tank that loses nothing, it is the machine for the air of several groups, here of one. Only the heater of a cascade does not count in a restart, and a tank makes one (p. 673).
    s.rules = s.desk.rules("specification,heat-of-several-heaters.only-heater-in-a-restart=not-for-a-single-heater").unwrap();
    let warm = joined(&[&[4.0], &split_unit()[0]]);
    let (emitter, mut own) = one_machine_for_air_and_water(Some(&warm));
    own[1..3].fill(0.0);
    own[4] = 0.0;
    own[11] = 0.0;
    let dry = s.run(&home(&s, (emitter, own), &cold));
    let served = joined(&[&[3.0, 1.0, 1.0, 0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0, 0.0, 0.0, 0.0, 2.0], &SPLIT_COLD[1..8]]);
    let machine = joined(&[&[1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0], &split_unit()[0], &[1.0], &split_unit()[1]]);
    let other = s.run(&house_of(&s, "../../spec/year/house.json", HOUSE, [0.3, 2.0], known_air(), &emitter, &served, &machine));
    println!("without hot water: {:?} {:?}", &dry[..11], &other[..11]);
    near(dry[3], other[3], 1e-3);
    near(dry[4], other[4], 1e-9);
    // In the hours that are in neither season it rests for the hot water.
    println!("rest {} hours", dry[5] * 100.0 / 0.012);

    // With hardly any heat for the rooms, no cooling and a tank outdoors it is a water heater of its own, if the compressor only knows full power and its starts cost nothing. The power at rest is with the heating in its season, and
    // with the hot water otherwise.
    let mut pump = split_unit()[0].clone();
    pump[51..54].copy_from_slice(&[1e12, 1.0, 1.0]);
    let hardly = joined(&[&[5.0, 2.0, 1e-9, 2.0], &pump, &[1.0 - 1e-9, 0.0, 9000.0]]);
    let (emitter, mut own) = one_machine_for_air_and_water(Some(&hardly));
    own[7..9].copy_from_slice(&[0.0, 1.0]);
    let both = s.run(&home(&s, (emitter, own.clone()), &[0.0]));
    // The same tank and exchanger, no stale air, and the table and the limits for hot water with the numbers for part load.
    own[9] = 1.0;
    let table = own[22..92].to_vec();
    let alone = joined(&[&own[..22], &[0.0], &table, &pump[50..54], &[1.0, -15.0, 63.0, 3.0, 9000.0]]);
    let alone = s.run(&home(&s, (emitter, alone), &[0.0]));
    println!("hardly any heating: {:?} {:?}", &both[..11], &alone[..11]);
    near(both[3] + both[5], alone[3] + alone[5], 1e-6);
    assert!(alone[5] - both[5] > 0.3);
    assert_eq!(both[32], alone[32]);

    // What is not open: a stove or a second machine beside it, a machine that is not the first, and none.
    let [stove, second] = [joined(&[&[1.0, 5000.0, 1.2, 0.0]]), joined(&[&[2.0], &split_unit()[0]])];
    for (heating, why) in [
        (joined(&[&[5.0, 2.0, 0.5, 2.0], &split_unit()[0], &[0.5], &stove]), "only electric ones"),
        (joined(&[&[5.0, 2.0, 0.5, 2.0], &split_unit()[0], &[0.5], &second]), "only electric ones"),
        (joined(&[&[5.0, 2.0, 0.5, 0.0, 1000.0, 0.5, 2.0], &split_unit()[0]]), "only electric ones"),
        (vec![3.0, 5000.0], "only electric ones"),
        (vec![0.0], "CEP-HEATER"),
    ] {
        let v = home(&s, one_machine_for_air_and_water(Some(&heating)), &[0.0]);
        s.refused(&v, why);
    }
}

/// Eqs. 1325 and 1326 (p. 819), by hand: a machine that is asked for cold and gives none, on a day with both seasons, rests in what the hot water left of the hour: (1 - Rat_Fonct_ECS) x Waux,0. Its limits forbid all cold here, and for hot
/// water it absorbs 900 W at every temperature, so that the electricity of the hot water over 900 is the share of the hour that it took. Once with equipment of the home itself, and once in a generation with pipes.
#[test]
fn a_machine_that_gives_no_cold_rests_after_the_hot_water() {
    let mut s = site();
    let flat = [[2.5; 35], [0.9; 35]].concat();
    let never = |mut cold: Vec<f64>| {
        let n = cold.len();
        cold[n - 3..].copy_from_slice(&[1.0, -50.0, 10.0]);
        cold
    };
    let [warm, cold] = split_unit();
    let (emitter, mut own) = one_machine_for_air_and_water(Some(&joined(&[&[4.0], &warm])));
    own[22..92].copy_from_slice(&flat);
    let home = house_with(&s, "../../spec/year/house.json", HOUSE, [0.3, 2.0], known_air(), &emitter, &joined(&[&[1.0], &own, &SPLIT_COLD, &never(cold)]), &[0.0]);
    let pump = heat_pump(3).0;
    let generation = reversible(&s, &joined(&[&[2.0], &pump]), &joined(&[&flat, &[1.0, -15.0, 63.0]]), 2.0, &joined(&[&[0.0], &never(that_cools())]), &[]);
    for (name, v, at_rest) in [("its own", home, warm[50]), ("a generation", generation, pump[50])] {
        // The other choice for the power at rest beside hot water has the whole hour only if the machine gives something.
        for whole in ["", ",heat-pump-in-an-hour.power-at-rest-beside-hot-water=whole-hour"] {
            let rules = s.desk.rules(&format!("specification,heat-pump-in-an-hour.rest-of-a-reversible-machine=heating-unless-it-gives-cold{whole}")).unwrap();
            let a = s.desk.building_cep(s.place, rules, &v, &[], true).unwrap();
            let hours = &a[a.len() - 8760 * (16 + 6)..];
            let (building, group) = hours.split_at(8760 * 16);
            let mut most = 0;
            for (x, g) in building.chunks(16).zip(group.chunks(6)) {
                // Both seasons, and a need of cold.
                if g[4] == 1.0 && g[5] == 1.0 && g[3] > 0.0 {
                    let by_water = x[2] / 900.0;
                    near(x[0], (1.0 - by_water) * at_rest, 1e-9);
                    assert_eq!(x[1], 0.0);
                    if by_water > 0.5 && by_water < 1.0 {
                        if most == 0 {
                            println!("{name}{whole}: hot water {} Wh, so {by_water} of the hour, and {} Wh at rest of {at_rest} W", x[2], x[0]);
                        }
                        most += 1;
                    }
                }
            }
            assert!(most > 0, "{name}: no hour in which hot water takes most of the time");
        }
    }
}

/// A heat pump warms the floor below, and electric heaters the rooms above (`other-energy.json`).
#[test]
fn a_house_with_a_warm_floor_and_electric_heaters() {
    let mut s = site();
    let (emitter, pump, heaters) = warm_floor_and_electric_heaters();
    let air = (FLOOR_AIR.0, vec![FLOOR_AIR.1.to_vec()], [12.0, 20.0]);
    // Nothing cools.
    let v = house_with(&s, &format!("{BUILDINGS}/{FLOOR}-house.json"), Numbers { area: 108.0, reference: 108.0, volume: 270.0, q4: 0.4, ..HOUSE }, [0.2, 4.9], air, &emitter, &joined(&[&[1.0], &pump, &[0.0]]), &joined(&[&[1.0], &heaters]));
    let mut a = s.run(&v);
    println!("warm floor and electric heaters: {a:?}");
    // The specification has the lump sum under the cooling.
    a[4] += a[25];
    let j = other("warm-floor-and-electric-heaters");
    same_uses(&a, j.get("year").unwrap().get("cep-of-a-building@building").unwrap());
    assert_eq!(a[29], num(j.get("checks").unwrap(), "hours in which heating may run"));
}

/// The rule ELECTRIC_TANK_ROOM_20C: around a tank with only an electric element it is 20 °C all year, and not the 23 °C of a generation without a season (p. 670).
/// It then loses 3 K more in every hour, W/K times 3 K times 8760 h, and the element gives that back.
/// That holds for a tank that stays as warm. So these have no hysteresis: with some, other hours heat them, and they are a little colder on average.
/// A tank that is warm enough at the start of an hour is heated in the next one. In that hour the 3 K cool it by at most W/K times 3 K / (1.163 Wh/K times its litres),
/// which is the margin of the step.
#[test]
fn an_electric_tank_in_a_room_at_20_degrees() {
    let mut s = site();
    let published = s.rules;
    let closest = s.desk.rules("specification,ELECTRIC_TANK_ROOM_20C").unwrap();
    let both = |s: &mut Site, v: &[f64]| [published, closest].map(|r| { s.rules = r; s.run(v) });
    // The rule holds from the first hour on: 2 W/K times 3 K more electricity for the water. What the tank lost before it stays that of 23 °C. It warms the rooms
    // in the first hour, so their heating is then as published. In the second hour it is less, by the losses of the first.
    let start = ["", ",ELECTRIC_TANK_ROOM_20C"].map(|x| s.desk.rules(&format!("specification,recovered-losses.before-the-first-hour=losses-of-the-tank{x}")).unwrap());
    let starts_as_published = |s: &mut Site, v: &[f64]| {
        let [a, b] = start.map(|r| {
            let year = s.desk.building_cep(s.place, r, v, &[], false).unwrap().len();
            // Heating and hot water of the building in the first hour, and heating in the second, Wh.
            let hours = s.desk.building_cep(s.place, r, v, &[], true).unwrap().split_off(year);
            [hours[0], hours[2], hours[thbce::flat_building_cep::LOOK_BUILDING]]
        });
        near(b[0], a[0], 1e-9);
        near(b[1] - a[1], 6.0, 1e-9);
        assert!(b[2] < a[2] - 1.0);
    };
    // 300 litres of 2 W/K inside or outside the heated volume, or no hot water, and electric radiators or no heating.
    let tank = |inside: f64| [0.0, 700.0, 700.0, 53.0, 6.0, 0.0, 1.0, inside, 1.0, 0.0, 300.0, 2.0, 0.0, 0.0, 1.0, 80.0, 55.0, 53.0, 0.0, 3000.0];
    let none = [0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0];
    let outlets = vec![vec![120.0, 0.0, 45.0, 1.0, 0.0, 1.15, 0.0, 0.0]];
    let home = |s: &Site, first: &[f64], beside: &[f64]| {
        house_with(s, "../../spec/year/house.json", HOUSE, [0.3, 2.0], ([120.0, 60.0], outlets.clone(), [15.0, 25.0]), &[0.7, 0.5, 0.2, 1.8, 0.0, 1.0], &joined(&[&[1.0], first, &[3.0, 9000.0, 0.0]]), beside)
    };
    // kWh for each m² of 100.
    let step = 2.0 * 3.0 * 8760.0 / 1000.0 / 100.0;
    let v = home(&s, &tank(1.0), &[0.0]);
    let first = both(&mut s, &v);
    near(first[1][5] - first[0][5], step, step * 2.0 / (1.163 * 300.0));
    starts_as_published(&mut s, &v);
    // The same tank in the list of equipment beside the first.
    let v = home(&s, &none, &joined(&[&[1.0, 0.0, 0.0, 1.0], &tank(1.0), &[0.0]]));
    let beside = both(&mut s, &v);
    near(beside[0][5], first[0][5], 1e-9);
    near(beside[1][5], first[1][5], 1e-9);
    starts_as_published(&mut s, &v);
    let v = home(&s, &tank(0.0), &[0.0]);
    let outside = both(&mut s, &v);
    assert_eq!(outside[0], outside[1]);
    // The same tank as a generation of the building, without pipes between the groups. The group then has 0 litres in its own equipment and only the pipes to its taps.
    for (inside, want) in [(1.0, &first), (0.0, &outside)] {
        let mut v = home(&s, &none, &[0.0]);
        let own = joined(&[&[1.0], &none, &[3.0, 9000.0, 0.0]]);
        let at = v.windows(own.len()).position(|x| x == own).unwrap();
        let generations = v.len() - 15;
        v.splice(generations..=generations, joined(&[&[1.0, inside, 1.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 8], &[0.0], &tank(inside)[10..], &[0.0, 0.0]]));
        v.splice(at + own.len()..at + own.len(), [700.0, 53.0, 6.0, 0.0, 1.0]);
        v[at - 1] = 0.0;
        let shared = both(&mut s, &v);
        near(shared[0][5], want[0][5], 1e-9);
        near(shared[1][5], want[1][5], 1e-9);
        if inside == 1.0 {
            starts_as_published(&mut s, &v);
        }
    }
    // The 15 litres of the office, by the W/K of `small_tank_and_radiators`.
    let ua = small_tank_and_radiators(480.0, 0.0, 2.0)[11];
    let mut v = work(&mut s, &read(&format!("{BUILDINGS}/{OFFICE}-house.json")), &office());
    let at = v.windows(4).position(|x| x == [15.0, ua, 0.0, 5.0]).unwrap();
    v[at + 3] = 0.0;
    let work = both(&mut s, &v);
    let step = ua * 3.0 * 8760.0 / 1000.0 / 480.0;
    near(work[1][5] - work[0][5], step, step * ua / (1.163 * 15.0));
    println!("electric tank at 20 degrees: {} of 0.5256 and {} of {step} kWh/m2", first[1][5] - first[0][5], work[1][5] - work[0][5]);
}

/// The site with the conventional scenarios.
fn conventional() -> Site {
    let mut s = site();
    s.desk = Desk::conventional().unwrap();
    (s.place, s.rules) = (s.desk.place(&weather()).unwrap(), s.desk.rules("specification").unwrap());
    s
}

/// The home of `year/house.json` without its equipment: inlets, rooms and emitter.
struct Rooms {
    inlets: Vec<f64>,
    part: Vec<f64>,
    emitter: Vec<f64>,
}
impl Rooms {
    fn of(s: &Site) -> Rooms {
        let j = read("../../spec/year/house-flats.json");
        let house = Json::Obj(match read("../../spec/year/house.json").get("house").unwrap().clone() { Json::Obj(l) => l, _ => panic!() });
        let all = rooms(&house, &list(&j, "groups")[0], s, false, [120.0, 60.0], 3.0, 1.8);
        // Air, inlets, rooms, and behind them the emitter with the clock.
        Rooms { inlets: all[1..7].to_vec(), part: all[7..all.len() - 8].to_vec(), emitter: all[all.len() - 8..all.len() - 2].to_vec() }
    }
    fn building(&self, s: &mut Site, behind: &[f64], generations: &[f64], panels: &[f64]) -> Vec<f64> {
        s.run(&self.layout(behind, generations, panels))
    }
    fn layout(&self, behind: &[f64], generations: &[f64], panels: &[f64]) -> Vec<f64> {
        joined(&[&[VERSION, 1.0, 1.0, 0.0, 1.0, 0.0, 100.0, 0.3, 1.0, 0.0], &self.inlets, &self.part, &self.emitter, &[0.0, -9.5], behind, &[0.0; 3], generations, &[0.0; 3], panels, &[1.0, 600.0, 1250.0]])
    }
    fn own(&self, s: &mut Site, own: &[f64]) -> Vec<f64> {
        self.building(s, &joined(&[&[1.0, 1.0, 1.0], own, &[0.0]]), &[0.0], &[0.0])
    }
    fn shared(&self, s: &mut Site, home: &OneHome) -> Vec<f64> {
        self.building(s, &joined(&[&[0.0, 0.0], &home.pipes, &home.taps]), &home.generation, &[0.0])
    }
}

/// The rules for the boiler of a home, each alone and then together, over a year: the same as equipment of the home and as a generation. The flue 4 is the fan with the lowest temperature of the water behind it: 30 °C is what holds without it, and cooler water saves gas.
#[test]
fn a_gas_boiler_with_the_rules_closest_to_official_results() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let home = home_with_a_boiler();
    let lowest = |at: f64| {
        let mut with = home_with_a_boiler();
        for list in [&mut with.own, &mut with.generation] {
            let boiler = list.windows(7).position(|x| x == &block_boiler()[2..9]).unwrap();
            list.splice(boiler + 8..boiler + 9, [4.0, at]);
        }
        with
    };
    let mut years = Vec::new();
    for rule in ["", ",BOILER_HEAT_BY_SERVICE=closest", ",BOILER_EFFICIENCY_IN_USE=closest", ",BOILER_HEAT_BY_SERVICE=closest,BOILER_EFFICIENCY_IN_USE=closest"] {
        s.rules = s.desk.rules(&format!("specification{rule}")).unwrap();
        for with in [&home, &lowest(30.0), &lowest(20.0)] {
            let (own, shared) = (rooms.own(&mut s, &with.own), rooms.shared(&mut s, with));
            println!("boiler{rule}: {:?}", &own[..11]);
            for (a, b) in own[..28].iter().zip(&shared) {
                near(*a, *b, 1e-9);
            }
            years.push(own);
        }
        let [none, same, cool] = &years[years.len() - 3..] else { unreachable!() };
        assert_eq!(none, same);
        assert!(if rule.contains("IN_USE") { cool[0] < none[0] } else { cool == none });
    }
    // What the boiler loses for hot water in the hours that also heat counts for 0.75 of it and not for 0.3, which saves gas.
    assert!(years[3][0] < years[0][0] && years[6][0] != years[0][0] && years[9][0] < years[6][0]);
}

/// The year of each second heater is the same as equipment of the home and as a generation.
#[test]
fn a_second_heater_in_two_ways() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let all = second_heaters().map(|(tank, backup)| {
        // The heat pump may warm the tank at night only, so that the second heater has work.
        let home = home_with(tank, &backup, |list| {
            let at = list.windows(3).position(|x| x == [200.0, 1.4, 0.0]).unwrap();
            list[at + 2] = 1.0;
        });
        let [own, shared] = [rooms.own(&mut s, &home.own), rooms.shared(&mut s, &home)];
        println!("{tank:?}: {:?}", &own[..28]);
        for (a, b) in own[..28].iter().zip(&shared) {
            near(*a, *b, 1e-9);
        }
        own
    });
    // The boiler burns gas for both uses, and then the hot water needs less electricity.
    for k in [1, 3] {
        assert!(all[k][19] > 0.0 && all[k][20] > 0.0 && all[k - 1][19] == 0.0 && all[k - 1][20] == 0.0);
        assert!(all[k][5] < all[k - 1][5] - 1.0);
    }
    // Electric heaters behind the heat pump cannot be the boiler of the tank.
    for (tank, backup) in [(1, 0), (3, 2)] {
        let of = second_heaters();
        let home = home_with(of[tank].0, &of[backup].1, |_| ());
        s.refused(&rooms.layout(&joined(&[&[0.0, 0.0], &home.pipes, &home.taps]), &home.generation, &[0.0]), "CEP-HEATER");
        s.refused(&rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &home.own, &[0.0]]), &[0.0], &[0.0]), "second heater is a boiler");
    }
}

/// `buffer` of `year/expected-homes.json`: a heat pump before a buffer tank, and an electric tank for the hot water. As equipment of the home and as two generations.
#[test]
fn a_home_with_a_buffer_tank() {
    let mut s = site();
    let (emitter, pipes) = ([0.7, 0.5, 0.2, 1.8, 0.0, 1.0], warm_circuit([50.0, 42.0, 8.0, 0.55], 1.0));
    let machine = heat_pump(2).0;
    let electric = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 2000.0];
    let end = [0.0, 0.0, 0.0, 0.0, 1.0, 480.65, 1250.0];
    let empty = home_in_parts(&s, &emitter, &[0.0, 0.0, 9e9], &[0.0], &[]);
    let at = empty.windows(3).position(|x| x == [0.0, 0.0, 9e9]).unwrap();
    let home = |own: Option<&[f64]>, generations: &[f64]| match own {
        // The group has its own equipment: its flag, its list, and no pipes to taps elsewhere.
        Some(own) => {
            let v = joined(&[&empty, generations, &end]);
            let taps = v[at + 3..at + 8].to_vec();
            joined(&[&v[..at], &[1.0, 1.0, 1.0, 0.0, taps[0]], &taps, &[1.0, 0.0, 0.0], &electric, own, &[0.0], &v[at + 8..]])
        }
        None => joined(&[&empty[..at + 2], &pipes, &empty[at + 3..], generations, &end]),
    };
    let own = |buffer: &[f64], backup: &[f64]| home(Some(&joined(&[&[7.0, 1.0, 1.0], &pipes, &[1.0, 0.0], &machine, backup, &[1.0, 1.0, 0.0], buffer])), &[0.0]);
    let shared = |buffer: &[f64], turns: f64, backup: &[f64]| home(None, &joined(&[
        &[2.0, 1.0, 0.0, 2.0], buffer, &[1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, turns, 1.0 + (backup.len() > 1) as u8 as f64, 6900.0, 2.0], &machine, &backup[1..],
        &[1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 0.0], &electric, &[0.0, 0.0],
    ]));
    let (mine, common) = (own(&common::BUFFER, &[0.0]), shared(&common::BUFFER, 1.0, &[0.0]));
    let [mut a, mut b] = [&mine, &common].map(|v| s.run(v));
    println!("home with a buffer tank: {a:?}\n{b:?}");
    timed("home with a buffer tank", || drop(s.run(&mine)));
    let year = read("../../spec/year/expected-homes.json").get("runs").unwrap().get("buffer").unwrap().get("year").unwrap().clone();
    // `tank-totals` of that year: hours in which its heat is asked in vain, and kWh that the tank loses.
    assert_eq!((b[39], b[41]), (1073.0, 904.0));
    near(b[43], 519.972, 1e-3);
    for a in [&mut a, &mut b] {
        // The specification has the lump sum under the cooling.
        a[4] += a[25];
        same_uses(a, &year);
    }

    // With an exchanger at the bottom, with 1 kW of electric heaters behind the tank, and with an element in it: the home and the generations say the same.
    let mut exchanger = common::BUFFER[..11].to_vec();
    exchanger.extend([1.0, 1.0, 0.3, 1200.0]);
    let mut element = exchanger.clone();
    element.splice(8..9, [1.0, 0.0, 5.0, 3.0, 3.0, 1000.0]);
    let mut year = |buffer: &[f64], backup: &[f64]| {
        let heaters = if backup.len() > 1 { vec![0.0, 1000.0, 0.0, backup[1]] } else { vec![0.0] };
        let [x, y] = [own(buffer, backup), shared(buffer, 1.0, &heaters)].map(|v| s.run(&v));
        println!("buffer {buffer:?}, backup {backup:?}: {:?}", &x[..11]);
        for (x, y) in x[..28].iter().zip(&y) {
            near(*x, *y, 1e-9);
        }
        x
    };
    let (by_exchanger, with_backup, with_element) = (year(&exchanger, &[0.0]), year(&common::BUFFER, &[1.0, 1000.0]), year(&element, &[0.0]));
    // The heat pump is less warm with a large exchanger than with pipes, and the backup also heats in the hours of a restart.
    assert!(by_exchanger[3] != a[3] && with_backup[3] > a[3] && with_element[3] > by_exchanger[3]);

    // What cannot be: a setpoint below the departure at design, a return above the zone of the draw, an element in a tank with pipes, a boiler in it, and a generation whose heaters do not take turns.
    let but = |k: usize, x: f64| {
        let mut b = common::BUFFER;
        b[k] = x;
        b
    };
    let mut pipes_and_element = element.clone();
    pipes_and_element.truncate(17);
    *pipes_and_element.last_mut().unwrap() = 0.0;
    for (buffer, text) in [(but(6, 49.0).to_vec(), "p. 1156"), (but(9, 0.0).to_vec(), "p. 1093"), (pipes_and_element, "p. 1098")] {
        s.refused(&own(&buffer, &[0.0]), text);
        s.refused(&shared(&buffer, 1.0, &[0.0]), text);
    }
    s.refused(&shared(&common::BUFFER, 0.0, &[0.0]), "take turns");
}

/// The heat pump that also makes the hot water, with its backup, before a buffer tank: as equipment of the home and as a generation.
#[test]
fn a_buffer_tank_beside_one_for_hot_water() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let plain = home_with_a_heat_pump();
    let with = common::home_with_a_buffer(&plain, &[(1.0, plain.pipes.clone())], Some(&common::BUFFER));
    let without = rooms.own(&mut s, &plain.own);
    let (own, shared) = (rooms.own(&mut s, &with.own), rooms.shared(&mut s, &with));
    println!("without a buffer tank {:?}\nwith {:?}", &without[..11], &own[..11]);
    for (a, b) in own[..28].iter().zip(&shared) {
        near(*a, *b, 1e-9);
    }
    // Warmer water for the heat pump and the losses of a second tank. The heat pump is in service for the rooms all year, but its 15 W at rest count with the hot water outside the heating season (p. 819), as without the buffer tank.
    assert!(own[3] > without[3] + 0.5);
    near(own[5], without[5], 0.02);
    // The other reading switches the buffer tank off outside the heating season. Then the hot water is as without it.
    s.rules = s.desk.rules("specification,tank-thermostat.days-without-hot-water=switched-off").unwrap();
    let (off, shared) = (rooms.own(&mut s, &with.own), rooms.shared(&mut s, &with));
    println!("switched off in summer {:?}", &off[..11]);
    for (a, b) in off[..28].iter().zip(&shared) {
        near(*a, *b, 1e-9);
    }
    assert!(without[3] < off[3] && off[3] < own[3]);
    near(off[5], without[5], 0.02);
}

/// An element of 500 W in the tank of a heat pump, for a half of it and for other parts (p. 1091): as equipment of the home and as a generation.
#[test]
fn an_element_for_a_part_of_the_tank_of_a_heat_pump() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let mut year = |second: &[f64]| {
        let home = common::home_with_a_second_heater(second);
        let (own, shared) = (rooms.own(&mut s, &home.own), rooms.shared(&mut s, &home));
        for (a, b) in own[..28].iter().zip(&shared) {
            near(*a, *b, 1e-9);
        }
        own
    };
    let half = year(&[1.0, 0.0, 2.0, 3.0, 3.0, 500.0]);
    let [same, small, large] = [0.5, 0.3, 0.7].map(|part| year(&[5.0, part, 0.0, 2.0, 3.0, 3.0, 500.0]));
    println!("hot water with an element for 30, 50 and 70 % of the tank: {} {} {}", small[5], half[5], large[5]);
    assert_eq!(same, half);
    // By day the element warms the part above it again after a draw. The larger that part, the more.
    assert!(small[5] < half[5] && half[5] < large[5]);
    let home = common::home_with_a_second_heater(&[5.0, 1.0, 0.0, 2.0, 3.0, 3.0, 500.0]);
    let v = rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &home.own, &[0.0]]), &[0.0], &[0.0]);
    s.refused(&v, "more than nothing of it and less than all");
}

/// A heat pump that heats, cools and makes hot water, before a buffer tank that it keeps warm all year: as equipment of the home and as a generation.
/// Its power at rest counts once, by the season (p. 819): in the cooling season alone with the cooling, and without any season with the hot water. Hours without a demand for cold and without hot water show it alone.
#[test]
fn a_buffer_tank_of_a_machine_that_also_cools() {
    let mut s = site();
    let plain = home_with_a_heat_pump();
    let mut cold = split_unit()[1].clone();
    // As the machine for heating, by the table of `heat_pump(2)`.
    let machine = heat_pump(2).0;
    let (n, m) = (cold.len(), machine.len());
    let at_rest = machine[m - 7];
    cold[n - 7] = at_rest;
    let own = common::home_with_a_buffer(&plain, &[(1.0, plain.pipes.clone())], Some(&common::BUFFER)).own;
    let emitter = [0.95, 0.5, 0.0, 0.4, 0.0, 1.0];
    let own = house_with(&s, "../../spec/year/house.json", HOUSE, [0.3, 2.0], known_air(), &emitter, &joined(&[&[1.0], &own, &SPLIT_COLD, &cold]), &[0.0]);
    let mut shared = reversible(&s, &joined(&[&[2.0], &heat_pump(3).0]), &of_the_tank(&performance_table(Machine::HotWater, &Known::Declared { cop: 2.7, pabs: 1.6 }).unwrap()), 2.0, &joined(&[&[0.0], &that_cools()]), &[]);
    let start = joined(&[&[1.0, 1.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES]);
    let at = shared.windows(start.len()).position(|x| x == start).unwrap();
    shared[at + 3] = 2.0;
    shared.splice(at + 4..at + 4, common::BUFFER);
    let warm = heat_pump(3).0;
    for (name, v, at_rest) in [("its own", own, at_rest), ("a generation", shared, warm[warm.len() - 7])] {
        let a = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
        let hours = &a[a.len() - 8760 * (16 + 6)..];
        let (building, group) = hours.split_at(8760 * 16);
        let mut seen = [0; 2];
        for (x, g) in building.chunks(16).zip(group.chunks(6)) {
            // No heating season. `x`: heating, cooling and hot water. The hours in which the buffer tank is warmed count its compressor alone.
            let cools = g[5] == 1.0;
            if g[4] == 0.0 && x[0] == 0.0 && g[3] == 0.0 && (!cools && x[1] == 0.0 && x[2] < 20.0 || cools && x[2] == 0.0) {
                near(if cools { x[1] } else { x[2] }, at_rest, 1e-9);
                seen[cools as usize] += 1;
            }
        }
        println!("buffer tank of a machine that also cools, {name}: {:?}, hours at rest {seen:?}", &a[..11]);
        assert!(seen[0] > 100 && seen[1] > 100);
    }
}

/// A heated floor and radiators in one home, each on a circuit of its own (pp. 519 to 524, 597, 598 and 656), on one heat pump that also warms a tank for hot water, without and with a buffer tank before both.
/// As equipment of the home, and as parts of the group on a generation. Two halves of one circuit are that circuit.
#[test]
fn a_floor_and_radiators_on_one_heat_pump() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let plain = home_with_a_heat_pump();
    let one = [(1.0, plain.pipes.clone())];
    let halves = [0.5, 0.5].map(|part| {
        let mut p = plain.pipes.clone();
        p[9..13].iter_mut().for_each(|x| *x *= part);
        (part, p)
    });
    let both = common::floor_and_radiators(0.4);
    let mut of = |circuits: &[(f64, Vec<f64>)], buffer: Option<&[f64]>| {
        let home = common::home_with_a_buffer(&plain, circuits, buffer);
        let a = rooms.own(&mut s, &home.own);
        let b = rooms.building(&mut s, &common::group_of_circuits(&home, circuits, rooms.emitter[5]), &home.generation, &[0.0]);
        for (x, y) in a[..28].iter().zip(&b) {
            near(*x, *y, 1e-9);
        }
        a
    };
    let heating = [None, Some(&common::BUFFER[..])].map(|buffer| {
        let [one, halves, both] = [&one[..], &halves, &both].map(|c| of(c, buffer));
        println!("a floor and radiators, buffer tank {}: {:?}", buffer.is_some(), &both[..11]);
        for (x, y) in one[..28].iter().zip(&halves) {
            near(*x, *y, 1e-9);
        }
        [one[3], both[3]]
    });
    // The same as the home with a network of its own, kind 1, if nothing stands between.
    near(heating[0][0], rooms.own(&mut s, &plain.own)[3], 1e-12);
    // The cooler water of the floor mixes with that of the radiators, which helps the heat pump. Behind the tank its temperature is that of the tank, with both.
    assert!(heating[0][1] < heating[0][0] - 0.05 && heating[1][1] > heating[0][1] + 1.0);

    let home = common::home_with_a_buffer(&plain, &both, None);
    let at = home.own.windows(17).position(|x| x == both[0].1).unwrap();
    let mut wrong = home.own.clone();
    wrong[at - 1] = 0.5;
    s.refused(&rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &wrong, &[0.0]]), &[0.0], &[0.0]), "1 together");
}

/// Half of a group has a heat pump and the other half a gas boiler, each with its tank or its hot water: as equipment of the homes, and as two generations of the building, of which one heats a part of the group.
#[test]
fn a_group_on_two_generations() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let (pump, mut boiler) = (home_with_a_heat_pump(), home_with_a_boiler());
    let half = rooms.emitter[5] / 2.0;
    let own = joined(&[&rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &pump.own, &[0.0]]), &[0.0], &[0.0]), &[0.0; 6], &[1.0, 0.0, half, 1.0], &boiler.own]);
    // The part of the boiler is number 1, behind the only group.
    (boiler.generation[5], boiler.generation[19]) = (1.0, 1.0);
    let both = joined(&[&[2.0], &pump.generation[1..], &boiler.generation[1..]]);
    let parts = |part: f64| joined(&[&[4.0, 1.0, part], &boiler.pipes, &[1.0], &boiler.taps, &[0.0, 0.0], &pump.pipes, &pump.taps]);
    let (a, b) = (s.run(&own), s.run(&rooms.layout(&parts(half), &both, &[0.0])));
    println!("two kinds in a group: {:?}\n{:?}", &a[..28], &b[..28]);
    for (x, y) in a[..28].iter().zip(&b) {
        near(*x, *y, 1e-9);
    }
    // Gas for the rooms and for the hot water, and electricity of the heat pump.
    assert!(a[19] > 1.0 && a[20] > 1.0 && a[11] > 1.0);
    // Nothing left for the rest, and a part that no generation has.
    s.refused(&rooms.layout(&parts(2.0 * half), &both, &[0.0]), "leave nothing");
    s.refused(&rooms.layout(&parts(half), &pump.generation, &[0.0]), "generation");
}

/// Radiators with computers in a home, as large as electric heaters of 9 kW. With a supply of 90 %, nothing at rest and no need of the element, each Wh of heat is 0.9 Wh of computing. Of it counts what a supply of 95 % would not lose, (1/0.9 - 1/0.95) · 0.9, and a thousandth.
/// Without computers they are those electric heaters.
#[test]
fn radiators_with_computers() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let tank = [0.0, 700.0, 700.0, 53.0, 6.0, 0.0, 1.0, 1.0, 1.0, 0.0, 300.0, 2.0, 0.0, 0.0, 1.0, 80.0, 55.0, 53.0, 0.0, 3000.0];
    let mut with = |heaters: &[f64]| rooms.own(&mut s, &joined(&[&tank, heaters]));
    let plain = with(&[3.0, 9000.0]);
    let none = with(&[5.0, 1.0, 1.0, 3.0, 10.0, 900.0, 0.0, 0.0, 0.9]);
    let free = with(&[5.0, 1.0, 1.0, 3.0, 10.0, 900.0, 810.0, 0.0, 0.9]);
    println!("heating with computers: {} {} {}", plain[3], none[3], free[3]);
    near(none[3], plain[3], 1e-10);
    near(free[3], plain[3] * (1.0 - 0.9 / 0.95 + 0.0009), 1e-10);
    near(free[5], plain[5], 1e-10);
    let cold = split_unit()[1].clone();
    let v = rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &tank, &[5.0, 1.0, 1.0, 3.0, 10.0, 900.0, 810.0, 0.0, 0.9, 1.0, 0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 0.0, 0.0], &cold]), &[0.0], &[0.0]);
    s.refused(&v, "zone with cooling");
}

/// The split unit of a home with the fan of its indoor unit declared: as its own machine, and as a machine for the air of several groups that has this one. The coil follows the need in both.
#[test]
fn a_home_with_declared_indoor_fans() {
    let mut s = site();
    let rooms = Rooms::of(&s);
    let tank = [0.0, 700.0, 700.0, 53.0, 6.0, 0.0, 1.0, 1.0, 1.0, 0.0, 300.0, 2.0, 0.0, 0.0, 1.0, 80.0, 55.0, 53.0, 0.0, 3000.0];
    let ([warm, cold], cold_air) = (split_unit(), [0.95, 0.5, 0.0, -1.8, 0.0, 1.0]);
    let own = rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &tank, &[4.0], &warm, &[1.0], &cold_air, &[0.0, 1.0], &cold]), &[0.0], &[0.0]);
    let mut shared = rooms.layout(&joined(&[&[3.0, 1.0, 1.0], &tank, &[0.0, 0.0, 777.0]]), &[0.0], &[0.0]);
    let at = shared.iter().position(|x| *x == 777.0).unwrap();
    // No ceiling fans, and then what cools.
    shared.splice(at..at + 3, joined(&[&[0.0, 2.0], &cold_air, &[0.0]]));
    let machine = joined(&[&[1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0], &warm, &[1.0], &cold]);
    // All of the heat and of the cold, a speed for each need, W and m³/h at three speeds.
    let fan = |w: f64| [1.0, 0.0, 1.0, 1.0, 1.0, 3.0, 0.0, 90.0 * w, 60.0 * w, 35.0 * w, 0.0, 1500.0, 1100.0, 750.0];
    let by_need = [1.0, 0.0, 0.0, 1.0, 0.0];
    let mut answers = Vec::new();
    for w in [1.0, 2.0] {
        let [a, b] = [joined(&[&own, &[0.0], &fan(w), &[0.0; 7], &by_need]), joined(&[&shared, &machine, &fan(w), &[0.0; 7], &by_need])].map(|v| s.run(&v));
        println!("indoor fan of {w}: {:?}\n{:?}", &a[..11], &b[..11]);
        for (x, y) in a[..11].iter().zip(&b) {
            near(*x, *y, 1e-8);
        }
        answers.push(a);
    }
    assert!(answers[1][0] > answers[0][0] && answers[0][4] > 0.1);
}

/// Two equal tanks in a group, of which the first counts for the losses of both, and the other for none.
#[test]
fn shares_of_the_losses_of_tanks() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let tank = [0.0, 700.0, 700.0, 53.0, 6.0, 0.0, 1.0, 1.0, 1.0, 0.0, 300.0, 2.0, 0.0, 0.0, 1.0, 80.0, 55.0, 53.0, 0.0, 3000.0];
    let v = joined(&[&rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &tank, &[3.0, 9000.0, 0.0]]), &[0.0], &[0.0]), &[0.0; 6], &[1.0, 0.0, 0.0, 1.0], &tank, &[0.0]]);
    let with = |list: &[[f64; 3]]| joined(&[&v, &[0.0; 3], &listed(&list.iter().map(|x| x.to_vec()).collect::<Vec<_>>())]);
    let [plain, moved, none] = [v.clone(), with(&[[0.0, 0.0, 2.0], [0.0, 1.0, 0.0]]), with(&[[0.0, 0.0, 0.0], [0.0, 1.0, 0.0]])].map(|v| s.run(&v));
    println!("losses of two tanks: heating {} {}, without them {}", plain[3], moved[3], none[3]);
    for (x, y) in moved[..28].iter().zip(&plain) {
        near(*x, *y, 1e-9);
    }
    assert!(none[3] > plain[3] + 1.0);
    // The rooms are then a little colder at times, so the tanks lose a little more.
    assert!(none[5] > plain[5] && none[5] < plain[5] + 0.05);
    for wrong in [[0.0, 0.0, -1.0], [0.0, 2.0, 1.0]] {
        s.refused(&with(&[wrong]), "share of losses");
    }
}

/// The method has no highest temperature for the water in the pipes (p. 576): the year goes on, and a number of the answer counts the hours. At a constant flow of q m³/h that comes back at 42 °C the water leaves at 42 + Q / (998 · 1.163 · q) °C (Eqs. 857 and 860).
#[test]
fn heating_water_above_100_degrees() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    const FLOW: f64 = 0.02;
    let home = home_with_little_water(FLOW);
    let own = rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &home.own, &[0.0]]), &[0.0], &[0.0]);
    let shared = rooms.layout(&joined(&[&[0.0, 0.0], &home.pipes, &home.taps]), &home.generation, &[0.0]);
    let [a, b] = [&own, &shared].map(|v| s.desk.building_cep(s.place, s.rules, v, &[], true).unwrap());
    let need = |v: &[f64]| (0..8760).filter(|i| rooms.emitter[5] * v[v.len() - 8760 * LOOK_GROUP + i * LOOK_GROUP + 2] > (100.2 - 42.0) * 998.0 * 1.163 * FLOW).count() as f64;
    let [x, y] = [&a, &b].map(|v| v[v.len() - 8760 * (LOOK_GROUP + LOOK_BUILDING) - 1]);
    println!("hours with water above 100 °C: {x} {y}");
    assert!(x > 10.0 && x == y && x == need(&a) && x == need(&b));
    // Without such an hour it is 0, in the same place, and the last number without the hours of the year.
    let usual = rooms.layout(&joined(&[&[0.0, 0.0], &home_with_a_heat_pump().pipes, &home.taps]), &home.generation, &[0.0]);
    let [usual, shared] = [&usual, &shared].map(|v| s.run(v));
    assert_eq!((usual.len(), *usual.last().unwrap(), *shared.last().unwrap()), (shared.len(), 0.0, x));
}

/// With the option only-with-declared-fans each unit with a declared fan dries the air of its part of the rooms, and one without dries nothing. Half of the units with a fan are then an emitter with a coil beside one without, for water, and a unit
/// whose fan moves no air, for a machine.
#[test]
fn units_with_and_without_declared_fans() {
    let mut s = site();
    let declared = s.desk.rules("specification,cooling-coils-of-the-emitters.emitters-that-dry-the-air=only-with-declared-fans").unwrap();
    let every = s.rules;
    let fan = |w: f64, air: f64| vec![w, w, 3.0, 0.0, 45.0, 30.0, 17.5, 0.0, air, 0.7 * air, 0.5 * air];
    // Coils that keep their temperature, on one circuit or on two halves. The first half then asks for more, so that pipes with losses or a pump would not be the same.
    let circuit = |part: f64| {
        let mut c = cold_circuit([7.0, 12.0, 5.0, 1.0], part);
        c[7..10].fill(0.0);
        c
    };
    let (emitter, cooler) = ([0.95, 0.5, 0.0, 1.8, 0.0, 1.0], [0.95, 0.5, 0.0, -1.8, 0.0, 1.0]);
    let home = |s: &Site, cold: &[f64], circuits: &[f64], fans: &[Vec<f64>]| {
        let behind = joined(&[
            &[2.0, 1.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 6900.0, 2.0], &heat_pump(3).0,
            &[1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 0.0], &[200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 2000.0, 0.0, 0.0],
            &[1.0, 0.0, 1.0, 0.0, 0.0], &that_cools(), &[0.0; 3], &[1.0, 469.15, 1250.0], &[0.0, 1.0, 0.0], &listed(fans),
            &[1.0, 0.0], &[circuits.len() as f64], circuits, &NO_SHARED_PIPES, &[0.0, 1.0, 0.0],
        ]);
        home_in_parts(s, &emitter, &joined(&[&[0.0, 0.0], &warm_circuit([50.0, 42.0, 8.0, 0.55], 1.0)]), cold, &behind)
    };
    let one = joined(&[&[3.0], &cooler, &[0.0, 1.0], &circuit(1.0)]);
    let halves = joined(&[&[5.0], &cooler, &[0.0, 1.0, 0.5, 0.5, 0.0], &circuit(0.5), &[1.0], &circuit(0.5)]);
    let half = [fan(0.5, 600.0)];
    let (one, halves) = (home(&s, &one, &[0.0], &half), home(&s, &halves, &[0.0, 1.0], &half));
    let all = s.run(&one);
    let known = s.run(&halves);
    s.rules = declared;
    let mixed = s.run(&one);
    println!("half with a fan: {:?}\n{:?}\nall: {:?}", &mixed[..11], &known[..11], &all[..11]);
    for (x, y) in mixed.iter().zip(&known) {
        near(*x, *y, 1e-10);
    }
    assert!(mixed[4] < all[4] - 0.01);

    // Units of a split machine that follow the need.
    let rooms = Rooms::of(&s);
    let tank = [0.0, 700.0, 700.0, 53.0, 6.0, 0.0, 1.0, 1.0, 1.0, 0.0, 300.0, 2.0, 0.0, 0.0, 1.0, 80.0, 55.0, 53.0, 0.0, 3000.0];
    let [warm, cold] = split_unit();
    let machine = rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &tank, &[4.0], &warm, &[1.0], &[0.95, 0.5, 0.0, -1.8, 0.0, 1.0], &[0.0, 1.0], &cold]), &[0.0], &[0.0]);
    // The first `n` fans stand before coils that follow the need.
    let first = |n: usize, fans: &[Vec<f64>]| {
        let names: Vec<f64> = (0..n).map(|k| k as f64).collect();
        joined(&[&machine, &[0.0, 1.0, 0.0], &listed(fans), &[0.0; 7], &[1.0, 0.0, 0.0, n as f64], &names])
    };
    let with = |fans: &[Vec<f64>]| first(fans.len(), fans);
    let mut still = fan(0.5, 0.0);
    still[4..8].fill(0.0);
    let mixed = s.run(&with(&half));
    s.rules = every;
    let [known, nine_degrees] = [s.run(&with(&[fan(0.5, 600.0), still])), s.run(&with(&half))];
    println!("half of a split machine: {} {}, the others at 9 °C {}", mixed[4], known[4], nine_degrees[4]);
    near(mixed[4], known[4], 1e-10);
    near(mixed[0], known[0], 1e-10);
    assert!(nine_degrees[4] > mixed[4] + 0.01);

    // Beside that half the others keep 9 °C. If all of them have a fan too the option changes nothing, and if half of them have one the cold lies between that and the cold without any.
    let [all, some] = [0.5, 0.25].map(|share| {
        let mut other = fan(share, 0.0);
        other[4..8].fill(0.0);
        first(1, &[fan(0.5, 600.0), other])
    });
    let every_unit = s.run(&all);
    s.rules = declared;
    let [all, some] = [all, some].map(|v| s.run(&v));
    println!("half by need, the others at 9 °C with a fan: {} {}, half of them: {}", all[4], every_unit[4], some[4]);
    for (x, y) in all.iter().zip(&every_unit) {
        near(*x, *y, 1e-10);
    }
    assert!(mixed[4] + 0.01 < some[4] && some[4] + 0.01 < all[4]);
}

/// The same factor for the tank of a home and for that of a generation that serves this home alone, by 0 and by the number of the generation.
#[test]
fn a_share_of_losses_for_a_generation() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let home = home_with_a_heat_pump();
    let with = |v: &[f64], which: f64, factor: f64| joined(&[v, &[0.0; 10], &[1.0, 0.0, which, factor]]);
    let own = rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &home.own, &[0.0]]), &[0.0], &[0.0]);
    let shared = rooms.layout(&joined(&[&[0.0, 0.0], &home.pipes, &home.taps]), &home.generation, &[0.0]);
    let plain = s.run(&shared);
    assert_eq!(s.run(&with(&shared, 0.0, 1.0)), plain);
    for factor in [0.0, 1.5] {
        let [a, b, c] = [with(&own, 0.0, factor), with(&shared, 0.0, factor), with(&shared, 1000.0, factor)].map(|v| s.run(&v));
        println!("share of losses of {factor}: heating {} {}, plain {}", a[3], b[3], plain[3]);
        for (x, y) in a[..28].iter().zip(&b) {
            near(*x, *y, 1e-9);
        }
        assert_eq!(b, c);
        // Less heating with more of the losses in the rooms.
        assert!((b[3] - plain[3]) * (1.0 - factor) > 0.01);
    }
    for (which, factor) in [(0.0, -1.0), (1.0, 1.0), (1001.0, 1.0)] {
        s.refused(&with(&shared, which, factor), "share of losses");
    }
}

/// Three equal heat pumps of a generation warm two tanks. By the rule HOT_WATER_TIME_PER_MACHINE the time of the hot water counts 3 / 2 times before the rooms, as the input of a home says for its own machine. As published the numbers change nothing.
#[test]
fn hot_water_that_takes_the_time_of_several_machines() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let (own, shared) = (home_with_a_heat_pump(), home_with_a_heat_pump());
    let at = shared.generation.windows(4).position(|x| x == [0.0, 2.0, 200.0, 1.4]).unwrap() + 1;
    let counted = |list: &[f64]| OneHome { generation: joined(&[&shared.generation[..at], list, &shared.generation[at..]]), own: own.own.clone(), pipes: own.pipes.clone(), taps: own.taps };
    let once = rooms.shared(&mut s, &shared);
    assert_eq!(rooms.shared(&mut s, &counted(&[9.0, 3.0, 2.0])), once);
    let mut of_the_home = own.own.clone();
    let k = of_the_home.windows(5).position(|x| x == [1.0, 1.0, 2.0, 2.0, 2.0]).unwrap();
    of_the_home[k] = 1.5;
    let was = s.rules;
    s.rules = s.desk.rules("specification,HOT_WATER_TIME_PER_MACHINE").unwrap();
    assert_eq!(rooms.shared(&mut s, &shared), once);
    let [home, generation] = [rooms.own(&mut s, &of_the_home), rooms.shared(&mut s, &counted(&[9.0, 3.0, 2.0]))];
    s.rules = was;
    println!("time of three machines: {:?} {:?}", &once[..11], &generation[..11]);
    for (x, y) in home[..28].iter().zip(&generation) {
        near(*x, *y, 1e-9);
    }
    // The hot water stays, and the rooms get more from the backup.
    near(generation[5], once[5], 1e-3);
    assert!(generation[3] > once[3] + 0.001);
    for bad in [[9.0, 0.0, 1.0], [9.0, 1.0, 0.0]] {
        s.refused(&rooms.layout(&joined(&[&[0.0, 0.0], &shared.pipes, &shared.taps]), &counted(&bad).generation, &[0.0]), "the number of equal machines");
    }
}

/// Two equal buildings on a boiler outside, each with its own network for the rooms and for the hot water: with half of the pipes each the same as with common ones. With all pipes for the first, that one pays for them.
#[test]
fn a_network_for_each_building() {
    let mut s = site();
    let common = two_blocks(&mut s, true, 1.0, 0.0, &NOTHING_MORE, &[2.0, 0.0, 1.0, 0.0, 0.0, 0.0]);
    let once = s.run(&common);
    let halves = s.run(&a_network_for_each(&common, 0.5, 0.5));
    for (x, y) in halves.iter().zip(&once) {
        near(*x, *y, 1e-9);
    }
    let first = s.run(&a_network_for_each(&common, 1.0, 1.0));
    parts_make_the_whole(&first, 2);
    let ([a, b], [c, _]) = ([0, 1].map(|k| by_building(&first, 2)[k]), [0, 1].map(|k| by_building(&once, 2)[k]));
    // Its pumps (p. 1081 and Eq. 918), and the gas for what the pipes lose.
    assert_eq!(b[9], 0.0);
    near(a[9], 2.0 * c[9], 0.02);
    assert!(a[21] > c[21] + 5.0 && b[21] < c[21] - 5.0);
    println!("all pipes for the first: {a:?}\n{b:?}\ncommon: {c:?}");
    // A group on two networks is refused.
    let split = a_network_for_each(&common, 0.5, 0.5);
    let at = split.windows(4).position(|x| x == [4.0, 1.0, 1.0, 1.0]).unwrap() + 3;
    let mut twice = split.clone();
    twice[at] = 0.0;
    s.refused(&twice, "group");
}

/// Two equal wood boilers of a generation with known values are one of twice the size.
#[test]
fn two_equal_wood_boilers() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let home = home_with_a_boiler();
    let at = home.generation.windows(4).position(|x| x == [4.0, 53.0, 0.0, 1.0]).unwrap() + 4;
    let with = |boilers: &[f64]| joined(&[&home.generation[..at], &[20000.0], boilers]);
    let behind = joined(&[&[0.0, 0.0], &home.pipes, &home.taps]);
    let [one, two, none] = [
        joined(&[&[5.0, 0.0, 1.0], &[20.0, 6.0, 85.0, 83.0, 800.0, 20.0, 200.0, 100.0], &[1.0]]),
        joined(&[&[6.0, 2.0, 5.0, 0.0, 1.0], &[10.0, 3.0, 85.0, 83.0, 400.0, 10.0, 100.0, 50.0], &[1.0]]),
        joined(&[&[6.0, 0.0, 5.0, 0.0, 1.0], &[10.0, 3.0, 85.0, 83.0, 400.0, 10.0, 100.0, 50.0], &[1.0]]),
    ].map(|b| with(&b));
    s.refused(&rooms.layout(&behind, &none, &[0.0]), "equal boilers are 1 or more");
    let [one, two] = [one, two].map(|g| rooms.building(&mut s, &behind, &g, &[0.0]));
    println!("two wood boilers: {two:?}");
    assert!(two[21] > 1.0);
    for (x, y) in two.iter().zip(&one) {
        near(*x, *y, 1e-10);
    }
}

/// Two equal groups with a tank each have the year of one generation with two such tanks for both, which share the hot water of both groups.
#[test]
fn equal_tanks_for_several_groups() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let radiators = [1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0, 3.0, 9000.0, 0.0];
    let group = joined(&[&[0.0], &rooms.inlets, &rooms.part, &rooms.emitter, &[0.0, -9.5], &radiators, &[900.0, 53.0, 5.0, 0.0, 1.0], &[0.0; 2]]);
    let tank = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 2000.0];
    let generation = |groups: &[f64], by: &[f64]| joined(&[&[1.0, 0.0, 0.0, 1.0, groups.len() as f64], groups, &[0.0; 8], by, &tank, &[0.0; 2]]);
    let building = |generations: &[Vec<f64>]| joined(&[&[VERSION, 1.0, 1.0, 0.0, 1.0, 0.0, 100.0, 0.3, 2.0], &group, &group, &[0.0], &listed(generations), &[0.0; 4], &[1.0, 600.0, 1250.0, 600.0, 1250.0]]);
    let each = s.run(&building(&[generation(&[0.0], &[0.0]), generation(&[1.0], &[0.0])]));
    let both = s.run(&building(&[generation(&[0.0, 1.0], &[8.0, 2.0, 0.0])]));
    println!("two tanks: {each:?}\n{both:?}");
    for (x, y) in both[..42].iter().zip(&each) {
        near(*x, *y, 1e-10);
    }
    // Hot water asked, given, and the losses of the tanks: the sum of the two.
    for k in [44, 45, 50] {
        near(both[k], each[k] + each[k + 10], 1e-10);
    }
    assert!(both[5] > 5.0 && both[50] > 100.0);
    // The number 1 changes nothing, and 0 is refused, as are tanks that share one heater.
    let [one, same] = [&[0.0][..], &[8.0, 1.0, 0.0]].map(|by| s.run(&building(&[generation(&[0.0, 1.0], by)])));
    assert_eq!(one, same);
    s.refused(&building(&[generation(&[0.0, 1.0], &[8.0, 0.0, 0.0])]), "equal tanks are 1 or more");
    let home = home_with_a_heat_pump();
    let at = home.generation.windows(4).position(|x| x == [0.0, 2.0, 200.0, 1.4]).unwrap() + 1;
    let shared = joined(&[&home.generation[..at], &[8.0, 2.0], &home.generation[at..]]);
    s.refused(&rooms.layout(&joined(&[&[0.0, 0.0], &home.pipes, &home.taps]), &shared, &[0.0]), "share a heater");
}

/// A wood boiler of a home for the rooms and a tank gives the same as one of a generation, burns wood for both, and with the losses and the efficiencies of a gas boiler of the same proof it still works with water of 70 °C.
/// Behind a heat pump it is a second heater as a gas boiler is.
#[test]
fn a_wood_boiler_in_two_ways() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let wood = [0.0, 1.0, 20.0, 6.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, 1.0];
    let tank = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0];
    let mut home = home_with_a_boiler();
    // Water at 53 °C from the boiler becomes a tank with an exchanger; the boiler of kind 2 or 1 a wood boiler of kind 6 or 5.
    let at = home.own.windows(3).position(|x| x == [3.0, 53.0, 2.0]).unwrap();
    let end = home.own.len();
    home.own = joined(&[&home.own[..at], &[7.0], &tank, &[1.0, 0.3, 1200.0, 6.0], &home.own[at + 3..end - 11], &wood, &home.own[end - 2..]]);
    let at = home.generation.windows(4).position(|x| x == [4.0, 53.0, 0.0, 1.0]).unwrap();
    home.generation = joined(&[&home.generation[..at], &[1.0], &tank, &[1.0, 0.3, 1200.0, 1.0, 1.0, 20000.0, 5.0], &wood]);
    let [own, shared] = [rooms.own(&mut s, &home.own), rooms.shared(&mut s, &home)];
    println!("wood boiler {own:?}\n{shared:?}");
    for (a, b) in own[..28].iter().zip(&shared) {
        near(*a, *b, 1e-9);
    }
    let water = *own.last().unwrap();
    near(water, *shared.last().unwrap(), 1e-9);
    assert!(own[21] > 1.0 && water > 1.0 && own[19] == 0.0 && own[20] == 0.0);
    near(own[0] - own[1], own[21] + water, 1e-9);

    // The default loss as the one with water of 70 °C: less wood.
    let was = s.rules;
    s.rules = s.desk.rules("specification,combustion-boiler.default-loss-of-a-wood-boiler=already-at-70-degrees").unwrap();
    let less = rooms.own(&mut s, &home.own);
    s.rules = was;
    println!("already at 70 degrees {:?}", &less[..28]);
    assert!(less[21] < own[21] - 0.1 && *less.last().unwrap() < water - 0.1);

    // Another default loss, in both ways.
    s.rules = s.desk.rules("specification,WOOD_BOILER_LOSS_OF_2012").unwrap();
    let [one, other] = [rooms.own(&mut s, &home.own), rooms.shared(&mut s, &home)];
    s.rules = was;
    for (a, b) in one[..28].iter().zip(&other) {
        near(*a, *b, 1e-9);
    }
    assert!((one[21] - own[21]).abs() > 0.1);

    let of = second_heaters();
    let behind = home_with(of[1].0, &[joined(&[&[3.0], &wood, &[1.0, 0.0]]), joined(&[&[20000.0, 5.0], &wood])], |_| ());
    let [own, shared] = [rooms.own(&mut s, &behind.own), rooms.shared(&mut s, &behind)];
    println!("behind a heat pump {own:?}");
    for (a, b) in own[..28].iter().zip(&shared) {
        near(*a, *b, 1e-9);
    }
    near(*own.last().unwrap(), *shared.last().unwrap(), 1e-9);
    assert!(own[21] > 0.0 && own[19] == 0.0 && own[20] == 0.0);

    // Loaded by hand with a natural draught, and a flue with a fan.
    let mut bad = home.own.clone();
    let n = bad.len();
    bad[n - 12] = 0.0;
    s.refused(&rooms.layout(&joined(&[&[1.0, 1.0, 1.0], &bad, &[0.0]]), &[0.0], &[0.0]), "has a fan by its loading and by its flue");
}

/// A boiler behind a heat pump that has no part in the hot water: it makes it while it is drawn, or in a tank, and heats the rooms with what is left of the hour (kinds 1 and 2 of a hybrid, p. 1431).
/// As the equipment of a home and as a generation they give the same. If the heat pump never works, the boiler with the tank gives what it gives alone.
#[test]
fn a_boiler_that_makes_the_hot_water_behind_a_heat_pump() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let (of, alone) = (home_with_a_heat_pump(), home_with_a_boiler());
    let (machine, boiler) = (heat_pump(2).0, boiler_behind());
    let tank = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.3, 1200.0];
    let (pipes, place) = (&of.pipes, [0.0, 1.0, 0.0, 0.0]);
    let mut never = machine.clone();
    let n = never.len();
    never[n - 3..].copy_from_slice(&[1.0, 60.0, 0.0]);
    never[n - 7] = 0.0;
    let mut years = |own: &[f64], shared: &[f64], machine: &[f64]| {
        let home = OneHome {
            own: joined(&[&of.own[..9], own, &[1.0], pipes, &[1.0, 0.0], machine, &boiler[0]]),
            generation: joined(&[&[1.0, 1.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 7], &place, &[1.0, 1.0, 0.0, 0.0], &[0.0; 7], shared, &[1.0, 2.0, 6900.0, 2.0], machine, &boiler[1]]),
            pipes: pipes.clone(),
            taps: of.taps,
        };
        let [own, shared] = [rooms.own(&mut s, &home.own), rooms.shared(&mut s, &home)];
        for (a, b) in own[..28].iter().zip(&shared) {
            near(*a, *b, 1e-9);
        }
        own
    };
    let (direct, stored) = ([3.0, 53.0], joined(&[&[7.0], &tank]));
    let of_tank = joined(&[&[1.0], &tank]);
    let a = [years(&direct, &[4.0, 53.0], &machine), years(&stored, &of_tank, &machine), years(&stored, &of_tank, &never)];
    let water = rooms.own(&mut s, &alone.own);
    let behind_nothing = {
        let at = alone.generation.windows(4).position(|x| x == [4.0, 53.0, 0.0, 1.0]).unwrap();
        let generation = joined(&[&alone.generation[..at], &of_tank, &[1.0, 1.0], &boiler[1]]);
        rooms.shared(&mut s, &OneHome { generation, ..home_with_a_boiler() })
    };
    println!("the boiler makes the hot water: {:?}", a.iter().map(|a| &a[..22]).collect::<Vec<_>>());
    for (x, y) in a[2][..28].iter().zip(&behind_nothing) {
        near(*x, *y, 1e-9);
    }
    // The heat pump gives most of the heat and takes electricity for it. The hot water is that of the boiler alone, but for the gas that it burns at rest.
    for a in &a[..2] {
        assert!(a[3] > 2.0 && a[19] < 0.5 * water[19], "{a:?}");
    }
    near(a[0][20], water[20], 0.1 * water[20]);
    assert!(a[1][20] > a[0][20]);
    // The same on a heat network in place of the boiler, in a generation. Its renewable share makes the difference between the Cep and the Cep,nr.
    let network = joined(&[&[1.0, 1.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 7], &place, &[1.0, 1.0, 0.0, 0.0], &[0.0; 7], &of_tank, &[1.0, 2.0, 6900.0, 2.0], &machine, &[0.0, 3.0, 0.0, 2.0, 20.0, 1.0, 0.5]]);
    let y = rooms.shared(&mut s, &OneHome { generation: network, ..home_with_a_heat_pump() });
    assert!(y[23] > 10.0 && y[22] > 0.0 && y[22] < y[23] && y[19] == 0.0, "{y:?}");
}

/// A boiler as the second heater of a tank whose first one is a heat pump for hot water alone: the boiler of the rooms, the one behind a heat pump for the rooms, or one for this alone, on gas or wood.
/// The home and the generation agree. A heat pump that never works leaves the tank to the boiler.
#[test]
fn a_boiler_behind_a_heat_pump_for_hot_water() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let of = home_with_a_heat_pump();
    let (machine, water) = heat_pump(2);
    let boiler = boiler_behind();
    let tank = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0];
    // The machine of the tank: its table, 8 W at rest, and its limits. It may heat at night only, and the boiler all day.
    let of_the_water = |never: bool| joined(&[&water[..70], &[if never { 0.0 } else { 8.0 }, 3.0, 0.4, 1.0], &if never { [1.0, 60.0, 0.0] } else { [water[70], water[71], water[72]] }]);
    let whole = [2.0, 0.0, 2.0, 1.0, 1.0, 0.3, 1200.0];
    let upper = [2.0, 0.0, 2.0, 3.0, 3.0, 0.25, 1200.0];
    let behind = [4.0, 100.0, 1.0, 90.0, 55.0, 0.0, 2.0, 1.0, 1.0, 0.25, 600.0];
    let wood = [0.0, 1.0, 20.0, 6.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, 1.0];
    let tank_of = |second: &[f64], never: bool| {
        let mut tank = tank;
        tank[2] = if never { 0.0 } else { 1.0 };
        [joined(&[&[1.0], &tank, second, &[1.0, 0.3, 1200.0, 0.0], &of_the_water(never)]), joined(&[&[3.0], &tank, second, &[1.0, 0.3, 1200.0], &of_the_water(never)])]
    };
    let start = |heats: bool| if heats { joined(&[&[1.0, 1.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 7], &[0.0, 1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 8]]) } else { joined(&[&[1.0, 1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 8]]) };
    let mut all = Vec::new();
    for (second, never) in [(&upper[..], false), (&behind[..], false), (&whole[..], true)] {
        let [own, shared] = tank_of(second, never);
        // The boiler of the rooms.
        let home = OneHome {
            own: joined(&[&of.own[..9], &own, &[2.0], &of.pipes, &[1.0, 0.0], &boiler[0][1..]]),
            generation: joined(&[&start(true), &shared, &[1.0, 1.0], &boiler[1]]), pipes: of.pipes.clone(), taps: of.taps,
        };
        let a = [rooms.own(&mut s, &home.own), rooms.shared(&mut s, &home)];
        // Behind a heat pump for the rooms.
        let home = OneHome {
            own: joined(&[&of.own[..9], &own, &[1.0], &of.pipes, &[1.0, 0.0], &machine, &boiler[0]]),
            generation: joined(&[&start(true), &shared, &[1.0, 2.0, 6900.0, 2.0], &machine, &boiler[1]]), ..home
        };
        let b = [rooms.own(&mut s, &home.own), rooms.shared(&mut s, &home)];
        // For the tank alone, beside electric radiators. The group then heats itself, and the generation makes its hot water.
        let none = [0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0, 3.0, 9000.0];
        let [c, d] = [(0.0, boiler[0][1..].to_vec(), boiler[1].clone()), (1.0, joined(&[&wood, &[1.0, 0.0]]), joined(&[&[20000.0, 5.0], &wood]))].map(|(kind, own_boiler, in_list)| {
            let own = rooms.own(&mut s, &joined(&[&of.own[..9], &own, &[3.0, 9000.0, kind], &own_boiler]));
            let shared = rooms.building(&mut s, &joined(&[&[1.0, 0.0, 1.0], &none, &[0.0], &of.taps]), &joined(&[&start(false), &shared, &[1.0, 1.0], &in_list]), &[0.0]);
            [own, shared]
        });
        for (k, [own, shared]) in [&a, &b, &c, &d].into_iter().enumerate() {
            println!("{k} {never} {:?} {:?}", &own[..23], own.last());
            for (x, y) in own[..28].iter().zip(shared) {
                near(*x, *y, 1e-9);
            }
            near(*own.last().unwrap(), *shared.last().unwrap(), 1e-9);
        }
        // Gas for the rooms only from a boiler that heats them, and wood for the hot water only from one on wood.
        assert!(a[0][19] > b[0][19] && b[0][19] > 0.0 && c[0][19] == 0.0 && a[0][20] > 0.0 && c[0][20] > 0.0 && d[0][20] == 0.0 && d[0][21] == 0.0 && *d[0].last().unwrap() > 0.0);
        all.push(a[0].clone());
    }
    // The heat pump that never works: the tank of the boiler alone.
    let alone = joined(&[&start(true), &[1.0], &tank, &[0.0, 1.0, 0.3, 1200.0, 1.0, 1.0], &boiler[1]]);
    let alone = rooms.shared(&mut s, &OneHome { generation: alone, ..home_with_a_boiler() });
    for (x, y) in all[2][..28].iter().zip(&alone) {
        near(*x, *y, 1e-9);
    }
    // One that works saves gas and takes electricity.
    assert!(all[0][20] < 0.9 * alone[20] && all[0][5] > alone[5] + 1.0);

    // Substations of a heat network in the place of the boiler, for the tank alone: behind a heat pump that never works they give what they give as its only heater, and behind one that works they have less to give.
    let substations = [16000.0, 3.0, 0.0, 2.0, 8.0, 2.0, 0.4];
    let mut network = |water: &[f64]| {
        let none = [0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0, 3.0, 9000.0];
        rooms.building(&mut s, &joined(&[&[1.0, 0.0, 1.0], &none, &[0.0], &of.taps]), &joined(&[&start(false), water, &[1.0, 1.0], &substations]), &[0.0])
    };
    let [only, never, works, apart] = [joined(&[&[1.0], &tank, &[0.0, 1.0, 0.3, 1200.0]]), tank_of(&whole, true)[1].clone(), tank_of(&upper, false)[1].clone(), tank_of(&behind, false)[1].clone()].map(|w| network(&w));
    println!("a heat network in the tank: {} alone, {} behind nothing, {} and {} behind a heat pump", only[23], never[23], works[23], apart[23]);
    for (x, y) in never[..28].iter().zip(&only) {
        near(*x, *y, 1e-9);
    }
    for y in [&works, &apart] {
        assert!(y[23] > 0.0 && y[23] < 0.9 * only[23] && y[5] > only[5] + 1.0 && y[22] == 0.0);
    }
    let rooms_too = joined(&[&start(true), &tank_of(&upper, false)[1], &[1.0, 1.0], &substations]);
    s.refused(&rooms.layout(&joined(&[&[0.0, 0.0], &of.pipes, &of.taps]), &rooms_too, &[0.0]), "CEP-HEATER");

    // A heat pump for hot water in a generation that heats rooms without such a boiler, or with the heaters all together.
    let [_, shared] = tank_of(&[0.0], false);
    for generation in [joined(&[&start(true), &shared, &[1.0, 1.0], &boiler[1]]), joined(&[&start(true), &tank_of(&upper, false)[1], &[0.0, 1.0], &boiler[1]]), joined(&[&start(false), &tank_of(&upper, false)[1], &[0.0, 0.0]])] {
        s.refused(&rooms.layout(&joined(&[&[0.0, 0.0], &of.pipes, &of.taps]), &generation, &[0.0]), "CEP-HEATER");
    }
}

/// A sunspace between two zones in the Cep. Two homes with equipment of their own do not see whether they are one zone or two, nor their order.
#[test]
fn a_sunspace_between_two_zones() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let home = |more: f64| {
        let mut part = rooms.part.clone();
        part[7] *= more;
        joined(&[&[0.0], &rooms.inlets, &part, &rooms.emitter, &[0.0, -9.5, 1.0, 1.0, 1.0], &home_with_a_boiler().own, &[0.0; 3]])
    };
    let homes = [home(1.0), home(1.5)];
    let mut run = |zones: &[&[usize]], sides: &[(usize, f64)], size: f64| {
        let zones: Vec<Vec<f64>> = zones.iter().map(|z| joined(&[&[1.0, 0.0, 0.0, 0.0, 100.0, 0.3], &listed(&z.iter().map(|k| homes[*k].clone()).collect::<Vec<_>>()), &[0.0]])).collect();
        let summer = [600.0, 1250.0].repeat(zones.iter().map(|z| if z.len() > homes[0].len() + 8 { 2 } else { 1 }).sum());
        let v = joined(&[&[VERSION], &listed(&zones), &[0.0; 4], &[0.0, 1.0], &summer, &[0.0; 5], &[1.0], &common::space_beside(size, sides)]);
        s.run(&v)
    };
    let two = run(&[&[0], &[1]], &[(0, 8.0), (1, 14.0)], 1.0);
    println!("a sunspace between two zones {:?}", &two[..28]);
    for other in [run(&[&[0, 1]], &[(0, 8.0), (1, 14.0)], 1.0), run(&[&[1], &[0]], &[(1, 8.0), (0, 14.0)], 1.0)] {
        for (x, y) in two[..28].iter().zip(&other) {
            near(*x, *y, 1e-10);
        }
    }
    let (twins, single) = (run(&[&[0], &[0]], &[(0, 8.0), (1, 8.0)], 2.0), run(&[&[0]], &[(0, 8.0)], 1.0));
    assert_eq!(twins[2], 2.0 * single[2]);
    for k in (0..28).filter(|k| *k != 2) {
        near(twins[k], single[k], 1e-9);
    }
}

/// A sunspace before flats on a common generation. One home with its own boiler is the same home on that boiler as a generation, and two homes in one zone on two equal boilers, with a space of twice the size, are twice that.
/// The inlets of a group may take their air from the space. If 1e7 m³/h pass through it, it is as cold as outdoors, and that changes nothing but for the heat of the walls. Otherwise the air is warmer and less heat is asked.
#[test]
fn a_sunspace_before_flats_on_one_generation() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let home = home_with_a_boiler();
    let behind = joined(&[&[0.0, 0.0], &home.pipes, &home.taps]);
    let of = |behind: &[f64], n: usize, generations: &[f64], space: &[f64]| {
        let group = joined(&[&[0.0], &rooms.inlets, &rooms.part, &rooms.emitter, &[0.0, -9.5], behind, &[0.0; 2]]);
        joined(&[&[VERSION, 1.0, 1.0, 0.0, 0.0, 0.0, 100.0, 0.3], &listed(&vec![group; n]), &[0.0], generations, &[0.0; 4], &[0.0], &[600.0, 1250.0].repeat(n), &[0.0; 5], &[1.0], space])
    };
    // The lists of groups of the heating and of the hot water, and two equal boilers.
    let g = &home.generation;
    let (n, boiler) = (g.len(), block_boiler());
    assert_eq!((&g[3..6], &g[17..20], &g[n - 11..]), (&[1.0, 1.0, 0.0][..], &[1.0, 1.0, 0.0][..], &boiler[..]));
    let two = joined(&[&g[..4], &[2.0, 0.0, 1.0], &g[6..18], &[2.0, 0.0, 1.0], &g[20..n - 11], &[2.0 * boiler[0], 6.0, 2.0], &boiler[1..]]);
    let space = |n: usize, inlets: bool, air: Option<f64>| {
        let sides: Vec<_> = (0..n).map(|k| (k, 8.0)).collect();
        let all: Vec<f64> = (0..n).map(|k| k as f64).collect();
        let size = n as f64;
        common::space_with_inlets(size, &sides, if inlets { &all } else { &[] }, air.map(|a| a * size))
    };
    let own = joined(&[&[1.0, 1.0, 1.0], &home.own, &[0.0]]);
    let mut asks = Vec::new();
    for inlets in [false, true] {
        let [alone, single, twins] = [of(&own, 1, &[0.0], &space(1, inlets, None)), of(&behind, 1, g, &space(1, inlets, None)), of(&behind, 2, &two, &space(2, inlets, None))].map(|v| s.run(&v));
        for k in (0..28).filter(|k| *k != 2) {
            near(single[k], alone[k], 1e-9);
            near(twins[k], single[k], 1e-9);
        }
        near(twins[2], 2.0 * single[2], 1e-12);
        asks.push(single[19]);
    }
    println!("gas for the heating behind a sunspace, and with its air: {asks:?}");
    assert!(asks[1] < asks[0] - 1.0);
    let [cold, same] = [false, true].map(|inlets| s.run(&of(&behind, 1, g, &space(1, inlets, Some(1e7)))));
    near(cold[19], same[19], 1e-4);
    for (inlets, text) in [(&[1.0][..], "does not touch"), (&[0.0, 0.0], "or twice")] {
        let v = of(&behind, 2, &two, &common::space_with_inlets(1.0, &[(0, 8.0)], inlets, None));
        s.refused(&v, text);
    }
}

/// The stale air of homes that one extract fan serves, as the last list but one of the building. The fan has the mean power of its week (Eq. 641), and each home the outlets of `known_air`.
fn homes_on_stale_air(rooms: &Rooms, behind: &[f64], n: usize, generations: &[f64], machines: f64) -> Vec<f64> {
    let group = joined(&[&[0.0], &rooms.inlets, &rooms.part, &rooms.emitter, &[0.0, -9.5], behind, &[0.0; 2]]);
    let (_, outlets, fan) = known_air();
    let size = n as f64;
    // 14 hours a week at the high flow.
    let mean = (fan[1] * 14.0 + fan[0] * (168.0 - 14.0)) / 168.0;
    let served: Vec<Vec<f64>> = (0..n).map(|k| joined(&[&[k as f64, 3.0, 0.0, 0.0], &listed(&outlets)])).collect();
    let system = joined(&[&[1.0, 0.0, 0.0, 0.0], &listed(&served), &[size * fan[0], size * fan[1], 0.0]]);
    let source = if generations.len() > 1 { vec![1.0, 5.0, 1.0, 0.0, 0.6, 1.0, size * mean, size * mean, 0.0, machines, 5.0] } else { vec![0.0] };
    joined(&[&[VERSION, 1.0, 1.0, 0.0, 1.0, 0.0, 100.0, 0.3], &listed(&vec![group; n]), &system, generations, &[0.0; 4], &[0.0], &[600.0, 1250.0].repeat(n), &[0.0; 3], &source])
}

/// A water heater on the stale air (p. 929) as equipment of one home, and as a generation on the stale air of the building. Two homes on one fan, with a tank and a machine each that share the air, are twice one.
#[test]
fn hot_water_from_the_stale_air_of_several_homes() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let (_, mut first, _) = two_kinds_of_water_heater();
    // The ducts of 120 m² in place of 100: 5 % of that in m², and the leaks go with it. Flows out of the rooms and through the fan, and m² of duct outside.
    let (q, leak) = (first[23], 4.0 * (first[24] - first[23]) / 3.0);
    let leaks = 0.2 * leak;
    first[23] = q + 0.25 * leaks;
    first[24] += leaks;
    first[25] *= 1.2;
    // The tank, its exchanger, the flag with seven numbers of the air, and the machine.
    let (water, tank, machine) = (&first[1..7], &first[10..22], &first[30..121]);
    assert_eq!((first[9], first[22], first[29]), (1.0, 1.0, 5.0));
    let heaters = [3.0, 9000.0];
    let own = joined(&[&[1.0, 1.0, 1.0], &first[..121], &heaters, &[0.0]]);
    let behind = joined(&[&[1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 1.0], &heaters, &[0.0], &[water[0]], &water[2..]]);
    let generation = |n: usize| {
        let groups: Vec<f64> = (0..n).map(|k| k as f64).collect();
        let equal: &[f64] = if n > 1 { &[8.0, 2.0] } else { &[] };
        joined(&[&[1.0, 1.0, 0.0, 0.0, 1.0, n as f64], &groups, &[0.0; 8], equal, &[7.0, 0.0, 5.0, 500.0], tank, machine, &[0.0, 0.0]])
    };
    let of = |behind: &[f64], n: usize, g: &[f64], machines: f64| homes_on_stale_air(&rooms, behind, n, g, machines);
    let [alone, single, twins, greedy] = [of(&own, 1, &[0.0], 1.0), of(&behind, 1, &generation(1), 1.0), of(&behind, 2, &generation(2), 2.0), of(&behind, 2, &generation(2), 1.0)].map(|v| s.run(&v));
    println!("hot water from stale air: {alone:?} {single:?}, with all the air for each {}", greedy[5]);
    for k in (0..28).filter(|k| *k != 2) {
        near(single[k], alone[k], 1e-9);
        near(twins[k], single[k], 1e-9);
    }
    assert!(alone[5] > 1.0 && greedy[5] != twins[5]);
}

/// The water heater on stale air of the test above with heating water in its tank. In front of the pipes one exchanger (sheet 9.12), or one module in each home (sheet 16.9), makes the hot water.
/// Two homes with two tanks are twice one. A pump of 40 W runs 0.26 h in each hour with draws for one shower at most, and longer in the others. The first home draws in at least one hour of each day but in the holidays.
#[test]
fn hot_water_behind_an_exchanger() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let (_, first, _) = two_kinds_of_water_heater();
    let (water, machine) = (&first[1..7], &first[30..121]);
    let mut tank = first[10..22].to_vec();
    assert_eq!(tank[6], 55.0);
    tank[6] = 60.0;
    let behind = joined(&[&[1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 1.0, 3.0, 9000.0, 0.0], &[water[0]], &water[2..]]);
    let ways = ["tank-thermostat.water-for-a-loop=does-not-count", "TANK_EXCHANGER_BY_WHAT_IS_OWED=closest"].map(|r| (r, s.desk.rules(&format!("specification,{r}")).unwrap()));
    let text = s.rules;
    let rules = std::cell::Cell::new(text);
    let of = |s: &mut Site, tank: &[f64], n: usize, pipes: &[f64], plate: &[f64]| {
        let groups: Vec<f64> = (0..n).map(|k| k as f64).collect();
        let equal: &[f64] = if n > 1 { &[8.0, 2.0] } else { &[] };
        let g = joined(&[&[1.0, 1.0, 0.0, 0.0, 1.0, n as f64], &groups, pipes, plate, equal, &[7.0, 0.0, 5.0, 500.0], tank, machine, &[0.0, 0.0]]);
        s.desk.building_cep(s.place, rules.get(), &homes_on_stale_air(&rooms, &behind, n, &g, n as f64), &[], false)
    };
    let with_a_tank = of;
    let mut of = |n: usize, pipes: &[f64], plate: &[f64]| with_a_tank(&mut s, &tank, n, pipes, plate).unwrap();
    let same = |one: &[f64], two: &[f64]| (0..28).filter(|k| *k != 2).for_each(|k| near(two[k], one[k], 1e-9));
    let none = [0.0; 8];
    // 35 kW and 1 m³/h for several homes, a pump of one speed.
    let plate = |watts: f64, of_the_loop: f64| [10.0, 35.0, 1.0, 1.0, 0.0, 0.3, watts, 1.0, of_the_loop];
    let (tank_of_water, still, pumped) = (of(1, &none, &[]), of(1, &none, &plate(0.0, 0.0)), of(1, &none, &plate(40.0, 0.0)));
    same(&pumped, &of(2, &none, &plate(40.0, 0.0)));
    // A loop of 10 W/K for each home, whose heat leaves the tank apart.
    let pipes = |n: f64| [1.0, 1.0, 10.0 * n, 0.0, 1.0, 20.0 * n, 0.0, 0.0];
    let looped = of(1, &pipes(1.0), &plate(40.0, 15.0));
    same(&looped, &of(2, &pipes(2.0), &plate(40.0, 15.0)));
    // The heaters that wait for the sensor after the loop, and the rule for what is owed.
    for (name, way) in ways {
        rules.set(way);
        let other = of(1, &pipes(1.0), &plate(40.0, 15.0));
        same(&other, &of(2, &pipes(2.0), &plate(40.0, 15.0)));
        println!("exchanger beside a tank with a loop, {name}: {:.4}, by the text {:.4}", other[5], looped[5]);
        assert!(other[5] != looped[5] && (other[5] / looped[5] - 1.0).abs() < 0.05);
    }
    rules.set(text);
    // Modules in the heated volume at 56 °C, with an exchanger of 5 kW/K, a small flow, and 0.5 W/K of main pipes and as much to the modules.
    let modules = |n: f64, electronics: f64| joined(&[&[4.0, 1.0, 1.0, n, 56.0, 0.0, 0.0, 5000.0, 1.0, 0.01, 45.0, 0.02, 0.036, 0.24, 1.4, 0.5, electronics, electronics], &[1.0, 20.0 * n, 0.0, 0.0], &[10.0 * n, 0.05, 0.0, 0.0, 1.0, 5.0 * n, 0.1, 0.0, 0.0]]);
    let (stations, lit) = (of(1, &modules(1.0, 0.0), &[]), of(1, &modules(1.0, 2.0), &[]));
    same(&lit, &of(2, &modules(2.0, 2.0), &[]));
    // A second heater that gives nothing. By the rule the water of the heat pump before it follows what that could give in the hour before, which moves its electricity a little.
    rules.set(ways[1].1);
    let second = joined(&[&tank[..8], &[1.0, 0.0, 2.0, 3.0, 3.0, 1e-9], &tank[9..]]);
    let [alone, before_it] = [&tank, &second].map(|t| with_a_tank(&mut s, t, 1, &pipes(1.0), &plate(40.0, 15.0)).unwrap()[5]);
    rules.set(text);
    let by_the_text = with_a_tank(&mut s, &second, 1, &pipes(1.0), &plate(40.0, 15.0)).unwrap()[5];
    println!("with a second heater that gives nothing: {before_it:.6} and {alone:.6}, by the text {by_the_text:.6} and {:.6}", looped[5]);
    near(by_the_text, looped[5], 1e-9);
    assert!(before_it != alone && (before_it / alone - 1.0).abs() < 0.01);
    // For another part of this tank of heating water its zones stay equal (p. 1132), and the draws get more passes, 2 / 0.3 = 6.
    let part = joined(&[&tank[..8], &[5.0, 0.3, 0.0, 2.0, 3.0, 3.0, 1e-9], &tank[9..]]);
    let more_passes = with_a_tank(&mut s, &part, 1, &pipes(1.0), &plate(40.0, 15.0)).unwrap()[5];
    println!("with more passes {more_passes:.6}");
    assert!((more_passes / by_the_text - 1.0).abs() < 0.01);
    // An exchanger of 5 kW needs warmer water than this tank has, which then owes its heat for more than 12 hours on end (p. 1140).
    let e = with_a_tank(&mut s, &tank, 1, &none, &[10.0, 5.0, 1.0, 1.0, 0.0, 0.3, 40.0, 0.0, 0.0]).unwrap_err();
    assert!(e.starts_with("TANK_OWES_HEAT"), "{e}");
    println!("hot water: tank {:.4} exchanger {:.4} with pump {:.4}, loop {:.4}, modules {:.4} {:.4}", tank_of_water[5], still[5], pumped[5], looped[5], stations[5], lit[5]);
    let hours = (pumped[5] - still[5]) * pumped[2] / (0.04 * 0.26);
    assert!((365.0..8760.0).contains(&hours), "{hours}");
    // The heat of the electronics warms the rooms a little, and so the pipes of the hot water lose less.
    near((lit[5] - stations[5]) * lit[2], 0.002 * 8760.0, 0.05);
    assert!(tank_of_water[5] < still[5] && pumped[5] < looped[5] && tank_of_water[5] < stations[5]);
    // Their exchanger passes too little with the default coefficients. Then a tank that is too cool.
    let mut small = modules(1.0, 0.0);
    small[5..8].copy_from_slice(&[-9.5502e-7 * 0.9, 0.07943663 * 0.9, -407.54714 * 0.9]);
    let build = |pipes: &[f64], plate: &[f64]| homes_on_stale_air(&rooms, &behind, 1, &joined(&[&[1.0, 1.0, 0.0, 0.0, 1.0, 1.0, 0.0], pipes, plate, &[7.0, 0.0, 5.0, 500.0], &tank, machine, &[0.0, 0.0]]), 1.0);
    let (too_small, both) = (build(&small, &[]), build(&modules(1.0, 0.0), &plate(0.0, 0.0)));
    small[4] = 65.0;
    let too_warm = build(&small, &[]);
    s.refused(&too_small, "the exchanger is too small");
    s.refused(&both, "and not both");
    s.refused(&too_warm, "kept cooler");
}

/// The heat pump for the rooms and the tank on the stale air. With a table that says the same at every temperature of the air it is the machine outdoors. With its own table it meets air of 20 °C, and uses less.
/// Its hot water may have the table from stale air, whose flow limits it, and its rooms that of sheet 16.6. The machine of that sheet may also add outdoor air, and has a second table for the hours in which it does.
#[test]
fn rooms_and_hot_water_from_the_stale_air() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let home = home_with_a_heat_pump();
    let behind = joined(&[&[0.0, 0.0], &home.pipes, &home.taps]);
    // In the generation: the kind of the hot water, its table of 7 rows, the kind of the first heater, and its table of 5.
    let g = &home.generation;
    let heater = g.len() - 3 - 25 * 2 - 4 - 3 - 1;
    let tank = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.3, 1200.0];
    let water = g.windows(12).position(|x| x == tank).unwrap();
    assert_eq!((g[water - 1], g[heater], g[heater - 1]), (2.0, 2.0, 6900.0));
    let flat = |t: &[f64], columns: usize| t.chunks(5).flat_map(|r| vec![r[2]; columns]).collect::<Vec<f64>>();
    let build = |on: Option<[f64; 2]>, same: bool| {
        let [wet, warm] = on.unwrap_or([4.0; 2]);
        let columns = if wet > 4.0 { 6 } else { 5 };
        let (w, h) = (&g[water + 12..water + 82], &g[heater + 1..heater + 51]);
        let (w, h) = (if same { flat(w, columns) } else { w.to_vec() }, if same { flat(h, 5) } else { h.to_vec() });
        let (a, b) = if on.is_some() { (vec![6.0, wet], vec![4.0, 0.0, warm]) } else { (vec![2.0], vec![2.0]) };
        joined(&[&g[..water - 1], &a, &tank, &w, &g[water + 82..heater], &b, &h, &g[heater + 51..]])
    };
    let mut run = |on, same| s.run(&homes_on_stale_air(&rooms, &behind, 1, &build(on, same), 1.0));
    let [outdoors, stale, limited, of_16_6, real, better] = [run(None, true), run(Some([4.0; 2]), true), run(Some([5.0, 4.0]), true), run(Some([6.0; 2]), true), run(None, false), run(Some([4.0; 2]), false)];
    println!("rooms and water from stale air: {:?} {:?} {:?}", &limited[3..6], &real[3..6], &better[3..6]);
    for k in 0..28 {
        near(stale[k], outdoors[k], 1e-9);
        near(of_16_6[k], outdoors[k], 1e-9);
    }
    assert!(better[3] < real[3] && better[5] < real[5]);
    assert!(limited[5] != stale[5]);
    let v = homes_on_stale_air(&rooms, &behind, 1, &build(Some([4.0, 5.0]), true), 1.0);
    s.refused(&v, "sheet 16.6");
    // Each table with one value for each temperature of the water, and the COP of the mixture times a number.
    let mixing = |times: f64, wet: f64, machines: f64| {
        let both = |t: &[f64], alone: usize, mixed: usize| {
            let (cop, kw) = t.split_at(t.len() / 2);
            joined(&[&flat(cop, alone), &flat(kw, alone), &flat(cop, mixed).iter().map(|x| x * times).collect::<Vec<_>>(), &flat(kw, mixed)])
        };
        let (mut w, h) = (both(&g[water + 12..water + 82], 6, 7), both(&g[heater + 1..heater + 51], 5, 6));
        if wet == 6.0 {
            w.truncate(2 * 42);
        }
        let g = joined(&[&g[..water - 1], &[6.0, wet], &tank, &w, &g[water + 82..heater], &[4.0, 0.0, 7.0], &h, &g[heater + 51..]]);
        let mut v = homes_on_stale_air(&rooms, &behind, 1, &g, machines);
        // The kind of the only source, whose eleven numbers stand last with that of the list.
        let at = v.len() - 10;
        assert_eq!(v[at], 5.0);
        v[at] = 6.0;
        v
    };
    let [same, more] = [1.0, 1.5].map(|times| s.run(&mixing(times, 7.0, 1.0)));
    println!("with outdoor air added, and a better table for it: {:?} {:?}", &same[3..6], &more[3..6]);
    for k in 0..28 {
        near(same[k], outdoors[k], 1e-9);
    }
    assert!(more[3] < 0.9 * same[3] && more[5] < same[5]);
    s.refused(&mixing(1.0, 6.0, 1.0), "CEP-HEATER");
    s.refused(&mixing(1.0, 7.0, 2.0), "for one machine");
}

/// A heat pump that never works, as it needs 60 °C outdoors, and a boiler behind it that warms the whole tank: that is the boiler alone.
#[test]
fn a_boiler_behind_nothing() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let never = |l: &mut [f64]| {
        let n = l.len();
        // Its limits of use, and its power at rest.
        l[n - 3..].copy_from_slice(&[1.0, 60.0, 0.0]);
        l[n - 7] = 0.0;
    };
    let mut home = home_with(&[2.0, 0.0, 2.0, 1.0, 1.0, 0.3, 1200.0], &boiler_behind(), never);
    let tank = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0];
    let at = home.generation.windows(8).position(|x| x == tank).unwrap();
    // The table for hot water has limits of its own, behind the tank, its second heater and the exchanger.
    let end = at + 8 + 7 + 3 + 70;
    home.generation[end..end + 3].copy_from_slice(&[1.0, 60.0, 0.0]);
    let behind = rooms.shared(&mut s, &home);
    home.generation = joined(&[&home.generation[..at - 1], &[1.0], &tank, &[0.0, 1.0, 0.3, 1200.0, 1.0, 1.0], &boiler_behind()[1]]);
    let alone = rooms.shared(&mut s, &home);
    println!("behind nothing {:?}\nalone {:?}", &behind[..28], &alone[..28]);
    for (a, b) in behind[..28].iter().zip(&alone) {
        near(*a, *b, 1e-9);
    }
    assert!(alone[19] > 1.0 && alone[20] > 1.0);
}

/// One home with a heat pump for its rooms and its tank and an electric backup, and solar panels. As a building it gives what the way in for a house gives,
/// and it gives that too when the same heaters serve it as a generation.
#[test]
fn one_home_in_three_ways() {
    let mut s = conventional();
    let of = Rooms::of(&s);
    let OneHome { own, pipes, taps, generation } = home_with_a_heat_pump();
    let mut panels = vec![1.0];
    panels.extend((0..8760).map(|i| if i % 24 > 8 && i % 24 < 16 { 900.0 } else { 0.0 }));
    // The same home with a machine that warms its air and its tank.
    let air = one_machine_for_air_and_water(Some(&joined(&[&[4.0], &split_unit()[0]]))).1;
    let [want, of_air] = [&own, &air].map(|own| {
        let h = joined(&[&of.part, &of.inlets, &of.emitter, &[0.0; 3], own, &[0.0, -9.5, 0.0, 0.0, 0.0, 50.0, 0.0], &panels, &[0.0]]);
        s.desk.cep(s.place, s.rules, &h, &[], false).unwrap()
    });
    let mut building = |behind: &[f64], generations: &[f64], panels: &[f64]| of.building(&mut s, behind, generations, panels);
    let one = building(&joined(&[&[1.0, 1.0, 1.0], &own, &[0.0]]), &[0.0], &panels);
    let shared = building(&joined(&[&[0.0, 0.0], &pipes, &taps]), &generation, &panels);
    let one_of_air = building(&joined(&[&[1.0, 1.0, 1.0], &air, &[0.0]]), &[0.0], &panels);
    println!("one home: {:?} {one:?} {shared:?}", &want[..17]);
    // Heating, hot water, light and distribution, used and bought, and the panels.
    for (a, b) in [(3, 0), (5, 1), (6, 2), (8, 4), (11, 6), (13, 7), (14, 8), (16, 10), (26, 14), (27, 15)] {
        for x in [&one, &shared] {
            near(x[a], want[b] / 120_000.0, 1e-9);
        }
        near(one_of_air[a], of_air[b] / 120_000.0, 1e-9);
    }
    near(shared[0], one[0], 1e-9);
    assert!(one[27] > 1.0 && one[0] > 20.0 && one_of_air[5] > 5.0);
}

/// The cooling of the same machine, in `year/house-cooled.json`: its table and its numbers for part load, with the power at rest of its heating.
fn that_cools() -> Vec<f64> {
    let known = [(25.0, [3.9, 5.2], [1.7, 1.75]), (35.0, [3.1, 4.2], [1.9, 1.95])].iter().flat_map(|(amont, cop, pabs)| (0..2).map(move |k| Cell { amont: *amont, aval: [9.5, 20.5][k], cop: cop[k], pabs: pabs[k], proof: Proof::Certified })).collect();
    let table = performance_table(Machine::CoolingWater, &Known::Measured(known)).unwrap();
    let part = part_load(1.5, RestShare::Known(0.01, Proof::Certified), Compressor::Continuous { load: 0.3, ratio: 1.1, proof: Proof::Certified }, Some(3)).unwrap();
    joined(&[&cells(&table, &[4.0, 9.5, 15.0, 20.5, 26.0], &[5.0, 15.0, 25.0, 35.0, 45.0]), &[part.w_aux, part.d_fou0, part.lr, part.ccp, 1.0, 46.0, 5.0]])
}
/// The house of `year/house.json` as a building of one group whose rooms generations heat and cool through pipes: `heat` and `cold` are its emitters and pipes, `coil` as in item 9 of a group.
fn cooled_home(s: &Site, heat: &[[f64; 6]; 2], warm_pipes: [f64; 4], coil: f64, cold_pipes: [f64; 4], behind: &[f64]) -> Vec<f64> {
    home_in_parts(s, &heat[0], &joined(&[&[0.0, 0.0], &warm_circuit(warm_pipes, 1.0)]), &joined(&[&[3.0], &heat[1], &[0.0, coil], &cold_circuit(cold_pipes, 1.0)]), behind)
}
/// Pipes in a group with a part of the flows, the lengths and the W of one that is as large as the home.
fn warm_circuit([departure, ret, drop, flow]: [f64; 4], part: f64) -> Vec<f64> {
    vec![2.0, 2.0, 2.0, departure, ret, drop, 20.0, 15.0, -9.5, flow * part, 0.05 * part, 30.0 * part, 40.0 * part, 0.25, 0.0, 0.0, 1.0]
}
fn cold_circuit([departure, ret, rise, flow]: [f64; 4], part: f64) -> Vec<f64> {
    vec![2.0, 0.0, 2.0, departure, ret, rise, flow * part, 0.05 * part, 30.0 * part, 40.0 * part, 0.25, 0.0, 0.0, 1.0]
}
/// That home with `warm` from the kind of its heaters to their pipes, and `cold` as item 9.
fn home_in_parts(s: &Site, emitter: &[f64; 6], warm: &[f64], cold: &[f64], behind: &[f64]) -> Vec<f64> {
    let j = read("../../spec/year/house.json");
    let numbers = Numbers { adults: schedule::adult_equivalents(&Default::default(), 100.0, 1.0), ..HOUSE };
    let part = common::part(j.get("house").unwrap(), &j, s.moisture, &numbers);
    // The litres of a house, and not those of flats.
    let mut taps = hot_water(100.0, 1.0, Bath::Standard);
    taps[0] = weekly_litres(100.0) * tap_correction(1.0, 0.0, 0.0, Bath::Standard).unwrap();
    let group = joined(&[
        &[0.0, 1.0, 120.0, 60.0, 20.0, 100.0, 1.0], &part, emitter, &[0.0, -9.5], warm,
        &taps, &[0.0],
        cold,
    ]);
    let outlets = [(120.0, 45.0), (30.0, 30.0), (15.0, 15.0)].map(|(high, normal)| vec![high, 0.0, normal, 1.0, 0.0, 1.15, 0.0, 0.0]);
    let fan = joined(&[&[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 3.0, 0.0, 0.0], &listed(&outlets), &[15.0, 25.0, 0.0]]);
    joined(&[&[VERSION, 1.0, 1.0, 0.0, 1.0, 0.0, 100.0, 0.3, 1.0], &group, &fan, behind])
}
/// Compares with the parts of a Cep in the order there, which is that here.
fn same_uses(a: &[f64], year: &Json) {
    for (x, k) in a[3..11].iter().zip(["ch", "fr", "ecs", "ecl", "auxvent", "auxdist", "deplacement", "mobilier"]) {
        near(*x, year.get(&format!("O_Cef_imp_{k}_annuel")).map_or(0.0, |x| x.num().unwrap()), 1e-8);
    }
    near(a[0], per_year(year, "Cep"), 1e-8);
}
const NO_SHARED_PIPES: [f64; 7] = [0.0; 7];

/// `cooled` of `year/expected-homes.json`: a heat pump that heats and cools the rooms with water, through fan coils whose own fans follow the need. An electric tank makes the hot water.
#[test]
fn a_home_with_fan_coils() {
    let mut s = site();
    let (machine, _) = heat_pump(3);
    let behind = joined(&[
        &[2.0, 1.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 6900.0, 2.0], &machine,
        &[1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 0.0], &[200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 2000.0, 0.0, 0.0],
        &[1.0, 0.0, 1.0, 0.0, 0.0], &that_cools(),
        &[0.0; 3], &[1.0, 469.15, 1250.0],
        &[0.0],
        &[1.0, 0.0, 1.0, 1.0, 1.0, 3.0, 0.0, 90.0, 60.0, 35.0, 0.0, 1500.0, 1100.0, 750.0],
        &[1.0, 0.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0],
    ]);
    let v = cooled_home(&s, &[[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], [0.95, 0.5, 0.0, -1.8, 0.0, 1.0]], [50.0, 42.0, 8.0, 0.55], 2.0, [7.0, 12.0, 5.0, 1.0], &behind);
    let a = s.run(&v);
    println!("home with fan coils: {a:?}");
    timed("home with fan coils", || drop(s.run(&v)));
    same_uses(&a, read("../../spec/year/expected-homes.json").get("runs").unwrap().get("cooled").unwrap().get("year").unwrap());
}

/// Two equal homes, a zone each, on one machine that cools, with a common network for the cold or one for each (pp. 588 and 603). With half of the pipes and of the pump each that is the same. With all of them for the first, the second has no pump for it.
#[test]
fn a_network_of_cold_for_each_home() {
    let mut s = site();
    let one = cooled_home(&s, &[[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], [0.95, 0.5, 0.0, -1.8, 0.0, 1.0]], [50.0, 42.0, 8.0, 0.55], 0.0, [7.0, 12.0, 5.0, 1.0], &[]);
    let homes = |networks: &[f64]| {
        let behind = joined(&[
            &[2.0, 0.0, 1.0, 1.0, 2.0, 0.0, 1.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 6900.0, 2.0], &heat_pump(3).0,
            &[0.0, 1.0, 0.0, 1.0, 2.0, 0.0, 1.0], &NO_SHARED_PIPES, &[0.0, 0.0], &[400.0, 2.8, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 4000.0, 0.0, 0.0],
            &[1.0, 0.0, 1.0, 0.0, 0.0], &that_cools(), &[0.0; 3], &[1.0, 469.15, 1250.0, 469.15, 1250.0], &[0.0; 2], networks,
            &[0.0; 4], &[2.0, 0.0, 1.0], &[0.0; 4],
        ]);
        joined(&[&[VERSION, 2.0], &one[2..], &one[2..], &behind])
    };
    let network = |groups: &[f64], part: f64, flags: &[f64]| joined(&[&[0.0, groups.len() as f64], groups, &[20.0 * part, 0.25, 10.0 * part, 0.25, 1.0, 1.0, 40.0 * part], flags]);
    let flags = [1.0, 0.0, 0.0];
    let two = |part: f64, second: &[f64]| joined(&[&[2.0], &network(&[0.0], part, &flags), &network(&[1.0], 1.0 - part, second)]);
    let common = homes(&joined(&[&[1.0], &network(&[0.0, 1.0], 1.0, &flags)]));
    let [halves, first, other] = [two(0.5, &flags), two(1.0, &flags), two(0.5, &[0.0; 3])].map(|n| homes(&n));
    // A generation of both homes has no factor for one of them.
    for which in [0.0, 1000.0] {
        s.refused(&joined(&[&common, &[0.0, 0.0, 1.0, 0.0, which, 0.5]]), "serves several groups");
    }
    let [common, halves, first] = [common, halves, first].map(|v| s.run(&v));
    println!("networks of cold: {:?}\n{:?}", &common[..11], by_building(&first, 2));
    for (x, y) in halves.iter().zip(&common) {
        near(*x, *y, 1e-9);
    }
    parts_make_the_whole(&first, 2);
    let (parts, same) = (by_building(&first, 2), by_building(&common, 2));
    assert!(parts[1][9] < same[1][9] && parts[0][9] > same[0][9] && same[0][5] > 0.5);
    near(parts[0][9] + parts[1][9], 2.0 * same[0][9], 0.02);
    s.refused(&other, "do not say the same");
}

/// Two equal homes on one heat pump, the first with half of its heat from an electric heater. Common pipes serve half of its floor and the whole of the other (Eqs. 890 and 891, p. 593), so what they lose indoors
/// goes for one third to the first and for two thirds to the second (Eq. 2360, p. 1338), and the second needs twice as much less heat as the first.
#[test]
fn common_pipes_warm_the_floor_that_they_serve() {
    let mut s = site();
    let one = cooled_home(&s, &[[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], [0.95, 0.5, 0.0, -1.8, 0.0, 1.0]], [50.0, 42.0, 8.0, 0.55], 0.0, [7.0, 12.0, 5.0, 1.0], &[]);
    let none = [0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0];
    let mut needs = |metres: f64| {
        let behind = joined(&[
            &[2.0, 0.0, 1.0, 1.0, 2.0, 0.0, 1.0, metres, 0.25, 0.0, 0.0, 1.0, 1.0, 0.0], &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 6900.0, 2.0], &heat_pump(3).0,
            &[0.0, 1.0, 0.0, 1.0, 2.0, 0.0, 1.0], &NO_SHARED_PIPES, &[0.0, 0.0], &[400.0, 2.8, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 4000.0, 0.0, 0.0],
            &[1.0, 0.0, 1.0, 0.0, 0.0], &that_cools(), &[0.0; 3], &[1.0, 469.15, 1250.0, 469.15, 1250.0], &[0.0; 2],
            &[1.0, 0.0, 2.0, 0.0, 1.0], &NO_SHARED_PIPES, &[1.0, 0.0, 0.0], &[0.0; 3], &[1.0, 0.0, 0.5, 1.0], &none, &[3.0, 9000.0],
        ]);
        let v = joined(&[&[VERSION, 2.0], &one[2..], &one[2..], &behind]);
        let all = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
        let hours = &all[all.len() - 8760 * (LOOK_BUILDING + 2 * LOOK_GROUP) + 8760 * LOOK_BUILDING..];
        [0, 1].map(|g| hours[g * 8760 * LOOK_GROUP..][..8760 * LOOK_GROUP].chunks(LOOK_GROUP).map(|h| h[2]).sum::<f64>() / 1000.0)
    };
    let (without, with) = (needs(0.0), needs(40.0));
    let less = [0, 1].map(|g| without[g] - with[g]);
    println!("common pipes: {without:?} kWh, less with their losses {less:?}");
    assert!(less[1] > 20.0);
    near(less[1] / less[0], 2.0, 0.02);
}

/// The same homes with a floor that loses 20 % of its heat downwards: `1 / (1 - P_per)` is 1.25, and the electric heater of the first loses nothing. With half of the heat each (`Rat_eff_ch`, Eq. 797, p. 520) the first asks 0.625 of the floor and 0.5 of the heater, and the second 1.25 of its floor.
/// The pipes then serve half of the first home (Eq. 890, p. 593), and not 0.625 / 1.125 of it. The second has what it asks of the machine (Eq. 996, p. 668), and two thirds in an hour without demand (Eqs. 990 and 999, pp. 666 and 669).
#[test]
fn a_machine_at_rest_is_shared_by_the_floor_that_it_serves() {
    let mut s = site();
    let home = |asks: f64| {
        let mut v = cooled_home(&s, &[[0.95, 0.5, 0.0, 1.8, 0.0, asks], [0.95, 0.5, 0.0, -1.8, 0.0, 1.0]], [50.0, 42.0, 8.0, 0.55], 0.0, [7.0, 12.0, 5.0, 1.0], &[]);
        // Without metres the pipes in the home lose nothing.
        let at = v.windows(3).position(|w| w == [30.0, 40.0, 0.25]).unwrap();
        v[at + 1] = 0.0;
        v
    };
    let none = [0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0];
    let behind = joined(&[
        &[2.0, 0.0, 1.0, 1.0, 2.0, 0.0, 1.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 6900.0, 2.0], &heat_pump(3).0,
        &[0.0, 1.0, 0.0, 1.0, 2.0, 0.0, 1.0], &NO_SHARED_PIPES, &[0.0, 0.0], &[400.0, 2.8, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 4000.0, 0.0, 0.0],
        &[1.0, 0.0, 1.0, 0.0, 0.0], &that_cools(), &[0.0; 3], &[1.0, 469.15, 1250.0, 469.15, 1250.0], &[0.0; 2],
        &[1.0, 0.0, 2.0, 0.0, 1.0], &NO_SHARED_PIPES, &[1.0, 0.0, 0.0], &[0.0; 3], &[1.0, 0.0, 0.5, 1.0], &none, &[3.0, 9000.0], &[0.0; 4], &[1.0],
    ]);
    let v = joined(&[&[VERSION, 2.0], &home(1.125)[2..], &home(1.25)[2..], &behind]);
    let mut second = |floors: &[f64], of_the_first: f64| {
        let all = s.desk.building_cep(s.place, s.rules, &joined(&[&v, floors]), &[], true).unwrap();
        let (a, hours) = all.split_at(all.len() - 8760 * (LOOK_BUILDING + 2 * LOOK_GROUP));
        let need = |k: usize, i: usize| hours[8760 * (LOOK_BUILDING + k * LOOK_GROUP) + LOOK_GROUP * i + 2];
        let mut rest = 0.0;
        let by_hand: f64 = (0..8760).map(|i| {
            let (one, two) = (0.625 * need(0, i), 1.25 * need(1, i));
            let machine = hours[LOOK_BUILDING * i] - 0.5 * need(0, i);
            rest += if one + two > 0.0 { 0.0 } else { machine };
            machine * if one + two > 0.0 { two / (one + two) } else { 1.0 / (1.0 + of_the_first) }
        }).sum();
        // The use heating of the second zone, for each of its 100 m².
        let of_the_zone = a[a.len() - 29 + 4] * 100.0;
        println!("a machine for two homes: {of_the_zone} kWh for the second, {} by hand, {} at rest", by_hand / 1000.0, rest / 1000.0);
        assert!(rest > 1000.0);
        near(of_the_zone, by_hand / 1000.0, 1e-9);
    };
    second(&[1.0, 0.0, 0.5], 0.5);
    second(&[], 0.625 / 1.125);
    for (list, why) in [([1.0, 0.0, 0.0], "a part of the floor"), ([1.0, 1.0, 1.1], "a part of the floor")] {
        s.refused(&joined(&[&v, &list]), why);
    }
}

/// The cold coils of several emitters whose water follows the need, each with its own fan and its own part of the rooms (Eqs. 814 to 820 and 835, pp. 526 to 549). `fans`: for each its share of the heating and the cooling, and m³/h at high speed.
/// The cold asked of the generation is that for the rooms and for the water on the coils. Emitters with the same air for each part of the rooms are one large emitter, and with unequal air the sum lies between those with the air of each.
#[test]
fn a_home_with_several_fan_coils() {
    let mut s = site();
    let home = |s: &Site, fans: &[(f64, f64)]| {
        // The W follow the share and not the air, so that the air is all that changes. A fan that moves no air uses nothing.
        let fans: Vec<Vec<f64>> = fans.iter().map(|(share, air)| (share, air, if *air > 0.0 { *share } else { 0.0 })).map(|(share, air, w)| vec![*share, *share, 3.0, 0.0, 90.0 * w, 60.0 * w, 35.0 * w, 0.0, *air, air * 11.0 / 15.0, air / 2.0]).collect();
        let behind = joined(&[
            &[2.0, 1.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 6900.0, 2.0], &heat_pump(3).0,
            &[1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 0.0], &[200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 2000.0, 0.0, 0.0],
            &[1.0, 0.0, 1.0, 0.0, 0.0], &that_cools(), &[0.0; 3], &[1.0, 469.15, 1250.0], &[0.0, 1.0, 0.0], &listed(&fans),
            &[1.0, 0.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0],
        ]);
        cooled_home(s, &[[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], [0.95, 0.5, 0.0, -1.8, 0.0, 1.0]], [50.0, 42.0, 8.0, 0.55], 2.0, [7.0, 12.0, 5.0, 1.0], &behind)
    };
    let mut run = |fans: &[(f64, f64)]| {
        let v = home(&s, fans);
        s.run(&v)
    };
    let one = run(&[(1.0, 1500.0)]);
    for (x, y) in run(&[(0.3, 450.0), (0.7, 1050.0)]).iter().zip(&one) {
        near(*x, *y, 1e-10);
    }
    // kWh of cold asked of the generation, behind the two others.
    const COLD: usize = 35 + 2 * 10;
    let [little, much, unequal] = [run(&[(1.0, 600.0)]), run(&[(1.0, 2400.0)]), run(&[(0.5, 300.0), (0.5, 1200.0)])];
    println!("fan coils: {} {} {} kWh of cold", little[COLD], much[COLD], unequal[COLD]);
    let (low, high) = (little[COLD].min(much[COLD]), little[COLD].max(much[COLD]));
    assert!(high - low > 1.0 && unequal[COLD] > low + 0.1 * (high - low) && unequal[COLD] < high - 0.1 * (high - low));
    // Half of the rooms with an emitter that dries nothing: the same as a fan that moves no air there. Then less cold is asked.
    let [half, still] = [run(&[(0.5, 1200.0)]), run(&[(0.5, 1200.0), (0.5, 0.0)])];
    near(half[COLD], still[COLD], 1e-10);
    assert!(half[COLD] < much[COLD] - 1.0);
    for fans in [&[][..], &[(0.0, 1500.0)], &[(0.6, 1500.0), (0.5, 1500.0)]] {
        let v = home(&s, fans);
        s.refused(&v, "stand in emitters with fans");
    }
}

/// A circuit of a home: its part of the heat or of the cold, and the number of its network.
type Circuits<'a> = &'a [(f64, usize)];

/// The home with fan coils, with each set of them on a circuit of its own, warm and cold, on one machine that heats and cools. The circuits join in common pipes, all in one network or in several, and an electric heater beside them has a part of the heat (pp. 519 to 524, 588, 603 and 656).
/// Circuits with their part of the flows, the lengths and the W are one circuit as large as all, and so are networks.
#[test]
fn a_home_with_circuits_of_several_emitters() {
    let mut s = site();
    const FANS: [f64; 4] = [50.0, 42.0, 8.0, 0.55];
    const HEATER: f64 = 0.2;
    // `floor`: the water of the last warm circuit.
    let home = |s: &Site, warm: Circuits, cold: Circuits, floor: [f64; 4], coils: usize, apart: bool| {
        let (emitter, cooler) = ([0.95, 0.5, 0.0, 1.8, 0.0, 1.0], [0.95, 0.5, 0.0, -1.8, 0.0, 1.1]);
        let water = |k: usize| if k + 1 == warm.len() { floor } else { FANS };
        let links: Vec<Vec<f64>> = warm.iter().enumerate().skip(1).map(|(k, (part, _))| joined(&[&[part * (1.0 - HEATER)], &warm_circuit(water(k), *part), &[0.0]])).collect();
        let warm_side = joined(&[&[4.0], &listed(&links), &[0.0, 0.0], &warm_circuit(water(0), warm[0].0)]);
        let chilled = [7.0, 12.0, 5.0, 1.0];
        let links: Vec<Vec<f64>> = cold.iter().skip(1).map(|(part, _)| joined(&[&[*part, 1.1 * part, 2.0], &cold_circuit(chilled, *part)])).collect();
        let cold_side = joined(&[&[5.0], &cooler, &[0.0], &listed(&links), &[2.0], &cold_circuit(chilled, cold[0].0)]);
        // The networks: their groups, and the common pipes and the pump by their part.
        let networks = |circuits: Circuits| -> Vec<(Vec<f64>, f64)> {
            (0..=circuits.iter().map(|c| c.1).max().unwrap()).map(|n| {
                let its = || circuits.iter().enumerate().filter(move |c| c.1.1 == n);
                let groups: Vec<f64> = its().map(|c| c.0 as f64).collect();
                (joined(&[&[groups.len() as f64], &groups]), its().map(|c| c.1.0).sum())
            }).collect()
        };
        let pipes = |part: f64| [20.0 * part, 0.25, 10.0 * part, 0.25, 1.0];
        let warm_nets = networks(warm);
        let others: Vec<Vec<f64>> = warm_nets[1..].iter().map(|(groups, part)| joined(&[groups, &pipes(*part), &[1.0, 40.0 * part]])).collect();
        let machines = if apart { warm_nets.len() } else { 1 };
        let shared = joined(&[&warm_nets[0].0, &pipes(warm_nets[0].1), &[4.0], &listed(&others), &[1.0, 40.0 * warm_nets[0].1]]);
        let cold_nets: Vec<Vec<f64>> = networks(cold).iter().enumerate().map(|(n, (groups, part))| {
            let machine = if apart { n as f64 } else { 0.0 };
            joined(&[&[machine], groups, &pipes(*part), &[1.0, 40.0 * part, 1.0, 1.0, machine]])
        }).collect();
        let fans: Vec<Vec<f64>> = cold.iter().map(|(w, _)| vec![*w, *w, 3.0, 0.0, 90.0 * w, 60.0 * w, 35.0 * w, 0.0, 1500.0 * w, 1100.0 * w, 750.0 * w]).collect();
        let by_need: Vec<Vec<f64>> = (0..coils).map(|k| vec![0.0, k as f64, 1.0, k as f64]).collect();
        let none = [0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0];
        let (mut machine, mut chiller) = (heat_pump(3).0, that_cools());
        // The W at rest are those of the heating.
        chiller[50] = machine[50];
        // kW and W of each of several equal machines.
        for m in [&mut machine, &mut chiller] {
            m[25..51].iter_mut().for_each(|x| *x /= machines as f64);
        }
        let heats = |shared: &[f64]| joined(&[&[1.0, 0.0, 1.0], shared, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 6900.0, 2.0], &machine]);
        let heating = if apart { warm_nets.iter().flat_map(|(groups, part)| heats(&joined(&[groups, &pipes(*part), &[1.0, 40.0 * part]]))).collect() } else { heats(&shared) };
        let cooling = vec![joined(&[&[0.0, 1.0, 0.0, 0.0], &chiller]); machines];
        let behind = joined(&[
            &[1.0 + machines as f64], &heating,
            &[1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 0.0], &[200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 2000.0, 0.0, 0.0],
            &listed(&cooling), &[0.0; 3], &[1.0, 469.15, 1250.0], &[0.0],
            &[1.0, 0.0], &listed(&fans), &listed(&cold_nets), &[0.0; 3],
            &[1.0, 0.0, HEATER, 1.0], &none, &[3.0, 9000.0], &[0.0; 2],
            &listed(&by_need),
        ]);
        home_in_parts(s, &emitter, &warm_side, &cold_side, &behind)
    };
    let one = [(1.0, 0)];
    let v = home(&s, &one, &one, FANS, 1, false);
    let whole = s.run(&v);
    println!("one circuit: {whole:?}");
    assert!(whole[3] > 1.0 && whole[4] > 0.5);
    for (warm, cold) in [
        (&[(0.1, 0), (0.3, 0), (0.2, 0), (0.4, 0)][..], &[(0.1, 0), (0.3, 0), (0.2, 0), (0.4, 0)][..]),
        (&[(0.3, 0), (0.3, 0), (0.4, 1)][..], &[(0.6, 1), (0.4, 0)][..]),
    ] {
        let v = home(&s, warm, cold, FANS, cold.len(), false);
        for (x, y) in s.run(&v).iter().zip(&whole) {
            near(*x, *y, 1e-8);
        }
    }
    // Two equal machines of half the size, each with half of every circuit.
    let halves = [(0.3, 0), (0.2, 0), (0.3, 1), (0.2, 1)];
    let v = home(&s, &halves, &halves, FANS, 4, true);
    for (x, y) in s.run(&v)[..28].iter().zip(&whole) {
        near(*x, *y, 1e-8);
    }
    // The floor has cooler water, in a network of its own: less is lost in its pipes.
    let (warm, cold) = ([(0.3, 0), (0.3, 0), (0.4, 1)], [(0.6, 0), (0.4, 0)]);
    let v = home(&s, &warm, &cold, [35.0, 28.0, 7.0, 0.55], 2, false);
    let floor = s.run(&v);
    println!("with a floor: {floor:?}");
    assert!(floor[35] < whole[35] - 1.0);
    let v = home(&s, &warm, &cold, FANS, 1, false);
    s.refused(&v, "no fans in 17");
    let v = home(&s, &warm, &[(0.1, 0), (1.0, 0)], FANS, 2, false);
    s.refused(&v, "leave nothing");
}

/// `reversible-heat-pump-with-a-tank.json`: a heat pump that also warms the tank, and heats and cools the floor.
#[test]
fn a_home_with_a_cooled_floor_and_a_tank() {
    let mut s = site();
    let v = reversible(&s, &joined(&[&[2.0], &heat_pump(3).0]), &of_the_tank(&performance_table(Machine::HotWater, &Known::Declared { cop: 2.7, pabs: 1.6 }).unwrap()), 2.0, &joined(&[&[0.0], &that_cools()]), &[]);
    let a = s.run(&v);
    println!("reversible heat pump with a tank: {a:?}");
    let j = read(&format!("{BUILDINGS}/reversible-heat-pump-with-a-tank.json"));
    same_uses(&a, j.get("year").unwrap().get("cep-of-a-building@building").unwrap());
    let checks = |k: &str| num(j.get("checks").unwrap(), k);
    for (x, k) in a[35..39].iter().zip(["heating asked of the generation, kWh", "heating given by the heat pump, kWh", "hot water asked of the tank, kWh", "hot water given by the tank, kWh"]) {
        near(*x, checks(k), 1e-8);
    }
    near(a[46], checks("cold given by the heat pump, kWh"), 1e-8);
    assert_eq!([a[40], a[42]], [checks("hours with hot water missing"), checks("heating season")]);
}
fn of_the_tank(t: &Table) -> Vec<f64> {
    joined(&[&cells(t, &[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0], &[-7.0, 2.0, 7.0, 20.0, 35.0]), &[1.0, -15.0, 63.0]])
}
/// That home. `heater` and `cooler` begin with their kinds, `by` is the kind of the hot water, and `more` stands behind item 10 of the building.
fn reversible(s: &Site, heater: &[f64], water: &[f64], by: f64, cooler: &[f64], more: &[f64]) -> Vec<f64> {
    let kind = if by == 6.0 { vec![6.0, 2.0] } else { vec![by] };
    let behind = joined(&[
        &[1.0, 1.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0],
        &[1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0], &kind, &[180.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.4, 1080.0], water,
        &[1.0, 1.0, 6900.0], heater,
        &[1.0, 0.0, 1.0, 0.0], cooler,
        &[0.0; 3], &[1.0, 469.15, 1250.0],
        &[0.0, 0.0],
        &[1.0, 0.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0],
        more,
    ]);
    cooled_home(s, &[[0.5, 0.5, 0.0, 1.8, 0.0, 1.0], [0.2, 0.5, 0.0, -1.8, 0.0, 1.0]], [38.0, 31.0, 7.0, 0.7], 0.0, [18.0, 21.0, 3.0, 1.2], &behind)
}

/// The same home with its machine on ground water, behind an exchanger.
#[test]
fn a_home_on_ground_water() {
    let mut s = site();
    let found = other("reversible-heat-pump-on-ground-water");
    const WATER: [f64; 4] = [3.5, 8.5, 13.5, 18.5];
    let warm = joined(&[&[4.0, 0.0, 2.0], &lines(&[23.5, 32.5, 42.5, 51.0, 60.0], &WATER, (8.5, 32.5), [4.7, 0.02, -0.015], [1.5, 0.0, 0.01]), &heat_pump(3).0[50..]]);
    let tank = joined(&[&lines(&[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0], &WATER, (8.5, 45.0), [3.2, 0.02, -0.012], [1.6, 0.0, 0.008]), &[1.0, -15.0, 63.0]]);
    let cold = joined(&[&[2.0, 0.0, 2.0, 5900.0], &lines(&[4.0, 9.5, 15.0, 20.5, 26.0], &[7.5, 12.5, 17.5, 22.5], (12.5, 9.5), [5.5, -0.02, 0.02], [1.3, 0.015, 0.0]), &that_cools()[50..]]);
    // The ground water, its pumps, and the exchanger with the second circuit.
    let source = [1.0, 3.0, 8.0, 14.0, 2.0, 4.0, 5.0, 2.0, 90.0, 60.0, 1.2, 1.3, 1010.0, 3900.0, 1800.0, 0.0];
    let v = reversible(&s, &warm, &tank, 6.0, &cold, &source);
    let a = s.run(&v);
    println!("home on ground water: {a:?}");
    timed("home on ground water", || drop(s.run(&v)));
    let year = found.get("year").unwrap().get("cep-of-a-building@building").unwrap();
    same_uses(&a, year);
    near(a[46], num(found.get("checks").unwrap(), "cold given by the heat pump, kWh"), 1e-8);

    // A power at rest of its own while it cools: 15 W more, refused without the rule. The heating and the hot water stay, and an hour of the cooling season that asks for no cold uses 15 Wh more.
    let mut own_rest = cold.clone();
    let at = own_rest.len() - that_cools()[50..].len();
    let rest = own_rest[at];
    own_rest[at] += 15.0;
    let other_rest = reversible(&s, &warm, &tank, 6.0, &own_rest, &source);
    s.refused(&other_rest, "same power at rest");
    let own = s.desk.rules("specification,OWN_REST_WHILE_COOLING=closest").unwrap();
    let mut hours = |rules: usize, v: &[f64]| {
        let a = s.desk.building_cep(s.place, rules, v, &[], true).unwrap();
        let from = a.len() - 8760 * (LOOK_BUILDING + LOOK_GROUP);
        (a[..from].to_vec(), a[from..from + 8760 * LOOK_BUILDING].to_vec(), a[from + 8760 * LOOK_BUILDING..].to_vec())
    };
    let was = hours(s.rules, &v);
    assert_eq!(hours(own, &v), was);
    let now = hours(own, &other_rest);
    let (mut idle, mut busy) = (0, 0);
    for i in 0..8760 {
        let (x, y) = (&was.1[i * LOOK_BUILDING..], &now.1[i * LOOK_BUILDING..]);
        let (heats, cools) = (was.2[i * LOOK_GROUP + 4] == 1.0, was.2[i * LOOK_GROUP + 5] == 1.0);
        // The heat of the cooling goes to the water that the exchanger brings back in the next hour, so the other uses feel a little of it.
        assert!((x[0] - y[0]).abs() < 0.5 && (x[2] - y[2]).abs() < 0.5, "hour {i}");
        let more = y[1] - x[1];
        if !cools {
            assert_eq!((x[1], y[1]), (0.0, 0.0));
        } else if x[1] <= rest {
            // In both seasons it counts for the heating, with the power of the heating.
            assert!(!heats || (x[1], y[1]) == (0.0, 0.0));
            // Without demand, for the part of the hour after the hot water.
            assert!((more - 15.0 * x[1] / rest).abs() < 0.05, "hour {i}: {more}");
            idle += 1;
        } else {
            // What it absorbs at full load and at its minimum load, from the table and `Ccp`, does not depend on the power at rest. Below them it grows. Between them it falls a little:
            // Eqs. 1307 to 1314 give 730.7 Wh with 15 W at rest and 723.1 with 30, for 1300 W at full load, 0.3 and 1.1, and 0.6 of the load.
            assert!((-10.0..15.0 + 1e-9).contains(&more), "hour {i}: {more}");
            busy += 1;
        }
    }
    println!("own power at rest: {idle} hours without cold, {busy} with, {} and {}", was.0[4], now.0[4]);
    assert!(idle > 100 && busy > 100);

    let mut elsewhere = warm.clone();
    elsewhere[1] = 1.0;
    s.refused(&reversible(&s, &elsewhere, &tank, 6.0, &cold, &source), "on the same source");
    s.refused(&reversible(&s, &warm, &tank, 6.0, &cold, &[]), "not in the list");
}

#[test]
fn what_is_refused() {
    let mut s = site();
    let good = block(&mut s, &[0.0, 0.0, 0.0]);
    let end = good.len();
    s.refused(&good[..end - 1], "too short");
    // An electric heater in place of the boiler that warms the tank.
    let kind = end - 9 - 10;
    let mut other = good.clone();
    assert_eq!(other[kind], 1.0);
    other.splice(kind..kind + 10, [0.0, 40000.0]);
    s.refused(&other, "CEP-HEATER");
    // The timetables that are built in.
    let mut desk = Desk::conventional().unwrap();
    let place = desk.place(&weather()).unwrap();
    let rules = desk.rules("").unwrap();
    let mut other = good.clone();
    other[3] = 0.0;
    assert!(desk.building_cep(place, rules, &other, &[], false).unwrap_err().starts_with("CEP-NO-MOBILITY"));
}

/// A building of another use with one group, the walls of the office, its electric radiators and a small tank with an element.
struct Work<'a> {
    usage: u8,
    /// Those of the office if it has none.
    timetables: Option<String>,
    rooms: Kinds<'a>,
    spread: bool,
    q4: f64,
    shutter: [f64; 3],
    noise: f64,
    /// Share of every window that opens, `Rouvmax_b`.
    opens: f64,
    fans: Vec<Vec<f64>>,
    aired: Vec<Vec<f64>>,
    /// Water at 40 °C a week, and how often an hour it fills its pipes.
    litres: f64,
    plugs: f64,
    /// The ventilation with its powers.
    system: Vec<f64>,
    /// The list of its generations for several groups, and that of those that cool.
    generations: Vec<f64>,
    /// The list of its lifts.
    lifts: Vec<f64>,
    dh: f64,
}
fn office() -> Work<'static> {
    let litres = 1.25 * 480.0 * (1.0 - 0.5 * 0.05) * (1.0 - 0.05);
    Work { usage: 3, timetables: None, rooms: OFFICE_ROOMS, spread: false, q4: 1.0, shutter: [2.0, 1.0, 0.0], noise: 0.0, opens: 0.3, fans: vec![], aired: vec![], litres, plugs: 2.0, system: joined(&[&work_unit([0.0; 2], [0.0; 2], &[0.0]), &[0.0]]), generations: vec![0.0; 2], lifts: vec![0.0], dh: 420.314169643 }
}
fn work(s: &mut Site, j: &Json, w: &Work) -> Vec<f64> {
    let t = s.desk.timetables(&w.timetables.clone().unwrap_or_else(|| std::fs::read_to_string(format!("{BUILDINGS}/{OFFICE}-timetables.json")).unwrap())).unwrap();
    let house = j.get("house").unwrap();
    let area = num(house, "A_gr");
    let numbers = Numbers {
        area, reference: num(house, "SU_gr"), volume: num(house, "V"), adults: 0.0, q4: w.q4, flows: [0.0; 2], u: [1.3, 1.2], u_roof: [1.6, 1.5],
        factors: [0.42, 0.05, 0.0, 0.6, 0.0, 0.04, 0.03, 0.0, 0.05, 0.02], shutter: w.shutter, opens: w.opens, noise: w.noise,
    };
    joined(&[
        &[VERSION, 1.0, w.usage as f64, t as f64, 1.0, 0.0, 100.0, 0.3, 1.0, 0.0, 0.0, 0.0, 0.0, 20.0, 100.0, 1.0],
        &common::part(house, j, s.moisture, &numbers),
        &[w.spread as u8 as f64],
        &room_kinds(w.rooms),
        &list(j, "windows").iter().map(|w| w.get("type_baie_l").map_or(2.0, |x| x.num().unwrap())).collect::<Vec<_>>(),
        // Radiant panels with an optimiser, and equipment of the group for both services.
        &[0.7, 0.5, 0.2, 1.8, 0.0, 1.0, 2.0, -9.5, 1.0, 1.0, 1.0],
        &small_tank_and_radiators(area, w.litres, w.plugs),
        &[0.0],
        &listed(&w.fans),
        &listed(&w.aired),
        &[0.0, 1.0],
        &w.system,
        &w.generations,
        &w.lifts,
        &[0.0, 0.0, 1.0, w.dh, 1150.0],
    ])
}
/// The answer beside the year of the specification: heating, cooling, hot water, light, fans, distribution, lifts and appliances, and what they cost together.
fn compare(a: &[f64], year: &Json, checks: &Json) {
    let cep = year.get("cep-of-a-building@building").unwrap();
    for (x, k) in a[3..11].iter().zip(list(cep, "O_Cef_imp")) {
        near(*x, k.num().unwrap(), 1e-8);
    }
    near(a[0], per_year(cep, "Cep"), 1e-8);
    near(a[1], per_year(cep, "Cepnr"), 1e-8);
    near(a[2], num(cep, "SREF"), 0.0);
    assert_eq!(a[32], num(checks, "hours with hot water missing"));
}

/// `office-with-electric-radiators.json`, calculation Th-C.
#[test]
fn the_office() {
    let mut s = site();
    let v = work(&mut s, &read(&format!("{BUILDINGS}/{OFFICE}-house.json")), &office());
    let a = s.run(&v);
    println!("office: {a:?}");
    timed("office", || drop(s.run(&v)));
    let j = read(&format!("{BUILDINGS}/{OFFICE}.json"));
    let year = |k: &str| j.get("calculations").unwrap().get(k).unwrap();
    compare(&a, year("Th-C").get("year").unwrap(), year("Th-C").get("checks").unwrap());
}

/// The rule for the leak in the roof of a tall zone, as in `uses.rs`.
#[test]
fn the_roof_leak_of_a_tall_office() {
    let mut s = site();
    let v = work(&mut s, &read(&format!("{BUILDINGS}/{OFFICE}-house.json")), &office());
    let [low, same, list, tables] = [(12.0, ""), (12.0, ",ROOF_LEAK_AT_ZONE_HEIGHT"), (24.0, ""), (24.0, ",ROOF_LEAK_AT_ZONE_HEIGHT")].map(|(height, rule)| {
        s.rules = s.desk.rules(&format!("specification{rule}")).unwrap();
        s.run(&common::of_height(&v, 6.0, height))
    });
    println!("office of 24 m: heating {} and {}", list[3], tables[3]);
    assert!(low == same && list[3] != tables[3] && (tables[3] / list[3] - 1.0).abs() < 0.2);
}

/// Fixed lamps of 5 W/m² that need nothing for a lux, the least of Table 77 (p. 477), are enough: people add no lamps, as with those that give exactly the 500 lx asked for (p. 481).
#[test]
fn an_office_whose_lamps_are_enough() {
    let mut s = site();
    let j = read(&format!("{BUILDINGS}/{OFFICE}-house.json"));
    const ENOUGH: Kinds = &[
        ("office", 0.62, 0.8, [5.0, 0.1, 1.0, 2.0, 2.0, 500.0, 0.01]),
        ("meeting-room", 0.12, 0.7, [6.0, 0.1, 4.0, 2.0, 1.0, 0.0, 0.0]),
        ("circulation", 0.22, 0.15, [3.0, 0.1, 3.0, 1.0, 1.0, 0.0, 0.0]),
        ("toilets", 0.04, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),
    ];
    const FREE: Kinds = &[
        ("office", 0.62, 0.8, [5.0, 0.1, 1.0, 2.0, 2.0, 500.0, 0.0]),
        ("meeting-room", 0.12, 0.7, [6.0, 0.1, 4.0, 2.0, 1.0, 0.0, 0.0]),
        ("circulation", 0.22, 0.15, [3.0, 0.1, 3.0, 1.0, 1.0, 0.0, 0.0]),
        ("toilets", 0.04, 0.0, [4.0, 0.1, 3.0, 0.0, 1.0, 0.0, 0.0]),
    ];
    let [enough, free, before] = [ENOUGH, FREE, OFFICE_ROOMS].map(|rooms| {
        let v = work(&mut s, &j, &Work { rooms, ..office() });
        s.run(&v)
    });
    assert_eq!(enough, free);
    assert!(free[6] < before[6]);
}

/// The same rules as in `uses.rs`, in the office with its balanced unit. The unit blows in air of 1.2 · 293 in place of 1.2 · 292 kg·K/m³ and without the factor for its moisture, up to 1 % more kilograms. They come from its exchanger, and as much less enters through the leaks from outdoors, so the heating falls a little.
#[test]
fn rules_for_an_office() {
    let mut s = site();
    let v = work(&mut s, &read(&format!("{BUILDINGS}/{OFFICE}-house.json")), &office());
    let [text, dry, start, supply, both] = ["", ",AIR_DENSITY_WITHOUT_HUMIDITY", ",HEATING_START_SUM", ",SUPPLY_AIR_DENSITY_AT_20C", ",SUPPLY_AIR_DENSITY_AT_20C,AIR_DENSITY_WITHOUT_HUMIDITY"].map(|more| {
        s.rules = s.desk.rules(&format!("specification{more}")).unwrap();
        s.run(&v)[3]
    });
    println!("heating of an office: {text} without moisture {dry} start {start} supply {supply} both {both}");
    assert!(dry > text && dry < 1.01 * text && start != text);
    assert!(supply < text && supply > 0.99 * text && both < dry);
    // Its exchanger has no coil against frost. With the rule it keeps its heat in the coldest hours.
    s.rules = s.desk.rules("specification,EXCHANGER_RUNS_IN_FROST").unwrap();
    let runs = s.run(&v)[3];
    println!("heating of an office whose exchanger never stops: {runs}");
    assert!(runs < text);
}

/// The floor of the office, which has no sun, behind a space without a floor that is as cold as outdoors, and then behind one that keeps some warmth.
#[test]
fn a_space_as_cold_as_outdoors_changes_nothing() {
    let mut s = site();
    let j = read(&format!("{BUILDINGS}/{OFFICE}-house.json"));
    let j2 = common::behind_glass(&j, &["floor above a crawl space, which is in its U"]);
    let plain = work(&mut s, &j, &office());
    let behind = |s: &mut Site, u: f64| {
        let space = common::space(&[[10.0, 0.0, 90.0, u, 0.0, 0.0, 0.0, 0.0, 0.0]], [0.0, 0.0, 0.0, 0.0, 0.0, 15.0, 0.0], &[(0, &j2)]);
        let v = joined(&[&work(s, &j2, &office()), &[0.0; 5], &[1.0], &space]);
        s.run(&v)
    };
    let a = s.run(&plain);
    for (x, y) in behind(&mut s, 1e10).iter().zip(&a) {
        near(*x, *y, 1e-6);
    }
    assert!(behind(&mut s, 5.0)[3] < a[3] - 1.0);
}

/// One of the buildings of `other-energy.json`: the office with another use, other sizes and another system. The answer behind its first eight uses.
fn other(name: &str) -> Json {
    thbce::json::parse(&std::fs::read_to_string("tests/other-energy.json").unwrap()).unwrap().get("buildings").unwrap().get(name).unwrap().clone()
}
fn other_work(name: &str, changes: impl FnOnce(&mut Work)) -> (Vec<f64>, Json) {
    let mut s = site();
    let found = other(name);
    let own = found.get("house").unwrap().get("house").unwrap();
    let Json::Obj(mut j) = read(&format!("{BUILDINGS}/{OFFICE}-house.json")) else { panic!() };
    j.iter_mut().find(|x| x.0 == "house").unwrap().1 = own.clone();
    let mut w = Work { usage: own.get("Usage_number").unwrap().str().unwrap().parse().unwrap(), timetables: own_timetables(name), litres: 480.0 * 0.92625, dh: 500.0, ..office() };
    changes(&mut w);
    let v = work(&mut s, &Json::Obj(j), &w);
    let a = s.run(&v);
    println!("{name}: {a:?}");
    compare(&a, found.get("year").unwrap(), found.get("checks").unwrap());
    assert_eq!(a[29], num(found.get("checks").unwrap(), "hours in which heating may run"));
    (a, found)
}

/// The office with the venetian blinds that `other-uses.json` describes (`other-energy.json`).
#[test]
fn an_office_with_venetian_blinds() {
    let mut s = site();
    let found = other("office-with-venetian-blinds");
    let mut v = work(&mut s, &read(&format!("{BUILDINGS}/{OFFICE}-house.json")), &Work { dh: 500.0, ..office() });
    venetian_blinds(&mut v, read("tests/other-uses.json").get("buildings").unwrap().get("office-with-venetian-blinds").unwrap(), 0.3, false, true);
    let a = s.run(&v);
    println!("office with venetian blinds: {a:?}");
    compare(&a, found.get("year").unwrap(), found.get("checks").unwrap());
    // A screen against glare inside takes light away, and with these blinds nothing else: the lamps burn longer.
    let b = s.run(&common::with_screens(&v));
    println!("lamps {} and with screens {}", a[6], b[6]);
    assert!(b[6] > a[6] + 0.01);
}

/// The unit warms the fresh air to 18 °C and keeps frost out of its exchanger, with water of an electric boiler outdoors.
#[test]
fn an_office_with_treated_air() {
    let (a, found) = other_work("office-with-treated-air", |w| {
        w.litres = office().litres;
        // A coil against frost, with 5 °C as the limit behind the exchanger, and one that warms the air while it is colder than 15 °C outdoors.
        let n = w.system.len();
        (w.system[n - 10], w.system[n - 9]) = (5.0, 1.0);
        w.system.splice(n - 3..n - 2, [1.0, 15.0, 18.0]);
        // Water of 50 and 40 °C with a flow that changes, 20 m inside and 10 m outside.
        let pipes = [0.0, 2.0, 0.0, 2.0, 50.0, 40.0, 10.0, 20.0, 15.0, -9.5, 0.8, 0.05, 30.0, 20.0, 0.2, 10.0, 0.2, 1.0];
        w.generations = joined(&[&[1.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 7], &[0.0, 1.0, 0.0, 1.0], &pipes, &[0.0, 0.0, 1.0, 9000.0, 0.0, 9000.0, 0.0]]);
    });
    near(a[36], num(found.get("checks").unwrap(), "heat given to the coils, kWh"), 1e-8);
}

/// Extraction alone, whose fan runs slower while the school is empty, rooms that people air by opening windows, and a lift.
#[test]
fn a_school_with_a_lift() {
    let (a, found) = other_work("school", |w| {
        w.rooms = SCHOOL_ROOMS;
        w.noise = 1.0;
        w.litres *= 0.2;
        w.plugs = 3.0;
        w.aired = vec![vec![500.0, 100.0, 60.0, 60.0], vec![0.0, 60.0, 10.0, 0.0]];
        w.system = vec![0.0, 0.0, 0.0, 1.0, 0.0, 3.0, 0.0, 0.0, 2.0, 300.0, 20.0, 0.9, 1.3, 0.0, 0.0, 120.0, 0.0, 1.0, 1.15, 0.0, 0.0, 20.0, 110.0, 0.0];
        w.lifts = vec![1.0, 2.0, 1000.0, 0.6, 6.0, 2.0, 0.0, 0.0, 0.0, 1.0, 0.0, 60.0, 1000.0];
    });
    // Behind it stands the number of the only group.
    near(a[a.len() - 2], num(found.get("checks").unwrap(), "electricity of the lift, kWh"), 1e-8);
}

/// A unit that runs faster at night against heat, in the whole year.
#[test]
fn a_canteen() {
    other_work("canteen", |w| {
        w.rooms = CANTEEN_ROOMS;
        w.noise = 2.0;
        w.litres *= 4.5;
        w.system = joined(&[&work_unit([2000.0, 2200.0], [700.0, 800.0], &[2.0, 22.0, 6.0, 24.0, 21.0, 2.0, 10.0, 1.0, 5.0, 25.0, 23.0, 4.0, 12.0]), &[0.0]]);
    });
}

/// 8 m high, with ceiling fans, whose electricity counts as ventilation.
#[test]
fn a_sports_hall() {
    other_work("sports-hall", |w| {
        w.rooms = SPORTS_ROOMS;
        w.litres *= 13.2;
        w.fans = vec![vec![6.0, 0.45 * 480.0, 1.0, 1.0, 1.0, 2.0, 0.0, 0.0, 90.0, 0.0, 25000.0, 1.0], vec![3.0, 0.2 * 480.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 60.0, 2.0, 16000.0, 2.0]];
    });
}

/// Use 16: 4.7 litres a week for each m², the number of the workbook that the reading restaurant-open-six-days takes, and pipes that fill three times in an hour with draws (Table 279, p. 1072).
#[test]
fn a_restaurant() {
    other_work("restaurant", |w| {
        w.rooms = RESTAURANT_ROOMS;
        w.litres *= 4.7;
        w.plugs = 3.0;
    });
}

/// Use 17: lamps of 3 W/m² in a sales area count as 4.5 (p. 481), and an hour with half of the light and the ventilation has the fans of an occupied one.
#[test]
fn a_shop() {
    other_work("shop", |w| {
        w.rooms = SHOP_ROOMS;
        w.q4 = 3.0;
        w.litres *= 0.24;
    });
}

/// Use 18: much hot water from a small tank, which is often too cold.
#[test]
fn changing_rooms() {
    other_work("changing-rooms", |w| {
        w.rooms = CHANGING_ROOMS;
        w.litres *= 79.0;
    });
}

/// Use 21: 21 °C by day, and 25.2 L/m² of hot water a week.
#[test]
fn a_health_establishment_by_day() {
    other_work("health-by-day", |w| {
        w.rooms = HEALTH_ROOMS;
        w.litres *= 25.2;
    });
}

/// Use 23: 15 °C, two weeks of holidays at 7 °C, and the declared lamps of a hall of large volume and of the rooms beside it.
#[test]
fn a_workshop() {
    other_work("workshop", |w| {
        w.rooms = WORKSHOP_ROOMS;
        w.q4 = 3.0;
        w.opens = 0.1;
        w.litres *= 0.24;
    });
}

/// Use 9: bedrooms with the lamps of the Bbio instead of those of the project (p. 473), 19 L/m² of hot water a week, and pipes that fill four times an hour.
#[test]
fn a_hotel_by_night() {
    other_work("hotel", |w| {
        w.rooms = HOTEL_ROOMS;
        w.noise = 1.0;
        w.litres *= 18.98;
        w.plugs = 4.0;
    });
}

/// A part of the office of `partly_cooled`, 0 the meeting rooms and 1 the work rooms. `served`: what heats it, whether it makes its hot water, and homes. `machines` stand in its own equipment.
fn office_part(j: &Json, i: usize, moisture: f64, served: &[f64; 3], emitter: &[f64; 6], machines: &[f64], cooled: &[f64]) -> Vec<f64> {
    let g = &list(j, "groups")[i];
    let own = g.get("house").unwrap();
    let area = num(own, "A_gr");
    let numbers = Numbers {
        area, reference: area, volume: num(own, "V"), adults: 0.0, q4: 1.0, flows: [0.0; 2], u: [1.3, 1.2], u_roof: [1.6, 1.5],
        factors: [0.42, 0.05, 0.0, 0.6, 0.0, 0.04, 0.03, 0.0, 0.05, 0.02], shutter: [2.0, 1.0, 0.0], opens: 0.3, noise: 0.0,
    };
    let mut own = small_tank_and_radiators(area, 1.25 * area * 0.92625, 2.0);
    own.truncate(own.len() - 2);
    joined(&[
        &[0.0, 0.0, 0.0, 0.0, 20.0, 100.0, 1.0],
        &common::part(j.get("house").unwrap(), g, moisture, &numbers),
        &[0.0],
        &room_kinds(OFFICE_ROOMS),
        &vec![2.0; list(g, "windows").len()],
        emitter,
        &[2.0, -9.5],
        served,
        &own,
        machines,
        &[0.0; 2],
        cooled,
    ])
}

fn office_unit(i: usize) -> Vec<f64> {
    joined(&[&part_unit(i as f64, [0.3, 0.7][i], [0.0; 2], [0.0; 2], &[0.0]), &[0.0]])
}

/// An office in two parts. A reversible heat pump heats and cools the meeting rooms, and electric radiators heat the rest. Each has its own unit and its own small tank.
#[test]
fn an_office_cooled_in_one_part() {
    let mut s = site();
    let t = s.desk.timetables(&std::fs::read_to_string(format!("{BUILDINGS}/{OFFICE}-timetables.json")).unwrap()).unwrap();
    let found = other("partly-cooled-office");
    let j = found.get("house").unwrap();
    let [warm, cold] = split_unit();
    let own_split = joined(&[&[4.0], &warm, &[1.0, 0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 2.0, 1.0], &cold]);
    let warm_air = [0.95, 0.5, 0.0, 1.8, 0.0, 1.0];
    let meeting = office_part(j, 0, s.moisture, &[1.0; 3], &warm_air, &own_split, &[0.0]);
    // The same machine as one for the air of several groups, here of one.
    let shared = office_part(j, 0, s.moisture, &[3.0, 1.0, 1.0], &warm_air, &[0.0; 2], &[2.0, 0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 2.0]);
    // Radiant panels of 16 kW.
    let work = office_part(j, 1, s.moisture, &[1.0; 3], &[0.7, 0.5, 0.2, 1.8, 0.0, 1.0], &[3.0, 16000.0, 0.0], &[0.0]);
    let office = |meeting: Vec<f64>| joined(&[&[VERSION, 1.0, 3.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&[meeting, work.clone()]), &listed(&[0, 1].map(office_unit)), &[0.0; 5], &[1.0, 500.0, 1150.0, 500.0, 1150.0]]);
    let (v, shared) = (office(meeting), office(shared));
    let a = s.run(&v);
    println!("partly cooled: {a:?}");
    timed("partly cooled", || drop(s.run(&v)));
    let (year, checks) = (found.get("year").unwrap(), found.get("checks").unwrap());
    let cep = year.get("cep-of-a-building@building").unwrap();
    for (x, k) in a[3..11].iter().zip(list(cep, "O_Cef_imp")) {
        near(*x, k.num().unwrap(), 1e-8);
    }
    near(a[0], per_year(cep, "Cep"), 1e-8);
    assert_eq!([a[29], a[30], a[36], a[37]], [num(checks, "hours in which heating may run, meeting-rooms"), num(checks, "hours in which cooling may run"), num(checks, "hours in which heating may run, work-rooms"), 0.0]);
    assert!(a[4] > 0.5 && a[28] == 0.0 && a[35] > 0.0);
    let b = s.run(&joined(&[&shared, &[1.0, 1.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0], &warm, &[1.0], &cold]));
    for (x, y) in b[..19].iter().zip(&a) {
        near(*x, *y, 1e-12);
    }
}

/// The meeting rooms of that office take their heat and their cold from two sources, and what the parts give is worked out from the hours beside the engine.
/// - Two machines of half the size, each with half of the heat and of the cold, are one whole machine.
/// - A machine for all cold and a part of the heat, with electric radiators for the rest, gives the same if a generation is the electric heater, through pipes without a length.
/// - Each source gets its own part of the need in every hour, and the parts add up to it.
#[test]
fn an_office_with_two_sources_of_heat_and_cold() {
    let mut s = site();
    let t = s.desk.timetables(&std::fs::read_to_string(format!("{BUILDINGS}/{OFFICE}-timetables.json")).unwrap()).unwrap();
    let found = other("partly-cooled-office");
    let j = found.get("house").unwrap();
    // A machine of this size: kW of its table and W at rest.
    let sized = |size: f64| {
        let [mut warm, mut cold] = split_unit();
        warm[25..51].iter_mut().chain(&mut cold[20..41]).for_each(|x| *x *= size);
        [warm, cold]
    };
    let cold_air = [0.95, 0.5, 0.0, -1.8, 0.0, 1.0];
    let office = |s: &Site, served: &[f64; 3], machines: &[f64], cooled: &[f64], generations: &[f64], beside: &[Vec<f64>], cools: &[Vec<f64>]| {
        let meeting = office_part(j, 0, s.moisture, served, &[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], machines, cooled);
        let work = office_part(j, 1, s.moisture, &[1.0; 3], &[0.7, 0.5, 0.2, 1.8, 0.0, 1.0], &[3.0, 16000.0, 0.0], &[0.0]);
        joined(&[&[VERSION, 1.0, 3.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&[meeting, work]), &listed(&[0, 1].map(office_unit)), generations, &[0.0; 4], &[1.0, 500.0, 1150.0, 500.0, 1150.0], &[0.0; 6], &listed(beside), &[0.0], &listed(cools)])
    };
    // A machine in item 4, and the same in the list beside it: no hot water, a part of the heat, and its part of the cold with the flag of a machine for both.
    let own = |size: f64| {
        let [warm, cold] = sized(size);
        joined(&[&[4.0], &warm, &[1.0], &cold_air, &[0.0, 1.0], &cold])
    };
    let none = [0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0];
    let heats = |part: f64, heater: &[f64]| joined(&[&[0.0, part, 1.0], &none, heater]);
    let split = |part: f64, size: f64| heats(part, &joined(&[&[4.0], &sized(size)[0]]));
    let cools = |at: f64, part: f64, size: f64| joined(&[&[at, part, part, 1.0], &sized(size)[1]]);

    let v = office(&s, &[1.0; 3], &own(1.0), &[0.0], &[0.0], &[], &[]);
    let whole = s.run(&v);
    let v = office(&s, &[1.0; 3], &own(0.5), &[0.0], &[0.0], &[split(0.5, 0.5)], &[cools(0.0, 0.5, 0.5)]);
    let halves = s.run(&v);
    assert!(whole[4] > 0.5 && whole[3] > 1.0);
    for (x, y) in halves[..19].iter().zip(&whole) {
        near(*x, *y, 1e-10);
    }

    // All cold and 40 % of the heat from the machine.
    let radiators = office(&s, &[1.0; 3], &own(1.0), &[0.0], &[0.0], &[heats(0.6, &[3.0, 9000.0])], &[]);
    let pipes = [2.0, 2.0, 2.0, 50.0, 42.0, 8.0, 20.0, 15.0, -9.5, 0.55, 0.05, 0.0, 0.0, 0.25, 0.0, 0.0, 1.0];
    let generation = joined(&[&[1.0, 1.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 9000.0, 0.0, 9000.0]]);
    let cooled = joined(&[&[4.0], &cold_air, &[0.0]]);
    let shared = |s: &Site, beside: &[Vec<f64>], cools: &[Vec<f64>]| office(s, &[0.0, 1.0, 1.0], &joined(&[&[0.0, 0.0], &pipes]), &cooled, &generation, beside, cools);
    let v = shared(&s, &[split(0.4, 1.0)], &[cools(0.0, 1.0, 1.0)]);
    let [a, b] = [&radiators, &v].map(|v| s.run(v));
    println!("two sources: {a:?} {b:?}");
    for (x, y) in b[3..11].iter().zip(&a[3..11]) {
        near(*x, *y, 1e-8);
    }
    // The machine for the cold in two halves beside the generation.
    let v = shared(&s, &[split(0.2, 0.5), split(0.2, 0.5)], &[cools(1.0, 0.5, 0.5), cools(0.0, 0.5, 0.5)]);
    for (x, y) in s.run(&v)[..19].iter().zip(&b) {
        near(*x, *y, 1e-10);
    }

    // Hour by hour in kWh: 60 % of the need for the generation, and the machine for the rest, with the electricity of both in one use.
    let v = shared(&s, &[split(0.4, 1.0)], &[cools(0.0, 1.0, 1.0)]);
    let all = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
    let (year, hours) = all.split_at(all.len() - 8760 * (LOOK_BUILDING + 2 * LOOK_GROUP));
    let need: f64 = hours[8760 * LOOK_BUILDING..][..8760 * LOOK_GROUP].chunks(LOOK_GROUP).map(|h| h[2]).sum::<f64>() / 1000.0;
    near(year[42], 0.6 * need, 1e-8);
    near(year[43], 0.6 * need, 1e-8);

    // The generation also heats the work rooms, which have nothing else, and the machine stays with the meeting rooms. What cannot be given in an hour is asked again in the next, of the heaters for both.
    let common = |s: &mut Site, power: f64| {
        let pipes = joined(&[&[0.0, 0.0], &pipes]);
        let meeting = office_part(j, 0, s.moisture, &[0.0, 1.0, 1.0], &[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], &pipes, &cooled);
        let work = office_part(j, 1, s.moisture, &[0.0, 1.0, 1.0], &[0.7, 0.5, 0.2, 1.8, 0.0, 1.0], &pipes, &[0.0]);
        let generation = joined(&[&[1.0, 1.0, 0.0, 1.0, 2.0, 0.0, 1.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, power, 0.0, power]]);
        let v = joined(&[&[VERSION, 1.0, 3.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&[meeting, work]), &listed(&[0, 1].map(office_unit)), &generation, &[0.0; 4], &[1.0, 500.0, 1150.0, 500.0, 1150.0], &[0.0; 6], &listed(&[split(0.4, 1.0)]), &[0.0], &listed(&[cools(0.0, 1.0, 1.0)])]);
        s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap()
    };
    // With enough power it is as good as heaters for each.
    for (x, y) in common(&mut s, 25000.0)[3..11].iter().zip(&a[3..11]) {
        near(*x, *y, 1e-8);
    }
    let power = 4000.0;
    let all = common(&mut s, power);
    let (year, hours) = all.split_at(all.len() - 8760 * (LOOK_BUILDING + 2 * LOOK_GROUP));
    let (groups, mut rest, mut given, mut short) = (&hours[8760 * LOOK_BUILDING..], 0.0, 0.0, 0);
    for h in 0..8760 {
        let need = |k: usize| groups[(8760 * k + h) * LOOK_GROUP + 2];
        let asked = 0.6 * need(0) + need(1) + rest;
        // Both alone are below the limit in many of these hours.
        short += (asked > power && need(0).max(need(1)) < power) as u32;
        let gives = f64::min(asked, power);
        given += gives;
        rest = asked - gives;
    }
    println!("common heaters: {:?}, {short} hours above the limit by the sum", &year[..52]);
    near(year[43], given / 1000.0, 1e-8);
    assert!(short > 10 && year[4] > 0.5, "{short}");

    // More than the whole, less than it, a machine that is given twice, one beside nothing, and one that does nothing.
    let beside = [split(0.4, 1.0)];
    for part in [0.9, 1.1] {
        s.refused(&shared(&s, &beside, &[cools(0.0, part, 1.0)]), "BESIDE");
    }
    s.refused(&shared(&s, &beside, &[]), "BESIDE");
    s.refused(&shared(&s, &[split(0.4, 1.0), split(0.1, 1.0)], &[cools(0.0, 0.5, 1.0), cools(0.0, 0.5, 1.0)]), "BESIDE");
    s.refused(&office(&s, &[1.0; 3], &own(1.0), &[0.0], &[0.0], &beside, &[cools(0.0, 1.0, 1.0)]), "BESIDE");
    s.refused(&office(&s, &[1.0; 3], &own(1.0), &[0.0], &[0.0], &[heats(0.0, &[0.0])], &[]), "BESIDE");
    s.refused(&office(&s, &[1.0; 3], &[3.0, 9000.0, 0.0], &[0.0], &[0.0], &beside, &[cools(0.0, 1.0, 1.0)]), "BESIDE");
}

/// The meeting rooms of that office with an air-to-air machine whose three kinds of indoor units follow the need, each with its own fan, and with a part of the heat from electric heaters: as a machine of the group with heaters beside it,
/// and as a machine beside the common heaters of a generation. Units with the same air for each part of the rooms are one large unit, and with unequal air the sum lies between those with the air of each.
#[test]
fn an_office_with_three_kinds_of_indoor_units() {
    let mut s = site();
    let t = s.desk.timetables(&std::fs::read_to_string(format!("{BUILDINGS}/{OFFICE}-timetables.json")).unwrap()).unwrap();
    let found = other("partly-cooled-office");
    let j = found.get("house").unwrap();
    let [warm, cold] = split_unit();
    let cold_air = [0.95, 0.5, 0.0, -1.8, 0.0, 1.0];
    let none = [0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0];
    // Each fan: its share of the units, and m³/h at high speed. Together they have 40 % of the heat and all cold.
    let moisture = s.moisture;
    let office = |own: bool, fans: &[(f64, f64)], by_need: &[Vec<f64>]| {
        let fans: Vec<Vec<f64>> = fans.iter().map(|(share, air)| vec![0.4 * share, *share, 3.0, 0.0, 210.0 * share, 140.0 * share, 80.0 * share, 0.0, *air, 0.7 * air, 0.5 * air]).collect();
        let (served, machines, cooled, generations, beside, cools) = if own {
            ([1.0; 3], joined(&[&[4.0], &warm, &[1.0], &cold_air, &[0.0, 1.0], &cold]), vec![0.0], vec![0.0], joined(&[&[0.0, 0.6, 1.0], &none, &[3.0, 9000.0]]), vec![])
        } else {
            let pipes = [0.0, 0.0, 2.0, 2.0, 2.0, 50.0, 42.0, 8.0, 20.0, 15.0, -9.5, 0.55, 0.05, 0.0, 0.0, 0.25, 0.0, 0.0, 1.0];
            let heaters = joined(&[&[1.0, 1.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 9000.0, 0.0, 9000.0]]);
            ([0.0, 1.0, 1.0], pipes.to_vec(), joined(&[&[4.0], &cold_air, &[0.0]]), heaters, joined(&[&[0.0, 0.4, 1.0], &none, &[4.0], &warm]), vec![joined(&[&[0.0, 1.0, 1.0, 1.0], &cold])])
        };
        let meeting = office_part(j, 0, moisture, &served, &[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], &machines, &cooled);
        let work = office_part(j, 1, moisture, &[1.0; 3], &[0.7, 0.5, 0.2, 1.8, 0.0, 1.0], &[3.0, 16000.0, 0.0], &[0.0]);
        let v = joined(&[&[VERSION, 1.0, 3.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&[meeting, work]), &listed(&[0, 1].map(office_unit)), &generations, &[0.0; 4], &[1.0, 500.0, 1150.0, 500.0, 1150.0],
            &[0.0, 1.0, 0.0], &listed(&fans), &[0.0; 4], &listed(&[beside]), &[0.0], &listed(&cools)]);
        if by_need.is_empty() { v } else { joined(&[&v, &listed(by_need)]) }
    };
    let coils = |cooler: f64, fans: &[f64]| vec![joined(&[&[0.0, cooler, fans.len() as f64], fans])];
    let three = [0.0, 1.0, 2.0];
    let mut answers = Vec::new();
    for (own, cooler) in [(true, 0.0), (false, 1.0)] {
        let mut run = |fans: &[(f64, f64)], by_need: &[Vec<f64>]| s.run(&office(own, fans, by_need));
        let one = run(&[(1.0, 2400.0)], &coils(cooler, &[0.0]));
        for (x, y) in run(&[(0.5, 1200.0), (0.3, 720.0), (0.2, 480.0)], &coils(cooler, &three)).iter().zip(&one) {
            near(*x, *y, 1e-10);
        }
        // Without the list all units keep 9 °C.
        let fixed = run(&[(1.0, 2400.0)], &[]);
        let [little, much, unequal] = [run(&[(1.0, 1200.0)], &coils(cooler, &[0.0])), run(&[(1.0, 4800.0)], &coils(cooler, &[0.0])), run(&[(0.5, 600.0), (0.3, 1440.0), (0.2, 480.0)], &coils(cooler, &three))];
        // Of these only two follow the need.
        let some = run(&[(0.5, 1200.0), (0.3, 720.0), (0.2, 480.0)], &coils(cooler, &[0.0, 2.0]));
        println!("electricity for cooling: 9 °C {}, by need {}, little air {}, much air {}, unequal {}, two of three {}", fixed[4], one[4], little[4], much[4], unequal[4], some[4]);
        let between = |x: f64, a: f64, b: f64| assert!(x > a.min(b) && x < a.max(b), "{x} {a} {b}");
        between(unequal[4], little[4], much[4]);
        between(some[4], fixed[4], one[4]);
        answers.push(one);
    }
    // The heaters beside the machine, or the machine beside the heaters.
    for (x, y) in answers[0][3..11].iter().zip(&answers[1][3..11]) {
        near(*x, *y, 1e-8);
    }
    let units = [(0.5, 1200.0), (0.3, 720.0), (0.2, 480.0)];
    for (own, by_need, text) in [
        (true, coils(0.0, &[]), "stand in emitters with fans"),
        (true, coils(0.0, &[0.0, 0.0]), "that another coil has"),
        (true, coils(0.0, &[3.0]), "that is not there"),
        (true, coils(1.0, &three), "belongs to a machine"),
        (false, coils(0.0, &three), "belongs to a machine"),
        (true, [coils(0.0, &[0.0]), coils(0.0, &[1.0])].concat(), "each once"),
    ] {
        let v = office(own, &units, &by_need);
        s.refused(&v, text);
    }
}

/// A home whose cold comes for one part from a generation through pipes and for the other from a split unit that only cools. Without losses in the pipes the machine of the generation is asked for its part of the cold,
/// with what dries the air on its own coil, and the unit for the rest. A cooled ceiling in place of that coil dries nothing, so less cold is asked.
#[test]
fn a_home_cooled_by_a_generation_and_a_split_unit() {
    let mut s = site();
    let none = [0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 2000.0];
    let cold = split_unit()[1].clone();
    let home = |s: &Site, coil: f64, split: Option<f64>| {
        let beside = split.map_or(vec![0.0; 3], |part| joined(&[&[1.0, 0.0, 0.0, 1.0], &none, &[0.0, 0.0, 1.0, 0.0, part, part, 0.0], &cold]));
        let behind = joined(&[
            &[2.0, 1.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 6900.0, 2.0], &heat_pump(3).0,
            &[1.0, 0.0, 0.0, 1.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0, 0.0], &[200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 2000.0, 0.0, 0.0],
            &[1.0, 0.0, 1.0, 0.0, 0.0], &that_cools(), &[0.0; 3], &[1.0, 469.15, 1250.0], &[0.0; 2],
            &[1.0, 0.0, 1.0, 0.0], &NO_SHARED_PIPES, &[0.0; 3], &[0.0; 3], &beside,
        ]);
        let mut v = cooled_home(s, &[[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], [0.95, 0.5, 0.0, -1.8, 0.0, 1.0]], [50.0, 42.0, 8.0, 0.55], coil, [7.0, 12.0, 5.0, 1.0], &behind);
        // The cold pipes in the group without a length.
        let at = v.windows(5).position(|x| x == [1.0, 0.05, 30.0, 40.0, 0.25]).unwrap();
        v[at + 3] = 0.0;
        v
    };
    let mut run = |coil: f64, split: Option<f64>| {
        let all = s.desk.building_cep(s.place, s.rules, &home(&s, coil, split), &[], true).unwrap();
        let (year, hours) = all.split_at(all.len() - 8760 * (LOOK_BUILDING + LOOK_GROUP));
        let need = hours[8760 * LOOK_BUILDING..].chunks(LOOK_GROUP).map(|h| h[3]).sum::<f64>() / 1000.0;
        // Cold asked of the generation, behind the two others, and electricity for cooling, kWh.
        (year[35 + 2 * 10], need, year[4] * year[2])
    };
    for part in [0.25, 0.75] {
        let (asked, need, used) = run(0.0, Some(part));
        near(asked, (1.0 - part) * need, 1e-8);
        // The unit has an EER from 2 to 9 in these hours, also for the water on its coil.
        assert!(used > asked / 9.0 && need > 50.0, "{used} {asked} {need}");
    }
    let [dry, alone, both] = [run(0.0, None), run(1.0, None), run(1.0, Some(0.25))];
    near(dry.0, dry.1, 1e-8);
    println!("cold of a generation: {dry:?} {alone:?} {both:?}");
    assert!(alone.0 > alone.1 * 1.02);
    // The temperatures do not follow the drying, and the coil with three quarters of the rooms takes three quarters of the water of all.
    near(both.1, alone.1, 0.02 * alone.1);
    near(both.0, 0.75 * alone.0, 0.02 * alone.0);

    // Coils whose water follows the need beside a split unit whose refrigerant does, each with the same air for its part of the rooms: 17 says which fan is whose.
    let fans = |shares: &[f64]| listed(&shares.iter().map(|p| vec![*p, *p, 3.0, 0.0, 90.0 * p, 60.0 * p, 35.0 * p, 0.0, 1500.0 * p, 1100.0 * p, 750.0 * p]).collect::<Vec<_>>());
    let with_fans = |s: &Site, split: Option<f64>, shares: &[f64], whose: &[f64]| {
        let v = home(s, 2.0, split);
        let at = v.windows(7).position(|x| x == [1.0, 469.15, 1250.0, 0.0, 0.0, 1.0, 0.0]).unwrap() + 4;
        joined(&[&v[..at], &[1.0, 0.0], &fans(shares), &v[at + 1..], whose])
    };
    let whose = [2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 1.0, 1.0, 0.0];
    let v = [with_fans(&s, None, &[1.0], &[]), with_fans(&s, Some(0.25), &[0.25, 0.75], &whose)];
    let [alone, both] = v.map(|v| s.run(&v)[35 + 2 * 10]);
    println!("coils that follow the need: {alone} {both}");
    near(both, 0.75 * alone, 0.02 * alone);
    let v = with_fans(&s, Some(0.25), &[0.25, 0.75], &[]);
    s.refused(&v, "which are whose");
}

/// The office cooled in one part, whose indoor units and radiators have fans of their own.
#[test]
fn an_office_with_fans_in_its_emitters() {
    let mut s = site();
    let t = s.desk.timetables(&std::fs::read_to_string(format!("{BUILDINGS}/{OFFICE}-timetables.json")).unwrap()).unwrap();
    let found = other("office-with-fans-in-its-emitters");
    let j = found.get("house").unwrap();
    let [warm, cold] = split_unit();
    let split = joined(&[&[4.0], &warm, &[1.0, 0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 2.0, 1.0], &cold]);
    let meeting = office_part(j, 0, s.moisture, &[1.0; 3], &[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], &split, &[0.0]);
    let work = office_part(j, 1, s.moisture, &[1.0; 3], &[0.7, 0.5, 0.2, 1.8, 0.0, 1.0], &[3.0, 16000.0, 0.0], &[0.0]);
    let fans = [vec![0.0, 1.0, 1.0, 1.0, 3.0, 0.0, 210.0, 140.0, 80.0, 0.0, 2400.0, 1700.0, 1100.0], vec![1.0, 1.0, 1.0, 0.0, 1.0, 0.0, 300.0, 190.0, 110.0, 0.0, 0.0, 0.0, 0.0]];
    let v = joined(&[&[VERSION, 1.0, 3.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&[meeting, work]), &listed(&[0, 1].map(office_unit)), &[0.0; 5], &[1.0, 500.0, 1150.0, 500.0, 1150.0], &[0.0], &listed(&fans)]);
    let a = s.run(&v);
    println!("fans in the emitters: {a:?}");
    let year = found.get("year").unwrap();
    let cep = year.get("cep-of-a-building@building").unwrap();
    for (x, k) in a[3..11].iter().zip(list(cep, "O_Cef_imp")) {
        near(*x, k.num().unwrap(), 1e-8);
    }
    near(a[0], per_year(cep, "Cep"), 1e-8);
}

/// The office in two parts with an air-air machine for both: in one hour it can cool the meeting rooms and give that heat to the others.
#[test]
fn an_office_with_one_machine_for_its_air() {
    let mut s = site();
    // In the first year each group has a network of its own, in the second both have the same.
    s.rules = s.desk.rules("specification,temperature-of-a-generation.one-shared-network-or-several=one-each,demand-and-temperature-for-cooling.one-shared-network-or-several=one-each").unwrap();
    let t = s.desk.timetables(&std::fs::read_to_string(format!("{BUILDINGS}/{OFFICE}-timetables.json")).unwrap()).unwrap();
    let found = other("office-with-one-machine-for-its-air");
    // The specification has four equal split units.
    let four = |mut m: Vec<f64>, cells: usize| {
        m[cells..2 * cells + 1].iter_mut().for_each(|x| *x *= 4.0);
        m
    };
    let [warm, cold] = split_unit();
    let (warm, cold) = (four(warm, 25), four(cold, 20));
    let parts = [0, 1].map(|i| office_part(found.get("house").unwrap(), i, s.moisture, &[3.0, 1.0, 1.0], &[0.95, 0.5, 0.0, 1.8, 0.0, 1.0], &[0.0; 2], &[2.0, 0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 2.0]));
    let v = joined(&[&[VERSION, 1.0, 3.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&parts), &listed(&[0, 1].map(office_unit)), &[0.0; 5], &[1.0, 500.0, 1150.0, 500.0, 1150.0],
        &[1.0, 2.0, 0.0, 1.0, 2.0, 0.0, 1.0, 0.0, 1.0, 1.0], &warm, &[1.0], &cold]);
    // The reading that the specification chooses: one network for both groups.
    let one = s.desk.rules("specification").unwrap();
    let of_both = s.desk.building_cep(s.place, one, &v, &[], false).unwrap();
    same_uses(&of_both, other("office-with-one-machine-and-one-network").get("year").unwrap().get("cep-of-a-building@building").unwrap());
    let a = s.run(&v);
    println!("one machine for the air: {a:?}");
    timed("one machine for the air", || drop(s.run(&v)));
    let (year, checks) = (found.get("year").unwrap(), found.get("checks").unwrap());
    let cep = year.get("cep-of-a-building@building").unwrap();
    for (x, k) in a[3..11].iter().zip(list(cep, "O_Cef_imp")) {
        near(*x, k.num().unwrap(), 1e-8);
    }
    near(a[0], per_year(cep, "Cep"), 1e-8);
    // The machine: heat asked and given, hours in which some was missing, the same for cold, and hours in which the heat of the meeting rooms was enough.
    let machine = &a[a.len() - 7 - 2..][..7];
    for (x, k) in [(0, "heat asked of the machine, kWh"), (1, "heat of the machine, kWh"), (4, "cold of the machine, kWh")] {
        near(machine[x], num(checks, k), 1e-8);
    }
    assert!(machine[6] > 5.0, "{machine:?}");
    // Without the list of machines, or with a group in it that says otherwise.
    s.refused(&v[..v.len() - 10 - warm.len() - 1 - cold.len()], "CEP-HEATER");
    let mut other = v.clone();
    let end = v.len() - warm.len() - 1 - cold.len();
    other[end - 8] = 1.0;
    s.refused(&other, "building");
}

/// `office-heated-and-cooled-by-its-air-units.json`, calculation Th-C: two units heat and cool three groups, with water of a boiler and of a cooling machine outdoors.
#[test]
fn the_office_with_air_units() {
    office_with_air_units(false, false);
}

/// The same with a second unit for the meeting rooms, of type 2, whose coils have pipes from the same boiler and the same machine (`other-energy.json`).
#[test]
fn an_office_with_a_second_air_unit() {
    office_with_air_units(true, false);
}

/// The same, and water cools the stale air of the unit with a flow that varies, which then follows the temperature of the rooms above 23 °C (`other-energy.json`).
#[test]
fn an_office_with_water_in_its_air() {
    office_with_air_units(false, true);
}

/// What an office with air units may have in the place of its own.
#[derive(Default)]
struct AirOffice<'a> {
    /// A second unit for the meeting rooms, and water in the air of the first.
    second: bool,
    water: bool,
    /// What stands in the place of the boiler, with its nominal power in front, or in the place of the whole list of generations.
    heater: Option<&'a [f64]>,
    generations: Option<&'a [f64]>,
    /// W at rest of the cooling machine, or another machine behind the pipes to the units.
    rest: Option<f64>,
    cooler: Option<&'a [f64]>,
    /// Item 3 of the meeting rooms up to its flag for hot water, 2 for the unit, and their item 9.
    warm: Option<&'a [f64]>,
    cold: Option<&'a [f64]>,
    /// The ducts of the unit for the meeting rooms all lie inside, it takes in only fresh air, the pipes to its cold coil have no length and no pump, and its water is too warm to dry the air.
    simple_unit: bool,
    /// The lists behind the setpoints of summer.
    more: &'a [f64],
}

/// The input of that office, for `office_with_air_units`.
fn air_unit_office(s: &mut Site, o: &AirOffice) -> Vec<f64> {
    let (second, water) = (o.second, o.water);
    let t = s.desk.timetables(&std::fs::read_to_string(format!("{BUILDINGS}/{OFFICE}-timetables.json")).unwrap()).unwrap();
    let j = read(&format!("{BUILDINGS}/{AIR_UNITS}-house.json"));
    let house = j.get("house").unwrap();
    let factors = [0.42, 0.05, 0.0, 0.6, 0.0, 0.04, 0.03, 0.0, 0.05, 0.02];
    let groups: Vec<Vec<f64>> = (0..3)
        .map(|i| {
            let g = &list(&j, "groups")[i];
            let own = g.get("house").unwrap();
            let area = num(own, "A_gr");
            let numbers = Numbers { area, reference: area, volume: num(own, "V"), adults: 0.0, q4: [1.0, 1.0, 1.2][i], flows: [0.0; 2], u: [1.3, 1.2], u_roof: [1.6, 1.5], factors, shutter: [2.0, 1.0, 0.0], opens: 0.3, noise: 0.0 };
            joined(&[
                &[0.0, 0.0, 0.0, 0.0, 20.0, 100.0, 1.0],
                &common::part(house, g, s.moisture, &numbers),
                &[0.0],
                &room_kinds(air_unit_rooms(i)),
                &vec![2.0; list(g, "windows").len()],
                // Warm air of a unit with an optimiser, and no hot water: 0 litres of a heater without a tank.
                &[0.95, 0.5, 0.0, 1.8, 0.0, 1.0, 2.0, -9.5],
                o.warm.filter(|_| i == 2).unwrap_or(&[2.0]),
                &[1.0],
                &[1.0, 0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 1.0, 0.0, 0.0],
                &[0.0, 0.0],
                // Cold air of a unit, all day.
                o.cold.filter(|_| i == 2).unwrap_or(&[1.0, 0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 2.0]),
            ])
        })
        .collect();
    let b = boiler(&BoilerData { kind: BoilerKind::Condensing, fuel: Fuel::NaturalGas, loading: Loading::ByHand, p_nom: 45.0, p_int: 13.5, r_nom: Efficiency::Certified(88.0), r_int: Efficiency::Certified(97.5), q_po_30: None, w_rest: None, w_nom: None, w_int: None, flue: Flue::Fan }).unwrap();
    let (mut units, mut warm) = (air_units(true), warm_pipes());
    if o.simple_unit {
        let at = units.windows(8).position(|w| w == [3.0, 0.0, 0.0, 1.0, 2.0, 1.0, 0.0, 0.0]).unwrap();
        for side in [at + 5, at + 16] {
            units[side + 1..side + 3].copy_from_slice(&[1.0, 1.0]);
        }
        let at = units.len() - 2;
        assert_eq!(units[at], 9.5);
        units[at] = 40.0;
        units.splice(at - 8..at - 4, [0.0]);
    }
    if second {
        let side = |terminals: &[[f64; 2]]| joined(&[&[1.0, 0.0, 0.0], &listed(&terminals.iter().map(|[all, fresh]| vec![*all, *fresh, 0.0, 1.0, 1.15, 0.0, 0.0]).collect::<Vec<_>>())]);
        units[0] += 1.0;
        units.extend(joined(&[
            &[2.0, 0.0, 0.0, 1.0, 2.0], &side(&[[550.0, 300.0]]), &side(&[[300.0, 200.0], [250.0, 80.0]]),
            &[0.6, 0.6, 190.0, 220.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
            &[1.0, 0.7, 2.0, 0.0, 0.0, 1.0, 12.0, 24.0, 12.0, 22.0],
            &[1.0, 0.0, -5.0, 14.0, 1.0, 12.0, 20.0, 1.0, 20.0, 16.0, 9.5, 0.0],
        ]));
        warm[0] += 1.0;
        let meeting = warm[warm.len() - 18..].to_vec();
        warm.push(2.0);
        warm.extend(&meeting[1..]);
    }
    let boiler_room = joined(&[&[1.0, 0.0, 1.0, 1.0, 0.0], &[0.0; 7], &[0.0, 1.0, 0.0], &warm, &[0.0, 0.0, 1.0], o.heater.unwrap_or(&[45000.0, 1.0, 45.0, 13.5, b.r_nom, b.r_int, b.q_po_30, b.w_rest, b.w_nom, b.w_int, 1.0])]);
    let measured = [(9.5, 25.0, 3.9, 5.2), (9.5, 35.0, 3.1, 5.8), (20.5, 25.0, 5.2, 5.4), (20.5, 35.0, 4.2, 6.0)];
    let table = performance_table(Machine::CoolingWater, &Known::Measured(measured.iter().map(|(aval, amont, cop, pabs)| Cell { amont: *amont, aval: *aval, cop: *cop, pabs: *pabs, proof: Proof::Certified }).collect())).unwrap();
    let part = part_load(table.pabs_pivot, RestShare::Known(0.01, Proof::Certified), Compressor::Continuous { load: 0.3, ratio: 1.1, proof: Proof::Certified }, Some(4)).unwrap();
    let cold = |unit: f64, flow: f64, pump: f64, inside: f64, outside: f64| vec![unit, 2.0, 0.0, 2.0, 7.0, 12.0, 5.0, flow, 0.05, pump, inside, 0.2, outside, 0.2, 1.0];
    let dh = if second || water { 500.0 } else { 1150.0 };
    let mut coils = vec![cold(0.0, 3.0, 90.0, 30.0, 12.0), if o.simple_unit { cold(1.0, 0.8, 0.0, 0.0, 0.0) } else { cold(1.0, 0.8, 35.0, 10.0, 8.0) }];
    if second {
        coils.push(cold(2.0, 0.8, 35.0, 10.0, 8.0));
    }
    let cooler = joined(&[&listed(&coils), &[1.0, 0.0, 0.0], &cells(&table, &[4.0, 9.5, 15.0, 20.5, 26.0], &[5.0, 15.0, 25.0, 35.0, 45.0]), &[o.rest.unwrap_or(part.w_aux), part.d_fou0, part.lr, part.ccp, 1.0, 46.0, 5.0]]);
    let cooler = o.cooler.map_or(cooler, |c| joined(&[&listed(&coils), c]));
    joined(&[&[VERSION, 1.0, 3.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&groups), &units, o.generations.unwrap_or(&boiler_room), &[1.0], &cooler, &[0.0; 3], &[1.0], &[[0.0, dh]; 3].concat(), if water { &[0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 2.0, 23.0, 1.0, 1.5] } else { &[] }, o.more])
}

/// The office with a heat pump of 100 W at rest in the place of its boiler. As two machines each rests in its own season. As one the cold goes before the heat, and it rests once (pp. 674 to 681, 808 and 819):
/// in an hour with both seasons, and heat or cold or neither, it uses 100 W less than the two. In no hour does it give both, and it owes the heat to the next.
#[test]
fn one_machine_for_both_coils_of_air_units() {
    let mut s = site();
    let warm = joined(&[&[40000.0, 2.0], &lines(&[23.5, 32.5, 42.5, 51.0, 60.0], &[-15.0, -7.0, 2.0, 7.0, 20.0], (7.0, 42.5), [3.5, 0.02, -0.01], [12.0, 0.0, 0.0]), &[100.0], &heat_pump(4).0[51..54], &[0.0; 3]]);
    let place = |pump: f64, flags: [f64; 2]| joined(&[&[0.0, 0.0, 1.0, 0.0, 0.0], &[0.0; 5], &[0.0, pump], &flags, &[0.0]]);
    let beside = place(0.0, [0.0, 1.0]);
    let [mut two, mut one] = [&[][..], &beside].map(|more| air_unit_office(&mut s, &AirOffice { second: true, heater: Some(&warm), rest: Some(100.0), more, ..Default::default() }));
    let mut hours = |v: &[f64]| {
        let a = s.desk.building_cep(s.place, s.rules, v, &[], true).unwrap();
        let (year, hours) = a.split_at(a.len() - 8760 * (16 + 3 * 6));
        println!("one or two machines for the coils: {year:?}");
        // W for heating and for cooling, and whether a group may be heated, and cooled.
        (0..8760).map(|i| [hours[16 * i], hours[16 * i + 1]].into_iter().chain([4, 5].map(|k| (0..3).map(|g| hours[8760 * (16 + 6 * g) + 6 * i + k]).fold(0.0, f64::max))).collect()).collect::<Vec<Vec<f64>>>()
    };
    let mut both_seasons = 0;
    for (x, y) in hours(&two).iter().zip(hours(&one)) {
        let both = x[2..] == [1.0, 1.0];
        both_seasons += both as u32;
        near(x[0] + x[1] - y[0] - y[1], if both { 100.0 } else { 0.0 }, 1e-9);
    }
    assert_eq!(both_seasons, 576);

    // The unit for the meeting rooms cools its air from 6 °C outdoors on, so that on some days one coil asks for cold and another for heat.
    for v in [&mut two, &mut one] {
        let at = v.windows(6).position(|w| w == [1.0, 12.0, 20.0, 1.0, 20.0, 16.0]).unwrap();
        v[at..at + 6].copy_from_slice(&[1.0, 4.0, 20.0, 1.0, 6.0, 12.0]);
    }
    assert!(hours(&two).iter().filter(|x| x[0] > 100.0 && x[1] > 100.0).count() > 20);
    let year = hours(&one);
    assert!(year.iter().all(|y| y[1] <= 100.0 || y[0] == 0.0));
    // An hour with cold, and then one with the heat that it owed.
    assert!(year.windows(2).any(|w| w[0][1] > 100.0 && w[0][2] == 1.0 && w[1][0] > 100.0 && w[1][1] == 0.0));

    // Pipes without groups, a machine that is not that of the heating with groups that can be shut off, and the same twice.
    let ends = |v: &[f64], more: &[f64]| joined(&[&v[..v.len() - beside.len()], more]);
    let twice = joined(&[&[0.0, 0.0, 2.0], &beside[3..], &beside[3..]]);
    for more in [place(5.0, [0.0, 1.0]), place(0.0, [0.0; 2]), twice] {
        s.refused(&ends(&one, &more), "a place without groups");
    }
}

/// An office on one heat pump: the coils of two ventilation units, radiators for 40 % of the heat of the meeting rooms, and the tank of all groups.
fn office_on_a_plain_pump(s: &mut Site, plant: &[f64]) -> Vec<f64> {
    let circuit = [1.0, 0.4, 2.0, 2.0, 2.0, 45.0, 35.0, 10.0, 20.0, 15.0, -9.5, 0.3, 0.05, 20.0, 10.0, 0.2, 0.0, 0.2, 1.0, 0.0];
    let mut v = air_unit_office(s, &AirOffice { warm: Some(&joined(&[&[4.0], &circuit, &[2.0]])), generations: Some(plant), ..Default::default() });
    // In the place of equipment that makes no hot water: 300 litres a week for each group, from the generation.
    let own = [1.0, 1.0, 0.0, 0.0, 0.0, 53.0, 0.0, 0.0, 1.0, 1.0, 0.0, 4.0, 1.0, 0.0, 0.0];
    for _ in 0..3 {
        let at = v.windows(own.len()).position(|w| w == own).unwrap();
        v.splice(at..at + own.len(), [0.0, 300.0, 53.0, 2.0, 0.0, 1.0]);
    }
    v
}

/// One heat pump for two coils, radiators and a tank. With power enough it uses what two machines use, one for the rooms and one for the tank. With little power the hot water goes first (pp. 667 and 813 to 819):
/// the shares of the hour for both, each what it absorbs over what it absorbs at full load, are 1 together where heat is missing, and never more. By the rule HOT_WATER_TIME_PER_MACHINE that of the hot water counts 3 / 2 times for three machines and two tanks.
#[test]
fn an_office_with_several_circuits_and_a_tank_on_one_heat_pump() {
    let mut s = site();
    let units = warm_pipes();
    let plain = |kw: f64| PlainPump { kw, cop: 3.0, falls: [0.0; 2], constant: None, rooms: &[3.0], units: &units, water: &[0.0, 1.0, 2.0] };
    let was = s.rules;
    // With a tank its only machine has a place in an order, and as printed such a machine gives no heat in a restart (p. 670, reading only-heater-in-a-restart). A machine for the rooms alone does.
    s.rules = s.desk.rules("specification,heat-of-several-heaters.only-heater-in-a-restart=not-for-a-single-heater").unwrap();
    let [one, two] = [false, true].map(|apart| {
        let v = office_on_a_plain_pump(&mut s, &plain(40.0).plant(apart, &[]));
        s.run(&v)
    });
    println!("one machine and two: {:?} {:?}", &one[..19], &two[..19]);
    assert!(one[3] > 1.0 && one[5] > 0.5);
    for (x, y) in one[..19].iter().zip(&two) {
        near(*x, *y, 1e-9);
    }

    for (rule, times, counts) in [("specification", vec![], 1.0), ("specification,HOT_WATER_TIME_PER_MACHINE", vec![9.0, 3.0, 2.0], 1.5)] {
        s.rules = s.desk.rules(rule).unwrap();
        let v = office_on_a_plain_pump(&mut s, &plain(3.0).plant(false, &times));
        let all = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
        let hours = &all[all.len() - 8760 * (LOOK_BUILDING + 3 * LOOK_GROUP)..][..8760 * LOOK_BUILDING];
        // W for the rooms and for the hot water.
        let shares: Vec<[f64; 2]> = hours.chunks(LOOK_BUILDING).map(|h| [h[0] / 3000.0, counts * h[2] / 4000.0]).collect();
        assert!(shares.iter().all(|[rooms, water]| rooms + water < 1.0 + 1e-9));
        let full = shares.iter().filter(|[rooms, water]| *water > 0.01 && (rooms + water - 1.0).abs() < 1e-9).count();
        println!("{full} full hours with hot water");
        assert!(full > 100, "{full}");
    }
    s.rules = was;
}

/// The heat pump of 3 kW and a COP of 3 with an electric heater of 4 kW behind it, for three groups and the coils of two units, and electric heaters without a tank for their hot water. In an hour with more than 3 kW the heat pump is at full load and the rest is the heater. For the year its electricity is
/// (3 E - Q) / 2, by E = P + H and Q = 3 P + H with the heat Q and the electricity E. All the hot water that is asked is electricity, also if the heaters are small and give it later.
#[test]
fn an_office_with_an_electric_heater_behind_its_heat_pump() {
    let mut s = site();
    let units = warm_pipes();
    let plain = PlainPump { kw: 3.0, cop: 3.0, falls: [0.0; 2], constant: None, rooms: &[3.0], units: &units, water: &[0.0, 1.0, 2.0] };
    let mut year = |heater: f64, taps: f64| {
        let v = office_on_a_plain_pump(&mut s, &plain.with_a_heater_behind(heater, taps));
        let mut a = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
        let hours = a.split_off(a.len() - 8760 * (LOOK_BUILDING + 3 * LOOK_GROUP));
        let of = |k: usize| hours[..8760 * LOOK_BUILDING].chunks(LOOK_BUILDING).map(|h| h[k]).collect::<Vec<_>>();
        println!("heater of {heater} W, hot water by {taps} W: {:?} {:?}", &a[..11], &a[49..69]);
        (of(0), of(2), a[49..59].to_vec(), a[59..69].to_vec())
    };
    let (alone, with) = (year(0.0, 20_000.0), year(4000.0, 1000.0));
    let kwh = |x: &[f64]| x.iter().sum::<f64>() / 1000.0;
    near(3.0 * kwh(&alone.0), alone.2[1], 1e-6);
    let by_the_heater: f64 = with.0.iter().map(|w| (w - 3000.0).max(0.0)).sum::<f64>() / 1000.0;
    near(by_the_heater, (3.0 * kwh(&with.0) - with.2[1]) / 2.0, 1e-6);
    assert!(by_the_heater > 100.0 && with.0.iter().all(|w| *w < 7000.0 + 1e-6));
    // Fewer hours without enough heat, and hours of a restart in which the heater rests.
    assert!(with.2[4] < alone.2[4] && with.2[6] > 10.0 && alone.2[6] == 0.0);
    // Hot water: no hour over 1 kW, hours that owe, and the same for the year.
    assert!(with.1.iter().all(|w| *w <= 1000.0) && with.3[5] > 0.0 && alone.3[5] == 0.0);
    near(kwh(&alone.1), alone.3[2], 1e-9);
    near(kwh(&with.1), with.3[3], 1e-9);
    near(with.3[3], alone.3[3], 1.0);

    // The rule for the first day of cooling in offices and universities moves it here too, and that for homes does not.
    let v = office_on_a_plain_pump(&mut s, &plain.with_a_heater_behind(4000.0, 1000.0));
    let [text, homes, offices] = ["", ",COOLING_START_THRESHOLD", ",COOLING_START_THRESHOLD_IN_OFFICES_AND_UNIVERSITIES"].map(|more| {
        let rules = s.desk.rules(&format!("specification{more}")).unwrap();
        s.desk.building_cep(s.place, rules, &v, &[], false).unwrap()
    });
    println!("first day of cooling in the energy use of an office: {:?} {:?}", &text[..11], &offices[..11]);
    assert!(homes == text);
    assert!(offices[4] != text[4]);
}

/// Water of a constant 47 °C behind the same machine, whatever the circuits ask for (Eq. 1010, p. 671): its COP falls by 2 % for each kelvin above 42.5 °C, so that it is 3 · 0.91 = 2.73 in every hour. The hot water stays as it was.
#[test]
fn an_office_with_water_of_one_temperature() {
    let mut s = site();
    let units = warm_pipes();
    let mut year = |falls: f64, constant: Option<f64>| {
        let v = office_on_a_plain_pump(&mut s, &PlainPump { kw: 400.0, cop: 3.0, falls: [falls, 0.0], constant, rooms: &[3.0], units: &units, water: &[0.0, 1.0, 2.0] }.plant(false, &[]));
        s.run(&v)
    };
    let [same, constant, follows] = [year(0.0, None), year(0.02, Some(47.0)), year(0.02, None)];
    println!("constant or not: {:?} {:?} {:?}", &same[..11], &constant[..11], &follows[..11]);
    near(constant[3], same[3] * 3.0 / 2.73, 1e-9);
    near(constant[5], same[5], 1e-9);
    assert!(follows[3] < constant[3] - 0.1);
}

/// A unit with a varying flow whose air is cold enough without its coil, in front of ducts that lose 10 % of the difference with 28 °C around them (Eqs. 590, 591 and 595, pp. 391 and 392). The coil gives exactly nothing, whatever rounding leaves of the temperature.
/// With air of 20 °C the outlets get 16 °C, so the coil cools it to (16 - 2.8) / 0.9 = 14.6667 °C, for 1000 / (9 c) of the hour, where c is the heat of its air: 5.3333 · 1000 / 9 = 592.5926 Wh.
#[test]
fn a_coil_with_nothing_to_do() {
    let group = Active { cond: 1.5, kept: 0.9, around: 28.0, spec: 1.5, theta_i: 25.0 };
    let hour = |t: f64| {
        let front = (t, 0.006);
        let behind = supply_air(&[group], true, -1000.0, 0.0, front, 16.0, false);
        (behind.1 - t, coil(-1000.0, behind, front, 1.5, Some(9.5)))
    };
    let traces = (0..100).map(|k| hour(10.0 + 0.04 * k as f64)).inspect(|(_, c)| assert_eq!((c.gives, c.dries), (0.0, 0.0))).filter(|(d, _)| *d < 0.0).count();
    assert!(traces > 0);
    near(hour(20.0).1.gives, -592.592592592, 1e-9);
}

/// Pipes without a length and without a pump, as `flat_plant::network` reads them.
const DRY_PIPES: [f64; 17] = [2.0, 0.0, 0.0, 50.0, 40.0, 10.0, 20.0, 15.0, -9.5, 0.6, 0.05, 0.0, 0.0, 0.2, 0.0, 0.2, 1.0];

/// The unit of the meeting rooms has the part p of their heat, and radiators on pipes the rest, all electric and with no loss on the way. By Eq. 810 (p. 524) the radiators are asked for 1 - p of the need Q of every hour. The unit, whose flow is constant,
/// makes the fresh air as warm as the rooms and then gives p Q (Eqs. 584 and 598, pp. 390 and 393). With all ducts inside its coil gives u - (1 - p) Q, if it gives u with all of the heat, and nothing if that is below 0 because the exchanger and the fan already
/// give more. So both together use as much as the unit alone in every hour, and max(0, (1 - p) Q - u) more.
#[test]
fn a_unit_for_a_part_of_the_heat() {
    let mut s = site();
    let to_units = listed(&[0.0, 1.0].map(|unit| joined(&[&[unit], &DRY_PIPES])));
    let heater = |power: f64| [0.0, 0.0, 1.0, power, 0.0, power];
    let of_radiators = joined(&[&[0.0, 1.0, 1.0, 1.0, 3.0], &[0.0; 7], &[0.0, 1.0, 0.0], &[0.0], &heater(300000.0)]);
    let mut year = |p: f64, power: f64| {
        let of_units = joined(&[&[0.0, 1.0, 1.0, 0.0], &[0.0; 7], &[0.0, 1.0, 0.0], &to_units, &heater(power)]);
        let radiators = joined(&[&[4.0, 1.0, 1.0 - p], &DRY_PIPES, &[0.0], &[2.0]]);
        let generations = if p < 1.0 { joined(&[&[2.0], &of_units, &of_radiators]) } else { joined(&[&[1.0], &of_units]) };
        let v = air_unit_office(&mut s, &AirOffice { generations: Some(&generations), warm: (p < 1.0).then_some(&radiators), simple_unit: true, ..Default::default() });
        let a = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
        let hours = &a[a.len() - 8760 * (16 + 3 * 6)..];
        let hourly = (0..8760).map(|i| [hours[16 * i], hours[8760 * (16 + 6 * 2) + 6 * i + 2]]).collect::<Vec<_>>();
        println!("the unit has {p} of the heat: {:?}", &a[..28 + 21 + 20]);
        // Of the radiators: kWh asked and given. Then the hours in which the units lack heat, and the radiators.
        (hourly, [a[49 + 10], a[49 + 11], a[49 + 4], a[49 + 14]])
    };
    let [(all, _), (most, by_few), (little, by_many)] = [1.0, 0.6, 0.1].map(|p| year(p, 300000.0));
    let need = all.iter().map(|x| x[1]).sum::<f64>() / 1000.0;
    near(by_few[0], 0.4 * need, 1e-9);
    near(by_many[0], 0.9 * need, 1e-9);
    parts_of_a_unit(&all, &most, &little);

    // With 20 kW for the units their coils lack heat in some hours. The radiators are still asked for 0.4 of the need and give it in every hour, and nothing of what the unit lacks. That waits for its own generation.
    let (weak, by_radiators) = year(0.6, 20000.0);
    let need = weak.iter().map(|x| x[1]).sum::<f64>() / 1000.0;
    near(by_radiators[0], 0.4 * need, 1e-9);
    near(by_radiators[1], 0.4 * need, 1e-9);
    assert_eq!([by_few[3], by_radiators[3]], [0.0; 2]);
    assert!(by_few[2] == 0.0 && by_radiators[2] > 0.0);
}

/// Hours with what all coils of the office use, W, and with the need of its meeting rooms, whose unit has all of it, 0.6 and 0.1.
fn parts_of_a_unit(all: &[[f64; 2]], most: &[[f64; 2]], little: &[[f64; 2]]) {
    let (mut equal, mut needs) = (0, 0);
    for ((x, y), z) in all.iter().zip(most).zip(little) {
        near(y[1], x[1], 1e-9);
        near(z[1], x[1], 1e-9);
        let (few, many) = (y[0] - x[0], z[0] - x[0]);
        assert!(few > -1e-6 && many > few - 1e-6);
        if few > 1e-6 {
            near(many - few, 0.5 * x[1], 1e-8);
        }
        needs += (x[1] > 0.0) as u32;
        equal += (x[1] > 0.0 && few < 1e-6) as u32;
    }
    println!("the same in {equal} of {needs} hours");
    assert!(equal > 100 && equal as f64 > 0.5 * needs as f64);
}

/// The coil against frost of a unit and the one behind its exchanger with a generation each (p. 615 and Eq. 939), all electric. The pipes that lose heat lie outdoors and have no pump, so that the rooms do not feel them.
/// Without losses both together get what one generation for both gets. With losses on the way to one coil only that generation is asked for more, for either coil. An electric coil has no length and no pump.
#[test]
fn two_sources_in_one_unit() {
    let mut s = site();
    let j = read(&format!("{BUILDINGS}/{OFFICE}-house.json"));
    let mut wet = DRY_PIPES;
    (wet[14], wet[15]) = (10.0, 0.3);
    let generation = |unit: f64, pipes: &[f64]| joined(&[&[0.0, 1.0, 1.0, 0.0], &[0.0; 7], &[0.0, 1.0, 0.0], &[1.0, unit], pipes, &[0.0, 0.0, 1.0, 90000.0, 0.0, 90000.0]]);
    let input = |s: &mut Site, generations: &[Vec<f64>]| {
        let mut w = Work { generations: joined(&[&listed(generations), &[0.0]]), ..office() };
        let n = w.system.len();
        (w.system[n - 10], w.system[n - 9]) = (5.0, 1.0);
        w.system.splice(n - 3..n - 2, [1.0, 15.0, 18.0]);
        work(s, &j, &w)
    };
    let (frost, warm) = (100_000.0, 200_000.0);
    let mut year = |generations: &[Vec<f64>]| {
        let v = input(&mut s, generations);
        let a = s.run(&v);
        // kWh asked of each generation, and the electricity for heating and for pumps.
        ((0..generations.len()).map(|k| a[35 + 10 * k]).collect::<Vec<_>>(), a[3], a[8])
    };
    let one = year(&[generation(0.0, &DRY_PIPES)]);
    let dry = year(&[generation(frost, &DRY_PIPES), generation(warm, &DRY_PIPES)]);
    let warm_water = year(&[generation(frost, &DRY_PIPES), generation(warm, &wet)]);
    let frost_water = year(&[generation(frost, &wet), generation(warm, &DRY_PIPES)]);
    println!("two sources in one unit: {one:?} {dry:?} {warm_water:?} {frost_water:?}");
    assert!(dry.0[0] > 1.0 && dry.0[1] > 1.0);
    near(dry.0[0] + dry.0[1], one.0[0], 1e-9);
    near(dry.1, one.1, 1e-9);
    near(warm_water.0[0], dry.0[0], 1e-9);
    near(frost_water.0[1], dry.0[1], 1e-9);
    // The coil against frost works in fewer hours, so its pipes lose less.
    let lost = [frost_water.0[0] - dry.0[0], warm_water.0[1] - dry.0[1]];
    assert!(lost[0] > 0.1 && lost[1] > lost[0]);
    // A pump of 30 W at a constant speed, for one coil and then for the other: each runs for its own coil alone.
    let mut pumped = wet;
    (pumped[2], pumped[11]) = (1.0, 30.0);
    let pumps = [year(&[generation(frost, &pumped), generation(warm, &DRY_PIPES)]).2, year(&[generation(frost, &DRY_PIPES), generation(warm, &pumped)]).2];
    println!("with a pump: {pumps:?}");
    assert!(dry.2 == 0.0 && pumps[0] > 0.0 && pumps[1] > pumps[0]);

    for (generations, why) in [
        (vec![generation(frost, &DRY_PIPES)], "CEP-COIL"),
        (vec![generation(warm, &DRY_PIPES)], "CEP-"),
        (vec![generation(0.0, &DRY_PIPES), generation(warm, &DRY_PIPES)], "has them already"),
        // The unit has no steam.
        (vec![generation(frost, &DRY_PIPES), generation(600_000.0, &DRY_PIPES)], "CEP-COIL"),
    ] {
        let v = input(&mut s, &generations);
        s.refused(&v, why);
    }
}

/// A unit by the need of its rooms has a coil against frost with its own source, and the generation of its other coil is too small. What that could not give is what the coil asks again in the next hour (pp. 387 to 393), and not what the source against frost lacks. So the order of the two in the list changes nothing.
#[test]
fn the_source_against_frost_owes_no_heat_to_the_rooms() {
    let mut s = site();
    let generation = |units: &[f64], power: f64| joined(&[&[0.0, 1.0, 1.0, 0.0], &[0.0; 7], &[0.0, 1.0, 0.0], &listed(&units.iter().map(|u| joined(&[&[*u], &DRY_PIPES])).collect::<Vec<_>>()), &[0.0, 0.0, 1.0, power, 0.0, power]]);
    let (of_rooms, of_frost) = (generation(&[0.0, 200_001.0], 15000.0), generation(&[100_001.0], 90000.0));
    let [a, b] = [[&of_rooms, &of_frost], [&of_frost, &of_rooms]].map(|l| {
        let mut v = air_unit_office(&mut s, &AirOffice { generations: Some(&joined(&[&[2.0], l[0], l[1]])), ..Default::default() });
        // The exchanger for the meeting rooms: 5 °C as its limit, with a coil.
        let at = v.windows(5).position(|w| w == [1.0, 0.7, 2.0, 0.0, 0.0]).unwrap();
        (v[at + 3], v[at + 4]) = (5.0, 1.0);
        s.run(&v)
    });
    println!("a source against frost: {:?} {:?}", &a[..70], &b[49..70]);
    for (x, y) in a[..28].iter().zip(&b) {
        near(*x, *y, 1e-9);
    }
    // Asked, and hours without enough heat.
    for (k, l) in [(49, 59), (59, 49)] {
        near(a[k], b[l], 1e-9);
        near(a[k + 4], b[l + 4], 0.0);
    }
    assert!(a[53] > 0.0 && a[59] > 1.0 && a[63] == 0.0);
}

/// The same for the cold, with fan coils on cold water for the rest (Eqs. 606 to 611, pp. 394 and 395). The machine gives 4 kWh for each kWh at any temperature and load, and no water condenses in the meeting rooms.
/// Then the fan coils dry the air (pp. 546 to 550), after that of the unit has come in. With next to nothing for the unit that takes as much cold as with fan coils alone.
#[test]
fn a_unit_for_a_part_of_the_cold() {
    let mut s = site();
    let machine = joined(&[&[1.0, 0.0, 0.0], &[4.0; 25], &[50.0; 25], &[0.0, 1e9, 1.0, 1.0], &[1.0, 46.0, 5.0]]);
    let emitter = [0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 2.0];
    let pipes = [2.0, 0.0, 0.0, 7.0, 12.0, 5.0, 0.8, 0.05, 0.0, 0.0, 0.2, 0.0, 0.2, 1.0];
    let mut year = |p: f64, coil: f64| {
        let cold = if p > 0.0 { joined(&[&[6.0], &emitter, &[1.0, 1.0 - p, 1.0 - p, coil], &pipes]) } else { joined(&[&[3.0], &emitter, &[coil], &pipes]) };
        let place = joined(&[&[0.0, 0.0, 1.0, 0.0, 1.0, if p > 0.0 { 3.0 } else { 2.0 }], &[0.0; 10]]);
        let v = air_unit_office(&mut s, &AirOffice { cooler: Some(&machine), cold: (p < 1.0).then_some(&cold), simple_unit: true, more: if p < 1.0 { &place } else { &[] }, ..Default::default() });
        let a = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
        let hours = &a[a.len() - 8760 * (16 + 3 * 6)..];
        let h = (0..8760).map(|i| [4.0 * hours[16 * i + 1], hours[8760 * (16 + 6 * 2) + 6 * i + 3]]).collect::<Vec<_>>();
        println!("the unit has {p} of the cold, coil {coil}: {:?}", [0, 1].map(|k| h.iter().map(|x| x[k]).sum::<f64>()));
        h
    };
    let [all, most, little] = [1.0, 0.6, 0.1].map(|p| year(p, 0.0));
    parts_of_a_unit(&all, &most, &little);
    // What the water that condenses adds. The two calculations of a unit take the density of its air each from its own equation (157 and 574), so the water in it differs a little.
    let mut dries = |p: f64| {
        let [without, with] = [0.0, 1.0].map(|coil| year(p, coil));
        without.iter().zip(&with).map(|(x, y)| y[0] - x[0]).collect::<Vec<_>>()
    };
    let (beside, alone) = (dries(1e-8), dries(0.0));
    let most = alone.iter().zip(&beside).map(|(x, y)| (x - y).abs()).fold(0.0, f64::max);
    let [x, y] = [&beside, &alone].map(|h| h.iter().sum::<f64>() / 1000.0);
    println!("kWh to dry the air, beside a unit and alone: {x} {y}, in an hour up to {most} W apart");
    assert!(y > 20.0 && (x - y).abs() < 0.01 * y);
}

/// An office whose three groups get their heat and their cold only through the coils of two ventilation units. A generation is in season with any of them (Eq. 839, p. 554), and if they cannot be shut off alone they all follow it (Eq. 840). With that flag all three have one season in every hour,
/// and on the first day on which their own seasons differ it is that of the group that still needs the generation, or needs it already. For the heat of a boiler, for the cold of a machine that serves only the two units, and of one that also has pipes to the meeting rooms.
#[test]
fn groups_behind_the_coils_of_units_follow_their_generation() {
    let mut s = site();
    let machine = joined(&[&[1.0, 0.0, 0.0], &[4.0; 25], &[50.0; 25], &[0.0, 1e9, 1.0, 1.0], &[1.0, 46.0, 5.0]]);
    let emitter = [0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 2.0];
    // The unit has 0.6 of the cold of the meeting rooms, and pipes the rest.
    let both = joined(&[&[6.0], &emitter, &[1.0, 0.4, 0.4, 0.0], &[2.0, 0.0, 0.0, 7.0, 12.0, 5.0, 0.8, 0.05, 0.0, 0.0, 0.2, 0.0, 0.2, 1.0]]);
    // The list of 10: the machine, its groups with pipes, no shared pipes, and the flag.
    let place = |groups: &[f64], tied: f64| joined(&[&[0.0, 0.0, 1.0, 0.0], groups, &[0.0; 7], &[tied, 0.0, 0.0]]);
    let seasons = |s: &mut Site, v: &[f64], service: usize| {
        let a = s.desk.building_cep(s.place, s.rules, v, &[], true).unwrap();
        let hours = &a[a.len() - 8760 * 3 * LOOK_GROUP..];
        (0..8760).map(|i| [0, 1, 2].map(|g| hours[LOOK_GROUP * (8760 * g + i) + service] == 1.0)).collect::<Vec<_>>()
    };
    let compare = |what: &str, own: &[[bool; 3]], tied: &[[bool; 3]]| {
        let count = |h: &[[bool; 3]]| [0, 1, 2].map(|g| h.iter().filter(|x| x[g]).count());
        println!("{what}: hours in season {:?}, and together {:?}", count(own), count(tied));
        assert!(tied.iter().all(|x| x[0] == x[1] && x[0] == x[2]), "{what}");
        let first = own.iter().position(|x| x.contains(&true) && x.contains(&false)).unwrap();
        assert!(own[..first] == tied[..first] && tied[first][0], "{what}");
    };
    let office = |s: &mut Site, cold: Option<&[f64]>, more: &[f64]| air_unit_office(s, &AirOffice { cooler: Some(&machine), cold, simple_unit: true, more, ..Default::default() });
    let plain = office(&mut s, None, &[]);
    // The boiler outside, for units alone: behind the pipes and the pump, which it has not, stands the flag.
    let boiler = [1.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0];
    let at = plain.windows(boiler.len()).position(|w| w == boiler).unwrap();
    let mut tied = plain.clone();
    tied[at + 12] = 1.0;
    let units = office(&mut s, None, &place(&[0.0], 1.0));
    let [own, all] = [0.0, 1.0].map(|flag| office(&mut s, Some(&both), &place(&[1.0, 3.0], flag)));
    for (what, service, own, tied) in [("heat", 4, &plain, &tied), ("cold for units", 5, &plain, &units), ("cold for units and rooms", 5, &own, &all)] {
        let [own, tied] = [own, tied].map(|v| seasons(&mut s, v, service));
        compare(what, &own, &tied);
    }
}

/// The office whose air comes through several sets of ducts in a group, in a unit whose flow follows the need and in one with a constant flow. Two alike are one, also for the heat and the cold that their group needs. With one all outdoors and one nearly all inside less is lost than with one duct that has the mean of both.
#[test]
fn an_office_with_two_sets_of_ducts() {
    let mut s = site();
    let v = air_unit_office(&mut s, &AirOffice::default());
    let [[one, alike], [mean, apart]] = [[0.45; 2], [0.0, 0.9]].map(|shares| [false, true].map(|apart| s.run(&common::sets_of_ducts(&v, shares, apart))));
    println!("sets of ducts: {:?} {:?} {:?} {:?}", &one[..11], &alike[..11], &mean[..11], &apart[..11]);
    for (x, y) in alike.iter().zip(&one) {
        near(*x, *y, 1e-8);
    }
    assert!(apart[3] < mean[3] && apart[3] > 0.9 * mean[3]);
    // The sets of a group stand behind each other.
    let mut wrong = common::sets_of_ducts(&v, [0.45; 2], true);
    let at = wrong.windows(4).position(|x| x == [12.0, 4.0, 0.0, 1.0]).unwrap() + 2;
    wrong[at] = 1.0;
    s.refused(&wrong, "behind each other");
}

fn office_with_air_units(second: bool, water: bool) {
    let mut s = site();
    let v = air_unit_office(&mut s, &AirOffice { second, water, ..Default::default() });
    let a = s.run(&v);
    println!("office with air units: {a:?}");
    timed("office with air units", || drop(s.run(&v)));
    // The rules for boilers hold in an office too. They change its gas for heating by less than 1 %, and nothing of the cooling, the light and the fans.
    let text = std::mem::replace(&mut s.rules, s.desk.rules("specification,BOILER_HEAT_BY_SERVICE=closest,BOILER_EFFICIENCY_IN_USE=closest").unwrap());
    let b = s.run(&v);
    assert!(b[3] != a[3] && (b[3] / a[3] - 1.0).abs() < 0.01);
    assert_eq!(b[6..11], a[6..11]);
    s.rules = text;
    let j = if second || water { read("tests/other-energy.json") } else { read(&format!("{BUILDINGS}/{AIR_UNITS}.json")) };
    let d = if second || water { j.get("buildings").unwrap().get(if water { "office-with-water-in-its-air" } else { "office-with-a-second-air-unit" }).unwrap() } else { j.get("calculations").unwrap().get("Th-C").unwrap() };
    let year = d.get("year").unwrap().get("cep-of-a-building@building").unwrap();
    let checks = |k: &str| num(d.get("checks").unwrap(), k);
    near(a[0], per_year(year, "Cep"), 1e-8);
    near(a[1], per_year(year, "Cepnr"), 1e-8);
    for (x, k) in a[3..11].iter().zip(list(year, "O_Cef_imp")) {
        near(*x, k.num().unwrap(), 1e-8);
    }
    near(a[19] * 360.0, checks("gas of the boiler, kWh"), 1e-8);
    let rest = &a[28 + 3 * 7..];
    near(rest[0], checks("heat asked of the boiler, kWh"), 1e-8);
    near(rest[1], checks("heat given by the boiler, kWh"), 1e-8);
    near(rest[10], checks("cold asked of the machine, kWh"), 1e-8);
    near(rest[11], checks("cold given by the machine, kWh"), 1e-8);
    assert_eq!(rest[13..17], ["hours of the unit for the sides", "hours with the bypass open, sides", "hours of stronger ventilation", "hours of the unit for the meeting rooms"].map(checks));
    assert_eq!([a[29], a[30]], ["heating season", "cooling season"].map(checks));
    if water {
        // The air takes more water and comes in cooler, so the machine has less to do.
        s.rules = s.desk.rules("specification,EVAPORATION_AS_PRINTED").unwrap();
        let wet = s.run(&v);
        println!("cold with evaporation as printed: {} in place of {}", wet[28 + 3 * 7 + 10], rest[10]);
        assert!(wet[28 + 3 * 7 + 10] < rest[10]);
    }
}

fn timed(name: &str, mut f: impl FnMut()) {
    let mut t: Vec<f64> = (0..9)
        .map(|_| {
            let start = std::time::Instant::now();
            f();
            start.elapsed().as_secs_f64() * 1e3
        })
        .collect();
    t.sort_by(f64::total_cmp);
    println!("{name}: {:.2} ms", t[4]);
}

/// A solar water heater whose collectors have no obstacle before them, a flat horizon, a hill all around, and one that stands there only for a part of the year, as the trees do.
/// Behind a hill of 90° only the sky and the ground are left.
#[test]
fn collectors_behind_a_hill() {
    let mut s = conventional();
    let rooms = Rooms::of(&s);
    let hill = |height: f64| joined(&[&[height; 36], &[0.0]]);
    let trees = joined(&[&[0.0; 36], &[1.0, -1.0, 9000.0], &[90.0; 36]]);
    let [open, flat, closed, seasonal] = [(1.0, vec![]), (2.0, hill(0.0)), (2.0, hill(90.0)), (2.0, trees)].map(|(kind, more)| rooms.own(&mut s, &common::home_with_collectors(kind, &more)));
    println!("hot water with collectors: {} open, {} behind a hill", open[5], closed[5]);
    assert_eq!(open, flat);
    assert_eq!(closed, seasonal);
    assert!(closed[5] > open[5] + 1.0);
}

/// The block of flats, two groups, and the office, one, as zones whose heat and hot water come from a generation.
fn homes_and_desks(s: &mut Site) -> (Vec<f64>, Vec<f64>) {
    let tail = 1 + block_generation([0.0, 1.0], &block_boiler()).len() + 1 + 2 + 5;
    let homes = block(s, &[0.0, 0.0]);
    let homes = homes[2..homes.len() - tail].to_vec();
    let w = office();
    let v = work(s, &read(&format!("{BUILDINGS}/{OFFICE}-house.json")), &w);
    let own = joined(&[&[1.0; 3], &small_tank_and_radiators(480.0, w.litres, w.plugs), &[0.0]]);
    let at = v.windows(own.len()).position(|x| x == own).unwrap();
    let pipes = [2.0, 2.0, 0.0, 55.0, 45.0, 10.0, 20.0, 15.0, -9.5, 1.5, 0.08, 0.0, 100.0, 0.25, 0.0, 0.0, 1.0];
    let desks = joined(&[&v[2..at], &[0.0, 0.0], &pipes, &[w.litres, 53.0, 3.0, 0.0, 1.0], &v[at + own.len()..v.len() - 8]]);
    (homes, desks)
}

/// Those flats and that office, whose heating pipes have no length and lose nothing.
fn homes_and_desks_without_losses(s: &mut Site) -> (Vec<f64>, Vec<f64>) {
    let (mut homes, mut desks) = homes_and_desks(s);
    for (zone, lengths) in [(&mut homes, &[100.0, 70.0][..]), (&mut desks, &[100.0])] {
        for metres in lengths {
            let at = zone.windows(6).position(|w| w == [0.0, *metres, 0.25, 0.0, 0.0, 1.0]).unwrap();
            zone[at + 1] = 0.0;
        }
    }
    (homes, desks)
}
/// A year of both on a plant, with every hour.
struct YearOfTwo {
    /// Of each zone: kWh of electricity for heating and for hot water, and of gas for both.
    zones: [[f64; 4]; 2],
    /// The ten numbers of the first generation.
    plant: Vec<f64>,
    hours: Vec<f64>,
}
impl YearOfTwo {
    fn of(s: &mut Site, homes: &[f64], desks: &[f64], plant: &[f64]) -> YearOfTwo {
        let v = joined(&[&[VERSION, 2.0], homes, desks, plant, &[0.0; 4], &[1.0], &[500.0, 1250.0].repeat(3), &EACH_ZONE]);
        let mut a = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
        let hours = a.split_off(a.len() - 8760 * (LOOK_BUILDING + 3 * LOOK_GROUP));
        let zone = |z: &[f64]| [4, 6, 20, 21].map(|k| z[k] * z[2]);
        let zones = &a[a.len() - 2 * 29..];
        YearOfTwo { zones: [zone(&zones[..29]), zone(&zones[29..])], plant: a[49..59].to_vec(), hours }
    }
    /// A column of the building, kWh in the hour.
    fn now(&self, i: usize, column: usize) -> f64 {
        self.hours[LOOK_BUILDING * i + column] / 1000.0
    }
    fn group(&self, k: usize, i: usize) -> &[f64] {
        &self.hours[8760 * (LOOK_BUILDING + k * LOOK_GROUP) + LOOK_GROUP * i..][..LOOK_GROUP]
    }
    /// What the rooms of the flats and of the office need, kWh, and whether the heating of each may run.
    fn rooms(&self, i: usize) -> ([f64; 2], [bool; 2]) {
        let [a, b, c] = [0, 1, 2].map(|k| self.group(k, i));
        ([(a[2] + b[2]) / 1000.0, c[2] / 1000.0], [a[4] + b[4] > 0.0, c[4] > 0.0])
    }
    /// What each zone pays of a column, by what each asks in the hour, and by halves if nobody does: each has 480 m² (Eqs. 996 to 1001, pp. 668 and 669).
    fn divided(&self, column: usize, asks: impl Fn(usize) -> [f64; 2]) -> [f64; 2] {
        (0..8760).fold([0.0; 2], |sum, i| {
            let ([a, b], all) = (asks(i), self.now(i, column));
            let part = if a + b > 0.0 { a / (a + b) } else { 0.5 };
            [sum[0] + all * part, sum[1] + all * (1.0 - part)]
        })
    }
}
/// kWh of hot water that each zone asks in every hour: what electric heaters without a tank use for it if nobody draws in the other.
fn draws_of_two(s: &mut Site, homes: &[f64], desks: &[f64]) -> [Vec<f64>; 2] {
    let plant = PlainPump { kw: 20.0, cop: 3.0, falls: [0.0; 2], constant: None, rooms: &[0.0, 1.0, 2.0], units: &[0.0], water: &[0.0, 1.0, 2.0] }.with_a_heater_behind(0.0, 1e6);
    let (dry_homes, dry_desks) = (common::without_draws(homes), common::without_draws(desks));
    [(homes, &dry_desks[..]), (&dry_homes[..], desks)].map(|(a, b)| {
        let y = YearOfTwo::of(s, a, b, &plant);
        (0..8760).map(|i| y.now(i, 2)).collect()
    })
}

/// A second heater behind the heat pump of flats and an office (pp. 677 to 681). The heat pump gives 9 kW, in the time that the hot water leaves, and the second heater, electric of 2 kW or a boiler of 100 kW, what is missing. In a restart only the heat pump works (p. 670).
/// All of it is followed here by hand from the needs of the rooms, and each zone pays by what it asks in the hour.
#[test]
fn a_second_heater_behind_the_heat_pump_of_flats_and_an_office() {
    let mut s = site();
    let (homes, desks) = homes_and_desks_without_losses(&mut s);
    let pump = PlainPump { kw: 3.0, cop: 3.0, falls: [0.0; 2], constant: None, rooms: &[0.0, 1.0, 2.0], units: &[0.0], water: &[0.0, 1.0, 2.0] }.plant(false, &[]);
    let at = pump.windows(4).position(|w| w == [1.0, 1.0, 30000.0, 2.0]).unwrap();
    // A boiler that uses no electricity, large enough for every hour.
    let mut boiler = block_boiler();
    (boiler[0], boiler[2]) = (100000.0, 100.0);
    boiler[7..10].fill(0.0);
    for (heater, kw) in [(vec![2000.0, 0.0, 2000.0], 2.0), (boiler, 100.0)] {
        let y = YearOfTwo::of(&mut s, &homes, &desks, &joined(&[&pump[..at], &[1.0, 2.0], &pump[at + 2..], &heater]));
        let asked: f64 = (0..8760).map(|i| y.rooms(i).0.iter().sum::<f64>()).sum();
        // The emitters ask the same more in both.
        let more = y.plant[0] / asked;
        let (mut left, mut second, mut resting) = (0.0, 0.0, 0);
        for i in 0..8760 {
            let (needs, seasons) = y.rooms(i);
            let open = more * (needs[0] + needs[1]) + left;
            let season = seasons[0] || seasons[1];
            let by_pump = if season { open.min(9.0 * (1.0 - y.now(i, 2) / 4.0)) } else { 0.0 };
            let mut behind = if season { (open - by_pump).min(kw) } else { 0.0 };
            let used = y.now(i, 0);
            if heater.len() == 3 {
                if behind > 0.0 && (used - by_pump / 3.0).abs() < 1e-9 {
                    (behind, resting) = (0.0, resting + 1);
                }
                near(used, by_pump / 3.0 + behind, 1e-9);
            } else {
                near(used, by_pump / 3.0, 1e-9);
                if behind > 0.0 && y.now(i, 8) == 0.0 {
                    (behind, resting) = (0.0, resting + 1);
                }
            }
            second += behind;
            left = open - by_pump - behind;
        }
        let gas: f64 = (0..8760).map(|i| y.now(i, 8)).sum();
        println!("behind the heat pump of two uses, {kw} kW: {second} kWh with {gas} of gas, {resting} of {} hours of a restart; {:?}", y.plant[6], y.zones);
        assert!(second > 50.0 && resting > 0 && resting as f64 <= y.plant[6]);
        if kw > 2.0 {
            // The gas is on the lower heating value, so the boiler gives at most 1.11 kWh for each (p. 708), and less for what it loses at rest.
            assert!(second / gas > 0.9 && second / gas < 1.11);
        }
        for (column, number) in [(0, 0), (8, 2)] {
            let by_hand = y.divided(column, |i| y.rooms(i).0);
            (0..2).for_each(|z| near(y.zones[z][number], by_hand[z], 1e-6));
        }
    }
}

/// The tank of 500 litres for the taps of flats and an office has a backup beside its heat pump: an element of 3 kW, or the boiler that also heats behind the heat pump. Each zone pays the electricity and the gas for hot water by what it asks in the hour, and by floor area if nobody draws:
/// a tank that is warmed at night is paid by who draws at night (reading demand-of-which-hour of `demand-shares-of-a-generation`).
#[test]
fn a_backup_in_the_tank_of_flats_and_an_office() {
    let mut s = site();
    let (homes, desks) = homes_and_desks_without_losses(&mut s);
    let draws = draws_of_two(&mut s, &homes, &desks);
    let pump = PlainPump { kw: 20.0, cop: 3.0, falls: [0.0; 2], constant: None, rooms: &[0.0, 1.0, 2.0], units: &[0.0], water: &[0.0, 1.0, 2.0] }.plant(false, &[]);
    let at = pump.windows(4).position(|w| w == [1.0, 1.0, 30000.0, 2.0]).unwrap();
    let second = pump.windows(3).position(|w| w == [55.0, 53.0, 0.0]).unwrap() + 2;
    let element = joined(&[&pump[..second], &[1.0, 0.0, 2.0, 3.0, 3.0, 3000.0], &pump[second + 1..]]);
    let boiler = joined(&[&pump[..second], &[2.0, 0.0, 2.0, 3.0, 3.0, 0.25, 1200.0], &pump[second + 1..at], &[1.0, 2.0], &pump[at + 2..], &block_boiler()]);
    for plant in [element, boiler] {
        let y = YearOfTwo::of(&mut s, &homes, &desks, &plant);
        println!("a backup in the tank of two uses: {:?}, plant {:?}", y.zones, y.plant);
        near(y.plant[2], draws.iter().flatten().sum(), 1e-6);
        for (column, number) in [(2, 1), (9, 3)] {
            let by_hand = y.divided(column, |i| [draws[0][i], draws[1][i]]);
            (0..2).for_each(|z| near(y.zones[z][number], by_hand[z], 1e-6));
        }
        // The heat pump gives 3 kWh for each kWh. What the backup gave is what then is missing in the heat of the year, but for what the tank holds more or less at its end.
        let (used, gas) = (y.zones[0][1] + y.zones[1][1], y.zones[0][3] + y.zones[1][3]);
        let heat = y.plant[3] + y.plant[8];
        let backup = if gas > 0.0 { heat - 3.0 * used } else { (3.0 * used - heat) / 2.0 };
        println!("the backup gives {backup} kWh of {heat}, with {gas} of gas");
        assert!(backup > 20.0);
    }
}

/// A buffer tank of 200 litres between the heat pump and the pipes of flats and an office (sheet 9.14, pp. 1142 to 1163). The heat pump makes the heat of the rooms and what the tank loses, all year. A zone that alone is in season pays all in the hours in which it asks, and both by floor area if none asks.
/// The heat that the tank loses warms both by floor area too, whatever their seasons (Eq. 2362, p. 1339): as much as a tank of hot water there that loses the same. That one has air of 23 °C around it and the buffer tank in the heating season 20 °C (p. 670).
#[test]
fn a_buffer_tank_of_flats_and_an_office() {
    let mut s = site();
    let (homes, desks) = homes_and_desks_without_losses(&mut s);
    let pump = PlainPump { kw: 20.0, cop: 3.0, falls: [0.0; 2], constant: None, rooms: &[0.0, 1.0, 2.0], units: &[0.0], water: &[0.0, 1.0, 2.0] }.with_a_heater_behind(0.0, 1e6);
    // The flags of a generation outside that heats, and that its heaters take turns.
    assert_eq!(pump[..4], [2.0, 0.0, 1.0, 1.0]);
    let at = pump.windows(4).position(|w| w == [0.0, 1.0, 30000.0, 2.0]).unwrap();
    let with = |inside: bool, buffer: &[f64], heater: &[f64]| {
        let place = if inside { [1.0, 0.0] } else { [0.0, 1.0] };
        let turns = [1.0, if heater.is_empty() { 1.0 } else { 2.0 }];
        // Behind the machine, whose last numbers are its limits, stands the generation of the hot water.
        let end = at + 2 + pump[at + 2..].windows(7).position(|w| w == [0.0, 1.0, 0.0, 1.0, 3.0, 0.0, 1.0]).unwrap();
        joined(&[&[2.0], &place, &[2.0], buffer, &pump[4..at], &turns, &pump[at + 2..end], heater, &pump[end..]])
    };
    let mut buffer = common::BUFFER;
    buffer[6] = 60.0;
    let y = YearOfTwo::of(&mut s, &homes, &desks, &with(false, &buffer, &[]));
    let (mut alone, mut rests) = ([0; 2], 0);
    for i in 0..8760 {
        let (needs, seasons) = y.rooms(i);
        for z in 0..2 {
            alone[z] += (seasons[z] && !seasons[1 - z] && needs[z] > 0.0 && y.now(i, 0) > 0.0) as u32;
        }
        rests += (!seasons[0] && !seasons[1] && y.now(i, 0) > 0.0) as u32;
    }
    let by_hand = y.divided(0, |i| y.rooms(i).0);
    println!("a buffer tank of two uses: {:?} by hand {by_hand:?}, hours in which only one heats {alone:?}, warm out of season {rests}; {:?}", y.zones, y.plant);
    (0..2).for_each(|z| near(y.zones[z][0], by_hand[z], 1e-6));
    assert!(alone[0] + alone[1] > 50 && rests > 100);
    // 200 litres hold 9.3 kWh between 20 and 60 °C.
    near(3.0 * (by_hand[0] + by_hand[1]), y.plant[1] + y.plant[8], 9.3);

    // A heater of 2 kW behind the tank is paid in the same way.
    let y = YearOfTwo::of(&mut s, &homes, &desks, &with(false, &buffer, &[2000.0, 0.0, 2000.0]));
    let by_hand = y.divided(0, |i| y.rooms(i).0);
    (0..2).for_each(|z| near(y.zones[z][0], by_hand[z], 1e-6));

    // So large that it stays at 60 °C it loses 8 W/K · 40 K = 320 W in the heating season, as the tank of `quiet_plant` in all hours.
    (buffer[0], buffer[1]) = (1e6, 8.0);
    let (dry_homes, dry_desks) = (common::without_draws(&homes), common::without_draws(&desks));
    let [outside, inside, water] = [with(false, &buffer, &[]), with(true, &buffer, &[]), quiet_plant(&[0.0, 1.0, 2.0], true, 0.0)].map(|plant| {
        let y = YearOfTwo::of(&mut s, &dry_homes, &dry_desks, &plant);
        (0..8760).fold([0.0; 2], |sum, i| [sum[0] + y.rooms(i).0[0], sum[1] + y.rooms(i).0[1]])
    });
    println!("needs of two uses with the tank outside {outside:?}, inside {inside:?}, and with one of hot water {water:?}");
    for z in 0..2 {
        assert!(outside[z] - inside[z] > 100.0);
        near((outside[z] - inside[z]) / (outside[z] - water[z]), 1.0, 0.02);
    }
}

/// The lists of 8 to 18 without anything, and then the flag for the results of each zone.
const EACH_ZONE: [f64; 12] = [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0];

/// What each zone uses, worked out beside the engine. The flats and the office, of 480 m² each, have a boiler outside that is too small, so that what it owes goes over to other hours. Heating pipes without a length lose nothing.
/// - The gas for the rooms follows in each hour what the rooms ask (Eqs. 996 to 1001 and 1484), and the floor area in an hour in which none does.
/// - A lift of 630 kg serves both, and one of 1000 kg the office alone: Q_z is 630 and 1630 kg, so the flats have 630 / 2260 of the first (Eq. 2309, p. 1308).
/// - A car park for both goes by reference area, here in halves.
/// - Panels of 3 kW in all hours lower the imports of both at one rate, that of the building (Eq. 2536, p. 1394). The same hours give the part of each zone in what the building uses itself.
#[test]
fn the_results_of_each_zone() {
    let mut s = site();
    let (homes, desks) = homes_and_desks_without_losses(&mut s);
    let mut plant = plant_of_several_uses(&[0.0, 1.0, 2.0], false);
    let boiler = plant.iter().position(|x| *x == 80000.0).unwrap();
    plant[boiler] = 15000.0;
    let lifts = joined(&[&[2.0], &[1.0, 630.0, 1.0, 8.4, 3.0, 0.0, 0.0, 0.0, 2.0, 0.0, 10.0, 630.0, 1.0, 20.0, 1630.0], &[1.0, 1000.0, 1.0, 8.4, 3.0, 0.0, 0.0, 0.0, 1.0, 1.0, 20.0, 1630.0]]);
    let park = [1.0, 0.0, 1.0, 20.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0];
    let mut run = |plant: &[f64], more: &[f64], hours: bool| {
        let v = joined(&[&[VERSION, 2.0], &homes, &desks, plant, &[0.0], &lifts, &park, &[1.0], &[3000.0; 8760], &[1.0], &[500.0, 1250.0].repeat(3), more]);
        s.desk.building_cep(s.place, s.rules, &v, &[], hours).unwrap()
    };
    let without = run(&plant, &[], false);
    let a = run(&plant, &EACH_ZONE, true);
    let (a, hours) = a.split_at(a.len() - 8760 * (16 + 3 * 6));
    let (all, zones) = a.split_at(a.len() - 2 * 29);
    println!("each zone: {zones:?} of {all:?}");
    assert_eq!(all.len(), without.len());
    all.iter().zip(&without).for_each(|(x, y)| near(*x, *y, 1e-9));
    let [flats, work] = zones.chunks(29).collect::<Vec<_>>()[..] else { panic!() };
    // The mean of both is the building, number by number.
    for (k, place) in [0, 1, 25].into_iter().chain(3..25).chain([26, 27]).enumerate().map(|(n, place)| (if n < 2 { n } else { n + 1 }, place)) {
        near((flats[k] + work[k]) / 2.0, all[place], 1e-9);
    }
    assert_eq!([flats[2], work[2], flats[28], work[28]], [480.0, 480.0, 0.0, 0.0]);

    let need = |hours: &[f64], k: usize, i: usize| hours[8760 * (16 + 6 * k) + 6 * i + 2];
    // By the column of its energy in an hour.
    let of_the_flats = |hours: &[f64], column: usize| {
        let an_hour = |i: usize| {
            let (home, desk) = (need(hours, 0, i) + need(hours, 1, i), need(hours, 2, i));
            hours[16 * i + column] * if home + desk > 0.0 { home / (home + desk) } else { 0.5 }
        };
        (0..8760).map(an_hour).sum::<f64>() / 1000.0
    };
    near(flats[20] * 480.0, of_the_flats(hours, 8), 1e-9);
    let missing = all[28 + 21 + 4];
    println!("hours without enough heat {missing}");
    assert!(missing > 100.0);

    // At the end: the systems, the halls of each zone, the lifts and the car park, and the hours of 11.
    let n = all.len() - 3;
    let [halls, no_halls, both, other, light, fans] = all[n - 6..n] else { panic!() };
    assert!(halls > 0.0 && no_halls == 0.0 && light > 0.0 && fans > 0.0);
    near(flats[4 + 6] * 480.0, both * 630.0 / 2260.0, 1e-9);
    near(work[4 + 6] * 480.0, both * 1630.0 / 2260.0 + other, 1e-9);

    // What each makes itself is what it uses and does not import.
    for z in [flats, work] {
        near(z[4..12].iter().sum::<f64>() - z[12..20].iter().sum::<f64>(), z[27], 1e-9);
        assert!(z[26] > z[27] && z[27] > 1.0);
        near(z[0], 2.3 * (z[12..19].iter().sum::<f64>() + z[3]) + z[20] + z[21], 1e-9);
    }
    // The panels make 3 kW in all hours, for 480 m² each time.
    near(flats[26] + work[26], 3.0 * 8760.0 / 480.0, 1e-9);

    // The same with two substations of a heat network in place of the boiler.
    let mut network = plant[..boiler].to_vec();
    network.extend([15000.0, 3.0, 0.0, 2.0, 7.5, 2.0, 0.4]);
    let a = run(&network, &EACH_ZONE, true);
    let (a, hours) = a.split_at(a.len() - 8760 * (16 + 3 * 6));
    let (all, zones) = a.split_at(a.len() - 2 * 29);
    println!("each zone on a heat network: {zones:?}");
    assert!(zones[20] == 0.0 && zones[23] > 10.0);
    near(zones[23] * 480.0, of_the_flats(hours, 11), 1e-9);
    near((zones[1] + zones[29 + 1]) / 2.0, all[1], 1e-9);
}

/// Each zone by rules of its own. On a plant outside that gives all they ask, without `id_raccord_reseau`, the flats with other rules for their light, their windows, their halls and their seasons give what they give alone with these rules, and the office what it gives alone with those of the call,
/// in whichever order they stand and whatever was calculated before at this place. With the flag all groups run with the plant, also if their zones change their seasons at other hours.
#[test]
fn zones_with_rules_of_their_own() {
    let mut s = site();
    let (homes, desks) = homes_and_desks(&mut s);
    let other = s.desk.rules("specification,EQUIPMENT_FOLLOWS_AT_ONCE,SEASON_AT_8_UTC,NO_HALL_LIGHT,artificial-lighting.curve-for-dwellings=table-79,window-opening.start-of-opening=one-degree,window-factors.reveal-with-a-fin-or-overhang=only-the-edge-with-one").unwrap();
    let call = s.rules;
    let by = |zone: &[f64], set: usize| joined(&[&[zone[0] + 100.0 * (set + 1) as f64], &zone[1..]]);
    let groups_of = |z: &[f64]| if z.len() == homes.len() { 2 } else { 1 };
    // Every hour of each group, and all before.
    let mut run = |zones: &[&[f64]], rules: usize, connected: bool| {
        let groups: usize = zones.iter().map(|z| groups_of(z)).sum();
        let plant = plant_of_several_uses(&(0..groups).map(|k| k as f64).collect::<Vec<_>>(), connected);
        let v = joined(&[&[VERSION, zones.len() as f64], &zones.concat(), &plant, &[0.0; 4], &[1.0], &[500.0, 1250.0].repeat(groups), &EACH_ZONE]);
        let mut a = s.desk.building_cep(s.place, rules, &v, &[], true).unwrap();
        let hours = a.split_off(a.len() - 8760 * (16 + groups * 6));
        (a, hours[8760 * 16..].to_vec())
    };
    let (flats, same, work) = (run(&[&homes], other, false), run(&[&homes], call, false), run(&[&desks], call, false));
    assert!(flats.1 != same.1 && flats.0[6] != same.0[6]);
    let own = by(&homes, other);
    let both = run(&[&own, &desks], call, false);
    assert!(both.1 == [&flats.1[..], &work.1].concat());
    let turned = run(&[&desks, &by(&homes, other)], call, false);
    assert!(turned.1 == [&work.1[..], &flats.1].concat());
    // The set of the call, by name.
    let named = run(&[&own, &by(&desks, call)], other, false);
    assert!(named.1 == both.1);
    // Light, fans and appliances of each zone are those that it has alone, and so is the heat that both ask.
    let zones = |a: &[f64]| a[a.len() - 29 * 2..].to_vec();
    let (a, b) = (zones(&both.0), zones(&turned.0));
    for k in [4 + 3, 4 + 4, 4 + 7] {
        near(a[k], flats.0[k - 1], 1e-9);
        near(a[29 + k], work.0[k - 1], 1e-9);
    }
    a.iter().zip(b[29..].iter().chain(&b[..29])).for_each(|(x, y)| near(*x, *y, 1e-9));
    near(both.0[28 + 21], flats.0[28 + 14] + work.0[28 + 7], 1e-9);

    let (one, _) = run(&[&own, &desks], call, true);
    let (two, _) = run(&[&homes, &desks], call, true);
    println!("with one season: {:?}", [one[29], one[36], one[43], one[49 + 7], two[49 + 7]]);
    assert!([one[29], one[36], one[43]].iter().all(|h| *h == one[49 + 7]));
    assert!(one[49 + 7] != two[49 + 7]);
    let v = joined(&[&[VERSION, 1.0, 9902.0], &homes[1..]]);
    assert!(s.desk.building_cep(s.place, call, &v, &[], false).is_err());
}

/// Two groups of flats and an office on one plain heat pump outdoors that makes their hot water, cools and heats, in that order (pp. 674 to 681), worked out hour by hour from what the rooms need, for pipes without losses. Only one group of the flats is cooled, and the office or not.
/// - The cold asked is that of the cooled groups with what was left over (Eq. 1015, p. 673), and the machine gives at most its power in what the hot water leaves of the hour, less a quarter of an hour to change over (Eq. 1294, p. 814).
/// - In an hour with cold no group gets heat (pp. 667 and 677). `networks.rs` has an hour in which one waits.
/// - Each zone pays for the cold by what it asks in the hour, and by its cooled floor area when none asks (Eqs. 991, 997 and 1000, pp. 666 to 669). One that is not cooled pays nothing.
/// - With `id_raccord_reseau` the cooled groups have one season, and the others none (Eqs. 839 to 841, pp. 554 and 555).
#[test]
fn flats_and_an_office_on_a_machine_that_also_cools() {
    let mut s = site();
    let (mut homes, desks) = homes_and_desks(&mut s);
    for metres in [100.0, 70.0] {
        let at = homes.windows(6).position(|w| w == [0.0, metres, 0.25, 0.0, 0.0, 1.0]).unwrap();
        homes[at + 1] = 0.0;
    }
    let mut desks = desks;
    let at = desks.windows(6).position(|w| w == [0.0, 100.0, 0.25, 0.0, 0.0, 1.0]).unwrap();
    desks[at + 1] = 0.0;
    // Item 9 of a group, behind its hot water, its fans and, in the office, its rooms with open windows.
    let mut pipes = cold_circuit([7.0, 12.0, 5.0, 1.0], 1.0);
    (pipes[8], pipes[9]) = (0.0, 0.0);
    let cold = joined(&[&[3.0, 0.95, 0.5, 0.0, -1.8, 0.0, 1.0, 2.0, 0.0], &pipes]);
    let fitted = |zone: &[f64], group: usize, lists: usize| {
        let taps: Vec<usize> = (0..zone.len() - 4).filter(|k| zone[k + 1] == 53.0 && zone[k + 3..k + 5] == [0.0, 1.0]).collect();
        let at = taps[group] + 5 + lists;
        assert!(zone[taps[group] + 5..=at].iter().all(|x| *x == 0.0));
        joined(&[&zone[..at], &cold, &zone[at + 1..]])
    };
    let (flats, cooled_desks) = (fitted(&homes, 1, 1), fitted(&desks, 0, 2));
    const KW: f64 = 2.0;
    const EER: f64 = 4.0;
    // m² of the cooled flats. The office has 480.
    const FLAT: f64 = 180.0;
    let machine = lines(&[4.0, 9.5, 15.0, 20.5, 26.0], &[5.0, 15.0, 25.0, 35.0, 45.0], (35.0, 9.5), [EER, 0.0, 0.0], [KW, 0.0, 0.0]);
    let plant = PlainPump { kw: 20.0, cop: 3.0, falls: [0.0; 2], constant: None, rooms: &[0.0, 1.0, 2.0], units: &[0.0], water: &[0.0, 1.0, 2.0] }.plant(false, &[]);
    let mut run = |office: bool, connected: bool| {
        let groups: &[f64] = if office { &[2.0, 1.0, 2.0] } else { &[1.0, 1.0] };
        let v = joined(&[
            &[VERSION, 2.0], &flats, if office { &cooled_desks } else { &desks }, &plant,
            &[1.0, 0.0, 1.0, 0.0, 0.0], &machine, &[0.0, 1e12, 0.3, 1.0], &[0.0; 3],
            &[0.0; 3], &[1.0], &[500.0, 1250.0].repeat(3), &[0.0, 0.0],
            &[1.0, 0.0], groups, &[0.0; 7], &[connected as u8 as f64, 1.0, 0.0], &[0.0; 8], &[1.0],
        ]);
        let all = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
        let (a, hours) = all.split_at(all.len() - 8760 * (LOOK_BUILDING + 3 * LOOK_GROUP));
        let of = |k: usize, i: usize| &hours[8760 * (LOOK_BUILDING + k * LOOK_GROUP) + LOOK_GROUP * i..][..LOOK_GROUP];
        let (mut left, mut by_hand, mut full, mut rest) = (0.0, [0.0; 2], 0, 0);
        for i in 0..8760 {
            let now = &hours[LOOK_BUILDING * i..][..3];
            let asks = [of(1, i)[3], if office { of(2, i)[3] } else { 0.0 }];
            let season = of(1, i)[5] + of(2, i)[5] > 0.0;
            let new = asks[0] + asks[1];
            let (all, water) = (new + left, now[2] / 4000.0);
            let time = if water > 0.0 { (0.75 - water).max(0.0) } else { 1.0 };
            let given = if season { f64::min(all, EER * KW * 1000.0 * time) } else { 0.0 };
            near(now[1], given / EER, 1e-6);
            if season && all > 0.0 {
                assert_eq!(now[0], 0.0);
                full += (given < all && water > 0.0) as u32;
            }
            rest += (given > 0.0 && new == 0.0) as u32;
            let part = if new > 0.0 { asks[0] / new } else if office { FLAT / (FLAT + 480.0) } else { 1.0 };
            by_hand[0] += given / EER * part;
            by_hand[1] += given / EER * (1.0 - part);
            left = all - given;
        }
        let zones = a[a.len() - 2 * 29..].chunks(29).map(|z| z[4 + 1] * z[2] / 1000.0).collect::<Vec<_>>();
        println!("a machine for flats and an office, {office} {connected}: {zones:?} MWh, {full} hours without enough cold beside hot water, {rest} with leftovers alone; seasons {:?}", [a[30], a[37], a[44]]);
        for (z, hand) in zones.iter().zip(by_hand) {
            near(*z, hand / 1e6, 1e-9);
        }
        assert!(full > 0 && rest > 0);
        [a[30], a[37], a[44]]
    };
    let own = run(true, false);
    let common = run(true, true);
    let alone = run(false, true);
    assert!(own[0] == 0.0 && own[1] != own[2]);
    assert!(common[0] == 0.0 && common[1] == common[2] && common[1] >= own[1].max(own[2]));
    assert!(alone[0] == 0.0 && alone[1] > 0.0 && alone[2] == 0.0);
}

/// The block of flats and the office on one boiler outside with one tank, each a zone with timetables of its own, and no pipes that they share.
/// - Each asks what it asks with such a boiler for itself, so the two sums are those of the two alone, and the order of the zones does not matter. The rules for boilers hold for it.
/// - If the groups cannot be shut off alone, each has the season of the boiler (Eqs. 839 to 841, pp. 554 and 555).
/// - 320 W of a tank inside go to the groups by floor area (Eqs. 988 and 989, p. 666): the block and the office ask for as much heat as with a loop that loses their part.
/// - A car park for both is one for each use (p. 1323), and each uses what it uses alone.
#[test]
fn homes_and_an_office_on_one_plant() {
    let mut s = site();
    let (homes, desks) = homes_and_desks(&mut s);
    let mut run = |zones: &[&[f64]], plant: &[f64], parks: &[f64]| {
        let groups: usize = zones.iter().map(|z| if z.len() == homes.len() { 2 } else { 1 }).sum();
        let v = joined(&[&[VERSION, zones.len() as f64], &zones.concat(), plant, &[0.0, 0.0], parks, &[0.0, 1.0], &[500.0, 1250.0].repeat(groups)]);
        // The season of each group, the numbers of the generation, and all.
        let a = s.run(&v);
        let seasons: Vec<f64> = (0..groups).map(|k| a[29 + 7 * k]).collect();
        (seasons, a[28 + 7 * groups..][..10].to_vec(), a)
    };
    let (flats, work) = (&homes[..], &desks[..]);
    let one = run(&[flats], &plant_of_several_uses(&[0.0, 1.0], false), &[0.0]);
    let other = run(&[work], &plant_of_several_uses(&[0.0], false), &[0.0]);
    let both = run(&[flats, work], &plant_of_several_uses(&[0.0, 1.0, 2.0], false), &[0.0]);
    let turned = run(&[work, flats], &plant_of_several_uses(&[0.0, 1.0, 2.0], false), &[0.0]);
    println!("homes and an office on one plant: {:?} and {:?} make {:?}", one.1, other.1, both.1);
    assert_eq!(both.0, [&one.0[..], &other.0].concat());
    for k in [0, 2] {
        near(both.1[k], one.1[k] + other.1[k], 1e-9);
        assert!(one.1[k] > 1000.0 && other.1[k] > 100.0);
    }
    for (a, b) in both.1.iter().zip(&turned.1).chain(both.2[..28].iter().zip(&turned.2[..28])) {
        near(*a, *b, 1e-9);
    }
    let connected = run(&[flats, work], &plant_of_several_uses(&[0.0, 1.0, 2.0], true), &[0.0]);
    println!("seasons {:?} {:?}, connected {:?} {}", one.0, other.0, connected.0, connected.1[7]);
    assert!(connected.0.iter().all(|h| *h == connected.1[7]) && both.0.iter().all(|h| *h <= connected.1[7]) && both.0[0] != both.0[2]);

    let (quiet_flats, quiet_work) = (common::without_draws(flats), common::without_draws(work));
    let inside = run(&[&quiet_flats, &quiet_work], &quiet_plant(&[0.0, 1.0, 2.0], true, 0.0), &[0.0]);
    let metres = 320.0 * 480.0 / 960.0 / 30.5;
    let mut parts = |metres: f64| run(&[&quiet_flats], &quiet_plant(&[0.0, 1.0], false, metres), &[0.0]).1[0] + run(&[&quiet_work], &quiet_plant(&[0.0], false, metres), &[0.0]).1[0];
    let (by_hand, none) = (parts(metres), parts(0.0));
    println!("heat asked with a tank inside {}, with loops that lose as much {by_hand}, with neither {none}", inside.1[0]);
    near(inside.1[0], by_hand, 1e-3);
    assert!(by_hand < none - 300.0);

    let parks = [[0.0, 1.0, 20.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0], [2.0, 1.0, 10.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0]];
    let mut park = |which: &[&[f64]]| {
        let a = run(&[flats, work], &plant_of_several_uses(&[0.0, 1.0, 2.0], false), &joined(&[&[which.len() as f64], &which.concat()])).2;
        let n = a.len() - 3;
        (a[n - 2 * which.len()..n].to_vec(), a[0])
    };
    let (desks_park, homes_park, two) = (park(&[&parks[0]]), park(&[&parks[1]]), park(&[&parks[0], &parks[1]]));
    println!("a car park of two uses: {two:?}");
    assert_eq!(two.0, [desks_park.0, homes_park.0].concat());
    near(two.1 - both.2[0], desks_park.1 + homes_park.1 - 2.0 * both.2[0], 1e-9);
    near(two.1 - both.2[0], 2.3 * two.0.iter().sum::<f64>() / both.2[2], 1e-9);

    s.rules = s.desk.rules("specification,BOILER_HEAT_BY_SERVICE=closest,BOILER_EFFICIENCY_IN_USE=closest").unwrap();
    let v = joined(&[&[VERSION, 2.0], flats, work, &plant_of_several_uses(&[0.0, 1.0, 2.0], false), &[0.0; 4], &[1.0], &[500.0, 1250.0].repeat(3)]);
    let by_rules = s.run(&v);
    assert!(by_rules[3] != both.2[3] && (by_rules[3] / both.2[3] - 1.0).abs() < 0.01);
    assert_eq!(by_rules[6..11], both.2[6..11]);
}
