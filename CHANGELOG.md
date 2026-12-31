# Changelog

Each version says what it changes in **calculated results** and in **declarations and the interface**. [Releases](docs/releases.md) explains when the version changes. The newest version comes first, and a version is released when its [tag](https://github.com/bartcortooms/libthbce2020/tags) exists.

## 0.23.0

### Calculated results

No result of a declaration that 0.22.0 accepts changes. More study files give a result.

- **Houses in several groups, each with several hot-water taps,** have a DH and a Cep from their study file. The houses were counted at every tap, so their number did not fit and only the Bbio was there. No study that we have contains such houses, so nothing has been compared. This was reported to us. (AMB-606)
- **A home with several outlets on one ventilation unit,** or with several units that do not follow humidity, has a DH and a Cep from its study file. No study that we have contains one, so nothing has been compared. This was reported to us. (AMB-607)
- **A sunlit unheated space without a floor, or with an outer surface that looks down,** is calculated from a study file. The file was refused as a whole. Such a space stores no heat, and such a surface gets no sun. No study that we have contains one, so nothing has been compared. This was reported to us. (AMB-605)

### Declarations and interface

- **`OUTLETS_OF_HOME`** is a new note of the import, for a home with several outlets or ventilation units. `VENTILATION_UNITS` is now only about units of which one follows humidity. (AMB-607)
- **`TANKS_AND_HOMES`** no longer appears for a home that has one tank and several taps. (AMB-606)
- **`floorAreaM2` of a sunlit unheated space** can be 0. The import has the new notes `SUNLIT_SPACE_FLOOR` and `SUNLIT_SPACE_FACE_DOWN`. (AMB-605)

## 0.22.0

### Calculated results

Results of a declaration that 0.21.0 accepts change in eight cases, the first eight below. The reading of our studies of homes, offices and higher education gives the same declarations as before.

- **The first day of cooling, closest to official results,** has a new rule for homes in the Bbio, and the same rule in the Cep, which had that of the text. The heat of 27 days counts, and the limit is about 50 °C·h. In the Cep of an air-conditioned house in the south cooling started too early, sometimes by weeks: two such houses are 4 and 7 % lower now ([issue 533](https://github.com/bartcortooms/libthbce2020/issues/533)). Of our studies one of the four buildings with cooled homes gets a Cep that is 0.1 % lower, and no other Cep and no Bbio changes. One of its numbers has no source in the text. Offices, teaching, DH and the published calculation do not change. (AMB-590)
- **Windows when people come home, closest to official results,** now follow equation 345 of the 2012 method in the Bbio of zones with a declaration of shared air too. Version 0.21.0 left the rule out there, by mistake. In eight buildings of studies the Bbio moves by at most 0.11 points, and all stay within 0.5 % of their file. The published calculation does not change, nor do DH and Cep. (AMB-364)
- **The Cep of offices and teaching with windows that open automatically** counts that control, as their DH did. Until now the hours of the Cep had every window opened by hand, by mistake. In the one study that we have with such windows the Cep changes by less than 0.1 %. (AMB-394)
- **One machine for the air of the rooms and the hot water of a home** has air around its tank that follows the seasons: 20 °C when the rooms may be heated, 26 °C when they may be cooled, and 23 °C otherwise. It was 23 °C all year, and 20 °C closest to official results. The Cep of two real buildings changes by 0.01 and 0.4 %, and closest to official results by 0.4 to 0.6 %. The time that the machine runs in these two studies fits this best. A water heater that stands alone does not change. (AMB-300)
- **Windows of school canteens with three meals a day** stay open in the Bbio up to 29 °C outside, and not 25 °C, in the two hours of the day when guests are there and the setpoint for cooling is already 30 °C. In five invented canteens the Bbio moves by at most 0.04 %, up or down. Secondary schools have such hours only in December, and the four invented ones do not change. No study that we have contains either use. (AMB-580)
- **The heating and cooling seasons of the same canteens** follow the setpoint of the hour in the Bbio, as the equations say and as DH and Cep already did. The library took that of normal occupation, by mistake. Cooling can start some days later, and heating too. In seven invented canteens the Bbio falls by at most 0.2 %, and by at most 0.7 % closest to official results. Eight invented primary and secondary schools, which have a few such hours a year, do not change. Homes, offices, higher education, sports halls and canteens with one meal have no such hours and stay the same. (AMB-581)
- **Several lifts in offices and teaching** each stand still through the whole night. Until now each had only its part of it, by mistake. The Cep changes only where people take a lift so often that by day it hardly reaches the first step of its standby. In an invented building with two busy lifts the Cep falls by 1.4 kWh/m². The seven buildings of our studies of offices and higher education do not change: none has more than one lift. (AMB-203 and AMB-421)
- **A ventilation unit of offices or teaching that draws air out while it blows none in** exchanges no heat then. Until now it warmed air that did not flow, by mistake, and its density counted in the next hour. In invented offices the Cep changes by less than 0.01 kWh/m² and the DH by less than 0.1 °C·h. The same seven buildings do not change. (AMB-386)
- **DH and Cep of schools from a study file.** `importRseeOfficeGroups` reads primary and secondary schools (uses 4 and 5) with their equipment, in one group or several. Until now a file of a school had its Bbio only. No real study of a school has been seen, so nothing has been compared. (AMB-570)
- **Schools in several groups** have a DH and a Cep with `simulateGroups`, also with a ventilation unit, heaters or a tank for several groups. They were refused. (AMB-485)
- **An office study with the date of its permit and no category of external constraint** keeps that date. Before, the date was dropped and the lifts made the trips of the edition of 2026. No study that we have changes. (AMB-571)
- **A study file that asks for the default airtightness** gets that of the method for its use: 0.6 m³/(h·m²) for a house, 1 for flats and 1.7 for the other uses that are read. The value beside it was used, and a 0 there stopped the calculation. This was reported to us. No study that we have changes. (AMB-572)
- **A blind or shutter with the air class of a window without one,** in a study file, is kept with the most open class of a protection. It was left out, and offices and teaching with such a blind had no DH. This was reported to us. No study that we have changes. (AMB-600)
- **Offices, schools and other uses beside a sunlit unheated space** have a Bbio from their study file. The space started with rooms at 19 °C and the rooms themselves at 18 °C, so the calculation refused them. This was reported to us. Their DH does not have such a space yet, and the import says so with `OFFICE_SUNLIT_SPACE`. (AMB-246)
- **A building without homes whose only group is marked as the hall of its zone** has a DH and a Cep from its study file. The mark changes nothing there, and it stopped the reading. This was reported to us. (AMB-215)
- **Homes beside offices in several groups** have the DH of each group of the offices from their study file. Before, only the Bbio was there. This was reported to us. (AMB-460 and AMB-481)
- **Several balanced ventilation units for the same rooms** of offices or teaching are calculated in the DH and the Cep, also from a study file. They were refused. There is no Cep yet when water warms or cools the air in more than one of them. No study that we have contains such rooms, so nothing has been compared. This was reported to us. (AMB-573)
- **A group as the hall of offices or teaching.** When a study file marks one of several groups as the hall of their zone, its Bbio, DH and Cep are calculated. Such a file was refused as a whole. No study that we have contains one, so nothing has been compared. This was reported to us. (AMB-470 and AMB-481)
- **Windows that open automatically by settings of their own,** in offices and teaching, are calculated in the DH and the Cep from a study file. The file was refused. When its code asks for the default settings and other numbers stand beside it, the default settings of the text count, and the import says so. No study that we have contains such windows, so nothing has been compared. This was reported to us. (AMB-584)
- **Air inlets, and one extraction for several groups,** in offices and teaching, are calculated in the DH and the Cep from a study file. The file had its Bbio only. No study that we have contains them, so nothing has been compared. (AMB-585 and AMB-586)
- **Air handling units with a constant flow that blow air from the rooms in again** (type 2), in offices and teaching, are calculated in the DH and the Cep from a study file. The file had its Bbio only. No study that we have contains one, so nothing has been compared. (AMB-587)
- **Air handling units that heat or cool the rooms by their need** (types 3 and 4), in offices and teaching, are calculated in the DH from a study file. The file had its Bbio only. There is no Cep yet. No study that we have contains one, so nothing has been compared. (AMB-595)

### Declarations and interface

- **`recirculation`** of a balanced unit, with `freshFlowInUse` at the outlets of its supply, describes an air handling unit that blows air from the rooms in again. The import has the new notes `OFFICE_RECIRCULATION` and `FRESH_SHARE_CONTRADICTED`. (AMB-587)
- **`recirculation.follows`** describes such a unit that follows the need of the rooms, with `freshInUseW` at its fans and `flow` in `evaporativeCooling` for a varying flow. The import has the new notes `OFFICE_UNIT_BY_NEED` and `OFFICE_UNIT_COILS`. (AMB-595)
- **`officeEquipment.ventilation.airInlets`** describes the air inlets of a group of offices or teaching. The import says `OFFICE_AIR_INLETS` when it reads them, and `SHARED_EXTRACTION` is now a note and no longer a blocker. (AMB-585 and AMB-586)
- **`officeEquipment.automaticWindows`** takes the id of a window, as before, or its own settings for each season: `{ id, heatingSeason, betweenSeasons, coolingSeason }`. The import has the new notes `AUTOMATIC_WINDOWS_OWN` and `AUTOMATIC_WINDOWS_CODE`. (AMB-584)
- **A zone of offices or teaching** takes `hall: 'REAL'` with `hallGroupId` in `bbio.sharedZoneBbio`, and `simulateGroups` its option `hall`. The airflow follows from the use, so `hallVentilationSystems` is refused there. `importRseeOfficeGroups` and `offices` of `importRseeParts` give `options` with that group. (AMB-470)
- **A house described by its shape can have any outline with right angles**, of 4 to 24 corners: a T, a U, a cross or steps, on both floors. It had to be a rectangle or an L, and those keep their results. In a court each wall and window gets the shade of the other parts of the house. Slanted walls and a closed court are refused, and so are rooms up to the slopes on a level with more than one inside corner. A [drawing](docs/drawing.md) is still a rectangle or an L, and the Atelier does not draw the new outlines yet. (AMB-575)
- **`roof.ends`** of an unheated attic says whether the roof ends in `GABLES`, as it did and still does without it, or in `HIPS`. **`roof.outerM2`** gives the area of its slopes and gables together where it is known, in place of that rule. (AMB-576)
- **`libthbce2020/gbxml`** is a new entry with `readGbxml`. It reads the levels, walls, rooms, openings, floors and roofs of a [gbXML](docs/gbxml.md) file in metres, and says what it joined, left out or doubts. It loads nothing of the calculation.
- **An electric, solar or shared tank that stays below 55 °C for more than a week** no longer stops the calculation. The result carries the message of the method, as for heat pump water heaters. Results that existed do not change. (AMB-290)
- **A boiler whose power at part load becomes the larger one with warm water** is calculated as the equations say. It stopped the calculation. (AMB-574)
- **`officeEquipment.ventilation.otherUnits`** lists the balanced units beside the first one. The import says `SEVERAL_UNITS` when it reads them. (AMB-573)
- **`importRseeParts`** gives the study of each group of the offices in `offices.groups`, for `simulateGroups`. `offices.summer` stays, and is there when they have one group.
- **The fast calculation** (`libthbce2020/fast`) has the Bbio of offices, the DH of flats, offices and teaching in one thermal group, and `bbioParts` for a building of several uses. It refuses what it reads differently, such as the light of meeting rooms before May 2026. The answers for houses do not change. [What it knows](docs/fast.md#offices-teaching-canteens-and-sports-halls)
- **`dhFiling`** can have the date of the permit alone. There is then no highest DH, and the date still decides the edition. (AMB-571)
- **`OFFICE_UNIT_CODE`** says that an air handling unit has a code (`Type_CTA_DAC`) that the published format does not explain. Such a file was refused before with a general reason. A unit with fresh air alone and the code 1 is now calculated, because the method has nothing there that the code could change (`OFFICE_UNIT_CODE_UNUSED`). This was reported to us. (AMB-601)
- **New notes of the import:** `SCHOOL_YEAR_NOT_COMPARED`, `NO_NOISE_CATEGORY` and `PERMEABILITY_DEFAULT`. `PERMEABILITY_FLAGS` is now about remaining works alone.
- **The Atelier opens gbXML,** the export of Revit and other drawing programs, as the plan of a house. It takes the shape and not the U-values, says what it simplified or left out, and asks what the file does not say. The outline must be a rectangle or an L, on one or two floors.
- **The Atelier** shows the DH, Cep and Cep,nr of a school from its study beside those of the file, and says that no study of a school was compared.
- **The Atelier online loads in pieces.** It fetches the weather of a place when it is needed. The page as one file with everything stays: **Version hors ligne · Offline version**, in the last line of the website, downloads it, and `npm run lab` still writes it as `dist/studio.html`. The website is now in `dist/site`. When the weather does not come, the page says so and offers another try. No result changes.
- **The fast calculation has the Bbio of flats,** and of buildings with several thermal groups or zones of homes. `fast.bbio(study)` takes them like a house. The Bbio of teaching, canteens and sports halls is still refused, and so is a hall that is a group of its own. The Cep stays that of a house. [The guide](docs/fast.md) has the details.
- **A year of offices or teaching** takes about a fifth less time to calculate, and a year of homes a little less. The results are the same.
- **The page of the Atelier** closes every menu and note with Escape or a click beside it, and a sheet only with a click beside it: a click in its margin closed it too, and text that was pasted there was lost. It opens in the evening colours when they are wanted, and prints in the colours of the day. The list of houses says that the browser can erase it and that a file keeps a house.

## 0.21.0

### Calculated results

Results of a declaration that 0.20.0 accepts change in nine cases. The first is the DH closest to official results of homes that store more heat over the year than over two weeks. The second is the Bbio closest to official results of offices with rooms that daylight does not reach, or with a meeting room and a permit from 1 May 2026, whose DH can change too. The third is the Cep of flats and offices with a lift and a permit from before 1 May 2026. Their lifts make 1600 and 1700 trips a year instead of 1582.4 and 1731.9. Cep changes by about 0.01 kWhep/m² in flats and 0.02 in the one office that we compared. The fourth is a home that air crosses, with a window on the limit of two wind sectors and façades that do not all stand at right angles, with the rules closest to official results. The fifth is a home with windows that people open, with the same rules, in the Bbio, DH and Cep. The sixth is the DH closest to official results of offices, which follows more of these rules. The seventh is every home with those rules, and the Bbio of other buildings, mostly by a little, because the heat of its lamps comes an hour later. The eighth is the DH closest to official results of homes whose windows have another solar factor in winter than in summer. The ninth is every building with those rules, by very little, because its seasons change an hour later in summer time.

- **Windows that people open, closest to official results,** follow the method of 2012 more closely in the Bbio, DH and Cep. When people come home to a home that cools down, equation 345 of that method applies. In DH and Cep the position runs on while nobody is home. The rule for the night now holds for Cep too, and in the heating season everybody opens windows, from 25 °C. The words are `windows-on-return`, new for DH and Cep, `windows`, new for Cep, and `windows-heating-season` for DH and Cep. The published calculation does not change. (AMB-364, AMB-530)
- **Compared with real studies**, 80 of 107 values of DH are now within 1 % with the rules closest to official results, where it was 73, and all are within 4 %. In 76 buildings the Bbio is within 1 % in 75. Cep changes by at most 0.3 %, and the count within 1 % stays at 66 of 72.
- **Closest to official results** has one more rule for Bbio, DH and Cep (`wind-sector-limit`). A window whose direction stands exactly on the limit of two wind sectors counts in the sector that ends there. It matters where air crosses the home and the façades do not all stand at right angles. The published calculation does not change. It moves the DH of two of our studies, one of them further from its file, from 0.2 to 1.5 % below it. (AMB-520)
- **The heat of lamps, closest to official results,** reaches the rooms one hour later in the Bbio, DH and Cep (`lamps-next-hour`). The electricity stays in its hour. The DH and Cep of offices and teaching do not take it, and the published calculation does not change. The Bbio comes closer to the file in 61 of 76 buildings. DH moves both ways, mostly by less than 1 %. The house that the page opens with goes from 46.1 to 46.2 points and from 216 to 217 °C·h. (AMB-540)
- **Sun through windows in DH, closest to official results.** Outside the adaptive comfort period windows of homes keep their winter solar factor (`window-sun`). Most values of DH change by less than 1 %, and one of `rset-u` goes from 1.2 to 4.8 % above its file. The published calculation does not change, nor do Bbio and Cep. (AMB-541)
- **The hour at which the season changes, closest to official results,** is 8 h UTC all year in the Bbio, DH and Cep of every building (`season-hour`): 10:00 by the clock in summer time, where the text has 9:00. Of 107 values of DH 44 come closer to the file and 23 move away. Bbio changes by at most 0.12 %, and Cep by less. The value of `rset-u` that was 4.8 % above its file is now 0.9 % above it. The house that the page opens with goes from 217.0 to 216.2 °C·h. (AMB-542)
- **School canteens** with one meal a day or three (uses 26 and 27) have a Bbio, alone or as a part of a school building, and `schoolCanteenBbioCeiling` gives their maximum for permits from 1 May 2026. No study has checked them. (AMB-483, AMB-484)
- **Sports halls** of towns and schools (use 25) have a Bbio, alone or as a part of a school, and `sportsHallBbioCeiling` gives their maximum for permits from 1 May 2026. No study has checked them. (AMB-500 to AMB-503)
- **DH of higher education and schools.** Uses 4, 5 and 7 have the DH with their installed equipment, and their highest DH. Higher education can have several groups. (AMB-485, AMB-487)
- **One ventilation unit for several groups** of offices or of higher education is calculated for their DH. (AMB-486)
- **Cep of higher education and schools.** Uses 4, 5 and 7 have a final energy, Cep and Cep,nr. No study of a school has checked them. (AMB-489)
- **Cep of offices and higher education in several groups,** each with its own heaters and tank, also on one ventilation unit. No study has checked it. (AMB-490)
- **Schools with a permit from before 1 May 2026** keep the lump sum for cooling, the lift trips and the lamp factor of the earlier edition. (AMB-491)
- **Groups of offices or higher education that share electric heaters, a tank, lifts or solar panels** have a DH and a Cep. (AMB-492 and AMB-493)
- **Offices with reversible machines and indoor units,** in one or several sets and beside electric heaters, have a Cep. One group of a zone can be cooled and another not. (AMB-494 and AMB-495)
- **Heat stored over the year, closest to official results.** The mean that this storage follows keeps the temperatures of hours 15 to 336 again. Versions 0.17.0 to 0.20.0 kept the temperature of hour 336 instead, after a report that read another list of temperatures than that mean. This was our mistake: we had not tested it on a home with such storage. In the one study that has it, DH goes from 183.6 to 181.4 °C·h in one zone and stays at 95 in the other. (AMB-319)
- **Daylight in rooms, closest to official results.** Where daylight reaches only part of the floor of offices, teaching or canteens, the Bbio divides it a second time, as one sentence of the text prints. In three studies of offices our light was 18 to 22 % too high and is now within 3 %. The Bbio by the text does not change. (AMB-510)
- **Meeting rooms of offices, closest to official results,** keep 500 lux for every permit date, in the Bbio, the DH and the Cep. By the text they have 50 lux from 1 May 2026, which is probably a misprint. No study with such a permit has been compared. (AMB-363)
- **The DH and the Cep of offices, higher education and schools, closest to official results,** follow the rules that offices support or that hold for every building. The Cep had none, and the DH of offices had two. In five studies of offices DH is now within 4 % of the file, where one was 14 % too high, and Cep within about 3 % in four. In the fifth, on a heat network, Cep goes from 8 to 11 % too low, because too much light hid a part of the heat that is missing. The calculation by the text does not change. (AMB-531)
- **The power at rest in cooling of offices and teaching, closest to official results,** is that of the cooling mode, as in homes. In one study of offices the electricity for cooling was 15 % too high and is now 2 % too high, and Cep goes from 3 to 1 % too high. A machine whose file has one entered share for all its modes keeps that share, also in homes. The calculation by the text does not change. (AMB-318 and AMB-560)
- **The Cep of a building for higher education** was predicted and then compared with its study: within 1 % of the file, with cooling 7 % too high.

### Declarations and interface

- **`officeEquipment.energyProfile`** chooses the rules for the Cep of offices and teaching, as `comfortProfile` does for the DH. `closestToOfficialResults` sets both. (AMB-531)
- **`lights`** on each window of a sports hall says whether it lights the hall (`LARGE_ROOM`, or `LARGE_ROOM_EVENLY` for roof windows that are spread evenly) or the `OTHER_ROOMS`, because the two share no daylight. Other uses do not have this field. (AMB-501 and AMB-502)
- **The unheated space around the ducts of offices** is read from the study. It was taken as outdoors, so the DH and Cep of an office study that names such a space change. A space that is missing from the file is named.
- **`importRsee` reads offices in several groups** that share their air, for their Bbio. They were refused. (AMB-470)
- **DH of higher education and of offices in several groups from a study file.** `importRseeOfficeGroups` reads each group with its equipment, also with one ventilation unit for all. The DH of one building for higher education was predicted and then compared: ours is now 9 and 16 % above the file in its two groups. (AMB-488)
- **`importRseeOffice`** reads an outlet with the code of a control by presence or by the number of people beside the factor 1. The code counts, and the report says so. Such a file was refused. (AMB-488)
- **A study whose balanced ventilation unit names an unheated space that the file does not have** is still refused, and the reason now names that space (`VENTILATION_SPACE_MISSING`). Such a file was reported to us.
- **`importRsee` reads schools and higher education** (uses 4, 5 and 7) in one zone, for their Bbio. The permit has to be from the day on which RE2020 applies to the use: 1 July 2022 for schools and 1 May 2026 for higher education. (AMB-471 and AMB-473)
- **The Atelier lowers its summer weather in zone H1c** by 1.095 °C with the rules closest to official results, in every hour of the year for DH. The official file is colder by that amount, [probably by mistake](docs/errors-in-the-text.md#an-error-in-the-weather-of-zone-h1c). DH, and with it the summer allowance in Cep, goes down there: in 33 values of six real studies DH is now 1 to 14 % below that with the official weather, where it was 31 to 109 % above it. By the text nothing changes, and neither do future climates, weather files of your own or the library.
- **The Atelier no longer names a rule that offices do not have.** For the Bbio of a building without homes it said that cooling starts at 50 °C·h. That rule is for homes only. No figure changes.
- **Flats with extraction and a balanced unit in one group have a Cep,** from a declaration and from a study file. Until now they had only a DH. One real study has such a unit, for a common room only. (AMB-434)
- **Heat networks with two substations.** A home study with one substation for the rooms and another for hot water now gets a Cep. Each has its own losses, and those for hot water count all year. One real study with two has been compared, that of the next line. (AMB-497)
- **Heat pumps on extracted air before a heat network.** The Cep of flats whose hot water comes from such heat pumps, with a substation of the network behind them, is calculated, also with a tank of heating water. It was predicted and then compared with one real study: 1.5 % above the file with the rules closest to official results and 1.6 % below it as published. (AMB-498, AMB-499)
- **The Atelier shows the Cep of higher education and of offices in several groups,** beside that of the study, for the building as a whole. Canteens, sports halls and several uses in one building keep their Bbio alone.
- **Beside an opened study the Atelier says how much its own weather moves the figure**, for the Bbio, DH and Cep, from the real studies that we calculated with both weathers. In DH it depends on the zone.
- **The Atelier opens offices in several groups, schools and higher education** from a study: the Bbio of the study, ours beside it and its pictures. For higher education and offices in several groups it also shows the DH of each group beside that of the study, or says why there is none. It says why it has no Cep of its own, and no DH of schools, and how many studies of that use were compared: one of higher education, and none of schools or of offices in several groups.
- **`importRsee` reads school canteens and sports halls** (uses 25, 26 and 27) for their Bbio, with permits from 1 May 2026. We have seen no real file with these uses, and the numbers of the rooms of sports halls are uncertain. (AMB-504 and AMB-505)
- **`importRseeUses` reads a building with several uses,** such as a school with its canteen and sports hall, for the Bbio of the building and of each part. (AMB-506)
- **The Atelier opens canteens, sports halls and buildings with several uses** from a study, for their Bbio, with one part at a time in the picture. It says why their DH and Cep are missing.
- **The kWh beside the months of a large building are no longer cut off in the Atelier.** They stand in MWh where four digits do not fit.
- **The share of a tank that its second heater warms** counts from a study file only when the file marks it as entered, and is one half otherwise. A share beside the code of the default was used before. One office changes: its hot water goes from 44 to 1 % above the file, and its Cep from 2.5 % above to 2 % below. (AMB-496)
- **`importRseeOfficeGroups`** also reads what the Cep of each group needs, with heaters, tanks, lifts and panels that the groups share.

## 0.20.0

### Calculated results

Results of a declaration that 0.19.0 accepts change in one case: the DH of homes that store more heat over two weeks than over a day, with their Cep. The DH of an office study can also change where the file has the machine below.

- **Heat stored over two weeks** now follows a mean of 24 temperatures, and not of 25 divided by 24 as the equation prints. DH was too low in homes that store more heat over two weeks than over a day. In our studies the DH closest to official results mostly rises by 0.5 to 3 % there, and a few values fall, by up to 6 %. Other homes in the same building can change a little, and Cep by up to 0.15 %. (AMB-047)
- **Compared with real studies**, 73 of 107 values of DH are now within 1 %, where it was 60, and all are within 4 %.
- **Offices with one machine for heating, cooling and hot water** have a Cep, as published, from a declaration and from a study file: an air-to-water machine that warms and cools a floor and warms a tank, with or without an electric element. (AMB-415 to AMB-419)
- **Offices with fan coils, floors and electric heaters on several circuits of water** have a Cep, as published: machines on outdoor air that heat and cool, common pipes, and coils that warm, cool or keep frost from the ventilation unit. (AMB-422 to AMB-425)
- **Compared with one study file with such circuits and a lift**, after a prediction. Cep is 11 % above the file as published: light is 31 % too high, heating 17 % and cooling 14 %. Hot water, fans, pumps and the lift agree within 3 %, or within the rounding of the file. No rule was made for it.
- **Lifts of offices** count in their Cep. (AMB-421)
- **The office with one machine was compared with one study file**, after a prediction. Cep is 2.5 % above the file. Hot water is 44 % too high, cooling 15 % too high and heating 5 % too low. No rule was made for it.
- **The DH of offices** counts the heat of the pipes and the tank of that machine. In that study DH rises by 0.7 %.
- **Hot water from a heat network without a tank, through a loop**, is read from a study file for DH and Cep, also for two zones or several groups. For DH the substation may heat the water alone. No real study with this has been compared yet. (AMB-437, AMB-438)
- **An office study that names a kind of humidifier** without humidifying in winter now has a Cep. This was refused.
- **The Bbio of a fifth office** was predicted and then compared: 10 % above the file, nearly all of it light. In three of five offices light is about 20 % too high, in rooms that daylight hardly reaches. The cause is not known.
- **The DH of that fifth office** was predicted and then compared too: 6 % above the file with the closest rules and 20 % above it as published. No rule was made for it.
- **DH of offices in several groups of one zone.** `simulateGroups` also takes a study of each group of offices with its own equipment, and gives each its own DH. No official result of such offices has been compared yet. (AMB-481)
- **A study file of offices whose ducts lie partly in the heated volume**, with different shares for supply and extract, now has a DH. This was refused. (AMB-420)
- **Electric hot-water tanks of offices outside the heated rooms** are calculated. Only their pipes warm the rooms. (AMB-396)

- **Buildings for higher education and research** (use 7) have a Bbio from a declaration. (AMB-471 to AMB-475)
- **Compared with one study file of that use**, after a prediction. Bbio is 0.2 % above the file with the closest rules, partly by chance: heating is 4 % too low and cooling 13 % too high.
- **Primary and secondary schools** (uses 4 and 5) have a Bbio from a declaration. No study has checked them yet. (AMB-478 to AMB-480)
- **Teaching as a part of a building.** `simulateBbioParts` also takes primary and secondary schools and higher education, each with its own maximum by the date of the permit. Several uses in one building have not been compared with an official result.
- **Light of meeting rooms in offices.** For a permit from 1 May 2026 they have the 50 lux that the text prints, which is probably a misprint for 500, and the result says so. Offices with a permit from 2026 are no longer refused. (AMB-363, AMB-482)
- **A certified or justified power at rest of exactly 0** in the heat pump of a study file is accepted, and the report names the doubt. (AMB-476)

### Declarations and interface

- **`roomLighting`** is the new name of `bureauxLighting`, the rooms of a group. The old name is still read.
- **`higherEducationBbioCeiling`** gives the highest Bbio of use 7, and **`schoolBbioCeiling`** that of schools. (AMB-474 and AMB-479)
- **`officeEquipment`** takes that machine with its floor, cooling and tank. `importRseeOffice` reads them.
- **`officeEquipment.heating`** takes the kind `AIR_TO_WATER_CIRCUITS`, which describes its own emitters: leave out `heatingEmitter` beside it. `officeEquipment.lifts` and the coils `frostProtection` and `precooling` of the ventilation unit are new, and `lifts` is a use in the energy and the Cep of offices. `importRseeOffice` reads them too.
- **The Atelier** shows the Cep of such offices with their cooling, and says how far it was from the file in the five offices that we compared.
- **Homes and offices in one building of a study file**: `importRseeParts` reads them as two parts. It gives the Bbio of the building and the DH of each part, and says why when equipment that serves both leaves no DH. There is no Cep yet. None of our studies describes one, so this was not compared with official results. (AMB-460 to AMB-464)
- **The Atelier opens such a building**: the Bbio of the whole beside that of the file, and then the homes or the offices with their own pictures, Bbio and DH. It says why there is no Cep, and that no such study has been compared yet.
- **With a study open, the Atelier says that a margin or an excess under the headline is ours**: that headline is about the figures of the study. A study with groups in two zones keeps what the groups share when the page is reloaded.
- **Offices with several groups** that share their air have a Bbio, through `bbio.sharedZoneBbio`. No official result of such offices has been compared yet, and a study file with them is still refused. (AMB-470)
- **`simulateBbioParts`** also takes two zones of flats in one part, parts without `regulatoryInput` (the report then has no maximum) and the rules closest to official results. It now refuses what `simulate` refuses: a Venetian blind beside an unheated space, and a sunlit space that also touches rooms outside the part.
- **Offices declared as a part of a building** (`scope.kind: 'building-part'`) are accepted by `compileBioclimatic`. They have a Bbio and a DH, and no Cep (AMB-463).
- **A study file is no longer refused** for the noise class of a window that does not open (AMB-446), for `0.0` where only 0 is accepted (AMB-447), or for a tilt at most half a degree outside its range, such as a floor at 179.9° (AMB-448). The report of the import says so for the first and the last. A wall that really leans outwards is still refused.

## 0.19.0

### Calculated results

Results of a declaration that 0.18.0 accepts change in two cases only, both in the results closest to official: a building with trees that lose their leaves before its walls or roof, and the DH of a home with a zone of 3 m or more in height, with its Cep through the cooling that a high DH adds. The published calculation gives the same. Study files with such trees, offices with hot water, and one generation of tanks for several groups are read differently, which can change both.

- **Closest to official results** now lets air pass between the storeys of a home in DH too, from 3 m of zone height (`air-between-storeys`), as in Bbio and Cep. The house that the page opens with goes from 215 to 217 °C·h. Hourly results of three tall blocks of flats that somebody else compared show it. In our studies DH moves between 1.4 % down and 4.9 % up, and Cep by at most 0.12 %. (AMB-366, [issue 452](https://github.com/bartcortooms/libthbce2020/issues/452))
- **What the tanks of several groups lose** is shared by floor area, also when each home has its own tank. The import of a study file does this for DH and Cep. In one building DH rises by 2 % in one group and falls by 8 % in the other. (AMB-367)
- **The comparison of DH with real studies** now uses their real heating and hot water: 60 of 107 values are within 1 %, 100 within 3 % and 105 within 5 %. One of them comes from the study for DH alone.
- **A heat pump on extracted air** that heats the rooms and the hot water of one home is calculated for DH and Cep, with or without outdoor air in the mixture (Annexe III §§16.6 and 16.7). (AMB-374 to AMB-378)
- **A study file with such a machine in each home** is read, on extracted air alone, also when one generation serves several groups. The one file that has it was predicted first: DH is within 5 % in its seven groups with the closest rules. Its Cep is 7 % above the file with the closest rules, by the heating and by the light of a closed car park. No rule was made for it. (AMB-379)
- **A building of flats in two zones with several groups** has a DH for each group and a Cep, from declarations and from a study file. (AMB-430)
- **Homes of one group may have different heat pumps**, each home with its own machine and tank. Study files with them open for DH and Cep. (AMB-431)
- **Balanced ventilation with a heat exchanger in homes** is read from a study file, for DH and Cep: one unit for each home or one for all. No real study with such units has tested it yet. A coil on hot water or a humidifier in the unit still stops Cep. (AMB-432, AMB-433)
- **Electric coils in that ventilation**, which warm the fresh air or keep frost out of the heat exchanger, are calculated for DH and Cep and read from a study file. No real study has tested this yet either. (AMB-435, AMB-436)
- **Flats with extraction and a balanced unit for a common room** in one group have a DH, from a declaration and from a study file, and no Cep. The one file that has it was predicted first: DH is 2 % below it with the closest rules and 11 % above it as published. The unit itself changes DH by 1 % only. (AMB-434)
- **Offices have a Cep**, as published, from a declaration and from a study file: electric heaters, air-to-air machines that only heat, or a heat network, with electric hot water, lamps, fans, pumps, car parks and solar panels. (AMB-396 to AMB-399, AMB-410 to AMB-413)
- **Compared with four study files of three projects**, after a prediction. Cep is 3 % and 4 % above the file in two, and 17 % below it in the two files of the third. Trees that our import left out were a part of the cause. With them it is 8 % below. The rest has no known cause.
- **The DH of offices** counts the heat of electric hot-water tanks and their pipes. (AMB-390, AMB-396)
- **Trees on the horizon in a study file** are read with the season of their leaves, for homes and offices. They were left out with a note. The calculation closest to official results keeps their shade on walls and roofs. (AMB-414, AMB-365)
- **Study files that were refused for a detail** now open, as reported to us from other studies. No study that opened before changes.
  - A flat window may have a horizon that is not the same all round. It counts from the direction in the file. (AMB-440)
  - Walls and windows of 0 m² are left out. (AMB-441)
  - An opening height above 15 m counts as 15 m where the text lets it be entered, and nowhere else. (AMB-442)
  - Ceiling fans may have 0 or nothing as the part of the floor area in use. (AMB-443)
  - An engine input written for hourly results may have its extra settings at 0. (AMB-445)
- **Ceiling fans** may serve all rooms in use, exactly 60 % of the floor area of a house by day or 40 % at night. This was refused. (AMB-444)

### Declarations and interface

- **`simulate` gives the energy of offices** in `report.office`, with `finalEnergy`, `cep` and `cepNr`. `importRseeOffice` reads the equipment for it, and says in `withoutCep` why a file gives no Cep. `hours.office` has the hours.
- **The Atelier shows the Cep and Cep,nr of an office study** beside those of the file, with its uses of energy, over the year and down to one hour. Where equipment is not calculated, it says which. This Cep follows the published text with both choices of rules.
- **The RSEE export** writes trees with the season of their leaves.
- **`position.lossShare`** of a tank in the heated volume is the part of its loss that counts for its group, 1 when left out. The fast calculation refuses it.
- **`exampleExtractHeatPump()`** gives an example of a house with such a machine.
- **The Atelier** names every rule of the calculation closest to official results under « Ce qui change », where it can change something in the building. Seven were missing, among them those for boilers, for two hot-water tanks and for windows when people come back.
- **A building in two zones or several groups** now also gets the rules for its equipment in that list.
- **`simulateZonesOfGroups`** calculates several groups in two zones together, and `importRseeGroups` reads such studies. The Atelier shows them.

## 0.18.0

### Calculated results

Results of a declaration that 0.17.0 accepts change in one case only: the Bbio closest to official results of a building with a horizon that shades its walls or roof. The published calculation gives the same. The fast calculation follows the library, and refuses more.

- **Closest to official results** no longer shades walls, roofs and floors by the horizon in the Bbio (`no-horizon-on-walls`), as was already so in DH. In the housing studies that we compared Bbio changes by at most 0.6 %, on average by −0.08 %. This was reported to us from hourly results; our own studies do not settle it. (AMB-365, [issue 453](https://github.com/bartcortooms/libthbce2020/issues/453))
- **Offices have a DH**, from a declaration and from a study file: installed lamps, ventilation on a clock, extra ventilation, water that evaporates in the stale air, airing by hand, windows that open automatically by the default settings of the text, and the highest DH allowed. Cep is not calculated for them. (AMB-385 to AMB-395)
- **Closest to official results, DH of offices** has one rule: the winter solar factor on walls and roofs, as in homes. It rests on few files.
- **Compared with five study files of four projects**, after a prediction. With that rule DH is within 1 % of the file in one project, 9 % below it in another and 13 % above it in a third. In the fourth there is almost no DH, as in its files. We know no cause for the 13 %.
- **A home with ceiling fans that is cooled beside a heat pump for heating and hot water** has a Cep. The fans count for the DH and stay off in the Cep (Annexe III, p. 993). (AMB-056)
- **Ceiling fans with a thermostat or a fully automatic control** are calculated for DH and Cep, from a declaration and from a study file. With the rules closest to official results a thermostat starts at the setpoint, as a fan worked by hand does; for a thermostat this rests on hourly results that were reported to us. We have not compared these two controls with a study of our own. (AMB-400 to AMB-402, [issue 455](https://github.com/bartcortooms/libthbce2020/issues/455))
- **More study files open for DH and Cep:** a building in two zones when one record holds the gas boilers of all homes (AMB-370) or when a glazed hall or other sunlit space touches both zones (AMB-371), and homes of one group with different equipment, such as gas boilers of several sorts beside electric heaters and tanks (AMB-372). The two studies that had these were predicted first: Cep is within 0.3 % of both files, and DH 2 % and 4 % below one and 8 % above the other, where it is low.
- **A negative temperature coefficient of solar panels in a study file** is read as the loss that the method asks for. (AMB-373)

### Declarations and interface

- **`no-horizon-on-walls`** can also be asked for in Bbio and Cep. The closest Cep does not take it.
- **The Atelier** says that the horizon shades windows and thermal bridges in the calculation closest to official results. It named the windows alone.
- **The Atelier shows the DH of an opened office study** beside that of the file, with its pictures and its calculation. When the equipment cannot be read it says why, and the Bbio stays. The Cep of offices is not calculated.
- **`closestToOfficialResults`** also applies to the DH of offices, with its one rule.
- **`simulateZones` and `simulateGroups` take a sunlit space that several zones or groups touch**, for DH and Cep.
- **The Atelier** names the heat of the flue gas of a gas boiler, and that of radiators with computers, in the picture of the Cep. It said that this heat came from the air.
- **Each type of ceiling fan takes a `control`**: `MANUAL`, `THERMOSTAT` or `FULLY_AUTOMATIC`, the last two with `thresholds` (`stopDrop`, `maximumRise`, `startRise`) and a fully automatic one with `absoluteTriggerC`. The method has no usual values for them, so they are required; only `startRise` of an automatic control is 0 when left out. A single fan beside a boiler, a heat pump or air conditioning may have any of the three.
- **`officeEquipment`** describes the ventilation, slow inertia and automatic windows of an office, and its rule for DH. The rooms of `bureauxLighting` can have `lamps`.
- **`importRseeOffice`** reads what the DH of offices needs from a study file. `importRsee` still reads what their Bbio needs.
- **`libthbce2020/fast` does not answer for a study that the library refuses.** The library begins the year for it, and its objection comes back with the new code `LIBRARY`. This takes about 1 ms for the Bbio, 6 for the DH and 10 for the Cep. Rooms or heating water outside −50 to 100 °C, and windows that lose more heat than Eq. 361 allows, give `STOPPED`.

## 0.17.0

### Calculated results

Results of a declaration that 0.16.0 accepts change in four cases only: the Bbio closest to official results of a home with windows that open, the DH closest to official results of a home that stores more heat over the year than over two weeks, the Cep closest to official results of homes with a gas or wood boiler that makes hot water, and the Bbio of a home beside an office. Some houses above 800 m that got no DH and no Cep now get them. The homes in the study files that we compared are read as before.

- **Offices alone** have a Bbio, from a declaration and from a study file with one zone and one group. DH and Cep are not calculated for them. (AMB-360 to AMB-363)
- **Closest to official results** has one more rule for Bbio, reported to us from hourly results: when people come home to a room that cools down, the windows are half open in that hour (`windows-on-return`). Bbio changes by at most 0.5 % in the study files that we compared, up or down, and is a little closer to them on average. The results by the text stay as they are, and so do DH and Cep. (AMB-364)
- **Heat stored over the year, closest to official results** (`slow-storage`): the mean that this mass follows now keeps the temperature of hour 336 of the year, and no longer those of hours 15 to 336. This was reported to us from hourly results. In the one study that we can compare, DH rises by 2.1 and 1.0 %, no more than a tiny disturbance does there. Cep can change through the cooling that a high DH adds. The results by the text stay as they are. (AMB-319)
- **Two hot water tanks in a row, closest to official results:** a new rule for Cep, where a heat pump and a boiler have a tank each. Hot water leaves in steps of a quarter of the second tank, not of the smaller one (`draw-by-second-tank`). It was found on one study, where Cep goes from 5 % too high to within 0.3 %. The results by the text stay as they are. (AMB-380)
- **Hot water of boilers, closest to official results:** the rule `hot-water-at-full-load` now also holds for wood boilers and for boilers behind heat pumps, and what a boiler loses at rest counts as fuel as it is. With a gas boiler in each home Cep rises by 0.2 to 0.4 %, in one study and in our example. With wood boilers it rises by 1.5 and 1.8 % in the one study that we have. The results by the text stay as they are. (AMB-381)
- **An office beside a home** now has the blinds and the humidity of offices, not those of homes. In our example Bbio goes from 122.405 to 122.399. (AMB-360)
- **A house high in the mountains** gets its DH and Cep also when the correction for altitude makes the air slightly drier than dry. Both stopped there before, and the Bbio did not. The published calculation and the one closest to official results both go on. (AMB-368, [issue 426](https://github.com/bartcortooms/libthbce2020/issues/426))
- **Known differences with study files of offices.** Four studies were predicted first. With the closest rules, Bbio is within 1 % of the file in two of them and 4 and 6 % above it in the others. Those two have about a fifth too much light, and one has 19 % too little heating and 83 % too much cooling. We found no cause in the text. [The comparison](docs/validation.md#offices-bbio-predicted-first) says what we looked at.

### Declarations and interface

- **Offices have usage 3**, their number in Annexe III Tableau 4. The library wrote 16, which is a restaurant there. A saved part with 16 and `bureauxLighting` is still read as an office.
- **`importRsee` reads a building of offices**, with notes such as `OFFICE_AIRFLOW_DIFFERS`, `LIGHT_SHARES` and `MEETING_ROOM_LIGHT`. It refuses offices with a permit from 2026.
- **`libthbce2020/fast` refuses with the code `STOPPED`** where it threw an error for a house, such as one with an electric tank that stays too cold.

## 0.16.0

### Calculated results

Results of a declaration that 0.15.0 accepts change in one case only: the Cep closest to official results, with a gas or wood boiler. The published calculation gives the same. The recorded results of our examples are the same. From a study file, the hours of the fans can differ.

- **Closest to official results** has a new rule for Cep: the electricity of a gas or wood boiler follows one line from rest to full load (`boiler-electricity`). Cep changes by at most 0.2 % in the studies with gas boilers that we compared. (AMB-353)
- **Closest to official results** has another new rule for Cep: a wood boiler whose loss at rest is a default takes that of the method of 2012 (`wood-boiler-loss`). It rests on one study, on which it was found. As published, Cep is 72 and 80 % above that file. (AMB-339)
- **Study files with such wood boilers** get their Cep, with the note `WOOD_BOILER_DEFAULT_LOSS`. It was a refusal before. Fuel code 1 is read as pellets. (AMB-281)
- **The hours of the fans in a study file** follow the control of the outlets: 7 hours a week with a timer. The 28 hours that some files give belong to hybrid ventilation and are no longer used. Three of the studies that we compared change. (AMB-198)
- **Study files with electric tanks** get their Cep, also when other flats have heat pump water heaters. (AMB-345)
- **Electric towel rails with typology 5** are read from a study file, with 0.20 of their heat to the air. (AMB-346)
- **Water heaters that serve both zones of a building** are calculated for Cep when both zones draw from them by floor area. (AMB-347)
- **Study files with heat pumps that only heat floors or radiators** get their Cep, also for a whole building and for two zones. (AMB-350)
- **Study files whose heat pumps also cool the floors that they heat** get their Cep too. We could compare one, predicted first: with the closest rules it is 0.2 % below its file, and as published 4.0 % below. (AMB-352)

### Declarations and interface

- **An electric element** can be the `generator` of a sort of water heater. (AMB-345)
- **A heat pump that only heats the rooms** can serve all flats of a building and two zones, with common pipes: `installation.homes`. (AMB-348)
- **A heat pump on outdoor air that heats floors can also cool them**, for a house, for all flats of a building and for two zones: `REVERSIBLE_AIR_WATER_HEAT_PUMP` with `installation.cooling`. The fast calculation refuses it. (AMB-351)
- **Electric heaters beside such a heat pump**, such as towel rails, can stand beside its floor or radiators: `installation.electricEmitter`. (AMB-349)
- **The fast Cep refuses electric heaters beside the radiators of a heat pump** with `EQUIPMENT`, as the fast DH does. It threw an error before.

## 0.15.0

### Calculated results

- **Closest to official results** has one more rule for Cep: in cooling, a reversible air-to-air machine takes the power at rest of its cooling mode in place of that of its heating mode (`cooling-standby`). It is the share that the file enters for cooling, or 1 % of the power absorbed in cooling. In two studies with such a machine the electricity for cooling rises by 9 and 15 %, and Cep by 0.6 and 3 %. A machine with default values can also use less than before, because 1 % of its cooling power can be less than 2 % of its heating power: in our example with an air conditioner the electricity for cooling falls by 2 % and Cep by 0.6 %. The results by the text stay as they are. (AMB-318)
- **Closest to official results** has one more rule for DH, for homes that store more heat over the year than over two weeks (`slow-storage`). The mean that this mass follows almost stands still from the third week of January. In the one study that we could compare, DH is about twice as high with it, and close to the file. It rests on that study alone. Cep can change through the cooling that a high DH adds. Homes without such storage do not change, and neither do the results by the text. (AMB-319)
- **Study files with a class of yearly heat storage open.** The codes 3 and 4 of `Type_Inertie_Annuelle` have no meaning in the text. Where the file writes the capacity and the exchange area of the Th-Bat class light or medium beside them, these are read as entered values, and the report says so (`ANNUAL_INERTIA_CLASS`). Such files had no DH and no Cep before. No other study changes. (AMB-284)
- **Radiators that heat with computers** (Annexe III §16.14) are calculated, alone or beside ordinary electric heaters, in a declaration and from a study file. The results show the electricity of the computing that the method does not count. Such study files had no Cep before. The fast calculation refuses their Cep with `EQUIPMENT`. (AMB-332 to AMB-335)
- **A heat network substation without a tank** is read from a study file, for DH and Cep. It heats the radiators of the building, and its hot water at the moment of use, for one zone or two. When the taps name a hot-water network that the file does not hold, and nothing else can heat the water, they are led to the substation without pipes, and the report says so. Such files had neither figure before. (AMB-337)
- **Two more sorts of radiators on a water circuit** are read from a study file. Their pipes run outdoors when they leave the heated volume and the file names no space around them (`OUTDOOR_PLANT`, AMB-330). Radiators with a class of variation in space that the text lists for blown air keep that class (`RADIATOR_CLASS`, AMB-331). Such files had no Cep before.
- **An exchange area of zero for the two-week heat storage** is accepted where the class stores nothing beyond the daily inertia. It was refused before. (AMB-336)

### Declarations and interface

- **The share of the cooling mode for the power at rest** of a reversible air-to-air machine can be declared as `cooling.idleRatio`, and an import reads it from a study file. Only the new rule uses it. (AMB-318)
- **A study file whose results count no hot water** is recognised (`fileResults.withoutHotWater`). The import says so, and the Atelier no longer sets our Cep beside that one as if both counted the same. (AMB-338)
- **Radiators can be declared with a class for blown air**, with `classOfOtherEmitters: true`. (AMB-331)
- **In the Atelier a DH beside a choice** appears once, when the library has calculated it, and no longer changes. A range stays as it first appeared.
- **Where WebAssembly is not available** the page no longer stops with a few years still to calculate.

### Correction of the notes of 0.14.0

- **The fast Bbio can differ by more than 0.1 point from the library.** With the rules closest to official results the difference can be up to about 4 points, in a few houses where the start of cooling hangs on a rounding difference. The Bbio of the library can jump as much there. No result changes. ([How sure a Bbio is](docs/fast.md))

## 0.14.0

### Calculated results

- **More study files get their Cep or open at all.** Each case has a note in the import report, and no study that was calculated before changes.
  - Hot-water pipes to the taps outside the heated volume, behind heat pumps that heat the rooms and the water: Cep counts what they lose. A declaration can have them too, in `secondary.outsidePipe`. (AMB-266)
  - A heat pump water heater that takes its air from the ventilation unit of another zone or group of flats. One generation with a water heater for each flat may serve several groups. (AMB-286)
  - A heat pump on radiators with the emitter class of heavy floors or of air gets that of radiators. One that makes water of a constant temperature is calculated at that temperature, also when the radiators need warmer water. Cep may then be too favourable, and the report says so. (AMB-287)
  - Flats that air crosses in winter and not in summer, according to the file: it crosses them in neither. (AMB-285)
- **More flats with air conditioning** get their Cep from a study file. The indoor units of a flat may hang on several reversible air-to-air machines, and one machine may serve two groups of a zone. The cold coils of units with ducts may follow the need, and then dry the air much less. The rooms without a unit may have electric heaters of two sorts. A default variation in time of the cooling is read, and so is a default auxiliary power beside a written share. Such files were refused before. No other result changes. A declaration has the new fields `share`, `homes` and `otherGenerations` for a reversible machine, `modulatedCoils` for its fans, and `heaters.outOfReach` with `outOfReachM2`. (AMB-270 to AMB-273)
- **More study files with a heat pump and radiators open.** Several sets of radiators in one group are read as one when they differ in nothing but their size (AMB-276). Several kinds of electric heaters can stand beside them, in a declaration too with `otherHeaters` (AMB-277). A tank whose second heater has a share of 0 has four equal layers, and the import report says so (AMB-275). Such files were refused before. No other result changes.
- **Study files with an air-to-air machine that only heats open.** The machine can have the emitter class of fan coils, and its indoor units can detect people (AMB-278). It can also heat the water of the tank (AMB-291). An electric heater can have a convective share of its own, `convectiveShare`, in a declaration too (AMB-279). Such files were refused before. No other study changes.
- **A heat pump water heater that stays below 55 °C for more than a week** no longer stops the calculation. The result carries the message of the method, as `setpointAlert` with the tank and as a sentence in `diagnostics.messages`. The tank of a heat pump that also heats the rooms has that sentence too, where nothing said it before. (AMB-290)
- **Permits of 2022 and 2023** get their Cep, Cep,nr and the ceilings of a house, in declarations and study files. RE2020 applies to homes from 1 January 2022, and an earlier permit is refused. The figures are those of the same house with a permit of 2024: the conversion factors, the calculation of homes and the ceilings did not change between them. (AMB-288)
- **One outdoor unit for the rooms and the hot water** gets its Cep, from a study file or a declaration. It heats the air of the rooms and the tank, and can cool. Hot water comes first in each hour, and the rooms get the time that is left. Its indoor units may share rooms with electric heaters, by the shares that the file writes. If these are not the shares of the method, the report says so. Such files were refused before. No other result changes. A water heater has the new power at rest `THAT_OF_THE_ROOM_MACHINE`, and indoor units have the new emitter `NON_DUCTED_AIR_UNITS_AND_HEATERS_BY_SHARE`. (AMB-300 to AMB-306)
- **Flats on wood boilers** get their Cep and Cep,nr. Wood boilers outside the heated volume can take the place of the shared gas boilers, with the same tank, pipes and loop, for one or two zones or several buildings. An import reads them from a study file. If the file marks their loss at rest as a default, the import gives no Cep (`WOOD_BOILER_DEFAULT_LOSS`): with the default as printed, Cep was far above the official results in the one study compared, and the cause is not known. A declaration with that default is calculated, and its report says so. No result that existed changes. ([how to declare them](docs/collective.md#on-wood-boilers), AMB-280 and AMB-281)
- **Flats on heat pumps with a gas boiler that has a tank of its own** get their Cep and Cep,nr. The hot water runs through the tank of the heat pumps and then through that of the boiler. The declaration, `importRseeEnergy`, `importRseeZones` and `importRseeBuildings` take it. No result that existed changes. (AMB-282 and AMB-283)
- **Such a plant among the heated rooms** opens in a study file, with one tank or two, for one zone or two. Its losses warm the rooms. Before, such a file had no Cep, and with two zones no DH. (AMB-307)
- **The opening height of a house with two storeys** follows the text in our examples and in the described house of the Atelier: above 4 m, from the bottom of the lowest to the top of the highest window that opens, it is the real height in place of 1.5 m. DH falls by 2.4 to 3.7 % in our three examples with two storeys, Bbio changes by at most 0.13 % and Cep by at most 0.03 %. A declaration that gives a height keeps its result. A house saved in the Atelier holds no height, so its figures change when it is opened again. The example house of the page goes from 265 to 239 °C·h by the text, and from 244 to 215 close to official results. A lower DH also lowers the cooling allowance in Cep, and the heating season can start earlier: over the houses and equipment compared in the Atelier, Cep moves by −0.8 to +0.1 %. (AMB-238)
- **Windows on days outside the adaptive comfort period** open and shut by the cooling setpoint alone in the calculation of DH, as the text says (p. 1402). The comfort limit could raise that by up to 0.08 °C on a few days beside the period. In our electric example DH moves by less than 0.001 °C·h in the eight official climates. None of the recorded results changes, and the results closest to official ones do not either. (AMB-048)
- **The windows of a house with air conditioning** stay shut in the cooling season of the group itself, from 9 h on its first day to 9 h on its last. Before, they followed the machine, which starts and stops at the next midnight. Cep rises by 0.01 to 0.17 in two examples with cooling. A house without cooling does not change, and neither do Bbio, DH and the results closest to official ones. (AMB-077)
- **A heat pump with an electric element or a boiler in the same tank** starts as soon as hot water is drawn. Before, it could wait an hour for a second condition that the text gives only to a tank with one heater (Eq. 1814). In one study with heat pumps for rooms and water the electricity for hot water falls by 1.5 to 2 %, and in another building it rises by 5 %. Most other studies do not change. (AMB-312)
- **A default tank loss in a study file** follows the kind of tank that the file writes, also for a heat pump. A tank that the file calls electric loses less than another one by Tableau 282. Electric tanks that lie can now be read too. DH and Cep of such studies fall. (AMB-311)
- **The bath in a study file** is read by the rows of Tableau 275: 3 is an ordinary bath and 4 a large one. Before, 3 was a large bath, which takes 2 % more water, and 4 was refused. The energy for hot water falls by about 1 % in studies with a 3, most of the real ones that we have. (AMB-313)
- **A tank that has just been heated is at 55 °C.** A rounding could leave it a hair below, and an electric tank, or a heat pump with an electric element in its tank, then started again an hour later. DH and the energy for hot water of such houses change a little. An electric tank with a thermostat without play was refused for it, as too cold for more than a week, and is now calculated.
- **The pump of a solar water heater stands still when the tank is at its highest temperature**, for every height of the exchanger. A rounding in the mean along the exchanger could leave it a hair below, and the pump then ran on. In our example with a maximum of 62 °C and an exchanger up to 55 % of the tank, Cep falls by 0.2 and DH by 0.4 °C·h. (AMB-123)
- **A floor cooled with the ground, with equal flows on both sides of the exchanger.** A rounding in one of them changed the coldest water that the exchanger can make, by 0.65 °C in one hour. In our example DH moves by at most 0.05 °C·h, and Cep not in its first five decimals. (AMB-138)
- **Closest to official results** has one more rule for Cep: outside the heating season a gas boiler makes hot water at full load for a part of the hour (`hot-water-at-full-load`). Gas for hot water rises by 2 to 3 %. The results by the text stay as they are. (AMB-314)

### Declarations and interface

- **The opening height of a described shape** can be left out: `openingStackHeight` then follows from its windows. Where a shape or a drawing declares a height that its windows contradict, `assumptionWarnings` says so, with the new reason `OPENING_HEIGHT_NOT_THAT_OF_THE_WINDOWS` and a `message`. (AMB-238)
- **A house over a ventilated crawl space** (« vide sanitaire ») can be declared: `envelope.crawlSpace` takes the place of `envelope.slab` in a `House`, a described shape and an envelope without equipment. It gives Bbio, DH, Cep and Cep,nr, and `exportRsee` writes it. `crawlSpaceFloor` calculates the U of such a floor alone. In TypeScript `envelope.slab` of a `House` can now be absent. No result of an existing declaration changes. ([the guide](docs/houses.md#a-house-over-a-crawl-space), AMB-295 to AMB-297)
- **Ceilings of flats.** `flatCeilings` gives the maxima of Bbio, Cep, Cep,nr and Ic énergie of a building of flats by permit date, with every coefficient. A study of flats can declare them in `limits.maxima`. (AMB-289, AMB-299)
- **Ceilings in the report of an import.** `report.ceilings` has the ceilings of the house or the flats, the facts of the file that they follow from, and what is missing. No calculated result changes. (AMB-298)
- **A fast Bbio, DH and Cep, experimental.** `loadFast` from the new entry `libthbce2020/fast` gives the Bbio of a compiled study and its three needs, 50 to 100 times faster than `simulate`, and the DH, Cep and Cep,nr of a full study with common equipment, air conditioning included, about 60 times faster. It takes the published method and the rules closest to official results, for a house in one zone. It refuses anything else with a code, and the library then calculates it. The Bbio agrees with the library within 0.1 points and the Cep within 0.2 kWh/m² in the houses compared. Half of the DH agree within 0.001 °C·h. In some houses they differ by several °C·h, by 12 at most so far, where the DH of the library itself jumps as far when a wall changes by one part in a hundred billion. `simulate` does not change. ([the guide](docs/fast.md))
- **The Atelier answers sooner.** The figures beside the choices of a setting, the list of settings and the range of a described house use the fast calculation where it knows the house. The library still gives the house on screen, and every choice ends with its figure. ([how the page uses the two](docs/studio/changes.md#try-a-change))

## 0.13.0

### Calculated results

- **The power of a solar inverter that nobody declared** follows the peak power of the panels as it was entered, before the margin for values that are not certified. The inverter is larger, so its load is lower. Nothing changes for certified panels or a declared inverter. The Cep of our two examples with declared panels and such an inverter rises by 0.3 and 0.4 %. (AMB-237)
- **Closest to official results** has five more rules for Cep. A gas water heater without a declared loss at rest has none (`no-gas-default-loss`). A heat pump on outdoor air without measured values keeps 60 % of its COP at −7 °C (`heat-pump-in-frost`). The equipment follows the season of its group within the hour (`season-at-once`). The curve of an inverter without data is read at the listed loads alone (`inverter-points`), and panels send less heat to the sky (`panel-sky`). They stood in the register before, but could not be calculated with. ([the register](docs/official-results.md#the-differences))
- **More study files open.** A thermal bridge to an unheated space which the file does not have counts as one to the outside (AMB-241). Groups of one zone with different values of airtightness take their mean by area (AMB-242). A heat pump water heater can have a compressor of variable speed (AMB-243). Such files were refused before, and each case has a note in the import report. No other study changes.
- **Closest to official results** has one more rule for the Bbio of homes (`cooling-start`): cooling starts at 50 °C·h of excess heat instead of 40, and an hour with somebody home counts the excess of the hour before. The figure of 50 has no source in the text. It changes 17 of the 62 real buildings that we compared outside one study with automatic Venetian blinds, each by less than 0.7 %. The published calculation does not change. ([the register](docs/official-results.md#the-differences))
- **A roof of exactly 10°** counts as flat in the closest calculation, and in `roof-by-slope`.
- **Automatic Venetian blinds in a study file without limits** are read as automatic. The text gives no value for the light and the wind from which they move, so 15,000 lux and no wind limit are assumed, and the report says so (`VENETIAN_LIMITS_ASSUMED`). Before, they counted as worked by hand in Bbio, and there was no DH or Cep. In the one study with such blinds that we compared, the published Bbio is 9 to 12 % lower than before. A supplied `automaticProtection` still comes first. A clock or limit that cannot be used now blocks DH and Cep as `PROTECTION`. (AMB-212)
- **Closest to official results** has two more rules, for automatic Venetian blinds alone. The blind does not change the U-value of its window, in Bbio and DH (`blind-u-value`). In DH it works as in the Bbio, with slats at 45° and without the share of people of Table 34 (`blind-as-in-bbio`). They follow from one study with four buildings. The published calculation does not take them, and blinds worked by hand do not change. ([the register](docs/official-results.md#the-differences))
- **Opening height of windows in a study file.** `importRsee` takes 1.5 m, as the text does, unless the height in the file is above 4 m and belongs to a house, or to flats where the file marks it as entered. It took every height before. Bbio, DH and Cep of such a study change, in flats mostly upwards. (AMB-238)
- **Closest to official results** has two more rules for Bbio, DH and Cep. A house keeps the opening height of its study file, also at 4 m or less (`opening-height`). Windows that open towards an unheated space count in the open area (`buffer-windows`). Both read what `importRsee` now keeps for them, and the published calculation uses neither. (AMB-238)
- **A study file with a veranda or another sunlit unheated space** opens. The space has its own temperature in each hour. Bbio is calculated for any building beside it, and DH and Cep when each space touches one group. Before, such a file was refused. A declaration may have such a space beside two zones for Bbio, in a study of several homes, and in one of the studies of `simulateGroups` or `simulateZones`. No other result changes. (AMB-246)
- **Flats on a heat network** get their DH, Cep and Cep,nr. A substation can take the place of the shared gas boiler, with the same tank, pipes and loop, and an import reads it from a study file. The declaration or the file gives the renewable part of the heat of the network. A hot-water loop to which a file gives no losses is now taken as written, so such a study gets its DH, and its Cep where the rest is read. No other result changes. ([the guide](docs/collective.md#on-a-heat-network), AMB-251, AMB-252)
- **Flats with air conditioning for the whole building** get their Cep from a study file. Several reversible air-to-air machines share the demand by their power, and each flat has its part. Indoor units may have ducts: their fans use electricity and warm the rooms, and their cold coils dry the air, which takes more cold. Such files were refused before. No other result changes. A declaration has the new fields `others` and `indoorFans` for a reversible machine, and an hour has `indoorUnits`. (AMB-261 to AMB-263)
- **Several buildings of flats on one plant** get their Cep and Cep,nr, each its own. `simulateBuildings` takes one or two zones for each building, on one gas boiler, heat pump or substation of a heat network outside the heated volume. `importRseeBuildings` reads them from a study file. It changes no result that existed. (AMB-256, AMB-257)
- **A study whose heat emitters serve less than the whole floor** gets its Cep. The emitters that are there give all the heat, as Annexe III Eq. 797 says, and the report on the import says so (`ROOMS_WITHOUT_EMITTER`). (AMB-258)
- **In the Atelier, a study whose plant also serves other buildings** gets the Cep of the building on screen. All buildings on the plant are calculated together for it, after Bbio and DH. A study in groups is also still recognised as a study after the page is loaded again. ([the guide](docs/rsee/atelier.md#in-the-atelier))
- **Houses in a row whose heat pumps the study file counts in one generation** share them, as the text says: by what each house asks in the hour, and by floor area when none asks. Before, each house had its own. The Cep of the building changes by at most 2 % in our study files, up or down, and that of a single house by more. (AMB-234)
- **A study with hot-water pipes to the taps outside the heated volume** gets its DH. What these pipes lose there warms no room, so DH leaves them out, and the report says so (`WATER_PIPES_OUTSIDE`). Cep has to count them and is still refused, now with a reason of its own (`HOT_WATER_PIPES_OUTSIDE`). No other result changes. (AMB-266)
- **Closest to official results** has one more rule for Bbio, DH and Cep, for automatic shutters whose temperature limits are assumed (`shutter-limits`). They are 25 and 24 °C there, and between the two the room counts as warm while it cools down. The rule was found by fitting to one study and tested on five others. DH falls, mostly by 1 to 5 %. Bbio and Cep change by less than 1 %. It needs `temperaturesAssumed` beside the limits, in a declaration or in `automaticProtection` of an import. Limits without that mark, and the published calculation, stay as they were. (AMB-267)
- **The hours of DH** can be asked for a home with windows towards an unheated space, also closest to official results. That stopped with an error.

## 0.12.0

### Calculated results

- **Ceiling fans use electricity in Cep** in a home without cooling, during the cooling season that it would have with cooling. Their heat warms the rooms. Page 993 says that they run there. Before, they used nothing in Cep, because p. 90 gives such a home no cooling season. The first house of the Atelier, with fans in the living room and the bedrooms, goes from Cep 36.8 to 36.9 on the page: its fans run 58 hours a year and use 4 kWh. With the synthetic weather, whose summer is hotter, it goes from 36.8 to 37.4 (+1.7 %), for 34 kWh. DH and Bbio do not change, and nothing changes without fans or with air conditioning. In `hours.energy`, `ceilingFans` gives their electricity. (AMB-049)
- **Two zones or several groups on one boiler or heat pump** take one year instead of up to forty, and every hour is exact. They now exchange what they ask of the plant within the hour. Before, they repeated whole years until no printed figure could change. Cep changes by at most about 0.01 kWh/m² and DH by about 0.15 °C·h, and in rare cases more, where a tiny change moved the end of a heating season. (AMB-220, AMB-233)
- **Hours at the high airflow in a study file** follow the control of the outlets: 7 h a week with a timer, 14 h by hand. Before, every file without hours had 14 h. DH and Cep of a study with a timer change, mostly by less electricity for the fans. Bbio always counts 14 h. (AMB-198)

### Declarations and interface

- `settle` of `simulateZones` and `simulateGroups` has no effect any more. It is still accepted.
- **Comparison profiles** have a short name for the rules that official results seem to follow: `closest`, for Bbio, DH and Cep. `closestToOfficialResults` sets it. Any combination of the words of the rules is accepted too. All rules, with their source and how sure we are, stand in one register, `officialDifferences`. Names of earlier versions still work. ([the words](docs/comfort-comparison.md#the-words))
- **Windows that open all year** (`windows-all-year`, our hypothesis for the Bbio) follow the general rule outside the cooling season: people keep them open until it is 3 °C warmer outside than inside, no longer until 25 °C. In the heating season they are fully open at 26 °C indoors, and everybody at home opens them. This part has no source in the text.
- **Closest to official results** takes two more rules for the Bbio. The wind on a roof follows its mean slope from 10°, and `roof-by-slope` asks for it alone, also in DH and Cep. In homes taller than 15 m the air between storeys leaves at the real height of the roof, which changes `air-between-storeys` for them. The published calculation does not change. ([the register](docs/official-results.md#the-differences))
- **Closest to official results** has two more rules for DH. The horizon shades windows but no walls and roofs (`no-horizon-on-walls`), and the day before, whose heat decides on shutters, ends at 21 UTC instead of midnight (`shutter-day`). The published calculation does not change. ([the register](docs/official-results.md#the-differences))
- **Closest to official results** has two more changes for Cep. The air around the tank of a heat pump water heater is at 20 °C instead of 23 °C (`tank-room`). With air between storeys only the leaks move with the height of the zone, and the air inlets keep the one height of the text, which also changes `air-between-storeys` alone. The published calculation does not change. ([the register](docs/official-results.md#the-differences))
- **Closest to official results** has one more rule for Cep: presence detection controls the light of a car park at every hour, as soon as hours are given for it. `withEnergyProfile` takes it alone as `hypotheses:car-park-detection`. The published calculation does not change. (AMB-091)
- **A study with several groups in one zone** gets its DH and Cep in the Atelier: a DH for each group and one Cep for the building. It had Bbio alone. ([the guide](docs/rsee/atelier.md#in-the-atelier), AMB-230, AMB-233, part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- When one of the zones or groups on a common plant cannot be calculated, the others say so too, and have no result.

## 0.11.0

### Calculated results

- **Two zones of flats with a plant each and one generation of electric heaters, in a study file**, keep both plants. `importRseeZones` read them as one plant for all flats, with the machines of only one zone.
- **DH of homes with electric tanks in a study file.** `importRseeSummer`, `importRseeZones` and `importRseeGroups` read tanks in the heated volume that an electric element alone heats, also beside heat pump tanks. They were refused before. A default loss is that of a tank that stands when the file gives code 2 for the kind of tank, and is refused with another code. It changes no result that existed. (AMB-236)
- **Hot water without a network between groups in a study file** is read also when lengths are written beside that choice (Tableau 280, p. 1075). Such files were refused when homes had several sorts of water heaters.
- **Cooled groups of category CE2 in a study file** are read. The category only divides the floor area in Eq. 2387 (p. 1360), and changes no figure that the library gives. Such files were refused for DH and Cep before.
- **The backup of a heat pump rests while the heating restarts after an absence**, as p. 670 says. This holds for an electric heater and for a gas boiler, and what is missing is asked again in the next hour. Before, the backup worked in those hours. Cep changes by less than 0.1 % in our example house. (AMB-081, [#77](https://github.com/bartcortooms/libthbce2020/issues/77))
- **Several sorts of heat pump water heaters on extracted air**, or another number of them than homes, are calculated in DH and Cep. They were refused before. Every machine gets all the air of its ventilation unit, as Eq. 1453 is printed. (AMB-213)
- **Flats with one equal water heater each on the extracted air of one ventilation unit in a study file.** Each machine now gets all the air of that unit. Before, it had the air of one flat. Cep and Cep,nr go down where that air was the limit: in four invented flats from 88.8 to 86.1, and from 99.1 to 86.1 when the machine may not cool the air below 8 °C. The same air can give its heat more than once, so Cep may be a little too favourable. The note `EXTRACTED_AIR_SHARED` says so. Houses keep their results. (AMB-213)
- **Cep of homes with such water heaters in a study file.** `importRseeEnergy` reads them, also beside other ventilation units: a machine takes the air of its own unit. It refused both before. (AMB-213, part of [#262](https://github.com/bartcortooms/libthbce2020/issues/262))
- **Heating and water heaters with another connection to the pipes in a study file** are read. Only the connection of what heats the rooms has an effect. They were refused before. (AMB-214)
- **Windows that people open against the heat** start to open 1 °C later: at 24 °C indoors instead of 23 °C, outside the heating season. The equations and the figure of the text disagree here, and the library now follows the figure. On the example house Bbio rises by about 0.4 points and DH by about 5 °C·h. (AMB-217)
- **One gas boiler for all flats of a building** is calculated in DH and Cep, without a tank: its shared heating pipes, a hot water loop, and a boiler room outside the heated volume. A declaration could only give each flat its own boiler. It changes no result that existed. (AMB-218, part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- **One gas boiler for two zones of flats** is calculated by `simulateZones`, with the pipes that they share. It refused them before. It changes no result that existed. (AMB-220, part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- **A tank for hot water behind a gas boiler**, several equal boilers, and boilers that do not condense are calculated in DH and Cep, for one building or two zones of flats. They were refused before. It changes no result that existed. (AMB-221, AMB-222, part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- **Cep of a building with gas condensing boilers and a tank for all its flats in a study file.** `importRseeEnergy` and `importRseeZones` read the boilers outside the heated volume, the tanks, the shared heating pipes and the hot-water loop, for one or two zones. They were refused before. (AMB-223, part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- **Solar panels on a building of flats** are set against the electricity of all its homes. Version 0.10.0 took one mean home for that, so the panels counted once for every flat, and Cep was too low, also for a row of houses. One house keeps its results. Two zones with panels are now calculated too. They were refused before. (AMB-224)
- **Solar panels on a building in a study file.** `importRseeEnergy` and `importRseeZones` read them with their inverters, for one or two zones, with default, declared, justified and certified values. Every study with panels was refused before. It changes no result that existed. (AMB-225)
- **One heat pump on outdoor air for all flats of a building** is calculated in DH and Cep, with its tanks, shared heating pipes and a hot water loop. A declaration could only give each flat its own machine. It can serve two zones of flats too, with `simulateZones`. It changes no result that existed. ([the guide](docs/collective.md#one-heat-pump-for-the-building), AMB-226, part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- **A gas boiler behind a heat pump on outdoor air** is calculated in DH and Cep, for a house, a building of flats or two zones. The heat pump comes first, and the boiler gives the tank and the rooms what is missing. Only an electric backup was possible before. It changes no result that existed. ([the guide](docs/collective.md#with-a-gas-boiler-behind-it), AMB-227, part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- **Cep of a building with shared heat pumps and a tank in a study file.** `importRseeEnergy` and `importRseeZones` read heat pumps on outdoor air for all flats, alone, with electric backups, or with gas condensing boilers behind them, for one or two zones. They were refused before. It changes no result that existed. (AMB-228, part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- **Shared gas boilers at several equal tanks in a study file** are counted for each tank (Eq. 1960). Before, the boilers of one tank stood for all, so there were too few. A file with one tank keeps its results. (AMB-223, AMB-228)
- **Homes in several thermal groups of one zone in a study file** can be opened for Bbio. `importRsee` reads each group with its own temperatures, and the groups share the air of the zone. A group that the file marks as the Hall is used as such. They were refused before. So are two zones of flats of which one or both have several groups. (AMB-197, AMB-215, part of [#259](https://github.com/bartcortooms/libthbce2020/issues/259))
- **DH of homes in several thermal groups of one zone** can be calculated. Every hour has one balance of air for all of them, and the air of one group enters the other. `simulateGroups` takes a study for each group and gives each its own DH. `importRseeGroups` gives those studies from a study file, for flats and houses. It changes no result that existed. ([the guide](docs/collective.md#groups-that-share-their-air), AMB-230, AMB-231)
- **Automatic shutters, roller blinds and Venetian blinds without a clock, or with set times.** On the part of the windows where people overrule the control, night is now when no light falls on the window, and no longer what the clock of the control says. On the example house with automatic shutters without a clock, Bbio goes from 79.9 to 79.7 and Cep from 181.1 to 180.8, and DH stays the same. With a twilight clock nothing changes. (AMB-219)
- **The exchange area of the two-week storage in a study file** follows its class, as the Th-Bat rules say, when the file writes another one beside it. The number in the file was used before. DH of such a study is lower when that number is the daily area, because the storage then did nothing. (AMB-099)
- **Ceiling fans in flats** are calculated in DH and Cep. The library refused them before. It changes no result that existed. (AMB-229)
- **DH of groups that share tanks behind a hot water loop in a study file.** It was refused when the part of a group was no whole number of tanks. It changes no result that existed. (AMB-231)
- **Several measured points for the hot water of a heat pump** that also heats the rooms, up to the whole table. It took one point or all 35 before. It changes no result that existed. ([the guide](docs/collective.md#several-measured-points), part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- **Hot-water taps that count another number of homes than the building in a study file** are read. Each record of taps keeps its own number, as in Annexe III Eqs. 1687–1691. DH and Cep were refused before. It changes no result that existed. (AMB-187)
- **More shared heat pumps in a study file.** `importRseeEnergy` and `importRseeZones` read several measured points for hot water and electric towel rails beside the radiators. `importRseeZones` also reads heat pumps with their tank among the heated rooms of two zones. They were refused before. It changes no result that existed. (AMB-228, AMB-231)
- **Outlets with and without a technical assessment in one group of a study file.** Each keeps its own overrun coefficient. They were refused before. It changes no result that existed. (AMB-198)
- **Ceiling fans in a study file** are read for DH and Cep. They were refused before. It changes no result that existed. (AMB-229)
- **Cep with finished values and a permit from May 2026.** A declaration can say that its U-values, thermal bridges and inertia are taken as given, without a check against the Th-Bat rules of 29 April 2026. The report of Cep repeats it. Cep was refused before. It changes no result that existed. ([the guide](docs/editions.md#what-to-declare), AMB-232, part of [#326](https://github.com/bartcortooms/libthbce2020/issues/326))
- **Cep of a study file with a permit from May 2026.** `importRseeEnergy` and `importRseeZones` take its U-values, thermal bridges and inertia as they stand, and say that nobody checked which Th-Bat rules they follow (`LATER_PERMIT`). They refused such a file before. It changes no result that existed. (AMB-232)
- **Cep of homes in several thermal groups of one zone** is calculated when each group has its own electric heaters and water heaters, or when one gas boiler or heat pump serves all flats. Air passes between the groups in every hour of the heating year too. It was refused before. It changes no result that existed. ([the guide](docs/collective.md#groups-that-share-their-air), AMB-233)
- **Cep of homes in several thermal groups of one zone in a study file.** `importRseeGroups` reads the heating and hot water of each group, or the gas boilers or heat pumps that serve all of them. Houses that the file counts with one heat pump and tank each get their own. A building with a second zone or with solar panels is still refused. It changes no result that existed. (AMB-233, AMB-234, part of [#259](https://github.com/bartcortooms/libthbce2020/issues/259))
- **Two zones of flats that air crosses alike in a study file** are read as one zone with the groups of both, as the text asks. They were refused before. The results differ a little from those that the file prints for two zones. (AMB-235, part of [#259](https://github.com/bartcortooms/libthbce2020/issues/259))
- **An electric heater that warms the air, beside radiators on a heat pump in a study file,** is read. Only one that radiates was. So are heaters without a measured variation in time: they have the default of the method, 1.8 or 2 K. It changes no result that existed.
- Bbio, DH and Cep take less time, with the same results.

### Declarations and interface

- **A file that the method does not allow** says why Cep is missing: `WATER_TOO_COOL` when the water has one constant temperature below what the radiators need, and `EMITTER_CLASS` when a machine is given another class of emitters than those it serves. Before, these were `HEATING_PROGRAMME` and `HEAT_PUMP_VALUES`. (AMB-178)
- `closestToOfficialResults(study)` calculates Bbio, DH and Cep with the rules that official results seem to follow where they differ from the text. A study for DH alone gets the rules for Bbio and DH. The published method stays the default. ([the list](docs/official-results.md))
- The comfort profile `hypotheses:opaque-sun+bridge-sun+windows+fans` and the Bbio profile `hypotheses:windows-all-year+bridge-sun+air-between-storeys` are new.
- `withEnergyProfile(study, profile)` changes a rule of the year of the equipment for a comparison: tanks refilled with cold water alone, no light of halls and stairs, air between storeys, or less time for the heating behind several heat pumps on one tank. `energyProfileOf(report)` reads it. ([the guide](docs/comfort-comparison.md#the-same-for-cep))
- A `CEILING_FAN_ENSEMBLE` may have `usage: 'COLLECTIVE_HOUSING'`, with `homes`: the number of flats whose fans and rooms it declares together.
- `partOfTanks` of a water heater says that its tanks also serve another group or zone. `tanksPerHome` is then the part of this one, and need not add up to whole tanks.
- `ecs.performance` of a `SHARED_AIR_OUTDOOR_WATER` heat pump can have the kind `MEASURED_CELLS`.
- `cep.thermalInputRoute` can have the kind `FINISHED_VALUES_NOT_CHECKED_2026`.
- `importRsee` has the new note `LATER_PERMIT`, for a permit from May 2026. The blocker `LATER_ENVELOPE` of `importRseeEnergy` and `importRseeZones` is gone.
- `importRseeGroups` also gives `energy`: for each group the study with its real installation.
- `simulateGroups` and `exampleGroups` are new. The hours of DH have `otherGroups` and the heat account has the line `other-groups`, in such a zone only.
- `indicators` of `simulateGroups` can be `dh`, `finalEnergy`, `cep` and `cepNr`, and its report then has `finalEnergy`, `cep` and `cepNr` of the zone. `settle` works as in `simulateZones`. Without `indicators` it gives DH alone, as before. The hours of energy have `otherGroups` in such a zone only. The heaters and tanks of `exampleGroups` have an id of their own for each house.
- A `SHARED_AIR_WATER_HEAT_PUMP` can have `system.homes` and `system.tanks`, and may leave out `start.thc.connected.storage`. An unknown field in its `system` is now refused. It was ignored before.
- The `system` of a `SHARED_AIR_WATER_HEAT_PUMP` can have a `boilerBackup`, and its tank the kind `INDIRECT_SHARED_HP_ECS_TANK_WITH_BOILER_BACKUP`. The months and the year then have `boilerBackup` and `boilerBackupGas`.
- `importRsee` has two new notes, `SEVERAL_GROUPS` and `HALL_GROUP`. `SEVERAL_GROUPS` is also a new blocker of `importRseeSummer`, `importRseeEnergy` and `importRseeZones`. It is no refusal any more. A zone without a group gives `INVALID_FILE`.
- `withComfortProfile` has two more [comparisons for DH](docs/comfort-comparison.md): `hypotheses:windows` and `hypotheses:opaque-sun+bridge-sun+windows`. Windows then open at the temperatures of the setpoint, also after hot days, and at night too. The Atelier shows the second one under “With another assumption”.
- `bbio.sharedZoneBbio` can be a list, with one entry for each zone of flats that has several groups. The result then has a list too. One entry without a list still works.
- The note `SEQUENTIAL_STORAGE_IDLE` of `importRseeSummer` is gone. `SEQUENTIAL_AREA` now says that the area of the class is used.
- `extractedAir.ownUnit` in a full declaration describes the ventilation unit that feeds a water heater, when the ventilation is the sum of several units.
- `extractedAir.timesMeanHome` in a full declaration is the whole air of the unit as a multiple of its air for the mean home: the number of homes when one unit serves them all. Without it the multiple is 1.
- `homes` of a gas boiler that also makes hot water says how many homes it heats. `intergroup` of a heating circuit can be `SHARED_PIPES`, also behind heat pumps, and `primaryNetwork` of the hot water of such a boiler can be a `LOOP`. The hours and the year then have `sharedHeatingPipes` and `hotWaterLoop`. ([the guide](docs/collective.md#one-boiler-for-the-building))
- `homes` of `BUILDING_PHOTOVOLTAIC` says how many homes the panels serve. A building of two homes or more needs it. Both zones of a building describe the same panels, with the homes of both. ([the guide](docs/collective.md#solar-panels))
- `settle` of `simulateZones` says how long two zones on one boiler are calculated in turns: until no printed figure can change (`FIGURES`), or until the hours of both agree (`HOURS`, the default with `hours`). (AMB-220)
- `tank` of a gas boiler that also makes hot water describes the tank behind it, and `count` the number of equal boilers. The kind `NATURAL_GAS_BOILER` does not condense. The equipment of a study can be `GAS_BOILER` and `GAS_BOILER_STORAGE`, and `storage.kind` of an hour `SHARED_GAS_BOILER`. ([the guide](docs/collective.md#with-a-tank-for-hot-water))
- `importRseeEnergy` has the new notes `SOLAR_PANELS` and `SOLAR_PANEL_READING`, and the new blocker `SOLAR_PANEL_VALUES`. `ELECTRICITY_PRODUCTION` stays for panels that several buildings share and those of a row of houses.
- `importRseeEnergy` has the new notes `SHARED_GAS_BOILER`, `SHARED_HEATING_PIPES`, `SHARED_BOILER_READING` and `OUTDOOR_PLANT`, and the new blocker `SHARED_BOILER_VALUES`.
- The code `EXTRACTED_AIR_SHARED` of `importRseeEnergy` is now a note in `approximated` and no longer a reason in `blockers`. `EXTRACTED_AIR_UNITS` stays for a unit whose own ducts differ in class or insulation.

## 0.10.0

### Calculated results

- **Flats that share a zone no longer exchange air because of the altitude of the site.** The one indoor pressure of a zone now holds at its floor, as the text defines it. It was taken at sea level. A flat 1 °C warmer than its neighbour then drove a strong flow of air between the two, stronger at a higher site, and a cool flat could keep its heating on into late spring. The example of three flats, at 120 m, goes from 111.8 to 111.3. Two invented flats of unequal warmth at 500 m go from 163.6 to 146.8, close to the 146.9 of the same flats calculated one by one. **Single houses do not change by this rule, only by rounding.** The search for their pressure stops within 1e-9 Pa and now ends on other last digits. Bbio, DH and Cep of the other examples keep at least five decimals. In `floor-pv` the thermostat of the hot water tank then starts in another hour, and Cep goes from 97.616 to 97.629. (AMB-170, [#258](https://github.com/bartcortooms/libthbce2020/issues/258))
- **A heat pump water heater on extracted ventilation air** is calculated in DH and Cep. Such a machine was refused before. It changes no result that existed. ([the guide](docs/extract-water.md), AMB-171 to AMB-176, part of [#261](https://github.com/bartcortooms/libthbce2020/issues/261))
- **Presence detection in the car park of a study file** covers the last hour that is written too, as the text writes its own hours: `0 23` is the whole day. The light of such a car park, and so Cep and Cep,nr, go down. Declarations keep their results. (AMB-091)
- **Default opening ratio of windows in a study file.** When a file marks the ratio as a default, `importRsee` takes the value of Tableau 44 for the type of opening, and no longer the number written beside it. The cooling need of Bbio, DH and the cooling part of Cep of such a study change, mostly downwards. Declarations keep their results. (AMB-179)
- **A row of houses in a study file** can be opened when it is written as one zone and one group. `importRsee` refused it before. The Bbio is that of all the homes together, with the occupancy of their number and their mean area. `importRseeSummer` and `importRseeEnergy` give the DH, Cep and Cep,nr of such a row when its homes have the same equipment. (AMB-177)
- **More installations in a study file** are read: a pump of variable speed in a heating circuit of constant flow, the default emitter class of a heat pump (AMB-178), and an annual inertia without an exchange area that stores nothing. A declaration can have the last two as well. All were refused before. ([#259](https://github.com/bartcortooms/libthbce2020/issues/259))
- **Flats in a study file** can be opened for Bbio when they are written as one zone and one group. `importRsee` refused collective housing before. ([#259](https://github.com/bartcortooms/libthbce2020/issues/259))
- **DH, Cep and Cep,nr of flats in a study file.** `importRseeSummer` and `importRseeEnergy` take flats in one zone and one group with the same equipment in each. Hot-water pipes left at the default length are read too, also in a house. Both were refused before.
- **DH, Cep and Cep,nr of flats** in one zone and one group, with the same equipment in each flat. Only Bbio was possible before. No result of a house changes. ([the guide](docs/collective.md#summer-comfort-and-energy-of-equal-flats), AMB-180 to AMB-182, part of [#265](https://github.com/bartcortooms/libthbce2020/issues/265))

- **Electric heaters that follow the presence of people** in each room are calculated: the heating setpoint is 0.15 K lower. A declaration could not say so before. It changes no result that existed. (AMB-183)
- **The start of the cooling season** follows the comfort limit of category 1, which rises with the outdoor temperature of the last days, and no longer the cooling setpoint. The whole excess above it counts, and no longer half. The first moves the start back in warm weather, the second forward. In an invented house with air conditioning, Cep goes down by 4 % in the teaching climate and up by 2 % near Paris. By the Mediterranean it stays the same. Bbio can change too, and DH hardly does. (AMB-036, AMB-052, [#69](https://github.com/bartcortooms/libthbce2020/issues/69))
- **DH, Cep and Cep,nr of flats in two zones**, those that air crosses and those that it does not. `importRseeZones` reads each zone of a study file with its equipment, and `simulateZones` gives one DH for each zone and the Bbio, Cep and Cep,nr of the building. Only Bbio was possible before. A tank, boiler or heat pump that serves both zones stops Cep. It changes no result that existed. (AMB-206, part of [#259](https://github.com/bartcortooms/libthbce2020/issues/259))
- **Electric heaters of several kinds in one home** are calculated, each for its part of the floor, and read from a study file for Cep. Before, only a towel heater could stand beside the others, and the import refused every second kind. It changes no result that existed. (AMB-205)
- **An electric element that runs at night only** in the tank of a heat pump water heater is calculated. It was refused before. (AMB-066)
- **An air-to-air unit in every main room, with electric heaters in the bathrooms** is calculated, also when the units cool. It was refused before. (AMB-114, part of [#260](https://github.com/bartcortooms/libthbce2020/issues/260))
- **DH and Cep of homes with air conditioning in a study file.** `importRseeSummer` reads the DH of any such home, because the method switches the air conditioning off for it. `importRseeEnergy` reads one reversible air-to-air machine in each home, with units in every room or with electric heaters in the bathrooms. Both refused them before. (AMB-186, part of [#260](https://github.com/bartcortooms/libthbce2020/issues/260))
- **An air-to-air machine with a part of its performance table measured** is calculated. The library took the whole table or an uncertified pivot. (Tableaux 153 and 198)
- **Emitters with a justified variation in time in a study file** are read. The import wrote them in a form that the calculation refuses.
- **The length of the hot-water pipes in a study file** is read the right way round. The import took an entered length for the default and the default for an entered length, which was often 0. DH and Cep of such studies change in both directions. (AMB-194)
- **The heat loss of a hot-water tank in a study file** is read as written when the file marks it certified. The import took the codes of the file in the order of the text, which is the other way round, and used a default that is usually higher. DH and Cep of such studies become lower. (AMB-185)
- **Cep of homes with electric heaters and a heat pump water heater in a study file.** `importRseeEnergy` reads both, for houses, rows and flats, with the machine on outdoor or on extracted air. It refused them before. (AMB-184, AMB-185)
- **DH of homes with a gas boiler in a study file.** `importRseeSummer` reads one condensing boiler in each home, for heating and hot water without a tank. It refused them before. (AMB-188)
- **Cep of homes with a gas boiler in a study file.** `importRseeEnergy` reads the same boiler with its radiators, their circuit and its pump. It refused them before. (AMB-192)
- **Homes with different taps, hot-water pipes or floor areas in a study file** are read, each with its own hot-water demand. Different taps or pipes were refused, and homes of different areas had the demand of homes of the mean area. DH, Cep and Cep,nr of such a study change a little. (AMB-187)
- **Several sorts of heat pump water heaters in one group**, each for its own homes, and another number of equal tanks than homes are calculated in DH and Cep. A declaration could not say so before. It changes no result that existed. (AMB-193)
- **A hot water loop with a pump** between shared tanks of heat pump water heaters and the homes is calculated in DH and Cep. It loses heat day and night, and its pump counts as distribution. A declaration could not say so before. It changes no result that existed. (AMB-195)
- **DH of flats with a hot water loop in a study file.** `importRseeSummer` reads a loop between shared tanks and the homes, also when it serves several buildings. It refused them before. Cep stays refused. (AMB-195)
- **Homes with different heat pump water heaters in a study file**, or with another number of tanks than homes, are read for DH, Cep and Cep,nr. They were refused before. On extracted air they still are for Cep. (AMB-193)
- **Radiators of a gas boiler with other controls** are calculated: a constant departure or one that follows the outdoor temperature, a constant or variable flow, each kind of pump, and a boiler that follows the temperature of the radiators. Only a constant return, an intermittent flow and a constant boiler temperature were possible before. It changes no result that existed. ([the guide](docs/variable-flow.md#the-same-controls-with-a-gas-boiler), AMB-190)
- **Heat pumps of several homes in a study file** are read for Cep when one record describes the radiators of all homes, also beside one electric emitter for all bathrooms. They were refused before. (AMB-199)
- **Self-regulating air inlets in a study file** are read for DH, Cep and Cep,nr. Only fixed ones were. (AMB-200)
- **Ventilation outlets without a technical assessment in a study file** are read for DH, Cep and Cep,nr, with the coefficient of Tableau 58: 1.30 by default and 1.15 for certified self-regulating outlets. They were refused before. (AMB-198)
- **Taller buildings in a study file** are read, up to a middle of 50 m above the ground, and at any height when air cannot cross the homes. A zone that reached 15 m was refused before. (AMB-196, part of [#259](https://github.com/bartcortooms/libthbce2020/issues/259))
- **Several ventilation units or different outlets in a study file** of several homes are read, for DH, Cep and Cep,nr. They were refused before. A water heater on extracted air beside them is still refused for Cep. (AMB-189, part of [#262](https://github.com/bartcortooms/libthbce2020/issues/262))
- **Flats in two zones in a study file** can be opened for Bbio when air crosses the flats of one zone and not those of the other, with one group in each. They were refused before. Flats that a file says air crosses in winter but not in summer are now refused with the reason. Their calculation failed before. (AMB-197)
- **Cep of houses with a wood stove in a study file.** `importRseeEnergy` reads one stove with a thermostat, the electric heaters beside it and a heat pump water heater. It refused them before. (AMB-201)
- **Lifts in a building of flats** are calculated in Cep and Cep,nr. A declaration had no place for one, so the Cep of such a building was too low without a warning. `importRseeEnergy` reads the lifts of a study file and refused them before. It changes no result that existed. ([the guide](docs/collective.md#summer-comfort-and-energy-of-equal-flats), AMB-202 to AMB-204)
- **Homes with their own radiators and electric heater in a study file** are read for Cep, also when they have unequal parts of the floor. They were refused before. The Cep of homes with radiators for unequal parts of the floor and a pump of variable speed changes a little, because the pump is now the mean of theirs. With a minimum flow such homes are now refused. (AMB-208)
- **Any whole number of hot-water networks in a study file** is read, and multiplies the entered length. Only one, or one for each home, was read before. (AMB-194)
- **The code 2 for the annual inertia in a study file** is read when both capacities are equal, so that its meaning cannot matter. It was refused before. (AMB-209)
- **Roller blinds worked by hand** are calculated in DH and Cep, also from a study file. Only Bbio was possible before. No result that existed changes. (AMB-210)
- **Automatic Venetian blinds** are calculated in Bbio, DH and Cep, with slats that follow the sun or stand at 45°. They were refused in a declaration and left out of a study file. The light limit of the control and, outside, its wind limit have to be given, because the method has no value for them. Without them a study file is calculated with the blind worked by hand for Bbio. The cooling need of such a study goes down. (AMB-212)
- **Venetian blinds worked by hand in a study file** are read with the tables of their slats, for Bbio, DH and Cep. `importRsee` left them out and said that the tables were not in the file. The cooling need of such a study goes down. (AMB-211)

### Declarations and interface

- `hydraulic.homeFlows` on the circuit of radiators gives homes with unequal parts of the floor their own share of the water. `importRseeSummer` and `importRseeEnergy` have a new note, `ANNUAL_INERTIA_CODE`. It also covers the sequential classes that add nothing to the daily capacity.
- `importRseeSummer` and `importRseeEnergy` have two new notes, `SEQUENTIAL_AREA` and `SEQUENTIAL_STORAGE_IDLE`, for a class of sequential inertia with another exchange area than the Th-Bat rules give it. Results do not change.
- `importRsee` has a new line, `VENETIAN_BLINDS`, for Venetian blinds that it reads, and `VENETIAN_SLATS` for those whose slats it cannot use. `AUTOMATIC_VENETIAN_BLINDS` is for automatic ones, and `VENETIAN_SETTINGS` for those that wait for the settings of their control. `VENETIAN_BLIND` is now only for automatic ones that are left out until their settings are supplied, because the file has no slats at 45°.
- A window type of a house takes a Venetian blind, by hand or automatic. `gpmAutoController` has optional temperature limits, because these blinds have none. A shutter and a roller blind still need both.
- `SLAT_MATRICES` is gone.
- `importRseeSummer` no longer has the blocker `MANUAL_ROLLER_BLIND`.
- `importRsee` refuses an opening height outside 0 to 15 m. It gave a declaration that no calculation accepted.
- `installedUses.occupantMobility` can be `LIFTS`, with the lifts in `installedUses.lifts`. The hourly and annual results have `lifts.liftsWh`. `importRseeEnergy` has a new note, `LIFTS`, and a new blocker, `LIFT_VALUES`. `SHARED_SERVICES` is now for escalators.
- `compileBioclimatic` takes a building of flats with two `zones` of one group each, one crossing in winter and one not. `importRsee` has a new note, `TWO_ZONES`, which is also a new blocker of `importRseeSummer` and `importRseeEnergy`. ([the guide](docs/rsee/import.md#two-zones-of-flats))
- `importRseeSummer` has a new note, `OVERRUN_LINE`. `OVERRUN_CODE` is now for a coefficient that is missing or contradicts its code, and for homes with different sorts of outlets.
- **A comparison in which air can move between the storeys of a home**, for Bbio and DH: `hypotheses:air-between-storeys`, and for DH also together with the two rules for the sun. It is our own hypothesis beside Eq. 138, off by default. No published result changes. ([the guide](docs/comfort-comparison.md), [#64](https://github.com/bartcortooms/libthbce2020/issues/64))
- **The comfort profiles for the sun on walls and bridges take flats** in one zone. `withComfortProfile` refused them before. The profile for bridges now keeps their summer solar factor, so its DH is higher. No published result changes. ([the guide](docs/comfort-comparison.md))
- `simulate` takes `onIndicator`: Bbio, then DH, each with the ceilings of the house as soon as its year is complete. Results do not change. The Atelier shows them while it calculates the rest. ([the options](docs/api.md#request-a-calculation))
- `importRseeSummer` has new notes, `GAS_BOILER`, `BOILER_READING` and `RADIATORS_REPRESENTED`, and a new blocker, `BOILER_VALUES`. The note `UNEQUAL_HOMES` is gone.
- `generationControl` of a gas boiler takes `NETWORK_FOLLOWING` too, and its `hydraulic` takes every `flowControl`, `temperatureControl` and `pumpControl` of a heat pump. The outdoor law takes entered temperatures only.
- In an expanded declaration the hot-water emitter takes `MEAN_HOME_ECS_EMITTER`, with the `outlets` of each kind of home.
- In an expanded declaration the system of a `THERMODYNAMIC_WATER_HEATER` takes `tanksPerHome`, `servesOutlets` and `others`. The reports then list each sort in `heaters`. ([the hourly record](docs/storage.md#reading-the-trace))
- `importRseeSummer` has new notes, `HOT_WATER_LOOP`, `TANKS_OUTSIDE` and `LOOP_OF_BUILDINGS`, and a new blocker, `HOT_WATER_LOOP_VALUES`.
- `secondary.primaryNetwork` of a heat pump water heater in an expanded declaration can be a hot water loop. The hours and the periods then have `hotWaterLoop`. ([the guide](docs/storage.md#a-hot-water-loop))
- `importRseeSummer` has new notes, `WATER_HEATERS_OF_HOMES` and `TANKS_AND_HOMES`, and `importRseeEnergy` a new blocker, `EXTRACTED_AIR_SHARED`.
- The note `FAR_MASKS` of `importRsee` is now in `mapped`, for every horizon mask, and `FAR_MASKS_UNIFORM` is gone. The heights were always taken in the order of Figure 10, so no result changes. (AMB-191)
- `importRseeSummer` has a new note, `VENTILATION_OF_MEAN_HOME`, and `VENTILATION_UNITS` is now only for several units in one home. `importRseeEnergy` has a new blocker, `EXTRACTED_AIR_UNITS`.
- `installation.emitter.presenceDetection` takes `ROOM_BY_ROOM` for electric heaters that serve the whole house. Left out, there is no detection.
- `installation.domesticHotWater.backup.programming` of a heat pump water heater takes `NIGHT_ONLY` too.
- `installation.rooms.floors[].unitsM2` gives the area of each indoor unit when every main room has its own. In an expanded declaration the emitter is `NON_DUCTED_AIR_UNITS_AND_BATHROOM_HEATERS`.
- In an expanded declaration `performance` of an air-to-air machine takes `MEASURED_CELLS`: the measured temperatures of Tableau 153 or 198 with their values and status.
- `importRseeSummer` no longer has the blocker `AIR_CONDITIONED`, and has a new note, `COOLING_REPRESENTED`. `importRseeEnergy` keeps the blocker for cooling that it does not read, and has the new notes `AIR_UNITS` and `AIR_UNIT_ROOMS`.
- `importRseeEnergy` has a new blocker, `WATER_HEATER_VALUES`, and new notes: `ELECTRIC_HEATERS`, `PRESENCE_DETECTION`, `WATER_HEATER`, `CONDENSER` and `EXTRACTED_AIR_PATH`.
- `installedUses.commonAreaLighting` takes `HALLS_AND_STAIRS`, which flats need and houses cannot have. `commonParts.lightingWh` in the final energy and in `hours.energy` gives that light, which is also part of `lighting`.
- `report.flats` is the number of flats in a study of flats. The energies of DH and Cep in Wh are those of the mean flat.
- `installation.domesticHotWater.generator.upstreamSource` takes `EXTRACT_AIR`, with `extractedAir` for the ducts and for the lowest temperature of the air behind the machine. It works with extraction at a fixed flow, with one of several systems and with humidity-controlled extraction. Balanced ventilation and ventilation that only blows air in are refused.
- `exampleExtractWater()` is an example.
- `hours.energy[n].storage.extractedAir` has the temperature and the flow of that air, and `hoursLimitedByExtractedAir` in the `thermodynamicWaterHeater` of the months and the year counts the hours in which they limit the heat.
- `importRseeEnergy` names the hours of detection in a car park as assumed (`CAR_PARK_DETECTION`) when they do not cover the whole day. The format does not say what they mean, and the files print less light than such hours give.
- `importRsee` no longer throws `SEVERAL_DWELLINGS`. That code is now a line of the report, and `report.building.dwellings` gives the number of homes. A building without a usable number is refused with `INVALID_FILE`.
- The report of an import says that air inlets are left out of Bbio as our reading, and no longer that their effect is unknown (AMB-165, [#263](https://github.com/bartcortooms/libthbce2020/issues/263)). A file with nothing else to report is now `complete`.
- The report names the slat matrices of a Venetian blind only on a bay which has one. Many files fill them for every bay.
- In the Atelier, **Avec une autre hypothèse · With another assumption** gives the Bbio or DH of a study once more under our own hypotheses, beside our published figure. ([the guide](docs/rsee/atelier.md#in-the-atelier))
- In the Atelier, a study of several homes says how many there are, and that every figure is that of the whole.
- `importRseeSummer` and `importRseeEnergy` have a separate blocker for several ventilation units or outlets, `VENTILATION_UNITS`. `VENTILATION_SYSTEM` is now only another kind of ventilation. ([#262](https://github.com/bartcortooms/libthbce2020/issues/262))
- `inspectRsee` calls a building importable only when `importRsee` can import it. Before, it offered a building of 15 m or more, or one with a wall to a sunspace, and `importRsee` then refused it.
- The report of an import of flats no longer says that Tableau 43 fixes their summer cross-ventilation. It is read from the file.
- `report.building.usage` of an import is 1 for houses and 2 for flats. `NOT_A_HOUSE` is now only another use than housing.
- In the Atelier, the insulation of walls and roof shows R beside U, with a thickness of mineral wool that has about this R. Either can be set, and the other follows at once. The glossary explains R, and how SCOP, ETAS and n50 differ from the values used here.
- In the Atelier, the seasons picture shows the junctions (thermal bridges) on the house. Each is a strip as wide as the window that would lose the same. The picture of an hour says over what area the windows are open.
- In the Atelier, the name of a house and the permit date stay as typed while the page calculates. Before, the old value came back at each redraw.

In the Atelier:

- **A study first says what was read of it**: which figures the page can calculate too, what is assumed, and what is not supported. It asks there for the settings of automatic shutters and for the permit date, when the file has none. The answers also serve the other houses of the file.
- **A study of flats** can be opened. The page says how many flats there are and that its figures are those of the whole building. The pictures of DH and Cep show the average flat.
- The picture of energy for one hour is drawn again when the heat pump or water heater rests in that hour. It could fail.
- For homes described together, the need of Bbio is brought to one home before it stands beside the heating of Cep.
- **DH and Cep of a study** have the pictures and the year of our own calculation, beside the figure and the ceiling of the file.
- The bar of DH no longer says that 350 adds to Cep for a house with air conditioning. Its cooling is counted from what the machine uses, without an allowance.
- On a phone the tab of energy says which value its ceiling judges, where Cep and Cep,nr differ. It gave a Cep with the ceiling of Cep,nr.
- **Every change is a variant.** A change beside the picture leaves the house as it is and makes a variant, without a question. A second change joins it, or is tried on its own. The house and its variants stand over the picture, each with the figure on screen, and **Compare** is a third way to see them beside the picture and the calculation. **Keep**, **Cancel**, **Keep as a variant**, **Before · After** and **Start from here** are gone, except for a study before and after a change of climate. The house itself changes under **Correct the house**, or when a variant is applied to it. Files, links and saved houses of before open with the same figures, and changes that they held outside a variant become one.
- **One way back for everything.** The arrow at the top, or Ctrl+Z, takes back the last thing that was done to a house: a setting, an answer, a variant, a name or a removal. It goes back step by step, and forward again, until the page is closed or reloaded.
- **Houses that were removed** stand at the end of the list for 30 days and can be put back. No house leaves the list by itself any more.
- Opening the form for a new house and leaving it without an answer makes no house.
- The list only says that a house is kept in the browser when it is. Else the house says so itself, and **Save** begins with the file.
- When a house is open in two tabs, each keeps the variants that the other added. A change made in the other tab is announced, with the way back. What a tab has on screen stays its own: two tabs that look at two variants no longer write over each other, and a change in no variant is not taken away by the other tab.
- Another climate that is tried on a study stays a change when something is answered about the study: the settings of its shutters, the date of its permit, or another building of its file. It became the starting point before.
- **Atelier:** several hourly series can stand under each other over the same year. The buttons for them are above the year now. Point at an hour and it is marked in every band, with all values together.

## 0.9.0

### Calculated results

- **The cooling season no longer starts too early.** A hot hour counts half of its excess above the cooling setpoint again, as the text prints it and as versions up to 0.7.0 did. Version 0.8.0 took that half for a copying error and counted the whole. That change had been compared on the cooling need of Bbio, where it moves little, and not on Cep. In a house with air conditioning in the south, cooling could start weeks earlier, and Cep rose by up to 10 %. Bbio, Cep, Cep,nr and final energy can move. In the examples `air-air` and `floor-cooling` Cep goes down by about 1 %, and in three others Bbio moves by less than 0.4 points. **If you calculate air-conditioned houses, use this version and not 0.8.0.** (AMB-036, [#68](https://github.com/bartcortooms/libthbce2020/issues/68))

### Declarations and interface

In the Atelier:

- **A list of houses** takes the place of the example and one house. It stays in the browser, on the device. Each house can be named and removed.
- **Ground floor insulation and the edge of the upper floor** are settings of a described house, so that an older house can be described too. A file of before opens with the values it had, which now count as assumed.
- **Electric heaters with a certified thermostat** are a choice of heating.
- A declaration that is opened from a file says how it differs from a house saved by the Atelier.

## 0.8.0

### Calculated results

- **The cooling season can start earlier** (undone in 0.9.0), because a hot hour counts its whole excess above the cooling setpoint. The text prints a factor there that halves it, which we take for a copying error: the line for cold has the indicator of cold in that factor, and the lines for heat have it too. The cooling need in spring is usually the same or higher. (AMB-036, [#68](https://github.com/bartcortooms/libthbce2020/issues/68))
- **Heated rooms over an unheated garage** are calculated by `compileShape`. The floor and the walls towards the garage share its coefficient b. Such a house was refused before. (AMB-101)
- **Soil against the walls of the ground floor** is calculated by `compileShape`, with the formulas of Annexe IV for a wall in the ground and for the floor of a heated basement. There was no way to describe it in a shape before. (AMB-102)
- **A sunspace in a full declaration** can pass 100 °C. The calculation stopped there with an error, but the method sets no limit. Results that existed do not change. (AMB-104, [#185](https://github.com/bartcortooms/libthbce2020/issues/185))
- **Automatic shutters and roller blinds with set times** (`gpmClockType: 2`) follow their clock an hour earlier: a day from 8 to 20 now runs from 8:00 to 20:00, where it ran from 9:00 to 21:00. Bbio, DH, Cep, Cep,nr and final energy can move. On the example with shutters, given such a control, Bbio goes from 80.0 to 78.2. Other clocks and manual shutters keep their results. (AMB-158, [#73](https://github.com/bartcortooms/libthbce2020/issues/73))
- **An automatic shutter in a room exactly at one of its temperature limits** keeps its state. The calculation stopped there with an error. (AMB-083)
- **The water in heating pipes** follows the mean room temperature over the hour in mild weather too, and so does the air around pipes outside the heated rooms. It was the temperature at the end of the hour. In nine examples Cep or final energy moves, by less than 0.0001 %. (AMB-161, [#219](https://github.com/bartcortooms/libthbce2020/issues/219))
- **The warning that a generator is too small** has one count of hours for heating and hot water together if one generator gives both. It goes back to zero while heating restarts, and hot water that a tank did not deliver no longer counts. No Bbio, DH or Cep changes. (AMB-164, [#219](https://github.com/bartcortooms/libthbce2020/issues/219))

Rooms over a garage and soil against walls change no declaration that was accepted before. Of the 21 earlier examples five change by more than 0.0001 %: `air-air` (Cep 136.9 to 138.4) and `floor-cooling` (Cep 143.1 to 144.6), and by less than 0.4 points of Bbio `shutters`, `collective` and `parts`.

### Declarations and interface

Added:

- **A separate hot water tank outside the heated rooms**, electric or with its own heat pump: `installation.domesticHotWater.location` takes `OUTDOORS` or an unheated space with its coefficient b, and `secondary.outsidePipe` the length of pipe there. A [described house](docs/any-shape/rooms.md#the-hot-water-tank-in-the-garage) can say `GARAGE`. The report names what is not counted. A tank in the heated volume keeps its results. (AMB-116 to AMB-119, [#190](https://github.com/bartcortooms/libthbce2020/issues/190))
- A ground-source heat pump for heating and hot water, with probes or a collector in the ground or with refrigerant in the soil: the installations `SHARED_GROUND_WATER_HP_RADIATOR_INDIRECT_TANK` and `SHARED_GROUND_WATER_HP_UNDERFLOOR_INDIRECT_TANK`, the example `exampleGroundSource()` and `hours.energy[n].groundSource`. A buffer tank for heating is not calculated. Existing declarations keep their results. ([how to declare it](docs/ground-heat-pump.md), AMB-133 to AMB-137, part of [#193](https://github.com/bartcortooms/libthbce2020/issues/193))
- **A heated floor cooled with the ground**, without the compressor: `installation.hp.groundCooling` beside a circuit with water in the ground. Ceiling fans or air conditioning beside it are refused when the house is compiled. DH takes the heat that leaves the rooms, Cep the two pumps, and the ground gets the heat. `exampleGroundCooling()` is an example. `hours.energy[n].groundSource.cooling`, `hours.comfort[n].groundCooling` and two components of the comfort ledger show it. Declarations without it keep their results. ([how to declare it](docs/ground-heat-pump.md#cool-the-floor-with-the-ground), AMB-138 to AMB-140, part of [#194](https://github.com/bartcortooms/libthbce2020/issues/194))
- A window of a shape takes an `overhang` above it and `fins` beside it. Its type gives `underOverhang` for the first. Declarations without them keep their results. ([how to declare them](docs/any-shape/walls.md#an-overhang-above-a-window-and-fins-beside-it), AMB-103, part of [#183](https://github.com/bartcortooms/libthbce2020/issues/183))
- A shape takes `pergolas`, each with a solid cover, a cloth or sheet, slats or climbing plants, and an opening takes `fixedSlats`. The windows concerned get the factors of the Th-Bat rules for such a shade, and the report names what those rules do not see. `measureShape` then returns `pergolas`. `compileShape` and `declareShape` take the option `slatsYear`, for slats with values of their own. Declarations without them keep their results. ([how to declare them](docs/any-shape/walls.md#a-pergola-and-fixed-slats-before-a-window), AMB-150 to AMB-154, [#183](https://github.com/bartcortooms/libthbce2020/issues/183))
- A full declaration can say with `fixedShade: 'IN_FACTORS'` that the factors of a window have such a shade in them, beside near masks for its fins or overhang. (AMB-152)
- A shape takes an unheated `sunspace` against one side of the ground floor, with its glass, blinds and openings in `envelope.sunspace`. The walls and windows behind it follow from its place. A full declaration with a `solarizedBuffers` that has a wall behind it now gives Cep too. Declarations without one keep their results. ([how to declare it](docs/any-shape/rooms.md#an-unheated-sunspace-against-the-house), AMB-104 and AMB-105, part of [#185](https://github.com/bartcortooms/libthbce2020/issues/185))
- One air-to-air heat pump in the living room with electric heaters in the other rooms, on one or two storeys and in a described shape. `installation.rooms` gives the areas and `installation.electricHeaters` the heaters, and the library derives the shares (Annexe III §8.2.3). `exampleAirUnit()` is an example. The report keeps the electricity of the unit and of each heater apart. ([how to describe it](docs/houses.md#an-air-unit-with-electric-heaters), AMB-110 to AMB-115, [#189](https://github.com/bartcortooms/libthbce2020/issues/189))
- **A solar water heater for one home**, tested as one kit of collectors, pump and tank, with an electric element in the tank, beside electric heaters. `installation.domesticHotWater.kind: 'SOLAR_STORAGE'` declares it, and `exampleSolarWater()` is an example. Each month of `finalEnergy.detail` and the year have its heat from the sun, its backup, its pump, its losses and the heat above the highest temperature of the tank in `solarWaterHeater`. Hourly exports have two new columns at the end. No earlier declaration changes. (AMB-120 to AMB-129, [the guide](docs/solar-water.md), [#191](https://github.com/bartcortooms/libthbce2020/issues/191))
- A shape takes walls of several types: `envelope.wallTypes` by name, `wallTypeId` on a side, and `shape.wallParts` for a part of a side, on one level or both. `shape.innerWalls` with `junctions.innerWall` adds the edges of inner walls that interrupt the insulation. `measureShape` then returns `typedWalls` and `innerWallsM`. An entry of `lowerRoof.wallsBehind` can name its `wallTypeId`. Declarations without them keep their results. The [combined example](examples/combined-house.json) has both now, so its Bbio goes from 83.3 to 88.1, its DH from 1,326 to 1,343 and its Cep from 127.6 to 133.9. ([how to declare them](docs/any-shape/walls.md#walls-of-several-types), AMB-147 to AMB-149, part of [#197](https://github.com/bartcortooms/libthbce2020/issues/197))
- **A part of the top level can be open up to the slopes**, beside rooms under an unheated attic: `openSlopes` on a roof of kind `UNHEATED_ATTIC`, with its rectangle, its ridge and its windows. It works on one storey and on two, in a rectangle or in one wing of an L, and in a house that is turned by any angle. It needs `ShapeEnvelope.atticWall` and the junctions `ridge`, `atticWallTop` and `atticWallFoot`. `measureShape` then returns `openSlopes`. Declarations without it keep their results. ([how to declare it](docs/any-shape/rooms.md#rooms-that-are-open-up-to-the-slopes), AMB-144 to AMB-146, part of [#196](https://github.com/bartcortooms/libthbce2020/issues/196))
- `withBbioProfile(study, profile)` calculates Bbio with one or two of our own hypotheses, to compare it with the published rules: windows that can also be opened outside the cooling season, and simplified thermal bridges in the sun of a horizontal surface. Off by default. `bbioProfileOf`, `report.bbio.detail.comparison`, `bbio.comparisonProfile` in a declaration and `--bbio-profile` go with it. ([the comparison](docs/comfort-comparison.md#the-same-for-bbio), [#66](https://github.com/bartcortooms/libthbce2020/issues/66), [#67](https://github.com/bartcortooms/libthbce2020/issues/67))
- `HouseShape.earth` ([soil against the walls](docs/any-shape/rooms.md#soil-against-the-walls)). `measureShape` then returns `earth`.
- An upper floor may go past the ground floor over the garage ([how to describe it](docs/any-shape/rooms.md#heated-rooms-over-the-garage)). It needs `ShapeEnvelope.garageCeiling` and the junction `garageCeilingEdge`. `measureShape` then returns `overGarage`.
- `HouseShape.lowerRoof` can be left out when the upper floor covers the whole ground floor.
- `exportRsee` writes a wall in the ground and a floor over an unheated space.
- **Atelier:** a wall of the upper floor can be pulled out over the garage, and a wall of the ground floor can have soil against it. The plan and the scale model show both.
- **Atelier:** a window of the plan can get an overhang above it and a fin on each side. The picture shows them, also for a house opened from a declaration.
- **Atelier:** the colour of the walls and of the roof is a setting, in the example houses and in a described house. Nothing changes until one is chosen. Saved files and links of earlier versions open as before.
- **Atelier:** the plan of a described house can have an unheated sunspace against a wall of the ground floor, with or without outside blinds. The picture shows it. ([#185](https://github.com/bartcortooms/libthbce2020/issues/185))
- **Atelier:** the plan of a described house can have a pergola before the windows of a wall of the ground floor, with slats, a solid roof, a cloth or plants on it. The picture shows it. ([#183](https://github.com/bartcortooms/libthbce2020/issues/183))
- **Atelier:** on the plan of a described house, one wall can have another insulation than the rest. ([#197](https://github.com/bartcortooms/libthbce2020/issues/197))
- **Atelier:** on the plan of a described house, rooms behind a gable can be open up to the roof while the others keep their ceiling under the attic. ([#196](https://github.com/bartcortooms/libthbce2020/issues/196))
- **Atelier:** more equipment to choose: an air-to-air heat pump in the living room beside electric heaters, a heat pump on the ground with radiators or a heated floor, that floor cooled by the ground in summer, a solar water heater, a hot water tank in the garage, and more layouts of ventilation. Values that the page assumes are named as such.
- **Atelier:** ceiling fans in the living room, in the bedrooms or in both are a setting of the equipment. Without them nothing changes.
- **Atelier:** the page opens with another example: a two-storey house of 105 m² with large windows to the south, shaded from above, in the place of the plain box of 76 m². Its plan and every setting can be changed. Files and links that hold the earlier example open as before, with the same figures. ([#210](https://github.com/bartcortooms/libthbce2020/issues/210))
- `ventilation.kind: 'ASSESSED_HYGRO'` declares humidity-controlled extraction, type A or B, with the values of its own evaluation: equivalent flow, peak flow, Cdep, inlets and fan. The document, version, table and page are required, and the report shows them. (AMB-130, AMB-131, [ventilation](docs/ventilation.md), [#192](https://github.com/bartcortooms/libthbce2020/issues/192))
- 33 layouts of the BAHIA hygro B list, among them five main rooms with two bathrooms and one WC, and with a bathroom with WC, a bathroom and a WC. The 18 earlier ones keep their values, but the reported peak flow of two main rooms with one bathroom and one WC is now 135 m³/h, not 150: that bathroom takes 15 m³/h. (AMB-132, [the list](docs/ventilation.md#layouts-in-the-list), [#192](https://github.com/bartcortooms/libthbce2020/issues/192))
- `ventilation.kind: 'SEVERAL_SINGLE_FLOW'` declares two or more extraction systems in one house, each with its wet rooms, flows, ducts and fan. Every wet room belongs to exactly one. Every house that takes fixed extraction takes a list too. ([how to declare them](docs/ventilation.md#two-or-more-extraction-systems), AMB-155 to AMB-157, [#198](https://github.com/bartcortooms/libthbce2020/issues/198))
- `ventilation.kind: 'FIXED_SUPPLY_FLOW'` declares ventilation that only blows air in: a fixed flow, its ducts and fan, and the outlets where the air leaves. The fan warms the air, and the pressure of the house follows from the supply. You give the flow, because the method has none. A preheater is refused: the method has none for this system. `report.supply` gives the flows and the electricity. ([how to declare it](docs/ventilation.md#air-that-is-only-blown-in), AMB-141 to AMB-143, part of [#195](https://github.com/bartcortooms/libthbce2020/issues/195))
- `report.extractions` gives the flow, the duct area and the electricity of each extraction system. A full declaration holds the systems after the first in `system.otherSystems`.
- `peakHoursPerWeek` takes the control `HUMIDITY_SWITCH`, for a fan with a humidity switch and no evaluation. (AMB-157)
- `ceilingFanEnsemble` takes fans in several rooms: `servedRooms` lists the rooms of one type, `day` and `night` can be a list of types, and either can be left out. A study or another day room is an `ENCLOSED_DAY_ROOM`. ([how to declare them](docs/comfort.md#fans-in-the-living-room-and-the-bedrooms), AMB-106, [#186](https://github.com/bartcortooms/libthbce2020/issues/186))
- `ceilingFanEnsemble` is accepted in every house that accepts `ceilingFan`. Before, it needed electric heaters, an instantaneous water heater and no cooling. Declarations that were accepted keep their results.
- A full declaration (`declaration(study)`) lists the fans of several rooms as `types`, each with `servedRooms`. A saved one with `day` and `night` is still read.

Changed:

- `compile`, `tryCompile` and `compileShell` refuse a field that the declaration does not have, wherever it stands, and name its path. Before, a misspelled optional field of a wall, a window, an inertia, a ventilation or a gas or pellet installation was ignored without a word. A saved declaration with such a field stops with “Unknown field for this declaration”: correct the name or remove it. ([how input is checked](docs/api.md#handle-bad-or-incomplete-inputs))
- The report on an RSEE says of `PASSING_ROOM_BAY` that the format marks a window of a stairwell or a corridor with 1. Table 35 of Annexe III numbers it the other way round.
- **Equation numbers of Annexe III** from 1010 up were often one too high in the guides, in reports and in error messages. They now follow the edition named in [decisions](docs/decisions.md). Texts in the detail of a report changed with them: `controllerConvention` is now `AMB-062:PROGRAMMING_AND_EQ1813_AND_EQ1814`, and the source of the cooling allowance ends in `EQ2493`. The declared kind `SOURCE_EQ1730` keeps its name, although that formula is Eq. 1729. No calculated result changes. ([#130](https://github.com/bartcortooms/libthbce2020/issues/130))
- **Table numbers of Annexe III, and equation numbers below 1000,** in the guides, in reports and in error messages follow that edition too. Many were too high: by 1 for most tables, by 4 for those of chapters 11 to 13, and by 11 for the equations of ventilation (§6.2). Texts in the detail of a report changed with them, such as the source of the emitter class (`Table 216`) and the rule for the hours at the high flow (`Table57`). Declared kinds keep their names, such as `SOURCE_TABLE58_FIXED_SF_PEAK_DURATION`, `TABLE61_DEFAULT`, `SOURCE_TABLE96_HEATING_OUTDOOR_LIMIT` and `SOURCE_DEFAULT_TABLE_283_JOULE`. No calculated result changes. ([#220](https://github.com/bartcortooms/libthbce2020/issues/220))
- Eight readings are now written down. The library already followed six of them. It changed for the other two, which are under the calculated results. (AMB-160 to AMB-167, [#132](https://github.com/bartcortooms/libthbce2020/issues/132))

## 0.7.0

### Calculated results

- **A gas boiler for heating and hot water** counts each hour at rest once. In the heating season it counted the rest of an hour with hot water twice, once for each service. Gas, electricity and Cep are lower. The `combi` example, whose boiler loses about 215 W at rest, goes from a Cep of 99.6 to 96.5. With a loss of 35 W the change is 0.6 %. (AMB-098, [#124](https://github.com/bartcortooms/libthbce2020/issues/124))
- **A condensing boiler with cool water** has an efficiency of at most 100 % of the higher heating value. A very efficient one passed it and gave more heat than its gas holds. Its gas and Cep are higher. The default efficiencies stay below the limit. (AMB-100, [#125](https://github.com/bartcortooms/libthbce2020/issues/125))
- **The electric backup of a heat pump** counts its heat and its electricity also while heating restarts after a setback. Cep is higher, most where the heat pump is small or is charging the hot-water tank at that time. (AMB-081, [#129](https://github.com/bartcortooms/libthbce2020/issues/129))
- **DH with a declared two-week inertia class**: light beside a heavy daily class is calculated, where it was refused. A two-week class with a larger exchange area than the daily one is refused with a message that says why, where the calculation ran away and stopped. Class light takes 260 kJ/(K·m²) instead of 250. (AMB-099, [#128](https://github.com/bartcortooms/libthbce2020/issues/128))

Of the 21 examples only `combi` changes.

### Declarations and interface

Removed:

- `accounting` of `heatingBackup` in the Th-C periods and hours. `supplied` and `consumed` now are what counts. (AMB-081)

## 0.6.0

### Calculated results

- **Windows in the slopes over heated rooms** are calculated by `compileShape`, with the U of their tilt (Annexe III Eqs. 207 and 208), the bearing of their slope and the shade in front of it. There was no way to describe them in a shape before. (AMB-097)
- **A house of two levels with a party wall** loses less through `compileShape`: the floor between the levels no longer counts as a junction where a heated neighbour stands against both levels (Annexe IV §1.3.4). A house of 8 × 10 m between two neighbours had 33.2 m of it and has 14.6 m. (AMB-084)
- **Atelier: a described house with a joined house beside it** takes published coefficients for the edges of the shared wall, half for each house. The example houses do not change.
- **Atelier: a described house with a stove** assumes the living room from published sizes, or takes the answer to a new question. It was a fixed share before.
- **A heated floor with a small constant flow** and a water temperature that follows the weather gets its DH and Cep. Some of these houses stopped with “Temperature … is outside valid range”: a trial state in the search for the state before the first hour asked for water above 100 °C. A house that had a result keeps it. (AMB-039, [#151](https://github.com/bartcortooms/libthbce2020/issues/151))

Windows in the slopes change no declaration that was accepted before. The 21 examples keep their results.

### Declarations and interface

Added:

- `ShapeSide.neighbour` says where a joined building stands along a party wall that it does not cover whole. The rest of that wall is an outdoor wall, and the building shades the windows that see it. The junctions `partyWallStep` and `partyWallRecess` go with it. (AMB-084)
- A `HEATED_GABLE` roof of `HouseShape` accepts `windows`, and a window type `inSlope`, the U of the window laid flat ([how to describe them](docs/any-shape/walls.md#windows-in-the-slopes)). `measureShape` then returns `roofWindowsM2`.
- `ShapeEnvelope.junctions` accepts `partyWallFloor`, `partyWallRoof` and `partyWallCorner`. Without them these edges keep the junction of an outdoor wall. `measureShape` returns their lengths as `partyBridgesM`.

## 0.5.0

### Calculated results

- **A house whose upper floor is smaller than its ground floor** is calculated by `compileShape`, with a flat roof or an unheated attic over the rest of the ground floor. It was refused before. (AMB-093)
- **A wall against an unheated garage** is calculated by `compileShape`, with the coefficient b of the garage from Annexe IV §1.5.2 and its shade on the windows. (AMB-094)
- **Atelier: the windows of a described house.** The wall around a window now takes its part of the sun and the light (Annexe IV §3.3.2 and §3.3.3). A described house changes, the example houses do not.
- **The reveal of a window beside an inside corner** is now part of its near masks, in drawings and in `compileShape`, from the declared distance between the glazing and the face of the wall. It was left out, so these windows received too much sun and light. A house with such a window changes. (AMB-095)

The 21 examples keep their results.

### Declarations and interface

Added:

- An upper `ShapeLevel` accepts its own `outline` and `sides`, `HouseShape` a `lowerRoof`, and `ShapeEnvelope` the constructions and junctions of that roof ([how to describe it](docs/any-shape/rooms.md#an-upper-floor-smaller-than-the-ground-floor)). `measureShape` then returns `step`. Shapes without them are read as before.
- An attic of `cep.thermalInputRoute.nonSolarizedAttics` accepts `walls`, the walls of a higher level behind it.
- `HouseShape` accepts a `garage`, and `ShapeEnvelope` its insulation, air loss and `junctions.garageEdge` ([how to describe it](docs/any-shape/rooms.md#an-unheated-garage-against-the-house)). `measureShape` then returns `garage`.
- `cep.thermalInputRoute` accepts `nonSolarizedSpaces`, a garage with the walls towards it. The reduction b is recalculated from it and compared.
- An overhang bay accepts `revealDepthM`, and `equivalent-contour-inclusive` masks accept `reveal`. Without them the result stays the same and the assumptions of the report say that no reveal is counted.

Changed:

- `revealNearMask` of kind `contiguous-reveal` is refused. The factors of a window have its reveal in them, so it was counted twice.

## 0.4.0

Before this release, commits of 23 and 24 December 2026 called themselves 0.4.0, 0.5.0 and 0.6.0. A report or a file saved with one of those does not identify one calculation.

### Calculated results

- **Automatic shutters and roller blinds** are calculated in DH, Cep, Cep,nr and final energy, which used to be refused. In Th-D the automatic share keeps Figure 44, and Table 34 applies to the share that people operate. This is an open reading of the text, AMB-087. (#73)
- **Every house has a cooling season in summer comfort (Th-D)**, cooled or not, by Eqs. 87–90. Cooling itself stays off. Shutters and blinds then follow their summer rows, so the DH of a house with manual shutters falls by 1 to 8 % on the houses we tried. Of the 21 examples only `shutters` moves: DH from 1,226.24 to 1,209.22 °C·h, and with it the cooling allowance in its Cep and Cep,nr, from 193.79 to 193.61 kWhep/m². A glazed buffer space and windows opened by hand can move too. Bbio and final energy stay the same. The text contradicts itself here, and this is our reading: [AMB-088](docs/interpretations/seasons.md#every-group-has-a-cooling-season-in-th-d-amb-088).
- **The first hour of the year:** an automatic control starts in a cool room. Studies that stopped with an error because the temperature began between the two limits now give a result. (AMB-086)
- **Thermal bridges to an unheated space** no longer stop DH. They receive no sun and lose nothing to the sky there (Annexe III Eqs. 112 and 113).
- **Radiators beside one electric emitter**, such as a bathroom towel rail, are calculated when the radiators and the hot-water tank share one air/water heat pump. Each emitter supplies the need of the floor area it serves. (AMB-089)
- **An electric element which heats the tank at night only** is calculated on a shared heat pump (Annexe III Eq. 1811).
- **Car parks of a project** are calculated: their light, and their fans when they have any (Annexe III §§10.3 and 10.4). Each house carries its part by floor area in Cep, Cep,nr and final energy. (AMB-091, AMB-092)

The last four were refused before and move none of the 21 examples.

A house without shutters, blinds or a glazed buffer space keeps its results, except where its heating and cooling seasons overlap.

### Declarations and interface

Added:

- A window type of a compact, drawn or shaped house accepts `gpmControl: 'auto'` for a shutter or a roller blind, with its clock, presence detector and settings. [No setting has a default](docs/shading.md#an-automatic-control).
- `compileShape`, `declareShape`, `measureShape` and `isShaped` calculate a house of [any shape](docs/any-shape.md).
- `installation.electricEmitter` declares the electric emitter and its own generator. The hourly energy then has an `electricEmitter` record.
- The electric element of a tank on a shared heat pump accepts `programming: 'NIGHT_ONLY'`.
- `installedUses.carParks` of a study declaration describes the car parks and the reference area of the project, with `parkingLighting` and `parkingVentilation` set to `CAR_PARK`. The hourly, monthly and annual energy then have a `carParks` record.
- `importRsee` and `rseeResults` also return the DH, Cep and Cep,nr of a study with their ceilings, when the file holds them ([what is read](docs/rsee/import.md#import-a-house)).
- `importRseeSummer` reads the ventilation, air inlets, inertia, openings and hot-water tank of a study and gives a declaration for DH alone, or the reasons why it cannot ([what is read](docs/rsee/dh-cep.md#import-what-summer-comfort-depends-on)).
- `importRseeEnergy` also reads the heating and hot water when radiators and the tank share one air/water heat pump, the car parks, and the area of every zone of the project. It gives a declaration for Cep, or the reasons why it cannot ([what is read](docs/rsee/dh-cep.md#import-the-installation-for-cep)). A project with a lift or an escalator gets no Cep.

## 0.3.0

The first version to be tagged. It is compared with the first commit of this repository (`b13bc3c`). Every commit between the two also calls itself 0.2.0, so a report that says 0.2.0 does not identify one calculation.

### Calculated results

- **Air moisture:** the ratio of the molar masses of air and water uses 28.976 g/mol, as Table 21 prints it, instead of 28.97. Every indicator of an unchanged declaration can move. On the 21 examples the change stays below 0.0001 %, with one exception. The water heater of `floor-pv` charges at other hours: its final energy falls by 0.04 % (1.1 kWh a year) and its Cep by 0.03 kWhep/m². (#86)
- **Examples start the mass at 18 °C** in Th-B instead of 19 °C. Bbio of the 76 m² example goes from 109.20 to 109.29 points. A declaration that gives its own starting temperature is not affected. (#81)
- **Automatic shutters and roller blinds** keep the last temperature limit passed when the season, the light, the wind or the occupancy changes. Many studies that stopped with an error for lack of this now give a result. A study that already gave one keeps it. (AMB-083)

Nothing else moves a result. With the former molar mass put back, all 8,760 hours of the 18 example houses and the results of the three Th-B examples equal those of `b13bc3c` to the last bit, for the same declarations.

### Declarations and interface

Changed, and may need an edit:

- A `StudyDeclaration` saved by 0.2.0 with an electric tank must have `"DEC-005:CONVENTIONAL_START"` replaced by `"AMB-062:CONVENTIONAL_START"` in `start.thc.directJouleTank.origin`. Otherwise final energy, Cep and Cep,nr return `execution_error`. Compact houses are not affected. (#87)
- A text in the detail of a report: `controllerConvention` is now `AMB-062:PROGRAMMING_AND_EQ1814_AND_EQ1815`. Some error messages have new wording. (#87, #94)
- The [comparison profiles for summer comfort](docs/comfort-comparison.md) have new names that say they are our own hypotheses. `2025.E1.0.0:opaque`, `2025.E1.0.0:solar` and `2025.E1.0.0` are now `hypotheses:opaque-sun`, `hypotheses:opaque-sun+bridge-sun` and `hypotheses:opaque-sun+bridge-sun+vent-air+tank-room`. The old names are refused, also in a saved declaration. `report.dh.detail.calculationBasis` lists the rules in `rules`. Their results are the same.
- `ledger: true` accepts `dh` as well as `bbio`. A run that requests both returns more lines. (#84)

Added:

- `importRsee`, `inspectRsee` and `rseeResults` read the envelope of a house from an [RSEE study](docs/rsee.md). `exportRsee` writes one.
- `houseCeilings`, `slabOnGround`, `buriedWall`, `hygieneFlows`, `dryAirDensity` and `departmentClimateZones` give an application the [inputs of its own building](docs/api.md#calculate-the-inputs-of-your-own-building) and its ceilings without a simulation. (#98)
- `heatBudgetDays` gives the [heat budget](docs/budget.md) by day as well as by month.
- `hours.comfortLedger` gives the [heat account of the Th-D hours](docs/comfort.md#see-where-the-heat-of-an-hour-comes-from). (#84)
