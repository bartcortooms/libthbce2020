//! Hot water that a plate exchanger makes from heating water of a tank or a generation, in two arrangements.
//!
//! 1. One exchanger beside the tank, before the pipes of the building, sheet 9.12 (pp. 1125 to 1141): `flow-of-hot-water-draws`, `exchanger-for-hot-water`, `exchanger-for-hot-water-in-an-hour`.
//!    The passes of the tank are in `tank.rs`: `tank-draw-through-an-exchanger` and `tank-that-keeps-a-loop-warm`.
//! 2. A module with an exchanger in each home, behind pipes with heating water, sheet 16.9 (pp. 1526 to 1541): `hot-water-substation-of-a-dwelling` and `pipes-to-the-hot-water-substations`.

use crate::generation::{LoopHour, Outside};
use crate::pipes::{Pump, C_W};
use crate::tank::Tank;

/// kg for each m³ of water in sheet 9.12. Its specific heat is `C_W`.
const RHO: f64 = 998.0;
/// Wh for each m³ and K in sheet 9.12.
const PER_M3: f64 = RHO * C_W;
/// The same in sheet 16.9 (p. 1528).
const PER_M3_MODULE: f64 = 1000.0 * 1.16;

/// Litres that the water of a draw takes out of a tank to give `q` Wh, if it cools by `drop` K, and the heat of so many litres.
#[inline]
pub(crate) fn litres_for(q: f64, drop: f64) -> f64 {
    q / (PER_M3 * drop) * 1000.0
}
#[inline]
pub(crate) fn heat_of(litres: f64, drop: f64) -> f64 {
    litres / 1000.0 * PER_M3 * drop
}

/// The plate exchanger beside each tank of a generation, with the pump between them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Plate {
    /// W/K, and the flows of the test, m³/h.
    pub ua: f64,
    pub qv_ecs_nom: f64,
    qv_prim_nom: f64,
    /// The smallest flow of a pump that follows the hot water, as a part of the nominal one. `None` for a constant speed.
    least: Option<f64>,
    /// W of the pump for the draws, and for the loop.
    pump: f64,
    pump_of_the_loop: f64,
    /// The loop has a connection of its own in the upper part of the tank.
    pub loop_apart: bool,
    /// Hot water, m³, and its two temperatures in the last hour with a draw.
    pub last: [f64; 3],
}

/// The draws of an hour: the flow of hot water, m³/h, its temperatures before and behind the exchanger, and the time, h.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Draws {
    pub qv: f64,
    pub cold: f64,
    pub warm: f64,
    pub time: f64,
}

/// What an hour of the exchanger asks of the tank.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Through {
    pub qv_prim: f64,
    pub eps: f64,
    /// The water of the tank must be this warm, °C.
    pub needs: f64,
    /// By how much of the difference to `cold` its water cools.
    pub cools: f64,
    pub cold: f64,
    /// A valve mixes the water to `needs`, before a pump of constant speed.
    pub mixed: bool,
    /// Of the pump, Wh.
    pub electricity: f64,
}

impl Plate {
    /// Component `exchanger-for-hot-water` (pp. 1133 and 1134). `kw`: `P_ech_ecs`. `several`: the tank serves several homes, so 60 °C counts in the test and not 55.
    pub fn new(kw: f64, qv_prim_nom: f64, several: bool, least: Option<f64>, pump: f64, loop_apart: bool, pump_of_the_loop: f64) -> Result<Plate, String> {
        let e = |t: &str| Err(format!("an exchanger for hot water beside a tank: {t}"));
        if !(kw > 0.0 && qv_prim_nom > 0.0) {
            return e("its power and its flow on the side of the tank are above 0");
        }
        if !(pump >= 0.0 && pump_of_the_loop >= 0.0 && least.is_none_or(|m| (0.0..=1.0).contains(&m))) {
            return e("the powers of its pump are 0 or more, and its smallest flow is a part of the nominal one from 0 to 1");
        }
        let set = if several { 60.0 } else { 55.0 };
        let (gives, has) = (set - 5.0 - 15.0, set - 15.0);
        let qv_ecs_nom = 1000.0 * kw / (PER_M3 * gives);
        if !(qv_prim_nom * has > qv_ecs_nom * gives) {
            return e("the flow on the side of the tank is too small for its power");
        }
        let min = qv_ecs_nom.min(qv_prim_nom);
        let (eps, r) = (gives / has * qv_ecs_nom / min, min / qv_ecs_nom.max(qv_prim_nom));
        let ntu = if r == 1.0 { eps / (1.0 - eps) } else { ((1.0 - eps * r) / (1.0 - eps)).ln() / (1.0 - r) };
        Ok(Plate { ua: ntu * PER_M3 * min, qv_ecs_nom, qv_prim_nom, least, pump, pump_of_the_loop, loop_apart, last: [0.0, 15.0, 55.0] })
    }

    /// Component `flow-of-hot-water-draws` (pp. 1129 to 1131). `litres`: water at 40 °C for one tank. `warm`: as it must leave for the pipes.
    pub fn draws(&mut self, litres: f64, cold: f64, warm: f64) -> Draws {
        if litres > 0.0 {
            self.last = [litres / 1000.0 * (40.0 - cold) / (warm - cold), cold, warm];
        }
        let [m3, cold, warm] = self.last;
        let hot = (40.0 - cold) / (warm - cold);
        // Draws of 8 minutes with 6 L/min.
        let n = (m3 * 1000.0 / (48.0 * hot)).ceil().max(1.0);
        let y = if n > 1.0 { 0.8 / (n - 1.0).sqrt() } else { 1.0 };
        Draws { qv: 0.06 * n * 6.0 * hot * y, cold, warm, time: if n == 1.0 { 0.26 } else { (n * y * 0.13).min(1.0) } }
    }

    /// Component `exchanger-for-hot-water-in-an-hour` (pp. 1135 to 1139). `asked`: hot water is asked, or was still owed.
    pub fn hour(&self, d: &Draws, asked: bool) -> Through {
        let qv_prim = self.least.map_or(self.qv_prim_nom, |m| (d.qv / self.qv_ecs_nom).max(m) * self.qv_prim_nom);
        let (min, max) = (d.qv.min(qv_prim), d.qv.max(qv_prim));
        let (ntu, r) = (self.ua / (PER_M3 * min), min / max);
        let eps = if r == 1.0 { ntu / (ntu + 1.0) } else { let x = (-ntu * (1.0 - r)).exp(); (1.0 - x) / (1.0 - r * x) };
        let part = if self.least.is_none() { 1.0 } else { (qv_prim / self.qv_prim_nom).powf(2.0 / 3.0).min(1.0) };
        Through { qv_prim, eps, needs: d.cold + d.qv / (eps * min) * (d.warm - d.cold), cools: eps * min / qv_prim, cold: d.cold, mixed: self.least.is_none(), electricity: if asked { part * self.pump * d.time } else { 0.0 } }
    }

    /// Rule `TANK_EXCHANGER_BY_WHAT_IS_OWED`: an hour of sheet 9.12 (pp. 1129 to 1139) with the heat that is owed in two accounts, `owed` for the taps and for the loop, Wh. `asked`: the new heat for both, for one tank. `cold` and `need`: the water before the exchanger and as it must leave. `back`: the water that comes back from the loop.
    /// The number of draws follows from the heat for the taps with all that is owed (Eqs. 1867 to 1873). The taps get their heat as long as the top of the tank is warm enough, in as many passes as that takes. Then the loop gets what the top zone can give. What it does not get stays heat for the loop.
    /// Gives the electricity of the pump, Wh. `counts` as in `Tank::keeps_a_loop_warm`.
    #[allow(clippy::too_many_arguments)]
    pub fn hour_by_what_is_owed(&self, tank: &mut Tank, asked: [f64; 2], owed: &mut [f64; 2], cold: f64, need: f64, back: f64, counts: bool) -> f64 {
        let draws = draws_for(asked[0] + owed[0] + owed[1], cold, need);
        let [taps, of_the_loop] = [asked[0] + owed[0], asked[1] + owed[1]];
        *owed = [taps, of_the_loop];
        let (mut electricity, mut busy) = (0.0, 0.0);
        if taps > 0.0 {
            let through = self.hour(&draws, true);
            owed[0] = tank.draw_all_through(&through, taps);
            if tank.drawn > 0.0 {
                (electricity, busy) = (through.electricity, draws.time);
            }
        }
        if of_the_loop > 0.0 {
            owed[1] = tank.gives_a_loop(of_the_loop, back, need, self.loop_apart, counts);
            electricity += self.pump_of_the_loop * (1.0 - busy);
        }
        electricity
    }

    /// Eq. 1912 (p. 1139): the pump warms the loop in the rest of the hour, Wh.
    pub fn pumps_for_the_loop(&self, d: &Draws) -> f64 {
        self.pump_of_the_loop * (1.0 - d.time)
    }
}

/// The draws by the rule `TANK_EXCHANGER_BY_WHAT_IS_OWED` for `q` Wh: their number to the nearest whole one, at least 1, and 8 minutes for each. Nothing flows for 0 Wh.
pub fn draws_for(q: f64, cold: f64, warm: f64) -> Draws {
    let hot = (40.0 - cold) / (warm - cold);
    let litres = q / (C_W * (warm - cold));
    if !(litres > 0.0) {
        return Draws { qv: 0.0, cold, warm, time: 0.0 };
    }
    let n = (litres / (48.0 * hot)).round().max(1.0);
    let y = if n > 1.0 { 0.8 / (n - 1.0).sqrt() } else { 1.0 };
    Draws { qv: n * 0.36 * hot * y, cold, warm, time: (n * y * 8.0 / 60.0).min(1.0) }
}

/// The equal modules of a network with their pipes.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Modules {
    pub number: f64,
    /// They stand in the heated volume, or in a space with this `b_therm`.
    pub outside: Option<f64>,
    /// Temperature at which the water leaves for them, °C.
    pub departure: f64,
    /// `a`, `b` and `c` of the exchanger, less the 10 % of p. 1533.
    pub exchanger: [f64; 3],
    /// A small flow that keeps each exchanger warm, m³/h, and the temperature at which it leaves.
    pub keeps_warm: Option<[f64; 2]>,
    /// W/K of the exchanger, and of the pipes in a module. Then the resistance of its shell, m²·K/W.
    pub h_exchanger: f64,
    pub h_pipes: f64,
    pub r_shell: f64,
    /// W of the electronics of one module while water is drawn, and while none is.
    pub electronics: [f64; 2],
    /// Lowest and design flow of the shared pipes, m³/h, and their pump, W.
    pub q_resid: f64,
    pub q_nom: f64,
    pub pump: Pump,
    pub pump_power: f64,
    pub pipes: MainPipes,
}

/// The shared pipes to modules.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct MainPipes {
    /// W/K of the main pipes inside and outside, and the same for the pipes from these to the modules. `b` around those outside.
    pub main: [f64; 2],
    pub branches: [f64; 2],
    pub b: f64,
}

impl MainPipes {
    /// Component `pipes-to-the-hot-water-substations` (pp. 1539 to 1541): the mean temperature of the water, and the heat lost inside and outside, Wh. `flows`: water flows somewhere, so the pipes to the modules lose heat too.
    pub fn hour(&self, departure: f64, ret: f64, flows: bool, theta_e: f64) -> (f64, [f64; 2]) {
        let mean = (departure + ret) / 2.0;
        let of = |k: usize, t: f64| (self.main[k] + if flows { self.branches[k] } else { 0.0 }) * (mean - t).max(0.0);
        (mean, [of(0, 20.0), of(1, self.b * theta_e + (1.0 - self.b) * 20.0)])
    }
}

/// An hour of the modules, before the shared pipes.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct ModulesHour {
    /// Heat that they take, Wh, and the return of the water.
    pub takes: f64,
    pub ret: f64,
    /// Return, flow (m³/h) and time (h) of the draws.
    pub ret_of_draws: f64,
    pub flow_of_draws: f64,
    pub time: f64,
    /// Mean flow, m³/h, lost heat, and what of it counts inside (Eqs. 2873 and 2874).
    pub flow: f64,
    pub lost: f64,
    pub recovered: f64,
    pub electronics: f64,
    pub pump_share: f64,
}

/// The other difference of an exchanger, if one is `first` and their logarithmic mean is `mean` (Eq. 2833). With u = ln(other/first), (e^u - 1)/u rises with u, curved upwards, and is at least e^(u/2): Newton comes down to the root from 2 ln(mean/first).
fn other_difference(first: f64, mean: f64) -> f64 {
    let d = mean / first;
    let mut u = 2.0 * d.ln();
    for _ in 0..200 {
        let (g, slope) = if u.abs() < 1e-4 {
            (1.0 + u / 2.0 + u * u / 6.0, 0.5 + u / 3.0)
        } else {
            let g = u.exp_m1() / u;
            (g, (u.exp() - g) / u)
        };
        let step = (g - d) / slope;
        u -= step;
        if step.abs() <= 1e-14 * (1.0 + u.abs()) {
            break;
        }
    }
    first * u.exp()
}

fn log_mean(x: f64, y: f64) -> f64 {
    if x == y { x } else if x <= 0.0 || y <= 0.0 { 0.0 } else { (x - y) / (x / y).ln() }
}

impl Modules {
    pub fn check(&self) -> Result<(), String> {
        let not_below = [self.h_exchanger, self.h_pipes, self.r_shell, self.electronics[0], self.electronics[1], self.q_resid, self.pump_power, self.pipes.main[0], self.pipes.main[1], self.pipes.branches[0], self.pipes.branches[1]];
        if !(self.number >= 1.0 && self.departure > 50.0) {
            return Err("modules for hot water: 1 or more, with water above 50 °C (p. 1527)".into());
        }
        if not_below.iter().any(|x| !(*x >= 0.0)) || self.keeps_warm.is_some_and(|k| !(k[0] >= 0.0 && k[1] <= self.departure)) {
            return Err("modules for hot water: a flow, a loss or a power below 0, or a small flow that leaves warmer than it came".into());
        }
        if matches!(self.pump, Pump::ConstantPressure | Pump::ReducedPressure) && !(self.q_nom > 0.0) {
            return Err("modules for hot water: a pump of variable speed needs the design flow".into());
        }
        Ok(())
    }

    /// Component `hot-water-substation-of-a-dwelling` (pp. 1532 to 1538). `q`: heat for the groups, Wh, and `warm`: the mean temperature of their water by that heat.
    pub fn draw(&self, q: f64, warm: f64, o: &Outside) -> Result<ModulesHour, String> {
        let (n, from) = (self.number, self.departure);
        let mut y = ModulesHour { ret_of_draws: from - 5.0, ..Default::default() };
        if q > 0.0 {
            // Each gives 0.72 m³/h (12 L/min).
            let one = PER_M3_MODULE * 0.72 * (warm - o.theta_cw);
            let [a, b, c] = self.exchanger;
            let (ua, first) = (a * one * one + b * one + c, from - warm);
            if !(one > 0.0 && ua > 0.0 && first > 0.0 && one / ua < log_mean(first, from - o.theta_cw)) {
                return Err(format!("modules for hot water: with water of {from} °C the exchanger is too small for hot water of {warm} °C (pp. 1532 and 1533)"));
            }
            y.ret_of_draws = o.theta_cw + other_difference(first, one / ua);
            y.flow_of_draws = n * one / (PER_M3_MODULE * (from - y.ret_of_draws));
            y.time = q / (n * one);
            if y.time > 1.0 {
                return Err("modules for hot water: so few that they cannot give the water of an hour (Eq. 2846, p. 1534)".into());
            }
        }
        let rest = 1.0 - y.time;
        let small = self.keeps_warm.map_or([0.0; 2], |k| [k[0] * n, k[1]]);
        let inner = self.h_exchanger + self.h_pipes;
        let h = inner / (1.0 + (2.0 * 0.13 + self.r_shell) / 0.8 * inner);
        let around = self.outside.map_or(20.0, |b| b * o.theta_e + (1.0 - b) * 20.0);
        y.lost = n * h * (y.time * ((from + y.ret_of_draws) / 2.0 - around) + if self.keeps_warm.is_some() { rest * ((from + small[1]) / 2.0 - around) } else { 0.0 });
        y.takes = q + y.lost;
        let flows = [y.flow_of_draws * y.time, small[0] * rest];
        let all = flows[0] + flows[1];
        y.flow = all.max(self.q_resid);
        y.ret = if all > 0.0 { (flows[0] * y.ret_of_draws + flows[1] * small[1]) / all } else { y.ret_of_draws };
        let one = self.electronics[0] * y.time + self.electronics[1] * rest;
        y.electronics = n * one;
        y.recovered = if self.outside.is_none() { 0.5 * (y.lost + y.electronics) } else { 0.0 };
        y.pump_share = self.pump.share(y.flow / self.q_nom);
        Ok(y)
    }

    /// The modules with the shared pipes. What the rooms get from the modules counts in `inside`, as a loss of the shared pipes (reading where-the-recovered-heat-goes), and their electronics in `heater`, so as electricity for hot water.
    /// All water of these pipes comes back to the tank, and there is no cold water among it.
    pub fn hour(&self, q: f64, warm: f64, o: &Outside) -> Result<LoopHour, String> {
        let m = self.draw(q, warm, o)?;
        let (mean, [inside, outside]) = self.pipes.hour(self.departure, m.ret, m.flow > 0.0, o.theta_e);
        let asks = m.takes + inside + outside;
        if !(asks >= 0.0) {
            return Err("modules for hot water: they take more heat from the space around them than they lose".into());
        }
        Ok(LoopHour { asks, enters: m.ret, cold: 0.0, back: asks / (self.departure - m.ret), returns: m.ret, inside: inside + m.recovered, outside, heater: m.electronics, distribution: m.pump_share * self.pump_power, mean })
    }
}
