//! An electric heat pump on outdoor air: `heat-pump-performance-table` (pp. 750 to 793),
//! `heat-pump-part-load-data` (pp. 808 to 810), `heat-pump-at-full-load` (pp. 811 to 813),
//! `heat-pump-in-an-hour` (pp. 813 to 820), `heat-pump-hot-water-before-heating` (pp. 814 to 820),
//! `heat-pump-water-heater-data` (pp. 1287 to 1289).

use crate::rules::*;

/// How well a value is proven.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Proof {
    Certified,
    Justified,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Machine {
    /// Outdoor air to the water of the heating.
    HeatingWater,
    /// Outdoor air to the air of the rooms.
    HeatingAir,
    /// Outdoor air to hot water.
    HotWater,
    /// The stale air of the ventilation to hot water.
    HotWaterFromStaleAir,
    /// Water in the ground, or refrigerant in pipes in the soil, to the water of the heating and to hot water.
    HeatingFromProbes,
    HotWaterFromProbes,
    HeatingFromSoil,
    HotWaterFromSoil,
    /// The air of the rooms to outdoor air. The EER stands in place of the COP, for the heat taken out of the rooms.
    CoolingAir,
    /// Cold water to outdoor air.
    CoolingWater,
    /// Ground water to the water of the heating and to hot water.
    HeatingFromGroundWater,
    HotWaterFromGroundWater,
    /// Cold water to water in the ground, and to ground water.
    CoolingToProbes,
    CoolingToGroundWater,
    /// The machine of sheet 16.6 (p. 1448): extracted air alone to the water of the heating and to hot water, without the limit of p. 929.
    HeatingFromExtractedAir,
    HotWaterFromExtractedAir,
    /// The same machine where it adds outdoor air to the extracted air.
    HeatingFromMixedAir,
    HotWaterFromMixedAir,
}

/// The printed tables of a kind of machine, one entry for each row or column.
struct Printed {
    aval: &'static [f64],
    /// Order in which rows are entered: 1 is the pivot.
    rank_aval: &'static [u8],
    amont: [f64; 5],
    rank_amont: [u8; 5],
    /// Column of the pivot, from 0.
    pivot: usize,
    cop_aval: &'static [f64],
    cop_amont: [f64; 5],
    pabs_aval: &'static [f64],
    pabs_amont: [f64; 5],
    cop_max: f64,
}

const HEATING_WATER: Printed = Printed {
    aval: &[23.5, 32.5, 42.5, 51.0, 60.0],
    rank_aval: &[4, 1, 2, 3, 5],
    amont: [-15.0, -7.0, 2.0, 7.0, 20.0],
    rank_amont: [5, 2, 3, 1, 4],
    pivot: 3,
    cop_aval: &[1.10, 1.0, 0.8, 0.8, 0.8],
    cop_amont: [0.8, 0.5, 0.8, 1.0, 1.25],
    pabs_aval: &[1.09, 1.0, 0.9, 0.915, 0.91],
    pabs_amont: [0.92, 0.86, 0.95, 1.0, 1.13],
    cop_max: 3.5,
};
const HEATING_AIR: Printed = Printed {
    aval: &[5.0, 10.0, 15.0, 20.0, 25.0],
    rank_aval: &[5, 4, 2, 1, 3],
    cop_aval: &[1.3, 1.2, 1.1, 1.0, 0.9],
    pabs_aval: &[1.15, 1.10, 1.05, 1.0, 0.95],
    ..HEATING_WATER
};
const HOT_WATER: Printed = Printed {
    aval: &[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0],
    rank_aval: &[7, 5, 3, 2, 1, 4, 6],
    amont: [-7.0, 2.0, 7.0, 20.0, 35.0],
    rank_amont: [4, 2, 1, 3, 5],
    pivot: 2,
    cop_aval: &[1.8, 1.6, 1.4, 1.2, 1.0, 0.8, 0.6],
    cop_amont: [0.5, 0.8, 1.0, 1.25, 1.5],
    pabs_aval: &[1.4, 1.3, 1.2, 1.1, 1.0, 0.9, 0.8],
    pabs_amont: [0.86, 0.95, 1.0, 1.13, 1.28],
    cop_max: 2.7,
};
/// Component `cooling-machine-performance-table`: Figure 133 and Tables 198 to 200, pp. 796 and 797.
const COOLING_AIR: Printed = Printed {
    aval: &[22.0, 27.0, 32.0, 37.0],
    rank_aval: &[2, 1, 3, 4],
    amont: [5.0, 15.0, 25.0, 35.0, 45.0],
    rank_amont: [4, 3, 2, 1, 5],
    pivot: 3,
    cop_aval: &[0.9, 1.0, 1.075, 1.15],
    cop_amont: [1.6, 1.4, 1.2, 1.0, 0.8],
    pabs_aval: &[0.95, 1.0, 1.05, 1.1],
    pabs_amont: [1.3, 1.2, 1.1, 1.0, 0.9],
    cop_max: 2.7,
};

/// Figure 132 and Tables 195 to 197, pp. 794 and 795.
const COOLING_WATER: Printed = Printed {
    aval: &[4.0, 9.5, 15.0, 20.5, 26.0],
    rank_aval: &[5, 1, 3, 2, 4],
    cop_aval: &[0.9, 1.0, 1.075, 1.15, 1.225],
    pabs_aval: &[0.945, 1.0, 1.055, 1.11, 1.165],
    ..COOLING_AIR
};

/// Source temperatures of the machines whose tables another program completes, and the column of the pivot. Their coefficients are not here.
/// Figure 127, p. 785: stale air.
const STALE_AIR: (&[f64], usize) = (&[5.0, 10.0, 15.0, 20.0, 25.0, 30.0], 3);
/// Tables 364 and 370, pp. 1459 and 1462: extracted air alone for the heating of sheet 16.6. For hot water it has the temperatures of Figure 127 (Table 372, p. 1464).
const EXTRACTED_AIR: (&[f64], usize) = (&[5.0, 10.0, 15.0, 20.0, 25.0], 3);
/// Tables 363 and 371, pp. 1458 and 1463: extracted air mixed with outdoor air.
const MIXED_AIR: (&[f64], usize) = (&[0.0, 5.0, 10.0, 15.0, 20.0, 25.0], 3);
const MIXED_AIR_FOR_WATER: (&[f64], usize) = (&[0.0, 5.0, 10.0, 15.0, 20.0, 25.0, 30.0], 3);
/// Figures 121 and 131, pp. 772 and 792: water from the ground.
const PROBES: (&[f64], usize) = (&[-6.5, -1.5, 3.5, 8.5, 13.5], 1);
/// Figures 124 and 130, pp. 778 and 790: refrigerant in the soil, by the temperature of the test bath.
const SOIL: (&[f64], usize) = (&[-4.0, 1.5, 4.0, 6.5], 2);
/// Figures 120 and 129, pp. 770 and 788: ground water.
const GROUND_WATER: (&[f64], usize) = (&[3.5, 8.5, 13.5, 18.5], 1);
/// Figure 135, p. 800, and Figure 138, p. 806: what takes the heat of the rooms.
const TO_PROBES: (&[f64], usize) = (&[2.5, 12.5, 22.5, 32.5, 42.5], 3);
const TO_GROUND_WATER: (&[f64], usize) = (&[7.5, 12.5, 17.5, 22.5], 1);
fn completed_elsewhere(m: Machine) -> Option<(&'static [f64], usize)> {
    match m {
        Machine::HotWaterFromStaleAir | Machine::HotWaterFromExtractedAir => Some(STALE_AIR),
        Machine::HeatingFromExtractedAir => Some(EXTRACTED_AIR),
        Machine::HeatingFromMixedAir => Some(MIXED_AIR),
        Machine::HotWaterFromMixedAir => Some(MIXED_AIR_FOR_WATER),
        Machine::HeatingFromProbes | Machine::HotWaterFromProbes => Some(PROBES),
        Machine::HeatingFromSoil | Machine::HotWaterFromSoil => Some(SOIL),
        Machine::HeatingFromGroundWater | Machine::HotWaterFromGroundWater => Some(GROUND_WATER),
        Machine::CoolingToProbes => Some(TO_PROBES),
        Machine::CoolingToGroundWater => Some(TO_GROUND_WATER),
        _ => None,
    }
}

/// The printed table of a machine that takes its heat from the air outdoors, or gives it there. For another source only its rows count.
fn printed(m: Machine) -> &'static Printed {
    match m {
        Machine::HeatingWater | Machine::HeatingFromProbes | Machine::HeatingFromGroundWater | Machine::HeatingFromSoil | Machine::HeatingFromExtractedAir | Machine::HeatingFromMixedAir => &HEATING_WATER,
        Machine::HeatingAir => &HEATING_AIR,
        // The rows are the same for every source.
        Machine::HotWater | Machine::HotWaterFromStaleAir | Machine::HotWaterFromProbes | Machine::HotWaterFromGroundWater | Machine::HotWaterFromSoil | Machine::HotWaterFromExtractedAir | Machine::HotWaterFromMixedAir => &HOT_WATER,
        Machine::CoolingAir => &COOLING_AIR,
        Machine::CoolingWater | Machine::CoolingToProbes | Machine::CoolingToGroundWater => &COOLING_WATER,
    }
}

/// A measured cell: source and downstream temperature, COP, power absorbed in kW.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cell {
    pub amont: f64,
    pub aval: f64,
    pub cop: f64,
    pub pabs: f64,
    pub proof: Proof,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Known {
    /// Measured cells: whole rows and columns in the order of the tables, with the pivot.
    Measured(Vec<Cell>),
    /// A COP at the pivot that is only declared, with the power absorbed in kW.
    Declared { cop: f64, pabs: f64 },
    /// Only the power absorbed.
    Default { pabs: f64 },
}

/// The cells of one downstream temperature. Most tables have five, and 0 behind them.
type Row = [f64; 7];
fn row(cells: &[f64]) -> Row {
    let mut r = [0.0; 7];
    r[..cells.len()].copy_from_slice(cells);
    r
}

/// COP and absorbed power in kW at full load, by row of the downstream and column of the source temperature.
#[derive(Clone, Debug, PartialEq)]
pub struct Table {
    aval: &'static [f64],
    amont: &'static [f64],
    cop: Vec<Row>,
    pabs: Vec<Row>,
    pub cop_pivot: f64,
    pub pabs_pivot: f64,
    /// The flow of its stale air limits what it gives (Eqs. 1291 and 1292, p. 813): only from stale air to hot water, by the reading kinds-of-machine of `heat-pump-extract-air-limit`.
    pub limited: bool,
    /// The second table of a machine that can mix extracted and outdoor air, for the hours in which it does.
    pub mixed: Option<Box<Table>>,
}

impl Table {
    /// A table that another program has completed: COP and kW, a row for each printed temperature downstream.
    pub fn of(m: Machine, cop: &[f64], pabs: &[f64]) -> Result<Table, String> {
        let p = printed(m);
        let (amont, pivot) = completed_elsewhere(m).unwrap_or((&p.amont, p.pivot));
        let rows = |v: &[f64]| v.chunks_exact(amont.len()).map(row).collect::<Vec<_>>();
        if cop.len() != p.aval.len() * amont.len() || pabs.len() != cop.len() || cop.iter().chain(pabs).any(|x| !(*x > 0.0)) {
            return Err("heat pump: the table needs a number above 0 in each cell".into());
        }
        let at = p.rank_aval.iter().position(|r| *r == 1).unwrap() * amont.len() + pivot;
        Ok(Table { aval: p.aval, amont, cop: rows(cop), pabs: rows(pabs), cop_pivot: cop[at], pabs_pivot: pabs[at], limited: m == Machine::HotWaterFromStaleAir, mixed: None })
    }
}

/// Component `heat-pump-performance-table`.
pub fn performance_table(m: Machine, known: &Known) -> Result<Table, String> {
    performance_table_by(SmallPumpInFrost::Published, m, known)
}
/// The same with the COP at -7 °C of a machine of 100 kW or less by the rule SMALL_HEAT_PUMP_IN_FROST.
pub fn performance_table_by(frost: SmallPumpInFrost, m: Machine, known: &Known) -> Result<Table, String> {
    if completed_elsewhere(m).is_some() {
        return Err("heat pump: the table of this source has to be complete".into());
    }
    let p = printed(m);
    let n = p.aval.len();
    let mut cop = vec![[0.0; 5]; n];
    let mut pabs = vec![[0.0; 5]; n];
    let near = |list: &[f64], x: f64| list.iter().position(|v| (v - x).abs() < 1e-9);
    let pivot_row = p.rank_aval.iter().position(|r| *r == 1).unwrap();
    let (cop_pivot, pabs_pivot) = match known {
        Known::Measured(cells) => {
            for c in cells {
                let (Some(r), Some(k)) = (near(p.aval, c.aval), near(&p.amont, c.amont)) else {
                    return Err(format!("heat pump: the table has no cell for {} °C at the source and {} °C downstream", c.amont, c.aval));
                };
                if !(c.cop > 0.0 && c.pabs > 0.0) {
                    return Err("heat pump: a measured COP or power must be above 0".into());
                }
                if cop[r][k] > 0.0 {
                    return Err("heat pump: a cell of the table is given twice".into());
                }
                cop[r][k] = if c.proof == Proof::Certified { c.cop } else { 0.9 * c.cop };
                pabs[r][k] = c.pabs;
            }
            // Rows and columns are filled in the order of Tables rang_aval and rang_amont, without gaps.
            let rows = (0..n).filter(|r| cop[*r].iter().any(|x| *x > 0.0)).count();
            let cols = (0..5).filter(|k| cop.iter().any(|r| r[*k] > 0.0)).count();
            for r in 0..n {
                for k in 0..5 {
                    let wanted = p.rank_aval[r] as usize <= rows && p.rank_amont[k] as usize <= cols;
                    if wanted != (cop[r][k] > 0.0) {
                        return Err(format!(
                            "heat pump: measured cells must fill whole rows and columns in the order of the tables (p. 750). The cell {} °C / {} °C {}",
                            p.amont[k], p.aval[r], if wanted { "is missing" } else { "comes before others that are missing" }
                        ));
                    }
                }
            }
            (cop[pivot_row][p.pivot], pabs[pivot_row][p.pivot])
        }
        Known::Declared { cop, pabs } if *cop > 0.0 && *pabs > 0.0 => ((0.8 * cop).min(p.cop_max), *pabs),
        Known::Default { pabs } if *pabs > 0.0 => (0.8 * p.cop_max, *pabs),
        _ => return Err("heat pump: the COP and the power absorbed at the pivot must be above 0".into()),
    };
    if !(cop_pivot > 0.0) {
        return Err("heat pump: the cell of the pivot is missing".into());
    }
    let heats_rooms = matches!(m, Machine::HeatingWater | Machine::HeatingAir);
    let large = heats_rooms && cop_pivot * pabs_pivot > 100.0;
    let fill = |t: &mut Vec<[f64; 5]>, pivot: f64, aval: &[f64], amont: [f64; 5]| {
        // The pivot column first. In a table for water, 51 °C goes on from 42.5 and 60 from 51 (pp. 763 and 764).
        let mut col = vec![0.0; n];
        for r in 0..n {
            let from = if m == Machine::HeatingWater && r >= 3 { col[r - 1] } else { pivot };
            col[r] = if r == pivot_row { pivot } else if t[r][p.pivot] > 0.0 { t[r][p.pivot] } else { from * aval[r] };
        }
        for r in 0..n {
            for k in [1usize, 0, 2, 3, 4] {
                if t[r][k] > 0.0 {
                    continue;
                }
                let from = if k == 0 && heats_rooms { t[r][1] } else { col[r] };
                t[r][k] = from * amont[k];
            }
        }
    };
    let mut c = p.cop_amont;
    if large || heats_rooms && frost == SmallPumpInFrost::Closest {
        c[1] = 0.6;
    }
    fill(&mut cop, cop_pivot, p.cop_aval, c);
    fill(&mut pabs, pabs_pivot, p.pabs_aval, p.pabs_amont);
    let rows = |t: Vec<[f64; 5]>| t.iter().map(|r| row(r)).collect::<Vec<_>>();
    let (cop, pabs) = (rows(cop), rows(pabs));
    Ok(Table { aval: p.aval, amont: &p.amont, cop, pabs, cop_pivot, pabs_pivot, limited: false, mixed: None })
}

/// Row or column below a temperature, and how far it lies towards the next. Outside the table the nearest
/// value holds (reading below-the-table).
#[inline]
fn place(list: &[f64], x: f64) -> (usize, usize, f64) {
    let n = list.len();
    if x <= list[0] {
        return (0, 0, 0.0);
    }
    if x >= list[n - 1] {
        return (n - 1, n - 1, 0.0);
    }
    let mut k = 1;
    while list[k] < x {
        k += 1;
    }
    (k - 1, k, (x - list[k - 1]) / (list[k] - list[k - 1]))
}

impl Table {
    /// Component `heat-pump-at-full-load`: power absorbed and heat given, W.
    #[inline]
    pub fn full_load(&self, amont: f64, aval: f64) -> (f64, f64) {
        let (j1, j2, a) = place(self.amont, amont);
        let (i1, i2, b) = place(self.aval, aval);
        let mix = |t: &Vec<Row>| (1.0 - a) * (1.0 - b) * t[i1][j1] + a * (1.0 - b) * t[i1][j2] + b * (1.0 - a) * t[i2][j1] + a * b * t[i2][j2];
        let p = 1000.0 * mix(&self.pabs);
        (p, p * mix(&self.cop))
    }
}

/// Power at rest as a share of the power at the pivot (p. 808).
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum RestShare {
    Known(f64, Proof),
    Default,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Compressor {
    OnOff,
    /// Lowest load without stops, and the COP there divided by that at full load.
    Continuous { load: f64, ratio: f64, proof: Proof },
    ContinuousDefault,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PartLoad {
    pub w_aux: f64,
    pub d_fou0: f64,
    pub lr: f64,
    pub ccp: f64,
}

/// Component `heat-pump-part-load-data` for heating or hot water. `heaviness` is 1 heavy floor to 4 warm air
/// (Table 216), `None` for hot water.
pub fn part_load(pabs_pivot: f64, share: RestShare, c: Compressor, heaviness: Option<u8>) -> Result<PartLoad, String> {
    let taux = match share {
        RestShare::Known(t, p) if (0.0..=1.0).contains(&t) => if p == Proof::Certified { t } else { 1.1 * t },
        RestShare::Default => 0.02,
        _ => return Err("heat pump: the share of the power at rest must lie between 0 and 1".into()),
    };
    let d_fou0 = match heaviness {
        None => 26.0,
        Some(1) => 32.0,
        Some(2) => 19.0,
        Some(3) => 6.0,
        Some(4) => 2.0,
        _ => return Err("heat pump: unknown weight of the emitters (Table 216)".into()),
    };
    let (lr, ccp) = match c {
        Compressor::OnOff => (1.0, 1.0),
        Compressor::ContinuousDefault => (0.4, 1.0),
        Compressor::Continuous { load, ratio, proof } => {
            if !(load > 0.0 && load <= 1.0 && ratio > 0.0 && ratio <= 2.0) {
                return Err("heat pump: the lowest load must lie above 0 and at most at 1, its COP ratio above 0 and at most at 2".into());
            }
            if proof == Proof::Certified { (load, ratio) } else { (load + 0.05, 0.9 * ratio) }
        }
    };
    if lr > 1.0 {
        return Err("heat pump: the lowest load after its correction lies above full load".into());
    }
    if lr * 0.3 - ccp * taux < 0.0 {
        return Err("heat pump: the power at rest is too large beside the lowest load (check of p. 810)".into());
    }
    Ok(PartLoad { w_aux: taux * pabs_pivot * 1000.0, d_fou0, lr, ccp })
}

/// Limits of use (p. 751): the machine stops past them. A machine that heats stops below a temperature of the source and above one downstream,
/// a machine that cools above the first and below the second.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum LimitKind {
    None,
    Either,
    Both,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct UseLimits {
    pub kind: LimitKind,
    pub cools: bool,
    pub amont: f64,
    pub aval: f64,
}

impl UseLimits {
    pub fn check(&self) -> Result<(), String> {
        let ok = |t: f64| (-50.0..=100.0).contains(&t);
        if self.kind == LimitKind::None || (ok(self.amont) && ok(self.aval)) {
            Ok(())
        } else {
            Err("heat pump: its limits of use must lie between -50 and 100 °C (p. 751)".into())
        }
    }
    #[inline]
    pub fn outside(&self, amont: f64, aval: f64) -> bool {
        let (a, b) = if self.cools { (amont > self.amont, aval < self.aval) } else { (amont < self.amont, aval > self.aval) };
        match self.kind {
            LimitKind::None => false,
            LimitKind::Either => a || b,
            LimitKind::Both => a && b,
        }
    }
}

/// What a machine on stale air can give, W: component `heat-pump-extract-air-limit`. `full` is power absorbed and heat given at full load,
/// `air` its temperature and kg/s, `lowest` the temperature to which the machine may cool it. The electricity stays that of full load
/// (reading electricity-when-the-air-is-the-limit).
#[inline]
pub fn limited_by_air(full: (f64, f64), air: (f64, f64), lowest: f64) -> (f64, f64) {
    let (pabs, brut) = full;
    if brut <= pabs {
        return full;
    }
    let from_air = air.1 * crate::room::C_A * (air.0 - lowest).max(0.0);
    (pabs, brut.min(from_air * brut / (brut - pabs)))
}

/// One machine for one use in one hour.
#[derive(Clone, Copy, Debug, Default)]
pub struct MachineHour {
    pub q_fou: f64,
    pub q_cons: f64,
    /// Load, the part of the hour at full power.
    pub tau: f64,
    /// Heat taken from the source, Wh (Eqs. 1332 and 1333).
    pub taken: f64,
    /// Electricity of its compressor, Wh, without what it uses at rest. A machine that cools gives it to the source too.
    pub run: f64,
}

/// Component `heat-pump-in-an-hour` on outdoor air, for heating, for cooling or for hot water alone. `full` is power
/// absorbed and heat given at full load, `free` the part of the hour that hot water left.
#[inline]
pub fn in_an_hour(rules: &Rules, p: &PartLoad, limits: &UseLimits, full: (f64, f64), amont: f64, aval: f64, q_req: f64, called: bool, free: f64) -> Result<MachineHour, String> {
    let (pabs, brut) = full;
    if !(pabs > p.w_aux && p.lr * pabs > p.ccp * p.w_aux) {
        return Err("heat pump: at full load it absorbs less than at rest (p. 816)".into());
    }
    let rest = if called { p.w_aux * free } else { 0.0 };
    let whole = brut * free;
    let able = if limits.outside(amont, aval) { 0.0 } else { whole };
    let given = q_req.min(able);
    let rest = if given > 0.0 && called && rules.rest_beside_water == RestBesideWater::WholeHour { p.w_aux } else { rest };
    if !(given > 0.0) {
        return Ok(MachineHour { q_cons: rest, ..Default::default() });
    }
    let comp_pc = pabs - p.w_aux;
    let comp = comp_pc * free;
    let lr = given / whole;
    let (run, start) = if p.lr == 1.0 {
        (comp * lr, comp * 0.5 * lr * (1.0 - lr) / p.d_fou0)
    } else {
        let cop_net = whole / comp;
        let ccp_net = p.lr * comp_pc * p.ccp / (p.lr * pabs - p.ccp * p.w_aux);
        if lr >= p.lr {
            (given / (cop_net * (1.0 + (ccp_net - 1.0) * (1.0 - lr) / (1.0 - p.lr))), 0.0)
        } else {
            let at_least = whole * p.lr / (cop_net * ccp_net);
            let x = lr / p.lr;
            (at_least * (1.0 - (p.lr - lr) / p.lr), at_least * 0.5 * x * (1.0 - x) / p.d_fou0)
        }
    };
    Ok(MachineHour { q_fou: given, q_cons: if called { run + start + rest } else { 0.0 }, tau: given / able, taken: (given - run - start).max(0.0), run: run + start })
}

/// Component `heat-pump-in-an-hour` for the cooling of a machine that may have made hot water first: `left` is the part of the hour after it.
/// The machine needs a quarter of an hour to change over (Eq. 1294, p. 814), and then only rests.
#[inline]
pub fn cool_in_an_hour(rules: &Rules, p: &PartLoad, limits: &UseLimits, full: (f64, f64), amont: f64, aval: f64, q_req: f64, called: bool, left: f64) -> Result<MachineHour, String> {
    let time = if left < 1.0 { (left - 0.25).max(0.0) } else { left };
    let mut o = in_an_hour(rules, p, limits, full, amont, aval, q_req, called, time)?;
    if called && left < 1.0 && !(o.q_fou > 0.0 && rules.rest_beside_water == RestBesideWater::WholeHour) {
        o.q_cons += p.w_aux * (left - time);
    }
    Ok(o)
}

/// Component `heat-pump-hot-water-before-heating`: the hot water of a machine that also heats. `rooms_season`: the season of its heating or of its
/// cooling, in which its power at rest counts there (p. 819).
#[inline]
pub fn hot_water_first(w_aux: f64, limits: &UseLimits, full: (f64, f64), amont: f64, aval: f64, q_req: f64, rooms_season: bool) -> MachineHour {
    let able = if limits.outside(amont, aval) { 0.0 } else { full.1 };
    let given = q_req.min(able);
    let lr = if able > 0.0 { given / able } else { 0.0 };
    let rest = if rooms_season { 0.0 } else { (1.0 - lr) * w_aux };
    MachineHour { q_fou: given, q_cons: full.0 * lr + rest, tau: lr, taken: (given - (full.0 - w_aux) * lr).max(0.0), run: (full.0 - w_aux) * lr }
}
