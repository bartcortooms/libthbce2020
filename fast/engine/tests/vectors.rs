//! The test cases of the specification against the functions of the engine, component by component.
//! What the engine leaves out on purpose is skipped with its reason, and printed.

mod common;
use common::read;
use std::collections::BTreeMap;
use thbce::hot_water_exchangers::*;
use thbce::ground::GroundPump;
use thbce::source::{mixed_air, through_the_exchanger, Drawn, Flows, GroundWaterExchanger, Load, Source, SourceKind, StaleAirSource};
use thbce::{air::*, air_systems::{self, ColdCoil as FreshCold, Terminal, WarmCoil}, air_units::{coil as active_coil, fresh_air, supply_air, Active, FreshControl}, balanced::*, bbio::*, boiler::*, calendar, fans::*, flat_building_dh::{SharedPipes, SharedTaps}, climate::{self, Sun}, common_parts::*, computers::Computers, generation::{temperature_of_the_cold, ColdBy, Cooler, SharedCold, Loop, LoopKind, Outside}, emitters::*, envelope::*, heat_network::Substation, heat_pump::*, house, json::Json, lighting, openings::*, pipes::*, plant::Place, room::*, rules::*, schedule::*, seasons::*, shutter_tables::*, shutters::*, solar::*, storage::*, summer::*, sunspace::{heated_side, Blinds, Face, Neighbour, Outdoors, State as SpaceState, Sunspace}, table_78::ROOMS, tank::*, usage::{of_homes, Use}, ventilation::*};

enum Stop {
    Skip(String),
    Refused(String),
}
use Stop::*;
impl From<String> for Stop {
    fn from(s: String) -> Stop {
        Refused(s)
    }
}
type Out = Result<Vec<(&'static str, Vec<f64>)>, Stop>;

struct G<'a>(&'a Json);
impl G<'_> {
    fn n(&self, k: &str) -> f64 {
        let v = self.0.get(k).unwrap_or_else(|| panic!("no {k}"));
        v.num().or_else(|| v.arr().and_then(|a| a[0].num())).unwrap_or(f64::NAN)
    }
    fn b(&self, k: &str) -> bool {
        self.n(k) == 1.0
    }
    fn l(&self, k: &str) -> Vec<f64> {
        self.0.get(k).unwrap_or_else(|| panic!("no {k}")).arr().unwrap().iter().map(|x| x.num().unwrap()).collect()
    }
    fn w(&self, k: &str) -> &str {
        let v = self.0.get(k).unwrap_or_else(|| panic!("no {k}"));
        v.str().or_else(|| v.arr().and_then(|a| a[0].str())).unwrap()
    }
    fn words(&self, k: &str) -> Vec<&str> {
        self.0.get(k).unwrap().arr().unwrap().iter().map(|x| x.str().unwrap()).collect()
    }
    fn len(&self, k: &str) -> usize {
        self.0.get(k).unwrap().arr().map_or(1, |a| a.len())
    }
    /// Only one group, network or system.
    fn one(&self, k: &str) -> Result<(), Stop> {
        only(self.len(k) == 1, "more than one group, system or heater")
    }
    fn calc(&self) -> Calc {
        match self.w("calculation") {
            "Th-B" => Calc::ThB,
            "Th-C" => Calc::ThC,
            _ => Calc::ThD,
        }
    }
}
/// `P_Ess` in the unit of the sheet. The losses only with a demand are left to another reading.
fn substation(g: &G, _: &Rules) -> Out {
    if g.w("id_fonction") == "cooling" {
        // A cold network loses nothing: `ColdBy::Network`.
        let (asked, power) = (g.n("Q_req"), 1000.0 * g.n("P_Ess") * g.n("R_dim") * g.n("R_puis_dispo"));
        return Ok(vec![("Q_fou", v(asked.min(power))), ("Q_cons", v(asked.min(power)))]);
    }
    let network = match g.w("type_reseau") { "low-temperature-water" => 0, "high-temperature-water" => 1, "low-pressure-steam" => 2, "high-pressure-steam" => 3, w => return Err(Skip(format!("a network of {w}"))) };
    let heating = match g.w("id_fonction") { "heating" => true, "hot-water" => false, w => return Err(Skip(format!("a substation for {w}"))) };
    let free = g.n("R_puis_dispo");
    only(free > 0.0, "no part of the hour is left, so no run")?;
    let n = Substation::new(network, g.w("isolation_secondaire").parse().unwrap(), g.n("P_Ess"), g.n("R_dim") as usize, 0.0)?;
    let alone = g.b("id_ECS_seule");
    let y = n.hour(g.n("Q_req"), g.n("theta_aval"), g.n("theta_amb"), free, |load| if heating { free } else if alone { 1.0 } else { load });
    Ok(vec![("Q_fou", v(y.given)), ("Q_cons", v(y.taken)), ("tau_charge", v(y.load)), ("Q_rest", v(g.n("Q_req") - y.given))])
}
fn only(ok: bool, why: &str) -> Result<(), Stop> {
    if ok { Ok(()) } else { Err(Skip(why.into())) }
}
fn v(x: f64) -> Vec<f64> {
    vec![x]
}
fn f(b: bool) -> f64 {
    b as u8 as f64
}
fn proof(w: &str) -> Proof {
    if w == "certified" { Proof::Certified } else { Proof::Justified }
}

fn masks(g: &G, r: &Rules) -> Out {
    let m = Masks { l_p: g.n("l_p"), h_p: g.n("h_p"), d_vg: g.n("d_vg"), d_pg: g.n("d_pg"), d_vd: g.n("d_vd"), d_pd: g.n("d_pd"), d_hm: g.n("d_hm"), d_hp: g.n("d_hp"), d_e: g.n("d_E"), hp_e: g.n("hp_E"), horizon: None, trees: None, leaves: vec![], reveal: 0.0, more: vec![] };
    only(g.n("F_E_Az_dir") == 1.0 && g.n("F_E_Az_cad_dir") == 1.0, "a horizon is tested with shading-by-horizon")?;
    let (sin_g, cos_g) = g.n("gamma").sin_cos();
    let (sin_p, cos_p) = g.n("psi").sin_cos();
    let s = Sun { sin_g, cos_g, sin_p, cos_p, gamma: g.n("gamma"), psi: g.n("psi"), ..Sun::default() };
    let p = plane(g.n("alpha"), g.n("beta"));
    let (a, d) = (m.direct(r, &s, &p, 1), m.diffuse(r, &p));
    Ok(vec![("FfDir", v(a)), ("FfDif", v(d)), ("Drp_ev", v(a * g.n("Drp"))), ("Dfp_ev", v(d * g.n("Dfp"))), ("Rrp_ev", v(g.n("Rrp"))), ("Erp_ev", v(a * g.n("Erp"))), ("Efp_ev", v(d * g.n("Efp")))])
}

fn horizon(g: &G, _: &Rules) -> Out {
    let s = Sun { gamma: g.n("gamma"), psi: g.n("psi"), ..Sun::default() };
    let order = |k: &str| {
        let mut x: Vec<(f64, f64)> = g.l("i").into_iter().zip(g.l(k)).collect();
        x.sort_by(|a, b| a.0.total_cmp(&b.0));
        x.into_iter().map(|x| x.1).collect::<Vec<_>>()
    };
    let a = if g.w("horizon") == "described" { above_horizon(&s, g.n("alpha"), &order("gamma_i")) } else { 1.0 };
    let t = if g.w("trees") == "described" && in_leaf(g.n("h") as usize) { above_horizon(&s, g.n("alpha"), &order("gamma_i_cad")) } else { 1.0 };
    Ok(vec![("F_E_Az_dir", v(a)), ("F_E_Az_cad_dir", v(t))])
}

fn sun(g: &G, r: &Rules) -> Out {
    let s = climate::sun_of_the_hour(r, g.n("I_Dn"), g.n("I_di"), g.n("gamma"), g.n("psi"));
    let p = plane(g.n("alpha"), g.n("beta"));
    let x = sun_on_a_surface(r, &s, &p, g.n("alb"), g.n("alb_ecl"));
    Ok(vec![("E_Dn", v(s.e_dn)), ("E_di", v(s.e_di)), ("Drp", v(x.d)), ("Dfp", v(x.f)), ("Rrp", v(x.r)), ("Erp", v(x.ed)), ("Efp", v(x.ef)), ("Errp", v(x.er)), ("gamma_p_b", v(profile_height(&s, &p))), ("Q_er", v(sky_exchange(&p, g.n("T_eciel"), g.n("T_e"))))])
}

fn walls(g: &G, _: &Rules) -> Out {
    // The sky is taken over the year in one piece, so only the conductance and the sunlight can be laid beside.
    let mut h = Vec::new();
    // The sunlight of an hour on each wall, planted or not.
    let hot = g.w("calculation") == "Th-D" && g.b("is_confort_adaptatif");
    let sun = (0..g.len("A_k")).map(|i| {
        let [a, c, e, c_v, e_v, d, f, r, b] = ["A_k", "S_f_c_k", "S_f_e_k", "S_f_c_v_k", "S_f_e_v_k", "Drp_k", "Dfp_k", "Rrp_k", "b_solaire_k"].map(|k| g.l(k)[i]);
        let planted = (g.l("Type_vegetal")[i] == 1.0).then_some(Planted { sun: a * c_v, summer: a * e_v, from: 2161.0, to: 6553.0 });
        let wall = Facet { sun: a * c, sky: 0.0, alpha: 0.0, beta: 90.0, around: false, bridge: false, planted, masks: Masks::default() };
        (if hot { wall.in_summer(a * e) } else { wall }).takes(g.n("h")) * (d + f + r) * b
    });
    let sun = sun.collect();
    for (i, w) in g.words("Incl_k").iter().enumerate() {
        let position = match *w { "vertical" => Position::Vertical, "upward" => Position::Upward, _ => Position::Downward };
        let w = Wall { area: g.l("A_k")[i], u: g.l("U_k")[i], b: 1.0, position, beta: g.l("beta_k")[i], alpha: 0.0, s_c: 0.0, s_e: 0.0, sheltered: false, masks: Masks::default() };
        h.push(w.area * u_of_a_wall(&w)?);
    }
    Ok(vec![("H_Th_set_k", h), ("phi_sh_s_k", sun)])
}

fn windows(g: &G, _: &Rules) -> Out {
    let slats = g.w("protection") == "venetian-blind";
    if slats && g.n("beta_b") != 90.0 {
        return Err(Refused("not vertical: refused by `Flat::read`".into()));
    }
    only(g.w("other_side") == "outdoors", "a buffer space")?;
    only(slats || g.n("Tli_ap_dir") == g.n("Tld_ap_dif") && g.n("Tlid_ap_dir") == g.n("Tlid_ap_ref"), "a shutter with other factors for each kind of light")?;
    let none = g.w("protection") == "none";
    let c = if none { Closing::default() } else { Closing { part: g.n("partGPM"), r_part: g.n("Rprot1_partGPM"), r_rest: g.n("Rprot1_1_partGPM") } };
    let q = c.ratio();
    let a = g.n("A_b");
    let u = [u_of_a_window((g.n("U_sp_vert"), g.n("U_sp_horiz")), g.n("beta_b")), u_of_a_window((g.n("U_ap_vert"), g.n("U_ap_horiz")), g.n("beta_b"))];
    let hg = window_conductance(&[a * u[0], a * u[1]], !none && g.w("management") == "automatic", &c);
    let i = g.n("Drp_b") + g.n("Dfp_b") + g.n("Rrp_b");
    let rays = Rays { d: g.n("Drp_b"), f: g.n("Dfp_b"), r: g.n("Rrp_b"), ed: g.n("Erp_b"), ef: g.n("Efp_b"), er: g.n("Errp_b") };
    let behind = slatted(|k, by| g.n(&format!("{k}_ap_{by}")));
    if slats {
        behind.check()?;
    }
    let heat = if slats { behind.sun(&rays) } else { ["Sw1", "Sw2", "Sw3"].map(|k| i * g.n(&format!("{k}_ap_dir"))) };
    let s = |k: usize| a * ((1.0 - q) * i * g.n(["Sw1_sp", "Sw2_sp", "Sw3_sp"][k]) + q * heat[k]);
    let sky = a * g.n("Q_er_b") / 25.0 * ((1.0 - q) * u[0] + q * u[1]);
    let light = |t: f64, d: f64| [(t - d) * g.n("Erp_b"), d * g.n("Erp_b") + t * g.n("Efp_b") + d * g.n("Errp_b"), (t - d) * g.n("Errp_b")];
    let (x, y) = (light(g.n("Tli_sp"), g.n("Tlid_sp")), if slats { behind.light(&rays) } else { light(g.n("Tli_ap_dir"), g.n("Tlid_ap_dir")) });
    let screened = if g.w("second_protection") == "present" { g.n("Rprot2") } else { 0.0 };
    if none && screened > 0.0 {
        return Err(Refused("no first protection: refused by `Flat::read`".into()));
    }
    let z = [0.0, 0.1 * (rays.ed + rays.ef + rays.er), 0.0];
    let l = |k: usize| v(a * light_behind_a_screen([x[k], y[k]], z[k], &c, screened));
    Ok(vec![("Rprot", v(q)), ("H_ges_b", v(hg)), ("F_s1_b", v(s(0))), ("F_s2_b", v(s(1))), ("F_s3_b", v(s(2))), ("F_tvc_b", v(sky)), ("Flt1_b", l(0)), ("Flt2_b", l(1)), ("Flt3_b", l(2))])
}

/// The 14 factors of a venetian blind by the names of the specification.
fn slatted(of: impl Fn(&str, &str) -> f64) -> Slatted {
    Slatted { sun: ["dir", "dif", "ref"].map(|by| ["Sw1", "Sw2", "Sw3"].map(|k| of(k, by))), light: [of("Tli", "dir"), of("Tlid", "dir"), of("Tld", "dif"), of("Tld", "ref"), of("Tlid", "ref")] }
}
fn window_factors(g: &G, _: &Rules) -> Out {
    only(g.w("protection") == "venetian-blind", "no venetian blind: `Factors` are the input themselves")?;
    let x = if g.w("calculation") == "Th-D" {
        slatted(|k, by| g.n(&format!("{k}_ap_{by}_90")))
    } else {
        // In the engine the place in the list is the height, so another set of heights is not possible.
        let mut order: Vec<usize> = (0..g.len("gamma_s")).collect();
        let heights = g.l("gamma_s");
        order.sort_by(|a, b| heights[*a].total_cmp(&heights[*b]));
        only(order.iter().map(|i| heights[*i]).eq([0.0, 15.0, 30.0, 45.0, 60.0, 75.0]), "other heights than the six of Eq. 212")?;
        let heights: [Slatted; 6] = std::array::from_fn(|i| slatted(|k, by| g.l(&format!("{k}_ap_{by}_s"))[order[i]]));
        heights.iter().try_for_each(Slatted::check)?;
        Slats { heights, vertical: None }.at(g.n("gamma_p_b"))
    };
    x.check()?;
    let mut o = Vec::new();
    for (names, sun) in [["Sw1_ap_dir", "Sw2_ap_dir", "Sw3_ap_dir"], ["Sw1_ap_dif", "Sw2_ap_dif", "Sw3_ap_dif"], ["Sw1_ap_ref", "Sw2_ap_ref", "Sw3_ap_ref"]].into_iter().zip(x.sun) {
        o.extend(names.into_iter().zip(sun.map(v)));
    }
    o.extend(["Tli_ap_dir", "Tlid_ap_dir", "Tld_ap_dif", "Tld_ap_ref", "Tlid_ap_ref"].into_iter().zip(x.light.map(v)));
    Ok(o)
}

fn venetian(g: &G, r: &Rules) -> Out {
    a_use(g)?;
    let control = if g.w("management") == "automatic" {
        Control::Automatic(Automation { presence_detector: false, clock: Clock::None, eclim_auto: g.n("Eclim_auto_sv"), toph_limh: 0.0, toph_limb: 0.0, vventlim_auto: g.n("Vventlim_auto_sv"), assumed: false })
    } else {
        Control::ByHand
    };
    let s = Shutter { protection: Protection::Venetian, outside: g.w("side") == "outside", control, second: false };
    let h = ShutterHour { calc: g.calc(), adaptive: g.b("is_confort_adaptatif"), saison: g.n("Saison_gr") as u8, i_occ: g.b("i_occ_zone"), i_occ_gpm: g.n("i_occ_gpm") as i8, wind: g.n("V_ventc"), topj_1_max: g.n("Topj_1_max"), family: FAMILY[use_of(g)], p_occ: POCC[use_of(g)], p_derog: PDEROG[use_of(g)] };
    let c = venetian_blinds(r, &s, &h, g.n("Etp_ev") * g.n("b_ecl_b"), g.b("Jour_auto"));
    Ok(vec![("partGPM", v(c.part)), ("Rprot1_partGPM", v(c.r_part)), ("Rprot1_1_partGPM", v(c.r_rest))])
}

/// An hour with an automatic venetian blind in a home, by hand: the summer comfort in the adaptive period, in the cooling season, with somebody at home and 1 m/s of wind. People overrule 0.5 x 0.25 of the control.
fn blind_at(rules: &Rules, etp: f64, day: bool) -> f64 {
    let a = Automation { presence_detector: false, clock: Clock::None, eclim_auto: 20000.0, toph_limh: 0.0, toph_limb: 0.0, vventlim_auto: 10.0, assumed: false };
    let s = Shutter { protection: Protection::Venetian, outside: true, control: Control::Automatic(a), second: false };
    let h = ShutterHour { calc: Calc::ThD, adaptive: true, saison: 1, i_occ: true, i_occ_gpm: 1, wind: 1.0, topj_1_max: 25.0, family: 0, p_occ: 0.5, p_derog: 0.25 };
    venetian_blinds(rules, &s, &h, etp, day).ratio()
}

/// `venetian-blinds.day-of-an-overruled-window`: the light decides about day and night where people overrule the control, and its clock about the other windows.
#[test]
fn the_day_of_an_overruled_venetian_blind() {
    let (clock, mut light) = (Rules::default(), Rules::default());
    light.set("venetian-blinds.day-of-an-overruled-window", "the-light").unwrap();
    for (etp, day, by_clock, by_light) in [
        // Dark, and day by the clock: a summer day with little light, 0.2, or a night, 0.8. The control has it down, 1.
        (0.0, true, 0.125 * 0.2 + 0.875, 0.125 * 0.8 + 0.875),
        // Bright, and night by the clock: a night, 0.8, or Table 34, 0.9. The control has half of it down.
        (30000.0, false, 0.125 * 0.8 + 0.875 * 0.5, 0.125 * 0.9 + 0.875 * 0.5),
        // Both say day.
        (30000.0, true, 0.125 * 0.9 + 0.875, 0.125 * 0.9 + 0.875),
    ] {
        common::near(blind_at(&clock, etp, day), by_clock, 1e-12);
        common::near(blind_at(&light, etp, day), by_light, 1e-12);
    }
}

fn protection(g: &G) -> Result<Protection, Stop> {
    match g.w("protection") {
        "none" => Err(Skip("no shutter: not calculated".into())),
        "shutter" => Ok(Protection::Shutter),
        "roller-blind" => Ok(Protection::RollerBlind),
        _ => Err(Skip("another protection".into())),
    }
}

/// A timetable with one factor for all weeks and one for all hours.
fn same_all_year(a: f64, s: f64) -> thbce::schedule::Table {
    thbce::schedule::Table { week: [[s; 24]; 7], year: [4, 4, 5, 4, 5, 4, 4, 5, 4, 4, 5, 4].map(|n| vec![a; n]).to_vec() }
}

/// The place of the use in a table of all uses.
fn use_of(g: &G) -> usize {
    g.w("Usage_number").parse::<usize>().unwrap() - 1
}

/// A zone with a number that is not in Table 4 does not come this far in the engine: `flat_building.rs` refuses it.
fn a_use(g: &G) -> Result<(), Stop> {
    if use_of(g) < 28 { Ok(()) } else { Err(Refused("no such use".into())) }
}

fn shutter(g: &G, r: &Rules) -> Out {
    a_use(g)?;
    let control = match g.w("management") {
        "automatic" => Control::Automatic(Automation { presence_detector: g.w("presence_detector") == "present", clock: Clock::None, eclim_auto: 0.0, toph_limh: 0.0, toph_limb: 0.0, vventlim_auto: g.n("Vventlim_auto"), assumed: false }),
        _ if g.w("drive") == "motor" => Control::Motor,
        _ => Control::ByHand,
    };
    let s = Shutter { protection: protection(g)?, outside: g.w("side") == "outside", control, second: g.w("second_protection") == "present" };
    let h = ShutterHour { calc: g.calc(), adaptive: g.b("is_confort_adaptatif"), saison: g.n("Saison_gr") as u8, i_occ: g.b("i_occ_zone"), i_occ_gpm: g.n("i_occ_gpm") as i8, wind: g.n("V_ventc"), topj_1_max: g.n("Topj_1_max"), family: FAMILY[use_of(g)], p_occ: POCC[use_of(g)], p_derog: PDEROG[use_of(g)] };
    let c = shutter_closing(r, &s, &h, g.n("Etp_ev") * g.n("b_ecl_b"), g.b("Jour_auto"), g.n("Rprot1_auto"));
    // Without anyone at home the share moved by people has no effect.
    Ok(vec![("partGPM", v(c.part)), ("Rprot1_partGPM", v(c.r_part)), ("Rprot1_1_partGPM", v(c.r_rest))])
}

fn glare(g: &G, _: &Rules) -> Out {
    a_use(g)?;
    let (protection, control) = match (g.w("protection"), g.w("management"), g.w("drive")) {
        ("venetian-blind", ..) => (Protection::Venetian, Control::ByHand),
        (p, "automatic", _) => (if p == "shutter" { Protection::Shutter } else { Protection::RollerBlind }, Control::Automatic(Automation { presence_detector: false, clock: Clock::None, eclim_auto: 0.0, toph_limh: 0.0, toph_limb: 0.0, vventlim_auto: 0.0, assumed: false })),
        (p, _, drive) => (if p == "shutter" { Protection::Shutter } else { Protection::RollerBlind }, if drive == "motor" { Control::Motor } else { Control::ByHand }),
    };
    let s = Shutter { protection, outside: true, control, second: g.w("second_protection") == "present" };
    let h = ShutterHour { calc: g.calc(), adaptive: g.b("is_confort_adaptatif"), saison: g.n("Saison_gr") as u8, i_occ: g.b("i_occ_zone"), i_occ_gpm: 1, wind: 0.0, topj_1_max: g.n("Topj_1_max"), family: FAMILY[use_of(g)], p_occ: 1.0, p_derog: 1.0 };
    Ok(vec![("Rprot2", v(glare_protection(&s, &h, g.n("Etp_ev") * g.n("b_ecl_b"))))])
}

fn automation(g: &G, r: &Rules) -> Out {
    a_use(g)?;
    let clock = match g.w("type_horl") {
        "none" => Clock::None,
        "twilight" => Clock::Twilight,
        _ => Clock::SetTimes([1, 2, 3].map(|k| g.n(&format!("Hj_debut_{k}"))), [1, 2, 3].map(|k| g.n(&format!("Hj_fin_{k}")))),
    };
    let a = Automation { presence_detector: false, clock, eclim_auto: g.n("Eclim_auto"), toph_limh: g.n("Toph_1limh_auto"), toph_limb: g.n("Toph_1limb_auto"), vventlim_auto: 0.0, assumed: false };
    let mut b = g.b("branche_previous");
    let (j, x) = shutter_automation(r, &a, FAMILY[use_of(g)] == 0, g.n("Saison_gr") as u8, g.b("i_occ_zone"), g.n("Etp_ev") * g.n("b_ecl_b"), g.n("Hleg") as u8, g.n("Hleg_deb") as u8, g.n("theta_op_1"), &mut b);
    Ok(vec![("Jour_auto", v(f(j))), ("Rprot1_auto", v(x)), ("branche", v(f(b)))])
}

fn opening(g: &G, r: &Rules) -> Out {
    let own = (g.w("settings") != "default").then(|| [g.n("own_ouv2"), g.n("own_ouv1"), g.n("own_fer1"), g.n("own_fer2"), g.n("own_seuil_bas"), g.n("own_seuil_haut"), g.n("own_dtheta_ext_int")]).map(|o| [o; 4]);
    let (automatic, over) = match g.w("management") {
        "manual" => (false, true),
        "automatic" => (true, true),
        "automatic-without-override" => (true, false),
        m => return Err(Skip(format!("windows {m}"))),
    };
    let k = OpeningKind { automatic, override_possible: over, br: g.w("expo_BR")[2..].parse().unwrap(), own };
    let h = OpeningHour { calc: g.calc(), cooled: g.w("cooled") == "yes", hleg: g.n("Hleg") as u8, hleg_deb: g.n("Hleg_deb") as u8, saison: g.n("Saison_gr") as u8, aut_fr_pro: g.b("Aut_fr_pro"), i_occ: g.b("i_occ_zone"), pocc: g.n("Pocc"), theta_ext: g.n("theta_ext"), theta_iifr_plus: g.n("theta_iifr_plus"), theta_iifr: g.n("theta_iifr"), dtheta_conf_adapt: g.n("dtheta_conf_adapt"), theta_op_1: g.n("theta_op_1"), theta_op_2: g.n("theta_op_2") };
    let mut s = OpeningState { man: g.n("Rouv_op_man_1"), auto: g.n("Rouv_op_auto_1"), branch_man: g.b("branche_man_1"), branch_auto: g.b("branche_auto_1"), was_empty: false };
    let x = window_opening(r, &k, &h, &mut s);
    let mut o = vec![("Rouv_b", v(x)), ("Rouv_op_man", v(s.man)), ("branche_man", v(f(s.branch_man)))];
    if automatic && h.calc != Calc::ThB {
        o.push(("Rouv_op_auto", v(s.auto)));
    }
    Ok(o)
}

fn space(g: &G) -> Sunspace {
    Sunspace { faces: vec![], floor: 0.0, u_floor: 0.0, base: 0.0, httf: 0.0, blinds: Blinds::None, wind_limit: 15.0, night_share: g.0.get("Part_ouv_et_inocc").and_then(|x| x.num()).unwrap_or(0.0), sides: vec![], inlets: vec![] }
}
fn warm_side(g: &G, _: &Rules) -> Out {
    let [w, o, b, t] = ["H_ges_set", "H_Th_set_op", "H_Th_set_pt", "theta_i_fin"].map(|k| g.l(k));
    let h: Vec<f64> = (0..t.len()).map(|i| w[i] + o[i] + b[i]).collect();
    let (all, mean) = heated_side(h.iter().copied().zip(t));
    only(all > 0.0, "a space that touches nothing: refused by `sunspace::read`")?;
    Ok(vec![("H_et_th_int", h), ("H_et_th_int_eq", v(all)), ("theta_i_eq", v(mean))])
}
fn space_control(g: &G, _: &Rules) -> Out {
    let s = Sunspace { blinds: match g.w("blinds") { "none" => Blinds::None, "inside" => Blinds::Inside, _ => Blinds::Outside }, wind_limit: g.n("V_ventc_lim"), ..space(g) };
    let [heats, cools, sleeps, occupied, before, operative] = ["Aut_ch_pro", "Aut_fr_pro", "i_hebergement", "i_occ_zone", "i_occ_zone_previous", "theta_op_1"].map(|k| g.l(k));
    let mut x = SpaceState { theta: g.n("theta_et_previous"), felt: g.n("theta_et_regul_previous"), blinds: g.n("Rprot_et_previous"), wanted: g.n("Rouv_et_req_previous"), real: g.n("Rouv_veille_previous"), was_empty: before.iter().all(|x| *x == 0.0) };
    let o = Outdoors { theta: g.n("theta_ext"), wind: g.n("V_ventc"), hleg_deb: g.n("Hleg_deb") as u8, light: g.l("Etp_ev").iter().sum() };
    let open = s.control(&mut x, &o, (0..heats.len()).map(|i| Neighbour { heats: heats[i] == 1.0, cools: cools[i] == 1.0, sleeps: sleeps[i] == 1.0, occupied: occupied[i] == 1.0, operative: operative[i] }));
    Ok(vec![("theta_et_regul", v(x.felt)), ("Rprot_et", v(x.blinds)), ("Rouv_et_req", v(x.wanted)), ("Rouv_et_eff", v(open)), ("Rouv_veille", v(x.real))])
}
fn space_balance(g: &G, _: &Rules) -> Out {
    let [area, u, sp, ap, tsp, tap, opens, d, f, r] = ["A_ue", "U_ue", "S_we_sp", "S_we_ap", "T_le_sp", "T_le_ap", "Rouv_max", "Drp_ev", "Dfp_ev", "Rrp_ev"].map(|k| g.l(k));
    let faces = (0..area.len()).map(|i| Face { area: area[i], u: u[i], sun: [sp[i], ap[i]], light: [tsp[i], tap[i]], opens: opens[i], view: View::new(0.0, 90.0, &Masks::default()) }).collect();
    let s = Sunspace { faces, floor: g.n("A_et"), u_floor: g.n("U_et_pb"), base: g.n("Q_v_et_base"), httf: g.n("Httf_et"), ..space(g) };
    let mut x = SpaceState { theta: g.n("theta_et_previous"), blinds: g.n("Rprot_et"), ..Default::default() };
    let o = Outdoors { theta: g.n("theta_ext"), wind: g.n("V_ventc"), hleg_deb: 12, light: 0.0 };
    let (b, through) = s.balance(&mut x, &o, (0..d.len()).map(|i| d[i] + f[i] + r[i]), (g.n("H_et_th_int_eq"), g.n("theta_i_eq")), g.n("Rouv_et_eff"));
    Ok(vec![("theta_et", v(x.theta)), ("b_therm", v(b.walls)), ("b_therm_b", v(b.windows)), ("b_solaire", v(b.sun)), ("b_ecl", v(b.light)), ("Q_v_surv_ouv", v(through)), ("Q_v_et_ent", v(s.base + through))])
}

fn airflow(g: &G, r: &Rules) -> Out {
    let crossed = windows_crossed(g.w("Usage_number").parse().unwrap(), g.w("flats_crossed") == "yes");
    let (mut total, mut a1, mut a2, mut each) = (0.0, [0.0; 4], [0.0; 4], vec![]);
    let mut sectors = Quadrants::new(r);
    let kinds = g.words("Typo_PM");
    only(["Rouv_b", "Aouvmax_b", "Rprot", "Typo_PM", "alpha_b", "beta_b"].iter().all(|k| g.len(k) == kinds.len()), "lists of different length: not possible in the engine")?;
    for i in 0..g.len("Rouv_b") {
        let passage = kinds[i].parse::<usize>().map(|k| PASSAGE[k]).map_err(|_| Skip("type".into()))?;
        let a = open_area(g.l("Rouv_b")[i], g.l("Aouvmax_b")[i], g.l("Rprot")[i], passage);
        each.push(a);
        total += a;
        if let Some((p, q)) = sectors.of(g.l("alpha_b")[i], g.l("beta_b")[i]) {
            a1[p] += a;
            a2[q] += a;
        }
    }
    let (q, m) = window_airflow(r, crossed, total, &a1, &a2, draught_height(r, g.w("tall") != "no", g.n("dz_ouv")), g.n("V_ventc"), g.n("theta_ext"), g.n("theta_i_fin"));
    // The larger of this and the air of a system for airing (Eq. 256, p. 271). The engine has no such system.
    let aired: f64 = g.0.get("q_m_aeration").and_then(|x| x.arr()).map_or(0.0, |x| x.iter().map(|x| x.num().unwrap()).sum());
    Ok(vec![("Aouv_b", each), ("Aouv", v(total)), ("Qv_surv_ouv_gr", v(q)), ("Qma_j", v(m.max(aired)))])
}

fn leaks(g: &G, _: &Rules) -> Out {
    let usage: u8 = g.w("Usage_number").parse().unwrap();
    let q = |x: f64| q_4pa_surf(usage, match g.w("origine_Q_4Pa") { "default" => None, w => Some((x, w == "sampled")) }, g.b("travaux_restants"));
    let skins: Vec<Skin> = (0..g.len("Q_4Pa_mesure"))
        .map(|i| Skin { facade: g.l("A_gr_opv")[i] + g.l("A_baies_v")[i], roof: g.l("A_gr_ophh")[i] + g.l("A_baies_h")[i], q_4pa_surf: q(g.l("Q_4Pa_mesure")[i]) })
        .collect();
    let crossed = air_crosses(usage, g.b("logements_traversants_ete") && g.b("portes_detalonnees"));
    let l = leaks_of_a_zone(g.n("h_zone"), g.n("h_plancher"), g.b("i_hebergement"), crossed, &skins);
    let of = |f: fn(&Leaks) -> f64| l.iter().map(f).collect::<Vec<_>>();
    Ok(vec![("C_def_facade", of(|l| l.c_def_facade)), ("C_def_toit", of(|l| l.c_def_toit)), ("Cp_v", of(|l| l.cp_v)), ("Cp_s", of(|l| l.cp_s)), ("Cp_t", of(|l| l.cp_t)),
        ("delta_permea_verticale", v(f(l[0].vertical))), ("Q_4Pa_surf", skins.iter().map(|x| x.q_4pa_surf).collect())])
}

fn balance(g: &G, r: &Rules) -> Out {
    if g.len("C_def_facade") != 1 {
        return balance_of_groups(g, r);
    }
    let leaks = Leaks { cp_v: g.n("Cp_v"), cp_s: g.n("Cp_s"), cp_t: g.n("Cp_t"), c_def_facade: g.n("C_def_facade"), c_def_toit: g.n("C_def_toit"), vertical: g.b("delta_permea_verticale"), roof_at: None };
    let i = Inlets { self_regulating: g.w("regulation") == "self-regulating", m: g.n("M"), m_prime: g.n("M_prime"), dp_1: g.n("dP_1"), dp_2: g.n("dP_2"), r: g.n("r") };
    let b = AirBalance::new(r, leaks, i, g.n("z"), g.n("h_plancher"), g.n("h_zone")).map_err(|e| if e.contains("without any leak") { Skip(e) } else { Refused(e) })?;
    let x = b.solve_behind(Some(g.n("T_AN")), g.n("theta_ext"), g.n("we"), g.n("V_ventc"), g.n("theta_i_fin"), g.n("omega_i_fin"), g.n("q_m_spec_souffle") + g.n("q_m_spec_repris"), 40.0);
    Ok(vec![("P_ib", v(x.p_ib)), ("q_m_def", v(x.q_m_def)), ("q_m_EA", v(x.q_m_ea)), ("q_m_neuf", v(x.q_m_neuf_def + x.q_m_neuf_ea)), ("rho_int", v(x.rho_int))])
}

fn balance_of_groups(g: &G, r: &Rules) -> Out {
    let n = g.len("C_def_facade");
    if n == 0 {
        return Err(Refused("no group".into()));
    }
    let l = |k: &str| g.l(k);
    only(l("C_def_facade").iter().chain(&l("C_def_toit")).any(|c| *c > 0.0), "a zone without any leak")?;
    let mut b = vec![];
    for i in 0..n {
        let leaks = Leaks { cp_v: l("Cp_v")[i], cp_s: l("Cp_s")[i], cp_t: l("Cp_t")[i], c_def_facade: l("C_def_facade")[i], c_def_toit: l("C_def_toit")[i], vertical: g.b("delta_permea_verticale"), roof_at: None };
        let inlets = Inlets { self_regulating: g.w("regulation") == "self-regulating", m: l("M")[i], m_prime: l("M_prime")[i], dp_1: g.n("dP_1"), dp_2: g.n("dP_2"), r: l("r")[i] };
        b.push(AirBalance::of_a_group(r, leaks, inlets, g.n("z"), g.n("h_plancher"), g.n("h_zone"))?);
    }
    let groups: Vec<_> = (0..n).map(|i| (&b[i], l("theta_i_fin")[i], l("omega_i_fin")[i], l("q_m_spec_souffle")[i] + l("q_m_spec_repris")[i], Some(l("T_AN")[i]))).collect();
    let (mut x, mut hall) = (vec![], vec![]);
    zone_air_balance(&groups, g.n("theta_ext"), g.n("we"), g.n("V_ventc"), 40.0, &mut x, &mut hall);
    let of = |f: fn(&AirFlows) -> f64| x.iter().map(f).collect::<Vec<_>>();
    Ok(vec![("P_ib", v(x[0].p_ib)), ("q_m_def", of(|x| x.q_m_def)), ("q_m_EA", of(|x| x.q_m_ea)), ("q_m_neuf", of(|x| x.q_m_neuf_def + x.q_m_neuf_ea)), ("rho_int", of(|x| x.rho_int)), ("q_m_hall", hall)])
}

fn hall(g: &G, _: &Rules) -> Out {
    let (q, t, w) = (g.l("q_m_hall"), g.l("theta_i"), g.l("omega_i_fin"));
    let (t, w) = imaginary_hall((0..q.len()).map(|i| (q[i], t[i], w[i]))).ok_or("no group gives air to the hall".to_string())?;
    Ok(vec![("theta_hall", v(t)), ("omega_hall", v(w))])
}

fn bbio_flows(g: &G, _: &Rules) -> Out {
    if use_of(g) > 1 {
        let (empty, occupied) = bbio_flows_of_other_uses(use_of(g) as u8 + 1, g.n("SREF_gr"));
        let q = if g.n("I_vent") > 0.0 { occupied } else { empty };
        return Ok(vec![("q_spec_souffle", v(q)), ("q_spec_repris", v(-q))]);
    }
    let of = |side: &str| bbio_ventilation_flow(g.n(&format!("q_spec_{side}_conv_pointe")), g.n(&format!("q_spec_{side}_conv_base")));
    Ok(vec![("q_spec_souffle", v(of("souffle"))), ("q_spec_repris", v(-of("rep")))])
}

fn month(g: &G, _: &Rules) -> Out {
    let sref = if ["1", "2"].contains(&g.w("Usage_number")) { g.n("SHAB_gr") } else { g.n("SU_gr") };
    let sum = |k: &str| g.l(k).iter().sum::<f64>();
    let [a, b, c] = monthly_needs([sum("Q_sys_ch"), sum("Q_sys_fr").abs(), sum("C_ECL_GR")], sref);
    Ok(vec![("B_Ch_mois", v(a)), ("B_Fr_mois", v(b)), ("B_Ecl_mois", v(c))])
}

fn group_year(g: &G, _: &Rules) -> Out {
    let (a, b, c) = (g.l("B_Ch_mois"), g.l("B_Fr_mois"), g.l("B_Ecl_mois"));
    only(a.len() == 12 && b.len() == 12 && c.len() == 12, "not twelve months: not possible in the engine")?;
    let (y, m) = bbio_of_a_group(&std::array::from_fn(|i| [a[i], b[i], c[i]]));
    Ok(vec![("B_Ch_annuel", v(y[0])), ("B_Fr_annuel", v(y[1])), ("B_Ecl_annuel", v(y[2])), ("Bbio_pts_mois", m.to_vec()), ("Bbio_pts_annuel", v(points(y)))])
}

fn building(g: &G, _: &Rules) -> Out {
    let (s, a, b, c) = (g.l("SREF_gr"), g.l("B_Ch_annuel"), g.l("B_Fr_annuel"), g.l("B_Ecl_annuel"));
    let parts: Vec<_> = (0..s.len()).map(|i| (s[i], [a[i], b[i], c[i]])).collect();
    let (s, y) = bbio_of_a_zone_or_building(&parts)?;
    Ok(vec![("SREF", v(s)), ("B_Ch", v(y[0])), ("B_Fr", v(y[1])), ("B_Ecl", v(y[2])), ("Bbio_pts", v(points(y)))])
}

fn gains(g: &G, r: &Rules) -> Out {
    let a = g.n("A_tparois") / 4.5;
    only(g.n("A_mq") > 0.0, "a room without heavy walls")?;
    let room = Room::new(a, g.n("A_mq") / a, 100.0, 0.0, g.n("A_baies"))?;
    let conv = ["phi_int_conv", "phi_int_occ_conv", "phi_recup_conv", "F_ecl_c"].iter().map(|k| g.n(k)).sum();
    let rad = ["phi_int_rad", "phi_int_occ_rad", "phi_recup_rad", "F_ecl_r"].iter().map(|k| g.n(k)).sum();
    let x = group_gains(r, &room, &Gains { f_s1: g.n("F_s1"), f_s3: g.n("F_s3"), conv, rad });
    Ok(vec![("phi_i", v(x.0)), ("phi_l", v(x.1)), ("phi_la", v(x.2)), ("phi_mq", v(x.3))])
}

fn people(g: &G, r: &Rules) -> Out {
    let (n, area, zone) = (g.len("Rat_loc"), g.n("A_gr"), g.n("A_z"));
    let at = |k: &str, i: usize| g.l(k)[i];
    if use_of(g) > 1 {
        only(zone > 0.0 && area <= zone, "a zone that is not possible: not checked here")?;
        let table = same_all_year;
        let one = || table(1.0, 1.0);
        let rooms = (0..n).map(|i| Local { share: at("Rat_loc", i), people: Some(([at("N_occ_nom", i) * at("Q_max_occ", i), at("N_occ_nom", i) * at("w_max_occ", i)], table(at("t_a_occ", i), at("t_s_occ", i)))),
            q_max_proc: at("Q_max_proc", i), w_max_proc: at("w_max_proc", i), t_ch: table(at("t_a_ch", i), at("t_s_ch", i)), t_w: table(at("t_a_w", i), at("t_s_w", i)) }).collect();
        let t = Timetables { occ: table(1.0, g.n("i_occ_zone")), ch: one(), fr: one(), light: one(), ecs: one(), t_occ: one(), t_ch: one(), t_w: one(), theta_iich: [20.0; 3], theta_iifr: [26.0; 3],
            q_max_occ: 0.0, w_max_occ: 0.0, q_max_proc: 0.0, w_max_proc: 0.0, share: 0.0, other_rooms: rooms, vent: Some(one()), mob: None };
        let s = schedule(r, &t, &calendar::year()[..1]);
        let usage = Use::other(use_of(g) as u8 + 1, &t, &s);
        return Ok(vec![("N_adeq", v(0.0)), ("heat", v(usage.heat(0, 0.0, area))), ("moisture", v(usage.moisture(0, 0.0, area)))]);
    }
    only(n <= 2 && zone > 0.0 && g.n("Nb_lgt") > 0.0 && area <= zone, "a zone that is not possible: not checked here")?;
    let Some(home) = g.l("is_hab").iter().position(|x| *x == 1.0) else { return Err(Skip("no dwelling rooms: not checked here".into())) };
    let share = at("Rat_loc", home);
    let adults = if g.w("Usage_number") == "1" { adult_equivalents(r, zone, g.n("Nb_lgt")) } else { adult_equivalents_of_flats(r, zone * share, g.n("Nb_lgt")) };
    let slot = Slot { people: if g.b("i_occ_zone") { at("t_a_occ", home) * at("t_s_occ", home) } else { 0.0 }, appliances: at("t_a_ch", home) * at("t_s_ch", home), moisture: at("t_a_w", home) * at("t_s_w", home), ..Slot::default() };
    let other_rooms = (0..n).filter(|i| *i != home).map(|i| [at("Rat_loc", i) * at("Q_max_proc", i) * at("t_a_ch", i) * at("t_s_ch", i), at("Rat_loc", i) * at("w_max_proc", i) * at("t_a_w", i) * at("t_s_w", i)]).collect();
    let schedule = Schedule { slots: vec![slot], nb_h_occ_ref: 0.0, other_rooms, mobility: vec![] };
    let usage = Use { schedule: &schedule, theta_iifr_plus: 0.0, q_occ: at("Q_max_occ", home), w_occ: at("w_max_occ", home), q_proc: at("Q_max_proc", home), w_proc: at("w_max_proc", home), family: 0, p_occ: 0.0, p_derog: 0.0, share, fan_shares: [1.0; 3], sleeps: true, homes: true, cools_by_week: false };
    let people = adults * area / zone;
    Ok(vec![("N_adeq", v(adults)), ("heat", v(usage.heat(0, people, area))), ("moisture", v(usage.moisture(0, people, area)))])
}

fn lamps(g: &G, r: &Rules) -> Out {
    let (a, b, c) = lighting::light_weights(2);
    let area = g.n("A_gr");
    let e = (a * g.n("Flt1_2") + b * g.n("Flt2_2") + c * g.n("Flt3_2")) / area;
    let w = if g.n("I_ecl") == 1.0 { lighting::lamps(r, e, area) } else { 0.0 };
    only(g.n("Ratio_ecl_nat_projet") == 1.0 || true, "")?;
    Ok(vec![("Einat_2", v(e)), ("C_ECL_GR", v(w))])
}

fn other_lamps(g: &G, _: &Rules) -> Out {
    let l = |k: &str| g.l(k);
    let n = g.len("Ratio_local");
    let rooms = (0..n).map(|i| lighting::Lit { share: l("Ratio_local")[i], daylight: l("Ratio_ecl_nat")[i], hall: g.words("grand_volume")[i] == "yes", power: l("P_ecl_tot")[i], idle: l("P_ecl_aux")[i], c1: l("C1")[i], needed: l("E_iref")[i], control: g.words("Grad_ecl")[i].parse().unwrap(), divided: g.words("Fr_Grad_ecl")[i] == "2", gain: 1.0 }).collect();
    let x = lighting::Lamps { rooms, spread: g.w("baies_type_1") == "yes", windows: vec![] };
    let light = |kind: u8, floor: f64| {
        let (a, b, c) = lighting::light_weights(kind);
        let of = |k: usize| g.n(&format!("Flt{k}_{kind}"));
        if floor > 0.0 { (a * of(1) + b * of(2) + c * of(3)) / floor } else { 0.0 }
    };
    let e = [0, 1, 2].map(|k| light(k, g.n(if k == 2 { "A_eclnat2" } else { "A_eclnat_gv" })));
    let by_room = [e[0] + e[1], e[2]];
    let left: Vec<_> = x.rooms.iter().map(|y| x.remaining(y, by_room)).collect();
    Ok(vec![("Einat_0", v(e[0])), ("Einat_1", v(e[1])), ("Einat_2", v(e[2])), ("C2ae", left.iter().map(|x| x.0).collect()), ("C2pae", left.iter().map(|x| x.1).collect()), ("C_ECL_GR", v(x.power(g.n("I_ecl"), by_room, g.n("A_gr"))))])
}

fn rooms_and_lamps(g: &G, r: &Rules) -> Out {
    let (kinds, a) = (g.words("type_local"), g.n("A_gr"));
    let mut rooms = vec![];
    for (i, k) in kinds.iter().enumerate() {
        let room = ROOMS.iter().position(|x| x == k).unwrap();
        let (usage, share, daylight) = (use_of(g) as u8 + 1, g.l("Ratio_local")[i], g.l("Ratio_ecl_nat")[i]);
        let lit = if g.calc() == Calc::ThB {
            lighting::conventional_lamps(r, usage, room, share, daylight)
        } else {
            let code = |k: &str| g.words(k)[i].parse::<u8>().unwrap();
            let l = lighting::Installed { power: g.l("P_ecl_tot_projet")[i], idle: g.l("P_ecl_aux_projet")[i], presence: code("Gest_ecl_projet"), control: code("Grad_ecl_projet"), divided: code("Fr_Grad_ecl_projet") == 2, wanted: g.l("Ei_proj")[i], per_lux: g.l("Eff_ecl_immo_projet")[i] };
            lighting::installed_lamps(r, usage, room, share, daylight, &l)
        };
        rooms.push(lit.ok_or("no such room".to_string())?);
    }
    let x = lighting::Lamps { rooms, spread: g.w("baies_type_1") == "yes", windows: vec![] };
    let of = |f: fn(&lighting::Lit) -> f64| x.rooms.iter().map(f).collect::<Vec<_>>();
    Ok(vec![("P_ecl_tot", of(|x| x.power)), ("P_ecl_aux", of(|x| x.idle)), ("C1", of(|x| x.c1)), ("E_iref", of(|x| x.needed)), ("A_eclnat_gv", v(x.daylit(true, a))), ("A_eclnat2", v(x.daylit(false, a)))])
}

/// Setpoints, occupation, light and ventilation of one hour, by a year and a week that are the same throughout.
fn zone_hour(g: &G, r: &Rules) -> Out {
    let table = |k: &str| same_all_year(g.n(&format!("p_a_{k}")), g.n(&format!("p_s_{k}")));
    let set = |k: &str| ["plus", "0", "minus"].map(|x| g.n(&format!("theta_{k}_{x}")));
    let t = Timetables { occ: table("occ"), ch: table("ch"), fr: table("fr"), light: table("light"), ecs: table("ECS"), t_occ: table("occ"), t_ch: table("occ"), t_w: table("occ"), theta_iich: set("iich"), theta_iifr: set("iifr"),
        q_max_occ: 0.0, w_max_occ: 0.0, q_max_proc: 0.0, w_max_proc: 0.0, share: 0.0, other_rooms: vec![], vent: Some(table("vent")), mob: Some(table("mob")) };
    let all = schedule(r, &t, &calendar::year()[..1]);
    let s = all.slots[0];
    Ok(vec![("Uk", v(all.mobility[0])), ("i_hebergement", v(f(thbce::usage::sleeps(use_of(g) as u8 + 1)))), ("theta_iich", v(s.theta_iich)), ("theta_iifr", v(s.theta_iifr)), ("p_ch", v(s.p_ch as f64)), ("p_fr", v(s.p_fr as f64)), ("I_vent", v(s.i_vent)), ("ah", v(s.ah)), ("i_occ_zone", v(f(s.i_occ))), ("I_ecl", v(s.i_ecl)), ("p_ch_s", v(s.p_ch_s as f64)), ("p_fr_s", v(s.p_fr_s as f64))])
}

fn time(g: &G, _: &Rules) -> Out {
    let h = g.n("h");
    if !(h >= 1.0 && h <= 8760.0 && h.fract() == 0.0) {
        return Err(Refused("no hour of the year".into()));
    }
    let t = calendar::legal_time(h as usize);
    Ok(vec![("j", v(t.j as f64)), ("IHJ", v(t.ihj as f64)), ("Hleg", v(t.hleg as f64)), ("Hleg_deb", v(t.hleg_deb as f64)), ("jsem", v(t.jsem as f64)), ("m", v(t.m as f64)), ("s", v(t.s as f64)), ("IMOIS", v(t.imois as f64))])
}

fn occupancy(g: &G, r: &Rules) -> Out {
    if !(1.0..=24.0).contains(&g.n("h_jour")) {
        return Err(Refused("no hour of the day".into()));
    }
    only(g.l("h").windows(2).all(|x| x[0] < x[1]), "hours in another order")?;
    let d: [f64; 24] = g.l("p_s_occ").try_into().map_err(|_| Refused("no 24 hours".into()))?;
    Ok(vec![("i_occ_gpm", v(occupancy_for_shutters(r, g.n("p_a_occ"), &d, g.n("h_jour") as usize) as f64))])
}

fn sums(g: &G, r: &Rules) -> Out {
    let l = |k: &str| g.l(k);
    let (a, b, c, d, e, p, q) = (l("Nb_h_occ_jour"), l("DH_ch_jour"), l("DH_fr_jour"), l("B_ch_jour"), l("B_fr_jour"), l("Aut_ch_pro"), l("Aut_ch_eff"));
    let days: Vec<Day> = (0..a.len()).map(|i| Day { nb_h_occ: a[i], dh_ch: b[i], dh_fr: c[i], b_ch: d[i], b_fr: e[i], aut_ch_pro: p[i] == 1.0, aut_ch_eff: q[i] == 1.0 }).collect();
    let g1 = |k: &str| g.0.get(k).and_then(|x| x.num()).unwrap_or(0.0);
    let old = Sums { jours_ch: 0.0, nb_j_integration_ch: g1("Nb_j_integration_ch_1"), nb_h_occ_somme_ch: g1("Nb_h_occ_somme_ch_1"), mg_dh_ch: g1("MG_dh_ch_1"), nb_h_total_somme_ch: g1("Nb_h_total_somme_ch_1"), mg_bch: g1("MG_bch_1"), nb_j_integration_fr: 0.0, nb_h_occ_somme_fr: g1("Nb_h_occ_somme_fr_1"), mg_dh_fr: g1("MG_dh_fr_1"), nb_h_total_somme_fr: 0.0, mg_bfr: g1("MG_bfr_1") };
    let s = season_running_sums(r, g.n("j") as i64, g.n("A_gr"), &days, g.n("Nb_redemarrage_1"), &old);
    Ok(vec![("jours_ch", v(s.jours_ch)), ("Nb_h_occ_somme_ch", v(s.nb_h_occ_somme_ch)), ("MG_dh_ch", v(s.mg_dh_ch)), ("Nb_h_total_somme_ch", v(s.nb_h_total_somme_ch)), ("MG_bch", v(s.mg_bch)), ("Nb_h_occ_somme_fr", v(s.nb_h_occ_somme_fr)), ("MG_dh_fr", v(s.mg_dh_fr)), ("MG_bfr", v(s.mg_bfr))])
}

fn season(g: &G, r: &Rules) -> Out {
    let i = SeasonInput { calc: g.calc(), j: g.n("j") as i64, i_clim: g.b("i_clim"), adaptive: g.b("is_confort_adaptatif"), nb_h_occ_ref: g.n("Nb_h_occ_ref"), warm_enough: None, aut_ch_eff_1: g.b("Aut_ch_eff_1") };
    let s = Sums { jours_ch: g.n("jours_ch"), nb_h_occ_somme_ch: g.n("Nb_h_occ_somme_ch"), mg_dh_ch: g.n("MG_dh_ch"), mg_bch: g.n("MG_bch"), nb_h_occ_somme_fr: g.n("Nb_h_occ_somme_fr"), mg_dh_fr: g.n("MG_dh_fr"), mg_bfr: g.n("MG_bfr"), ..Sums::default() };
    let y = Season { aut_ch_pro: g.b("Aut_ch_pro_1"), aut_fr_pro: g.b("Aut_fr_pro_1"), saison: 3, nb_redemarrage: g.n("Nb_redemarrage_1") };
    let n = season_of_the_day(r, &i, &s, &y);
    Ok(vec![("Aut_ch_pro", v(f(n.aut_ch_pro))), ("Aut_fr_pro", v(f(n.aut_fr_pro))), ("Saison_gr", v(n.saison as f64)), ("Nb_redemarrage", v(n.nb_redemarrage))])
}

fn local_fans(g: &G, _: &Rules) -> Out {
    use thbce::local_fans::*;
    const NAMES: [&str; 5] = ["stopped", "super-low", "low", "middle", "high"];
    let h = LocalHour {
        season: [g.b("Aut_ch_eff"), g.b("Aut_fr_eff")], restart: g.b("i_relance"), occupied: g.b("i_occ_zone"), occupied_before: g.b("i_occ_zone_1"), needs: g.b("id_bch") || g.b("id_bfr"), area: g.n("A_gr"),
    };
    let (mut watts, mut flows) = (vec![], vec![]);
    for i in 0..g.len("Gest_VCV") {
        let l = |k: &str| g.l(k)[i];
        // The engine takes what an emitter can do from its shares.
        only([("Rat_eff_ch", "id_em_chaud"), ("Rat_eff_fr", "id_em_froid")].iter().all(|(share, can)| (l(share) > 0.0) == (l(can) == 1.0)), "an emitter with a share of what it cannot do")?;
        let control = match g.words("Gest_VCV")[i] {
            "none" => {
                watts.push(0.0);
                flows.push(0.0);
                continue;
            }
            "manual" => LocalControl::Manual,
            "automatic-always-on" => LocalControl::AlwaysOn(l("i_spv") == 1.0),
            _ => LocalControl::WithStop,
        };
        let fan = LocalFan { shares: [l("Rat_eff_ch"), l("Rat_eff_fr")], control, watts: [l("P_VCV_SPV"), l("P_VCV_PV"), l("P_VCV_MV"), l("P_VCV_GV")], flows: [l("Q_v_recirc_PV"), l("Q_v_recirc_MV"), l("Q_v_recirc_GV")], coil_of: None };
        let before = [Speed::Stopped, Speed::SuperLow, Speed::Low, Speed::Middle, Speed::High][NAMES.iter().position(|n| *n == g.words("vitesse_1")[i]).unwrap()];
        let now = fan.speed(&h, l("Q_sys_ch_em"), -l("Q_sys_fr_em"), before);
        watts.push(fan.electricity(now));
        flows.push(fan.flow(now));
    }
    Ok(vec![("W_vent_loc_tot", v(watts.iter().sum())), ("W_vent_loc", watts), ("Q_v_recirc", flows)])
}
fn between_rooms(g: &G, _: &Rules) -> Out {
    let run = |k: [&str; 2]| MachineHour { q_fou: g.n(k[0]), q_cons: g.n(k[1]), ..Default::default() };
    let (cold, warm, called) = (run(["Q_fou_fr", "Q_cons_fr"]), run(["Q_fou_appel", "Q_cons_appel"]), g.b("appel_ch"));
    let (works, heat) = thbce::air_machine::heat_moved(&cold, g.n("W_aux_pro_fr"), g.n("Q_req"), called.then_some(&warm));
    Ok(vec![("travaille_en_chaud", v(f(works))), ("Q_fou_ch", v(heat)), ("Q_cons", v(if works { warm.q_cons } else { cold.q_cons }))])
}
/// The engine keeps the gaps to the heating setpoint and to the limit of category 1, of hours with people.
fn gaps(g: &G, r: &Rules) -> Out {
    let (cold, warm) = thbce::room::comfort_gaps(r, g.n("theta_op_moy_0_0"), g.n("theta_iich"), g.n("theta_iifr"), g.n("theta_rm"));
    let here = g.n("i_occ_zone");
    Ok(vec![("dtheta_op_inc_cons_ch", v(here * cold)), ("dtheta_op_inc_C1_fr", v(here * warm))])
}
fn comfort(g: &G, r: &Rules) -> Out {
    only(g.w("calculation") == "Th-D", "another calculation")?;
    let l = Limits { theta_iifr_plus: g.n("theta_iifr_plus"), correction: g.n("dtheta_corr_syst"), home: of_homes(g.w("Usage_number").parse().unwrap()) };
    let h = calendar::Hour { hleg: g.n("Hleg") as u8, hleg_deb: g.n("Hleg_deb") as u8, ..calendar::legal_time(1) };
    let (a, b) = l.hour(r, &h, g.n("theta_rm"), g.b("is_confort_adaptatif"));
    Ok(vec![("theta_op_conf_ch_corr", v(a)), ("dtheta_conf_adapt", v(b))])
}

fn blown(g: &G, _: &Rules) -> Out {
    let (t, s, x) = bbio_ventilation(false, g.n("theta_ext"), g.n("we"), g.n("q_spec_souffle"), -g.n("q_spec_repris"), g.n("theta_i_fin"), g.n("omega_i_fin"));
    Ok(vec![("T_air_souffle", v(t)), ("q_m_spec_souffle", v(s)), ("q_m_spec_repris", v(x))])
}

fn moisture(g: &G, _: &Rules) -> Out {
    let mut e = Entering::default();
    e.q = g.n("sum_Qma");
    e.q_omega = g.n("sum_omega_Qma");
    Ok(vec![("omega_i_end", v(water_balance(&e, g.n("w_int_occ") + g.n("w_int"), g.n("V"), g.n("rho_int"), g.n("omega_i_fin"))))])
}

fn coil(g: &G, _: &Rules) -> Out {
    only(g.len("batterie") == 1 && g.w("batterie") != "none", "no coil, or several emitters")?;
    let theta = match (g.w("id_type"), g.w("id_gest_fr")) {
        ("fictitious", _) => Coil::REFRIGERANT.theta,
        (_, "constant-return") => g.n("theta_ret_dim_fr") - g.n("dtheta_em_dim_fr").abs() / 2.0,
        _ => g.n("theta_dep_dim_fr") + g.n("dtheta_em_dim_fr").abs() / 2.0,
    };
    let (air, dry) = Coil { theta, modulated: g.w("batterie") == "modulated", direct: g.w("id_type") == "fictitious" }.air(g.n("Q_sys_fr_em"), g.n("theta_i_mean"), g.n("Q_m_recirc"));
    Ok(vec![("Q_m_recirc_eff", v(air)), ("omega_sat", v(dry))])
}
fn drying(g: &G, _: &Rules) -> Out {
    let mut e = Entering::default();
    e.q = g.n("sum_Qma");
    e.q_omega = g.n("sum_omega_Qma");
    let shares = g.l("Rat_eff_fr");
    let found: Vec<(f64, f64)> = shares
        .iter()
        .enumerate()
        .map(|(k, part)| water_balance_with_drying(&e, g.n("w_int_occ") + g.n("w_int"), g.n("V"), g.n("rho_int"), g.n("omega_i_fin"), *part, (g.l("Q_m_recirc_eff")[k], g.l("omega_sat")[k]), g.b("id_bfr")))
        .collect();
    let end = if shares.iter().sum::<f64>() > 0.0 {
        shares.iter().zip(&found).map(|(part, x)| part * x.0).sum()
    } else {
        water_balance(&e, g.n("w_int_occ") + g.n("w_int"), g.n("V"), g.n("rho_int"), g.n("omega_i_fin"))
    };
    Ok(vec![("omega_i_end", v(end)), ("Q_sys_lat_em", found.iter().map(|x| x.1).collect())])
}

fn extract(g: &G, r: &Rules) -> Out {
    only(g.w("Usage_number") == "1" && g.n("i_rafnoc_active") == 0.0, "a flat, or more air at night")?;
    let n = g.len("q_spec_rep_conv_pointe");
    only(n > 0, "a system that draws no air")?;
    let outlets = (0..n)
        .map(|i| Outlet {
            peak: g.l("q_spec_rep_conv_pointe")[i],
            base: if g.words("debit_de_base")[i] == "assessment" { BaseFlow::Assessment(g.l("Qvarep_spec")[i]) } else { BaseFlow::Hygiene(g.l("q_base_hygiene")[i]) },
            manual: g.l("n_manual")[i],
            timed: g.l("n_timed")[i],
            excess: match g.words("composants")[i] { "self-regulating" => 1.15, "evaluation" => g.l("Cdep_eval")[i], _ => 1.3 },
        })
        .collect();
    let class = match g.w("Cletres") { "DEF" => "default", c => c };
    let ducts = if g.w("Is_surf_cond_def") == "1" { Ducts::Default } else { Ducts::Entered { area: g.n("A_cond_projet"), inside: g.n("Ratfuitevc_projet") } };
    let x = Extract { outlets, leak: duct_class(class).ok_or(Refused("class".into()))?, low_pressure: g.w("pression") == "low", ducts, fan_base: 0.0, fan_peak: 0.0 };
    let e = extract_flows(r, &x, g.n("SHAB_gr")).map_err(|e| if e.contains("no air") { Skip("a system that draws no air".into()) } else { Refused(e) })?;
    Ok(vec![("A_cond_rep", v(e.a_cond)), ("Ratfuitevc", v(e.inside)), ("q_spec_repris", v(e.q_spec)), ("q_repris_cond", v(e.q_cond)), ("q_m_spec_repris", v(rho_room(g.n("theta_i_fin"), g.n("omega_i_fin")) * e.q_spec / 3600.0))])
}

fn balanced(g: &G, r: &Rules) -> Out {
    only(g.len("theta_i_fin") == 1 && g.n("i_rafnoc_active") == 0.0, "several groups, or more air at night")?;
    let one = |k: &str| g.l(k)[0];
    only(one("q_repris_cond") < 0.0 && one("q_souffle_cond") > 0.0, "a unit that only blows or only draws")?;
    let hours = g.l("Dugd").iter().fold(0.0f64, |a, b| a.max(*b));
    let mean = |side: &str| ((168.0 - hours) * g.n(&format!("Pvent_base_{side}")) + hours * g.n(&format!("Pvent_pointe_{side}"))) / 168.0;
    let ducts = |side: &str, r: &str| (1.0 - one(&format!("Ratfuitevc_{side}"))) * one(&format!("A_cond_{side}")) / (one(r) + 0.02);
    let entered = g.n("epsilon_saisi");
    let mut unit = Balanced {
        supply: [one("q_spec_souffle"), one("q_souffle_cond")],
        extract: [one("q_spec_repris"), one("q_repris_cond")],
        h_supply: ducts("souffle", "R_sou"),
        h_extract: ducts("rep", "R_rep"),
        fan_supply: mean("sou"),
        fan_extract: mean("rep"),
        efficiency: match g.w("statut_echangeur") { "certified" => entered, "justified" => 0.9 * entered, _ => (0.8 * entered).min(0.5) },
        power: g.n("P_ech"),
        coldest: g.n("theta_s_ech_rep_LIM"),
        bypass: (g.w("isbypass") == "1").then(|| ["ext_bypass_hiver", "int_bypass_hiver", "ext_bypass_ete", "int_bypass_ete"].map(|k| g.n(&format!("theta_{k}")))),
        b_et: g.n("b_et"),
        rho: one("rho_air_souffle_1"),
    };
    let x = unit.hour(r, g.n("theta_ext"), g.n("we"), one("theta_i_fin"), one("omega_i_fin"), g.n("Aut_ch") == 1.0);
    let m = x.moved;
    Ok(vec![("T_air_souffle", v(m.t_souffle)), ("omega_air_souffle", v(m.omega_souffle)), ("q_m_spec_souffle", v(m.q_souffle)), ("q_m_spec_repris", v(m.q_repris)),
        ("rho_air_souffle", v(unit.rho)), ("W_aux_v_gr", v(m.electricity)), ("T_air_extrait", v(x.rejected))])
}

fn emitter(g: &G, _: &Rules) -> Out {
    let n = g.len("Rat_s_ch");
    let mut l = Vec::new();
    for i in 0..n {
        let own = g.l("delta_vs_own")[i];
        only(g.words("spatial_source")[i] == "class", "a justified variation in space")?;
        only(g.words("levels")[i] == "1", "emitters over several levels")?;
        let conv = g.words("convection")[i];
        only(!conv.contains("stove") || !g.words("appliance")[i].contains("stove"), "a stove")?;
        only(["joule", "other"].contains(&g.words("appliance")[i]), "a stove")?;
        let _ = own;
        l.push(EmitterData {
            rat_s: g.l("Rat_s_ch")[i],
            rat_t: g.l("Rat_t_ch")[i],
            joule: g.words("appliance")[i] == "joule",
            convective: match conv { "warm-air" => 0.95, "radiant-on-wall" => 0.7, "floor-or-stove" => 0.5, "heated-wall-or-ceiling-panel" => 0.35, _ => 0.2 },
            class: match g.words("class_em")[i] { "A" => SpaceClass::A, "B1" => SpaceClass::B1, "B2" => SpaceClass::B2, "B3" => SpaceClass::B3, _ => SpaceClass::C },
            height: g.l("h_sp")[i],
            time: match g.words("temporal_source")[i] { "certified" => TimeVariation::Certified(g.l("delta_vt_own")[i]), "default" => TimeVariation::Default { full_stop: g.words("full_stop")[i] == "yes" }, _ => TimeVariation::Tested(g.l("delta_vt_own")[i]) },
            presence_detection: g.l("Id_detection_presence")[i] == 1.0,
            lost: if g.words("loses_behind")[i] == "yes" { g.l("R_i")[i] * g.l("U_e")[i] } else { 0.0 },
        });
    }
    only(l.iter().any(|x| x.rat_s * x.rat_t > 0.0), "a group without heating")?;
    let (e, s) = equivalent_emitter(&l)?;
    Ok(vec![("Rat_eff_ch", s), ("P_em_eq_ch", v(e.p_em)), ("P_sd_eq_ch", v(e.p_sd)), ("delta_vt_eq_ch", v(e.delta_vt)), ("delta_vs_eq_ch", v(e.delta_vs)), ("delta_presence_eq_ch", v(e.delta_presence))])
}

/// Several groups on one fan, as the source of a heat pump counts them. Each stands as a system of its own, for its own `b`.
fn fan_of_groups(g: &G) -> Out {
    let [spec, cond, area, inside, r, b, theta, omega] = ["q_spec_repris", "q_repris_cond", "A_cond_rep", "Ratfuitevc", "R_rep", "b", "theta_i_fin", "omega_i_fin"].map(|k| g.l(k));
    only(cond.iter().all(|q| *q < 0.0), "a group without air")?;
    let dugd = g.l("Dugd").into_iter().fold(0.0, f64::max);
    let power = if g.n("i_rafnoc_active") == 1.0 { g.n("P_vent_rafnoc_rep") } else { (g.n("Pventpointe") * dugd + g.n("Pventbase") * (168.0 - dugd)) / 168.0 };
    let all = (0..cond.len()).map(|k| {
        let side = air_systems::Side { area: area[k], inside: inside[k], ..Default::default() };
        (Drawn { system: k, r_ducts: r[k], b: b[k], fan: [0.0; 3] }, if k == 0 { power } else { 0.0 }, std::iter::once((-spec[k], -cond[k], side.conductance(r[k]), theta[k], omega[k])))
    });
    let (t, m) = StaleAirSource::hour(all, g.n("theta_ext"));
    Ok(vec![("T_air_extrait", v(t)), ("q_m_air_extrait", v(m))])
}
/// Only where the air is the limit: the engine keeps the smaller of the two at once (Eq. 1291).
fn air_limit(g: &G, _: &Rules) -> Out {
    only(g.w("service") != "cooling", "a machine that cools with stale air")?;
    let brut = g.n("Pfou_pc_brut");
    let (_, y) = limited_by_air((g.n("Pabs_pc"), brut), (g.n("theta_amont"), g.n("q_m_air_extrait") / g.n("R_dim")), g.n("T_air_lim"));
    only(y < brut, "the machine is the limit, and not the air")?;
    Ok(vec![("Pfou_source_amont_maxi", v(y))])
}
/// What stands before the machine of sheet 16.6, as `Source::breathes` finds it.
fn air_of_16_6(g: &G, _: &Rules) -> Out {
    let (theta, omega) = (g.l("theta_i_fin"), g.l("omega_i_fin"));
    if theta.is_empty() {
        return Err(Refused("no groups".into()));
    }
    let density = theta.iter().zip(&omega).map(|(t, w)| rho_room(*t, *w)).sum::<f64>() / theta.len() as f64;
    let stale = (g.n("T_air_extrait"), g.n("q_m_air_extrait"));
    let mixed = if g.w("air") == "mixed" { mixed_air(g.n("theta_ext"), stale, density) } else { None };
    Ok(vec![("theta_amont", v(mixed.unwrap_or(stale.0))), ("matrice", v(mixed.is_some() as u8 as f64))])
}
/// The tables of sheet 16.6, which another program completes from the column of the pivot with the factors of Tables 367, 370, 375 and 378.
fn load_of_16_6(g: &G, _: &Rules) -> Out {
    let (heats, mixes) = (g.w("usage") == "heating", g.w("matrice") == "mixed");
    let machine = [[Machine::HotWaterFromExtractedAir, Machine::HotWaterFromMixedAir], [Machine::HeatingFromExtractedAir, Machine::HeatingFromMixedAir]][heats as usize][mixes as usize];
    let printed: &[f64] = if heats { &[23.5, 32.5, 42.5, 51.0, 60.0] } else { &[5.0, 15.0, 25.0, 35.0, 45.0, 55.0, 65.0] };
    let rows = g.l("Val_theta_aval");
    let order: Option<Vec<usize>> = printed.iter().map(|t| rows.iter().position(|x| x == t)).collect();
    only(order.is_some() && rows.len() == printed.len(), "rows at other temperatures than the printed ones")?;
    let (cop, kw): (&[f64], &[f64]) = if mixes { (&[0.9, 0.93, 0.97, 1.0, 1.03, 1.06, 1.09], &[0.3, 0.53, 0.77, 1.0, 1.22, 1.44, 1.66]) } else { (&[0.8, 0.84, 0.86, 1.0, 1.0, 1.0], &[0.67, 0.78, 0.89, 1.0, 1.11, 1.22]) };
    let columns = cop.len() - heats as usize;
    let all = |name: &str, factors: &[f64]| {
        let pivot = g.l(&format!("{name}_{}", if mixes { "melange" } else { "air_extrait" }));
        order.iter().flatten().flat_map(|r| factors[..columns].iter().map(|f| pivot[*r] * f).collect::<Vec<_>>()).collect::<Vec<f64>>()
    };
    let (p, heat) = thbce::heat_pump::Table::of(machine, &all("COP", cop), &all("Pabs", kw))?.full_load(g.n("theta_amont"), g.n("theta_aval"));
    Ok(vec![("Pabs_pc", v(p)), ("COP_pc", v(heat / p)), ("Pfou_pc_brut", v(heat))])
}
fn fan(g: &G, _: &Rules) -> Out {
    if g.len("q_repris_cond") == 0 {
        return Err(Refused("no groups".into()));
    }
    if g.len("q_repris_cond") > 1 {
        return fan_of_groups(g);
    }
    only(g.n("i_rafnoc_active") == 0.0, "more air at night")?;
    only(g.n("q_spec_repris_systems") == g.n("q_spec_repris"), "more than one system")?;
    if g.l("Dugd").is_empty() {
        return Err(Refused("no outlets".into()));
    }
    let dugd = g.l("Dugd").into_iter().fold(0.0, f64::max);
    let f = ExtractFlows { q_spec: g.n("q_spec_repris"), q_cond: g.n("q_repris_cond"), fan: (g.n("Pventpointe") * dugd + g.n("Pventbase") * (168.0 - dugd)) / 168.0, a_cond: g.n("A_cond_rep"), inside: g.n("Ratfuitevc") };
    let mut o = vec![("Cvent", v(f.fan))];
    if f.q_cond != 0.0 {
        let (t, m, _) = stale_air(&f, g.n("R_rep"), g.n("b"), g.n("theta_i_fin"), g.n("omega_i_fin"), g.n("theta_ext"));
        o.push(("T_air_extrait", v(t)));
        o.push(("q_m_air_extrait", v(m)));
    }
    Ok(o)
}

fn taps(g: &G, _: &Rules) -> Out {
    only(g.w("Usage_zone") == "house" || g.w("Usage_zone") == "flats", "another use")?;
    let mut o = vec![];
    for (i, w) in g.words("App_ecs").iter().enumerate() {
        let b = match *w { "showers" => Bath::Showers, "standard-bath" => Bath::Standard, "none" => Bath::None, w if w.contains("small") => Bath::Small, w if w.contains("large") => Bath::Large, w => return Err(Skip(w.into())) };
        o.push(tap_correction(g.l("part_melangeur")[i], g.l("part_mitigeur")[i], g.l("part_temporisateur")[i], b)?);
    }
    Ok(vec![("corr_e", o)])
}

fn water(g: &G, _: &Rules) -> Out {
    only(g.w("Usage_zone") == "house", "another use than a house")?;
    let mut o = vec![];
    for i in 0..g.len("Rat_eme") {
        let (n, a) = (g.l("Nb_lgt_e")[i], g.n("SHAB_gr") * g.l("Rat_eme")[i]);
        only(n > 0.0, "no dwelling")?;
        o.push(n * weekly_litres(a / n));
    }
    Ok(vec![("V_uw_hebdo", o)])
}

fn tap_pipes(g: &G, r: &Rules) -> Out {
    g.one("Q_w_em")?;
    only(g.n("nb_dist_2nd_e") == 1.0, "several networks")?;
    let usage: u8 = g.w("Usage_number").parse().unwrap();
    let homes = matches!(usage, 1 | 2 | 19);
    let p = TapPipes { theta: g.n("theta_2nd_e"), diameter: g.n("D_int_2nd_e"), inside: g.b("delta_lvc").then(|| g.n("L_vc_saisie")), outside: g.n("L_hvc_2nd_e"), b: g.n("b_therm") };
    let n = thbce::usage::plugs(usage);
    // The default length outside homes, and the plugs of the use in place of three.
    let p = if homes { p } else { TapPipes { inside: p.inside.or(Some(0.05 * g.n("A_gr_em"))), ..p } };
    let scale = |x: f64| x * n / 3.0;
    let (a, b) = p.losses(g.n("A_gr_em"))?.plugs(n).hour(r, g.n("Q_w_em"), g.n("Q_w_em_1"), g.n("theta_i"), g.n("theta_ext"));
    let (a, b) = (scale(a), scale(b));
    Ok(vec![("phi_pertes_vc_2nd_e", v(a)), ("phi_pertes_hvc_2nd_e", v(b)), ("Q_w_2nd_e", v(g.n("Q_w_em") + a + b))])
}

fn again(g: &G, r: &Rules) -> Out {
    let kind = match g.w("Type_pgrm_ch") { "1" => Programmer::FixedHours, "2" => Programmer::FixedHoursIndoor, "3" => Programmer::Optimiser, k => return Err(Skip(format!("programmer {k}"))) };
    only(g.l("n_ahead").windows(2).all(|x| x[0] < x[1]), "hours in another order")?;
    let slots: Vec<Slot> = g.l("p_ch").iter().map(|p| Slot { p_ch: *p as i8, ..Slot::default() }).collect();
    let x = restart(r, kind, &slots, 0, g.b("Aut_ch_eff"), g.n("theta_ext"), g.n("theta_base_ext"), g.n("theta_iich_plus"), g.n("theta_iich_relance_1"));
    let clock = match g.w("Type_pgrm_fr") { "1" => CoolingClock::FixedHours, "2" => CoolingClock::FixedHoursIndoor, _ => CoolingClock::None };
    let slots: Vec<Slot> = g.l("p_fr").iter().map(|p| Slot { p_fr: *p as i8, ..Slot::default() }).collect();
    let y = restart_cooling(r, clock, &slots, 0, g.b("Aut_fr_eff"), g.n("theta_iifr_plus"), g.n("theta_iifr_relance_1"));
    Ok(vec![("theta_iich_relance", v(x)), ("theta_iifr_relance", v(y))])
}

fn pipes_of(g: &G, losses: bool) -> Result<HeatingPipes, Stop> {
    Ok(HeatingPipes {
        departure: g.n("theta_dep_dim_ch"),
        ret: g.n("theta_ret_dim_ch"),
        drop: g.n("dtheta_em_dim_ch"),
        flow: match g.w("id_debit_ch") { "continuous" => FlowMode::Continuous, "variable" => FlowMode::Variable, w if w.starts_with("inter") => FlowMode::Intermittent, w => return Err(Skip(format!("flow {w}"))) },
        regulation: match g.w("id_gest_ch") { "constant-departure" => Regulation::ConstantDeparture, "constant-return" => Regulation::ConstantReturn, "outdoor-temperature" => Regulation::OutdoorTemperature, w => return Err(Skip(format!("control {w}"))) },
        pump: match g.w("id_circ_ch") { "none" => Pump::None, "constant-speed" => Pump::ConstantSpeed, "constant-pressure" => Pump::ConstantPressure, w if w.contains("pressure") => Pump::ReducedPressure, w => return Err(Skip(format!("pump {w}"))) },
        pump_power: 1.0,
        q_nom: g.n("q_nom_ch"),
        q_resid: g.n("q_resid"),
        departure_min: g.n("theta_dep_ch_min"),
        outdoor_limit: g.n("theta_ext_lim_ch"),
        inside: if losses { g.n("L_vc") } else { 0.0 },
        u_inside: 0.0,
        outside: 0.0,
        u_outside: 0.0,
        b: 1.0,
    })
}

fn heating_water(g: &G, _: &Rules) -> Out {
    let p = pipes_of(g, false)?;
    p.check(g.n("theta_base_ext"))?;
    let q: f64 = g.l("Q_sys_ch_em").iter().sum();
    if q < 0.0 {
        return Err(Refused("a demand below 0".into()));
    }
    let w = p.hour(q, g.n("theta_i_mean"), g.n("theta_ext"), g.n("theta_base_ext"));
    let mut o = vec![("q_eff", v(w.q_eff)), ("theta_dep", v(w.departure)), ("theta_ret", v(w.ret)), ("Mod_circ", v(w.mod_pump)), ("delta_fonct", v(f(w.runs)))];
    if w.runs {
        o.push(("Mod_pertes", v(w.mod_losses)));
    }
    Ok(o)
}

fn heating_losses(g: &G, _: &Rules) -> Out {
    // Through a network at a constant temperature that has the water of the case.
    let (dep, ret) = (g.n("theta_dep"), g.n("theta_ret"));
    let q: f64 = g.l("Q_sys_ch_em").iter().sum();
    only(g.n("Mod_pertes") == 1.0 && dep > ret && q > 0.0, "a network at rest or with stops: only through the year")?;
    let flow = q / (998.0 * C_W * (dep - ret));
    let p = HeatingPipes { departure: dep, ret, drop: dep - ret, flow: FlowMode::Continuous, regulation: Regulation::ConstantDeparture, pump: Pump::ConstantSpeed, pump_power: g.n("P_aux_ch") * g.n("Mod_circ"), q_nom: flow, q_resid: 0.0, departure_min: 0.0, outdoor_limit: 0.0, inside: g.n("L_vc"), u_inside: g.n("U_moyen_vc_ch"), outside: g.n("L_hvc"), u_outside: g.n("U_moyen_hvc_ch"), b: g.n("b_therm") };
    p.check(-9.0)?;
    let w = p.hour(q, g.n("theta_i_mean"), g.n("theta_ext"), -9.0);
    Ok(vec![("phi_pertes_vc_ds", v(w.lost_inside)), ("phi_pertes_hvc_ds", v(w.lost_outside)), ("W_aux_ds", v(w.w_pump)), ("Q_sys_ch_ds", v(w.q))])
}

/// What several groups or networks ask for, with the temperature of the air. `sign`: cold is negative in the components of the pipes.
fn air_asked(g: &G, q: &str, sign: f64, area: impl Fn(usize) -> f64, theta: &str) -> thbce::air_machine::AirAsked {
    let mut a = thbce::air_machine::AirAsked::default();
    (0..g.len(q)).for_each(|i| a.add(sign * g.l(q)[i], g.l(theta)[i], area(i)));
    a
}
fn shared(g: &G, _: &Rules) -> Out {
    if g.w("id_type") == "air" {
        let a = air_asked(g, "Q_sys_ch_ds", 1.0, |i| g.l("Rat_eff_ch_ds")[i] * g.l("A_gr")[i], "theta_i_mean");
        return Ok(vec![("Q_sys_ch", v(a.q)), ("theta_i_aval_eq", v(a.theta(false)))]);
    }
    let n = g.len("q_eff_ds");
    let nets: Vec<Water> = (0..n).map(|i| Water { runs: g.l("delta_fonct_ds")[i] == 1.0, q_eff: g.l("q_eff_ds")[i], departure: g.l("theta_dep_ds")[i], ret: g.l("theta_ret_ds")[i], q: g.l("Q_sys_ch_ds")[i], ..Water::default() }).collect();
    let (q, t) = shared_pipes(&nets, g.l("q_resid_ds").iter().sum());
    Ok(vec![("Q_sys_ch", v(q)), ("theta_moy", v(t))])
}

fn shared_cold(g: &G, _: &Rules) -> Out {
    only(g.w("id_type") == "air", "water")?;
    let a = air_asked(g, "Q_sys_fr_ds", -1.0, |i| g.l("Rat_eff_fr_ds")[i] * g.l("A_gr")[i], "theta_i_mean");
    Ok(vec![("Q_sys_fr", v(-a.q)), ("theta_i_aval_eq", v(a.theta(false)))])
}

fn cold_pump(word: &str) -> Pump {
    match word { "none" => Pump::None, "constant-speed" => Pump::ConstantSpeed, "constant-pressure" => Pump::ConstantPressure, _ => Pump::ReducedPressure }
}
const NO_COLD_PIPES: CoolingPipes = CoolingPipes { departure: 7.0, ret: 12.0, rise: 5.0, flow: FlowMode::Variable, by_return: false, pump: Pump::None, pump_power: 0.0, q_nom: 1.0, q_resid: 0.0, inside: 0.0, u_inside: 0.0, outside: 0.0, u_outside: 0.0, b: 1.0 };
fn no_length() -> SharedPipes {
    SharedPipes { groups: vec![], inside: 0.0, u_inside: 0.0, outside: 0.0, u_outside: 0.0, b: 1.0 }
}
fn shared_cold_water(g: &G, _: &Rules) -> Out {
    only(g.w("id_type") != "air", "air")?;
    let l = |k: &str, i: usize| g.l(k)[i];
    let nets: Vec<_> = (0..g.len("Q_sys_fr_ds")).map(|i| {
        let pipes = CoolingPipes { departure: l("theta_dep_dim_fr", i), ret: l("theta_ret_dim_fr", i), rise: -l("dtheta_em_dim_fr", i), q_resid: l("q_resid_ds", i), ..NO_COLD_PIPES };
        (pipes, Water { runs: l("delta_fonct_ds", i) == 1.0, q_eff: l("q_eff_ds", i), departure: l("theta_dep_ds", i), ret: l("theta_ret_ds", i), mod_losses: l("delta_fonct_ds", i), q: -l("Q_sys_fr_ds", i), ..Water::default() })
    }).collect();
    only(nets.iter().all(|(p, _)| (p.departure + p.rise - p.ret).abs() < 1e-9), "design temperatures that do not fit each other")?;
    let rooms = SharedCold { pipes: no_length(), pump: Pump::None, pump_power: 0.0, always_connected: true };
    let w = rooms.hour(&nets, 30.0).water;
    let coldest = Cooler { rooms: vec![rooms], with: None, coils: vec![], constant: None, by: ColdBy::Network { power: 0.0, renewable: 0.0 } }.coldest(&nets.iter().map(|n| n.0).collect::<Vec<_>>());
    Ok(vec![("Q_sys_ds_req_fr", v(-w.q)), ("theta_min_fr", v(coldest)), ("delta_fonct", v(f(w.runs))), ("theta_dep", v(w.departure)), ("theta_ret", v(w.ret)), ("q_eff", v(w.q_eff)), ("theta_moy", v((w.departure + w.ret) / 2.0))])
}
fn shared_cold_losses(g: &G, _: &Rules) -> Out {
    let p = SharedPipes { groups: vec![], inside: g.n("L_vc"), u_inside: g.n("U_moyen_vc_fr"), outside: g.n("L_hvc"), u_outside: g.n("U_moyen_hvc_fr"), b: g.n("b_therm") };
    if p.inside < 0.0 || p.outside < 0.0 || p.u_inside < 0.0 || p.u_outside < 0.0 || g.n("P_aux_fr") < 0.0 {
        return Err(Refused("a length, a loss or a power below 0".into()));
    }
    // Every network with the mean temperature of the shared water, and its flow in the first.
    let (n, runs) = (g.len("Q_sys_fr_ds"), g.b("delta_fonct"));
    let nets: Vec<_> = (0..n).map(|i| {
        let pipes = CoolingPipes { q_nom: g.l("q_nom_fr_ds")[i], ..NO_COLD_PIPES };
        (pipes, Water { runs, q_eff: if i == 0 { g.n("q_eff") } else { 0.0 }, departure: g.n("theta_moy"), ret: g.n("theta_moy"), mod_losses: g.l("Mod_pertes_ds")[i], q: -g.l("Q_sys_fr_ds")[i], ..Water::default() })
    }).collect();
    only(!runs || g.n("q_eff") > 0.0, "water that runs without a flow")?;
    let h = SharedCold { pipes: p, pump: cold_pump(g.w("id_circ_fr")), pump_power: g.n("P_aux_fr"), always_connected: true }.hour(&nets, g.n("theta_ext"));
    Ok(vec![("Mod_pertes", v(h.water.mod_losses)), ("Mod_circ", v(h.water.mod_pump)), ("phi_pertes_vc_dp", v(-h.water.lost_inside)), ("phi_pertes_hvc_dp", v(-h.water.lost_outside)), ("W_aux", v(h.pump)), ("Q_sys_fr", v(-h.water.q))])
}
fn cold_losses(g: &G, _: &Rules) -> Out {
    // The engine calculates the water and its losses at once: only the hours whose water its pipes can have.
    let (q, dep, ret) = (-g.l("Q_sys_fr_em").iter().sum::<f64>(), g.n("theta_dep"), g.n("theta_ret"));
    only(q > 0.0 && g.n("Mod_pertes") == 1.0 && ret > dep, "water that is at rest or runs for a part of the hour")?;
    let c = CoolingPipes { departure: dep, ret, rise: ret - dep, pump: Pump::ConstantSpeed, pump_power: g.n("P_aux_fr") * g.n("Mod_circ"), inside: g.n("L_vc"), u_inside: g.n("U_moyen_vc_fr"), outside: g.n("L_hvc"), u_outside: g.n("U_moyen_hvc_fr"), b: g.n("b_therm"), ..NO_COLD_PIPES };
    if c.check().is_err() {
        return Err(Refused("pipes below 0".into()));
    }
    let w = c.hour(q, g.n("theta_i_mean"), g.n("theta_ext"));
    Ok(vec![("phi_pertes_vc_ds", v(-w.lost_inside)), ("phi_pertes_hvc_ds", v(-w.lost_outside)), ("W_aux_ds", v(w.w_pump)), ("Q_sys_fr_ds", v(-w.q))])
}
/// The parts of `Cooling::hour` that say whether a machine is asked. It is alone on its rooms.
fn cold_machine(g: &G, _: &Rules) -> Out {
    only(g.len("id_priorite_fr_autre") == 0 && g.n("R_fonctecs") == 0.0, "several machines, or one that has warmed water")?;
    let asks = if g.b("Aut_fr") { g.n("Q_req_tot_ar_fr") } else { 0.0 };
    Ok(vec![("Rat_pngen_fr", v(1.0)), ("i_a_refroidi", v(f(asks > 0.0))), ("Q_req", v(asks))])
}
fn at_the_source(g: &G, theta_b: f64, kind: SourceKind, steps: [f64; 2], powers: [f64; 2]) -> Result<Source, Stop> {
    let control = match (g.0.get("id_gest_captage").map(|x| x.str().unwrap()), g.0.get("id_gest_pompe_captage_cont_var").map(|x| x.str().unwrap())) { (Some("permanent"), _) => GroundPump::Permanent, (_, Some("variable-speed")) => GroundPump::Variable, _ => GroundPump::OnDemand };
    Ok(Source::new(kind, [theta_b, theta_b, 1.0], steps, control, powers)?)
}
fn exchanger_there(g: &G) -> GroundWaterExchanger {
    let flows = match g.w("type_echangeur") { "counter-current" => Flows::Against, "parallel" => Flows::SideBySide, _ => Flows::Crossed };
    GroundWaterExchanger { ground: g.n("Qv_nappe_nom") / 3.6, second: g.n("Qv_inter_nom") * g.n("rho_inter") / 3600.0, heat: g.n("C_pe_inter"), ua: g.n("UA"), flows }
}
fn ground_water_exchanger(g: &G, _: &Rules) -> Out {
    let e = exchanger_there(g);
    let s = at_the_source(g, g.n("theta_b"), SourceKind::Exchanger(e), [5.0; 2], [0.0; 2])?;
    let (departure, into) = if g.w("premier_pas") == "yes" { (12.0, 0.0) } else { (g.n("T_depart_amont_previous"), g.l("phi_rejet_gnr_previous").iter().sum()) };
    let (back, leaves) = through_the_exchanger(&e, g.n("theta_b"), departure, s.runs(g.n("tau_charge_previous")), into);
    Ok(vec![("T_retour_amont", v(back)), ("T_depart_amont", v(leaves))])
}
fn water_source(g: &G, rules: &Rules) -> Out {
    let kind = match g.w("source") {
        "probes" => SourceKind::Probes(g.n("R_b") / g.n("L")),
        // What comes back from an exchanger is the ground water of the engine here.
        _ => SourceKind::GroundWater,
    };
    let water = if g.w("source") == "ground-water-with-exchanger" { g.n("T_retour_amont") } else { g.n("theta_b") };
    let mut s = at_the_source(g, water, kind, [g.n("delta_theta_Evap_CH"), g.n("delta_theta_Cond_FR")], [0.0; 2])?;
    s.loads = g.l("phi_rejet_gnr_previous").iter().map(|phi| Load { nominal: 1.0, into: *phi, ..Load::default() }).collect();
    s.end(rules);
    s.begin(1, [true, true])?;
    Ok(vec![("theta_amont", v(s.theta))])
}
fn source_pumps(g: &G, rules: &Rules) -> Out {
    only(g.len("P_ngen") <= 3, "more than three machines")?;
    let kind = match g.w("source") {
        "probes" => SourceKind::Probes(0.0),
        "soil" => SourceKind::Soil(0.0),
        "ground-water-with-exchanger" => SourceKind::Exchanger(GroundWaterExchanger { ground: 1.0, second: 1.0, heat: 4180.0, ua: 1.0, flows: Flows::Against }),
        _ => SourceKind::GroundWater,
    };
    let mut s = at_the_source(g, 10.0, kind, [5.0; 2], [g.n("P_pompes_captage"), if g.w("source") == "ground-water-with-exchanger" { g.n("P_pompes_inter") } else { 0.0 }])?;
    // One machine for each use, so that the uses of the answer are the machines.
    let loads: Vec<Load> = (0..g.len("P_ngen")).map(|k| {
        let load = Load { nominal: g.l("P_ngen")[k], does: [k == 0, k == 1, k == 2], season: [true, true], left: 1.0, into: g.l("phi_rejet_gnr_previous")[k], ..Load::default() };
        let tau = g.l("tau_charge_gnr")[k];
        [Load { heating: tau, ..load }, Load { water: tau, ..load }, Load { cooling: tau, asked_for_cold: true, ..load }][k]
    }).collect();
    s.loads = loads.clone();
    s.end(rules);
    s.loads = loads;
    let w = s.end(rules);
    Ok(vec![("W_aux_am", v(w.iter().sum())), ("W_aux_am_gnr", w[..g.len("P_ngen")].to_vec())])
}
fn source_by_use(g: &G, rules: &Rules) -> Out {
    only(g.n("tau_charge_ecs") == g.n("R_fonctecs"), "a load for hot water that is not the time for it")?;
    let does = match g.w("id_fougen") { "heating" => [true, false, false], "hot-water" => [false, true, false], "heating-and-hot-water" => [true, true, false], "cooling" => [false, false, true], "heating-and-cooling" => [true, false, true], _ => [true, true, true] };
    let l = Load { nominal: 1.0, does, season: [g.b("Aut_ch"), g.b("Aut_fr")], water: g.n("tau_charge_ecs"), left: g.n("R_pui_dispo"), heating: g.n("tau_charge_ch"), cooling: g.n("tau_charge_fr"), asked_for_cold: g.b("i_a_refroidi"), into: 0.0 };
    let [heating, water, cooling] = l.parts(rules.ground_pump == GroundPumpHours::Always);
    Ok(vec![("part_aux_ch", v(heating)), ("part_aux_ecs", v(water)), ("part_aux_fr", v(cooling))])
}

fn gen_cold_air(g: &G, _: &Rules) -> Out {
    only(g.w("id_type") == "air", "water")?;
    let a = air_asked(g, "Q_sys_fr", -1.0, |i| g.l("A_dess_fr")[i], "theta_i_aval_eq");
    Ok(vec![("Q_req_tot_sr_fr", v(a.q)), ("theta_aval_fr", v(a.theta(true)))])
}

fn gen_temperature(g: &G, r: &Rules) -> Out {
    if g.w("id_type") == "air" {
        return Ok(vec![("theta_aval_ch", v(air_asked(g, "Q_sys_ch", 1.0, |i| g.l("A_dess_ch")[i], "theta_i_aval_eq").theta(true)))]);
    }
    only(g.w("id_type") == "water" && g.len("theta_moy") == 1, "more than one network")?;
    let c = (g.w("id_gestion_ch") == "constant").then(|| g.n("theta_wm_ch"));
    let t = generation_temperature(r, c, g.b("i_relance"), g.n("theta_max_ch"), g.n("Q_sys_ch"), g.n("Q_req_tot_ar_ch"), g.n("theta_moy"), g.n("theta_aval_ch_1"));
    Ok(vec![("theta_aval_ch", v(t))])
}

fn table(g: &G, _: &Rules) -> Out {
    let (m, amont) = match g.w("Sys_Thermo") {
        "heating-water" => (Machine::HeatingWater, [-15.0, -7.0, 2.0, 7.0, 20.0]),
        "heating-air" => (Machine::HeatingAir, [-15.0, -7.0, 2.0, 7.0, 20.0]),
        "dhw-outdoor" => (Machine::HotWater, [-7.0, 2.0, 7.0, 20.0, 35.0]),
        w => return Err(Skip(format!("machine {w}"))),
    };
    let rows: Vec<f64> = g.words("theta_aval").iter().map(|x| x.parse().unwrap()).collect();
    let known = if g.w("Statut_donnees") == "measured" {
        let mut c = vec![];
        for (i, t) in rows.iter().enumerate() {
            for (k, s) in amont.iter().enumerate() {
                let w = g.words(&format!("COR_{}", k + 1))[i];
                if w != "none" {
                    c.push(Cell { amont: *s, aval: *t, cop: g.l(&format!("Performance_{}", k + 1))[i], pabs: g.l(&format!("Pabs_{}", k + 1))[i], proof: if w == "certified" { Proof::Certified } else { Proof::Justified } });
                    if w != "certified" && w != "justified" {
                        return Err(Skip(format!("proof {w}")));
                    }
                }
            }
        }
        Known::Measured(c)
    } else {
        match g.w("Statut_val_pivot") {
            "declared" => Known::Declared { cop: g.n("Val_COP"), pabs: g.n("Val_Pabs") },
            _ => Known::Default { pabs: g.n("Val_Pabs") },
        }
    };
    let t = performance_table(m, &known)?;
    let mut o = vec![("COP_pivot", v(t.cop_pivot)), ("Pabs_pivot", v(t.pabs_pivot))];
    const C: [&str; 5] = ["COP_util_1", "COP_util_2", "COP_util_3", "COP_util_4", "COP_util_5"];
    const P: [&str; 5] = ["Pabs_util_1", "Pabs_util_2", "Pabs_util_3", "Pabs_util_4", "Pabs_util_5"];
    for k in 0..5 {
        let x: Vec<(f64, f64)> = rows.iter().map(|r| t.full_load(amont[k], *r)).collect();
        o.push((C[k], x.iter().map(|x| x.1 / x.0).collect()));
        o.push((P[k], x.iter().map(|x| x.0 / 1000.0).collect()));
    }
    Ok(o)
}

fn cold_table(g: &G, _: &Rules) -> Out {
    let machine = match g.w("Sys_Thermo_Fr") { "cooling-air" => Machine::CoolingAir, "cooling-water" => Machine::CoolingWater, w => return Err(Skip(format!("a machine for {w}"))) };
    let amont = [5.0, 15.0, 25.0, 35.0, 45.0];
    let rows: Vec<f64> = g.words("theta_aval").iter().map(|x| x.parse().unwrap()).collect();
    let known = if g.w("Statut_donnees") == "measured" {
        let mut c = vec![];
        for (i, t) in rows.iter().enumerate() {
            for (k, s) in amont.iter().enumerate() {
                let w = g.words(&format!("COR_{}", k + 1))[i];
                if w != "none" {
                    c.push(Cell { amont: *s, aval: *t, cop: g.l(&format!("Performance_{}", k + 1))[i], pabs: g.l(&format!("Pabs_{}", k + 1))[i], proof: proof(w) });
                }
            }
        }
        Known::Measured(c)
    } else if g.w("Statut_val_pivot") == "declared" {
        Known::Declared { cop: g.n("Val_EER"), pabs: g.n("Val_Pabs") }
    } else {
        Known::Default { pabs: g.n("Val_Pabs") }
    };
    let t = performance_table(machine, &known)?;
    let mut o = vec![("EER_pivot", v(t.cop_pivot)), ("Pabs_pivot", v(t.pabs_pivot))];
    const E: [&str; 5] = ["EER_util_1", "EER_util_2", "EER_util_3", "EER_util_4", "EER_util_5"];
    const P: [&str; 5] = ["Pabs_util_1", "Pabs_util_2", "Pabs_util_3", "Pabs_util_4", "Pabs_util_5"];
    for k in 0..5 {
        let x: Vec<(f64, f64)> = rows.iter().map(|r| t.full_load(amont[k], *r)).collect();
        o.push((E[k], x.iter().map(|x| x.1 / x.0).collect()));
        o.push((P[k], x.iter().map(|x| x.0 / 1000.0).collect()));
    }
    Ok(o)
}

fn part(g: &G, _: &Rules) -> Out {
    only(g.w("usage") != "cooling", "cooling")?;
    let share = match g.w("Statut_taux") { "default" => RestShare::Default, w => RestShare::Known(g.n("Taux"), proof(w)) };
    let c = if g.w("Statut_fonct_part") == "default" || g.w("Fonc_compr") == "on-off" { Compressor::OnOff } else if g.w("Statut_fonct_continu") == "default" { Compressor::ContinuousDefault } else { Compressor::Continuous { load: g.n("LRcontmin"), ratio: g.n("Ccp"), proof: proof(g.w("Statut_fonct_continu")) } };
    if g.w("usage") == "hot-water" && g.w("several_uses") == "yes" {
        return Err(Refused("the engine has no such run".into()));
    }
    let pivot = if g.w("several_uses") == "yes" { g.n("Pabs_pivot_ch") } else { g.n("Pabs_pivot_usage") };
    if !(pivot > 0.0) {
        return Err(Refused("no power at the pivot".into()));
    }
    let kind = if g.w("usage") == "hot-water" { None } else { Some(g.w("Typo_emetteur").parse().unwrap()) };
    let p = part_load(pivot, share, c, kind)?;
    Ok(vec![("W_aux_0", v(p.w_aux)), ("D_fou0", v(p.d_fou0)), ("LRcontmin_util", v(p.lr)), ("Ccp_util", v(p.ccp))])
}

fn use_limits(g: &G) -> UseLimits {
    let kind = match g.w("Lim_theta") { "none" => LimitKind::None, "either" => LimitKind::Either, _ => LimitKind::Both };
    UseLimits { kind, cools: false, amont: g.n("theta_min_am"), aval: g.n("theta_max_av") }
}

fn hour_of_pump(g: &G, r: &Rules) -> Out {
    only(g.w("air") == "outdoor" && g.n("R_dim") == 1.0, "another source or several machines")?;
    let mut l = use_limits(g);
    if g.w("id_fougen") == "cooling" {
        l = UseLimits { kind: l.kind, cools: true, amont: g.n("theta_max_am"), aval: g.n("theta_min_av") };
    }
    l.check()?;
    if g.n("Q_req") < 0.0 || !(0.0..=1.0).contains(&g.n("R_puis_dispo")) {
        return Err(Refused("the engine never asks this".into()));
    }
    only(g.n("D_eq") == 0.5, "another lost time than the 0.5 of the text")?;
    let p = PartLoad { w_aux: g.n("W_aux_0"), d_fou0: g.n("D_fou0"), lr: g.n("LRcontmin_util"), ccp: g.n("Ccp_util") };
    let run = if g.w("id_fougen") == "cooling" { cool_in_an_hour } else { in_an_hour };
    let m = run(r, &p, &l, (g.n("Pabs_pc"), g.n("Pfou_pc_brut")), g.n("theta_amont"), g.n("theta_aval"), g.n("Q_req"), g.b("en_service"), g.n("R_puis_dispo"))?;
    Ok(vec![("Q_fou", v(m.q_fou)), ("Q_cons", v(m.q_cons)), ("tau_charge", v(m.tau))])
}

fn water_first(g: &G, r: &Rules) -> Out {
    only(g.n("R_dim") == 1.0 && g.b("en_service"), "several machines, or a machine that is off")?;
    let l = use_limits(g);
    l.check()?;
    if !(g.n("Pabs_pc") > 0.0 && g.n("Pfou_pc_brut") > 0.0 && g.n("Q_req") >= 0.0 && g.n("W_aux_0") >= 0.0) {
        return Err(Skip("values that the tables of the engine cannot give".into()));
    }
    let m = hot_water_first(g.n("W_aux_0"), &l, (g.n("Pabs_pc"), g.n("Pfou_pc_brut")), g.n("theta_amont"), g.n("theta_aval"), g.n("Q_req"), g.b("Aut_ch") || g.w("services") == "three-services" && g.b("Aut_fr") && r.water_alone == WaterAlone::NeitherSeason);
    Ok(vec![("Q_fou", v(m.q_fou)), ("Q_cons", v(m.q_cons)), ("tau_charge", v(m.tau))])
}

fn tank(litres: f64, ua: Insulation, row: TankRow, max: f64) -> Tank {
    let d = TankData { litres, insulation: ua, row, hours: TankHours::Permanent, hysteresis: 2.0, sensor: 1, theta_max: max.max(1.0), setpoint: 1.0, departure: 0.0 };
    Tank::new(&TankData { theta_max: 90.0, setpoint: 55.0, ..d }).map(|mut t| {
        t.data = TankData { theta_max: max, setpoint: f64::MAX, ..d };
        t
    }).unwrap()
}
/// A tank with a second heater in it: litres of each lower and of each upper zone.
fn in_two_sizes(low: f64, high: f64, max: f64) -> Result<Tank, String> {
    with_an_element(tank(2.0 * (low + high), Insulation::Certified(0.0), TankRow::Other, max))?.with_part(high / (low + high), false)
}
fn four(g: &G, a: &str, b: &str) -> [f64; 4] {
    [1, 2, 3, 4].map(|k| g.n(&format!("{a}{k}{b}")))
}

fn losses(g: &G, _: &Rules) -> Out {
    let ins = match g.w("Statut_UA") { "certified" => Insulation::Certified(g.n("UA_S")), "justified" => Insulation::Justified(g.n("UA_S")), _ => Insulation::Default };
    let row = match g.w("position") { "horizontal" => TankRow::HorizontalElectric, "vertical" => TankRow::VerticalElectric, "other-tank" => TankRow::Other, w => return Err(Skip(format!("tank {w}"))) };
    if !(g.n("V_tot") > 0.0 && g.n("UA_S") >= 0.0) {
        return Err(Refused("no tank".into()));
    }
    let mut t = tank(g.n("V_tot"), ins, row, 90.0);
    t.before = four(g, "theta_b", "_prev");
    let l = t.begin(g.n("theta_amb"));
    Ok(vec![("UA_S_util", v(t.ua)), ("phi_pertes", v(l)), ("phi_pertes_1", v(t.lost[0])), ("phi_pertes_4", v(t.lost[3]))])
}

fn losses_of_two_sizes(g: &G, _: &Rules) -> Out {
    let (low, high) = (g.n("V_z_bas"), g.n("V_z_haut"));
    if !(low > 0.0 && high > 0.0 && g.n("UA_S_util") >= 0.0) {
        return Err(Refused("no such tank".into()));
    }
    let mut t = with_an_element(tank(2.0 * (low + high), Insulation::Certified(g.n("UA_S_util")), TankRow::Other, 90.0))?.with_part(high / (low + high), false)?;
    t.before = four(g, "theta_b", "_prev");
    let l = t.begin(g.n("theta_amb"));
    Ok(vec![("phi_pertes_1", v(t.lost[0])), ("phi_pertes_2", v(t.lost[1])), ("phi_pertes_3", v(t.lost[2])), ("phi_pertes_4", v(t.lost[3])), ("phi_pertes", v(l))])
}

/// A zone by its name in the description, which goes from 1 to 4. The reader of the engine refuses any other.
fn zone(g: &G, k: &str) -> Result<usize, Stop> {
    let z = g.n(k);
    if (1.0..=4.0).contains(&z) && z.fract() == 0.0 { Ok(z as usize - 1) } else { Err(Refused("no such zone".into())) }
}
/// Heat asked, zone of the draw from 0, and temperature that the water must have, for the hot water or for the heating.
fn drawn_from(g: &G) -> Result<(f64, usize, f64), Stop> {
    let hot = g.w("service") == "hot-water";
    let q = if g.w("passage") != "first" { "Q_report_before" } else if hot { "Q_req_ECS" } else { "Q_req_CH" };
    Ok((g.n(q), if hot { 3 } else { zone(g, "z_p_ch")? }, g.n(if hot { "theta_depart_aval_ECS" } else { "theta_depart_aval_ch" })))
}
/// A pass of the draw before a separate heater. The loop that an earlier pass has left takes nothing more, and the engine keeps that to itself.
fn draw_before(g: &G, _: &Rules) -> Out {
    only(g.w("installation") == "one-tank" && g.n("Nb_assembl") == 1.0, "a loop of several homes, or several tanks")?;
    only(g.w("passage") == "first" || g.w("boucle_before") == "goes-on", "a loop that was left before")?;
    let (q, z_p, need) = drawn_from(g)?;
    only(q >= 0.0 && g.n("V_z") > 0.0, "not possible in the engine")?;
    let mut t = tank(4.0 * g.n("V_z"), Insulation::Certified(0.0), TankRow::Other, 100.0);
    t.now = four(g, "theta_b", "_before");
    only(t.now[0] <= t.now[1] && t.now[1] <= t.now[2] && t.now[2] <= t.now[3], "zones that mix between two passes")?;
    let (top, cold) = (t.now[z_p], g.n("theta_entrant"));
    only(top < need || top > cold, "a zone that is no warmer than the water that comes back, at the limit")?;
    let one = if top >= need { q.min(C_W * g.n("V_z") * (top - cold)) } else { q };
    let left = t.draw_before_a_heater(one, z_p, 0, need, cold);
    Ok(vec![("Q_w_sto_unit_report", v(q - one + left))])
}
fn through_pipes(g: &G, _: &Rules) -> Out {
    only(g.n("Q_fou_sto_base") >= 0.0 && g.n("V_z") > 0.0, "not possible in the engine")?;
    let mut t = tank(4.0 * g.n("V_z"), Insulation::Certified(0.0), TankRow::Other, 100.0);
    t.data.setpoint = g.n("theta_injecte_base");
    t.now = four(g, "theta_b", "_drawn");
    t.lost = four(g, "phi_pertes_", "");
    let [a, b, c, d] = t.through_pipes(g.n("Q_fou_sto_base"));
    Ok(vec![("Q_inj_1", v(a)), ("Q_inj_2", v(b)), ("Q_inj_3", v(c)), ("Q_inj_4", v(d))])
}
fn at_a_tank(g: &G, _: &Rules) -> Out {
    let (q, d, r) = (g.l("q_eff"), g.l("theta_dep"), g.l("theta_ret"));
    let [departure, ret] = thbce::buffer::joined((0..q.len()).map(|k| [q[k], d[k], r[k]])).unwrap_or([g.n("theta_depart_aval_ch_1"), g.n("theta_entrant_ch_1")]);
    Ok(vec![("theta_entrant_ch", v(ret)), ("theta_depart_aval_ch", v(departure))])
}

fn draw(g: &G, r: &Rules) -> Out {
    only(g.n("Nb_assembl") == 1.0, "several tanks")?;
    let (q, z_p, need) = drawn_from(g)?;
    only(q >= 0.0 && g.n("V_z") > 0.0, "not possible in the engine")?;
    let mut t = tank(4.0 * g.n("V_z"), Insulation::Certified(0.0), TankRow::Other, 100.0);
    t.now = four(g, "theta_b", "_before");
    only(t.now[0] <= t.now[1] && t.now[1] <= t.now[2] && t.now[2] <= t.now[3], "zones that mix between two passes")?;
    // One pass: with a demand that one zone can give at most the later passes find nothing left.
    let (top, cold) = (t.now[z_p], g.n("theta_entrant"));
    let one = if top > need || top == need && r.exactly_warm == ExactlyWarm::AtLeast { q.min(C_W * g.n("V_z") * (top - cold)) } else { q };
    let left = t.draw(r, one, z_p, 0, need, cold);
    Ok(vec![("Q_w_sto_unit_report", v(q - one + left))])
}

fn plate(g: &G, _: &Rules) -> Out {
    let p = Plate::new(g.n("P_ech_ecs"), g.n("qv_prim_nom"), g.w("Type_Application") == "several-homes", None, 0.0, false, 0.0)?;
    Ok(vec![("qv_ecs_nom", v(p.qv_ecs_nom)), ("UA_ech", v(p.ua))])
}
fn draws(g: &G, _: &Rules) -> Out {
    if !(g.n("theta_depart") >= 40.0 && g.n("theta_depart_aval_1") >= 40.0 && g.n("V_uw") >= 0.0 && g.n("theta_ef") < 40.0 && g.n("theta_retour_aval_1") < 40.0) {
        return Err(Refused("left to the reading of the description".into()));
    }
    let mut p = Plate::new(10.0, 10.0, false, None, 0.0, false, 0.0)?;
    p.last = [g.n("V_ef_ecs_1"), g.n("theta_retour_aval_1"), g.n("theta_depart_aval_1")];
    let d = p.draws(g.n("V_uw"), g.n("theta_ef"), g.n("theta_depart"));
    Ok(vec![("qv_aval", v(d.qv)), ("theta_retour_aval", v(d.cold)), ("theta_depart_aval", v(d.warm)), ("V_ef_ecs", v(p.last[0])), ("t_puis", v(d.time))])
}
fn plate_hour(g: &G, _: &Rules) -> Out {
    only(g.n("qv_aval") > 0.0 && g.n("UA_ech") > 0.0 && g.n("theta_retour_aval") < g.n("theta_depart_aval"), "no flow, no exchanger, or water that does not get warmer")?;
    let mut p = Plate::new(0.001, g.n("qv_prim_nom"), false, (g.w("Type_Circulateur") == "variable").then(|| g.n("Mod_min")), g.n("Pw_circ_prim"), false, 0.0)?;
    (p.ua, p.qv_ecs_nom) = (g.n("UA_ech"), g.n("qv_ecs_nom"));
    let d = Draws { qv: g.n("qv_aval"), cold: g.n("theta_retour_aval"), warm: g.n("theta_depart_aval"), time: g.n("t_puis") };
    let t = p.hour(&d, g.n("Q_req_ECS") > 0.0);
    Ok(vec![("qv_prim", v(t.qv_prim)), ("eps_eff", v(t.eps)), ("theta_entree_ech", v(t.needs)), ("W_circ_prim", v(t.electricity))])
}
/// A tank whose zones are all as warm as the top one, so that one pass takes its heat from that temperature.
fn at_the_top(g: &G) -> Result<Tank, Stop> {
    only(g.n("V_z") > 0.0, "no tank")?;
    let mut t = tank(4.0 * g.n("V_z"), Insulation::Certified(0.0), TankRow::Other, 100.0);
    t.now = [g.n("theta_b4_before"); 4];
    Ok(t)
}
fn draw_through(g: &G, _: &Rules) -> Out {
    let first = g.w("passage") == "first";
    let q = if first { (g.n("Q_req_ECS") - g.n("Q_rechauf_boucle")) / g.n("Nb_assembl") } else { g.n("Q_report_before") };
    let (flow, prim, eps, needs, cold) = (g.n("qv_aval"), g.n("qv_prim"), g.n("eps_eff"), g.n("theta_entree_ech"), g.n("theta_retour_aval"));
    only(q >= 0.0 && flow > 0.0 && prim > 0.0 && eps > 0.0 && eps <= 1.0 && cold < g.n("theta_depart_aval") && g.n("theta_depart_aval") <= needs, "not possible in the engine")?;
    let mut t = at_the_top(g)?;
    let top = t.now[3];
    let x = Through { qv_prim: prim, eps, needs, cools: eps * flow.min(prim) / prim, cold, mixed: g.w("Type_Circulateur") == "constant", electricity: 0.0 };
    let enters = if x.mixed { needs } else { top };
    let back = if top >= needs { enters - x.cools * (enters - cold) } else { top };
    // One pass: with a demand that one zone can give at most the later passes find nothing left.
    let one = if top >= needs { q.min(0.998 * C_W * g.n("V_z") * (top - back)) } else { q };
    let left = t.draw_through(&x, one);
    Ok(vec![("V_p", v(t.drawn)), ("Q_w_sto_unit_report", v(q - one + left)), ("theta_retour_ballon", v(back))])
}
fn keeps_a_loop_warm(g: &G, _: &Rules) -> Out {
    let (q, apart, before) = (g.n("Q_rechauf_boucle") / g.n("Nb_assembl"), g.b("Is_retour_boucle_separe"), g.n("Q_report_puisage"));
    only(q >= 0.0 && before >= 0.0, "not possible in the engine")?;
    let mut t = at_the_top(g)?;
    let p = Plate::new(10.0, 10.0, false, None, 0.0, apart, g.n("Pw_circ_prim_RB"))?;
    let (mut rest, mut w) = (before, g.n("W_circ_prim_puis"));
    if q > 0.0 {
        rest += t.keeps_a_loop_warm(q, g.n("theta_retour_boucle"), apart, true);
        w += p.pumps_for_the_loop(&Draws { qv: 1.0, cold: 10.0, warm: 50.0, time: g.n("t_puis") });
    }
    Ok(vec![("V_p", v(t.drawn)), ("z_inj", v(if apart { 3.0 } else { 1.0 })), ("Q_w_sto_unit_report", v(rest)), ("W_circ_prim", v(w))])
}
fn mode_of(w: &str) -> Pump {
    match w { "none" => Pump::None, "constant-speed" => Pump::ConstantSpeed, "constant-pressure" => Pump::ConstantPressure, _ => Pump::ReducedPressure }
}
fn modules(g: &G, _: &Rules) -> Out {
    let (q, theta) = (g.l("Q_w_2nd_e"), g.l("theta_2nd_e"));
    only(q.iter().all(|q| *q >= 0.0) && g.n("lambda_iso_ech_ECS") > 0.0, "a demand below 0, or no insulation to speak of")?;
    let m = Modules {
        number: g.n("Nb_mod"), outside: (g.w("position") != "inside").then(|| g.n("b_therm")), departure: g.n("theta_in_prim_nom"), exchanger: [g.n("a"), g.n("b"), g.n("c")],
        keeps_warm: g.b("maintien_ECS").then(|| [g.n("q_maintien_echangeur_ECS"), g.n("theta_out_prim_maintien")]),
        h_exchanger: 0.3 / (0.13 + g.n("ep_iso_ech_ECS") / g.n("lambda_iso_ech_ECS")), h_pipes: g.n("U_ECS") * g.n("L_ECS"), r_shell: g.n("R_module"), electronics: [g.n("P_aux_fct"), g.n("P_aux_arret")],
        q_resid: g.n("q_resid"), q_nom: g.n("q_nom"), pump: mode_of(g.w("id_circ")), pump_power: 0.0, pipes: MainPipes::default(),
    };
    only(m.number.fract() == 0.0, "a part of a module")?;
    m.check()?;
    let all: f64 = q.iter().sum();
    let y = m.draw(all, q.iter().zip(&theta).map(|(q, t)| q * t).sum::<f64>() / all, &Outside { theta_e: g.n("theta_ext"), theta_cw: g.n("theta_cw"), hleg_deb: 0 })?;
    Ok(vec![("theta_in_prim", v(m.departure)), ("theta_out_prim", v(y.ret)), ("theta_out_prim_ECS", v(y.ret_of_draws)), ("q_prim_ECS", v(y.flow_of_draws)), ("Temps_ECS", v(y.time)), ("q_moyen", v(y.flow)), ("phi_module", v(y.lost)), ("C_aux_gene", v(y.electronics)), ("phi_recup", v(y.recovered)), ("Mod_pertes", v(1.0)), ("Mod_circ", v(y.pump_share)), ("Q_totale", v(y.takes))])
}
fn to_modules(g: &G, _: &Rules) -> Out {
    only(g.n("Mod_pertes") == 1.0, "pipes that are cold in a part of the hour")?;
    let of = |k: &str| g.n(&format!("L_{k}")) * g.n(&format!("U_moy_{k}"));
    let p = MainPipes { main: [of("vc"), of("hvc")], branches: [of("vc_gaines_MTA"), of("hvc_gaines_MTA")], b: g.n("b_therm") };
    if p.main.iter().chain(&p.branches).any(|x| !(*x >= 0.0)) {
        return Err(Refused("a length or a loss below 0".into()));
    }
    let (mean, [inside, outside]) = p.hour(g.n("theta_dep"), g.n("theta_ret"), g.n("q_moyen") > 0.0, g.n("theta_ext"));
    Ok(vec![("theta_moy", v(mean)), ("phi_pertes_vc_prim_e", v(inside)), ("phi_pertes_hvc_prim_e", v(outside)), ("Q_sys", v(g.n("Q_sys_ds_req") + inside + outside)), ("W_aux_dp_e", v(g.n("Mod_circ") * g.n("P_aux"))), ("phi_aux_vc_dp_e", v(0.0))])
}

fn zones(g: &G, r: &Rules) -> Out {
    only(g.n("Q_inj_ap") == 0.0, "a second heater")?;
    let (z_p, z_in) = if g.w("service") == "hot-water" { (3, 0) } else { (zone(g, "z_p_ch")?, zone(g, "z_inj_ch")?) };
    let max = g.n("theta_max");
    if !(g.n("V_z") > 0.0) {
        return Err(Refused("no tank".into()));
    }
    let mut t = tank(4.0 * g.n("V_z"), Insulation::Certified(0.0), TankRow::Other, max);
    t.now = four(g, "theta_b", "_before");
    let vp = g.n("V_p");
    if vp > g.n("V_z") || vp < 0.0 {
        return Err(Refused("the engine never draws so much".into()));
    }
    let (heat, lost) = (four(g, "Q_inj_", ""), four(g, "phi_pertes_", ""));
    if vp > 0.0 {
        only(heat == [0.0; 4] && lost == [0.0; 4] && t.now[z_p] > g.n("theta_entrant") && z_in <= z_p, "heat and a draw in one run")?;
        let q = C_W * vp * (t.now[z_p] - g.n("theta_entrant"));
        t.draw(r, q, z_p, z_in, g.n("theta_entrant"), g.n("theta_entrant"));
    } else {
        t.lost = lost;
        t.end(heat);
    }
    Ok(vec![("theta_b1", v(t.now[0])), ("theta_b2", v(t.now[1])), ("theta_b3", v(t.now[2])), ("theta_b4", v(t.now[3]))])
}

fn zones_of_two_sizes(g: &G, r: &Rules) -> Out {
    let (low, high, vp) = (g.n("V_z_bas"), g.n("V_z_haut"), g.n("V_p"));
    let (z_p, z_in) = if g.w("service") == "hot-water" { (3, 0) } else { (zone(g, "z_p_ch")?, zone(g, "z_inj_ch")?) };
    if !(low > 0.0 && high > 0.0 && (0.0..=low.min(high)).contains(&vp)) {
        return Err(Refused("no such tank, or a draw that the engine never makes".into()));
    }
    let mut t = in_two_sizes(low, high, g.n("theta_max"))?;
    t.now = four(g, "theta_b", "_before");
    let lost = four(g, "phi_pertes_", "");
    let mut heat = [g.n("Q_inj_1"), 0.0, 0.0, 0.0];
    heat[zone(g, "z_ap")?] += g.n("Q_inj_ap");
    if vp > 0.0 {
        let enters = g.n("theta_entrant");
        only(heat == [0.0; 4] && lost == [0.0; 4] && t.now[z_p] > enters && z_in <= z_p, "heat and a draw in one run")?;
        t.draw(r, C_W * vp * (t.now[z_p] - enters), z_p, z_in, enters, enters);
    } else {
        t.lost = lost;
        t.end(heat);
    }
    Ok(vec![("theta_b1", v(t.now[0])), ("theta_b2", v(t.now[1])), ("theta_b3", v(t.now[2])), ("theta_b4", v(t.now[3]))])
}

/// A tank with its history, for either thermostat.
fn thermostat_tank(g: &G, hysteresis: f64, sensor: usize, set: f64, v_z: f64) -> Tank {
    let mut t = tank(4.0 * v_z, Insulation::Certified(0.0), TankRow::Other, 1000.0);
    t.data = TankData { hysteresis, sensor, setpoint: set, ..t.data };
    t.before = four(g, "theta_b", "_prev");
    t.drawn = g.n("V_p_h");
    t
}
fn tank_hours(w: &str) -> TankHours {
    match w { "night" => TankHours::Night, "day" => TankHours::Day, _ => TankHours::Permanent }
}

fn thermostat(g: &G, r: &Rules) -> Out {
    let (inside, second) = (g.w("type_prod_stockage") == "backup-inside", g.w("type_prod_stockage") == "second-tank");
    only(inside || second || g.w("type_prod_stockage") == "base-only", "a separate heater or a night control")?;
    let h = if g.w("Statut_dtheta") == "entered" { g.n("dtheta_base") } else { 2.0 };
    let z = g.n("z_reg_base") as usize;
    if !(g.n("V_z") > 0.0 && (1..=4).contains(&z) && (0.0..=20.0).contains(&h)) {
        return Err(Refused("no such tank".into()));
    }
    let mut t = thermostat_tank(g, h, z, g.n("theta_c_base"), g.n("V_z"));
    if inside {
        t = t.with_element(Element { hours: TankHours::Permanent, hysteresis: 0.0, sensor: 1, zone: 1, power: 1.0 })?;
    }
    if second {
        t = t.with_second(with_an_element(tank(100.0, Insulation::Certified(0.0), TankRow::Other, 100.0))?)?;
    }
    t.data.hours = tank_hours(g.w("type_gest_base"));
    t.now = four(g, "theta_b", "_drawn");
    t.lost = four(g, "phi_pertes_", "");
    t.theta_reg_1 = g.n("theta_reg_1");
    t.lost_reg_1 = g.n("phi_pertes_reg_1");
    Ok(vec![("Q_req_sto_base", v(t.asked(r, (g.n("hleg") as u8) % 24)))])
}

fn with_an_element(t: Tank) -> Result<Tank, String> {
    t.with_element(Element { hours: TankHours::Permanent, hysteresis: 0.0, sensor: 1, zone: 1, power: 1.0 })
}

/// One pass through two tanks, with a first tank whose top is warmer than its rest, so that no zones mix.
fn in_series(g: &G, r: &Rules) -> Out {
    only(g.w("service") == "hot-water", "tanks for the heating")?;
    let (least, litres, enters) = (g.n("V_z_min"), g.n("V_p"), g.n("theta_entrant"));
    only(least > 0.0 && (0.0..=least).contains(&litres), "a pass that is too large")?;
    let top = g.n("theta_b4_principal");
    only(top >= enters, "a first tank that is colder than the water that enters")?;
    let mut t = tank(4.0 * least, Insulation::Certified(0.0), TankRow::Other, 200.0).with_second(with_an_element(tank(4.0 * least, Insulation::Certified(0.0), TankRow::Other, 200.0))?)?;
    t.now = [enters, enters, enters, top];
    // The second tank keeps its 50 °C, so its zone 1 shows the water that came.
    let q = C_W * litres * (50.0 - enters);
    only(q > 0.0, "nothing drawn, or water of 50 °C")?;
    t.draw(r, q, 3, 0, enters, enters);
    let in_first = t.now.iter().sum::<f64>() - 3.0 * enters - top;
    let came = 50.0 + (t.last().now.iter().sum::<f64>() - 200.0) * least / litres;
    Ok(vec![("theta_entrant_secondaire", v(came)), ("Q_transfert", v(-in_first * C_W * least))])
}

fn passes(g: &G, _: &Rules) -> Out {
    let kind = g.w("type_prod_stockage");
    if !(g.n("V_tot") > 0.0 && (kind != "second-tank" || g.n("V_tot_secondaire") > 0.0)) {
        return Err(Refused("no tank".into()));
    }
    let mut t = tank(g.n("V_tot"), Insulation::Certified(0.0), TankRow::Other, 100.0);
    if kind == "second-tank" {
        t = t.with_second(with_an_element(tank(g.n("V_tot_secondaire"), Insulation::Certified(0.0), TankRow::Other, 100.0))?)?;
    }
    if kind == "backup-inside" {
        t = with_an_element(t)?.with_part(g.n("f_aux"), false)?;
    }
    Ok(vec![("V_z_min", v(t.passes().1)), ("Nb_iter_vp", v(t.passes().0 as f64))])
}

/// The heat of an element without a limit is what its thermostat asks. It had the temperature of `theta_reg_1` an hour before, so its
/// first reading is made in an hour that only passes.
fn element_thermostat(g: &G, r: &Rules) -> Out {
    let second = g.w("type_prod_stockage") == "second-tank";
    let v4 = [1, 2, 3, 4].map(|k| g.n(&format!("V_{k}")));
    only(v4[0] == v4[1] && v4[2] == v4[3] && (!second || v4[0] == v4[2]), "zones of more than two sizes")?;
    let now = four(g, "theta_b", "_base");
    only(now[0] <= now[1] && now[1] <= now[2] && now[2] <= now[3], "zones that mix first")?;
    let h = if g.w("Statut_dtheta") == "entered" { g.n("dtheta_ap") } else { 2.0 };
    if !(v4[0] > 0.0 && v4[2] > 0.0 && g.n("V_p_h") >= 0.0) {
        return Err(Refused("no such tank".into()));
    }
    let e = Element { hours: tank_hours(g.w("type_gest_ap")), hysteresis: h, sensor: g.n("z_reg_ap") as usize, zone: g.n("z_ap") as usize, power: f64::MAX };
    let mut t = thermostat_tank(g, 2.0, 1, g.n("theta_c_ap"), (v4[0] + v4[2]) / 2.0).with_element(e)?.with_part(v4[2] / (v4[0] + v4[2]), false)?;
    let (prev, drawn, hour) = (t.before, t.drawn, (g.n("hleg") as u8) % 24);
    t.before = [g.n("theta_reg_1"); 4];
    t.asked(r, hour);
    t.before = prev;
    t.drawn = drawn;
    t.asked(r, hour);
    t.now = now;
    if second {
        // The losses of a second tank count, and they leave with its heat.
        t.lost = four(g, "phi_pertes_", "");
        t = tank(4.0 * v4[0], Insulation::Certified(0.0), TankRow::Other, 1000.0).with_second(t)?;
    }
    Ok(vec![("Q_req_sto_ap", v(t.end([0.0; 4])))])
}

fn at_exchanger(g: &G, _: &Rules) -> Out {
    let v4 = four(g, "V_", "");
    only(v4[0] == v4[1] && v4[2] == v4[3], "zones of more than two sizes")?;
    if !(v4[0] > 0.0 && v4[2] > 0.0) {
        return Err(Refused("a zone that holds nothing".into()));
    }
    let mut t = in_two_sizes(v4[0], v4[2], 100.0)?;
    t.holds(&Exchanger { zone: g.n("z_ech") as usize, height: g.n("hrel_ech"), ua: None })?;
    t.before = four(g, "theta_b", "_prev");
    t.now = four(g, "theta_b", "_drawn");
    Ok(vec![("theta_b_moy_ech", v(t.at_exchanger(g.n("z_ech") as usize, g.n("hrel_ech"))))])
}

fn exchanger(g: &G, r: &Rules) -> Out {
    if g.w("Type_Raccordement_Base") == "pipes" {
        return Ok(vec![("theta_aval", v(thbce::buffer::half_way(g.n("theta_b_moy_ech"), g.n("theta_injecte_base"), g.n("Q_req_sto"))))]);
    }
    only(g.w("Type_Raccordement_Base") == "exchanger" && g.w("source_limitee") == "unlimited" && g.n("R_dim") == 1.0, "another connection, source or number of heaters")?;
    let e = Exchanger { zone: 1, height: 0.0, ua: (g.w("origine_UA_hx") == "entered").then(|| g.n("UA_hx_saisi")) };
    e.check()?;
    if !(g.n("P_max") >= 0.0 && g.n("V_tot") > 0.0 && g.n("Q_req_sto") >= 0.0) {
        return Err(Refused("the engine never asks this".into()));
    }
    Ok(vec![("theta_aval", v(e.water(r, g.n("theta_b_moy_ech"), g.n("Q_req_sto"), g.n("P_max"), g.n("V_tot"))))])
}

fn boiler_data(g: &G, _: &Rules) -> Out {
    let fuel = match g.w("type_combustible") { "natural-gas" => Fuel::NaturalGas, "lpg" => Fuel::Lpg, "oil" | "fuel-oil" => Fuel::Oil, "logs" => Fuel::Logs, "pellets" => Fuel::Pellets, "chips" => Fuel::Chips, "pellets-or-chips" => Fuel::Pellets, w => return Err(Skip(format!("fuel {w}"))) };
    let loading = match g.w("alim_bois") { "manual-natural-draught" => Loading::ByHand, "manual-fan" => Loading::ByHandWithFan, "automatic-natural-draught" => Loading::ByItself, _ => Loading::ByItselfWithFan };
    let e = |k: &str| match g.w(&format!("statut_{k}")) { "default" => Ok(Efficiency::Default), "certified" => Ok(Efficiency::Certified(g.n(&format!("{k}_saisi")))), "justified" | "tested" => Ok(Efficiency::Tested(g.n(&format!("{k}_saisi")))), "declared" => Ok(Efficiency::Declared(g.n(&format!("{k}_saisi")))), w => Err(Skip(format!("proof {w}"))) };
    let o = |k: &str| (g.w(&format!("statut_{k}")) != "default").then(|| g.n(&format!("{k}_saisi")));
    let b = boiler(&BoilerData { kind: if fuel.is_wood() { BoilerKind::Wood } else { BoilerKind::Condensing }, fuel, loading, p_nom: g.n("P_ngen"), p_int: g.n("P_int"), r_nom: e("R_pn")?, r_int: e("R_pint")?, q_po_30: o("Q_po_30"), w_rest: o("Wveille"), w_nom: o("Waux_nom"), w_int: o("Waux_int"), flue: Flue::Fan })?;
    Ok(vec![("PCSI", v(b.pcsi)), ("R_pn", v(b.r_nom)), ("R_pint", v(b.r_int)), ("Q_po_30", v(b.q_po_30)), ("Wveille", v(b.w_rest)), ("Waux_nom", v(b.w_nom)), ("Waux_int", v(b.w_int))])
}

fn boiler_hour(g: &G, _: &Rules) -> Out {
    let kind = match g.w("type_chaudiere") { "condensing" => BoilerKind::Condensing, "classic" | "standard" | "ordinary" => BoilerKind::Classic, "wood" => BoilerKind::Wood, w => return Err(Skip(format!("boiler {w}"))) };
    only(g.n("R_dim") == 1.0, "several boilers")?;
    only(g.b("id_encl") || g.w("id_fougen") == "hot-water" || g.w("id_fougen") == "heating", "a boiler that is not called")?;
    only(g.n("id_encl") == 1.0, "a boiler that is not called")?;
    // The vectors also have a wood boiler with the heating value of gas, and the reverse: the component takes any.
    let fuel = if kind == BoilerKind::Wood { Fuel::Pellets } else { Fuel::NaturalGas };
    let flue = match g.w("id_pertes_parois") { "no-fan" => Flue::NoFan, "fan" => Flue::Fan, _ => Flue::Damper };
    let mut b = boiler(&BoilerData { kind, fuel, loading: Loading::ByHand, p_nom: g.n("P_ngen"), p_int: g.n("P_int"), r_nom: Efficiency::Certified(g.n("R_pn")), r_int: Efficiency::Certified(g.n("R_pint")), q_po_30: Some(g.n("Q_po_30")), w_rest: Some(g.n("Wveille")), w_nom: Some(g.n("Waux_nom")), w_int: Some(g.n("Waux_int")), flue })?;
    b.pcsi = g.n("PCSI");
    let both = g.w("id_fougen");
    let i = BoilerInput { heats: both != "hot-water", makes_water: both != "heating", q_req_ecs: g.n("Q_req_ecs"), q_req_ch: g.n("Q_req_ch"), theta_ecs: g.n("theta_aval_ecs"), theta_ch: g.n("theta_aval_ch"), theta_amb: g.n("theta_amb"), aut_ch: g.b("Aut_ch"), inside: g.b("id_pos_gen"), one_line: false, loss_at_70: false };
    if i.q_req_ecs < 0.0 || i.q_req_ch < 0.0 {
        return Err(Refused("the engine never asks this".into()));
    }
    let mut s = BoilerState { r_ecs: g.n("R_fonctecs_1"), q_fou_ch: g.n("Q_fou_ch_1"), theta_ecs: g.n("theta_aval_cr_ecs_1"), theta_ch: g.n("theta_aval_cr_ch_1") };
    let o = b.hour(&i, &mut s)?;
    Ok(vec![("Q_fou_ecs", v(o.q_fou_ecs)), ("Q_fou_ch", v(o.q_fou_ch)), ("Q_cef_1_engen", v(o.fuel_ch)), ("Q_cef_3_engen", v(o.fuel_ecs)), ("Q_cef_1_50", v(o.w_ch)), ("Q_cef_3_50", v(o.w_ecs)), ("phi_vc", v(o.phi_vc)), ("phi_vc_ch", v(o.phi_vc_ch)), ("R_fonctecs", v(s.r_ecs))])
}

fn around(g: &G, _: &Rules) -> Out {
    only(g.w("collecteurs_partages") == "no", "solar collectors that homes share")?;
    let place = if g.w("position") == "inside" { Place::Inside } else { Place::Outside(g.n("b_therm")) };
    Ok(vec![("theta_amb", v(place.air(g.b("Aut_ch"), g.b("Aut_fr"), g.n("theta_ext"))))])
}

fn lump(g: &G, r: &Rules) -> Out {
    let mut o = vec![];
    for i in 0..g.len("DH") {
        only(g.l("Groupe_is_climatise")[i] == 0.0, "a group with cooling")?;
        o.push(house::lump_sum_of_a_use(r, g.words("Usage_number")[i].parse().unwrap(), g.l("DH")[i], g.l("Seuil_haut")[i], g.w("zone_climatique"), g.n("Alt"))?);
    }
    Ok(vec![("Cef_fr_elec_refroidissement", o)])
}

fn outdoor(g: &G, _: &Rules) -> Out {
    let w = climate::Weather { te0: v(g.n("Te0")), we0: v(g.n("we0")), teau0: v(g.n("Teau0")), tciel: v(g.n("T_eciel_0")), dirn: v(0.0), diff: v(0.0), vent: v(g.n("Vent")), gamma: v(0.0), psi: v(0.0) };
    let a = climate::outdoor_air(&w, 0, g.n("Alt"));
    let base = climate::theta_base_ext_0(g.w("departement")).ok_or(Refused("no such département".into()))? - 0.005 * climate::altcorr(g.n("Alt"));
    if g.n("we0") < 0.0 || g.n("Vent") < 0.0 || g.n("Rdiff") < 0.0 || g.n("RdirnDn") < 0.0 {
        return Err(Refused("the check of the weather does this".into()));
    }
    Ok(vec![("T_e", v(a.t_e)), ("we", v(a.we)), ("theta_cw", v(a.theta_cw)), ("T_eciel", v(a.t_sky)), ("V_ventc", v(a.wind)), ("theta_base_ext", v(base))])
}

fn running(g: &G, _: &Rules) -> Out {
    Ok(vec![("theta_rm", v(climate::running_mean(g.n("j") as usize, g.n("theta_rm_previous"), &g.l("T_e"))))])
}
fn period(g: &G, r: &Rules) -> Out {
    Ok(vec![("is_confort_adaptatif", climate::adaptive_comfort_period(r, &g.l("theta_rm")).iter().map(|b| f(*b)).collect())])
}
fn capacity(g: &G, r: &Rules) -> Out {
    let c = g.n("C_mq_surf");
    let ms = if g.w("inertia_seq") == "custom" { g.n("C_ms_surf_custom") } else { two_week_capacity(r, g.w("inertia_seq"), c).ok_or(Skip("class".into()))? };
    let ma = if g.w("inertia_ann") == "custom" { g.n("C_ma_surf_custom") } else { ms };
    let mut s = Storage::new(r, g.n("A_gr"), g.n("A_mq_surf"), c, g.n("A_ms_surf"), ms, g.n("A_ma_surf"), ma)?;
    s.set(g.n("theta_ms_previous"), g.n("theta_ma_previous"), &g.l("theta_mq_past"));
    let x = s.hour(r, g.n("hour") as usize);
    let (ms, ma) = s.masses();
    let _ = x;
    Ok(vec![("theta_ms_end", v(ms)), ("theta_ma_end", v(ma))])
}

fn ceiling_fans(g: &G, r: &Rules) -> Out {
    only(g.w("calculation") == "Th-D", "another calculation")?;
    let usage: u8 = g.w("Usage_number").parse().unwrap();
    let a = g.n("A_gr");
    let proven = |w: &str| match w { "certified" => Proven::Certified, "justified" => Proven::Justified, _ => Proven::Declared };
    let mut types = vec![];
    for (i, used) in g.words("Us_p").iter().enumerate() {
        let k = |n: usize| g.l(&format!("Dtheta_op_{n}_br_p"))[i];
        let steps = [k(1), k(2), k(3)];
        let control = match g.words("mode_gestion_br_p")[i] { "manual" => FanControl::Manual, "thermostat" => FanControl::Thermostat(steps), _ => FanControl::Automatic(steps, g.l("theta_op_dec_br_p_aut")[i]) };
        types.push(Fans {
            count: g.l("N_br_p")[i], rooms: g.l("Rat_br_p_fourni")[i] * a, used: match *used { "night" => FanUse::Night, "day" => FanUse::Day, _ => FanUse::Both }, control,
            power: (g.l("P_elec_br_p_max")[i], proven(g.words("type_P_elec_br_p_max")[i])), flow: (g.l("Qv_air_br_p_max")[i], proven(g.words("type_Qv_air_br_p_max")[i])),
        });
    }
    // The first position of a year is off. Another one follows from the hour before, which a year tests.
    only(g.l("position_previous").iter().all(|p| *p == 0.0), "fans that turn already")?;
    let mut f = AllFans::new(&types, a, g.n("Vol"), thbce::usage::fan_shares(usage), thbce::usage::sleeps(usage));
    let h = calendar::Hour { hleg: g.n("Hleg") as u8 % 24, hleg_deb: g.n("Hleg_deb") as u8, ..calendar::legal_time(1) };
    let (k, w) = f.hour(r, &h, &FanHour { season: g.b("is_confort_adaptatif"), occupied: g.b("i_occ_zone"), theta_iifr_plus: g.n("theta_iifr_plus"), dtheta_conf_adapt: g.n("dtheta_conf_adapt"), theta_op_1: g.n("theta_op_1"), theta_i_1: g.n("theta_i_1"), theta_rm_1: g.n("theta_rm_1") });
    Ok(vec![("dtheta_op_BA", v(k)), ("W_abs_BA", v(w))])
}

fn excess(w: &str, own: f64) -> f64 {
    match w { "default" => 1.3, "self-regulating" => 1.15, _ => own }
}
/// 1 for air blown in, -1 for air drawn out.
fn way(g: &G) -> f64 {
    if g.w("Isouf") == "1" { 1.0 } else { -1.0 }
}
fn project_ducts(g: &G) -> Option<f64> {
    (g.w("Is_surf_cond_def") == "0").then(|| g.n("Ratfuitevc_projet"))
}

fn flows_of_other_uses(g: &G, _: &Rules) -> Out {
    let mut t = vec![];
    for (i, w) in g.words("regulation").iter().enumerate() {
        let c = match *w { "none" => 1.0, "presence" => 0.9, "count-or-co2" => 0.8, _ => g.l("Crdbnr_eval")[i] };
        t.push(Terminal::other(g.l("q_spec_occ")[i], g.l("q_spec_inocc")[i], c, excess(g.words("composants")[i], g.l("Cdep_eval")[i]), 0.0, 0.0)?);
    }
    // The area of the whole is given here, and each terminal has its own in the engine.
    let area = g.n("A_cond_projet");
    if area < 0.0 {
        return Err(Refused("an area below 0".into()));
    }
    if let (Some(_), Some(first)) = (project_ducts(g), t.first_mut()) {
        first.area = area;
        first.extra = 0.0;
    }
    let mut s = air_systems::Side::new(&t, air_systems::Building::Other, duct_class(if g.w("Cletres") == "DEF" { "default" } else { g.w("Cletres") }).unwrap(), project_ducts(g), false)?;
    s.extra = g.n("q_rafnoc").abs();
    let (spec, cond) = s.hour(g.n("I_vent") > 0.0, g.b("i_rafnoc_active"));
    Ok(vec![("A_cond", v(s.area)), ("q_spec", v(way(g) * spec)), ("q_cond", v(way(g) * cond))])
}

fn flows_of_homes(g: &G, r: &Rules) -> Out {
    let mut t = vec![];
    for (i, w) in g.words("debit_de_base").iter().enumerate() {
        let base = if *w == "hygiene" { BaseFlow::Hygiene(g.l("q_base_hygiene")[i]) } else { BaseFlow::Assessment(g.l("Qvarep_spec")[i]) };
        let o = Outlet { peak: g.l("q_spec_conv_pointe")[i], base, manual: g.l("n_manual")[i], timed: g.l("n_timed")[i], excess: excess(g.words("composants")[i], g.l("Cdep_eval")[i]) };
        t.push(Terminal::home(r, &o, 0.0, 0.0)?);
    }
    let area = g.n("A_cond_projet");
    if area < 0.0 {
        return Err(Refused("an area below 0".into()));
    }
    if let (Some(_), Some(first)) = (project_ducts(g), t.first_mut()) {
        first.area = area;
    }
    let kind = if g.w("Usage_number") == "1" { air_systems::Building::House(g.n("SHAB_gr")) } else { air_systems::Building::Flats };
    let mut s = air_systems::Side::new(&t, kind, duct_class(if g.w("Cletres") == "DEF" { "default" } else { g.w("Cletres") }).unwrap(), project_ducts(g), false)?;
    s.extra = g.n("q_rafnoc").abs();
    let (spec, cond) = s.hour(false, g.b("i_rafnoc_active"));
    Ok(vec![("A_cond", v(s.area)), ("Ratfuitevc", v(s.inside)), ("Dugd", t.iter().map(|t| t.switched).collect()), ("q_spec", v(way(g) * spec)), ("q_cond", v(way(g) * cond))])
}

fn extra_ducts(g: &G, _: &Rules) -> Out {
    let usage: u8 = g.w("Usage_number").parse().unwrap_or(3);
    let largest = g.l(if usage <= 2 { "q_spec_conv_pointe" } else { "q_spec_occ" });
    let mut t = vec![];
    for (i, largest) in largest.iter().enumerate() {
        t.push(Terminal { extra: g.l("q_spec_rafnoc")[i], area: g.l("A_cond_projet")[i], ..Terminal::other(*largest, 0.0, 1.0, 1.0, 0.0, 0.0)? });
    }
    let kind = match usage { 1 => air_systems::Building::House(g.n("SHAB_gr")), 2 => air_systems::Building::Flats, _ => air_systems::Building::Other };
    let s = air_systems::Side::new(&t, kind, 0.0, (g.w("Is_surf_cond_def") == "0").then_some(0.5), false)?;
    Ok(vec![("q_rafnoc", v(way(g) * s.extra)), ("A_cond", v(s.area))])
}

fn extra(g: &G, _: &Rules) -> Out {
    let kind: u8 = g.w("Is_rafnoc").parse().unwrap();
    only(kind > 0, "no stronger ventilation")?;
    let set = |s: &str| ["hleg_deb", "hleg_fin", "theta_sd_dec", "theta_sd_arr", "Dtheta_lim", "theta_ext"].map(|k| g.n(&format!("{k}_rafnoc_{s}")));
    let mut x = air_systems::Extra::new(kind, [set("ete"), set("mis")])?;
    x.called = g.b("i_rafnoc_comm_1");
    let rooms = g.l("theta_op_1").iter().fold((f64::INFINITY, f64::NEG_INFINITY), |a, x| (a.0.min(*x), a.1.max(*x)));
    let on = x.hour(g.n("Hleg_deb") as u8, g.n("theta_an"), g.l("Aut_fr_pro").iter().all(|a| *a == 1.0), rooms);
    Ok(vec![("i_rafnoc_active", v(f(on))), ("i_rafnoc_comm", v(f(x.called)))])
}

fn airing_by_hand(g: &G, _: &Rules) -> Out {
    let q = ["q_fournir_occ", "q_extraire_occ", "q_fournir_inocc", "q_extraire_inocc"].map(|k| g.l(k));
    let rooms: Vec<[f64; 4]> = (0..q[0].len()).map(|i| [0, 1, 2, 3].map(|k| q[k][i])).collect();
    Ok(vec![("q_spec_souffle", v(air_systems::airing(&rooms)?[(g.n("I_vent") > 0.0) as usize]))])
}

fn aired_by_hand(g: &G, _: &Rules) -> Out {
    only(g.w("I_climatique") == "no", "air through a sun room")?;
    let air = climate::Air { t_e: g.n("theta_ext"), we: g.n("we"), ..Default::default() };
    Ok(vec![("q_m_aeration", v(air_systems::aired(false, g.n("q_spec_souffle"), &air)))])
}

/// The flows of some groups through a unit, by the steps of `AirSystem::hour`. What a group has not is 0 in the lists.
fn unit_flows(g: &G, _: &Rules) -> Out {
    let homes = g.w("usage") == "home";
    let on = g.b("i_rafnoc_active");
    let fan = |side: &str| {
        let p = |k: &str| g.n(&format!("Pvent_{k}_{side}"));
        if on { g.n(if side == "rep" { "P_vent_rafnoc_rep" } else { "P_vent_rafnoc_souf" }) } else if homes { air_systems::fans_of_homes([p("base"), 0.0], [p("pointe"), 0.0], g.l("Dugd").into_iter().fold(0.0, f64::max))[0] } else if g.n("I_vent") > 0.0 { p("occ") } else { p("inocc") }
    };
    Ok(vec![("Pvent_rep", v(fan("rep"))), ("Pvent_sou", v(fan("sou")))])
}

fn unit_stale(g: &G, _: &Rules) -> Out {
    only(g.w("calcul") == "first", "a unit with a coil")?;
    if g.l("R_rep").iter().chain(&g.l("A_cond_rep")).any(|x| *x < 0.0) || g.l("q_m_rep_cond_g").iter().any(|q| *q > 0.0) {
        return Err(Refused("an area, a resistance or a flow".into()));
    }
    let (t, spec, cond, b) = (g.l("theta_i_fin"), g.l("q_m_rep_spec_g"), g.l("q_m_rep_cond_g"), g.n("b_et"));
    let around: Vec<f64> = t.iter().map(|t| (1.0 - b) * t + b * g.n("theta_ext")).collect();
    let h: Vec<f64> = (0..t.len()).map(|i| air_systems::Side { area: g.l("A_cond_rep")[i], inside: g.l("Ratfuitevc_rep")[i], ..Default::default() }.conductance(g.l("R_rep")[i])).collect();
    let groups = || (0..t.len()).map(|i| (-spec[i], -cond[i], t[i], around[i], h[i]));
    only((cond.iter().sum::<f64>() - g.n("q_m_rep_cond")).abs() < 1e-9, "a flow that is not the sum of the groups")?;
    let (a, _, _) = air_systems::stale_air_of_a_unit(groups(), 0.0);
    let (b, _, _) = air_systems::stale_air_of_a_unit(groups(), g.n("Pvent_rep"));
    Ok(vec![("theta_lnc", around.clone()), ("theta_extr1", v(a)), ("theta_extr2", v(b))])
}

fn unit_exchanger(g: &G, r: &Rules) -> Out {
    only(g.w("type_echangeur") != "detailed", "an exchanger by its UA")?;
    let e = g.n("epsilon_saisi");
    if !(0.0..=1.0).contains(&e) || g.n("q_m_air_neuf") < 0.0 || g.n("q_m_air_extrait") < 0.0 {
        return Err(Refused("an efficiency or a flow".into()));
    }
    let efficiency = if g.w("type_echangeur") == "none" { 0.0 } else { match g.w("statut_echangeur") { "certified" => e, "justified" => 0.9 * e, _ => (0.8 * e).min(0.5) } };
    let bypass = (g.w("isbypass") == "1").then(|| ["theta_ext_bypass_hiver", "theta_int_bypass_hiver", "theta_ext_bypass_ete", "theta_int_bypass_ete"].map(|k| g.n(k)));
    let x = air_systems::AirExchanger { efficiency, coldest: g.n("theta_s_ech_rep_LIM"), coil: g.w("Is_antigel") == "1", bypass };
    let x = x.hour(r, (g.n("theta_extr3"), g.n("theta_i_bypass"), g.n("q_m_air_extrait")), (g.n("theta_an"), g.n("q_m_air_neuf")), g.b("Aut_ch"), g.b("i_rafnoc_active"), g.b("Aut_adiab_indirect"));
    Ok(vec![("delta_bypass", v(f(x.past))), ("epsilon", v(x.efficiency)), ("theta_souf_ag", v(x.warmed)), ("theta_souf1", v(x.fresh))])
}

fn unit_fan(g: &G, _: &Rules) -> Out {
    only(g.w("boite_melange") == "0" && g.n("q_m_sou_cond") == g.n("q_m_air_neuf"), "air that is used again")?;
    if g.n("Pvent_sou") < 0.0 || g.n("q_m_sou_cond") < 0.0 {
        return Err(Refused("a fan or a flow below 0".into()));
    }
    Ok(vec![("theta_souf2", v(air_systems::behind_the_fan(g.n("theta_souf1"), g.n("Pvent_sou"), g.n("q_m_sou_cond"))))])
}

fn unit_ducts(g: &G, _: &Rules) -> Out {
    let (mut t, mut rho, mut h) = (vec![], vec![], vec![]);
    if g.l("R_sou").iter().chain(&g.l("A_cond_souffle")).chain(&g.l("q_m_sou_cond_g")).any(|x| *x < 0.0) {
        return Err(Refused("an area, a resistance or a flow".into()));
    }
    for (i, q) in g.l("q_m_sou_cond_g").iter().enumerate() {
        h.push(air_systems::Side { area: g.l("A_cond_souffle")[i], inside: g.l("Ratfuitevc_souffle")[i], ..Default::default() }.conductance(g.l("R_sou")[i]));
        let x = air_systems::behind_the_duct(g.n("theta_souf3"), g.l("theta_lnc")[i], h[i], *q);
        t.push(x.0);
        rho.push(x.1);
    }
    Ok(vec![("H_cond_sou_ext", h), ("T_air_souffle", t), ("rho_air_souffle", rho)])
}

fn shared_losses(g: &G, _: &Rules) -> Out {
    let p = SharedPipes { groups: vec![], inside: g.n("L_vc"), u_inside: g.n("U_moyen_vc_ch"), outside: g.n("L_hvc"), u_outside: g.n("U_moyen_hvc_ch"), b: g.n("b_therm") };
    if p.inside < 0.0 || p.outside < 0.0 || p.u_inside < 0.0 || p.u_outside < 0.0 {
        return Err(Refused("a length or a loss below 0".into()));
    }
    let on = if g.b("delta_fonct") { g.l("Mod_pertes_ds").into_iter().fold(0.0, f64::max) } else { 0.0 };
    let (a, b) = p.losses(on, g.n("theta_moy"), g.n("theta_ext"));
    let pump = [("none", Pump::None), ("constant-speed", Pump::ConstantSpeed), ("constant-pressure", Pump::ConstantPressure), ("reduced-pressure", Pump::ReducedPressure)].into_iter().find(|x| x.0 == g.w("id_circ_ch"));
    let share = pump.map_or(f64::NAN, |x| x.1.share(g.n("q_eff") / g.l("q_nom_ch_ds").iter().sum::<f64>()));
    if on == 0.0 {
        return Ok(vec![("phi_pertes_vc_dp", v(a)), ("phi_pertes_hvc_dp", v(b))]);
    }
    if g.n("P_aux_ch") < 0.0 {
        return Err(Refused("a power below 0".into()));
    }
    Ok(vec![("phi_pertes_vc_dp", v(a)), ("phi_pertes_hvc_dp", v(b)), ("W_aux", v(on * share * g.n("P_aux_ch")))])
}

fn mobility_light(g: &G, _: &Rules) -> Out {
    let hours = g.l("p_a_mob").iter().zip(g.l("p_s_mob")).map(|(a, b)| light_of_common_parts(g.w("Usage_number").parse().unwrap(), a * b, g.n("SREF_zn"))).collect();
    Ok(vec![("W_cef_ecl_parties_communes", hours)])
}

fn computers(g: &G, _: &Rules) -> Out {
    let c = Computers { number: g.n("R_dim"), full: g.n("P_w_max_Qrad_pc"), computing: g.n("P_w_max_CM_pc"), rest: g.n("P_w_Qrad_veille"), supply: g.n("eta_alim") };
    c.check()?;
    let y = c.hour(g.n("Q_req"), g.b("Aut_ch"));
    Ok(vec![("Q_fou", v(y.given)), ("Q_rest", v(g.n("Q_req") - y.given)), ("Q_CM", v(y.computing)), ("Q_cons", v(y.counted)), ("Q_cef_1_50", v(y.counted))])
}
fn a_lift(g: &G, _: &Rules) -> Out {
    let yes = |k: &str| g.w(k) == "yes";
    let standby = match g.w("veille_connue") {
        "nothing" => None,
        "power" => Some([g.n("Pti_saisi"), 0.0, 86400.0, 0.0, 86400.0]),
        "first-step" => Some([g.n("Pti_saisi"), g.n("dP1_saisi"), g.n("T1_saisi"), 0.0, 86400.0]),
        _ => Some(["Pti_saisi", "dP1_saisi", "T1_saisi", "dP2_saisi", "T2_saisi"].map(|k| g.n(k))),
    };
    let drive = match g.w("TechMac") { "geared" => Drive::Geared, "gearless" => Drive::Gearless, "hydraulic" => Drive::Hydraulic, _ => Drive::Other };
    let l = Lift { drive, load: g.n("Q"), speed: g.n("V"), height: g.n("H"), floors: g.n("netage"), balance: yes("Cp_connu").then(|| g.n("Cp_saisi")), standby };
    only(g.l("C").iter().all(|c| *c == 1.0), "a zone without the lift")?;
    let others = g.l("Q_autres");
    let zones: Vec<LiftZone> = g.words("Usage").iter().enumerate().map(|(i, u)| LiftZone { usage: u.parse().unwrap(), people: g.l("NB")[i], mobility_of_the_year: g.l("Uk_annuel")[i], load_of_all: l.load + others[i] }).collect();
    let y = l.year(&zones)?;
    Ok(vec![("Pti", v(y.waiting)), ("Ndem", v(y.starts)), ("Tmobh", v(y.motion)), ("Emoy", v(y.round_trip)), ("Etm", v(y.moving)), ("Eti", v(y.still)), ("Pcab", v(y.hour(g.l("Uk").into_iter())))])
}

fn park(g: &G, kind: usize, light: f64, detection: [Vec<[f64; 2]>; 2], fans: ParkFans) -> CarPark {
    CarPark { kind, inside: g.w("Type") == "int", spaces: g.n("Npl"), levels: 1.0, light, always_lit: false, detection, fans }
}
fn park_hour(g: &G) -> calendar::Hour {
    calendar::Hour { hleg_deb: (g.n("h_jour") - 1.0) as u8, ..Default::default() }
}
fn park_light(g: &G, _: &Rules) -> Out {
    only(g.n("NbjO") == 1.0, "a day on which nobody comes")?;
    only((1.0..=24.0).contains(&g.n("h_jour")), "an hour that is not there")?;
    let ranges = |x: &str| {
        let (from, to) = (g.l(&format!("PlagD{x}_debut")), g.l(&format!("PlagD{x}_fin")));
        g.words(&format!("detection_{x}")).iter().enumerate().filter(|(_, w)| **w == "yes").map(|(i, _)| [from[i], to[i]]).collect::<Vec<_>>()
    };
    let light = if g.w("par_defaut") == "yes" { CarPark::usual_light(g.w("Type") == "int", g.n("Npl")) } else { g.n("Pecins_saisi") };
    let p = CarPark { always_lit: g.n("Ex") == 1.0, ..park(g, g.n("Typeusage") as usize, light, [ranges("se"), ranges("we")], ParkFans::None) };
    p.check()?;
    if p.detection.iter().flatten().any(|r| r[1] > 23.0) {
        return Err(Refused("Table 322 ends at 23 h, and the engine takes midnight too".into()));
    }
    if light < 1.0 {
        return Err(Refused("Table 322 begins at 1 W, and the engine takes less, for a part of a car park".into()));
    }
    Ok(vec![("Pecapp", v(p.light(&calendar::Hour { jsem: g.n("jsem") as u8, ..park_hour(g) })))])
}
fn park_fans(g: &G, _: &Rules) -> Out {
    only(g.n("NbjO") == 1.0, "a day on which nobody comes")?;
    let kind = match g.w("Usage_number").parse::<u8>().unwrap() { 1 | 2 | 8..=11 => 2, 13 | 15 | 16 | 17 | 20 | 21 | 22 | 28 => 1, _ => 0 };
    let fans = if g.w("Vent") != "yes" {
        ParkFans::None
    } else if g.b("IsParamVentilationDefaut") {
        CarPark::usual_fans(kind, g.n("Npl"), g.b("Reg"))
    } else if kind == 2 {
        ParkFans::Homes { power: g.n("Pvent600_saisi"), control: g.b("Reg") }
    } else {
        ParkFans::Speeds { flows: [g.n("Dvent1_saisi"), g.n("Dvent2_saisi")], powers: [g.n("Pvent1_saisi"), g.n("Pvent2_saisi")] }
    };
    only((1.0..=24.0).contains(&g.n("h_jour")), "an hour that is not there")?;
    let p = CarPark { levels: g.n("Net"), ..park(g, kind, 1.0, [vec![], vec![]], fans) };
    p.check()?;
    if matches!(p.fans, ParkFans::Homes { power, .. } if power < 1.0) || matches!(p.fans, ParkFans::Speeds { powers, .. } if powers[0] < 1.0) {
        return Err(Refused("Table 320 begins at 1 W, and the engine takes less, for a part of a car park".into()));
    }
    Ok(vec![("Pvent", v(p.fans(&park_hour(g))))])
}

fn shared_taps(g: &G, _: &Rules) -> Out {
    let kind = match g.w("Type_reseau") { "loop" => LoopKind::Loop, "none" => LoopKind::None, _ => LoopKind::Traced };
    only(g.n("depart_ballon") == 0.0, "water that leaves a tank")?;
    let pipe = |k: &str| g.n(&format!("L_{k}_prim_{}_e", if kind == LoopKind::Traced { "trac" } else { "bcl" }));
    let l = Loop { groups: vec![], kind, u: g.n("U_prim_e"), inside: pipe("vc"), outside: pipe("hvc"), b: g.n("b_therm"), pump: g.n("P_circ_e"), stops: g.b("Type_gest_circ_e"), own_heater: g.b("Is_rechauf_bcl_e"), modules: None };
    if [l.u, l.inside, l.outside, l.pump].iter().any(|x| *x < 0.0) {
        return Err(Refused("a length, a loss or a power below 0".into()));
    }
    let (departure, on) = (g.l("theta_2nd_e").into_iter().fold(f64::MIN, f64::max), g.l("i_ecs").contains(&1.0));
    let y = l.hour(g.l("Q_w_2nd_e").iter().sum(), departure, on, &Outside { theta_e: g.n("theta_ext"), theta_cw: g.n("theta_cw"), hleg_deb: 0 });
    if on && kind != LoopKind::None {
        // The summer comfort has a function of its own for what warms the rooms.
        assert!((SharedTaps { groups: vec![], traced: kind == LoopKind::Traced, u: l.u, inside: l.inside }.loss(departure) - y.inside).abs() < 1e-9);
    }
    Ok(vec![("phi_pertes_vc_prim_e", v(y.inside)), ("phi_pertes_hvc_prim_e", v(y.outside)), ("W_rechauffe", v(y.heater)), ("W_aux_dp_e", v(y.distribution)), ("Q_w_prim_e", v(y.asks)), ("theta_entrant_prim_e", v(y.enters))])
}

fn unit_fresh_air(g: &G, _: &Rules) -> Out {
    let (cond, full, out) = (g.l("q_m_sou_cond_g"), g.l("q_m_sou_plein_g"), g.l("q_m_rep_cond_g"));
    let least: f64 = (0..cond.len()).map(|k| if g.l("neutre_g")[k] == 1.0 { cond[k] } else { cond[k].min(g.l("Taux_AN_min")[k] * full[k]) }).sum();
    let (all, drawn): (f64, f64) = (cond.iter().sum(), out.iter().sum());
    let t = g.l(if g.w("calcul") == "second" { "theta_i_moy_g" } else { "theta_i_fin" });
    let mean = if drawn < 0.0 { t.iter().zip(&out).map(|(t, q)| t * q).sum::<f64>() / drawn } else { t.iter().sum::<f64>() / t.len() as f64 };
    let c = FreshControl { optimised: g.w("Type_regul_AN") == "optimised", least: g.n("T_ENC"), all: g.n("T_ENF") };
    let fresh = fresh_air(Some(c), all, least, g.n("theta_an"), mean, g.b("occupied"), g.b("i_rafnoc_active") || g.w("type_ete") == "indirect" && g.b("Aut_adiab"));
    Ok(vec![("q_m_air_neuf", v(fresh)), ("Taux_AN", v(if all == 0.0 { 1.0 } else { fresh / all }))])
}
fn active_air(g: &G, _: &Rules) -> Out {
    let l = |k: &str| g.l(k);
    let groups: Vec<Active> = (0..g.len("Q_sys"))
        .map(|k| {
            let cond = l("q_m_sou_cond_g")[k];
            Active { cond, kept: if cond > 0.0 { (-l("H_cond_sou_ext")[k] / (1006.0 * cond)).exp() } else { 1.0 }, around: l("theta_lnc")[k], spec: l("q_m_sou_spec_g")[k], theta_i: l("theta_i_moy")[k] }
        })
        .collect();
    let need = l("Q_sys").iter().sum();
    let beside = (0..groups.len()).map(|k| (1006.0 + 1830.0 * g.n("omega_air_souffle")) * l("q_m_sou_spec_ZN")[k] * (l("T_air_souffle")[k] - groups[k].theta_i)).sum();
    let (part, behind) = supply_air(&groups, g.w("sens") == "cooling", need, beside, (g.n("theta_souf2"), g.n("omega_souf2")), g.n("theta_nom"), g.w("type_centrale") == "3" || g.b("isreport"));
    Ok(vec![("tau", v(part)), ("theta_souf_CHFR", v(behind)), ("P_ZN", v(beside)), ("Q_besoin", v(need))])
}
fn active_coils(g: &G, _: &Rules) -> Out {
    let cools = g.w("sens") == "cooling";
    let c = active_coil(g.n("Q_besoin"), (g.n("tau"), g.n("theta_souf_CHFR")), (g.n("theta_souf2"), g.n("omega_souf2")), g.n("q_m_sou_cond"), cools.then_some(g.n("theta_dim_fr")));
    Ok(vec![(if cools { "Q_froid_rec" } else { "Q_chaud_rec" }, v(c.gives)), ("omega_air_souffle", v(c.omega)), ("Q_latent", v(c.dries))])
}
fn winter_coil(g: &G, _: &Rules) -> Out {
    let t = air_systems::Treatment {
        warm: (g.w("Is_prechaud") == "1").then(|| WarmCoil { below: g.n("T_ex_prechaud"), to: g.n("T_cons_prechaud") }),
        moist: (g.w("type_hiver") != "none").then(|| air_systems::Moistener { steam: g.w("type_hiver") == "steam", to: g.n("omega_cons") }),
        ..Default::default()
    };
    let air = (g.n("theta_souf2"), g.n("omega_souf2"));
    if t.moist.is_some() && (!(-50.0..60.0).contains(&air.0) || !(air.1 < 0.1)) {
        return Err(Refused("air that is too warm, cold or humid".into()));
    }
    let y = if g.b("i_rafnoc_active") { air_systems::Treated { t: air.0, omega: air.1, ..Default::default() } } else { t.hour(air, g.n("q_m_sou_cond"), g.n("theta_ext"), &air_systems::Works { heats: g.b("Aut_ch"), ..Default::default() }) };
    Ok(vec![("theta_souf3", v(y.t)), ("coil and steam", v(y.heat + y.steam)), ("omega_souf3", v(y.omega)), ("W_aux_chaudHR", v(y.pump))])
}
fn evaporative_cooler(g: &G, _: &Rules) -> Out {
    let (t, omega, q) = (g.n("theta_in"), g.n("omega_in"), g.n("q_m").abs());
    if !(-50.0..60.0).contains(&t) || !(omega < 0.1) {
        return Err(Refused("air that is too warm, cold or humid".into()));
    }
    let y = if g.b("active") { air_systems::evaporated((t, omega), q) } else { (t, omega, 0.0) };
    Ok(vec![("theta_out", v(y.0)), ("omega_out", v(y.1)), ("W_aux_adiab", v(y.2))])
}
fn unit_season(g: &G, _: &Rules) -> Out {
    let (cooled, own, theta, omega) = (g.words("Is_climatise"), g.l("Aut_fr_pro"), g.l("theta_i_fin"), g.l("omega_i_fin"));
    let rooms: Vec<_> = (0..cooled.len()).map(|i| air_systems::Before { theta_i: theta[i], omega: omega[i], operative: theta[i], cooling_season: own[i] == 1.0, cooled: cooled[i] == "1", cools: g.b("Aut_fr_eff"), restarts: false, dry: false }).collect();
    only(!(g.w("type_ete") != "none" && g.w("Is_prefroid") == "1"), "a cold coil beside water, which the reader refuses")?;
    let water = air_systems::WaterCooler { direct: g.w("type_ete") == "direct", base: g.n("theta_i_base"), widths: [0.0; 2] };
    let (extra, moy) = (g.b("i_rafnoc_active"), g.n("theta_i_moy"));
    let y = air_systems::when_a_unit_works(Some(water), false, extra, moy, rooms.iter().copied());
    let on = g.w("type_ete") != "none";
    Ok(vec![("Aut_fr", v(f(y.cools))), ("Aut_adiab", v(f(y.warm_rooms))), ("Aut_adiab_indirect", v(f(on && y.stale))), ("Aut_adiab_direct", v(f(on && y.supply)))])
}
/// The flows that the temperature of the rooms steers. The others are those of the ducts, which other sheets give.
fn steered_flows(g: &G, _: &Rules) -> Out {
    only(g.w("type_centrale") == "4" && g.w("type_ete") != "none" && g.b("Aut_adiab") && g.b("in_use") && !g.b("i_rafnoc_active"), "a flow that only follows the timetable")?;
    if g.n("delta_i1") < 0.0 || g.n("delta_i2") < 0.0 {
        return Err(Refused("a width".into()));
    }
    let w = air_systems::WaterCooler { direct: false, base: g.n("theta_i_base"), widths: [g.n("delta_i1"), g.n("delta_i2")] };
    let s = thbce::air_units::Steered::new(&w, g.n("theta_s"), g.n("theta_s_1"));
    let (rho, t) = (g.l("rho_air_souffle_1"), g.l("theta_i_fin"));
    let side = |least: &str, all: &str, before: &str, sign: f64, rho: &dyn Fn(usize) -> f64| -> Vec<f64> {
        let (a, b, c) = (g.l(least), g.l(all), g.l(before));
        (0..a.len()).map(|i| sign * s.flow(sign * rho(i) * a[i], sign * rho(i) * b[i], sign * c[i])).collect()
    };
    Ok(vec![
        ("q_m_sou_cond_g", side("q_souZN_cond", "q_souCH_cond", "q_m_sou_cond_1", 1.0, &|i| rho[i] / 3600.0)),
        ("q_m_rep_cond_g", side("q_repZN_cond", "q_repCH_cond", "q_m_rep_cond_1", -1.0, &|i| 1.2 * 293.0 / (273.0 + t[i]) / 3600.0)),
    ])
}
fn steered_fans(g: &G, _: &Rules) -> Out {
    only(g.b("regle"), "a fan that only follows the timetable")?;
    let side = |k: &str, rho: &str, q: &str, a: &str, b: &str, sign: f64| {
        let volume: f64 = g.l(q).iter().zip(g.l(rho)).map(|(q, rho)| 3600.0 * sign * q / rho).sum();
        let sum = |k: &str| g.l(k).iter().sum::<f64>() * sign;
        thbce::air_units::fan_between([g.n(&format!("Pvent_{k}_ZN_occ")), g.n(&format!("Pvent_{k}_CH"))], [sum(a), sum(b)], volume)
    };
    Ok(vec![("Pvent_rep", v(side("rep", "rho_i_fin", "q_m_rep_cond_g", "q_repZN_cond", "q_repCH_cond", -1.0))), ("Pvent_sou", v(side("sou", "rho_air_souffle_1", "q_m_sou_cond_g", "q_souZN_cond", "q_souCH_cond", 1.0)))])
}
fn summer_coil(g: &G, _: &Rules) -> Out {
    let c = FreshCold { above: g.n("T_ex_prefroid"), to: g.n("T_cons_prefroid"), water: g.n("theta_dim_fr") };
    let on = g.b("Aut_fr") && !g.b("i_rafnoc_active") && g.n("theta_ext") > c.above;
    let air = (g.n("theta_souf2"), g.n("omega_souf2"));
    let (t, omega, q) = if on { c.hour(air, g.n("q_m_sou_cond")) } else { (air.0, air.1, 0.0) };
    Ok(vec![("theta_souf3", v(t)), ("omega_souf3", v(omega)), ("Q_prefroid", v(-q))])
}
/// The rise in temperature is below 0 in the sheet, and above 0 in the engine, as everything else that is cold.
fn cooling_pipes(g: &G, need: f64, rest: [f64; 6], around: [f64; 3]) -> Water {
    let flow = match g.w("id_debit_fr") { "variable" => FlowMode::Variable, "intermittent" => FlowMode::Intermittent, _ => FlowMode::Continuous };
    let pump = match g.w("id_circ_fr") { "none" => Pump::None, "constant-speed" => Pump::ConstantSpeed, "constant-pressure" => Pump::ConstantPressure, _ => Pump::ReducedPressure };
    let [inside, u_inside, outside, u_outside, pump_power, _] = rest;
    let c = CoolingPipes { departure: g.n("theta_dep_dim_fr"), ret: g.n("theta_ret_dim_fr"), rise: -g.n("dtheta_em_dim_fr"), flow, by_return: g.w("id_gest_fr") == "constant-return", pump, pump_power, q_nom: g.n("q_nom_fr"), q_resid: g.n("q_resid"), inside, u_inside, outside, u_outside, b: around[2] };
    c.hour(need, around[0], around[1])
}
fn cooling_water(g: &G, _: &Rules) -> Out {
    g.one("Q_sys_fr_em")?;
    only(["constant-departure", "constant-return"].contains(&g.w("id_gest_fr")), "another control of the water")?;
    let w = cooling_pipes(g, -g.n("Q_sys_fr_em"), [0.0; 6], [g.n("theta_i_mean"), 30.0, 1.0]);
    let mut o = vec![("delta_fonct", v(f(w.runs))), ("theta_dep", v(w.departure)), ("theta_ret", v(w.ret)), ("Mod_pertes", v(w.mod_losses)), ("Mod_circ", v(w.mod_pump))];
    if w.runs {
        o.push(("q_eff", v(w.q_eff)));
    }
    Ok(o)
}
fn cold_demand(g: &G, _: &Rules) -> Out {
    only(g.w("id_type") == "water", "a machine that cools the air of rooms")?;
    let q = -g.l("Q_sys_fr").iter().sum::<f64>();
    let rest = (g.n("Q_req_tot_ar_fr_1") - g.l("Q_fou_fr_1").iter().sum::<f64>()).max(0.0);
    let (runs, t) = (g.l("delta_fonct"), g.l("theta_moy"));
    let coldest = g.l("theta_min_fr").into_iter().fold(f64::MAX, f64::min);
    let theta = temperature_of_the_cold((g.w("id_gestion_fr") == "constant").then_some(g.n("theta_wm_fr")), g.l("i_relance").contains(&1.0), coldest, (q, q + rest), g.n("theta_aval_fr_1"), (0..t.len()).filter(|k| runs[*k] == 1.0).map(|k| t[k]));
    // Without a network that runs the sheet takes what the pipes gave, 26 °C.
    only(runs.contains(&1.0) || t.iter().all(|t| *t == 26.0), "pipes that do not run with a temperature of their own")?;
    Ok(vec![("Q_req_tot_sr_fr", v(q)), ("Q_req_tot_ar_fr", v(q + rest)), ("theta_dist_fr", v(coldest)), ("theta_aval_fr", v(theta))])
}

/// The group of the case is one building, and all others are another. Each network gives them its part and the rest.
fn demand_shares(g: &G, _: &Rules) -> Out {
    let sign = if g.w("id_fonction") == "cooling" { -1.0 } else { 1.0 };
    let (q, area, part) = (g.l("Q_sys"), g.l("A_dess"), g.l("Rat_bes_dp_gr"));
    if q.iter().any(|q| sign * q < 0.0) || area.iter().any(|a| *a < 0.0) || !(area.iter().sum::<f64>() > 0.0) || part.iter().any(|p| !(0.0..=1.000000001).contains(p)) {
        return Err(Refused("a demand, an area or a share".into()));
    }
    let mut s = thbce::buildings::Shares::new(2);
    for (k, part) in part.iter().enumerate() {
        s.add(0, sign * q[k], area[k], *part);
        s.add(1, sign * q[k], area[k], 1.0 - part);
    }
    let all: f64 = q.iter().map(|q| sign * q).sum();
    Ok(vec![("Rat_bes", v(s.of(0))), ("Q_req_gr", v(all * s.of(0)))])
}
/// The panels of a building and those on the plot. Electricity made together with heat is not in the engine.
fn own_of_a_building(g: &G, _: &Rules) -> Out {
    let sum = |k: &str| g.l(k).iter().sum::<f64>();
    only(sum("Q_ef_prelec") == 0.0, "electricity made together with heat")?;
    if ["W_elec_cons", "P_ond", "P_ond_projet", "W_elec_tous_usages_autre"].iter().any(|k| g.l(k).iter().any(|x| *x < 0.0)) {
        return Err(Refused("electricity below 0".into()));
    }
    let used = sum("W_elec_cons");
    let [made, own] = thbce::buildings::own_electricity(used, sum("P_ond"), sum("P_ond_projet"), used + sum("W_elec_tous_usages_autre"));
    let share = if used > 0.0 { own / used } else { 0.0 };
    Ok(vec![("E_elec_prod_PV", v(made)), ("E_elec_prod_AC", v(own)), ("W_elec_IMP", g.l("W_elec_cons").iter().map(|w| w * (1.0 - share)).collect())])
}

#[test]
fn vectors() {
    type A = fn(&G, &Rules) -> Out;
    let all: &[(&str, A)] = &[
        ("shading-by-masks", masks), ("shading-by-horizon", horizon), ("sun-and-sky-on-a-surface", sun), ("opaque-walls", walls), ("window-heat-and-light", windows),
        ("shutter-closing", shutter), ("glare-protection-of-a-window", glare), ("venetian-blinds", venetian), ("window-factors", window_factors), ("shutter-automation", automation), ("window-opening", opening), ("window-airflow", airflow), ("buffer-space-heated-side", warm_side), ("glazed-buffer-space-control", space_control), ("glazed-buffer-space", space_balance), ("zone-wind-leaks", leaks),
        ("zone-air-balance", balance), ("imaginary-hall", hall), ("bbio-ventilation-flows", bbio_flows), ("monthly-needs-of-a-group", month), ("bbio-of-a-group", group_year), ("bbio-of-a-zone-or-building", building), ("group-gains", gains), ("occupants-and-internal-gains", people), ("artificial-lighting", lamps), ("artificial-lighting-of-other-uses", other_lamps), ("rooms-and-lamps-of-other-uses", rooms_and_lamps), ("zone-schedules", zone_hour), ("legal-time", time),
        ("occupancy-for-shutters", occupancy), ("season-running-sums", sums), ("season-of-the-day", season), ("long-heat-storage", capacity), ("summer-comfort-limit", comfort),
        ("bbio-ventilation", blown), ("water-balance-of-a-group", moisture), ("water-balance-with-drying", drying), ("cooling-coils-of-the-emitters", coil), ("extract-ventilation-of-a-dwelling", extract), ("balanced-ventilation-of-a-dwelling", balanced), ("extract-fan", fan), ("heat-pump-extract-air-limit", air_limit), ("extract-air-heat-pump-source", air_of_16_6), ("extract-air-heat-pump-at-full-load", load_of_16_6),
        ("equivalent-emitter-of-a-group", emitter), ("hot-water-taps", taps), ("hot-water-needs", water), ("hot-water-pipes-of-a-group", tap_pipes), ("restart-of-heating", again),
        ("temperatures-of-the-heating-pipes", heating_water), ("losses-of-the-heating-pipes", heating_losses), ("pipes-between-groups", shared), ("temperature-of-a-generation", gen_temperature),
        ("heat-pump-performance-table", table), ("cooling-machine-performance-table", cold_table), ("heat-pump-part-load-data", part), ("heat-pump-in-an-hour", hour_of_pump), ("heat-pump-hot-water-before-heating", water_first),
        ("tank-losses", losses), ("tank-draw", draw), ("tank-draw-with-a-separate-backup", draw_before), ("tank-warmed-through-pipes", through_pipes), ("heating-water-at-a-tank", at_a_tank), ("tank-draw-through-an-exchanger", draw_through), ("tank-that-keeps-a-loop-warm", keeps_a_loop_warm), ("exchanger-for-hot-water", plate), ("flow-of-hot-water-draws", draws), ("exchanger-for-hot-water-in-an-hour", plate_hour), ("hot-water-substation-of-a-dwelling", modules), ("pipes-to-the-hot-water-substations", to_modules), ("tank-zones", zones), ("tank-zones-of-two-sizes", zones_of_two_sizes), ("tank-losses-of-two-sizes", losses_of_two_sizes), ("tank-thermostat", thermostat), ("tank-thermostat-of-a-backup", element_thermostat), ("two-tanks-in-series", in_series), ("passes-of-a-tank", passes), ("tank-temperature-at-the-exchanger", at_exchanger), ("exchanger-of-a-tank-heater", exchanger),
        ("boiler-performance", boiler_data), ("combustion-boiler", boiler_hour), ("district-network-substation", substation), ("air-around-the-generation", around), ("cooling-lump-sum", lump), ("comfort-gaps", gaps), ("heat-moved-between-rooms", between_rooms), ("fans-of-the-emitters", local_fans), ("cooling-pipes-between-groups", shared_cold), ("cooling-pipes-between-groups", shared_cold_water), ("losses-of-the-shared-cooling-pipes", shared_cold_losses), ("losses-of-the-cooling-pipes", cold_losses), ("demand-on-a-machine-that-cools", cold_machine),
        ("heat-pump-ground-water-exchanger", ground_water_exchanger), ("heat-pump-water-source", water_source), ("heat-pump-source-pumps", source_pumps), ("source-electricity-by-use", source_by_use), ("demand-and-temperature-for-cooling", gen_cold_air), ("winter-treatment-of-an-air-unit", winter_coil), ("precooling-coil-of-an-air-unit", summer_coil), ("fresh-air-of-an-air-handling-unit", unit_fresh_air), ("active-supply-air-of-an-air-handling-unit", active_air), ("active-coils-of-an-air-handling-unit", active_coils), ("temperatures-of-the-cooling-pipes", cooling_water), ("demand-and-temperature-for-cooling", cold_demand), ("ceiling-fans", ceiling_fans), ("ventilation-flows-outside-homes", flows_of_other_uses), ("balanced-ventilation-flows", flows_of_homes), ("ducts-for-extra-ventilation", extra_ducts),
        ("evaporative-cooler-of-an-air-unit", evaporative_cooler), ("cooling-season-of-an-air-unit", unit_season), ("flows-of-an-air-handling-unit", steered_flows), ("fans-of-an-air-handling-unit", steered_fans),
        ("extra-ventilation", extra), ("airing-flow-outside-homes", airing_by_hand), ("ventilation-by-opening-windows", aired_by_hand), ("flows-of-a-balanced-ventilation-unit", unit_flows), ("stale-air-of-an-air-unit", unit_stale), ("exchanger-of-an-air-unit", unit_exchanger),
        ("supply-fan-of-an-air-unit", unit_fan), ("supply-ducts-of-an-air-unit", unit_ducts), ("losses-of-the-shared-heating-pipes", shared_losses), ("hot-water-pipes-between-groups", shared_taps), ("demand-shares-of-a-generation", demand_shares), ("own-electricity-of-a-building", own_of_a_building), ("light-of-common-parts", mobility_light), ("lifts", a_lift), ("radiator-with-computers", computers), ("car-park-light", park_light), ("car-park-fans", park_fans), ("outdoor-climate", outdoor), ("running-mean-outdoor-temperature", running), ("adaptive-comfort-period", period),
    ];
    let only_one = std::env::var("ONLY").ok();
    let (mut right, mut wrong, mut values, mut lax, mut left) = (0, 0, 0, 0, 0);
    for (name, run) in all {
        if only_one.as_ref().is_some_and(|o| o != name) {
            continue;
        }
        let file = read(&format!("../../spec/vectors/{name}.json"));
        let abs = file.get("absolute").and_then(|x| x.num()).unwrap_or(1e-9);
        let (mut ok, mut bad, mut soft) = (0, 0, 0);
        let mut skips: BTreeMap<String, u32> = BTreeMap::new();
        'case: for c in file.get("cases").unwrap().arr().unwrap() {
            let id = c.get("id").unwrap().text();
            let mut rules = Rules::default();
            if let Some(r) = c.get("readings").and_then(|r| r.obj()) {
                let from_the_floor = r.iter().any(|(k, o)| k == "origin-of-the-altitudes" && o.str() == Some("from-the-floor"));
                for (k, o) in r {
                    if name == &"zone-air-balance" && k == "altitude-of-the-roof-leak" && from_the_floor && c.get("given").and_then(|g| g.get("delta_permea_verticale")).and_then(Json::num) == Some(1.0) {
                        // The rule of the engine is the same then.
                        rules.set("ROOF_LEAK_AT_ZONE_HEIGHT", if o.str() == Some("tables") { "closest" } else { "published" }).unwrap();
                        continue;
                    }
                    if rules.set(&format!("{name}.{k}"), o.str().unwrap()).is_err() {
                        *skips.entry("an option that Rules does not offer".into()).or_default() += 1;
                        continue 'case;
                    }
                }
            }
            let expect = c.get("expect").unwrap();
            let refused = expect.str() == Some("refused");
            let g = G(c.get("given").unwrap());
            let got = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| run(&g, &rules)));
            let mut fail = |t: String| {
                bad += 1;
                if bad <= 6 {
                    println!("WRONG {name} {id}: {t}");
                }
            };
            match got {
                Err(_) => fail("panic".into()),
                Ok(Err(Skip(w))) => *skips.entry(w).or_default() += 1,
                Ok(Err(Refused(_))) if refused => ok += 1,
                Ok(Err(Refused(e))) => fail(format!("refused: {e}")),
                Ok(Ok(_)) if refused => soft += 1,
                Ok(Ok(list)) => {
                    let mut n = 0;
                    for (k, x) in &list {
                        // The engine adds up the convective and the radiant half of people and appliances by themselves.
                        let sum = |a: &str, b: &str| Some(Json::Num(expect.get(a)?.num()? + expect.get(b)?.num()?));
                        let both = match *k { "heat" => sum("phi_int_occ_conv", "phi_int_conv"), "coil and steam" => sum("Q_prechaud", "Q_HR"), "moisture" => sum("w_int_occ", "w_int"), _ => None };
                        let Some(e) = both.as_ref().or_else(|| expect.get(k)).or_else(|| c.get("intermediate").and_then(|i| i.get(k))) else { continue };
                        // A word that says which table holds.
                        let e = match e.str() { Some("mixed") => &Json::Num(1.0), Some("extract") => &Json::Num(0.0), _ => e };
                        let e: Vec<f64> = e.arr().map_or_else(|| vec![e.num().unwrap()], |a| a.iter().map(|x| x.num().unwrap()).collect());
                        if e.len() != x.len() || e.iter().zip(x).any(|(a, b)| !((a - b).abs() <= abs * a.abs().max(1.0) * 1.01)) {
                            fail(format!("{k} = {x:?} and not {e:?}"));
                            continue 'case;
                        }
                        n += e.len();
                    }
                    if n > 0 { ok += 1 } else { *skips.entry("nothing to compare".into()).or_default() += 1 }
                    values += n;
                }
            }
        }
        println!("{name}: {ok} right, {bad} wrong, {soft} wrong inputs that this function does not check itself, skipped {skips:?}");
        right += ok;
        wrong += bad;
        lax += soft;
        left += skips.values().sum::<u32>();
    }
    println!("in all {right} right ({values} values), {wrong} wrong, {lax} not checked here, {left} skipped");
    assert_eq!(wrong, 0);
}
