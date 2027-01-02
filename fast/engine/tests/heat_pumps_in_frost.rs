//! The COP of a small heat pump at -7 °C outdoors by the text and by the rule SMALL_HEAT_PUMP_IN_FROST, with values worked out from Tables 151 and 154 (pp. 763 to 767).

mod common;
use common::*;
use thbce::heat_pump::*;
use thbce::house::*;
use thbce::rules::{Rules, SmallPumpInFrost};

/// COP at -15, -7 and 2 °C outdoors with water or air of `aval`, without and with the rule.
fn cops(m: Machine, known: &Known, aval: f64) -> [[f64; 3]; 2] {
    [SmallPumpInFrost::Published, SmallPumpInFrost::Closest].map(|rule| {
        let t = performance_table_by(rule, m, known).unwrap();
        [-15.0, -7.0, 2.0].map(|amont| {
            let (absorbed, given) = t.full_load(amont, aval);
            given / absorbed
        })
    })
}

#[test]
fn a_small_machine_has_three_fifths_of_its_cop_in_frost() {
    let close = |got: [[f64; 3]; 2], by_hand: [[f64; 3]; 2]| got.iter().flatten().zip(by_hand.iter().flatten()).for_each(|(x, y)| near(*x, *y, 1e-12));
    // A declared COP of 4 counts for 3.2 with water of 32.5 °C, and for 0.8 of that, 2.56, with water of 42.5 °C. At -15 °C it is 0.8 of the COP at -7 °C.
    let water = Known::Declared { cop: 4.0, pabs: 2.0 };
    close(cops(Machine::HeatingWater, &water, 32.5), [[1.28, 1.6, 2.56], [1.536, 1.92, 2.56]]);
    close(cops(Machine::HeatingWater, &water, 42.5), [[1.024, 1.28, 2.048], [1.2288, 1.536, 2.048]]);
    // By default 0.8 of 3.5, 2.8, with air of 20 °C.
    close(cops(Machine::HeatingAir, &Known::Default { pabs: 1.5 }, 20.0), [[1.12, 1.4, 2.24], [1.344, 1.68, 2.24]]);
    // 3.2 · 40 = 128 kW has 0.60 anyway.
    let large = [1.536, 1.92, 2.56];
    close(cops(Machine::HeatingWater, &Known::Declared { cop: 4.0, pabs: 40.0 }, 32.5), [large, large]);
    // 5 measured at 7 °C with water of 32.5 °C and 4 with 42.5 °C. Then also 2.2 and 2 at -7 °C, which stay as they are.
    let cell = |amont: f64, aval: f64, cop: f64| Cell { amont, aval, cop, pabs: 2.0, proof: Proof::Certified };
    let mut cells = vec![cell(7.0, 32.5, 5.0), cell(7.0, 42.5, 4.0)];
    close(cops(Machine::HeatingWater, &Known::Measured(cells.clone()), 42.5), [[1.6, 2.0, 3.2], [1.92, 2.4, 3.2]]);
    cells.extend([cell(-7.0, 32.5, 2.2), cell(-7.0, 42.5, 2.0)]);
    close(cops(Machine::HeatingWater, &Known::Measured(cells), 42.5), [[1.6, 2.0, 3.2]; 2]);
    // Hot water of 45 °C: 0.8 · 2.5 = 2, and half of it. The table begins at -7 °C.
    close(cops(Machine::HotWater, &Known::Declared { cop: 2.5, pabs: 1.5 }, 45.0), [[1.0, 1.0, 1.6]; 2]);
}

/// A house whose heat pump has only a declared COP uses less for its heating with the rule, and nothing else changes, nor its DH.
#[test]
fn the_summer_comfort_stays_without_the_rule() {
    let mut h = house("invented-heat-pump");
    let Generator::Pump(p, _) = &mut h.systems.as_mut().unwrap().heating[0].generator else { panic!() };
    p.known = Known::Declared { cop: 4.0, pabs: 2.0 };
    let [text, rule] = ["published", "closest"].map(|option| {
        let mut rules = Rules::default();
        rules.set("SMALL_HEAT_PUMP_IN_FROST", option).unwrap();
        let mut e = engine(rules);
        let (d, c) = (e.dh(&h).unwrap(), e.cep(&h).unwrap());
        let n = e.energy(&h, &c, 469.15).unwrap();
        (d.rooms.dh, n.heating[0], n.lighting + n.fans)
    });
    println!("without and with the rule: {text:?} {rule:?}");
    assert!(rule.0 == text.0 && rule.1 < text.1 - 0.01 && rule.1 > text.1 / 1.2 && rule.2 == text.2);
}
