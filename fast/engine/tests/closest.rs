//! Rules that are not in the text, with values worked out by hand: `TANK_REFILLED_COLD`, `WOOD_BOILER_LOSS_OF_2012`, `WOOD_BOILER_IN_USE_OF_2012`, those of gas boilers, `DRAW_BY_THE_SECOND_TANK` and `WINDOWS_IN_HEATING_SEASON`. `energy.rs` has years.

mod common;
use common::near;
use thbce::boiler::*;
use thbce::generation::*;
use thbce::hot_water_exchangers::*;
use thbce::openings::*;
use thbce::pipes::C_W;
use thbce::plant::Place;
use thbce::rules::Rules;
use thbce::seasons::Calc;
use thbce::tank::*;

fn with(rule: &str) -> Rules {
    let mut r = Rules::default();
    r.set(rule, "closest").unwrap();
    r
}
fn tank(litres: f64) -> Tank {
    Tank::new(&TankData { litres, insulation: Insulation::Certified(0.0), row: TankRow::Other, hours: TankHours::Permanent, hysteresis: 2.0, sensor: 1, theta_max: 90.0, setpoint: 55.0, departure: 45.0 }).unwrap()
}
fn two(first: f64, second: f64) -> Tank {
    let element = Element { hours: TankHours::Permanent, hysteresis: 2.0, sensor: 1, zone: 1, power: 1e5 };
    tank(first).with_second(tank(second).with_element(element).unwrap()).unwrap()
}

/// 200 L without losses at 50 °C, cold water of 10 °C, and a loop of 10 W/K inside that loses 10 · (45.5 - 20) = 255 Wh for taps of 48 °C. With that loss the tank gives the heat of 60 L · 40 K.
/// As published 255 / 5 = 51 Wh/K of 43 °C come back and mix with the cold water, and the lowest zone ends with that mixture. With the rule 60 L of 10 °C enter: 50 L fill the lowest zone, and 10 L go on to the second.
#[test]
fn a_tank_behind_a_loop_refilled_cold() {
    let zones = |rules: &Rules, calc: Calc, kind: LoopKind| {
        let pipes = Loop { groups: vec![0], kind, u: 1.0, inside: 10.0, outside: 0.0, b: 1.0, pump: 30.0, stops: false, own_heater: false, modules: None };
        let g = Generation { place: Place::Inside, heat: None, water: Some((vec![pipes], WaterBy::Element(tank(200.0), 1e-9))), tanks: 1.0, machines_for_a_tank: 1.0, warms: 1.0, plate: None, buffer: None, in_turn: true, heaters: vec![] };
        let mut run = Running::new(rules, calc, &g, &[], &[48.0]);
        let asks = Asking { water: vec![(C_W * 2400.0 - 255.0, true)], ..Default::default() };
        let y = run.hour(&asks, &Outside { theta_e: 5.0, theta_cw: 10.0, hleg_deb: 12 }, None, &mut []).unwrap();
        near(y.water, C_W * 2400.0 - if kind == LoopKind::Loop { 0.0 } else { 255.0 }, 1e-12);
        run.g.water.as_ref().unwrap().1.tank().unwrap().now
    };
    let (published, cold) = (Rules::default(), with("TANK_REFILLED_COLD"));
    let flow = (C_W * 2400.0 - 255.0) / 38.0;
    near(zones(&published, Calc::ThC, LoopKind::Loop)[0], (flow * 10.0 + 51.0 * 43.0) / (flow + 51.0), 1e-9);
    for (x, y) in zones(&cold, Calc::ThC, LoopKind::Loop).iter().zip([10.0, (40.0 * 50.0 + 10.0 * 10.0) / 50.0, 50.0, 50.0]) {
        near(*x, y, 1e-9);
    }
    // Without a loop, and in the summer comfort, nothing changes.
    assert_eq!(zones(&cold, Calc::ThC, LoopKind::None), zones(&published, Calc::ThC, LoopKind::None));
    assert_eq!(zones(&cold, Calc::ThD, LoopKind::Loop), zones(&published, Calc::ThD, LoopKind::Loop));
}

/// In an hour without demand after one with heat the fuel is the loss at rest: 8.5 % · 20^-0.4 of 20 kW are 85 · 20^0.6 = 512.9 W at every temperature, and above 400 kW the share stays 8.5 % · 400^-0.4 = 0.7737 %.
#[test]
fn the_loss_of_a_wood_boiler_of_2012() {
    let wood = |kw: f64, loss: f64| Boiler::of_wood(Fuel::Pellets, Loading::ByItselfWithFan, [kw, -1.0, -1.0, -1.0, loss, -1.0, -1.0, -1.0], Flue::Fan).unwrap();
    let at_rest = |b: &Boiler, amb: f64| {
        let ask = |q| BoilerInput { heats: true, makes_water: false, q_req_ecs: 0.0, q_req_ch: q, theta_ecs: 0.0, theta_ch: 50.0, theta_amb: amb, aut_ch: true, inside: true, one_line: false, loss_at_70: false };
        let mut s = BoilerState::default();
        b.hour(&ask(5000.0), &mut s).unwrap();
        b.hour(&ask(0.0), &mut s).unwrap().fuel_ch
    };
    for amb in [5.0, 20.0] {
        near(at_rest(&wood(20.0, -1.0).with_the_loss_of_2012(), amb), 512.91, 1e-4);
        near(at_rest(&wood(500.0, -1.0).with_the_loss_of_2012(), amb), 500_000.0 * 0.0077374, 1e-4);
        // As published 14 % · P^-0.28 with 30 K, at 70 °C. A declared loss stays.
        near(at_rest(&wood(20.0, -1.0), amb), 140.0 * 20f64.powf(0.72) * ((70.0 - amb) / 30.0).powf(1.25), 1e-9);
        assert_eq!(at_rest(&wood(20.0, 300.0).with_the_loss_of_2012(), amb), at_rest(&wood(20.0, 300.0), amb));
    }
}

/// Three equal boilers of 20 kW lose at rest three times what one does, 3 · 512.9 W, and not what one of 60 kW would. So do the other defaults: 74 + 10.5 · 20 W at full load for each (Table 119, p. 701).
/// Each gets a third of the demand, and with it three times one is the result of all.
#[test]
fn equal_wood_boilers() {
    let of = |kw: f64| Boiler::of_wood(Fuel::Pellets, Loading::ByItselfWithFan, [kw, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0, -1.0], Flue::Fan).unwrap();
    let run = |b: &Boiler, asks: [f64; 2]| {
        let mut s = BoilerState::default();
        asks.map(|q| b.hour(&BoilerInput { heats: true, makes_water: true, q_req_ecs: 0.2 * q, q_req_ch: q, theta_ecs: 60.0, theta_ch: 50.0, theta_amb: 20.0, aut_ch: true, inside: true, one_line: false, loss_at_70: false }, &mut s).unwrap())
    };
    let three = of(20.0).with_the_loss_of_2012().times(3.0);
    near(run(&three, [15000.0, 0.0])[1].fuel_ch, 3.0 * 512.905, 1e-5);
    near(run(&of(60.0).with_the_loss_of_2012(), [15000.0, 0.0])[1].fuel_ch, 85.0 * 60f64.powf(0.6), 1e-9);
    assert_eq!(three.power(), 60_000.0);
    let full = run(&of(20.0).times(3.0), [1e6, 0.0])[0];
    near(full.w_ecs + full.w_ch, 3.0 * (74.0 + 10.5 * 20.0), 1e-9);
    for (x, y) in run(&of(20.0).times(3.0), [15000.0, 0.0]).iter().zip(run(&of(20.0), [5000.0, 0.0])) {
        for (x, y) in [(x.q_fou_ch, y.q_fou_ch), (x.q_fou_ecs, y.q_fou_ecs), (x.fuel_ch, y.fuel_ch), (x.fuel_ecs, y.fuel_ecs), (x.w_ch, y.w_ch), (x.w_ecs, y.w_ecs), (x.phi_vc, y.phi_vc), (x.phi_vc_ch, y.phi_vc_ch)] {
            near(x, 3.0 * y, 1e-12);
        }
    }
}

/// 100 L before 200 L at 50 °C, 60 L drawn with cold water of 10 °C. With the rule a pass takes 50 L, twice a zone of the first tank: its lowest zone becomes 2 · 10 - 50 = -30 °C, and then with 10 L more (15 · -30 + 10 · 10) / 25 = -14 °C.
#[test]
fn a_draw_in_steps_of_the_second_tank() {
    let steps = |first: f64, second: f64| {
        let mut t = two(first, second);
        t.in_steps_of_the_second();
        t
    };
    let mut t = steps(100.0, 200.0);
    assert_eq!((two(100.0, 200.0).passes(), t.passes()), ((12, 25.0), (12, 50.0)));
    t.begin(20.0);
    assert_eq!(t.draw(&Rules::default(), C_W * 60.0 * 40.0, 3, 0, 45.0, 10.0), 0.0);
    for (x, y) in t.now.iter().zip([-14.0, (15.0 * 50.0 - 10.0 * 30.0) / 25.0, 50.0, 50.0]) {
        near(*x, y, 1e-9);
    }
    // The second tank got 60 L of 50 °C, and all the heat came from the first.
    assert_eq!(t.last().now, [50.0; 4]);
    near(25.0 * (200.0 - t.now.iter().sum::<f64>()), 60.0 * 40.0, 1e-9);
    // More than twice the first, and a second tank that is the smaller one.
    for (first, second) in [(100.0, 204.0), (200.0, 100.0)] {
        assert_eq!(steps(first, second).passes(), two(first, second).passes());
    }
}

/// Rule `WINDOWS_IN_HEATING_SEASON`: a warm room in the heating season with a quarter of its people. All of them act: by hand the windows open for 0.3 (Table 42, p. 261), and automatic ones are theirs for one half and open for the other.
#[test]
fn all_people_open_windows_in_the_heating_season() {
    let r = with("WINDOWS_IN_HEATING_SEASON");
    let h = OpeningHour { calc: Calc::ThD, cooled: false, hleg: 15, hleg_deb: 14, saison: 3, aut_fr_pro: false, i_occ: true, pocc: 0.25, theta_ext: 20.0, theta_iifr_plus: 26.0, theta_iifr: 26.0, dtheta_conf_adapt: 0.0, theta_op_1: 30.0, theta_op_2: 30.0 };
    let open = |r: &Rules, automatic: bool, pocc: f64| window_opening(r, &OpeningKind { automatic, override_possible: true, br: 1, own: None }, &OpeningHour { pocc, ..h }, &mut OpeningState::default());
    near(open(&r, false, 0.25), 0.3, 1e-12);
    near(open(&r, true, 0.25), 0.5 * 0.3 + 0.5, 1e-12);
    assert_eq!(open(&r, true, 1.0), open(&r, true, 0.25));
    assert!(open(&Rules::default(), true, 0.25) > 0.8);
}

/// The table on p. 1383 that is struck out, 0.011 for homes, 0.009 for offices and 0.016 for secondary and primary schools, beside Table 335. 1000 degree-hours in H1c: (1000 - 350) · 0.016 / 2.3 = 4.52174 kWh/m².
#[test]
fn the_struck_out_table_of_the_lump_sum() {
    let mut old = Rules::default();
    old.set("cooling-lump-sum.two-tables-of-coefficients", "struck-out-table").unwrap();
    let of = |r: &Rules, usage: u8| thbce::house::lump_sum_of_a_use(r, usage, 1000.0, 1250.0, "H1c", 100.0).unwrap();
    near(of(&old, 5), 4.521739130434783, 1e-12);
    near(of(&Rules::default(), 5), 650.0 * 0.009 / 2.3, 1e-12);
    for usage in (1..=28).filter(|u| *u != 5) {
        assert_eq!(of(&old, usage), of(&Rules::default(), usage));
    }
}

/// A rest room of a primary school with a switch alone: 0.60, and 0.80 in the older edition. Nothing else changes, and the Bbio has a switch and a clock.
#[test]
fn the_rest_room_of_a_primary_school() {
    use thbce::lighting::*;
    let mut old = Rules::default();
    old.set("rooms-and-lamps-of-other-uses.rest-room-of-a-primary-school", "like-other-rooms").unwrap();
    let new = Rules::default();
    let of = |r: &Rules, usage: u8, room: usize, presence: u8| installed_lamps(r, usage, room, 1.0, 0.5, &Installed { power: 6.0, idle: 0.1, presence, control: 1, divided: false, wanted: 300.0, per_lux: 0.02 });
    assert_eq!([of(&new, 4, 5, 1).unwrap().c1, of(&old, 4, 5, 1).unwrap().c1], [0.6, 0.8]);
    for (usage, room, presence) in (3..=28).flat_map(|u| (0..30).flat_map(move |k| (0..5).map(move |p| (u, k, p)))).filter(|x| *x != (4, 5, 1)) {
        assert_eq!(of(&old, usage, room, presence), of(&new, usage, room, presence));
    }
    assert_eq!(conventional_lamps(&old, 4, 5, 1.0, 0.5), conventional_lamps(&new, 4, 5, 1.0, 0.5));
}

/// Four hours of a boiler of 20 kW with both rules for gas boilers, each alone and together. HOT_WATER_AT_FULL_LOAD and BOILER_ELECTRICITY_ON_ONE_LINE are on. Each row: fuel for hot water and for heating,
/// electricity, and heat to the air around it, Wh. The losses are what the fuel has over the heat. By hand, hour C with the efficiency: 40 °C is 93.405405 % at full and 95.738739 % at part load, full load 21228.5 W, and 12000 W are at 95.738739 - 6000 / (21228.5 - 1.11 · 97) · 2.333333 = 95.075886 %, so 621.50 W are lost.
#[test]
fn the_rules_of_gas_boilers() {
    let boiler = Boiler::of([20.0, 6.0, 88.0, 97.0, 40.0, 4.0, 50.0, 50.0], Flue::Fan).unwrap().with_lowest_water(24.0).unwrap();
    let hours = [(false, [1000.0, 50.0], [0.0, 20.0]), (true, [1000.0, 50.0], [3000.0, 45.0]), (true, [0.0, 20.0], [12000.0, 40.0]), (true, [0.0, 20.0], [1500.0, 26.0])];
    let run = |b: &Boiler, (season, water, rooms): (bool, [f64; 2], [f64; 2])| {
        let i = BoilerInput { heats: true, makes_water: true, q_req_ecs: water[0], q_req_ch: rooms[0], theta_ecs: water[1], theta_ch: rooms[1], theta_amb: 20.0, aut_ch: season, inside: true, one_line: true, loss_at_70: false };
        b.hour(&i, &mut BoilerState::default()).unwrap()
    };
    let (heat, in_use) = ("BOILER_HEAT_BY_SERVICE=closest", "BOILER_EFFICIENCY_IN_USE=closest");
    let full = "HOT_WATER_AT_FULL_LOAD=closest";
    let with = |names: &[&str]| {
        let mut r = Rules::default();
        names.iter().map(|n| n.split_once('=').unwrap()).for_each(|(k, v)| r.set(k, v).unwrap());
        r
    };
    let expected = [
        [[1017.327066, 0.0, 6.2, 43.713043], [1017.327066, 0.0, 6.2, 99.982609], [1022.460663, 0.0, 6.20952, 45.402479], [1022.460663, 0.0, 6.20952, 104.191917]],
        [[979.24011, 2869.589407, 12.729032, 94.389261], [979.24011, 2869.589407, 12.729032, 133.519696], [983.477577, 2863.090586, 12.773525, 93.680723], [983.477577, 2863.090586, 12.773525, 134.927773]],
        [[0.0, 11443.377088, 29.838298, 240.482868], [0.0, 11443.377088, 29.838298, 240.482868], [0.0, 11370.717919, 30.002778, 216.451845], [0.0, 11370.717919, 30.002778, 216.451845]],
        [[0.0, 1391.440697, 7.1625, 20.512252], [0.0, 1391.440697, 7.1625, 20.512252], [0.0, 1378.96426, 7.164876, 16.359975], [0.0, 1378.96426, 7.164876, 16.359975]],
    ];
    for (k, names) in [vec![full], vec![full, heat], vec![full, in_use], vec![full, heat, in_use]].iter().enumerate() {
        let rules = with(names);
        for (hour, rows) in hours.into_iter().zip(&expected) {
            for calc in [Calc::ThC, Calc::ThD] {
                let o = run(&boiler.with_rules(&rules, calc, false), hour);
                for (x, y) in [o.fuel_ecs, o.fuel_ch, o.w_ecs + o.w_ch, o.phi_vc].iter().zip(rows[k]) {
                    assert!((x - y).abs() < 6e-7, "{names:?}: {x} and not {y}");
                }
            }
        }
    }
    // Where they do not hold: in the summer comfort behind a heat pump, where hot water does not run at full load either.
    let all = with(&[full, heat, in_use]);
    let text = |calc, behind, names: &[&str]| {
        let [a, b] = [&all, &with(names)].map(|r| boiler.with_rules(r, calc, behind));
        for h in hours {
            assert_eq!(format!("{:?}", run(&a, h)), format!("{:?}", run(&b, h)));
        }
    };
    text(Calc::ThC, true, &[full, heat, in_use]);
    text(Calc::ThD, true, &[]);
    assert!(boiler.with_lowest_water(-1.0).is_err());
}

/// Hours of a wood boiler of 20 kW and 6 kW at part load, with 91 % and 88 % of the lower heating value, 300 W at rest with 30 K and no electricity, so 300 · (50 / 30)^1.25 = 568.11 W with water of 70 °C.
/// By WOOD_BOILER_IN_USE_OF_2012 these are 70 % and 67.692 % of the higher value, 1.3 times the lower one. Each row: fuel in Wh, and heat to the air by the text, and by BOILER_HEAT_BY_SERVICE with a fan (share 0.75) and without one (0.5).
/// - Hot water alone, 2000 Wh: a third of the way to part load, 1/3 · 6000 · (1.3 / 0.88 - 1) + 2/3 · 568.11 = 1333.29 W lost.
/// - 13000 Wh of it, or of heat for the rooms: 88 + 7000 / (20000 - 88) · 3 = 89.05464 % of the lower value, so 13000 / 0.8905464 = 14597.78 Wh of fuel, and nothing at rest.
/// - 5000 Wh of it at full load, a quarter of the hour: 5000 / 0.91 and 3/4 · 568.11 at rest.
/// - In the season 1000 Wh of it at full load, and then 3000 Wh for the rooms in 0.95 h, which is 3157.89 W.
#[test]
fn wood_boilers_in_use_as_in_2012() {
    let of = |loading, flue| Boiler::of_wood(Fuel::Pellets, loading, [20.0, 6.0, 91.0 / 1.08, 88.0 / 1.08, 300.0, 0.0, 0.0, 0.0], flue).unwrap();
    let boilers = [of(Loading::ByItselfWithFan, Flue::Fan), of(Loading::ByItself, Flue::NoFan)];
    let rules = |names: &[&str]| {
        let mut r = Rules::default();
        names.iter().for_each(|n| r.set(n, "closest").unwrap());
        r
    };
    let run = |b: Boiler, rules: &Rules, calc, behind, [water, rooms]: [f64; 2]| {
        let i = BoilerInput { heats: true, makes_water: true, q_req_ecs: water, q_req_ch: rooms, theta_ecs: 55.0, theta_ch: 45.0, theta_amb: 20.0, aut_ch: rooms > 0.0, inside: true, one_line: true, loss_at_70: false };
        b.with_rules(rules, calc, behind).hour(&i, &mut BoilerState::default()).unwrap()
    };
    let (in_use, heat, full) = ("WOOD_BOILER_IN_USE_OF_2012", "BOILER_HEAT_BY_SERVICE", "HOT_WATER_AT_FULL_LOAD");
    for (at_full_load, asked, [for_water, for_rooms], given) in [
        (false, [2000.0, 0.0], [2564.065572, 0.0], [333.321311, 999.963933, 666.642622]),
        (false, [13000.0, 0.0], [14597.779452, 0.0], [1494.278322, 4482.834966, 2988.556644]),
        (true, [5000.0, 0.0], [5920.587757, 0.0], [642.234851, 1926.704554, 1284.469703]),
        (true, [0.0, 13000.0], [0.0, 14597.779452], [1494.278322; 3]),
        (true, [1000.0, 3000.0], [1098.901099, 3605.744261], [529.009742, 743.295456, 636.152599]),
    ] {
        let always: &[&str] = if at_full_load { &[full] } else { &[] };
        let with = |more: &[&str]| rules(&[more, always].concat());
        for (b, by_service) in boilers.iter().zip(&given[1..]) {
            for (r, air) in [(with(&[in_use]), given[0]), (with(&[in_use, heat]), *by_service)] {
                let o = run(*b, &r, Calc::ThC, true, asked);
                for (x, y) in [(o.fuel_ecs, for_water), (o.fuel_ch, for_rooms), (o.phi_vc, air)] {
                    assert!((x - y).abs() < 2e-6, "{asked:?}: {x} and not {y}");
                }
            }
            // In the summer comfort the first rule does nothing. The second holds there, but not behind a heat pump.
            let same = |x: &[&str], y: &[&str], behind| assert_eq!(format!("{:?}", run(*b, &with(x), Calc::ThD, behind, asked)), format!("{:?}", run(*b, &with(y), Calc::ThD, behind, asked)));
            same(&[in_use, heat], &[heat], false);
            same(&[in_use, heat], &[], true);
            let [text, summer] = [&[][..], &[heat]].map(|n| run(*b, &with(n), Calc::ThD, false, asked));
            assert_eq!((summer.fuel_ecs, summer.fuel_ch), (text.fuel_ecs, text.fuel_ch));
            if asked[1] == 0.0 {
                near(summer.phi_vc, text.phi_vc * by_service / given[0], 1e-6);
            }
        }
    }
}

/// Three hours of a tank of heating water of 1000 L at 60 °C with a perfect exchanger beside it, by the rule TANK_EXCHANGER_BY_WHAT_IS_OWED, without losses. Cold water of 10 °C, hot water of 53 °C, and a loop that comes back at 48 °C. Each: the zones, the heat asked for taps and loop, and what is owed.
/// By hand, hour C: 18000 Wh are 359.9 L, 11 draws of 0.6989 m³/h in all. Of the 6 m³/h of the tank that cools by 0.11649 of the difference to 10 °C: a zone of 60 °C gives 0.998 · 1.163 · 250 · 5.8245 = 1690.1 Wh. Eight zones leave 4266.9 Wh, and then all is at 49.03 °C, too cool for the loop.
#[test]
fn a_tank_owes_heat_to_the_taps_and_to_a_loop() {
    let heat_pump = Exchanger { zone: 1, height: 0.0, ua: Some(6000.0) };
    let mut plate = Plate::new(300.0, 10.0, true, Some(0.6), 40.0, false, 15.0).unwrap();
    (plate.ua, plate.qv_ecs_nom) = (1e9, 10.0);
    let hour = |zones: f64, asked: [f64; 2], mut owed: [f64; 2], counts: bool| {
        let mut t = Tank::new(&TankData { litres: 1000.0, insulation: Insulation::Certified(0.0), row: TankRow::Other, hours: TankHours::Permanent, hysteresis: 2.0, sensor: 1, theta_max: 90.0, setpoint: 60.0, departure: 53.0 }).unwrap();
        // At the setpoint the heaters only start after an hour with a loss (Eq. 1814), here next to nothing.
        (t.before, t.theta_reg_1, t.lost_reg_1) = ([zones; 4], zones, 1e-6);
        t.begin(20.0);
        let w = plate.hour_by_what_is_owed(&mut t, asked, &mut owed, 10.0, 53.0, 48.0, counts);
        let asks = t.asked(&Rules::default(), 12);
        (t, owed, w, asks)
    };
    // A: the loop alone.
    let (mut t, owed, w, asks) = hour(60.0, [0.0, 3000.0], [0.0; 2], false);
    near(t.now[0], 49.661, 1e-5);
    assert_eq!((&t.now[1..], owed, w, asks), (&[60.0; 3][..], [0.0; 2], 15.0, 0.0));
    // In the hour after it the sensor is below 58 °C, without a draw.
    t.end([0.0; 4]);
    t.begin(20.0);
    near(t.asked(&Rules::default(), 13), 3000.0 / 0.998, 1e-6);
    // B: the loop owes.
    let (t, owed, w, asks) = hour(59.0, [0.0, 3000.0], [0.0, 1500.0], false);
    let d = draws_for(1500.0, 10.0, 53.0);
    near(d.qv, 0.2512, 5e-5);
    near(d.time, 0.1333, 5e-5);
    near(owed[1], 1308.1, 4e-5);
    near(t.now[0], 48.0, 1e-9);
    assert_eq!((&t.now[1..], owed[0], w, asks), (&[59.0; 3][..], 0.0, 15.0, 0.0));
    // If the water of the loop counts, the heat pumps start in this hour.
    near(hour(59.0, [0.0, 3000.0], [0.0, 1500.0], true).3, 1.163 * 250.0 * (12.0 + 3.0), 1e-9);
    // C: the morning.
    let (t, owed, w, asks) = hour(60.0, [15000.0, 3000.0], [2000.0, 1000.0], false);
    let d = draws_for(18000.0, 10.0, 53.0);
    near(d.qv, 0.6989, 5e-5);
    near(d.time, 0.3710, 5e-5);
    near(owed[0], 4266.9, 1.2e-5);
    near(t.drawn, 2000.0, 1e-9);
    t.now.iter().for_each(|x| near(*x, 49.030, 1e-5));
    near(asks, 12759.0, 4e-5);
    near(w, 0.6f64.powf(2.0 / 3.0) * 40.0 * d.time + 15.0 * (1.0 - d.time), 1e-9);
    assert_eq!(owed[1], 4000.0);
    for (most, rise) in [(9000.0, 1.5), (11000.0, 11.0 / 6.0)] {
        near(heat_pump.water(&Rules::default(), 50.0, asks, most, 1000.0) - 50.0, rise, 1e-9);
    }
    let d = draws_for(0.0, 10.0, 53.0);
    assert_eq!((d.qv, d.time), (0.0, 0.0));
}
