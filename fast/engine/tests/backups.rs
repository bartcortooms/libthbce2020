//! A tank with a second heater: in it, or in a second tank behind it (§9.14.3.2, pp. 1155 to 1163). The values are worked out by hand from the text. `energy.rs` has years.

mod common;
use common::near;
use thbce::pipes::C_W;
use thbce::rules::Rules;
use thbce::tank::*;

fn tank(litres: f64, ua: f64) -> Tank {
    let row = TankRow::Other;
    Tank::new(&TankData { litres, insulation: Insulation::Certified(ua), row, hours: TankHours::Permanent, hysteresis: 2.0, sensor: 1, theta_max: 90.0, setpoint: 55.0, departure: 45.0 }).unwrap()
}
fn heater(zone: usize, power: f64) -> Element {
    Element { hours: TankHours::Permanent, hysteresis: 2.0, sensor: zone, zone, power }
}
/// Wh in the water of both tanks, from 0 °C.
fn content(t: &Tank) -> f64 {
    let of = |t: &Tank| C_W * t.data.litres / 4.0 * t.now.iter().sum::<f64>();
    of(t) + if t.last().data.litres != t.data.litres { of(t.last()) } else { 0.0 }
}

/// 200 L before 100 L, all at 50 °C. 35 L of 50 °C are drawn while 10 °C comes in: 25 L in the first pass, the smallest zone, and 10 L in the second.
#[test]
fn a_draw_from_two_tanks() {
    let rules = Rules::default();
    let mut t = tank(200.0, 3.0).with_second(tank(100.0, 2.0).with_element(heater(1, 1e5)).unwrap()).unwrap();
    assert_eq!(t.passes(), (12, 25.0));
    // Each loses its W/K times 30 K.
    near(t.begin(20.0), 90.0 + 60.0, 1e-9);
    assert_eq!(t.draw(&rules, C_W * 35.0 * 40.0, 3, 0, 45.0, 10.0), 0.0);
    // The first tank: 25 of 50 L are new, then 10 more, and 10 L of 30 °C go one zone up. The second gets 35 L of 50 °C.
    for (x, y) in t.now.iter().zip([(30.0 * 40.0 + 10.0 * 10.0) / 50.0, (50.0 * 40.0 + 30.0 * 10.0) / 50.0, 50.0, 50.0]) {
        near(*x, y, 1e-9);
    }
    assert_eq!(t.last().now, [50.0; 4]);
    // The first heater must bring 200 L to 55 °C and make up for 90 Wh, the second 100 L and 60 Wh.
    let first = t.asked(&rules, 12);
    near(first, C_W * 50.0 * (29.0 + 9.0 + 5.0 + 5.0) + 90.0, 1e-9);
    near(t.end([first, 0.0, 0.0, 0.0]), C_W * 100.0 * 5.0 + 60.0, 1e-9);
    for t in [&t, t.last()] {
        assert!(t.now.iter().all(|x| (x - 55.0).abs() < 1e-9));
    }
    // More than all eight zones hold: 12 passes of 25 L are the end.
    t.begin(20.0);
    let (cold, more) = (55.0 - 45.0, 20_000.0);
    let left = t.draw(&rules, more, 3, 0, 45.0, cold);
    assert!(left > 0.0 && t.drawn <= 300.0 && t.drawn == t.last().drawn);
}

/// What goes in and out of the tanks is what their water gains, in every hour, with each kind of second heater. A boiler may give less than it is asked for.
#[test]
fn the_heat_of_two_heaters_closes() {
    let rules = Rules::default();
    let coil = |zone| Exchanger { zone, height: 0.25, ua: Some(1200.0) };
    let second = |e| tank(110.0, 1.2).with_element(e).unwrap();
    let kinds = [
        tank(200.0, 1.4).with_element(heater(3, 900.0)).unwrap(),
        tank(200.0, 1.4).with_element(heater(3, 0.1)).unwrap().with_boiler(coil(3)).unwrap(),
        tank(200.0, 1.4).with_second(second(heater(1, 900.0))).unwrap(),
        tank(200.0, 1.4).with_second(second(heater(1, 0.1)).clone()).unwrap().with_boiler(coil(1)).unwrap(),
    ];
    for (kind, mut t) in kinds.into_iter().enumerate() {
        let (mut by_second, mut missing) = (0.0, 0.0);
        for h in 0..500 {
            let (before, q) = (content(&t), [0.0, 0.0, 700.0, 2600.0, 0.0, 5200.0, 300.0][h % 7]);
            let lost = t.begin(18.0);
            let left = t.draw(&rules, q, 3, 0, 45.0, 11.0);
            let first = t.asked(&rules, (h % 24) as u8).min(1500.0);
            let mut heat = t.end([first, 0.0, 0.0, 0.0]);
            if let Some(x) = t.backup_asks() {
                assert_eq!((heat, x.litres), (0.0, if kind == 1 { 200.0 } else { 110.0 }));
                heat = x.q.min(1100.0);
                t.backup(heat);
            }
            near(content(&t) - before, first + heat - lost - (q - left), 1e-7);
            (by_second, missing) = (by_second + heat, missing + left);
        }
        println!("second heater {kind}: {by_second} Wh, missing {missing} Wh");
        assert!(by_second > 10_000.0);
    }
}
