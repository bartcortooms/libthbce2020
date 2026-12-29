# Problems in the official text: Solar panels and inverters

Sheets: 12.1 to 12.4. [Errors](#errors): 1, [Gaps](#gaps): 6, [Unclear wording](#unclear-wording): 11.

[All chapters](../ISSUES.md), with what the kinds mean and how far to trust this list. Written by `tools/issues.py`: change the component, not this file.

## Errors

### Does the −1 in Fopt belong to the denominator?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `reflection-at-the-glass` · The definition of Fopt(x), p. 1351

- `as-printed`: Yes. The fraction bar covers cos(…) − 1.
- `beside-the-fraction` **(chosen)**: No. Fopt is 1 − 0.05 × (1 / cos(…) − 1).

In 2012: Page 1137 prints 1/cos(…) on one line with the −1 after it, inside the outer bracket. That is the chosen formula.

Status: No official answer known for 2020. The previous official text prints the chosen formula.

## Gaps

### Can the peak power be certified while μ or the NOCT is only declared?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `one-way-for-all-three` · The four ways on p. 1349

- `each-its-own`: Yes. Each of the three has its own way. No formula changes. The caller gives each its own word.
- `together` **(chosen)**: No. One way holds for all three, that of the value with the weakest support. No formula changes. The caller gives the same word three times.

In 2012: Page 1136 prints the same list, without the factor for Pc in the last way.

Status: No official answer known. If the three values have the same support, both options give the same results.

### Do the limits of Table 327 for μ and the NOCT hold for the values entered, or after the factors 1.10 and 1.20?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `limits-of-the-maker-data` · Table 327, p. 1347, and the ways on p. 1349

- `as-entered` **(chosen)**: For the values entered. After the factor μ can reach 0.0072 and the NOCT 108 °C.
- `after-the-factor`: For the values of the calculation too. They are cut down to the limits.

In 2012: Page 1134 prints the same limits, and p. 1136 the same factors.

Status: No official answer known.

### What is the power when μ × (Tm − 25) is above 1?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `very-hot-panels` · Eq. 2372, p. 1350

- `as-printed` **(chosen)**: Negative. The panels would take electricity.
- `nothing`: Zero.

In 2012: Page 1137 prints the same factor without a limit.

Status: No official answer known.

### Are the loads of a measured curve the power taken in or the power given, divided by the nominal power?

[Power of solar panels after the inverter](../components/solar-inverter.yaml), `load-of-the-curve` · Xi in the third case of ηOND, p. 1354, against Eq. 2374, p. 1354

- `power-taken-in` **(chosen)**: The power taken in, as in Eq. 2374.
- `power-given`: The power given to the grid. A load of 0.5 at an efficiency of 0.96 then belongs to 0.52 in Eq. 2374. The points would have to be moved first, and the loads that the text asks for would no longer be there, so this option cannot be calculated here.

In 2012: Page 1140 prints the same.

Status: No official answer known.

### What if panels with two slopes or of two kinds share one inverter?

[Power of solar panels after the inverter](../components/solar-inverter.yaml), `different-panels-on-one-inverter` · Page 1343, and Figure 212, p. 1342

- `an-inverter-each` **(chosen)**: Each set has a calculation of its own, with an inverter. The text does not say how to divide the nominal power of the real one between them. A share in proportion to N × Pc keeps the load of the inverter right when all sets get the same sun.
- `one-load`: The inverter gets the sum of the powers. Give that sum as P_PV, and as its nominal power by default the sum of 0.8 × N × Pc. The formulas stay as they are.

In 2012: Page 1130 prints the sentence of p. 1343 in the same words.

Status: No official answer known. Without different panels on one inverter the two are the same.

### Is Pc in the default 0.8 × N × Pc the peak power as entered, or the lower one for the calculation?

[Power of solar panels after the inverter](../components/solar-inverter.yaml), `peak-power-in-the-default` · The default of PAC NOM, p. 1354, and the four ways on p. 1349

- `for-the-calculation` **(chosen)**: The lower one, after the factor 0.9 or 0.8. It is the result Pc of solar-panels.
- `as-entered`: The one that was entered. Give Pc_saisie of solar-panels in the place of Pc. The formulas stay as they are.

In 2012: Page 1140 prints the same sentence.

Status: No official answer known.

## Unclear wording

### Is "Max(0,1 + Γ.Ln(…))" the larger of 0 and 1 + Γ × ln(…), or 0.1 + Γ × ln(…)?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `zero-comma-one` · Eq. 2372, p. 1350

- `larger-of-two` **(chosen)**: The larger of 0 and 1 + Γ × ln(…). The comma separates the two.
- `one-tenth`: The comma is a decimal comma. The maximum then has only one argument.

In 2012: Page 1137 prints a space on both sides of the comma, so it separates 0 and 1.

Status: Settled by the definition of the peak power in Table 327. The previous official text prints the comma as a separator.

### Is "110⁻⁴" in the logarithm 110 to the power −4, or 1 × 10⁻⁴?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `least-irradiance` · Eq. 2372, p. 1350

- `one-times-ten`: 1 × 10⁻⁴ W/m², as if a multiplication sign were missing. It changes no power.
- `as-printed` **(chosen)**: 110⁻⁴, about 7 × 10⁻⁹ W/m².

In 2012: Page 1137 prints 110⁻⁴ too.

Status: No answer is needed, because the result is the same.

### Is Pc in Eq. 2366 the peak power as entered, or the lower one for the calculation?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `peak-power-in-the-efficiency` · Eq. 2366, p. 1350, and the four ways on p. 1349

- `for-the-calculation` **(chosen)**: The lower one, after the factor 0.9 or 0.8.
- `as-entered`: The one that was entered. The panel then stays a little cooler, because more of the sunlight leaves it as electricity.

In 2012: Pages 1136 and 1137 print the same ways and the same formula, with the same doubt.

Status: Pages 1349 and 1350 settle it.

### Is S the area of one panel, or of all the panels?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `area-of-one-panel` · S in Table 327, p. 1348, and Eq. 2366, p. 1350

- `one-panel` **(chosen)**: Of one panel.
- `all-panels`: Of all the panels. The efficiency in the test is then N times too small if Pc is that of one panel.

In 2012: Page 1134 prints the same words.

Status: Settled by Table 327.

### Is the difference of −13 °C that of the sky from the air, or of the air from the sky?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `direction-of-the-sky-difference` · ΔTc,r in Table 327, p. 1347, and Eq. 2367, p. 1350

- `sky-less-air` **(chosen)**: The sky is 13 °C colder than the air in the test.
- `air-less-sky`: The sky is 13 °C warmer than the air in the test. That is the printed value with the words of the table in their order.

In 2012: Eq. 1764 (p. 1136) gives the temperature of the panel without the sky, so it has no such value.

Status: Settled by Eq. 2367.

### Do the factors 1.10 and 1.20 multiply the NOCT in °C, or its rise above the 20 °C of the test?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `factor-on-the-noct` · The four ways on p. 1349

- `number-in-celsius` **(chosen)**: The number in °C. A declared 50 °C becomes 60 °C.
- `rise-above-the-air`: The rise. A declared 50 °C becomes 56 °C.

In 2012: Page 1136 prints the same factors in the same place.

Status: Settled by the print of p. 1349.

### Is the default for μ and the NOCT 1.20 times the least value, or the least value itself?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `default-above-the-minimum` · The last way on p. 1349, and μ_util_min and NOCT_util_min in Table 327, p. 1348

- `one-and-a-fifth` **(chosen)**: 1.20 times the least value. The NOCT is 48 °C, and μ is 0.0051 for monocrystalline panels.
- `least-value`: The least value, which is the lower limit for a declared value.

In 2012: Page 1136 prints the same.

Status: Settled by the print of p. 1349.

### May the user give a Γ of his own?

[Power of a set of solar panels before the inverter](../components/solar-panels.yaml), `own-correction-for-weak-light` · Γ in Table 327, p. 1347, against Table 329, p. 1350

- `from-the-table` **(chosen)**: No. Table 329 gives it for each technology.
- `own-value`: Yes, any value from 0 up. This component has no input for it, so this option cannot be calculated here.

In 2012: Page 1135 prints the same table. Page 1134 gives Γ no limits.

Status: Page 1350 settles it by convention, and Table 327 sends the reader to Table 329.

### Does an inverter with too much power switch off, or does it go on at its limit?

[Power of solar panels after the inverter](../components/solar-inverter.yaml), `off-or-limited` · LIM in Table 330, p. 1353, and its definition on p. 1354

- `False`: It switches off. LIM is 0 and the hour gives nothing.
- `limited`: It takes 1.15 times its nominal power and leaves the rest.

In 2012: Pages 1139 and 1140 print the same words and values.

Status: Settled by the values of p. 1354.

### What is the efficiency at a load above the last point of the curve?

[Power of solar panels after the inverter](../components/solar-inverter.yaml), `beyond-the-last-point` · The three cases of ηOND, p. 1354

- `line-extended` **(chosen)**: The last line goes on.
- `last-value`: It stays at the value of the last point.

In 2012: Page 1140 prints the same words.

Status: Settled by p. 1354.

### What if equal panels in one plane have several inverters?

[Power of solar panels after the inverter](../components/solar-inverter.yaml), `one-set-on-several-inverters` · The introductions of 12.1, p. 1340, and Figure 212, p. 1342

- `panels-of-each-inverter` **(chosen)**: Each inverter has a calculation of its own, with N the number of panels on it.
- `one-large-inverter`: All the panels with one inverter that has the nominal power of all together. The formulas stay as they are. The result is the same if the inverters are equal and have equally many panels.

Status: Settled by p. 1340.
