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

### Is there a cooling season in Th-D? (AMB-088, open)

The shutters and roller blinds of §5.9.3 have rows for winter, between seasons and summer. The summer rows apply only while the cooling season of the group is open (`Aut_fr,pro` = 1, Table 11, Eq. 181). **This library opens it for no group in Th-D.** Shutters are therefore read in the row between seasons all summer, by hand (Figures 35 and 38) as well as automatic (Figure 44). The code took the sentence of p. 90 below at its word, and no earlier note weighed it against the rest. Pages are those of Annexe III unless said otherwise. This note was written before the effect on any result was calculated.

**For a cooling season**

1. Page 90: « En mode Th-D, le démarrage saisonnier est également décrété au cours de la première journée de confort adaptatif rencontrée ». Eqs. 88 and 90 print a condition for Th-D. If no group has the season, they never act.
2. Eq. 90 keeps the season open during the adaptive period although the need for cold is low. With the cooling switched off the need is always zero, and the season would end on day 246. The condition is of use precisely when there is no machine.
3. Other sheets use `Aut_fr,pro` for groups without cooling. Ceiling fans are allowed in uncooled groups only, and in Th-C only while `Aut_fr,pro` = 1 (p. 993). An air handling unit without any cooled group takes its « saison de refroidissement équivalente » from `Aut_fr,pro` (Eq. 411, p. 363). Night ventilation « en période d’été seulement » needs it, in Th-D too and in uncooled rooms (pp. 461 and 466, Eq. 762). Eq. 839 (p. 554) multiplies it by `i_clim`, which would be pointless if it already were zero.
4. The new row of Table 34 enters matrices whose only rows for a hot day before are those of summer (p. 216). Annexe II, Table 2, announces « Utilisation renforcée des protections solaires » for Th-D.

**Against**

1. Page 90: « Dans le cas où le groupe ne dispose pas de système de refroidissement (iclim=0), la variable Aut_fr,pro est nulle toute l’année ».
2. §13.5.3.1, p. 1399: a cooled group « est passé en non climatisé […] et le système de climatisation est désactivé ». Read together with p. 90, no group has the season in Th-D.
3. Annexe II, §1.4.1, defines the seasons for shutters « sur la base des autorisations de fonctionnement des équipements », and Table 3 speaks of the season « des générateurs ».

**What does not depend on it.** Opening windows by hand distinguishes only the heating season from the rest in Th-D (Eqs. 242–243, p. 262), so seasons 1 and 2 give the same. Ceiling fans follow the adaptive period in Th-D (p. 993).

**Our reading.** The authors most likely meant the season to exist in Th-D for every group, as a season and not as a permission to run a machine. We hold this for likely, not for settled:

| Reading | How likely we find it | Why |
| --- | --- | --- |
| Every group has it | About 7 in 10 | All four points above. It sets aside the sentence of p. 90 |
| No group has it | About 2 in 10 | Pages 90 and 1399 word for word. The conditions for Th-D in Eqs. 88 and 90 are then dead |
| Only a cooled group has it | About 1 in 10 | Page 90 and Eqs. 88–90 word for word, without p. 1399 |

The third is the least likely. DH measures the discomfort « si l’on retire le système de climatisation » (p. 1396), and p. 1399 treats a cooled group as an uncooled one. Two equal houses would get different shutters because one owns a machine that is switched off. The cooled house can therefore not be settled apart from the uncooled one, and one sentence stands against each reading. **The behaviour stays as it is until the ministry answers.**

The sentence of p. 90 also decides Th-C for an uncooled house. Point 3 speaks for a season there too, so its shutters would follow the summer rows in Cep. The question to the ministry covers both.

**Table 34 and automatic control (AMB-087).** It is as open as this one, about even. For reaching the automatic share: Eqs. 202–204 keep « Mêmes valeurs qu’au paragraphe 5.9.3.3.2 » on other days, which is the paragraph on automatic control, and send to Table 34 on hot days without excluding it. The aims name the presence detector, which only an automatic control has, and lower solar gains in empty rooms. Against it: every row of the table for shutters and blinds is named `manu`. The detector acts only on the share that people operate by hand (p. 190), which the table does reach here. And p. 216 says that only the values Rprot0 change, which Figure 44 does not have.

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
