//! Calls components by name and finds each input by what its own fields say: `from`, `take`, `serves`, `only_with`, `run`, `step`, `collect`, `per`, `window`, `initial`.
//! What no field says comes with the call. Order: with the call, link, data of the element or use, data of the component, value of the hour, first value, data of the house.
//! A result has an address: component, `@` and what it was calculated for (a window, the generation `heating`) or its run, and the name. Nothing here knows a formula or a component.
use crate::support::{Refusal, Word};
use std::collections::{HashMap, HashSet};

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
pub type Chosen = Vec<(&'static str, &'static str)>;
pub struct Component {
    pub name: &'static str, pub often: &'static str, pub runs: &'static [&'static str], pub inputs: &'static [Input], pub outputs: &'static [&'static str],
    /// The options with other formulas than the chosen ones.
    pub options: &'static [(&'static str, &'static str)],
    pub call: fn(&[Val], &[(&str, &str)]) -> Result<Vec<Val>, Refusal>,
}
pub type Go<T> = Result<T, String>;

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

/// How a value is found.
#[derive(Clone)]
enum Source {
    Fixed(Val), Hourly, First, Missing,
    /// Results of this hour, of the hour before (or two before), of the day before, of the run that came last, all values of a window of time.
    Now(Vec<usize>), Before(Vec<usize>, bool), DayBefore(usize), LastRun(Vec<String>), Times(usize),
    /// One source for each group of rooms, for a run that is for all of them.
    Groups(Vec<Source>),
    /// For a list with a value for each emitter: the result that its own words choose, or what the house says of it.
    Emitters(Vec<Result<usize, f64>>),
}
#[derive(Clone)]
struct Slot { key: String, now: Option<Val>, at: i64, order: u64, before: Option<Val>, before_that: Option<Val>, slow: bool, late: bool, all: Option<Vec<f64>> }
#[derive(Clone)]
struct Plan { sources: Vec<Source>, outs: Vec<usize> }
/// The two words that hold for a pair: an emitter and its network, a loop of collectors and its tank.
const EMITTER: &str = "emitter-on-this-network";
const LOOP: &str = "loop-of-this-tank";
/// Of a list with a network for each group, the one of this group.
const OF_THE_GROUP: &str = "networks-of-this-group";
type Data = HashMap<String, HashMap<String, Val>>;
type Given = Vec<(&'static str, Val)>;

#[derive(Clone)]
pub struct World {
    parts: HashMap<&'static str, &'static Component>, data: Data, slots: Vec<Slot>, ids: HashMap<String, usize>, plans: HashMap<(&'static str, &'static str), Plan>, changed: Vec<usize>,
    slow: HashSet<&'static str>, watched: HashSet<String>, order: u64,
    pub h: i64,
    /// The options that hold instead of the chosen ones, by component. And how often any other option gave another result, if this is asked.
    pub options: HashMap<&'static str, Chosen>, pub reached: Option<HashMap<(&'static str, &'static str, &'static str), u64>>,
    pub hourly: HashMap<&'static str, Val>,
    /// The elements of an index of which each has a calculation of its own. What `own: temperature` means. The first values that have only a name.
    /// An index of one group of rooms has the group before its name: `g0:window`.
    pub members: HashMap<&'static str, Vec<&'static str>>, pub own: HashMap<&'static str, usize>, pub first: HashMap<&'static str, f64>,
    /// The tags of the groups of rooms, if there are several: `g0`, and `g0/w0` for its window. A list per group, or per network with one network in each group, has their order.
    pub groups: Vec<&'static str>,
    /// The hours of the month, and the hour in which the day from nine to nine began.
    pub month: (i64, i64), pub nine: i64,
    /// Every input that came with the call, and every first value that has only a name, if this is asked: its first value, and whether it changed.
    pub given: Option<std::collections::BTreeMap<String, (Val, bool)>>,
    /// Every calculation in its sequence, if this is asked: the hour, the component and its tag.
    pub calls: Option<Vec<(i64, &'static str, &'static str)>>,
    /// The values of the data that a calculation took.
    taken: std::cell::RefCell<HashSet<(String, &'static str)>>,
}

fn V_of(x: &Val, n: usize) -> Val { Val::V(vec![x.n(); n]) }
fn join(a: &str, b: &str) -> String { if a.is_empty() || a == b { b.into() } else if b.is_empty() { a.into() } else { format!("{a}/{b}") } }
/// The tag in the address of a run or a result.
fn tag_of(key: &str) -> &str { key.split_once('@').map_or("", |k| k.1.split('.').next().unwrap()) }
pub fn address(of: &str, tag: &str, out: &str) -> String { if tag.is_empty() { format!("{of}.{out}") } else { format!("{of}@{tag}.{out}") } }
/// "a@b.c#9" is element 9 of a@b.c
fn part(key: &str) -> (&str, Option<usize>) { match key.split_once('#') { Some((k, n)) => (k, n.parse().ok()), None => (key, None) } }
pub fn forever(t: &str) -> &'static str { Box::leak(t.to_string().into_boxed_str()) }

impl World {
    /// `text` has lines of scope, input, L for a list or S, and values.
    pub fn new(text: &str, all: &[&'static Component]) -> World {
        let mut data: Data = HashMap::new();
        for line in text.lines() {
            let p: Vec<&str> = line.splitn(4, ' ').collect();
            let words: Vec<&'static str> = p[3].split(',').filter(|t| !t.is_empty()).map(|t| forever(&t.replace('~', " "))).collect();
            let numbers: Option<Vec<f64>> = words.iter().map(|t| t.parse().ok()).collect();
            let v = match (p[2], numbers) { ("S", Some(n)) => Val::N(n[0]), ("S", None) => Val::W(words[0]), (_, Some(n)) => Val::V(n), _ => Val::Ws(words) };
            data.entry(p[0].into()).or_default().insert(p[1].into(), v);
        }
        World {
            parts: all.iter().map(|c| (c.name, *c)).collect(), data, slots: vec![], ids: HashMap::new(), plans: HashMap::new(), changed: vec![], slow: all.iter().filter(|c| c.often != "hour").map(|c| c.name).collect(),
            watched: all.iter().flat_map(|c| c.inputs).filter(|i| !i.window.is_empty() || i.step == "day").flat_map(|i| i.from).map(|l| l.to_string()).collect(),
            order: 0, h: 0, options: HashMap::new(), reached: None, hourly: HashMap::new(), members: HashMap::new(), own: HashMap::new(), first: HashMap::new(), groups: vec![], month: (0, 0), nine: 0, given: None, calls: None, taken: Default::default(),
        }
    }
    fn id(&mut self, key: &str) -> usize {
        if let Some(i) = self.ids.get(key) { return *i; }
        let (of, out) = (key.split(['@', '.']).next().unwrap(), key.rsplit('.').next().unwrap());
        // a result over the day from nine to nine belongs to the day on which that day began
        let late = self.parts.get(of).map_or(false, |c| c.inputs.iter().any(|i| i.window == "nine-to-nine"));
        let all = if self.watched.contains(&format!("{of}.{out}")) { Some(vec![f64::NAN; 8761]) } else { None };
        self.slots.push(Slot { key: key.into(), now: None, at: -1, order: 0, before: None, before_that: None, slow: self.slow.contains(of), late, all });
        self.ids.insert(key.into(), self.slots.len() - 1);
        self.slots.len() - 1
    }
    /// The number of the group for which this is calculated.
    fn group(&self, tag: &str) -> Option<usize> { self.groups.iter().position(|g| Some(*g) == tag.split('/').next()) }
    /// The tag that the house names as `part_of` of this one, and the one that is part of it.
    fn whole(&self, tag: &str) -> Option<&'static str> { match self.data.get(tag)?.get("part_of") { Some(Val::W(t)) => Some(t), _ => None } }
    fn loop_of(&self, tag: &str) -> Option<&str> { self.data.iter().find(|(_, d)| d.get("part_of") == Some(&Val::W(forever(tag)))).map(|(t, _)| &t[..]) }
    /// The generation of each emitter, if the house has several with a network each.
    fn owners(&self) -> &[&'static str] { match self.data.get("emitters").and_then(|d| d.get("generation")) { Some(Val::Ws(l)) => l, _ => &[] } }
    /// The result that a link means for this calculation, the nearest first.
    fn find(&self, link: &str, run: &str, tag: &str, words: &[&str], good: fn(&Slot) -> bool) -> Option<usize> {
        let (of, out) = link.split_once('.').unwrap();
        let runs = self.parts.get(of).map_or(&[][..], |c| c.runs);
        let (usage, own) = tag.split_once('/').unwrap_or((tag, tag));
        let tags = |usage: &str, tag: &str| if run == "same" { if runs.contains(&own) { vec![join(usage, own), own.into()] } else { vec![] } }
            else if runs.contains(&run) { vec![join(usage, run), run.into()] }
            // without runs of its own a source can have a calculation for each service
            else if runs.is_empty() && ["heating", "cooling", "hot-water"].contains(&run) { vec![join(usage, run), run.into(), tag.into(), usage.into(), String::new()] }
            else { vec![tag.into(), usage.into(), String::new()] };
        // what this is part of, and for a link between a tank and its loop the loop too
        let whole = self.whole(usage).or_else(|| if words.contains(&LOOP) { self.loop_of(usage) } else { None });
        tags(usage, tag).into_iter().chain(whole.into_iter().flat_map(|b| tags(b, b))).find_map(|t| self.ids.get(&address(of, &t, out)).copied().filter(|i| good(&self.slots[*i])))
    }
    fn resolve(&self, c: &'static Component, tag: &str, i: &Input, picked: Option<&[&'static str]>) -> Source {
        let usage = tag.split('/').next().unwrap();
        let me = address(c.name, tag, i.name);
        let now = tag.rsplit('/').next().unwrap();
        let said = |word: &str| ["*", if usage.is_empty() { "generation" } else { usage }, tag].iter().any(|s| self.data.get(*s).and_then(|d| d.get("arrangements")).map_or(false, |v| matches!(v, Val::Ws(l) if l.contains(&word))));
        // the two words for a pair: a list with a value for each network asks each network, below
        let is = |word: &str| said(word) || word == EMITTER && (i.per == "dp" && !self.owners().is_empty() || self.owners().contains(&usage)) || word == LOOP && (self.whole(usage).is_some() || self.loop_of(usage).is_some());
        // each emitter of the house has words of its own
        let emitters = self.elements("emitter");
        if i.per == "emitter" && picked.is_none() && !emitters.is_empty() {
            let has = |e: &str, word: &str| matches!(self.data(&format!("{e}.arrangements")), Some(Val::Ws(l)) if l.contains(&word));
            if i.only.iter().flat_map(|l| l.iter()).any(|word| emitters.iter().any(|e| has(e, word))) {
                let own = match self.data(&format!("{}.{}", c.name, i.name)) { Some(Val::V(l)) => l.clone(), _ => vec![] };
                if !own.is_empty() { self.taken.borrow_mut().insert((c.name.into(), i.name)); }
                let each = emitters.iter().enumerate().map(|(k, e)| (0..i.from.len()).filter(|n| i.only[*n].iter().all(|word| is(word) || has(e, word)))
                    .find_map(|n| self.find(i.from[n], i.runs[n], tag, i.only[n], |s| s.now.is_some())).ok_or(own.get(k).copied().unwrap_or(f64::NAN))).collect();
                return Source::Emitters(each);
            }
        }
        // a generation with a name of its own serves what its words say
        let service = |n: usize| now == usage && self.members.get("gen").map_or(false, |l| l.contains(&now)) && !now.is_empty() && [("heats-rooms", "heating"), ("makes-hot-water", "hot-water")].iter().any(|(word, s)| i.serves[n].contains(s) && is(word));
        let serves = |n: usize| (i.serves[n].is_empty() || i.serves[n].contains(&now) || service(n)) && i.only[n].iter().all(|word| is(word));
        // links that all hold for other runs or arrangements give nothing, also no first value: `meaning` says what to take, and the call must bring it
        let elsewhere = picked.is_none() && !i.from.is_empty() && (0..i.from.len()).all(|n| !serves(n));
        // the same input for each group, where this run is for all of them
        let of_groups = |w: &World| {
            if w.groups.is_empty() || w.group(tag).is_some() || picked.is_some() { return None; }
            let all: Vec<Source> = w.groups.iter().map(|g| w.resolve(c, forever(&join(g, if tag.is_empty() { "" } else { now })), i, None)).collect();
            if all.iter().any(|s| matches!(s, Source::Fixed(_) | Source::Hourly | Source::First | Source::Missing)) { None } else { Some(Source::Groups(all)) }
        };
        if i.step == "run" && matches!(i.per, "gr" | "group") { if let Some(s) = of_groups(self) { return s; } }
        if i.step == "run" && picked.is_none() && !elsewhere {
            return Source::LastRun(i.from.iter().enumerate().filter(|(n, _)| serves(*n)).flat_map(|(_, l)| {
                let (of, out) = l.split_once('.').unwrap();
                let runs = self.parts[of].runs;
                if runs.is_empty() { vec![address(of, usage, out), address(of, "", out)] } else { runs.iter().map(|r| address(of, &join(usage, r), out)).collect() }
            }).collect());
        }
        let good: fn(&Slot) -> bool = if i.state && i.window.is_empty() { |s| s.before.is_some() } else { |s| s.now.is_some() };
        let mut found: Vec<(&str, Vec<usize>)> = vec![];
        // a source with several runs, each with its word, is there once for each
        for (at, l) in picked.unwrap_or(i.from).iter().enumerate() {
            let n = if picked.is_none() { at } else { i.from.iter().position(|x| x == l).unwrap_or_else(|| panic!("{me} has no link {l}")) };
            if i.take == "one" && !found.is_empty() { break; }
            if picked.is_none() && !serves(n) { continue; }
            let (of, out) = l.split_once('.').unwrap();
            if (i.how, i.what) == ("sum", "run") {
                let runs: Vec<usize> = self.parts[of].runs.iter().filter_map(|r| self.find(l, r, tag, i.only[n], good)).collect();
                if !runs.is_empty() { found.push((of, runs)); }
                continue;
            }
            if let Some(id) = self.find(l, i.runs[n], tag, i.only[n], good) { found.push((if picked.is_some() { "" } else { of }, vec![id])); continue; }
            // tanks and heaters have a calculation of their own too: a component of the group or the house takes that of each
            let of_all = if tag.is_empty() && ["sto", "gnr"].contains(&i.per) { "gen" } else { i.per };
            let each: Vec<usize> = self.members.get(&*format!("{usage}:{of_all}")).or_else(|| self.members.get(of_all)).into_iter().flatten().filter_map(|t| self.ids.get(&address(of, t, out)).copied()).filter(|n| good(&self.slots[*n])).collect();
            if !each.is_empty() { found.push((of, each)); }
        }
        let ids: Vec<usize> = found.iter().flat_map(|f| f.1.clone()).collect();
        if i.take.is_empty() && found.iter().any(|f| f.0 != found[0].0) || i.per.is_empty() && i.how != "sum" && ids.len() > 1 {
            panic!("{me} has several sources and no field says which: {:?}", ids.iter().map(|n| &self.slots[*n].key).collect::<Vec<_>>());
        }
        if !ids.is_empty() {
            if !i.window.is_empty() { return Source::Times(ids[0]); }
            if i.step == "day" { return Source::DayBefore(ids[0]); }
            return if i.state { Source::Before(ids, i.step == "2 hours") } else { Source::Now(ids) };
        }
        if !elsewhere { if let Some(s) = of_groups(self) { return s; } }
        let of = |scope: &str| {
            let v = self.data.get(scope).and_then(|d| d.get(i.name)).cloned();
            if v.is_some() { self.taken.borrow_mut().insert((scope.into(), i.name)); }
            v
        };
        if let Some(v) = of(tag).or_else(|| of(usage)).or_else(|| of(&format!("{}#{tag}", c.name))).or_else(|| of(&format!("{}#{usage}", c.name))).or_else(|| of(&format!("{}#{now}", c.name))).or_else(|| of(c.name)) { return Source::Fixed(v); }
        if self.hourly.contains_key(i.name) { return Source::Hourly; }
        if i.state && i.window.is_empty() && !i.first.is_empty() && !elsewhere { return Source::First; }
        if let Some(v) = of("*") { return Source::Fixed(v); }
        if !i.window.is_empty() { return Source::Fixed(Val::V(vec![])); }     // a list over time before its first entry
        Source::Missing
    }
    /// The values of a list over time, the most recent first if it counts back from now.
    fn times(&self, i: &Input, s: &Slot) -> Vec<f64> {
        let all = s.all.as_ref().unwrap();
        let some = |a: i64, b: i64| (a.max(0)..=b.min(8760)).map(|h| all[h as usize]).filter(|x| !x.is_nan()).collect::<Vec<f64>>();
        let day = (self.h - 1).div_euclid(24) + 1;
        let of_day = |d: i64| if d < 1 { None } else { some(24 * d - 23, 24 * d).last().copied() };
        match i.window {
            "day-before" => some(24 * day - 47, 24 * day - 24),
            "nine-to-nine" => some(self.nine, self.h - 1),
            "month" => some(self.month.0, self.month.1),
            "year" if i.per == "day" => (1..=365).filter_map(of_day).collect(),
            "year" => some(1, 8760),
            w => {
                let (a, b) = w.split_once(',').unwrap();
                let (a, b): (i64, i64) = (a.parse().unwrap(), b.parse().unwrap());
                // the hours to come, and after the last hour the first of the same year
                if a >= 0 { return (a..=b).map(|n| all[((self.h - 1 + n) % 8760 + 1) as usize]).collect(); }
                if s.slow { return (-b..=-a).map_while(|n| of_day(day - n + s.late as i64)).collect(); }
                (-b..=-a).map_while(|n| if self.h - n < 1 { None } else { Some(all[(self.h - n) as usize]) }).collect()
            }
        }
    }
    /// Whether the link that gave this result has the word for an emitter and its network.
    fn asks_the_emitter(&self, i: &Input, key: &str) -> bool { let of = (key.split(['@', '.']).next().unwrap(), key.rsplit('.').next().unwrap()); i.from.iter().zip(i.only).any(|(l, words)| l.split_once('.') == Some(of) && words.contains(&EMITTER)) }
    fn value(&self, i: &Input, s: &Source, me: &str) -> Option<Val> {
        // of a list per group, or per network with one in each group, the element of this one
        let mine = |s: &Slot, v: Val| {
            match (self.group(tag_of(me)), &v) {
                (Some(n), Val::V(l)) if ((i.how, i.what) == ("own", "group") || i.only.iter().any(|l| l.contains(&OF_THE_GROUP))) && self.group(tag_of(&s.key)).is_none() && l.len() == self.groups.len() => Val::N(l[n]),
                _ => v,
            }
        };
        let current = |n: &usize| {
            let s = &self.slots[*n];
            if s.at != self.h && !s.slow { panic!("hour {}: {me}.{} reads {} of hour {}", self.h, i.name, s.key, s.at); }
            mine(s, s.now.clone().unwrap())
        };
        let first = || if i.choice { Some(Val::W(i.first)) } else { i.first.parse().ok().or_else(|| self.first.get(i.first).copied()).map(Val::N) };
        let v = match s {
            Source::Fixed(v) => return Some(v.clone()),
            Source::Hourly => return Some(self.hourly[i.name].clone()),
            Source::First => return if self.groups.is_empty() || self.group(tag_of(me)).is_some() || !matches!(i.per, "gr" | "group") { first() } else { first().map(|x| V_of(&x, self.groups.len())) },
            Source::Groups(all) => {
                let all: Vec<Val> = all.iter().zip(&self.groups).map(|(s, g)| self.value(i, s, &address(me.split('@').next().unwrap(), g, ""))).collect::<Option<_>>()?;
                let all = if all.iter().all(|v| matches!(v, Val::W(_) | Val::Ws(_))) { Val::Ws(all.iter().flat_map(|v| match v { Val::W(t) => vec![*t], Val::Ws(l) => l.clone(), _ => vec![] }).collect()) } else { Val::V(all.iter().flat_map(|v| v.v()).collect()) };
                return Some(if i.per.is_empty() { assert!(i.how == "sum", "{me}.{} has one value for each group", i.name); Val::N(all.v().iter().sum()) } else { all });
            }
            Source::Missing => return None,
            Source::Emitters(all) => {
                let all: Vec<f64> = all.iter().map(|x| x.map_or_else(|own| own, |n| current(&n).n())).collect();
                if all.iter().any(|x| x.is_nan()) { return None; }
                return Some(Val::V(all));
            }
            // of a list per emitter only those on this network, and for a list of networks the sum of each
            Source::Now(ids) if ids.len() == 1 && !self.owners().is_empty() && (self.asks_the_emitter(i, &self.slots[ids[0]].key) || (i.per, i.how, i.what) == ("dp", "sum", "emitter")) => {
                let (l, asks) = (current(&ids[0]).v(), self.asks_the_emitter(i, &self.slots[ids[0]].key));
                let of = |network: &str| l.iter().zip(self.owners()).filter(|(_, o)| !asks || **o == network).map(|(x, _)| *x).collect::<Vec<f64>>();
                if i.per == "dp" { return Some(Val::V(self.members["dp"].iter().map(|s| of(s).iter().sum()).collect())); }
                Val::V(of(tag_of(me).split('/').next().unwrap()))
            }
            Source::Now(ids) if ids.len() == 1 => current(&ids[0]),
            Source::Now(ids) => Val::V(ids.iter().flat_map(|n| current(n).v()).collect()),
            Source::Before(ids, two) => {
                let mut all: Vec<Val> = ids.iter().filter_map(|n| if *two { self.slots[*n].before_that.clone() } else { self.slots[*n].before.clone() }).collect();
                match all.len() { 0 => return first(), 1 => all.remove(0), _ => Val::V(all.iter().flat_map(|v| v.v()).collect()) }
            }
            // from midnight to midnight in UTC
            Source::DayBefore(n) => match self.slots[*n].all.as_ref().unwrap()[..=((self.h - 1).max(0) / 24 * 24) as usize].iter().rfind(|x| !x.is_nan()) { Some(x) => Val::N(*x), None => return first() },
            Source::LastRun(keys) => match keys.iter().filter_map(|k| self.ids.get(k)).map(|n| &self.slots[*n]).filter(|s| s.now.is_some()).max_by_key(|s| s.order) {
                Some(s) => s.now.clone().unwrap(),
                None => return first(),
            },
            Source::Times(n) if i.what == "day" => self.slots[*n].now.clone().unwrap(),
            Source::Times(n) => Val::V(self.times(i, &self.slots[*n])),
        };
        let for_all = !self.groups.is_empty() && matches!(i.per, "gr" | "group" | "ds" | "ds_e") && self.group(tag_of(me)).is_none();
        // a source that gives its values for each element is not added up, also where another source of this input is
        let apart = match s { Source::Now(ids) | Source::Before(ids, _) => i.apart.iter().any(|of| self.slots[ids[0]].key.split(['@', '.']).next() == Some(of)), _ => false };
        Some(match (if apart { "each" } else { i.how }, i.what, v) {
            // one value for the zone holds for each of its groups
            (_, _, Val::N(x)) if for_all && matches!(s, Source::Now(_)) => Val::V(vec![x; self.groups.len()]),
            ("sum", _, v) if !v.v().is_empty() => Val::N(v.v().iter().sum()),
            ("own", "temperature", Val::V(l)) => Val::N(l[self.own[i.name]]),
            ("own", "day", Val::V(l)) if l.len() == 365 => {
                let of = |h: i64| l[((h - 1) / 24) as usize];
                if i.window == "year" || i.per == "hour" { Val::V((1..=8760).map(of).collect()) } else { Val::N(of(self.h)) }
            }
            (_, _, v) => v,
        })
    }
    /// The results of a component, without keeping them.
    pub fn ask(&mut self, name: &'static str, tag: &'static str, given: Given) -> Go<Vec<Val>> {
        let c = self.parts[name];
        for g in &given { assert!(c.inputs.iter().any(|i| i.name == g.0), "{name} has no input {}", g.0); }
        let me = address(name, tag, "").trim_end_matches('.').to_string();
        if !self.plans.contains_key(&(name, tag)) {
            let outs = c.outputs.iter().map(|o| self.id(&address(name, tag, o))).collect();
            self.plans.insert((name, tag), Plan { sources: vec![Source::Missing; c.inputs.len()], outs });
        }
        let mut sources = std::mem::take(&mut self.plans.get_mut(&(name, tag)).unwrap().sources);
        let mut values = vec![];
        for (i, s) in c.inputs.iter().zip(&mut sources) {
            let g = given.iter().find(|g| g.0 == i.name).map(|g| &g.1);
            if let (Some(v), Some(all)) = (g, &mut self.given) { all.entry(format!("{me}.{}", i.name)).and_modify(|e| e.1 |= e.0 != *v).or_insert((v.clone(), false)); }
            if let Some(v) = g { if !matches!(v, Val::From(_)) { values.push(v.clone()); continue; } }
            // a state has no source before the first hour has ended, a list over time none before its first entry
            let open = matches!(s, Source::Missing | Source::First) || !i.window.is_empty() && matches!(s, Source::Fixed(_));
            if let Some(Val::From(l)) = g { *s = self.resolve(c, tag, i, Some(l)); } else if open { *s = self.resolve(c, tag, i, None); }
            if let (Source::First, Some(x), Some(all)) = (&*s, self.first.get(i.first), &mut self.given) { all.entry(i.first.into()).or_insert((Val::N(*x), false)); }
            values.push(self.value(i, s, &me).ok_or_else(|| format!("hour {}: {me} lacks {}", self.h, i.name))?);
        }
        self.plans.get_mut(&(name, tag)).unwrap().sources = sources;
        let options = self.options.get(name).cloned().unwrap_or_default();
        let result = (c.call)(&values, &options).map_err(|e| format!("hour {}: {me} refuses: {e:?}", self.h))?;
        if let Some(reached) = &mut self.reached {
            for (r, o) in c.options {
                let same = (c.call)(&values, &[&options[..], &[(r, o)]].concat()).map_or(false, |other| result.iter().zip(&other).all(|(a, b)| a.far(b) <= 1e-9));
                *reached.entry((name, r, o)).or_insert(0) += !same as u64;
            }
        }
        Ok(result)
    }
    pub fn run(&mut self, name: &'static str, tag: &'static str, given: Given) -> Go<()> {
        let result = self.ask(name, tag, given)?;
        self.order += 1;
        if let Some(calls) = &mut self.calls { calls.push((self.h, name, tag)); }
        for (id, v) in self.plans[&(name, tag)].outs.clone().into_iter().zip(result) { self.put(id, v); }
        Ok(())
    }
    fn put(&mut self, id: usize, v: Val) {
        let s = &mut self.slots[id];
        if let Some(all) = &mut s.all { if let Ok(x) = v.number("") { all[self.h as usize] = x; } }
        (s.now, s.at, s.order) = (Some(v), self.h, self.order);
        self.changed.push(id);
    }
    /// A result of this hour, or the last one of a component that runs less often.
    pub fn val(&self, key: &str) -> Val {
        let (k, n) = part(key);
        let v = self.ids.get(k).and_then(|i| self.slots[*i].now.clone()).unwrap_or_else(|| panic!("no result {key}"));
        match n { Some(n) => Val::N(v.v()[n]), None => v }
    }
    pub fn get(&self, key: &str) -> f64 { self.val(key).n() }
    /// The same of the hour before, or 0 in the first hour.
    pub fn earlier(&self, key: &str) -> f64 { self.ids.get(key).and_then(|i| self.slots[*i].before.as_ref()).map_or(0.0, |v| v.n()) }
    /// Whether it was calculated in this hour.
    pub fn is_now(&self, key: &str) -> bool { self.ids.get(key).map_or(false, |i| self.slots[*i].at == self.h) }
    pub fn has(&self, key: &str) -> bool { self.ids.get(part(key).0).map_or(false, |i| self.slots[*i].now.is_some()) }
    /// The values of the data for one component that ran, which a link or the caller always gave instead.
    pub fn not_taken(&self) -> Vec<String> {
        let taken = self.taken.borrow();
        let ran: HashSet<&str> = self.plans.keys().map(|k| k.0).collect();
        let mut all: Vec<String> = self.data.iter().filter(|(scope, _)| ran.contains(scope.split('#').next().unwrap()))
            .flat_map(|(scope, d)| d.keys().filter(|k| !taken.iter().any(|t| t.0 == *scope && t.1 == k.as_str())).map(move |k| format!("{scope}.{k}"))).collect();
        all.sort();
        all
    }
    /// Where each input of each run comes from, but for data, hours and first values: input, `<-` and the addresses.
    pub fn sources(&self) -> Vec<String> {
        fn ids(s: &Source) -> Vec<usize> { match s { Source::Now(l) | Source::Before(l, _) => l.clone(), Source::Emitters(l) => l.iter().filter_map(|x| x.ok()).collect(), Source::DayBefore(n) | Source::Times(n) => vec![*n], Source::Groups(l) => l.iter().flat_map(ids).collect(), _ => vec![] } }
        let mut all: Vec<String> = self.plans.iter().flat_map(|((c, tag), p)| self.parts[c].inputs.iter().zip(&p.sources).map(move |(i, s)| (address(c, tag, i.name), ids(s))))
            .filter(|(_, l)| !l.is_empty()).map(|(k, l)| format!("{k} <- {}", l.iter().map(|n| &self.slots[*n].key[..]).collect::<Vec<_>>().join(" "))).collect();
        all.sort();
        all
    }
    /// The inputs that take a result of an earlier hour, day or run by their fields: input, `<-` and the addresses.
    pub fn earlier_sources(&self) -> Vec<String> {
        fn keys(w: &World, s: &Source) -> Vec<String> { match s { Source::Before(l, _) => l.iter().map(|n| w.slots[*n].key.clone()).collect(), Source::DayBefore(n) | Source::Times(n) => vec![w.slots[*n].key.clone()], Source::LastRun(l) => l.iter().filter(|k| w.ids.contains_key(*k)).cloned().collect(), Source::Groups(l) => l.iter().flat_map(|s| keys(w, s)).collect(), _ => vec![] } }
        let mut all: Vec<String> = self.plans.iter().flat_map(|((c, tag), p)| self.parts[c].inputs.iter().zip(&p.sources).map(move |(i, s)| (address(c, tag, i.name), keys(self, s))))
            .filter(|(_, l)| !l.is_empty()).map(|(k, l)| format!("{k} <- {}", l.join(" "))).collect();
        all.sort();
        all
    }
    /// The inputs that take a value of the data, with the value.
    pub fn data_taken(&self) -> Vec<(String, Val)> {
        let mut all: Vec<(String, Val)> = self.plans.iter().flat_map(|((c, tag), p)| self.parts[c].inputs.iter().zip(&p.sources).filter_map(move |(i, s)| match s { Source::Fixed(v) => Some((address(c, tag, i.name), v.clone())), _ => None })).collect();
        all.sort_by(|a, b| a.0.cmp(&b.0));
        all
    }
    /// The address of every result so far.
    pub fn names(&self) -> Vec<&str> { self.slots.iter().filter(|s| s.now.is_some()).map(|s| &s.key[..]).collect() }
    pub fn outputs(&self, name: &str) -> &'static [&'static str] { self.parts[name].outputs }
    /// A value of the data: "k5.alpha", "*.A_gr".
    pub fn data(&self, key: &str) -> Option<&Val> { let (scope, name) = key.split_once('.').unwrap(); self.data.get(scope)?.get(name) }
    /// The elements of the data whose names are this letter and a number.
    pub fn elements(&self, letter: &str) -> Vec<&'static str> { (0..).map(|n| format!("{letter}{n}")).take_while(|n| self.data.contains_key(n)).map(|n| forever(&n)).collect() }
    pub fn chosen(&self, component: &str, reading: &str, option: &str) -> bool { self.options.get(component).map_or(false, |l| l.contains(&(reading, option))) }
    /// Puts a result in place: for rounding, or for an element without a calculation.
    pub fn set(&mut self, key: &str, x: f64) { let i = self.id(key); self.put(i, Val::N(x)); }
    /// Only now the state is replaced, all of it together.
    pub fn end_of_hour(&mut self) {
        let mut all = std::mem::take(&mut self.changed);
        all.sort_unstable();
        all.dedup();
        for i in all { let s = &mut self.slots[i]; s.before_that = s.before.take(); s.before = s.now.clone(); }
    }
}
