# Là où les résultats officiels s’écartent du texte

Français · **[English](official-results.md)**

libthbce2020 suit le texte publié de la méthode Th-BCE 2020. Quand on compare ses résultats à ceux de vraies études, produites avec des logiciels évalués, certains écarts semblent venir d’une autre règle que celle du texte. Cette page présente ce qui reste à comprendre, puis les résultats de la comparaison et la liste complète des écarts.

**Ce sont des déductions, à partir de résultats.** Nous n’avons pas vu le code du moteur officiel. Un écart peut venir d’une erreur dans ce moteur, d’un choix volontaire jamais reporté dans le texte, ou d’un passage que nous lisons mal. Les résultats seuls ne permettent pas de trancher.

## Ce qui reste à comprendre

Par ordre de priorité, selon l’effet sur les résultats et la fragilité de ce que nous savons. Les premiers points n’ont pas d’explication. Pour les points 10 à 12, des résultats horaires confirment la règle dans quelques immeubles, et il manque surtout une source. Le point 13 est une question sur le texte lui-même.

### 1. L’éclairage des circulations communes (Cep)

- **Ce que nous savons.** Le texte le compte (§7.2 et §13.3.3). Il semble absent du Cep de tous les immeubles comparés, soit environ 1,15 kWh/m² par an.
- **Ce qui manque.** La raison : une saisie laissée vide dans ces études, ou un poste que le moteur ne compte pas. L’éclairage heure par heure d’un immeuble où les circulations sont saisies permettrait de trancher.

### 2. L’ouverture des fenêtres à la main (Bbio, DH, Cep)

- **Ce que nous savons.** D’après le texte (§5.13.3.1.2, éq. 244), les fenêtres manuelles restent fermées en Bbio tant que le refroidissement n’est pas autorisé. Les résultats correspondent à des fenêtres que l’on peut ouvrir toute l’année contre la chaleur. Sur notre maison d’exemple, cela enlève 8 points de Bbio.
- **Le retour des occupants.** Le texte de 2020 n’en parle pas, mais celui de 2012 a une règle (éq. 345). Quand quelqu’un rentre et que la température intérieure baisse, les fenêtres sont à moitié ouvertes dès 23 °C et grandes ouvertes dès 25 °C. Les résultats la suivent en Bbio, en DH et en Cep ([AMB-364](interpretations/openings.md), en anglais).
- **À quel point c’est sûr.** Avec les règles pour la nuit, la consigne, le retour et la saison de chauffage, l’ouverture est exacte à toutes les heures que nous avons comparées : Bbio dans trois bâtiments, DH dans sept, Cep dans un. Elle l’est aussi en Cep à chaque heure avant la saison de refroidissement dans trois maisons climatisées du sud, que nous avons inventées. Dans une telle maison, la règle de la nuit ajoutait environ 4 points de Cep, parce que le refroidissement commençait trop tôt ([ticket 533](https://github.com/bartcortooms/libthbce2020/issues/533)). La cause était le début du refroidissement, qui a maintenant sa propre règle (point 11). Une autre personne avait déjà comparé nos premières règles à des résultats horaires, pour trois immeubles, et vu les fenêtres à moitié ouvertes au retour ([ticket 443](https://github.com/bartcortooms/libthbce2020/issues/443)).
- **Ce qui a changé.** Jusqu’à la version 0.20.0, la règle du retour ne valait que pour le Bbio et n’était pas la bonne au-dessous de 23 °C ni au-dessus de 24,5 °C.
- **Ce qui manque.** Un document qui confirme ces règles. Celle de la saison de chauffage, où les fenêtres s’ouvrent dès 25 °C, ne repose que sur une maison.

### 3. Les pertes à l’arrêt d’une chaudière bois (Cep)

- **Ce que nous savons.** Avec la valeur par défaut du texte, le Cep selon le texte est 72 et 80 % au-dessus du fichier dans les deux bâtiments de la seule étude comparée. Celle de la méthode de 2012 pour un chargement manuel ramène l’écart à +0,3 et +0,6 % dans le calcul au plus proche. Le bois correspond mois par mois, pour le chauffage comme pour l’eau chaude ([AMB-381](interpretations/boilers.md), en anglais). Mais nous l’avons trouvée sur cette étude, et son fichier indique peut-être un chargement automatique.
- **Ce qui manque.** Une deuxième étude avec des chaudières bois, et le sens des codes de chargement dans le fichier.

### 4. Le partage d’une climatisation entre deux groupes (Cep)

- **Ce que nous savons.** Avec la nouvelle règle sur la veille, le total de l’électricité du froid correspond au fichier, à l’arrondi près. Dans l’un des deux groupes d’une étude qui partagent une machine, elle reste trop basse de 3 %.
- **Ce qui manque.** La façon dont l’électricité d’une machine se répartit entre ses groupes, et une deuxième étude de ce type.

### 5. La hauteur du soleil pour les brise-soleil orientables (Bbio, DH)

- **Ce que nous savons.** Une autre personne a contrôlé heure par heure un groupe de logements à BSO automatiques ([ticket 446](https://github.com/bartcortooms/libthbce2020/issues/446)). Avec du soleil direct, il reste environ 4,5 % d’écart sur la lumière transmise. En Bbio, les résultats prennent toujours la valeur de l’une des six hauteurs du tableau, sans intermédiaire, et cette hauteur n’a pas de lien visible avec celle du soleil.
- **Ce qui manque.** La règle qui choisit cette hauteur.

### 6. Le sens de trois saisies

- **Parking avec détection de présence.** La détection semble agir toute la journée dès que des heures sont renseignées. Le rôle de ces heures reste à préciser.
- **Hauteur d’ouverture des fenêtres en maison individuelle.** Le texte impose 1,5 m dans la plupart des cas (§5.13.3.2.3). Les résultats semblent reprendre la hauteur saisie.
- **Puissance des auxiliaires d’une pompe à chaleur.** Le code 0 veut dire « par défaut » page 752 et « valeur certifiée » page 808.

### 7. L’eau chaude de certaines chaufferies communes (Cep)

- **Ce que nous savons.** Quand des pompes à chaleur et une chaudière à gaz ont chacune leur ballon, l’eau sort par étapes. Selon le texte (§9.14, éq. 1949), une étape est limitée au quart du plus petit ballon. Les résultats correspondent au quart du second ballon, celui d’où l’eau sort. Avec cette règle, l’écart sur le Cep passe de 5 % à moins de 0,3 % dans les deux bâtiments de l’étude ([AMB-380](interpretations/shared-heat-pumps.md), en anglais).
- **Ce qui manque.** Une autre étude dont le second ballon est le plus grand, pour mettre la règle à l’épreuve.

### 8. Les règles qui reposent sur une seule étude

Elles décrivent bien l’étude où nous les avons trouvées, mais aucune autre ne les a encore mises à l’épreuve : les fenêtres donnant sur un local non chauffé, les ballons avec bouclage d’eau chaude, les deux ballons en série (point 7) et les chaudières bois aux pertes par défaut (point 3).

Deux autres règles viennent d’une seule étude, mais une autre personne les a depuis comparées à des résultats horaires d’autres immeubles :

- **Les brise-soleil orientables (BSO) automatiques** ([ticket 446](https://github.com/bartcortooms/libthbce2020/issues/446)). La position du store, l’angle de 45° et le U inchangé de la fenêtre sont confirmés, pour un groupe de logements en zone H3 à lames fixes. La hauteur du soleil reste à comprendre (point 5).
- **La chaleur stockée sur l’année** ([ticket 447](https://github.com/bartcortooms/libthbce2020/issues/447)). La moyenne presque immobile est confirmée, mais pas les heures qu’elle garde. Le ticket lit une liste de températures, et cette liste n’est pas la moyenne que suit la masse. Aucun de ses six groupes ne stocke de chaleur sur l’année. Dans le seul bâtiment que nous avons comparé et qui en stocke, les 322 températures gardées sont celles des heures 15 à 336, à toutes les heures comparées. Les versions 0.17.0 à 0.20.0 suivaient le ticket. C’est corrigé, et le DH de ces logements change.

### 9. Les pompes à chaleur sur l’air extrait et les parkings fermés (Cep)

- **La charge partielle d’une pompe à chaleur sur l’air extrait.** Page 1470, la liste ne met aucun coefficient derrière une valeur certifiée. Les lignes suivantes multiplient pourtant par 0,9 le CcpLRcontmin des statuts 0, 1 et 2, donc aussi celui des valeurs certifiées. Nous suivons ces lignes. Dans la seule étude qui a cette machine, le chauffage est alors 9 % trop haut. Il serait à 0,5 % près sans ce coefficient.
- **L’éclairage d’un parking de bureaux fermé.** Selon l’équation 2353, il fonctionne à pleine puissance aux heures de fermeture. Dans la même étude, les résultats correspondent à un parking éteint.
- **Ce qui manque.** Une deuxième étude, ou des résultats horaires, pour chacun des deux points. Nous n’avons tiré aucune règle d’une seule étude.

### 10. Les mouvements d’air entre les niveaux d’un logement (Bbio, DH, Cep)

- **Ce que nous savons.** Le texte (§5.6.3.1.4, éq. 138) n’en prévoit pas. Les résultats correspondent à une circulation dès que la zone atteint 3 m de haut. Sans cette règle, nos besoins de chauffage étaient trop bas de 1 à 19 % dans 47 bâtiments.
- **Une confirmation extérieure.** Une autre personne a recalculé les débits d’air à partir de résultats horaires, pour six groupes dans trois immeubles de logements ([ticket 452](https://github.com/bartcortooms/libthbce2020/issues/452)). Avec notre règle, l’air de l’année est juste à 0,5 % près en Bbio, et à 0,2 % près en Cep et en DH. Avec le texte, il est de 4 à 65 % trop bas. Toutes ces zones dépassent 14 m.
- **Pour les DH aussi, depuis la version 0.19.0.** La raison est cette confirmation heure par heure. Nos bâtiments d’au moins 10 m de haut vont dans le même sens. Le nombre de valeurs proches, lui, ne change presque pas : ce n’est pas un argument. Dans les zones plus basses, les DH ne se rapprochent pas des fichiers, et personne n’y a comparé les heures ([AMB-366](interpretations/openings.md), en anglais).
- **Ce qui manque.** La raison : une saisie qui déclenche ce calcul, une correction du texte ou une erreur. Il reste aussi à vérifier la règle dans une maison, et son début à 3 m.

### 11. Le début du refroidissement (Bbio, Cep)

- **Le texte.** Le refroidissement commence quand la chaleur en trop de quatre semaines atteint 40 °C·h, à proportion des heures occupées (§4.6.2, tableau 8, et équations 82 à 84 et 88).
- **Ce que nous savons.** Pour les logements, une autre règle donne le bon premier jour dans les 31 cas comparés en Bbio, contre 11 avec le texte : 23 variantes d’une petite maison inventée et huit d’un bâtiment d’une étude. La somme porte sur 27 jours. Une heure occupée compte la température de l’heure précédente. On ajoute 152 heures aux heures occupées avant de calculer le seuil, qui vaut alors environ 50 °C·h. La même règle donne ensuite le bon jour en Cep dans trois maisons climatisées du sud, que nous avons inventées et qui n’ont pas servi à la trouver ([AMB-590](interpretations/seasons.md#heating-and-cooling-seasons), en anglais).
- **D’où viennent ces nombres.** L’équation 84, telle qu’elle est imprimée, peut expliquer les 27 jours. Les 152 heures n’ont aucune source dans le texte : elles viennent d’un ajustement et se situent entre 151,9 et 152,5. La méthode de 2012 commence son compte à 132 heures, celles d’une semaine de référence. Un jour occupé de 20 heures en plus donne 152, mais ce n’est qu’un indice.
- **Une limite.** Ces comparaisons partent de températures intérieures données. Avec nos propres températures, un logement tout près du seuil peut commencer un autre jour. Une des trois maisons commence un jour trop tôt.
- **Le Bbio dans le sud.** Dans un logement sans volets, le refroidissement peut commencer plus tard qu’avec la version 0.21.0 : dans 5 calculs sur 180 de maisons inventées en zone H3, le Bbio baisse de 0,1 à 2,2 points, et un utilisateur signale jusqu’à 4,3. Nous n’avons comparé le Bbio d’aucune maison de ce type où les deux règles diffèrent.
- **Une confirmation extérieure.** Une autre personne a recalculé ce cumul sur quatre semaines à partir de résultats horaires, pour six groupes dans trois immeubles de logements ([ticket 444](https://github.com/bartcortooms/libthbce2020/issues/444)). Le seuil s’y trouve entre 47,6 et 51,2 °C·h. Seuls quatre groupes de deux immeubles le resserrent, tous deux en zone H3. Ils ne départagent ni l’heure comptée, ni la première semaine de l’année.
- **Ce qui manque.** Une source pour les 152 heures, et des cas dans d’autres usages que le logement : ils gardent la règle du texte. Le DH la garde aussi, car dans tous les vrais logements comparés la période de confort adaptatif ouvre la saison avant ce cumul.
- **Une erreur probable dans le texte.** Les sommes sur quatre semaines gagnent chaque jour le jour le plus récent et devraient perdre le plus ancien. Les équations 70, 72, 75, 84 et 86 retirent le jour qui suit le plus ancien, encore compris dans les quatre semaines : le premier jour resterait alors dans la somme pour toujours. Le texte parle pourtant de quatre semaines et de 672 heures, et la méthode de 2012 contient le même décalage. Nos deux calculs gardent les quatre dernières semaines ([AMB-037](interpretations/heat-balance.md), en anglais).

### 12. Les réglages par défaut des volets automatiques (DH, Bbio, Cep)

- **Ce que nous savons.** Beaucoup de RSEE déclarent des volets automatiques sans donner leurs seuils, et le texte ne fixe pas de valeur. Avec 20 000 lux et des seuils de température de 26 et 25 °C, le DH était en moyenne 2,8 % trop haut sur 31 valeurs. Avec 25 et 24 °C, et la température relevée deux heures plus tôt, l’écart moyen tombe à 0,2 %.
- **Une confirmation extérieure.** Une autre personne a comparé cette règle à des résultats horaires, pour deux immeubles de logements en zone H3 absents de nos études ([ticket 412](https://github.com/bartcortooms/libthbce2020/issues/412)). En été, la règle correspond à chacune des 14 014 heures lues, contre 89 à 96,5 % pour celle du texte. L’hiver et les autres zones n’ont pas été vérifiés ainsi.
- **Ce qui manque.** Une source écrite pour ces valeurs.

### 13. La lumière des salles de réunion de bureaux (Bbio, DH, Cep)

- **Le texte.** Depuis l’arrêté du 19 mars 2026, le tableau 78 imprime 50 lux pour une salle de réunion de bureaux. Les éditions précédentes imprimaient 500 lux.
- **Ce que nous savons.** Les salles de réunion des autres usages ont toutes 300 ou 500 lux, et rien dans l’arrêté n’explique ce changement. Cela ressemble à une coquille. Le calcul selon le texte suit quand même les 50 lux pour un permis déposé à partir du 1er mai 2026, et le résultat le signale. Le calcul au plus proche garde 500 lux pour toutes les dates : toutes les études de bureaux que nous avons comparées ont un permis plus ancien ([AMB-363](interpretations/offices.md), en anglais).
- **Ce qui manque.** Une étude de bureaux avec un permis déposé depuis cette date, ou une correction du texte.

## Les cas peu représentés

Ces cas sont absents des études comparées, ou n’y figurent qu’une à trois fois :

- la climatisation ;
- les volets ou les BSO automatiques **avec** leurs réglages ;
- les réseaux de chaleur, et les chaufferies communes à plusieurs bâtiments ;
- le bouclage d’eau chaude sanitaire ;
- les panneaux photovoltaïques avec une autre inclinaison que 30° ;
- les toits nettement inclinés, au-delà de 10° ;
- les brasseurs d’air.

## Ce que donne la comparaison

Comparaison du 30 décembre 2026, en écart avec les résultats inscrits dans les fichiers. « Au plus proche » désigne le calcul qui applique les règles de cette page.

| | Calcul | À moins de 1 % | À moins de 2 % | À moins de 3 % | À moins de 5 % | Écart le plus grand |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| **Bbio**, 76 bâtiments | Selon le texte | 32 | 42 | | 55 | 18 % |
| | Au plus proche | 75 | 76 | | 76 | 1,3 % |
| **DH**, 107 valeurs | Selon le texte | 7 | | 18 | 31 | 48 % |
| | Au plus proche | 80 | | 103 | 107 | 4 % |
| **Cep**, 73 bâtiments | Selon le texte | 22 | 39 | 50 | 64 | 20 %, sans `rset-p` |
| | Au plus proche | 66 | 72 | 72 | 72 | 7 % |

Les deux bâtiments de `rset-p`, chauffés par des chaudières bois, ne sont pas comptés. Selon le texte, leur Cep est 72 et 80 % trop élevé, plus que dans tout autre bâtiment. Au plus proche, il est 0,3 et 0,6 % trop haut, mais deux règles ont été trouvées sur cette étude. [Ses chiffres](validation.md#wood-boilers-with-a-default-loss) (en anglais) sont donnés à part.

L’écart de 7 % est celui d’un bâtiment de `rset-aa`, avec des [pompes à chaleur sur air extrait](validation.md#heat-pumps-on-extracted-air-in-seven-groups-dh-predicted-first) (en anglais). Aucune autre étude ne vérifie ce chapitre de la méthode, et aucune règle n’en a été tirée. Le suivant est à 1,9 %.

Les DH viennent du calcul complet, avec le chauffage et l’eau chaude du projet.

Pour les DH, le nombre de valeurs à moins de 1 % n’est pas solide. Dans certains bâtiments, un simple arrondi change le DH : dans nos essais avec la version 0.20.0, ce nombre a varié de quatre au plus, celui à moins de 3 % d’une seule valeur, et celui à moins de 5 % pas du tout. L’écart le plus grand au plus proche, 3,7 %, est dans `rset-e`. Son fichier ne compte pas d’eau chaude, donc pas la chaleur de ses tuyaux dans les logements. [Sans cette chaleur](validation.md#three-more-studies-predicted-first) (en anglais), ses deux valeurs étaient à moins de 1 % avant les règles sur les lampes et sur le soleil par les fenêtres. La plupart des écarts de plus de 1 % avaient une autre cause : 29 sur les 34 de cette version dépassaient [ce que de très petits changements font au même bâtiment](small-changes.md#how-much-dh-moves-in-real-studies) (en anglais).

Jusqu’à la version 0.19.0, une moyenne sur 24 heures était calculée comme l’équation l’imprime : 25 températures divisées par 24. Elle commande la chaleur que le bâtiment stocke sur deux semaines, ce qui compte dans 23 des 107 valeurs. La bibliothèque prend maintenant 24 températures ([AMB-047](interpretations/heat-balance.md#heat-storage), en anglais). Cela suit le mot « moyenne » du texte. C’est aussi exact à toutes les heures que nous avons comparées, dans trois groupes de deux bâtiments. Au plus proche, le nombre de valeurs à moins de 1 % est alors passé de 60 à 73. Selon le texte, les nombres ont baissé d’une valeur.

Depuis la version 0.21.0, les fenêtres suivent mieux les résultats officiels : au retour des occupants, pendant leur absence et en saison de chauffage. Ces règles sont exactes à toutes les heures que nous avons comparées. Avec les deux autres règles de cette version pour le DH, sur les secteurs de vent et sur la chaleur stockée sur l’année, 54 des 107 DH se rapprochent du fichier et 40 s’en éloignent. L’écart moyen passe de 0,85 à 0,78 %, et 79 valeurs sont à moins de 1 %, contre 73. Un DH de `rset-ad` s’éloigne, de 0,2 à 1,5 % de moins que le fichier, à cause de la règle sur les secteurs de vent. Le DH de `rset-j`, trop petit pour être compté, passe de 74 à 88 °C·h, puis à 78 avec la règle sur les lampes, contre 75 dans le fichier. Un simple arrondi le déplaçait déjà entre ces deux valeurs. Le Bbio change d’au plus 0,4 % et le Cep d’au plus 0,3 %. Leur écart moyen ne diminue pas.

Depuis la même version, au plus proche, la chaleur des lampes arrive une heure plus tard ([AMB-540](interpretations/heat-balance.md#heat-of-the-lamps), en anglais). Nous l’avons trouvé dans `rset-y`. Les nouvelles règles sur les fenêtres avaient fait passer l’un de ses DH de 0,2 à 7,3 % de trop : une nuit, notre température était fausse de quelques dixièmes de degré, et des volets restaient ensuite ouverts en août. Il est maintenant à moins de 0,1 % du fichier. La règle suit aussi les heures des autres bâtiments comparés. Sur l’année, elle rapproche le Bbio de 61 bâtiments sur 76 et en éloigne 14, et l’écart moyen passe de 0,228 à 0,197 %. Pour les DH, elle n’aide pas dans l’ensemble : 44 valeurs se rapprochent, 58 s’éloignent, et 78 sont à moins de 1 %, contre 79. Le Cep change d’au plus 0,1 %.

Toujours depuis cette version, les fenêtres gardent au plus proche leur facteur solaire d’hiver hors de la période de confort adaptatif ([AMB-541](interpretations/windows.md), en anglais). Cela suit 12 067 des 12 076 heures qui permettent de trancher, dans trois bâtiments. Sur les 107 DH, 32 se rapprochent et 36 s’éloignent. L’écart moyen passe de 0,76 à 0,77 %, et 80 valeurs sont à moins de 1 %, contre 78. Celle qui s’éloigne le plus est dans `rset-u`, de 1,2 à 4,8 % de trop. Tout se joue sur un jour de juin, où notre température la plus haute reste 0,001 °C sous la limite à partir de laquelle les volets se ferment la nuit suivante.

Enfin, au plus proche, les saisons de chauffage et de refroidissement changent à 8 h UTC toute l’année, donc à 10 h pendant l’heure d’été, où le texte dit 9 h ([AMB-542](interpretations/seasons.md), en anglais). Cela suit les 247 changements de saison comparés pendant l’heure d’été. Sur les 107 DH, 44 se rapprochent et 23 s’éloignent, et l’écart moyen passe de 0,77 à 0,72 %. Les deux tiers de ce gain viennent de la valeur de `rset-u` dont il vient d’être question : elle passe de 4,8 à 0,9 % de trop, car ses volets se ferment maintenant après ce jour de juin. Une valeur si proche d’une limite peut aussi bien repartir dans l’autre sens. Pour le Bbio, 32 bâtiments se rapprochent et 22 s’éloignent, et l’écart moyen passe de 0,197 à 0,194 %. Pour le Cep, l’effet est de 0,06 point au plus.

Quatre valeurs de DH de 100 °C·h ou moins sont laissées de côté : quelques degrés-heures y pèsent trop. Le Cep de `rset-e` ne compte pas non plus, car les résultats de son fichier ne contiennent pas d’eau chaude.

Une partie de ces études a servi à trouver les règles. Ces chiffres montrent donc que les règles les décrivent bien, pas qu’elles prédiraient aussi bien une nouvelle étude. Un [essai sur quinze bâtiments](validation.md#fifteen-buildings-cep-calculated-first) (en anglais) donne une idée de ce second point : le Cep a été calculé avant de lire celui du fichier, et 13 sont à moins de 3 %. [Trois autres études](validation.md#three-more-studies-predicted-first) sont arrivées ensuite comme tests à l’aveugle : les deux bâtiments de `rset-ak` sont à moins de 1 % pour le Bbio, les DH et le Cep, le Cep de `rset-aj` était 2,1 % trop bas, et les DH de `rset-e` sont 3 et 4 % trop élevés. Un immeuble aux [planchers rafraîchis](validation.md#a-block-of-flats-in-two-zones-dh-and-cep-predicted) a suivi : son Cep était 0,4 % trop haut, puis 0,2 % trop bas après la correction des [heures des ventilateurs](validation.md#hours-of-the-fans). Le Cep de `rset-f`, un immeuble avec des [pompes à chaleur devant un réseau de chaleur](validation.md#heat-pumps-before-a-substation-cep-predicted-first), est 1,5 % trop haut, mais ce bon total cache des écarts plus grands entre les usages. Quelques études restent aussi gardées à part.

## La liste complète

« Élevée », « moyenne » et « faible » disent à quel point nous sommes sûrs de la règle déduite. Le détail des preuves est dans la [version anglaise](official-results.md#the-differences).

### Bbio, parfois aussi DH et Cep

| Sujet | Le texte | Ce que suggèrent les résultats | Confiance |
| --- | --- | --- | --- |
| **Fenêtres ouvertes à la main** (Bbio), §5.13.3.1.2, éq. 244 <!-- WINDOWS_ALL_YEAR --> | Fermées tant que le refroidissement n’est pas autorisé. | Ouvertes toute l’année contre la chaleur. En saison de chauffage, tous les occupants les ouvrent : elles commencent à s’ouvrir à 25 °C et sont grandes ouvertes à 26 °C. Elles se referment entre 25 et 24 °C, comme dans le texte. | Élevée : règle exacte à toutes les heures comparées, dans trois bâtiments, dont un seul pour la saison de chauffage |
| **Fenêtres au retour des occupants** (Bbio, DH, Cep), §5.13.3.1, figure 62, et §5.13.3.1.2, éq. 245 <!-- WINDOWS_ON_RETURN --> | Le texte ne dit rien du retour. En Bbio, elles repartent fermées. En DH et en Cep, nous gardons la position d’avant l’absence. | Si la température intérieure baisse, elles sont à moitié ouvertes dès 23 °C et grandes ouvertes dès 25 °C. En dessous de 23 °C, elles ne s’ouvrent pas davantage. En DH et en Cep, leur position continue d’évoluer pendant l’absence. | Élevée : règle exacte à toutes les heures comparées (Bbio dans trois bâtiments, DH dans sept, Cep dans un). C’est la règle de la méthode de 2012 |
| **Air entre les niveaux d’un logement** (Bbio, DH, Cep), §5.6.3.1.4, éq. 138 <!-- AIR_BETWEEN_STOREYS --> | Aucun passage. Les hauteurs sont comptées dans les 3 premiers mètres. | L’air circule dès 3 m de hauteur de zone. Les fuites des murs se placent au quart et aux trois quarts de la hauteur, celle du toit au sommet. | Élevée : confirmée heure par heure pour six groupes, dans des zones de plus de 14 m ([ticket 452](https://github.com/bartcortooms/libthbce2020/issues/452)) |
| **Soleil sur les ponts thermiques sans orientation** (Bbio, DH, Cep des logements), §5.18.3, éq. 298 <!-- BRIDGE_HORIZONTAL_SUN --> | Longueur répartie entre quatre façades. | Toute la longueur reçoit le soleil d’une surface horizontale. | Élevée : confirmée heure par heure pour deux groupes d’un seul immeuble, en Bbio et en DH, pour des ponts sans horizon et aux facteurs d’hiver et d’été égaux ([ticket 456](https://github.com/bartcortooms/libthbce2020/issues/456)). Moyenne en Cep : le dernier jour de chauffage est juste dans 9 maisons sur 11, contre 5 sans la règle, et les températures se rapprochent dans les 5 maisons comparées. Le besoin de chauffage y devient toutefois trop bas d’environ 0,01 kWh/m² par mois d’hiver dans deux d’entre elles |
| **Lumière du jour dans les locaux, quand elle n’atteint pas toute la surface** (Bbio, DH, Cep), §7.1.3.4, éq. 784, p. 483 et 484, et §7.1.3.6.6, p. 495 <!-- ROOM_DAYLIGHT_DIVIDED_TWICE --> | La lumière des fenêtres est divisée une fois par la surface qu’elle atteint. Une phrase de la page 484 imprime une seconde division, mais ses unités ne sont pas cohérentes. | Elle est divisée une seconde fois par la part de surface atteinte, puis multipliée par la part du local. | Moyenne : l’éclairage de trois études de bureaux passe de 18 à 22 % trop haut à moins de 3 % d’écart sur l’année, et se rapproche des fichiers chaque mois. Dans trois autres études, il est à 1 % près. Pour le Cep, l’éclairage installé de ces trois mêmes études passe de 11 à 31 % trop haut à moins de 1 % d’écart. Mais leurs résultats étaient connus, et rien dans le texte n’explique la part du local |
| **Lumière des salles de réunion de bureaux** (Bbio, DH, Cep), §7.1.3.6.3, tableau 78 <!-- MEETING_ROOM_AT_500_LUX --> | 500 lux pour un permis d’avant le 1er mai 2026, puis 50 lux. | 500 lux, quelle que soit la date du permis. | Faible : aucune étude avec un permis depuis cette date n’a été comparée. Les 50 lux sont probablement une coquille |
| **Vent sur un toit incliné** (Bbio), §5.6.3.1.3, tableau 23 <!-- ROOF_BY_SLOPE --> | Tout toit compte comme un toit plat. | La pression dépend de la pente moyenne, avec des paliers à 10° et à 30°. | Moyenne |
| **Début du refroidissement** (Bbio, Cep), §4.6.2, tableau 8, et §4.6.3.2 <!-- COOLING_START_THRESHOLD --> | À partir de 40 °C·h d’excès de chaleur en quatre semaines. | Pour les logements, à partir d’environ 50 °C·h en 27 jours. Le seuil compte 152 heures occupées de plus. Ce nombre vient d’un ajustement, pas du texte. | Moyenne : le premier jour est juste dans les 31 cas comparés en Bbio, et en Cep dans trois maisons climatisées que nous avons inventées. |
| **BSO automatiques : isolation de la fenêtre** (Bbio, DH), §5.10.3.5.2, éq. 211 <!-- BLIND_KEEPS_U_VALUE --> | Le store baissé améliore le coefficient U de la fenêtre. | Le store ne change pas le U. | Élevée : exacte à toutes les heures comparées, pour deux groupes d’un bâtiment, et confirmée par une autre personne pour un groupe |
| **Volets automatiques sans réglages dans le fichier** (Bbio, DH, Cep), §5.9.2, tableau 33, et §5.9.3.2.8, figure 31 <!-- ASSUMED_SHUTTER_LIMITS --> | Aucune valeur pour les deux seuils. La gestion suit la température de l’heure précédente. Entre les seuils, le local reste dans son dernier état, chaud ou froid. | Seuils de 25 et 24 °C, et température relevée deux heures plus tôt. Entre les seuils, le local compte comme chaud quand la température baisse, et comme froid quand elle monte. | Élevée pour le DH, confirmée heure par heure en été dans deux autres immeubles |
| **Hauteur d’ouverture en maison individuelle** (Bbio, DH, Cep), §5.13.3.2.3 <!-- HOUSE_HEIGHT_AS_ENTERED --> | 1,5 m, sauf si elle dépasse 4 m. | La hauteur saisie est gardée, même à 4 m ou moins. | Moyenne |
| **Fenêtres donnant sur un local non chauffé** (Bbio, DH, Cep), §5.13.1 <!-- WINDOWS_TO_UNHEATED_SPACES --> | Elles ne servent pas à aérer contre la chaleur. | Elles comptent comme si elles donnaient sur l’extérieur. | Moyenne : une étude de logements et une étude de bureaux, dont les DH s’en rapprochent nettement |
| **Fenêtre à la limite de deux secteurs de vent** (Bbio, DH, Cep), §5.13.3.2.6, éq. 253 <!-- WIND_SECTOR_LIMIT --> | Elle compte dans le secteur qui commence à cette limite. | Elle compte dans le secteur qui s’y termine. | Élevée : signalée par un tiers pour un bâtiment ([ticket 500](https://github.com/bartcortooms/libthbce2020/issues/500)). Dans un deuxième, elle suit toutes les heures comparées pour les DH et toutes sauf une pour le Bbio, alors que le texte n’en suit presque aucune parmi celles où les deux diffèrent. Dans un troisième, elle suit 95 % des heures comparées, et le texte une seule. Pour le Cep, le calcul de l’air est le même, mais il n’a pas été comparé à part |
| **Chaleur des lampes dans les pièces** (Bbio, DH, Cep), §7.1.3.7 et §5.21.3.9, éq. 346 à 348 <!-- LAMPS_WARM_NEXT_HOUR --> | Elle s’ajoute à celle des occupants et des appareils, sans retard. | Elle arrive une heure plus tard. L’électricité reste à son heure. | Élevée pour les logements : exacte à toutes les heures comparées dans une maison. Dans quatre autres bâtiments, la température est plus proche dans 91 % des heures où l’éclairage change. Les bureaux et l’enseignement n’ont pas été comparés heure par heure ([AMB-540](interpretations/heat-balance.md#heat-of-the-lamps), en anglais). |
| **Heure du changement de saison** (Bbio, DH, Cep), §4.6.3.1.1 à §4.6.3.2.5 <!-- SEASON_AT_8_UTC --> | Le chauffage et le refroidissement sont autorisés ou arrêtés à 9 h, heure légale, toute l’année. | À 8 h UTC toute l’année : à 9 h en hiver, et à 10 h pendant l’heure d’été. | Élevée, effet faible : exacte pour les 247 changements de saison comparés pendant l’heure d’été, dans des logements et un bâtiment de bureaux (en Bbio seulement pour les bureaux) ([AMB-542](interpretations/seasons.md), en anglais). |

### DH

| Sujet | Le texte | Ce que suggèrent les résultats | Confiance |
| --- | --- | --- | --- |
| **Soleil sur les murs et les toits**, §5.17.3.3, éq. 289 à 292 <!-- OPAQUE_WINTER_FACTOR --> | Facteur solaire d’été Sf-e pendant la période de confort adaptatif. | Facteur d’hiver Sf-c toute l’année. Les ponts thermiques prennent bien le facteur d’été, comme dans le texte. | Élevée : exacte à toutes les heures comparées dans quatre bâtiments, et confirmée par une autre personne pour six groupes, hors vague de chaleur ([ticket 449](https://github.com/bartcortooms/libthbce2020/issues/449)). Pour les bureaux et l’enseignement supérieur, peu d’études l’appuient : quatre sur six s’en rapprochent nettement, une s’en éloigne |
| **Soleil par les fenêtres hors de l’été**, §5.10, éq. 224 <!-- WINDOW_FACTORS_BY_SEASON --> | Facteur solaire d’été Sw-e toute l’année. | Facteur d’été pendant la période de confort adaptatif seulement, et facteur d’hiver Sw-c le reste de l’année. | Élevée, effet faible : exacte dans 12 067 des 12 076 heures qui permettent de trancher hors de cette période, pour cinq groupes de logements dans trois bâtiments. Les bureaux et l’enseignement n’ont pas été comparés heure par heure ([AMB-541](interpretations/windows.md), en anglais). |
| **Ombre de l’horizon sur les parois opaques** (Bbio, DH), §3.2.1 <!-- NO_HORIZON_ON_WALLS --> | L’horizon fait de l’ombre aux fenêtres, aux murs, aux toits et aux ponts thermiques. | Il ne fait de l’ombre qu’aux fenêtres et aux ponts thermiques. Les arbres à feuilles caduques en font toujours aux murs et aux toits. | Élevée, effet faible : exacte à toutes les heures comparées, et confirmée par une autre personne pour quatre groupes, en Bbio et en DH ([ticket 453](https://github.com/bartcortooms/libthbce2020/issues/453)) |
| **Chaleur de la veille, pour les volets et les stores**, §5.9.3.2.1, éq. 175 <!-- SHUTTER_DAY_ENDS_AT_21_UTC --> | La journée se termine à minuit. | Elle se termine à 21 h UTC : 22 h en hiver, 23 h en été. | Élevée : sur 20 valeurs de DH, la règle en rapproche autant qu’elle en éloigne, mais la position des volets est juste pour chacune des 8 828 heures de nuit lues, dans six groupes ([ticket 449](https://github.com/bartcortooms/libthbce2020/issues/449)) |
| **Fenêtres ouvertes à la main après des jours chauds**, §5.13.3.1, éq. 242 et 243 <!-- WINDOWS_AT_SETPOINT --> | Les températures d’ouverture montent avec la limite de confort. | Elles restent calées sur la consigne de refroidissement. | Élevée : règle exacte à toutes les heures comparées, dans sept bâtiments |
| **Fenêtres ouvertes à la main la nuit** (DH, Cep), §5.13.3.1, figure 62 <!-- WINDOWS_FOLLOW_NIGHT --> | La figure vaut de 8 h à 22 h. Ensuite, nous gardons la dernière position. | La même figure s’applique aussi la nuit. | Élevée : règle exacte à toutes les heures comparées, pour le DH dans sept bâtiments et pour le Cep dans un. En Cep, elle l’est aussi avant la saison de refroidissement dans trois maisons climatisées du sud, que nous avons inventées |
| **Fenêtres ouvertes à la main en saison de chauffage** (DH, Cep), §5.13.3.1, éq. 240 et 243 <!-- WINDOWS_IN_HEATING_SEASON --> | Elles commencent à s’ouvrir à 26 °C et sont grandes ouvertes à 27 °C. Seule une partie des occupants les ouvre. | Elles commencent à 25 °C et sont grandes ouvertes à 26 °C. Tous les occupants les ouvrent. | Moyenne : règle exacte à toutes les heures comparées, dans un seul bâtiment |
| **BSO automatiques : position des lames**, §5.10.3.6.2 et §5.9.3.6, tableau 34 <!-- BLIND_AS_IN_BBIO --> | Lames fermées, à 90°. | Comme pour le Bbio : lames à 45° quand le store est baissé. | Moyenne : une seule étude, et les résultats horaires d’un groupe |
| **Chaleur stockée sur l’année**, §5.21.3.10, éq. 357 à 360 <!-- SLOW_STORAGE_STANDS_STILL --> | Cette masse suit la température moyenne des deux dernières semaines. | Dès la troisième semaine de janvier, la moyenne ne bouge presque plus : seules ses 14 dernières heures changent. Les 322 autres restent celles des heures 15 à 336 de l’année. | Moyenne : une seule étude. La moyenne y est exacte à toutes les heures comparées. La règle n’est pas appliquée aux bureaux : la seule étude concernée la contredit |
| **Brasseurs d’air**, §8.32.3.2.4, éq. 1646 et 1647 <!-- FANS_AT_SETPOINT --> | Les températures de démarrage montent avec la limite de confort. | Elles restent calées sur la consigne de refroidissement. | Moyenne : un seul bâtiment de nos études, où elle est exacte à toutes les heures comparées, et deux immeubles en zone H3 contrôlés par une autre personne, où ces températures ne bougent pas ([ticket 442](https://github.com/bartcortooms/libthbce2020/issues/442)). L’effet sur la marche ne se voit que dans l’un des deux, le jour, avec une commande à la main. L’autre a des thermostats et ne tourne que la nuit : seules les températures le montrent ([ticket 455](https://github.com/bartcortooms/libthbce2020/issues/455)). Une commande tout automatique a un démarrage fixe dans les deux cas |

### Cep

| Sujet | Le texte | Ce que suggèrent les résultats | Confiance |
| --- | --- | --- | --- |
| **Éclairage des circulations communes**, §7.2, éq. 791 à 794, et §13.3.3 <!-- NO_HALL_LIGHT --> | Compté dans l’éclairage. | Absent de la consommation. | Élevée |
| **Parking avec détection de présence**, §10.4.3, éq. 2351 à 2353 <!-- CAR_PARK_DETECTED_ALL_DAY --> | La détection n’agit qu’aux heures saisies. | Elle agit à toute heure dès que des heures sont saisies. | Élevée |
| **Début et fin des saisons pour les équipements**, §8.4.3, éq. 839 à 841 <!-- EQUIPMENT_FOLLOWS_AT_ONCE --> | Les équipements suivent le lendemain. | Ils suivent dans l’heure. | Élevée |
| **Plusieurs pompes à chaleur identiques sur un ballon**, §8.23.3, éq. 1293 <!-- HOT_WATER_TIME_PER_MACHINE --> | Le chauffage reçoit le reste de l’heure de chaque machine. | Le temps passé à l’eau chaude est multiplié par le nombre de machines avant ce calcul. | Élevée |
| **Pompe à chaleur sur l’air extérieur aux performances non déclarées**, §8.23.3.3.1.3, tableau 151 <!-- SMALL_HEAT_PUMP_IN_FROST --> | En dessous de 100 kW, le COP à −7 °C vaut 0,50 fois celui à 7 °C. | Il vaut 0,60 fois, comme pour les machines plus puissantes. | Moyenne |
| **Local du ballon d’un chauffe-eau thermodynamique**, §8.17.3.5.8 <!-- TANK_ROOM_20C --> | 20, 23 ou 26 °C selon la saison, et 23 °C sans saison. | 20 °C pour les pertes du ballon. | Élevée |
| **Ballons avec bouclage d’eau chaude**, §9.14, éq. 1951 <!-- TANK_REFILLED_COLD --> | L’eau de retour du bouclage se mélange à l’eau froide avant d’entrer dans le ballon. | Seule l’eau froide entre dans le ballon. Le retour compte comme une demande de chaleur. | Moyenne : un seul immeuble |
| **Eau chaude d’une chaudière gaz ou bois, hors saison de chauffage**, §8.19.3.3, éq. 1090 et 1092 à 1098 <!-- HOT_WATER_AT_FULL_LOAD --> | Elle fonctionne par cycles à charge intermédiaire, où elle perd moins. Toutes les pertes de l’heure sont divisées par le rapport PCS/PCI. | Elle fonctionne à pleine charge le temps nécessaire, puis reste à l’arrêt, comme en saison de chauffage. Les pertes à l’arrêt sont comptées telles quelles. | Moyenne : quatre études, dont deux jugées seulement sur l’écart entre été et hiver |
| **Deux ballons d’eau chaude en série**, §9.14, éq. 1949, et §9.9, éq. 1794 et 1797 <!-- DRAW_BY_THE_SECOND_TANK --> | Chaque étape du puisage est limitée au quart du plus petit des deux ballons. | Elle est limitée au quart du second ballon, celui d’où l’eau sort. | Moyenne : trouvée sur une étude. Une seconde écarte une autre explication |
| **Pompe à chaleur réversible : veille en froid**, §8.23.3.6.1, éq. 1277 à 1279 <!-- STANDBY_OF_COOLING_MODE --> | En froid aussi, la veille est celle du mode chaud : 2 % par défaut de la puissance absorbée en chaud. | En froid, la machine prend la part de son mode froid, 1 % par défaut, de la puissance absorbée en froid. Si le fichier donne un seul taux pour tous les modes, elle garde celui-là. | Moyenne : deux études, qui ont servi à trouver la règle, et une troisième qui va dans le même sens |
| **Chauffe-eau gaz aux pertes à l’arrêt non déclarées**, §8.20.3.3, éq. 1123 et tableau 127 <!-- GAS_HEATER_WITHOUT_DEFAULT_LOSS --> | 1,5 % de la puissance nominale. | Zéro. | Élevée au-dessus de 10 kW |
| **Électricité d’une chaudière gaz ou bois**, §8.19.3.3, éq. 1093 et 1096 <!-- BOILER_ELECTRICITY_ON_ONE_LINE --> | Deux droites : de la veille à la charge intermédiaire, puis jusqu’à la pleine charge. Les équations nomment une puissance que le texte n’explique pas. | Une seule droite, de la veille à la pleine charge, selon la chaleur fournie. | Moyenne : deux études, dont une qui n’a pas servi à trouver la règle |
| **Chaudière bois aux pertes à l’arrêt non déclarées**, §8.19.3.1.4, éq. 1074 et tableau 118, et éq. 1080 <!-- WOOD_BOILER_LOSS_OF_2012 --> | 14 % × P^−0,28 de la puissance nominale P en kW, pour un écart de 30 °C avec l’air, puis ramenées à l’écart réel. | La valeur de la méthode de 2012 pour un chargement manuel : 8,5 % × P^−0,4, à 70 °C, sans correction. | Moyenne : une seule étude, celle qui a servi à trouver la règle |
| **Onduleur photovoltaïque sans courbe connue**, §12.4.3, cas 1 <!-- INVERTER_CURVE_POINTS --> | Le rendement monte en ligne droite jusqu’à 90 %, atteints à 20 % de charge. | Il est lu à 5, 10, 25, 50, 75 et 100 % de charge, avec des segments entre ces points. | Élevée |
| **Rayonnement des panneaux vers le ciel**, §12.3.3.1, éq. 2369 et 2370 <!-- PANEL_TILT_AS_RADIANS --> | Le cosinus prend l’inclinaison en degrés. | L’inclinaison en degrés est lue comme des radians. | Élevée à 30°, non vérifiée ailleurs |
