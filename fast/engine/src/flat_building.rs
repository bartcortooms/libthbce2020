//! The way in for the Bbio of a building with one or more zones of houses or flats, as numbers. A house of one group keeps its own way in, `flat.rs`.
//!
//! # The list of numbers
//!
//! All numbers are finite. A flag is 0 or 1. Areas are in m², heights in m, air in m³/h.
//!
//! The building:
//! 1. `VERSION` of this file.
//! 2. The number of zones, and then each zone.
//!
//! A zone:
//! 1. Its use, `Usage_number`: 1 houses, 2 collective housing (component `kind-of-residential-building`).
//! 2. Its timetables: 0 for those of the method, which are built in, or the number that `Desk::timetables` gave. They hold the setpoints, the hours, the heat of
//!    people and appliances, and the kinds of rooms with their shares (`zone-schedules`, `occupants-and-internal-gains`).
//! 3. Flag: the groups share their air (`zone-air-balance` with `imaginary-hall`). That is what the text says of every zone. 0 gives each group a balance of
//!    its own and no hall, for which the specification has no component.
//! 4. Flag: air crosses the zone. 1 only if all its flats go through and their inside doors leave a gap: `logements_traversants_ete` and
//!    `portes_detalonnees` of `zone-wind-leaks`. Not used for use 1.
//! 5. Altitude of the site, `z`, and 6. height of the lowest point of the zone above the ground, `h_plancher` (`zone-air-balance`).
//! 7. The number of groups, and then each group.
//!
//! A group:
//! 1. Flag: air crosses its flats through open windows, `flats_crossed` of `window-airflow`. Not used for use 1.
//! 2. Its air inlets, six numbers (`zone-air-balance`): flag self-regulating, `M`, `M_prime` (m³/h), `dP_1`, `dP_2` (Pa) and `r`. Without inlets: 0, 0, 0, 0, 0, 1.
//!    The specification counts them in the Bbio (`bbio-ventilation`, reading inlets-of-the-project). With the option `none` of that reading they are ignored.
//! 3. The list of `Flat::part` for the rooms of this group alone, from its own version number to its last inner window. In it:
//!    - area: `A_gr`. Reference area: `SREF_gr` of `reference-area`, for both uses the living area.
//!    - adults: `N_adeq` of the whole zone times `A_gr / A_z`. `N_adeq` is in `occupants-and-internal-gains`: `schedule::adult_equivalents` for use 1,
//!      and for use 2 `adult_equivalents_of_flats` with the area of the dwelling rooms, `A_z` times their share.
//!    - q4: `Q_4Pa_surf` of `zone-wind-leaks` after its corrections, see `air::q_4pa_surf`. The leaks of a zone are added up and shared out by area.
//!    - height and band: `h_zone`, and the row of Table 23 from `air::wind_band`. They belong to the zone, so all its groups must have the same.
//!    - draught: `Httf` of `window-airflow`. 1.5 for flats, both times.
//!    - supply and extract: `q_spec_souffle` and `q_spec_repris` of `bbio-ventilation-flows` for the rooms of this group, both positive as for a house.
//!    - start: temperature of the air, 19 °C, of the mass, 18 °C, and the moisture outdoors in the first hour (`group-heat-balance`, `water-balance-of-a-group`).
//!    - facets, windows and conductances: only what bounds this group. What stands between two dwellings: `contact-between-dwellings`.
//!
//! # The answer
//!
//! 1. The building: Bbio, needs of heating, cooling and light in kWh/m², and reference area (`bbio-of-a-zone-or-building`).
//! 2. Each zone in turn: the same five numbers for the zone, and then for each of its groups its reference area and the numbers of `BbioAnswer::numbers`.
//! 3. If asked, every hour of the first group, `flat::LOOK` numbers each, then those of the next group.

use crate::air::*;
use crate::bbio::{bbio_of_a_zone_or_building, points};
use crate::flat::*;
use crate::openings::windows_crossed;
use crate::rules::*;
use crate::schedule::schedule;
use crate::usage::Use;
use crate::year::*;

/// Changes with every change of the layout above. The part of a group also has the version of `flat.rs`.
pub const VERSION: f64 = 1.0;

/// A group of rooms of a zone.
#[derive(Clone, Debug)]
pub struct GroupPart {
    pub crossed: bool,
    pub inlets: Inlets,
    pub flat: Flat,
}

#[derive(Clone, Debug)]
pub struct ZonePart {
    pub usage: u8,
    pub timetables: usize,
    pub shares_air: bool,
    pub crossed: bool,
    pub z: f64,
    pub h_plancher: f64,
    pub groups: Vec<GroupPart>,
}

/// Points, needs and reference area of a zone or a building.
#[derive(Clone, Copy, Debug)]
pub struct Total {
    pub bbio: f64,
    pub needs: [f64; 3],
    pub reference: f64,
}

pub struct BuildingAnswer {
    pub total: Total,
    /// Each zone with its groups.
    pub zones: Vec<(Total, Vec<BbioAnswer>)>,
    /// `LOOK` numbers of every hour of each group, if they were asked for.
    pub hours: Vec<Vec<f64>>,
}

fn total(parts: &[(f64, [f64; 3])]) -> R<Total> {
    let (reference, needs) = bbio_of_a_zone_or_building(parts)?;
    Ok(Total { bbio: points(needs), needs, reference })
}

fn group(r: &mut Reader) -> R<GroupPart> {
    let crossed = r.flag()?;
    let self_regulating = r.flag()?;
    let [m, m_prime, dp_1, dp_2, back] = r.list()?;
    if m < 0.0 || m_prime < 0.0 || !(0.0..=1.0).contains(&back) || self_regulating && !(dp_1 > 0.0 && dp_2 > dp_1) {
        return Err("building: air inlets with values that are not possible".into());
    }
    Ok(GroupPart { crossed, inlets: Inlets { self_regulating, m, m_prime, dp_1, dp_2, r: back }, flat: Flat::part(r)? })
}

fn zone(r: &mut Reader) -> R<ZonePart> {
    let usage = r.index(2)? as u8;
    if usage == 0 {
        return Err("building: the use of a zone is 1 for houses or 2 for flats".into());
    }
    let timetables = r.index(10_000)?;
    let (shares_air, crossed) = (r.flag()?, r.flag()?);
    let [z, h_plancher] = r.list()?;
    let groups = r.many(1000, group)?;
    let Some(first) = groups.first() else {
        return Err("building: a zone needs at least one group".into());
    };
    if groups.iter().any(|g| g.flat.height != first.flat.height || g.flat.band != first.flat.band) {
        return Err("building: the height and the wind belong to the zone, and its groups have different ones".into());
    }
    if groups.iter().any(|g| !(g.flat.reference > 0.0)) {
        return Err("building: every group needs a reference area above 0".into());
    }
    Ok(ZonePart { usage, timetables, shares_air, crossed, z, h_plancher, groups })
}

pub fn read(v: &[f64]) -> R<Vec<ZonePart>> {
    let r = &mut Reader { v, at: 0 };
    if r.num()? != VERSION {
        return Err(format!("building: this program reads layout {VERSION}"));
    }
    let zones = r.many(1000, zone)?;
    r.end()?;
    if zones.is_empty() { Err("building: there is no zone".into()) } else { Ok(zones) }
}

impl ZonePart {
    /// The balance of the air of each group, with its share of the leaks of the zone: `zone-wind-leaks`.
    fn balances(&self, rules: &Rules) -> R<Vec<AirBalance>> {
        let crossed = air_crosses(self.usage, self.crossed);
        let skins: Vec<Skin> = self.groups.iter().map(|g| Skin { facade: g.flat.facade, roof: g.flat.roof, q_4pa_surf: g.flat.q4 }).collect();
        let shared = shared_leaks(&skins);
        if self.shares_air && !shared.iter().any(|(f, t)| f + t > 0.0) {
            return Err("building: a zone without any leak has no air balance in this program: give a permeability above 0".into());
        }
        let none = Inlets { self_regulating: false, m: 0.0, m_prime: 0.0, dp_1: 0.0, dp_2: 0.0, r: 1.0 };
        let mut all = Vec::with_capacity(shared.len());
        for (g, (c_def_facade, c_def_toit)) in self.groups.iter().zip(shared) {
            let leaks = Leaks { c_def_facade, c_def_toit, ..g.flat.leaks(rules, crossed) };
            let inlets = if rules.bbio_inlets == BbioInlets::None { none } else { g.inlets };
            let new = if self.shares_air { AirBalance::of_a_group } else { AirBalance::new };
            all.push(new(rules, leaks, inlets, self.z, self.h_plancher, g.flat.height)?);
        }
        Ok(all)
    }
}

impl Desk {
    /// Takes the timetables of a zone, in the form of `year/scenarios.json` of the specification (`schedule::read`), and gives their number, from 1.
    pub fn timetables(&mut self, text: &str) -> R<usize> {
        let t = crate::schedule::read(&crate::json::parse(text)?)?;
        if let Some(i) = self.others.iter().position(|x| *x == t) {
            return Ok(i + 1);
        }
        self.others.push(t);
        Ok(self.others.len())
    }

    /// The Bbio of a building, whose zones do not touch each other's results.
    pub fn building_answer(&mut self, place: usize, rules: usize, zones: &[ZonePart], every_hour: bool) -> R<BuildingAnswer> {
        let r = &self.rules.get(rules).ok_or("flat: no such set of rules")?.1;
        for z in zones {
            if z.timetables > self.others.len() {
                return Err("building: no such timetables".into());
            }
            if !self.schedules.iter().any(|x| (x.0, x.1) == (rules, z.timetables)) {
                let t = if z.timetables == 0 { &self.timetables } else { &self.others[z.timetables - 1] };
                self.schedules.push((rules, z.timetables, schedule(r, t, &self.hours)));
            }
        }
        let p = self.places.get_mut(place).and_then(Option::as_mut).ok_or("flat: no such place")?;
        let mut answers = Vec::with_capacity(zones.len());
        let mut every = Vec::new();
        for z in zones {
            let t = if z.timetables == 0 { &self.timetables } else { &self.others[z.timetables - 1] };
            let s = self.schedules.iter().find(|x| (x.0, x.1) == (rules, z.timetables)).map(|x| &x.2).ok_or("building: no timetables")?;
            let usage = if z.usage == 1 { Use::house(t, s) } else { Use::flats(t, s) };
            let ready: Vec<Ready> = z.groups.iter().zip(z.balances(r)?).map(|(g, b)| p.ready(r, &g.flat, b, windows_crossed(z.usage, g.crossed))).collect();
            let rooms = ready.iter().zip(&z.groups).map(|(x, g)| x.rooms(r, usage, &self.hours, &p.climate, &g.flat, None)).collect::<R<Vec<_>>>()?;
            let mut plants: Vec<BbioPlant> = z.groups.iter().map(|g| BbioPlant { climate: &p.climate, q_souffle: g.flat.supply, q_repris: g.flat.extract }).collect();
            let mut hours: Vec<Vec<f64>> = vec![Vec::new(); z.groups.len()];
            let mut look = |k: usize, t: &Trace| {
                if every_hour {
                    hours[k].extend_from_slice(&look_at(r, t));
                }
            };
            let results = if z.shares_air {
                run_zone(&rooms, &mut plants, look)?
            } else {
                let mut all = Vec::with_capacity(rooms.len());
                for (k, (x, plant)) in rooms.iter().zip(&mut plants).enumerate() {
                    all.push(run(x, plant, |t| look(k, t))?);
                }
                all
            };
            every.append(&mut hours);
            let groups: Vec<BbioAnswer> = results.into_iter().zip(&z.groups).map(|(x, g)| BbioAnswer::new(x, g.flat.reference)).collect();
            let parts: Vec<_> = groups.iter().zip(&z.groups).map(|(a, g)| (g.flat.reference, a.needs)).collect();
            answers.push((total(&parts)?, groups));
        }
        let parts: Vec<_> = answers.iter().map(|(t, _)| (t.reference, t.needs)).collect();
        Ok(BuildingAnswer { total: total(&parts)?, zones: answers, hours: every })
    }

    /// The same with the numbers described above, in and out. `follow` is there for the form of the other ways in and must be empty.
    pub fn building(&mut self, place: usize, rules: usize, v: &[f64], follow: &[f64], every_hour: bool) -> R<Vec<f64>> {
        if !follow.is_empty() {
            return Err("building: it cannot follow another calculation".into());
        }
        let zones = read(v)?;
        let a = self.building_answer(place, rules, &zones, every_hour)?;
        let mut out = Vec::new();
        let add = |t: &Total, out: &mut Vec<f64>| out.extend([t.bbio, t.needs[0], t.needs[1], t.needs[2], t.reference]);
        add(&a.total, &mut out);
        for ((t, groups), z) in a.zones.iter().zip(&zones) {
            add(t, &mut out);
            for (x, g) in groups.iter().zip(&z.groups) {
                out.push(g.flat.reference);
                out.extend(x.numbers());
            }
        }
        out.extend(a.hours.into_iter().flatten());
        Ok(out)
    }
}
