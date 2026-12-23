# State of each component

Edition read: the official PDF of Annexe III, consolidated to 19 March 2026, SHA-256 `13c1aad3…`. On 23 December 2026 it was byte for byte the file on the ministry's site. Every formula was read from images of its pages.

**It is not the whole law.** The [order of 4 November 2026](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000055088913) amends Annexe III too, and the ministry's PDF does not contain it yet. According to its title and the trade press it concerns digital radiators, in part 16. We have not read its text, so we cannot confirm that the components below are unaffected.

| Component | Equations | Read blind | Reviewed | Planted errors missed | Implemented blind | Library |
| --- | --- | --- | --- | --- | --- | --- |
| [group-heat-balance](components/group-heat-balance.yaml) | 361–371 | Two readers | Yes, then corrected | 3 of 1,253 | Rust and Python, agree | Agrees |

*Planted errors* are single small changes to a formula or number that change a result. Errors of meaning are harder. See the [journal](JOURNAL.md).
