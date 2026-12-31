//! Whole years of flats: the block of flats of the specification, and what must hold for buildings of several groups or zones.
//! Everything goes in as numbers, so the layout of `flat_building.rs` is tested too.

mod common;
use common::{building, list, near, num, read, weather, Numbers};
use thbce::{calendar::HOURS, flat::{self, Desk}, json::Json, rules::Rules, schedule};

const YEAR: &str = "../../spec/year";
const BLOCK: &str = "../../spec/year/buildings/block-of-flats-with-a-shared-boiler";

/// The list of one group of the block, for `Flat::part`.
fn part(house: &Json, g: &Json, moisture: f64) -> Vec<f64> {
    let own = g.get("house").unwrap();
    let (area, zone) = (num(own, "A_gr"), num(house, "A_z"));
    let adults = schedule::adult_equivalents_of_flats(&Rules::default(), zone, num(house, "Nb_lgt")) * area / zone;
    let flow = |side: &str| (14.0 * num(own, &format!("q_spec_{side}_conv_pointe")) + 154.0 * num(own, &format!("q_spec_{side}_conv_base"))) / 168.0;
    let numbers = Numbers {
        area, reference: num(own, "SHAB_gr"), volume: num(own, "V"), adults, q4: 0.8, flows: [flow("souffle"), flow("rep")], u: [1.3, 1.0], u_roof: [1.6, 1.3],
        // A shutter outside with a motor, no automation. Of the window 40 % opens, in the noise class BR1, and the shutter lets a tenth of the air pass.
        factors: [0.42, 0.05, 0.0, 0.6, 0.0, 0.01, 0.04, 0.0, 0.0, 0.0], shutter: [1.0, 1.0, 1.0], opens: 0.4, noise: 0.0,
    };
    common::part(house, g, moisture, &numbers)
}

fn group(crossed: bool, part: &[f64]) -> Vec<f64> {
    let mut v = vec![crossed as u8 as f64, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0];
    v.extend(part);
    v
}
fn zone(usage: f64, timetables: usize, shares: bool, groups: &[Vec<f64>]) -> Vec<f64> {
    let mut v = vec![usage, timetables as f64, shares as u8 as f64, 0.0, 100.0, 0.3, groups.len() as f64];
    v.extend(groups.iter().flatten());
    v
}
struct Block {
    desk: Desk,
    place: usize,
    rules: usize,
    timetables: usize,
    parts: [Vec<f64>; 2],
}
fn block() -> Block {
    let mut desk = Desk::new(schedule::read(&read(&format!("{YEAR}/scenarios.json"))).unwrap());
    let w = weather();
    let place = desk.place(&w).unwrap();
    let rules = desk.rules("specification").unwrap();
    let timetables = desk.timetables(&std::fs::read_to_string(format!("{BLOCK}-timetables.json")).unwrap()).unwrap();
    let j = read(&format!("{BLOCK}-house.json"));
    let parts = [0, 1].map(|i| part(j.get("house").unwrap(), &list(&j, "groups")[i], w[3]));
    Block { desk, place, rules, timetables, parts }
}

/// `year/buildings/block-of-flats-with-a-shared-boiler.json`, calculation Th-B: two groups that share their air through a hall.
#[test]
fn the_block_of_flats_of_the_specification() {
    let mut b = block();
    let v = building(&[zone(2.0, b.timetables, true, &[group(true, &b.parts[0]), group(false, &b.parts[1])])]);
    let start = std::time::Instant::now();
    let a = b.desk.building(b.place, b.rules, &v, &[], false).unwrap();
    println!("block of flats {:?}: {:?}", start.elapsed(), &a[..5]);
    let want = read(&format!("{BLOCK}.json"));
    let year = want.get("calculations").unwrap().get("Th-B").unwrap().get("year").unwrap();
    let all = year.get("bbio-of-a-zone-or-building@building").unwrap();
    for (x, k) in a.iter().zip(["Bbio_pts", "B_Ch", "B_Fr", "B_Ecl", "SREF"]) {
        near(*x, num(all, k), 1e-9);
    }
    for (i, name) in ["crossing-flats", "one-sided-flats"].iter().enumerate() {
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

/// Groups that do not share air and zones do not touch each other: each gives what it gives alone, and the building is their mean by area.
#[test]
fn groups_with_air_of_their_own_and_zones() {
    let mut b = block();
    let (one, two) = (group(true, &b.parts[0]), group(false, &b.parts[1]));
    let t = b.timetables;
    // Other timetables, with a tenth of the floor for halls and stairs, which come first in the lists.
    let mut text = std::fs::read_to_string(format!("{BLOCK}-timetables.json")).unwrap();
    for (from, to) in [("\"Rat_loc\": [1]", "\"Rat_loc\": [0.1, 0.9]"), ("\"is_hab\": [1]", "\"is_hab\": [0, 1]"), ("[84]", "[0, 84]"), ("[0.048]", "[0, 0.048]"), ("[4.6]", "[1.2, 4.6]"), ("[0.0007]", "[0, 0.0007]")] {
        assert_eq!(text.matches(from).count(), 1, "{from}");
        text = text.replace(from, to);
    }
    let halls = b.desk.timetables(&text).unwrap();
    let mut run = |zones: &[Vec<f64>]| b.desk.building(b.place, b.rules, &building(zones), &[], false).unwrap();
    let alone = [run(&[zone(2.0, t, true, &[one.clone()])]), run(&[zone(2.0, t, false, &[two.clone()])])];
    let apart = run(&[zone(2.0, t, false, &[one.clone(), two.clone()])]);
    let zones = run(&[zone(2.0, t, true, &[one]), zone(2.0, halls, true, &[two.clone()])]);
    let other_hours = run(&[zone(2.0, halls, true, &[two])]);
    // Alone the first group had the search for the pressure of a zone, which stops a little earlier or later.
    for (x, y) in apart[10..55].iter().zip(&alone[0][10..55]) {
        near(*x, *y, 1e-8);
    }
    assert_eq!(apart[55..100], alone[1][10..55]);
    assert_eq!(zones[5..55], alone[0][5..55]);
    assert_eq!(zones[55..105], other_hours[5..55]);
    // Less heat of appliances, so more heating.
    assert!(other_hours[1] > alone[1][1]);
    near(zones[0], (300.0 * alone[0][0] + 180.0 * other_hours[0]) / 480.0, 1e-12);
    println!("apart {} zones {}", apart[0], zones[0]);
}

/// A building of one house gives what the way in for a house gives, also hour by hour, with the rules that the library uses there.
#[test]
fn a_building_of_one_house() {
    let mut b = block();
    let rules = b.desk.rules("").unwrap();
    let house = b.desk.bbio(b.place, rules, &b.parts[0], &[], true).unwrap();
    let v = building(&[zone(1.0, 0, true, &[group(false, &b.parts[0])])]);
    let a = b.desk.building(b.place, rules, &v, &[], true).unwrap();
    assert_eq!(a.len(), 11 + 44 + HOURS * flat::LOOK);
    for (x, y) in a[11..].iter().zip(&house) {
        near(*x, *y, 1e-8);
    }
}

#[test]
fn what_is_refused() {
    let mut b = block();
    let g = group(true, &b.parts[0]);
    let good = building(&[zone(2.0, 0, true, &[g.clone()])]);
    let mut refused = |v: &[f64], why: &str| {
        let e = b.desk.building(b.place, b.rules, v, &[], false).unwrap_err();
        assert!(e.contains(why), "{e}");
    };
    refused(&good[..good.len() - 1], "too short");
    refused(&building(&[]), "no zone");
    refused(&building(&[zone(2.0, 9, true, &[g])]), "no such timetables");
    refused(&building(&[zone(2.0, 0, true, &[])]), "at least one group");
}
