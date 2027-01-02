# All documents

The [README](../README.md) has the three ways in. This page lists every document of this folder once, by subject. A long guide is a short page that leads to its parts. Most guides work through one question with numbers you can reproduce. They are in English, and several use the [command line](command-line.md).

## The Atelier

The [Atelier](https://bartcortooms.github.io/libthbce2020/) is the page that shows how the regulation judges a house: which wall loses the heat, which July afternoon counts as too hot, and why a heat pump changes Cep but not Bbio.

| Document | What it answers |
| --- | --- |
| [Residential studio](studio.md) | What do the pictures and settings do? How do I enter my own house, as JSON too, and my own weather files? |
| [Why the Atelier is the way it is](studio-principles.md) | What are the reasons behind its design? [Who it is for](../usability/PERSONAS.md) describes the visitors |

What you can do with it:

| You want to | In the Atelier |
| --- | --- |
| See where a house gains and loses its heat | **Bbio · Building need.** The year's heat flowing through the drawn house, with what heating and cooling must add or remove |
| Understand summer discomfort | **DH · Summer discomfort.** Which hours count towards DH, by how much, and what that adds to Cep |
| Compare heating systems | **Cep · Energy used.** Electric panels, heat pumps, gas, wood and PV on the same house, from what is bought to what becomes heat |
| Look closer | The same figure over the year, over three days and during one hour, with all 8,760 hours always in sight |
| Watch a figure build up | **Watch the year add up** adds the hours up to the figure and its ceiling |
| Find what matters most | The settings stand in one list, ordered by how far each can still lower the figure on screen |
| Test a design idea | Try a choice. The page shows the figure before and after, the steps between them and the cause, and the change is kept beside the house as a variant |
| See how a figure is calculated | **Calculation**, over the picture: the formula, its terms, each line of the balance, the equations of the hour and the legal reference |
| Keep or show a result | Save the study or share it with a link |

The page starts from pictures and plain sentences. Each choice shows the value the calculation uses, such as the U-value behind “high insulation”. Thermal engineers find the equations, conductances, residuals and raw hourly records in **Calculation**.

## Start with the library

| Document | What it answers |
| --- | --- |
| [From a declaration to an annual study](api.md) | Which function do I call, and what does the report hold? |
| [The command line](command-line.md) | How do I run a study without writing code? |
| [Seven experiments with the same house](houses.md) | What changes when the heating system changes? |
| [Study an envelope before choosing equipment](shell.md) | What can I calculate before choosing equipment? |
| [Which combinations fit the design brief?](choices.md) | Can I compare an application's shortlist? |
| [Weather for an annual study](climate.md) | Which weather files does a study need, and how are they prepared? |
| [Permit dates and limits](editions.md) | Which ceilings are available, and which edition applies? |
| [Reading simulation diagnostics](runtime.md) | How should I interpret a warning? |
| [When a tiny change moves a result](small-changes.md) | Why did my DH or Bbio jump after a small change? How sure is a figure? |
| [A faster Bbio, DH and Cep](fast.md) | How can I calculate a hundred variants while somebody waits? Experimental |

### What the library covers

The supported end-to-end route is an ordinary metropolitan French single-family house with an explicitly declared installation. [Equal flats](collective.md#summer-comfort-and-energy-of-equal-flats) with their own equipment work the same way. Th-B can also run independently for houses, a declared collective zone, offices and separate building parts. The office exercise uses the lighting convention of permits before May 2026.

Coverage depends on the envelope, installed products, control declarations and edition. The [validation notes](validation.md) identify known discrepancies and the limits of the evidence. Lifecycle carbon and the preparation of a regulatory filing are outside this thermal library.

## Describe a building

| Document | What it answers |
| --- | --- |
| [A house described by its shape](any-shape.md) | Can I describe my own house, with its neighbours and trees? |
| [A house drawn from exterior corners](drawing.md) | What does an extra corner cost in heat loss? |
| [Where does the heated volume end?](pitched.md) | What changes if the heated space ends at the ceiling under a pitched roof? |
| [From dimensions to a thermal network](envelope.md) | How do materials and windows become conductances? |
| [Read and write a building as gbXML](gbxml.md) | Can I start from a model drawn in Revit or Rhino, also on another website? Can another program open my house? |
| [The values of the example offices](usual-offices.md) | Where do the usual values of the offices in the Atelier come from? |
| [Open a study exported by an RE2020 tool](rsee.md) | Can I open a study (RSEE file) exported by an RE2020 tool, or write one? |
| [Which flat needs the most heat?](collective.md) | Can three flats share a pressure zone? How are flats calculated? |
| [How do the home and office contribute to Bbio?](parts.md) | How are different building uses combined? |

## Heat in the rooms

| Document | What it answers |
| --- | --- |
| [One hour in a three-node network](method.md) | Why does a surface warm before the room air? |
| [Why did the house need heat in this hour?](bbio.md) | Why is the heater off despite a cold room? |
| [Why does this hour need heat?](response.md) | How much power brings a room to its setpoint? |
| [Follow the heat over a month](budget.md) | Where did the heat go in January? |
| [Reconstruct a recorded Th-B hour](replay.md) | Can I reproduce an hour after saving the results? |
| [How much heat does the house need?](heating-need.md) | How much heat does a floor need before pipe losses? |

## Windows, summer and ventilation

| Document | What it answers |
| --- | --- |
| [Why does a hot hour count?](comfort.md) | When does a hot hour count? How can I [find the longest hot spell in a month](comfort.md#find-a-spell-of-overheating)? |
| [Which assumption changed the summer result?](comfort-comparison.md) | How much do a few assumptions weigh in a summer result? Read the [limits of the summer results](validation.md#summer-comfort) with it |
| [Why do shutters improve comfort but increase electricity use here?](shading.md) | What does solar protection change in comfort and in imports? |
| [What changes when a shutter closes?](bays.md) | How far did one window open or one shutter close, hour by hour? |
| [Ventilation](ventilation.md) | Can I declare humidity-controlled ventilation, [two extraction fans](ventilation.md#two-or-more-extraction-systems), or [a fan that only blows air in (VMI)](ventilation.md#air-that-is-only-blown-in)? |

## Heating, hot water and solar panels

| Document | What it answers |
| --- | --- |
| [Following a Th-C hour](energy.md) | Where does the purchased energy go? |
| [How much of the hour can the heat pump use?](air-water-hour.md) | What if hot water takes priority over heating? |
| [What changes when the water flow follows the heating load?](variable-flow.md) | How does outdoor reset affect radiator demand? |
| [What changes when the heat comes from the ground?](ground-heat-pump.md) | How does the same house do on air and on ground? |
| [What does a buffer tank in the heating circuit cost?](buffer-tank.md) | How do its volume and its temperature change the Cep and the DH? |
| [A heated floor and a separate split cooler](floor-cooling.md) | Can heating pipes and cooling equipment coexist? |
| [How much electricity does the cylinder use?](floor-cet.md) | What changes if the water heater has no backup element? |
| [Heating with the air that ventilation removes](extract-heat-pump.md) | What does a heat pump on extracted air do in a flat or a house? |
| [Hot water from the air that ventilation removes](extract-water.md) | Can the water heater use the air that ventilation removes? |
| [How much gas goes to hot water?](gas-water.md) | How much gas goes to the taps, with a combi and with a separate water heater? |
| [How much hot water can the sun heat?](solar-water.md) | What does a solar water heater bring, and what does it lose? |
| [Where did the heat in the cylinder go?](storage.md) | Why does the tank charge when the taps are closed? |
| [How much heat does a manual log stove supply?](logs.md) | Why does a log stove reduce Cep but increase total imports? |
| [Where does rooftop solar power go?](floor-pv.md) | Which uses receive roof generation? |

## Check the work

| Document | What it answers |
| --- | --- |
| [What the numbers establish](validation.md) | What has been tested and compared, and which differences are known? |
| [Where official results differ from the text](official-results.md) | Which other rules do official results point to, how do I calculate with them, and how close does it come? |
| [Là où les résultats officiels s’écartent du texte](official-results.fr.md) | The same in French. It starts with what we do not understand yet |
| [Reading Th-BCE 2020 alongside the code](decisions.md) | Which equation is where in the calculation? |
| [Choices for the envelope and the hourly heat balance](choices-envelope.md) | How do we read the text where it is unclear about walls, windows and heat? |
| [Choices for comfort, ventilation and seasonal controls](choices-comfort.md) | The same for summer, air and seasons |
| [Choices for equipment, air exchange and reporting](choices-equipment.md) | The same for equipment and reports |
| [Interpretations](interpretations/README.md) | Which page explains an AMB number, and which pages are there by subject? |
| [Which readings do official results fit?](readings-and-results.md) | What do official results say about the doubts of the specification? |
| [Errors in the text of Th-BCE 2020](errors-in-the-text.md) | Which errors in the printed method and its weather data matter most, and what do we calculate instead? |
| [Erreurs dans le texte de la méthode Th-BCE 2020](errors-in-the-text.fr.md) | The same in French |
| [The official texts behind the calculation](sources.md) | Which texts and editions are used, and where can I read them? |

The [specification](../spec/README.md) stands beside the library. It has the method in small parts, written from the official text alone.

## Work on the project

| Document | What it answers |
| --- | --- |
| [Work on the project](develop.md) | How do I build the Atelier locally and run the checks? |
| [Versions and releases](releases.md) | How do I stay on one version, and when does it change? The [changelog](../CHANGELOG.md) has each version |

[AGENTS.md](../AGENTS.md) has the aims of the project and the rules for a change.
