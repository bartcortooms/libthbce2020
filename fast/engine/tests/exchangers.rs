//! The exchanger of a balanced unit in frost and behind air that water cools, with values worked out by hand: Eqs. 476 to 514 (pp. 375 to 380), and the rules `EVAPORATION_AS_PRINTED`, `EXCHANGER_RUNS_IN_FROST`, `EXCHANGER_WITHOUT_BYPASS_STAYS_ON` and `DUCTS_LEAK_IN_EXTRA_VENTILATION`. `energy.rs` and `summers.rs` have a year.

mod common;
use common::near;
use thbce::air_systems::*;
use thbce::balanced::Balanced;
use thbce::climate::Air;
use thbce::rules::Rules;
use thbce::year::Moved;

fn with(rule: &str) -> Rules {
    let mut r = Rules::default();
    r.set(rule, "closest").unwrap();
    r
}

/// 1386.4491 m³/h go out and come in, through two fans of 100 W whose heat counts for 80 and an exchanger of 0.8. Water evaporates in the stale air.
/// - Rooms of 26 °C and 10 g/kg, 30 °C outdoors. By the text the stale air takes 0.8 of what it can, and by the rule all up to 0.8 of saturated air.
/// - Rooms of 25 °C and 16.5 g/kg, 28 °C outdoors. The air has more than that limit, 16.36 g/kg: by the text nothing changes, and by the rule it gets drier and warmer. The pump gets nothing.
#[test]
fn water_in_the_stale_air_before_the_exchanger() {
    let side = Side { flows: [1386.4491; 2], ..Side::default() };
    let served = Served { group: 0, extract: side, supply: side, h_extract: 0.0, h_supply: 0.0, rho: 1.2, most: 1386.4491, blown: 0.0, heats: false, cools: false };
    let exchanger = AirExchanger { efficiency: 0.8, coldest: 0.0, coil: false, bypass: None };
    let treatment = Treatment { water: Some(WaterCooler { direct: false, base: 23.0, widths: [0.0; 2] }), ..Treatment::default() };
    let unit = Unit { fans: [[100.0; 2]; 2], fans_extra: [0.0; 2], b_et: 0.0, exchanger, treatment };
    for (rule, theta_i, omega, outdoors, supplied, pump) in [
        (false, 26.0, 0.010, 30.0, 22.0160, 1.952), (true, 26.0, 0.010, 30.0, 12.4418, 5.619),
        (false, 25.0, 0.0165, 28.0, 25.9121, 0.0), (true, 25.0, 0.0165, 28.0, 26.1986, 0.0),
    ] {
        let rules = if rule { with("EVAPORATION_AS_PRINTED") } else { Rules::default() };
        let rooms = [Before { theta_i, omega, operative: theta_i, cooling_season: true, cooled: false, cools: false, restarts: false, dry: false }];
        let air = Air { t_e: outdoors, we: 0.01, theta_cw: 15.0, t_sky: 10.0, wind: 0.0 };
        let mut moved = [Moved::default()];
        let y = AirSystem { groups: vec![served], extra: None, unit: Some(unit), handler: None }.hour(&rules, &air, 12, true, false, &rooms, &mut moved);
        println!("evaporation, rule {rule}: {} {}", moved[0].t_souffle, y.pump);
        assert!((moved[0].t_souffle - supplied).abs() < 1e-4 && (y.pump - pump).abs() < 1e-3);
    }
}

/// Stale air of 20 °C may leave the exchanger of 0.8 at 5 °C or more, so the fresh air needs 20 - 15 / 0.8 = 1.25 °C (Eq. 506). Of -5 °C it passes the exchanger without heat (Eq. 509), in every season, and with the rule it comes in at -5 + 0.8 · 25 = 15 °C.
/// A coil warms it to 1.25 °C in the heating season, and it comes in at 16.25 °C. In another season the coil rests and the exchanger stops, also with the rule.
#[test]
fn frost_in_an_exchanger() {
    let (text, rule) = (Rules::default(), with("EXCHANGER_RUNS_IN_FROST"));
    let air = |rules: &Rules, coil: bool, fresh: f64, heating: bool| AirExchanger { efficiency: 0.8, coldest: 5.0, coil, bypass: None }.hour(rules, (20.0, 20.0, 0.1), (fresh, 0.1), heating, false, false).fresh;
    for heating in [true, false] {
        near(air(&text, false, -5.0, heating), -5.0, 1e-12);
        near(air(&rule, false, -5.0, heating), 15.0, 1e-12);
        near(air(&text, false, 1.3, heating), 16.26, 1e-12);
        for rules in [&text, &rule] {
            near(air(rules, true, -5.0, heating), if heating { 16.25 } else { -5.0 }, 1e-12);
        }
    }
    // The unit of one home, without fans and ducts.
    let home = |rules: &Rules, heating: bool| {
        let mut unit = Balanced { supply: [100.0; 2], extract: [-100.0; 2], h_supply: 0.0, h_extract: 0.0, fan_supply: 0.0, fan_extract: 0.0, efficiency: 0.8, power: 0.0, coldest: 5.0, bypass: None, b_et: 0.0, rho: 1.2 };
        unit.hour(rules, -5.0, 0.002, 20.0, 0.007, heating).moved.t_souffle
    };
    for heating in [true, false] {
        near(home(&text, heating), -5.0, 1e-12);
        near(home(&rule, heating), 15.0, 1e-12);
    }
}

/// The same coil in a unit without fans, for 0.12 kg/s of fresh air at -5 °C, and one behind it that warms the air to 18 °C. The heat of each stands apart (Eq. 939, p. 615):
/// 1006 · 0.12 · (1.25 + 5) = 754.5 Wh against frost, and 1006 · 0.12 · (18 - 16.25) = 211.26 Wh behind the exchanger.
#[test]
fn the_heat_of_two_coils() {
    let side = Side { flows: [360.0; 2], ..Side::default() };
    let served = Served { group: 0, extract: side, supply: side, h_extract: 0.0, h_supply: 0.0, rho: 1.2, most: 360.0, blown: 0.0, heats: false, cools: false };
    let exchanger = AirExchanger { efficiency: 0.8, coldest: 5.0, coil: true, bypass: None };
    let treatment = Treatment { warm: Some(WarmCoil { below: 15.0, to: 18.0 }), ..Treatment::default() };
    let unit = Unit { fans: [[0.0; 2]; 2], fans_extra: [0.0; 2], b_et: 0.0, exchanger, treatment };
    let rooms = [Before { theta_i: 20.0, omega: 0.007, operative: 20.0, cooling_season: false, cooled: false, cools: false, restarts: false, dry: false }];
    let air = Air { t_e: -5.0, we: 0.002, theta_cw: 10.0, t_sky: -10.0, wind: 0.0 };
    let y = AirSystem { groups: vec![served], extra: None, unit: Some(unit), handler: None }.hour(&Rules::default(), &air, 12, true, true, &rooms, &mut [Moved::default()]);
    for (a, b) in y.heat.into_iter().zip([754.5, 211.26, 0.0]) {
        near(a, b, 1e-9);
    }
}

/// A night with stronger ventilation, 800 m³/h each way, and nobody there, in rooms of 25 °C with 15 °C outdoors. Two fans of 150 W, whose heat counts for 120, and an exchanger of 0.8 with 20 W.
/// - By the text nothing leaks, as the usual flow is 0, and the air passes the exchanger: 800 · 1.2 / 3600 = 0.26667 kg/s come in at 15 + 120 / (1006 · 0.26667) = 15.4473 °C.
/// - The exchanger stays on: 800 · 1.179866 / 3600 kg/s are 25.4550 °C behind their fan, so 15 + 0.8 · 10.4550 + 0.4473 = 23.8113 °C.
/// - The ducts leak 386.4491 m³/h each: 0.395483 kg/s, and 15.3016 °C. With both rules 25.3068 °C behind the fan, and 23.5470 °C.
///
/// A bypass takes the first rule away. No coil works in such an hour, and the exchanger does not stop: fresh air of -20 °C with the limit at 5 °C.
#[test]
fn stronger_ventilation_at_night() {
    let terminal = [Terminal::other(1000.0, 0.0, 1.0, 1.0, 800.0, 40.0).unwrap()];
    let leak = thbce::ventilation::duct_class("default").unwrap();
    let side = Side::new(&terminal, Building::Other, leak, Some(1.0), false).unwrap();
    let served = Served { group: 0, extract: side, supply: side, h_extract: 0.0, h_supply: 0.0, rho: 1.2, most: 1000.0, blown: 0.0, heats: false, cools: false };
    let extra = Extra::new(2, [[22.0, 6.0, 24.0, 21.0, 2.0, 10.0]; 2]).unwrap();
    for (stays, leaks, bypass, flow, supplied, past) in [
        (false, false, false, 800.0, 15.4473, true), (true, false, false, 800.0, 23.8113, false), (false, true, false, 1186.4491, 15.3016, true), (true, true, false, 1186.4491, 23.5470, false), (true, true, true, 1186.4491, 15.3016, true),
    ] {
        let mut rules = Rules::default();
        if stays {
            rules.set("EXCHANGER_WITHOUT_BYPASS_STAYS_ON", "closest").unwrap();
        }
        let exchanger = AirExchanger { efficiency: 0.8, coldest: 0.0, coil: false, bypass: bypass.then_some([12.0, 24.0, 12.0, 22.0]) };
        let unit = Unit { fans: [[0.0; 2], [100.0; 2]], fans_extra: [150.0; 2], b_et: 0.0, exchanger, treatment: Treatment::default() };
        let mut system = AirSystem { groups: vec![served], extra: Some(extra), unit: Some(unit), handler: None };
        if leaks {
            system.leak_when_faster();
        }
        let rooms = [Before { theta_i: 25.0, omega: 0.009, operative: 25.0, cooling_season: true, cooled: false, cools: false, restarts: false, dry: false }];
        let air = Air { t_e: 15.0, we: 0.008, theta_cw: 15.0, t_sky: 10.0, wind: 0.0 };
        let mut moved = [Moved::default()];
        let y = system.hour(&rules, &air, 23, false, false, &rooms, &mut moved);
        assert!(y.extra && y.past == past);
        assert!((system.groups[0].extract.hour(false, true).1 - flow).abs() < 1e-4);
        assert!((moved[0].t_souffle - supplied).abs() < 1e-4, "{} {supplied}", moved[0].t_souffle);
    }
    let cold = AirExchanger { efficiency: 0.8, coldest: 5.0, coil: true, bypass: None }.hour(&with("EXCHANGER_WITHOUT_BYPASS_STAYS_ON"), (20.0, 20.0, 0.1), (-20.0, 0.1), true, true, false);
    near(cold.fresh, 12.0, 1e-12);
    near(cold.warmed, -20.0, 1e-12);
}

/// Two sets of ducts in one group of 20 °C, 0 °C outdoors and around them, each with 50 m³/h on both sides. The first loses 10 W/K on each side and is tight. The second loses no heat and draws in, or lets out, 10 m³/h outdoors (Eqs. 469, 470, 472 and 562). The exchanger of 0.8 and the fans add nothing else.
/// - The first keeps exp(-10 / (1006 · 1.2 · 50 / 3600)) = 0.550779 of the difference, so its stale air is 11.0156 °C. That of the second is 50 · 20 / 60 = 16.6667 °C. By 50 and 60 m³/h they are 14.0980 °C in the unit, and the fresh air is 11.2784 °C.
/// - It enters at 6.2119 and at 11.2784 °C. By the weight of each in air of those temperatures that is 8.7224 °C.
///
/// As one duct of 10 W/K and 10 m³/h they would bring air of 8.4577 °C.
#[test]
fn two_sets_of_ducts_in_one_group() {
    let side = |leak: f64| Side { flows: [50.0; 2], leaks: [leak; 2], leak, ..Side::default() };
    let set = |h: f64, leak: f64| Served { group: 0, extract: side(leak), supply: side(leak), h_extract: h, h_supply: h, rho: 1.2, most: 50.0, blown: 0.0, heats: false, cools: false };
    let one = Served { extract: Side { flows: [100.0; 2], ..side(10.0) }, supply: Side { flows: [100.0; 2], ..side(10.0) }, ..set(10.0, 10.0) };
    let unit = Unit { fans: [[0.0; 2]; 2], fans_extra: [0.0; 2], b_et: 1.0, exchanger: AirExchanger { efficiency: 0.8, coldest: -10.0, coil: false, bypass: None }, treatment: Treatment::default() };
    let rooms = [Before { theta_i: 20.0, omega: 0.0, operative: 20.0, cooling_season: false, cooled: false, cools: false, restarts: false, dry: false }];
    let air = Air { t_e: 0.0, we: 0.0, theta_cw: 10.0, t_sky: -10.0, wind: 0.0 };
    for (groups, enters) in [(vec![set(10.0, 0.0), set(0.0, 10.0)], 8.722371265925084), (vec![one], 8.457699458388792)] {
        let mut moved = [Moved::default()];
        AirSystem { groups, extra: None, unit: Some(unit), handler: None }.hour(&Rules::default(), &air, 12, true, true, &rooms, &mut moved);
        near(moved[0].t_souffle, enters, 1e-9);
    }
}
