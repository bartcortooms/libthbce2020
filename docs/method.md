# One hour in a three-node network

The model has one mass with daily heat capacity. Air and surface temperatures respond algebraically. The thermal state passed to the next hour is the **end** mass temperature. The average temperatures determine heat exchanged over the current hour.

## Source and boundary

Arrêté du 4 août 2021, Annexe III, Th-BCE 2020, §§5.21.1 and 5.21.3.2 specify an hourly model and exclude sequential and annual inertia in Th-B and Th-C. This experiment isolates §§5.21.3.11–12, equations 362–368, for one group with a common outdoor temperature and no intergroup transfer. Section 5.21.3.14 distinguishes “température de masse moyenne sur le pas de temps” from “température de masse à la fin du pas de temps”. Both are returned. The [response guide](response.md) extends this balance to a full response matrix and operative temperature.

Supply signed net powers in W at the air, surface and mass nodes. Positive adds heat. Any gain allocation, glazing loss correction (equation 361) and system split must already have been applied. No area normalization, solar model, weather processing or regulatory thermostat is implied.

### Reading equations 365–368 together

Equation 367 includes the outdoor surface term Hg_es × θ_es. In the retained Annexe III text, the corresponding term is absent from the forcing in equation 366. This implementation uses the three simultaneous balances with the common outdoor temperature as origin. This keeps the surface exchange in the heat balance and preserves equilibrium when all nodes equal a nonzero outdoor temperature. This is an explicit interpretation for this boundary. It makes no claim about the official engine or different equivalent exterior temperatures.

## Reconstruct the step

Write O for the outside temperature, P for the preceding endpoint mass temperature, and A, S, M for hourly means, all in °C. One kelvin of temperature difference is one Celsius degree. The conductances a, b, c connect air, surface and mass to outside respectively, d connects air to surface, and e connects surface to mass. All are in W/K. Internal links must be positive. Exterior links and capacity can be zero if the balance remains determined. The numerical domain is −50 to 100 °C.

Use capacity C in J/K, converting the method's kJ/K by multiplying by 1,000. D = C / 3,600 has units W/K. With heat inputs Qa, Qs and Qm in W, the lab displays the balances

```text
             0 = Qa + a(O − A) + d(S − A)
             0 = Qs + b(O − S) + d(A − S) + e(M − S)
    2D (M − P) = Qm + c(O − M) + e(S − M)
```

Eliminate the air and surface temperatures using equations 362–364. The centered mass equation 365 gives the endpoint N.

```text
r = d / (d + a)             U1 = r a
U2 = U1 + b                 t = e / (e + U2)
U3 = t U2                   K = U3 + c
F = Qm + t (Qs + r Qa)
N = P + (F + K (O − P)) / (D + K/2)
M = (N + P) / 2
```

For each of M and N, substitute that mass temperature X into equations 367–368.

```text
S = O + (e (X − O) + Qs + r Qa) / (e + U2)
A = S + (Qa + a (O − S)) / (d + a)
```

Net storage power is D(N − P). Internal exchanges cancel across the group. The trace residual is total input plus net outdoor exchange minus storage, using unrounded means.

## Independent worked example

Set O = 10 °C, P = 18 °C, C = 360,000 J/K and (a, b, c, d, e) = (20, 10, 10, 100, 100) W/K. Choose target means of 21, 20 and 19 °C.

| Node | Injected W | Outside W | Net internal W | Stored W |
| --- | ---: | ---: | ---: | ---: |
| Air | 320 | −220 | −100 | 0 |
| Surface | 100 | −100 | 0 | 0 |
| Mass | 190 | −90 | +100 | 200 |

The 200 Wh stored raises the mass by 2 K, so it ends at 20 °C. Substituting 20 °C in the last two equations gives end surface 20 + 15/19 °C and air 21 + 25/38 °C. The test starts from the three injected powers and recovers these temperatures.

## Teaching assumptions

The two-day experiment starts at 19 °C mass temperature. The building has 12 MJ/K of adjustable heat capacity. Its synthetic outdoor temperature varies from 2 to 14 °C each day. Day one has a 3.4 kW solar amplitude and day two 1.4 kW. Illustrative net solar power goes 40% to surface and 60% to mass. Other gains enter air. The heater compares free evolution with a 1 kW air injection from the same state and interpolates or extrapolates the linear response to the selected mean air setpoint. It cannot cool. These are explicit choices in [house.js](../examples/house.js).

Compare the worked balance above with the end temperatures in a saved hour. The two-day exercise isolates the effect of thermal mass. The [annual replay](replay.md) uses actual group conductances and gains from a Th-B study.
