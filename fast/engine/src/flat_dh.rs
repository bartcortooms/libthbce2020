//! The summer comfort (DH) of a house that is already numbers. `../bridge/dh.js` writes them, in the same order: first the rooms
//! as for the Bbio (`flat.rs`), then what only the summer comfort needs.

use crate::air::Inlets;
use crate::calendar::{Hour, HOURS};
use crate::envelope::*;
use crate::fans::Fans;
use crate::flat::*;
use crate::flat_plant::*;
use crate::plant::{Equipment, HousePlant, WaterSource};
use crate::room::*;
use crate::rules::*;
use crate::schedule::{Schedule, Timetables};
use crate::seasons::Calc;
use crate::storage::Storage;
use crate::summer::Limits;
use crate::usage::Use;
use crate::year::*;

/// Values of one hour of the answer.
pub const LOOK_DH: usize = 24;

/// A house, ready for the summer comfort.
#[derive(Clone, Debug)]
pub struct FlatDh {
    pub rooms: Flat,
    /// Of each facet: m² that take the sunlight in the adaptive comfort period.
    pub summer: Vec<f64>,
    pub inlets: Inlets,
    /// Conductances in W/K and capacities in J/K of the masses of two weeks and of the year.
    pub slow: [f64; 4],
    pub heat: Emitter,
    pub equipment: Equipment,
    pub fans: Vec<Fans>,
}

impl FlatDh {
    pub fn read(rules: &Rules, v: &[f64]) -> R<FlatDh> {
        let r = &mut Reader { v, at: 0 };
        let mut rooms = Flat::part(r)?;
        let summer = (0..rooms.facets.len()).map(|_| r.num()).collect::<R<Vec<_>>>()?;
        summer_factors(rules, r, &mut rooms.windows)?;
        let inlets = inlets(r)?;
        let slow = r.list()?;
        let heat = emitter(r)?;
        let equipment = equipment(rules, r, &heat)?;
        let fans = fans(r)?;
        r.end()?;
        Ok(FlatDh { rooms, summer, inlets, slow, heat, equipment, fans })
    }
}

/// The equipment, with the density of the air that it blew in during the hour before.
fn with_density(e: &Equipment, rho: f64) -> Equipment {
    let mut e = e.clone();
    if let Some(unit) = &mut e.balanced {
        unit.rho = rho;
    }
    e
}

/// phi_sh of every hour in W. In the adaptive comfort period the surfaces have other solar factors.
/// `summer`: m² of each facet that take the sunlight then.
pub(crate) fn summer_heat(rules: &Rules, p: &mut Place, facets: &[Facet], summer: &[f64]) -> R<Vec<f64>> {
    if rules.opaque_winter == OpaqueWinter::Closest && facets.iter().any(|f| f.planted.is_some()) {
        return Err("PLANTED_WALL: the rule OPAQUE_WINTER_FACTOR does not say what a planted wall has in summer".into());
    }
    let mut facets = facets.to_vec();
    let mut phi = heat_on_facets(rules, &mut p.suns, &p.climate, &facets, GROUND);
    for (f, sun) in facets.iter_mut().zip(summer) {
        if f.bridge || rules.opaque_winter == OpaqueWinter::Published {
            *f = f.in_summer(*sun);
        }
    }
    let hot = heat_on_facets(rules, &mut p.suns, &p.climate, &facets, GROUND);
    for (d, day) in phi.chunks_mut(24).enumerate() {
        if p.climate.adaptive[d] {
            day.copy_from_slice(&hot[d * 24..][..24]);
        }
    }
    Ok(phi)
}

/// The numbers of one hour of the answer.
pub(crate) fn look_at_dh(rules: &Rules, t: &Trace) -> [f64; LOOK_DH] {
    let sum = |k: usize| t.bays.iter().map(|b| b[k]).sum::<f64>();
    [
        t.asked.aut_ch_eff as u8 as f64, t.limit.0, sum(4), t.open_area, t.input.h_gei, t.input.h_ges,
        t.gains.f_s1, t.input.phi_sl, t.gains.f_s3, t.input.phi_sh, t.gains.conv, t.gains.rad,
        (t.asked.need.conv + t.asked.need.rad).max(0.0), t.input.phi_slow, t.asked.now.i_end, t.asked.now.s_end, t.asked.now.mq_end,
        t.asked.now.op_end(rules), t.open_flow, t.omega, t.tank[0], t.tank[3], t.flows.p_ib, t.saison as f64,
    ]
}

pub struct DhAnswer {
    pub dh: f64,
    /// Hours of the adaptive comfort period with people in which the limit is reached, and 1 and 2 K above it.
    pub hours: [f64; 3],
    /// The tank stayed below 55 °C for more than a week (AMB-290).
    pub cold_tank: bool,
    /// Hours with water in the pipes that `room::extreme` names.
    pub hours_extreme: u32,
}

impl Place {
    pub fn dh(&mut self, rules: &Rules, t: &Timetables, hours: &[Hour], schedule: &Schedule, h: &FlatDh, follow: Option<&[[f64; 4]]>, mut look: impl FnMut(&[f64; LOOK_DH])) -> R<DhAnswer> {
        let f = &h.rooms;
        let opaque = Opaque { h: f.h, a_facade: f.facade, a_roof: f.roof, phi_sh: summer_heat(rules, self, &f.facets, &h.summer)? };
        let panes = self.panes_of(rules, Calc::ThD, f, None);
        let glass: f64 = f.windows.iter().map(|w| w.area).sum();
        let climate = &self.climate;
        let mut rooms = Rooms {
            rules,
            calc: Calc::ThD,
            hours,
            usage: Use::house(t, schedule),
            climate,
            opaque: &opaque,
            windows: &f.windows,
            panes: &panes,
            room: Room::new(f.area, f.inertia.0, f.inertia.1, f.h, glass)?,
            balance: f.balance(rules, h.inlets)?,
            volume: f.volume,
            n_adeq: f.adults,
            lamps: None,
            i_clim: false,
            crossed: true,
            httf: f.draught[(rules.house_height == HouseHeight::Closest) as usize],
            heat: h.heat,
            cold: Emitter::BBIO,
            fans: &h.fans,
            local: &[],
            coil: Coil::REFRIGERANT,
            coolers: &[],
            limits: Some(Limits { theta_iifr_plus: t.theta_iifr[0], correction: 0.0, home: true }),
            storage: Some(Storage::of(h.slow[0], h.slow[1], h.slow[2], h.slow[3])),
            omega_first: None,
            start: None,
            op_start: 19.0,
            inner: &f.inner,
            h_bays: f.h_bays,
            follow: None,
            first_hour_only: true,
        };
        // The first hour is repeated until it ends as it began.
        let mut rho = 1.2;
        let mut state = [19.0, 19.0, 18.0, climate.air[0].we];
        for _ in 0..20_000 {
            rooms.start = Some(state);
            let mut e = with_density(&h.equipment, rho);
            let mut plant = HousePlant::new(rules, Calc::ThD, true, hours, schedule, climate, &mut e);
            let r = run(&rooms, &mut plant, |_| {})?;
            let blown = e.balanced.as_ref().map_or(rho, |unit| unit.rho);
            let change = (0..4).map(|k| (r.end[k] - state[k]).abs()).fold((blown - rho).abs(), f64::max);
            (state, rho) = (r.end, blown);
            rooms.op_start = r.end_op;
            if change < 1e-13 {
                break;
            }
        }
        rooms.start = Some(state);
        rooms.first_hour_only = false;
        rooms.follow = follow;
        let mut e = with_density(&h.equipment, rho);
        // After more than a week below its setpoint the method gives a message (p. 1162). The library stops there, but for the tank of a heat pump (AMB-290).
        let goes_on = rules.cold_week == ColdWeek::Message || matches!(e.water, WaterSource::Pump { .. } | WaterSource::HeatingPump { .. });
        let mut plant = HousePlant::new(rules, Calc::ThD, true, hours, schedule, climate, &mut e);
        let mut cold = 0;
        let mut too_small = false;
        let r = run(&rooms, &mut plant, |t| {
            cold = if t.tank[3] < 55.0 { cold + 1 } else { 0 };
            too_small |= cold > 168;
            look(&look_at_dh(rules, t))
        })?;
        if too_small && !goes_on {
            return Err("hot water: the tank stays below 55 °C for more than 168 hours".into());
        }
        Ok(DhAnswer { dh: r.dh, hours: r.nbh, cold_tank: too_small || plant.cold_buffer(), hours_extreme: plant.counts.hours_extreme })
    }
}

impl Desk {
    /// `follow`: nothing, or air, surface, mass and moisture at the end of every hour of another calculation.
    ///
    /// The answer: the DH, the hours at, 1 K and 2 K above the limit, the flag of a tank that stayed too cold, the hours with water in the pipes below -50 or above 100 °C (always there, 0 if that never happens), and the hours of the year if asked.
    pub fn dh(&mut self, place: usize, rules: usize, house: &[f64], follow: &[f64], every_hour: bool) -> R<Vec<f64>> {
        let (_, r, s) = self.rules.get(rules).ok_or("flat: no such set of rules")?;
        let p = self.places.get_mut(place).and_then(Option::as_mut).ok_or("flat: no such place")?;
        let h = FlatDh::read(r, house)?;
        let follow = states(follow)?;
        let mut hours = Vec::with_capacity(if every_hour { HOURS * LOOK_DH } else { 0 });
        let a = p.dh(r, &self.timetables, &self.hours, s, &h, follow.as_deref(), |h| {
            if every_hour {
                hours.extend_from_slice(h);
            }
        })?;
        let mut v = vec![a.dh, a.hours[0], a.hours[1], a.hours[2], a.cold_tank as u8 as f64, a.hours_extreme as f64];
        v.append(&mut hours);
        Ok(v)
    }
}
