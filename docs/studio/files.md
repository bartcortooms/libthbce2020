# Files and weather in the Atelier

Part of [Residential studio](../studio.md).

## Opening and saving

**Ouvrir une étude RE2020 · Open an RE2020 study**, behind the arrow beside the houses, takes a file. It can also be dropped anywhere on the page. It is recognised by its content:

- a house plan drawn in Sweet Home 3D (.sh3d), which becomes [your described house](plan.md#a-plan-from-sweet-home-3d)
- a house drawn in Revit or another program and exported as [gbXML](plan.md#a-plan-from-gbxml) (.xml). An .xml file is told from a study by its first element, not by its name
- an RE2020 study exported by a tool ([RSEE import](../rsee/atelier.md#in-the-atelier)). It can hold houses, flats, offices, a school or a building for higher education. When it describes several buildings the page asks which one to open.
- a house saved here, of this version or an earlier one, or the results of a year. A house saved before shutters were a setting keeps what it had: shutters with the certified heat pump or the former package of panels with shutters, none otherwise
- a `House`, `Drawing`, `Shell` or `ShellDrawing` declaration as JSON. Its text can also be pasted.
- Th-BC and Th-D weather years (.csv, or the .xlsx workbook of the ministry as it is)

A file that cannot be opened is named, with the reason and what to do. Nothing on screen changes.

**One wrong value in a saved house or a link** is named: the setting in the words of the page and by its name in the file, the value that stands there, and what is accepted. The house is still refused as a whole, because without that value it would be another house. Any value between the ends of a range opens and is kept as it is written, also between two steps of a slider: the step belongs to the slider, which moves the value only when somebody moves the slider. What has a few kinds, such as the inertia class or the number of rooms, takes only those. The ranges are in `examples/studio/ranges.ts`, for the sliders and the files alike, and those of a described house in `own.ts`.

**Voir une étude d’exemple · See an example study** opens an invented house, written as an RSEE by the page itself with the results of the Atelier. [What the page shows of a study](../rsee/atelier.md#in-the-atelier): its three figures and ceilings, our calculation of the same house beside them, and what the house is made of. Of a block of flats in two zones it shows a DH for each, with a switch over the picture. A study of your own first shows what was read of it, and asks for the settings that its file does not hold.

**The list of houses.** Over the headline stands the house that the page is about, with a small drawing of itself. It opens the list: the example first, apart, then **Vos maisons · Your houses**, the last one opened on top. Under them are the ways to one more: describe it, or open a file. Until the visitor has a house, an empty plot beside the example leads there directly.

Every house keeps its own variants and weather, and opening one never takes the place of another. Its drawing is made from its own walls, roof and windows, so it changes with the house. A study has no shape and gets a plain outline. Every house of the visitor has a pencil, **Renommer · Rename**, and a cross at the end of its row. With a mouse they show on the row that is pointed at and on the house on screen. Under that house stands **Corriger la maison · Correct the house**. Without a name described houses are “Votre maison”, “Votre maison 2” and so on, and a file has its own name. A name that the visitor gave is also in the name of a saved file. ✕ takes a house off the list. **Annuler · Undo** puts it back, and it waits for 30 days under **Retirées récemment · Recently removed** at the end of the list. The example cannot be removed. Once it is changed, **Reprendre du début · Start it again** gives it back as it opens.

A link or a file that holds a changed example is a house of its own. The same file, left as it was, is not opened twice. No house leaves the list by itself. The settings are only those of the house on screen. Houses are not compared with each other: a comparison is of one house with [its variants](changes.md#variants-of-a-house).

**One way back.** The arrow at the top, or Ctrl+Z, takes back the last thing that was done to the houses, whatever it was: a setting, an answer, a variant, a name, a removal. It says what it will take back. Each click goes one step further, and the note in the corner or Ctrl+Shift+Z goes forward again. What is only looked at is no step: another house, figure or moment, or a file that is opened. The steps stay with the open page, so a reload ends them. While the plan is drawn, its own two arrows serve.

**A new house** is there from its first answer, or from **Voir les résultats · See the results**. Until then **Abandonner · Give up**, the back button or another house leaves nothing behind.

**Enregistrer · Save** keeps the house on screen or sends it:

- **A link**, for the built-in houses and a described one, with the bundled weather. A link made from a copy on disk opens the online version.
- **A file**, for every house. Link and file hold the settings, the starting house, its variants, the picture and the language, never results. The year is recalculated when opened, with the version of the page at that time. So the figures of a saved house can change. In 0.14.0 they do for houses with two storeys whose windows span more than 4 m, mostly in DH ([AMB-238](../interpretations/openings.md)). On 31 December 2026, after 0.23.0, they did for every described house, by up to about 1 point of Bbio, because of its [window sills](own-house.md#the-junctions-of-a-described-house). The page does not say so by itself. A declaration in JSON keeps the opening height that it gives. Weather files are not in it: the page asks for them again.
- **Data and technical formats**: the results of the year with the comparison, unrounded, the declaration as text to read, edit, copy or save, and the envelope in the [format of RE2020 tools](../rsee/export.md#write-a-house-as-an-rsee), without equipment or results. A house with windows beside an inside corner cannot be written in that format, and the page says so. A house with a shape can also be saved as [gbXML](../gbxml.md#write-a-described-house), for a program that draws or calculates energy. After either, the page lists what the file says in another form and what it leaves out.

The record of one hour is saved where it is read, in the calculation of that hour.

**After a reload**, and on a next visit, the list is there again. The browser keeps it on the device, for every tab, and sends nothing. It can also erase it: Safari does so after seven days of use without a visit to the page. The list says that a saved file keeps the house. So somebody else with the same browser sees it too: ✕ removes a house, and **Les effacer maintenant · Erase them now** also erases those that were removed. What one tab changes or removes is followed by the others. Of the house that a tab has on screen, both changes are kept where they go together: a variant that only one tab added, changed or removed is as that tab has it, and what both changed stays as it is here. Which variant a tab has on screen is its own. A note says what came from the other tab, and leads back to the version before it. A new tab opens the example, or the house of its link. A reload also finds the variants of the example and what was on screen, which belong to that tab.

Weather files and the original XML are not kept: the comparison and the report of a study are, but choosing another of its buildings needs the file again. A tab that was open on an earlier version of the page keeps its houses, also those that had been replaced.

When there is no room for the list, the removed houses go first. If that is not enough, the tab keeps its houses until it is closed. A note then says that closing the tab would lose the house, or that a reload would when the browser refuses this too, and leads to the file. The house says **non gardée · not kept** under its name, and **Enregistrer · Save** begins with the file. This lasts until the house is in a file, and the browser asks before the page is left.

## Weather and records

**Place.** Choose one of the eight climate zones under **Lieu · Place**. The house is then declared at that zone's reference weather station (Trappes, Nancy, Mâcon, Rennes, Tours, Agen, Carpentras, Marignane) and runs on its year. Ceilings follow the zone.

**Today's weather** is an open typical year per station, built by ISO 15927-4 from Météo-France hourly records 2000–2018. The summer-comfort year is the same year with the 2003 heatwave recorded at that station. The conventional RE2020 files may not be redistributed, so they are not bundled; a Bbio computed with the open years differs from one computed with them by about 4 % on average. In the real studies that we calculated with both, this weather alone changed the Bbio by up to 11 % and the Cep by up to 10 %. It lowered DH by 10 to 28 % in H2d, and in the zones other than H1c it changed DH by up to 18 %. The page says so beside a study.

**The summer of zone H1c.** By the text the open year raised DH there by 31 to 97 %, mostly because of [an error in the official file](../errors-in-the-text.md#an-error-in-the-weather-of-zone-h1c): its temperatures are 1.095 °C too low. With the rules closest to official results the page therefore lowers the air temperature of its own summer-comfort year by as much, in every hour. DH is then 1 to 14 % lower than with the official file. The page says this under the figures and beside a study. By the text it lowers nothing, and neither a future climate nor a file of your own is changed. In H1c a part of the step from today to a future climate comes from this. The choice of climate, the answer to it and the DH of the comparison say so.

**Future climates.** **Climat · Climate** offers France at +2 °C (around 2030), +2.7 °C (around 2050) and +4 °C (around 2100), the levels of the French reference warming trajectory for adaptation (TRACC), close to the IPCC intermediate scenario SSP2-4.5. The hourly years are the prospective files published by ADEME, Météo-France, CSTB and DHUP. Read them with three cautions:

- They come from a single climate model, and steps between levels are uneven: +2.7 °C can give a lower DH than +2 °C. The list of climates says so when the figures of the house show it. Some heatwave years contain temperatures that are hard to believe (54.8 °C at Rennes at +4 °C). Hours above 50 °C or 25 g/kg are computed at those limits, which are the method's; **Origine et limites · Origin and limits** says how many.
- Today's year and the future years come from different sources and methods, so part of the step from "today" to +2 °C is a difference of method.
- The ceilings shown stay today's. A future climate shows how sensitive a house is. It is never a compliance result.

Sources, licences and how each file was converted are in [examples/weather](../../examples/weather/README.md).

**Your own files.** Open them, or choose **Vos années météo… · Your weather years…** under **Climat · Climate**: the raw Th-BC file, and for an equipped house the Th-D file as well. The ministry's workbook (.xlsx) opens as it is: the two sheets of the house's zone are found by their names, such as `H2b_Th-BC`, and a zone it does not hold is refused. The sheet also gives an example .csv to download, the page's own open year of that place, as it was built. Each is checked before it is used, and a fault is given with its row or column. Semicolons and decimal commas, as a French spreadsheet writes them, are read too. To compare two sites, change the site in the declaration and choose the files of the second one. A site label alone does not bring its weather. Files stay on the device. Check their provenance yourself: a filename does not establish a climate zone. See the [weather guide](../climate.md).

The method counts zero-based UTC rows of the weather year, starting at midnight on 1 January. The page shows legal time, which schedules and the summer comfort limit use: UTC+1 in winter and UTC+2 in summer. One hour also gives its UTC hour and row number.
