//! Several networks beside each other between a generation and its groups (pp. 588, 603 and 626), and the water of the generation while one group rests, with values worked out by hand. `energy.rs` and `summers.rs` have years.

mod common;
use common::near;
use thbce::generation::*;
use thbce::flat_building_dh::SharedPipes;
use thbce::pipes::*;
use thbce::plant::Place;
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
        let mut r = Running::new(rules, Calc::ThC, true, &g, &[pipes(), pipes()], &[]);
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
        let mut r = Running::new(rules, Calc::ThC, true, &g, &[pipes(), pipes()], &[]);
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
