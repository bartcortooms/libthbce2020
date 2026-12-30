// One machine on outdoor air for a floor that heats and cools and for a tank: that of spec/year/buildings/reversible-heat-pump-with-a-tank.yaml, as a declaration for offices.
const either = (minimumOutdoorAirC, maximumDownstreamWaterC) => ({ selector: 'EITHER', minimumOutdoorAirC, maximumDownstreamWaterC })
const certified = (rows, columns) => Array.from({ length: rows }, () => Array(columns).fill('CERTIFIED'))
const compressor = { kind: 'VARIABLE', emitterTypology: 3, continuous: { status: 'CERTIFIED', minimumLoadingRatio: 0.3, copRatioAtMinimum: 1.1 } }
const pipes = { heatedLengthM: 40, heatedLinearUWattsPerMK: 0.25, unheatedLengthM: 0, unheatedLinearUWattsPerMK: 0 }
export const machine = {
  idleRatio: { status: 'CERTIFIED', ratio: 0.01 }, compressor, limits: { selector: 'EITHER', minimumOutdoorAirC: -20, maximumDepartureWaterC: 58 },
  performance: { kind: 'SOURCE_COMPLETE_MEASURED_HEATING', downstreamSelectionCount: 2, upstreamSelectionCount: 3, meanWaterTemperaturesC: [32.5, 42.5], airTemperaturesC: [-7, 2, 7], cop: [[2.8, 3.5, 4.6], [2.2, 2.8, 3.6]],
    absorbedPowerW: [[1700, 1550, 1500], [2000, 1850, 1800]], performanceStatus: certified(2, 3), nominalHeatingPowerAt7W: 6900, measurementProvenance: { source: 'spec', basis: 'invented' } },
  hotWater: { limits: either(-15, 63), performance: { kind: 'DECLARED_COP', declaredCopPivot: 2.7, absorbedPowerPivotW: 1600 } }
}
const floor = { flowControl: 'VARIABLE', temperatureControl: { kind: 'OUTDOOR_MODULATED', designDepartureC: 38, minimumDepartureC: 20, baseOutdoorC: -9.5, limitOutdoorC: 15 }, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', designDropK: 7, nominalFlowM3PerHour: 0.7, residualFlowM3PerHour: 0.05, pumpPowerW: 30, pipes }
export const cooling = { restart: 'FIXED_CLOCK', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' },
  machine: { nominalCoolingPowerW: 5900, compressor, limits: { selector: 'EITHER', maximumOutdoorAirC: 46, minimumWaterC: 5 },
    performance: { kind: 'MEASURED_CELLS', outdoorAirTemperaturesC: [25, 35], meanWaterTemperaturesC: [9.5, 20.5], eer: [[3.9, 3.1], [5.2, 4.2]], absorbedPowerW: [[1700, 1900], [1750, 1950]], performanceStatus: certified(2, 2) } },
  circuit: { flowControl: 'VARIABLE', temperatureControl: { kind: 'CONSTANT_DEPARTURE', departureC: 18 }, nominalDifferenceK: -3, nominalFlowM3PerHour: 1.2, residualFlowM3PerHour: 0.05, pumpControl: 'VARIABLE_CONSTANT_PRESSURE', pumpPowerW: 30, ...pipes } }
export const heating = { kind: 'AIR_TO_WATER', restart: 'OPTIMIZER', machine, location: 'HEATED_VOLUME', floor, cooling }
export const heatedFloor = { kind: 'HEATED_FLOOR', ceilingBand: 'BELOW_4', temporalControl: { status: 'SOURCE_DEFAULT', shutoff: 'TOTAL_SHUTOFF' }, backLossFraction: 0.05 }
export const hotWater = { kind: 'TANK_OF_THE_MACHINE', volumeL: 180, loss: { status: 'CERTIFIED', wattsPerKelvin: 1.4 }, maximumTemperatureC: 90, controller: { sensorZone: 2, programming: 'PERMANENT', hysteresis: { status: 'SOURCE_DEFAULT_2K' } },
  exchangerHeight: 0.4, pipes: { lengthM: 7.5, internalDiameterM: 0.014, temperatureC: 53 }, taps: { applianceClass: 'SHOWERS_ONLY', mixingShares: { ordinary: 0, economic: 1, timed: 0 } } }
const big = { ...machine, performance: { ...machine.performance, absorbedPowerW: [[5100, 4650, 4500], [6000, 5550, 5400]], nominalHeatingPowerAt7W: 20700 } }
/** Three times that machine, for 480 m². */
export const forOffice = { ...heating, machine: big, cooling: { ...cooling, machine: { ...cooling.machine, nominalCoolingPowerW: 17700, performance: { ...cooling.machine.performance, absorbedPowerW: [[5100, 5700], [5250, 5850]] } }, circuit: { ...cooling.circuit, nominalFlowM3PerHour: 4 } }, floor: { ...floor, nominalFlowM3PerHour: 3 } }
