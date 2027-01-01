# Which readings do official results fit?

The [specification](../spec) follows the published text. Where the text is unclear it chooses between readings. This page sets those choices beside what is publicly known about the results of the official engine.

**This page never changes a component.** Only the text decides what `spec/` says ([why](../spec/README.md#the-text-and-the-official-engine)). A reading that official results fit is evidence about the engine, not about the text.

It covers the 33 readings with a doubt that change a yearly result of one of our invented buildings by 1 % or more, as [DOUBTS.md](../spec/DOUBTS.md) counted them on 26 December 2026. That page has the arguments and the size of each effect.

**In short:**

| What is known | Readings |
| --- | ---: |
| Official results fit the option of the specification | 1, in part |
| Official results point to a rule that is neither option | 2 |
| Suspected to play a part in a difference, nothing isolated | 3 |
| Not known | 27 |

## What counts as evidence here

- **No result of the specification has been compared with an official one.** All evidence comes from comparisons of the library in `src/`. [Validation](validation.md) and the issues linked below describe them, in words. They cover a limited set of cases, and two errors can cancel out in a yearly total.
- **A comparison counts only if it isolates the reading.** A total that comes close says nothing about each choice behind it.
- **Where the library takes another option than the specification, its comparisons say nothing about the option of the specification.** The last column of the tables shows this. It rests on [STATUS.md](../spec/STATUS.md), on the choices of the library and in a few places on its code.
- **The ministry has answered none of the 33**, as far as we know. Where its FAQ comes near, the table says so.
- **Our [hypotheses](comfort-comparison.md) are ours.** They show how much a rule weighs, and do not prove what the engine does.

## With some evidence

| Question | The specification follows | Official results fit | Evidence, and how sure | Library |
| --- | --- | --- | --- | --- |
| When it is only the summer comfort that is judged, or when a home has no cooling system, does the home still have a cooling season?<br>[season-of-the-day](../spec/components/season-of-the-day.yaml), `cooling-season-in-summer-comfort`, and 4 more | Yes, every home has the season that it would have with cooling | **The same option**, for shutters in summer comfort | Comparison. Fairly sure, not more. Without the season, homes with shutters worked by hand had a higher DH than official results in a hot climate. With it that is no longer so ([#72](https://github.com/bartcortooms/libthbce2020/issues/72), [validation](validation.md#known-differences-from-the-regulatory-engine)). Two hypotheses about the sun on walls and thermal bridges were switched on, and the first comparison also used other summer weather. It does not show when the season starts and ends, and says nothing about the other four places, such as fans and air units | Same in summer comfort ([AMB-088](interpretations/seasons.md#every-group-has-a-cooling-season-in-th-d-amb-088)). Same for ceiling fans in the energy use of a home without cooling ([AMB-049](interpretations/fans.md#ceiling-fans)) |
| Are the flows turned into dry air before they enter the balances?<br>[air-entering-a-group](../spec/components/air-entering-a-group.yaml), `dry-or-moist-air` | No | **Probably neither** | Comparison. A small difference was traced to the density of the ventilation air ([#71](https://github.com/bartcortooms/libthbce2020/issues/71)). The sources set a density without humidity against the printed one. That is not an option here. The density of dry air alone, which the other option amounts to, lies further from it than the printed one. The hours that we compared since then fit the density without humidity in the Bbio and DH of homes ([AMB-626](interpretations/openings.md#air-inlets-and-leaks)). Air through leaks was not tested apart | Same |
| Air holds some water vapour. Is the mass of air in the balances the mass with the vapour or without it?<br>[zone-air-balance](../spec/components/zone-air-balance.yaml), `dry-or-moist-air`, and 3 more | With the vapour, as printed | **Probably neither** | The same comparison | Same |

## Suspected, not isolated

In houses with openable windows the cooling need of spring differed from official results. Two rules explain it: the one that keeps windows shut outside the cooling season ([#67](https://github.com/bartcortooms/libthbce2020/issues/67)), which is not one of the 33, and the temperature at which a window starts to open ([AMB-217](interpretations/openings.md), [#69](https://github.com/bartcortooms/libthbce2020/issues/69)). The readings below are about the same windows. No source tested the others one by one.

| Question | The specification follows | The other option | Note | Library |
| --- | --- | --- | --- | --- |
| Air blows through a home when windows are open on several sides. How do their open areas together give the area that counts for this draught?<br>[window-airflow](../spec/components/window-airflow.yaml), `sors-in-table-41` | The two equations: like openings one behind the other | The table of symbols: the root of the sum of the products | FAQ RE2020 018 says which groups are open on several sides, without a formula | Same |
| People open windows against the heat. What happens to a window at night, while they sleep, and while nobody is there?<br>[window-opening](../spec/components/window-opening.yaml), `nights-and-absences` | It stays as people left it, but noise and the outdoor temperature still count | In homes it stays exactly as it was in the last hour of the evening | FAQ RE2020 018 speaks of cooling at night through open windows. That speaks against a third option, windows shut at night, and does not choose between these two | Same in Cep and DH. **Other** in the Bbio, where the suspicion is: there people adapt the window at night too ([AMB-042](interpretations/openings.md)) |
| People open a window more and more as the room gets warmer. How far below the temperature of a fully open window do they start?<br>[window-opening](../spec/components/window-opening.yaml), `start-of-opening` | 2 °C | 1 °C | Comparison: 1 °C fits. The figure on the same page draws it that way | **Other** ([AMB-217](interpretations/openings.md)) |

## Not known

No source tells which option official results fit. The largest effects come first.

| Question | The specification follows | The other option | Library |
| --- | --- | --- | --- |
| Page 1400 says that the summer comfort limit is strictly identical to an earlier sheet (4.5), but the two print different rules. Which holds?<br>[summer-comfort-limit](../spec/components/summer-comfort-limit.yaml), `same-as-the-comfort-indicators`, and 1 more<br>*The library came close to official DH with the first option, but with two hypotheses switched on ([#72](https://github.com/bartcortooms/libthbce2020/issues/72)). That did not test this reading.* | That of its own sheet, with a maximum and a rule for the night | That of the earlier sheet, without them | Same. It counts the night one hour later ([AMB-160](interpretations/seasons.md)) |
| Heavy walls store heat over two weeks and over the year. Is this stored heat calculated anew every hour, or once a day and once every 14 days?<br>[long-heat-storage](../spec/components/long-heat-storage.yaml), `step-of-the-slow-masses` | Every hour | Once a day, and once every 14 days | Same |
| Heat stored over two weeks and heat stored over the year each follow an average of the past. Which average belongs to which?<br>[long-heat-storage](../spec/components/long-heat-storage.yaml), `which-mean-drives-which-mass` | 24 hours for the storage over two weeks, 14 days for that over the year | The other way round | Same |
| How much light comes with a watt of direct sunshine depends on the height of the sun. Does that formula take the height in radians or in degrees?<br>[sun-and-sky-on-a-surface](../spec/components/sun-and-sky-on-a-surface.yaml), `unit-of-the-sun-height-in-the-illuminance` | Radians | Degrees | **Other**: degrees ([AMB-027](interpretations/windows.md)) |
| How much light does a meeting room in an office building need?<br>[rooms-and-lamps-of-other-uses](../spec/components/rooms-and-lamps-of-other-uses.yaml), `meeting-room-in-an-office-building` | 50 lux | 500 lux | Same for a permit from 1 May 2026. **Other** before: 500 lux, from the earlier editions ([AMB-363](interpretations/offices.md)) |
| People are in a part of the building only. Do the blinds of the empty rooms follow the light outside?<br>[venetian-blinds](../spec/components/venetian-blinds.yaml), `empty-rooms-of-an-occupied-zone`, and 1 more | Yes | No, they keep their day position | Same, for homes |
| A heater could not give all the heat in the hour before, and now there is new demand too. Does it work at the water temperature of this hour or at that of the hour before?<br>[temperature-of-a-generation](../spec/components/temperature-of-a-generation.yaml), `new-demand-with-a-rest` | That of this hour | That of the hour before | Same |
| The balance of the air flows finds one pressure for the building. Does it hold at sea level, or at the floor of the building?<br>[zone-air-balance](../spec/components/zone-air-balance.yaml), `origin-of-the-altitudes`, and 1 more | At sea level | At the floor | **Other**: at the floor ([AMB-170](interpretations/zones.md)) |
| The number of people follows from the living area by two formulas. Which one is for houses and which for flats?<br>[occupants-and-internal-gains](../spec/components/occupants-and-internal-gains.yaml), `formula-of-houses-and-of-flats` | As the headings above the equations say | The other way round | Same |
| In a home with ordinary switches, at how much daylight do people stop using the lamps?<br>[artificial-lighting](../spec/components/artificial-lighting.yaml), `curve-for-dwellings` | At little daylight: 5 % of the lamps are in use from 200 lux | At more: still 30 % at 700 lux | Same |
| Which empty hours count as an absence by day?<br>[occupancy-for-shutters](../spec/components/occupancy-for-shutters.yaml), `words-or-loops` | As the printed program finds them | All empty hours of the day | Not calculated: the caller gives it |
| Does the electricity of the fan, or a part of the losses, warm the room?<br>[wood-stove](../spec/components/wood-stove.yaml), `heat-of-the-fan` | No | Both do | Same, for one stove |
| The temperature that people feel is a mix of the air and of the surfaces around them. Which temperature stands for the surfaces?<br>[group-heat-balance](../spec/components/group-heat-balance.yaml), `operative-temperature-weight` | The radiant temperature | The surface temperature | Same ([AMB-004](interpretations/heat-balance.md)) |
| Does warmer water make the boiler better or worse?<br>[combustion-boiler](../spec/components/combustion-boiler.yaml), `figure-of-the-correction` | Worse | Better | Same, for one condensing boiler |
| How much heat does a building of the class light store over two weeks?<br>[long-heat-storage](../spec/components/long-heat-storage.yaml), `capacity-of-the-class-light`<br>*The FAQ of the ministry says nothing about it.* | 260 kJ for each m² and degree | 250 kJ | Same ([AMB-099](interpretations/heat-balance.md)) |
| What is the resistance between the daily mass and a slow mass, when the printed difference can be 0 or negative?<br>[long-heat-storage](../spec/components/long-heat-storage.yaml), `slow-mass-with-more-exchange-area`<br>*The FAQ of the ministry says nothing about it.* | No exchange | The slow mass has its own resistance, without subtracting | Same at 0. It refuses a negative difference ([AMB-099](interpretations/heat-balance.md)) |
| Without vertical air transfer, are the leaks and the inlets at the same heights?<br>[zone-air-balance](../spec/components/zone-air-balance.yaml), `heights-of-leaks-and-inlets`<br>*In tall homes official results fit vertical air transfer ([#64](https://github.com/bartcortooms/libthbce2020/issues/64)), and then this question does not arise.* | No | Yes, at the heights of the leaks | Same |
| Do the windows of a cooled group open during the cooling season?<br>[window-opening](../spec/components/window-opening.yaml), `cooled-groups` | No | Yes | Same, by the season of the group ([AMB-077](interpretations/openings.md)) |
| Water leaves a heater at one temperature and comes back at another. Which is the design temperature of the network for the shared pipes?<br>[pipes-between-groups](../spec/components/pipes-between-groups.yaml), `mean-or-departure`, and 1 more | The average of departure and return | The departure temperature | Has one group and one network only |
| If nobody has measured the ducts of the extract ventilation, how much duct does a house have for each m² of living area? Ducts leak, so more duct means more air to move.<br>[extract-ventilation-of-a-dwelling](../spec/components/extract-ventilation-of-a-dwelling.yaml), `area-of-the-ducts` | 0.05 m² | 0.1 m² | Same |
| Does the rule for the restart also hold for a cascade with only one heater for the rooms?<br>[heat-of-several-heaters](../spec/components/heat-of-several-heaters.yaml), `only-heater-in-a-restart`<br>*In the official results that we compared, a heat pump on its own works during a restart ([#77](https://github.com/bartcortooms/libthbce2020/issues/77)).* | Yes, its heat does not count in a restart and is asked again | No, it always counts | **Other**: the heat counts ([AMB-081](interpretations/heat-pumps.md)) |
| Hot water stays behind in the pipes after a tap closes. Do the pipes also lose heat in the next hour, when nobody draws water?<br>[hot-water-pipes-of-a-group](../spec/components/hot-water-pipes-of-a-group.yaml), `hour-after-a-draw` | No | Yes | Same, inside a house |
| A heater is in service, but nothing is asked of it in this hour. Is it still calculated, with its losses at rest?<br>[demand-on-one-of-several-heaters](../spec/components/demand-on-one-of-several-heaters.yaml), `heater-without-demand`, and 1 more | Yes | No | Has only an electric backup, for which it makes no difference |
| A tank could not give all the hot water in an hour. Who asks for the rest in the next hour?<br>[tank-draw](../spec/components/tank-draw.yaml), `energy-left-over`, and 2 more | The sheet that controls the heaters | The sheet of the tank | **Other**, as we read the [code](../src/method/simulation/dh-direct-joule-tank-hour.ts): the tank adds it. Never compared |
| Does a cool day in the middle of the season belong to the period?<br>[adaptive-comfort-period](../spec/components/adaptive-comfort-period.yaml), `days-between` | Yes | No | Same |
| Does a machine that also cools count as one that only makes hot water in its cooling season?<br>[heat-pump-hot-water-before-heating](../spec/components/heat-pump-hot-water-before-heating.yaml), `season-for-hot-water-only` | No | Yes | Same, for outdoor air |
| What does a dimmer, or a control that switches off at a threshold, do in a room that needs less than 100 lux?<br>[artificial-lighting-of-other-uses](../spec/components/artificial-lighting-of-other-uses.yaml), `needs-below-100-lux` | They are on up to the light that the room needs | They are fully on up to 100 lux | Same ([AMB-482](interpretations/offices.md)) |

## Which five are most worth settling

We looked at the size of the effect, how many buildings it touches and how open the text is. Some readings with a larger effect are left out because the text supports our choice strongly: the summer comfort limit, the draught through open windows, and which average drives which storage.

Each comparison is a pair of buildings that differ in one thing. What each option predicts for the pair has to be calculated first. If the predictions lie close together, the pair settles nothing.

| | Reading | The pair | What would tell the options apart |
| --- | --- | --- | --- |
| 1 | Windows at night, `nights-and-absences` | A home with windows on one side only, once with windows that open and once with fixed ones. The place has evenings that are too warm to open them, and cool nights | How much the opening lowers the cooling need and the DH. If the window keeps its position of the evening, it stays shut in such nights and helps little. With windows on one side the draught plays no part |
| 2 | Height of the sun, `unit-of-the-sun-height-in-the-illuminance` | An office with large windows to the south and no blinds, once in the open and once behind a distant obstacle that takes away the direct sun only | The need for light. With degrees the obstacle costs clearly more light than with radians |
| 3 | Step of the slow storage, `step-of-the-slow-masses` | A home of the daily class heavy, once without extra storage over two weeks and once with the class medium | How much the storage changes the DH. These classes avoid two other readings, on the class light and on a negative difference. Which average drives the storage still acts on the same number |
| 4 | Pressure at sea level or at the floor, `origin-of-the-altitudes` | A block with two groups of flats of unequal warmth, once at sea level and once at a high site | The air between the groups, or the DH of each. Counted from the floor, only the weather of the high site changes it. Counted from sea level, a small difference in temperature drives much more air between the groups there |
| 5 | Light in a meeting room, `meeting-room-in-an-office-building` | An office, with one room declared once as an office room and once as a meeting room | The need for light. With 50 lux it falls sharply, with 500 lux much less. The result must come from an engine that follows the edition of 2026, because that order changed the table |
