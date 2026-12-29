# Atelier Th-BCE

Français · **[English](README.md)**

Comprendre comment la RE2020 juge une maison. Ce projet calcule une maison heure par heure, sur une année, avec la méthode Th-BCE 2020, et montre d’où vient chaque résultat.

[![L’Atelier à l’arrivée : le Bbio, le DH et le Cep sous leurs plafonds, la chaleur d’une année à travers la maison dessinée, et les 8 760 heures de l’année en dessous](docs/images/atelier-fr.png)](https://bartcortooms.github.io/libthbce2020/)

**C’est un outil d’étude indépendant.** Il n’est pas officiel, présente des [écarts connus avec les résultats officiels](docs/official-results.fr.md) et ne peut pas attester la conformité d’un projet. Il ne traite ni le carbone sur le cycle de vie, ni la préparation d’un dossier réglementaire.

Trois entrées, selon ce que vous cherchez :

- [Comprendre une maison](#comprendre-une-maison), dans le navigateur
- [Utiliser la bibliothèque](#utiliser-la-bibliothèque) dans votre propre programme
- [Vérifier les calculs](#vérifier-les-calculs), face au texte officiel et à de vraies études

La [liste de tous les documents](docs/README.md), par sujet, est en anglais, comme la plupart d’entre eux.

## Comprendre une maison

**[Ouvrir l’Atelier en ligne](https://bartcortooms.github.io/libthbce2020/)**. Il fonctionne dans le navigateur, en français ou en anglais, sans installation ni compte. Vos saisies et vos fichiers météo restent sur votre appareil.

Il s’adresse à toute personne qui veut comprendre les trois chiffres d’une étude RE2020 : vous faites construire, vous achetez, vous êtes étudiant ou architecte.

- **Bbio, besoin du bâti :** par où la chaleur entre dans la maison et par où elle en sort.
- **DH, inconfort d’été :** quelles heures comptent comme trop chaudes, et pour combien.
- **Cep, énergie consommée :** ce que chaque système de chauffage achète, et ce qui devient chaleur.

Vous ne savez pas par où commencer ? Ouvrez le premier réglage de la liste et essayez son meilleur choix. La page montre le chiffre avant et après, et explique l’écart. **Le calcul**, au-dessus de l’image, donne la formule, ses termes et la référence légale.

La maison affichée à l’arrivée est une maison neuve courante, pas une maison réelle. Sa météo est une année type ouverte pour sa zone climatique, pas le fichier réglementaire.

Le [guide de l’Atelier](docs/studio.md) (en anglais) décrit les images et les réglages, et explique comment décrire votre maison ou employer vos fichiers météo.

## Utiliser la bibliothèque

`libthbce2020` est une bibliothèque TypeScript sans dépendance d’exécution. Elle fonctionne dans Node.js 26 ou plus récent et dans un navigateur. Elle n’est pas sur npm : installez l’archive d’une [version publiée](https://github.com/bartcortooms/libthbce2020/releases).

```sh
npm install https://github.com/bartcortooms/libthbce2020/releases/download/v0.14.0/libthbce2020-0.14.0.tgz
```

Cet exemple s’exécute comme module ES :

```js
import { compile, exampleHouse, simulate, siteOf, teachingClimate } from 'libthbce2020'

const house = exampleHouse('electric')
const model = compile(house, teachingClimate(siteOf(house)))
const { bbio } = await simulate(model, { indicators: ['bbio'] })

if (bbio?.status === 'computed') console.log(bbio.value.toFixed(2), bbio.unit) // 109.66 points
```

La maison et sa météo sont inventées. Le résultat sert seulement à vérifier que la bibliothèque fonctionne.

Ces documents sont en anglais :

- [De la déclaration à l’étude annuelle](docs/api.md) : les fonctions publiques, les rapports et des exemples plus longs
- [Ce que la bibliothèque couvre](docs/README.md#what-the-library-covers)
- [La ligne de commande](docs/command-line.md) : les mêmes calculs sans écrire de code
- [Un calcul plus rapide du Bbio, du DH et du Cep](docs/fast.md), encore expérimental, pour comparer de nombreuses variantes
- [La météo d’une étude](docs/climate.md) : apportez vos propres fichiers pour les années conventionnelles
- [Les versions](docs/releases.md) et le [journal des changements](CHANGELOG.md) : ce que chaque version change dans les résultats
- [Travailler sur le projet](docs/develop.md) : construire l’Atelier chez vous et lancer les contrôles

## Vérifier les calculs

La référence est la méthode publiée : l’[annexe III · Méthode de calcul Th-BCE 2020 (PDF du ministère)](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf) de l’[arrêté du 4 août 2021](https://www.legifrance.gouv.fr/eli/arrete/2021/8/4/LOGL2107359A/jo/texte).

En français :

- [Ce que donne la comparaison](docs/official-results.fr.md#ce-que-donne-la-comparaison) avec les fichiers de vraies études, selon le texte puis avec les règles que les résultats officiels semblent suivre. Une partie de ces études a servi à trouver ces règles
- [Là où les résultats officiels s’écartent du texte](docs/official-results.fr.md), en commençant par ce que nous ne comprenons pas encore
- [Erreurs dans le texte officiel](docs/errors-in-the-text.fr.md) : les plus importantes, avec leur page et ce que nous calculons à la place

En anglais :

- [Ce que les chiffres établissent](docs/validation.md) : les tests, les prédictions faites avant de lire un résultat et les écarts connus
- [Lire la méthode à côté du code](docs/decisions.md) : d’une équation au calcul, et nos choix là où le texte n’est pas clair
- [Les textes officiels](docs/sources.md) et leurs éditions
- [La spécification](spec/README.md) : la méthode en petites parties, avec les formules, les pages, les doutes et des cas de test. Elle est écrite d’après le seul texte officiel et n’appartient à aucun programme

Si vous trouvez une erreur, [signalez-la](https://github.com/bartcortooms/libthbce2020/issues).

## Licence

[MIT](LICENSE) © 2025–2026 Bart Cortooms, pour le logiciel et ses exemples. Les polices Figtree, Bricolage Grotesque et Source Serif 4 conservent leurs [licences SIL Open Font](examples/studio/fonts). La météo conventionnelle et les dossiers d’appels d’offres ne sont ni couverts par cette licence, ni distribués.
