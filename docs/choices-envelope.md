# How the library interprets the envelope and hourly heat balance

The AMB keys identify printed rules, engineering interpretations and input limits you may encounter when inspecting a calculation. References are to Annexe III of the arrêté du 4 août 2021 unless another source is named. [Sources](sources.md) says which edition of each text is meant and where to read it.

## Temperatures, radiation and heating power

For an hourly [heat balance](method.md), `Amq` is the equivalent daily mass exchange area and `Atparois` is the conventional internal surface area, both in m². `Hges` is the current glazing conductance in W/K. The internal surface coefficient is 9.1 W/(m²·K).

| Key | How to read an hour |
| --- | --- |
| AMB-004 | The surface node is a mathematical aid (§5.21.1). Equations 369–371 recover radiant temperature as `air + (1 + 2.5/6.6) × (surface − air)`, which can lie outside the air-to-surface interval, then average air and radiant temperatures to obtain operative temperature. |
| AMB-013 | The annual balance uses assembled U-values directly (equations 210 and 295) and preserves the sign of the [effective mass conductance](replay.md) in equation 339. Equal opaque-plus-bridge and surface-to-mass conductances make the equation singular, so the calculation stops. |
| — | Equation 367 gives the surface node the glazing term `Hges × θes`, but the forcing of the mass in equation 366 omits it. `RCNetwork3Node.stepDetailed` in [rc-network.ts](../src/method/core/thermal-model/rc-network.ts) solves the three node balances together, with the glazing term in the surface balance. The [hand calculation](method.md#reading-equations-365368-together) shows the same reading. No official answer settles it. |
| AMB-040 | Internal radiation reaches the mass, lightweight partitions and glazing in proportion to their areas, with the equation 361 deduction applied only to glazing (§5.21.3.9–11). For both trial and actual system radiation, the library interprets equation 372 as a [net split](response.md) with mass share `Amq / Atparois`, glazing loss `Hges / (9.1 × Atparois)` and the signed remainder reaching the surface. |
| AMB-010 | The [heating and cooling response](response.md) uses the prescribed 10 W/m² trials (§5.21.3.14). Solving equation 365 directly for the temperature change avoids losing a small response when subtracting nearly equal absolute temperatures. |
| AMB-015 | A response below 0.001 K can still define a valid power demand (§8.1.3.4–5, equations 807–809). The solver requires a finite, strictly positive sensed response and slope, and rejects singular balances or unrepresentable power. |

## Initial conditions and seasonal controls

| Key | What carries across hours |
| --- | --- |
| AMB-034 | Equation 365 needs the preceding **end** mass temperature, so [Bbio](bbio.md) requires an explicit initial value. The 18 °C in equation 353 initializes a separate 24-hour moving average and leaves the first mass endpoint unspecified. The examples and the [study import](rsee.md) all start it at 18 °C, the value the method prints for the first terms of its other mass temperatures (Eqs. 353, 354 and 358). One kelvin moves the January heating need by at most the heat stored in the mass, Cm × 1 K, and no later month. |
| AMB-039 | Equation 834 passes each group's final humidity ratio to the next hour but leaves the first value unspecified (§8.3.3.3). Residential Th-B and Th-C use declared initial ratios in kg of water per kg of dry air, while Th-D uses distinct numerical starting guesses to solve for a stationary first hour, an engineering choice. |
| AMB-008 | Ordinary residential cooling uses 26 °C in the normal state and 30 °C in both reduced states (§2.1.1.3, equation 30). The library confines the conflicting 28 °C reference to its geocooling context (§8.31.3). |
| AMB-036 | For cooling-season start, the printed cold-indicator factor in §4.5.3.3, equations 60–61, counts half the occupied excess above the cooling setpoint at zero system power and zero when unoccupied. Comparisons suggest that the official calculation counts the full excess, which can shift the start date. |
| AMB-037 | At the 09:00 legal-time decision, each four-week discomfort sum or mean need uses the previous 672 hourly steps, ending just before the decision. This follows Table 8 and the window definition in §4.6.3 despite conflicting indices in the printed shift equations, including across clock changes. |

## People, building uses and mechanical ventilation

| Key | How to declare the building |
| --- | --- |
| AMB-006 | Residential occupancy comes from equivalent adults using dwelling count and average dwelling area (§4.1.3.6.3.1, equations 32–34). The standard [collective housing convention](collective.md) assigns 90% of zone area to dwelling activity while preserving the full habitable reference area. |
| AMB-029 | The library leaves minority-use assimilation under article 2 of the arrêté outside its scope. For a home and office, [declare separate parts](parts.md) with complete balances and their own reference areas. |
| AMB-005 | Residential Bbio requires an attributed hygiene flow for each supported group and system (§6.2). The residential declaration supplies one weekly weighted value for supply and extract in both periods, a modelling convention independent of the installed fan rates. |
| AMB-018 | For one to seven main rooms, start with the higher of the reduced kitchen plus wet-room total and the dwelling minimum, then boost the kitchen for 14 h per week (arrêté du 24 mars 1982, articles 3–4, FAQ RE2020-006 and equation 414). A dwelling with one main room, a bathroom and a separate WC needs an independently established flow because the outlets may be shared. |
| AMB-019 | The office ventilation schedule in chapter 15 sets supply and extract to `4 × S` when active and `max(60, 0.42 × S)` m³/h otherwise, where S is the group's useful reference area in m² (§6.2.3.1.3). School schedules are unsupported. |

## Ground and unheated attic

| Key | Which dimensions and boundary conditions matter |
| --- | --- |
| AMB-021 | The slab calculation uses the interior area A and exposed perimeter P to form `B′ = 2A/P`, then uses total wall thickness, soil conductivity, floor resistance and surface films to obtain equivalent Ue (Annexe IV, formulas 242–251). Count each junction already included in Ue only once. |
| AMB-022 | For the [unheated attic](pitched.md) table method, supply the ventilation coefficient Uv,ue explicitly or use the ratio of total vent area Ao to attic area Ac for housing (Annexe IV §1.5.2, Table 6). The printed inequalities leave Ao/Ac of exactly 0.0003 and 0.003 unassigned, so those cases require another supported basis. |
| AMB-035 | The scope of the interpolation note in Annexe IV §1.5.2 remains unresolved. The library provisionally interpolates Uv,ue between adjacent columns only in Tables 3 and 5, requires exact values of 0, 0.3, 1.5, 3, 7 or 9 W/(m²·K) in Tables 2 and 4, and never extrapolates. |
| AMB-084 | A [party wall](any-shape.md) has heated rooms on both faces (Annexe III §4.2.2, « leurs deux faces sont en contact avec des locaux chauffés »). Annexe IV §1.3.3 counts as loss surfaces only those towards outdoors, the ground or an unheated room, so the library gives it no area. The interior perimeter P of the slab stays whole, as Formula 242 defines it, and the junctions at the edges of the party wall keep the length and the coefficient that the caller declares. A gap that is open to outdoor air makes it an ordinary exterior wall. |

## Windows, daylight and natural ventilation

| Key | What affects the result |
| --- | --- |
| AMB-027 | The direct luminous efficacy polynomial in §3.1.3.5 takes solar elevation in **degrees** in this implementation. The polynomial omits the unit and §3.1.2 lists radians, but using degrees gives physically plausible beam efficacy, about 107 lm/W at 45°. |
| AMB-011 | For residential lighting, transmitted luminous fluxes determine indoor daylight, then the residential curve gives the lighting factor C2 (§5.10.3.8, equation 785 and Figure 86). The same hour's lighting releases equal convective and radiative heat gains (§7.1.3.7). |
| AMB-026 | The residential manual Venetian blind calculation uses Figure 41 and the 15,000 lux threshold in Table 33, with Table 34 adjustments for Th-D and no second protection. For Th-B and Th-C at 45° blade tilt, linear interpolation between six declared profile samples and retaining the 75° value above 75° are engineering choices (§5.10.3.6.2). |
| AMB-083 | An automatically managed shutter or roller blind keeps the branch of its temperature hysteresis from hour to hour, also when occupancy, season, day or night, or illuminance move it to another cell of the closure matrix, through cells whose two closure ratios are equal, and while wind raises an exterior blind (Eq. 191). §5.9.3.2.8 reads the two ratios x and y « dans une situation donnée », but the axis of Figure 31 carries only the operative temperature at the end of the previous hour, and the text does not say whether a change of situation resets the branch. Between the two limits the ratio is that of the limit the temperature last lay strictly beyond. AMB-086 gives the branch of the first hour. Changing the controller settings discards the branch. |
| AMB-086 | In the first hour of the year no earlier temperature exists for an automatic shutter or roller blind (§5.9.3.2.8, Figure 31). The room counts as cool, and keeps doing so until it gets warmer than the upper limit. The text is silent. It matters only while the temperature has not yet left the band between the two limits. |
| AMB-087 | In Th-D an automatic control keeps its own matrix, Figure 44, also after a hot day of the adaptive period (§5.9.3.6, Eqs. 202–204, Table 34). Table 34 names manual ratios only, and p. 216 says that only the values Rprot0 change. It therefore changes the share that people operate, with the values for Type_GPM ≠ 3, since an automatic control has type 1: at least 70 % by day, at most 70 % at night for a shutter and 50 % for a roller blind. **This weighs on the DH.** No group has a cooling season in Th-D here, so Figure 44 is read in its rows for winter and between seasons: never more than 50 % closed by day, and 100 % closed at night, which leaves little fresh air. A house then gets a higher DH with automatic shutters than with manual ones. No official answer is known. |
| AMB-085 | A long obstacle [in front of a side](any-shape.md) could be the distant vertical plane of Annexe III Eq. 22 or a horizon by sectors (§3.2.3.14). The library writes the second: in each of the 36 sectors the horizon stands at the angle of Eq. 22 for the middle of that sector, seen from the middle of the wall of a level or of the window. Both remove the same direct sun and neither changes the diffuse light, and only the second also exists for trees that lose their leaves. The roof and the thermal bridges get no such mask, so they receive slightly more sun. |
| AMB-023 | Each openable exterior bay's opening coefficient is zero when unoccupied and 0.3 during occupied heating-only hours (Table 42, equation 240). In other occupied hours, the bay's noise class gives 1 for BR1, or for BR2/BR3 gives 0.7 by day (legal start hours 07–21) and 0.3 overnight. |
| AMB-025 | Declare the maximum opening fraction over the **whole bay**, including fixed portions, with zero for a fixed bay (Table 35, equation 238). Table 44's conventional values require a known opening type and, where relevant, its maximum angle. |
| AMB-031 | For wind-driven cross-ventilation, only openings inclined at least 60° from horizontal enter the orientation sectors. This follows the prose and equation 252 in §5.13.3.2.6, which treat shallower roof openings as leeward, despite the reversed inequality in algorithm 253. |
