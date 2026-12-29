# Weather for an annual study

Prepare a climate at the site where it will be used. Reuse it for each building variant at that same location. The library takes CSV **text** and does no fetching or file I/O. Weather data is not bundled.

```js
import { loadClimate, teachingClimate } from 'libthbce2020'

const location = {
  zone: 'H2b', altitude: 120, latitude: 47.2, longitude: 2.6, timeZone: 1
}

const example = teachingClimate(location)
console.log(example.kind, example.hour('Th-D', (205 - 1) * 24 + 15))

// Supply your own raw CSV strings and identify their origin.
async function studyClimate(bcText, dText) {
  return loadClimate({
    location,
    thBC: { csv: bcText, source: 'Project weather archive', id: 'my-bc-year' },
    thD: { csv: dText, source: 'Project weather archive', id: 'my-d-year' }
  })
}
```

The zone and scenario are declarations. A file's contents cannot prove its origin or region. Use the actual zone, altitude in metres, signed latitude and longitude in degrees, and standard UTC offset in hours. When working from a house, use `{ ...house.site, zone: house.site.climateZone }`. The function `assertClimateLocation(climate, location)` checks all five fields. Changing site requires a climate prepared from uncorrected inputs for that site.

## Where the weather comes from

The API has two entry points. `teachingClimate` generates an invented year pair. The example studies start with this option. `loadClimate` takes your own uncorrected CSV text. The CLI reads local files and the Atelier accepts them under **Ouvrir · Open**. A missing scenario stays missing.

The [ministry's RE2020 weather page](https://rt-re-batiment.developpement-durable.gouv.fr/documents-complementaires-a706.html) describes the conventional years derived from Météo-France observations for 2000–2018. It restricts those data to RE2020 regulatory calculations and prohibits sharing them, including extracts. Keep them outside version control. The ministry workbook must be converted to hourly CSV before loading. An open typical year from the same station can differ substantially, especially in the choice and timing of hot weather. Use the same input files on both sides when comparing calculation methods.

### Export the conventional years

If you have the ministry workbook under its terms of use, keep a private copy as `.local/weather.xlsx`. Pick the two worksheets for the building's zone, for example `H2b_Th-BC` and `H2b_Th-D`. Export each sheet with the header, comma separators, decimal points and the original numeric precision. A spreadsheet's displayed decimal places can hide precision. Keep the UTC order and leave altitude corrections to the library.

Here is an optional local export using Python with `openpyxl`. It reads the stored values and refuses to overwrite an existing CSV.

```python
import csv
from pathlib import Path
from openpyxl import load_workbook

zone = "H2b"
folder = Path(".local")
book = load_workbook(folder / "weather.xlsx", read_only=True, data_only=True)
try:
    for mode in ("Th-BC", "Th-D"):
        name = f"{zone}_{mode}"
        rows = list(book[name].values)
        if len(rows) != 8761 or any(row[0] != h for h, row in enumerate(rows[1:])):
            raise ValueError(f"{name} must have a header and UTC hours 0 through 8759")
        with (folder / f"{name}.csv").open("x", encoding="utf-8", newline="") as out:
            csv.writer(out, lineterminator="\n").writerows(rows)
finally:
    book.close()
```

With those two files, run the electric teaching house with its installed systems in H2b.

```sh
node bin/study.js --example electric --th-bc .local/H2b_Th-BC.csv --th-d .local/H2b_Th-D.csv --format json > .local/study.json
```

The filenames above are examples. They do not select a zone or certify the contents. Keep your archive label and edition in `source` and `id` when calling the API. A report preserves those fields under `climate.sources.thBC` and `climate.sources.thD`. With Web Crypto available, each CSV record also includes `csvSha256`, the SHA-256 digest of the supplied text encoded as UTF-8 before parsing or altitude correction. Even a line-ending change alters that digest.

`compare(a, b)` reports differences in the source labels, site or CSV contents. Two folders can contain identically named files with different years. Where the digest is unavailable, the comparison says that the file identity could not be checked. Matching digests establish text identity only. Keep hourly results private if they contain restricted weather observations.

## Which files to supply

| Intended calculation | Climate input |
| --- | --- |
| Bbio only | `thBC` with `bbioOnly: true`, hourly Teau optional |
| Bbio and final energy | `thBC` with hourly Teau |
| DH | `thD` with hourly Teau |
| Cep and Cep,nr | Both years with hourly Teau |

The input type requires at least one year. `climate.available` reports the weather prerequisites for Bbio, Th-C and DH. Building and system inputs may have additional requirements. Bbio and Th-C share a single prepared Th-BC data set. Th-D always has its own year.

In a worker, transfer the CSV text and declarations and prepare them inside the executing environment. A prepared climate has methods and is local to the library instance. Its JSON representation contains just the location, kind, source metadata and availability. Each `hour` result is a separate immutable, serializable record.

## Read a weather hour

Each CSV has a header and 8,760 consecutive UTC hours numbered 0 through 8759. The weather calendar starts on 1 January and uses non-leap month lengths. The legal-time schedule for occupancy and other controls is a separate coordinate. The spring and autumn transitions do not add or remove any weather rows.

| Common CSV heading | Input unit or convention | Inspected field |
| --- | --- | --- |
| h | UTC start hour | hour |
| Te0 | °C at sea level | outdoorC |
| Teciel | °C | skyC |
| Teau | °C before altitude correction, required for Th-C and Th-D | coldWaterC |
| we0 | g water/kg dry air | humidityKgPerKg |
| IDn, Idi | direct normal and diffuse horizontal W/m² | directNormalWm2, diffuseHorizontalWm2 |
| Gamma, Psi | degrees, azimuth clockwise from south, east negative | solarElevationRad, solarAzimuthRad |
| Vent | m/s | windMs |
| Hr0, DirVent | optional %, degrees | relativeHumidityPct (station value), windDirectionDeg |
| EDn, Edi | optional lux | directNormalLux, diffuseHorizontalLux |

The CSV loader accepts comma-delimited rows and decimal points. The Atelier also takes semicolons with decimal commas and rewrites them first: the source in its report says so, and the digest is that of the rewritten text. For example, a header for both scenarios could be `h,Te0,Teciel,Teau,we0,IDn,Idi,Gamma,Psi,Vent`. If illuminance is absent, the loader derives it using the direct and diffuse irradiance and the sun's elevation in degrees.

Arrêté du 4 août 2021, Annexe III §3.1.2 and §3.1.3.4–5 define the climate quantities and corrections. For site altitude up to and including 400 m, the method uses 100 m as the correction height. Above 400 m through 800 m it uses 500 m. Above 800 m it uses 900 m.

For example, at 800 m altitude Te0 = 10 °C gives 10 − 0.005 × 500 = **7.5 °C**. The same correction applies to Teau. A we0 value of 6 g/kg gives (6 − 0.0025 × 500) / 1000 = **0.00475 kg/kg**. In very dry hours the written correction can give a value slightly below zero. The calculation goes on with it, and the air of the rooms can follow ([AMB-368](interpretations/heat-balance.md#initial-conditions-and-seasonal-controls)). A declared first humidity of the rooms may not be negative. Sky temperature, sunshine and wind remain as supplied.

## Reproducible teaching experiment

`teachingClimate` returns two synthetic years. It is an explicit classroom choice. The library never uses it to complete a missing study file. It has no station observations, certified design conditions or measured local weather.

The two scenarios have the same seasonal and daily temperature waves, five-day weather cycle and daylight geometry. The Th-D scenario adds a smooth hot spell peaking at **+7 °C on day 205**. The sky temperature follows the air temperature, while radiation, wind, water content and cold-water supply remain unchanged. The solar position uses a simplified declination curve and the midpoint of each UTC hour adjusted for longitude. The location controls sun angles and altitude corrections. The zone label does not select a regional temperature profile.

Inspect the same afternoon in each year, then follow the temperatures through sunset. For an attribution experiment, remember that Th-D and Th-BC also have different operating rules. Comparing their results alone cannot isolate the effect of weather.
