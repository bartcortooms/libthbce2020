//! The year of energy use (Cep) of a house that is already numbers. `../bridge/cep.js` writes them, in the same order: first the rooms as for the
//! Bbio (`flat.rs`), then the air inlets, the heaters, the hot water, and the electricity that solar panels give in each hour.
//! At the end, behind the ceiling fans, the list of emitters with fans inside, as `local_fans.rs` reads them, may be left out.

use crate::air::Inlets;
use crate::calendar::{Hour, HOURS};
use crate::emitters::Programmer;
use crate::envelope::*;
use crate::fans::Fans;
use crate::flat::*;
use crate::flat_plant::*;
use crate::local_fans::LocalFan;
use crate::plant::{Equipment, HeatSource, HousePlant, WaterSource};
use crate::room::*;
use crate::rules::*;
use crate::schedule::{Schedule, Timetables};
use crate::seasons::Calc;
use crate::usage::Use;
use crate::year::*;

/// Values of one hour of the answer.
pub const LOOK_CEP: usize = 27;

/// Electricity for heating, hot water, light, fans, pumps and cooling.
const ELECTRIC: usize = 6;

/// A house, ready for the year of energy use.
#[derive(Clone, Debug)]
pub struct FlatCep {
    pub rooms: Flat,
    pub inlets: Inlets,
    pub heat: Emitter,
    /// What cools the rooms, in a cooled house.
    pub cold: Option<Emitter>,
    pub equipment: Equipment,
    /// Wh of every hour, or nothing.
    pub panels: Vec<f64>,
    pub fans: Vec<Fans>,
    /// Fans inside the emitters.
    pub local: Vec<LocalFan>,
}

impl FlatCep {
    pub fn read(rules: &Rules, v: &[f64]) -> R<FlatCep> {
        let r = &mut Reader { v, at: 0 };
        let rooms = Flat::part(r)?;
        let inlets = inlets(r)?;
        let heat = emitter(r)?;
        let mut equipment = equipment(rules, r, &heat)?;
        equipment.programmer = [Programmer::FixedHours, Programmer::FixedHoursIndoor, Programmer::Optimiser][r.index(2)?];
        equipment.restart_base = Some(r.num()?);
        equipment.first = Some((r.flag()?, r.list()?));
        let cooling = cooling(r)?;
        let cold = cooling.as_ref().map(|c| c.1);
        equipment.cooling = cooling.map(|c| c.0);
        if equipment.cooling.as_ref().is_some_and(|c| c.reversible) && !matches!(equipment.systems[0].source, HeatSource::Pump(_)) {
            return Err("flat: a machine that heats and cools needs to be the heat pump of the heating".into());
        }
        if equipment.cooling.is_some() && equipment.has_computers() {
            return Err("flat: radiators with computers are for a zone without cooling (p. 1663)".into());
        }
        let panels = if r.flag()? { (0..HOURS).map(|_| r.num()).collect::<R<Vec<_>>>()? } else { Vec::new() };
        let fans = fans(r)?;
        // May be left out: the fans inside the emitters.
        let local = if r.at < r.v.len() { r.many(100, LocalFan::read)? } else { Vec::new() };
        r.end()?;
        Ok(FlatCep { rooms, inlets, heat, cold, equipment, panels, fans, local })
    }
}

/// Wh of the year. The electricity for heating, hot water, light, fans, pumps and cooling comes first, all of it and then what the grid gives.
#[derive(Clone, Copy, Debug, Default)]
pub struct CepAnswer {
    pub used: [f64; ELECTRIC],
    pub bought: [f64; ELECTRIC],
    /// Gas for heating and for hot water.
    pub gas: [f64; 2],
    /// Electricity of the panels, and the part that the home uses in the same hour.
    pub panels: [f64; 2],
    /// The tank stayed below 55 °C for more than a week (AMB-290).
    pub cold_tank: bool,
    /// Hours with water in the pipes that `room::extreme` names.
    pub hours_extreme: u32,
}

impl Place {
    pub fn cep(&mut self, rules: &Rules, t: &Timetables, hours: &[Hour], schedule: &Schedule, h: &FlatCep, follow: Option<&[[f64; 4]]>, mut look: impl FnMut(&[f64; LOOK_CEP])) -> R<CepAnswer> {
        let f = &h.rooms;
        let phi_sh = heat_on_facets(rules, &mut self.suns, &self.climate, &f.facets, GROUND);
        let opaque = Opaque { h: f.h, a_facade: f.facade, a_roof: f.roof, phi_sh };
        let panes = self.panes_of(rules, Calc::ThC, f, None);
        let glass: f64 = f.windows.iter().map(|w| w.area).sum();
        let climate = &self.climate;
        let [air, mass, moisture] = f.start;
        let rooms = Rooms {
            rules,
            calc: Calc::ThC,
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
            i_clim: h.cold.is_some(),
            crossed: true,
            httf: f.draught[(rules.house_height == HouseHeight::Closest) as usize],
            heat: h.heat,
            cold: h.cold.unwrap_or(Emitter::BBIO),
            limits: None,
            fans: &h.fans,
            local: &h.local,
            coil: Coil::REFRIGERANT,
            coolers: &[],
            storage: None,
            omega_first: None,
            start: Some([air, air, mass, moisture]),
            op_start: 19.0,
            inner: &f.inner,
            h_bays: f.h_bays,
            follow,
            first_hour_only: false,
        };
        let mut e = h.equipment.clone();
        if let Some(c) = &mut e.cooling {
            c.theta_iifr_plus = t.theta_iifr[0];
        }
        // After more than a week below its setpoint the method gives a message (p. 1162). The library stops there, but for the tank of a heat pump (AMB-290).
        let goes_on = rules.cold_week == ColdWeek::Message || matches!(e.water, WaterSource::Pump { .. } | WaterSource::HeatingPump { .. });
        let mut plant = HousePlant::new(rules, Calc::ThC, true, hours, schedule, climate, &mut e);
        let mut answer = CepAnswer::default();
        let (mut cold, mut too_small) = (0, false);
        run(&rooms, &mut plant, |t| {
            cold = if t.tank[3] < 55.0 { cold + 1 } else { 0 };
            too_small |= cold > 168;
            let [heating, water, pumps, gas_heating, gas_water, cooling] = *t.used;
            // Ceiling fans and fans inside the emitters count with the ventilation (pp. 1386 and 1390).
            let used = [heating, water, t.asked.lamps, t.moved.electricity + t.fans, pumps, cooling];
            // Component `own-electricity-of-a-building`, pp. 1392 to 1394: the panels serve every use of the hour alike, also the appliances, which do not count in the Cep.
            let all = used.iter().sum::<f64>() + rooms.room.a_gr * rooms.usage.q_proc * schedule.slots[t.i].appliances;
            let made = h.panels.get(t.i).copied().unwrap_or(0.0);
            let own = made.min(all);
            let share = if all > 0.0 { own / all } else { 0.0 };
            for (k, wh) in used.iter().enumerate() {
                answer.used[k] += wh;
                answer.bought[k] += wh * (1.0 - share);
            }
            answer.gas[0] += gas_heating;
            answer.gas[1] += gas_water;
            answer.panels[0] += made;
            answer.panels[1] += own;
            look(&[
                t.asked.aut_ch_eff as u8 as f64, t.saison as f64, t.open_area, t.input.h_gei, t.input.h_ges, t.gains.conv, t.gains.rad,
                (t.asked.need.conv + t.asked.need.rad).max(0.0), heating, water, t.asked.lamps, used[3], pumps, gas_heating, gas_water, made, own,
                t.asked.now.i_end, t.asked.now.s_end, t.asked.now.mq_end, t.asked.now.op_end(rules) - t.asked.need.delta_op, t.omega, t.tank[0], t.tank[3],
                t.asked.aut_fr_eff as u8 as f64, -t.asked.need.q_sys_fr, cooling,
            ])
        })?;
        if too_small && !goes_on {
            return Err("hot water: the tank stays below 55 °C for more than 168 hours".into());
        }
        answer.cold_tank = too_small || plant.cold_buffer();
        answer.hours_extreme = plant.counts.hours_extreme;
        Ok(answer)
    }
}

impl Desk {
    /// `follow`: nothing, or air, surface, mass and moisture at the end of every hour of another calculation.
    ///
    /// The answer: the uses of electricity, then those bought, gas, panels, the flag of a tank that stayed too cold, the hours with water in the pipes below -50 or above 100 °C (always there, 0 if that never happens), and the hours of the year if asked.
    pub fn cep(&mut self, place: usize, rules: usize, house: &[f64], follow: &[f64], every_hour: bool) -> R<Vec<f64>> {
        let (_, r, s) = self.rules.get(rules).ok_or("flat: no such set of rules")?;
        let p = self.places.get_mut(place).and_then(Option::as_mut).ok_or("flat: no such place")?;
        let h = FlatCep::read(r, house)?;
        let follow = states(follow)?;
        let mut hours = Vec::with_capacity(if every_hour { HOURS * LOOK_CEP } else { 0 });
        let a = p.cep(r, &self.timetables, &self.hours, s, &h, follow.as_deref(), |h| {
            if every_hour {
                hours.extend_from_slice(h);
            }
        })?;
        let mut v = [&a.used[..], &a.bought, &a.gas, &a.panels, &[a.cold_tank as u8 as f64, a.hours_extreme as f64]].concat();
        v.append(&mut hours);
        Ok(v)
    }
}
