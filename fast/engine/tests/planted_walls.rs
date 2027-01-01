//! Walls and roofs with plants, which take less sunlight while they have leaves: `opaque-walls` (Eqs. 289 to 293, pp. 289 to 291). `energy.rs` and `summers.rs` have a year.

use thbce::envelope::*;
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
