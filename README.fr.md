# Atelier Th-BCE

Français · **[English](README.md)**

Comprendre comment la RE2020 juge une maison. L’Atelier calcule une maison heure par heure sur une année avec la méthode Th-BCE 2020, puis montre d’où vient chaque résultat : quelle paroi perd la chaleur, quel après-midi de juillet compte comme trop chaud, et pourquoi une pompe à chaleur change le Cep mais pas le Bbio.

**[Ouvrir l’Atelier en ligne](https://bartcortooms.github.io/libthbce2020/)**. Il fonctionne dans le navigateur, en français ou en anglais, sans installation ni compte. Vos saisies et vos fichiers météo restent sur votre appareil.

[![L’Atelier à l’arrivée : le Bbio, le DH et le Cep sous leurs plafonds, la chaleur d’une année à travers la maison dessinée, et les 8 760 heures de l’année en dessous](docs/images/atelier-fr.png)](https://bartcortooms.github.io/libthbce2020/)

C’est un outil d’étude indépendant. Il n’est pas officiel, présente des [écarts connus](docs/validation.md) avec le moteur réglementaire et ne peut pas attester la conformité d’un projet. La maison d’exemple est une maison neuve courante, pas une maison réelle, et sa météo est une année type ouverte par zone climatique, pas le fichier réglementaire.

## Ce que vous pouvez en faire

| Vous voulez | Dans l’Atelier |
| --- | --- |
| Voir d’où vient la chaleur d’une maison et par où elle part | **Bbio · Bâti économe ?** la chaleur d’une année à travers la maison dessinée, avec ce que le chauffage et le froid doivent ajouter ou retirer |
| Comprendre l’inconfort d’été | **DH · Trop chaud l’été ?** quelles heures comptent dans le DH, pour combien, et ce que cela ajoute au Cep |
| Comparer des systèmes de chauffage | **Cep · Peu d’énergie ?** panneaux électriques, pompes à chaleur, gaz, bois et photovoltaïque sur la même maison, de ce qui est acheté à ce qui devient chaleur |
| Regarder de plus près | Le même chiffre sur l’année, sur trois jours et pendant une heure, avec les 8 760 heures toujours sous les yeux |
| Voir un chiffre se construire | **Voir l’année s’additionner** additionne les heures jusqu’au chiffre et à son plafond |
| Tester une idée de conception | Changez un réglage. Les chiffres et les images suivent, avec l’écart par rapport à avant. Chaque changement s’annule |
| Trouver ce qui compte le plus | **Ce qui compte le plus** change chaque réglage à son tour, calcule chaque année et les classe selon leur effet |
| Vérifier votre intuition | Prédisez ce qui se passe quand la baie sud double, puis lancez le calcul |
| Voir comment un chiffre est calculé | Sous l’image : la formule, ses termes, chaque ligne du bilan, les équations de l’heure et la référence légale |
| Garder ou montrer un résultat | Enregistrez l’étude ou partagez-la par un lien |

Vous ne savez pas par où commencer ? Quatorze courtes expériences demandent une prédiction, calculent l’année et expliquent le résultat, par exemple « Des volets : mieux l’été, pas gratuit l’hiver ».

## À qui il s’adresse

À toute personne qui veut comprendre les trois chiffres d’une étude RE2020 : celle qui construit ou achète une maison, l’étudiant, l’architecte. La page part d’images et de phrases simples. Chaque choix affiche la valeur utilisée par le calcul, par exemple le U derrière « isolation renforcée ». Le thermicien trouve sous chaque image les équations, les conductances, les résidus et les enregistrements horaires bruts.

Le [guide de l’Atelier](docs/studio.md) (en anglais) décrit les images, les expériences, l’étude de votre propre maison en JSON et l’emploi de vos fichiers météo.

## Ce qu’il couvre

Le parcours complet pris en charge est celui d’une maison individuelle ordinaire en France métropolitaine, avec une installation déclarée explicitement. Le calcul Th-B peut aussi s’exécuter seul pour des maisons, une zone collective déclarée et des parties de bâtiment distinctes. La couverture dépend de l’enveloppe, des produits installés, des régulations déclarées et de l’édition. Les [notes de validation](docs/validation.md) (en anglais) recensent les écarts connus et les limites des preuves. Le carbone en cycle de vie et la préparation d’un dossier réglementaire sont hors du champ de cet outil.

La méthode est publiée à l’[annexe III · Méthode de calcul Th-BCE 2020 (PDF du ministère)](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf) de l’[arrêté du 4 août 2021](https://www.legifrance.gouv.fr/eli/arrete/2021/8/4/LOGL2107359A/jo/texte).

## Pour aller plus loin

Une trentaine de [guides détaillés](README.md#questions-it-can-answer), en anglais, traitent chacun une question avec des nombres reproductibles : les volets, le plancher chauffant, le ballon d’eau chaude, le poêle à bûches, les combles.

## Pour les développeurs

L’Atelier repose sur `libthbce2020`, une bibliothèque TypeScript sans dépendance d’exécution, utilisable dans Node.js ou dans un navigateur. Pour le lancer localement, avec Node.js 22.18 ou plus récent :

```sh
npm ci
npm run studio
```

L’emploi de la bibliothèque, la ligne de commande et le développement sont décrits dans le [README anglais](README.md#for-developers).

## Licence

[MIT](LICENSE) © 2025–2026 Bart Cortooms. La licence MIT couvre le logiciel et ses exemples. Les polices IBM Plex Sans et Source Serif 4 conservent leurs [licences SIL Open Font](examples/studio/fonts). Apportez vos propres fichiers météo pour les années conventionnelles : ils ne sont pas distribués.
