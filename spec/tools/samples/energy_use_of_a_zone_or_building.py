USES, KINDS = ['ch', 'fr', 'ecs'], ['gaz', 'fioul', 'charbon', 'bois', 'elec', 'reseau']


def texts(values):
    return [str(v) for v in values]


def building(amounts=(), groups=((0, 0, 0),), systems=(), dp_e=(), dp=(), ds=(), dcta=(), zones=()):
    """amounts: use, kind of energy and Wh. groups: light, local fans, ceiling fans. zones: light of car park and halls, fans of car park, lifts, escalators, plug loads."""
    case = {
        'poste': [a[0] for a in amounts], 'energie': [a[1] for a in amounts], 'Q_cef_gen_gr': texts(a[2] for a in amounts),
        'W_ventmoy': texts(systems), 'W_aux_prim_e': texts(dp_e), 'W_aux_dp': texts(dp), 'W_aux_ds': texts(ds), 'W_aux_dCTA': texts(dcta),
    }
    case |= {name: texts(g[i] for g in groups) for i, name in enumerate(['W_ecl', 'W_vent_loc_tot', 'W_abs_GA'])}
    names = ['W_cef_ecl_park', 'W_cef_ecl_parties_communes', 'W_cef_vent_park', 'W_cef_ascenseurs', 'W_cef_escalators', 'W_cef_mobilier']
    return case | {name: texts(z[i] for z in zones) for i, name in enumerate(names)}


def draw(rng):
    kinds = rng.choice([KINDS, KINDS, ['elec'], ['gaz', 'bois', 'reseau']])
    some = lambda top, most: [rng.randint(0, top) for _ in range(rng.randint(0, most))]
    return building(
        [(rng.choice(USES), rng.choice(kinds), rng.randint(0, 5000)) for _ in range(rng.randint(0, 7))],
        [(rng.randint(0, 150), rng.choice([0, rng.randint(1, 80)]), rng.choice([0, rng.randint(1, 60)])) for _ in range(rng.randint(0, 3))],
        some(90, 3), some(50, 2), some(50, 2), some(30, 2), some(40, 2),
        [tuple(rng.choice([0, rng.randint(1, 400)]) for _ in range(6)) for _ in range(rng.randint(0, 2))])


HOUSE = dict(groups=[(40, 0, 0)], systems=[35], zones=[(0, 0, 0, 0, 0, 480)])
EVERYTHING = dict(
    amounts=[('ch', 'gaz', 3000), ('ch', 'elec', 70), ('fr', 'elec', 900), ('ecs', 'gaz', 1200), ('ecs', 'elec', 30)],
    groups=[(40, 11, 7), (60, 13, 5)], systems=[35, 45], dp_e=[21], dp=[17, 19], ds=[3], dcta=[29], zones=[(200, 90, 110, 310, 130, 480), (0, 50, 0, 100, 0, 520)])


def with_one(name, value):
    return building(**EVERYTHING) | {name: [value, *building(**EVERYTHING)[name][1:]]}


# Cases chosen for a reason. The name says which.
NAMED = {
    'electric-house': building([('ch', 'elec', 1500), ('ecs', 'elec', 800)], **HOUSE),
    'wood-stove-with-electric-radiators': building([('ch', 'bois', 4000), ('ch', 'elec', 300), ('ecs', 'elec', 800)], **HOUSE),
    'gas-boiler-with-pumps': building([('ch', 'gaz', 3000), ('ch', 'elec', 40), ('ecs', 'gaz', 1200)], dp=[45], ds=[5], **HOUSE),
    'one-heater-gives-one-amount': building([('ch', 'elec', 1000)]),
    'one-of-every-cell': building([(use, kind, 100 * (i + 1) + 7 * j) for i, use in enumerate(USES) for j, kind in enumerate(KINDS)]),
    'two-generations-for-one-use': building([('ch', 'elec', 700), ('ch', 'elec', 500)]),
    'two-ventilation-systems-in-one-group': building(systems=[30, 25]),
    'ceiling-fans-and-local-fans': building(groups=[(0, 20, 35)]),
    'everything': building(**EVERYTHING),
    'a-group-without-its-zone': building([('ch', 'elec', 1500)], groups=[(40, 0, 0)], systems=[35]),
    'only-plug-loads': building(groups=[], zones=[(0, 0, 0, 0, 0, 480)]),
    'every-device-at-rest': building([('ch', 'elec', 0)], systems=[0], dp_e=[0], dp=[0], ds=[0], dcta=[0], zones=[(0, 0, 0, 0, 0, 0)]),
    'nothing-at-all': building(groups=[]),
    **{f'refused-negative-{name.lower().replace("_", "-")}': with_one(name, '-1') for name in [
        'Q_cef_gen_gr', 'W_ecl', 'W_vent_loc_tot', 'W_abs_GA', 'W_ventmoy', 'W_aux_prim_e', 'W_aux_dp', 'W_aux_ds', 'W_aux_dCTA', 'W_cef_ecl_park',
        'W_cef_ecl_parties_communes', 'W_cef_vent_park', 'W_cef_ascenseurs', 'W_cef_escalators', 'W_cef_mobilier']},
}
