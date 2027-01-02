//! Whole years of other uses than homes. The specification has two, both of offices. The others are in `other-uses.json`: `other_uses.py` calculated them with
//! the program of the specification, which reads the components and knows nothing of this one. Everything goes in as numbers, by the layout of `flat_building.rs`.

mod common;
use common::{building, list, near, num, read, weather, Numbers};
use thbce::{air::q_4pa_surf, flat::Desk, json::Json, schedule, table_78::ROOMS};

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

const DAYLIGHT_BY_ROOM: &str = ",artificial-lighting-of-other-uses.daylight-of-a-room-that-it-reaches-in-part=by-the-share-of-each-kind-of-room";

/// Kinds of rooms with their share of the group and the share that daylight reaches.
type Rooms<'a> = &'a [(&'a str, f64, f64)];

/// One group of an office of the specification. `own` holds its area and volume, `g` its walls and windows. It has roller blinds outside, moved by hand.
fn group(s: &Site, house: &Json, own: &Json, g: &Json, q4: f64, rooms: Rooms) -> Vec<f64> {
    group_with(s, house, own, g, q4, rooms, false, [2.0, 1.0, 0.0], 0.0)
}
#[allow(clippy::too_many_arguments)]
fn group_with(s: &Site, house: &Json, own: &Json, g: &Json, q4: f64, rooms: Rooms, spread: bool, shutter: [f64; 3], noise: f64) -> Vec<f64> {
    let numbers = Numbers {
        area: num(own, "A_gr"), reference: num(own, "SU_gr"), volume: num(own, "V"), adults: 0.0, q4, flows: [0.0; 2], u: [1.3, 1.2], u_roof: [1.6, 1.5],
        factors: [0.42, 0.05, 0.0, 0.6, 0.0, 0.04, 0.03, 0.0, 0.05, 0.02], shutter, opens: g.get("every_window").and_then(|w| w.get("Rouvmax_b")).and_then(Json::num).unwrap_or(0.3), noise,
    };
    let mut v = vec![0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0];
    v.extend(common::part(house, g, s.moisture, &numbers));
    v.extend([spread as u8 as f64, rooms.len() as f64]);
    for (name, share, daylight) in rooms {
        v.extend([ROOMS.iter().position(|x| x == name).unwrap() as f64, *share, *daylight]);
    }
    v.extend(list(g, "windows").iter().map(|w| w.get("type_baie_l").map_or(2.0, |x| x.num().unwrap())));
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

/// The rules about the density of the air and the start of the heating hold for an office too. The Bbio has no unit with supply, so the third leaves it as it is.
#[test]
fn rules_for_an_office() {
    let mut s = site();
    let v = building(&[zone(3, s.offices, &[office(&s, OFFICE_ROOMS)])]);
    let [text, dry, start, supply] = ["", ",AIR_DENSITY_WITHOUT_HUMIDITY", ",HEATING_START_SUM", ",SUPPLY_AIR_DENSITY_AT_20C"].map(|more| {
        let rules = s.desk.rules(&format!("specification{more}")).unwrap();
        s.desk.building(s.place, rules, &v, &[], false).unwrap()
    });
    println!("heating of an office: {} without moisture {} start {}", text[1], dry[1], start[1]);
    // Less than 1 % more kilograms of air to warm.
    assert!(dry[1] > text[1] && dry[1] < 1.01 * text[1]);
    // Here the heating starts on the same day by both. In `the_office_of_three_groups` it does not.
    assert_eq!(start, text);
    assert_eq!(supply, text);
}

/// The rule for the leak in the roof of a tall zone, with one group and with three that share their air. Up to 15 m it changes nothing.
#[test]
fn the_roof_leak_of_a_tall_office() {
    let mut s = site();
    let j = read(&format!("{BUILDINGS}/office-heated-and-cooled-by-its-air-units-house.json"));
    let three: Vec<_> = list(&j, "groups").iter().map(|g| group(&s, j.get("house").unwrap(), g.get("house").unwrap(), g, 1.0, &[("office", 1.0, 0.8)])).collect();
    let rule = s.desk.rules("specification,ROOF_LEAK_AT_ZONE_HEIGHT").unwrap();
    for (name, old, groups) in [("one group", 6.0, vec![office(&s, OFFICE_ROOMS)]), ("three groups", 3.0, three)] {
        let v = building(&[zone(3, s.offices, &groups)]);
        let mut year = |height: f64| [s.rules, rule].map(|r| s.desk.building(s.place, r, &common::of_height(&v, old, height), &[], false).unwrap());
        let ([low, same], [list, tables]) = (year(12.0), year(24.0));
        println!("office of {name}, 24 m: heating {} and {}", list[1], tables[1]);
        assert!(low == same && list[1] != tables[1] && (tables[1] / list[1] - 1.0).abs() < 0.2);
    }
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
    let start = s.desk.rules("specification,HEATING_START_SUM").unwrap();
    let b = s.desk.building(s.place, start, &building(&[zone(3, s.offices, &groups)]), &[], false).unwrap();
    println!("with the other start of the heating: {:?}", &b[..5]);
    assert!(b[1] != a[1]);
    compare(&a, &year(name), "bbio-of-a-zone-or-building@building", &["east", "west", "meeting-rooms"]);
}

/// The rule for the first day of cooling in offices: it is for the use 3 alone, and that for homes does not touch it. Another sum starts the cooling on another day.
#[test]
fn the_start_of_cooling_in_an_office() {
    let mut s = site();
    let j = read(&format!("{BUILDINGS}/office-heated-and-cooled-by-its-air-units-house.json"));
    let groups: Vec<_> = list(&j, "groups").iter().map(|g| group(&s, j.get("house").unwrap(), g.get("house").unwrap(), g, 1.0, &[("office", 1.0, 0.8)])).collect();
    let of = [3, 7].map(|usage| building(&[zone(usage, s.offices, &groups)]));
    let mut year = |v: &[f64], more: &str| {
        let rules = s.desk.rules(&format!("specification{more}")).unwrap();
        s.desk.building(s.place, rules, v, &[], false)
    };
    let [text, homes, offices] = ["", ",COOLING_START_THRESHOLD", ",COOLING_START_THRESHOLD_IN_OFFICES"].map(|more| year(&of[0], more).unwrap());
    println!("first day of cooling in an office: {:?} {:?}", &text[..5], &offices[..5]);
    assert!(homes == text);
    assert!(offices[2] != text[2]);
    assert_eq!(year(&of[1], "").unwrap(), year(&of[1], ",COOLING_START_THRESHOLD_IN_OFFICES").unwrap());
}

/// A building of `other-uses.json`. `noise`: 0 to 2 for BR1 to BR3.
fn other(name: &str, noise: f64) {
    other_by(name, noise, "");
}

/// `rule`: another option than those of the specification, after a comma.
fn other_by(name: &str, noise: f64, rule: &str) {
    let mut s = site();
    let all = std::fs::read_to_string("tests/other-uses.json").unwrap();
    let all = thbce::json::parse(&all).unwrap();
    let j = all.get("buildings").unwrap().get(name).unwrap();
    let times = s.desk.timetables(&j.get("timetables").or(all.get("timetables")).unwrap().text()).unwrap();
    let (house, every) = (j.get("house").unwrap(), j.get("every_window").unwrap());
    let usage: u8 = house.get("Usage_number").unwrap().str().unwrap().parse().unwrap();
    let rooms: Vec<_> = list(j, "rooms").iter().map(|x| x.arr().unwrap()).map(|x| (x[0].str().unwrap(), x[1].num().unwrap(), x[2].num().unwrap())).collect();
    let is = |v: &Json, k: &str, what: &str| v.get(k).unwrap().str() == Some(what);
    let q4 = q_4pa_surf(usage, if is(house, "origine_Q_4Pa", "default") { None } else { Some((1.0, false)) }, false);
    let shutter = [if is(every, "protection", "shutter") { 1.0 } else { 2.0 }, 1.0, is(every, "drive", "motor") as u8 as f64];
    let g = group_with(&s, house, house, j, q4, &rooms, is(j, "spread", "yes"), shutter, noise);
    let v = building(&[zone(usage, times, &[g])]);
    // The sums over the last 672 hours are added up apart. No day on which a season changes lies near a change of the clock here, except for the airport, so that the year is the same.
    for more in ["", ",season-running-sums.window-after-a-clock-change=last-672-hours"].into_iter().take(if name == "airport" { 1 } else { 2 }) {
        let rules = s.desk.rules(&format!("specification{rule}{more}")).unwrap();
        let a = s.desk.building(s.place, rules, &v, &[], false).unwrap();
        println!("{name}{more}: {:?}", &a[..5]);
        compare(&a, j.get("year").unwrap(), "bbio-of-a-zone-or-building@group", &["group"]);
    }
}

#[test]
fn a_school() {
    other("school", 1.0);
}

#[test]
fn a_school_with_daylight_by_room() {
    other_by("school-with-daylight-by-room", 1.0, DAYLIGHT_BY_ROOM);
}

#[test]
fn a_canteen() {
    other("canteen", 2.0);
}

/// Young children in care (use 12), whose windows and shutters follow the family of the schools.
#[test]
fn a_nursery() {
    other("nursery", 1.0);
}

/// Cooled to the normal setpoint only for the meals: the limit of comfort follows the higher setpoint in the other hours with people (Eq. 58, p. 76), and the cooling season with it.
#[test]
fn a_canteen_cooled_for_the_meals() {
    other("canteen-cooled-for-the-meals", 2.0);
}

/// 8 m high, with windows in the roof that are spread evenly.
#[test]
fn a_sports_hall() {
    other("sports-hall", 0.0);
    // Its hall and its other rooms have a daylight each, so the rule for single rooms changes nothing.
    other_by("sports-hall", 0.0, DAYLIGHT_BY_ROOM);
}

/// Open until midnight (use 13), with default leaks. The uses 14 to 16 have the same numbers in the Bbio.
#[test]
fn a_restaurant() {
    other("restaurant", 1.0);
}

/// Use 28: a hall of large volume with one of its façades, and a kind of rooms that the municipal halls do not have.
#[test]
fn a_private_sports_hall() {
    other("private-sports-hall", 0.0);
}

/// Use 17: half of the light and half of the ventilation in one hour of the day, and a large sales area as a hall of large volume beside ordinary rooms.
#[test]
fn a_shop() {
    other("shop", 0.0);
    // With a large sales area the rule for single rooms changes nothing.
    other_by("shop", 0.0, DAYLIGHT_BY_ROOM);
}

/// Use 6: the blinds of the offices, with other people to move them.
#[test]
fn a_library() {
    other("library", 0.0);
}

/// Use 18: as much air in empty hours as in the others.
#[test]
fn changing_rooms() {
    other("changing-rooms", 0.0);
}

/// Use 22: many people from early to late on every day, and no holidays. The windows open for a tenth of their area. With 0.3 open windows make a difference in the
/// temperature larger from hour to hour, in spring and summer: a change of 1e-13 in the leaks is then one of 1e-5 in the cooling, and one of 1e-4 in the DH.
#[test]
fn an_airport() {
    other("airport", 0.0);
}

/// Use 11, and 10 with fewer kinds of rooms: what surrounds the bedrooms of a hotel, without the nights.
#[test]
fn a_hotel_by_day() {
    other("hotel-by-day", 1.0);
}

/// Use 21: 21 °C by day, and rooms in which many lamps are needed.
#[test]
fn a_health_establishment_by_day() {
    other("health-by-day", 0.0);
}

/// Use 23: a hall of large volume where much is made and nobody needs more than 15 °C.
#[test]
fn a_workshop() {
    other("workshop", 0.0);
    // With a production area the rule for single rooms changes nothing.
    other_by("workshop", 0.0, DAYLIGHT_BY_ROOM);
}

/// Use 9, and 8 with less air and hot water: people at night only, whose shutters and windows are those of homes, and no air between the storeys. Half of a window is in reach at night where there is noise.
#[test]
fn a_hotel_by_night() {
    other("hotel", 1.0);
}

/// Use 19: people at every hour, 21 °C, and 0.35 of the light at night.
#[test]
fn a_care_home() {
    other("care-home", 0.0);
}

/// Use 20: the shutters of its nights have a family of their own (Figure 34, p. 195), and air crosses the zone (Table 22, p. 144), which it does not in the uses 8, 9 and 19.
#[test]
fn a_hospital_by_night() {
    other("hospital", 1.0);
}

/// The last week of December at one half, as the workbook has it. `holidays` is the year of the same timetables with that week closed, and `whole-week` that of `a_workshop`.
#[test]
fn a_week_of_one_half() {
    let mut s = site();
    let all = read("tests/other-uses.json");
    let times = all.get("buildings").unwrap().get("workshop").unwrap().get("timetables").unwrap();
    // The week has 1 in the file. `there` and `comfort` are what it gets in p_occ, and in p_ch and p_fr.
    let mut with = |there: f64, comfort: f64| {
        let mut t = times.clone();
        for (name, x) in [("p_occ", there), ("p_ch", comfort), ("p_fr", comfort)] {
            set_the_last_week(&mut t, name, x);
        }
        s.desk.timetables(&t.text()).unwrap()
    };
    let (whole, half, closed) = (with(1.0, 1.0), with(0.5, 0.5), with(0.0, -1.0));
    let g = office(&s, &[("production-area", 0.8, 0.5), ("office", 0.2, 0.8)]);
    let mut year = |times: usize, option: &str| {
        let rules = s.desk.rules(&format!("specification{option}")).unwrap();
        s.desk.building(s.place, rules, &building(&[zone(24, times, &[g.clone()])]), &[], false)
    };
    assert!(year(half, "").unwrap_err().contains("half-a-week"));
    assert_eq!(year(half, ",zone-schedules.half-a-week=whole-week").unwrap(), year(whole, "").unwrap());
    assert_eq!(year(half, ",zone-schedules.half-a-week=holidays").unwrap(), year(closed, "").unwrap());
    assert!(year(whole, "").unwrap()[0] > year(closed, "").unwrap()[0] + 0.1);
}
fn set_the_last_week(times: &mut Json, name: &str, x: f64) {
    fn at<'a>(v: &'a mut Json, k: &str) -> &'a mut Json {
        let Json::Obj(l) = v else { panic!() };
        &mut l.iter_mut().find(|e| e.0 == k).unwrap().1
    }
    let Json::Arr(months) = at(at(at(times, "tables"), name), "year") else { panic!() };
    let Json::Arr(weeks) = &mut months[11] else { panic!() };
    assert_eq!(weeks[3].num(), Some(1.0));
    weeks[3] = Json::Num(x);
}

/// Flats above an office: `bbio-of-a-zone-or-building` takes the mean by reference area, and the zones do not touch each other.
#[test]
fn flats_above_an_office() {
    let mut s = site();
    let work = zone(3, s.offices, &[office(&s, OFFICE_ROOMS)]);
    let j = read(&format!("{BUILDINGS}/office-with-electric-radiators-house.json"));
    let house = j.get("house").unwrap();
    // The same walls and windows, with the timetables of homes.
    let mut flats = group(&s, house, house, &j, 1.0, &[]);
    flats.truncate(flats.len() - 2 - list(&j, "windows").len());
    let live = zone(2, 0, &[flats]);
    let mut run = |zones: &[Vec<f64>]| s.desk.building(s.place, s.rules, &building(zones), &[], false).unwrap();
    let (one, two, both) = (run(&[live.clone()]), run(&[work.clone()]), run(&[live, work]));
    assert_eq!(both[5..55], one[5..55]);
    assert_eq!(both[55..105], two[5..55]);
    for k in 0..4 {
        near(both[k], (one[k] * one[4] + two[k] * two[4]) / (one[4] + two[4]), 1e-12);
    }
    assert!((one[0] - two[0]).abs() > 1.0);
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
    refused(0, offices, &g, "does not calculate use 0");
    refused(8, offices, &g, "no rooms of the kind");
    refused(3, offices, &bath, "no rooms of the kind sports-hall");
    refused(3, offices, &much, "more than the whole group");
}

/// `ordinary-week-for-every-timetable`: 31 December is an ordinary day of its own weekday, also if the first week of January is a holiday.
#[test]
fn an_ordinary_last_day() {
    let hours = thbce::calendar::year();
    let t = schedule::read(&thbce::json::parse(&timetables()).unwrap()).unwrap();
    let mut closed = t.clone();
    for x in [&mut closed.occ, &mut closed.light, &mut closed.ecs, &mut closed.t_occ, &mut closed.t_ch, &mut closed.t_w].into_iter().chain(&mut closed.vent) {
        x.year[0][0] = 0.0;
    }
    for l in &mut closed.other_rooms {
        l.t_ch.year[0][0] = 0.0;
        l.t_w.year[0][0] = 0.0;
    }
    (closed.ch.year[0][0], closed.fr.year[0][0]) = (-1.0, -1.0);
    let mut rules = thbce::rules::Rules::default();
    let january = schedule::schedule(&rules, &closed, &hours);
    assert!(january.slots[8735..].iter().all(|s| !s.i_occ && s.p_ch == -1));
    rules.set("zone-schedules.last-day-of-the-year", "ordinary-week-for-every-timetable").unwrap();
    let a = schedule::schedule(&rules, &closed, &hours);
    let same = |x: &schedule::Slot, y: &schedule::Slot| format!("{x:?}") == format!("{y:?}");
    assert!((0..8735).all(|i| same(&a.slots[i], &january.slots[i])));
    // An hour in the second week of June with the same weekday and legal hour.
    let watts = schedule::appliances(&rules, &closed, &hours);
    for i in 8735..8760 {
        let h = &hours[i];
        let k = hours.iter().position(|x| x.m == 6 && x.s == 2 && x.jsem == h.jsem && x.hleg_deb == h.hleg_deb).unwrap();
        assert!(same(&a.slots[i], &a.slots[k]), "hour {i}");
        assert_eq!((a.other_rooms[i], watts[i]), (a.other_rooms[k], watts[k]));
    }
    assert!(a.slots[8735..].iter().any(|s| s.i_occ));
}

/// Venetian blinds, `venetian-blinds` and `window-factors`: a control by the light with slats that follow the sun, one by the clock indoors, and two sides by hand.
#[test]
fn an_office_with_venetian_blinds() {
    let mut s = site();
    let all = read("tests/other-uses.json");
    let j = all.get("buildings").unwrap().get("office-with-venetian-blinds").unwrap();
    s.offices = s.desk.timetables(&all.get("timetables").unwrap().text()).unwrap();
    let mut v = building(&[zone(3, s.offices, &[office(&s, OFFICE_ROOMS)])]);
    common::venetian_blinds(&mut v, j, 0.3, false, true);
    let a = s.desk.building(s.place, s.rules, &v, &[], false).unwrap();
    println!("office with venetian blinds: {:?}", &a[..5]);
    let b = s.desk.building(s.place, s.rules, &common::with_screens(&v), &[], false).unwrap();
    println!("with screens: {:?}", &b[..5]);
    assert!(b[3] > a[3] + 0.01);
    compare(&a, j.get("year").unwrap(), "bbio-of-a-zone-or-building@group", &["group"]);
    // The first window: a roof, a motor, and more heat than falls on it.
    let at = v.windows(4).position(|x| x == [3.0, 1.0, 2.0, 0.0]).unwrap();
    for (place, wrong, why) in [(at - 13, 45.0, "not vertical"), (at + 2, 1.0, "a motor"), (at + 20, 0.99, "more heat or light passes")] {
        let mut v = v.clone();
        v[place] = wrong;
        let e = s.desk.building(s.place, s.rules, &v, &[], false).unwrap_err();
        assert!(e.contains(why), "{e}");
    }
}

/// The office with a second overhang above each window, which takes sun and light away. Then a screen against glare inside each window: it takes light away, but people leave the blind open more often where there is one (`OCC_PM2`, Figures 35 to 40-3),
/// so that more sun comes in. Beside venetian blinds the text has no such habit, and there only light is lost. A screen needs a blind beside it.
#[test]
fn an_office_with_screens_and_second_overhangs() {
    let mut s = site();
    let all = read("tests/other-uses.json");
    s.offices = s.desk.timetables(&all.get("timetables").unwrap().text()).unwrap();
    let j = read(&format!("{BUILDINGS}/office-with-electric-radiators-house.json"));
    let house = j.get("house").unwrap();
    let windows = list(&j, "windows").len();
    let mut year = |kind: f64, overhang: Option<f64>| {
        let mut g = group_with(&s, house, house, &j, 1.0, OFFICE_ROOMS, false, [kind, 1.0, 0.0], 0.0);
        if let Some(depth) = overhang {
            // The masks begin behind their number: 7 for the group and 22 for the rooms before it.
            assert_eq!(g[29], windows as f64);
            for k in (0..windows).rev() {
                let at = 30 + 11 * k;
                g[at + 9] = 2.0;
                g.splice(at + 11..at + 11, [1.0, 0.0, 0.0, 0.0, 0.0, depth, 0.2]);
            }
        }
        s.desk.building(s.place, s.rules, &building(&[zone(3, s.offices, &[g])]), &[], false)
    };
    let (plain, screens) = (year(2.0, None).unwrap(), year(6.0, None).unwrap());
    let (nothing, deep) = (year(2.0, Some(0.0)).unwrap(), year(2.0, Some(1.0)).unwrap());
    println!("office: {:?}, with screens {:?}, with second overhangs {:?}", &plain[..4], &screens[..4], &deep[..4]);
    assert_eq!(plain, nothing);
    assert!(deep[3] > plain[3] && deep[1] > plain[1] && screens[1] < plain[1]);
    assert!(year(4.0, None).unwrap_err().contains("beside a first protection"));
    assert!(year(2.0, Some(-1.0)).unwrap_err().contains("from 0 on"));
}
