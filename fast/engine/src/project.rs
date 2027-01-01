//! A building project in JSON. Every key is read or refused: an unknown word, a missing value or one that is
//! not possible gives an error with the place where it stands.

use crate::air::Inlets;
use crate::boiler::*;
use crate::emitters::*;
use crate::envelope::*;
use crate::heat_pump::*;
use crate::house::*;
use crate::json::Json;
use crate::openings::OpeningKind;
use crate::pipes::*;
use crate::plant::Place;
use crate::shutters::*;
use crate::solar::Masks;
use crate::tank::*;
use crate::ventilation::*;
use std::cell::RefCell;

/// An object whose keys are ticked off.
struct Obj<'a> {
    at: String,
    list: &'a [(String, Json)],
    /// Values that hold where the object has none, such as those of a type of window.
    base: Option<&'a [(String, Json)]>,
    read: RefCell<Vec<&'a str>>,
}

type R<T> = Result<T, String>;

impl<'a> Obj<'a> {
    fn new(at: impl Into<String>, v: &'a Json) -> R<Obj<'a>> {
        let at = at.into();
        let list = v.obj().ok_or(format!("{at}: this should be an object"))?;
        Ok(Obj { at, list, base: None, read: RefCell::new(Vec::new()) })
    }
    fn find(&self, k: &str) -> Option<&'a Json> {
        let hit = self.list.iter().find(|x| x.0 == k).or_else(|| self.base.and_then(|b| b.iter().find(|x| x.0 == k)));
        hit.filter(|x| !matches!(x.1, Json::Null)).map(|x| {
            self.read.borrow_mut().push(&x.0);
            &x.1
        })
    }
    fn place(&self, k: &str) -> String {
        if self.at.is_empty() { k.to_string() } else { format!("{}.{k}", self.at) }
    }
    fn need(&self, k: &str) -> R<&'a Json> {
        self.find(k).ok_or(format!("{} is missing", self.place(k)))
    }
    fn number(&self, k: &str, v: &Json) -> R<f64> {
        v.num().filter(|x| x.is_finite()).ok_or(format!("{} should be a number", self.place(k)))
    }
    fn num(&self, k: &str, low: f64, high: f64) -> R<f64> {
        let x = self.number(k, self.need(k)?)?;
        self.within(k, x, low, high)
    }
    fn within(&self, k: &str, x: f64, low: f64, high: f64) -> R<f64> {
        if x >= low && x <= high { Ok(x) } else { Err(format!("{} is {x}, and must lie between {low} and {high}", self.place(k))) }
    }
    fn maybe(&self, k: &str, low: f64, high: f64) -> R<Option<f64>> {
        match self.find(k) {
            None => Ok(None),
            Some(v) => {
                let x = self.number(k, v)?;
                self.within(k, x, low, high).map(Some)
            }
        }
    }
    fn or(&self, k: &str, default: f64, low: f64, high: f64) -> R<f64> {
        Ok(self.maybe(k, low, high)?.unwrap_or(default))
    }
    fn word(&self, k: &str) -> R<&'a str> {
        self.need(k)?.str().ok_or(format!("{} should be a word", self.place(k)))
    }
    fn word_or(&self, k: &str, default: &'a str) -> R<&'a str> {
        match self.find(k) {
            None => Ok(default),
            Some(v) => v.str().ok_or(format!("{} should be a word", self.place(k))),
        }
    }
    fn flag(&self, k: &str, default: bool) -> R<bool> {
        match self.find(k) {
            None => Ok(default),
            Some(Json::Bool(b)) => Ok(*b),
            Some(_) => Err(format!("{} should be true or false", self.place(k))),
        }
    }
    fn child(&self, k: &str) -> R<Obj<'a>> {
        Obj::new(self.place(k), self.need(k)?)
    }
    fn child_maybe(&self, k: &str) -> R<Option<Obj<'a>>> {
        self.find(k).map(|v| Obj::new(self.place(k), v)).transpose()
    }
    fn list(&self, k: &str) -> R<Vec<Obj<'a>>> {
        let v = self.need(k)?.arr().ok_or(format!("{} should be a list", self.place(k)))?;
        v.iter().enumerate().map(|(i, x)| Obj::new(format!("{}[{}]", self.place(k), i + 1), x)).collect()
    }
    fn numbers(&self, k: &str, n: usize, low: f64, high: f64) -> R<Vec<f64>> {
        let v = self.need(k)?.arr().ok_or(format!("{} should be a list of {n} numbers", self.place(k)))?;
        if v.len() != n {
            return Err(format!("{} should have {n} numbers and has {}", self.place(k), v.len()));
        }
        v.iter().map(|x| self.number(k, x).and_then(|x| self.within(k, x, low, high))).collect()
    }
    fn unknown<T>(&self, k: &str, word: &str, words: &str) -> R<T> {
        Err(format!("{}: \"{word}\" is not supported. Possible: {words}", self.place(k)))
    }
    /// At the end: what was not read is refused.
    fn done(&self) -> R<()> {
        let read = self.read.borrow();
        for (k, v) in self.list {
            if k != "name" && k != "note" && !matches!(v, Json::Null) && !read.iter().any(|r| r == k) {
                return Err(format!("{} is not known here, or does not go with the other values", self.place(k)));
            }
        }
        Ok(())
    }
}

/// Direction in degrees, or a word.
fn facing(o: &Obj) -> R<f64> {
    match o.need("facing")? {
        Json::Str(s) => match s.as_str() {
            "south" => Ok(0.0),
            "west" => Ok(90.0),
            "north" => Ok(180.0),
            "east" => Ok(270.0),
            s => o.unknown("facing", s, "south, west, north, east or degrees from the south towards the west"),
        },
        v => o.number("facing", v).and_then(|x| o.within("facing", x, 0.0, 360.0)),
    }
}

fn masks(o: &Obj, width: f64, height: f64) -> R<Masks> {
    let mut m = Masks { l_p: width, h_p: height, ..Masks::default() };
    if let Some(s) = o.child_maybe("shade")? {
        if let Some(h) = s.child_maybe("overhang")? {
            m.d_hm = h.num("depth", 0.0, 50.0)?;
            m.d_hp = h.num("above", 0.0, 50.0)?;
            h.done()?;
        }
        if let Some(f) = s.child_maybe("left_fin")? {
            m.d_vg = f.num("depth", 0.0, 50.0)?;
            m.d_pg = f.num("beside", 0.0, 50.0)?;
            f.done()?;
        }
        if let Some(f) = s.child_maybe("right_fin")? {
            m.d_vd = f.num("depth", 0.0, 50.0)?;
            m.d_pd = f.num("beside", 0.0, 50.0)?;
            f.done()?;
        }
        if let Some(b) = s.child_maybe("building")? {
            m.d_e = b.num("distance", 0.01, 1e5)?;
            m.hp_e = b.num("height", 0.0, 1e4)?;
            b.done()?;
        }
        m.reveal = s.or("reveal", 0.0, 0.0, 5.0)?;
        if m.reveal > 0.0 && m.d_hm == 0.0 && m.d_vg == 0.0 && m.d_vd == 0.0 {
            return Err(format!("{}.shade.reveal: without an overhang or a fin the reveal belongs in the solar factors of the window", o.at));
        }
        if s.find("horizon").is_some() {
            m.horizon = Some(s.numbers("horizon", 36, 0.0, 90.0)?);
        }
        if s.find("trees").is_some() {
            m.trees = Some(s.numbers("trees", 36, 0.0, 90.0)?);
        }
        s.done()?;
    }
    Ok(m)
}

fn wall(o: &Obj) -> R<Wall> {
    let position = match o.word("position")? {
        "vertical" => Position::Vertical,
        "upward" => Position::Upward,
        "downward" => Position::Downward,
        w => return o.unknown("position", w, "vertical, upward (a roof or ceiling), downward (a floor)"),
    };
    let flat = match position {
        Position::Vertical => 90.0,
        Position::Upward => 0.0,
        Position::Downward => 180.0,
    };
    let beta = o.or("slope", flat, 0.0, 180.0)?;
    let behind = o.word_or("behind", "outdoors")?;
    let (sheltered, b) = match behind {
        "outdoors" => (false, 1.0),
        // The U-value holds the ground. Neither sun nor sky (reading ground-crawl-space-or-cellar).
        "ground" => (true, 1.0),
        "unheated" => (true, o.num("b", 0.0, 1.5)?),
        w => return o.unknown("behind", w, "outdoors, ground, unheated"),
    };
    let (mut alpha, mut s_c, mut s_e, mut m) = (0.0, 0.0, 0.0, Masks::default());
    if !sheltered {
        if beta != 0.0 && beta != 180.0 {
            alpha = facing(o)?;
        }
        s_c = o.num("sun", 0.0, 1.0)?;
        s_e = o.or("sun_summer", s_c, 0.0, 1.0)?;
        m = masks(o, o.or("width", 1.0, 0.01, 1e3)?, o.or("height", 1.0, 0.01, 1e3)?)?;
    }
    let w = Wall { area: o.num("area", 0.0, 1e4)?, u: o.num("u", 0.0, 7.0)?, b, position, beta, alpha, s_c, s_e, sheltered, masks: m };
    o.done()?;
    Ok(w)
}

fn bridges(o: &Obj, out: &mut Vec<Bridge>) -> R<()> {
    let length = o.num("length", 0.0, 1e4)?;
    let psi = o.num("psi", 0.0, 10.0)?;
    let b = o.or("b", 1.0, 0.0, 1.5)?;
    let sheltered = o.flag("no_sun", false)?;
    let (s_c, s_e) = if sheltered {
        (0.0, 0.0)
    } else {
        let s = o.num("sun", 0.0, 1.0)?;
        (s, o.or("sun_summer", s, 0.0, 1.0)?)
    };
    let one = |length, alpha| Bridge { length, psi, b, alpha, beta: 90.0, s_c, s_e, sheltered, masks: Masks::default() };
    if o.find("facing").is_some() {
        out.push(one(length, facing(o)?));
    } else {
        // Component thermal-bridge-without-a-direction, p. 296: a quarter to each side.
        out.extend([0.0, 90.0, 180.0, 270.0].map(|a| one(length / 4.0, a)));
    }
    o.done()
}

fn factors(o: &Obj, sun: &str, light: &str) -> R<[Factors; 2]> {
    let c = o.numbers(sun, 3, 0.0, 1.0)?;
    let key = format!("{sun}_summer");
    let e = if o.find(&key).is_some() { o.numbers(&key, 3, 0.0, 1.0)? } else { c.clone() };
    let l = o.numbers(light, 2, 0.0, 1.0)?;
    if l[1] > l[0] {
        return Err(format!("{}: the diffused part is more than all of the light", o.place(light)));
    }
    if c.iter().sum::<f64>() > 1.0 || e.iter().sum::<f64>() > 1.0 {
        return Err(format!("{}: the three parts of the sun are more than the whole", o.place(sun)));
    }
    let f = |s: &[f64]| Factors { sw1: s[0], sw2: s[1], sw3: s[2], tli: l[0], tlid: l[1] };
    Ok([f(&c), f(&e)])
}

fn window(o: &Obj, noise: u8) -> R<Window> {
    let (w, h) = (o.num("width", 0.01, 100.0)?, o.num("height", 0.01, 100.0)?);
    let u = o.num("u", 0.1, 7.0)?;
    let u_flat = o.maybe("u_flat", 0.1, 9.0)?;
    let beta = o.or("slope", 90.0, 0.0, 90.0)?;
    if beta < 60.0 && u_flat.is_none() {
        return Err(format!("{} is missing: this window leans", o.place("u_flat")));
    }
    let sp = factors(o, "sun", "light")?;
    let mut win = Window {
        area: w * h,
        alpha: facing(o)?,
        beta,
        u_sp: (u, u_flat.unwrap_or(u)),
        u_ap: (u, u_flat.unwrap_or(u)),
        sp,
        ap: sp,
        slats: None,
        protection: Protection::None,
        outside: true,
        control: Control::ByHand,
        second: false,
        rouvmax: o.num("opens", 0.0, 1.0)?,
        opening: OpeningKind { automatic: false, override_possible: true, br: noise, own: None },
        passage: 0,
        masks: masks(o, w, h)?,
        behind: false,
    };
    if let Some(s) = o.child_maybe("shutter")? {
        win.protection = match s.word("kind")? {
            "shutter" => Protection::Shutter,
            "roller_blind" => Protection::RollerBlind,
            k => return s.unknown("kind", k, "shutter, roller_blind"),
        };
        win.outside = !s.flag("inside", false)?;
        let u = s.num("u", 0.1, 7.0)?;
        win.u_ap = (u, s.maybe("u_flat", 0.1, 9.0)?.unwrap_or(u));
        if beta < 60.0 && s.find("u_flat").is_none() {
            return Err(format!("{} is missing: this window leans", s.place("u_flat")));
        }
        win.ap = factors(&s, "sun", "light")?;
        win.passage = s.num("air_class", 0.0, 5.0)? as usize;
        win.control = match s.word("control")? {
            "by_hand" => Control::ByHand,
            "motor" => Control::Motor,
            "automatic" => Control::Automatic(Automation {
                presence_detector: s.flag("detects_people", false)?,
                clock: match s.word("night")? {
                    "none" => Clock::None,
                    "twilight" => Clock::Twilight,
                    k => return s.unknown("night", k, "none, twilight"),
                },
                eclim_auto: s.num("bright_from", 0.0, 2e5)?,
                toph_limh: s.num("warm_above", 0.0, 60.0)?,
                toph_limb: s.num("cool_below", 0.0, 60.0)?,
                vventlim_auto: s.or("wind_limit", 99.0, 0.0, 99.0)?,
                assumed: false,
            }),
            k => return s.unknown("control", k, "by_hand, motor, automatic"),
        };
        s.done()?;
    }
    o.done()?;
    Ok(win)
}

fn shell(o: &Obj) -> R<Shell> {
    let s = o.child("site")?;
    let site = Site {
        departement: s.word("departement")?.to_string(),
        altitude: s.num("altitude", 0.0, 3000.0)?,
        zone: s.word("zone")?.to_string(),
        ground: [s.or("ground_reflects_sun", 0.2, 0.0, 1.0)?, s.or("ground_reflects_light", 0.2, 0.0, 1.0)?],
    };
    let noise = match s.word("noise")? {
        "BR1" => 1,
        "BR2" => 2,
        "BR3" => 3,
        w => return s.unknown("noise", w, "BR1, BR2, BR3"),
    };
    s.done()?;
    let b = o.child("building")?;
    let i = b.child("inertia")?;
    let inertia = Inertia {
        daily: i.word("daily")?.to_string(),
        two_weeks: (i.word_or("two_weeks", "default")?.to_string(), i.num("two_weeks_area", 0.1, 20.0)?),
        year: i.num("year_area", 0.1, 20.0)?,
    };
    i.done()?;
    let v = o.child("ventilation")?;
    let n = v.child("inlets")?;
    let q = n.num("flow", 0.0, 1e4)?;
    let regulating = n.find("flow_at_high").is_some();
    let inlets = Inlets {
        self_regulating: regulating,
        m: q,
        m_prime: if regulating { n.num("flow_at_high", 0.0, 1e4)? } else { 0.0 },
        dp_1: n.or("pressure", 20.0, 1.0, 1e3)?,
        dp_2: n.or("pressure_high", 100.0, 1.0, 1e4)?,
        r: n.or("backwards", 1.0, 0.0, 1.0)?,
    };
    n.done()?;
    let c = v.child("conventional")?;
    let bbio_flows = (c.num("high", 0.0, 1e4)?, c.num("normal", 0.0, 1e4)?);
    c.done()?;
    if bbio_flows.0 < bbio_flows.1 {
        return Err("ventilation.conventional: the high flow is below the normal flow".into());
    }
    let mut out = Shell {
        site,
        area: b.num("living_area", 5.0, 5000.0)?,
        volume: b.num("volume", 10.0, 5e4)?,
        height: b.num("height", 1.8, 50.0)?,
        above_ground: b.or("above_ground", 0.0, -20.0, 50.0)?,
        openings: b.num("openings", 0.0, 50.0)?,
        inertia,
        leak: b.num("airtightness", 0.0, 10.0)?,
        walls: o.list("walls")?.iter().map(wall).collect::<R<_>>()?,
        bridges: Vec::new(),
        windows: Vec::new(),
        inlets,
        bbio_flows,
        omega_first: o.maybe("moisture_at_the_start", 0.0, 0.03)?,
    };
    b.done()?;
    if out.volume / out.area < 1.8 {
        return Err("building: the volume is too small for the living area".into());
    }
    for x in o.list("bridges")? {
        bridges(&x, &mut out.bridges)?;
    }
    let types = o.child_maybe("window_types")?;
    for mut x in o.list("windows")? {
        if x.find("type").is_some() {
            let k = x.word("type")?;
            let t = types.as_ref().and_then(|t| t.find(k)).and_then(|t| t.obj());
            x.base = Some(t.ok_or(format!("{}: there is no window type \"{k}\"", x.at))?);
        }
        out.windows.push(window(&x, noise)?);
    }
    if out.windows.is_empty() || out.walls.is_empty() {
        return Err("a house needs walls and windows".into());
    }
    Ok(out)
}

fn proof(o: &Obj) -> R<Proof> {
    match o.word("proof")? {
        "certified" => Ok(Proof::Certified),
        "justified" => Ok(Proof::Justified),
        w => o.unknown("proof", w, "certified, justified"),
    }
}

fn known(o: &Obj) -> R<Known> {
    if o.find("measured").is_some() {
        let mut cells = Vec::new();
        for c in o.list("measured")? {
            cells.push(Cell { amont: c.num("source", -50.0, 60.0)?, aval: c.num("water", 0.0, 100.0)?, cop: c.num("cop", 0.1, 20.0)?, pabs: c.num("kw", 0.001, 1e3)?, proof: proof(&c)? });
            c.done()?;
        }
        return Ok(Known::Measured(cells));
    }
    let pabs = o.num("kw", 0.001, 1e3)?;
    Ok(match o.maybe("declared_cop", 0.1, 20.0)? {
        Some(cop) => Known::Declared { cop, pabs },
        None => Known::Default { pabs },
    })
}

fn limits(o: &Obj) -> R<UseLimits> {
    let l = o.child("limits")?;
    let kind = match l.word("stops")? {
        "never" => LimitKind::None,
        "either" => LimitKind::Either,
        "both" => LimitKind::Both,
        w => return l.unknown("stops", w, "never, either, both"),
    };
    let r = if kind == LimitKind::None {
        UseLimits { kind, cools: false, amont: 0.0, aval: 0.0 }
    } else {
        UseLimits { kind, cools: false, amont: l.num("source_below", -50.0, 100.0)?, aval: l.num("water_above", -50.0, 100.0)? }
    };
    l.done()?;
    Ok(r)
}

fn machine(o: &Obj) -> R<PumpProduct> {
    let known = known(o)?;
    let rest = match o.child_maybe("at_rest")? {
        None => RestShare::Default,
        Some(r) => {
            let x = RestShare::Known(r.num("share", 0.0, 1.0)?, proof(&r)?);
            r.done()?;
            x
        }
    };
    let c = o.child("compressor")?;
    let compressor = match c.word("kind")? {
        "on_off" => Compressor::OnOff,
        "variable" if c.find("lowest").is_none() => Compressor::ContinuousDefault,
        "variable" => Compressor::Continuous { load: c.num("lowest", 0.01, 1.0)?, ratio: c.num("cop_ratio", 0.1, 2.0)?, proof: proof(&c)? },
        w => return c.unknown("kind", w, "on_off, variable"),
    };
    c.done()?;
    Ok(PumpProduct { known, rest, compressor, limits: limits(o)?, duct_fan: o.or("duct_fan", 0.0, 0.0, 1e4)? })
}

fn place(o: &Obj) -> R<Place> {
    match o.word("place")? {
        "inside" => Ok(Place::Inside),
        "outside" => Ok(Place::Outside(o.or("b", 1.0, 0.0, 1.5)?)),
        w => o.unknown("place", w, "inside, outside"),
    }
}

fn tank(o: &Obj, electric: bool) -> R<TankData> {
    let t = o.child("tank")?;
    let ins = match t.word("loss")? {
        "certified" => Insulation::Certified(t.num("ua", 0.0, 100.0)?),
        "justified" => Insulation::Justified(t.num("ua", 0.0, 100.0)?),
        "default" => Insulation::Default,
        w => return t.unknown("loss", w, "certified, justified, default"),
    };
    let row = match (electric, t.word_or("stands", "vertical")?) {
        (true, "vertical") => TankRow::VerticalElectric,
        (true, "horizontal") => TankRow::HorizontalElectric,
        (false, "vertical" | "horizontal") => TankRow::Other,
        (_, w) => return t.unknown("stands", w, "vertical, horizontal"),
    };
    let r = TankData {
        litres: t.num("litres", 5.0, 5000.0)?,
        insulation: ins,
        row,
        hours: match t.word_or("hours", "always")? {
            "always" => TankHours::Permanent,
            "night" => TankHours::Night,
            "day" => TankHours::Day,
            w => return t.unknown("hours", w, "always, night, day"),
        },
        hysteresis: t.or("hysteresis", 2.0, 0.0, 20.0)?,
        sensor: t.num("sensor", 1.0, 4.0)? as usize,
        theta_max: t.num("highest", 40.0, 100.0)?,
        setpoint: t.or("setpoint", 55.0, 40.0, 90.0)?,
        departure: 0.0,
    };
    t.done()?;
    Ok(r)
}

fn exchanger(o: &Obj) -> R<Exchanger> {
    let e = o.child("exchanger")?;
    let x = Exchanger { zone: e.or("zone", 1.0, 1.0, 4.0)? as usize, height: e.num("height", 0.0, 1.0)?, ua: e.maybe("ua", 1.0, 1e6)? };
    e.done()?;
    Ok(x)
}

fn emitter(o: &Obj, joule: bool) -> R<EmitterData> {
    let kind = o.word("kind")?;
    // Table 85, p. 515.
    let Some(convective) = [("warm_air", 0.95), ("radiator", 0.7), ("radiant_on_wall", 0.7), ("floor", 0.5), ("stove", 0.5), ("panel", 0.35), ("ceiling", 0.2)]
        .iter()
        .find(|k| k.0 == kind)
        .map(|k| k.1)
    else {
        return o.unknown("kind", kind, "warm_air, radiator, radiant_on_wall, floor, stove, panel, ceiling");
    };
    let class = match o.word("class")? {
        "A" => SpaceClass::A,
        "B1" => SpaceClass::B1,
        "B2" => SpaceClass::B2,
        "B3" => SpaceClass::B3,
        "C" => SpaceClass::C,
        w => return o.unknown("class", w, "A, B1, B2, B3, C"),
    };
    let time = match o.word("control")? {
        "default" => TimeVariation::Default { full_stop: o.flag("full_stop", false)? },
        "certified" => TimeVariation::Certified(o.num("variation", 0.0, 10.0)?),
        "tested" => TimeVariation::Tested(o.num("variation", 0.0, 10.0)?),
        w => return o.unknown("control", w, "default, certified, tested"),
    };
    let lost = match o.child_maybe("behind")? {
        None => 0.0,
        Some(b) => {
            let x = b.num("resistance", 0.0, 100.0)? * b.num("u", 0.0, 7.0)?;
            b.done()?;
            x
        }
    };
    let e = EmitterData {
        rat_s: o.or("area_share", 1.0, 0.0, 1.0)?,
        rat_t: o.or("heat_share", 1.0, 0.0, 1.0)?,
        joule,
        convective,
        class,
        height: o.num("room_height", 1.8, 30.0)?,
        time,
        presence_detection: o.flag("detects_people", false)?,
        lost,
    };
    Ok(e)
}

fn network(o: &Obj) -> R<HeatingPipes> {
    let flow = match o.word("flow")? {
        "continuous" => FlowMode::Continuous,
        "intermittent" => FlowMode::Intermittent,
        "variable" => FlowMode::Variable,
        w => return o.unknown("flow", w, "continuous, intermittent, variable"),
    };
    let regulation = match o.word("follows")? {
        "departure" => Regulation::ConstantDeparture,
        "return" => Regulation::ConstantReturn,
        "outdoors" => Regulation::OutdoorTemperature,
        w => return o.unknown("follows", w, "departure, return, outdoors"),
    };
    let outdoors = regulation == Regulation::OutdoorTemperature;
    let pump = match o.word("pump")? {
        "none" => Pump::None,
        "constant_speed" => Pump::ConstantSpeed,
        "constant_pressure" => Pump::ConstantPressure,
        "reduced_pressure" => Pump::ReducedPressure,
        w => return o.unknown("pump", w, "none, constant_speed, constant_pressure, reduced_pressure"),
    };
    let (departure, ret) = (o.num("departure", 15.0, 95.0)?, o.num("return", 10.0, 95.0)?);
    if ret >= departure {
        return Err(format!("{}: the water comes back as warm as it leaves", o.at));
    }
    let p = HeatingPipes {
        departure,
        ret,
        drop: o.or("drop", departure - ret, 0.1, 60.0)?,
        flow,
        regulation,
        pump,
        pump_power: if pump == Pump::None { 0.0 } else { o.num("pump_power", 0.0, 1e4)? },
        q_nom: o.num("design_flow", 1e-4, 1e3)?,
        q_resid: if flow == FlowMode::Variable { o.num("least_flow", 0.0, 1e3)? } else { 0.0 },
        departure_min: if outdoors { o.num("lowest_departure", 5.0, 95.0)? } else { 0.0 },
        outdoor_limit: if outdoors { o.num("lowest_from", -20.0, 40.0)? } else { 0.0 },
        inside: o.num("inside", 0.0, 1e4)?,
        u_inside: o.num("inside_loss", 0.0, 10.0)?,
        outside: o.or("outside", 0.0, 0.0, 1e4)?,
        u_outside: if o.find("outside").is_some() { o.num("outside_loss", 0.0, 10.0)? } else { 0.0 },
        b: o.or("b", 1.0, 0.0, 1.5)?,
    };
    o.done()?;
    Ok(p)
}

fn efficiency(o: &Obj, k: &str) -> R<Efficiency> {
    let Some(e) = o.child_maybe(k)? else { return Ok(Efficiency::Default) };
    let v = e.num("percent", 1.0, 100.0)?;
    let r = match e.word("proof")? {
        "certified" => Efficiency::Certified(v),
        "tested" => Efficiency::Tested(v),
        "declared" => Efficiency::Declared(v),
        w => return e.unknown("proof", w, "certified, tested, declared"),
    };
    e.done()?;
    Ok(r)
}

fn boiler(o: &Obj) -> R<BoilerData> {
    let d = BoilerData {
        kind: match o.word("type")? {
            "condensing" => BoilerKind::Condensing,
            "classic" => BoilerKind::Classic,
            w => return o.unknown("type", w, "condensing, classic"),
        },
        fuel: match o.word("fuel")? {
            "natural_gas" => Fuel::NaturalGas,
            "lpg" => Fuel::Lpg,
            "oil" => Fuel::Oil,
            w => return o.unknown("fuel", w, "natural_gas, lpg, oil"),
        },
        loading: Loading::ByHand,
        p_nom: o.num("kw", 0.1, 1e4)?,
        p_int: o.num("kw_part", 0.01, 1e4)?,
        r_nom: efficiency(o, "efficiency")?,
        r_int: efficiency(o, "efficiency_part")?,
        q_po_30: o.maybe("loss_at_rest", 0.0, 1e5)?,
        w_rest: o.maybe("electric_rest", 0.0, 1e4)?,
        w_nom: o.maybe("electric_full", 0.0, 1e4)?,
        w_int: o.maybe("electric_part", 0.0, 1e4)?,
        flue: match o.word("flue")? {
            "no_fan" => Flue::NoFan,
            "fan" => Flue::Fan,
            "damper" => Flue::Damper,
            w => return o.unknown("flue", w, "no_fan, fan, damper"),
        },
    };
    Ok(d)
}

fn extract(v: &Obj) -> R<Extract> {
    match v.word("kind")? {
        "extract" => {}
        w => return v.unknown("kind", w, "extract. Balanced ventilation, airing by a system and ventilation by windows are not covered"),
    }
    let mut outlets = Vec::new();
    for o in v.list("outlets")? {
        outlets.push(Outlet {
            peak: o.num("high", 0.0, 1e4)?,
            base: match o.maybe("mean", 0.0, 1e4)? {
                Some(q) => BaseFlow::Assessment(q),
                None => BaseFlow::Hygiene(o.num("normal", 0.0, 1e4)?),
            },
            manual: o.or("switches", 0.0, 0.0, 12.0)?,
            timed: o.or("timers", 0.0, 0.0, 24.0)?,
            excess: match o.find("excess") {
                None => return Err(format!("{} is missing: \"default\", \"self_regulating\" or the value of the assessment", o.place("excess"))),
                Some(Json::Str(s)) if s == "default" => 1.3,
                Some(Json::Str(s)) if s == "self_regulating" => 1.15,
                Some(Json::Str(s)) => return o.unknown("excess", s, "default, self_regulating, a number"),
                Some(_) => o.num("excess", 1.0, 3.0)?,
            },
        });
        o.done()?;
    }
    let d = v.child("ducts")?;
    let class = d.word("class")?;
    let leak = match duct_class(class) {
        Some(l) => l,
        None => return d.unknown("class", class, "A, B, C, default"),
    };
    let ducts = match d.maybe("area", 0.0, 1e4)? {
        None => Ducts::Default,
        Some(area) => Ducts::Entered { area, inside: d.num("inside", 0.0, 1.0)? },
    };
    let low_pressure = d.flag("low_pressure", false)?;
    d.done()?;
    let f = v.child("fan")?;
    let x = Extract { outlets, leak, low_pressure, ducts, fan_base: f.num("normal", 0.0, 1e4)?, fan_peak: f.num("high", 0.0, 1e4)? };
    f.done()?;
    v.done()?;
    Ok(x)
}

fn systems(o: &Obj) -> R<Systems> {
    let v = o.child("ventilation")?;
    // Read with the shell.
    let _ = (v.find("inlets"), v.find("conventional"));
    let extract = extract(&v)?;
    let mut emitters = Vec::new();
    let mut heating = Vec::new();
    let mut the_boiler = None;
    let mut boiler_place = Place::Inside;
    for h in o.list("heating")? {
        let kind = h.word("generator")?;
        let nets_known = h.find("networks").is_some();
        let mut own = Vec::new();
        let mut nets = Vec::new();
        let mut kinds = Vec::new();
        let mut take = |e: Obj<'_>, own: &mut Vec<usize>| -> R<usize> {
            kinds.push(e.word("kind")?.to_string());
            emitters.push(emitter(&e, kind == "electric")?);
            e.done()?;
            own.push(emitters.len() - 1);
            Ok(emitters.len() - 1)
        };
        if nets_known {
            for n in h.list("networks")? {
                let list = n.list("emitters")?.into_iter().map(|e| take(e, &mut own)).collect::<R<Vec<_>>>()?;
                nets.push((network(&n)?, list));
            }
        } else {
            for e in h.list("emitters")? {
                take(e, &mut own)?;
            }
        }
        let generator = match kind {
            "electric" => Generator::Joule(h.num("power", 1.0, 1e6)?),
            "heat_pump" => {
                h.word("source").and_then(|s| if s == "outdoor_air" { Ok(()) } else { h.unknown("source", s, "outdoor_air") })?;
                let weight = match h.word("weight")? {
                    "heavy" => 1,
                    "medium" => 2,
                    "light" => 3,
                    "air" => 4,
                    w => return h.unknown("weight", w, "heavy (floor in the structure), medium (radiators), light (fan coils), air"),
                };
                Generator::Pump(machine(&h)?, weight)
            }
            "boiler" => {
                the_boiler = Some(boiler(&h)?);
                boiler_place = place(&h)?;
                Generator::Boiler
            }
            w => return h.unknown("generator", w, "electric, heat_pump, boiler"),
        };
        heating.push(Heating { generator, emitters: own, nets, constant: h.maybe("constant_water", 10.0, 95.0)? });
        h.done()?;
    }
    let w = o.child("hot_water")?;
    let kind = w.word("heater")?;
    let mut water_place = Place::Inside;
    if !matches!(kind, "instant" | "boiler_direct") {
        water_place = place(&w)?;
    }
    let water = match kind {
        "electric_tank" => WaterHeater::Element { tank: tank(&w, true)?, power: w.num("power", 1.0, 1e6)? },
        "heat_pump" => {
            w.word("source").and_then(|s| if s == "outdoor_air" { Ok(()) } else { w.unknown("source", s, "outdoor_air") })?;
            WaterHeater::Pump { tank: tank(&w, false)?, exchanger: exchanger(&w)?, machine: machine(&w)? }
        }
        "heating_heat_pump" => WaterHeater::HeatingPump { tank: tank(&w, false)?, exchanger: exchanger(&w)?, known: known(&w)?, limits: limits(&w)? },
        "boiler_tank" => WaterHeater::BoilerTank { tank: tank(&w, false)?, exchanger: exchanger(&w)? },
        "boiler_direct" => WaterHeater::BoilerDirect { theta: w.num("water", 30.0, 95.0)? },
        "instant" => WaterHeater::Instant { power: w.num("power", 1.0, 1e6)? },
        k => return w.unknown("heater", k, "electric_tank, heat_pump, heating_heat_pump, boiler_tank, boiler_direct, instant"),
    };
    let p = w.child("pipes")?;
    let pipes = TapPipes {
        theta: p.num("water", 30.0, 95.0)?,
        diameter: p.num("diameter", 0.0, 0.2)?,
        inside: p.maybe("inside", 0.0, 1e3)?,
        outside: p.or("outside", 0.0, 0.0, 1e3)?,
        b: p.or("b", 1.0, 0.0, 1.5)?,
    };
    p.done()?;
    let t = w.child("taps")?;
    let bath = match t.word("bath")? {
        "showers" => Bath::Showers,
        "small" => Bath::Small,
        "standard" => Bath::Standard,
        "large" => Bath::Large,
        "none" => Bath::None,
        k => return t.unknown("bath", k, "showers, small, standard, large, none"),
    };
    let taps = (t.num("ordinary", 0.0, 1.0)?, t.or("thermostatic", 0.0, 0.0, 1.0)?, t.or("timed", 0.0, 0.0, 1.0)?, bath);
    t.done()?;
    w.done()?;
    let s = o.child("summer")?;
    let dh_max = s.num("highest_dh", 351.0, 1e5)?;
    s.done()?;
    let programmer = match o.word("programmer")? {
        "clock" => Programmer::FixedHours,
        "clock_indoor" => Programmer::FixedHoursIndoor,
        "optimiser" => Programmer::Optimiser,
        k => return o.unknown("programmer", k, "clock, clock_indoor, optimiser"),
    };
    Ok(Systems { extract, emitters, heating, programmer, boiler: the_boiler, boiler_place, water, water_place, pipes, taps, dh_max, fans: 0.0 })
}

/// Reads a project. Without `heating` only the Bbio can be calculated.
pub fn read(v: &Json) -> R<House> {
    let o = Obj::new("", v)?;
    let shell = shell(&o)?;
    let systems = if o.find("heating").is_some() { Some(systems(&o)?) } else { None };
    o.done()?;
    Ok(House { shell, systems })
}

/// A year of weather in the form of the open files: a line with names, then 8760 rows with the number of the hour,
/// air °C, vapour g/kg, direct and diffuse sun W/m², sky °C, wind m/s, cold water °C, height and direction of the
/// sun in degrees.
pub fn weather_csv(text: &str) -> R<crate::climate::Weather> {
    let mut w = crate::climate::Weather::default();
    for (n, line) in text.lines().skip(1).filter(|l| !l.trim().is_empty()).enumerate() {
        let mut v = [0.0; 10];
        let mut k = 0;
        for c in line.split(',') {
            let x = c.trim().parse::<f64>().map_err(|_| format!("weather, row {}: \"{c}\" is not a number", n + 1))?;
            *v.get_mut(k).ok_or(format!("weather, row {}: more than 10 columns", n + 1))? = x;
            k += 1;
        }
        if k != 10 || v[0] != n as f64 {
            return Err(format!("weather, row {}: 10 columns are needed, the first with the number of the hour from 0", n + 1));
        }
        for (list, x) in [&mut w.te0, &mut w.we0, &mut w.dirn, &mut w.diff, &mut w.tciel, &mut w.vent, &mut w.teau0].into_iter().zip(&v[1..]) {
            list.push(*x);
        }
        w.gamma.push(v[8].to_radians());
        w.psi.push(v[9].to_radians());
    }
    w.check()?;
    Ok(w)
}
