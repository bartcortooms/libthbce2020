//! Rule `AIR_DENSITY_WITHOUT_HUMIDITY` against numbers worked out by hand. The specification does not have this rule.

mod common;
use common::*;
use thbce::{air::*, air_systems::aired, climate::{Air, Climate}, rules::Rules, schedule::{Schedule, Slot}, year::{BbioPlant, Plant}};

fn near(a: f64, b: f64, tol: f64) {
    assert!((a - b).abs() <= tol, "{a} and not {b}");
}

fn closest() -> Rules {
    let mut r = Rules::default();
    r.set("AIR_DENSITY_WITHOUT_HUMIDITY", "closest").unwrap();
    r
}

/// 1.01 / (1 + 0.01 · 28.976 / 18): what 10 g of water in a kilogram do.
const FACTOR: f64 = 1.01 / 1.0160977777777778;

#[test]
fn the_density() {
    // 1.2 · 292 = 350.4, and 350.4 / 292 at 19 °C.
    near(density(true, 19.0, 0.01), 1.2, 1e-12);
    near(density(true, 19.0, 0.0), 1.2, 1e-12);
    near(density(false, 19.0, 0.01), 1.2 * FACTOR, 1e-12);
    assert!(dry_air(&closest()) && !dry_air(&Rules::default()));
    // Air that a unit blows in: 1.2 · 293 = 351.6, and 351.6 / 293 at 20 °C, also if it is moist. By the text it keeps the density of the rooms.
    let mut r = Rules::default();
    near(supply_density(&r, false, 19.0, 0.01), 1.2 * FACTOR, 1e-12);
    near(supply_density(&closest(), true, 19.0, 0.01), 1.2, 1e-12);
    r.set("SUPPLY_AIR_DENSITY_AT_20C", "closest").unwrap();
    near(supply_density(&r, false, 20.0, 0.01), 1.2, 1e-12);
    near(supply_density(&r, true, 27.0, 0.0), 351.6 / 300.0, 1e-12);
    // 360 m³/h that people let in by opening windows, at 19 °C: 0.1 m³/s.
    let outdoors = Air { t_e: 19.0, we: 0.01, ..Default::default() };
    near(aired(true, 360.0, &outdoors), 0.12, 1e-12);
    near(aired(false, 360.0, &outdoors), 0.12 * FACTOR, 1e-12);
    // The Bbio, from -2 °C to 19 °C: half way, 8.5 °C, it blows in 350.4 / 281.5 kg/m³ and draws out 1.2.
    let (t, into, out) = bbio_ventilation(true, -2.0, 0.003, 360.0, 180.0, 19.0, 0.01);
    near(t, 8.5, 1e-12);
    near(into, 35.04 / 281.5, 1e-12);
    near(out, -0.06, 1e-12);
}

/// The ventilation of the Bbio in uses from 3 on, 360 m³/h in an occupied hour: at 19 °C it blows in and draws out 0.12 kg/s with the rule, and by the text the part of that without the moisture.
#[test]
fn the_ventilation_of_an_office_in_the_bbio() {
    let outdoors = Air { t_e: 19.0, we: 0.01, ..Default::default() };
    let climate = Climate { air: vec![outdoors], sun: vec![], theta_rm: vec![], adaptive: vec![], theta_base_ext: -9.5 };
    let schedule = Schedule { slots: vec![Slot { i_vent: 1.0, ..Default::default() }], nb_h_occ_ref: 1.0, other_rooms: vec![], mobility: vec![] };
    for (rules, factor) in [(closest(), 1.0), (Rules::default(), FACTOR)] {
        let m = BbioPlant::by_hours(&rules, &climate, &schedule, (0.0, 360.0)).air(0, 19.0, 0.01, false);
        near(m.q_souffle, 0.12 * factor, 1e-12);
        near(m.q_repris, -0.12 * factor, 1e-12);
    }
}

/// Without wind and with the same air on both sides only the ventilation moves the pressure: 0.06 kg/s leave through the leaks, ρ · K · p^(2/3). So p goes with ρ^(-3/2).
#[test]
fn the_balance_of_air() {
    let r = Rules::default();
    let b = AirBalance::new(&r, zone_wind_leaks(2.5, 0.3, 0.5, 100.0, 100.0), Inlets { self_regulating: false, m: 0.0, m_prime: 0.0, dp_1: 0.0, dp_2: 0.0, r: 1.0 }, 100.0, 0.3, 2.5).unwrap();
    let [moist, dry] = [false, true].map(|dry| b.with_dry_air(dry).solve(19.0, 0.01, 0.0, 19.0, 0.01, 0.06, 1.0));
    near(moist.q_m_def, -0.06, 1e-10);
    near(dry.q_m_def, -0.06, 1e-10);
    near(dry.p_ib / moist.p_ib, FACTOR.powf(1.5), 1e-8);
    // The balance of water keeps the air with its moisture.
    near(moist.rho_int, 1.2 * FACTOR, 1e-12);
    near(dry.rho_int, 1.2 * FACTOR, 1e-12);
    // A zone of two such groups has the same pressure.
    let (mut flows, mut hall) = (Vec::new(), Vec::new());
    let b = b.with_dry_air(true);
    zone_air_balance(&[(&b, 19.0, 0.01, 0.06, None), (&b, 19.0, 0.01, 0.06, None)], 19.0, 0.01, 0.0, 1.0, &mut flows, &mut hall);
    near(flows[1].p_ib, dry.p_ib, 1e-8);
}

/// Moist air is lighter, so without its moisture more kilograms pass through the rooms and they need more heat: less than 1 % more, as the factor is 0.994 at 10 g/kg.
#[test]
fn more_heat_for_a_house() {
    let heat = |r: &[[f64; 3]; 12]| r.iter().map(|m| m[0]).sum::<f64>();
    let (mut a, mut b) = (engine(Rules::default()), engine(closest()));
    let h = house("invented-bbio");
    let bbio = heat(&b.bbio(&h.shell).unwrap().rooms.months) / heat(&a.bbio(&h.shell).unwrap().rooms.months);
    let h = house("invented-element");
    let cep = heat(&b.cep(&h).unwrap().rooms.months) / heat(&a.cep(&h).unwrap().rooms.months);
    let h = house("invented-panels");
    let dh = b.dh(&h).unwrap().rooms.dh - a.dh(&h).unwrap().rooms.dh;
    println!("heat x {bbio} in the Bbio and x {cep} in the Cep, DH {dh:+}");
    assert!(bbio > 1.0 && bbio < 1.01 && cep > 1.0 && cep < 1.01 && dh != 0.0);
}
