# Problems in the official text: Slats and projecting shades, sunlight and daylight

Sheets: Th-Bat rules. [Errors](#errors): 2, [Contradictions](#contradictions): 8, [Gaps](#gaps): 14, [Unclear wording](#unclear-wording): 17.

[All chapters](../ISSUES.md), with what the kinds mean and how far to trust this list. Written by `tools/issues.py`: change the component, not this file.

## Errors

### Which angle turns the light of the sun into light on the slats?

[Daylight through a window behind fixed slats](../components/fixed-slats-and-daylight.yaml), `angle-in-formula-219` · Formula 219, p. 224, against Formula 218 on the same page and Formula 204, p. 210

- `angle-of-the-light` **(chosen)**: The angle ω between the light and the line straight out of the wall, as in the part on sunlight.
- `orientation-of-the-window`: The printed θ, which is the orientation of the window.

Status: Pages 210 and 224 settle it.

### Does an open cloth that stands straight out let in less direct light than an opaque sheet, as the table prints?

[Daylight through a window below a projecting shade](../components/projecting-shade-and-daylight.yaml), `open-cloth-that-darkens` · Table 46, p. 222, the last column for βpp = 90°

- `as-printed` **(chosen)**: Yes. The printed values count.
- `no-less-than-the-closed-cloth`: No. Where the value for the open cloth is below that for the closed one, the latter holds.

Status: No official answer known.

## Contradictions

### Which factors do the slats of Figure 115 have, those of the formulas or those that the rules print for them?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `typical-slats` · Table 38, p. 212, against Formulas 208 and 209, p. 211

- `printed-results` **(chosen)**: Those of Table 38.
- `by-the-formulas`: Those of the formulas, with the transmissions of Table 37. The caller gives own for slats, and the weather.

Status: No official answer known. The two differ by one step of 0.05 for diffuse sunlight.

### The shares of direct, sky and ground sunlight should make up the whole. For some windows they do not. Are they corrected?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `shares-that-do-not-add-up` · Table 36, p. 211, with Table 28, p. 203

- `as-printed` **(chosen)**: No. Each is used as printed.
- `made-to-fit`: Yes. The rules do not say which of them is wrong, so this is not calculated here.

Status: No official answer known. The effect is small.

### From which tables does the effect of the reveal come?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `which-reveal-tables` · The last sentence of p. 211, « à partir du Tableau 44 et du Tableau 45 », against Tables 29 and 30, pp. 205 and 206

- `tables-29-and-30` **(chosen)**: From Tables 29 and 30, those for sunlight.
- `tables-44-and-45`: From Tables 44 and 45, as printed. They are for light and need the thickness of the wall. Not calculated here.

Status: Table 38 and Formula 209 settle it.

### Is the tilt α of the slats measured from the window or from the horizontal?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `angle-of-the-slats` · The definition on p. 65 against Figure 114, p. 209

- `from-the-horizontal` **(chosen)**: From the horizontal, as the figure draws it. Slats that lie flat have 0°.
- `from-the-window`: From the plane of the glass, as the definition says. Slats that lie flat have 90°.

Status: No official answer known. No formula here uses the angle.

### Between no shade and one half as long as the window is high, from which value does the straight line start?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `no-shade-row` · Table 31, p. 207, the rows for length 0, against Table 29, p. 205

- `own-row` **(chosen)**: From the row for length 0 of Table 31.
- `reveal-table`: From Table 29, for a window with a reveal alone. Not calculated here.

Status: No official answer known. Without effect from a length of one half on.

### Is an opaque shade that stands straight out from the wall an overhang of Annexe III, or a projecting shade?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `opaque-horizontal-shade` · p. 205, « débords latéraux et/ou surplombs », against the columns τ = 0, βpp = 90° of Tables 31 and 32

- `as-an-overhang` **(chosen)**: An overhang, if the window is vertical. It goes to shading-by-masks, hour by hour, and this component is not used.
- `as-a-projecting-shade`: A projecting shade. This component gives its factor, and it is no mask.

Status: No official answer known.

### Which light factors do the slats of Figure 124 have, those of the formulas or those that the rules print for them?

[Daylight through a window behind fixed slats](../components/fixed-slats-and-daylight.yaml), `typical-slats` · Table 51, p. 226, against Formulas 223 and 224, p. 225

- `printed-results` **(chosen)**: Those of Table 51.
- `by-the-formulas`: Those of the formulas, with the transmissions of Table 50. The caller gives own for slats, and the weather.

Status: No official answer known. The two differ by up to 0.10 for diffuse light.

### Are the transmissions for light calculated with the reflection of light or of sunlight by the slats?

[Daylight through a window behind fixed slats](../components/fixed-slats-and-daylight.yaml), `which-reflection` · The text below Table 48, p. 224, « caractéristiques de réflexion énergétique »

- `light` **(chosen)**: Of light. The caller gives transmissions for light.
- `sunlight`: Of sunlight, as printed. The transmissions are then those of fixed-slats-and-sunlight.

Status: No official answer known. No formula here uses the reflection.

## Gaps

### Is a number exactly between two steps, such as 0.225, rounded up or down?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `half-way` · p. 209, the examples of rounding

- `up` **(chosen)**: Up.
- `down`: Down.

Status: No official answer known.

### What holds for slats that stand upright, that let light through or have holes, or that are thick?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `other-slats` · p. 209, with Figure 114

- `not-covered` **(chosen)**: The method is not for them. The rules have no value.
- `same-method`: The same method, with transmissions for these slats. The caller supplies them.

Status: Page 209 for thick slats. For the others, no official answer known.

### Which factor has a material whose transmission and openness lie between the three that the tables have?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `between-the-cloths` · Tables 31 and 32, pp. 207 and 208, with p. 203

- `plane` **(chosen)**: The one straight surface through the three printed values. A cloth that lets 0.1 through, all by its holes, lies halfway between opaque and the open cloth.
- `openness-at-any-transmission`: First between the two cloths by the openness alone, and then between opaque and that by the transmission. The same cloth then counts as half closed.

Status: No official answer known.

### Does the length of the shade change the factor for diffuse sunlight?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `length-in-the-diffuse-table` · Table 33, p. 208, against Table 47, p. 223, and Table 30, p. 206

- `any-length` **(chosen)**: No. Table 33 holds for every shade, also for a very short one.
- `grows-with-the-length`: Yes, up to half the height of the window. Without a shade Table 30 holds, from there on Table 33, and between them a straight line.

Status: No official answer known. It matters most for a short shade.

### Does it matter how far above the window the shade begins?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `distance-above-the-window` · Figure 113, p. 206, with Formula 202 and Tables 31 to 33

- `no-effect` **(chosen)**: No. Only the length, the angle and the material count.
- `lower-effect`: Yes, a shade high above the window shades less. The rules give no value for it, so this is not calculated here.

Status: No official answer known.

### Does it matter how wide the shade is?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `width-of-the-shade` · §3.3.2.3.2, p. 206

- `no-effect` **(chosen)**: No.
- `endless-only`: The tables are for a shade that goes on far beyond both sides of the window. A narrow one has no value.

Status: No official answer known.

### What if the window has a projecting shade and also fins beside it, or an overhang above it?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `fins-and-other-masks` · §3.3.2.3.2, pp. 205 and 206

- `both-in-their-place` **(chosen)**: The shade counts here with the reveal. The fins or the overhang count in shading-by-masks, with their depth from the face of the wall, so without the reveal.
- `masks-only`: The rule for fins and overhangs wins, and every factor here is 1. The shade is then lost.

Status: No official answer known.

### Does a reveal of less than 5 cm count when there is a shade?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `glass-near-the-outer-face` · p. 205, « si dpext < 5 cm », against Tables 31 to 33, pp. 207 and 208

- `by-its-form` **(chosen)**: Yes, as its Ks says.
- `as-flush`: No. The glass counts as flush, so the last column holds.

Status: No official answer known.

### Which transmission and openness has a shade that is made of slats, battens or a grid with gaps?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `shade-of-slats` · The definitions on pp. 65 and 66 and the line on τ and Co, p. 206

- `as-measured` **(chosen)**: Those that a test or calculation by the named standards gives. The rules give no other way. Without such values this component cannot be used for it.
- `share-of-the-gaps`: The share of the area that is open counts as both. The caller gives it.

Status: No official answer known.

### Which printed result for light holds for the typical slats if the wall is thinner than 5 cm and the window very small?

[Daylight through a window behind fixed slats](../components/fixed-slats-and-daylight.yaml), `typical-slats-in-a-thin-wall` · Table 51, p. 226, against « Si e < 5 cm », p. 220

- `last-form` **(chosen)**: That of the last form, K = 5 or more, whatever its K.
- `by-its-form`: That of its K, as for any other wall.

Status: No official answer known. Rare. It concerns windows such as 30 cm by 30 cm in a wall of 4 cm.

### Is a light factor exactly between two steps, such as 0.225, rounded up or down?

[Daylight through a window behind fixed slats](../components/fixed-slats-and-daylight.yaml), `half-way` · p. 223, the examples of rounding

- `up` **(chosen)**: Up.
- `down`: Down.

Status: No official answer known.

### Which light factor has a material whose transmission and openness lie between the three that the table has?

[Daylight through a window below a projecting shade](../components/projecting-shade-and-daylight.yaml), `between-the-cloths` · Table 46, p. 222, with p. 219

- `plane` **(chosen)**: The one straight surface through the three printed values. A cloth that lets 0.1 through, all by its holes, lies halfway between opaque and the open cloth.
- `openness-at-any-transmission`: First between the two cloths by the openness alone, and then between opaque and that by the transmission. The same cloth then counts as half closed.

Status: No official answer known.

### Do the tables hold for a window that is not exactly vertical?

[Daylight through a window below a projecting shade](../components/projecting-shade-and-daylight.yaml), `windows-that-lean` · The heading « Baie verticale avec masque à projection fixe inclinée », p. 221, against p. 206

- `from-60-degrees` **(chosen)**: Yes, from a slope of 60° on, as for the sun. Below 60° there is no value, and it is refused.
- `vertical-only`: No. Only 90° counts. The caller refuses any other window.

Status: No official answer known. A window that is exactly vertical is not concerned.

### Which light factor holds below a shade if the wall is thinner than 5 cm?

[Daylight through a window below a projecting shade](../components/projecting-shade-and-daylight.yaml), `very-thin-wall` · p. 220, « Si e < 5 cm », against Tables 46 and 47, pp. 222 and 223

- `by-its-form` **(chosen)**: That of its K, as for any other wall. For all but very small windows that is the last form in the tables.
- `last-form`: That of the last form in the tables, whatever its K.
- `no-reveal`: One without any effect of the wall. The tables have no such value, so this is not calculated here.

Status: No official answer known. Rare, for few walls are so thin.

## Unclear wording

### Is a value between two printed results of Table 38 rounded to 0.05 too?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `between-the-printed-results` · p. 209, the sentence on rounding, with Table 38, p. 212

- `rounded` **(chosen)**: Yes, like every factor for slats.
- `not-rounded`: No. It stays as the straight line gives it.

Status: No official answer known. The two differ by 0.025 at most.

### Do the printed results also hold for slats of another size with the same proportions?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `which-slats-are-typical` · Figure 115, p. 212, with p. 209

- `same-proportions` **(chosen)**: Yes, if the distance is twice the width, the tilt is 45°, the slats reflect 0.4 and the thickness is one fifteenth of the width.
- `same-size`: No. Only for slats 15 cm wide, 1 cm thick and 30 cm apart.

Status: Page 209 settles it.

### Does the factor for diffuse sunlight behind the slats depend on the conditions?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `diffuse-factor-and-the-conditions` · Formulas 208 and 209, p. 211, against Table 36 on the same page

- `by-the-conditions` **(chosen)**: Yes. Conditions E have their own shares of sky and ground.
- `one-for-all`: No. The shares for conditions C hold for E too.

Status: Page 211 settles it.

### Which numbers are rounded to 0.05?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `what-is-rounded` · p. 209, the sentence on rounding

- `the-results` **(chosen)**: The two factors of reveal and slats together, at the end.
- `each-factor`: The factors of the slats alone too, before they are multiplied by those of the reveal. This first rounding sends a half up and has no `marge`, also with the option down of half-way.

Status: No official answer known.

### Do conditions E use the same year of weather as conditions C?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `weather-of-the-summer` · p. 210, with Table 35, p. 211

- `same-year` **(chosen)**: Yes, the hours of June to August of the ordinary year of zone H2b.
- `summer-comfort-weather`: No. They use the weather of the summer comfort calculation, with its hot spell. The caller gives it.

Status: Page 210 says it, without speaking of a second set of data.

### Which height has the sun in the plane across the slats when it stands behind the wall or exactly beside it?

[Sunlight through a window behind fixed slats](../components/fixed-slats-and-sunlight.yaml), `sun-behind-the-wall` · Formula 205, p. 210

- `ninety-degrees` **(chosen)**: 90°, where the slats let nothing through.
- `as-the-formula-gives`: That of the formula, below 0 behind the wall and without a value beside it.

Status: Formula 204 settles it.

### What holds between two lengths, angles, forms or orientations of the tables?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `between-the-values` · §3.3.2.3, p. 203

- `straight-line` **(chosen)**: A straight line, for each of them.
- `nearest-value`: The nearest printed value, for the length, the angle of the shade, the form and the orientation. Halfway, the next one. The slope of the window in Table 28 keeps its straight line.

Status: Page 203 settles it.

### Which factor has a shade that is longer than the window is high, that lets more than 0.2 through, or that hangs lower than 45° or points above 90°?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `beyond-the-tables` · §3.3.2.3, p. 203, with Tables 31 to 33, pp. 207 and 208

- `end-of-the-table` **(chosen)**: That of the last printed value, for each of the four.
- `refused`: None. The tables do not serve such a shade.

Status: Page 203 settles it.

### Is the correction for the reveal of the window (Tables 29 and 30) multiplied with that for the shade?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `reveal-and-shade` · Tables 31 to 33, pp. 207 and 208, against Tables 29 and 30, pp. 205 and 206

- `in-the-tables` **(chosen)**: No. The tables for a shade hold the reveal already.
- `multiplied`: Yes. The caller multiplies the two.

Status: The tables settle it.

### Is the shade also described as a near mask in the hourly calculation of Annexe III?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `near-masks-too` · §3.3.3.2.2, p. 219, and §3.3.2.3.2, p. 205, with Annexe III, §3.2.1, p. 34

- `here-only` **(chosen)**: No. It counts here, and the hourly calculation knows nothing of it.
- `both`: Yes, in both. The shade would then count twice.

Status: Pages 205 and 219 settle it.

### Which of the two sets of conditions C holds for a window, C-clim or C-ch?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `which-conditions-c` · The list of conditions, p. 70, with Tables 31 and 32

- `by-the-rooms` **(chosen)**: C-clim if the rooms are cooled, and C-ch if they are not. The same in both calculations that use conditions C.
- `by-the-calculation`: C-clim for the needs of every building, because they also count the cold that is missing, and by the rooms for the energy use only.

Status: Page 70 settles it for the energy use. It does not name the needs.

### Does each kind of sunlight get its own factor in the hourly calculation?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `direct-and-diffuse-apart` · The note on p. 197 and Formula 173, p. 198

- `one-factor` **(chosen)**: No, except behind a venetian blind. The two are weighed once, with the shares of Table 28, and the result holds for all sunlight in all hours.
- `apart`: Yes. The direct sunlight of each hour gets one and the diffuse the other. The hourly calculation has one solar factor for an ordinary window, so this is not calculated here.

Status: Pages 197 to 199 settle it.

### Is τ the transmission of sunlight or of visible light?

[Sunlight through a window below a projecting shade](../components/projecting-shade-and-sunlight.yaml), `which-transmission` · p. 206, with the lists of symbols on pp. 69 and 72

- `sunlight` **(chosen)**: Of sunlight here, and of visible light in projecting-shade-and-daylight.
- `visible-light`: Of visible light in both.

Status: Pages 69 and 72 settle it.

### Is a value between two printed results of Table 51 rounded to 0.05 too?

[Daylight through a window behind fixed slats](../components/fixed-slats-and-daylight.yaml), `between-the-printed-results` · p. 223, the sentence on rounding, with Table 51, p. 226

- `rounded` **(chosen)**: Yes, like every factor for slats.
- `not-rounded`: No. It stays as the straight line gives it.

Status: No official answer known. The two differ by 0.025 at most.

### Which numbers for light are rounded to 0.05?

[Daylight through a window behind fixed slats](../components/fixed-slats-and-daylight.yaml), `what-is-rounded` · p. 223, the sentence on rounding

- `the-results` **(chosen)**: The two factors of wall and slats together, at the end.
- `each-factor`: The factors of the slats alone too, before they are multiplied by those of the wall. This first rounding sends a half up and has no `marge`, also with the option down of half-way.

Status: No official answer known.

### What holds between two lengths, angles, forms or orientations of the tables for light?

[Daylight through a window below a projecting shade](../components/projecting-shade-and-daylight.yaml), `between-the-values` · §3.3.3.2, p. 219

- `straight-line` **(chosen)**: A straight line, for each of them.
- `nearest-value`: The nearest printed value, for the length, the angle of the shade, the form and the orientation. Halfway, the next one. The slope of the window in Table 43 keeps its straight line.

Status: Page 219 settles it.

### Which light factor has a shade that is longer than the window is high, that lets more than 0.2 through, or that hangs lower than 45° or points above 90°?

[Daylight through a window below a projecting shade](../components/projecting-shade-and-daylight.yaml), `beyond-the-tables` · §3.3.3.2, p. 219, with Tables 46 and 47, pp. 222 and 223

- `end-of-the-table` **(chosen)**: That of the last printed value, for each of the four.
- `refused`: None. The tables do not serve such a shade.

Status: Page 219 settles it.
