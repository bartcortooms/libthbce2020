//! A boiler for gas, oil or wood: `boiler-performance` (pp. 695 to 702) and `combustion-boiler` (pp. 695 to 708).

use crate::rules::*;
use crate::seasons::Calc;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BoilerKind {
    Classic,
    Condensing,
    /// Its water is at least at 70 °C, and its efficiencies do not depend on it (p. 699 and Table 120, p. 703).
    Wood,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Fuel {
    NaturalGas,
    Lpg,
    Oil,
    Logs,
    Pellets,
    Chips,
}

impl Fuel {
    pub fn is_wood(self) -> bool {
        matches!(self, Fuel::Logs | Fuel::Pellets | Fuel::Chips)
    }
}

/// How a wood boiler is loaded, and whether a fan moves its air (`Alim_Chaudière_Bois`, 0 to 3, p. 696). It only decides about its default electricity.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Loading {
    ByHand,
    ByHandWithFan,
    ByItself,
    ByItselfWithFan,
}

impl Loading {
    pub fn has_fan(self) -> bool {
        matches!(self, Loading::ByHandWithFan | Loading::ByItselfWithFan)
    }
    /// Table 119 (p. 701): W, and W for each kW.
    fn power(self, kw: f64) -> f64 {
        let (fixed, each) = match self {
            Loading::ByHand => (0.0, 0.0),
            Loading::ByHandWithFan => (74.0, 0.5),
            Loading::ByItself => (0.0, 10.0),
            Loading::ByItselfWithFan => (74.0, 10.5),
        };
        fixed + each * kw
    }
}

/// Where an efficiency comes from (p. 700).
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Efficiency {
    /// Percent of the higher heating value.
    Certified(f64),
    Tested(f64),
    Declared(f64),
    Default,
}

/// What keeps air from passing through the boiler at rest (Table 121).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Flue {
    NoFan,
    Fan,
    Damper,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct BoilerData {
    pub kind: BoilerKind,
    pub fuel: Fuel,
    /// No effect with gas or oil.
    pub loading: Loading,
    /// kW at full load and at 30 % load.
    pub p_nom: f64,
    pub p_int: f64,
    pub r_nom: Efficiency,
    pub r_int: Efficiency,
    /// Loss at rest with water 30 K above the air, power without load, at full and at part load, W.
    pub q_po_30: Option<f64>,
    pub w_rest: Option<f64>,
    pub w_nom: Option<f64>,
    pub w_int: Option<f64>,
    pub flue: Flue,
}

#[derive(Clone, Copy, Debug)]
pub struct Boiler {
    pub pcsi: f64,
    pub r_nom: f64,
    pub r_int: f64,
    pub q_po_30: f64,
    pub w_rest: f64,
    pub w_nom: f64,
    pub w_int: f64,
    p_nom: f64,
    p_int: f64,
    min: f64,
    alpha: (f64, f64),
    theta: (f64, f64),
    /// Part of the losses that goes through the walls while it works, and at rest (Tables 122 and 121, p. 708).
    share_work: f64,
    share_rest: f64,
    wood: bool,
    /// A wood boiler whose loss at rest is the default.
    default_wood_loss: bool,
    /// `R_dim`: so many equal boilers, which share the demand equally. Everything else here is of one of them (p. 695 and Eqs. 1081 to 1118, pp. 704 to 708).
    count: f64,
    /// Its loss at rest in every hour, W, by the rule WOOD_BOILER_LOSS_OF_2012.
    always_loses: Option<f64>,
    /// It condenses and burns natural gas: only then the rule of `with_rules` for its efficiency holds, and that for its heat here and for wood.
    condensing_gas: bool,
    /// Lowest temperature of its water by the rule BOILER_EFFICIENCY_IN_USE, °C. Without the rule it has no effect.
    lowest: Option<f64>,
    /// The rules BOILER_HEAT_BY_SERVICE, BOILER_EFFICIENCY_IN_USE and HOT_WATER_AT_FULL_LOAD, as far as they hold for it.
    by_service: bool,
    in_use: bool,
    full_load: bool,
    /// The rule WOOD_BOILER_IN_USE_OF_2012 holds for it. Then `pcsi` and the efficiencies are those of the method of 2012.
    wood_in_use: bool,
}

impl Boiler {
    /// A condensing boiler for natural gas whose values another program has settled: powers in kW, efficiencies in percent of the
    /// higher heating value, then the loss at rest and the electricity at rest, at full and at part load, W.
    pub fn of([p_nom, p_int, r_nom, r_int, q_po_30, w_rest, w_nom, w_int]: [f64; 8], flue: Flue) -> Result<Boiler, String> {
        let known = BoilerData { kind: BoilerKind::Condensing, fuel: Fuel::NaturalGas, loading: Loading::ByHand, p_nom, p_int, r_nom: Efficiency::Certified(r_nom), r_int: Efficiency::Certified(r_int),
            q_po_30: Some(q_po_30), w_rest: Some(w_rest), w_nom: Some(w_nom), w_int: Some(w_int), flue };
        // An efficiency on the higher heating value stays below 100, but the default at part load may come near.
        boiler(&known)
    }
}

/// Component `boiler-performance`.
pub fn boiler(d: &BoilerData) -> Result<Boiler, String> {
    let e = |t: &str| Err(format!("boiler: {t}"));
    if !(d.p_nom > 0.0 && d.p_int > 0.0 && d.p_int < d.p_nom) {
        return e("the power at 30 % load must lie above 0 and below the nominal power");
    }
    let pcsi = match d.fuel {
        Fuel::NaturalGas => 1.11,
        Fuel::Lpg => 1.09,
        Fuel::Oil => 1.07,
        Fuel::Logs | Fuel::Pellets | Fuel::Chips => 1.08,
    };
    let wood = d.fuel.is_wood();
    if wood != (d.kind == BoilerKind::Wood) {
        return e("wood burns in a wood boiler, and nothing else does");
    }
    let log = d.p_nom.ln() / 10f64.ln();
    let small = d.p_nom <= 400.0;
    let kept = |x: Efficiency, default: f64| {
        let (v, k) = match x {
            Efficiency::Default => return Ok(default),
            Efficiency::Certified(v) => (v, 1.0),
            Efficiency::Tested(v) => (v, 0.9),
            Efficiency::Declared(v) => (v, 0.8),
        };
        if v > 0.0 && v < 100.0 {
            Ok(k * v)
        } else {
            Err("boiler: an efficiency is entered in percent of the higher heating value, above 0 and below 100".to_string())
        }
    };
    // Table 118 (p. 701): the efficiencies at full and at part load with what is added for each power of ten of the kW, and the loss at rest.
    let [full, part, by_size, loss, bends] = match d.fuel {
        Fuel::Logs => [89.0, 84.0, 2.0, 14.0, -0.28],
        Fuel::Pellets | Fuel::Chips => [91.0, 88.0, 2.0, 14.0, -0.28],
        _ if small => [94.0, 103.0, 1.0, 4.0, -0.4],
        _ => [96.6, 105.6, 0.0, 4.0, 0.0],
    };
    let r_nom = kept(d.r_nom, (full + by_size * log) / pcsi)?;
    let r_int = kept(d.r_int, (part + by_size * log) / pcsi)?;
    if r_nom < 1.5 || r_int < 1.5 {
        return e("an efficiency below 1.5 percent: enter 88 and not 0.88");
    }
    let q_po_30 = d.q_po_30.unwrap_or(1000.0 * loss * d.p_nom.powf(bends) * d.p_nom / 100.0);
    let works = |kw: f64, gas: f64| if wood { d.loading.power(kw) } else { gas * kw.powf(0.48) };
    let w = (d.w_rest.unwrap_or(20.0), d.w_nom.unwrap_or(works(d.p_nom, 45.0)), d.w_int.unwrap_or(works(d.p_int, 15.0)));
    if !(q_po_30 >= 0.0 && w.0 >= 0.0 && w.1 >= 0.0 && w.2 >= 0.0) {
        return e("a loss or an electric power is negative");
    }
    Ok(Boiler {
        pcsi,
        r_nom,
        r_int,
        q_po_30,
        w_rest: w.0,
        w_nom: w.1,
        w_int: w.2,
        p_nom: d.p_nom,
        p_int: d.p_int,
        min: [40.0, 30.0, 70.0][d.kind as usize],
        alpha: [(0.04, 0.05), (0.2, 0.2), (0.0, 0.0)][d.kind as usize],
        theta: [(70.0, 40.0), (70.0, 33.0), (70.0, 70.0)][d.kind as usize],
        share_work: if wood { 0.25 } else { 0.3 },
        wood,
        default_wood_loss: wood && d.q_po_30.is_none(),
        count: 1.0,
        always_loses: None,
        condensing_gas: d.kind == BoilerKind::Condensing && d.fuel == Fuel::NaturalGas,
        lowest: None,
        by_service: false,
        in_use: false,
        wood_in_use: false,
        full_load: false,
        share_rest: match d.flue {
            Flue::NoFan => 0.5,
            Flue::Fan => 0.75,
            Flue::Damper => 1.0,
        },
    })
}

/// What the boiler keeps from the hour before.
#[derive(Clone, Copy, Debug)]
pub struct BoilerState {
    pub r_ecs: f64,
    pub q_fou_ch: f64,
    pub theta_ecs: f64,
    pub theta_ch: f64,
}

impl Default for BoilerState {
    fn default() -> Self {
        BoilerState { r_ecs: 0.0, q_fou_ch: 0.0, theta_ecs: 50.0, theta_ch: 50.0 }
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct BoilerHour {
    pub q_fou_ecs: f64,
    pub q_fou_ch: f64,
    /// Fuel on the lower heating value and electricity, Wh.
    pub fuel_ecs: f64,
    pub fuel_ch: f64,
    pub w_ecs: f64,
    pub w_ch: f64,
    /// Heat to the rooms around it, Wh, and the part of it that belongs to the heating.
    pub phi_vc: f64,
    pub phi_vc_ch: f64,
}

pub struct BoilerInput {
    /// What the boiler is for.
    pub heats: bool,
    pub makes_water: bool,
    pub q_req_ecs: f64,
    pub q_req_ch: f64,
    pub theta_ecs: f64,
    pub theta_ch: f64,
    pub theta_amb: f64,
    pub aut_ch: bool,
    pub inside: bool,
    /// By the rule BOILER_ELECTRICITY_ON_ONE_LINE: its electricity goes from rest to full load without a stop at part load.
    pub one_line: bool,
    /// By the rule `combustion-boiler.default-loss-of-a-wood-boiler`: the default loss at rest of a wood boiler is already that with water of 70 °C.
    pub loss_at_70: bool,
}

struct At {
    p_nom: f64,
    p_int: f64,
    /// Percent at full and at part load.
    r: f64,
    ri: f64,
    lost_nom: f64,
    lost_int: f64,
}

impl Boiler {
    /// A wood boiler whose values another program has settled, as with `of`, with the fuel, the loading and the flue. A value below 0 takes the default (Tables 118 and 119, p. 701).
    pub fn of_wood(fuel: Fuel, loading: Loading, [p_nom, p_int, r_nom, r_int, q_po_30, w_rest, w_nom, w_int]: [f64; 8], flue: Flue) -> Result<Boiler, String> {
        // The two ways to say that there is a fan must agree (id_pertes_parois of `combustion-boiler`).
        if !fuel.is_wood() || loading.has_fan() != (flue == Flue::Fan) {
            return Err("boiler: a wood boiler burns wood, and has a fan by its loading and by its flue, or by neither".into());
        }
        let known = |x: f64| (x >= 0.0).then_some(x);
        let proven = |x: f64| known(x).map_or(Efficiency::Default, Efficiency::Certified);
        boiler(&BoilerData { kind: BoilerKind::Wood, fuel, loading, p_nom, p_int: known(p_int).unwrap_or(0.3 * p_nom), r_nom: proven(r_nom), r_int: proven(r_int), q_po_30: known(q_po_30), w_rest: known(w_rest), w_nom: known(w_nom), w_int: known(w_int), flue })
    }

    /// Rule `WOOD_BOILER_LOSS_OF_2012`: without a declared loss at rest it is 8.5 % · min(P, 400)^-0.4 of the nominal power P in kW, in place of Table 118 (p. 701) and Eq. 1080. That is with water of 70 °C, in every hour.
    /// Every other boiler stays as it is.
    pub fn with_the_loss_of_2012(self) -> Self {
        Boiler { always_loses: self.default_wood_loss.then(|| 1000.0 * 0.085 * self.p_nom.min(400.0).powf(-0.4) * self.p_nom), ..self }
    }

    /// The rules that hold for it in this calculation, for every use of the building. `behind_a_pump`: a heat pump stands before it, for the rooms or for its tank.
    pub fn with_rules(self, rules: &Rules, calc: Calc, behind_a_pump: bool) -> Self {
        let summer = calc == Calc::ThD;
        let holds = !(summer && behind_a_pump);
        let of_2012 = !summer && rules.wood_boiler_loss == WoodBoilerLoss::Closest;
        let wood_in_use = self.wood && !summer && rules.wood_boiler_in_use == WoodBoilerInUse::Closest;
        // Higher over lower heating value as in the method of 2012. The efficiencies on the lower one, `pcsi` times these, stay as entered.
        let pcsi = if wood_in_use { 1.3 } else { self.pcsi };
        Boiler {
            pcsi,
            r_nom: self.r_nom * (self.pcsi / pcsi),
            r_int: self.r_int * (self.pcsi / pcsi),
            wood_in_use,
            by_service: holds && (self.condensing_gas || self.wood) && rules.boiler_heat == BoilerHeat::Closest,
            in_use: holds && self.condensing_gas && rules.boiler_in_use == BoilerInUse::Closest,
            full_load: holds && rules.summer_boiler == SummerBoiler::Closest,
            ..if of_2012 { self.with_the_loss_of_2012() } else { self }
        }
    }

    /// With the lowest temperature of its water, °C, for the rule BOILER_EFFICIENCY_IN_USE.
    pub fn with_lowest_water(self, lowest: f64) -> Result<Self, String> {
        if (0.0..=100.0).contains(&lowest) { Ok(Boiler { lowest: Some(lowest), ..self }) } else { Err("boiler: the lowest temperature of its water lies between 0 and 100 °C".into()) }
    }

    pub fn burns_wood(&self) -> bool {
        self.wood
    }

    /// So many of them, as one heater.
    pub fn times(self, count: f64) -> Self {
        Boiler { count, ..self }
    }

    /// Nominal power of all of them, W.
    pub fn power(&self) -> f64 {
        1000.0 * self.p_nom * self.count
    }

    #[inline]
    fn at(&self, theta: f64) -> At {
        // In use: 0.2 / 1.11 for each K, in place of 0.2 (Eqs. 1078 and 1079).
        let by = if self.in_use { self.pcsi } else { 1.0 };
        let r = (self.r_nom + self.alpha.0 / by * (self.theta.0 - theta)).min(100.0);
        let ri = (self.r_int + self.alpha.1 / by * (self.theta.1 - theta)).min(100.0);
        let p_nom = 1000.0 * r / self.r_nom * self.p_nom;
        let p_int = 1000.0 * ri / self.r_int * self.p_int;
        At { p_nom, p_int, r, ri, lost_nom: (100.0 / r - 1.0) * p_nom, lost_int: (100.0 / ri - 1.0) * p_int }
    }

    #[inline]
    fn rest(&self, theta: f64, amb: f64, at_70: bool) -> f64 {
        if let Some(lost) = self.always_loses {
            return lost;
        }
        if at_70 && self.default_wood_loss {
            return self.q_po_30;
        }
        let d = (theta - amb).max(0.0);
        // In use: Eq. 1080 with the loss divided by the efficiency at full load on the lower heating value.
        let q_po_30 = if self.in_use { self.q_po_30 * 100.0 / (self.pcsi * self.r_nom) } else { self.q_po_30 };
        if d == 0.0 { 0.0 } else { q_po_30 * (d / 30.0).powf(1.25) }
    }

    /// Losses and electricity while it gives `q` Wh in `t` hours.
    #[inline]
    fn working(&self, a: &At, q: f64, t: f64, rest: f64, one_line: bool) -> (f64, f64) {
        let least = a.p_int * t;
        let (lost, w) = if q <= least {
            let f = q / least;
            ((f * a.lost_int + (1.0 - f) * rest) * t, (f * self.w_int + (1.0 - f) * self.w_rest) * t)
        } else {
            let f = (q - least) / ((a.p_nom - a.p_int) * t);
            ((f * a.lost_nom + (1.0 - f) * a.lost_int) * t, (f * self.w_nom + (1.0 - f) * self.w_int) * t)
        };
        let lost = if self.in_use || self.wood_in_use { self.lost_in_use(a, q / t, rest) * t } else { lost };
        (lost, if one_line { self.w_rest * t + q / a.p_nom * (self.w_nom - self.w_rest) } else { w })
    }

    /// W lost by the rules BOILER_EFFICIENCY_IN_USE and WOOD_BOILER_IN_USE_OF_2012 at a load of `p` W. Up to the power at part load as Eqs. 1092 and 1094, with that power as entered (Eq. 1086).
    /// Above it the efficiency goes in a straight line, and not the losses (Eqs. 1095 and 1097). The line divides by the nominal power in W less the number of percent at part load
    /// on the lower heating value, before the correction for the water. So at full load it has not yet reached the efficiency there. Hot water at full load does not use the line.
    #[inline]
    fn lost_in_use(&self, a: &At, p: f64, rest: f64) -> f64 {
        let p_int = 1000.0 * self.p_int;
        if p <= p_int {
            let f = p / p_int;
            f * (100.0 / a.ri - 1.0) * p_int + (1.0 - f) * rest
        } else {
            p * (100.0 / (a.ri + (p - p_int) / (a.p_nom - self.pcsi * self.r_int) * (a.r - a.ri)) - 1.0)
        }
    }

    /// Component `combustion-boiler`. Each of equal boilers gets its part of the demand, and the results count for all (p. 708).
    pub fn hour(&self, i: &BoilerInput, s: &mut BoilerState) -> Result<BoilerHour, String> {
        let n = self.count;
        if n == 1.0 {
            return self.one(i, s);
        }
        let o = self.one(&BoilerInput { q_req_ecs: i.q_req_ecs / n, q_req_ch: i.q_req_ch / n, ..*i }, s)?;
        Ok(BoilerHour {
            q_fou_ecs: n * o.q_fou_ecs,
            q_fou_ch: n * o.q_fou_ch,
            fuel_ecs: n * o.fuel_ecs,
            fuel_ch: n * o.fuel_ch,
            w_ecs: n * o.w_ecs,
            w_ch: n * o.w_ch,
            phi_vc: n * o.phi_vc,
            phi_vc_ch: n * o.phi_vc_ch,
        })
    }

    fn one(&self, i: &BoilerInput, s: &mut BoilerState) -> Result<BoilerHour, String> {
        if i.theta_ecs > 100.0 || i.theta_ch > 100.0 {
            return Err("boiler: the water would be warmer than 100 °C (p. 704)".into());
        }
        let min = if self.in_use { self.lowest.unwrap_or(self.min) } else { self.min };
        let (t_ecs, t_ch) = (i.theta_ecs.max(min), i.theta_ch.max(min));
        let (rest_ecs_1, rest_ch_1) = (self.rest(s.theta_ecs, i.theta_amb, i.loss_at_70), self.rest(s.theta_ch, i.theta_amb, i.loss_at_70));
        let mut out = BoilerHour::default();
        let (mut lost, mut lost_ch) = (0.0, 0.0);

        // Hot water first.
        let water_only = !i.heats || !i.aut_ch;
        let mut r_ecs = 0.0;
        if i.makes_water {
            let a = self.at(t_ecs);
            let q = i.q_req_ecs.min(a.p_nom);
            r_ecs = q / a.p_nom;
            out.q_fou_ecs = q;
            if i.q_req_ecs > 0.0 || water_only {
                if q == 0.0 {
                    let l = s.r_ecs * rest_ecs_1;
                    lost += l;
                    out.fuel_ecs = l;
                    out.w_ecs = self.w_rest;
                } else {
                    let mut at_rest = 0.0;
                    let (l, w) = if !water_only {
                        (r_ecs * a.lost_nom, r_ecs * self.w_nom)
                    } else if self.full_load {
                        // By the rule HOT_WATER_AT_FULL_LOAD: full load outside the season too, and the boiler rests for what is left of the hour.
                        // At rest its fuel is the loss itself (Eq. 1090), also in an hour in which it works.
                        at_rest = (1.0 - r_ecs) * self.rest(t_ecs, i.theta_amb, i.loss_at_70);
                        (r_ecs * a.lost_nom + at_rest, r_ecs * self.w_nom + (1.0 - r_ecs) * self.w_rest)
                    } else {
                        self.working(&a, q, 1.0, self.rest(t_ecs, i.theta_amb, i.loss_at_70), i.one_line)
                    };
                    lost += l;
                    out.fuel_ecs = (q + l - at_rest) / self.pcsi + at_rest;
                    out.w_ecs = w;
                }
            }
        }

        // The rooms in the time that is left.
        let free = 1.0 - r_ecs;
        if i.heats && i.aut_ch && free > 0.0 {
            let a = self.at(t_ch);
            let q = i.q_req_ch.min(free * a.p_nom);
            out.q_fou_ch = q;
            if q == 0.0 {
                let l = if free < 1.0 {
                    free * self.rest(t_ecs, i.theta_amb, i.loss_at_70)
                } else if s.q_fou_ch > 0.0 {
                    rest_ch_1
                } else {
                    s.r_ecs * rest_ecs_1
                };
                lost += l;
                lost_ch = l;
                out.fuel_ch = l;
                out.w_ch = self.w_rest * free;
            } else {
                let (l, w) = self.working(&a, q, free, self.rest(t_ch, i.theta_amb, i.loss_at_70), i.one_line);
                lost += l;
                lost_ch = l;
                out.fuel_ch = (q + l) / self.pcsi;
                out.w_ch = w;
            }
        }
        if i.inside {
            let works = if self.by_service { out.q_fou_ch > 0.0 } else { out.q_fou_ch + out.q_fou_ecs > 0.0 };
            let share = if works { self.share_work } else { self.share_rest };
            let walls = if self.by_service { self.share_rest * (lost - lost_ch) + share * lost_ch } else { share * lost };
            out.phi_vc = walls + out.w_ecs + out.w_ch;
            out.phi_vc_ch = share * lost_ch + out.w_ch;
        }
        *s = BoilerState { r_ecs, q_fou_ch: out.q_fou_ch, theta_ecs: t_ecs, theta_ch: t_ch };
        Ok(out)
    }
}
