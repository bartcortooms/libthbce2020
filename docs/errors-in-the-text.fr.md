# Erreurs dans le texte de la méthode Th-BCE 2020

Français · **[English](errors-in-the-text.md)**

Cette page contient une erreur dans les [données météo](#une-erreur-dans-la-météo-de-la-zone-h1c) et 15 dans le texte. Ces 15 sont des endroits où la méthode publiée, l’annexe III de l’arrêté du 4 août 2021, ne peut pas être juste telle qu’elle est imprimée. **Nous les lisons comme des erreurs. À notre connaissance, aucune réponse officielle n’existe sur ces points.** Les raisons viennent du seul texte : une autre équation, une unité, un tableau, la phrase voisine ou la méthode de 2012. Les passages que l’on peut raisonnablement lire de deux façons sont des [doutes](../spec/DOUBTS.md) (en anglais) et ne figurent pas ici.

Pour vérifier, ouvrez le [PDF du ministère](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf) ([édition utilisée](sources.md#the-order-of-4-august-2021-and-its-annexes)). Les numéros de page sont ceux imprimés en bas de page.

## Une erreur dans la météo de la zone H1c

Celle-ci est dans les données, pas dans le texte. **Son effet sur de vraies études est plus grand que celui de tout le reste de cette page.** Les températures de l’année conventionnelle de confort d’été (Th-D) de la zone H1c sont trop basses de 1,095 °C, à toutes les heures de l’année.

- **Ce que demande le texte.** Les fichiers donnent la température au niveau de la mer (Te0, §3.1). La méthode retire ensuite 0,005 °C par mètre d’altitude (p. 32).
- **Ce que contient le fichier.** La station de H1c est à 219 m, et 219 × 0,005 = 1,095. Les températures semblent être restées à l’altitude de la station. Dans les sept autres zones, l’année Th-D est égale à l’année Th-BC en dehors de la canicule. En H1c, l’humidité, le soleil, le ciel et le vent sont les mêmes, mais chaque température est plus basse d’exactement cette valeur. Pendant la canicule, l’écart est le même avec les mesures ouvertes de Météo-France à cette station, ramenées au niveau de la mer. Nous l’avons vérifié dans le classeur publié par le ministère.
- **Son effet.** Nous avons recalculé 33 valeurs de DH de six vraies études en H1c avec 1,095 °C de plus. Toutes augmentent, de 131 à 423 °C·h, avec une médiane de 235 °C·h, soit 67 %. Seize des 33 passent au-dessus de 350 °C·h, seuil à partir duquel le Cep d’un bâtiment sans climatisation augmente. Aucun logement ne dépasse son maximum de 1 250. Les deux valeurs d’un bâtiment d’enseignement supérieur dépasseraient leur maximum de 900.
- **Les résultats officiels la contiennent.** Avec le fichier tel quel, 31 des 33 valeurs sont à moins de 5 % de celles des études. Avec la correction, aucune ne l’est. Nous calculons donc avec le fichier tel qu’il est publié.
- **Ce que fait l’Atelier.** Il a sa propre météo ouverte, au niveau de la mer. Avec les règles les plus proches des résultats officiels, il abaisse les températures d’été de H1c des mêmes 1,095 °C, et il le dit. Selon le texte, il ne le fait pas ([météo de la page](studio/files.md#weather-and-records)).

Mesures du 30 décembre 2026, avec les règles [les plus proches des résultats officiels](official-results.fr.md). Nous déduisons la cause des chiffres et ne connaissons aucune réponse officielle.

## Les erreurs et leur effet

La dernière colonne donne l’écart sur un résultat annuel si l’on suit le texte imprimé à ce seul endroit, pour la maison où cet écart est relativement le plus grand. Mesures du 29 décembre 2026, sur des maisons fictives avec une météo fictive : une [maison de base](../spec/YEAR.md), la même à inertie lourde, la même avec des baies deux fois plus grandes, et chacune avec un poêle à granulés et un chauffe-eau solaire. Quatre erreurs concernent d’autres équipements, ou arrêtent le calcul. Mesurées le 31 décembre 2026, elles sont [expliquées plus bas](#comment-les-quatre-derniers-effets-ont-été-mesurés). Un autre bâtiment peut réagir autrement. Le Bbio est en points, le Cep en kWh/m², les DH en degrés-heures.

| Où | Texte imprimé | Pourquoi c’est impossible | Ce que nous calculons | Effet |
| --- | --- | --- | --- | --- |
| Éq. 2501 à 2503, p. 1390 | L’électricité du chauffage, du refroidissement et de l’ECS est sommée sur les six énergies | Le terme sommé est toujours l’électricité : elle est comptée six fois | Elle compte [une fois](../spec/components/energy-use-of-a-zone-or-building.yaml) | Cep +362 sur 82, grandes baies |
| Éq. 1074, p. 701 (chaudières, valeur par défaut) | Des pertes à l’arrêt de 1000 · c5 · P<sup>c6</sup> · P, avec c5 = 4 pour le gaz | Une chaudière gaz de 22 kW perdrait 25,6 kW à l’arrêt | [c5 en pourcentage](../spec/components/boiler-performance.yaml), soit 256 W | Cep +233 sur 83, logement avec chaudière gaz |
| Éq. 1014 et 1016, p. 673 | Toute la demande de l’heure précédente s’ajoute à celle de l’heure | La phrase au-dessus parle de reports d’énergie. L’éq. 1998 (p. 1182) et la méthode de 2012 n’ajoutent que la part non fournie | Seulement [la part non fournie](../spec/components/generation-control.yaml) | Cep +95 sur 90, maison de base avec poêle |
| Éq. 1, p. 32 | La moyenne glissante de la température extérieure vaut 0 à la première heure du jour | Elle n’est calculée qu’à cette heure-là : elle vaudrait toujours 0. L’éq. 57 (p. 76) dit le premier jour | 0 le [premier jour](../spec/components/running-mean-outdoor-temperature.yaml) seulement | DH 0 au lieu de 461, maison de base |
| Éq. 366, p. 319 | Le terme Hg<sub>es</sub> · θ<sub>es</sub> des baies est absent | Il figure dans l’éq. 367 et dans l’éq. 506 de 2012. Sans lui, le bilan thermique ne boucle pas | [Avec ce terme](../spec/components/group-heat-balance.yaml) | DH −382 sur 475, grandes baies et poêle |
| Éq. 347, 351 et 361, p. 316 et 318 | La part du rayonnement solaire reçue par les parois légères, f<sub>rld</sub>, est définie mais jamais utilisée | Cette chaleur entre dans le local et disparaît, comme leur part des autres apports radiatifs. L’éq. 486 de 2012 compte les deux | Les deux vont au [nœud de surface](../spec/components/group-gains.yaml) θ<sub>s</sub> | Bbio +43 sur 67, grandes baies |
| Éq. 1605 à 1628 et 1640, p. 981–987 (geocooling) | Débit × masse volumique × chaleur massique, utilisé en W/K | Avec des m³/h et des J/(kg·K), le produit est 3600 fois trop grand. L’éq. 1635 (p. 987) contient bien le 3600 | [Divisé par 3600](../spec/components/emitter-cooled-by-the-ground.yaml) | DH −96 sur 200, maison avec geocooling |
| Éq. 2544 et 2545, p. 1401 | Un minimum à un seul terme, où deux noms se sont mélangés | Le texte au-dessus limite la température d’inconfort à 2 °C au-dessus de la consigne | Le [plus petit](../spec/components/summer-comfort-limit.yaml) de la consigne + 2 °C et de la limite de l’éq. 2543 | DH −96 sur 242 sans ce plafond, inertie lourde |
| Éq. 2380 et 2385, p. 1359 | Le besoin de froid entre dans le Bbio tel que le donne l’éq. 810 (p. 524), nul ou négatif | Plus de froid améliorerait le Bbio. L’éq. 994 (p. 668) change bien le signe, pour la génération | La [valeur absolue du besoin](../spec/components/monthly-needs-of-a-group.yaml) | Bbio −11 sur 67, grandes baies |
| Éq. 789, p. 500 | La consommation d’éclairage des logements est divisée par 1000 | Le tableau 77 (p. 477) la donne en Wh. À 0,9 W/m², 100 m² consomment 90 Wh en une heure, et non 0,09 | [Sans division](../spec/components/artificial-lighting.yaml) | Bbio −7,6 sur 66, inertie lourde |
| Éq. 263, 264, 266, 267, 269 et 270, p. 277–278 | Le flux lumineux des baies de types 1 et 2 est sommé sur les baies de type 0 | La phrase au-dessus de chaque équation donne le bon type. Tel quel, ce flux est perdu | Chaque somme sur [son propre type](../spec/components/group-windows.yaml) | Bbio +6,4 sur 67, grandes baies |
| Éq. 1228, p. 746 | Les pertes d’un poêle à bois, en Wh, utilisent sa puissance en kW sans facteur | Les éq. 1226 et 1227 multiplient cette puissance par 1000. Un poêle de 6 kW à 80 % ne perdrait que 1,5 Wh en une heure | [Avec le facteur 1000](../spec/components/wood-stove.yaml) | Cep −3,9 sur 90, maison de base avec poêle |
| Éq. 353 et 357, p. 317–318 | Les moyennes sur 24 h et sur 14 jours additionnent 25 et 337 températures, puis divisent par 24 et 336 | Une température constante de 20 °C aurait une moyenne de 20,8 °C sur 24 h | Les [24 et 336 dernières heures](../spec/components/long-heat-storage.yaml) | DH −4,6 sur 242, inertie lourde |
| Fopt, p. 1351 (photovoltaïque) | 1 − 0,05 / (cos x − 1) | Un coefficient de perte par réflexion ne peut pas dépasser 1. Ici, on divise par 0 si le soleil est de face, et le résultat dépasse 1 à tout autre angle. En 2012, le −1 était hors de la fraction | [1 − 0,05 · (1 / cos x − 1)](../spec/components/solar-panels.yaml) | Cep −0,19 sur 85, inertie lourde, poêle et panneaux |
| Éq. 70, 72, 75, 84 et 86, p. 86, 87 et 92 | La somme sur quatre semaines retire la journée de j − 28 à j − 27 | Cette journée fait encore partie des quatre semaines : voir l’[exemple](#exemple--la-journée-qui-sort-des-quatre-semaines) | On retire la journée de [j − 29 à j − 28](../spec/components/season-running-sums.yaml) | Bbio −0,12 sur 66, inertie lourde |

## Comment les quatre derniers effets ont été mesurés

- **Chaudière.** Un [logement](../spec/year/buildings/boiler-with-one-tank-for-both-services.yaml) inventé, dont la chaudière gaz de 24 kW chauffe un ballon pour le chauffage et l’ECS. Sa consommation de gaz passe de 69 à 303 kWh/m². Seule une chaudière avec la valeur par défaut est concernée. Avec des pertes mesurées, rien ne change.
- **Geocooling.** La [maison d’exemple](ground-heat-pump.md) de la bibliothèque, avec une PAC sur sonde et sa propre météo inventée, car les maisons ci-dessus n’ont pas de geocooling. Sans lui, son DH est de 1 770. Nous suivons le texte imprimé dans toutes les équations qui ont cette erreur, et le Cep change de −0,04. Si seule la chaleur rejetée dans le sol le suivait, l’eau reviendrait à plus de 3 000 °C et le calcul s’arrêterait.
- **Signe du besoin de froid.** L’écart est de quatre fois le besoin annuel de froid : −5,5 sur 69 pour la maison de base et −2,1 sur 66 avec une inertie lourde. Plus une maison aurait besoin de froid, meilleur serait son Bbio.
- **Photovoltaïque.** Six panneaux de 400 W. Tels quels, ils produisent 10 % d’électricité en plus sur l’année, et le logement en exporte la plus grande partie. Pendant une heure, le soleil est à 5° de la perpendiculaire. Le texte imprimé porte alors les panneaux à 11 000 °C et leur puissance devient négative : le calcul s’arrête. Nous n’avons compté aucune électricité pendant cette heure. Le DH ne change pas.

## Exemple : la journée qui sort des quatre semaines

Le besoin moyen de chauffage des 28 derniers jours détermine la fin de la saison de chauffage. L’éq. 71 additionne les 28 journées au jour 57. À partir du jour 58, l’éq. 72 ajoute la nouvelle journée et en retire une. Prenons un logement qui a besoin de 100 Wh/m² par jour, mais de 400 pour la première des 28 journées, de 9 h le jour 29 à 9 h le jour 30.

| | Somme, Wh/m² | Moyenne sur 672 h, Wh/m² |
| --- | ---: | ---: |
| Jour 57 (éq. 71) : jours 29 à 57 | 27 × 100 + 400 = 3 100 | 4,61 |
| Jour 58, si la plus ancienne journée sort (29 à 30) | 3 100 + 100 − 400 = 2 800 | **4,17** |
| Jour 58 selon le texte imprimé : la journée de 30 à 31 sort | 3 100 + 100 − 100 = 3 100 | **4,61** |

Au jour 59, le texte retire la journée de 31 à 32, et ainsi de suite. La journée froide reste dans la moyenne tant que l’éq. 72 s’applique.

## Les autres endroits

La spécification recense [239 erreurs présumées](../spec/ISSUES.md#errors) (en anglais), celles-ci comprises. Onze des autres ont été mesurées et ne changent aucun résultat annuel de nos maisons. La plupart ne sont pas mesurées. Beaucoup sont de petites coquilles que le lecteur corrige de lui-même, comme un indice ou une unité. La plus importante : dans les sommes du Bbio et du Cep (éq. 2379 à 2381, p. 1359, et à partir de l’éq. 2416, p. 1371), il manque un facteur 1000 entre Wh et kWh. Les tableaux de résultats sont en kWh/m² : personne ne suivrait le texte imprimé.

Si vous voyez une erreur ici, ou connaissez une réponse officielle, [ouvrez une issue](https://github.com/bartcortooms/libthbce2020/issues).
