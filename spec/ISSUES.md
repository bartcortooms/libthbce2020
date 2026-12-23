# Problems in the official text

Places where Annexe III, as printed, contradicts itself, leaves something out, or can be read in more than one way. What the specification does there is our choice, not an official answer, unless the status says otherwise.

This file is written by `tools/issues.py` from the `readings` of the components that have a row in [STATUS.md](STATUS.md). Change the component, not this file. The reasons and the formulas of every option are in the component.

| Kind | Meaning | Found |
| --- | --- | --- |
| Errors | Followed as printed, the formulas give a result that cannot be right, such as heat that disappears | 4 |
| Contradictions | Two places in the text disagree | 16 |
| Gaps | The text does not say what to do, or leaves something undefined | 19 |
| Unclear wording | A name or a sign can be misread, and the rest of the text settles it | 5 |

## Errors

### Does the outdoor temperature seen by the windows drive the mass?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `glazing-term-in-the-mass-forcing` · Eq. 366, p. 319, against Eq. 367, p. 319

- `as-printed`: Eq. 366 has no H_ges × theta_es inside its brackets, although Eq. 367 has it.
- `include-it` **(chosen)**: Add H_ges × theta_es inside the brackets, as in Eq. 367.

In 2012: Eq. 506, p. 362, is this formula with the term H_ges × theta_es. It was lost in 2020.

Status: No official answer known for 2020. The previous official text prints the term.

### Does radiant heat that lands on light interior walls stay in the group?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `heat-on-the-light-walls` · Eq. 361, p. 318, and Eqs. 347 and 351, p. 316, against §5.21.1, p. 306

- `as-printed`: Eqs. 347 and 361 carry the windows' share only. The light walls' share of sunlight (Eq. 351) is defined and used nowhere. Their share of the other radiant gains is not even defined. Both heats disappear.
- `give-it-to-the-surface-point` **(chosen)**: Add it to phi_s without any loss.

In 2012: Eqs. 486, 488 and 490, p. 360, give θs the light walls' share of sunlight and of the other radiant gains, without a loss. Only the windows' part is reduced, by the same amount as in Eq. 361.

Status: No official answer known for 2020. The previous official text gives this heat to the surface point.

### How much sunlight reaches the light walls?

[Where the heat gains of a group go](components/group-gains.yaml), `sunlight-on-the-light-walls` · Eq. 351, p. 316, against Eqs. 347 and 348, p. 316

- `after-the-air-share` **(chosen)**: The share f_rld of what is left after the air has taken f_sa, as Eq. 348 does for the mass.
- `of-all-sunlight`: The share f_rld of the whole of F_s1.
- `as-printed`: Nothing. The text defines f_rld and never uses it, so this part of the sunlight disappears. To run the text exactly as printed, take this option for the other radiant heat too.

In 2012: Eq. 486, p. 360, gives θs the heat f_rsd × (1 − f_sa) × F_s1. Eq. 490 defines f_rsd by the formula that Eq. 351 now prints for f_rld.

Status: No official answer known for 2020. The previous official text prints the chosen formula.

### How much of the radiant heat from people, appliances, lighting and systems reaches the light walls?

[Where the heat gains of a group go](components/group-gains.yaml), `other-radiant-heat-on-the-light-walls` · Eqs. 347 to 350, p. 316

- `the-remainder` **(chosen)**: What reaches neither the windows nor the mass.
- `as-printed`: Nothing. The text gives the shares of the windows and of the mass only, and the rest of the heat disappears.

In 2012: Eqs. 486 and 488, p. 360, give θs all the radiant heat that does not reach the mass, less the loss H_ges / h_is through the windows. The light walls' share is included.

Status: No official answer known for 2020. The previous official text gives this heat to the surface point.

## Contradictions

### In which unit does the module enter, and in which does the flow come out?

[Air flow through one air inlet](components/air-inlets.yaml), `unit-of-the-module` · Above Eq. 141, p. 147, and Table 21, p. 137, against the remark on p. 136

- `cubic-metres-per-hour` **(chosen)**: In m³/h, the unit of Table 21. The factor 10⁻⁴ contains the conversion, and the flow comes out in m³/s.
- `converted-first`: In m³/s, because p. 136 says that the program converts the flows that a user enters.

In 2012: Eq. 250, p. 182, the m³/h of Table 22, p. 173, and the remark on p. 172 are the same.

Status: No official answer known for 2020. The previous official text prints the same.

### May the module and the two pressure thresholds be negative?

[Air flow through one air inlet](components/air-inlets.yaml), `negative-parameters` · Table 21, p. 137, against §5.6.3.2.1, pp. 147–148

- `as-printed`: Table 21 lets M, dP_1 and dP_2 go down to minus infinity.
- `refuse` **(chosen)**: Refuse a negative value.

In 2012: Table 22, p. 173, has the same bounds.

Status: No official answer known for 2020. The previous official text prints the same.

### Which temperature does p_top weight?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `operative-temperature-weight` · Table 52, p. 309, against Eq. 371, p. 319

- `radiant-temperature` **(chosen)**: The radiant temperature, as Eq. 371 prints.
- `surface-temperature`: The surface temperature, as the table describes p_top.

In 2012: Eqs. 496 and 497, p. 361, apply a weight p_top to θs, with p_top = 0.5 × (1 + h_ci/h_rs). That gives the same temperature as Eq. 371 with 0.5. The table kept the old description.

Status: No official answer known.

### Does heat on the light walls lose a part through the windows, as heat on the windows does?

[Where the heat gains of a group go](components/group-gains.yaml), `window-loss-of-the-light-walls` · Eq. 361, p. 318, with Table 52, p. 310

- `no-loss` **(chosen)**: Keep it apart from phi_l. Only the heat on the windows is reduced by Eq. 361.
- `the-loss-of-the-windows`: Add it to phi_l, as Table 52 describes φl. Eq. 361 then reduces all of it by the factor printed for the windows. To treat the emitters alike, take the option the-loss-of-the-windows for them too.
- `a-loss-spread-over-both`: Treat windows and light walls as one surface of area A_tparois − A_mq, and divide by that area in Eq. 361. For all radiant heat but sunlight the result is that of no-loss. Sunlight on the light walls then loses a part, taken off here. It has no value if A_mq = A_tparois.

In 2012: Eqs. 486, 488 and 490, p. 360, take a loss H_ges / h_is off the other radiant heat only. Its size does not grow with the light walls. Sunlight loses nothing.

Status: No official answer known for 2020. The previous official text gives the results of the chosen option.

### Is the heat from the lighting a power or an energy?

[Where the heat gains of a group go](components/group-gains.yaml), `unit-of-the-lighting-heat` · Table 52, p. 307, against Eqs. 346 to 348, p. 316

- `average-power` **(chosen)**: A power in W, the average over the time step.
- `energy-of-the-step`: An energy in Wh, as Table 52 prints. Divide it by the length of the step before passing it here.

In 2012: The same print. Wh in the table of names (p. 353), added to powers in Eqs. 485 to 487 (p. 360).

Status: Units. It changes no result with a time step of one hour.

### Is the capacity of Table 53 per m² or times m²?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `unit-of-the-heat-capacity` · Head of Table 53, p. 313, against Table 52, p. 308

- `per-square-metre` **(chosen)**: kJ/(m²·K), as Table 52 gives. The head of Table 53 prints kJ.K⁻¹.m².

In 2012: Table 54, p. 353, gives this capacity in kJ/(K·m²).

Status: Units. No official answer known for 2020. The previous official text prints this one.

### Is the heat due to the cold sky negative, or a positive loss?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `sign-of-the-cold-sky` · Eqs. 343 and 345, p. 316, against Eq. 17, p. 41

- `signed` **(chosen)**: Negative when it cools the group. The printed plus signs then hold.
- `positive-loss`: Table 52 names cold radiation, which could be a positive loss. The plus signs before it would have to be minus signs.

In 2012: Eqs. 479 and 481, p. 359, add the same terms, and Eq. 11, p. 49, gives the exchange with the sky the same sign as Eq. 17.

Status: No official answer known for 2020. The previous official text prints the same formulas.

### Which flows of air does the sum over j take?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `which-flows` · Eqs. 334 to 336, p. 315, and Table 52, pp. 307 and 310, against §5.6.3.8 and Eqs. 173 and 174, pp. 159–160

- `every-entering-flow` **(chosen)**: All air that enters, also what a ventilation system blows in. No air that leaves.

In 2012: Table 54, pp. 352 and 354, has the same two descriptions, and p. 194 lists the same entering flows as p. 159 here. Eq. 285, p. 195, leaves out the same flows for the hall.

Status: Read in another sheet of the same text (5.6). No official answer known for 2020. The previous official text prints the same.

### At which temperature does air enter that has first passed through a buffer space?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `air-from-a-buffer-space` · Table 52, p. 307, and the remark on p. 315, against §5.6.3.8, p. 159

- `buffer-temperature` **(chosen)**: At that of the buffer space. Give this air as a flow of its own, with the outdoor humidity.
- `outdoor-temperature`: At that of outdoors, like all air through the envelope. The caller then gives theta_e for this flow. No formula changes.

In 2012: Table 54, p. 352, the remark on p. 358 and the list on p. 194 print the same, with the same conflict.

Status: No official answer known for 2020. The previous official text has the same conflict.

### Can A_mq_surf be 0, as the lower bound in Table 52 allows?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `no-heavy-surface` · Table 52, p. 308, against Eqs. 326 and 339, pp. 314–315

- `refuse` **(chosen)**: No. H_gmqs would be 0, and Eqs. 326 (its second line) and 339 divide by it.

In 2012: Against us, Table 54, p. 353, also allows 0. Eqs. 475 and 477, pp. 358–359, then divide by zero as here.

Status: No official answer known for 2020. The previous official text has the same contradiction.

### Is the solar factor of a bridge in metres or per metre?

[Thermal bridges of a group](components/thermal-bridges.yaml), `unit-of-the-solar-factor` · Table 50, pp. 299–300, against Eq. 300, p. 301

- `per-metre`: Table 50 gives m⁻¹ for the three solar factors. Eq. 300 would then give W/m² and not W, so this option cannot be calculated here.
- `metre` **(chosen)**: The factor is in metres, a width that receives the sun. The number is used as it is.

In 2012: Table 52, pp. 344–345, prints the same m⁻¹, and Eq. 459, p. 346, the same product. It does not help.

Status: Confirmed by the ministry's Th-Bat rules of 29 April 2026, p. 286 (SHA-256 d026d48c8579f2c6dd278255c5a01939ef9239984e6f85ee3ce52ef7a71af915).

### Does f_ce = 1 mean conditions c or conditions e?

[Thermal bridges of a group](components/thermal-bridges.yaml), `direction-of-the-interpolation` · Eq. 303, p. 301, against Table 50, p. 300

- `as-the-equation` **(chosen)**: Eq. 303 multiplies the factor of conditions c by f_ce, so 1 means conditions c.
- `as-the-table`: Table 50 describes 0 as conditions c and 1 as conditions e.

In 2012: Eq. 460, p. 346, has no f_ce. It gives the factor of conditions c to Cep, as Eq. 303 does in Th-C.

Status: No official answer known for 2020. The previous official text agrees with the chosen option for Cep.

### In Th-D, does the factor of conditions e apply all the time or only in the adaptive comfort period?

[Thermal bridges of a group](components/thermal-bridges.yaml), `what-selects-the-solar-factor` · Eq. 302, p. 301, against Table 50, p. 299

- `adaptive-period` **(chosen)**: Only on days in the adaptive comfort period, as Eq. 302 prints.
- `kind-of-calculation`: Table 50 has a parameter Type_calcul (0 for Cep, 1 for Tic) and calls the two factors those for Cep and for Tic. Taking Tic for the summer comfort calculation, conditions e would hold throughout Th-D.

In 2012: Eq. 460, p. 346, selects the factor by Type_calcul: c for Cep, e for Tic. That is the other option. The 2020 text replaced this equation by Eqs. 301 to 303 and kept the parameter in its table.

Status: No official answer known for 2020. The previous official text prints the other option, in an equation that 2020 replaced.

### What does Eq. 305 define?

[Thermal bridges of a group](components/thermal-bridges.yaml), `name-of-the-second-conductance` · Eqs. 304 and 305, p. 301, against Table 50, p. 299

- `as-printed`: Both equations define HTh,l, and Eq. 305 is the value to use when there is no buffer space. HTh_set,l has no formula then, and HTh,l keeps its value because b_therm is 1.
- `replaces-eq-304`: Taken one after the other, Eq. 305 replaces Eq. 304 for every bridge. b_therm then has no effect.
- `another-quantity` **(chosen)**: Eq. 305 defines HTh_set,l, the conductance the bridge would have without a buffer space. Eq. 304 always gives HTh,l.

In 2012: Eq. 462, p. 346, prints the same HTh,l under the same sentence. The sheet on walls prints HTH_set,k there (Eq. 455, p. 338).

Status: No official answer known. Only replaces-eq-304 changes HTh,l and its total, for a bridge behind a buffer space.

### Is Q_er positive when the bridge loses heat to the sky?

[Thermal bridges of a group](components/thermal-bridges.yaml), `sign-of-the-sky-exchange` · Table 50, p. 299, against Eq. 17, p. 41

- `as-eq-17` **(chosen)**: Eq. 17 multiplies by the sky temperature minus the outdoor temperature. A colder sky gives a negative value, and Eq. 306 a negative heat.
- `as-the-table`: Table 50 describes a flux from the outdoor environment towards the sky. That would be positive under a cold sky, and Eq. 306 would need a minus sign.

In 2012: The same prints: the description in Table 52, p. 344, the difference of temperatures in Eq. 11, p. 49, and the sum with plus signs in Eq. 481, p. 359.

Status: No official answer known.

### Does the total length cover every bridge or only the vertical ones?

[Thermal bridges of a group](components/thermal-bridges.yaml), `which-bridges-count-in-the-length` · Eq. 310, p. 305, and Table 51, p. 304, against Table 49, p. 295, and Table 50, p. 299

- `all` **(chosen)**: Every bridge given for the group, as Eq. 310 prints.
- `vertical-only`: Table 49 describes the length of the vertical bridges that lose heat, and gives it in m². Table 50 calls Psi_l that of a vertical bridge. The sheets give no test for "vertical", so this option cannot be calculated here.
- `heat-losing-only`: Tables 49 and 51 both speak of bridges that lose heat. The sheets do not define them, nor say whether a bridge behind a buffer space is one, so this option cannot be calculated here.

In 2012: The same prints: a sum without a condition on p. 350, "vertical" and m² in Table 51, p. 340, and neither in Table 53, p. 349.

Status: No official answer known. The choice changes L_gr_pt only.

## Gaps

### How is a fixed inlet described?

[Air flow through one air inlet](components/air-inlets.yaml), `fixed-inlet` · Under Eq. 141, p. 147, and Eq. 144, p. 148

- `as-printed`: Give dP_1 an infinite value. Eq. 144 then has no value, and infinity is not a number a caller can pass here.
- `named-kind` **(chosen)**: The caller names the kind. A fixed inlet follows the main piece at every positive pressure difference, and has no straight piece.

In 2012: Page 182 prints the same infinite dP_1, and Eq. 253, p. 183, the same formulas.

Status: Algebra. No interpretation needed.

### What is the unit of C and C_prime?

[Air flow through one air inlet](components/air-inlets.yaml), `unit-of-the-coefficients` · Table 21, p. 139

- `as-printed`: The table prints a dash, as for a number without a unit.
- `from-the-formula` **(chosen)**: m³/s per square root of a pascal.

In 2012: Table 22, p. 175, prints the same dash.

Status: Dimensional analysis. No interpretation needed.

### What if regulation does not end at a higher pressure difference than it starts?

[Air flow through one air inlet](components/air-inlets.yaml), `order-of-the-thresholds` · §5.6.3.2.1, p. 148, and Table 21, p. 137, which sets no order

- `as-printed`: The upper piece stands under the heading dP_1 < dP, so it starts at dP_1. No pressure difference lies on the straight piece, and Eq. 144 is not needed. The flow jumps at dP_1 wherever C and C_prime differ. This option cannot be calculated here.
- `refuse` **(chosen)**: Refuse it. dP_1 must be below dP_2.

In 2012: Page 183 prints the same intervals and conditions, and Table 22, p. 173, sets no order.

Status: No official answer known for 2020. The previous official text prints the same.

### What if the flow falls between the thresholds (a < 0)?

[Air flow through one air inlet](components/air-inlets.yaml), `falling-flow` · Under Eq. 145, p. 148

- `evaluate-anyway`: The formulas still give a value. This option cannot be calculated here.
- `refuse` **(chosen)**: Refuse the inlet.

In 2012: Page 183 prints the same condition, also without a consequence.

Status: No official answer known for 2020. The previous official text prints the same.

### What is the mass temperature before the first hour of the year?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `first-hour` · Eq. 365, p. 319, against the notes under Eqs. 353, 354 and 358, pp. 317–318

- `supplied-by-the-caller` **(chosen)**: The component asks for it, because the text gives none.
- `eighteen-degrees`: 18 °C, as the notes give for the daily mean of this temperature and for the two slower masses.

Status: No official answer known.

### What happens in an hour without entering air (H_gei = 0)?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `no-entering-air` · Eqs. 362, 364, 366 and 367, pp. 318–319

- `as-printed`: The formulas divide by H_gei, and by U2 if there are no windows either, and have no value.
- `continuous-form` **(chosen)**: Multiply through by H_gei and by U2. The result is identical when both are positive and has a value at zero.

Status: Algebra. No interpretation needed when H_gei > 0.

### What does Eq. 361 give in a group without windows?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `no-windows` · Eq. 361, p. 318

- `as-printed`: The formula divides by A_baies and has no value.
- `zero` **(chosen)**: No window receives radiant heat (Eqs. 347 and 349 give phi_l = 0), so the result is 0.

Status: Algebra, given Eq. 349.

### Which average of the mass temperature enters case 1?

[Hourly heat balance of a group](components/group-heat-balance.yaml), `mean-mass-temperature` · §5.21.3.14, p. 320

- `half-sum` **(chosen)**: The mean of the previous and the new end temperatures.

In 2012: Eq. 508, p. 362, prints this mean.

Status: Not printed for this mass in 2020. No other reading conserves heat.

### Which share f_rs of the radiant power of the emitters goes to the surface point?

[Where the heat gains of a group go](components/group-gains.yaml), `emitter-share-of-the-surface-point` · Eq. 372, p. 320, and Table 52, p. 309. No formula is printed.

- `net-of-the-window-loss` **(chosen)**: What does not reach the mass, less what the windows lose. The windows' share, reduced as in Eq. 361, plus the light walls' share. The area of the windows cancels out.
- `all-but-the-mass`: Everything that does not reach the mass. Nothing is lost through the windows.
- `windows-only-net`: The windows' share, reduced as in Eq. 361. This is what Eqs. 347 and 361 print for the other radiant gains, so it goes with as-printed in other-radiant-heat-on-the-light-walls. The light walls' share disappears.
- `windows-only`: The windows' share of Eq. 349 without any loss, if f_rs is another name of f_rl,baies. The light walls' share disappears.
- `light-walls-only`: The light walls' share alone, if f_rs is f_rld without the exclusion of the windows. The windows' share disappears.
- `the-loss-of-the-windows`: What does not reach the mass, all of it reduced by the factor of Eq. 361. It treats the emitters as the option of the same name in window-loss-of-the-light-walls treats the other radiant gains.

In 2012: Eq. 488, p. 360, prints f_rs = (A_tgroupe − A_m − H_ges / h_is) / A_tgroupe, which is the chosen formula, with h_is = h_ci + h_rs (Eq. 471, p. 358). Eq. 511, p. 363, applies it to the emitters as Eq. 372 does. The table of names lists f_rs among the internal variables (p. 355), not among the constants (p. 356).

Status: No official answer known for 2020. The previous official text prints the chosen formula.

### What if the heavy walls and the windows together exceed the total interior area?

[Where the heat gains of a group go](components/group-gains.yaml), `heavy-area-above-the-room` · Eqs. 350 to 352, pp. 316–317, with Eqs. 313 and 317, pp. 312–313

- `no-limit` **(chosen)**: Use the formulas as they are. The light walls receive a negative heat, and the mass more than its part.
- `cut-the-light-walls`: Give the light walls nothing and leave the other shares as they are. More heat arrives than enters.
- `cut-at-the-room`: In the shares, limit A_mq to the area that is not window. The light walls then receive nothing.

In 2012: Eqs. 488 to 491, p. 360, have no limit either, and give θs the light walls' share even where it is negative. The highest value allowed for A_m_surf is also infinite (p. 353).

Status: No official answer known for 2020. The previous official text prints no limit.

### Is a mass flow that of dry air or of moist air?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `dry-or-moist-air` · Eqs. 333 to 337, p. 315, and Table 52, p. 307, against pp. 136 and 163

- `dry-air` **(chosen)**: Dry air. The flows are used as they are given.
- `moist-air`: Moist air. Divide each flow by 1 + omega_ma to get the dry air that Eqs. 333 and 337 need.

In 2012: Page 172 also gives mass flows in dry air. Table 54, p. 352, gives the humidity in kg/kg and says no more.

Status: Read in another sheet of the same text (5.6). No official answer known for 2020. The previous official text gives flows in dry air too.

### What if the humidity of outdoor air comes out below zero?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `negative-humidity` · Eqs. 333 to 337, p. 315, with the altitude correction on pp. 31–32 and Table 1, p. 28

- `as-it-comes` **(chosen)**: Use the negative value. The formulas still have a result.
- `limit-to-zero`: Take 0 instead, because air cannot hold less than no water.

In 2012: Page 41 prints the same formula without a limit. Page 39 gives the same bounds for we0, and pp. 41–42 the same altitudes.

Status: No official answer known for 2020. The previous official text has the same gap.

### What are the humidity and temperature of the entering air when none enters?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `no-entering-air` · Eqs. 335, 336 and 338, p. 315

- `as-printed`: The averages divide by a flow of zero and have no value.
- `dry-outdoor-air` **(chosen)**: Take dry air at the outdoor temperature. Eq. 338 then gives the outdoor temperature.

In 2012: Eqs. 469 and 483, pp. 358–359, divide by the same sum of flows. No rule for zero.

Status: A convention without effect on the heat balance.

### What are H_gemq and theta_em when walls and thermal bridges together conduct nothing?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `walls-that-conduct-nothing` · Eq. 339, p. 315, and Eq. 344, p. 316

- `as-printed`: Eq. 339 divides by H_TH_kpt, and Eq. 344 by H_gemq. Neither has a value.
- `continuous-form` **(chosen)**: Multiply Eq. 339 through by both conductances. By Eq. 339 the bracket of Eq. 344 is 1 / H_TH_kpt. The results are identical wherever the printed forms have a value. At zero H_gemq is 0, and theta_em is the outdoor temperature.

In 2012: Eqs. 475 and 480, pp. 358–359, are the same formulas. No rule for zero.

Status: Algebra. No interpretation needed when H_TH_kpt is not 0.

### What is theta_es in a group without windows?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `windows-that-conduct-nothing` · Eq. 342, p. 315

- `as-printed`: The formula divides by H_ges and has no value.
- `outdoor-temperature` **(chosen)**: The outdoor temperature.

In 2012: Eq. 478, p. 359, is the same formula. No rule for zero.

Status: A convention without effect on the heat balance.

### What if walls or windows conduct nothing and still pass heat of the sun or the sky?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `heat-through-what-conducts-nothing` · Eqs. 339, 342 and 344, pp. 315–316, with Eqs. 126 and 127, p. 127

- `refuse` **(chosen)**: The component refuses the hour. This is a limit of the component. The text allows such an hour, but its formulas divide by zero.

In 2012: Eqs. 475, 478 and 480, pp. 358–359, are the same formulas and leave the same gap.

Status: No official answer known for 2020. The previous official text has the same gap.

### What is H_gemq when H_TH_kpt is larger than H_gmqs?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `walls-that-conduct-more-than-the-room-side` · Eq. 339, p. 315

- `as-printed` **(chosen)**: The formula gives a negative conductance, below −H_gmqs. It is used as it is.

In 2012: Eq. 475, p. 358, is the same formula, also without a limit.

Status: No official answer known for 2020. The previous official text prints the same formula.

### What is H_gemq when H_TH_kpt equals H_gmqs?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `walls-that-conduct-as-much-as-the-room-side` · Eq. 339, p. 315

- `refuse` **(chosen)**: The formula divides by zero. The component refuses the case.

In 2012: Eq. 475, p. 358, is the same formula, and says nothing of this case.

Status: No official answer known for 2020. The previous official text has the same gap.

### What are the reduction coefficients of a bridge that leads outdoors?

[Thermal bridges of a group](components/thermal-bridges.yaml), `sky-without-a-buffer` · §5.19.3.2, p. 301

- `as-printed`: The only value printed is 0. Taken for every bridge, no bridge would ever exchange heat with the sky.
- `zero-in-the-detailed-calculation`: The heading limits the paragraph to the detailed calculation, so 0 could hold for every detailed bridge and 1 for the simplified ones. Those are vertical and Eq. 17 gives them no exchange, so the results are those of as-printed.
- `one-without-a-buffer` **(chosen)**: 0 holds for a bridge that leads to a buffer space. Any other bridge has 1.

In 2012: §7.21.3.2, p. 346, prints the same value 0 and the same sentence, and nothing for a bridge without a buffer space. For windows, Eq. 399, p. 306, writes both cases as in 2020.

Status: No official answer known.

## Unclear wording

### Is the hyphen in front of the unnumbered formula a minus sign?

[Air flow through one air inlet](components/air-inlets.yaml), `hyphen-before-the-upper-piece` · Above Eq. 143, p. 148

- `list-dash` **(chosen)**: It belongs to the layout, like the one alone in the margin above it.
- `minus-sign`: It changes the sign of the flow.

In 2012: Eq. 251, p. 183, prints the same hyphen, set apart from the formula, with its number in the margin. The curve (Figure 14, p. 182) is positive there too.

Status: No official answer known for 2020. The previous official text prints the same.

### Which area does Eq. 317 multiply?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `area-of-the-heavy-surface` · Eq. 317, p. 313, against Eqs. 313 and 320, pp. 312–313, and Table 52, p. 308

- `useful-area` **(chosen)**: The useful area of the group, A_gr, as in Eqs. 313 and 320.
- `reference-area`: The reference area SREFgr that Table 52 lists. The component has no such input, so this option is not calculated here.

In 2012: Eq. 474, p. 358, prints Agr in this formula, and Table 54, p. 353, calls it the useful area of the group.

Status: No official answer known for 2020. The previous official text prints this area.

### Are Qma and meq in Eqs. 335 and 336 the same as qma and qm,eq in Eq. 334?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `mass-or-mass-flow` · Eqs. 334 to 336, p. 315, and Table 52, pp. 307 and 310

- `the-same-flows` **(chosen)**: Yes, all in kg/s. The component writes q_ma and q_m_eq everywhere.

In 2012: Eqs. 467 to 469, p. 358, and 483, p. 359, use only Qma and meq, both in kg/s (Table 54, pp. 352 and 354).

Status: No official answer known for 2020. The previous official text has one name for each.

### Which temperature is θei in Eqs. 342 and 344?

[Exchanges of a group with the outdoors and inside itself](components/group-exchanges.yaml), `outdoor-temperature-symbol` · Eqs. 342 and 344, pp. 315–316, and Figure 65, p. 306

- `outdoor-air` **(chosen)**: The temperature of the outdoor air.
- `entering-air`: The equivalent temperature of the entering air, because Figure 65 writes θei where the air enters.

In 2012: Eqs. 478 and 480, p. 359, print the same θei, and the table of that sheet does not define it either. Another sheet does, as the temperature of the outdoor air (Table 44, p. 312). Figure 61, p. 351, writes θeieq where the air enters, not θei.

Status: No official answer known for 2020. The previous official text uses θei for outdoor air.

### Does "*l" after a name multiply by the length?

[Thermal bridges of a group](components/thermal-bridges.yaml), `star-before-the-index` · Eq. 299, p. 301, and Eq. 306, p. 302, against Table 50, p. 299

- `part-of-the-name` **(chosen)**: The star belongs to the name and l is the index of the bridge, although it is printed on the line.
- `product-with-the-length`: Drp *l is Drp × l. This gives I_sr,l the unit W/m that Table 50 prints. Eq. 300 would then contain the length twice, and Eq. 306 would give W·m. The option cannot be calculated here, because its units do not close.

In 2012: Eqs. 458 and 463, pp. 346–347, print the star as a superscript with l on the line after it, and Table 52, p. 344, has the same names. It does not help.

Status: No official answer known.
