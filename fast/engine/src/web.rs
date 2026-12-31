//! The way in from JavaScript, without wasm-bindgen: write UTF-8 into memory from `alloc`, call, read the answer
//! at `output()`. Every call gives the length of the answer.

use crate::api::{refused, Session};
use crate::flat::Desk;
use std::cell::RefCell;

thread_local! {
    static SESSION: RefCell<Session> = RefCell::default();
    static OUTPUT: RefCell<String> = RefCell::default();
    static DESK: RefCell<Option<Desk>> = const { RefCell::new(None) };
    static NUMBERS: RefCell<Vec<f64>> = RefCell::default();
}

#[no_mangle]
pub extern "C" fn alloc(n: usize) -> *mut u8 {
    let mut v = Vec::<u8>::with_capacity(n);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// Takes back the memory of `alloc` and reads it as text.
fn take(p: *mut u8, n: usize) -> Result<String, String> {
    // SAFETY: the caller hands over what `alloc(n)` gave, with n bytes written.
    let v = unsafe { Vec::from_raw_parts(p, n, n) };
    String::from_utf8(v).map_err(|_| "the text is not UTF-8".into())
}

fn answer(f: impl FnOnce(&mut Session) -> Result<String, String>) -> usize {
    let o = SESSION.with(|s| f(&mut s.borrow_mut())).unwrap_or_else(|e| refused(&e));
    let n = o.len();
    OUTPUT.with(|x| *x.borrow_mut() = o);
    n
}

const OK: &str = "{}";

#[no_mangle]
pub extern "C" fn output() -> *const u8 {
    OUTPUT.with(|x| x.borrow().as_ptr())
}
#[no_mangle]
pub extern "C" fn timetables(p: *mut u8, n: usize) -> usize {
    answer(|s| s.timetables(&take(p, n)?).map(|_| OK.into()))
}
#[no_mangle]
pub extern "C" fn weather(hot: u32, p: *mut u8, n: usize) -> usize {
    answer(|s| s.weather(hot != 0, &take(p, n)?).map(|_| OK.into()))
}
#[no_mangle]
pub extern "C" fn rule(p: *mut u8, n: usize) -> usize {
    answer(|s| s.rule(&take(p, n)?).map(|_| OK.into()))
}
#[no_mangle]
pub extern "C" fn forget() -> usize {
    answer(|s| s.forget().map(|_| OK.into()))
}
/// `all` 0: only the Bbio. 1: DH, Cep and Cep,nr too.
#[no_mangle]
pub extern "C" fn calculate(all: u32, p: *mut u8, n: usize) -> usize {
    answer(|s| s.calculate(&take(p, n)?, all != 0))
}
/// `calc` 0: Th-B, 1: Th-C, 2: Th-D.
#[no_mangle]
pub extern "C" fn hours(calc: u32, from: usize, to: usize, p: *mut u8, n: usize) -> usize {
    answer(|s| s.hours(&take(p, n)?, ["Th-B", "Th-C", "Th-D"][calc.min(2) as usize], from, to))
}

// The way in for houses that are already numbers: `flat`. Each call gives -1 for an error, whose text is then at `output()`
// with the length `failed()`.

#[no_mangle]
pub extern "C" fn numbers(n: usize) -> *mut f64 {
    let mut v = Vec::<f64>::with_capacity(n);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

fn take_numbers(p: *mut f64, n: usize) -> Vec<f64> {
    // SAFETY: the caller hands over what `numbers(n)` gave, with n values written.
    unsafe { Vec::from_raw_parts(p, n, n) }
}

fn desk(f: impl FnOnce(&mut Desk) -> Result<usize, String>) -> i32 {
    let r = DESK.with(|d| f(d.borrow_mut().as_mut().ok_or("flat: call flat_start first")?));
    r.map_or_else(
        |e| {
            OUTPUT.with(|x| *x.borrow_mut() = e);
            -1
        },
        |n| n as i32,
    )
}

#[no_mangle]
pub extern "C" fn failed() -> usize {
    OUTPUT.with(|x| x.borrow().len())
}
#[no_mangle]
pub extern "C" fn numbers_out() -> *const f64 {
    NUMBERS.with(|x| x.borrow().as_ptr())
}
#[no_mangle]
pub extern "C" fn flat_start() -> i32 {
    match Desk::conventional() {
        Ok(d) => DESK.with(|x| *x.borrow_mut() = Some(d)),
        Err(e) => {
            OUTPUT.with(|x| *x.borrow_mut() = e);
            return -1;
        }
    }
    0
}
#[no_mangle]
pub extern "C" fn flat_place(p: *mut f64, n: usize) -> i32 {
    let v = take_numbers(p, n);
    desk(|d| d.place(&v))
}
#[no_mangle]
pub extern "C" fn flat_leave(place: usize) -> i32 {
    desk(|d| {
        d.leave(place);
        Ok(0)
    })
}
#[no_mangle]
pub extern "C" fn flat_rules(p: *mut u8, n: usize) -> i32 {
    let ids = take(p, n).unwrap_or_default();
    desk(|d| d.rules(&ids))
}
type Run = fn(&mut Desk, usize, usize, &[f64], &[f64], bool) -> Result<Vec<f64>, String>;
fn flat(run: Run, place: usize, rules: usize, house: Vec<f64>, follow: Vec<f64>, every_hour: bool) -> i32 {
    desk(|d| {
        let a = run(d, place, rules, &house, &follow, every_hour)?;
        let n = a.len();
        NUMBERS.with(|x| *x.borrow_mut() = a);
        Ok(n)
    })
}
fn followed(p: *mut f64, m: usize) -> Vec<f64> {
    if m == 0 { Vec::new() } else { take_numbers(p, m) }
}

/// The number of values at `numbers_out()`.
#[no_mangle]
pub extern "C" fn flat_bbio(place: usize, rules: usize, p: *mut f64, n: usize, follow: *mut f64, m: usize, every_hour: u32) -> i32 {
    flat(Desk::bbio, place, rules, take_numbers(p, n), followed(follow, m), every_hour != 0)
}
/// Timetables of a zone as text. Gives their number for `building_bbio`.
#[no_mangle]
pub extern "C" fn building_timetables(p: *mut u8, n: usize) -> i32 {
    let text = take(p, n);
    desk(|d| d.timetables(&text?))
}
/// The numbers in and out are described in `flat_building_dh.rs`.
#[no_mangle]
pub extern "C" fn building_dh(place: usize, rules: usize, p: *mut f64, n: usize, every_hour: u32) -> i32 {
    flat(Desk::building_dh, place, rules, take_numbers(p, n), Vec::new(), every_hour != 0)
}
/// The numbers in and out are described in `flat_building_cep.rs`.
#[no_mangle]
pub extern "C" fn building_cep(place: usize, rules: usize, p: *mut f64, n: usize, every_hour: u32) -> i32 {
    flat(Desk::building_cep, place, rules, take_numbers(p, n), Vec::new(), every_hour != 0)
}
/// The numbers in and out are described in `flat_building.rs`.
#[no_mangle]
pub extern "C" fn building_bbio(place: usize, rules: usize, p: *mut f64, n: usize, every_hour: u32) -> i32 {
    flat(Desk::building, place, rules, take_numbers(p, n), Vec::new(), every_hour != 0)
}
#[no_mangle]
pub extern "C" fn flat_dh(place: usize, rules: usize, p: *mut f64, n: usize, follow: *mut f64, m: usize, every_hour: u32) -> i32 {
    flat(Desk::dh, place, rules, take_numbers(p, n), followed(follow, m), every_hour != 0)
}
#[no_mangle]
pub extern "C" fn flat_cep(place: usize, rules: usize, p: *mut f64, n: usize, follow: *mut f64, m: usize, every_hour: u32) -> i32 {
    flat(Desk::cep, place, rules, take_numbers(p, n), followed(follow, m), every_hour != 0)
}
