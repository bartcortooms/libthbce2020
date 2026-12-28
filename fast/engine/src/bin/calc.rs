//! calc PROJECT.json TIMETABLES.json [TYPICAL.csv HOT.csv [DH|- [set or component.reading=option ...]]]: all results of a house. Without weather files it takes
//! the invented weather of the specification.
use thbce::{house::*, invented, json, project, rules::Rules, schedule, seasons::Calc};

fn main() {
    if let Err(e) = work() {
        eprintln!("refused: {e}");
        std::process::exit(1);
    }
}

fn work() -> Result<(), String> {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let file = |p: &str| std::fs::read_to_string(p).map_err(|e| format!("{p}: {e}"));
    let house = project::read(&json::parse(&file(&a[0])?)?)?;
    let mut rules = Rules::default();
    let mut follow = None;
    for r in a.iter().skip(5) {
        if let Some(f) = r.strip_prefix("follow:") {
            let row = |l: &str| -> Vec<f64> { l.split(',').map(|x| x.parse().unwrap_or(f64::NAN)).collect() };
            follow = Some(file(f)?.lines().map(row).map(|v| v.try_into().map_err(|_| "follow: four numbers a line".to_string())).collect::<Result<Vec<_>, _>>()?);
            continue;
        }
        match r.split_once('=') {
            Some((k, v)) => rules.set(k, v)?,
            None => rules = Rules::named(r)?,
        }
    }
    let mut e = Engine::new(rules, schedule::read(&json::parse(&file(&a[1])?)?)?);
    if a.len() > 3 && a[2] != "-" {
        e.set_weather(false, project::weather_csv(&file(&a[2])?)?)?;
        e.set_weather(true, project::weather_csv(&file(&a[3])?)?)?;
    } else {
        e.set_weather(false, invented::weather(false))?;
        e.set_weather(true, invented::weather(true))?;
    }
    e.follow = follow;
    let t = std::time::Instant::now();
    let area = house.shell.area;
    let y = e.bbio(&house.shell)?;
    let (b, points) = bbio_points(&y, area);
    println!("Bbio {points}  heating {} cooling {} light {}  [{:?}]", b[0], b[1], b[2], t.elapsed());
    println!("months heating kWh {:?}", y.rooms.months.map(|m| m[0] / 1e3));
    println!("months cooling kWh {:?}", y.rooms.months.map(|m| m[1] / 1e3));
    println!("changes {:?} first window {}", y.rooms.changes, y.rooms.first_open);
    if house.systems.is_none() {
        return Ok(());
    }
    let d = e.dh(&house)?;
    println!("DH {}  hours {:?} changes {:?} first window {} heating h {}  [{:?}]", d.rooms.dh, d.rooms.nbh, d.rooms.changes, d.rooms.first_open, d.rooms.hours_heating, t.elapsed());
    let c = e.cep(&house)?;
    let dh = a.get(4).and_then(|x| x.parse().ok()).unwrap_or(d.rooms.dh);
    let n = e.energy(&house, &c, dh)?;
    println!("Cep {} Cep,nr {}  [{:?}]\n{n:?}", n.cep, n.cep_nr, t.elapsed());
    println!("changes {:?} first window {} heating h {}", c.rooms.changes, c.rooms.first_open, c.rooms.hours_heating);
    println!("{:?}", c.counts);
    println!("water need kWh {}", c.uses.iter().map(|m| m.b_ecs).sum::<f64>() / 1e3);
    let _ = Calc::ThC;
    Ok(())
}
