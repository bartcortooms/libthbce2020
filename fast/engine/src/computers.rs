//! Component `radiator-with-computers`, sheet 16.14 (pp. 1663 to 1670): electric radiators whose heat comes from computers that work for others, with an electric element for what these cannot give.
//! The electricity of the computing does not count for the building. Standby, the element, what a poor power supply loses and a thousandth of the computing do.

/// Equal radiators together: the number of them, and of one the W with everything on, those of the computers at full load, those at rest, and the efficiency of the supply of the computers, a part of 1.
#[derive(Clone, Copy, Debug)]
pub struct Computers {
    pub number: f64,
    pub full: f64,
    pub computing: f64,
    pub rest: f64,
    pub supply: f64,
}

/// One hour, in Wh: the heat for the rooms, the electricity of the computers, and the electricity that counts.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct ComputersHour {
    pub given: f64,
    pub computing: f64,
    pub counted: f64,
}

/// A better supply than this earns nothing (Eq. 3142), and this part of the computing counts for the time without internet (Eq. 3146).
const USUAL_SUPPLY: f64 = 0.95;
const CUT_OFF: f64 = 0.001;

impl Computers {
    pub fn check(&self) -> Result<(), String> {
        let ok = self.number >= 1.0 && self.full > 0.0 && self.computing >= 0.0 && (0.0..=self.full).contains(&self.rest) && self.supply > 0.0 && self.supply <= 1.0;
        if ok { Ok(()) } else { Err("radiators with computers: one or more, with a power at rest that is no more than the full one, and a supply with an efficiency up to 1 (Table 396)".into()) }
    }

    /// Eqs. 3134 to 3146, with the readings that the specification chose: nothing outside the season, and at rest only the heat that is asked.
    pub fn hour(&self, asked: f64, season: bool) -> ComputersHour {
        if !season {
            return ComputersHour::default();
        }
        let rest = self.number * self.rest;
        let computing = self.number * self.computing;
        let without_element = rest + computing / self.supply;
        let given = asked.min(self.number * self.full);
        let (computing, element) = if given <= rest {
            (0.0, 0.0)
        } else if given <= without_element {
            (computing.min(self.supply * (given - rest)), 0.0)
        } else {
            (computing, given - without_element)
        };
        let lost = (1.0 / self.supply - 1.0 / USUAL_SUPPLY).max(0.0) * computing;
        ComputersHour { given, computing, counted: rest + lost + element + CUT_OFF * computing }
    }
}
