//! The ground below a heat pump beside the cases of its components in the specification.
mod common;
use thbce::ground::*;
use thbce::json::Json;

/// The cases of a component that follow the chosen readings.
fn cases(name: &str) -> Vec<Json> {
    let all = common::read(&format!("../../spec/vectors/{name}.json"));
    all.get("cases").unwrap().arr().unwrap().iter().filter(|c| c.get("expect").is_some() && c.get("readings").is_none()).cloned().collect()
}
/// A number, or the only one in a list.
fn n(c: &Json, part: &str, name: &str) -> f64 {
    let x = c.get(part).and_then(|p| p.get(name));
    x.and_then(|x| x.num().or_else(|| x.arr().filter(|a| a.len() == 1).and_then(|a| a[0].num()))).unwrap_or(f64::NAN)
}
fn w<'a>(c: &'a Json, name: &str) -> &'a str {
    c.get("given").unwrap().get(name).and_then(|x| x.str()).unwrap_or("")
}
fn close(a: f64, b: f64) -> bool {
    (a - b).abs() <= 1e-9 * b.abs().max(1.0)
}
const WATER: GroundPipes = GroundPipes::Water { cooling: 5.0, pump: GroundPump::OnDemand, power: 50.0 };
/// Puts `taken` Wh of the hour before into the memory of the ground.
fn after(mut g: Ground, taken: f64) -> Ground {
    g.end(&GroundLoad { taken, ..Default::default() }, true, 0.0);
    g
}

#[test]
fn the_ground_of_a_month() {
    let mut seen = 0;
    for c in cases("ground-temperature-of-the-month") {
        let g = |name| n(&c, "given", name);
        // The other cases are refusals, such as a month 0. The engine only asks for the twelve months.
        if n(&c, "expect", "theta_b").is_nan() {
            continue;
        }
        let Ok(ground) = Ground::new(WATER, g("theta_min_source"), g("theta_max_source"), g("id_mois_mini"), 0.1, 100.0) else { continue };
        assert!(close(ground.source(g("IMOIS") as usize).unwrap(), n(&c, "expect", "theta_b")));
        seen += 1;
    }
    println!("{seen} months");
    assert!(seen > 10, "{seen}");
}

#[test]
fn the_temperature_for_the_machine() {
    let mut seen = [0, 0];
    for (k, name) in ["heat-pump-water-source", "heat-pump-soil-source"].into_iter().enumerate() {
        for c in cases(name) {
            let g = |name| n(&c, "given", name);
            let (into, expected) = (g("phi_rejet_gnr_previous"), n(&c, "expect", "theta_amont"));
            // One machine that only heats.
            if k == 0 && w(&c, "source") != "probes" || !(into <= 0.0) || expected.is_nan() {
                continue;
            }
            let pipes = if k == 0 { GroundPipes::Water { cooling: g("delta_theta_Evap_CH"), pump: GroundPump::OnDemand, power: 0.0 } } else { GroundPipes::Refrigerant };
            let ground = after(Ground::new(pipes, g("theta_b"), g("theta_b"), 1.0, g("R_b"), g("L")).unwrap(), -into);
            let Ok(found) = ground.source(6) else { continue };
            assert!(close(found, expected), "{name}: {found} {expected}");
            seen[k] += 1;
        }
    }
    println!("{seen:?} temperatures");
    assert!(seen[0] > 3 && seen[1] > 3, "{seen:?}");
}

#[test]
fn the_pump() {
    let mut seen = 0;
    for c in cases("heat-pump-source-pumps") {
        let g = |name| n(&c, "given", name);
        let (load, expected) = (g("tau_charge_gnr"), n(&c, "expect", "W_aux_am"));
        if w(&c, "source") != "probes" || load.is_nan() || expected.is_nan() {
            continue;
        }
        let pump = if w(&c, "id_gest_captage") == "permanent" { GroundPump::Permanent } else if w(&c, "id_gest_pompe_captage_cont_var") == "on-off" { GroundPump::OnDemand } else { GroundPump::Variable };
        let mut ground = Ground::new(GroundPipes::Water { cooling: 5.0, pump, power: g("P_pompes_captage") }, 8.0, 12.0, 2.0, 0.1, 100.0).unwrap();
        let (heating, water, _) = ground.end(&GroundLoad { free: 1.0, heating: load, ..Default::default() }, true, 0.0);
        assert!(close(heating + water, expected), "{heating} {water} {expected}");
        seen += 1;
    }
    println!("{seen} pumps");
    assert!(seen > 3, "{seen}");
}

#[test]
fn the_pump_by_use() {
    // Hot water for a quarter of the hour, then the heating at a third of what is left: Eq. 1055 gives half to each.
    let mut ground = Ground::new(WATER, 8.0, 12.0, 2.0, 0.1, 100.0).unwrap();
    assert_eq!(ground.end(&GroundLoad { water: 0.25, free: 0.75, heating: 1.0 / 3.0, ..Default::default() }, true, 0.0), (25.0, 25.0, 0.0));
    let mut always = Ground::new(GroundPipes::Water { cooling: 5.0, pump: GroundPump::Permanent, power: 50.0 }, 8.0, 12.0, 2.0, 0.1, 100.0).unwrap();
    assert_eq!((always.end(&GroundLoad::default(), true, 0.0), always.end(&GroundLoad::default(), false, 0.0)), ((50.0, 0.0, 0.0), (0.0, 50.0, 0.0)));
    // A machine for the rooms alone has no use for it outside the season.
    let rooms_only = GroundLoad { rooms_only: true, ..Default::default() };
    assert_eq!((always.end(&rooms_only, true, 0.0), always.end(&rooms_only, false, 0.0)), ((50.0, 0.0, 0.0), (0.0, 0.0, 0.0)));
}
