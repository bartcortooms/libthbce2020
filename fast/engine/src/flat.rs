//! The way in for a house that another program has already read, checked and completed: only numbers, no words.
//! `../bridge/layout.js` writes what this file reads, for the Bbio. The summer comfort is in `flat_dh.rs`.

use crate::air::*;
use crate::calendar::{Hour, HOURS};
use crate::climate::{adaptive_comfort_period, running_mean, Air, Climate, Sun};
use crate::envelope::*;
use crate::lighting::Lamps;
use crate::openings::OpeningKind;
use crate::room::*;
use crate::rules::*;
use crate::schedule::{schedule, Schedule, Timetables};
use crate::seasons::{Calc, Dates};
use crate::shutters::*;
use crate::solar::Masks;
use crate::usage::Use;
use crate::year::*;
use std::rc::Rc;

/// Changes with every change of the layout.
pub const VERSION: f64 = 18.0;
/// Values of one hour of the weather and of one hour of the answer.
pub const WEATHER: usize = 11;
pub const LOOK: usize = 20;
/// Ground reflectance for heat and for light.
pub(crate) const GROUND: [f64; 2] = [0.2, 0.2];

/// The climate of one place, and the sun on every surface that a house there had before.
pub struct Place {
    pub(crate) climate: Climate,
    pub(crate) suns: Suns,
    /// The sun through the windows of before, each with the rules for its factors and its light: another study at the same place may ask for other rules.
    panes: Vec<(Window, Daylight, (WindowFactors, RevealEdges, GroundFromBelow), Rc<WindowYear>)>,
}

/// A house, ready for the Bbio.
#[derive(Clone, Debug)]
pub struct Flat {
    pub area: f64,
    /// Reference area of the regulation, m².
    pub reference: f64,
    pub volume: f64,
    pub adults: f64,
    pub inertia: (f64, f64),
    /// Conductance of walls and bridges, and of what stands in the windows beside the glass, W/K.
    pub h: f64,
    pub h_bays: f64,
    /// m³/h per m² at 4 Pa, areas of facade and roof with their windows, and the mean slope of that roof.
    pub q4: f64,
    pub facade: f64,
    pub roof: f64,
    pub slope: f64,
    pub height: f64,
    pub band: usize,
    /// Height of the draught in the published method, and as the study has it.
    pub draught: [f64; 2],
    pub supply: f64,
    pub extract: f64,
    /// Air and surfaces, mass, and moisture before the first hour.
    pub start: [f64; 3],
    pub facets: Vec<Facet>,
    pub windows: Vec<Window>,
    pub inner: Vec<InnerWindow>,
}

pub(crate) struct Reader<'a> {
    pub v: &'a [f64],
    pub at: usize,
}

pub(crate) type R<T> = Result<T, String>;

impl Reader<'_> {
    pub fn num(&mut self) -> R<f64> {
        let x = *self.v.get(self.at).ok_or("flat: the list of numbers is too short")?;
        self.at += 1;
        if x.is_finite() { Ok(x) } else { Err(format!("flat: number {} is not finite", self.at - 1)) }
    }
    pub fn index(&mut self, most: usize) -> R<usize> {
        let x = self.num()?;
        if x.fract() != 0.0 || x < 0.0 || x > most as f64 {
            return Err(format!("flat: number {} is {x}, and should be whole and at most {most}", self.at - 1));
        }
        Ok(x as usize)
    }
    pub fn flag(&mut self) -> R<bool> {
        Ok(self.index(1)? == 1)
    }
    pub fn list<const N: usize>(&mut self) -> R<[f64; N]> {
        let mut a = [0.0; N];
        for x in &mut a {
            *x = self.num()?;
        }
        Ok(a)
    }
    pub fn many<T>(&mut self, most: usize, mut f: impl FnMut(&mut Self) -> R<T>) -> R<Vec<T>> {
        let n = self.index(most)?;
        (0..n).map(|_| f(self)).collect()
    }
    pub fn end(&self) -> R<()> {
        if self.at == self.v.len() { Ok(()) } else { Err(format!("flat: {} numbers in place of {}", self.v.len(), self.at)) }
    }
}

/// What shades a surface, `shading-by-masks` (pp. 42 to 51) and `shading-by-horizon` (pp. 49 and 50):
/// - width and height of the surface, depth of the left fin seen from outdoors and its distance from the edge, the same of the right fin, depth of the overhang and its height above the upper edge, depth of the reveal, m;
/// - 1 with a horizon and 0 without, and 2 more if there are more fins or overhangs than one on an edge. With a horizon its height in the 36 sectors around the surface, degrees;
/// - the list of trees with their own dates: the two hours of the year between which they have leaves, `T_simul_deb_veg` and `T_simul_fin_veg`, and 36 sectors. The first hour of the year is 1, and neither of the two counts (p. 50, reading number-of-the-hour);
/// - only with 2 or 3 above, the list of more masks. Each has six numbers, in the order of the fins and the overhang above, 0 for what is not there. Their factors multiply with the others (Eqs. 23 and 24, p. 51).
pub(crate) fn masks(r: &mut Reader) -> R<Masks> {
    let [l_p, h_p, d_vg, d_pg, d_vd, d_pd, d_hm, d_hp, reveal] = r.list()?;
    let kind = r.index(3)?;
    let horizon = if kind % 2 == 1 { Some(r.list::<36>()?.to_vec()) } else { None };
    let leaves = trees(r)?;
    let more = if kind > 1 { r.many(50, |r| r.list::<6>())? } else { Vec::new() };
    if more.iter().flatten().any(|x| *x < 0.0) {
        return Err("flat: a fin or an overhang has a depth and a distance from 0 on".into());
    }
    Ok(Masks { l_p, h_p, d_vg, d_pg, d_vd, d_pd, d_hm, d_hp, more, reveal, horizon, leaves, ..Masks::default() })
}

/// Trees with their own dates, or another obstacle for a part of the year: see `masks`.
pub(crate) fn trees(r: &mut Reader) -> R<Vec<(f64, f64, Vec<f64>)>> {
    r.many(50, |r| Ok((r.num()?, r.num()?, r.list::<36>()?.to_vec())))
}

pub(crate) fn factors(r: &mut Reader) -> R<Factors> {
    let [sw1, sw2, sw3, tli, tlid] = r.list()?;
    Ok(Factors { sw1, sw2, sw3, tli, tlid })
}

/// The protection of a window is 0 none, 1 a shutter, 2 a roller blind or 3 a venetian blind, and 5, 6 or 7 for these three with a second one inside against glare (`PM2`, pp. 179 and 214 to 216), a screen that people close by hand.
/// It has no numbers of its own: it changes the light alone (p. 214), with a transmission of 0.1 (Table 35), and how people use the first one (Figures 35 to 40-3). 4 would be the screen alone, for which the text has no limits: refused.
///
/// A window behind a venetian blind for one position of the sun or of the slats, `window-factors`: 14 numbers without a unit. `Sw1`, `Sw2` and `Sw3` for direct sunlight, then for diffuse and then for reflected sunlight, and `Tli_dir`,
/// `Tlid_dir`, `Tld_dif`, `Tld_ref` and `Tlid_ref`.
///
/// A window whose protection is 3 has a venetian blind (`venetian-blinds`). Its list of numbers is that of a window with a roller blind, with this difference:
/// - the five factors with the protection in place do not count: 0. The two conductances do, as for a shutter;
/// - kind 0: people move it, and its slats stand at 45°. Kind 2: a control moves it, and its slats follow the sun or stand at 45°. Kind 1, a motor, is refused, and so is a window that is not vertical;
/// - of the settings of a control only its clock with the hours, `Eclim_auto_sv` in lx and `Vventlim_auto_sv` in m/s count. The detector, the temperatures and `assumed` do not;
/// - behind its mask, the last number of any window, stand 6 × 14 more: the values under the conditions c for the heights of the sun 0, 15, 30, 45, 60 and 75°, as `Slats::heights` says. The DH does not use them: 0 will do.
///   Only with the rule BLIND_AS_IN_BBIO it does, for a blind with a control, and then it refuses a height with nothing but 0;
/// - in the DH 14 more follow the ten factors of each window of the conditions e: with vertical slats, under the conditions e, and for direct light with the sun at a height of 0.
///   They are always there, also when that rule leaves them out.
pub(crate) fn slatted(r: &mut Reader) -> R<Slatted> {
    let mut y = Slatted::default();
    for s in &mut y.sun {
        *s = r.list()?;
    }
    y.light = r.list()?;
    y.check().map_err(|e| format!("flat: {e}"))?;
    Ok(y)
}

/// The factors of the conditions e of each window, for the summer comfort: ten numbers, and 14 more for a venetian blind (`slatted`).
pub(crate) fn summer_factors(rules: &Rules, r: &mut Reader, windows: &mut [Window]) -> R<()> {
    for w in windows {
        w.sp[1] = factors(r)?;
        w.ap[1] = factors(r)?;
        if let Some(s) = &mut w.slats {
            let vertical = slatted(r)?;
            if rules.blind_as_in_bbio == BlindAsInBbio::Closest && matches!(w.control, Control::Automatic(_)) {
                if s.heights.contains(&Slatted::default()) {
                    return Err("flat: the rule BLIND_AS_IN_BBIO needs the 6 x 14 factors of an automatic venetian blind in the summer comfort too, and a height has only 0".into());
                }
            } else {
                s.vertical = Some(vertical);
            }
        }
    }
    Ok(())
}

/// Who opens a window, `window-opening` (pp. 253 to 264): one number, its noise class from 0 for BR1 to 2 for BR3, and
/// - 0 more: people open it, `Has_Gestion_Auto_Ouverture` 0;
/// - 3 more: a control opens it, and people can overrule it, 1;
/// - 6 more: a control that they cannot overrule, 2;
/// - 9 or 12 more: as 3 or 6, with settings of its own. Behind the number then stand 28 more, seven for each season of p. 82 in this order: cooling, between the seasons, heating without cooling, heating with
///   cooling allowed. The seven are `own_ouv2`, `own_ouv1`, `own_fer1` and `own_fer2`, the temperatures of the room at which it is fully open, starts to open, starts to close and is shut, °C; `own_seuil_bas` and
///   `own_seuil_haut`, the temperatures outdoors up to which it stays shut and from which it may open fully, °C; and `own_dtheta_ext_int`, how much cooler it must be outdoors, K.
///
/// In the Bbio people open every window (p. 262).
fn opening(r: &mut Reader) -> R<OpeningKind> {
    let n = r.index(14)?;
    let who = n / 3;
    let own = if who < 3 { None } else { Some([r.list()?, r.list()?, r.list()?, r.list()?]) };
    // Figures 61 and 62 (pp. 261 and 262).
    if own.iter().flatten().any(|[open, opens, closes, shut, from, full, _]: &[f64; 7]| !(shut < closes && closes <= opens && opens < open && from < full)) {
        return Err("flat: the settings of a window that opens by itself are not in the order of Figures 61 and 62".into());
    }
    Ok(OpeningKind { automatic: who > 0, override_possible: who == 1 || who == 3, br: 1 + (n % 3) as u8, own })
}

/// What stands behind the numbers of a facet: the flag `around`; 0 a wall or a roof, 1 a thermal bridge, 2 a wall or a roof with plants; its mask. Behind the 2, before the mask, four numbers (`opaque-walls`, Table 48, p. 289):
/// area times `S_f_c_v_k` and area times `S_f_e_v_k` in m², in every calculation though only the summer comfort reads the second, and the hours `T_simul_deb_veg` and `T_simul_fin_veg` from 0 to 8760, 2161 and 6553 by convention. The factors without leaves, `S_f_c_k` and `S_f_e_k`, stand where every wall has them.
pub(crate) fn facet([sun, sky, alpha, beta]: [f64; 4], r: &mut Reader, mask: impl Fn(&mut Reader) -> R<Masks>) -> R<Facet> {
    let around = r.flag()?;
    let kind = r.index(2)?;
    let planted = if kind == 2 {
        let [sun, summer, from, to] = r.list()?;
        if around || ![from, to].iter().all(|h| (0.0..=8760.0).contains(h)) {
            return Err("PLANTED_WALL: without a direction, or with a season outside the year (Table 48, p. 289)".into());
        }
        Some(Planted { sun, summer, from, to })
    } else {
        None
    };
    Ok(Facet { sun, sky, alpha, beta, around, bridge: kind == 1, planted, masks: mask(r)? })
}

impl Flat {
    pub fn read(v: &[f64]) -> R<Flat> {
        let r = &mut Reader { v, at: 0 };
        let f = Flat::part(r)?;
        r.end()?;
        Ok(f)
    }

    /// The rooms and what is around them, which the summer comfort needs too.
    pub(crate) fn part(r: &mut Reader) -> R<Flat> {
        if r.num()? != VERSION {
            return Err(format!("flat: this program reads layout {VERSION}"));
        }
        let [area, reference, volume, adults, a_mq, c_mq, h, h_bays, q4, facade, roof, slope, height] = r.list()?;
        let band = r.index(2)?;
        let draught = r.list()?;
        let [supply, extract] = r.list()?;
        let start = r.list()?;
        let known = r.many(10_000, masks)?;
        let mask = |r: &mut Reader| -> R<Masks> {
            let i = r.index(known.len())?;
            Ok(if i == 0 { Masks::default() } else { known[i - 1].clone() })
        };
        let facets = r.many(10_000, |r| {
            let of = r.list()?;
            facet(of, r, mask)
        })?;
        let windows = r.many(10_000, |r| {
            let [area, alpha, beta, u_sp, u_ap] = r.list()?;
            let (sp, ap) = (factors(r)?, factors(r)?);
            let kind = r.index(7)?;
            let (protection, second) = ([Protection::None, Protection::Shutter, Protection::RollerBlind, Protection::Venetian][kind % 4], kind > 3);
            if kind == 4 {
                return Err("flat: a protection against glare comes beside a first protection: for a window without one the text has no light at which it closes (p. 215)".into());
            }
            let outside = r.flag()?;
            let kind = r.index(2)?;
            let presence_detector = r.flag()?;
            let clock = r.index(2)?;
            let from = r.list()?;
            let to = r.list()?;
            let [eclim_auto, toph_limh, toph_limb, vventlim_auto] = r.list()?;
            let clock = match clock { 0 => Clock::None, 1 => Clock::Twilight, _ => Clock::SetTimes(from, to) };
            let auto = Automation { presence_detector, clock, eclim_auto, toph_limh, toph_limb, vventlim_auto, assumed: r.flag()? };
            let mut w = Window {
                area, alpha, beta, u_sp: (u_sp, u_sp), u_ap: (u_ap, u_ap), sp: [sp; 2], ap: [ap; 2], slats: None, protection, outside,
                control: match kind { 0 => Control::ByHand, 1 => Control::Motor, _ => Control::Automatic(auto) },
                second,
                rouvmax: r.num()?,
                opening: opening(r)?,
                passage: r.index(5)?,
                masks: mask(r)?,
                behind: false,
            };
            if protection == Protection::Venetian {
                if beta != 90.0 {
                    return Err("flat: a venetian blind on a window that is not vertical (pp. 179 and 234)".into());
                }
                if kind == 1 {
                    return Err("flat: a venetian blind is moved by hand, 0, or by its control, 2: a motor is no kind of its own (p. 182)".into());
                }
                let mut heights = [Slatted::default(); 6];
                for y in &mut heights {
                    *y = slatted(r)?;
                }
                w.slats = Some(Box::new(Slats { heights, vertical: None }));
            }
            Ok(w)
        })?;
        let inner = r.many(10_000, |r| {
            let [alpha, beta, opens] = r.list()?;
            Ok(InnerWindow { alpha, beta, opens, opening: opening(r)? })
        })?;
        Ok(Flat { area, reference, volume, adults, inertia: (a_mq, c_mq), h, h_bays, q4, facade, roof, slope, height, band, draught, supply, extract, start, facets, windows, inner })
    }
}

impl Flat {
    /// Leaks and inlets of the house. The heights count from the floor of the zone: a common height above the sea only moves the pressure indoors.
    pub(crate) fn balance(&self, rules: &Rules, inlets: Inlets) -> R<AirBalance> {
        Ok(AirBalance::new(&Rules { altitudes: Altitudes::Floor, ..rules.clone() }, self.leaks(rules, true), inlets, 0.0, 0.0, self.height)?.with_dry_air(dry_air(rules)))
    }

    /// The leaks of these rooms by themselves. `crossed`: air can cross the zone, by `air_crosses`.
    pub(crate) fn leaks(&self, rules: &Rules, crossed: bool) -> Leaks {
        let k = 4f64.powf(2.0 / 3.0);
        let (cp_v, cp_s, mut cp_t) = if crossed { pressure_coefficients(self.band) } else { NOT_CROSSED };
        if crossed && rules.roof_by_slope == RoofBySlope::Closest && self.roof > 0.0 {
            let from_vertical = 90.0 - self.slope;
            // A roof of 10° counts as flat, also a rounding error away from it.
            if from_vertical <= 80.0 - 1e-9 {
                cp_t = if from_vertical > 60.0 { -0.5 } else { -0.2 };
            }
        }
        let vertical = rules.air_between_storeys == AirBetweenStoreys::Closest && self.height >= 3.0;
        Leaks { cp_v, cp_s, cp_t, c_def_facade: self.facade * self.q4 / k, c_def_toit: self.roof * self.q4 / k, vertical, roof_at: vertical.then_some(self.height) }
    }
}

/// What the Bbio needs of some rooms beside their list of numbers, ready before the first hour.
pub(crate) struct Ready {
    opaque: Opaque,
    panes: Vec<Rc<WindowYear>>,
    balance: AirBalance,
    crossed: bool,
}

impl Ready {
    /// The rooms for the Bbio, with the conventional equipment.
    pub(crate) fn rooms<'a>(&'a self, rules: &'a Rules, usage: Use<'a>, hours: &'a [Hour], climate: &'a Climate, f: &'a Flat, lamps: Option<&'a Lamps>, follow: Option<&'a [[f64; 4]]>) -> R<Rooms<'a>> {
        let glass: f64 = f.windows.iter().map(|w| w.area).sum();
        let [air0, mass0, omega0] = f.start;
        Ok(Rooms {
            rules,
            calc: Calc::ThB,
            hours,
            usage,
            climate,
            opaque: &self.opaque,
            windows: &f.windows,
            panes: &self.panes,
            room: Room::new(f.area, f.inertia.0, f.inertia.1, f.h, glass)?,
            balance: self.balance.clone(),
            volume: f.volume,
            n_adeq: f.adults,
            lamps,
            i_clim: true,
            crossed: self.crossed,
            httf: f.draught[(rules.house_height == HouseHeight::Closest) as usize],
            heat: Emitter::BBIO,
            cold: Emitter::BBIO,
            limits: None,
            fans: &[],
            local: &[],
            coil: Coil::REFRIGERANT,
            coolers: &[],
            storage: None,
            omega_first: Some(omega0),
            start: Some([air0, air0, mass0, omega0]),
            op_start: air0,
            inner: &f.inner,
            h_bays: f.h_bays,
            follow,
            first_hour_only: false,
        })
    }
}

/// The numbers of one hour of the answer.
pub(crate) fn look_at(rules: &Rules, t: &Trace) -> [f64; LOOK] {
    let sum = |k: usize| t.bays.iter().map(|b| b[k]).sum::<f64>();
    [
        t.asked.aut_ch_eff as u8 as f64, t.aut_fr as u8 as f64, sum(4), sum(5), t.input.h_gei, t.input.h_ges,
        t.gains.f_s1, t.input.phi_sl, t.gains.f_s3, t.input.phi_sh, t.asked.lamps, t.free.op_mean(rules),
        t.asked.need.q_sys_ch, -t.asked.need.q_sys_fr, t.asked.now.i_end, t.asked.now.s_end, t.asked.now.mq_end, t.asked.now.op_end(rules),
        t.open_flow, t.omega,
    ]
}

impl Place {
    /// `v` begins with 1 for the hot year of the summer comfort and 0 for the other. Then come 8760 hours of: outdoor air °C, sky °C, moisture kg/kg, wind m/s before its factor of 0.9, direct W/m² facing the sun,
    /// diffuse W/m² on the horizontal, height and azimuth of the sun in radians, the two illuminances in lx, and cold water in °C, which the Bbio does not read. All of the site itself.
    pub fn new(v: &[f64]) -> R<Place> {
        let Some((kind, v)) = v.split_first().filter(|(_, v)| v.len() == HOURS * WEATHER) else {
            return Err(format!("flat: a year of weather has {} numbers, not {}", HOURS * WEATHER + 1, v.len()));
        };
        let summer = *kind == 1.0;
        if let Some(i) = v.iter().position(|x| !x.is_finite()) {
            return Err(format!("flat: the weather of hour {} has no number", i / WEATHER));
        }
        let (mut air, mut sun) = (Vec::with_capacity(HOURS), Vec::with_capacity(HOURS));
        for h in v.chunks_exact(WEATHER) {
            let (gamma, psi) = (h[6], h[7]);
            let (sin_g, cos_g) = gamma.sin_cos();
            let (sin_p, cos_p) = psi.sin_cos();
            air.push(Air { t_e: h[0], we: h[2], theta_cw: h[10], t_sky: h[1], wind: h[3] * 0.9 });
            sun.push(Sun { i_dn: h[4], i_di: h[5], e_dn: h[8], e_di: h[9], sin_g, cos_g, sin_p, cos_p, gamma, psi });
        }
        let mut theta_rm = Vec::with_capacity(365);
        let mut last = 0.0;
        for j in 1..=365 {
            let mut day = [0.0; 24];
            if j > 1 {
                for (k, x) in day.iter_mut().enumerate() {
                    *x = air[(j - 2) * 24 + k].t_e;
                }
            }
            last = running_mean(j, last, &day);
            theta_rm.push(last);
        }
        let adaptive = if summer { adaptive_comfort_period(&Rules::default(), &theta_rm) } else { vec![false; 365] };
        Ok(Place { climate: Climate { air, sun, theta_rm, adaptive, theta_base_ext: 0.0 }, suns: Suns::default(), panes: Vec::new() })
    }

    /// The windows of a house over the year, kept for the next house that has the same.
    /// `lamps`: the rooms of another use than homes, among which the light is divided.
    pub(crate) fn panes_of(&mut self, rules: &Rules, calc: Calc, f: &Flat, lamps: Option<&Lamps>) -> Vec<Rc<WindowYear>> {
        let mut panes = Vec::with_capacity(f.windows.len());
        let by = (rules.window_factors, rules.reveal_edges, rules.ground_from_below);
        for (k, w) in f.windows.iter().enumerate() {
            let lit = match lamps {
                None => Daylight::home(f.area),
                Some(l) => Daylight { kind: l.windows[k], floor: l.daylit(l.windows[k] != 2, f.area) },
            };
            let y = match self.panes.iter().find(|(o, a, b, _)| *a == lit && *b == by && same_glass(o, w)) {
                Some(x) => x.3.clone(),
                None => {
                    let y = Rc::new(window_year(rules, &mut self.suns, &self.climate, calc, w, GROUND, lit));
                    if self.panes.len() >= 40 {
                        self.panes.remove(0);
                    }
                    self.panes.push((w.clone(), lit, by, y.clone()));
                    y
                }
            };
            panes.push(y);
        }
        panes
    }

    /// The sun on the walls and through the windows of some rooms for the Bbio. `crossed`: air can cross them through open windows. `lamps`: as in `Rooms`.
    pub(crate) fn ready(&mut self, rules: &Rules, f: &Flat, lamps: Option<&Lamps>, balance: AirBalance, crossed: bool) -> Ready {
        let phi_sh = heat_on_facets(rules, &mut self.suns, &self.climate, &f.facets, GROUND);
        let panes = self.panes_of(rules, Calc::ThB, f, lamps);
        Ready { opaque: Opaque { h: f.h, a_facade: f.facade, a_roof: f.roof, phi_sh }, panes, balance, crossed }
    }

    /// The Bbio of one house. `look` gets `LOOK` numbers of every hour.
    pub fn bbio(&mut self, rules: &Rules, t: &Timetables, hours: &[Hour], schedule: &Schedule, f: &Flat, follow: Option<&[[f64; 4]]>, mut look: impl FnMut(&[f64; LOOK])) -> R<BbioAnswer> {
        let inlets = Inlets { self_regulating: false, m: 0.0, m_prime: 0.0, dp_1: 0.0, dp_2: 0.0, r: 1.0 };
        let ready = self.ready(rules, f, None, f.balance(rules, inlets)?, true);
        let rooms = ready.rooms(rules, Use::house(t, schedule), hours, &self.climate, f, None, follow)?;
        let mut plant = BbioPlant::constant(rules, &self.climate, f.supply, f.extract);
        Ok(BbioAnswer::new(run(&rooms, &mut plant, |t| look(&look_at(rules, t)))?, f.reference))
    }
}

/// Points, needs in kWh/m² and the needs of each month in Wh: heating, cooling and light.
pub struct BbioAnswer {
    pub bbio: f64,
    pub needs: [f64; 3],
    pub months: [[f64; 3]; 12],
    pub dates: Dates,
}

impl BbioAnswer {
    pub(crate) fn new(r: RoomsResult, reference: f64) -> BbioAnswer {
        let year = |k: usize| r.months.iter().map(|m| m[k]).sum::<f64>() / 1000.0 / reference;
        let needs = [year(0), year(1), year(2)];
        BbioAnswer { bbio: crate::bbio::points(needs), needs, months: r.months, dates: r.dates }
    }

    pub fn numbers(&self) -> Vec<f64> {
        let d = &self.dates;
        let mut v = vec![self.bbio, self.needs[0], self.needs[1], self.needs[2], d.debut_ch as f64, d.fin_ch as f64, d.debut_fr as f64, d.fin_fr as f64];
        v.extend(self.months.iter().flatten());
        v
    }
}

/// All places and sets of rules that a caller has handed over.
pub struct Desk {
    pub(crate) timetables: Timetables,
    pub(crate) hours: Vec<Hour>,
    /// The published rules of the library with the additional ones that were asked for, and their timetable.
    pub(crate) rules: Vec<(String, Rules, Schedule)>,
    pub(crate) places: Vec<Option<Place>>,
    /// Timetables of zones beside `timetables`, for `flat_building.rs`, and what each set of rules makes of them.
    pub(crate) others: Vec<Timetables>,
    pub(crate) schedules: Vec<(usize, usize, Schedule)>,
}

impl Desk {
    /// With the timetables of the method, in the form of `year/scenarios.json` of the specification.
    pub fn conventional() -> R<Desk> {
        Ok(Desk::new(crate::schedule::read(&crate::json::parse(include_str!("timetables.json"))?)?))
    }

    pub fn new(timetables: Timetables) -> Desk {
        Desk { timetables, hours: crate::calendar::year(), rules: Vec::new(), places: Vec::new(), others: Vec::new(), schedules: Vec::new() }
    }

    pub fn place(&mut self, v: &[f64]) -> R<usize> {
        let p = Some(Place::new(v)?);
        let i = self.places.iter().position(|x| x.is_none()).unwrap_or(self.places.len());
        if i == self.places.len() {
            self.places.push(p);
        } else {
            self.places[i] = p;
        }
        Ok(i)
    }

    pub fn leave(&mut self, place: usize) {
        if let Some(p) = self.places.get_mut(place) {
            *p = None;
        }
    }

    /// Ids of the register with commas between them, or nothing for the published method. With `specification` first, the choices of the specification
    /// take the place of those of the library.
    pub fn rules(&mut self, ids: &str) -> R<usize> {
        if let Some(i) = self.rules.iter().position(|x| x.0 == ids) {
            return Ok(i);
        }
        let start = ids.split(',').next().filter(|x| *x == "specification");
        let mut r = Rules::named(start.unwrap_or("library-published"))?;
        for id in ids.split(',').skip(start.is_some() as usize).filter(|x| !x.is_empty()) {
            // An id of the register, or a reading with its option: `summer-comfort-limit.outside-the-period=forced-to-zero`.
            let (key, option) = id.split_once('=').unwrap_or((id, "closest"));
            r.set(key, option)?;
        }
        let s = schedule(&r, &self.timetables, &self.hours);
        self.rules.push((ids.into(), r, s));
        Ok(self.rules.len() - 1)
    }

    /// `follow`: nothing, or air, surface and mass at the end of every hour of another calculation, which each next hour then starts from.
    pub fn bbio(&mut self, place: usize, rules: usize, house: &[f64], follow: &[f64], every_hour: bool) -> R<Vec<f64>> {
        let (_, r, s) = self.rules.get(rules).ok_or("flat: no such set of rules")?;
        let p = self.places.get_mut(place).and_then(Option::as_mut).ok_or("flat: no such place")?;
        let f = Flat::read(house)?;
        if !follow.is_empty() && follow.len() != HOURS * 3 {
            return Err("flat: three temperatures for every hour are needed to follow another calculation".into());
        }
        let follow: Vec<[f64; 4]> = follow.chunks_exact(3).map(|h| [h[0], h[1], h[2], f64::NAN]).collect();
        let mut hours = Vec::with_capacity(if every_hour { HOURS * LOOK } else { 0 });
        let a = p.bbio(r, &self.timetables, &self.hours, s, &f, (!follow.is_empty()).then_some(&follow[..]), |h| {
            if every_hour {
                hours.extend_from_slice(h);
            }
        })?;
        let mut v = a.numbers();
        v.append(&mut hours);
        Ok(v)
    }
}
