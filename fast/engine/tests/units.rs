//! An hour of indoor units whose coils follow the need, with values worked out by hand (Eqs. 814 to 823 and 829 to 838, pp. 526 to 528 and 546 to 550). `energy.rs` has years.

mod common;
use common::near;
use thbce::room::*;

/// Rooms of 1000 m³ with 1.2 kg/m³ of air of 25 °C and 12 g/kg, where no air comes in and nobody makes moisture. They need 10 · 1006 Wh of cold.
const COLD: f64 = -10060.0;
fn hour(part: f64, coil: &Coil, cold: f64, fans: &[(f64, f64)]) -> (f64, f64) {
    hour_with(part, coil, cold, fans, 1.0)
}
fn hour_with(part: f64, coil: &Coil, cold: f64, fans: &[(f64, f64)], dries: f64) -> (f64, f64) {
    water_balance_of_units(&Entering::default(), 0.0, 1000.0, 1.2, 0.012, part, coil, cold, 25.0, fans.iter().copied(), dries)
}

/// Two units, for 40 and 60 % of the rooms, with fans of 1500 and 750 m³/h: 0.8 · 1.2 · 1500 / 3600 = 0.4 kg/s and 0.2 kg/s touch the coil (Eqs. 814 and 819).
/// - The first gives 4 · 1006 W, so its coil has 25 - 4 / 0.4 = 15 °C, where saturated air has 10.7482 g/kg. Its 480 kg of air pass 1440 / 480 = 3 times: 10.7482 + (12 - 10.7482) · e^-3 = 10.8105 g/kg at the end, 0.57094 kg of water less.
/// - The second gives 6 · 1006 W and would need 25 - 6 / 0.2 = -5 °C. It stops at 9 °C, with 7.17386 g/kg. Its 720 kg pass once: 7.17386 + 4.82614 · e^-1 = 8.94930 g/kg, 2.19650 kg of water less.
///
/// The rooms end with 0.4 · 10.8105 + 0.6 · 8.9493 = 9.69380 g/kg (Eq. 837). Each kg takes 2500 / 3.6 Wh (Eq. 836).
#[test]
fn two_units_of_one_machine() {
    let by_need = Coil::REFRIGERANT_BY_NEED;
    let water = [0.5709404026669218, 2.196504365500399];
    let (moist, latent) = hour(1.0, &by_need, COLD, &[(0.4, 1500.0), (0.6, 750.0)]);
    near(moist, 0.009693796026527233, 1e-10);
    near(latent, -(water[0] + water[1]) * 2500.0 / 3.6, 1e-10);
    // Each alone, with its own part of the cold.
    for ((share, blown), (kg, end)) in [(0.4, 1500.0), (0.6, 750.0)].into_iter().zip([(water[0], 0.010810540827777246), (water[1], 0.008949299492360558)]) {
        let (moist, latent) = hour(share, &by_need, share * COLD, &[(share, blown)]);
        near(moist, end, 1e-10);
        near(latent, -kg * 2500.0 / 3.6, 1e-10);
    }
}

/// The second unit without a fan that is given keeps 9 °C. Its cold then says how much air touches it, 6 / (25 - 9) = 0.375 kg/s (Eq. 822), which is 1350 / 720 = 1.875 times the air of its rooms. With water it dries nothing, and its rooms keep 12 g/kg.
#[test]
fn a_unit_that_keeps_its_temperature_beside_one_that_does_not() {
    let fans = [(0.4, 1500.0)];
    let end = 0.007173862857279973 + (0.012 - 0.007173862857279973) * (-1.875f64).exp();
    let (moist, latent) = hour(1.0, &Coil::REFRIGERANT_BY_NEED, COLD, &fans);
    near(moist, 0.4 * 0.010810540827777246 + 0.6 * end, 1e-10);
    near(latent, -(0.5709404026669218 + 720.0 * (0.012 - end)) * 2500.0 / 3.6, 1e-10);
    let (moist, latent) = hour(1.0, &Coil { direct: false, ..Coil::REFRIGERANT_BY_NEED }, COLD, &fans);
    near(moist, 0.4 * 0.010810540827777246 + 0.6 * 0.012, 1e-10);
    near(latent, -0.5709404026669218 * 2500.0 / 3.6, 1e-10);

    // If only half of the others have a declared fan and only those dry the air: 0.3 of the rooms with 3 / 16 = 0.1875 kg/s, again 1.875 times their 360 kg, and 0.3 that keep 12 g/kg.
    let (moist, latent) = hour_with(1.0, &Coil::REFRIGERANT_BY_NEED, COLD, &fans, 0.5);
    near(moist, 0.4 * 0.010810540827777246 + 0.3 * end + 0.3 * 0.012, 1e-10);
    near(latent, -(0.5709404026669218 + 360.0 * (0.012 - end)) * 2500.0 / 3.6, 1e-10);
}
