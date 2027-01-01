//! Bbio, DH, Cep and Cep,nr of an ordinary new French house by the method Th-BCE 2020, and the Bbio and DH of flats, offices and some other uses (`flat_building.rs` and `flat_building_dh.rs`).
//! `flat_building_cep.rs` has the Cep and Cep,nr of blocks of flats.
//! Every function names the component of the specification that it follows, and its pages.

pub mod air;
pub mod air_machine;
pub mod air_systems;
pub mod air_units;
pub mod api;
pub mod balanced;
pub mod bbio;
pub mod buffer;
pub mod beside;
pub mod boiler;
pub mod buildings;
pub mod calendar;
pub mod climate;
pub mod common_parts;
pub mod computers;
pub mod cooled_floor;
pub mod emitters;
pub mod envelope;
pub mod fans;
pub mod flat;
pub mod flat_building;
pub mod flat_building_cep;
pub mod flat_building_dh;
pub mod flat_cep;
pub mod flat_dh;
pub mod flat_plant;
pub mod gas_water;
pub mod generation;
pub mod ground;
pub mod heat_network;
pub mod heat_pump;
pub mod hot_water_exchangers;
pub mod house;
#[macro_use]
pub mod json;
pub mod invented;
pub mod lighting;
pub mod local_fans;
pub mod source;
pub mod openings;
pub mod pipes;
pub mod plant;
pub mod project;
pub mod room;
pub mod rules;
pub mod schedule;
pub mod seasons;
pub mod shutter_tables;
pub mod shutters;
pub mod solar;
pub mod solar_water;
pub mod storage;
pub mod sunspace;
pub mod summer;
pub mod table_78;
pub mod tank;
pub mod usage;
pub mod ventilation;
#[cfg(target_arch = "wasm32")]
pub mod web;
pub mod year;
mod zones;
