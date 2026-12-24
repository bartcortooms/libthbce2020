//! One year of one house with one group, or of a block with several. Only what no field of the components says stands here: the order, where a component is
//! left out, which of two passes gives a source, the first values of day 1, rounding, sums.
use crate::links::{address, forever, Go, Val, World};
use std::collections::HashMap;
use Val::{From, N, V, W, Ws};

/// The order of the links of theta_0_0. Element 9 is the operative temperature at the end of the hour.
const KINDS: [&str; 10] = ["other", "other", "other", "other", "operative", "other", "other", "other", "other", "operative"];
/// The last hour of each month.
const ENDS: [i64; 13] = [0, 744, 1416, 2160, 2880, 3624, 4344, 5088, 5832, 6552, 7296, 8016, 8760];
const DRAWS: [&str; 4] = ["hot-water/draw-1", "hot-water/draw-2", "hot-water/draw-3", "hot-water/draw-4"];
/// The needs and the uses of the results by month.
const NEEDS: [&str; 3] = ["heating-and-cooling-need.Q_sys_ch", "heating-and-cooling-need.Q_sys_fr", "hot-water-needs.Q_w_bruts_gr"];
/// The electricity of each use, in the order of own-electricity-of-a-building, and what that says of the panels.
const USED: [&str; 8] = ["energy-use-of-a-zone-or-building.W_elec_cons_ch", "energy-use-of-a-zone-or-building.W_elec_cons_fr", "energy-use-of-a-zone-or-building.W_elec_cons_ecs", "energy-use-of-a-zone-or-building.W_elec_cons_ecl",
    "energy-use-of-a-zone-or-building.W_elec_cons_auxvent", "energy-use-of-a-zone-or-building.W_elec_cons_auxdist", "energy-use-of-a-zone-or-building.W_elec_cons_depl", "electricity-of-appliances.W_cef_mobilier"];
const OWN: [&str; 4] = ["E_elec_prod_PV", "E_elec_prod_coge", "E_elec_prod_PV_AC", "E_elec_prod_coge_AC"];
const HOT: &str = "hot-water";
/// The two heat pumps of one generation.
const PUMPS: [&str; 2] = ["heating", "second"];
const ROOMS: [&str; 4] = ["heating/rooms-1", "heating/rooms-2", "heating/rooms-3", "heating/rooms-4"];
/// The two generations of a home without pipes, and what gets sun on its roof.
const FIRES: [&str; 2] = ["stove", "radiators"];
const ROOF: [&str; 2] = ["collectors", "panels"];
/// The generation that heats, in its run for cooling.
const COLD: &str = "heating/cooling";
/// Options of the summer comfort without a formula, which this file follows: they say what the caller passes on.
pub const CALLER: &[(&str, &str, &str)] = &[("heating-and-cooling-need", "emitter-in-summer-comfort", "as-in-bbio"), ("extract-ventilation-of-a-dwelling", "system-in-th-d", "as-the-bbio"),
    ("recovered-losses", "in-which-calculations", "th-c-only"), ("season-of-the-day", "when-the-decision-holds", "never-in-the-period")];
/// Ours: a free swing of the house that grows this much makes the year no result.
const MOST_GROWTH: f64 = 3.0;

#[derive(Clone, Copy, PartialEq)]
pub enum Run {
    Bbio, Element, HeatPump,
    /// The summer comfort of the house of house-dh.json, and of the two houses of the energy use with their heating pipes and tank.
    Dh, DhElement, DhHeatPump,
    /// The house of the run element whose heat pump also cools, and with a tank between the heat pump and the radiators.
    Cooled, Buffer, DhCooled, DhBuffer,
    /// Flats in several groups, with one generation of two heat pumps, shared pipes and a shared tank.
    Flats, DhFlats,
    /// A home without heating pipes: a stove, electric radiators, and collectors for the tank and panels on its roof.
    Stove, DhStove,
}
impl Run {
    pub fn named(name: &str) -> Option<Run> {
        Some(match name { "bbio" => Run::Bbio, "element" => Run::Element, "heat-pump" => Run::HeatPump, "dh" => Run::Dh, "dh-element" => Run::DhElement, "dh-heat-pump" => Run::DhHeatPump, "cooled" => Run::Cooled, "buffer" => Run::Buffer, "dh-cooled" => Run::DhCooled, "dh-buffer" => Run::DhBuffer, "flats" => Run::Flats, "dh-flats" => Run::DhFlats, "stove" => Run::Stove, "dh-stove" => Run::DhStove, _ => return None })
    }
    pub fn summer(self) -> bool { matches!(self, Run::Dh | Run::DhElement | Run::DhHeatPump | Run::DhCooled | Run::DhBuffer | Run::DhFlats | Run::DhStove) }
    /// With heating pipes and a tank. And with a heat pump for the tank.
    fn systems(self) -> bool { !matches!(self, Run::Bbio | Run::Dh) }
    fn pump(self) -> bool { matches!(self, Run::HeatPump | Run::DhHeatPump) }
    /// With cooling, which the summer comfort leaves out. And with a tank for the heating.
    fn cools(self) -> bool { self == Run::Cooled }
    fn buffer(self) -> bool { matches!(self, Run::Buffer | Run::DhBuffer) }
    /// With one generation for all groups and services.
    fn shared(self) -> bool { matches!(self, Run::Flats | Run::DhFlats) }
    /// With a generation for each kind of emitter, and without pipes.
    fn stove(self) -> bool { matches!(self, Run::Stove | Run::DhStove) }
    /// The tags of the generations.
    fn generations(self) -> &'static [&'static str] { if self.shared() { &[""] } else if self.stove() { &[FIRES[0], FIRES[1], HOT] } else { &["heating", HOT] } }
}

#[derive(Clone)]
pub struct Year {
    /// The tags of the groups. One group has none.
    groups: Vec<&'static str>,
    pub w: World, run: Run, changes: Vec<Vec<(usize, f64, f64, f64)>>, first_window: usize, months: [Vec<f64>; 3],
    /// Of the year, and then by month: what is imported, the needs, what is used, and the electricity of the panels and what the home uses of it.
    table: Vec<[Vec<f64>; 4]>, swing: Vec<Swing>,
}
/// A small warmth without weather, people or sun, carried along with the conductances of each hour. Where the heating runs, it holds the operative temperature.
#[derive(Clone)]
struct Swing { mq: Vec<f64>, ms: f64, ma: f64, least: f64, growth: f64 }
impl Swing { fn new(growth: f64) -> Swing { Swing { mq: vec![1.0; 336], ms: 1.0, ma: 1.0, least: 1.0, growth } } }

/// What does not change from run to run: the timetables (`x_s_y` has 7 rows of 24 hours, `x_a_y` 12 rows of weeks) and the weather.
pub struct Files { tables: HashMap<&'static str, Vec<Vec<f64>>>, sky: Vec<Vec<(&'static str, f64)>> }
impl Files {
    pub fn read(tables: &'static str, weather: &'static str) -> Files {
        let row = |t: &str, c: char| t.split(c).map(|x| x.parse().unwrap()).collect::<Vec<f64>>();
        let mut lines = weather.lines();
        let names: Vec<&str> = lines.next().unwrap().split(' ').collect();
        Files {
            tables: tables.lines().map(|l| { let (name, rest) = l.split_once(' ').unwrap(); (name, rest.split(' ').map(|r| row(r, ',')).collect()) }).collect(),
            sky: lines.map(|l| names.iter().copied().zip(row(l, ' ')).collect()).collect(),
        }
    }
}

fn clock(w: &mut World, f: &Files, h: usize) -> Go<()> {
    w.h = h as i64;
    w.hourly.insert("h", N(h as f64));
    w.run("legal-time", "", vec![])?;
    let at = |k: &str| w.get(&format!("legal-time.{k}")) as usize;
    let (m, s, day, hour) = (at("m"), at("s"), at("jsem"), at("h_jour"));
    let (m, s) = if m == 0 { (1, 1) } else { (m, s) };              // reading last-day-of-the-year
    for (name, rows) in &f.tables {
        let x = if name.contains("_a_") { rows[m - 1].get(s - 1) } else { rows[day - 1].get(hour.wrapping_sub(1)) };
        w.hourly.insert(*name, N(*x.ok_or(format!("hour {h}: {name} has no such week or hour"))?));
    }
    for (k, x) in &f.sky[h - 1] { w.hourly.insert(*k, N(*x)); }
    w.run("zone-schedules", "", vec![])
}
/// Rounding: less than this is nothing.
fn small(x: f64) -> f64 { if x.abs() < 1e-9 { 0.0 } else { x } }
/// The tag of a run or an element of a group.
fn tag(g: &str, t: &'static str) -> &'static str { if g.is_empty() { t } else { forever(&format!("{g}/{t}")) } }
/// A result of a group: `component.result`.
fn of(g: &str, key: &str) -> String { let (c, k) = key.split_once('.').unwrap(); address(c, g, k) }
fn add(sum: &mut Vec<f64>, x: &[f64]) { sum.resize(x.len(), 0.0); for (a, b) in sum.iter_mut().zip(x) { *a += b; } }
/// What the home takes besides electricity: the amounts after the eight uses that the data lists for the Cep.
fn fuels(w: &World) -> Vec<f64> {
    let of = |k: &str| match w.data(&format!("cep-of-a-building.{k}")) { Some(Ws(l)) => l[l.len().min(8)..].to_vec(), _ => vec![] };
    of("poste").iter().zip(of("energie")).map(|(p, e)| w.get(&format!("energy-use-of-a-zone-or-building.Q_cef_{p}_{e}"))).collect()
}
fn count(n: usize) -> Val { V((0..n).map(|x| x as f64).collect()) }

impl Year {
    fn cep(&self) -> bool { self.run.systems() && !self.run.summer() }

    /// All that comes before the first hour.
    pub fn new(mut w: World, run: Run, f: &Files) -> Go<Year> {
        w.groups = w.elements("g");
        let groups = if w.groups.is_empty() { vec![""] } else { w.groups.clone() };
        for g in &groups { for (k, l) in [("wall", "k"), ("bridge", "l"), ("window", "w")] {
            let all = w.elements(tag(g, l));
            w.members.insert(if g.is_empty() { k } else { forever(&format!("{g}:{k}")) }, all);
        } }
        w.members.insert("gen", run.generations().to_vec());
        if run.shared() { w.members.insert("generator", PUMPS.to_vec()); }
        if run.stove() {
            w.members.extend([("dp", FIRES.to_vec()), ("field", vec![ROOF[1]])]);
            w.beside.push([ROOF[0], HOT]);
        }
        w.own.extend([("theta_op_1", 9), ("theta_op_2", 9)]);
        w.first.extend([("theta_i_first", 19.0), ("theta_mq_first", 18.0), ("theta_op_first", 19.0)]);   // omega_i_first is we of hour 1, see below
        let n = groups.len();
        let mut y = Year { groups, w, run, changes: vec![vec![(1, 1.0, 0.0, 3.0)]; n], first_window: 0, months: Default::default(), table: vec![Default::default(); 13], swing: vec![Swing::new(1.0); n] };
        let (w, groups) = (&mut y.w, y.groups.clone());
        for h in 1..=8760 {                                         // the restart looks ahead in the timetable, the adaptive period in the weather
            clock(w, f, h)?;
            if run.summer() {
                if h % 24 == 1 { w.run("running-mean-outdoor-temperature", "", vec![])?; }
                w.run("outdoor-climate", "", vec![])?;
                w.end_of_hour();
            }
        }
        if run.summer() { w.run("adaptive-comfort-period", "", vec![])?; }
        w.h = 0;
        w.run("weekly-occupied-hours", "", vec![("p_s_occ", V(f.tables["p_s_occ"].concat()))])?;
        w.run("reference-area", "", vec![])?;
        if run != Run::Bbio {
            if !w.chosen("heating-and-cooling-need", "emitter-in-summer-comfort", "as-in-bbio") { for g in &groups { let given = if run.stove() { shares(w)? } else { vec![] }; w.run("equivalent-emitter-of-a-group", g, given)?; } }
            for g in &groups { w.run("hot-water-taps", g, vec![])?; }
        }
        if run.stove() { for c in ["setpoint-of-a-backup", "passes-of-a-tank"] { w.run(c, HOT, vec![])?; } } else if run.systems() { w.run("setpoint-of-a-tank", HOT, vec![])?; }
        if run.buffer() { w.run("setpoint-of-a-tank", "heating", vec![])?; }
        if run.cools() { w.run("equivalent-cooling-emitter-of-a-group", "", vec![])?; }
        if run.shared() { w.run("floor-area-shares-of-a-generation", "", vec![])?; }
        if run.pump() { w.run("heat-pump-water-heater-data", HOT, vec![])?; }
        if run.systems() && !run.stove() {
            for s in if run.pump() { vec!["heating", HOT] } else if run.shared() { vec!["heating", "second/heating", HOT] } else { vec!["heating"] } {
                w.run("heat-pump-performance-table", s, vec![])?;
                // the hot water of a machine that also heats has no correction for part load
                if !(run.shared() && s == HOT) { w.run("heat-pump-part-load-data", s, vec![])?; }
            }
            if run.cools() {
                w.run("cooling-machine-performance-table", COLD, vec![])?;
                w.run("heat-pump-part-load-data", COLD, vec![])?;
            }
        }
        w.end_of_hour();
        for (k, x) in [("Aut_ch_pro", 1.0), ("Aut_fr_pro", 0.0), ("Saison_gr", 3.0)] { for g in &groups { w.set(&of(g, &format!("season-of-the-day.{k}")), x); } }     // day 1 before 9 h, only to be shown
        Ok(y)
    }

    pub fn hour(&mut self, f: &Files, h: usize) -> Go<()> {
        let (run, cep, dh, bbio) = (self.run, self.cep(), self.run.summer(), self.run == Run::Bbio);
        let groups = self.groups.clone();
        let w = &mut self.w;
        clock(w, f, h)?;
        let at = |w: &World, k: &str| w.get(&format!("legal-time.{k}")) as usize;
        let (j, midnight, nine) = (at(w, "j"), at(w, "IHJ") == 1, at(w, "Hleg_deb") == 9);
        // The seasons. In Th-C the generations take the decision of 9 h the day before, in the first hour of a day in UTC
        if cep && midnight {
            for s in run.generations() { w.run("season-of-a-generation", s, vec![])?; }
            for g in &groups { w.run("running-season-of-a-group", g, vec![])?; }
        }
        if nine {
            let none = V(vec![0.0; h - w.nine as usize]);
            if w.nine > 0 { for g in &groups { w.run("season-day-totals", g, if bbio { vec![("Q_req_gen_ch", none.clone()), ("Q_req_gen_fr", none.clone())] } else { vec![] })?; } }
            w.nine = h as i64;
            for (g, changes) in groups.iter().zip(&mut self.changes) {
                w.run("season-running-sums", g, vec![("age", count((j - 1).min(29)))])?;
                for k in ["MG_dh_ch", "MG_dh_fr", "MG_bch", "MG_bfr"] { let k = of(g, &format!("season-running-sums.{k}")); let x = w.get(&k); if x < 0.0 && x > -1e-9 { w.set(&k, 0.0); } }     // rounding
                w.run("season-of-the-day", g, vec![])?;
                w.run("season-dates", g, vec![])?;
                let [heat, cool, season] = ["Aut_ch_pro", "Aut_fr_pro", "Saison_gr"].map(|k| w.get(&of(g, &format!("season-of-the-day.{k}"))));
                let last = changes.last().unwrap();
                if (heat, cool, season) != (last.1, last.2, last.3) { changes.push((j, heat, cool, season)); }
            }
        }
        if !cep && (h == 1 || nine) {
            for g in &groups { w.run("running-season-of-a-group", g, ["id_desservi_ch", "id_desservi_fr", "id_raccord_reseau", "Aut_ch", "Aut_fr"].map(|k| (k, V(vec![]))).to_vec())?; }     // no generation: the season is the group's own
            // so the heating follows the group, and the tank serves neither heating nor cooling
            if run.systems() {
                for k in ["Aut_ch", "Aut_fr"] {
                    let own = groups.iter().map(|g| w.get(&of(g, &format!("running-season-of-a-group.{k}_eff")))).fold(0.0, f64::max);
                    for s in run.generations() { w.set(&of(s, &format!("season-of-a-generation.{k}")), if *s == HOT { 0.0 } else { own }); }
                }
            }
        }
        // People, weather
        w.run("occupancy-for-shutters", "", vec![("h", V((1..=24).map(|x| x as f64).collect())), ("p_s_occ", V(f.tables["p_s_occ"][at(w, "jsem") - 1].clone()))])?;
        for g in &groups { w.run("occupants-and-internal-gains", g, vec![])?; }
        if midnight { w.run("running-mean-outdoor-temperature", "", vec![])?; }
        w.run("outdoor-climate", "", vec![])?;
        if h == 1 { let we = w.get("outdoor-climate.we"); w.first.insert("omega_i_first", we); }
        if dh { w.run("summer-comfort-limit", "", vec![])?; }
        for g in &groups { w.run("yesterdays-highest-temperature", g, vec![])?; }
        // Walls, bridges, windows. A wall without a direction (the floor above the crawl space) sees neither sun nor sky
        for g in &groups {
        let of_group = |k: &'static str| w.members[if g.is_empty() { k } else { forever(&format!("{g}:{k}")) }].clone();
        let windows = of_group("window");
        for n in [of_group("wall"), of_group("bridge"), windows.clone()].concat() {
            if w.data(&format!("{n}.alpha")).is_none() {
                for k in ["shading-by-masks@N.Drp_ev", "shading-by-masks@N.Dfp_ev", "shading-by-masks@N.Rrp_ev", "sun-and-sky-on-a-surface@N.Q_er"] { w.set(&k.replace('N', n), 0.0); }
                continue;
            }
            for c in ["sun-and-sky-on-a-surface", "shading-by-horizon", "shading-by-masks"] { w.run(c, n, vec![])?; }
        }
        w.run("opaque-walls", g, vec![])?;
        w.run("thermal-bridges", g, vec![])?;
        for n in &windows { for c in ["window-factors", "shutter-closing", "window-heat-and-light", "window-opening"] { w.run(c, n, vec![])?; } }
        for c in ["window-airflow", "group-windows", "artificial-lighting"] { w.run(c, g, vec![])?; }
        if self.first_window == 0 && windows.iter().any(|n| w.get(&format!("window-opening@{n}.Rouv_b")) > 0.0) { self.first_window = h; }
        }
        // Air
        let supply = bbio || w.chosen("extract-ventilation-of-a-dwelling", "system-in-th-d", "as-the-bbio");
        for c in if supply { vec!["bbio-ventilation-flows", "bbio-ventilation"] } else { vec!["extract-ventilation-of-a-dwelling"] } { for g in &groups { w.run(c, g, vec![])?; } }
        if h == 1 { w.run("zone-wind-leaks", "", vec![])?; }
        w.run("zone-air-balance", "", vec![])?;
        // the groups that give air to the hall between them come first (p. 134). Less than 1e-9 kg/s is rounding
        let flows: Vec<f64> = if groups.len() > 1 { w.val("zone-air-balance.q_m_hall").v().into_iter().map(small).collect() } else { vec![] };
        let mut order: Vec<usize> = (0..groups.len()).collect();
        order.sort_by_key(|n| flows.get(*n).map_or(false, |q| *q >= 0.0));
        for n in order {
        let g = groups[n];
        let te = w.get("outdoor-climate.theta_ext");
        let mut air = if supply {
            vec![("origin", Ws(vec!["leaks", "inlets", "windows", "system"])), ("q_m", From(&["zone-air-balance.q_m_neuf_def", "zone-air-balance.q_m_neuf_EA", "window-airflow.Qma_j", "bbio-ventilation.q_m_spec_souffle"])),
                ("theta_o", V(vec![0.0, te, 0.0, w.get(&of(g, "bbio-ventilation.T_air_souffle"))])), ("omega_o", V(vec![0.0, 0.0, 0.0, w.get(&of(g, "bbio-ventilation.omega_air_souffle"))]))]
        } else {
            vec![("origin", Ws(vec!["leaks", "inlets", "windows"])), ("q_m", From(&["zone-air-balance.q_m_neuf_def", "zone-air-balance.q_m_neuf_EA", "window-airflow.Qma_j"])), ("theta_o", V(vec![0.0, te, 0.0])), ("omega_o", V(vec![0.0; 3]))]
        };
        // a group that takes air from the imaginary hall between the groups
        if flows.get(n).map_or(false, |q| *q > 0.0) && flows.iter().any(|q| *q < 0.0) {
            if !w.is_now("imaginary-hall.theta_hall") {
                let ends = groups.iter().zip(&flows).map(|(g, q)| if *q < 0.0 { w.get(&address("group-heat-balance", tag(g, "real-power"), "theta_i_end")) } else { 0.0 }).collect();
                w.run("imaginary-hall", "", vec![("q_m_hall", V(flows.clone())), ("theta_i", V(ends))])?;
            }
            air = vec![("origin", Ws(vec!["leaks", "inlets", "windows", "hall"])), ("q_m", From(&["zone-air-balance.q_m_neuf_def", "zone-air-balance.q_m_neuf_EA", "window-airflow.Qma_j", "zone-air-balance.q_m_hall"])),
                ("theta_o", V(vec![0.0, te, 0.0, w.get("imaginary-hall.theta_hall")])), ("omega_o", V(vec![0.0, 0.0, 0.0, w.get("imaginary-hall.omega_hall")]))];
        }
        w.run("air-entering-a-group", g, air)?;
        // Temperatures: three trial runs, the need, and the run with the real power
        w.run("group-exchanges", g, vec![])?;
        if cep { w.run("restart-of-heating", g, vec![])?; }
        if dh && run.systems() {     // no restart in the summer comfort: reading other-calculations of restart-of-heating
            for (k, x) in [("theta_iich_relance", 0.0), ("theta_iifr_relance", 100.0), ("i_relance", 0.0)] { w.set(&of(g, &format!("restart-of-heating.{k}")), x); }
        }
        if dh { w.run("long-heat-storage", g, vec![("hour", N(h as f64)), ("age", V((1..h.min(338)).map(|x| x as f64).collect()))])?; }
        let trial = 10.0 * if w.chosen("heating-and-cooling-need", "trial-power", "ten-watts") { 1.0 } else { w.data(&format!("{}.A_gr", if g.is_empty() { "*" } else { g })).unwrap().n() };
        for (r, conv, rad) in [("without-power", 0.0, 0.0), ("convective-power", trial, 0.0), ("radiant-power", 0.0, trial)] {
            w.run("group-gains", tag(g, r), vec![("phi_sys_rad", N(rad))])?;
            w.run("group-heat-balance", tag(g, r), vec![("phi_sys_conv", N(conv))])?;
        }
        w.run("comfort-gaps", g, vec![])?;
        let mut given = vec![("temperature_kind", Ws(KINDS.to_vec()))];
        if w.chosen("season-of-the-day", "when-the-decision-holds", "never-in-the-period") && w.val("adaptive-comfort-period.is_confort_adaptatif").v()[(h - 1) / 24] == 1.0 { given.push(("Aut_ch_pro", N(0.0))); }
        w.run("heating-and-cooling-need", g, given)?;
        w.run("group-gains", tag(g, "real-power"), vec![])?;
        w.run("group-heat-balance", tag(g, "real-power"), vec![])?;
        if run.cools() {
            for c in ["fans-of-the-emitters", "cooling-coils-of-the-emitters", "water-balance-with-drying", "cooling-need-with-drying"] { w.run(c, g, vec![])?; }
            let end = w.get(&of(g, "water-balance-with-drying.omega_i_end"));
            w.set(&of(g, "water-balance-of-a-group.omega_i_end"), end);      // the same quantity, for every component that takes it from there
        } else {
            w.run("water-balance-of-a-group", g, vec![])?;
        }
        if dh { self.swing[n].hour(w, g)?; }
        if run == Run::Dh {
            w.run("hot-water-needs", g, vec![])?;
            w.run("hot-water-pipes-of-a-group", g, vec![])?;
            if !w.chosen("recovered-losses", "in-which-calculations", "th-c-only") { w.run("recovered-losses", g, vec![])?; }
            w.run("demand-of-a-group-on-the-generators", g, vec![])?;
        }
        }
        if run.systems() {
            if run.shared() { shared(w, &groups)?; } else if run.stove() { stove(w)?; } else { systems(w, run)?; }
            let fuels = fuels(w);
            let imported = [w.val("own-electricity-of-a-building.W_elec_IMP").v(), fuels.clone()].concat();
            let used = [USED.map(|k| w.get(k)).to_vec(), fuels].concat();
            let made = OWN.map(|k| w.get(&format!("own-electricity-of-a-building.{k}")));
            for t in [0, w.get("legal-time.IMOIS") as usize] {
                let [a, needs, b, c] = &mut self.table[t];
                add(a, &imported);
                for g in &groups { add(needs, &NEEDS.map(|k| w.get(&of(g, k)))); }
                add(b, &used);
                add(c, &made);
            }
        }
        if let (true, Ok(m)) = (bbio, ENDS.binary_search(&(h as i64))) {
            w.month = (ENDS[m - 1] + 1, h as i64);
            w.run("monthly-needs-of-a-group", "", vec![])?;
            for (l, k) in self.months.iter_mut().zip(["B_Ch_mois", "B_Fr_mois", "B_Ecl_mois"]) { l.push(w.get(&format!("monthly-needs-of-a-group.{k}"))); }
        }
        Ok(())
    }

    /// The results of the year: name and value. A list of values for the months, and for the changes of season.
    pub fn end(&mut self) -> Go<Vec<(String, Val)>> {
        let cep = self.cep();
        let w = &mut self.w;
        let mut out = vec![("first_hour_with_a_window_open".to_string(), N(self.first_window as f64)), ];
        for (g, l) in self.groups.iter().zip(&self.changes) { out.push((if g.is_empty() { "changes_of_season".into() } else { format!("changes_of_season.{g}") }, V(l.iter().flat_map(|c| [c.0 as f64, c.1, c.2, c.3]).collect()))); }
        let groups = self.groups.clone();
        let mut show = |w: &World, component: &str, names: &[&str]| for k in names { let key = format!("{component}.{k}"); if w.has(&key) { out.push((k.to_string(), w.val(&key))); } else if w.has(&of(groups[0], &key)) { out.push((k.to_string(), V(groups.iter().map(|g| w.get(&of(g, &key))).collect()))); } };
        show(w, "season-dates", &["j_debut_ch", "j_fin_ch", "j_debut_fr", "j_fin_fr"]);
        if cep {
            w.run("cooling-lump-sum", "", vec![])?;
            let (year, table) = self.table.split_first().unwrap();
            let amounts = ["poste", "energie"].map(|k| (k, w.data(&format!("cep-of-a-building.{k}")).unwrap().clone()));
            let energy = |q: &[f64], lump: f64| [amounts.to_vec(), vec![("niveau", W("building")), ("Q", V(q.to_vec())), ("Cef_fr_elec_refroidissement", N(lump))]].concat();
            w.run("cep-of-a-building", "", vec![("Q_imp", V(year[0].clone()))])?;
            let all = w.outputs("cep-of-a-building");
            show(w, "cep-of-a-building", all);
            // the same by month, use and kind of energy. The lump sum for cooling belongs to the year alone
            let mut months: Vec<(String, Vec<f64>)> = vec![];
            for [imported, needs, ..] in table {
                w.run("energy-by-use-and-kind", "", energy(imported, 0.0))?;
                w.run("monthly-needs-with-equipment", "", vec![("poste", Ws(vec!["ch", "fr", "ecs"])), ("Q_req", V(needs.clone()))])?;
                let of = ["energy-by-use-and-kind", "monthly-needs-with-equipment"].iter().flat_map(|c| w.outputs(c).iter().map(move |k| (*k, format!("{c}.{k}"))));
                for (n, (k, key)) in of.enumerate() {
                    if months.len() == n { months.push((format!("month.{k}"), vec![])); }
                    months[n].1.push(w.get(&key));
                }
            }
            out.extend(months.into_iter().filter(|m| m.1.iter().any(|x| *x != 0.0)).map(|(k, v)| (k, V(v))));
            // a home that makes electricity has a second table, of what it uses. And what it makes, and its wood
            if self.run.stove() {
                let own = |made: &[f64]| OWN.iter().zip(made).map(|(k, x)| (*k, N(*x))).collect();
                let lump = w.get("cooling-lump-sum.Cef_fr_elec_refroidissement_bat");
                w.run("wood-by-heater-and-fuel", "", vec![("Q", V(year[2][8..].to_vec()))])?;
                w.run("energy-by-use-and-kind", "imported", energy(&year[0], lump))?;
                w.run("energy-by-use-and-kind", "used", energy(&year[2], lump))?;
                w.run("own-electricity-by-month", "", own(&year[3]))?;
                let mut last: Vec<(String, String, Vec<f64>)> = vec![];
                for (c, tag, name) in [("energy-by-use-and-kind", "imported", "imported"), ("energy-by-use-and-kind", "used", "used"), ("own-electricity-by-month", "", "own"), ("wood-by-heater-and-fuel", "", "wood")] {
                    last.extend(w.outputs(c).iter().map(|k| { let key = address(c, tag, k); (format!("{name}.{k}"), key.clone(), vec![w.get(&key)]) }));
                }
                for [_, _, used, made] in table {
                    w.run("energy-by-use-and-kind", "used", energy(used, 0.0))?;
                    w.run("own-electricity-by-month", "", own(made))?;
                    for (name, key, l) in &mut last { if name.starts_with("used") || name.starts_with("own") { l.push(w.get(key)); } }
                }
                for (name, _, l) in last { out.push((name.clone(), N(l[0]))); if l[1..].iter().any(|x| *x != 0.0) { out.push((format!("month.{name}"), V(l[1..].to_vec()))); } }
            }
        } else if self.run.summer() {
            for s in &self.swing { if s.growth > MOST_GROWTH { return Err(format!("the free swing of the house grows {:.1} times", s.growth)); } }
            for g in &self.groups { w.run("summer-degree-hours", g, vec![])?; }
            show(w, "adaptive-comfort-period", &["premier_jour", "dernier_jour"]);
            show(w, "summer-degree-hours", &["DH", "Nbh_inconf", "Nbh_inconf_1C", "Nbh_inconf_2C"]);
            for g in &groups { out.push((if g.is_empty() { "DH_h".into() } else { format!("DH_h.{g}") }, w.val(&of(g, "summer-degree-hours.DH_h")))); }
        } else {
            let [a, b, c] = self.months.clone().map(V);
            w.run("bbio-of-a-group", "", vec![("B_Ch_mois", a.clone()), ("B_Fr_mois", b.clone()), ("B_Ecl_mois", c.clone())])?;
            w.run("bbio-of-a-zone-or-building", "", vec![])?;
            show(w, "bbio-of-a-zone-or-building", &["SREF", "B_Ch", "B_Fr", "B_Ecl", "Bbio_pts"]);
            out.extend([("B_Ch_mois".into(), a), ("B_Fr_mois".into(), b), ("B_Ecl_mois".into(), c)]);
        }
        Ok(out)
    }
}

impl Swing {
    fn hour(&mut self, w: &mut World, g: &'static str) -> Go<()> {
        let given = w.given.take();         // this is no part of the method
        let nothing = |names: &[&'static str]| names.iter().map(|k| (*k, N(0.0))).collect::<Vec<_>>();
        // long after the start, whose fixed means are no part of a swing
        let slow = w.ask("long-heat-storage", g, vec![("hour", N(1e6)), ("age", V((1..=336).map(|a| a as f64).collect())), ("theta_mq_past", V(self.mq.clone())), ("theta_ms_previous", N(self.ms)), ("theta_ma_previous", N(self.ma))])?;
        let slow = |k: &str| slow[w.outputs("long-heat-storage").iter().position(|o| *o == k).unwrap()].clone();
        let (seq, ann, ms, ma) = (slow("phi_mq_seq"), slow("phi_mq_ann"), slow("theta_ms_end").n(), slow("theta_ma_end").n());
        let mut balance = |mq: f64, seq: Val, ann: Val, zero: &[&'static str]| -> Go<(f64, f64)> {
            let mut given = nothing(&["theta_ei_eq", "theta_es", "theta_em", "phi_i", "phi_l", "phi_la", "phi_mq"]);
            given.extend(nothing(zero));
            given.extend([("theta_mq_previous", N(mq)), ("phi_mq_seq", seq), ("phi_mq_ann", ann)]);
            let r = w.ask("group-heat-balance", tag(g, "real-power"), given)?;
            let at = |k: &str| r[w.outputs("group-heat-balance").iter().position(|o| *o == k).unwrap()].n();
            Ok((at("theta_mq_end"), at("theta_op_mean")))
        };
        let (mut end, op) = balance(self.mq[0], seq, ann, &["phi_sys_conv", "phi_sys_rad_s", "phi_sys_rad_mq"])?;
        let power = balance(0.0, N(0.0), N(0.0), &[])?;
        if power.1 > 0.0 { end -= power.0 * op / power.1; }
        self.mq.insert(0, end);
        self.mq.truncate(336);
        (self.ms, self.ma) = (ms, ma);
        // its size is the largest of 14 days, and its growth the size beside the smallest one before
        let size = self.mq.iter().fold(0.0_f64, |a, x| a.max(x.abs()));
        self.least = self.least.min(size);
        self.growth = self.growth.max(size / self.least);
        if size < 1e-6 { *self = Swing::new(self.growth); }
        w.given = given;
        Ok(())
    }
}

/// Fan, heating, hot water and the electricity of one hour.
fn systems(w: &mut World, run: Run) -> Go<()> {
    let (pump, cools) = (run.pump(), run.cools());
    w.run("extract-fan", "", vec![])?;
    // Heating
    w.run("temperatures-of-the-heating-pipes", "", vec![])?;
    w.run("losses-of-the-heating-pipes", "", vec![])?;
    w.run("pipes-between-groups", "", vec![])?;
    w.run("heat-pump-air-source", "heating", vec![])?;
    if cools {
        for c in ["temperatures-of-the-cooling-pipes", "losses-of-the-cooling-pipes", "cooling-pipes-between-groups"] { w.run(c, "", vec![])?; }
        let both = |w: &World, a: &str, b: &str| V(vec![w.get(a), w.get(b)]);
        let given = vec![("id_fonction", Ws(vec!["heating", "cooling"])), ("Rat_surf_dess", V(vec![1.0, 1.0])),
            ("Q_sys_gr", both(w, "losses-of-the-heating-pipes.Q_sys_ch_ds", "losses-of-the-cooling-pipes.Q_sys_fr_ds")),
            ("Q_sys_ds_req", both(w, "pipes-between-groups.Q_sys_ds_req_ch", "cooling-pipes-between-groups.Q_sys_ds_req_fr")),
            ("Q_sys_dp", both(w, "pipes-between-groups.Q_sys_ch", "cooling-pipes-between-groups.Q_sys_fr"))];
        w.run("demand-of-a-group-on-the-generators", "", given)?;
        // cooling comes before heating
        w.run("demand-and-temperature-for-cooling", "heating", vec![])?;
        w.run("demand-on-a-machine-that-cools", "heating", vec![])?;
        w.run("heat-pump-at-full-load", COLD, vec![])?;
        w.run("heat-pump-in-an-hour", COLD, vec![])?;
    } else {
        w.run("demand-of-a-group-on-the-generators", "", vec![])?;
    }
    w.run("generation-control", "heating", vec![])?;
    if run.buffer() {
        w.run("temperature-of-a-generation", "heating", vec![])?;       // only for its restart: the tank decides how warm the heat pump works
        buffer(w)?;
    } else {
        w.run("temperature-of-a-generation", "heating", vec![])?;
        w.run("heat-pump-at-full-load", "heating", vec![])?;
        w.run("heat-pump-in-an-hour", "heating", vec![])?;
    }
    let mut given = vec![];
    // out of season it may still warm its tank: reading days-without-hot-water of tank-thermostat
    if run.buffer() && w.get("heat-pump-in-an-hour@heating.tau_charge") > 0.0 { given.push(("Aut_ch", N(1.0))); }
    w.run("source-electricity-by-use", "heating", given)?;
    w.run("heat-pump-air-source-fans", "heating", vec![])?;
    let mut rest = small(w.get("generation-control@heating.Q_req_tot_ar") - w.get(if run.buffer() { "tank-totals@heating.Q_fou_CH" } else { "heat-pump-in-an-hour@heating.Q_fou" }));
    if cools && w.get("demand-on-a-machine-that-cools@heating.i_a_refroidi") == 1.0 { rest = rest.max(0.0); }
    let mut given = vec![("Q_rep_ch", N(rest))];
    if cools && w.get("restart-of-heating.theta_iich_relance") == 0.0 { given.push(("id_relance_ch", N(0.0))); }     // only the cooling restarts
    if run.buffer() { given[0].1 = N(small(w.get("heat-of-several-heaters@heating.Q_rep"))); }
    w.run("generation-totals", "heating", given)?;
    // Hot water
    w.run("hot-water-needs", "", vec![])?;
    w.run("hot-water-pipes-of-a-group", "", vec![])?;
    w.run("generation-control", HOT, vec![])?;
    w.run("air-around-the-generation", HOT, vec![])?;
    w.run("tank-losses", HOT, vec![])?;
    draws(w)?;
    w.run("tank-thermostat", HOT, vec![])?;
    if pump {
        w.run("heat-pump-air-source", HOT, vec![])?;
        w.run("tank-temperature-at-the-exchanger", "hot-water/base", vec![])?;
        w.run("heat-pump-at-full-load", HOT, vec![("theta_aval", From(&["tank-temperature-at-the-exchanger.theta_b_moy_ech"]))])?;
        w.run("exchanger-of-a-tank-heater", "hot-water/base", vec![])?;
        w.run("heat-pump-at-full-load", HOT, vec![("theta_aval", From(&["exchanger-of-a-tank-heater.theta_aval"]))])?;
        w.run("heat-pump-in-an-hour", HOT, vec![])?;
        w.run("source-electricity-by-use", HOT, vec![])?;
        w.run("heat-pump-air-source-fans", HOT, vec![])?;
    } else {
        w.run("joule-generator", HOT, vec![])?;
    }
    last_zones(w)?;
    w.run("tank-totals", HOT, vec![])?;
    let k = "tank-totals@hot-water.Q_fou_ECS";
    w.set(k, small(w.get(k)));
    w.run("generation-totals", HOT, vec![])?;
    // For the next hour, and the electricity
    if !w.chosen("recovered-losses", "in-which-calculations", "th-c-only") { w.run("recovered-losses", "", vec![])?; }
    w.run("electricity-of-appliances", "", vec![])?;
    w.run("energy-use-of-a-zone-or-building", "", vec![("Q_cef_gen_gr", V(["generation-totals@heating.Q_cef_gen_1_50", "generation-totals@heating.Q_cef_gen_2_50", "generation-totals@hot-water.Q_cef_gen_3_50"].iter().enumerate().filter(|(n, _)| cools || run == Run::DhCooled || *n != 1).map(|(_, k)| w.get(k)).collect()))])?;
    w.run("own-electricity-of-a-building", "", vec![])
}
/// Four times water from the tank, each from the zones that the last one left.
fn draws(w: &mut World) -> Go<()> {
    for (n, d) in DRAWS.into_iter().enumerate() {
        let mut given = vec![("passage", W(if n == 0 { "first" } else { "later" }))];
        if n == 0 { given.extend([("Q_report_before", N(0.0)), ("V_p_before", N(0.0))]); }
        given.extend(before(w, &DRAWS, n));
        w.run("tank-draw", d, given)?;
        tidy(w, &format!("tank-draw@{d}.Q_w_sto_unit_report"));
        w.run("tank-zones", d, vec![])?;
    }
    Ok(())
}
/// The zones at the end of the hour. A zone at its setpoint is there exactly.
fn last_zones(w: &mut World) -> Go<()> {
    w.run("tank-zones", "hot-water/heating", vec![])?;
    for z in 1..=4 { let k = format!("tank-zones@hot-water/heating.theta_b{z}"); if (w.get(&k) - 55.0).abs() < 1e-9 { w.set(&k, 55.0); } }
    Ok(())
}
fn tidy(w: &mut World, k: &str) { let x = small(w.get(k)); w.set(k, x) }

/// The shares of the emitters. The links offer the share of every part of the house once, and the text of the component says which goes with which emitter.
fn shares(w: &mut World) -> Go<Vec<(&'static str, Val)>> {
    w.run("emitter-shares-with-a-stove", "", vec![])?;
    let (mut area, mut heat) = (vec![], vec![]);
    for (room, s) in emitters(w) {
        let share = |k: String| w.has(&k).then(|| w.get(&k));
        area.push(share(format!("emitter-shares-with-a-stove.Rat_s_{room}")).unwrap());
        // alone in its rooms it does everything
        heat.push(share(format!("emitter-shares-with-a-stove.Rat_t_{}_{room}", if s == FIRES[0] { "poele" } else { "autre" })).unwrap_or(1.0));
    }
    Ok(vec![("Rat_s_ch", V(area)), ("Rat_t_ch", V(heat))])
}
/// The rooms and the generation of each emitter.
fn emitters(w: &World) -> Vec<(&'static str, &'static str)> {
    match (w.data("emitters.rooms"), w.data("emitters.generation")) { (Some(Ws(a)), Some(Ws(b))) => a.iter().copied().zip(b.iter().copied()).collect(), _ => vec![] }
}

/// Fan, stove, electric radiators, a tank with sun and an element, panels and the electricity of one hour. Nothing has pipes for heating.
fn stove(w: &mut World) -> Go<()> {
    let owners = emitters(w);
    // the emitters of one network. The fields would add up all emitters of the group
    let own = |w: &World, k: &str, s: &str| w.val(k).v().iter().zip(&owners).filter(|(_, o)| o.1 == s).map(|(x, _)| x).sum::<f64>();
    let asked = FIRES.map(|s| own(w, "heating-and-cooling-need.Q_sys_ch_em", s));
    w.run("extract-fan", "", vec![])?;
    // Heating
    for (s, q) in FIRES.into_iter().zip(asked) {
        let given = vec![("Q_sys_ch_ds", N(q)), ("Rat_eff_ch_ds", N(own(w, "equivalent-emitter-of-a-group.Rat_eff_ch", s)))];
        w.run("pipes-between-groups", s, given)?;
    }
    w.run("demand-of-a-group-on-the-generators", "", vec![("Q_sys_gr", V(asked.to_vec()))])?;
    for (s, run, heater) in [(FIRES[0], "stove/heating", "wood-stove"), (FIRES[1], "radiators/heating", "joule-generator")] {
        w.run("generation-control", run, vec![])?;
        w.run("temperature-of-a-generation", s, vec![])?;
        w.run(heater, s, vec![])?;
        w.run("heat-of-several-heaters", run, vec![])?;
        tidy(w, &address("heat-of-several-heaters", run, "Q_rep"));
        w.run("generation-totals", s, vec![])?;
    }
    // Sun on the roof
    for s in ROOF { for c in ["sun-and-sky-on-a-surface", "shading-by-horizon", "shading-by-masks"] { w.run(c, s, vec![])?; } }
    // Hot water: the sun warms the tank before the element does
    w.run("hot-water-needs", "", vec![])?;
    w.run("hot-water-pipes-of-a-group", "", vec![])?;
    for c in ["generation-control", "air-around-the-generation", "tank-losses"] { w.run(c, HOT, vec![])?; }
    draws(w)?;
    w.run("tank-temperature-at-the-exchanger", "hot-water/base", vec![])?;
    w.run("solar-loop", ROOF[0], vec![])?;
    w.run("tank-zones", "hot-water/base", vec![])?;
    w.run("tank-thermostat-of-a-backup", HOT, vec![])?;
    w.run("joule-generator", HOT, vec![])?;
    last_zones(w)?;
    w.run("tank-totals", HOT, vec![])?;
    tidy(w, "tank-totals@hot-water.Q_fou_ECS");
    // two heaters: the element, and the collectors, whose pump is an amount of its own below
    let given = vec![("Q_cef_3_50", V(vec![w.get("tank-totals@hot-water.Q_cef_3_50"), 0.0])), ("phi_vc", V(vec![w.get("tank-totals@hot-water.phi_vc_gnr"), w.get("solar-loop@collectors.phi_vc")]))];
    w.run("generation-totals", HOT, given)?;
    // For the next hour, and the electricity
    if !w.chosen("recovered-losses", "in-which-calculations", "th-c-only") { w.run("recovered-losses", "", vec![])?; }
    w.run("electricity-of-appliances", "", vec![])?;
    let used = ["generation-totals@stove.Q_cef_gen_1_50", "generation-totals@radiators.Q_cef_gen_1_50", "generation-totals@hot-water.Q_cef_gen_3_50", "solar-loop@collectors.Q_cef_3_50", "wood-stove@stove.Q_cef_1_40"].map(|k| w.get(k));
    w.run("energy-use-of-a-zone-or-building", "", vec![("Q_cef_gen_gr", V(used.to_vec()))])?;
    for c in ["solar-panels", "solar-inverter"] { w.run(c, ROOF[1], vec![])?; }
    w.run("own-electricity-of-a-building", "", vec![])
}

/// Heating from a tank that the heat pump warms through pipes at its top and bottom.
fn buffer(w: &mut World) -> Go<()> {
    const S: &str = "heating";
    w.run("air-around-the-generation", S, vec![])?;
    w.run("tank-losses", S, vec![])?;
    w.run("heating-water-at-a-tank", S, vec![])?;
    // a generation with a tank is a cascade (p. 673), and its last heater, here its only one, is not called in a restart (p. 670)
    w.run("heat-of-several-heaters", S, vec![("Q_fou", V(vec![0.0])), ("Q_cef_50", V(vec![0.0]))])?;
    let called = 1.0 - w.val("heat-of-several-heaters@heating.hors_compte").v()[0];
    let asked = N(called * w.get("generation-control@heating.Q_req"));
    for (n, d) in ROOMS.into_iter().enumerate() {
        let mut given = vec![("passage", W(if d == ROOMS[0] { "first" } else { "later" }))];
        if d == ROOMS[0] { given.extend([("Q_report_before", N(0.0)), ("V_p_before", N(0.0))]); }
        given.push(("Q_req_CH", asked.clone()));
        given.extend(before(w, &ROOMS, n));
        w.run("tank-draw", d, given)?;
        let k = format!("tank-draw@{d}.Q_w_sto_unit_report");
        w.set(&k, small(w.get(&k)));
        w.run("tank-zones", d, vec![])?;
    }
    // these links are those of a tank for hot water
    let drawn = |w: &World| ["theta_b1_drawn", "theta_b2_drawn", "theta_b3_drawn", "theta_b4_drawn"].iter().zip(1..).map(|(k, z)| (*k, N(w.get(&format!("tank-zones@heating/rooms-4.theta_b{z}"))))).collect::<Vec<_>>();
    let given = drawn(w);
    w.run("tank-thermostat", S, given)?;
    let given = drawn(w);
    w.run("tank-temperature-at-the-exchanger", "heating/base", given)?;
    w.run("heat-pump-at-full-load", S, vec![("theta_aval", From(&["tank-temperature-at-the-exchanger.theta_b_moy_ech"]))])?;
    let missing = N(called * w.get("tank-thermostat@heating.Q_req_sto_base"));
    w.run("exchanger-of-a-tank-heater", "heating/base", vec![("Q_req_sto", missing)])?;
    w.run("heat-pump-at-full-load", S, vec![("theta_aval", From(&["exchanger-of-a-tank-heater.theta_aval"]))])?;
    w.run("heat-pump-in-an-hour", S, vec![("en_service", N(called))])?;
    let mut given = drawn(w);
    given.push(("Q_fou_sto_base", N(w.get("heat-pump-in-an-hour@heating.Q_fou"))));
    w.run("tank-warmed-through-pipes", S, given)?;
    w.run("tank-zones", "heating", vec![])?;
    let goal = w.get("setpoint-of-a-tank@heating.theta_c_base");
    for z in 1..=4 { let k = format!("tank-zones@heating.theta_b{z}"); if (w.get(&k) - goal).abs() < 1e-9 { w.set(&k, goal); } }     // rounding
    let given = vec![("Q_cons", N(w.get("heat-pump-in-an-hour@heating.Q_cons"))), ("W_aux_pro", N(w.get("heat-pump-in-an-hour@heating.W_aux_pro"))), ("Q_req_CH", asked)];
    w.run("tank-totals", S, given)?;
    let k = "tank-totals@heating.Q_fou_CH";
    w.set(k, small(w.get(k)));
    w.run("heat-of-several-heaters", S, vec![])?;
    Ok(())
}
/// The zones before a pass. From the second pass on they are those of the pass before, which no link says.
fn before(w: &World, passes: &[&'static str; 4], n: usize) -> Vec<(&'static str, Val)> {
    if n == 0 { return vec![]; }
    ["theta_b1_before", "theta_b2_before", "theta_b3_before", "theta_b4_before"].iter().zip(1..).map(|(k, z)| (*k, N(w.get(&format!("tank-zones@{}.theta_b{z}", passes[n - 1]))))).collect()
}

/// Fan, pipes, tank, two heat pumps in cascade and the electricity of one hour, for all groups together.
fn shared(w: &mut World, groups: &[&'static str]) -> Go<()> {
    const HEAT: [&str; 2] = ["heating", "second/heating"];
    let every = |w: &mut World, names: &[&'static str]| -> Go<()> { for c in names { for g in groups { w.run(c, g, vec![])?; } } Ok(()) };
    let one = |w: &mut World, names: &[&'static str], s: &'static str| -> Go<()> { for c in names { w.run(c, s, vec![])?; } Ok(()) };
    let nothing = |names: &[&'static str]| names.iter().map(|k| (*k, N(0.0))).collect::<Vec<_>>();
    one(w, &["extract-fan", "heat-pump-air-source"], "")?;
    // What is asked
    every(w, &["temperatures-of-the-heating-pipes", "losses-of-the-heating-pipes"])?;
    one(w, &["pipes-between-groups", "losses-of-the-shared-heating-pipes"], "")?;
    every(w, &["demand-of-a-group-on-the-generators", "hot-water-needs", "hot-water-pipes-of-a-group"])?;
    one(w, &["hot-water-pipes-between-groups"], "")?;
    for s in ["heating", HOT] { w.run("generation-control", s, vec![])?; }
    one(w, &["temperature-of-a-generation", "air-around-the-generation"], "")?;
    // The tank and its heat pump: hot water comes first
    one(w, &["tank-losses"], HOT)?;
    draws(w)?;
    w.run("tank-thermostat", HOT, vec![])?;
    w.run("tank-temperature-at-the-exchanger", "hot-water/base", vec![])?;
    w.run("heat-pump-at-full-load", HOT, vec![("theta_aval", From(&["tank-temperature-at-the-exchanger.theta_b_moy_ech"]))])?;
    w.run("exchanger-of-a-tank-heater", "hot-water/base", vec![])?;
    w.run("heat-pump-at-full-load", HOT, vec![("theta_aval", From(&["exchanger-of-a-tank-heater.theta_aval"]))])?;
    let alone = 1.0 - w.get("season-of-a-generation.Aut_ch");
    let rest = w.get("heat-pump-part-load-data@heating.W_aux_0");
    w.run("heat-pump-hot-water-before-heating", HOT, vec![("i_ecs_seule", N(alone)), ("W_aux_0", N(rest))])?;
    last_zones(w)?;
    w.run("tank-totals", HOT, vec![])?;
    tidy(w, "tank-totals@hot-water.Q_fou_ECS");
    w.run("heat-of-several-heaters", HOT, vec![])?;
    // The rooms: the first heat pump in the time that is left, then the second. In a restart the last one is not called
    w.run("heat-of-several-heaters", "heating", vec![("Q_fou", V(vec![0.0; 2])), ("Q_cef_50", V(vec![0.0; 2]))])?;
    let out = w.val("heat-of-several-heaters@heating.hors_compte").v();
    let mut left = 0.0;
    for (n, s) in HEAT.into_iter().enumerate() {
        w.run("demand-on-one-of-several-heaters", s, if n == 0 { vec![("Q_rest_prec", N(0.0))] } else { vec![("Q_rest_prec", N(left)), ("R_fonctecs", N(0.0))] })?;
        let of_run = |w: &World, k: &str| w.get(&address("demand-on-one-of-several-heaters", s, k));
        if of_run(w, "appel") == 1.0 && out[n] == 0.0 {
            w.run("heat-pump-at-full-load", s, vec![])?;
            w.run("heat-pump-in-an-hour", s, vec![])?;
            left = small(w.get(&address("heat-pump-in-an-hour", s, "Q_rest")));
        } else {     // not calculated: every result is 0 (p. 668)
            for k in w.outputs("heat-pump-in-an-hour") { w.set(&address("heat-pump-in-an-hour", s, k), 0.0); }
            left = of_run(w, "Q_dem");
        }
    }
    let both = |w: &World, k: &str| V(HEAT.iter().map(|s| w.get(&address("heat-pump-in-an-hour", s, k))).collect());
    let given = vec![("Q_fou", both(w, "Q_fou")), ("Q_cef_50", both(w, "Q_cef_1_50"))];
    w.run("heat-of-several-heaters", "heating", given)?;
    for k in ["heat-of-several-heaters@heating.Q_rep", "heat-of-several-heaters@heating.Q_fou_tot"] { tidy(w, k); }
    // The electricity
    w.run("source-electricity-by-use", "heating", vec![])?;
    w.run("source-electricity-by-use", "second", nothing(&["tau_charge_ecs", "R_fonctecs"]))?;
    let to_air = |w: &World, l: &[&str]| l.iter().map(|k| w.earlier(&format!("{k}.phi_rejet"))).sum::<f64>();
    let given = vec![("phi_rejet_gnr_previous", V(vec![to_air(w, &["heat-pump-in-an-hour@heating", "heat-pump-hot-water-before-heating@hot-water"]), to_air(w, &["heat-pump-in-an-hour@second/heating"])]))];
    w.run("heat-pump-air-source-fans", "", given)?;
    let part = |w: &World, k: &str| V(PUMPS.iter().map(|s| w.get(&address("source-electricity-by-use", s, k))).collect());
    let given = vec![("Q_cef_3_50", V(vec![w.val("heat-of-several-heaters@hot-water.Q_cef_50_compte").v()[0], 0.0])), ("part_aux_ch", part(w, "part_aux_ch")), ("part_aux_ecs", part(w, "part_aux_ecs")), ("part_aux_fr", part(w, "part_aux_fr")),
        ("Q_cef_1_50", w.val("heat-of-several-heaters@heating.Q_cef_50_compte")), ("phi_vc", V(vec![w.get("tank-totals@hot-water.phi_vc_gnr"), 0.0])), ("phi_vc_sto", V(vec![w.get("tank-totals@hot-water.phi_vc_sto")])),
        ("Q_rep_ch", N(w.get("heat-of-several-heaters@heating.Q_rep"))), ("Q_rep_ecs", N(0.0))];
    w.run("generation-totals", "", given)?;
    // The share of each group
    let mut energy = vec![];
    for s in ["heating", HOT] {
        for (n, g) in groups.iter().enumerate() {
            let given = if s == HOT { vec![("Rat_bes_dp_gr", N(w.val("hot-water-pipes-between-groups.Rat_besoins_prim_e").v()[n]))] } else { vec![] };
            w.run("demand-shares-of-a-generation", tag(g, s), given)?;
        }
        w.run("energy-of-a-generation-by-group", s, vec![])?;
        energy.extend(w.val(&format!("energy-of-a-generation-by-group@{s}.Q_cef_gen_gr")).v());
    }
    if !w.chosen("recovered-losses", "in-which-calculations", "th-c-only") { every(w, &["recovered-losses"])?; }
    one(w, &["electricity-of-appliances", "light-of-common-parts"], "")?;
    w.run("energy-use-of-a-zone-or-building", "", vec![("Q_cef_gen_gr", V(energy))])?;
    w.run("own-electricity-of-a-building", "", vec![])
}
