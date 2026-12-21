# Atelier Th-BCE

Français · **[English](README.md)**

Comprendre comment la RE2020 juge une maison. L’Atelier calcule une maison heure par heure sur une année avec la méthode Th-BCE 2020, puis montre d’où vient chaque résultat : quelle paroi perd la chaleur, quel après-midi de juillet compte comme trop chaud, et pourquoi une pompe à chaleur change le Cep mais pas le Bbio.

**[Ouvrir l’Atelier en ligne](https://bartcortooms.github.io/libthbce2020/)**. Il fonctionne dans le navigateur, en français ou en anglais, sans installation ni compte. Vos saisies et vos fichiers météo restent sur votre appareil.

[![L’Atelier : une maison jugée sur ses trois plafonds RE2020](docs/images/atelier.png)](https://bartcortooms.github.io/libthbce2020/)

C’est un outil d’étude indépendant. Il n’est pas officiel, présente des [écarts connus](docs/validation.md) avec le moteur réglementaire et ne peut pas attester la conformité d’un projet. La maison d’exemple est une maison neuve courante, pas une maison réelle, et sa météo est une année type ouverte par zone climatique, pas le fichier réglementaire.

## Ce que vous pouvez en faire

| Vous voulez | Dans l’Atelier |
| --- | --- |
| Savoir si une maison passe, et sur quoi | Le titre : le verdict en une phrase, puis le Bbio, les DH et le Cep face à leurs plafonds |
| Tester une idée de conception | **La maison étudiée** : changez une ligne. Chaque option montre son effet avant d’être choisie, puis la page dit ce que le changement a fait |
| Trouver ce qui aiderait le plus | Le **chapitre 4** recalcule l’année pour des changements isolés de votre maison et les classe selon leur effet calculé |
| Comparer plusieurs idées entre elles | Le **chapitre 4** place aussi des versions de la maison côte à côte, jusqu’à six |
| Voir par où une maison perd sa chaleur | **Chapitre 1** : la maison colorée selon ses pertes, avec murs, toiture, plancher, fenêtres, air et ponts thermiques classés |
| Comprendre l’inconfort d’été | **Chapitre 2** : quelles heures comptent dans les DH, pour combien, et ce que cela ajoute au Cep |
| Comparer des systèmes de chauffage | **Chapitre 3** : panneaux électriques, pompes à chaleur, gaz, bois et photovoltaïque sur la même maison, de la chaleur utile à l’énergie primaire |
| Déplacer la maison, ou regarder dans trente ans | **Chapitre 5** : huit zones climatiques, et la France à +2, +2,7 et +4 °C |
| Voir comment un chiffre est calculé | Dépliez le calcul sous ce chiffre : la formule, ses termes et la référence légale |
| Étudier la méthode elle-même | **Annexe A** : une heure, avec les trois nœuds thermiques, les équations et leurs nombres, et les renvois aux pages de l’annexe III. **Annexe B** : les 8 760 heures en une image |
| Ouvrir, garder ou envoyer une étude | **Ouvrir · Enregistrer** : fichiers RSEE, études enregistrées, liens et exports au même endroit |

## À qui il s’adresse

L’Atelier est un seul document pour tous. Un architecte ou un maître d’ouvrage peut s’arrêter au titre et aux phrases simples. Un étudiant ou un thermicien déplie, sous les mêmes chiffres, le détail par élément, les équations et les enregistrements horaires. Chaque choix nommé affiche la valeur utilisée par le calcul, par exemple le U derrière une isolation « renforcée ».

Le [guide de l’Atelier](docs/studio.md) (en anglais) décrit chaque partie, l’étude de votre propre maison en JSON et l’emploi de vos fichiers météo.

## Ce qu’il couvre

Le parcours complet pris en charge est celui d’une maison individuelle ordinaire en France métropolitaine, avec une installation déclarée explicitement. Le calcul Th-B peut aussi s’exécuter seul pour des maisons, une zone collective déclarée et des parties de bâtiment distinctes. La couverture dépend de l’enveloppe, des produits installés, des régulations déclarées et de l’édition. Les [notes de validation](docs/validation.md) (en anglais) recensent les écarts connus et les limites des preuves. Le carbone en cycle de vie et la préparation d’un dossier réglementaire sont hors du champ de cet outil.

La méthode est publiée à l’[annexe III · Méthode de calcul Th-BCE 2020 (PDF du ministère)](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf) de l’[arrêté du 4 août 2021](https://www.legifrance.gouv.fr/eli/arrete/2021/8/4/LOGL2107359A/jo/texte).

## Pour aller plus loin

Une trentaine de [guides détaillés](README.md#questions-it-can-answer), en anglais, traitent chacun une question avec des nombres reproductibles : les volets, le plancher chauffant, le ballon d’eau chaude, le poêle à bûches, les combles.

## Pour les développeurs

L’Atelier repose sur `libthbce2020`, une bibliothèque TypeScript sans dépendance d’exécution, utilisable dans Node.js ou dans un navigateur. Pour le lancer localement, avec Node.js 22.13 ou plus récent :

```sh
npm ci
npm run studio
```

L’emploi de la bibliothèque, la ligne de commande et le développement sont décrits dans le [README anglais](README.md#for-developers).

## Licence

[MIT](LICENSE) © 2025–2026 Bart Cortooms. La licence MIT couvre le logiciel et ses exemples. Les polices IBM Plex Sans et Source Serif 4 conservent leurs [licences SIL Open Font](examples/studio/fonts). Apportez vos propres fichiers météo pour les années conventionnelles : ils ne sont pas distribués.
