//! What every generated component needs. Nothing here depends on a component.

#[derive(Clone, Debug, PartialEq)]
pub enum Refusal {
    /// A condition of the specification does not hold.
    Domain(&'static str),
    /// An operation without a result, which no condition had excluded.
    Partial(&'static str),
}
pub type R = Result<f64, Refusal>;

#[inline]
pub fn div(a: f64, b: f64) -> R { if b == 0.0 { Err(Refusal::Partial("division by zero")) } else { Ok(a / b) } }
#[inline]
pub fn pow(a: f64, b: f64) -> R {
    if a == 0.0 && b < 0.0 || a < 0.0 && b != b.floor() { Err(Refusal::Partial("power")) } else { Ok(a.powf(b)) }
}
#[inline]
pub fn sqrt(a: f64) -> R { if a < 0.0 { Err(Refusal::Partial("root of a negative number")) } else { Ok(a.sqrt()) } }
#[inline]
pub fn log(a: f64) -> R { if a <= 0.0 { Err(Refusal::Partial("logarithm")) } else { Ok(a.ln()) } }
#[inline]
pub fn exp(a: f64) -> R { Ok(a.exp()) }
#[inline]
pub fn asin(a: f64) -> R { if a.abs() > 1.0 { Err(Refusal::Partial("arcsine")) } else { Ok(a.asin()) } }
#[inline]
pub fn acos(a: f64) -> R { if a.abs() > 1.0 { Err(Refusal::Partial("arccosine")) } else { Ok(a.acos()) } }
#[inline]
pub fn finite(a: f64, _name: &'static str) -> R { if a.is_finite() { Ok(a) } else { Err(Refusal::Partial("overflow")) } }

pub fn number_key(keys: &[f64], k: f64) -> Option<usize> { keys.iter().position(|x| *x == k) }
#[inline]
pub fn look(table: &[Option<f64>], size: &[usize], keys: &[Option<usize>]) -> R {
    let mut at = 0;
    for (n, k) in size.iter().zip(keys) {
        match k { Some(k) => at = at * n + k, None => return Err(Refusal::Partial("no such row")) }
    }
    table[at].ok_or(Refusal::Partial("empty cell"))
}

/// Where `at` is zero between two ends of opposite sign: a straight line (Illinois), or the middle when that is slow.
pub fn root(at: impl Fn(f64) -> R, low: f64, high: f64) -> R {
    let (mut a, mut b) = (low, high);
    let (at_a, at_b) = (at(a)?, at(b)?);
    if at_a == 0.0 { return Ok(a); }
    if at_b == 0.0 { return Ok(b); }
    if (at_a > 0.0) == (at_b > 0.0) {
        // an end can be the solution itself, on the wrong side by rounding
        if at_a.abs() < 1e-9 * at_b.abs() { return Ok(a); }
        if at_b.abs() < 1e-9 * at_a.abs() { return Ok(b); }
        return Err(Refusal::Partial("no change of sign"));
    }
    let (mut wa, mut wb, mut moved, mut slow, mut width) = (at_a, at_b, 0, 0, (b - a).abs());
    for _ in 0..400 {
        let margin = 1e-15 * (1.0 + a.abs());
        if (b - a).abs() <= margin { break; }
        let middle = (a + b) / 2.0;
        if middle == a || middle == b { break; }
        let mut x = if slow == 2 { middle } else { (a * wb - b * wa) / (wb - wa) };
        x = x.min(a.max(b) - margin / 2.0).max(a.min(b) + margin / 2.0);
        let v = at(x)?;
        if v == 0.0 { return Ok(x); }
        if (v > 0.0) == (at_a > 0.0) {
            if moved == 1 { wb /= 2.0; }
            a = x; wa = v; moved = 1;
        } else {
            if moved == 2 { wa /= 2.0; }
            b = x; wb = v; moved = 2;
        }
        let now = (b - a).abs();
        if now < width / 2.0 { slow = 0; width = now; } else { slow = if slow < 2 { slow + 1 } else { 0 }; }
    }
    Ok((a + b) / 2.0)
}

/// No two values are equal.
pub fn distinct(mut v: Vec<f64>) -> bool { v.sort_by(f64::total_cmp); v.windows(2).all(|w| w[0] != w[1]) }

/// A word of a choice.
pub trait Word: Sized + Copy { fn read(t: &str) -> Option<Self>; fn text(self) -> &'static str; }
