#![allow(dead_code)]
use thbce::{house::*, invented, json::{self, Json}, project, rules::Rules, schedule};

pub fn read(p: &str) -> Json {
    json::parse(&std::fs::read_to_string(p).unwrap_or_else(|e| panic!("{p}: {e}"))).unwrap_or_else(|e| panic!("{p}: {e}"))
}
pub fn engine(rules: Rules) -> Engine {
    let mut e = Engine::new(rules, schedule::read(&read("../../spec/year/scenarios.json")).unwrap());
    e.set_weather(false, invented::weather(false)).unwrap();
    e.set_weather(true, invented::weather(true)).unwrap();
    e
}
pub fn house(name: &str) -> House {
    project::read(&read(&format!("examples/{name}.json"))).unwrap()
}
