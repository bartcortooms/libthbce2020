//! Several buildings on one plant, for the use of energy (`flat_building_cep.rs`) and the summer comfort (`flat_building_dh.rs`): what each of them uses.
//!
//! What a generation uses goes to its groups by what each asks of it in the hour, for each service apart (`demand-shares-of-a-generation`, Eqs. 990 to 1004, pp. 666 to 669, and
//! `energy-of-a-generation-by-group`, Eqs. 1484 to 1486, pp. 948 and 949), and a building has what its groups have (`energy-use-of-a-zone-or-building`, Eqs. 2516 and 2517, pp. 1391 and 1392).
//! Its own electricity then lowers what each building imports (`own-electricity-of-a-building`, Eqs. 2518 to 2538, pp. 1392 to 1394), and Eqs. 2462 to 2489 (pp. 1375 to 1377) make the Cep and the Cep,nr of each.

use crate::calendar::HOURS;
use crate::flat::{Reader, R};

/// Which building everything belongs to. Buildings count from 0.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Buildings {
    pub count: usize,
    /// The building of each zone.
    pub of_zone: Vec<usize>,
    /// Where each generation that heats or makes hot water stands: what it loses only warms its groups there (Eqs. 988 and 989, p. 666).
    pub of_generation: Vec<usize>,
    /// The zones that share each car park.
    pub park_zones: Vec<Vec<usize>>,
    /// What the panels on each building make in the hours of the year, Wh. Empty without.
    pub panels: Vec<Vec<f64>>,
    /// The buildings were not in the input: there is one.
    pub given: bool,
}

impl Buildings {
    /// Everything in one building.
    pub fn one(zones: usize, generations: usize, parks: usize) -> Self {
        Buildings { count: 1, of_zone: vec![0; zones], of_generation: vec![0; generations], park_zones: vec![(0..zones).collect(); parks], panels: vec![Vec::new()], given: false }
    }

    /// The building of each group. `ranges`: the groups of each zone.
    pub fn of_groups(&self, ranges: &[std::ops::Range<usize>]) -> Vec<usize> {
        ranges.iter().zip(&self.of_zone).flat_map(|(r, b)| r.clone().map(move |_| *b)).collect()
    }

    /// The list of the building of each zone, and the building of each generation. May be left out or empty, and then there is one building and nothing follows.
    pub(crate) fn read(r: &mut Reader, zones: usize, generations: usize, parks: usize) -> R<Self> {
        let mut b = Buildings::one(zones, generations, parks);
        if r.at == r.v.len() {
            return Ok(b);
        }
        let of_zone = r.many(zones, |r| r.index(zones - 1))?;
        if of_zone.is_empty() {
            return Ok(b);
        }
        if of_zone.len() != zones {
            return Err("BUILDINGS: every zone needs its building".into());
        }
        let count = of_zone.iter().max().map_or(0, |m| m + 1);
        if (0..count).any(|b| !of_zone.contains(&b)) {
            return Err("BUILDINGS: a building without a zone. They count from 0 and leave no number out".into());
        }
        b.of_generation = (0..generations).map(|_| r.index(count - 1)).collect::<R<Vec<_>>>()?;
        (b.count, b.of_zone, b.given, b.panels) = (count, of_zone, true, vec![Vec::new(); count]);
        Ok(b)
    }

    /// Behind that, for the use of energy: the list of zones of each car park, and for each building a flag and with 1 what its own panels make.
    pub(crate) fn read_energy(&mut self, r: &mut Reader) -> R<()> {
        if !self.given {
            return Ok(());
        }
        let zones = self.of_zone.len();
        for p in &mut self.park_zones {
            *p = r.many(zones, |r| r.index(zones - 1))?;
            if p.is_empty() || p.iter().enumerate().any(|(n, z)| p[..n].contains(z)) {
                return Err("BUILDINGS: a car park that no zone shares, or one zone twice".into());
            }
        }
        for p in &mut self.panels {
            if r.flag()? {
                *p = (0..HOURS).map(|_| r.num()).collect::<R<Vec<_>>>()?;
            }
        }
        Ok(())
    }
}

/// The parts of the buildings in what a generation does for one service in an hour (Eqs. 990 to 1001). Each of its networks adds what it asks for with the parts of its groups in that.
#[derive(Clone, Debug)]
pub struct Shares {
    by_demand: Vec<f64>,
    by_area: Vec<f64>,
}

impl Shares {
    pub fn new(buildings: usize) -> Self {
        Shares { by_demand: vec![0.0; buildings], by_area: vec![0.0; buildings] }
    }
    pub fn clear(&mut self) {
        self.by_demand.fill(0.0);
        self.by_area.fill(0.0);
    }
    /// A group in `building` with the part `part` of what a network asks: `q` in Wh with its losses, 0 or above, and the m² that it serves.
    #[inline]
    pub fn add(&mut self, building: usize, q: f64, area: f64, part: f64) {
        self.by_demand[building] += q * part;
        self.by_area[building] += area * part;
    }
    /// The part of a building: by demand, or by floor area in an hour in which nobody asks for anything. One building has everything.
    #[inline]
    pub fn of(&self, building: usize) -> f64 {
        if self.by_demand.len() == 1 {
            return 1.0;
        }
        let asked: f64 = self.by_demand.iter().sum();
        let l = if asked > 0.0 { &self.by_demand } else { &self.by_area };
        let all: f64 = l.iter().sum();
        if all > 0.0 { l[building] / all } else { 0.0 }
    }
}

/// What each building uses in an hour, or in a year: Wh of electricity by use, of other energy, and that of networks which is not renewable. The places are those of `flat_building_cep.rs`.
#[derive(Clone, Debug)]
pub struct Book {
    pub used: Vec<[f64; 8]>,
    pub fuels: Vec<[f64; 7]>,
    pub network_nr: Vec<f64>,
}

impl Book {
    pub fn new(buildings: usize) -> Self {
        Book { used: vec![[0.0; 8]; buildings], fuels: vec![[0.0; 7]; buildings], network_nr: vec![0.0; buildings] }
    }
    pub fn clear(&mut self) {
        self.used.fill([0.0; 8]);
        self.fuels.fill([0.0; 7]);
        self.network_nr.fill(0.0);
    }
    #[inline]
    pub fn used(&mut self, place: usize, wh: f64, by: &Shares) {
        self.used.iter_mut().enumerate().for_each(|(b, u)| u[place] += wh * by.of(b));
    }
    #[inline]
    pub fn fuel(&mut self, place: usize, wh: f64, by: &Shares) {
        self.fuels.iter_mut().enumerate().for_each(|(b, u)| u[place] += wh * by.of(b));
    }
    #[inline]
    pub fn not_renewable(&mut self, wh: f64, by: &Shares) {
        self.network_nr.iter_mut().enumerate().for_each(|(b, u)| *u += wh * by.of(b));
    }
}

/// Component `own-electricity-of-a-building`, Eqs. 2518 to 2529 (pp. 1392 to 1394): what the panels make for a building that uses `used` Wh, and what of that it uses itself. `own`: of the panels on it.
/// `plot`: of those on the plot, which the buildings share by what each uses of `all`. In an hour in which nobody uses anything no building has them (reading nobody-uses-electricity).
#[inline]
pub fn own_electricity(used: f64, own: f64, plot: f64, all: f64) -> [f64; 2] {
    let made = own + if all > 0.0 { plot * (used / all) } else { 0.0 };
    [made, made.min(used)]
}

/// Primary energy of 1 kWh of electricity. Fossil energy and wood have 1, and wood 0 in the Cep,nr (Tables 332 and 333, pp. 1367 and 1371).
const OF_ELECTRICITY: f64 = 2.3;

/// Component `cep-of-a-building`, Eqs. 2487 to 2489 (p. 1377): the Cep and the Cep,nr, kWh/m² of primary energy. `bought`: imported electricity by use with the appliances last, which do not count, Wh.
/// `fuels`: gas for heating and hot water, wood for heating, energy of a network for heating, hot water and cooling, of which `network_nr` is not renewable, and wood for hot water. `lump`: the lump sum for cooling, kWh/m².
pub fn cep(bought: &[f64; 8], fuels: &[f64; 7], network_nr: f64, lump: f64, reference: f64) -> [f64; 2] {
    let per = 1000.0 * reference;
    let electricity = bought[..7].iter().sum::<f64>() / per + lump;
    let nr = OF_ELECTRICITY * electricity + (fuels[0] + fuels[1] + network_nr) / per;
    [nr + (fuels[2] + fuels[3..].iter().sum::<f64>() - network_nr) / per, nr]
}
