//! The year of the rooms, hour by hour, in the order of `year/order.yaml` of the specification.

use crate::air::*;
use crate::calendar::Hour;
use crate::climate::Climate;
use crate::envelope::*;
use crate::fans::*;
use crate::lighting::lamps;
use crate::openings::*;
use crate::room::*;
use crate::rules::*;
use crate::schedule::Schedule;
use crate::seasons::*;
use crate::shutters::*;
use crate::storage::Storage;

/// Everything that is known before the first hour.
pub struct Rooms<'a> {
    pub rules: &'a Rules,
    pub calc: Calc,
    pub hours: &'a [Hour],
    pub schedule: &'a Schedule,
    pub climate: &'a Climate,
    pub opaque: &'a Opaque,
    pub windows: &'a [Window],
    pub panes: &'a [std::rc::Rc<WindowYear>],
    pub room: Room,
    pub balance: AirBalance,
    pub volume: f64,
    /// Useful area of the zone.
    pub a_z: f64,
    pub n_adeq: f64,
    /// Heat of a person W, moisture kg/h, and of appliances per m².
    pub q_occ: f64,
    pub w_occ: f64,
    pub q_proc: f64,
    pub w_proc: f64,
    pub theta_iifr_plus: f64,
    pub i_clim: bool,
    pub httf: f64,
    pub heat: Emitter,
    pub cold: Emitter,
    /// Upper bound of the summer comfort for each hour of a day with the running mean: Th-D only.
    pub limits: Option<crate::summer::Limits>,
    /// Ceiling fans. They raise that bound and warm the air of the next hour.
    pub fans: &'a [Fans],
    pub storage: Option<Storage>,
    /// Moisture indoors before the first hour, kg/kg. `None` takes that of the first hour outdoors.
    pub omega_first: Option<f64>,
    /// Air, radiant temperature, mass and moisture before the first hour, instead of the first values of YEAR.md.
    pub start: Option<[f64; 4]>,
    /// Operative temperature before the first hour.
    pub op_start: f64,
    /// Windows towards unheated spaces, which count only by the rule WINDOWS_TO_UNHEATED_SPACES. They have no shutter.
    pub inner: &'a [InnerWindow],
    /// Conductance of roller boxes in the windows, W/K.
    pub h_bays: f64,
    /// For a comparison: air, surface, mass and moisture at the end of every hour of another calculation. Each hour then starts from them.
    pub follow: Option<&'a [[f64; 4]]>,
    /// Stop after the first hour.
    pub first_hour_only: bool,
}

/// A window towards an unheated space: only the area that opens, m².
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct InnerWindow {
    pub alpha: f64,
    pub beta: f64,
    pub opens: f64,
    pub opening: OpeningKind,
}

/// The air that systems move in an hour. kg/s, the extracted air negative.
#[derive(Clone, Copy, Debug, Default)]
pub struct Moved {
    pub q_souffle: f64,
    pub t_souffle: f64,
    pub omega_souffle: f64,
    pub q_repris: f64,
    /// Electricity of the fans and of the exchanger, Wh.
    pub electricity: f64,
}

/// What an hour of the rooms gives to the equipment.
#[derive(Clone, Copy, Debug, Default)]
pub struct Asked {
    /// Hour of the year from 0.
    pub i: usize,
    pub need: Need,
    pub now: Temperatures,
    pub aut_ch_eff: bool,
    pub aut_fr_eff: bool,
    pub lamps: f64,
    pub conductance: f64,
}

/// What the equipment gives back: heat that warms the rooms in the next hour, and what the generation is asked for.
#[derive(Clone, Copy, Debug, Default)]
pub struct Given {
    pub recup_conv: f64,
    pub recup_rad: f64,
    pub q_req_gen_ch: f64,
    pub q_req_gen_fr: f64,
    /// Electricity for heating, hot water and pumps, gas for heating and hot water, and electricity for cooling in the hour, Wh.
    pub used: [f64; 6],
}

/// The equipment of the house, or the conventional one of the Bbio.
pub trait Plant {
    /// `aut_ch`: the heating may run.
    fn air(&mut self, i: usize, theta_i: f64, omega_i: f64, aut_ch: bool) -> Moved;
    /// Heating setpoint of a restart, or 0 °C.
    fn restart(&mut self, _i: usize, _aut_ch_eff: bool, _h: &HourBalance, _mq_previous: f64) -> f64 {
        0.0
    }
    /// Cooling setpoint of a restart, or 100 °C.
    fn restart_cooling(&mut self, _i: usize, _aut_fr_eff: bool) -> f64 {
        crate::emitters::NO_COOLING_RESTART
    }
    /// Cold that a floor gives to the air and to the surfaces without air conditioning, W, 0 or below. `season`: that of the heating.
    fn cool_the_floor(&mut self, _i: usize, _season: bool, _h: &HourBalance, _theta_iifr: f64) -> Result<(f64, f64), String> {
        Ok((0.0, 0.0))
    }
    /// Heating water runs through pipes: their losses count in the need of the season.
    fn has_pipes(&self) -> bool {
        false
    }
    /// Temperatures of the tank at the end of the hour.
    fn tank(&self) -> [f64; 4] {
        [f64::NAN; 4]
    }
    /// Heat from the hour before the first one.
    fn before(&mut self) -> Given {
        Given::default()
    }
    fn hour(&mut self, _a: &Asked) -> Result<Given, String> {
        Ok(Given::default())
    }
}

/// The conventional ventilation of the Bbio (p. 325).
pub struct BbioPlant<'a> {
    pub climate: &'a Climate,
    pub q_souffle: f64,
    pub q_repris: f64,
}

impl Plant for BbioPlant<'_> {
    #[inline]
    fn air(&mut self, i: usize, theta_i: f64, omega_i: f64, _aut_ch: bool) -> Moved {
        let a = &self.climate.air[i];
        let (t, s, r) = bbio_ventilation(a.t_e, a.we, self.q_souffle, self.q_repris, theta_i, omega_i);
        Moved { q_souffle: s, t_souffle: t, omega_souffle: a.we, q_repris: r, electricity: 0.0 }
    }
}

#[derive(Clone, Debug, Default)]
pub struct RoomsResult {
    /// Heating, cooling and lamps of each month, Wh.
    pub months: [[f64; 3]; 12],
    pub dates: Dates,
    /// Every day on which a permission changed: day, heating, cooling.
    pub changes: Vec<(i64, bool, bool)>,
    /// First hour of the year with a window open, 0 if none.
    pub first_open: usize,
    pub dh: f64,
    pub nbh: [f64; 3],
    pub hours_heating: u32,
    pub hours_cooling: u32,
    pub hours_open: u32,
    /// The state after the first hour, if the caller wanted only that: with the operative temperature of that hour.
    pub end: [f64; 4],
    pub end_op: f64,
}

/// What a caller may look at in an hour.
pub struct Trace<'a> {
    pub input: &'a HourInput,
    pub gains: &'a Gains,
    pub free: Temperatures,
    /// Of each window: heat of the sun in its three ways and light, W and lm; the share of the shutter; the open area, m²; lux.
    pub bays: &'a [[f64; 7]],
    pub flows: AirFlows,
    pub aut_fr: bool,
    pub open_flow: f64,
    /// Open area of all windows, also those towards unheated spaces, m².
    pub open_area: f64,
    pub moved: Moved,
    pub limit: (f64, f64),
    pub i: usize,
    pub asked: Asked,
    pub used: [f64; 6],
    /// Electricity of the ceiling fans, Wh.
    pub fans: f64,
    pub rouv: f64,
    pub saison: u8,
    pub p_ib: f64,
    pub omega: f64,
    pub tank: [f64; 4],
    /// Heat of the sun through the first window in its three ways, W.
    pub sun_first: f64,
    /// Its shutter, 1 closed.
    pub shut_first: f64,
}

pub fn run<P: Plant>(r: &Rooms, plant: &mut P, mut look: impl FnMut(&Trace)) -> Result<RoomsResult, String> {
    let rules = r.rules;
    let calc = r.calc;
    let thd = calc == Calc::ThD;
    let mut out = RoomsResult::default();
    let nw = r.windows.len();

    // Windows that open alike share their state.
    let mut kinds: Vec<OpeningKind> = Vec::new();
    let mut kind_of = vec![0usize; nw];
    let mut shutters = Vec::with_capacity(nw);
    let mut parts: Vec<([usize; 2], bool, f64, f64)> = Vec::with_capacity(nw);
    let mut sectors = Quadrants::new(rules);
    for (k, w) in r.windows.iter().enumerate() {
        kind_of[k] = kinds.iter().position(|x| *x == w.opening).unwrap_or_else(|| {
            kinds.push(w.opening);
            kinds.len() - 1
        });
        shutters.push(Shutter { protection: w.protection, outside: w.outside, control: w.control, second: w.second });
        let q = sectors.of(w.alpha, w.beta);
        parts.push(([q.map_or(0, |q| q.0), q.map_or(0, |q| q.1)], q.is_some(), w.area * w.rouvmax, PASSAGE[w.passage]));
    }
    let inner = if rules.buffer_windows == BufferWindows::Closest { r.inner } else { &[] };
    let inner: Vec<_> = inner
        .iter()
        .map(|w| {
            let k = kinds.iter().position(|x| *x == w.opening).unwrap_or_else(|| {
                kinds.push(w.opening);
                kinds.len() - 1
            });
            (k, sectors.of(w.alpha, w.beta), w.opens)
        })
        .collect();
    let mut opening = vec![OpeningState::default(); kinds.len()];
    let mut rouv = vec![0.0; kinds.len()];
    let mut branch = vec![false; nw];
    let mut bays = vec![[0.0; 7]; nw];

    // States, with the first values of YEAR.md.
    let (mut theta_i, mut theta_rm_fin, mut mq, mut op1, mut op2) = (19.0, 19.0, 18.0, r.op_start, r.op_start);
    // Two and three hours before, as long as the year had begun.
    let (mut two_before, mut three_before) = (None, None);
    let mut omega = r.omega_first.unwrap_or(r.climate.air[0].we);
    let mut given = plant.before();
    if let Some(s) = r.start {
        [theta_i, theta_rm_fin, mq, omega] = s;
    }
    let (mut topj, mut topj_1) = (0.0f64, 0.0f64);
    let mut pressure = 0.0;
    let mut started = false;
    let mut storage = r.storage.clone();
    if let Some(s) = &mut storage {
        s.push(mq);
    }

    let mut fans = AllFans::new(r.fans, r.room.a_gr, r.volume);
    let mut fan_heat = 0.0;
    let mut lamps_before = 0.0;
    // The season that a group without cooling would have with it: only its fans follow it in Th-C (p. 993).
    let mut fan_season = false;

    // Seasons.
    let mut season = Season::FIRST;
    let mut eff = [true; 367];
    let mut aut_ch_eff = true;
    let mut aut_fr_eff = false;
    let mut sums = Sums::default();
    let mut past: Vec<Day> = Vec::with_capacity(400);
    let by_hours = rules.season_windows == SeasonWindows::Hours;
    let at_once = calc != Calc::ThC || rules.season_at_once == SeasonAtOnce::Closest;
    let mut hourly = if by_hours { Past::new(!at_once) } else { Past::default() };
    let mut warm_1 = 0.0;
    let mut today = Day::default();
    let mut opened = false;

    for (i, h) in r.hours.iter().enumerate() {
        let slot = &r.schedule.slots[i];
        let air = &r.climate.air[i];
        let j = h.j as usize;
        let adaptive = r.climate.adaptive[j - 1];
        let theta_rm = r.climate.theta_rm[j - 1];
        let midnight = h.ihj == 1;

        // The permission of the generation follows at midnight in Th-C, at 9 h in Th-D and with the season in Th-B.
        if midnight && calc == Calc::ThC {
            aut_ch_eff = season.aut_ch_pro;
            aut_fr_eff = season.aut_fr_pro;
            eff[j] = aut_ch_eff;
        }
        // Rule SEASON_AT_8_UTC: the hour of winter time, also in summer time.
        let decides = if rules.season_hour == SeasonHour::Closest { h.ihj == 9 } else { h.hleg_deb == 9 };
        if decides {
            // Components season-day-totals to season-dates.
            if opened {
                today.aut_ch_pro = season.aut_ch_pro;
                today.aut_ch_eff = eff[j - 1];
                past.insert(0, today);
                past.truncate(29);
            }
            today = Day::default();
            opened = true;
            let mut s = if by_hours {
                hourly.sums(rules, j as i64, r.room.a_gr, &past, &season, &sums)
            } else {
                season_running_sums(rules, j as i64, r.room.a_gr, &past, season.nb_redemarrage, &sums)
            };
            s.settle()?;
            sums = s;
            let input = SeasonInput {
                calc,
                j: j as i64,
                i_clim: r.i_clim,
                adaptive,
                nb_h_occ_ref: r.schedule.nb_h_occ_ref,
                aut_ch_eff_1: eff[j - 1],
            };
            let new = season_of_the_day(rules, &input, &sums, &season);
            if !r.fans.is_empty() {
                fan_season = season_of_the_day(rules, &SeasonInput { i_clim: true, ..input }, &sums, &Season { aut_fr_pro: fan_season, ..season }).aut_fr_pro;
            }
            if j > 1 && (new.aut_ch_pro, new.aut_fr_pro) != (season.aut_ch_pro, season.aut_fr_pro) {
                out.changes.push((j as i64, new.aut_ch_pro, new.aut_fr_pro));
            }
            season_dates(j as i64, (new.aut_ch_pro, new.aut_fr_pro), (season.aut_ch_pro, season.aut_fr_pro), &mut out.dates);
            hourly.season(j as i64, &season, &new);
            season = new;
        }
        if calc == Calc::ThB || (at_once && (decides || i == 0)) {
            aut_ch_eff = season.aut_ch_pro;
            aut_fr_eff = season.aut_fr_pro;
            eff[j] = aut_ch_eff;
        }

        let mut saison = season.saison;
        if thd && adaptive && season.aut_ch_pro && rules.heat_in_period == HeatInPeriod::FirstHour {
            aut_ch_eff = false;
            saison = if season.aut_fr_pro { 1 } else { 2 };
        }

        // Component yesterdays-highest-temperature, p. 187.
        let highest = topj.max(op1);
        if thd && rules.shutter_day == ShutterDay::Closest {
            // The day of the shutters ends at 21 h UTC, and the hour that has just ended belongs to the new one.
            let rolls = i % 24 == 21;
            if rolls {
                topj_1 = topj;
            }
            topj = if rolls || i == 0 { op1 } else { highest };
        } else if midnight && j > 1 {
            topj_1 = highest;
            topj = 0.0;
        } else {
            topj = highest;
        }

        let mut limit = match &r.limits {
            Some(l) => l.hour(rules, h, theta_rm, adaptive),
            None => (0.0, 0.0),
        };
        let mut fans_wh = 0.0;
        if !r.fans.is_empty() {
            let (warmer, electricity) = fans.hour(rules, h, &FanHour {
                season: if thd { adaptive } else { fan_season },
                occupied: slot.i_occ,
                theta_iifr_plus: r.theta_iifr_plus,
                dtheta_conf_adapt: if rules.fans_setpoint == FansSetpoint::Closest { 0.0 } else { limit.1 },
                theta_op_1: op1,
                theta_i_1: theta_i,
                theta_rm_1: theta_rm_fin,
            });
            limit.0 += warmer;
            fans_wh = electricity;
        }

        // Windows: how far shutters are closed and panes open.
        let sh = ShutterHour { calc, adaptive, saison, i_occ: slot.i_occ, i_occ_gpm: slot.i_occ_gpm, wind: air.wind, topj_1_max: topj_1 };
        let oh = OpeningHour {
            calc,
            cooled: r.i_clim && calc == Calc::ThC,
            hleg: h.hleg,
            hleg_deb: h.hleg_deb,
            saison,
            aut_fr_pro: season.aut_fr_pro,
            i_occ: slot.i_occ,
            pocc: 0.5,
            theta_ext: air.t_e,
            theta_iifr_plus: r.theta_iifr_plus,
            theta_iifr: slot.theta_iifr,
            dtheta_conf_adapt: if thd && rules.windows_setpoint == WindowsSetpoint::Closest { 0.0 } else { limit.1 },
            theta_op_1: op1,
            theta_op_2: op2,
        };
        let mut open = false;
        for (k, kind) in kinds.iter().enumerate() {
            rouv[k] = window_opening(rules, kind, &oh, &mut opening[k]);
            open |= rouv[k] > 0.0;
        }
        let (mut h_ges, mut s1, mut s2, mut s3, mut light) = (r.h_bays, 0.0, 0.0, 0.0, 0.0);
        let (mut sun_first, mut shut_first) = (0.0, 0.0);
        let (mut total, mut a1, mut a2) = (0.0, [0.0; 4], [0.0; 4]);
        for k in 0..nw {
            let y = &r.panes[k];
            let p = &y.panes[i];
            let mut c = Closing::default();
            let mut automatic = false;
            if shutters[k].protection != Protection::None {
                let (mut jour, mut auto) = (false, 0.0);
                if let Control::Automatic(a) = &shutters[k].control {
                    automatic = true;
                    let settled;
                    let a = if a.assumed && rules.assumed_limits == AssumedLimits::Closest {
                        branch[k] = warm_by_direction(two_before, three_before);
                        // The branch is known: no limit may change it.
                        settled = Automation { toph_limh: f64::INFINITY, toph_limb: f64::NEG_INFINITY, ..*a };
                        &settled
                    } else {
                        a
                    };
                    let x = shutter_automation(rules, a, saison, slot.i_occ, p.etp, h.hleg, h.hleg_deb, op1, &mut branch[k]);
                    jour = x.0;
                    auto = x.1;
                }
                c = shutter_closing(rules, &shutters[k], &sh, p.etp, jour, auto);
            }
            let q = c.ratio();
            let o = 1.0 - q;
            h_ges += window_conductance(&y.h, automatic, &c);
            s1 += o * p.s1[0] + q * p.s1[1];
            s2 += o * p.s2[0] + q * p.s2[1];
            s3 += o * p.s3[0] + q * p.s3[1];
            light += o * p.light[0] + q * p.light[1];
            bays[k] = [o * p.s1[0] + q * p.s1[1], o * p.s2[0] + q * p.s2[1], o * p.s3[0] + q * p.s3[1], o * p.light[0] + q * p.light[1], q, 0.0, p.etp];
            if k == 0 {
                sun_first = s1 + s2 + s3;
                shut_first = q;
            }
            if open && rouv[kind_of[k]] > 0.0 {
                let (d, facade, max, passage) = parts[k];
                let a = open_area(rouv[kind_of[k]], max, q, passage);
                total += a;
                bays[k][5] = a;
                if facade {
                    a1[d[0]] += a;
                    a2[d[1]] += a;
                }
            }
        }
        for (k, facade, opens) in &inner {
            let a = rouv[*k] * opens;
            total += a;
            if let Some(d) = facade {
                a1[d.0] += a;
                a2[d.1] += a;
            }
        }
        if open {
            out.hours_open += 1;
            if out.first_open == 0 {
                out.first_open = i + 1;
            }
        }
        let lamps = if slot.i_ecl { lamps(rules, light, r.room.a_gr) } else { 0.0 };

        // The air of the house.
        let moved = plant.air(i, theta_i, omega, aut_ch_eff);
        if !started {
            // Any pressure would do. This one stands near the answer.
            pressure = 9.81 * 100.0 * 0.05;
            started = true;
        }
        let flows = r.balance.solve(air.t_e, air.we, air.wind, theta_i, omega, moved.q_souffle + moved.q_repris, pressure);
        pressure = flows.p_ib;
        let mut e = Entering::default();
        e.add(flows.q_m_neuf_def + flows.q_m_neuf_ea, air.t_e, air.we);
        let mut open_flow = 0.0;
        if total > 0.0 {
            open_flow = window_airflow(rules, total, &a1, &a2, r.httf, air.wind, air.t_e, theta_i).1;
            e.add(open_flow, air.t_e, air.we);
        }
        if moved.q_souffle > 0.0 {
            e.add(moved.q_souffle, moved.t_souffle, moved.omega_souffle);
        }

        // The temperatures.
        let (h_gei, theta_ei_eq) = e.equivalent(air.t_e);
        let people = r.n_adeq * slot.people;
        // Rule LAMPS_WARM_NEXT_HOUR: the rooms get the heat of the lamps an hour later.
        let warm = if rules.lamps_next_hour == LampsNextHour::Closest { lamps_before } else { lamps };
        lamps_before = lamps;
        let heat = 0.5 * people * r.q_occ + 0.5 * r.a_z * r.q_proc * slot.appliances + 0.5 * warm;
        let gains = Gains { f_s1: s1, f_s3: s3, conv: heat + given.recup_conv + fan_heat, rad: heat + given.recup_rad };
        let slow = match &mut storage {
            Some(s) => s.hour(rules, i + 1),
            None => 0.0,
        };
        let input = HourInput {
            h_gei,
            theta_ei_eq,
            theta_e: air.t_e,
            h_ges,
            phi_sl: s2,
            phi_sh: r.opaque.phi_sh[i],
            phi_slow: slow,
            theta_mq_previous: mq,
        };
        // With wind outside and open shutters this may hold in one hour and not in the next.
        r.room.check_windows(h_ges)?;
        let b = hour_balance(rules, &r.room, &input, group_gains(rules, &r.room, &gains));
        let op_free = b.free.op_mean(rules);
        let again = plant.restart(i, aut_ch_eff, &b, mq);
        let again_fr = plant.restart_cooling(i, r.i_clim && aut_fr_eff);
        let mut n = need(
            rules,
            &b,
            &NeedInput {
                theta_iich: slot.theta_iich.max(again),
                theta_iifr: slot.theta_iifr.min(again_fr),
                aut_ch: aut_ch_eff,
                aut_fr: r.i_clim && aut_fr_eff,
                i_clim: r.i_clim,
                theta_i_fin: theta_i,
                theta_rm_fin,
            },
            &r.heat,
            &r.cold,
        );
        let floor = plant.cool_the_floor(i, aut_ch_eff, &b, slot.theta_iifr)?;
        n.conv += floor.0;
        n.rad += floor.1;
        let now = b.with_power(n.conv, n.rad);
        // The trials for the first hour may start from anywhere.
        if !r.first_hour_only {
            b.free.check()?;
            now.check()?;
        }

        let water = water_balance(&e, people * r.w_occ + r.a_z * r.w_proc * slot.moisture, r.volume, flows.rho_int, omega);

        // The equipment, whose losses warm the rooms in the next hour.
        let asked = Asked { i, need: n, now, aut_ch_eff, aut_fr_eff: r.i_clim && aut_fr_eff, lamps, conductance: 0.0 };
        given = plant.hour(&asked)?;
        if by_hours {
            let (cold, _) = comfort_gaps(rules, op_free, slot.theta_iich, slot.theta_iifr, theta_rm);
            let (_, warm) = comfort_gaps(rules, op_free, slot.theta_iich, if thd { slot.theta_iifr } else { r.theta_iifr_plus }, theta_rm);
            let occ = slot.i_occ as u8 as f64;
            hourly.occ.push(occ);
            hourly.cold.push(occ * cold);
            hourly.warm.push(occ * if !thd && rules.cooling_start == CoolingStart::Closest { warm_1 } else { warm });
            let own = own_need(rules, calc, plant.has_pipes());
            hourly.heat.push(if own { n.ch_brut } else { given.q_req_gen_ch });
            hourly.cool.push(if own { -n.fr_brut } else { given.q_req_gen_fr });
            warm_1 = warm;
        }
        if slot.i_occ {
            let (cold, warm) = comfort_gaps(rules, op_free, slot.theta_iich, slot.theta_iifr, theta_rm);
            today.nb_h_occ += 1.0;
            today.dh_ch += cold;
            today.dh_fr += warm;
        }
        if own_need(rules, calc, plant.has_pipes()) {
            today.b_ch += n.ch_brut;
            today.b_fr -= n.fr_brut;
        } else {
            today.b_ch += given.q_req_gen_ch;
            today.b_fr += given.q_req_gen_fr;
        }
        let month = &mut out.months[h.imois as usize - 1];
        month[0] += n.q_sys_ch;
        month[1] -= n.q_sys_fr;
        month[2] += lamps;
        out.hours_heating += (n.q_sys_ch > 0.0) as u32;
        out.hours_cooling += (n.q_sys_fr < 0.0) as u32;
        let op_end = now.op_end(rules);
        if thd && adaptive && slot.i_occ {
            // Component summer-degree-hours, p. 1403.
            let over = op_end - limit.0;
            out.dh += over.max(0.0);
            for (k, n) in out.nbh.iter_mut().enumerate() {
                *n += (op_end >= limit.0 + k as f64) as u8 as f64;
            }
        }
        look(&Trace { input: &input, gains: &gains, free: b.free, bays: &bays, flows, aut_fr: season.aut_fr_pro, open_flow, open_area: total, moved, limit, i, asked, used: given.used, fans: fans_wh, rouv: rouv.first().copied().unwrap_or(0.0), saison, p_ib: flows.p_ib, omega: water, tank: plant.tank(), sun_first, shut_first });

        let (mut now, mut water, mut op_end) = (now, water, op_end);
        if let Some(f) = r.follow {
            [now.i_end, now.s_end, now.mq_end] = [f[i][0], f[i][1], f[i][2]];
            if !f[i][3].is_nan() {
                water = f[i][3];
            }
            op_end = now.op_end(rules);
        }
        // Only now the state is replaced.
        fan_heat = fans_wh;
        theta_i = now.i_end;
        theta_rm_fin = now.rm_end();
        mq = now.mq_end;
        three_before = two_before;
        two_before = Some(op1);
        op2 = op1;
        op1 = op_end - n.delta_op;
        omega = water;
        if let Some(s) = &mut storage {
            s.push(mq);
        }
        if r.first_hour_only {
            out.end = [theta_i, theta_rm_fin, mq, omega];
            out.end_op = op1;
            return Ok(out);
        }
        if !(theta_i.is_finite() && mq.is_finite() && omega.is_finite()) {
            return Err(format!("the calculation left the numbers in hour {} of the year", i + 1));
        }
    }
    Ok(out)
}

/// Whether the season looks at the need of the rooms, and not at what the generation is asked for, with the losses of the pipes.
fn own_need(rules: &Rules, calc: Calc, has_pipes: bool) -> bool {
    match calc {
        Calc::ThB => true,
        Calc::ThC => false,
        Calc::ThD => rules.summer_needs == SummerNeeds::Emitters && !has_pipes,
    }
}
