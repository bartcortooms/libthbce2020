# Atelier Th-BCE

Français · **[English](README.md)**

Comprendre comment la RE2020 juge une maison. L’Atelier calcule une maison heure par heure sur une année avec la méthode Th-BCE 2020, puis montre d’où vient chaque résultat : quelle paroi perd la chaleur, quel après-midi de juillet compte comme trop chaud, et pourquoi une pompe à chaleur change le Cep mais pas le Bbio.

**[Ouvrir l’Atelier en ligne](https://bartcortooms.github.io/libthbce2020/)**. Il fonctionne dans le navigateur, en français ou en anglais, sans installation ni compte. Vos saisies et vos fichiers météo restent sur votre appareil.

[![L’Atelier : une maison jugée sur ses trois plafonds RE2020, et par où elle perd sa chaleur](docs/images/atelier.png)](https://bartcortooms.github.io/libthbce2020/)

C’est un outil d’étude indépendant. Il n’est pas officiel, présente des [écarts connus](docs/validation.md) avec le moteur réglementaire et ne peut pas attester la conformité d’un projet. La maison d’exemple est une maison neuve courante, pas une maison réelle, et sa météo est une année type ouverte par zone climatique, pas le fichier réglementaire.

## Ce que vous pouvez en faire

| Vous voulez | Dans l’Atelier |
| --- | --- |
| Voir par où une maison perd sa chaleur | **La maison** : la maison colorée selon ses pertes, avec murs, toiture, plancher, fenêtres, air et ponts thermiques classés |
| Savoir pourquoi le Bbio dépasse son plafond | **Le bilan** : les trois besoins, leurs poids, le plafond et le bilan de chaleur qui les explique |
| Tester une idée de conception | Choisissez plus d’isolant, une baie sud plus grande, une construction plus lourde ou une meilleure étanchéité. Les trois chiffres suivent aussitôt, avec l’écart par rapport à avant |
| Trouver ce qui aiderait le plus | **Que changer ?** essaie une dizaine de changements isolés sur votre maison et les classe selon l’effet mesuré |
| Voir comment un chiffre est calculé | Sélectionnez le Bbio, les DH ou le Cep pour le suivre jusqu’à la formule, ses termes et la référence légale |
| Vérifier votre intuition | Prédisez ce qui se passe quand on double la baie sud, puis lancez le calcul |
| Montrer un résultat | Enregistrez l’étude ou partagez-la par un lien |
| Trouver les heures qui comptent | **L’année** : les 8 760 heures en une image |
| Comprendre l’inconfort d’été | **L’été** : quelles heures comptent dans les DH, pour combien, et ce que cela ajoute au Cep |
| Comparer des systèmes de chauffage | **L’énergie** : panneaux électriques, pompes à chaleur, gaz, bois et photovoltaïque sur la même maison, de la chaleur utile à l’énergie primaire |
| Étudier la méthode elle-même | **L’heure**, au niveau Méthode : les trois nœuds thermiques, les équations avec les nombres de l’heure et les renvois aux pages de l’annexe III |

Vous ne savez pas par où commencer ? **Expériences** propose treize courtes expériences guidées, par exemple « Des volets : mieux l’été, pas gratuit l’hiver ».

## À qui il s’adresse

L’Atelier propose deux niveaux de lecture, que l’on peut changer à tout moment.

| Niveau | Pour | Vous voyez |
| --- | --- | --- |
| **Essentiel** | Architectes, maîtres d’ouvrage et étudiants qui abordent la RE2020 | Des images, des phrases simples et les trois chiffres. Chaque choix nommé affiche la valeur utilisée par le calcul, par exemple le U derrière « isolation renforcée » |
| **Méthode** | Concepteurs et thermiciens qui étudient Th-BCE 2020 | Le détail par élément, la vue de l’heure, les équations, les conductances, les résidus et les enregistrements horaires bruts |

Le [guide de l’Atelier](docs/studio.md) (en anglais) décrit chaque vue, les expériences, l’étude de votre propre maison en JSON et l’emploi de vos fichiers météo.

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
