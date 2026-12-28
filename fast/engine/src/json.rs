//! A small JSON reader and writer. Objects keep the order of their keys.

use std::fmt::Write;

#[derive(Clone, Debug, PartialEq)]
pub enum Json {
    Null,
    Bool(bool),
    Num(f64),
    Str(String),
    Arr(Vec<Json>),
    Obj(Vec<(String, Json)>),
}

pub fn parse(text: &str) -> Result<Json, String> {
    let mut p = Parser { s: text.as_bytes(), i: 0, depth: 0 };
    let v = p.value()?;
    p.space();
    if p.i != p.s.len() {
        return Err(p.error("text after the end"));
    }
    Ok(v)
}

struct Parser<'a> {
    s: &'a [u8],
    i: usize,
    depth: usize,
}

impl Parser<'_> {
    fn error(&self, what: &str) -> String {
        format!("JSON, character {}: {}", self.i + 1, what)
    }
    fn space(&mut self) {
        while self.i < self.s.len() && matches!(self.s[self.i], b' ' | b'\n' | b'\r' | b'\t') {
            self.i += 1;
        }
    }
    fn value(&mut self) -> Result<Json, String> {
        self.space();
        if self.depth > 64 {
            return Err(self.error("nested too deep"));
        }
        match self.s.get(self.i) {
            None => Err(self.error("ends too early")),
            Some(b'{') => {
                self.depth += 1;
                self.i += 1;
                let mut out: Vec<(String, Json)> = Vec::new();
                self.space();
                if self.s.get(self.i) == Some(&b'}') {
                    self.i += 1;
                    self.depth -= 1;
                    return Ok(Json::Obj(out));
                }
                loop {
                    self.space();
                    let k = self.string()?;
                    if out.iter().any(|(o, _)| *o == k) {
                        return Err(self.error(&format!("the key \"{k}\" stands twice")));
                    }
                    self.space();
                    if self.s.get(self.i) != Some(&b':') {
                        return Err(self.error("a colon is missing"));
                    }
                    self.i += 1;
                    let v = self.value()?;
                    out.push((k, v));
                    self.space();
                    match self.s.get(self.i) {
                        Some(b',') => self.i += 1,
                        Some(b'}') => {
                            self.i += 1;
                            self.depth -= 1;
                            return Ok(Json::Obj(out));
                        }
                        _ => return Err(self.error("a comma or } is missing")),
                    }
                }
            }
            Some(b'[') => {
                self.depth += 1;
                self.i += 1;
                let mut out = Vec::new();
                self.space();
                if self.s.get(self.i) == Some(&b']') {
                    self.i += 1;
                    self.depth -= 1;
                    return Ok(Json::Arr(out));
                }
                loop {
                    out.push(self.value()?);
                    self.space();
                    match self.s.get(self.i) {
                        Some(b',') => self.i += 1,
                        Some(b']') => {
                            self.i += 1;
                            self.depth -= 1;
                            return Ok(Json::Arr(out));
                        }
                        _ => return Err(self.error("a comma or ] is missing")),
                    }
                }
            }
            Some(b'"') => Ok(Json::Str(self.string()?)),
            Some(b't') => self.word("true", Json::Bool(true)),
            Some(b'f') => self.word("false", Json::Bool(false)),
            Some(b'n') => self.word("null", Json::Null),
            _ => {
                let start = self.i;
                while self.i < self.s.len()
                    && matches!(self.s[self.i], b'0'..=b'9' | b'-' | b'+' | b'.' | b'e' | b'E')
                {
                    self.i += 1;
                }
                let t = std::str::from_utf8(&self.s[start..self.i]).unwrap_or("");
                match t.parse::<f64>() {
                    Ok(x) if x.is_finite() => Ok(Json::Num(x)),
                    _ => Err(self.error("no value")),
                }
            }
        }
    }
    fn word(&mut self, w: &str, v: Json) -> Result<Json, String> {
        if self.s[self.i..].starts_with(w.as_bytes()) {
            self.i += w.len();
            Ok(v)
        } else {
            Err(self.error("no value"))
        }
    }
    fn string(&mut self) -> Result<String, String> {
        if self.s.get(self.i) != Some(&b'"') {
            return Err(self.error("a quotation mark is missing"));
        }
        self.i += 1;
        let mut out: Vec<u8> = Vec::new();
        loop {
            match self.s.get(self.i) {
                None => return Err(self.error("a text without an end")),
                Some(b'"') => {
                    self.i += 1;
                    return String::from_utf8(out).map_err(|_| self.error("no UTF-8"));
                }
                Some(b'\\') => {
                    self.i += 1;
                    let c = *self.s.get(self.i).ok_or_else(|| self.error("ends too early"))?;
                    self.i += 1;
                    match c {
                        b'n' => out.push(b'\n'),
                        b't' => out.push(b'\t'),
                        b'r' => out.push(b'\r'),
                        b'b' => out.push(8),
                        b'f' => out.push(12),
                        b'u' => {
                            let mut u = self.hex()?;
                            if (0xD800..0xDC00).contains(&u) && self.s[self.i..].starts_with(b"\\u") {
                                self.i += 2;
                                let v = self.hex()?;
                                u = 0x10000 + ((u - 0xD800) << 10) + (v.wrapping_sub(0xDC00) & 0x3FF);
                            }
                            let ch = char::from_u32(u).unwrap_or('\u{FFFD}');
                            let mut b = [0; 4];
                            out.extend_from_slice(ch.encode_utf8(&mut b).as_bytes());
                        }
                        other => out.push(other),
                    }
                }
                Some(&c) => {
                    out.push(c);
                    self.i += 1;
                }
            }
        }
    }
    fn hex(&mut self) -> Result<u32, String> {
        let end = self.i + 4;
        if end > self.s.len() {
            return Err(self.error("ends too early"));
        }
        let t = std::str::from_utf8(&self.s[self.i..end]).unwrap_or("");
        let u = u32::from_str_radix(t, 16).map_err(|_| self.error("a wrong \\u"))?;
        self.i = end;
        Ok(u)
    }
}

impl Json {
    pub fn get(&self, key: &str) -> Option<&Json> {
        match self {
            Json::Obj(v) => v.iter().find(|(k, _)| k == key).map(|(_, v)| v),
            _ => None,
        }
    }
    pub fn num(&self) -> Option<f64> {
        if let Json::Num(x) = self { Some(*x) } else { None }
    }
    pub fn str(&self) -> Option<&str> {
        if let Json::Str(x) = self { Some(x) } else { None }
    }
    pub fn arr(&self) -> Option<&[Json]> {
        if let Json::Arr(x) = self { Some(x) } else { None }
    }
    pub fn obj(&self) -> Option<&[(String, Json)]> {
        if let Json::Obj(x) = self { Some(x) } else { None }
    }
    pub fn nums(v: &[f64]) -> Json {
        Json::Arr(v.iter().map(|x| Json::Num(*x)).collect())
    }
    pub fn write(&self, out: &mut String) {
        match self {
            Json::Null => out.push_str("null"),
            Json::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
            Json::Num(x) => {
                if x.is_finite() {
                    let _ = write!(out, "{x}");
                } else {
                    out.push_str("null");
                }
            }
            Json::Str(s) => write_str(s, out),
            Json::Arr(v) => {
                out.push('[');
                for (i, x) in v.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    x.write(out);
                }
                out.push(']');
            }
            Json::Obj(v) => {
                out.push('{');
                for (i, (k, x)) in v.iter().enumerate() {
                    if i > 0 {
                        out.push(',');
                    }
                    write_str(k, out);
                    out.push(':');
                    x.write(out);
                }
                out.push('}');
            }
        }
    }
    pub fn text(&self) -> String {
        let mut s = String::new();
        self.write(&mut s);
        s
    }
}

fn write_str(s: &str, out: &mut String) {
    out.push('"');
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            c if (c as u32) < 32 => {
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
}

/// An object builder for results.
#[macro_export]
macro_rules! obj {
    ($($k:literal : $v:expr),* $(,)?) => { $crate::json::Json::Obj(vec![$(($k.to_string(), $v.into())),*]) };
}
impl From<f64> for Json {
    fn from(x: f64) -> Json { Json::Num(x) }
}
impl From<&str> for Json {
    fn from(x: &str) -> Json { Json::Str(x.to_string()) }
}
impl From<String> for Json {
    fn from(x: String) -> Json { Json::Str(x) }
}
impl From<bool> for Json {
    fn from(x: bool) -> Json { Json::Bool(x) }
}
impl From<Vec<Json>> for Json {
    fn from(x: Vec<Json>) -> Json { Json::Arr(x) }
}
