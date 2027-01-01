//! Whole years of flats: the block of flats of the specification, and what must hold for buildings of several groups or zones.
//! Everything goes in as numbers, so the layout of `flat_building.rs` is tested too.

mod common;
use common::{building, joined, list, near, num, read, space_beside, weather, Numbers};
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
    moisture: f64,
}
fn block() -> Block {
    let mut desk = Desk::new(schedule::read(&read(&format!("{YEAR}/scenarios.json"))).unwrap());
    let w = weather();
    let place = desk.place(&w).unwrap();
    let rules = desk.rules("specification").unwrap();
    let timetables = desk.timetables(&std::fs::read_to_string(format!("{BLOCK}-timetables.json")).unwrap()).unwrap();
    let j = read(&format!("{BLOCK}-house.json"));
    let parts = [0, 1].map(|i| part(j.get("house").unwrap(), &list(&j, "groups")[i], w[3]));
    Block { desk, place, rules, timetables, parts, moisture: w[3] }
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

/// `house-with-a-sunspace-and-automatic-shutters.json`, calculation Th-B: a home, with blinds and panes of the sunspace that follow people and the night. `number`: its place in the building.
fn house_with_a_sunspace(b: &Block, number: usize) -> (Vec<f64>, Vec<f64>) {
    let j = read(&format!("{YEAR}/buildings/house-with-a-sunspace-and-automatic-shutters-house.json"));
    let flow = (14.0 * 195.0 + 154.0 * 105.0) / 168.0;
    let numbers = Numbers {
        area: 108.0, reference: 108.0, volume: 270.0, adults: schedule::adult_equivalents(&Rules::default(), 108.0, 1.0), q4: 0.4, flows: [flow; 2], u: [1.3, 1.0], u_roof: [1.6, 1.2],
        factors: [0.42, 0.05, 0.0, 0.6, 0.0, 0.01, 0.04, 0.0, 0.0, 0.0], shutter: [1.0, 1.0, 2.0], opens: 0.4, noise: 0.0,
    };
    let mut part = common::part(j.get("house").unwrap(), &j, b.moisture, &numbers);
    part[15..17].fill(thbce::openings::draught_height(&Rules::default(), true, 4.9));
    let glass = [[16.8, 0.0, 90.0, 0.4], [20.5, 0.0, 12.0, 0.0], [5.9, 90.0, 90.0, 0.3], [5.9, 270.0, 90.0, 0.3]].map(|[area, alpha, beta, opens]| [area, alpha, beta, 1.8, 0.55, 0.3, 0.65, 0.2, opens]);
    // Self-regulating inlets of 60 m³/h, which count in the Bbio of the specification.
    let mut home = zone(1.0, 0, true, &[joined(&[&[0.0, 1.0, 60.0, 30.0, 20.0, 100.0, 1.0], &part])]);
    home[5] = 0.2;
    (home, common::space(&glass, [20.0, 0.5, 20.0, 2.0, 1.0, 15.0, 0.2], &[(number, &j)]))
}

#[test]
fn a_house_with_a_sunspace() {
    let mut b = block();
    let (home, space) = house_with_a_sunspace(&b, 0);
    let a = b.desk.building(b.place, b.rules, &[building(&[home.clone()]), vec![1.0], space].concat(), &[], false).unwrap();
    println!("house with a sunspace: {:?}", &a[..5]);
    let j = read(&format!("{YEAR}/buildings/house-with-a-sunspace-and-automatic-shutters.json"));
    let year = j.get("calculations").unwrap().get("Th-B").unwrap().get("year").unwrap().get("bbio-of-a-zone-or-building@group").unwrap();
    for (x, k) in a.iter().zip(["Bbio_pts", "B_Ch", "B_Fr", "B_Ecl"]) {
        near(*x, num(year, k), 1e-9);
    }
    // Another home beside it, first in the list, changes nothing.
    let other = zone(2.0, b.timetables, true, &[group(true, &b.parts[0])]);
    let second = house_with_a_sunspace(&b, 1).1;
    let both = b.desk.building(b.place, b.rules, &[building(&[other, home]), vec![1.0], second].concat(), &[], false).unwrap();
    assert_eq!(both[both.len() - 45 - 5..], a[5..]);
}

/// A sunspace between two zones (§5.4, pp. 104 to 127) takes heat from both in the same hour.
#[test]
fn a_sunspace_between_two_zones() {
    let mut b = block();
    let one = group(true, &b.parts[0]);
    let mut two = one.clone();
    // The same rooms with more losses, W/K.
    two[7 + 7] *= 1.5;
    let t = b.timetables;
    let mut run = |zones: &[Vec<f64>], space: Vec<f64>| b.desk.building(b.place, b.rules, &joined(&[&building(zones), &[1.0], &space]), &[], true).unwrap();
    let hours = |a: &[f64], n: usize| a[a.len() - n * 8760 * thbce::flat::LOOK..].to_vec();
    let of = |g: &[f64]| zone(2.0, t, false, &[g.to_vec()]);
    let sides = [(0, 8.0), (1, 14.0)];
    let apart = run(&[of(&one), of(&two)], space_beside(1.0, &sides));
    println!("a sunspace between two zones {:?}", &apart[..5]);

    // Groups with a balance of their own do not see whether they are one zone or two.
    let together = run(&[zone(2.0, t, false, &[one.clone(), two.clone()])], space_beside(1.0, &sides));
    for (x, y) in apart[..5].iter().zip(&together) {
        near(*x, *y, 1e-12);
    }
    assert_eq!(hours(&apart, 2), hours(&together, 2));
    // A zone between them that does not touch the space, and the zones in the other order.
    let far = run(&[of(&two), of(&one), of(&one)], space_beside(1.0, &[(2, 8.0), (0, 14.0)]));
    let (x, y, n) = (hours(&apart, 2), hours(&far, 3), 8760 * thbce::flat::LOOK);
    assert_eq!((&x[..n], &x[n..]), (&y[2 * n..], &y[..n]));
    let alone = b.desk.building(b.place, b.rules, &building(&[of(&one)]), &[], true).unwrap();
    assert_eq!(&y[n..2 * n], hours(&alone, 1));
    assert_ne!(&x[..n], hours(&alone, 1));

    // Between two equal zones, a space of twice the size does what each would have with a space of its own.
    let mut run = |zones: &[Vec<f64>], space: Vec<f64>| b.desk.building(b.place, b.rules, &joined(&[&building(zones), &[1.0], &space]), &[], false).unwrap();
    let twins = run(&[of(&one), of(&one)], space_beside(2.0, &[(0, 8.0), (1, 8.0)]));
    let single = run(&[of(&one)], space_beside(1.0, &[(0, 8.0)]));
    for (x, y) in twins[..4].iter().zip(&single) {
        near(*x, *y, 1e-9);
    }
}

/// An hour of a space without a floor between two zones, by hand from Eqs. 106 to 129 (pp. 123 to 127): 10 W/K to rooms of 20 °C and 30 W/K to rooms of 16 °C, 5 m² of glass of 2 W/(m²·K), a tenth of 300 W/m² of sun, no air.
/// The space then holds no heat, so that what comes from the rooms and the sun goes outdoors.
#[test]
fn the_heat_of_a_space_between_two_zones() {
    use thbce::{envelope::View, solar::Masks, sunspace::*};
    let face = Face { area: 5.0, u: 2.0, sun: [0.1; 2], light: [0.1; 2], opens: 0.0, view: View::new(0.0, 90.0, &Masks::default()) };
    let space = Sunspace { faces: vec![face], floor: 0.0, u_floor: 0.5, base: 0.0, httf: 2.0, blinds: Blinds::None, wind_limit: 15.0, night_share: 0.0, sides: vec![], inlets: vec![] };
    let rooms = [(10.0, 20.0), (30.0, 16.0)];
    let inside = heated_side(rooms.into_iter());
    assert_eq!(inside, (40.0, 17.0));
    let mut s = State::default();
    let o = Outdoors { theta: 2.0, wind: 3.0, hleg_deb: 12, light: 1000.0 };
    let (r, _) = space.balance(&mut s, &o, [300.0].into_iter(), inside, 0.0);
    // (0.8 · 150 + 10 · 2 + 40 · 17) / 50
    near(s.theta, 16.4, 1e-12);
    near(r.walls, (17.0 - 16.4) / 15.0, 1e-12);
    let from_rooms: f64 = rooms.iter().map(|(h, theta)| h * (theta - s.theta)).sum();
    near(from_rooms + 0.8 * 150.0, 10.0 * (s.theta - 2.0), 1e-12);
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
    refused(&building(&[zone(2.0, 9, true, &[g.clone()])]), "no such timetables");
    refused(&building(&[zone(2.0, 0, true, &[])]), "at least one group");
    // A sunspace before a window that opens, twice before one group, and before nothing.
    let two = building(&[zone(2.0, 0, true, &[g.clone()]), zone(2.0, 0, true, &[g.clone()])]);
    let mut spaces = |v: &[f64], sides: &[Vec<f64>], why: &str| {
        let glass = [[10.0, 0.0, 90.0, 1.8, 0.5, 0.1, 0.6, 0.1, 0.0]];
        let mut s = common::space(&glass, [0.0, 0.5, 10.0, 2.0, 0.0, 15.0, 0.0], &[]);
        s.pop();
        refused(&joined(&[v, &[1.0], &s, &common::listed(sides)]), why);
    };
    spaces(&good, &[vec![0.0, 5.0, 0.0, 1.0, 0.0]], "opens against the heat");
    spaces(&two, &[vec![1.0, 5.0, 0.0, 0.0], vec![1.0, 5.0, 0.0, 0.0]], "a group twice");
    spaces(&good, &[], "touches no wall");
}
