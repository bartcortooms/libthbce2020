# Reading simulation diagnostics

An annual study returns a diagnostic snapshot. The library writes no diagnostic text to the console and uses the same numerical checks in a browser and in a batch job. Each evaluation owns its counters. Retaining a result or running multiple studies concurrently leaves the other studies' reports unchanged.

## When a calculation stops

The thermal solver checks finite inputs, node temperatures, heat transport and the linear solve. The Th-B hour also checks power magnitudes, distribution closure and the first-law energy ledger. A failed check interrupts the calculation. Inspect the offending quantity and the hour before interpreting any indicator.

A distribution can legitimately have a negative light-surface share. In Annexe III equations 351–352, the equivalent daily mass area can exceed the opaque area. For example, 120 m² of equivalent mass area and 80 m² of opaque area give shares of 0.1 to air, 1.35 to mass and −0.45 to light surfaces. They sum to one. Clamping the last share to zero would inject excess energy.

## Reading an advisory

The Th-B hourly check uses actual heating and cooling powers and the end-of-hour temperatures. The following observations are engineering heuristics. They leave the computed hour unchanged and convey no regulatory verdict.

| Advisory | Condition | Departure in K |
| --- | --- | --- |
| Heating causality | Heating above 100 W, exterior below 15 °C, indoor air colder than outside | Exterior minus indoor air |
| Cooling causality | Cooling above 100 W, exterior above 25 °C, indoor air above 30 °C | Indoor air minus 30 °C |
| Temperature ordering | Heating active, exterior below 15 °C, indoor–outdoor difference at most 30 K in magnitude, mass below the exterior or above the air by more than 0.001 K | Largest departure beyond that margin |

For example, air at 20 °C and mass at 22 °C during heating can reflect heat stored earlier. Follow the mass temperature and gains back several hours. The radiation term φsh combines solar and sky effects on opaque elements and thermal bridges (Annexe III §5.21.3.8, equations 344–345). A positive φsh alone gives no evidence that the heater ran. The network therefore evaluates solar forcing on each trial without attaching an equipment advisory.

Each entry in `advisories` gives the study scope, source, invariant name, total occurrence count, the first five samples and the worst sample. Ties keep the earliest observation. Each sample records the simulation hour in `at`, the departure in `magnitude` and diagnostic values in `violation.context`. Temperatures use °C and powers use W. An occurrence count can include multiple groups in one hour.

The `messages` list has what the method itself says of an installation, such as the message of a hot-water tank that stays cold for a week (AMB-290). It counts repeated messages by scope and severity. It retains up to 32 distinct messages per scope, each at most 512 characters, then counts omitted occurrences separately for each severity. Diagnostic output stays small even if a warning repeats for a full year.
