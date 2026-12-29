//! bench PROJECT.json TIMETABLES.json: median times of the native program with the invented weather.
use std::time::Instant;
use thbce::api::Session;

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let file = |p: &str| std::fs::read_to_string(p).unwrap();
    let p = file(&a[0]);
    let mut s = Session::default();
    s.timetables(&file(&a[1])).unwrap();
    s.weather(false, "invented").unwrap();
    s.weather(true, "invented").unwrap();
    for all in [false, true] {
        let (mut cold, mut again) = (Vec::new(), Vec::new());
        for i in 0..40 {
            s.forget().unwrap();
            let t = Instant::now();
            s.calculate(&p, all).unwrap();
            cold.push(t.elapsed().as_secs_f64() * 1e3);
            let q = p.replacen("\"airtightness\": 0.", &format!("\"airtightness\": 0.{}", 1 + i % 5), 1);
            assert!(q != p);
            let t = Instant::now();
            s.calculate(&q, all).unwrap();
            again.push(t.elapsed().as_secs_f64() * 1e3);
        }
        cold.sort_by(f64::total_cmp);
        again.sort_by(f64::total_cmp);
        println!("{}: everything {:.1} ms, after a change of the airtightness {:.1} ms", if all { "Bbio, DH and Cep" } else { "Bbio" }, cold[20], again[20]);
    }
}
