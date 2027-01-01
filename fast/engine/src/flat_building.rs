//! The way in for the Bbio of a building with one or more zones, as numbers: homes and the other uses of `usage::KNOWN`. A house of one group keeps its own way in, `flat.rs`.
//!
//! # The list of numbers
//!
//! All numbers are finite. A flag is 0 or 1. Areas are in m², heights in m, air in m³/h.
//!
//! The building:
//! 1. `VERSION` of this file.
//! 2. The number of zones, and then each zone.
//! 3. May be left out: the list of sunspaces, glazed spaces without heating (`buffer-space-heated-side`, `glazed-buffer-space-control` and `glazed-buffer-space`, pp. 104 to 127). The summer comfort and the use of energy have
//!    the same list. Each has:
//!    - the list of masks for its faces and for what stands behind it, each as in `flat.rs`;
//!    - the list of its outer walls: `A_ue` in m², alpha and beta in degrees, `U_ue` in W/(m²·K), `S_we_sp`, `S_we_ap`, `T_le_sp`, `T_le_ap`, `Rouv_max`, and its mask, 0 for none or from 1 its place in that list;
//!    - `A_et` in m², which may be 0, `U_et_pb` in W/(m²·K), `Q_v_et_base` in m³/h and `Httf_et` in m;
//!    - its blinds: 0 none, 1 inside, 2 outside, or 3, 4 and 5 for the same with a list of inlets at the end; `V_ventc_lim` in m/s, 15 by default; `Part_ouv_et_inocc`;
//!    - the list of the groups behind it, one or several, of one zone or of several. They share the heat that the space takes, each by its own W/K (Eqs. 106 to 108, p. 123), and each gets the sun and the light behind the space on its own walls and windows. Each has the number of the group, counted through the building from 0; the W/K of the walls and bridges between it and the space, without any factor;
//!      the list of these walls and bridges for the sun, each with its m² that take all sunlight, the same in the adaptive comfort period (only read for the summer comfort), alpha, beta, the flag `around` and the kind as for a facet of `flat.rs` (`flat::facet`, with the four numbers of a planted wall),
//!      and its mask; and the list of its windows towards the space, by their place from 0 among the windows of the group;
//!    - only with blinds of 3 to 5: the list of the groups, among these, whose air inlets take the air of the space. It enters at the temperature of the space and with the moisture of outdoors (T_AN, pp. 142 and 307, and the readings
//!      `inlets-behind-a-buffer-space` and `air-from-a-buffer-space`). The text has one temperature for all inlets of a group, so give the group if most of them are behind the space. The leaks stay those of outdoors.
//!      These walls and bridges are not in the conductance and the facets of the group. The areas for its leaks do count them. The windows are in its list like the others, with a share that opens of 0 (p. 255).
//!    A space may stand between groups of several zones, and takes heat from all of them in the same hour. The groups in the list are then those of all these zones, by their number in the building.
//!
//! A zone:
//! 1. Its use, `Usage_number` of Table 4 (p. 57): 1 houses, 2 collective housing (component `kind-of-residential-building`), 3 offices, 4 primary and 5 secondary
//!    schools, 6 libraries, 7 universities, 12 nurseries, 25 municipal and school and 28 private sports halls, 26 school
//!    canteens with one meal a day and 27 with three, 13 restaurants that are open all day, 14 with one meal on five days, 15 with two on seven days and 16 with two on six days,
//!    17 shops, 18 changing rooms alone, 10 hotels with one or two stars and 11 with three to five by day, 21 health establishments by day, 22 airport terminals, 23 industry and crafts day and night and 24 from 8 to 18 o'clock. Most of what differs between them is input: the timetables of 2, the kinds of rooms in 4, leaks (Table 30, `air::q_4pa_surf`) and hot water (Table 277, pp. 1053 and 1054, where
//!    use 16 has the 4.7 litres of the workbook by the reading `restaurant-open-six-days` of `hot-water-needs-of-other-uses`).
//! 2. Its timetables: 0 for those of the method, which are built in, or the number that `Desk::timetables` gave. They hold the setpoints, the hours, the heat of
//!    people and appliances, and the kinds of rooms with their shares (`zone-schedules`, `occupants-and-internal-gains`). A use from 3 on needs timetables of
//!    its own, never 0, with `is_hab` 0 for each kind of rooms. The workbook of p. 1409 has the text `0;5` in one cell of the sheets of the uses 18, 25 and 28, the third week of August of the changing rooms: that is 0.5, and this program refuses a text.
//!    The sheets of 23 and 24 have 0.5 for the last week of December, also in `p_occ`, `p_ch` and `p_fr`, which the text does not define: p. 25 only says "dernière semaine de l'année occupée à 50 %". Give the numbers as they are, and choose an option of the reading `zone-schedules.half-a-week`:
//!    `whole-week` or `holidays`. By its default, `undefined`, such a zone is refused.
//! 3. How the groups share their air (`zone-air-balance`). 1 through an imaginary hall (`imaginary-hall`), which is what the text says of every zone without a real one. From 2 on through a real hall, a group for circulation
//!    (pp. 133, 134 and 158): 2 for the first group of the zone, 3 for the second, and so on. It is a group like the others. 0 gives each group a balance of
//!    its own and no hall, for which the specification has no component.
//! 4. Flag: air crosses the zone. 1 only if all its flats go through and their inside doors leave a gap: `logements_traversants_ete` and
//!    `portes_detalonnees` of `zone-wind-leaks`. Only used for use 2: Table 22 decides for the others.
//! 5. Altitude of the site, `z`, and 6. height of the lowest point of the zone above the ground, `h_plancher` (`zone-air-balance`).
//! 7. The number of groups, and then each group.
//!
//! A group:
//! 1. Flag: air crosses its flats through open windows, `flats_crossed` of `window-airflow`. Only used for use 2: Table 43 decides for the others.
//! 2. Its air inlets, six numbers (`zone-air-balance`): flag self-regulating, `M`, `M_prime` (m³/h), `dP_1`, `dP_2` (Pa) and `r`. Without inlets: 0, 0, 0, 0, 0, 1.
//!    The specification counts them in the Bbio (`bbio-ventilation`, reading inlets-of-the-project). With the option `none` of that reading they are ignored.
//! 3. The list of `Flat::part` for the rooms of this group alone, from its own version number to its last inner window. In it:
//!    - area: `A_gr`. Reference area: `SREF_gr` of `reference-area`, for the uses 1 and 2 the living area, for all others the useful area.
//!    - adults: `N_adeq` of the whole zone times `A_gr / A_z`. `N_adeq` is in `occupants-and-internal-gains`: `schedule::adult_equivalents` for use 1,
//!      and for use 2 `adult_equivalents_of_flats` with the area of the dwelling rooms, `A_z` times their share. Not used from use 3 on: give 0.
//!    - q4: `Q_4Pa_surf` of `zone-wind-leaks` after its corrections, see `air::q_4pa_surf`. The leaks of a zone are added up and shared out by area.
//!    - height and band: `h_zone`, and the row of Table 23 from `air::wind_band`. They belong to the zone, so all its groups must have the same.
//!    - draught: `Httf` of `window-airflow`. 1.5 for flats, both times.
//!    - supply and extract: `q_spec_souffle` and `q_spec_repris` of `bbio-ventilation-flows` for the rooms of this group, both positive as for a house.
//!      Not used from use 3 on, where they follow from use, reference area and hour: give 0.
//!    - start: temperature of the air, 19 °C, of the mass, 18 °C, and the moisture outdoors in the first hour (`group-heat-balance`, `water-balance-of-a-group`).
//!    - who opens a window: the noise class of each window can say that a control does, see `opening` in `flat.rs`.
//!    - facets, windows and conductances: only what bounds this group. What stands between two dwellings: `contact-between-dwellings`.
//! 4. Only from use 3 on, the rooms of this group for daylight and lamps (`rooms-and-lamps-of-other-uses`). A group of homes ends with 3.
//!    - Flag `baies_type_1`: its halls of large volume have roof windows that are spread evenly. 0 without halls.
//!    - The number of kinds of rooms, and for each three numbers: `type_local` as its place, from 0, in `table_78::ROOMS`, `Ratio_local`, its share of `A_gr`, and
//!      `Ratio_ecl_nat`, the share of its floor that daylight reaches. A kind may come twice, with another share. These are the rooms of the group. Those of the
//!      timetables, for people and appliances, are of the whole zone.
//!    - For each window of the list in 3, in the same order, `type_baie_l` of `group-windows`: 1 a roof window that is spread evenly over a hall, 0 another
//!      window of a hall, 2 a window of any other room.
//!
//! # The answer
//!
//! 1. The building: Bbio, needs of heating, cooling and light in kWh/m², and reference area (`bbio-of-a-zone-or-building`).
//! 2. Each zone in turn: the same five numbers for the zone, and then for each of its groups its reference area and the numbers of `BbioAnswer::numbers`.
//! 3. If asked, every hour of the first group, `flat::LOOK` numbers each, then those of the next group.

use crate::air::*;
use crate::bbio::{bbio_of_a_zone_or_building, points};
use crate::flat::*;
use crate::lighting::{conventional_lamps, installed_lamps, share_the_daylight, Installed, Lamps};
use crate::openings::windows_crossed;
use crate::rules::*;
use crate::calendar::Hour;
use crate::schedule::{schedule, Schedule, Timetables};
use crate::seasons::Calc;
use crate::sunspace::{self, Lit, Sunspace};
use crate::table_78::ROOMS;
use crate::usage::{sleeps, Use, KNOWN};
use crate::year::*;

/// Changes with every change of the layout above that gives a list another meaning. Uses from 3 on came without one: a list for homes stays what it was. The part of a group also has the version of `flat.rs`.
pub const VERSION: f64 = 1.0;

/// A group of rooms of a zone.
#[derive(Clone, Debug)]
pub struct GroupPart {
    pub crossed: bool,
    pub inlets: Inlets,
    pub flat: Flat,
    /// `None` in homes.
    pub lamps: Option<Lamps>,
}

#[derive(Clone, Debug)]
pub struct ZonePart {
    pub usage: u8,
    /// The number of its own set of rules. `None`: that of the call.
    pub set: Option<usize>,
    pub timetables: usize,
    pub exchange: Exchange,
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

/// The rooms and the windows of a group of another use than homes.
/// `installed`: the lamps of the project follow the three numbers of each kind of rooms, for the summer comfort.
fn lamps(rules: &Rules, r: &mut Reader, usage: u8, windows: usize, installed: bool) -> R<Lamps> {
    let spread = r.flag()?;
    let mut rooms = r.many(1000, |r| {
        let room = r.index(ROOMS.len() - 1)?;
        let [share, daylight] = r.list()?;
        if !(0.0..=1.0).contains(&share) || !(0.0..=1.0).contains(&daylight) {
            return Err("building: a share of a kind of rooms is not between 0 and 1".into());
        }
        let lit = if installed {
            let l = Installed { power: r.num()?, idle: r.num()?, presence: r.index(4)? as u8, control: r.index(4)? as u8, divided: r.index(2)? == 2, wanted: r.num()?, per_lux: r.num()? };
            if !(l.power >= 0.0 && l.idle >= 0.0 && l.wanted >= 0.0 && l.per_lux >= 0.0) || (usage, room) == (3, 0) && l.power > 0.0 && l.power < 10.0 && l.per_lux == 0.0 {
                return Err("building: lamps with a power or a light that is not possible".into());
            }
            installed_lamps(rules, usage, room, share, daylight, &l)
        } else {
            conventional_lamps(rules, usage, room, share, daylight)
        };
        let x = lit.ok_or_else(|| format!("building: use {usage} has no rooms of the kind {} in Table 78", ROOMS[room]))?;
        if spread && x.hall && daylight != 0.0 && daylight != 1.0 {
            return Err("building: roof windows that are spread evenly light a whole hall".into());
        }
        Ok(x)
    })?;
    if rooms.is_empty() || rooms.iter().map(|x| x.share).sum::<f64>() > 1.0 + 1e-9 {
        return Err("building: the kinds of rooms are missing, or more than the whole group".into());
    }
    share_the_daylight(rules, usage, &mut rooms);
    let windows = (0..windows).map(|_| Ok(r.index(2)? as u8)).collect::<R<Vec<_>>>()?;
    if !spread && windows.contains(&1) {
        return Err("building: roof windows that are spread evenly in a group that has none".into());
    }
    Ok(Lamps { rooms, spread, windows })
}

fn group(rules: &Rules, r: &mut Reader, usage: u8, installed: bool) -> R<GroupPart> {
    let crossed = r.flag()?;
    let self_regulating = r.flag()?;
    let [m, m_prime, dp_1, dp_2, back] = r.list()?;
    if m < 0.0 || m_prime < 0.0 || !(0.0..=1.0).contains(&back) || self_regulating && !(dp_1 > 0.0 && dp_2 > dp_1) {
        return Err("building: air inlets with values that are not possible".into());
    }
    let flat = Flat::part(r)?;
    let lamps = if usage > 2 { Some(lamps(rules, r, usage, flat.windows.len(), installed)?) } else { None };
    Ok(GroupPart { crossed, inlets: Inlets { self_regulating, m, m_prime, dp_1, dp_2, r: back }, flat, lamps })
}

/// What the number of a use adds for the set of rules of its zone.
const SET: usize = 100;

/// The first number of a zone: its use, and 100 times k more if it follows set `k - 1` of `sets`. Without that it follows `rules`, those of the call.
pub(crate) fn use_of_a_zone<'a>(rules: &'a Rules, sets: &[&'a Rules], r: &mut Reader) -> R<(u8, Option<usize>, &'a Rules)> {
    let n = r.index(28 + SET * sets.len())?;
    let set = (n / SET).checked_sub(1);
    Ok(((n % SET) as u8, set, set.map_or(rules, |k| sets[k])))
}

/// `usage`, `set`, `rules`: from `use_of_a_zone`. `more` reads what follows each group. The Bbio needs nothing there.
pub(crate) fn zone((usage, set, rules): (u8, Option<usize>, &Rules), r: &mut Reader, installed: bool, more: &mut impl FnMut(&mut Reader, u8, &mut GroupPart) -> R<()>) -> R<ZonePart> {
    if !KNOWN.iter().any(|x| x.0 == usage) {
        let known: Vec<String> = KNOWN.iter().map(|x| format!("{} ({})", x.0, x.1)).collect();
        return Err(format!("building: this program does not calculate use {usage}, only {}", known.join(", ")));
    }
    let timetables = r.index(10_000)?;
    let (hall, crossed) = (r.index(1001)?, r.flag()?);
    let [z, h_plancher] = r.list()?;
    let groups = r.many(1000, |r| {
        let mut g = group(rules, r, usage, installed)?;
        more(r, usage, &mut g)?;
        Ok(g)
    })?;
    let Some(first) = groups.first() else {
        return Err("building: a zone needs at least one group".into());
    };
    if groups.iter().any(|g| g.flat.height != first.flat.height || g.flat.band != first.flat.band) {
        return Err("building: the height and the wind belong to the zone, and its groups have different ones".into());
    }
    if groups.iter().any(|g| !(g.flat.reference > 0.0)) {
        return Err("building: every group needs a reference area above 0".into());
    }
    let exchange = match hall {
        0 => Exchange::None,
        1 => Exchange::Imaginary,
        n if n - 2 < groups.len() => Exchange::Real(n - 2),
        _ => return Err("building: the hall of a zone is not one of its groups".into()),
    };
    Ok(ZonePart { usage, set, timetables, exchange, crossed, z, h_plancher, groups })
}

pub fn read(rules: &Rules, v: &[f64]) -> R<(Vec<ZonePart>, Vec<Sunspace>)> {
    let r = &mut Reader { v, at: 0 };
    if r.num()? != VERSION {
        return Err(format!("building: this program reads layout {VERSION}"));
    }
    let mut zones = r.many(1000, |r| {
        let of_it = use_of_a_zone(rules, &[], r)?;
        zone(of_it, r, false, &mut |_, _, _| Ok(()))
    })?;
    if zones.is_empty() {
        return Err("building: there is no zone".into());
    }
    let sunspaces = sunspace::read(r, zones.iter_mut().collect())?;
    r.end()?;
    Ok((zones, sunspaces))
}

impl ZonePart {
    /// The number of its set of rules. `call`: that of the call.
    pub(crate) fn rules(&self, call: usize) -> usize {
        self.set.unwrap_or(call)
    }

    /// The balance of the air of each group, with its share of the leaks of the zone: `zone-wind-leaks`.
    /// `inlets`: those in the façade count.
    pub(crate) fn balances(&self, rules: &Rules, inlets: bool) -> R<Vec<AirBalance>> {
        let crossed = air_crosses(self.usage, self.crossed);
        let skins: Vec<Skin> = self.groups.iter().map(|g| Skin { facade: g.flat.facade, roof: g.flat.roof, q_4pa_surf: g.flat.q4 }).collect();
        let shared = shared_leaks(&skins);
        if self.exchange != Exchange::None && !shared.iter().any(|(f, t)| f + t > 0.0) {
            return Err("building: a zone without any leak has no air balance in this program: give a permeability above 0".into());
        }
        let none = Inlets { self_regulating: false, m: 0.0, m_prime: 0.0, dp_1: 0.0, dp_2: 0.0, r: 1.0 };
        let mut all = Vec::with_capacity(shared.len());
        for (g, (c_def_facade, c_def_toit)) in self.groups.iter().zip(shared) {
            let mut leaks = Leaks { c_def_facade, c_def_toit, ..g.flat.leaks(rules, crossed) };
            if self.usage > 2 {
                // Eq. 138 (p. 146). The rule AIR_BETWEEN_STOREYS is about homes.
                leaks.vertical = !sleeps(self.usage) && g.flat.height >= 3.0;
                leaks.roof_at = None;
            }
            let inlets = if inlets { g.inlets } else { none };
            let new = if self.exchange != Exchange::None { AirBalance::of_a_group } else { AirBalance::new };
            all.push(new(rules, leaks, inlets, self.z, self.h_plancher, g.flat.height)?.with_dry_air(dry_air(rules)));
        }
        Ok(all)
    }
}

/// Works out the timetables of these zones once for each set of rules. `rules` is the number of `r`.
pub(crate) fn make_schedules(rules: usize, r: &Rules, zones: impl Iterator<Item = usize>, homes: &Timetables, others: &[Timetables], hours: &[Hour], schedules: &mut Vec<(usize, usize, Schedule)>) -> R<()> {
    for z in zones {
        if z > others.len() {
            return Err("building: no such timetables".into());
        }
        if !schedules.iter().any(|x| (x.0, x.1) == (rules, z)) {
            let t = if z == 0 { homes } else { &others[z - 1] }.settled(r)?;
            schedules.push((rules, z, schedule(r, &t, hours)));
        }
    }
    Ok(())
}

impl ZonePart {
    /// What its use decides, after `make_schedules`, with its timetables.
    pub(crate) fn usage<'a>(&self, rules: usize, homes: &'a Timetables, others: &'a [Timetables], schedules: &'a [(usize, usize, Schedule)]) -> R<(&'a Timetables, Use<'a>)> {
        let t = if self.timetables == 0 { homes } else { &others[self.timetables - 1] };
        let s = schedules.iter().find(|x| (x.0, x.1) == (rules, self.timetables)).map(|x| &x.2).ok_or("building: no timetables")?;
        if t.of_homes() != (self.usage <= 2) {
            return Err("building: timetables of homes for another use, or the reverse".into());
        }
        Ok((t, match self.usage {
            1 => Use::house(t, s),
            2 => Use::flats(t, s),
            n => Use::other(n, t, s),
        }))
    }
}

/// The zones in lists that share no sunspace. The zones between two that do join them, which changes nothing for them.
fn together<'a>(zones: &'a [ZonePart], spaces: &[Sunspace]) -> Vec<&'a [ZonePart]> {
    let (mut all, mut from, mut first) = (Vec::new(), 0, 0);
    for (z, zone) in zones.iter().enumerate() {
        first += zone.groups.len();
        // A space with groups on both sides of this border holds the zones together.
        if !spaces.iter().any(|s| s.sides.iter().any(|x| x.group < first) && s.sides.iter().any(|x| x.group >= first)) {
            all.push(&zones[from..=z]);
            from = z + 1;
        }
    }
    all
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

    /// The Bbio of a building. Only a sunspace joins its zones.
    pub fn building_answer(&mut self, place: usize, rules: usize, zones: &[ZonePart], sunspaces: &[Sunspace], every_hour: bool) -> R<BuildingAnswer> {
        let r = &self.rules.get(rules).ok_or("flat: no such set of rules")?.1;
        make_schedules(rules, r, zones.iter().map(|z| z.timetables), &self.timetables, &self.others, &self.hours, &mut self.schedules)?;
        let p = self.places.get_mut(place).and_then(Option::as_mut).ok_or("flat: no such place")?;
        let mut answers = Vec::with_capacity(zones.len());
        let mut every = Vec::new();
        let spaces: Vec<Lit> = sunspaces.iter().map(|s| Lit::new(r, Calc::ThB, p, s)).collect();
        let mut first = 0;
        for zones in together(zones, sunspaces) {
            let (mut rooms, mut plants, mut ready) = (Vec::new(), Vec::new(), Vec::new());
            for z in zones {
                for (g, b) in z.groups.iter().zip(z.balances(r, r.bbio_inlets != BbioInlets::None)?) {
                    ready.push(p.ready(r, &g.flat, g.lamps.as_ref(), b, windows_crossed(z.usage, g.crossed)));
                }
            }
            let mut of = ready.iter();
            for z in zones {
                let usage = z.usage(rules, &self.timetables, &self.others, &self.schedules)?.1;
                for (g, x) in z.groups.iter().zip(&mut of) {
                    rooms.push(x.rooms(r, usage, &self.hours, &p.climate, &g.flat, g.lamps.as_ref(), None)?);
                    plants.push(match z.usage {
                        1 | 2 => BbioPlant::constant(r, &p.climate, g.flat.supply, g.flat.extract),
                        n => BbioPlant::by_hours(r, &p.climate, usage.schedule, bbio_flows_of_other_uses(n, g.flat.reference)),
                    });
                }
            }
            let mut hours: Vec<Vec<f64>> = vec![Vec::new(); rooms.len()];
            let mut look = |k: usize, t: &Trace| {
                if every_hour {
                    hours[k].extend_from_slice(&look_at(r, t));
                }
            };
            let before: Vec<&Lit> = spaces.iter().filter(|s| s.before(&(first..first + rooms.len()))).collect();
            first += rooms.len();
            let results = if before.is_empty() && zones[0].exchange == Exchange::None {
                let mut all = Vec::with_capacity(rooms.len());
                for (k, (x, plant)) in rooms.iter().zip(&mut plants).enumerate() {
                    all.push(run(x, plant, |t| look(k, t))?);
                }
                all
            } else {
                let sizes: Vec<_> = zones.iter().map(|z| (z.groups.len(), z.exchange)).collect();
                run_zones(&rooms, &sizes, (&before, first - rooms.len()), &mut plants, look)?
            };
            every.append(&mut hours);
            let mut results = results.into_iter();
            for z in zones {
                let groups: Vec<BbioAnswer> = z.groups.iter().zip(&mut results).map(|(g, x)| BbioAnswer::new(x, g.flat.reference)).collect();
                let parts: Vec<_> = groups.iter().zip(&z.groups).map(|(a, g)| (g.flat.reference, a.needs)).collect();
                answers.push((total(&parts)?, groups));
            }
        }
        let parts: Vec<_> = answers.iter().map(|(t, _)| (t.reference, t.needs)).collect();
        Ok(BuildingAnswer { total: total(&parts)?, zones: answers, hours: every })
    }

    /// The same with the numbers described above, in and out. `follow` is there for the form of the other ways in and must be empty.
    pub fn building(&mut self, place: usize, rules: usize, v: &[f64], follow: &[f64], every_hour: bool) -> R<Vec<f64>> {
        if !follow.is_empty() {
            return Err("building: it cannot follow another calculation".into());
        }
        let (zones, sunspaces) = read(&self.rules.get(rules).ok_or("flat: no such set of rules")?.1, v)?;
        let a = self.building_answer(place, rules, &zones, &sunspaces, every_hour)?;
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
