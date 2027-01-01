//! Hot water and heating of a house as numbers, for `flat_dh.rs`. `../bridge/plant.js` writes them, in the same order.

use crate::computers::Computers;
use crate::solar::{plane, Masks};
use crate::solar_water::{Collectors, SolarTankData, SolarWater};
use crate::fans::{FanControl, FanUse, Fans, Proven};
use crate::balanced::Balanced;
use crate::emitters::{CoolingClock, Programmer};
use crate::gas_water::GasHeater;
use crate::flat::{trees, Reader, R};
use crate::air::Inlets;
use crate::boiler::{Boiler, Flue, Fuel, Loading};
use crate::buffer::Buffer;
use crate::calendar::HOURS;
use crate::cooled_floor::{CooledFloor, CooledFloorData, FloorPump};
use crate::ground::{Ground, GroundPipes, GroundPump};
use crate::heat_pump::*;
use crate::pipes::*;
use crate::plant::*;
use crate::room::Emitter;
use crate::rules::Rules;
use crate::tank::*;
use crate::ventilation::ExtractFlows;

pub(crate) fn emitter(r: &mut Reader) -> R<Emitter> {
    let [p_em, p_sd, delta_vs, delta_vt, delta_presence, asked] = r.list()?;
    Ok(Emitter { p_em, p_sd, delta_vs, delta_vt, delta_presence, asked })
}

pub(crate) fn inlets(r: &mut Reader) -> R<Inlets> {
    let self_regulating = r.flag()?;
    let [m, m_prime, dp_1, dp_2, back] = r.list()?;
    Ok(Inlets { self_regulating, m, m_prime, dp_1, dp_2, r: back })
}

/// Nothing, or air, surface, mass and moisture at the end of every hour.
pub(crate) fn states(follow: &[f64]) -> R<Option<Vec<[f64; 4]>>> {
    if !follow.is_empty() && follow.len() != HOURS * 4 {
        return Err("flat: three temperatures and the moisture of every hour are needed to follow another calculation".into());
    }
    Ok((!follow.is_empty()).then(|| follow.chunks_exact(4).map(|h| [h[0], h[1], h[2], h[3]]).collect()))
}

pub(crate) fn limits(r: &mut Reader, cools: bool) -> R<UseLimits> {
    let kind = [LimitKind::None, LimitKind::Either, LimitKind::Both][r.index(2)?];
    let [amont, aval] = r.list()?;
    let l = UseLimits { kind, cools, amont, aval };
    l.check()?;
    Ok(l)
}

/// The COP of every cell, a row for each temperature downstream, and then the kW. For a machine that can mix extracted and outdoor air its table for extracted air alone first, and behind it that for the mixture.
pub(crate) fn table(r: &mut Reader, m: Machine) -> R<Table> {
    let alone = match m {
        Machine::HeatingFromMixedAir => Some(Machine::HeatingFromExtractedAir),
        Machine::HotWaterFromMixedAir => Some(Machine::HotWaterFromExtractedAir),
        _ => None,
    };
    if let Some(alone) = alone {
        let mut table = one_table(r, alone)?;
        table.mixed = Some(Box::new(one_table(r, m)?));
        return Ok(table);
    }
    one_table(r, m)
}

fn one_table(r: &mut Reader, m: Machine) -> R<Table> {
    let n = match m {
        Machine::HotWater | Machine::HotWaterFromProbes => 35,
        Machine::HotWaterFromStaleAir | Machine::HotWaterFromExtractedAir => 42,
        Machine::HotWaterFromMixedAir => 49,
        Machine::HeatingFromMixedAir => 30,
        Machine::HotWaterFromSoil | Machine::HotWaterFromGroundWater => 28,
        Machine::HeatingFromSoil | Machine::HeatingFromGroundWater | Machine::CoolingAir | Machine::CoolingToGroundWater => 20,
        _ => 25,
    };
    let cells = |r: &mut Reader| (0..n).map(|_| r.num()).collect::<R<Vec<f64>>>();
    let cop = cells(r)?;
    Table::of(m, &cop, &cells(r)?)
}

pub(crate) fn pump_use(r: &mut Reader, m: Machine) -> R<PumpUse> {
    let table = table(r, m)?;
    let [w_aux, d_fou0, lr, ccp] = r.list()?;
    Ok(PumpUse { table, part: PartLoad { w_aux, d_fou0, lr, ccp }, limits: limits(r, matches!(m, Machine::CoolingAir | Machine::CoolingWater | Machine::CoolingToProbes | Machine::CoolingToGroundWater))?, duct_fan: 0.0 })
}

fn hours(r: &mut Reader) -> R<TankHours> {
    Ok([TankHours::Permanent, TankHours::Night, TankHours::Day][r.index(2)?])
}

/// A tank of hot water: litres, W/K, its hours (0 always, 1 at night, 2 by day), hysteresis in K, zone of the sensor from 1 to 4, highest temperature, setpoint
/// and the temperature that the water must have when it leaves, °C. Then its second heater:
/// - 0, none;
/// - 1, an electric element in it: hours, hysteresis, zone of its sensor and zone of its heat from 1 to 4, W. `Type_prod_stockage` 1 (p. 1155). It warms the upper half (`f_aux` 0.5), so its zone is 3 unless the project says otherwise;
/// - 2, a boiler with an exchanger in it: hours, hysteresis, zone of its sensor, lowest zone of the exchanger, its height as a part of the tank, and W/K (6 for each litre is the default);
/// - 3, an electric element in a second tank, from which the hot water leaves (`Type_prod_stockage` 2, `two-tanks-in-series`, p. 1161). First that tank: litres, W/K, highest temperature and setpoint, °C. Then the numbers of 1, with zones of that tank;
/// - 4, a boiler in a second tank: that tank as in 3, then the numbers of 2, with the litres of that tank for the default;
/// - 5 and 6, as 1 and 2 with another part of the tank than half, `f_aux` (pp. 1091 and 1153): that part, more than 0 and less than 1, stands directly behind the 5 or the 6, and then the numbers of 1 or 2. A part under 0.0001 or over 0.9999 is refused, a limit of ours. The two upper zones share it and the two lower ones have the rest, so a
///   zone is not a quarter of the height then. The element stays in the zone that is given, and warms that one and those above it (Eq. 1815, p. 1110).
///
/// The second tank stands where the first one does. The boiler of 2, 4 and 6 is the one behind the heat pump that warms the first tank: backup 2 or 3 in `heaters`, or a heater
/// of a generation in `flat_building_cep.rs`, which start one after the other. Behind a heat pump for hot water alone it may be any boiler, see `heaters`. It gives the tank what the heat pump could not in the same hour, and then the rooms.
pub(crate) fn tank(r: &mut Reader) -> R<Tank> {
    tank_with(r, false)
}

/// `heating_water`: the hot water is made by an exchanger beside it.
pub(crate) fn tank_with(r: &mut Reader, heating_water: bool) -> R<Tank> {
    let [litres, ua] = r.list()?;
    let when = hours(r)?;
    let hysteresis = r.num()?;
    let sensor = r.index(4)?;
    let [theta_max, setpoint, departure] = r.list()?;
    let tank = Tank::new(&TankData { litres, insulation: Insulation::Certified(ua), row: TankRow::Other, hours: when, hysteresis, sensor, theta_max, setpoint, departure })?;
    let (kind, part) = match r.index(6)? {
        0 => return Ok(tank),
        k if k > 4 => (k - 4, Some(r.num()?)),
        k => (k, None),
    };
    let second = if kind > 2 {
        let [litres, ua, theta_max, setpoint] = r.list()?;
        Some(TankData { litres, insulation: Insulation::Certified(ua), theta_max, setpoint, sensor: 1, ..tank.data })
    } else {
        None
    };
    let (hours, hysteresis, sensor, zone) = (hours(r)?, r.num()?, r.index(4)?, r.index(4)?);
    let (power, exchanger) = if kind % 2 == 1 { (r.num()?, None) } else { (f64::INFINITY, Some(Exchanger { zone, height: r.num()?, ua: Some(r.num()?) })) };
    let element = Element { hours, hysteresis, sensor, zone, power };
    let tank = match second {
        Some(d) => tank.with_second(Tank::new(&d)?.with_element(element)?)?,
        None => tank.with_element(element)?,
    };
    let tank = match part {
        Some(part) => tank.with_part(part, heating_water)?,
        None => tank,
    };
    exchanger.map_or(Ok(tank.clone()), |x| tank.with_boiler(x))
}

pub(crate) fn place(r: &mut Reader) -> R<Place> {
    let inside = r.flag()?;
    let b = r.num()?;
    Ok(if inside { Place::Inside } else { Place::Outside(b) })
}

/// A condensing boiler for natural gas: the eight numbers of `Boiler::of`, and its flue: 0 no fan, 1 a fan, 2 a damper. 3, 4 and 5 are the same three with the lowest temperature of its water in °C behind them, `lowestWaterC`, which only the rule BOILER_EFFICIENCY_IN_USE reads. Without it that is 30 °C.
pub(crate) fn gas_boiler(r: &mut Reader) -> R<Boiler> {
    let of = r.list()?;
    let flue = r.index(5)?;
    let b = Boiler::of(of, [Flue::NoFan, Flue::Fan, Flue::Damper][flue % 3])?;
    if flue > 2 { b.with_lowest_water(r.num()?) } else { Ok(b) }
}

/// A wood boiler (`combustion-boiler` and `boiler-performance`, pp. 694 to 709): 0 logs, 1 pellets, 2 wood chips; how it is loaded, `Alim_Chaudière_Bois` (p. 696), 0 by hand with a natural draught, 1 by hand with a fan,
/// 2 by itself with a natural draught, 3 by itself with a fan. Then the eight numbers of a gas boiler: kW at full load and at 30 %, efficiencies at both in percent of the higher heating value (a value on the lower one divided by 1.08), and after the
/// reduction for its proof; W lost at rest with water 30 K above the air; W of electricity at rest, at full and at part load. Each but the first may be -1, for the default: 0.3 of the power, and Tables 118 and 119 (p. 701).
/// Then the flue: 0 no fan, 1 a fan, exactly with the loadings 1 and 3, 2 a damper.
/// It works with water of 70 °C or more. Its wood stands in the answer where `flat_building_cep.rs` says it, and in that of `flat_cep.rs` in the places of the gas, as the wood of a stove does.
pub(crate) fn wood_boiler(r: &mut Reader) -> R<Boiler> {
    let fuel = [Fuel::Logs, Fuel::Pellets, Fuel::Chips][r.index(2)?];
    let loading = [Loading::ByHand, Loading::ByHandWithFan, Loading::ByItself, Loading::ByItselfWithFan][r.index(3)?];
    let of = r.list()?;
    Boiler::of_wood(fuel, loading, of, [Flue::NoFan, Flue::Fan, Flue::Damper][r.index(2)?])
}

/// The pipes of the heating, and the outdoor temperature of the coldest day for their water.
pub(crate) fn network(r: &mut Reader) -> R<(HeatingPipes, f64)> {
    let flow = [FlowMode::Continuous, FlowMode::Intermittent, FlowMode::Variable][r.index(2)?];
    let regulation = [Regulation::ConstantDeparture, Regulation::ConstantReturn, Regulation::OutdoorTemperature][r.index(2)?];
    let pump = [Pump::None, Pump::ConstantSpeed, Pump::ConstantPressure, Pump::ReducedPressure][r.index(3)?];
    let [departure, ret, drop, departure_min, outdoor_limit, coldest] = r.list()?;
    let [q_nom, q_resid, pump_power] = r.list()?;
    let [inside, u_inside, outside, u_outside, b] = r.list()?;
    let pipes = HeatingPipes { departure, ret, drop, flow, regulation, pump, pump_power, q_nom, q_resid, departure_min, outdoor_limit, inside, u_inside, outside, u_outside, b };
    pipes.check(coldest)?;
    Ok((pipes, coldest))
}

/// The air that fans move: only drawn out, or also blown in through an exchanger.
fn air(r: &mut Reader) -> R<(ExtractFlows, Option<Balanced>)> {
    if !r.flag()? {
        let [q_spec, fan] = r.list()?;
        return Ok((ExtractFlows { q_spec, fan, ..Default::default() }, None));
    }
    let unit = Balanced {
        supply: r.list()?,
        extract: r.list()?,
        h_supply: r.num()?,
        h_extract: r.num()?,
        fan_supply: r.num()?,
        fan_extract: r.num()?,
        efficiency: r.num()?,
        power: r.num()?,
        coldest: r.num()?,
        b_et: r.num()?,
        rho: r.num()?,
        bypass: if r.flag()? { Some(r.list()?) } else { None },
    };
    unit.check()?;
    Ok((ExtractFlows::default(), Some(unit)))
}

/// The types of ceiling fans.
pub(crate) fn fans(r: &mut Reader) -> R<Vec<Fans>> {
    const PROVEN: [Proven; 3] = [Proven::Certified, Proven::Justified, Proven::Declared];
    (0..r.index(99)?)
        .map(|_| {
            let [count, rooms] = r.list()?;
            let used = [FanUse::Night, FanUse::Day, FanUse::Both][r.index(2)?];
            let control = r.index(2)?;
            let (steps, own) = (r.list()?, r.num()?);
            let control = [FanControl::Manual, FanControl::Thermostat(steps), FanControl::Automatic(steps, own)][control];
            let power = (r.num()?, PROVEN[r.index(2)?]);
            let flow = (r.num()?, PROVEN[r.index(2)?]);
            if !(count >= 1.0 && rooms > 0.0 && power.0 >= 0.0 && flow.0 > 0.0) {
                return Err("flat: a fan needs a room, a power and a flow".into());
            }
            Ok(Fans { count, rooms, used, control, power, flow })
        })
        .collect()
}

/// Nothing, or what cools the rooms and its emitter.
pub(crate) fn cooling(r: &mut Reader) -> R<Option<(Cooling, Emitter)>> {
    if !r.flag()? {
        return Ok(None);
    }
    let emitter = emitter(r)?;
    let clock = [CoolingClock::FixedHours, CoolingClock::FixedHoursIndoor, CoolingClock::None][r.index(2)?];
    let reversible = r.flag()?;
    Ok(Some((Cooling { machine: pump_use(r, Machine::CoolingAir)?, reversible, clock, theta_iifr_plus: 26.0 }, emitter)))
}

/// Nothing, or the ground below the heat pump of the rooms: water in it, or refrigerant.
fn ground(r: &mut Reader) -> R<Option<Ground>> {
    let kind = r.index(2)?;
    if kind == 0 {
        return Ok(None);
    }
    let [coldest, warmest, month, r_b, length] = r.list()?;
    let pipes = if kind == 1 {
        let cooling = r.num()?;
        GroundPipes::Water { cooling, pump: [GroundPump::Permanent, GroundPump::OnDemand, GroundPump::Variable][r.index(2)?], power: r.num()? }
    } else {
        GroundPipes::Refrigerant
    };
    let mut ground = Ground::new(pipes, coldest, warmest, month, r_b, length)?;
    // A floor that the same water cools.
    if kind == 1 && r.flag()? {
        let [supply, warmest, k_100, k_30, flow, below, ua, flow_ground, power, ua_pipes] = r.list()?;
        let pump = [FloorPump::ConstantSpeed, FloorPump::ConstantPressure, FloorPump::ReducedPressure][r.index(2)?];
        ground.floor = Some(CooledFloor::new(CooledFloorData { supply, warmest, k_100, k_30, flow, below, ua, flow_ground, pump, power, ua_pipes })?);
    }
    Ok(Some(ground))
}

/// The machine on outdoor air, on water from the ground or on refrigerant in the soil.
fn on_the_ground(ground: Option<&Ground>, [air, probes, soil]: [Machine; 3]) -> Machine {
    ground.map_or(air, |g| if g.pipes == GroundPipes::Refrigerant { soil } else { probes })
}

/// A tank with electricity alone, with a heat pump of its own, or with the heat pump of the rooms.
fn water_of_a_tank(r: &mut Reader, kind: usize, ground: Option<&Ground>) -> R<WaterSource> {
    let tank = tank(r)?;
    if kind == 0 {
        return Ok(WaterSource::Element { tank, power: r.num()? });
    }
    let exchanger = Exchanger { zone: r.index(4)?, height: r.num()?, ua: Some(r.num()?) };
    tank.holds(&exchanger)?;
    Ok(if kind == 2 {
        WaterSource::HeatingPump { tank, exchanger, table: table(r, on_the_ground(ground, [Machine::HotWater, Machine::HotWaterFromProbes, Machine::HotWaterFromSoil]))?, limits: limits(r, false)?, counted: r.num()? }
    } else {
        // The air outdoors, or the stale air of the ventilation: m³/h out of the rooms and through the fan, m² of duct outside, W of the fan.
        let stale = if r.flag()? {
            let [q_spec, q_cond, a_cond, fan, r_ducts, b, lowest] = r.list()?;
            if !(q_spec > 0.0 && q_cond >= q_spec && a_cond >= 0.0 && fan >= 0.0 && r_ducts >= 0.0) {
                return Err("flat: the stale air for a heat pump needs a flow".into());
            }
            Some(StaleAir { flows: ExtractFlows { q_spec: -q_spec, q_cond: -q_cond, fan, a_cond, inside: 0.0 }, r_ducts, b, lowest })
        } else {
            None
        };
        let of = if stale.is_some() { Machine::HotWaterFromStaleAir } else { Machine::HotWater };
        WaterSource::Pump { tank, exchanger, machine: pump_use(r, of)?, stale }
    })
}

/// A solar water heater for one home that was tested as a whole. Behind the numbers of the tank stands 0 without collectors, 1 with them or 2 with obstacles before them too. Then m², AC* in m² and UC* in W/(m²·K), W of the pump, and their direction and slope in degrees.
/// With 2 follow the distant obstacles, `shading-by-horizon` (pp. 49 and 50), which page 34 applies to collectors of any slope: the height of the horizon in degrees in 36 sectors around the collectors, in the order of `flat::masks`, and the list of trees as there.
/// Fins and overhangs shade no collector (p. 34). Solar panels come in as Wh of each hour, with the shade already in them.
fn solar_water(r: &mut Reader) -> R<SolarWater> {
    let [litres, ua, f_aux, exchanger, hysteresis, power, theta_max, departure] = r.list()?;
    let data = SolarTankData { litres, ua, f_aux, exchanger, hours: hours(r)?, hysteresis, power, theta_max, departure };
    let kind = r.index(2)?;
    let collectors = if kind > 0 {
        let [area, a_star, u_star, pump, alpha, beta] = r.list()?;
        let masks = if kind == 2 { Masks { horizon: Some(r.list::<36>()?.to_vec()), leaves: trees(r)?, ..Masks::default() } } else { Masks::default() };
        Some(Collectors { masks, ..Collectors::of_a_kit(area, a_star, u_star, pump, plane(alpha, beta)) })
    } else {
        None
    };
    SolarWater::new(data, collectors)
}

/// Components `emitter-shares-with-a-stove` and `emitter-shares-with-an-air-unit`: the shares of a stove or of a heat pump that blows warm air,
/// and of the electric heaters beside it. Each is a generation of its own (reading own-generation), so what one cannot give no other one does.
///
/// The list, each with its share of the heat and its kind: 0 electric heaters and W; 1 a stove: W, Wh of wood for each Wh of heat, W of its fan; 2 a heat pump that blows warm air, `pump_use`; 3 electric radiators with computers in them, sheet 16.14 (pp. 1663 to 1670):
/// the number of them, and of one `Pw_max_Qrad_pc`, W with everything on, also the element; `Pw_max_CM_pc`, W of its computers at full load without their supply; `Pw_Qrad_veille`, W at rest; and `eta_alim`, the efficiency of that supply, a part of 1.
/// They may be the only kind, with the share 1. Their emitter goes with the others of the group: a convection of `radiant-on-wall`, class B3 in space, no fan, and by default that of a radiator without proof in time (p. 1667).
fn heaters_with_shares(r: &mut Reader) -> R<(Vec<f64>, Vec<HeatingSystem>)> {
    let mut shares = Vec::new();
    let mut systems = Vec::new();
    for k in 0..r.index(9)? {
        let share = r.num()?;
        let source = match r.index(3)? {
            0 => HeatSource::Joule(r.num()?),
            1 => HeatSource::Stove { power: r.num()?, wood: r.num()?, fan: r.num()? },
            2 => HeatSource::Pump(pump_use(r, Machine::HeatingAir)?),
            _ => {
                let [number, full, computing, rest, supply] = r.list()?;
                let c = Computers { number, full, computing, rest, supply };
                c.check()?;
                HeatSource::Computers(c)
            }
        };
        if !(share > 0.0 && !matches!(source, HeatSource::Joule(power) | HeatSource::Stove { power, .. } if !(power > 0.0))) {
            return Err("flat: each of several heaters needs a share and a power".into());
        }
        shares.push(share);
        systems.push(HeatingSystem { backup: None, then_boiler: false, emitters: vec![k], nets: Vec::new(), constant: None, source });
    }
    if !((shares.iter().sum::<f64>() - 1.0).abs() < 1e-9) {
        return Err("flat: the shares of the heaters are not 1 together".into());
    }
    Ok((shares, systems))
}

/// Everything but the emitters of the rooms, whose heat this only passes on.
pub(crate) fn equipment(rules: &Rules, r: &mut Reader, heat: &Emitter) -> R<Equipment> {
    let (flows, balanced) = air(r)?;
    Ok(Equipment { flows, balanced, ..heaters(rules, r, heat)? })
}

/// The same without the ventilation, which moves no air then.
///
/// Kind 2 of the hot water is the heat pump of the rooms, with the tank, the exchanger, the table for hot water, its limits and `counted` of `water_of_a_tank`. It goes with these kinds of heating:
/// - 1 or 7, a machine on the water of the heating;
/// - 4, a machine that blows warm air (Machine::HeatingAir);
/// - 5, if the first of the heaters is such a machine (2 in its list) and all others are electric (0). The first heater makes the hot water;
/// - 0 or 8, in the summer comfort only. Nothing of the heating is asked there, and the air around the tank follows the heating season all the same (p. 670).
///
/// Behind the machine of kind 1 for the rooms stands its backup: 0 nothing, 1 electric heaters and W, 2 a boiler with the same numbers as heating of kind 2 behind its pipes: eight for the
/// boiler, its flue and its place, or 3 a wood boiler, `wood_boiler` and its place. That boiler gives the rooms what the machine could not, in the same hour (pp. 678 to 681), and may be the second heater of the tank, see `tank`.
///
/// Heating of kind 6 is a wood boiler on the water of the heating: the same numbers as kind 2, with those of `wood_boiler` in the place of the eight and the flue.
///
/// Heating of kind 7 is that of kind 1 with circuits of their own for several emitters (Eqs. 796 to 810, pp. 519 to 524, and p. 656), such as a heated floor and radiators, with a buffer tank (`buffer.rs`), or with both. In the place of the one network stands the list of the circuits, one or more.
/// Each has its part of the heat that is asked of the pipes: `Rat_eff_ch / (1 - P_per)` of its emitter divided by the sum of these, so that all are 1 together; and its pipes, the numbers of `network`, with the same coldest day in each. They join at the heat pump or the tank: the warmest
/// departure counts, and the returns mix (Eqs. 903 to 907, pp. 597 and 598). The emitter of the group is that of all circuits. Then come the flag and the temperature of the heater, the machine, its backup and a boiler as with kind 1, and behind them, before the boiler for hot water alone if there is one,
/// the flag of a buffer tank, and with 1 its place (flag inside, and `b` of the space around it) and the numbers of `buffer.rs`. All circuits get their water from that tank, and its heat pump stands in front of it. The backup stands behind it and warms the water of the circuits further.
/// The same heat pump may make the hot water, kind 2, in a tank of its own, which comes first in the hour. It goes with everything else that kind 1 goes with.
///
/// Heating of kind 8 is for the summer comfort only: that of kind 0, whose machine is not described, with a buffer tank, whose losses warm the rooms: its place and its numbers as with 7. The setpoint is then not checked against the pipes.
///
/// Kind 3 of the hot water is the boiler of the rooms that warms it while it is drawn, and kind 7 a tank that this boiler warms: the tank, and its exchanger (lowest zone from 1, height as a part of the tank, W/K).
/// That boiler is the heating of kind 2 or 6, or the one behind the heat pump of kind 1, backup 2 or 3: then it makes the hot water alone, first in the hour, and the heat pump has no part in it, as in a hybrid of the kinds 1 and 2 on p. 1431.
///
/// Kind 1 of the hot water, a heat pump for hot water alone, may have a boiler as the second heater of its tank, 2 or 4 of `tank` (pp. 678, 679 and 1161). It is the boiler of the rooms, if there is one: 2 or 6, or the backup 2 or 3 of kind 1.
/// Without one the numbers of a boiler for this alone stand at the very end, behind the heating: flag wood, the eight numbers and the flue of a gas boiler or those of `wood_boiler`, and its place.
///
/// The power at rest is that of the machine for heating, for all its uses (p. 808). What cools comes after the equipment, as with kind 1. Its flag `reversible` says that it is this machine.
pub(crate) fn heaters(_rules: &Rules, r: &mut Reader, heat: &Emitter) -> R<Equipment> {
    let ground = ground(r)?;
    let [litres, litres_gross, theta, inside, outside, b] = r.list()?;
    let taps = TapLosses::of(theta, inside, outside, b);
    let water_place = place(r)?;
    let kind = r.index(7)?;
    // A boiler or an electric heater that warms the water while it is drawn has no tank.
    let water = if kind == 3 {
        WaterSource::BoilerDirect { theta: r.num()? }
    } else if kind == 4 {
        WaterSource::Instant(r.num()?)
    } else if kind == 5 {
        let of = r.list()?;
        WaterSource::Gas(GasHeater::of(of, r.flag()?, [Flue::NoFan, Flue::Fan, Flue::Damper][r.index(2)?])?)
    } else if kind == 6 {
        WaterSource::Solar(solar_water(r)?)
    } else if kind == 7 {
        let (tank, exchanger) = (tank(r)?, Exchanger { zone: r.index(4)?, height: r.num()?, ua: Some(r.num()?) });
        tank.holds(&exchanger)?;
        WaterSource::BoilerTank { tank, exchanger }
    } else {
        water_of_a_tank(r, kind, ground.as_ref())?
    };
    // The heating: heaters whose energy does not count, a heat pump on the water of the heating, a boiler on it, electric heaters, or a
    // heat pump that blows warm air. A stove or such a heat pump may heat a part of the house, and electric heaters of their own the rest.
    let source = r.index(8)?;
    let on_water = matches!(source, 1 | 7);
    let mut system = HeatingSystem { backup: None, then_boiler: false, emitters: vec![0], nets: Vec::new(), constant: None, source: HeatSource::Joule(f64::INFINITY) };
    let mut burns_wood = source == 6;
    let (mut boiler, mut boiler_power, mut boiler_place, mut coldest) = (None, 0.0, Place::Inside, None);
    let mut shares = vec![1.0];
    if on_water || source == 2 || source == 6 {
        let (net, cold) = if source == 7 {
            let mut all = r.many(100, |r| Ok((r.num()?, network(r)?)))?;
            if all.is_empty() || all.iter().any(|(share, n)| !(*share > 0.0) || n.1 != all[0].1.1) || !((all.iter().map(|c| c.0).sum::<f64>() - 1.0).abs() < 1e-9) {
                return Err("flat: circuits of heating have parts above 0 that are 1 together, and one coldest day".into());
            }
            shares = all.iter().map(|c| c.0).collect();
            system.emitters = (0..all.len()).collect();
            system.nets = all.iter().enumerate().skip(1).map(|(k, c)| (c.1.0, vec![k])).collect();
            all.swap_remove(0).1
        } else {
            network(r)?
        };
        coldest = Some(cold);
        system.nets.insert(0, (net, vec![0]));
        let follows = r.flag()?;
        let constant = r.num()?;
        system.constant = (!follows).then_some(constant);
    }
    if on_water {
        system.source = HeatSource::Pump(pump_use(r, on_the_ground(ground.as_ref(), [Machine::HeatingWater, Machine::HeatingFromProbes, Machine::HeatingFromSoil]))?);
        let backup = r.index(3)?;
        system.backup = if backup == 1 { Some(r.num()?) } else { None };
        system.then_boiler = backup > 1;
        burns_wood = backup == 3;
    }
    if source == 2 || source == 6 || system.then_boiler {
        let b = if burns_wood { wood_boiler(r)? } else { gas_boiler(r)? };
        boiler_power = b.power();
        boiler = Some(b);
        boiler_place = place(r)?;
        if !system.then_boiler {
            system.source = HeatSource::Boiler;
        }
    } else if source == 3 {
        system.source = HeatSource::Joule(r.num()?);
    } else if source == 4 {
        system.source = HeatSource::Pump(pump_use(r, Machine::HeatingAir)?);
    }
    let mut buffer = None;
    if source == 8 || source == 7 && r.flag()? {
        let place = place(r)?;
        let mut tank = Buffer::read(r, system.nets.iter().map(|n| n.0.warmest()).reduce(f64::max))?;
        tank.heater_behind = system.backup.is_some() || system.then_boiler;
        buffer = Some((tank, place));
    }
    let mut systems = vec![system];
    if source == 5 {
        (shares, systems) = heaters_with_shares(r)?;
    }
    if ground.is_some() && kind != 2 {
        return Err("flat: a heat pump on the ground makes the hot water too".into());
    }
    if kind == 2 {
        // The heat pump of the rooms warms the tank too: one on the water of the heating, or one that blows warm air (sheet 16.3, p. 1429), alone or as the first
        // of several heaters with electric ones beside it. With source 0 the machine is not described. `plant.rs` takes that in the summer comfort only.
        let warms = match &systems[..] {
            [first, others @ ..] if source == 5 => matches!(first.source, HeatSource::Pump(_)) && others.iter().all(|s| matches!(s.source, HeatSource::Joule(_))),
            _ => matches!(source, 0 | 1 | 4 | 7 | 8),
        };
        if !warms || ground.is_some() && !on_water {
            return Err("flat: the hot water needs the heat pump of the heating: on its water, on the air of the rooms, or on that air as the first heater with only electric ones beside it. On the ground it needs the first".into());
        }
    }
    if let WaterSource::Element { tank, .. } | WaterSource::Pump { tank, .. } | WaterSource::HeatingPump { tank, .. } | WaterSource::BoilerTank { tank, .. } = &water {
        if tank.backup_asks().is_some() && !(kind == 2 && systems[0].then_boiler || kind == 1) {
            return Err("flat: a tank whose second heater is a boiler needs the heat pump of the heating as its first, with that boiler behind it, or a heat pump for hot water alone".into());
        }
        if kind == 1 && tank.backup_asks().is_some() && boiler.is_none() {
            // No boiler heats the rooms.
            let b = if r.flag()? { wood_boiler(r)? } else { gas_boiler(r)? };
            boiler_power = b.power();
            boiler = Some(b);
            boiler_place = place(r)?;
        }
    }
    if matches!(kind, 3 | 7) && boiler.is_none() {
        return Err("flat: the hot water needs the boiler of the heating".into());
    }
    Ok(Equipment {
        flows: ExtractFlows::default(),
        balanced: None,
        ground,
        asked: shares.iter().map(|share| share * heat.asked).collect(),
        shares,
        systems,
        cooling: None,
        buffer,
        boiler,
        boiler_power,
        boiler_place,
        water,
        water_place,
        litres,
        litres_gross,
        taps,
        programmer: Programmer::FixedHours,
        theta_iich_plus: 19.0,
        first: None,
        restart_base: None,
        coldest,
    })
}
