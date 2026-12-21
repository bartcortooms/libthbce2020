# Engineering choices for comfort, ventilation and seasonal controls

Th-B calculates [bioclimatic needs](bbio.md), Th-C follows [installed equipment](energy.md) and Th-D evaluates [summer discomfort](comfort.md) with active cooling disabled. These modes can give different answers for the same room and hour.

Each AMB key identifies a library interpretation or a limit on supported inputs. Section and equation numbers refer to Annexe III of the arrêté du 4 août 2021, in the edition named in [sources](sources.md). Hours below use local legal time unless marked UTC.

## Windows and solar gains

- **AMB-043 · Overhang clearance** (§3.2.3.12, Eqs. 20–21). For a horizontal overhang above a vertical surface, the library reads the undefined `d_hg` in the direct shadow equation as the gap `d_hp` shown in Figure 8. The overhang calculation needs the surface height, while a lateral mask also needs its width (Eq. 19).
- **AMB-042 · Occupied nights** (§5.13.3.1, Figure 62). Th-B updates the temperature-dependent opening ratio every occupied hour, including at night. Th-C and Th-D hold that ratio outside hours 8 through 22, while weather, noise and shading can still change the [actual opening area](bays.md).
- **AMB-055 · Absence** (§5.13.3.1, Eq. 240). Manual windows close when occupants leave, but only Th-B resets the temperature-dependent ratio to zero. Th-C and Th-D retain it for the occupants’ return, and Th-D rejects an uncertain starting ratio if its possible values lead to different physical openings.
- **AMB-048 · Adaptive opening threshold** (§13.5.3.4 and §5.13.3.1, Eqs. 242–243). Every Th-D hour uses the positive part of the uncorrected comfort limit minus the normal occupied cooling setpoint as the adaptive offset. This can shift window controls outside the adaptive period, even though those hours contribute no discomfort degree-hours (DH).

## Heating and cooling seasons

- **AMB-054 · First spring restart test** (§4.6.3.1, Eqs. 68 and 78). The first test counts cold discomfort during the first complete 09:00-to-09:00 interval with heating effectively off. Th-B can therefore restart the next morning, while Th-C waits for the shutdown to reach the equipment at the next UTC day boundary before counting a complete interval.
- **AMB-044 · Heating demand after a restart** (§4.6.3.1.2, Eqs. 73–75). One week after the group restarts, the model sums heating needs over seven local days and divides by area and 168 hours, resolving the conflict with Eq. 73’s printed one-day sum. The divisor stays at 168 even if the spring clock change leaves only 167 simulated hours.
- **AMB-052 · Cooling onset** (§4.6.3.2, Eqs. 82–84). The rolling start test uses occupied overheating above the cooling setpoint, calculated with zero system power. Tables 9–10 point to a different category 1 adaptive limit that can delay cooling onset, so this interpretation remains uncertain.

## Heat storage and mechanical ventilation

- **AMB-047 · Slow thermal response** (§5.21.3.10, Eqs. 353–360). Both extra Th-D mass nodes start at 18 °C, with a history input of 18 °C for the first 24 hours for sequential inertia and 19 °C for the first 336 hours for annual inertia. The printed sums include both endpoints in Celsius (25 samples divided by 24 and 337 by 336), so a constant daily mass temperature of 20 °C then gives about 20.83 °C and 20.06 °C respectively.
- **AMB-046 · Ventilation in Th-D** (§§6.3, 6.5 and 6.12). The room balance uses the installed residential system for supported single-flow extraction and fixed type 1 double-flow ventilation. The double-flow calculation includes heat recovery, while extraction alone draws replacement air through the pressure balance and adds no exhaust fan heat to the room.
- **AMB-045 · Base and boost flows** (§6.2.3.2.2.2, Eqs. 414–416, correction of 6 April 2022). The weekly weighting and hourly control equations give the same flow when independently specified base and boost rates are equal, so ordinary installed terminals require equal rates. Assessed humidity-controlled extraction uses the energy-equivalent flow prescribed by note 4.
- **AMB-053 · Duct leaks inside the heated volume** (§6.2.3.4, Table 60). With conventional duct area in an individual house, explicitly select the declared leakage fraction, including zero, or the table value of 25%. Conventional collective extraction uses 50%, while collective double-flow circuits require both their actual duct area and leakage fraction.

## Ceiling fans

- **AMB-056 · Air conditioning and fans together** (§§8.32.3.1 and 13.5.3.1). For supported installations Th-D disables air conditioning before checking whether the fan can operate. Th-C retains both installed devices but excludes the fan from operation in an air-conditioned group.
- **AMB-049 · Permitted hours** (§8.32.3.1). Th-D allows fan operation throughout the adaptive comfort period, subject to occupancy, room use and controller settings. Th-C requires the group’s cooling season, which never opens for an uncooled group.
- **AMB-051 · Night operation** (§8.32.3.3, Eqs. 1654 and 1660–1661). The night comfort correction applies at 23:00 and from midnight through 06:00, resolving the impossible printed interval across midnight. Eligible residential night fans are capped at intermediate speed, and manual controls hold the previous hour’s setting from midnight through 06:00 unless operation is prohibited.
- **AMB-050 · Several fans of one type** (§8.32, Eqs. 1657 and 1663–1666). The library multiplies individual airflow and selected motor power by the actual fan count once, although the printed power equations omit that multiplier. The resulting motor heat enters the room as a convective gain in the following hour.

## Annual energy and hot water

- **AMB-057 · Cooling allowance at exactly 400 or 800 m** (§13.3.3.1, Eq. 2493 and Table 336). At those elevations the altitude bands overlap, so an uncooled house with raw DH above 350 °C·h has no supported Cep or Cep,nr result. DH and physical energy remain available, and no band choice is needed for lower or equal DH or an air-conditioned group.
- **AMB-058 · Shared heat pump and hot water** (§8.23.3.7, Eqs. 1322–1323 and 1334). For a shared air/water unit producing domestic hot water, full-load compressor and cycling power together equal absorbed power minus the common auxiliary power at zero load, and must be positive. The source heat balance weights that difference by the [fraction of the hour spent on hot water](air-water-hour.md) and excludes additional idle power.
