# State of each component

Edition read: Annexe III consolidated to 19 March 2026, SHA-256 `13c1aad3…`.

| Component | Equations | Read blind | Reviewed | Planted errors missed | Implemented blind | Library |
| --- | --- | --- | --- | --- | --- | --- |
| [group-heat-balance](components/group-heat-balance.yaml) | 361–371 | Two readers | Yes, then corrected | 3 of 1,263 | Rust and Python, agree | Agrees |

*Planted errors* are single small changes to a formula or number that change a result. Errors of meaning are harder. See the [journal](JOURNAL.md).
