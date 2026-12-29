# Offices

Section and equation numbers are those of Annexe III unless another source is named. The interpretations have no official standing. [Every AMB number and its page](README.md).

## Bbio of offices

- **AMB-360 · Shutters and blinds of offices without people** (§4.1.3.6.12, Eqs. 50 to 53, p. 62, and Figures 36, 39, 42, 45 and 47, pp. 197 to 206). The method has three states for the people who work a blind: there (1), out during the day (0) and away for the night (−1). An empty hour of an office is always −1.
  - *Why.* Eq. 51 gives −1 to every empty hour. Eq. 52 makes it 0 only for an absence between hours 7 and 22 of one day, with people before and after it. A home on a weekday has one. The timetable of offices has none: they are empty from the evening to the morning and at weekends.
  - *Effect.* On a sunny Sunday the blinds of an office are in their state of the night.
  - *Doubt:* small. The specification reads it in the same way, and [its office](../../spec/year/buildings/office-with-electric-radiators.json) has blinds and the same results.
- **AMB-361 · Air of offices in a study file** (§6.2.3.1.3, Eqs. 399, 402, 405 and 408 and Tableau 56-1, p. 334). The Bbio of offices has 4 m³/h per m² of useful area in occupied hours and 0.42 in the others, with at least 60 m³/h. A file has two fields for the flows of Bbio (`Qv_occ_BBIO`, `Qv_inocc_BBIO`). They are compared with these and not used.
  - *Why.* The text says « On utilise les débits conventionnels suivants » for every use that is not housing. Nothing in them comes from the project.
  - *Against it.* For homes the same field is the flow of the calculation (AMB-005). Some files of offices hold these very flows, and others hold smaller ones, with nothing outside the working hours.
  - *Evidence.* Two studies hold smaller flows, and the results in both have the ventilation loss of the text. With it, the [Bbio of `rset-aa`](../validation.md#offices-bbio-predicted-first) agrees within 1 %. We had expected the flows of the file.
  - *Doubt:* small. The note `OFFICE_AIRFLOW_DIFFERS` says when the fields differ.
- **AMB-362 · Parts of the floor in the lighting records** (§7.1.3.6, Eq. 787). Each room has its part of the group, and the powers of the rooms are added. In study files the parts do not always make 100 %. They are used as written: with less, the rest of the floor has no lamps. With up to 0.5 % more they pass as rounded, and above that the file is refused.
  - *The other reading* divides each part by their sum. The equation has no such step.
  - *Doubt:* small. A part that is missing is a gap in the study, and we do not fill it. The note `LIGHT_SHARES` gives the sum.
- **AMB-363 · Light of a meeting room** (§7.1.3.6.3, Tableau 78). The library uses 500 lux, from the editions before 2026, for permits of 2022 to 2025. The edition of 2026 prints 50 lux, and the [specification](../../spec/components/rooms-and-lamps-of-other-uses.yaml) follows it (`meeting-room-in-an-office-building`).
  - *Why.* Meeting rooms need as much light as offices in the older editions. The import refuses offices with a permit from 2026, because we do not know which of the two holds for them.
  - *Doubt: medium. Effect: large where there are many meeting rooms.* The need for light and the heat of the lamps both change. The note `MEETING_ROOM_LIGHT` stands in every import with such a room.
