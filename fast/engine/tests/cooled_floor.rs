//! The floor that the ground cools: the heat it takes must arrive in the ground, and equal flows must not upset the exchanger.
use thbce::cooled_floor::*;
use thbce::room::{HourBalance, Temperatures};
use thbce::rules::Rules;

fn data(flow_ground: f64) -> CooledFloorData {
    CooledFloorData { supply: 18.0, warmest: 16.0, k_100: 300.0, k_30: 230.0, flow: 0.9, below: 0.1, ua: 800.0, flow_ground, pump: FloorPump::ReducedPressure, power: 26.0, ua_pipes: 3.0 }
}
/// Rooms at `t` °C that 1000 W changes by 2 K.
fn rooms(t: f64) -> HourBalance {
    let all = |x: f64| Temperatures { i_mean: x, s_mean: x, i_end: x, s_end: x, mq_end: x };
    HourBalance { free: all(t), conv: all(0.002), rad: all(0.002) }
}

#[test]
fn the_heat_arrives_in_the_ground() {
    let rules = Rules::default();
    for (t, all) in [(26.5, false), (27.5, false), (45.0, true)] {
        let mut floor = CooledFloor::new(data(1.1)).unwrap();
        let (conv, rad) = floor.cool(&rules, &rooms(t), 26.0, false, 11.0);
        let now = floor.now;
        assert!((conv + rad - now.phi).abs() < 1e-9 && (conv - 0.2 * now.phi).abs() < 1e-9 && now.phi < 0.0);
        // The rooms reach 26 °C, unless that takes more than the floor can give.
        assert_eq!((t + 0.002 * now.phi - 26.0).abs() > 1e-9, all, "{t} {now:?}");
        assert!((now.into - (now.pipes - now.phi / 0.9)).abs() < 1e-6, "{now:?}");
        assert!(now.pump > 0.0 && now.pump <= 26.0 + 1e-9);
    }
}

#[test]
fn it_rests() {
    let rules = Rules::default();
    let mut floor = CooledFloor::new(data(1.1)).unwrap();
    // In the heating season, with warm ground, and in rooms that are cool enough.
    for (t, season, ground) in [(30.0, true, 11.0), (30.0, false, 16.0), (25.9, false, 11.0)] {
        assert_eq!(floor.cool(&rules, &rooms(t), 26.0, season, ground), (0.0, 0.0));
        assert_eq!(floor.now, CooledFloorHour::default());
    }
}

/// Where both flows are the same, a rounding in one of them may not change the exchanger.
#[test]
fn equal_flows() {
    let able = |flow: f64| {
        let mut floor = CooledFloor::new(data(flow)).unwrap();
        floor.cool(&Rules::default(), &rooms(45.0), 26.0, false, 11.0);
        floor.now.able
    };
    let equal = able(0.9);
    for part in [1.0 - 2e-16, 1.0 + 3e-16, 1.0 - 1e-12, 1.0 + 1e-12] {
        assert!((able(0.9 * part) - equal).abs() < 1e-6, "{part}");
    }
}
