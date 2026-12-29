# Problems in the official text: Unheated spaces and verandas

Sheets: Th-Bat rules. [Errors](#errors): 1, [Contradictions](#contradictions): 7, [Gaps](#gaps): 37, [Unclear wording](#unclear-wording): 11.

[All chapters](../ISSUES.md), with what the kinds mean and how far to trust this list. Written by `tools/issues.py`: change the component, not this file.

## Errors

### What is subtracted when the profile has a panel on both sides, as a rafter between two panes does?

[Heat through a frame profile of a veranda](../components/veranda-profile-bridge.yaml), `second-panel` · Formula 154, p. 182, with the paragraph below Formula 153, p. 181

- `first-only`: Only the heat through the first panel, as printed.
- `both` **(chosen)**: The heat through both panels.

Status: No official answer known.

## Contradictions

### Is the heat capacity of air 0.33 or 0.34 Wh/(m³K)?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `heat-capacity-of-air` · Formula 6 against the line below Formula 7, p. 21

- `as-printed` **(chosen)**: 0.33 for a flow in Formula 6, and 0.34 for the flow per m² that gives UV,ue.
- `always-0.34`: 0.34 in both places.
- `always-0.33`: 0.33 in both places. Here this is the same as the first option. unheated-space-factor-default would change.

Status: No official answer known.

### Is a space heated to exactly 12 °C an unheated space?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `exactly-12-degrees` · Definition of "espace chauffé", p. 7, against Annexe III, p. 118

- `unheated` **(chosen)**: Yes. A heated space is heated to more than 12 °C.
- `heated`: No. An unheated space is heated to less than 12 °C, or not at all.

Status: Answered by FAQ RE2020 004 of the ministry (last changed on 8 October 2026). It differs from Annexe III, p. 118, and does not replace it. Both stand.

### May the resistance Ru of an uninsulated attic or garage replace the factor?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `resistance-instead` · §4.3.1.1.1.4, pp. 239 and 240, with the note on p. 21

- `factor` **(chosen)**: Use the factor. The wall keeps its own transmittance.
- `resistance`: Add Ru to the resistance of the wall, which then faces outdoors with a factor 1. The outer envelope of the space must be uninsulated. It is for an insulated ceiling below an attic that is not in use (Table 58, p. 239), or for a small space beside the building, such as a garage (Formula 230, p. 240). Not calculated here.

Status: Both ways are official. The choice is the project’s.

### Does a veranda have a fixed factor or one for each hour?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `veranda` · Tables 2 to 6, pp. 22 to 26, against Annexe III, p. 118

- `each-hour` **(chosen)**: In the hourly calculation glazed-buffer-space gives its factors, if its outer surface is mostly glass. The default serves only where the rules ask for a fixed factor, as in Formulas 1 to 3.
- `fixed`: It has the factor of the tables all year, as an input of unglazed-buffer-space.

Status: No official answer known.

### Is the beam between a vertical wall and the roof above it, with the same orientation, a corner?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `corner-between-two-slopes` · The definition of the two kinds of node, p. 175, against the first sentence of the section and Figure 92, p. 177

- `corner` **(chosen)**: Yes. Another orientation or another slope is enough.
- `plain`: No. A corner needs another orientation and another slope.

Status: The first sentence of the section and Figure 89 on p. 175 agree with us. No official answer known.

### Is the light through the sheet reduced by 0.85?

[A polycarbonate sheet of a veranda](../components/veranda-polycarbonate.yaml), `correction-of-the-light` · Formula 172, p. 193, against Formula 33, p. 114

- `reduced` **(chosen)**: Yes, in a veranda.
- `not-reduced`: No, as for a sheet alone.

Status: Formula 172 and the note on p. 193 are explicit for verandas. No official answer known on why the two differ.

### May the thermal transmittance that a manufacturer declares replace the drawing?

[A polycarbonate sheet of a veranda](../components/veranda-polycarbonate.yaml), `declared-value` · Formula 157, p. 186, against §3.2.8.1, p. 113

- `drawing` **(chosen)**: No. In a veranda it is calculated from a drawing.
- `declared`: Yes, for a sheet with a CE mark and without hidden joints, turned to a horizontal value for a roof with the table on p. 113. The caller gives phi = U × dT × b_t.

Status: No official answer known.

## Gaps

### When does air from the house count?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `air-from-the-house` · The line on Qiu, p. 21, "généralement nul"

- `zero-unless-known` **(chosen)**: Q_iu is 0, unless the project has a system that blows air from the house into the space.
- `always-zero`: It is 0 in every project. The caller gives 0.

Status: No official answer known.

### Does the door between the house and the garage count, and how?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `door-to-the-house` · §1.5.1, p. 21, with §1.3.3.1, p. 13

- `as-a-wall` **(chosen)**: Yes. Its area times its transmittance is part of H_iu, and it is an opaque wall in the hourly calculation.
- `left-out`: No.

Status: No official answer known.

### Do the losses H_ue and H_iu include thermal bridges?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `thermal-bridges-of-the-space` · Formula 5, p. 21, which does not define them, with the definition of H on p. 8

- `counted` **(chosen)**: Yes, area times transmittance plus length times ψ.
- `left-out`: No, area times transmittance only.

Status: No official answer known.

### How does a wall to another unheated space count, for example between a garage and the attic above it?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `another-unheated-space` · The line on Aue, p. 21, against the line on Due

- `as-outdoors` **(chosen)**: As if the other space were as cold as outdoors. The wall is part of H_ue and of A_ue, and air from there is part of Q_ue.
- `left-out`: Not at all.
- `together`: The temperatures of both spaces follow from one balance. Not calculated here.

Status: No official answer known.

### Does a space with large permanent openings count as outdoors, with a factor 1?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `open-space` · Note 1 of Table 1, p. 13, against §1.5.1, p. 21

- `still-a-space` **(chosen)**: No. It has a factor like any other unheated space.
- `outdoors`: Yes, from 0.005 m² of openings per m³. The factor is then 1.

Status: No official answer known.

### Does the floor of the space on the ground count in its heat loss H_ue and its outer area A_ue?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `floor-on-the-ground` · §1.5.1, p. 21, with Formula 230, p. 240

- `left-out` **(chosen)**: No.
- `counted`: Yes, in both.
- `loss-only`: Its loss counts in H_ue. Its area does not count in A_ue.

Status: No official answer known.

### When may a project take the default instead of the calculation?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `when-allowed` · §1.5.2.1, p. 22, "en absence de toute justification particulière"

- `without-the-losses` **(chosen)**: If it has no calculation of the losses of the space. A known air flow may still replace Table 6.
- `always`: Whenever it likes.

Status: No official answer known.

### When does a side count as insulated if its walls differ?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `insulated-side` · Tables 2 to 5, pp. 22 to 25, with the definition on p. 7

- `every-opaque-wall` **(chosen)**: If each opaque wall of that side has a transmittance of at most 0.5 W/(m²K). Doors and windows do not decide.
- `everything`: If each wall, door and window of that side has a transmittance of at most 0.5 W/(m²K).
- `larger-part`: If more than half of its area has a transmittance of at most 0.5 W/(m²K).
- `on-average`: If the average transmittance of the side, weighted by area, is at most 0.5 W/(m²K).

Status: No official answer known.

### What is the air loss of a space that Table 6 does not name, such as a workshop of a house or the attic of an office?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `space-not-in-table-6` · Table 6, p. 26

- `as-other` **(chosen)**: A space of a house has 3 W/(m²K), as "autres dépendances" of flats and other buildings. An attic of any building has the values for the attic of a house.
- `no-default`: There is none. The flow must be known. Not calculated here.

Status: No official answer known.

### Is the area of an attic that of its floor or that of its roof?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `area-of-an-attic` · The line on Ac, p. 27, "la surface du comble"

- `floor` **(chosen)**: Its floor.
- `roof`: The slopes of the roof. The caller gives that area.

Status: No official answer known.

### What is the factor for a wall to a building next door?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `building-next-door` · Last row of Table 6, p. 27, "Bâtiments adjacents chauffés par intermittence autres que d'habitation (b = 0,2)"

- `fixed` **(chosen)**: 0.2 if it is heated from time to time and is no dwelling, whatever its losses and whatever stands beside it. A dwelling, or a building that is heated all the time, is a heated space: its wall loses nothing.
- `default-only`: 0.2 only for want of a calculation with Formula 4. The rest is the same.
- `after-the-tertiary-list`: 0.2 only beside an office or another building that is no dwelling.

Status: Answered by FAQ RE2020 218 of the ministry (last changed on 29 January 2026). It does not speak of a dwelling next door.

### How is an attic ventilated whose openings are exactly 0.0003 or 0.003 of its area?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `exact-limits` · Table 6, p. 26

- `the-stronger` **(chosen)**: As in the class above, with more air.
- `the-weaker`: As in the class below.
- `weakly-at-both`: Weakly ventilated at both limits.

Status: No official answer known.

### What is the value between two columns?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `between-the-columns` · Tables 2 and 4, pp. 22 and 24, against the notes under Tables 3 and 5, pp. 23 and 25

- `interpolate` **(chosen)**: Interpolate in all four tables.
- `next-column`: Take the next column to the right, with the larger loss. Tables 3 and 5 are interpolated.
- `next-column-everywhere`: Take the next column to the right in all four tables.
- `no-value`: There is no value in Tables 2 and 4. Use Formula 4. Not calculated here.

Status: No official answer known.

### Is the ratio of the areas interpolated too?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `between-the-rows` · The notes under Tables 3 and 5, pp. 23 and 25

- `steps` **(chosen)**: No. A row holds for its whole range, limit included.
- `interpolate`: Yes, with each value at the upper limit of its row. Not calculated here.

Status: No official answer known.

### What if U_V_ue is above 9 W/(m²K)?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `beyond-the-last-column` · Tables 2 to 5, pp. 22 to 25

- `refuse` **(chosen)**: There is no value. Use Formula 4.
- `last-column`: The value under 9. Not calculated here.
- `extend`: Go on along the line from 7 to 9, which can pass 1. Not calculated here.

Status: No official answer known.

### In which conditions are the solar factors of windows and panes taken, those for the energy use (C) or those for summer (E)?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `conditions-of-the-solar-factor` · The list under Formula 159, p. 188, with note 1 of Tables 14 and 15, p. 74, and pp. 189 and 198

- `summer-behind-a-blind` **(chosen)**: Without a blind those for the energy use, with a blind those for summer, in every calculation.
- `energy-use`: Those for the energy use, with and without a blind.
- `by-calculation`: As the first option, but in the calculation of summer comfort those for summer without a blind too. The component then runs twice.

Status: No official answer known. For blinds the note on p. 74 speaks for all windows and does not name verandas.

### Which factors with blinds has a window or pane that has no blind, in a wall where others have one?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `parts-without-a-blind` · Formulas 159, p. 188, and 170, p. 192

- `as-without-blinds` **(chosen)**: The same as without blinds.
- `no-method`: None. The formulas are only for walls in which every window and pane has a blind.

Status: No official answer known.

### Which factor has a blind with slats, whose effect depends on the height of the sun?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `blinds-with-slats` · The lists on pp. 188 and 192, against Table 15, p. 74

- `declared` **(chosen)**: One value for sun at a right angle, which the project declares.
- `by-the-sun`: A value for each height of the sun and position of the slats.

Status: No official answer known.

### For which slope are the thermal transmittances of windows and panes in a sloping roof taken?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `slope-of-the-wall` · The list under Formula 148, p. 178, with pp. 7, 77 and 91

- `horizontal-below-60-degrees` **(chosen)**: The value for a horizontal position if the slope is less than 60°, otherwise the vertical one.
- `between-30-and-60-degrees`: A straight line between the two values from 30° to 60°, as Annexe III does for the windows of a house (Table 35, p. 228, and Eq. 207, p. 231).
- `always-vertical`: The vertical value, for every slope.

Status: No official answer known.

### Is the edge of a pane or panel measured on the side where it is longer?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `length-of-an-edge` · The definitions of lg and lp, p. 178, with those for windows, p. 77

- `longer-side` **(chosen)**: Yes. It is the larger of the visible perimeters from both sides.
- `shorter-side`: No. It is the perimeter of the area A_g or A_p, which is the smaller one.

Status: No official answer known for verandas.

### Which values has an opaque wall of the veranda that has no frame, such as a low wall of masonry?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `wall-without-a-frame` · Formulas 148, 158 and 168, pp. 178 to 190, with §4.3.1.3.1, pp. 257 and 258

- `as-a-panel` **(chosen)**: Those of a wall that is one opaque panel, with A_p = A_ue and no profile. A low wall under a frame is a panel of that wall.
- `no-sun`: Its thermal transmittance, and 0 for the sun.

Status: No official answer known.

### How do the solar factors follow if a node is calculated as one value, which the note allows?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `whole-node-as-one-value` · The note on p. 176, with Formulas 158 and 159, p. 188

- `parts` **(chosen)**: The node is split into the profile and its junctions, as in Formula 148.
- `one-value`: One linear value for the whole node, by NF EN ISO 12631. U_ue follows with psi_mt as that value and all junctions 0. The solar factors would then count the junctions too.

Status: No official answer known.

### What if a blind covers a sheet of polycarbonate?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `blind-on-polycarbonate` · The first sentences of §3.2.16.2, p. 187, and §3.2.16.3, p. 191

- `no-method` **(chosen)**: This wall cannot be calculated. Do not use the component.
- `blind-ignored`: The sheet keeps its factors, as if it had no blind.

Status: No official answer known.

### Are the results rounded before the next formula uses them?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `rounding` · The sentence on p. 76 that sends to §3.2.17, with Table 24, p. 194

- `what-the-table-lists` **(chosen)**: What Table 24 lists is rounded when it is handed on: Ug to one decimal, Uw, Up, Uf and linear transmittances to two significant digits, widths in a drawing to three, areas and lengths to four decimals. The results here stay as they are.
- `never`: Nothing is rounded.
- `results-too`: The thermal transmittance of a wall gets two significant digits, as that of the whole veranda.

Status: No official answer known. No formula changes.

### Which share does the edge of a pane get when a sheet of polycarbonate is on the other side of the profile?

[Extra heat where a pane or panel meets the frame of a veranda](../components/veranda-fill-junction.yaml), `polycarbonate-on-the-other-side` · Formulas 149 to 152, p. 179, with note 1, p. 178

- `all` **(chosen)**: All of the extra heat.
- `half`: Half of it, as between two panes. The other half is left out, because Formula 148 has no term for the edge of polycarbonate.

Status: No official answer known.

### Which thermal transmittance is subtracted for a sheet of polycarbonate, if its U_t in Formula 148 includes a hidden joint?

[Extra heat where a pane or panel meets the frame of a veranda](../components/veranda-fill-junction.yaml), `transmittance-of-polycarbonate` · Formulas 149 to 152, p. 179, with pp. 113, 178 and 186

- `without-the-joint` **(chosen)**: That of the sheet without a joint, as the drawing shows it.
- `with-the-joint`: The U_t that veranda-wall takes, with the joint spread over the width of the sheet.

Status: No official answer known.

### How is the extra heat shared between a pane on one side and an opaque panel on the other?

[Extra heat where a pane or panel meets the frame of a veranda](../components/veranda-fill-junction.yaml), `a-pane-beside-a-panel` · Formulas 151 and 152, p. 179, which have two panes or two panels

- `halves` **(chosen)**: Each edge gets half of it.
- `one-by-one`: Two drawings, each with only one of them. Each edge gets the extra heat of its own drawing.

Status: No official answer known.

### What stands in the drawing for a window on the other side of the profile?

[Extra heat where a pane or panel meets the frame of a veranda](../components/veranda-fill-junction.yaml), `window-on-the-other-side` · Formula 149, p. 179, with §3.2.16.1.2.3, pp. 180 to 182

- `no-heat-flow` **(chosen)**: A zone without heat flow, as in the drawing for the profile. other_side is then nothing.
- `the-window`: The window itself. Its heat would then have to be subtracted too.

Status: No official answer known.

### How thick is the panel that replaces a filling in the drawing?

[Heat through a frame profile of a veranda](../components/veranda-profile-bridge.yaml), `thickness-of-the-panel` · The first paragraph of §3.2.16.1.2.3, p. 180, with Figures 96 and 97, pp. 182 and 183

- `as-the-filling` **(chosen)**: As thick as the filling that it replaces.
- `free`: Any thickness.

Status: No official answer known.

### Does a default value count once for each window at the profile, or once for the profile?

[Extra heat where a window meets the frame of a veranda](../components/veranda-window-junction.yaml), `default-for-each-window` · Tables 22 and 23, p. 185, with Formulas 148, p. 178, and 156, p. 184

- `each-window` **(chosen)**: Once for each window. A post between two windows has it twice.
- `each-profile`: Once for the profile. Each of two windows gets half of it.

Status: No official answer known.

### Which formula holds for a post or rail with a window on one side and a pane, panel or sheet on the other?

[Extra heat where a window meets the frame of a veranda](../components/veranda-window-junction.yaml), `window-beside-another-filling` · Formulas 155 and 156, pp. 183 and 184, with the sentences above them

- `formula-155` **(chosen)**: Formula 155, with the other filling as the second panel. The window gets all of the extra heat.
- `formula-156`: Formula 156 without a second frame. The window gets half of it.

Status: No official answer known.

### What does Formula 155 subtract on the side of the wall, if the profile touches a masonry wall?

[Extra heat where a window meets the frame of a veranda](../components/veranda-window-junction.yaml), `profile-against-a-wall` · Formula 155 and Figure 97, p. 183

- `nothing` **(chosen)**: Nothing. l_p2 is 0, and the drawing lets no heat through the masonry.
- `the-wall`: The heat through the masonry, with its width and its thermal transmittance.

Status: No official answer known.

### Which default holds for a post at an angle of 120° or more?

[Extra heat where a window meets the frame of a veranda](../components/veranda-window-junction.yaml), `wide-corner` · Table 23, p. 185, "Montant angle < 120°"

- `as-a-post` **(chosen)**: The rows for a post.
- `as-a-corner`: The rows for a corner below 120°.

Status: No official answer known.

### Which default holds for a rail between two windows, one above the other?

[Extra heat where a window meets the frame of a veranda](../components/veranda-window-junction.yaml), `rail-between-windows` · Table 23, p. 185, with Figure 90, p. 176

- `as-a-post` **(chosen)**: The rows for a post.
- `calculate`: None. The junction has to be calculated.

Status: No official answer known.

### Which default holds for a pair of windows that Table 23 does not list, such as two inside sliding windows with three leaves at a corner, for one window beside a pane at a corner, or for a fixed window under the plate?

[Extra heat where a window meets the frame of a veranda](../components/veranda-window-junction.yaml), `cases-without-a-row` · Table 23, p. 185

- `calculate` **(chosen)**: None. The junction has to be calculated.
- `the-highest`: The highest value of the tables, 0.30 W/(mK).

Status: No official answer known.

### Which default holds for a frame or window of wood or plastic, which needs no thermal break?

[Extra heat where a window meets the frame of a veranda](../components/veranda-window-junction.yaml), `frames-without-metal` · Tables 22 and 23, p. 185

- `calculate` **(chosen)**: None. The junction has to be calculated.
- `as-with-a-break`: That of a profile with a thermal break.

Status: No official answer known.

### For which slope is the thermal transmittance of a sheet in a sloping roof taken?

[A polycarbonate sheet of a veranda](../components/veranda-polycarbonate.yaml), `slope-of-the-sheet` · Formula 157, p. 186, with §3.2.8.1, p. 113, and p. 7

- `horizontal-below-60-degrees` **(chosen)**: The value for a horizontal position, with heat that rises, if the slope is less than 60°, otherwise the vertical one.
- `between-30-and-60-degrees`: A straight line between the two values from 30° to 60°, as Annexe III does for the windows of a house (Table 35, p. 228, and Eq. 207, p. 231).
- `always-vertical`: The vertical value, for every slope.

Status: No official answer known.

## Unclear wording

### May the default air loss of Table 6 be used in the calculation?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `default-air-in-formula-4` · Formula 7, p. 21, with §1.5.2.2, p. 26

- `allowed` **(chosen)**: Yes, if the air flow is not known.
- `only-in-the-tables`: No, it serves only to enter Tables 2 to 5. The calculation needs a flow.

Status: Page 26 settles it: the values « doivent être utilisées » if none is calculated.

### Does a space that touches several groups of rooms have one factor or one for each group?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `several-groups` · The line on Diu, p. 21, "du volume chauffé", with Annexe III, p. 118

- `one` **(chosen)**: One. H_iu and Q_iu are the sums over all heated rooms that touch the space.
- `each`: One for each group, with the walls of that group only.

Status: Page 118 of Annexe III settles it: the space is defined at the level of the building.

### Is the factor the gap between the space and outdoors, or between the house and the space?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `what-the-factor-measures` · The first sentence of §1.5, p. 21, against Formula 4

- `house-to-space` **(chosen)**: The gap between the house and the space, divided by the gap between the house and outdoors.
- `space-to-outdoors`: The gap between the space and outdoors. That is 1 − b.

Status: Settled by the formula.

### Does this factor apply to a crawl space or an unheated basement?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `crawl-space-or-basement` · §1.4.1, p. 19, with §1.4.2 and §1.4.3, p. 20, against §1.5.1, p. 21

- `one` **(chosen)**: No. Their factor is 1, and they are no buffer space in the hourly calculation.
- `calculated`: Yes, as for any unheated space.

Status: Pages 19 and 20 settle it: b = 1.

### Can the factor be below 0 or above 1?

[How cold a garage or attic is, from its heat losses](../components/unheated-space-factor.yaml), `outside-0-and-1` · Formula 4, p. 21, against Annexe III, Table 19, p. 120, which allows −5 to 1

- `never` **(chosen)**: No. Losses are not negative, so Formula 4 gives 0 to 1.
- `by-a-heat-balance`: Yes, for a space with a heat source such as a boiler. The rules print nothing for it. Not calculated here.

Status: Settled for Formula 4. No use of the lower limit −5 is known.

### Which resistance of the surfaces belongs in the transmittance of a wall between the house and the space?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `resistance-of-the-surfaces` · Note 2 of Table 1, p. 13

- `inside-twice` **(chosen)**: The inside value on both faces.
- `inside-and-outside`: One inside and one outside value, as for a wall to the outside.

Status: Settled by the note.

### Are the values of Table 6 in W/(m.K) or in W/(m²K)?

[How cold a garage or attic is, from the default tables](../components/unheated-space-factor-default.yaml), `unit-of-table-6` · Heading of Table 6, p. 26, against Formula 7, p. 21

- `per-area` **(chosen)**: W/(m²K).
- `as-printed`: W/(m.K). Then Formula 7 gives no loss in W/K. Not calculated here.

Status: Pages 21 to 25 of the Th-Bat rules settle it.

### Does a profile at the edge of the veranda, against the wall of the house, count in full?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `profile-against-the-house` · The definition of Ψm,t* under Formula 148, p. 178, with Figures 90 and 92, pp. 176 and 177

- `full` **(chosen)**: Yes. It is plain.
- `half`: Half of it, because it holds something on one side only.

Status: Page 178 settles it: the half is for a corner.

### Is the area of a window that of its inner side, or the smaller of its two sides?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `area-of-a-window` · The definition of Aw, p. 178, "la plus petite surface intérieure de la fenêtre [...] vue des deux côtés"

- `smaller-side` **(chosen)**: The smaller of the areas seen from inside and from outside, with the fixed frame.
- `inner-side`: The area seen from inside.

Status: The definitions of Ag, Ap and At in the same list settle it.

### Do the profiles and junctions count in U_ue, although Annexe III leaves the thermal bridges of the glazed space out?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `bridges-beside-the-walls` · Formula 148, p. 178, with Annexe III, p. 125

- `profiles-count` **(chosen)**: Yes. Only bridges that no wall has in its U_ue are left out, such as those at the ground and at the house.
- `no-bridges`: No. U_ue has only the areas of the fillings.

Status: Formula 148 is the only definition of the value that Eq. 115 takes. No official answer known.

### Are the solar factors of panels and sheets, and the light transmission of sheets, in W/(m²K)?

[Heat, sun and light through a wall or roof of an unheated veranda](../components/veranda-wall.yaml), `units-of-the-factors` · The definitions of Sp and St, p. 188, and of TLt, p. 192

- `without-unit` **(chosen)**: No. They are shares.
- `as-printed`: Yes, as printed.

Status: Settled by the formulas.
