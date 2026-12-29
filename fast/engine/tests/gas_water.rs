//! The gas water heater beside figures of the component `gas-water-heater`.
use thbce::boiler::Flue;
use thbce::gas_water::*;

fn heater(permanent: bool) -> GasHeater {
    GasHeater::of([21000.0, 84.0, 315.0, 28.0, 2.0, 55.0], permanent, Flue::Fan).unwrap()
}

/// The example of the reading rest-of-a-working-hour: 21 kW with all defaults, water at 55 °C and air at 20 °C.
#[test]
fn a_working_hour_of_the_specification() {
    // 1000 Wh of heat takes 1624 Wh of gas, of which 433 Wh is for the rest of the hour.
    let o = heater(false).hour(1000.0, 20.0, true, &mut GasHeaterState::default());
    assert_eq!((o.gas.round(), (o.gas - 1000.0 / 0.84).round()), (1624.0, 433.0));
}

#[test]
fn rest_depends_on_the_connection() {
    for (permanent, first, later) in [(false, 0.5, 0.0), (true, 1.0, 1.0)] {
        let (h, mut s) = (heater(permanent), GasHeaterState::default());
        assert!(h.hour(10500.0, 20.0, false, &mut s).phi_vc == 0.0);
        let whole = 100.0 * 315.0 / 84.0 * (35.0f64 / 30.0).powf(1.25);
        assert!((h.hour(0.0, 20.0, true, &mut s).gas - first * whole).abs() < 1e-9);
        assert!((h.hour(0.0, 20.0, true, &mut s).gas - later * whole).abs() < 1e-9);
    }
}
