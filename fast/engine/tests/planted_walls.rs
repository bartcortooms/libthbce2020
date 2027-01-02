//! Walls and roofs with plants, which take less sunlight while they have leaves: `opaque-walls` (Eqs. 289 to 293, pp. 289 to 291). `energy.rs` and `summers.rs` have a year.

use thbce::envelope::*;
use thbce::rules::Rules;
use thbce::solar::Masks;

/// A roof of 100 m² with the factors 0.030 and, in the adaptive comfort period, 0.035, and with leaves 0.012 and 0.010. It has leaves after hour 2161 and before hour 6553.
#[test]
fn a_planted_roof_by_the_hour() {
    let roof = Facet { sun: 3.0, sky: 0.0, alpha: 0.0, beta: 0.0, around: false, bridge: false, planted: Some(Planted { sun: 1.2, summer: 1.0, from: 2161.0, to: 6553.0 }), masks: Masks::default() };
    let hot = roof.in_summer(3.5);
    for (roof, h, sun, want) in [(&roof, 2161.0, 400.0, 1200.0), (&roof, 2162.0, 400.0, 480.0), (&roof, 4000.0, 800.0, 960.0), (&hot, 4000.0, 800.0, 800.0), (&hot, 6552.0, 300.0, 300.0), (&hot, 6553.0, 300.0, 1050.0)] {
        assert!((roof.takes(h) * sun - want).abs() < 1e-9, "hour {h}");
    }
}

/// The same roof at 500 W/m² in and out of the season of the plants and of the adaptive comfort period: 500 times 3.0, 1.2, 3.5 and 1.0 by the text. With the rule OPAQUE_WINTER_FACTOR the period changes nothing, for a bare roof neither. A thermal bridge keeps the text.
#[test]
fn a_planted_roof_with_its_winter_factors() {
    let roof = Facet { sun: 3.0, sky: 0.0, alpha: 0.0, beta: 0.0, around: false, bridge: false, planted: Some(Planted { sun: 1.2, summer: 1.0, from: 2161.0, to: 6553.0 }), masks: Masks::default() };
    let bare = Facet { planted: None, ..roof.clone() };
    let bridge = Facet { bridge: true, ..bare.clone() };
    let text = Rules::default();
    let mut rule = Rules::default();
    rule.set("OPAQUE_WINTER_FACTOR", "closest").unwrap();
    // W before the season of the plants and in it, outside the period and then in it.
    for (rules, of, want) in [
        (&text, &roof, [1500.0, 600.0, 1750.0, 500.0]), (&rule, &roof, [1500.0, 600.0, 1500.0, 600.0]),
        (&text, &bare, [1500.0, 1500.0, 1750.0, 1750.0]), (&rule, &bare, [1500.0; 4]),
        (&text, &bridge, [1500.0, 1500.0, 1750.0, 1750.0]), (&rule, &bridge, [1500.0, 1500.0, 1750.0, 1750.0]),
    ] {
        let hot = of.in_adaptive_comfort(rules, 3.5);
        for (f, h, want) in [(of, 2000.0, want[0]), (of, 4000.0, want[1]), (&hot, 2000.0, want[2]), (&hot, 4000.0, want[3])] {
            assert!((f.takes(h) * 500.0 - want).abs() < 1e-9, "hour {h}");
        }
    }
}
