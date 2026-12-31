//! From the needs of the hours to the points: `monthly-needs-of-a-group`, `bbio-of-a-group` and `bbio-of-a-zone-or-building` (pp. 1359 and 1360).
//! Needs are always in the order heating, cooling, light.

/// Component `monthly-needs-of-a-group`, Eqs. 2379 to 2381 (p. 1359): kWh/m² of a month from its Wh. `sref` is the reference area of the group,
/// component `reference-area`: living area in houses and flats, useful area in every other use of the zone.
pub fn monthly_needs(wh: [f64; 3], sref: f64) -> [f64; 3] {
    wh.map(|x| x / sref / 1000.0)
}

/// Eq. 2386: heating and cooling count twice and light five times.
pub fn points(needs: [f64; 3]) -> f64 {
    2.0 * needs[0] + 2.0 * needs[1] + 5.0 * needs[2]
}

/// Component `bbio-of-a-group`, Eqs. 2382 to 2386: the needs of the year and the points of each month.
pub fn bbio_of_a_group(months: &[[f64; 3]; 12]) -> ([f64; 3], [f64; 12]) {
    let mut year = [0.0; 3];
    for m in months {
        for (y, x) in year.iter_mut().zip(m) {
            *y += x;
        }
    }
    (year, months.map(points))
}

/// Component `bbio-of-a-zone-or-building`: groups or zones with their reference area and the needs of their year. Gives the area and the needs of all together.
pub fn bbio_of_a_zone_or_building(parts: &[(f64, [f64; 3])]) -> Result<(f64, [f64; 3]), String> {
    let sref: f64 = parts.iter().map(|p| p.0).sum();
    if parts.is_empty() || parts.iter().any(|(a, needs)| !(*a > 0.0) || needs.iter().any(|x| *x < 0.0)) {
        return Err("bbio: a building needs groups with a reference area above 0, and no negative need".into());
    }
    let mut all = [0.0; 3];
    for (a, needs) in parts {
        for (y, x) in all.iter_mut().zip(needs) {
            *y += x * a;
        }
    }
    Ok((sref, all.map(|x| x / sref)))
}
