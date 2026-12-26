# Who the Atelier Th-BCE is for

Read this before changing anything a visitor sees in the Atelier (`examples/studio`, published at
bartcortooms.github.io/libthbce2020). Name in your PR which person and which job the change serves.

**Evidence vs assumption.** There is no usage data: the page has no analytics and no account.
Lines marked *Owner* quote or summarise feedback the project owner gave while using the page
(December 2026). Everything else is an **assumption** and should be corrected here when a real
visitor contradicts it. The page is French first, English second; French text addresses the
reader with « vous ».

## What the page is for

*Owner.* "Primarily an educative tool." The page exists to make people understand how the RE2020
calculation judges a house. The pictures are "the most valuable part of the application": each one
shows where a figure comes from, over the year, over three days and during one hour, and adds up to
the figure beside it. Everything else (settings, comparison, files, traces) serves that. When a
choice sets a tool for doing studies against a page that teaches, the page that teaches wins.

A picture teaches only when it is true. A sentence that states a result or a cause is written from
the calculated values and must hold for every house the page can show. Otherwise it says less.

## The people

### 1. The person building or buying a new house (main user)

*Assumption.* Has a building project or has just signed for a new house in France. Has received,
or will receive, an RE2020 study with three figures on it (Bbio, DH, Cep) and a verdict. Not an
engineer. Arrives from a search or a link on a forum, on a phone or a laptop, with ten minutes
and one worry.

- **Comes to**, in their words: « C’est quoi le Bbio ? » · « Mon étude dit DH 900, c’est grave ? »
  · « Est-ce que ma maison va être trop chaude l’été ? » · « Qu’est-ce qui compte le plus :
  l’isolation, les fenêtres, la pompe à chaleur ? » · « Est-ce que ça vaut le coup de passer au
  triple vitrage ? »
- **Knows:** roughly what their house is (size, single storey or not, region, heat pump or not),
  what insulation and double glazing are, what a kWh is on a bill.
- **Doesn't know:** U-values, permeability, inertia classes, primary energy, the names Th-B, Th-D,
  Th-C, that the regulation uses a conventional weather year and conventional occupants, that
  the page's house is an example and not theirs.
- **Loses trust at:** a screen of controls before any answer, words they have never seen with no
  explanation, a figure with no unit or no "is that good?", anything that looks like a toy.
- **Good looks like:** within **one minute** can say in their own words what the three figures
  judge and whether the example house passes; within **five minutes** has changed one thing
  (insulation, a window, the place) and can say what it did and why.

### 2. The student or junior in the building trades

*Assumption.* Architecture, engineering or energy-advice student, a site manager, a builder's
sales adviser, a new hire in a thermal design office. Has heard the vocabulary, has not read the
method (1 800 pages of annexes). On a laptop, with time, often sent by a teacher or a colleague.

- **Comes to:** « Comment le Bbio est-il calculé ? » · « Pourquoi une maison bien isolée peut-elle
  rater le confort d’été ? » · « Quelle différence entre énergie finale et énergie primaire ? » ·
  "What does thermal mass actually do, hour by hour?"
- **Knows:** the vocabulary by ear, basic physics (heat flows from hot to cold), spreadsheets.
- **Doesn't know:** how the hourly calculation is organised, which inputs matter, where a number
  on the screen comes from.
- **Good looks like:** can follow one cause to its effect across the page (change the south
  window, see the heat balance move, see the summer hours move) and can explain it to someone
  else; when curious about a number, can find how it was calculated without leaving the page.

### 3. The thermal engineer (thermicien) (secondary, but the judge of credibility)

*Assumption.* Runs regulatory studies every week in a certified tool. Knows the method's outputs
by heart and its internals partly. Sceptical of anything unofficial. On a desktop, reads
everything, will check one number by hand.

- **Comes to:** « Est-ce que ce moteur donne les bons ordres de grandeur ? » · « Quelle valeur de
  U, de Q4Pa-surf, quel fichier météo est utilisé ici ? » · « Puis-je montrer ça à un client pour
  lui expliquer son étude ? » · "Can I load my own study?"
- **Knows:** everything persona 1 doesn't.
- **Loses trust at:** one implausible figure, a plain word with no physical value behind it, a
  claim of compliance from an unofficial tool, hidden assumptions, vague provenance of weather
  or defaults.
- **Good looks like:** can read, for any choice on the screen, the real value and unit the
  calculation uses; can find the weather source, the known differences from the regulatory
  engine and the method reference; sees clearly that the tool does not certify anything.

### 4. The project owner

*Owner.* Wants a page he is proud to show: "beautiful but trustworthy", light and document-like,
not "gimmicky". His standing rules, in his words or close to them:

- "Simplify, simplify, simplify": remove what is not valuable, make what is useful but not
  essential less prominent.
- "Usability should not trump trustworthiness": a plain choice still shows its real value
  somewhere, so an expert can verify.
- "Every text has its place": no filler sentence stays unless it adds value.
- Options must be discoverable; a control must look like what it does and show its state; a
  drawing or a figure must say what it shows.
- Animation only where it is useful.
- Colours stay quiet: strong ones are "a bit too in your face". They have one definition,
  `examples/studio/color.ts`.
- Visitors try a change, then see what it did and why. The change is
  kept beside the house as a variant, without a question. Their own house is never replaced,
  and changes only where they correct it.

## What they share

- Nobody has an account and nothing is saved unless they ask, with one exception: the browser
  keeps the list of their houses on their device, so that nothing is lost by closing the page or
  by a slip. A first visit and a return visit in a new tab open the same example.
- Nobody types their real house in on a first visit. They start from the example and change it.
- The three figures and their ceilings are the anchor. Everything else on the page explains one
  of them.
- The page must never be read as a compliance result: the house is an example, the weather is
  not the regulatory file, the engine is unofficial.

## Jobs to test a screen against

1. « Dis-moi en une phrase si cette maison passe, et sur quoi elle est jugée. » (1)
2. « Qu’est-ce que je peux changer pour améliorer l’été / le Bbio, et de combien ? » (1, 2)
3. « Et si j’habitais à Marseille ? Et dans trente ans ? » (1, 2)
4. « D’où vient ce chiffre ? » for any number on screen (2, 3)
5. « Quelle valeur physique y a-t-il derrière ce choix ? » for any control (3)
6. « Je veux garder ou envoyer ce que je viens de faire. » (1, 2, 3)
7. « Je reviens en arrière : j’ai cassé quelque chose. » (1)
8. « Montre-moi pourquoi. » for any change of a figure: which flow, which days, which hour. (1, 2)
9. All of the above on a phone, in French and in English.
