//! A glazed space without heating between rooms and the outdoors, "espace tampon solarisé": `buffer-space-heated-side` (pp. 118 to 123), `glazed-buffer-space-control` (pp. 104 to 117)
//! and `glazed-buffer-space` (pp. 118 to 127). It changes what the walls, bridges and windows behind it lose and what sun and light reach them.

use crate::calendar::Hour;
use crate::climate::Climate;
use crate::envelope::{heat_on_facets, Facet, View};
use crate::flat::{masks, Place, Reader, GROUND, R};
use crate::flat_building::ZonePart;
use crate::flat_dh::summer_heat;
use crate::rules::Rules;
use crate::seasons::Calc;
use crate::solar::{Masks, Rays};
use crate::year::Group;
use std::ops::Range;
use std::rc::Rc;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Blinds {
    None,
    Inside,
    Outside,
}

/// An outer wall of the space. The pairs hold with the blinds open and closed.
#[derive(Clone, Debug)]
pub struct Face {
    pub area: f64,
    pub u: f64,
    pub sun: [f64; 2],
    pub light: [f64; 2],
    /// Share that opens.
    pub opens: f64,
    pub view: View,
}

/// What of a group stands behind the space.
#[derive(Clone, Debug)]
pub struct Side {
    /// The group, counted through the building.
    pub group: usize,
    /// Of the opaque parts and the bridges, W/K.
    pub h: f64,
    pub facets: Vec<Facet>,
    /// m² of each facet that take the sunlight in the adaptive comfort period.
    pub summer: Vec<f64>,
    pub windows: Vec<usize>,
    /// Of those windows with their shutters open, W/K.
    pub h_windows: f64,
}

#[derive(Clone, Debug)]
pub struct Sunspace {
    pub faces: Vec<Face>,
    pub floor: f64,
    pub u_floor: f64,
    /// Air that always passes, m³/h.
    pub base: f64,
    pub httf: f64,
    pub blinds: Blinds,
    pub wind_limit: f64,
    pub night_share: f64,
    pub sides: Vec<Side>,
    /// The groups whose air inlets take the air of the space, each behind one space at most.
    pub inlets: Vec<usize>,
}

/// The factors of an hour for what stands behind the space.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Reduced {
    /// Of the losses of walls and bridges, and of windows.
    pub walls: f64,
    pub windows: f64,
    pub sun: f64,
    pub light: f64,
}

/// What an hour of a group means to the space.
#[derive(Clone, Copy, Debug)]
pub struct Neighbour {
    pub heats: bool,
    pub cools: bool,
    pub sleeps: bool,
    pub occupied: bool,
    /// Operative temperature at the end of the hour before.
    pub operative: f64,
}

/// What the space keeps from hour to hour.
#[derive(Clone, Copy, Debug)]
pub struct State {
    pub theta: f64,
    /// Temperature to which people react.
    pub felt: f64,
    pub blinds: f64,
    pub wanted: f64,
    pub real: f64,
    /// Every group was empty in the hour before.
    pub was_empty: bool,
}

impl Default for State {
    /// Table 19 (p. 119) and the reading `first-hour`.
    fn default() -> State {
        State { theta: 10.0, felt: 10.0, blinds: 0.0, wanted: 0.0, real: 0.0, was_empty: false }
    }
}

/// The hour outdoors.
#[derive(Clone, Copy, Debug)]
pub struct Outdoors {
    pub theta: f64,
    pub wind: f64,
    /// Legal hour in which it starts.
    pub hleg_deb: u8,
    /// Light on all faces, lx.
    pub light: f64,
}

/// Component `buffer-space-heated-side` (Eqs. 106 to 108, p. 123): conductance of all sides, W/K, and their mean temperature. Of each group its W/K and its air at the end of the hour before.
pub fn heated_side(sides: impl Iterator<Item = (f64, f64)>) -> (f64, f64) {
    let (mut h, mut sum) = (0.0, 0.0);
    for (one, theta) in sides {
        h += one;
        sum += one * theta;
    }
    (h, sum / h)
}

impl Sunspace {
    /// Component `glazed-buffer-space-control` (Eqs. 96 to 105, pp. 112 to 117). It sets the blinds and gives the share of the panes that is open.
    pub fn control(&self, s: &mut State, o: &Outdoors, groups: impl Iterator<Item = Neighbour>) -> f64 {
        // By season: heating, between, cooling, and one group that heats beside one that cools. Tables 16 to 18.
        const BLINDS: [[f64; 2]; 4] = [[28.0, 30.0], [26.0, 28.0], [24.0, 26.0], [26.0, 28.0]];
        const OUTDOORS: [f64; 4] = [12.0, 10.0, 8.0, 10.0];
        // Shut, starts to close, starts to open, open.
        const PANES: [[f64; 4]; 4] = [[26.0, 27.0, 29.0, 30.0], [24.0, 25.0, 27.0, 28.0], [22.0, 23.0, 25.0, 26.0], [24.0, 25.0, 27.0, 28.0]];
        let (mut heats, mut cools, mut sleeps, mut occupied, mut warmest) = (false, false, true, false, f64::NEG_INFINITY);
        for g in groups {
            heats |= g.heats;
            cools |= g.cools;
            sleeps &= g.sleeps;
            occupied |= g.occupied;
            warmest = warmest.max(if g.occupied { g.operative } else { 0.0 });
        }
        let season = match (heats, cools) {
            (true, true) => 3,
            (true, false) => 0,
            (false, true) => 2,
            _ => 1,
        };
        let felt = s.theta.max(warmest);
        let [low, high] = BLINDS[season];
        s.blinds = if self.blinds == Blinds::None || o.light <= 0.0 || self.blinds == Blinds::Outside && o.wind > self.wind_limit || felt <= low {
            0.0
        } else if felt >= high {
            1.0
        } else {
            s.blinds
        };
        // Reading `start-or-end-of-the-hour`: from 22 to 7 h. The panes stay as they were in the evening, a part of them shut.
        let open = if sleeps && (o.hleg_deb >= 22 || o.hleg_deb < 7) {
            self.night_share * s.real
        } else {
            let [shut, closes, opens, all] = PANES[season];
            s.wanted = if felt <= shut {
                0.0
            } else if felt >= all {
                1.0
            } else if s.felt <= felt {
                if felt <= opens { s.wanted } else { ((felt - opens) / (all - opens)).max(s.wanted) }
            } else if felt < closes {
                ((felt - shut) / (closes - shut)).min(s.wanted)
            } else if s.was_empty {
                0.5
            } else {
                s.wanted
            };
            s.real = if OUTDOORS[season] <= o.theta && o.theta <= felt + 6.0 { s.wanted } else { 0.0 };
            s.real
        };
        s.felt = felt;
        s.was_empty = !occupied;
        open
    }

    /// Component `glazed-buffer-space` (Eqs. 115 to 129, pp. 125 to 127). `sun`: heat on each face, W/m². `inside`: `heated_side`. The second number is the air through the open panes, m³/h.
    pub fn balance(&self, s: &mut State, o: &Outdoors, sun: impl Iterator<Item = f64>, inside: (f64, f64), open: f64) -> (Reduced, f64) {
        let now = |pair: &[f64; 2]| s.blinds * pair[1] + (1.0 - s.blinds) * pair[0];
        let (mut area, mut h_ext, mut heat, mut panes, mut s_we, mut t_le) = (0.0, self.u_floor * self.floor, 0.0, 0.0, 0.0, 0.0);
        for (f, i) in self.faces.iter().zip(sun) {
            let x = now(&f.sun) * f.area;
            area += f.area;
            h_ext += f.area * f.u;
            heat += x * i;
            panes += f.opens * f.area;
            s_we += x;
            t_le += now(&f.light) * f.area;
        }
        let (h_int, theta_int) = inside;
        let through = 1800.0 * open * panes * (0.001 * o.wind * o.wind + 0.0035 * self.httf * (o.theta - s.theta).abs()).sqrt();
        let out = h_ext + 0.34 * (self.base + through);
        let h = out + h_int;
        let rest = (0.8 * heat + out * o.theta + h_int * theta_int) / h;
        // A space without a floor holds no heat: Tables 14 and 19 allow 0 m². The specification wants more than 0, because Eq. 125 divides by the capacity.
        let kept = if self.floor > 0.0 { (-h / (200.0 * self.floor / 3.6)).exp() } else { 0.0 };
        s.theta = rest - (rest - s.theta) * kept;
        let walls = if theta_int == o.theta { 1.0 } else { ((theta_int - s.theta) / (theta_int - o.theta)).clamp(-15.0, 1.0) };
        (Reduced { walls, windows: if through > 0.0 { 1.0 } else { walls }, sun: 0.9 * (s_we / area), light: 0.9 * (t_le / area) }, through)
    }

    /// Number 3 of a building in `flat_building.rs`. `taken`: the windows of each group that stand behind another space.
    fn read(r: &mut Reader, zones: &[&ZonePart], taken: &mut [Vec<bool>]) -> R<Sunspace> {
        fn e<T>(t: &str) -> R<T> {
            Err(format!("building: a sunspace {t}"))
        }
        let known = r.many(10_000, masks)?;
        let mask = |r: &mut Reader| -> R<Masks> {
            let i = r.index(known.len())?;
            Ok(if i == 0 { Masks::default() } else { known[i - 1].clone() })
        };
        let faces = r.many(1000, |r| {
            let [area, alpha, beta, u] = r.list()?;
            let (sun, light) = (r.list()?, r.list()?);
            let opens = r.num()?;
            Ok(Face { area, u, sun, light, opens, view: View::new(alpha, beta, &mask(r)?) })
        })?;
        let share = |x: &f64| (0.0..=1.0).contains(x);
        if faces.iter().any(|f| f.area < 0.0 || f.u < 0.0 || !f.sun.iter().chain(&f.light).chain([&f.opens]).all(share)) || !(faces.iter().map(|f| f.area).sum::<f64>() > 0.0) {
            return e("without outer walls, or with values that are not possible (Table 19)");
        }
        let [floor, u_floor, base, httf] = r.list()?;
        let blinds = r.index(5)?;
        let (blinds, with_inlets) = ([Blinds::None, Blinds::Inside, Blinds::Outside][blinds % 3], blinds > 2);
        let [wind_limit, night_share] = r.list()?;
        if [floor, u_floor, base, httf, wind_limit].iter().any(|x| *x < 0.0) || !share(&night_share) {
            return e("with a floor, an air flow or a limit that is not possible (Tables 14 and 19)");
        }
        let all: Vec<_> = zones.iter().flat_map(|z| &z.groups).collect();
        let mut sides: Vec<Side> = Vec::new();
        r.many(all.len(), |r| {
            let group = r.index(all.len() - 1)?;
            let h = r.num()?;
            let mut summer = Vec::new();
            let facets = r.many(10_000, |r| {
                let [sun, hot, alpha, beta] = r.list()?;
                summer.push(hot);
                Ok(Facet { sun, sky: 0.0, alpha, beta, around: r.flag()?, bridge: r.flag()?, masks: mask(r)? })
            })?;
            let own = &all[group].flat.windows;
            let windows = r.many(own.len(), |r| {
                let k = r.index(own.len().max(1) - 1)?;
                if std::mem::replace(&mut taken[group][k], true) {
                    return e("before a window that stands behind one already");
                }
                if own[k].rouvmax > 0.0 {
                    return e("before a window that opens against the heat (p. 255)");
                }
                Ok(k)
            })?;
            if h < 0.0 || sides.iter().any(|s| s.group == group) {
                return e("that has a group twice, or a loss below 0");
            }
            let h_windows = windows.iter().map(|k| own[*k].area * own[*k].u_sp.0).sum();
            sides.push(Side { group, h, facets, summer, windows, h_windows });
            Ok(())
        })?;
        if !(sides.iter().map(|s| s.h + s.h_windows).sum::<f64>() > 0.0) {
            return e("that touches no wall and no window of a group (p. 118)");
        }
        let inlets = if with_inlets { r.many(all.len(), |r| r.index(all.len() - 1))? } else { Vec::new() };
        if inlets.iter().enumerate().any(|(n, k)| inlets[..n].contains(k) || !sides.iter().any(|s| s.group == *k)) {
            return e("that gives its air to a group that it does not touch, or twice");
        }
        Ok(Sunspace { faces, floor, u_floor, base, httf, blinds, wind_limit, night_share, sides, inlets })
    }
}

/// The sunspaces of a building, a list that may be left out. It marks the windows behind them.
pub(crate) fn read(r: &mut Reader, mut zones: Vec<&mut ZonePart>) -> R<Vec<Sunspace>> {
    if r.at >= r.v.len() {
        return Ok(Vec::new());
    }
    let mut taken: Vec<Vec<bool>> = zones.iter().flat_map(|z| &z.groups).map(|g| vec![false; g.flat.windows.len()]).collect();
    let known: Vec<&ZonePart> = zones.iter().map(|z| &**z).collect();
    let all = r.many(1000, |r| Sunspace::read(r, &known, &mut taken))?;
    let breathing: Vec<usize> = all.iter().flat_map(|s| s.inlets.iter().copied()).collect();
    if breathing.iter().enumerate().any(|(n, k)| breathing[..n].contains(k)) {
        return Err("building: a sunspace that gives its air to a group whose inlets take that of another one (the text has one temperature for all inlets of a group)".into());
    }
    for (g, taken) in zones.iter_mut().flat_map(|z| &mut z.groups).zip(taken) {
        g.flat.windows.iter_mut().zip(taken).for_each(|(w, behind)| w.behind = behind);
    }
    Ok(all)
}

/// A sunspace with its sun, ready before the first hour.
pub(crate) struct Lit<'a> {
    space: &'a Sunspace,
    suns: Vec<Rc<Vec<Rays>>>,
    /// Sunlight that the opaque parts of each side would take without the space, W.
    behind: Vec<Vec<f64>>,
}

impl<'a> Lit<'a> {
    pub fn new(rules: &Rules, calc: Calc, p: &mut Place, space: &'a Sunspace) -> Self {
        let suns = space.faces.iter().map(|f| p.suns.get(rules, &p.climate, f.view.clone(), GROUND)).collect();
        let behind = space.sides.iter().map(|s| if calc == Calc::ThD { summer_heat(rules, p, &s.facets, &s.summer) } else { heat_on_facets(rules, &mut p.suns, &p.climate, &s.facets, GROUND) }).collect();
        Lit { space, suns, behind }
    }

    /// Whether it stands before these groups.
    pub fn before(&self, groups: &Range<usize>) -> bool {
        groups.contains(&self.space.sides[0].group)
    }

    /// Hour `i`, from 0, after `Group::seasons` and before `Group::begin`. `first`: the number of the first of `gs` in the building.
    pub fn hour(&self, i: usize, hours: &[Hour], climate: &Climate, s: &mut State, gs: &mut [Group], first: usize) {
        let air = &climate.air[i];
        let sides = &self.space.sides;
        let o = Outdoors { theta: air.t_e, wind: air.wind, hleg_deb: hours[i].hleg_deb, light: self.suns.iter().map(|x| x[i].ed + x[i].ef + x[i].er).sum() };
        let inside = heated_side(sides.iter().map(|x| (x.h_windows + x.h, gs[x.group - first].air().0)));
        let open = self.space.control(s, &o, sides.iter().map(|x| gs[x.group - first].beside_a_space(i)));
        let (b, _) = self.space.balance(s, &o, self.suns.iter().map(|x| x[i].d + x[i].f + x[i].r), inside, open);
        for (x, sun) in sides.iter().zip(&self.behind) {
            gs[x.group - first].stands_behind(b, x.h, sun[i], &x.windows);
        }
        for k in &self.space.inlets {
            gs[*k - first].breathes_from(s.theta);
        }
    }
}
