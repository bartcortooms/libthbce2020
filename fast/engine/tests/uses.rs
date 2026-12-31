//! Whole years of other uses than homes. The specification has two, both of offices. Everything goes in as numbers, by the layout of `flat_building.rs`.

mod common;
use common::{building, list, near, num, read, weather, Numbers};
use thbce::{flat::Desk, json::Json, schedule, table_78::ROOMS};

const BUILDINGS: &str = "../../spec/year/buildings";

struct Site {
    desk: Desk,
    place: usize,
    rules: usize,
    offices: usize,
    moisture: f64,
}
fn site() -> Site {
    let mut desk = Desk::new(schedule::read(&read("../../spec/year/scenarios.json")).unwrap());
    let w = weather();
    let place = desk.place(&w).unwrap();
    let rules = desk.rules("specification").unwrap();
    let offices = desk.timetables(&timetables()).unwrap();
    Site { desk, place, rules, offices, moisture: w[3] }
}
fn timetables() -> String {
    std::fs::read_to_string(format!("{BUILDINGS}/office-with-electric-radiators-timetables.json")).unwrap()
}

/// Kinds of rooms with their share of the group and the share that daylight reaches.
type Rooms<'a> = &'a [(&'a str, f64, f64)];

/// One group of an office of the specification. `own` holds its area and volume, `g` its walls and windows.
fn group(s: &Site, house: &Json, own: &Json, g: &Json, q4: f64, rooms: Rooms) -> Vec<f64> {
    let numbers = Numbers {
        area: num(own, "A_gr"), reference: num(own, "SU_gr"), volume: num(own, "V"), adults: 0.0, q4, flows: [0.0; 2], u: [1.3, 1.2],
        factors: [0.42, 0.05, 0.0, 0.6, 0.0, 0.04, 0.03, 0.0, 0.05, 0.02], shutter: [2.0, 1.0, 0.0], opens: 0.3,
    };
    let mut v = vec![0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0];
    v.extend(common::part(house, g, s.moisture, &numbers));
    v.extend([0.0, rooms.len() as f64]);
    for (name, share, daylight) in rooms {
        v.extend([ROOMS.iter().position(|x| x == name).unwrap() as f64, *share, *daylight]);
    }
    v.extend(list(g, "windows").iter().map(|_| 2.0));
    v
}
fn zone(usage: u8, timetables: usize, groups: &[Vec<f64>]) -> Vec<f64> {
    let mut v = vec![usage as f64, timetables as f64, 1.0, 0.0, 100.0, 0.3, groups.len() as f64];
    v.extend(groups.iter().flatten());
    v
}

/// `office-with-electric-radiators`: one group on two floors.
fn office(s: &Site, rooms: Rooms) -> Vec<f64> {
    let j = read(&format!("{BUILDINGS}/office-with-electric-radiators-house.json"));
    let house = j.get("house").unwrap();
    group(s, house, house, &j, 1.0, rooms)
}
const OFFICE_ROOMS: Rooms = &[("office", 0.62, 0.8), ("meeting-room", 0.12, 0.7), ("circulation", 0.22, 0.15), ("toilets", 0.04, 0.0)];

fn year(name: &str) -> Json {
    read(&format!("{BUILDINGS}/{name}.json")).get("calculations").unwrap().get("Th-B").unwrap().get("year").unwrap().clone()
}

/// The numbers of the answer for a building of one zone against those of the specification: the building, and each group with its months.
fn compare(a: &[f64], year: &Json, all: &str, groups: &[&str]) {
    for (x, k) in a.iter().zip(["Bbio_pts", "B_Ch", "B_Fr", "B_Ecl", "SREF"]) {
        near(*x, num(year.get(all).unwrap(), k), 1e-9);
    }
    for (i, name) in groups.iter().enumerate() {
        let g = year.get(&format!("bbio-of-a-group@{name}")).unwrap();
        let at = &a[10 + i * 45..][..45];
        for (x, k) in at[1..5].iter().zip(["Bbio_pts_annuel", "B_Ch_annuel", "B_Fr_annuel", "B_Ecl_annuel"]) {
            near(*x, num(g, k), 1e-9);
        }
        for (m, want) in at[9..].chunks(3).zip(list(g, "Bbio_pts_mois")) {
            near((2.0 * m[0] + 2.0 * m[1] + 5.0 * m[2]) / 1000.0 / at[0], want.num().unwrap(), 1e-9);
        }
    }
}

#[test]
fn the_office_of_one_group() {
    let mut s = site();
    let v = building(&[zone(3, s.offices, &[office(&s, OFFICE_ROOMS)])]);
    let start = std::time::Instant::now();
    let a = s.desk.building(s.place, s.rules, &v, &[], false).unwrap();
    println!("office {:?}: {:?}", start.elapsed(), &a[..5]);
    compare(&a, &year("office-with-electric-radiators"), "bbio-of-a-zone-or-building@group", &["group"]);
}

/// Rooms on the east and the west side and meeting rooms, which share their air through a hall.
#[test]
fn the_office_of_three_groups() {
    let mut s = site();
    let name = "office-heated-and-cooled-by-its-air-units";
    let j = read(&format!("{BUILDINGS}/{name}-house.json"));
    let side: Rooms = &[("office", 0.76, 0.8), ("circulation", 0.2, 0.0), ("toilets", 0.04, 0.0)];
    let meetings: Rooms = &[("meeting-room", 0.85, 0.8), ("circulation", 0.15, 0.0)];
    let groups: Vec<_> = list(&j, "groups").iter().zip([(1.0, side), (1.0, side), (1.2, meetings)]).map(|(g, (q4, rooms))| group(&s, j.get("house").unwrap(), g.get("house").unwrap(), g, q4, rooms)).collect();
    let a = s.desk.building(s.place, s.rules, &building(&[zone(3, s.offices, &groups)]), &[], false).unwrap();
    println!("office of three groups: {:?}", &a[..5]);
    compare(&a, &year(name), "bbio-of-a-zone-or-building@building", &["east", "west", "meeting-rooms"]);
}

#[test]
fn what_is_refused() {
    let mut s = site();
    let g = office(&s, OFFICE_ROOMS);
    let (offices, bath) = (s.offices, office(&s, &[("sports-hall", 1.0, 0.5)]));
    let much = office(&s, &[("office", 0.7, 0.5), ("toilets", 0.4, 0.0)]);
    let mut refused = |usage: u8, timetables: usize, g: &[f64], why: &str| {
        let e = s.desk.building(s.place, s.rules, &building(&[zone(usage, timetables, &[g.to_vec()])]), &[], false).unwrap_err();
        assert!(e.contains(why), "{e}");
    };
    refused(3, 0, &g, "timetables of homes");
    refused(22, offices, &g, "does not calculate use 22");
    refused(3, offices, &bath, "no rooms of the kind sports-hall");
    refused(3, offices, &much, "more than the whole group");
}
