//! What every generated component needs, a library of its own. Nothing here depends on a component. A change here compiles all of them again.
#![allow(non_snake_case, unused, clippy::all)]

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

// --- a component for a caller that knows only names: links.rs
/// A value: numbers or words.
#[derive(Clone, Debug, PartialEq)]
pub enum Val {
    N(f64), V(Vec<f64>), W(&'static str), Ws(Vec<&'static str>),
    /// The links to follow, where the fields leave a choice.
    From(&'static [&'static str]),
}
pub struct Input {
    pub name: &'static str, pub state: bool, pub choice: bool, pub per: &'static str, pub from: &'static [&'static str], pub runs: &'static [&'static str],
    /// The runs or services that each source counts for. Empty: all.
    pub serves: &'static [&'static [&'static str]],
    /// The words that must be true of what is calculated, for each source.
    pub only: &'static [&'static [&'static str]],
    pub step: &'static str, pub take: &'static str, pub how: &'static str, pub what: &'static str, pub apart: &'static [&'static str], pub window: &'static str, pub first: &'static str,
}
pub struct Component {
    pub name: &'static str, pub often: &'static str, pub runs: &'static [&'static str], pub inputs: &'static [Input], pub outputs: &'static [&'static str],
    /// The options with other formulas than the chosen ones.
    pub options: &'static [(&'static str, &'static str)],
    pub call: fn(&[Val], &[(&str, &str)]) -> Result<Vec<Val>, Refusal>,
}
fn read<T: Word>(t: &str, n: &'static str) -> Result<T, Refusal> { T::read(t).ok_or(Refusal::Domain(n)) }
impl Val {
    pub fn n(&self) -> f64 { self.number("one number").unwrap() }
    pub fn v(&self) -> Vec<f64> { self.numbers("numbers").unwrap() }
    pub fn number(&self, n: &'static str) -> Result<f64, Refusal> {
        match self { Val::N(x) => Ok(*x), Val::V(v) if v.len() == 1 => Ok(v[0]), _ => Err(Refusal::Domain(n)) }
    }
    pub fn numbers(&self, n: &'static str) -> Result<Vec<f64>, Refusal> {
        match self { Val::N(x) => Ok(vec![*x]), Val::V(v) => Ok(v.clone()), Val::Ws(l) if l.is_empty() => Ok(vec![]), _ => Err(Refusal::Domain(n)) }
    }
    pub fn word<T: Word>(&self, n: &'static str) -> Result<T, Refusal> {
        let l = self.words(n)?;
        if l.len() == 1 { Ok(l[0]) } else { Err(Refusal::Domain(n)) }
    }
    pub fn words<T: Word>(&self, n: &'static str) -> Result<Vec<T>, Refusal> {
        match self {
            Val::W(t) => Ok(vec![read(t, n)?]),
            Val::Ws(l) => l.iter().map(|t| read(t, n)).collect(),
            other => other.numbers(n)?.iter().map(|x| read(&x.to_string(), n)).collect(),
        }
    }
    /// The largest relative difference. Infinite for other words or another length.
    pub fn far(&self, other: &Val) -> f64 {
        match (self, other) {
            (Val::N(_) | Val::V(_), Val::N(_) | Val::V(_)) => {
                let (a, b) = (self.v(), other.v());
                if a.len() != b.len() { return f64::INFINITY; }
                a.iter().zip(&b).map(|(x, y)| (x - y).abs() / x.abs().max(y.abs()).max(1.0)).fold(0.0, f64::max)
            }
            (a, b) => if a == b { 0.0 } else { f64::INFINITY },
        }
    }
}
