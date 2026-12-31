//! The use of energy of buildings with several groups: whole years of the specification. Everything goes in as numbers, by the layout of `flat_building_cep.rs`.

mod common;
use common::{list, near, num, read, weather, Numbers};
use thbce::{boiler::*, flat::Desk, flat_building_cep::{LOOK_BUILDING, VERSION}, heat_pump::*, json::Json, pipes::{tap_correction, Bath}, schedule};

const BUILDINGS: &str = "../../spec/year/buildings";
const BLOCK: &str = "block-of-flats-with-a-shared-boiler";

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
fn joined(parts: &[&[f64]]) -> Vec<f64> {
    parts.concat()
}
fn listed(parts: &[Vec<f64>]) -> Vec<f64> {
    joined(&[&[parts.len() as f64], &parts.concat()])
}
fn per_year(year: &Json, k: &str) -> f64 {
    num(year, &format!("O_{k}_annuel"))
}

/// A group of flats: air crosses it, its rooms, and what stands behind them up to the two flags for its own equipment.
/// `variation`: that in time of its radiators, K. `opens`: how far the windows open. The clock has fixed times.
fn rooms(house: &Json, g: &Json, s: &Site, crossed: bool, inlets: [f64; 2], people: f64, variation: f64, opens: f64) -> Vec<f64> {
    let own = g.get("house").unwrap();
    let area = num(own, "A_gr");
    let numbers = Numbers {
        area, reference: num(own, "SHAB_gr"), volume: num(own, "V"), adults: people, q4: 0.8, flows: [0.0; 2], u: [1.3, 1.0], u_roof: [1.6, 1.3],
        factors: [0.42, 0.05, 0.0, 0.6, 0.0, 0.01, 0.04, 0.0, 0.0, 0.0], shutter: [1.0, 1.0, 1.0], opens, noise: 0.0,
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
                &rooms(house, g, s, i == 0, inlets, adults * area / 480.0, 0.4, 0.4),
                &[0.0, 0.0],
                // Water of 55 and 45 °C that follows the weather, with a flow that changes and no pump.
                &[2.0, 2.0, 0.0, 55.0, 45.0, 10.0, 20.0, 15.0, -9.5, flow, rest, 0.0, metres, 0.25, 0.0, 0.0, 1.0],
                &hot_water(area, 4.0, [Bath::Standard, Bath::Showers][i]),
                &[0.0],
            ])
        })
        .collect();
    let fan = extraction(3.0, 4, [&[(105.0, 45.0), (30.0, 30.0), (15.0, 15.0)], &[(90.0, 45.0), (30.0, 15.0)]], [90.0, 140.0]);
    let b = boiler(&BoilerData { kind: BoilerKind::Condensing, fuel: Fuel::NaturalGas, p_nom: 40.0, p_int: 12.0, r_nom: Efficiency::Certified(87.5), r_int: Efficiency::Certified(97.0), q_po_30: None, w_rest: None, w_nom: None, w_int: None, flue: Flue::Fan }).unwrap();
    let generation = joined(&[
        &[0.0, 1.0],
        // 24 m of shared pipes inside and 12 m outside, with a pump of 45 W that keeps the pressure. The groups stay connected and the water follows them.
        &[1.0, 2.0, 0.0, 1.0, 24.0, 0.25, 12.0, 0.2, 1.0, 2.0, 45.0, 1.0, 1.0, 0.0],
        &[1.0, 2.0, 0.0, 1.0, 1.0, 0.2, 24.0, 12.0, 1.0, 20.0, 0.0, 0.0],
        &[1.0, 500.0, 2.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.5, 3000.0],
        &[1.0, 1.0, 40000.0, 1.0, 40.0, 12.0, b.r_nom, b.r_int, b.q_po_30, b.w_rest, b.w_nom, b.w_int, 1.0],
    ]);
    joined(&[&[VERSION, 1.0, 2.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&groups), &[1.0], &fan, &[1.0], &generation, more, &[1.0, 461.713945039, 1250.0, 713.80392007, 1250.0]])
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
    near(a[22], per_year(year, "Cef_imp_fr"), by);
    let (groups, generation, rest) = (&a[25..39], &a[39..49], &a[49..]);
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

/// What the numbers of a table of the engine give at its own temperatures: COP, then kW.
fn cells(t: &Table, aval: &[f64], amont: &[f64]) -> Vec<f64> {
    let at: Vec<(f64, f64)> = aval.iter().flat_map(|v| amont.iter().map(|m| t.full_load(*m, *v))).collect();
    at.iter().map(|x| x.1 / x.0).chain(at.iter().map(|x| x.0 / 1000.0)).collect()
}
/// The machine of `year/house-cep.json` as `flat_plant::pump_use` reads it, and what it does for hot water: its table and its limits.
fn heat_pump() -> (Vec<f64>, Vec<f64>) {
    let measured = [(-7.0, [2.8, 2.2], [1.7, 2.0]), (2.0, [3.5, 2.8], [1.55, 1.85]), (7.0, [4.6, 3.6], [1.5, 1.8])];
    let known = measured.iter().flat_map(|(amont, cop, pabs)| (0..2).map(move |k| Cell { amont: *amont, aval: [32.5, 42.5][k], cop: cop[k], pabs: pabs[k], proof: Proof::Certified })).collect();
    let table = performance_table(Machine::HeatingWater, &Known::Measured(known)).unwrap();
    let part = part_load(table.pabs_pivot, RestShare::Known(0.01, Proof::Certified), Compressor::Continuous { load: 0.3, ratio: 1.1, proof: Proof::Certified }, Some(2)).unwrap();
    let machine = joined(&[&cells(&table, &[23.5, 32.5, 42.5, 51.0, 60.0], &[-15.0, -7.0, 2.0, 7.0, 20.0]), &[part.w_aux, part.d_fou0, part.lr, part.ccp, 1.0, -20.0, 58.0]]);
    let water = performance_table(Machine::HotWater, &Known::Declared { cop: 2.9, pabs: 1.9 }).unwrap();
    (machine, joined(&[&cells(&water, &[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0], &[-7.0, 2.0, 7.0, 20.0, 35.0]), &[1.0, -10.0, 62.0]]))
}
/// The flats of `year/house-flats.json`: two heat pumps in turn, of which the first also warms the tank. That year keeps the people of a house at its windows,
/// who reach half of them and not 0.7: here these open less far, which comes to the same until a shutter closes in front of an open window, in May.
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
                &rooms(&house, &list(&j, "groups")[i], s, i == 0, [[180.0, 90.0], [90.0, 45.0]][i], adults * area / 200.0, 1.8, 0.4 * 0.5 / 0.7),
                &[0.0, 0.0],
                &[&[2.0, 2.0, 2.0, 50.0, 42.0, 8.0, 20.0, 15.0, -9.5, 0.6, 0.05, 25.0, 60.0, 0.25, 0.0, 0.0, 1.0], &[2.0, 2.0, 0.0, 45.0, 38.0, 7.0, 20.0, 15.0, -9.5, 0.4, 0.03, 0.0, 40.0, 0.25, 0.0, 0.0, 1.0]][i][..],
                &hot_water(area, 2.0, [Bath::Standard, Bath::Showers][i]),
                &[0.0],
            ])
        })
        .collect();
    let fan = extraction(3.0, 2, [&[(105.0, 45.0), (30.0, 30.0), (15.0, 15.0)], &[(90.0, 45.0), (30.0, 15.0)]], [35.0, 60.0]);
    let (machine, water) = heat_pump();
    let machine = joined(&[&[6900.0, 2.0], &machine]);
    let generation = joined(&[
        &[1.0, 1.0],
        &[1.0, 2.0, 0.0, 1.0, 12.0, 0.25, 10.0, 0.2, 1.0, 2.0, 45.0, 1.0, 1.0, 0.0],
        &[1.0, 2.0, 0.0, 1.0, 1.0, 0.2, 16.0, 10.0, 1.0, 20.0, 0.0, 0.0],
        &[2.0, 400.0, 2.2, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.3, 2400.0],
        &water,
        &[1.0, 2.0],
        &machine,
        &machine,
    ]);
    joined(&[&[VERSION, 1.0, 2.0, t as f64, 1.0, 0.0, 100.0, 0.3], &listed(&groups), &[1.0], &fan, &[1.0], &generation, &[0.0, 0.0, 0.0, 1.0, 506.83, 1250.0, 858.11, 1250.0]])
}

/// `flats` of `year/expected-homes.json`: its months up to April, and the whole year less closely, for the reason above. Nobody walks through its halls: their light is 0.
#[test]
fn flats_with_two_heat_pumps() {
    let mut s = site();
    let v = flats(&mut s);
    let a = s.run(&v);
    println!("flats: {a:?}");
    let j = read("../../spec/year/expected-homes.json");
    let year = j.get("runs").unwrap().get("flats").unwrap().get("year").unwrap();
    for (at, k) in [(0, "Cep"), (1, "Cepnr"), (3, "Cef_imp_ch"), (5, "Cef_imp_ecs"), (6, "Cef_imp_ecl"), (7, "Cef_imp_auxvent"), (8, "Cef_imp_auxdist"), (10, "Cef_imp_mobilier"), (22, "Cef_imp_fr")] {
        near(a[at], per_year(year, k), 2e-3);
    }
    let hours = s.desk.building_cep(s.place, s.rules, &v, &[], true).unwrap();
    let months = j.get("runs").unwrap().get("flats").unwrap().get("months").unwrap();
    for (at, k) in [(0, "month.O_Cef_ch"), (2, "month.O_Cef_ecs")] {
        let (mut from, want) = (0, list(months, k));
        for (m, days) in [31, 28, 31, 30].into_iter().enumerate() {
            let used: f64 = (from..from + days * 24).map(|i| hours[a.len() + i * LOOK_BUILDING + at]).sum();
            near(used / 200_000.0, want[m].num().unwrap(), 2e-9);
            from += days * 24;
        }
    }
}

/// One home with a heat pump for its rooms and its tank and an electric backup, and solar panels. As a building it gives what the way in for a house gives,
/// and it gives that too when the same heaters serve it as a generation.
#[test]
fn one_home_in_three_ways() {
    let mut s = site();
    s.desk = Desk::conventional().unwrap();
    (s.place, s.rules) = (s.desk.place(&weather()).unwrap(), s.desk.rules("specification").unwrap());
    let j = read("../../spec/year/house-flats.json");
    let house = Json::Obj(match read("../../spec/year/house.json").get("house").unwrap().clone() { Json::Obj(l) => l, _ => panic!() });
    let g = &list(&j, "groups")[0];
    let all = rooms(&house, g, &s, false, [120.0, 60.0], 3.0, 1.8, 0.4);
    // Air, inlets, rooms, and behind them the emitter with the clock.
    let (inlets, part, emitter) = (all[1..7].to_vec(), all[7..all.len() - 8].to_vec(), all[all.len() - 8..all.len() - 2].to_vec());
    let (machine, water) = heat_pump();
    let pipes = [2.0, 2.0, 2.0, 50.0, 42.0, 8.0, 20.0, 15.0, -9.5, 0.6, 0.05, 25.0, 60.0, 0.25, 0.0, 0.0, 1.0];
    let taps = [900.0, 53.0, 5.0, 0.0, 1.0];
    let tank = [200.0, 1.4, 0.0, 2.0, 2.0, 90.0, 55.0, 53.0, 0.0, 1.0, 0.3, 1200.0];
    // No ground, the litres with those before the correction, inside, a tank with the heat pump of the rooms, then the heating with 1 kW of backup.
    let own = joined(&[&[0.0, 900.0], &taps, &[1.0, 0.0, 2.0], &tank, &water, &[1.0, 1.0], &pipes, &[1.0, 0.0], &machine, &[1.0, 1000.0]]);
    let mut panels = vec![1.0];
    panels.extend((0..8760).map(|i| if i % 24 > 8 && i % 24 < 16 { 900.0 } else { 0.0 }));
    let h = joined(&[&part, &inlets, &emitter, &[0.0; 3], &own, &[0.0, -9.5, 0.0, 0.0, 0.0, 50.0, 0.0], &panels, &[0.0]]);
    let want = s.desk.cep(s.place, s.rules, &h, &[], false).unwrap();
    let mut building = |behind: &[f64], generations: &[f64], panels: &[f64]| {
        s.run(&joined(&[&[VERSION, 1.0, 1.0, 0.0, 1.0, 0.0, 100.0, 0.3, 1.0, 0.0], &inlets, &part, &emitter, &[0.0, -9.5], behind, &[0.0; 2], generations, &[0.0, 0.0], panels, &[1.0, 600.0, 1250.0]]))
    };
    let one = building(&joined(&[&[1.0, 1.0, 1.0], &own, &[0.0]]), &[0.0], &panels);
    let generation = joined(&[
        &[1.0],
        &[1.0, 0.0, 1.0, 1.0, 0.0],
        &[0.0; 7],
        &[0.0, 1.0, 0.0],
        &[1.0, 1.0, 0.0, 0.0],
        &[0.0; 7],
        &[2.0],
        &tank,
        &water,
        &[1.0, 2.0, 6900.0, 2.0],
        &machine,
        &[1000.0, 0.0, 1000.0],
    ]);
    let shared = building(&joined(&[&[0.0, 0.0], &pipes, &taps]), &generation, &panels);
    println!("one home: {:?} {one:?} {shared:?}", &want[..17]);
    // Heating, hot water, light and distribution, used and bought, and the panels.
    for (a, b) in [(3, 0), (5, 1), (6, 2), (8, 4), (11, 6), (13, 7), (14, 8), (16, 10), (23, 14), (24, 15)] {
        for x in [&one, &shared] {
            near(x[a], want[b] / 120_000.0, 1e-9);
        }
    }
    near(shared[0], one[0], 1e-9);
    assert!(one[24] > 1.0 && one[0] > 20.0);
}

#[test]
fn what_is_refused() {
    let mut s = site();
    let good = block(&mut s, &[0.0, 0.0, 0.0]);
    let end = good.len();
    s.refused(&good[..end - 1], "too short");
    // An electric heater in place of the boiler that warms the tank.
    let kind = end - 8 - 10;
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
