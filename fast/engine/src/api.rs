//! Text in, JSON out: what a page in a browser needs. `web.rs` hands it to JavaScript.

use crate::house::*;
use crate::rules::Rules;
use crate::seasons::Calc;
use crate::year::{RoomsResult, Trace};
use crate::{invented, json, project, schedule};
use std::fmt::Write;

#[derive(Default)]
pub struct Session {
    engine: Option<Engine>,
}

fn text(s: &str) -> String {
    let mut o = String::from("\"");
    for c in s.chars() {
        match c {
            '"' | '\\' => {
                o.push('\\');
                o.push(c)
            }
            c if (c as u32) < 32 => o.push(' '),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}

fn months(r: &RoomsResult, k: usize) -> String {
    let l: Vec<String> = r.months.iter().map(|m| format!("{}", m[k] / 1000.0)).collect();
    format!("[{}]", l.join(","))
}

fn seasons(r: &RoomsResult) -> String {
    let l: Vec<String> = r.changes.iter().map(|c| format!("{{\"day\":{},\"heating\":{},\"cooling\":{}}}", c.0, c.1, c.2)).collect();
    format!("[{}]", l.join(","))
}

fn tank(t: &Trace) -> String {
    if t.tank[0].is_nan() { "null".into() } else { format!("[{},{},{},{}]", t.tank[0], t.tank[1], t.tank[2], t.tank[3]) }
}

impl Session {
    fn engine(&mut self) -> Result<&mut Engine, String> {
        self.engine.as_mut().ok_or("give the timetables first".into())
    }

    /// The timetables of the use of a home. Forgets everything else but the weather that comes after.
    pub fn timetables(&mut self, t: &str) -> Result<(), String> {
        let t = schedule::read(&json::parse(t)?)?;
        let old = self.engine.take();
        let mut e = Engine::new(old.as_ref().map_or(Rules::default(), |o| o.rules.clone()), t);
        if let Some(mut o) = old {
            for (k, w) in o.take_weather().into_iter().enumerate() {
                if let Some(w) = w {
                    e.set_weather(k == 1, w)?;
                }
            }
        }
        self.engine = Some(e);
        Ok(())
    }

    /// Weather of the typical year, or with `hot` of the year for the summer comfort: 10 columns, or "invented".
    pub fn weather(&mut self, hot: bool, t: &str) -> Result<(), String> {
        let w = if t == "invented" { invented::weather(hot) } else { project::weather_csv(t)? };
        self.engine()?.set_weather(hot, w)
    }

    /// Another answer to a question that the text leaves open, "component.reading=option".
    pub fn rule(&mut self, t: &str) -> Result<(), String> {
        let (k, v) = t.split_once('=').ok_or("a rule is written component.reading=option")?;
        let e = self.engine()?;
        let mut rules = e.rules.clone();
        rules.set(k.trim(), v.trim())?;
        e.set_rules(rules);
        Ok(())
    }

    pub fn forget(&mut self) -> Result<(), String> {
        self.engine()?.forget();
        Ok(())
    }

    /// Bbio, and with `all` DH and Cep as well.
    pub fn calculate(&mut self, t: &str, all: bool) -> Result<String, String> {
        let house = project::read(&json::parse(t)?)?;
        let e = self.engine()?;
        let y = e.bbio(&house.shell)?;
        let (b, points) = bbio_points(&y, house.shell.area);
        let mut o = format!(
            "{{\"bbio\":{{\"points\":{points},\"heating\":{},\"cooling\":{},\"lighting\":{},\"heating_by_month\":{},\"cooling_by_month\":{},\"lighting_by_month\":{},\"seasons\":{}}}",
            b[0], b[1], b[2], months(&y.rooms, 0), months(&y.rooms, 1), months(&y.rooms, 2), seasons(&y.rooms)
        );
        if all {
            let d = e.dh(&house)?;
            let c = e.cep(&house)?;
            let n = e.energy(&house, &c, d.rooms.dh)?;
            let r = &d.rooms;
            let _ = write!(o, ",\"dh\":{{\"degree_hours\":{},\"hours_above\":[{},{},{}],\"seasons\":{}}}", r.dh, r.nbh[0], r.nbh[1], r.nbh[2], seasons(r));
            let _ = write!(
                o,
                ",\"cep\":{{\"cep\":{},\"cep_nr\":{},\"electricity\":{{\"heating\":{},\"hot_water\":{},\"lighting\":{},\"fans\":{},\"pumps\":{},\"cooling_lump_sum\":{}}},\"fuel\":{{\"heating\":{},\"hot_water\":{}}},\"need_by_month\":{},\"seasons\":{}}}",
                n.cep, n.cep_nr, n.heating[0], n.hot_water[0], n.lighting, n.fans, n.pumps, n.cooling_lump, n.heating[1], n.hot_water[1], months(&c.rooms, 0), seasons(&c.rooms)
            );
            let k = &c.counts;
            let _ = write!(
                o,
                ",\"checks\":{{\"heat_asked_kwh\":{},\"heat_given_kwh\":{},\"hours_without_enough_heat\":{},\"hours_without_enough_hot_water\":{},\"tank_losses_kwh\":{},\"hot_water_asked_kwh\":{},\"hot_water_given_kwh\":{},\"starts_after_a_reduced_setpoint\":{}}}",
                k.heat_asked / 1e3, k.heat_given / 1e3, k.hours_heat_missing, k.hours_water_missing, k.tank_lost / 1e3, k.water_asked / 1e3, k.water_given / 1e3, k.restarts
            );
            if k.hours_extreme > 0 {
                o.pop();
                let _ = write!(o, ",\"hours_with_heating_water_above_100_degrees\":{}}}", k.hours_extreme);
            }
        }
        o.push('}');
        Ok(o)
    }

    /// The hours `from` to `to` of one calculation: "Th-B", "Th-C" or "Th-D".
    pub fn hours(&mut self, t: &str, calc: &str, from: usize, to: usize) -> Result<String, String> {
        let calc = match calc {
            "Th-B" => Calc::ThB,
            "Th-C" => Calc::ThC,
            "Th-D" => Calc::ThD,
            _ => return Err("the calculation is Th-B, Th-C or Th-D".into()),
        };
        let house = project::read(&json::parse(t)?)?;
        let e = self.engine()?;
        let rules = e.rules.clone();
        let mut l: Vec<String> = Vec::new();
        e.look(calc, &house, |t: &Trace| {
            if t.i + 1 >= from && t.i < to {
                let n = &t.asked.need;
                let op = t.asked.now.op_mean(&rules);
                l.push(format!(
                    "{{\"hour\":{},\"heating_need\":{},\"cooling_need\":{},\"operative_mean\":{},\"operative_mean_without_emitter\":{},\"air_mean\":{},\"mass_end\":{},\"tank\":{},\"sun_first_window\":{},\"shutter_first_window\":{},\"open_first_window\":{},\"season\":{},\"lamps\":{}}}",
                    t.i + 1, n.q_sys_ch, 0.0 - n.q_sys_fr, op, op - n.delta_op, t.asked.now.i_mean, t.asked.now.mq_end, tank(t), t.sun_first, t.shut_first, t.rouv, t.saison, t.asked.lamps
                ));
            }
        })?;
        Ok(format!("[{}]", l.join(",")))
    }
}

pub fn refused(e: &str) -> String {
    format!("{{\"refused\":{}}}", text(e))
}
