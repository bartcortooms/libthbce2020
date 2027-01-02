//! Walls, thermal bridges and windows with the sun of the whole year worked out once:
//! `opaque-walls` (pp. 286 to 293), `thermal-bridges` (pp. 296 to 305), `window-factors` (pp. 236 to 244),
//! `window-heat-and-light` (pp. 225 to 244) and `group-windows` (pp. 276 to 280).

use crate::climate::Climate;
use crate::lighting::light_weights;
use crate::openings::OpeningKind;
use crate::rules::*;
use crate::seasons::Calc;
use crate::shutters::*;
use crate::solar::*;
use std::rc::Rc;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Position {
    Vertical,
    Upward,
    Downward,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Wall {
    pub area: f64,
    pub u: f64,
    /// Factor of an unheated space behind it, 1 outdoors.
    pub b: f64,
    /// The position for which U was calculated.
    pub position: Position,
    pub beta: f64,
    pub alpha: f64,
    /// Solar factors under the conditions c and e.
    pub s_c: f64,
    pub s_e: f64,
    /// Over the ground, a crawl space or a cellar: no sun and no sky.
    pub sheltered: bool,
    pub masks: Masks,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Bridge {
    pub length: f64,
    pub psi: f64,
    pub b: f64,
    pub alpha: f64,
    pub beta: f64,
    pub s_c: f64,
    pub s_e: f64,
    /// Beside a floor over the ground or a crawl space it still sees the sun: that is the choice of the known house.
    pub sheltered: bool,
    pub masks: Masks,
}

/// Solar and light factors of a window in one position of its shutter.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Factors {
    pub sw1: f64,
    pub sw2: f64,
    pub sw3: f64,
    pub tli: f64,
    pub tlid: f64,
}

/// A window behind a venetian blind with its slats in one position: `window-factors`, pp. 233 to 244.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Slatted {
    /// The three parts of the solar factor, `Sw1`, `Sw2` and `Sw3`, for direct, diffuse and reflected sunlight.
    pub sun: [[f64; 3]; 3],
    /// `Tli_dir`, `Tlid_dir`, `Tld_dif`, `Tld_ref` and `Tlid_ref`: transmission of direct light, the part of it that comes in diffuse, transmission of diffuse light and of reflected light, and the part of the last
    /// that comes in diffuse.
    pub light: [f64; 5],
}

impl Slatted {
    /// The sunlight that comes in by the three ways, W/m² (`window-heat-and-light`, F_s1 to F_s3 with the protection in place).
    pub fn sun(&self, r: &Rays) -> [f64; 3] {
        std::array::from_fn(|k| self.sun[0][k] * r.d + self.sun[1][k] * r.f + self.sun[2][k] * r.r)
    }
    /// Direct, diffuse and reflected light behind it, lx (Flt1 to Flt3).
    pub fn light(&self, r: &Rays) -> [f64; 3] {
        let [dir, dir_dif, dif, refl, refl_dif] = self.light;
        [(dir - dir_dif) * r.ed, dir_dif * r.ed + dif * r.ef + refl_dif * r.er, (refl - refl_dif) * r.er]
    }
    /// The conditions of `window-factors` for one position.
    pub fn check(&self) -> Result<(), String> {
        let [dir, dir_dif, dif, refl, refl_dif] = self.light;
        let sun = self.sun.iter().all(|s| s.iter().all(|x| *x >= 0.0) && s.iter().sum::<f64>() <= 1.0 + 1e-9);
        let light = [(dir_dif, dir), (0.0, dif), (refl_dif, refl)].iter().all(|(part, all)| *part >= 0.0 && part <= all && *all <= 1.0);
        if sun && light { Ok(()) } else { Err("a venetian blind: more heat or light passes than falls on it, or more of it diffuse than all (Table 35, pp. 221 to 225)".into()) }
    }
}

/// What a window with a venetian blind has in place of `Window::ap`.
#[derive(Clone, Debug, PartialEq)]
pub struct Slats {
    /// Th-B and Th-C, conditions c: at the heights of the sun 0, 15, 30, 45, 60 and 75° of `profile_height` (Eq. 212). Only direct sunlight and direct light depend on that height. The rest depends on the position of the
    /// slats: it is the value at 45° six times when they are fixed, and at 90° less the height when they follow the sun.
    pub heights: [Slatted; 6],
    /// Th-D, conditions e: the slats are vertical the whole year (p. 217). None if it is not calculated, or if the summer comfort has `heights` by the rule BLIND_AS_IN_BBIO.
    pub vertical: Option<Slatted>,
}

impl Slats {
    /// A straight line between two heights, and the nearest one outside the table.
    pub fn at(&self, height: f64) -> Slatted {
        let x = (height / 15.0).clamp(0.0, 5.0);
        let i = (x as usize).min(4);
        let (a, b, t) = (&self.heights[i], &self.heights[i + 1], x - i as f64);
        let mix = |a: f64, b: f64| (1.0 - t) * a + t * b;
        Slatted { sun: std::array::from_fn(|j| std::array::from_fn(|k| mix(a.sun[j][k], b.sun[j][k]))), light: std::array::from_fn(|k| mix(a.light[k], b.light[k])) }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct Window {
    pub area: f64,
    pub alpha: f64,
    pub beta: f64,
    pub u_sp: (f64, f64),
    pub u_ap: (f64, f64),
    /// Bare window under the conditions c and e, and with its shutter closed under c and e.
    pub sp: [Factors; 2],
    pub ap: [Factors; 2],
    /// For a venetian blind, and for nothing else. `ap` then does not count.
    pub slats: Option<Box<Slats>>,
    pub protection: Protection,
    pub outside: bool,
    pub control: Control,
    pub second: bool,
    /// Share of the area that can be opened, and how the opening is worked.
    pub rouvmax: f64,
    pub opening: OpeningKind,
    /// Type 0 to 5 of Table 40 (p. 253).
    pub passage: usize,
    pub masks: Masks,
    /// Behind a sunspace it does not see the sky (`window-heat-and-light`, p. 234).
    pub behind: bool,
}

/// What the sun through a window depends on: how the shutter is worked and how the window opens is not in it.
pub fn same_glass(a: &Window, b: &Window) -> bool {
    (a.area, a.alpha, a.beta, a.u_sp, a.u_ap, &a.masks, a.behind) == (b.area, b.alpha, b.beta, b.u_sp, b.u_ap, &b.masks, b.behind) && a.sp == b.sp && a.ap == b.ap && a.slats == b.slats
}

/// U for the real slope: Eqs. 294 and 295, p. 292.
pub fn u_of_a_wall(w: &Wall) -> Result<f64, String> {
    if w.u == 0.0 {
        return Ok(0.0);
    }
    let r_si = match w.position {
        Position::Vertical => 0.17,
        Position::Upward => 0.14,
        Position::Downward => 0.21,
    };
    let r = 1.0 / w.u - r_si;
    if r + 0.14 <= 0.0 {
        return Err("envelope: the U-value of a wall is higher than its surfaces allow (p. 292)".into());
    }
    let (v, up, down) = (1.0 / (r + 0.17), 1.0 / (r + 0.14), 1.0 / (r + 0.21));
    let b = w.beta;
    Ok(if b < 30.0 {
        up
    } else if b < 60.0 {
        (v - up) / 30.0 * b + (60.0 * up - 30.0 * v) / 30.0
    } else if b < 120.0 {
        v
    } else if b < 150.0 {
        (down - v) / 30.0 * b + (150.0 * v - 120.0 * down) / 30.0
    } else {
        down
    })
}

/// U of a window for its slope: p. 231.
pub fn u_of_a_window(u: (f64, f64), beta: f64) -> f64 {
    if beta < 30.0 {
        u.1
    } else if beta < 60.0 {
        (u.0 - u.1) / 30.0 * beta + (60.0 * u.1 - 30.0 * u.0) / 30.0
    } else {
        u.0
    }
}

/// What the opaque parts have the whole year.
#[derive(Clone, Debug, Default)]
pub struct Opaque {
    /// H_TH_kpt, W/K.
    pub h: f64,
    pub a_facade: f64,
    pub a_roof: f64,
    /// phi_sh of every hour, W.
    pub phi_sh: Vec<f64>,
}

/// Something that the sun reaches: the key of a year of sunlight.
#[derive(Clone, Debug, PartialEq)]
pub struct View {
    pub alpha: f64,
    pub beta: f64,
    pub masks: Masks,
}

impl View {
    /// A clear surface has no size, so that all of one direction share their sun.
    pub fn new(alpha: f64, beta: f64, masks: &Masks) -> View {
        let clear = masks.is_clear();
        View { alpha: if beta == 0.0 && clear { 0.0 } else { alpha }, beta, masks: if clear { Masks::default() } else { masks.clone() } }
    }
}

/// Years of sunlight, kept for the surfaces that do not change.
#[derive(Default)]
pub struct Suns {
    /// Each with the rules for the light and the shade on a surface: another zone or study at the same place may have others.
    known: Vec<(View, [f64; 2], (RevealEdges, GroundFromBelow), Rc<Vec<Rays>>)>,
}

impl Suns {
    pub fn clear(&mut self) {
        self.known.clear();
    }
    pub fn get(&mut self, rules: &Rules, climate: &Climate, view: View, alb: [f64; 2]) -> Rc<Vec<Rays>> {
        let by = (rules.reveal_edges, rules.ground_from_below);
        if let Some(x) = self.known.iter().find(|(v, a, b, _)| *v == view && *a == alb && *b == by) {
            return x.3.clone();
        }
        let r = Rc::new(year_on_a_surface(rules, &climate.sun, view.alpha, view.beta, &view.masks, alb[0], alb[1]));
        if self.known.len() > 40 {
            self.known.remove(0);
        }
        self.known.push((view, alb, by, r.clone()));
        r
    }
}

/// Components `opaque-walls` and `thermal-bridges` for the whole year.
pub fn opaque(rules: &Rules, suns: &mut Suns, climate: &Climate, calc: Calc, walls: &[Wall], bridges: &[Bridge], alb: [f64; 2]) -> Result<Opaque, String> {
    let mut o = Opaque::default();
    let mut sky = 0.0;
    // Area times solar factor for each view, under the conditions c and e.
    let mut views: Vec<(View, f64, f64)> = Vec::new();
    let mut add = |v: View, c: f64, e: f64| match views.iter_mut().find(|x| x.0 == v) {
        Some(x) => {
            x.1 += c;
            x.2 += e;
        }
        None => views.push((v, c, e)),
    };
    for w in walls {
        let u = u_of_a_wall(w)?;
        o.h += w.area * w.b * u;
        if (60.0..=120.0).contains(&w.beta) {
            o.a_facade += w.area;
        } else if w.beta < 60.0 {
            o.a_roof += w.area;
        }
        if !w.sheltered {
            sky += w.area * u / 25.0 * 5.5 * plane(0.0, w.beta).cos_b.max(0.0);
            add(View::new(w.alpha, w.beta, &w.masks), w.area * w.s_c, w.area * w.s_e);
        }
    }
    for b in bridges {
        o.h += b.length * b.b * b.psi;
        if !b.sheltered {
            sky += b.length * b.psi / 25.0 * 5.5 * plane(0.0, b.beta).cos_b.max(0.0);
            add(View::new(b.alpha, b.beta, &b.masks), b.length * b.s_c, b.length * b.s_e);
        }
    }
    o.phi_sh = climate.air.iter().map(|a| sky * (a.t_sky - a.t_e)).collect();
    for (v, c, e) in views {
        if c == 0.0 && e == 0.0 {
            continue;
        }
        let sun = suns.get(rules, climate, v, alb);
        for (d, day) in o.phi_sh.chunks_mut(24).enumerate() {
            let hot = calc == Calc::ThD && (climate.adaptive[d] || rules.solar_factor_e == SolarFactorE::Calculation);
            let k = if hot { e } else { c };
            for (x, r) in day.iter_mut().zip(&sun[d * 24..]) {
                *x += k * (r.d + r.f + r.r);
            }
        }
    }
    Ok(o)
}

/// What the sun and the sky reach of the opaque parts, already multiplied by areas and factors.
#[derive(Clone, Debug, PartialEq)]
pub struct Facet {
    /// m² that take all sunlight, and W/K towards the sky.
    pub sun: f64,
    pub sky: f64,
    pub alpha: f64,
    pub beta: f64,
    /// A thermal bridge without a direction: a quarter to each cardinal point, or all of it horizontal (rule BRIDGE_HORIZONTAL_SUN).
    pub around: bool,
    /// Any thermal bridge. It keeps its horizon under the rule NO_HORIZON_ON_WALLS.
    pub bridge: bool,
    pub planted: Option<Planted>,
    pub masks: Masks,
}

/// A wall or a roof with plants, `opaque-walls` (Table 48, p. 289, and Eq. 293, p. 291): the m² that take all sunlight while they have leaves, outside the adaptive comfort period and in it, and the two hours between which that is, 2161 and 6553 by convention.
/// The hours are counted from 1 (reading number-of-the-hour), and neither of the two is in the season.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Planted {
    pub sun: f64,
    pub summer: f64,
    pub from: f64,
    pub to: f64,
}

impl Facet {
    /// Eqs. 292 and 293 (p. 291): the m² that take all sunlight in hour `h` of the year, counted from 1.
    #[inline]
    pub fn takes(&self, h: f64) -> f64 {
        match self.planted {
            Some(p) if p.from < h && h < p.to => p.sun,
            _ => self.sun,
        }
    }
    /// The same wall in the adaptive comfort period, where `sun` m² without leaves take all sunlight (Eq. 291).
    pub fn in_summer(&self, sun: f64) -> Facet {
        Facet { sun, planted: self.planted.map(|p| Planted { sun: p.summer, ..p }), ..self.clone() }
    }
    /// The same in the adaptive comfort period under these rules. With `OPAQUE_WINTER_FACTOR` a wall or a roof keeps its factors `_c`, with and without leaves, and only a thermal bridge has the factor of the text.
    pub fn in_adaptive_comfort(&self, rules: &Rules, sun: f64) -> Facet {
        if self.bridge || rules.opaque_winter == OpaqueWinter::Published { self.in_summer(sun) } else { self.clone() }
    }
}

/// phi_sh of every hour in W, for facets.
pub fn heat_on_facets(rules: &Rules, suns: &mut Suns, climate: &Climate, facets: &[Facet], alb: [f64; 2]) -> Vec<f64> {
    let mut sky = 0.0;
    let mut views: Vec<(View, f64)> = Vec::new();
    let mut planted: Vec<(View, &Facet)> = Vec::new();
    let mut add = |v: View, a: f64| match views.iter_mut().find(|x| x.0 == v) {
        Some(x) => x.1 += a,
        None => views.push((v, a)),
    };
    for f in facets {
        let masks = if rules.wall_horizon == WallHorizon::Closest && !f.bridge {
            // Trees are a mask of their own (AMB-365).
            Masks { horizon: None, ..f.masks.clone() }
        } else {
            f.masks.clone()
        };
        if !f.around {
            sky += f.sky / 25.0 * 5.5 * plane(0.0, f.beta).cos_b.max(0.0);
            let view = View::new(f.alpha, f.beta, &masks);
            if f.planted.is_some() {
                planted.push((view, f));
            } else {
                add(view, f.sun);
            }
        } else if rules.bridge_sun == BridgeSun::Closest {
            add(View::new(0.0, 0.0, &masks), f.sun);
        } else {
            for a in [0.0, 90.0, 180.0, 270.0] {
                add(View::new(a, 90.0, &masks), f.sun / 4.0);
            }
        }
    }
    let mut phi: Vec<f64> = climate.air.iter().map(|a| sky * (a.t_sky - a.t_e)).collect();
    for (v, a) in views {
        if a != 0.0 {
            for (x, r) in phi.iter_mut().zip(suns.get(rules, climate, v, alb).iter()) {
                *x += a * (r.d + r.f + r.r);
            }
        }
    }
    for (v, f) in planted {
        for (i, (x, r)) in phi.iter_mut().zip(suns.get(rules, climate, v, alb).iter()).enumerate() {
            *x += f.takes(i as f64 + 1.0) * (r.d + r.f + r.r);
        }
    }
    phi
}

/// One hour of one window, with its shutter open and closed. W, and lx in the rooms for the light.
#[derive(Clone, Copy, Debug, Default)]
pub struct Pane {
    pub s1: [f64; 2],
    /// Long-wave gain with the exchange with the sky: F_s2 + F_tvc.
    pub s2: [f64; 2],
    pub s3: [f64; 2],
    /// Light in the rooms, lx.
    pub light: [f64; 2],
    /// Light on the window from outside, lx.
    pub etp: f64,
}

#[derive(Clone, Debug)]
pub struct WindowYear {
    pub panes: Vec<Pane>,
    /// Conductance with the shutter open and closed, W/K.
    pub h: [f64; 2],
    /// Light in the rooms for each lx on the window behind a screen against glare. It lets 0.1 through and diffuses all of it, `Tli2` and `Tlid2` (Eqs. 234 to 237, p. 244).
    pub screen: f64,
}

/// Where the light of a window goes: `type_baie_l` of `light_weights`, and the floor in m² over which it counts.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Daylight {
    pub kind: u8,
    pub floor: f64,
}

impl Daylight {
    /// All of a home counts as one room.
    pub fn home(a_gr: f64) -> Daylight {
        Daylight { kind: 2, floor: a_gr }
    }
}

/// Components `window-factors` and `window-heat-and-light` for the whole year.
pub fn window_year(rules: &Rules, suns: &mut Suns, climate: &Climate, calc: Calc, w: &Window, alb: [f64; 2], lit: Daylight) -> WindowYear {
    let e = (calc == Calc::ThD) as usize;
    let f = [w.sp[e], w.ap[e]];
    let by_season = calc == Calc::ThD && rules.window_factors == WindowFactors::Closest;
    let u = [u_of_a_window(w.u_sp, w.beta), u_of_a_window(w.u_ap, w.beta)];
    let sun = suns.get(rules, climate, View::new(w.alpha, w.beta, &w.masks), alb);
    let p = plane(w.alpha, w.beta);
    let cos_b = p.cos_b;
    // The cosine of 90° is not 0 in floating point. It is a trace here and changes nothing.
    let sky = if w.behind { 0.0 } else { 5.5 * cos_b.max(0.0) / 25.0 };
    let (k1, k2, k3) = light_weights(lit.kind);
    let k = if lit.floor > 0.0 { w.area / lit.floor } else { 0.0 };
    let panes = sun
        .iter()
        .zip(&climate.air)
        .enumerate()
        .map(|(hour, (r, a))| {
            // Rule WINDOW_FACTORS_BY_SEASON: outside the adaptive comfort period an open window keeps its factors of winter.
            let f = if by_season && !climate.adaptive[hour / 24] { [w.sp[0], f[1]] } else { f };
            let i = r.d + r.f + r.r;
            let cold = sky * (a.t_sky - a.t_e);
            let light = |f: &Factors| {
                let flt1 = (f.tli - f.tlid) * r.ed;
                let flt2 = f.tlid * r.ed + f.tli * r.ef + f.tlid * r.er;
                let flt3 = (f.tli - f.tlid) * r.er;
                k * (k1 * flt1 + k2 * flt2 + k3 * flt3)
            };
            let mut pane = Pane {
                s1: [w.area * f[0].sw1 * i, w.area * f[1].sw1 * i],
                s2: [w.area * (f[0].sw2 * i + u[0] * cold), w.area * (f[1].sw2 * i + u[1] * cold)],
                s3: [w.area * f[0].sw3 * i, w.area * f[1].sw3 * i],
                light: [light(&f[0]), light(&f[1])],
                etp: r.ed + r.ef + r.er,
            };
            if let Some(s) = &w.slats {
                let y = match (&s.vertical, calc) {
                    (Some(v), Calc::ThD) => *v,
                    _ => s.at(profile_height(&climate.sun[hour], &p)),
                };
                let (heat, lx) = (y.sun(r), y.light(r));
                pane.s1[1] = w.area * heat[0];
                pane.s2[1] = w.area * (heat[1] + u[1] * cold);
                pane.s3[1] = w.area * heat[2];
                pane.light[1] = k * (k1 * lx[0] + k2 * lx[1] + k3 * lx[2]);
            }
            pane
        })
        .collect();
    WindowYear { panes, h: [w.area * u[0], w.area * u[1]], screen: k * k2 * 0.1 }
}

/// Conductance of a window in an hour (Eqs. 206 and 207, p. 232). An automatic protection counts as open
/// until it is closed completely.
#[inline]
pub fn window_conductance(h: &[f64; 2], automatic: bool, c: &Closing) -> f64 {
    if automatic {
        let rest = if c.r_rest < 1.0 { h[0] } else { h[1] };
        c.part * (c.r_part * h[1] + (1.0 - c.r_part) * h[0]) + (1.0 - c.part) * rest
    } else {
        let r = c.ratio();
        (1.0 - r) * h[0] + r * h[1]
    }
}
