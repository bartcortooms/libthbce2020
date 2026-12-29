# A study in the Atelier

Part of [Open a study exported by an RE2020 tool](../rsee.md).

## In the Atelier

**Ouvrir une étude RE2020 · Open an RE2020 study**, behind the arrow beside the houses, says which file to ask for, and offers an example study to who does not have one. The file can also be dropped anywhere on the page. It is read in the browser and is not uploaded. When it holds several importable houses the page asks which one to open. For a row of houses described together, it says how many homes there are and that every figure is that of the whole.

**A block of flats** opens the same way when the import takes it. Beside each figure the page says “Un bâtiment de N logements · A building of N flats”, and that the figure is not that of one flat. Bbio is calculated for the whole building, and so are the kWh of its picture. The temperatures of DH and the kWh of Cep are those of the average flat: the area of the building divided by the number of flats. Its Cep has a share of the light of halls and stairs, and of the car park and the lifts if the file has them. The page draws the lift with the fans and the pumps, and names it there. The ceilings are those of the file. Where the page explains the heating of Cep beside the need of Bbio, that need is brought to one flat. A building that is refused says why in plain words: it is no housing, it has other zones than the [two zones of flats](import.md#two-zones-of-flats) that the import takes, its middle is more than 50 m above the ground, or the file does not say how many flats there are or whether air can cross them. The envelope of flats cannot be [written as an RSEE](export.md#write-a-house-as-an-rsee), so the page does not offer it.

**A block of flats in [two zones](import.md#two-zones-of-flats)** has one Bbio and one Cep, and two DH. The page calls the zones “Partie traversante · Cross-ventilated part” and “Partie non traversante · Part not cross-ventilated”.

- **DH** is given for each part, by the study and by us, with the ceiling of each. A switch over the picture chooses the part. The picture, the year, the hours, the calculation and the other assumption are those of that part. The page starts with the part that is closest to its own ceiling in the file. The tab always has the DH of that part, and names it. When only one part can be calculated, the page starts with that one, and says for the other what is missing.
- **Cep and Cep,nr** are those of the building, when both parts have what `simulateZones` needs. They stand beside those of the study. The picture of Cep adds up the homes of both parts, hour by hour, so its bands and the calculation are those of the whole building. One hour has only what it buys: a tank or a heater is that of one part.
- **Bbio** is calculated in parts. The kWh of its pictures are those of both and the temperatures their mean, by floor area. An hour has the equations of each zone, and no picture of the three temperatures.

**A building whose plant also serves [other buildings](import.md#several-buildings-on-one-plant)** shows that building alone. Its Bbio and DH come first. Then the page calculates all buildings on the plant together for its Cep and Cep,nr, which takes a few times as long. It says beside the Cep that the plant serves the others too. The picture draws the plant once. What it takes, makes and loses for the other buildings has an outline and no colour, and is no part of this Cep. The ratio on the plant is that of all it makes. When one of the other buildings cannot be calculated, there is no Cep of ours, and the page says that this is the reason.

**A building with [several groups in one zone](import.md#several-groups-in-one-zone)** opens in the same way, with a DH for each group. The page calls them “Groupe 1 · Group 1” and so on, in the order of the file, with the homes and the floor area of each. All groups are calculated together with `simulateGroups`, because they share their air. So when one cannot be calculated, none has a DH. With more than two groups the bars show the group that is chosen over the picture, and the title has the DH of all. Two zones with several groups in one of them have Bbio alone.

A saved file and a reloaded page keep the chosen part. A study that was opened with an earlier version of the page has its Bbio alone until its file is opened again.

**Ce qui a été lu dans l’étude · What was read from the study** comes next, over the page. It says for each of the three figures whether the page can calculate its own, or what is not supported, by the name of the machines that the file describes. Then it asks for what the visitor can supply, and lists what is assumed or calculated otherwise than in the study, each with its value and the figures it touches: four lines in sight, the others and the whole report of the import behind a click. A file with nothing to ask or to report goes straight to its figures. One can go on without an answer, and the same sheet opens again from the page of the study.

Two things are asked:

- **The settings of automatic shutters**, when the file holds none: the illuminance threshold, the two temperature limits and, for a roller blind outside, the wind limit. Without them the shutters count as worked by hand in Bbio, and there is no DH or Cep of ours. The fields hold 20 000 lux and the two temperatures of the chosen rules: 25 °C and 24 °C with those close to official results, 26 °C and 25 °C by the text. They say that these are assumed. None is a regulatory value, and none comes from the method or the file. The light and the second pair were found by matching a daylight figure printed in real files, the first pair by fitting to one study ([AMB-267](../interpretations/shutters.md)). Temperatures that the visitor changes count with both sets of rules, and then switch as the text says. There is no value to assume for the wind. Automatic Venetian blinds are not asked for: they are calculated with [assumed limits](dh-cep.md#automatic-shutters), 15 000 lux and no wind, which the visitor can change in the same fields.
- **The date of the permit**, when the file has none and a Cep comes of it. The field holds a date that is named as assumed. The rules of Cep are the same from January 2022 to April 2026.

The answers go for the other houses of the same file too, also the choice to go on without one. The step then opens by itself only for a house that has something else to ask, or a figure that cannot be calculated where those before it had one. A file that is opened anew starts without answers.

Nothing is applied until the visitor asks for it. From then on the picture says that it rests on settings that are assumed, or given on the page.

The page keeps two sources apart and names each of them:

- **The study.** The headline and the three tabs give the figures and ceilings printed in the file. They do not move with a setting of the page. A figure is under, level with or above its ceiling: the page draws no other conclusion. A figure that the file does not hold is said to be missing. When it holds none, the tab of Bbio gives our own, marked as such.
- **Our calculation of the same house.** In each tab it stands under the figure of the study, on the same scale. The ceiling is drawn on the bar of the study only. The pictures, the year under them and the calculation behind them are ours, the same as for a house of the Atelier. DH and Cep use the equipment that [the import](dh-cep.md#import-the-installation-for-cep) could read. When it cannot be calculated, the tab keeps the figures of the study and says precisely what is missing, without a picture of anything else.

**Pourquoi deux Bbio ? · Why two Bbio figures?**, and the same for DH and Cep, gives the reasons for a difference: the weather year, what was read otherwise, and an independent calculation with [known differences](../validation.md). Neither figure checks the other. With the Atelier's built-in weather the page says that they are not to be compared yet. With a file of the visitor it says, on the condition that this is the conventional year of the zone, either that a difference is a difference between the two calculations, or how many things are computed differently.

**Proche de l’officiel · Close to official** and **Selon le texte · By the text**, under the figures, choose [the rules of our own calculation](../studio/page.md#two-calculations). The figures of the study stay the same. For Bbio, where the file leaves out the settings of automatic shutters, the figure close to official can be further from the study than the one by the text.

The file holds surfaces and no plan. **The heat picture** shows one side of the building, half on a winter evening and half on a summer day, with the heat that leaves on the left and the heat that comes in on the right. The side comes from the file:

- **From the file:** the area of the walls and windows of each side, the number and the area of the windows, the height of the zone, which roofs slope and how much, the number of homes, and whether it is a house or flats. A wall goes to the nearest of four sides, which follow the direction of most walls. The buttons under the picture show the other sides.
- **Derived:** the number of storeys, from the height of the zone and of its rooms. The width of a side is its area divided by the height.
- **Assumed:** the shape of a window and its place, and the form of the building. A window of more than 8 m² is drawn as several. Two zones stand side by side, or the higher one behind the other. The homes of a row are equally wide. A house whose file gives only a ceiling or a flat roof gets a dotted roof. The note under the picture says what is assumed.

The amounts are those of the whole building. The heat budget does not split the sun over the sides, so the picture does not either. Under the drawing two bars on one scale give the other half of each season: what replaces the heat that is lost in winter, and what takes the heat away in summer.

Beside the settings the same surfaces are drawn unfolded: roof, four walls with their windows, and floor, with every area to scale. A door or window to an unheated space counts as wall, as in the heat budget, and the table gives its area. That table gives areas and mean U-values next to those of the example house.

The example study is the pitched house of the library, written as an RSEE by the page itself, with an invented heat pump, tank and ventilation in the fields of that format. Its results are those of the Atelier, calculated from that same file when the page is built, so both figures are equal. The page says so. It is not a real study.

The fabric of a study cannot be set in the page, so there is no list of settings for it.
