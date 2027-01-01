//! Several equal tanks in a generation, `Nb_assembl` (pp. 1153, 1159 and 1163), by hand. `energy.rs` has a year.

mod common;
use common::near;
use thbce::generation::*;
use thbce::heat_pump::*;
use thbce::pipes::C_W;
use thbce::plant::{Place, PumpUse};
use thbce::rules::Rules;
use thbce::seasons::Calc;
use thbce::tank::*;

const AT_NOON: Outside = Outside { theta_e: 7.0, theta_cw: 10.0, hleg_deb: 12 };

/// An hour of `tanks` tanks of 100 L and 2 W/K, at 50 °C in air of 23 °C, which are asked for so many litres 40 K warmer than the cold water. Electricity, the loss of all, and what was given, Wh.
fn hour(tanks: f64, litres: f64, heater: impl Fn(Tank) -> WaterBy) -> [f64; 3] {
    let rules = Rules::default();
    let tank = Tank::new(&TankData { litres: 100.0, insulation: Insulation::Certified(2.0), row: TankRow::Other, hours: TankHours::Permanent, hysteresis: 2.0, sensor: 1, theta_max: 90.0, setpoint: 55.0, departure: 45.0 }).unwrap();
    let pipes = Loop { groups: vec![0], kind: LoopKind::None, u: 0.0, inside: 0.0, outside: 0.0, b: 1.0, pump: 0.0, stops: false, own_heater: false, modules: None };
    let g = Generation { place: Place::Inside, heat: None, water: Some((vec![pipes], heater(tank))), tanks, machines_for_a_tank: 1.0, warms: 1.0, plate: None, buffer: None, in_turn: true, heaters: vec![] };
    let mut run = Running::new(&rules, Calc::ThC, true, &g, &[], &[45.0]);
    let y = run.hour(&Asking { water: vec![(C_W * litres * 40.0, true)], ..Default::default() }, &AT_NOON, None, &mut []).unwrap();
    [y.electricity[1], y.inside, run.year.water_given]
}

/// 60 L from three tanks are 20 L from each. Its element brings 100 L from 50 to 55 °C, and makes up for the 20 L and for 2 W/K · 27 K.
#[test]
fn an_hour_of_three_tanks() {
    let strong = |t| WaterBy::Element(t, 1e5);
    let y = hour(3.0, 60.0, strong);
    near(y[0], 3.0 * (C_W * (100.0 * 5.0 + 20.0 * 40.0) + 54.0), 1e-9);
    near(y[1], 3.0 * 54.0, 1e-12);
    near(y[2], C_W * 2400.0, 1e-12);
    // The power is that of each element, and a tank that is empty leaves its part: four passes of 25 L at 50 °C are all that 100 L can give.
    near(hour(3.0, 60.0, |t| WaterBy::Element(t, 500.0))[0], 1500.0, 1e-12);
    near(hour(3.0, 360.0, strong)[2], 3.0 * C_W * 100.0 * 40.0, 1e-9);
}

/// With a heat pump for each tank n of them with n times the demand are n times one.
#[test]
fn tanks_with_a_heat_pump_each() {
    let pump = |t| {
        let table = performance_table(Machine::HotWater, &Known::Declared { cop: 2.7, pabs: 1.6 }).unwrap();
        let part = part_load(table.pabs_pivot, RestShare::Known(0.0, Proof::Certified), Compressor::OnOff, None).unwrap();
        WaterBy::OwnPump(t, Exchanger { zone: 1, height: 0.5, ua: Some(600.0) }, PumpUse { table, part, limits: UseLimits { kind: LimitKind::None, cools: false, amont: 0.0, aval: 0.0 }, duct_fan: 0.0 }, None)
    };
    let [one, four] = [hour(1.0, 15.0, pump), hour(4.0, 60.0, pump)];
    assert!(one[0] > 100.0);
    for (x, y) in four.iter().zip(one) {
        near(*x, 4.0 * y, 1e-12);
    }
}
