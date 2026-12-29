mod common;
use common::*;
use thbce::{house::*, json::Json, rules::Rules, seasons::Calc};

fn near(name: &str, a: f64, b: f64, tol: f64) {
    assert!((a - b).abs() <= tol, "{name}: {a} and not {b}");
}

/// Bbio, DH, and Cep with an element and with a heat pump, of the base house in the `expected*.json` files.
const BASE: [f64; 4] = [68.74480082890182, 461.3305471789488, 81.1883328961856, 54.9211742327913];
/// The DH that the energy of these two houses is given.
const DH_GIVEN: f64 = 469.15;

#[test]
fn known_years() {
    let mut e = engine(Rules::default());
    let mut plain = house("invented-bbio");
    // The known Bbio leaves out the inlets of the project.
    plain.shell.inlets.m = 0.0;
    plain.shell.inlets.m_prime = 0.0;
    plain.shell.inlets.self_regulating = false;
    near("Bbio", bbio_points(&e.bbio(&plain.shell).unwrap(), 100.0).1, BASE[0], 1e-9);
    near("DH", e.dh(&house("invented-panels")).unwrap().rooms.dh, BASE[1], 1e-8);
    for (n, cep) in [("invented-element", BASE[2]), ("invented-heat-pump", BASE[3])] {
        let h = house(n);
        let y = e.cep(&h).unwrap();
        near(n, e.energy(&h, &y, DH_GIVEN).unwrap().cep, cep, 1e-8);
    }
    let h = house("floor-heating-and-radiators");
    let y = e.cep(&h).unwrap();
    let d = e.dh(&h).unwrap().rooms.dh;
    near("two networks, DH", d, 466.008132622, 1e-8);
    near("two networks", e.energy(&h, &y, d).unwrap().cep, 46.4125217161, 1e-8);
    near("two networks, Bbio", bbio_points(&e.bbio(&h.shell).unwrap(), 108.0).1, 59.2311795819, 1e-9);
}

/// The hours of the days in the files of the known years, for the rooms.
#[test]
fn known_hours() {
    let base = "../../spec/year/";
    let mut e = engine(Rules::default());
    let mut h = house("invented-bbio");
    h.shell.inlets.m = 0.0;
    h.shell.inlets.m_prime = 0.0;
    h.shell.inlets.self_regulating = false;
    let f = read(&format!("{base}expected.json"));
    hours(&mut e, Calc::ThB, &h, f.get("columns").unwrap(), f.get("days").unwrap());
    let f = read(&format!("{base}expected-dh.json"));
    hours(&mut e, Calc::ThD, &house("invented-panels"), f.get("columns").unwrap(), f.get("days").unwrap());
    let f = read(&format!("{base}expected-cep.json"));
    for (n, r) in [("invented-element", "element"), ("invented-heat-pump", "heat-pump")] {
        hours(&mut e, Calc::ThC, &house(n), f.get("columns").unwrap(), f.get("runs").unwrap().get(r).unwrap().get("days").unwrap());
    }
}

fn hours(e: &mut Engine, calc: Calc, h: &House, columns: &Json, days: &Json) {
    let c: Vec<&str> = columns.arr().unwrap().iter().map(|x| x.str().unwrap()).collect();
    let mut list = Vec::new();
    e.look(calc, h, |t| {
        let n = &t.asked.now;
        list.push([n.i_mean, n.i_end, n.mq_end, t.asked.need.q_sys_ch, t.tank[0], t.tank[3], t.rouv, t.omega, n.op_mean(&Rules::default()) - if calc == Calc::ThD { t.asked.need.delta_op } else { 0.0 }, t.shut_first]);
    }).unwrap();
    let names = [["theta_i_mean", ""], ["theta_i_end", ""], ["theta_mq_end", ""], ["Q_sys_ch", ""], ["theta_b1", ""], ["theta_b4", ""], ["Rouv_south", ""], ["omega_i_end", ""], ["theta_op_mean", ""], ["Rprot_south", ""]];
    let mut compared = [0; 10];
    for (day, rows) in days.obj().unwrap() {
        let d: usize = day.parse().unwrap();
        for (k, row) in rows.get("hours").or(rows.get("rows")).unwrap().arr().unwrap().iter().enumerate() {
            let row = row.arr().unwrap();
            for (m, name) in names.iter().enumerate() {
                if let Some(x) = c.iter().position(|x| name.contains(x)).and_then(|i| row[i].num()) {
                    near(&format!("{} day {d} hour {}", name[0], k + 1), list[(d - 1) * 24 + k][m], x, if m == 3 { 1e-3 } else { 1e-6 });
                    compared[m] += 1;
                }
            }
        }
    }
    println!("{calc:?} compared {compared:?} of {c:?}");
}

/// Every option of `Rules` against `effects.json`, which has the change that it makes in the known years.
#[test]
fn effects_of_the_options() {
    let f = read("../../spec/year/effects.json");
    let mut wrong = 0;
    let mut right = 0;
    let mut skipped = Vec::new();
    for (key, option) in Rules::all() {
        let Some(x) = f.get("options").unwrap().get(&format!("{key}={option}")) else {
            skipped.push(format!("{key}={option}"));
            continue;
        };
        let mut rules = Rules::default();
        rules.set(key, option).unwrap();
        let mut e = engine(rules);
        let mut plain = house("invented-bbio");
        plain.shell.inlets.m = 0.0;
        plain.shell.inlets.m_prime = 0.0;
        plain.shell.inlets.self_regulating = false;
        for (what, base) in [("Bbio", BASE[0]), ("DH", BASE[1]), ("Cep-element", BASE[2]), ("Cep-heat-pump", BASE[3])] {
            let Some(v) = x.get(what).and_then(|v| v.get("base")) else { continue };
            let got = match what {
                "Bbio" => e.bbio(&plain.shell).map(|y| bbio_points(&y, 100.0).1),
                "DH" => e.dh(&house("invented-panels")).map(|y| y.rooms.dh),
                _ => {
                    let h = house(if what == "Cep-element" { "invented-element" } else { "invented-heat-pump" });
                    e.cep(&h).and_then(|y| e.energy(&h, &y, DH_GIVEN)).map(|x| x.cep)
                }
            };
            let want = v.num().unwrap_or(0.0);
            match got {
                Ok(g) if (g - base - want).abs() < 1.01e-4 => right += 1,
                g => {
                    wrong += 1;
                    println!("{key}={option} {what}: {:?} and not {}", g.map(|g| g - base), v.text());
                }
            }
        }
    }
    println!("{right} right, {wrong} wrong; not in the file: {skipped:?}");
    assert_eq!(wrong, 0);
}

#[test]
fn both_named_sets_can_be_read_and_the_first_is_the_default() {
    use thbce::rules::Rules;
    assert_eq!(Rules::named("specification").unwrap(), Rules::default());
    assert_ne!(Rules::named("library-published").unwrap(), Rules::default());
    assert!(Rules::named("other").is_err());
}
