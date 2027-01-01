"""Writes the timetables of teaching, restaurants, school canteens, sports halls, shops, libraries, crèches, changing rooms, hotels, health establishments, airports and industry from the workbook of the ministry with the conventional scenarios. Needs Python 3 and openpyxl.

Get the workbook yourself: docs/sources.md has its address. Then, in this folder's parent:

    python3 -I tools/timetables.py scenarios.xlsx > src/method/core/internal-gains/teaching-timetables.ts

Every sheet has the same rows. A room takes 76 of them, and the first starts at row 141.
"""
import sys

import openpyxl

SHEETS = {19: "EHPAD", 20: "SAN_N", 8: "HOT012_N", 9: "HOT345_N", 4: "ENS_PRI", 5: "ENS_SEC", 7: "ENS_SUP", 26: "RES_SCO_1RJ_5J7", 27: "RES_SCO_3RJ_5J7", 25: "GYM_MUN", 13: "RES_CON", 14: "RES_1RJ-5J7", 15: "RES_2RJ-7J7", 16: "RES_2RJ-6J7", 28: "GYM_PRI", 17: "COM", 6: "MED", 12: "CRE", 18: "VES", 10: "HOT012_J", 11: "HOT345_J", 21: "SAN_J", 22: "AER", 23: "IND_3x8", 24: "IND_8_18h"}
FIRST_ROOM, ROWS_OF_ROOM = 141, 76

days, years = {}, {}


def named(store, prefix, value):
    return store.setdefault(value, f"{prefix}{len(store) + 1}")


def number(value):
    if value is None:
        return "null"
    if value == "0;5":
        value = 0.5  # Text in cells J394 of GYM_MUN and GYM_PRI and J242 of VES. The other rooms have the number 0.5 there (AMB-500).
    return repr(int(value)) if value == int(value) else repr(float(value))


def read(sheet):
    cells = [list(row) for row in sheet.iter_rows(values_only=True)]
    # The sheet of libraries has two more rows at its top.
    while len(cells) > 11 and not str(cells[10][1]).startswith("Mobilit") and any(str(row[1]).startswith("Mobilit") for row in cells[11:20]):
        del cells[0]

    def at(row, column):
        line = cells[row - 1] if row <= len(cells) else []
        return line[column] if column < len(line) else None

    def label(row, column, start):
        if not str(at(row, column)).startswith(start):
            raise SystemExit(f"{sheet.title}: row {row} has {at(row, column)!r}, not {start!r}")

    def table(week, year):
        """The rows of the seven days start at `week`, and those of the five weeks of a month at `year`."""
        label(week, 1, "1"), label(year, 1, "1")
        rows = [tuple(number(at(week + day, 2 + hour)) for hour in range(24)) for day in range(7)]
        weeks = tuple(tuple(number(at(year + line, 2 + month)) for month in range(12)) for line in range(5))
        if any("null" in row for row in rows):
            raise SystemExit(f"{sheet.title}: an empty hour after row {week}")
        return f"{{ week: [{', '.join(named(days, 'day', row) for row in rows)}], year: {named(years, 'year', weeks)} }}"

    for row, start in ((11, "Mobilit"), (29, "Occupation"), (47, "Chauffage"), (65, "Refroidissement"), (83, "Ventilation"), (101, "Eclairage"), (122, "Besoins d'ECS")):
        label(row, 1, start)
    setpoints = [[number(at(row, column)) for row in (7, 8, 9)] for column in (3, 4)]
    print(f"  // Sheet {sheet.title}: {str(at(5, 3)).strip()}")
    print("  {")
    for name, (normal, short, long) in zip(("heating", "cooling"), setpoints):
        print(f"    {name}: {{ normal: celsius({normal}), reducedShort: celsius({short}), reducedLong: celsius({long}) }},")
    print(f"    movement: {table(13, 23)},")
    print(f"    occupancy: {table(31, 41)},")
    print(f"    heatingState: {table(49, 59)},")
    print(f"    coolingState: {table(67, 77)},")
    print(f"    ventilation: {table(85, 95)},")
    print(f"    lighting: {table(103, 113)},")
    label(120, 3, "L/semaine")
    print(f"    hotWaterLitresPerM2AndWeek: {number(at(120, 2))},")
    print(f"    hotWater: {table(124, 134)},")
    print("    rooms: [")
    row = FIRST_ROOM
    while str(at(row, 1)).startswith("Local N") and at(row + 2, 2):
        label(row + 3, 1, "Rat_l"), label(row + 7, 3, "Noccnom"), label(row + 8, 3, "W/"), label(row + 9, 3, "kg/h"), label(row + 55, 3, "kg/h")
        if str(at(row + 32, 3)) != "0":  # The sheet of crèches has 0 in the place of this unit in five rooms.
            label(row + 32, 3, "W")  # « Watts/unité », and « W/unité » in some rooms of hotels.
        share, people, heat, water, power, moisture = (number(at(row + r, 2)) for r in (3, 7, 8, 9, 32, 55))
        if moisture != "0":
            raise SystemExit(f"{sheet.title}: room at row {row} has a source of water besides people, which the records do not hold")
        print(f"      {{ name: '{str(at(row + 2, 2)).strip().replace(chr(39), chr(92) + chr(39))}', ratLocal: {share}, noccNomPerM2: {people}, qMaxOccW: {heat}, omegaMaxOccKgPerH: {water},")
        print(f"        occupants: {table(row + 13, row + 23)},")
        print(f"        qMaxProcWPerM2: {power}, equipment: {table(row + 36, row + 46)} }},")
        row += ROWS_OF_ROOM
    print("    ]")
    print("  }", end="")


class Later:
    """Keeps what is printed, because the days and the years stand first in the file and are known last."""

    def __init__(self):
        self.text = []

    def write(self, text):
        self.text.append(text)

    def flush(self):
        pass


book, out, later = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True), sys.stdout, Later()
sys.stdout = later
for use, sheet in SHEETS.items():
    print(f"/** Use {use} of Annexe III Tableau 4. */\nexport const USE_{use}: UseTimetables =")
    read(book[sheet])
    print(";\n")
sys.stdout = out
print("""/**
 * The conventional timetables of teaching (uses 4, 5 and 7), of restaurants (13 to 16), of shops (17), of libraries (6), of crèches (12), of changing rooms (18), of hotels at night (8 and 9) and by day (10 and 11), of residential care (19), of health establishments by night (20) and by day (21), of airports (22), of industry (23 and 24), of school canteens (26 and 27) and of sports halls (25 and 28) of Annexe III Tableau 4 (p. 57). Written by
 * tools/timetables.py. Do not edit.
 * @source ✅ Official scenarios workbook of 29 April 2026 (docs/sources.md), one sheet for each use,
 * with the decimals that it stores. No study has checked uses 4, 5, 6, 8 to 28 (AMB-471, AMB-483, AMB-500, AMB-662, AMB-664, AMB-666, AMB-668, AMB-670, AMB-672, AMB-674).
 */
import { celsius } from '../../utils/units.js';
import type { UseTimetables } from './use-timetables.js';

// The 24 hours of a day. The first is the one from 0 to 1 h, legal time.""")
for row, name in days.items():
    print(f"const {name} = [{', '.join(row)}];")
print("// The factor of each week: a line for each week of a month, a column for each month.")
for weeks, name in years.items():
    print(f"const {name} = [\n" + "\n".join(f"  [{', '.join(line)}]," for line in weeks) + "\n];")
print("\n" + "".join(later.text).rstrip())
