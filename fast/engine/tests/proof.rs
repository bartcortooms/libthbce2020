//! The proof in fast/proof is about a copy of these functions in Lean. This test keeps the copy honest: the results of the
//! copy, calculated with exact fractions, beside those of the engine, and a fingerprint of every text that was copied.

use std::fs::read_to_string;
use thbce::{room::*, rules::{EmitterSurface, LightWallSun, Rules}};

const LOOK: &str = "Compare it with fast/proof/HeatBalance.lean and bring that file up to date (fast/proof/README.md says how). \
Only then write the new value in fast/engine/tests/proof.rs";

#[test]
fn gives_the_results_of_the_proved_calculation() {
    let text = read_to_string("../proof/cases.txt").unwrap();
    let mut lines = text.lines();
    let names: Vec<&str> = lines.next().unwrap().split(' ').collect();
    let mut count = 0;
    let mut worst = 0.0f64;
    for (row, line) in lines.enumerate() {
        let cells: Vec<&str> = line.split(' ').collect();
        assert_eq!(cells.len(), names.len(), "case {row}");
        let word = |name: &str| cells[names.iter().position(|n| *n == name).unwrap_or_else(|| panic!("no {name}"))];
        let n = |name: &str| word(name).parse::<f64>().unwrap();
        let rules = Rules {
            light_wall_sun: match word("light_wall_sun") {
                "AfterAir" => LightWallSun::AfterAir,
                "AllSunlight" => LightWallSun::AllSunlight,
                x => panic!("{x}"),
            },
            emitter_surface: match word("emitter_surface") {
                "NetOfWindows" => EmitterSurface::NetOfWindows,
                "AllButMass" => EmitterSurface::AllButMass,
                "WindowsOnly" => EmitterSurface::WindowsOnly,
                "LightWallsOnly" => EmitterSurface::LightWallsOnly,
                x => panic!("{x}"),
            },
            ..Rules::default()
        };
        let room = Room::new(n("A_gr"), n("A_mq_surf"), n("C_mq_surf"), n("H_TH_kpt"), n("A_baies")).unwrap();
        let gains = Gains { f_s1: n("F_s1"), f_s3: n("F_s3"), conv: n("conv_gains"), rad: n("radiant_gains") };
        let input = HourInput {
            h_gei: n("H_gei"),
            theta_ei_eq: n("theta_ei_eq"),
            theta_e: n("theta_e"),
            h_ges: n("H_ges"),
            phi_sl: n("phi_sl"),
            phi_sh: n("phi_sh"),
            phi_slow: n("phi_slow"),
            theta_mq_previous: n("theta_mq_previous"),
        };
        let b = hour_balance(&rules, &room, &input, group_gains(&rules, &room, &gains));
        let power = b.with_power(n("phi_sys_conv"), n("phi_sys_rad"));
        let mut check = |name: &str, got: f64| {
            let expected = n(name);
            // Of temperatures below 1 °C the absolute difference counts, of the answers to 1 W the relative one.
            let size = if name.starts_with("conv") || name.starts_with("rad") { expected.abs() } else { expected.abs().max(1.0) };
            let off = if got == expected { 0.0 } else { (got - expected).abs() / size };
            assert!(off < 1e-12, "case {row}, {name}: {got} and in the proof {expected}");
            worst = worst.max(off);
            count += 1;
        };
        for (run, t) in [("free", &b.free), ("conv", &b.conv), ("rad", &b.rad), ("power", &power)] {
            for (name, x) in [("i_mean", t.i_mean), ("s_mean", t.s_mean), ("i_end", t.i_end), ("s_end", t.s_end), ("mq_end", t.mq_end)] {
                check(&format!("{run}.{name}"), x);
            }
        }
        check("power.rm_mean", power.rm_mean());
        check("power.rm_end", power.rm_end());
        check("power.op_mean", power.op_mean(&rules));
        check("power.op_end", power.op_end(&rules));
    }
    assert_eq!(count, 200 * 24);
    println!("largest difference {worst:e}");
}

/// The text from `start` to the end of that item, without comments and white space.
fn item(source: &str, start: &str) -> String {
    let at = source.find(start).unwrap_or_else(|| panic!("`{start}` is not in room.rs any more. {LOOK}."));
    assert!(!source[at + 1..].contains(start), "`{start}` is in room.rs twice");
    let mut depth = 0;
    let mut out = String::new();
    for line in source[at..].lines() {
        for c in line.split("//").next().unwrap().chars().filter(|c| !c.is_whitespace()) {
            out.push(c);
            match c {
                '{' | '(' => depth += 1,
                '}' | ')' => depth -= 1,
                _ => {}
            }
            if depth == 0 && (c == '}' || c == ';') {
                return out;
            }
        }
    }
    panic!("`{start}` has no end");
}

/// FNV-1a
fn fingerprint(text: &str) -> u64 {
    text.bytes().fold(0xcbf29ce484222325, |h, b| (h ^ b as u64).wrapping_mul(0x100000001b3))
}

#[test]
fn the_text_that_was_proved_has_not_changed() {
    let source = read_to_string("src/room.rs").unwrap();
    let mut changed = Vec::new();
    for (start, expected) in [
        ("const H_CI:", 0xa1d2bfdfb95ee6a2),
        ("const H_RS:", 0xa5ebd5fa55cb2a64),
        ("const H_IS:", 0x17b888c59e612337),
        ("const P_TRM:", 0xad3d80bb1e4ef470),
        ("pub fn new(a_gr:", 0x841b18af33ecf353),
        ("pub fn group_gains(", 0x6cd798a268f1080f),
        ("pub fn rm_mean(", 0x92dd0c86473b617d),
        ("pub fn rm_end(", 0x855aa99e87284bbb),
        ("pub fn op_mean(", 0xf1916494b063f4a1),
        ("pub fn op_end(", 0x93ec119c859d8b73),
        ("pub fn hour_balance(", 0x6f9882b08f9585a0),
        ("pub fn with_power(", 0xbd00bc79ae24da04),
    ] {
        let now = fingerprint(&item(&source, start));
        if now != expected {
            changed.push(format!("(\"{start}\", {now:#x}),"));
        }
    }
    assert!(changed.is_empty(), "the text in room.rs changed. {LOOK}:\n{}", changed.join("\n"));
}

#[test]
fn the_specification_that_was_proved_has_not_changed() {
    for (component, version) in [("group-exchanges", "0.1.5"), ("group-gains", "0.1.5"), ("group-heat-balance", "0.1.3")] {
        let text = read_to_string(format!("../../spec/components/{component}.yaml")).unwrap();
        let now = text.lines().find_map(|l| l.strip_prefix("version: ")).unwrap().trim();
        assert_eq!(now, version, "{component} has another version. {LOOK}");
    }
}
