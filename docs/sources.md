# The official texts behind the calculation

This page lists the texts the library rests on, what each governs, which edition applies and where to read it. The texts are not copied into this repository. Section, equation and table numbers in the [reading guide](decisions.md) and the code refer to these documents.

## How the links were checked

On 21 December 2026 every link to the ministry's RE2020 site below returned the document. Légifrance refuses automated requests, so its links could not be checked that way:

- **†** marks a Légifrance address copied from the ministry's [index of consolidated texts](https://rt-re-batiment.developpement-durable.gouv.fr/textes-en-version-consolidee-a617.html), which was itself checked.
- **‡** marks a Légifrance address that is **unverified**. Open it and compare the title before relying on it.

The ministry states that its consolidated documents are documentation. The texts published in the Journal officiel remain the authority.

## The order of 4 August 2021 and its annexes

**Arrêté du 4 août 2021** relatif aux exigences de performance énergétique et environnementale des constructions de bâtiments en France métropolitaine et portant approbation de la méthode de calcul prévue à l'article R. 172-6 du code de la construction et de l'habitation. NOR LOGL2107359A, Journal officiel of 15 August 2021. [Légifrance ‡](https://www.legifrance.gouv.fr/eli/arrete/2021/8/4/LOGL2107359A/jo/texte).

| Text | What it governs here | Edition used | Read it |
| --- | --- | --- | --- |
| Annexe II · Règles générales pour le calcul de la performance énergétique et environnementale | The Bbio formula and its weights (§5.2.1, Eq. 126), the conversion of imported final energy into Cep and Cep,nr (§5.2.2, Eqs. 127–128, Table 11) | Ministry consolidation | [Ministry PDF](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeii_arrete_4_aout_2021.pdf) |
| Annexe III · Méthode de calcul Th-BCE 2020 | The hourly method: weather, scenarios, envelope, ventilation, lighting, emitters, generators, hot water, and the Th-B, Th-C and Th-D outputs. Almost every calculation in `src/method` cites it | Ministry consolidation of 1,854 pages whose legend lists changes through 19 March 2026. SHA-256 `13c1aad3b103a67217aebdbe420a4072a328fac3274331f9565761b402b35eb5` | [Ministry PDF](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiii_arrete_4_aout_2021_complet_compresse.pdf) |
| Annexe III · conventional scenarios | Occupancy, setpoints and hot-water draw by use, as a workbook | Workbook dated 29 April 2026 | [Ministry workbook](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/xlsx/2026-04-29_scenarios_conventionnels.xlsx) |
| Annexe IV · Règles Th-Bat 2020 | Thermal inputs of the envelope: slab on ground, unheated attic, assembled U-values, thermal bridges | Filings from 1 May 2026 use the rules dated 29 April 2026. Earlier filings use the annex as it stood before the order of 19 March 2026 replaced it. See [editions](editions.md) | [Annexe IV, ministry PDF](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/annexeiv_arrete_4_aout_2021_new.pdf) and [complete Th-Bat rules](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/2026-04-29_regles_th-bat.pdf). No ministry link was found for the earlier annex: read it in the Journal officiel text |

The other annexes of the order are not used by any calculation in this library.

### Orders that amended it

| Order | Effect on this library | Read it |
| --- | --- | --- |
| 6 April 2022 | Corrections to the method, including the replacement of Annexe III §6.2 on ventilation terminals and ducts | [Légifrance ‡](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000045571217) |
| 22 December 2022 | Amendments to Annexes II and III | [Légifrance ‡](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000046829490) |
| 1 February 2023 | Amendments outside the house calculation | [Légifrance ‡](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000047358526) |
| 14 August 2024 | Light recreational accommodation. No effect on the house calculation | [Légifrance ‡](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000050145618) |
| 19 March 2026 | Replaces Annexe IV and amends Annexes II and III, in force on 1 May 2026 | [Légifrance †](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053975637) |
| 4 November 2026 | Amends Annexe III for digital radiators only (sheet 16.14), in force since 16 November 2026. It changes no formula. Not in the ministry's PDF of 23 December 2026, see [the edition](../spec/STATUS.md#the-edition). The library has these radiators since 0.15.0 ([AMB-332 to AMB-335](interpretations/emitters.md)) | [Légifrance ‡](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055088913) |

The page and equation numbers in this repository follow the consolidated Annexe III PDF above. An older print of the annex can number late equations and tables differently.

## The ceilings: annex to article R. 172-4

The annex to article R. 172-4 of the Code de la construction et de l'habitation fixes the maxima for Bbio, Cep, Cep,nr, Ic énergie and DH and their modulations. The filing date of the permit selects the edition. The library computes ceilings for a single-family house and for flats filed from 1 January 2022. [Editions](editions.md) gives the selection rule and a worked difference between two editions.

| Permit filed | Chapters I to III | Read it |
| --- | --- | --- |
| Until 31 December 2024 | As created by décret 2021-1004 and amended by décret 2022-305 | [Ministry PDF](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/chapitre1a3_annexe_r172-4_avant-retex2024.pdf) |
| 1 January 2025 to 30 April 2026 | After décret 2024-1258 | [Ministry PDF](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/chapitre1a3_annexe_r172-4_post-retex2024.pdf) |
| 1 May to 30 June 2026 | After décret 2026-16 | [Ministry PDF](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/chapitre1a3_annexe_r172-4_post-gtm2.pdf) |
| From 1 July 2026 | After décret 2026-200, which adds the ceiling-height modulation | [Ministry PDF](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/chapitre1a3_annexe_r172-4_post-rivaton-i.pdf) |

Chapter IV (climate zone by département) and Chapter V (noise exposure and the category of external constraints) are read on Légifrance: [annex outside Chapters I to III †](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000045292850).

| Decree | Read it |
| --- | --- |
| Décret n° 2021-1004 du 29 juillet 2021 | [Légifrance ‡](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000043877196) |
| Décret n° 2022-305 du 1er mars 2022 | No address recorded |
| Décret n° 2024-1258 du 30 décembre 2024 | [Légifrance †](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000050873122) |
| Décret n° 2026-16 du 15 janvier 2026 | [Légifrance †](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053378848) |
| Décret n° 2026-200 du 18 mars 2026 | [Légifrance †](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000053703809) |

## Ventilation hygiene orders

Annexe III §6.2 takes the regulatory hygiene airflow of a dwelling as an input and does not tabulate it.

| Text | Use here | Read it |
| --- | --- | --- |
| Arrêté du 24 mars 1982 relatif à l'aération des logements, as amended on 28 October 1983 | Articles 3 and 4 give the extract airflows by number of main rooms. The [conventional flow](interpretations/heat-balance.md) of residential Bbio is built from them | [Légifrance ‡](https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000862344) |
| Avis Technique 14.5/17-2266_V12, « BAHIA solution individuelle » | An evaluation of one humidity-controlled system. Tables 21, 31a and 31b give the [layouts of the list](ventilation.md#layouts-in-the-list) | SHA-256 `e1f60795f1c9128fc0f89baa4873f792fd5c683c980ba52d2b85544e532ba967`, 61 pages. Not distributed here |
| Arrêté du 26 juillet 1982 relatif à l'aération des foyers | Not used. The library has no hostel use | [Légifrance ‡](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000000467844) |

## Official FAQ

The ministry publishes numbered answers. The [FAQ contents page](https://rt-re-batiment.developpement-durable.gouv.fr/mode-d-emploi-sommaire-a793.html) lists them. An answer clarifies the texts and does not replace them. The code cites these:

| Answer | Use here |
| --- | --- |
| [FAQ RE2020 006](https://rt-re-batiment.developpement-durable.gouv.fr/faq-re2020-006-quels-debits-d-air-doit-on-retenir-a593.html) | Residential Bbio uses the regulatory hygiene airflow weighted with 14 hours per week at the high rate, whatever system is installed |
| [FAQ RE2020 014](https://rt-re-batiment.developpement-durable.gouv.fr/faq-re2020-014-comment-traiter-un-projet-dont-a600.html) | How rooms decide the category of external constraints of a part |
| [FAQ RE2020 018](https://rt-re-batiment.developpement-durable.gouv.fr/faq-re2020-018-comment-est-defini-un-logement-a623.html) | When a dwelling counts as through-ventilated |
| [FAQ RE2020 141](https://rt-re-batiment.developpement-durable.gouv.fr/faq-re2020-141-comment-calculer-la-surface-a811.html) and [153](https://rt-re-batiment.developpement-durable.gouv.fr/faq-re2020-153-pourquoi-les-surfaces-de-plancher-a823.html) | The envelope area used with the air permeability Q4Pa-surf |

[Editions](editions.md) also cites FAQ RE2020 212 on the application date of décret 2024-1258. On 21 December 2026 its address returned an error and the contents page did not list it.

## Official guide

The [RE2020 guide](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/2026-09-11_guide-re2020-cerema.pdf) by Cerema and the ministry, edition of 11 September 2026, explains the regulation and its indicators. See the [announcement](https://rt-re-batiment.developpement-durable.gouv.fr/re2020-guide-cerema-mise-a-jour-du-17-septembre-a1245.html). No calculation in this library relies on it. It is useful background and settles none of the [interpretation choices](decisions.md#how-to-read-the-annotations).

## Preparatory report

The [report of expert group GE7](https://rt-re-batiment.developpement-durable.gouv.fr/IMG/pdf/ge7_correction_et_mise_a_jour_de_la_methode_de_calcul_energetique_rapport_final.pdf), version 4 of 11 March 2019, lists unclear points of Th-BCE 2012 and proposes changes for the RE2020. It is older than the method and holds proposals only, so it can show what was intended, never what the rule is. The [specification](../spec/README.md) cites it in that way.

## Weather

The conventional years are described on the [ministry's weather page](https://rt-re-batiment.developpement-durable.gouv.fr/documents-complementaires-a706.html). They are not part of this repository. See [weather preparation](climate.md).
