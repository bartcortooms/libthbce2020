//! Several networks beside each other between a generation and its groups (pp. 588, 603 and 626), and the water of the generation while one group rests, with values worked out by hand. `energy.rs` and `summers.rs` have years.

mod common;
use common::near;
use thbce::generation::*;
use thbce::heat_pump::{LimitKind, Machine, PartLoad, Table, UseLimits};
use thbce::flat_building_dh::SharedPipes;
use thbce::pipes::*;
use thbce::plant::{Place, PumpUse};
use thbce::rules::Rules;
use thbce::seasons::Calc;

fn with(rule: &str, option: &str) -> Rules {
    let mut r = Rules::default();
    r.set(rule, option).unwrap();
    r
}
/// Water of 45 °C at design that comes back at 35 °C, 0.5 m³/h and at least 0.08.
fn pipes() -> HeatingPipes {
    HeatingPipes { departure: 45.0, ret: 35.0, drop: 10.0, flow: FlowMode::Continuous, regulation: Regulation::ConstantDeparture, pump: Pump::None, pump_power: 0.0, q_nom: 0.5, q_resid: 0.08, departure_min: 0.0, outdoor_limit: 0.0, inside: 0.0, u_inside: 0.0, outside: 0.0, u_outside: 0.0, b: 1.0 }
}
/// 10 m of 0.5 W/(m K) in the heated volume and a pump of 30 W.
fn net(groups: &[usize]) -> SharedNet {
    SharedNet { pipes: SharedPipes { groups: groups.to_vec(), inside: 10.0, u_inside: 0.5, outside: 0.0, u_outside: 0.0, b: 1.0 }, pump: Pump::ConstantSpeed, pump_power: 30.0 }
}
/// The first group asks 920 Wh with 0.1 m³/h of 45 and 35 °C, and the second stands still.
fn hour() -> Vec<Water> {
    vec![Water { runs: true, q_eff: 0.1, departure: 45.0, ret: 35.0, mod_losses: 1.0, mod_pump: 1.0, q: 920.0, ..Default::default() }, Water { departure: 20.0, ret: 20.0, ..Default::default() }]
}
fn generation(nets: Vec<SharedNet>, watts: f64) -> Generation {
    Generation { place: Place::Outside(1.0), heat: Some(SharedHeat { nets, always_connected: false, constant: None, coils: vec![] }), water: None, tanks: 1.0, machines_for_a_tank: 1.0, warms: 1.0, plate: None, buffer: None, in_turn: true, heaters: vec![(Heater::Joule(watts), watts)] }
}
const OUTSIDE: Outside = Outside { theta_e: 5.0, theta_cw: 10.0, hleg_deb: 22 };

/// On one network the lowest flows of both groups count, 0.16 m³/h (Eqs. 903 and 907). So 0.06 m³/h pass by the emitters at 45 °C, and the water comes back at (0.1 · 35 + 0.06 · 45) / 0.16 = 38.75 °C (Eq. 918): 41.875 °C in the mean.
/// With a network for each, or with the lowest flow only of the groups that run, it is the (45 + 35) / 2 = 40 °C of the first group. The pipes lose 5 W/K to 20 °C. A network at rest loses nothing, and its pump stands still.
#[test]
fn a_group_at_rest_warms_the_water_of_a_common_network() {
    let run = |rules: &Rules, nets: Vec<SharedNet>| {
        let g = generation(nets, 1e5);
        let mut r = Running::new(rules, Calc::ThC, &g, &[pipes(), pipes()], &[]);
        let y = r.hour(&Asking { nets: hour(), season: true, ..Default::default() }, &OUTSIDE, None, &mut []).unwrap();
        (r.theta, y.heat, r.nets.iter().map(|n| [n.heat, n.inside, n.pump]).collect::<Vec<_>>())
    };
    let published = Rules::default();
    let close = |x: [f64; 3], y: [f64; 3]| x.iter().zip(y).for_each(|(x, y)| near(*x, y, 1e-12));
    let (theta, heat, nets) = run(&published, vec![net(&[0, 1])]);
    near(theta, 41.875, 1e-12);
    near(heat, 920.0 + 5.0 * 21.875, 1e-12);
    close(nets[0], [heat, 5.0 * 21.875, 30.0]);
    let (theta, heat, nets) = run(&published, vec![net(&[0]), net(&[1])]);
    near(theta, 40.0, 1e-12);
    near(heat, 1020.0, 1e-12);
    close(nets[0], [1020.0, 100.0, 30.0]);
    close(nets[1], [0.0; 3]);
    let (theta, heat, _) = run(&with("pipes-between-groups.lowest-flow-of-the-others", "only-those-that-run"), vec![net(&[0, 1])]);
    near(theta, 40.0, 1e-12);
    near(heat, 1020.0, 1e-12);
}

/// Heaters of 500 W leave heat over. With new demand in the next hour the water is that of this hour (Eq. 1010), or still that of the hour before, if the sentence at the end of p. 671 decides. Without new demand it is that of the hour before in both.
#[test]
fn the_water_of_heat_that_is_still_owed() {
    let temperatures = |rules: &Rules| {
        let g = generation(vec![net(&[0]), net(&[1])], 500.0);
        let mut r = Running::new(rules, Calc::ThC, &g, &[pipes(), pipes()], &[]);
        let warmer = |t: f64, q: f64| hour().into_iter().map(|w| if w.runs { Water { departure: w.departure + t, ret: w.ret + t, runs: q > 0.0, q, ..w } } else { w }).collect();
        [(5.0, 3000.0), (0.0, 920.0), (0.0, 0.0)].map(|(t, q)| {
            r.hour(&Asking { nets: warmer(t, q), season: true, ..Default::default() }, &OUTSIDE, None, &mut []).unwrap();
            r.theta
        })
    };
    assert_eq!(temperatures(&Rules::default()), [45.0, 40.0, 40.0]);
    assert_eq!(temperatures(&with("temperature-of-a-generation.new-demand-with-a-rest", "with-any-rest")), [45.0, 45.0, 45.0]);
}

/// Two loops of 10 and 30 W/K in the heated volume, with taps of 48 and 53 °C: they lose 10 · 25.5 and 30 · 30.5 Wh. Each asks its own, and the water that enters the tank is the mean by flow (Eq. 1951).
#[test]
fn two_loops_on_one_tank() {
    let of = |inside: f64| Loop { groups: vec![0], kind: LoopKind::Loop, u: 1.0, inside, outside: 0.0, b: 1.0, pump: 30.0, stops: false, own_heater: false, modules: None };
    let o = OUTSIDE;
    let [a, b] = [of(10.0).hour(1000.0, 48.0, true, &o), of(30.0).hour(2000.0, 53.0, true, &o)];
    for (y, q, flows, returns) in [(a, 1255.0, [1000.0 / 38.0, 51.0], 43.0), (b, 2915.0, [2000.0 / 43.0, 183.0], 48.0)] {
        near(y.asks, q, 1e-12);
        near(y.cold, flows[0], 1e-12);
        near(y.back, flows[1], 1e-12);
        near(y.returns, returns, 1e-12);
    }
}

/// A heat pump of 3 kW with a COP of 3 and an electric heater of 2 kW behind it, for two groups (`demand-on-one-of-several-heaters` and `heat-of-several-heaters`, pp. 676 to 681). What both cannot give is asked again. In a restart the heater rests (p. 670).
#[test]
fn an_electric_heater_behind_a_heat_pump() {
    let pump = PumpUse {
        table: Table::of(Machine::HeatingWater, &[3.0; 25], &[3.0; 25]).unwrap(), part: PartLoad { w_aux: 0.0, d_fou0: 1e12, lr: 0.3, ccp: 1.0 },
        limits: UseLimits { kind: LimitKind::None, cools: false, amont: 0.0, aval: 0.0 }, duct_fan: 0.0,
    };
    let mut g = generation(vec![SharedNet { pipes: SharedPipes { inside: 0.0, ..net(&[0, 1]).pipes }, ..net(&[]) }], 2000.0);
    g.heaters.insert(0, (Heater::Pump(pump, None), 9000.0));
    for (rules, calc) in [(Rules::default(), Calc::ThC), (Rules::default(), Calc::ThD), (with("heat-of-several-heaters.only-heater-in-a-restart", "not-for-a-single-heater"), Calc::ThC)] {
        let mut r = Running::new(&rules, calc, &g, &[pipes(), pipes()], &[]);
        let mut given = 0.0;
        // Wh that each group asks, whether the heating starts again, and by hand what the two give.
        for (hour, (asks, restart, by_pump, by_heater)) in [
            ([7000.0, 5000.0], false, 9000.0, 2000.0), // 1000 are missing
            ([500.0, 0.0], false, 1500.0, 0.0),
            ([7000.0, 3500.0], false, 9000.0, 1500.0),
            ([7000.0, 5000.0], true, 9000.0, 0.0), // 3000 are missing
            ([4000.0, 3000.0], false, 9000.0, 1000.0),
            ([4000.0, 3000.0], true, 7000.0, 0.0),
        ].into_iter().enumerate() {
            let nets = asks.map(|q| Water { runs: true, q_eff: 0.3, departure: 45.0, ret: 35.0, mod_losses: 1.0, mod_pump: 1.0, q, ..Default::default() }).to_vec();
            let y = r.hour(&Asking { nets, season: true, restart, ..Default::default() }, &OUTSIDE, None, &mut []).unwrap();
            given += by_pump + by_heater;
            near(y.electricity[0], by_pump / 3.0 + by_heater, 1e-6);
            near(r.year.heat_given, given, 1e-6);
            assert_eq!(r.left_over(), hour == 0 || hour == 3);
        }
        assert_eq!((r.year.hours_heat_missing, r.year.restarts), (2, 2));
    }
}

/// Electric heaters of 1.5 and 1 kW without a tank, which count as one of 2.5 kW, for two groups that ask 1500 and 900 Wh with their pipes, and a loop of 10 W/K around water of 50.5 °C, which loses 305 Wh. They give 2500 Wh, and the 205 Wh that are missing in the next hour with its 305. They lose nothing where they stand.
#[test]
fn electric_heaters_without_a_tank() {
    let taps = Loop { groups: vec![0, 1], kind: LoopKind::Loop, u: 1.0, inside: 10.0, outside: 0.0, b: 1.0, pump: 30.0, stops: false, own_heater: false, modules: None };
    let g = Generation { place: Place::Inside, heat: None, water: Some((vec![taps], WaterBy::Instant(1500.0 + 1000.0))), in_turn: false, heaters: vec![], ..generation(vec![], 1.0) };
    for calc in [Calc::ThC, Calc::ThD] {
        let rules = Rules::default();
        let mut r = Running::new(&rules, calc, &g, &[], &[53.0]);
        for (asks, uses) in [(1500.0 + 900.0, 2500.0), (0.0, 205.0 + 305.0), (0.0, 305.0)] {
            let y = r.hour(&Asking { water: vec![(asks, true)], ..Default::default() }, &OUTSIDE, None, &mut []).unwrap();
            near(y.electricity[1], uses, 1e-9);
            assert_eq!((y.electricity[0], y.inside, y.distribution[1]), (0.0, 0.0, 30.0));
        }
        assert_eq!(r.year.hours_water_missing, 1);
        near(r.year.water_given, 2400.0 + 3.0 * 305.0, 1e-9);
    }
}

/// A heat pump that cools two uses, each through its own network, and heats (pp. 664 to 681). Its EER is 3 with water of 9.5 °C and 2 % of that more for each kelvin, and it absorbs 2500 W; for heating its COP is 3.
/// The first network has water of 8 and 12 °C now and of 7 and 12 °C at design, the second of 12 and 17 °C. So the water has 14.5 °C if the second runs, 10 °C if only the first does (Eq. 1011, p. 672), 9.5 °C in a restart (Eq. 981, p. 665), and what it had if only the rest of the hour before is asked (Eq. 1013).
/// The second asks for heat in an hour in which only the first asks for cold. It waits until no use asks for cold and none is left over (p. 677).
#[test]
fn a_machine_that_cools_two_uses() {
    let plain = PartLoad { w_aux: 0.0, d_fou0: 1e12, lr: 0.3, ccp: 1.0 };
    let pump = |table| PumpUse { table, part: plain, limits: UseLimits { kind: LimitKind::None, cools: false, amont: 0.0, aval: 0.0 }, duct_fan: 0.0 };
    let eer: Vec<f64> = [4.0, 9.5, 15.0, 20.5, 26.0].iter().flat_map(|t| [3.0 * (1.0 + 0.02 * (t - 9.5)); 5]).collect();
    let mut g = generation(vec![SharedNet { pipes: SharedPipes { inside: 0.0, ..net(&[0, 1]).pipes }, ..net(&[]) }], 1.0);
    g.heaters = vec![(Heater::Pump(pump(Table::of(Machine::HeatingWater, &[3.0; 25], &[3.0; 25]).unwrap()), None), 9000.0)];
    let circuit = |departure: f64| CoolingPipes { departure, ret: departure + 5.0, rise: 5.0, flow: FlowMode::Continuous, by_return: false, pump: Pump::None, pump_power: 0.0, q_nom: 0.5, q_resid: 0.0, inside: 0.0, u_inside: 0.0, outside: 0.0, u_outside: 0.0, b: 1.0 };
    let shared = |k: usize| SharedCold { pipes: SharedPipes { inside: 0.0, ..net(&[k]).pipes }, pump: Pump::None, pump_power: 0.0 };
    let rules = Rules::default();
    for constant in [None, Some(9.5)] {
        let cooler = Cooler { rooms: vec![shared(0), shared(1)], with: Some(0), always_connected: false, coils: vec![], constant, by: ColdBy::Machine(pump(Table::of(Machine::CoolingWater, &eer, &[2.5; 25]).unwrap()), None, 0.0) };
        let mut r = Running::new(&rules, Calc::ThC, &g, &[pipes(), pipes()], &[]);
        let mut c = Cooling::new(&rules, &cooler, &[circuit(7.0), circuit(12.0)]);
        // Wh of cold that each asks, a restart, by hand the water, and the cold that is given. At 14.5 °C that is at most 3.3 · 2500 = 8250 Wh, at 9.5 °C 7500 Wh.
        for (hour, (cold, restart, water, given)) in [
            ([2000.0, 1000.0], false, 14.5, [3000.0, 3000.0]),
            ([2000.0, 0.0], false, 10.0, [2000.0, 2000.0]),
            ([0.0, 1000.0], true, 9.5, [1000.0, 1000.0]),
            ([0.0, 9000.0], false, 14.5, [8250.0, 7500.0]),
            ([0.0, 0.0], false, 14.5, [750.0, 1500.0]),
            ([0.0, 0.0], false, 26.0, [0.0, 0.0]),
        ].into_iter().enumerate() {
            let now = |k: usize, departure: f64, ret: f64| (circuit([7.0, 12.0][k]), if cold[k] > 0.0 { Water { runs: true, q_eff: 0.3, departure, ret, mod_losses: 1.0, q: cold[k], ..Default::default() } } else { Water { departure: 26.0, ret: 26.0, ..Default::default() } });
            let nets = [now(0, 8.0, 12.0), now(1, 12.0, 17.0)].iter().zip(&cooler.rooms).map(|(n, s)| s.hour(&[*n], 30.0).water).collect();
            c.asks = ColdAsked { nets, season: true, restart };
            let heat = hour_of_heat(if hour == 1 { 4000.0 } else { 0.0 });
            let y = r.hour(&Asking { nets: heat, season: true, ..Default::default() }, &OUTSIDE, Some(&mut c), &mut []).unwrap();
            let (water, given) = (constant.unwrap_or(water), given[constant.is_some() as usize]);
            near(c.used[0], given / (3.0 * (1.0 + 0.02 * (water - 9.5))), 1e-6);
            // The heat comes in the last hour.
            near(y.electricity[0], if hour == 5 { 4000.0 / 3.0 } else { 0.0 }, 1e-6);
        }
    }
}
/// Heat that the second group asks, while the first stands still.
fn hour_of_heat(q: f64) -> Vec<Water> {
    hour().into_iter().rev().map(|w| if w.runs { Water { runs: q > 0.0, q, ..w } } else { w }).collect()
}

/// A second heater behind a heat pump that is asked for cold (pp. 667, 674, 677 and 680, `demand-on-one-of-several-heaters`). The loop of p. 680 passes over the machine alone, so one after the other the second heater finds the whole demand.
/// Without an order Eq. 1026 divides it by the power of those that do not cool. The heat pump gives 9 kW with a COP of 3 and the heater 3 kW.
#[test]
fn a_second_heater_while_the_first_one_cools() {
    let plain = PartLoad { w_aux: 0.0, d_fou0: 1e12, lr: 0.3, ccp: 1.0 };
    let pump = |table| PumpUse { table, part: plain, limits: UseLimits { kind: LimitKind::None, cools: false, amont: 0.0, aval: 0.0 }, duct_fan: 0.0 };
    let rules = Rules::default();
    let shared = SharedCold { pipes: SharedPipes { inside: 0.0, ..net(&[0, 1]).pipes }, pump: Pump::None, pump_power: 0.0 };
    let cooler = Cooler { rooms: vec![shared], with: Some(0), always_connected: false, coils: vec![], constant: Some(9.5), by: ColdBy::Machine(pump(Table::of(Machine::CoolingWater, &[4.0; 25], &[2.5; 25]).unwrap()), None, 0.0) };
    let circuit = CoolingPipes { departure: 7.0, ret: 12.0, rise: 5.0, flow: FlowMode::Continuous, by_return: false, pump: Pump::None, pump_power: 0.0, q_nom: 0.5, q_resid: 0.0, inside: 0.0, u_inside: 0.0, outside: 0.0, u_outside: 0.0, b: 1.0 };
    for in_turn in [true, false] {
        let mut g = generation(vec![SharedNet { pipes: SharedPipes { inside: 0.0, ..net(&[0, 1]).pipes }, ..net(&[]) }], 3000.0);
        g.in_turn = in_turn;
        g.heaters.insert(0, (Heater::Pump(pump(Table::of(Machine::HeatingWater, &[3.0; 25], &[3.0; 25]).unwrap()), None), 9000.0));
        let mut r = Running::new(&rules, Calc::ThC, &g, &[pipes(), pipes()], &[]);
        let mut c = Cooling::new(&rules, &cooler, &[circuit, circuit]);
        let mut given = 0.0;
        // Wh of heat and of cold that are asked, a restart, and by hand what the heat pump and the heater give with an order, and without.
        for (heat, cold, restart, ordered, together) in [
            (2000.0, 2000.0, false, [0.0, 2000.0], [0.0, 2000.0]),
            (4000.0, 2000.0, false, [0.0, 3000.0], [0.0, 3000.0]), // 1000 are missing
            (0.0, 0.0, false, [1000.0, 0.0], [750.0, 250.0]),
            // The last of several that take turns also rests in a restart (p. 670), so nobody gives heat.
            (2000.0, 2000.0, true, [0.0, 0.0], [0.0, 2000.0]),
            (1000.0, 0.0, false, [3000.0, 0.0], [750.0, 250.0]),
        ] {
            let now = if cold > 0.0 { Water { runs: true, q_eff: 0.3, departure: 7.0, ret: 12.0, mod_losses: 1.0, q: cold, ..Default::default() } } else { Water { departure: 26.0, ret: 26.0, ..Default::default() } };
            let rest = Water { departure: 26.0, ret: 26.0, ..Default::default() };
            c.asks = ColdAsked { nets: vec![cooler.rooms[0].hour(&[(circuit, now), (circuit, rest)], 30.0).water], season: true, restart: false };
            let y = r.hour(&Asking { nets: hour_of_heat(heat), season: true, restart, ..Default::default() }, &OUTSIDE, Some(&mut c), &mut []).unwrap();
            let [by_pump, by_heater] = if in_turn { ordered } else { together };
            given += by_pump + by_heater;
            near(y.electricity[0], by_pump / 3.0 + by_heater, 1e-6);
            near(c.used[0], cold / 4.0, 1e-6);
            near(r.year.heat_given, given, 1e-6);
        }
    }
}
