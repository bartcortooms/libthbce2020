//! Component `district-network-substation` (pp. 935 to 940): heat from a network in the street, through one or several equal substations.

/// Its data, and for the Cep,nr the renewable and recovered share of the heat of the network, `RatENR_rdch` (p. 1371).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Substation {
    /// Of one, W, and how many there are.
    power: f64,
    number: f64,
    /// Heat lost by one for each degree, W/K, and the temperature and weight of the side of the network.
    h: f64,
    theta: f64,
    weight: f64,
    pub renewable: f64,
}

/// Heat given, heat taken from the network, Wh, and the part of the hour that it took at full power.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct SubstationHour {
    pub given: f64,
    pub taken: f64,
    pub load: f64,
}

/// Table 247 (p. 938): `Bss` by the kind of network and the class of insulation 1 to 4, and Table 248 (p. 939): temperature and weight.
const B: [[f64; 4]; 4] = [[4.9, 4.4, 4.0, 3.5], [4.3, 3.9, 3.5, 3.1], [3.9, 3.5, 3.2, 2.8], [3.7, 3.3, 3.0, 2.6]];
const SIDE: [(f64, f64); 4] = [(105.0, 0.6), (150.0, 0.4), (110.0, 0.5), (180.0, 0.4)];

impl Substation {
    /// `network`: 0 water of low temperature, 1 of high temperature, 2 steam of low pressure, 3 of high pressure. `kw`: the nominal power of one.
    pub fn new(network: usize, insulation: usize, kw: f64, number: usize, renewable: f64) -> Result<Substation, String> {
        if network > 3 || !(1..=4).contains(&insulation) || !(kw > 0.0) || number == 0 || !(0.0..=1.0).contains(&renewable) {
            return Err("substation: a kind, a class, a power, a number or a share that is not possible".into());
        }
        // Eq. 1473: the power in kW divided by 1000, as printed.
        let h = B[network][insulation - 1] * (kw / 1000.0).cbrt();
        Ok(Substation { power: 1000.0 * kw, number: number as f64, h, theta: SIDE[network].0, weight: SIDE[network].1, renewable })
    }

    /// W of all of them.
    pub fn power(&self) -> f64 {
        self.power * self.number
    }

    /// Eqs. 1467 to 1483 for one use. `free`: the part of the hour that is left. `counts`: the part for which its losses count, from its load.
    pub fn hour(&self, asked: f64, water: f64, around: f64, free: f64, counts: impl Fn(f64) -> f64) -> SubstationHour {
        let most = self.power * free;
        let one = (asked / self.number).min(most);
        let load = one / most;
        let mean = self.weight * self.theta + (1.0 - self.weight) * water;
        let lost = counts(load) * self.h * (mean - around);
        let given = self.number * one;
        SubstationHour { given, taken: given + self.number * lost, load }
    }
}
