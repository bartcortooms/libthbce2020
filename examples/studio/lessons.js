// Guided experiments. Each one sets a controlled comparison and says where to look.
import { L } from './i18n.js'
import { defaults } from './model.js'

// Experiments start from a plain house rather than the typical one: electric panels, no shutters and
// ordinary insulation, so that each change has room to show its effect.
const plain = Object.freeze({ ...defaults, system: 'electric', wall: 0.23, roof: 0.16, glass: 1.35, bay: 6, protectedU: 1.12, side: 40 })

export const lessons = () => [
  {
    id: 'wall', metric: 'bbio', view: 'balance',
    title: L('Isoler les murs : des pertes en moins, mais combien d’économie ?', 'Insulating walls: fewer losses, but how much saving?'),
    question: L('Les murs passent de U = 0,23 à 0,15 W/m²·K : un tiers de déperdition en moins à travers eux. Le besoin de chauffage baisse-t-il d’autant ?', 'The walls go from U = 0.23 to 0.15 W/m²·K: a third less heat lost through them. Does the heating need fall by as much?'),
    base: { ...plain }, change: { wall: 0.15 },
    why: L('Les murs perdent un tiers de chaleur en moins, mais le besoin de chauffage ne baisse que d’environ 11 % : le soleil et les apports internes couvraient déjà une partie de ces pertes.', 'The walls lose a third less heat, yet the heating need falls by only about 11%: sun and internal gains already covered part of those losses.'),
    look: L('Dans le **bilan**, la ligne « Murs » perd environ un tiers. Le besoin de chauffage baisse nettement moins que les pertes des murs : les apports solaires et internes en couvraient déjà une partie. Le besoin de froid, lui, ne bouge presque pas. Comparez janvier et juillet.', 'In the **balance**, the “Walls” line loses about a third. The heating need falls by clearly less than the wall losses: solar and internal gains already covered part of them. The cooling need barely moves. Compare January and July.')
  },
  {
    id: 'glazing', metric: 'dh', view: 'year',
    title: L('Doubler la baie sud', 'Doubling the south bay'),
    question: L('Une grande baie au sud capte du soleil gratuit en hiver. Que coûte-t-elle en été ?', 'A large south bay collects free sun in winter. What does it cost in summer?'),
    base: { ...plain }, change: { bay: 12 }, show: 'bbio.cooling',
    why: L('La grande baie réduit le besoin de chauffage d’environ 12 %, mais le besoin de froid double presque et l’inconfort d’été monte de 21 %. Au total, le Bbio se dégrade.', 'The large window cuts the heating need by about 12%, but the cooling need almost doubles and summer discomfort rises 21%. Overall, Bbio gets worse.'),
    look: L('Sur la **carte de l’année**, affichez l’écart avec la maison de départ pour le besoin de chaud puis de froid. Le Bbio additionne les deux : regardez lequel l’emporte. Ouvrez ensuite la vue **Été** : les degrés-heures augmentent.', 'On the **map of the year**, show the difference from the starting house for the heating need, then for cooling. Bbio adds both: see which one wins. Then open the **Summer** view: the degree-hours rise.')
  },
  {
    id: 'inertia', metric: 'dh', view: 'hour',
    title: L('L’inertie, mémoire de la maison', 'Thermal mass, the memory of the house'),
    question: L('Pourquoi une maison lourde surchauffe-t-elle moins qu’une maison légère avec les mêmes murs ?', 'Why does a heavy house overheat less than a light one with the same walls?'),
    base: { ...plain, inertia: 1 }, change: { inertia: 5 }, hour: 4500, plainView: 'summer',
    why: L('Une structure lourde stocke la chaleur de l’après-midi et la rend la nuit : le besoin de froid est presque divisé par trois et l’inconfort d’été baisse de 42 %.', 'A heavy structure stores afternoon heat and returns it at night: the cooling need is almost divided by three and summer discomfort falls 42%.'),
    look: L('Dans la vue **Été**, les trois jours à la loupe restent plus souvent sous la limite. Au niveau Méthode, la vue **Heure** montre un après-midi de juillet : la masse absorbe le soleil (flux « stockage ») au lieu de le céder à l’air. Faites défiler la journée : la masse rend cette chaleur la nuit. Le Bbio et les DH baissent tous les deux.', 'In the **Summer** view, the three days under the lens stay below the limit more often. At the Method level, the **Hour** view shows a July afternoon: the mass absorbs the sun (the “storage” flow) instead of passing it to the air. Scrub through the day: the mass returns that heat at night. Both Bbio and DH fall.')
  },
  {
    id: 'shutters', metric: 'cep', view: 'summer',
    title: L('Des volets : mieux l’été, pas gratuit l’hiver', 'Shutters: better in summer, not free in winter'),
    question: L('Des volets roulants réduisent-ils seulement l’inconfort d’été ?', 'Do roller shutters only reduce summer discomfort?'),
    base: { ...plain }, change: { system: 'shutters' },
    why: L('Les volets coupent le soleil d’été, et l’inconfort baisse d’un tiers. Ils coupent aussi celui d’hiver : le besoin de chauffage monte de 10 %, et l’énergie primaire avec lui.', 'Shutters block summer sun, and discomfort falls by a third. They block winter sun too: the heating need rises 10%, and primary energy with it.'),
    look: L('La vue **Été** montre des DH en nette baisse, et dans le **bilan** la ligne « Soleil par les baies » diminue. Mais le besoin de chauffage augmente : ces volets coupent aussi le soleil d’hiver. Le Bbio s’améliore, le Cep se dégrade. Une protection solaire se juge sur l’année entière.', 'The **Summer** view shows DH falling sharply, and in the **balance** the “Sun through windows” line shrinks. But the heating need rises: these shutters also cut winter sun. Bbio improves, Cep gets worse. Solar protection has to be judged over the whole year.')
  },
  {
    id: 'recovery', metric: 'bbio', view: 'balance',
    title: L('Récupérer la chaleur de l’air extrait', 'Recovering heat from extract air'),
    question: L('Le renouvellement d’air est le premier poste de pertes de cette maison. Que change une ventilation double flux ?', 'Air renewal is this house’s largest loss. What does heat-recovery ventilation change?'),
    base: { ...plain }, change: { system: 'double-flow' },
    why: L('Le Bbio juge l’enveloppe avec une ventilation conventionnelle : il ne voit pas le double flux. Le gain apparaît dans les consommations, avec environ un quart de chauffage acheté en moins.', 'Bbio judges the envelope with conventional ventilation, so it cannot see heat recovery. The gain shows in consumption: about a quarter less heating bought.'),
    look: L('Le Bbio ne bouge pas : le calcul Th-B utilise une ventilation conventionnelle. C’est dans la vue **Énergie** que le double flux apparaît : environ un quart de chauffage acheté en moins, des auxiliaires de ventilation presque doublés. Le Bbio juge le bâti, le Cep juge le bâti équipé.', 'Bbio does not move: the Th-B calculation uses conventional ventilation. Heat recovery shows up in the **Energy** view: about a quarter less heating bought, ventilation auxiliaries almost doubled. Bbio judges the fabric, Cep judges the equipped building.')
  },
  {
    id: 'pump', metric: 'bbio', view: 'energy',
    title: L('Même besoin, moins d’achat', 'Same need, a smaller purchase'),
    question: L('Remplacer les panneaux électriques par une pompe à chaleur air/eau change-t-il le besoin de la maison ?', 'Does replacing electric panels with an air-to-water heat pump change what the house needs?'),
    base: { ...plain }, change: { system: 'air-water' },
    why: L('L’enveloppe n’a pas changé, donc le besoin non plus. La pompe à chaleur fournit la même chaleur avec nettement moins d’électricité.', 'The envelope has not changed, so neither has the need. The heat pump delivers the same heat with far less electricity.'),
    look: L('Le Bbio est identique : l’enveloppe n’a pas changé. Dans la vue **Énergie**, la chaîne du chauffage montre la chaleur livrée et l’électricité achetée : leur rapport est le COP saisonnier. Choisissez une heure froide pour voir le COP horaire chuter.', 'Bbio is identical: the envelope has not changed. In the **Energy** view, the heating chain shows heat delivered against electricity bought: their ratio is the seasonal COP. Pick a cold hour to see the hourly COP drop.')
  },
  {
    id: 'pv', metric: 'cep', view: 'energy',
    title: L('Le soleil de midi ne paie pas la nuit', 'Midday sun does not pay for the night'),
    question: L('3,2 kWc produisent plus que ce que le chauffage électrique consomme l’été. Pourquoi le Cep baisse-t-il si peu ?', '3.2 kWp produce more than electric heating uses in summer. Why does Cep fall so little?'),
    base: { ...plain }, change: { system: 'electric-pv' }, hour: 4428,
    why: L('La production est répartie heure par heure : le surplus de midi part au réseau et ne compense pas les achats du soir. L’énergie primaire ne baisse que d’environ 8 %.', 'Production is allocated hour by hour: the midday surplus goes to the grid and does not offset evening purchases. Primary energy falls by only about 8%.'),
    look: L('La répartition se fait **heure par heure**. Dans la vue **Énergie**, comparez production, autoconsommation des usages réglementés et export. Un surplus de midi ne compense jamais un achat nocturne.', 'Allocation happens **hour by hour**. In the **Energy** view, compare production, self-consumption by regulated uses and export. A midday surplus never offsets a night-time purchase.')
  },
  {
    id: 'wood', metric: 'cepNr', view: 'energy',
    title: L('Le bois : Cep et Cep,nr se séparent', 'Wood: Cep and Cep,nr part ways'),
    question: L('Pourquoi un poêle à granulés donne-t-il deux valeurs d’énergie primaire si différentes ?', 'Why does a pellet stove give two such different primary energy figures?'),
    base: { ...plain }, change: { system: 'pellet' },
    why: L('Le bois compte pour 1 dans le Cep et pour 0 dans le Cep,nr : les deux indicateurs se séparent, alors que l’énergie achetée augmente.', 'Wood counts as 1 in Cep and 0 in Cep,nr: the two indicators part ways, while purchased energy rises.'),
    look: L('Dans la vue **Énergie**, le tableau de conversion montre le coefficient du bois : 1 pour le Cep, 0 pour le Cep,nr. L’énergie achetée augmente pourtant, car le rendement du poêle est inférieur à celui d’un panneau électrique.', 'In the **Energy** view, the conversion table shows the wood factor: 1 for Cep, 0 for Cep,nr. Purchased energy still rises, because the stove is less efficient than an electric panel.')
  },
  {
    id: 'airtight', metric: 'bbio', view: 'balance',
    title: L('Une enveloppe qui fuit', 'A leaky envelope'),
    question: L('Que vaut l’étanchéité à l’air face à quelques centimètres d’isolant ?', 'How does airtightness compare with a few centimetres of insulation?'),
    base: { ...plain, q4: 1.2 }, change: { q4: 0.3 },
    why: L('Les fuites d’air pèsent sur le chauffage, pas sur le froid. Le Bbio gagne environ 21 points, trois fois plus que l’isolation renforcée des murs.', 'Air leaks weigh on heating, not on cooling. Bbio gains about 21 points, three times as much as the extra wall insulation.'),
    look: L('Dans le **bilan**, c’est surtout la ligne « Renouvellement d’air » qui change, et avec elle le besoin de chauffage. Le besoin de froid reste le même. Comparez le gain en points de Bbio avec celui de l’expérience sur les murs.', 'In the **balance**, it is mostly the “Air renewal” line that changes, and with it the heating need. The cooling need stays the same. Compare the Bbio points gained with those of the wall experiment.')
  },
  {
    id: 'opening', metric: 'dh', view: 'summer',
    title: L('Une baie fermée, une baie ouvrable', 'Fixed or openable windows'),
    question: L('Les fenêtres, fixes, deviennent coulissantes : leur ratio d’ouverture passe de 0 à 40 %. Que devient l’inconfort ?', 'The fixed windows become sliding ones: their opening ratio rises from 0 to 40%. What happens to overheating?'),
    base: { ...plain, open: 0, side: 0 }, change: { open: 40, side: 40 },
    look: L('Dans **L’année**, choisissez l’ouverture des baies. Comparez une nuit fraîche et un après-midi chaud. Une ouverture possible reste soumise aux conditions de commande.', 'In **The year**, choose window opening. Compare a cool night with a hot afternoon. An openable window still depends on the opening controls.')
  },
  {
    id: 'orientation', metric: 'bbio', view: 'house',
    title: L('Tourner le plan en L', 'Turn the L-shaped house'),
    question: L('Les mêmes baies font face à de nouvelles directions après un quart de tour. Quel effet sur le Bbio ?', 'A quarter turn gives the same windows a new exposure. How does Bbio change?'),
    base: { ...plain, example: 'drawing' }, change: { turn: 90 },
    look: L('Repérez le nord puis choisissez la baie du séjour. Comparez les apports du matin et de l’après-midi. Dans **Le bilan**, observez séparément le chauffage et le froid.', 'Find north and select the living-room window. Compare morning and afternoon gains. In **The balance**, inspect the heating and cooling components separately.')
  },
  {
    id: 'active', metric: 'dh', view: 'summer',
    title: L('Pourquoi des DH avec une climatisation ?', 'Why can a cooled home still overheat?'),
    question: L('Remplacez les panneaux et le ballon électriques par un split réversible et un chauffe-eau thermodynamique. Que deviennent les DH ?', 'Replace electric panels and the cylinder with a reversible split and a heat pump water heater. What happens to DH?'),
    base: { ...plain }, change: { system: 'air-air' },
    look: L('Le **Th-D** désactive le froid actif mais conserve les effets thermiques des équipements. Inspectez le Cep pour distinguer la consommation de froid et le forfait. Les deux équipements ont changé.', '**Th-D** disables active cooling but keeps equipment heat effects. Open Cep to distinguish cooling consumption from the allowance. Both the heater and the hot water system changed.')
  },
  {
    id: 'meter', metric: 'finalEnergy', view: 'energy',
    title: L('Qu’est-ce qui passe par le compteur ?', 'What crosses the meter?'),
    question: L('Ajoutez 3,2 kWc de solaire au plancher chauffant avec ballon indépendant. Comment évoluent les achats annuels ?', 'Add 3.2 kWp of PV to floor heating with a separate tank. What happens to annual purchases?'),
    base: { ...plain, system: 'floor-cet' }, change: { system: 'floor-pv' },
    look: L('Dans la vue **L’énergie**, comparez production, autoconsommation et achats. Les usages personnels, les tarifs et les abonnements manquent pour estimer une facture.', 'In the **Energy** view, compare generation, self-consumption and purchases. A bill also needs actual household use, tariffs and standing charges.')
  }
]
