use std::rc::Rc;
use thbce::{air::*, calendar, envelope::*, invented, json, openings::*, room::*, rules::Rules, schedule, seasons::Calc, shutters::*, solar::Masks, year::*};

#[test]
fn bbio_of_the_invented_house() {
    let spec = "../../spec/year/";
    let t = json::parse(&std::fs::read_to_string(format!("{spec}scenarios.json")).unwrap()).unwrap();
    let rules = Rules::default();
    let hours = calendar::year();
    let tt = schedule::read(&t).unwrap();
    let sch = schedule::schedule(&rules, &tt, &hours);
    let climate = invented::weather(false).climate(&rules, 100.0, "45").unwrap();
    let m = Masks { l_p: 1.0, h_p: 1.0, ..Masks::default() };
    let wall = |a, u, position, beta, alpha, s, sheltered| Wall { area: a, u, b: 1.0, position, beta, alpha, s_c: s, s_e: s, sheltered, masks: m.clone() };
    use Position::*;
    let walls = vec![
        wall(17.0, 0.2, Vertical, 90.0, 0.0, 0.012, false),
        wall(21.0, 0.2, Vertical, 90.0, 90.0, 0.012, false),
        wall(23.0, 0.2, Vertical, 90.0, 180.0, 0.012, false),
        wall(21.0, 0.2, Vertical, 90.0, 270.0, 0.012, false),
        wall(100.0, 0.13, Upward, 0.0, 0.0, 0.008, false),
        wall(100.0, 0.2, Downward, 180.0, 0.0, 0.0, true),
    ];
    let bridges: Vec<Bridge> = [0.0, 90.0, 180.0, 270.0].iter().map(|a| Bridge { length: 20.0, psi: 0.1, b: 1.0, alpha: *a, beta: 90.0, s_c: 0.004, s_e: 0.004, sheltered: false, masks: m.clone() }).collect();
    let sp = Factors { sw1: 0.42, sw2: 0.05, sw3: 0.0, tli: 0.6, tlid: 0.0 };
    let ap = Factors { sw1: 0.01, sw2: 0.04, sw3: 0.0, tli: 0.0, tlid: 0.0 };
    let windows: Vec<Window> = [(8.0, 0.0, 0.5), (4.0, 90.0, 0.0), (2.0, 180.0, 0.0), (4.0, 270.0, 0.0)]
        .iter()
        .map(|(a, al, d)| Window {
            area: *a, alpha: *al, beta: 90.0, u_sp: (1.3, 1.6), u_ap: (1.0, 1.2), sp: [sp; 2], ap: [ap; 2],
            protection: Protection::Shutter, outside: true, control: Control::Motor, second: false, rouvmax: 0.4,
            opening: OpeningKind { automatic: false, override_possible: true, br: 1, own: None }, passage: 1,
            masks: Masks { l_p: a / 2.0, h_p: 2.0, d_hm: *d, ..Masks::default() },
        })
        .collect();
    let mut suns = Suns::default();
    let alb = [0.2, 0.2];
    let o = opaque(&rules, &mut suns, &climate, Calc::ThB, &walls, &bridges, alb).unwrap();
    let panes: Vec<Rc<WindowYear>> = windows.iter().map(|w| Rc::new(window_year(&rules, &mut suns, &climate, Calc::ThB, w, alb, 100.0))).collect();
    let (am, cm) = daily_inertia("medium").unwrap();
    let leaks = zone_wind_leaks(2.5, 0.3, 0.5, o.a_facade + 18.0, o.a_roof);
    let inlets = Inlets { self_regulating: false, m: 0.0, m_prime: 0.0, dp_1: 20.0, dp_2: 100.0, r: 1.0 };
    let q = bbio_ventilation_flow(165.0, 90.0);
    let rooms = Rooms {
        rules: &rules, calc: Calc::ThB, hours: &hours, schedule: &sch, climate: &climate, opaque: &o, windows: &windows, panes: &panes,
        room: Room::new(100.0, am, cm, o.h, 18.0).unwrap(),
        balance: AirBalance::new(&rules, leaks, inlets, 100.0, 0.3, 2.5).unwrap(),
        volume: 250.0, a_z: 100.0, n_adeq: schedule::adult_equivalents(&rules, 100.0, 1.0),
        q_occ: tt.q_max_occ, w_occ: tt.w_max_occ, q_proc: tt.q_max_proc, w_proc: tt.w_max_proc,
        theta_iifr_plus: tt.theta_iifr[0], i_clim: true, httf: draught_height(&rules, true, 2.0), heat: Emitter::BBIO, cold: Emitter::BBIO, limits: None, fans: &[], storage: None, omega_first: None, start: None, op_start: 19.0, inner: &[], h_bays: 0.0, follow: None, first_hour_only: false,
    };
    let mut plant = BbioPlant { climate: &climate, q_souffle: q, q_repris: q };
    let t0 = std::time::Instant::now();
    let r = run(&rooms, &mut plant, |_| {}).unwrap();
    println!("loop {:?}", t0.elapsed());
    let y: Vec<f64> = (0..3).map(|k| r.months.iter().map(|m| m[k]).sum::<f64>() / 100.0 / 1000.0).collect();
    println!("ch {} fr {} ecl {} Bbio {}", y[0], y[1], y[2], 2.0 * y[0] + 2.0 * y[1] + 5.0 * y[2]);
    println!("{:?} {:?} first open {} heating {} cooling {} open {}", r.dates, r.changes, r.first_open, r.hours_heating, r.hours_cooling, r.hours_open);
    for m in r.months { println!("{:?}", m.map(|x| x / 1e5)); }
}
