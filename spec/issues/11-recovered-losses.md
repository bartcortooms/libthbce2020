# Problems in the official text: Losses and electricity recovered as heat

Sheets: 11.1. [Errors](#errors): 1, [Contradictions](#contradictions): 7, [Gaps](#gaps): 2, [Unclear wording](#unclear-wording): 4.

[All chapters](../ISSUES.md), with what the kinds mean and how far to trust this list. Written by `tools/issues.py`: change the component, not this file.

## Errors

### Over which equipment do the second sum of Eq. 2359 and the first sum of Eq. 2361 run?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `indexes-of-the-sums` · Eq. 2359, p. 1338, and Eq. 2361, p. 1339

- `as-the-terms` **(chosen)**: Over the decentralised water heaters, and over the shared hot water networks. These are the indexes of the terms.
- `as-under-the-sums`: Over the tanks, and over the shared heating networks, as printed under the sums. Pass 0 for a water heater without a tank and for the pump of a hot water network that has no heating network with its number.

In 2012: The same indexes (Eq. 1756, p. 1125, and Eq. 1758, p. 1126).

Status: No official answer known.

## Contradictions

### Does the electricity used by a boiler or another heater itself, for its fan or controls, count as heat for the group?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `auxiliaries-of-the-heaters` · The last sentence of §11.1.1, p. 1334, against Table 324, p. 1335

- `included` **(chosen)**: Yes, as far as the sheet of the heater includes it. Pass phi_vc_tot and phi_dec_vc_gnr as they come from there.
- `left-out`: No. Take it off phi_vc_tot and phi_dec_vc_gnr before passing them.

In 2012: The same sentence (p. 1121), the same descriptions (p. 1122) and the same unused quantity (p. 1124).

Status: No official answer known.

### Is the heat recovered an energy or a power?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `energy-or-power` · Table 324, p. 1336, against Table 52, p. 308

- `energy-of-the-hour` **(chosen)**: An energy in Wh, as Table 324 prints. Divide it by the length of the hour to get the power that group-gains takes.
- `average-power`: A power in W, as Table 52 prints. The numbers are the same. The time step is one hour, so an energy in Wh and an average power in W are the same number.

In 2012: The same print, Wh in the table of names (p. 1123).

Status: Units. It changes no result with a time step of one hour.

### Which areas give the share of a group in a shared hot water network?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `area-share-of-hot-water-networks` · Eqs. 1737 and 1738, pp. 1078 and 1079, with pp. 1033, 1039 and 1076, against pp. 1335 and 1338

- `served-by-hot-water` **(chosen)**: The areas that the hot water emitters on that network serve, in this group and in all groups.
- `whole-groups`: The whole floor areas of the groups.

Status: No official answer known.

### Does the heat lost by the central tank of a CESCAI, a solar installation with a central tank and heaters per dwelling, warm the groups?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `central-tank-of-a-cescai` · The words on p. 1213 against Eqs. 2112 and 2113, p. 1213

- `with-the-generation` **(chosen)**: Yes. Add the heat of Eq. 2113 to phi_vc_tot.
- `left-out`: No. Pass only the heat of the solar pipes, as Eq. 2112 prints.

In 2012: The same words and equations (Eqs. 1710 and 1711, p. 1097).

Status: No official answer known.

### Which areas give the share of a group in a shared heating or cooling network?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `area-share-of-heating-networks` · Eqs. 890 to 892, p. 593, with pp. 591 and 1039, against pp. 592, 1335 and 1338

- `served-area` **(chosen)**: The area that the network serves in the group, over all that it serves, apart for heating and for cooling.
- `whole-groups`: The floor area of the group, over that of all groups on the network.

In 2012: The same equations (Eqs. 953 and 954, p. 577), the same words (pp. 574, 575 and 1125) and the group in the table of this sheet (p. 1122).

Status: No official answer known.

### How does a group count that a generation supplies for one service only, such as hot water?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `area-share-of-a-generation` · Table 324, p. 1335, and p. 1173

- `in-full` **(chosen)**: With its whole floor area, once, whatever the number of services.
- `by-service`: Each service has its own share, with the groups that it supplies. The text does not say how to divide the heat of the generation among the services.

In 2012: The same words in the table of this sheet (p. 1122).

Status: Page 666 has one ratio for all services, and p. 1173 defines the same symbol for hot water only. No official answer known.

### Does the heat that direct geocooling exchanges with the rooms enter here, and is a share of it taken?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `direct-geocooling` · The words on p. 986 against Eqs. 2355 to 2363, pp. 1338–1339

- `in-full` **(chosen)**: Yes, in full, as a term of its own.
- `left-out`: No, as the equations of this sheet print.

Status: The words of p. 986. This sheet does not repeat them.

## Gaps

### Do the losses of the systems also warm the group in Th-D, the calculation of the summer indicator?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `in-which-calculations` · §11.1, pp. 1333–1339, with §8.32.3.1, p. 993, and Figure 14, p. 101

- `th-c-and-th-d` **(chosen)**: Yes, as in Th-C. Run this component in both.
- `th-c-only`: No. Pass 0 for phi_recup_conv and phi_recup_rad in Th-D.
- `fans-only-in-th-d`: In Th-D only the heat of ceiling fans counts. Pass phi_th_BA_vc, and nothing for all other equipment.

In 2012: The sheet names no calculation either (p. 1121), and its first equation has no term for ceiling fans (Eq. 1752, p. 1125).

Status: No official answer known.

### How much of the heat of direct geocooling goes to the air?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `geocooling-to-the-air` · Eq. 1632, p. 986, with p. 1339

- `fan-in-full` **(chosen)**: All of the local fan and half of the pipes.
- `half-of-everything`: Half of the total, fan included.

Status: No official answer known.

## Unclear wording

### Do the pipes and pumps that supply air handling units warm the group?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `networks-of-air-handling-units` · §11.1.3.2, p. 1338, with Eq. 944, p. 616, and Table 105, p. 621

- `as-shared-networks` **(chosen)**: Yes. Pass each of them as one more element of dp. Rat_surf_dp is its ratio for the group (Eq. 944), phi_pertes_vc_dp its loss and phi_aux_vc_dp the heat of its pump, printed φpertes_vc and φaux_vc in Table 105. If it both heats and cools, do so for each.
- `left-out`: No. This sheet has no term for them.

In 2012: This sheet has no term for them either (pp. 1122–1126).

Status: Pages 568 and 616 settle it together.

### What is the term of Eq. 2364 that the right margin cuts off?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `term-cut-off-in-print` · Eq. 2364, p. 1339

- `shared-hot-water-pumps` **(chosen)**: The heat of the pumps of shared hot water networks, phi_aux_dintgr_e_recup.
- `nothing`: No term. By Eq. 2365 the heat of these pumps is then wholly radiant.

In 2012: The equation is printed in full, with this term (Eq. 1761, p. 1126).

Status: The previous official text prints the chosen term.

### Where does the heat lost by the pipes of a solar installation enter?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `solar-pipes` · The list on p. 1334 and the figure on p. 1035 against Eqs. 2355 to 2362

- `with-the-generation` **(chosen)**: In phi_vc_tot. No further term is needed.
- `separate-term`: In a term of its own, which the sheet forgot. Pass it as one more element of phi_vc_tot. Its share is not stated.

In 2012: The list is the same (p. 1121), and so is the sentence on the sum (p. 1002).

Status: Pages 1170 and 1196 settle it.

### Do cooling pipes and cold equipment cool the group or warm it?

[Heat from pipes, tanks, pumps and fans that warms a group](../components/recovered-losses.yaml), `sign-of-cooling-pipes` · Eqs. 2356 and 2360, p. 1338, with Eq. 882, p. 587, and Eq. 931, p. 609

- `negative` **(chosen)**: They cool it. Pass the negative number that sheets 8.8 and 8.10 give, and a negative one for the cold that a generation or geocooling loses to the rooms.
- `positive-amount`: They warm it like heating pipes. Pass the number without its sign.

Status: Eqs. 882 and 931 settle it: these losses are at most 0.
