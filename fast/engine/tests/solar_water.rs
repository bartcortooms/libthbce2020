//! The solar water heater beside the cases of `solar-water-heater-data` and `solar-loop`, and beside a tank with equal zones.
mod common;
use thbce::climate::Sun;
use thbce::json::Json;
use thbce::rules::Rules;
use thbce::solar::{plane, Masks};
use thbce::solar_water::*;
use thbce::tank::*;

fn cases(name: &str) -> Vec<Json> {
    common::read(&format!("../../spec/vectors/{name}.json")).get("cases").unwrap().arr().unwrap().to_vec()
}
fn n(of: &Json, part: &str, name: &str) -> f64 {
    of.get(part).and_then(|p| p.get(name)).and_then(|x| x.num()).unwrap_or(f64::NAN)
}
fn close(a: f64, b: f64) -> bool {
    (a - b).abs() <= 1e-9 * b.abs().max(1.0)
}

#[test]
fn the_values_of_a_kit() {
    let mut seen = 0;
    for c in cases("solar-water-heater-data") {
        let (eta, a_1) = (n(&c, "expect", "eta_0_saisi"), n(&c, "expect", "a_1_saisi"));
        // The engine has the chosen readings only.
        if eta.is_nan() || c.get("readings").is_some() {
            continue;
        }
        let g = |name| n(&c, "given", name);
        let k = Collectors::of_a_kit(g("A_IdCESI"), g("A_C_star"), g("U_C_star"), g("P_np_IdCESI"), plane(0.0, 45.0));
        assert!(close(k.eta_0, eta) && close(k.a_1, a_1));
        seen += 1;
    }
    assert!(seen > 20, "{seen}");
}

/// The one case of the loop without losses of the pipes, and the heat balance of p. 1168: what the collectors and the pump give is lost or goes to the tank.
#[test]
fn the_loop_of_a_kit() {
    let c = cases("solar-loop").into_iter().find(|c| c.get("id").and_then(|x| x.str()) == Some("collectors-that-lose-nothing")).unwrap();
    let g = |name| n(&c, "given", name);
    let k = Collectors { area: g("A"), eta_0: g("eta_0_saisi"), a_1: g("a_1_saisi"), pump: g("P_np"), plane: plane(0.0, 45.0), masks: Default::default() };
    let (heat, pump) = k.hour(g("I_sr"), g("theta_e"), g("theta_b_moy_ech"), g("theta_max"));
    assert!(close(heat, n(&c, "expect", "Q_sol")) && pump == n(&c, "expect", "P_p"), "{heat}");

    let k = Collectors::of_a_kit(4.0, 2.4, 4.5, 30.0, plane(0.0, 45.0));
    let (heat, pump) = k.hour(700.0, 8.0, 41.0, 90.0);
    let loop_c = 41.0 + heat / 400.0;
    assert!(close(0.75 * 4.0 * 700.0 + 15.0, heat + 4.0 * 3.375 * (loop_c - 8.0)) && pump == 30.0, "{heat}");
    // A rise of 2 K takes 2 × 232 W/K less a half of the 15 W of the pump, so 471.5 Wh for the tank.
    let starts = |sun: f64| k.hour(sun, 8.0, 41.0, 90.0).0;
    let sun = (471.5 + 13.5 * (33.0 + 471.5 / 400.0) - 15.0) / 3.0;
    assert!(starts(sun - 0.01) == 0.0 && (starts(sun + 0.01) - 471.5).abs() < 0.1);
}

fn data(f_aux: f64, exchanger: f64) -> SolarTankData {
    SolarTankData { litres: 300.0, ua: 1.9, f_aux, exchanger, hours: TankHours::Permanent, hysteresis: 2.0, power: 1800.0, theta_max: 62.0, departure: 53.0 }
}

/// Without collectors, the tank is that of a boiler or a heat pump with an element that warms the same part: half of it, with equal zones, or less or more.
#[test]
fn a_tank_with_an_element() {
    let rules = Rules::default();
    for f_aux in [0.5, 0.3, 0.7] {
        let mut solar = SolarWater::new(data(f_aux, 0.0), None).unwrap();
        let of = TankData { litres: 300.0, insulation: Insulation::Certified(1.9), row: TankRow::Other, hours: TankHours::Permanent, hysteresis: 2.0, sensor: 1, theta_max: 62.0, setpoint: 55.0, departure: 53.0 };
        let mut tank = Tank::new(&of).unwrap().with_element(Element { hours: TankHours::Permanent, hysteresis: 2.0, sensor: 3, zone: 3, power: 1800.0 }).unwrap().with_part(f_aux, false).unwrap();
        for h in 0..500u32 {
            let q = [0.0, 2500.0, 0.0, 700.0, 9000.0][(h % 5) as usize];
            let o = solar.hour(&rules, q, 12.0, 23.0, &Sun::default(), 5.0, h as usize + 1, (h % 24) as u8);
            let lost = tank.begin(23.0);
            let left = tank.draw(&rules, q, 3, 0, 53.0, 12.0);
            tank.asked(&rules, (h % 24) as u8);
            let element = tank.end([0.0; 4]);
            assert!(close(o.lost, lost) && close(o.left, left) && close(o.element, element), "{f_aux}, hour {h}");
            assert!(solar.now.iter().zip(&tank.now).all(|(a, b)| close(*a, *b)), "{f_aux}, hour {h}");
        }
    }
}

/// The pump stands still in a tank that is as hot as it may be, whatever part of it the exchanger covers.
#[test]
fn a_full_tank_stops_the_pump() {
    let sun = Sun { i_dn: 900.0, i_di: 100.0, sin_g: 0.8, cos_g: 0.6, sin_p: 0.0, cos_p: 1.0, ..Sun::default() };
    for f_aux in [0.3, 0.4, 0.5, 0.6] {
        for exchanger in [0.0, 0.2, 0.3, 0.55, 0.6] {
            let mut heater = SolarWater::new(data(f_aux, exchanger), Some(Collectors::of_a_kit(4.0, 2.4, 4.5, 30.0, plane(0.0, 45.0)))).unwrap();
            assert!(heater.hour(&Rules::default(), 0.0, 12.0, 23.0, &sun, 25.0, 4000, 12).pump == 30.0);
            heater.now = [62.0; 4];
            assert!(heater.hour(&Rules::default(), 0.0, 12.0, 23.0, &sun, 25.0, 4000, 12).pump == 0.0);
        }
    }
}

/// Collectors that face the south at 45°, with the sun in the south at a height of 30°: cos(15°) of 800 W/m² direct, and of 100 W/m² from the sky (1 + cos 45°) / 2. The ground gives 0.2 (800 · sin 30° + 100) (1 - cos 45°) / 2.
/// A hill of 29° leaves all of it, and one of 31° leaves the sky and the ground. A tree of 31° does that only between its dates, hours 3000 and 5000, which do not count themselves.
#[test]
fn a_hill_before_the_collectors() {
    let (sin_g, cos_g) = 30f64.to_radians().sin_cos();
    let sun = Sun { i_dn: 800.0, i_di: 100.0, gamma: 30f64.to_radians(), sin_g, cos_g, sin_p: 0.0, cos_p: 1.0, ..Sun::default() };
    let given = |masks: Masks, h: usize| {
        let kit = Collectors { masks, ..Collectors::of_a_kit(4.0, 2.4, 4.5, 30.0, plane(0.0, 45.0)) };
        let mut heater = SolarWater::new(data(0.5, 0.5), Some(kit)).unwrap();
        // So cold that the pump runs without direct sun too.
        heater.now = [10.0; 4];
        heater.hour(&Rules::default(), 0.0, 10.0, 23.0, &sun, 25.0, h, 12).from_sun
    };
    let half = |cos: f64| 0.5 * (1.0 + cos);
    let cos45 = 45f64.to_radians().cos();
    let (sky, direct) = (100.0 * half(cos45) + 0.2 * 500.0 * half(-cos45), 800.0 * 15f64.to_radians().cos());
    let kit = Collectors::of_a_kit(4.0, 2.4, 4.5, 30.0, plane(0.0, 45.0));
    let of = |w: f64| kit.hour(w, 25.0, 10.0, 62.0).0;
    let hill = |height: f64| Masks { horizon: Some(vec![height; 36]), ..Masks::default() };
    let tree = Masks { leaves: vec![(3000.0, 5000.0, vec![31.0; 36])], ..Masks::default() };
    assert!(of(sky) > 0.0);
    for (masks, h, w) in [(Masks::default(), 4000, sky + direct), (hill(29.0), 4000, sky + direct), (hill(31.0), 4000, sky), (tree.clone(), 4000, sky), (tree.clone(), 6000, sky + direct)] {
        assert!(close(given(masks, h), of(w)), "{h}");
    }
    // The first hour of the year is 1.
    for (h, w) in [(3000, sky + direct), (3001, sky), (4999, sky), (5000, sky + direct)] {
        assert!(close(given(tree.clone(), h), of(w)), "{h}");
    }
}
