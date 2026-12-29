# A proof of the hourly heat balance and the need

The fast engine finds the temperatures of a room for every hour with a few lines of algebra: `hour_balance` in [room.rs](../engine/src/room.rs). `need` then finds the heat or cold that the room asks for. This folder has a mathematical proof that this algebra solves the heat balance of the [specification](../../spec/components/group-heat-balance.yaml), and that the need is [the one of the specification](../../spec/components/heating-and-cooling-need.yaml). A program called [Lean](https://lean-lang.org) checks every step of it. A test tries some houses. A proof holds for all of them.

It is a trial on two small parts. It says nothing about whether the specification reads the official text rightly.

## What is proved

[HeatBalance.lean](HeatBalance.lean) has the balances of the specification, a copy of the calculation of the engine with the same names, and the proofs. For every room and hour that the specification allows and whose room the engine accepts:

| In words | Theorem |
| --- | --- |
| The temperatures of the engine satisfy the balances of the air, the surface point and the mass | `engine_solves_balances` |
| No other temperatures do, so the engine and the specification give the same | `engine_is_the_only_solution`, `engine_eq_spec`, `spec_solves_balances` |
| The radiant and operative temperatures are the same too | `engine_radiant_and_operative` |
| The engine never divides by zero | `no_division_by_zero` |
| Heat in = heat stored + heat lost, over the hour, with the chosen readings | `energy` |

And for an ordinary room (no negative conductance, some heat capacity, walls that conduct less than the rooms can give them):

| In words | Theorem |
| --- | --- |
| The specification allows it and the engine does not refuse it | `physical_domain`, `engine_accepts` |
| More heating never gives a lower temperature | `more_heating_never_colder` |
| The heating need divides by a number above zero: what 1 W changes at the thermostat | `per_watt_positive` |

And for the need, in every hour in which 1 W warms what the thermostats see (`per_watt` above zero, a condition of the specification that ordinary rooms meet):

| In words | Theorem |
| --- | --- |
| The needs, the power given and what is asked of the emitters are those of the specification | `need_eq_spec` |
| The need for heat is the smallest power, zero or more, with which the thermostat is at its setpoint or above | `heating_need_is_smallest` |
| It is zero exactly when the room is warm enough without heating. Otherwise it brings the thermostat exactly to the setpoint | `heating_need_zero_iff` |
| The same for cold, in a room with cooling that does not call for heat. In all others the need for cold is zero | `cooling_need_is_smallest` |
| The emitters give this need in a season that permits it and nothing otherwise, and never heat and cold in one hour | `given_power` |

The method has no largest power here, so neither has the proof.

These theorems are for the chosen option, in which the thermostat sees the mean of the hour. With the option `start` of `moment-that-the-thermostat-sees` it looks at the end of the hour before:

| In words | Theorem |
| --- | --- |
| Also then the needs, the power given and what is asked of the emitters are those of the specification, for every hour before | `need_at_start_eq_spec` |

`more_heating_never_colder` and `per_watt_positive` need one more condition: heavy surface and windows leave room for the radiant heat of the emitters (`Roomy`). It holds if both fit in the room together and the windows conduct at most 9.1 W/(m²·K). Without it, heating the air can lower the radiant temperature of Eq. 369. The file has an example, with windows that lose 30 W/K per m² of floor. Neither the specification nor the engine refuses such a room.

The options of the readings that the engine knows are covered for the sun on the light walls and for the radiant heat of the emitters. `energy`, `more_heating_never_colder` and `per_watt_positive` are for the chosen options. The moment that the thermostat sees is covered by `need_eq_spec` and `need_at_start_eq_spec`. For the operative temperature only the chosen option is covered.

## What is not proved

- **That the copy is the program.** Lean does not read Rust. The function was copied by hand, and a mistake in the copy would not show in the proof. This is the weakest point. The tests below make it smaller, but do not remove it.
- **Rounding.** The proof is about exact fractions. The engine calculates with about 16 digits, so its balance closes almost and not exactly. In the 200 cases below the difference is about 10⁻¹⁴ of the value at most. That is a measurement and no guarantee. A room at the edge of the conditions could do worse, such as walls that conduct almost as much as the rooms can give them.
- **What comes in.** The entering air (`Entering`), the windows, the walls and the gains are given. So are the setpoints with the restart, the permission of the season and the sum over the emitters of what each is asked for. Nothing is said of the seasons or the ventilation.
- **How far the option `start` brings the room.** That option can ask for power when the mean of the hour needs none, and then gives none. So the theorems on the smallest power are for the chosen option only.
- **Hours that the specification refuses.** The engine does not check all its conditions. If windows conduct nothing and still pass heat of the sun or the sky, it counts that heat. If walls do, it leaves the heat out. The specification refuses both. The other way round, the engine refuses walls that conduct more than the rooms can give them, and the specification does not.

## What keeps the copy honest

[proof.rs](../engine/tests/proof.rs) runs with the other tests of the engine (`cargo test --release` in `fast/engine`):

1. **The same results.** Lean calculated its copy for 200 random rooms and wrote [cases.txt](cases.txt). The engine must give the same to 10⁻¹², and a need to 10⁻⁹ W or 10⁻¹² of its size.
2. **The same text.** The test has a fingerprint of each function and constant that was copied. A change in one of them fails, so that somebody looks here. Comments and layout do not count.
3. **The same specification.** It also fails when one of the four components gets another version.

## When such a test fails

1. Make the same change in `HeatBalance.lean`: in `Engine` for the program, in `Spec` for the specification.
2. Run Lean 4.37.1, in this folder. It needs no other library and takes some seconds:

   ```sh
   lean -M 2000 --run HeatBalance.lean cases.txt
   ```

   It says `The proofs hold` and writes the cases, or it shows which proof fails. Then the two texts may differ, or the proof only needs other steps.
3. Write the new fingerprint or version, which the test prints, in `proof.rs`. Do this last.

Nothing runs Lean by itself. So **run it after every change of `HeatBalance.lean`**, and commit both files.

The file also checks what the proofs rest on: the three axioms of Lean itself (`propext`, `Classical.choice`, `Quot.sound`). A proof that somebody left open makes it fail.
