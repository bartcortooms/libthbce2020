# Open a study exported by an RE2020 tool

French RE2020 software exports a study as an RSEE file (*récapitulatif standardisé d'étude énergétique et environnementale*), in XML. `importRsee` reads one building from such a file (a house, a row described together, flats or [offices](rsee/import.md#offices)) and returns a [`BioclimaticDeclaration`](api.md) for the Th-B calculation, with a report of what it kept, approximated and left out, and a statement of what a comparison with the file's results can show. It also returns the results the tool wrote in the file, so that both can be shown side by side.

`importRsee` covers the envelope only, so its result is Bbio and the heating, cooling and lighting needs. [`importRseeSummer`](rsee/dh-cep.md#import-what-summer-comfort-depends-on) adds what DH depends on, and [`importRseeEnergy`](rsee/dh-cep.md#import-the-installation-for-cep) the installation of one kind of house, for its Cep and Cep,nr.

## Where each subject is

This guide has a page for each subject.

| Subject | Page |
| --- | --- |
| <a id="what-the-file-holds"></a>What the file holds | [Import the envelope of a study, for Bbio](rsee/import.md#what-the-file-holds) |
| <a id="import-a-house"></a>Import a house | [Import the envelope of a study, for Bbio](rsee/import.md#import-a-house) |
| <a id="offices"></a>Offices | [Import the envelope of a study, for Bbio](rsee/import.md#offices) |
| <a id="several-groups-in-one-zone"></a>Several groups in one zone | [Import the envelope of a study, for Bbio](rsee/import.md#several-groups-in-one-zone) |
| <a id="two-zones-of-flats"></a>Two zones of flats | [Import the envelope of a study, for Bbio](rsee/import.md#two-zones-of-flats) |
| <a id="several-buildings-on-one-plant"></a>Several buildings on one plant | [Import the envelope of a study, for Bbio](rsee/import.md#several-buildings-on-one-plant) |
| <a id="what-is-kept"></a>What is kept | [Import the envelope of a study, for Bbio](rsee/import.md#what-is-kept) |
| <a id="what-the-report-guarantees"></a>What the report guarantees | [Import the envelope of a study, for Bbio](rsee/import.md#what-the-report-guarantees) |
| <a id="effect-of-each-line"></a>Effect of each line | [Import the envelope of a study, for Bbio](rsee/import.md#effect-of-each-line) |
| <a id="the-verdict"></a>The verdict | [Import the envelope of a study, for Bbio](rsee/import.md#the-verdict) |
| <a id="automatic-shutters"></a>Automatic shutters | [Import what DH and Cep need](rsee/dh-cep.md#automatic-shutters) |
| <a id="import-what-summer-comfort-depends-on"></a>Import what summer comfort depends on | [Import what DH and Cep need](rsee/dh-cep.md#import-what-summer-comfort-depends-on) |
| <a id="import-the-installation-for-cep"></a>Import the installation, for Cep | [Import what DH and Cep need](rsee/dh-cep.md#import-the-installation-for-cep) |
| <a id="in-the-atelier"></a>In the Atelier | [A study in the Atelier](rsee/atelier.md#in-the-atelier) |
| <a id="write-a-house-as-an-rsee"></a>Write a house as an RSEE | [Write a study file](rsee/export.md#write-a-house-as-an-rsee) |
| <a id="comparing-with-the-results-in-a-file"></a>Comparing with the results in a file | [Our results beside those of a study](rsee/compare.md#comparing-with-the-results-in-a-file) |
| <a id="what-differs-in-words"></a>What differs, in words | [Our results beside those of a study](rsee/compare.md#what-differs-in-words) |
| <a id="rows-of-houses"></a>Rows of houses | [Our results beside those of a study](rsee/compare.md#rows-of-houses) |
| <a id="houses-from-two-public-tender-dossiers"></a>Houses from two public tender dossiers | [Our results beside those of a study](rsee/compare.md#houses-from-two-public-tender-dossiers) |
