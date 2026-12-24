//! thbce case COMPONENT                      one written case per line of the input: name=value, and @reading=option
//! thbce year RUN FOLDER [WHAT ...]          RUN is bbio, element, heat-pump, cooled, buffer, flats, stove, dh, or dh- and one of the six homes with equipment. FOLDER is what data.py wrote. WHAT:
//!   component.reading=option                an option in place of the chosen one, as many as wanted
//!   rows=ADDRESS,ADDRESS                    these results of every hour too
//!   reached                                 how often each other option gives another result in its component, with the inputs of this year
//!   given                                   every input that no link and no file gives here, with its value, or `varies`
//!   names                                   the address of every result, for rows=
//!   links                                   which results each input took
//!   order                                   the sequence of the calculations before the year (hour 0) and in each hour, those with the same sequence together. And what takes an earlier result or a value of the data
//!   refusals                                in how many hours these options are refused, each hour taken beside the year with the chosen readings
#![allow(non_snake_case, non_camel_case_types, non_upper_case_globals, unused, clippy::all)]
mod links;
mod support;
mod year;
#[path = "parts/all.rs"]
mod all;
use links::{forever, Val, World};
use year::{Files, Run, Year};

fn text(v: &Val) -> String {
    match v {
        Val::N(x) => format!("{x:?}"),
        Val::V(l) => l.iter().map(|x| format!("{x:?}")).collect::<Vec<_>>().join(","),
        Val::W(t) => t.to_string(),
        Val::Ws(l) => l.join(","),
        Val::From(l) => format!("link {}", l.join(" ")),
    }
}

fn case(name: &str, line: &'static str) -> Result<String, String> {
    let c = all::ALL.iter().find(|c| c.name == name).ok_or("no such component")?;
    let mut given: std::collections::HashMap<&str, &'static str> = line.split_whitespace().filter_map(|p| p.split_once('=')).collect();
    let options: links::Chosen = given.iter().filter_map(|(k, v)| Some((forever(k.strip_prefix('@')?), *v))).collect();
    given.retain(|k, _| !k.starts_with('@'));
    let mut values = vec![];
    for i in c.inputs {
        let t = given.remove(i.name).ok_or(format!("{} is missing", i.name))?;
        let list: Vec<&'static str> = t.split(',').filter(|x| !x.is_empty()).collect();
        values.push(if i.choice { Val::Ws(list) } else { Val::V(list.iter().map(|x| x.parse().map_err(|_| format!("{} is not a number", i.name))).collect::<Result<_, _>>()?) });
    }
    if !given.is_empty() { return Err(format!("unknown: {given:?}")); }
    let result = (c.call)(&values, &options).map_err(|e| format!("{e:?}"))?;
    Ok(c.outputs.iter().zip(&result).map(|(n, v)| format!("{n}={}", text(v))).collect::<Vec<_>>().join(" "))
}

fn year(args: &[String]) -> links::Go<()> {
    let run = Run::named(&args[0]).ok_or(format!("no run {}", args[0]))?;
    let read = |n: &str| std::fs::read_to_string(format!("{}/{n}.txt", args[1])).map(|t| forever(&t)).map_err(|e| format!("{n}: {e}"));
    let files = Files::read(read("tables")?, read("weather")?);
    let mut w = World::new(read("house")?, all::ALL);
    let (mut rows, mut options, mut refusals, mut names, mut links, mut order) = (vec![], vec![], false, false, false, false);
    for a in &args[2..] {
        match a.split_once('=') {
            Some(("rows", l)) => rows = l.split(',').collect(),
            Some((place, o)) => {
                let (c, r) = place.split_once('.').ok_or(format!("{a}: component.reading=option"))?;
                let c = all::ALL.iter().find(|x| x.name == c).ok_or(format!("no component {c}"))?;
                if !c.options.contains(&(r, o)) && !(run.summer() && year::CALLER.contains(&(c.name, r, o))) { return Err(format!("{a}: no formula here gives this option")); }
                options.push((c.name, forever(r), forever(o)));
            }
            None if a == "reached" => w.reached = Some(Default::default()),
            None if a == "refusals" => refusals = true,
            None if a == "names" => names = true,
            None if a == "links" => links = true,
            None if a == "order" => { order = true; w.calls = Some(vec![]); }
            None if a == "given" => w.given = Some(Default::default()),
            None => return Err(format!("{a}?")),
        }
    }
    let choose = |w: &mut World| for (c, r, o) in &options { w.options.entry(*c).or_default().push((*r, *o)); };
    if !refusals { choose(&mut w); }
    let mut y = Year::new(w, run, &files)?;
    let (mut refused, mut first) = (0, String::new());
    for h in 1..=8760 {
        if refusals {
            let mut other = y.clone();
            choose(&mut other.w);
            if let Err(e) = other.hour(&files, h) { refused += 1; if refused == 1 { first = e; } }
        }
        y.hour(&files, h)?;
        if !rows.is_empty() { println!("{}", rows.iter().map(|k| if y.w.has(k) { text(&y.w.val(k)) } else { "NaN".into() }).collect::<Vec<_>>().join(" ")); }
        y.w.end_of_hour();
    }
    if refusals { println!("{refused} hours, first {first}"); return Ok(()); }
    let hourly = y.w.calls.as_ref().map_or(0, |c| c.len());
    for (k, v) in y.end()? { println!("{k} = {}", text(&v)); }
    if y.w.given.is_some() { for k in y.w.not_taken() { println!("not-taken {k}"); } }
    if links { for k in y.w.sources() { println!("link {k}"); } }
    if order {
        for (k, v) in y.w.data_taken() { println!("data {k} {}", text(&v)); }
        for k in y.w.earlier_sources() { println!("earlier {k}"); }
        // the look ahead comes first, then what runs once, then the hours. Hours with the same sequence stand together
        let calls = y.w.calls.take().unwrap();
        let once = calls.iter().position(|c| c.0 == 0).unwrap();
        let mut hours: Vec<(i64, Vec<String>)> = vec![];
        let name = |c: &(i64, &'static str, &'static str)| if c.2.is_empty() { c.1.to_string() } else { format!("{}@{}", c.1, c.2) };
        for (part, calls) in [("ahead", &calls[..once]), ("hours", &calls[once..hourly]), ("end", &calls[hourly..])] {
            hours.clear();
            for c in calls { if hours.last().map_or(true, |x| x.0 != c.0) { hours.push((c.0, vec![])); } hours.last_mut().unwrap().1.push(name(c)); }
            let mut kinds: Vec<(&Vec<String>, Vec<String>)> = vec![];
            for (h, l) in &hours { match kinds.iter_mut().find(|k| k.0 == l) { Some(k) => k.1.push(h.to_string()), None => kinds.push((l, vec![h.to_string()])) } }
            for (l, h) in kinds { println!("{part} {} {}", h.join(","), l.join(" ")); }
        }
    }
    if names { for k in y.w.names() { println!("name {k}"); } }
    for (k, (v, varies)) in y.w.given.iter().flatten() { println!("given {k} {}", if *varies { "varies".into() } else { text(v) }); }
    if let Some(all) = &y.w.reached { for ((c, r, o), n) in all { println!("reached {c} {r} {o} {n}"); } }
    if y.w.reached.is_some() && run.summer() { for (c, r, o) in year::CALLER { println!("reached {c} {r} {o} 1"); } }
    Ok(())
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.len() == 2 && args[0] == "case" {
        for line in std::io::stdin().lines() { println!("{}", case(&args[1], forever(&line.unwrap())).unwrap_or_else(|e| format!("refused {e}"))); }
    } else if args.len() > 2 && args[0] == "year" {
        if let Err(e) = year(&args[1..]) { eprintln!("{e}"); std::process::exit(1); }
    } else {
        eprintln!("thbce case COMPONENT | thbce year RUN FOLDER [...]: see main.rs");
        std::process::exit(2);
    }
}
