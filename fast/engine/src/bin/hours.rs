//! hours PROJECT TIMETABLES TYPICAL HOT Th-B|Th-C|Th-D [set or component.reading=option follow:STATES.csv ...]: every hour as CSV.
use thbce::{house::*, json, project, rules::Rules, schedule, seasons::Calc};

fn main() -> Result<(), String> {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let file = |p: &str| std::fs::read_to_string(p).map_err(|e| format!("{p}: {e}"));
    let house = project::read(&json::parse(&file(&a[0])?)?)?;
    let mut rules = Rules::default();
    let mut follow = None;
    for r in &a[5..] {
        if let Some(f) = r.strip_prefix("follow:") {
            let row = |l: &str| -> Result<[f64; 4], String> {
                let v = l.split(',').map(|x| x.parse::<f64>().map_err(|e| e.to_string())).collect::<Result<Vec<_>, _>>()?;
                v.try_into().map_err(|_| "follow: four numbers a line".to_string())
            };
            follow = Some(file(f)?.lines().map(row).collect::<Result<Vec<_>, _>>()?);
            continue;
        }
        match r.split_once('=') {
            Some((k, v)) => rules.set(k, v)?,
            None => rules = Rules::named(r)?,
        }
    }
    let mut e = Engine::new(rules.clone(), schedule::read(&json::parse(&file(&a[1])?)?)?);
    e.follow = follow;
    e.set_weather(false, project::weather_csv(&file(&a[2])?)?)?;
    e.set_weather(true, project::weather_csv(&file(&a[3])?)?)?;
    let calc = match a[4].as_str() { "Th-B" => Calc::ThB, "Th-C" => Calc::ThC, _ => Calc::ThD };
    let nw = house.shell.windows.len();
    print!("h_gei,h_ges,theta_e,air_w,phi_sl,phi_sh,slow,conv,rad,f_s1,free_op,i_mean,s_mean,i_end,s_end,mq_end,heat,cold,lamps,aut_ch,aut_fr,saison,omega,open_flow,moved,neuf,p_ib,limit,t1,t2,t3,t4,ch_brut,mq_prev,offset,el_ch,el_ecs,el_pump");
    for k in 0..nw {
        print!(",s1_{k},s2_{k},s3_{k},li_{k},q_{k},a_{k},etp_{k}");
    }
    println!();
    e.look(calc, &house, |t| {
        let (i, n) = (t.input, &t.asked.now);
        let phi_i = 0.1 * t.gains.f_s1 + t.gains.f_s3 + t.gains.conv;
        let v = [i.h_gei, i.h_ges, i.theta_e, phi_i + i.h_gei * (i.theta_ei_eq - i.theta_e), i.phi_sl, i.phi_sh, i.phi_slow, t.gains.conv, t.gains.rad, t.gains.f_s1, t.free.op_mean(&rules),
            n.i_mean, n.s_mean, n.i_end, n.s_end, n.mq_end, t.asked.need.q_sys_ch, -t.asked.need.q_sys_fr, t.asked.lamps, t.asked.aut_ch_eff as u8 as f64, t.aut_fr as u8 as f64, t.saison as f64, t.omega, t.open_flow, t.moved.q_repris,
            t.flows.q_m_neuf_def + t.flows.q_m_neuf_ea, t.p_ib, t.limit.0, t.tank[0], t.tank[1], t.tank[2], t.tank[3], t.asked.need.ch_brut, i.theta_mq_previous, t.limit.1, t.used[0], t.used[1], t.used[2]];
        let mut l: Vec<String> = v.iter().map(|x| format!("{x:e}")).collect();
        for b in t.bays {
            l.extend(b.iter().map(|x| format!("{x:e}")));
        }
        println!("{}", l.join(","));
    })?;
    Ok(())
}
