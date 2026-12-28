//! The clock of the year: component `legal-time` (sheet on the calendar, pp. 31 and 56).

pub const HOURS: usize = 8760;

#[derive(Clone, Copy, Debug, Default)]
pub struct Hour {
    /// Day of the year in UTC, 1 to 365.
    pub j: u16,
    /// Hour of that day in UTC, 1 to 24.
    pub ihj: u8,
    /// Legal time at the start and at the end of the hour, 0 to 23.
    pub hleg_deb: u8,
    pub hleg: u8,
    /// Month and week of the timetables. 0 in the last 25 hours of the year.
    pub m: u8,
    pub s: u8,
    /// Weekday of the timetables, 1 is Monday.
    pub jsem: u8,
    /// Month of the calendar, in UTC.
    pub imois: u8,
}

/// Component `legal-time`, pp. 31 and 56. `h` counts from 1.
pub fn legal_time(h: usize) -> Hour {
    const NS: [i64; 12] = [4, 4, 5, 4, 5, 4, 4, 5, 4, 4, 5, 4];
    const ENDS: [i64; 11] = [31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let htsmd = h as i64 - 1;
    let j = 1 + htsmd / 24;
    let ihj = h as i64 - 24 * (htsmd / 24);
    let offset = if (1896..7032).contains(&htsmd) { 2 } else { 1 };
    let hleg = (ihj + offset) % 24;
    let since = htsmd + offset;
    let j_leg = 1 + since / 24;
    let week = 1 + (j_leg - 1) / 7;
    let (mut m, mut s) = (0, 0);
    let mut end = 0;
    for (i, n) in NS.iter().enumerate() {
        if week > end && week <= end + n {
            m = i as i64 + 1;
            s = week - end;
        }
        end += n;
    }
    Hour {
        j: j as u16,
        ihj: ihj as u8,
        hleg_deb: (since % 24) as u8,
        hleg: hleg as u8,
        m: m as u8,
        s: s as u8,
        jsem: (1 + (j_leg - 1) % 7) as u8,
        imois: 1 + ENDS.iter().filter(|e| j > **e).count() as u8,
    }
}

pub fn year() -> Vec<Hour> {
    (1..=HOURS).map(legal_time).collect()
}
