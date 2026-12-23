from samples import pick


def year(heat, cold, light):
    return {name: [str(x) for x in values] for name, values in [('B_Ch_mois', heat), ('B_Fr_mois', cold), ('B_Ecl_mois', light)]}


def draw(rng):
    warm = [4 <= n <= 8 for n in range(12)]
    return year([0 if w else pick(rng, 0, 12) for w in warm], [pick(rng, 0, 6) if w else 0 for w in warm], [pick(rng, 0, 0.5, 2) for _ in warm])


HEAT = [9, 7, 4.5, 1.5, 0, 0, 0, 0, 0, 2, 5.5, 8.5]
COLD = [0, 0, 0, 0, 0, 1, 3, 2.5, 0.5, 0, 0, 0]
LIGHT = [0.16, 0.12, 0.11, 0.09, 0.08, 0.07, 0.07, 0.08, 0.1, 0.12, 0.15, 0.17]
NONE = [0] * 12

# Cases chosen for a reason. The name says which.
NAMED = {
    'a-year-of-a-house': year(HEAT, COLD, LIGHT),
    'only-heat-in-january': year([1, *NONE[1:]], NONE, NONE),
    'only-cold-in-july': year(NONE, [*NONE[:6], 1, *NONE[7:]], NONE),
    'only-light-in-december': year(NONE, NONE, [*NONE[1:], 1]),
    'heat-and-cold-in-may': year([*NONE[:4], 0.5, *NONE[5:]], [*NONE[:4], 0.3, *NONE[5:]], NONE),
    'nothing-needed': year(NONE, NONE, NONE),
    'refused-eleven-months': year(HEAT[:11], COLD[:11], LIGHT[:11]),
    'refused-cooling-as-a-negative-number': year(HEAT, [-x for x in COLD], LIGHT),
}
