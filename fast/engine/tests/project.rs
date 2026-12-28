//! Wrong input is refused with its reason, a recalculation equals a fresh one, and the equipment of ordinary
//! houses for which no known year exists at least runs and keeps its heat.

mod common;
use thbce::{api::Session, json};

fn text(p: &str) -> String {
    std::fs::read_to_string(format!("{}/{p}", env!("CARGO_MANIFEST_DIR"))).unwrap()
}
fn session() -> Session {
    let mut s = Session::default();
    s.timetables(&text("../../spec/year/scenarios.json")).unwrap();
    s.weather(false, "invented").unwrap();
    s.weather(true, "invented").unwrap();
    s
}
fn with(p: &str, from: &str, to: &str) -> String {
    let flat = |s: &str| s.split_whitespace().collect::<Vec<_>>().join(" ");
    let (p, from) = (flat(p), flat(from));
    assert!(p.contains(&from), "not in the project: {from}");
    p.replacen(&from, to, 1)
}

#[test]
fn wrong_input_is_refused() {
    let p = text("examples/invented-panels.json");
    let mut s = session();
    for (from, to, why) in [
        ("\"altitude\":", "\"altitud\":", "altitude is missing"),
        ("\"zone\": \"H1", "\"zone\": \"H9", "climate zone"),
        ("\"facing\": \"south\"", "\"facing\": \"southish\"", "not supported"),
        ("\"living_area\":", "\"ceiling_fans\": 2, \"living_area\":", "ceiling_fans is not known here"),
        ("\"airtightness\":", "\"airtightness\": -1, \"x\":", "must lie between"),
        ("\"generator\": \"electric\"", "\"generator\": \"wood_stove\"", "not supported"),
        ("\"kind\": \"extract\"", "\"kind\": \"balanced\"", "not covered"),
    ] {
        let e = s.calculate(&with(&p, from, to), true).expect_err(to);
        assert!(e.contains(why), "{to}: {e}");
    }
    for bad in ["", "{", "{}", "[1,2]", "{\"site\":{}}", "nul", "{\"a\":1}x"] {
        assert!(s.calculate(bad, true).is_err(), "{bad}");
    }
    assert!(s.weather(false, "a,b\n1,2").is_err());
    assert!(s.rule("no.such=thing").is_err());
}

#[test]
fn a_change_gives_what_a_fresh_start_gives() {
    let p = text("examples/invented-heat-pump.json");
    let mut s = session();
    let first = s.calculate(&p, true).unwrap();
    let steps = [("\"u\": 0.2", "\"u\": 0.23"), ("\"facing\": \"south\"", "\"facing\": 20.0"), ("\"width\": 4.0", "\"width\": 4.3"), ("\"opens\": 0.4", "\"opens\": 0.3"), ("\"litres\": 200", "\"litres\": 240"), ("\"altitude\": 100", "\"altitude\": 450")];
    let mut now = p.split_whitespace().collect::<Vec<_>>().join(" ");
    for (a, b) in steps {
        if !now.contains(a) {
            println!("not in this example: {a}");
            continue;
        }
        now = with(&now, a, b);
        assert_eq!(s.calculate(&now, true).unwrap(), session().calculate(&now, true).unwrap(), "{b}");
    }
    assert_eq!(s.calculate(&p, true).unwrap(), first);
    s.rule("window-opening.start-of-opening=one-degree").unwrap();
    assert_ne!(s.calculate(&p, true).unwrap(), first);
    s.rule("window-opening.start-of-opening=two-degrees").unwrap();
    assert_eq!(s.calculate(&p, true).unwrap(), first);
}

const RADIATORS: &str = r#""emitters": [{"kind": "radiator", "class": "B3", "control": "certified", "variation": 0.4, "room_height": 2.5}],
  "departure": 55, "return": 45, "drop": 10, "flow": "variable", "least_flow": 0.05, "pump": "constant_pressure", "pump_power": 30,
  "design_flow": 0.5, "inside": 40, "inside_loss": 0.25, "follows": "outdoors", "lowest_departure": 25, "lowest_from": 16"#;

#[test]
fn boilers_run_and_keep_their_heat() {
    let mut p = json::parse(&text("examples/invented-panels.json")).unwrap();
    let boiler = format!(
        r#"[{{"generator": "boiler", "place": "inside", "type": "condensing", "fuel": "natural_gas", "kw": 24, "kw_part": 7.2,
        "efficiency": {{"percent": 97, "proof": "certified"}}, "efficiency_part": {{"percent": 98, "proof": "certified"}}, "flue": "fan", "networks": [{{{RADIATORS}}}]}}]"#
    );
    let tail = r#""pipes": {"water": 53, "diameter": 0.013, "inside": 8}, "taps": {"ordinary": 1, "bath": "standard"}}"#;
    let direct = format!(r#"{{"heater": "boiler_direct", "water": 55, {tail}"#);
    let tank = format!(r#"{{"heater": "boiler_tank", "place": "inside", "tank": {{"litres": 120, "loss": "certified", "ua": 1.4, "sensor": 2, "highest": 85}}, "exchanger": {{"zone": 1, "height": 0.35}}, {tail}"#);
    for water in [direct, tank] {
        set(&mut p, "heating", json::parse(&boiler).unwrap());
        set(&mut p, "hot_water", json::parse(&water).unwrap());
        let house = thbce::project::read(&p).unwrap();
        let mut e = common::engine(Default::default());
        let c = e.cep(&house).unwrap();
        let n = e.energy(&house, &c, 0.0).unwrap();
        println!("{n:?}\n{:?}", c.counts);
        let a = house.shell.area;
        assert!((c.counts.heat_given / c.counts.heat_asked - 1.0).abs() < 0.01);
        assert!((c.counts.water_given / c.counts.water_asked - 1.0).abs() < 0.01);
        // The gas counts on its lower heating value, the efficiencies on the higher one.
        let out = (c.counts.heat_given + c.counts.water_given + c.counts.tank_lost) / 1000.0 / a;
        let r = out / (n.heating[1] + n.hot_water[1]) / 1.11;
        println!("gas {} out {out} ratio {r}", n.heating[1] + n.hot_water[1]);
        assert!(r > 0.70 && r < 1.0, "{r}");
        assert!(n.cep > n.cep_nr - 1e-9);
    }
}

fn set(p: &mut json::Json, k: &str, v: json::Json) {
    if let json::Json::Obj(l) = p {
        l.retain(|x| x.0 != k);
        l.push((k.into(), v));
    }
}
