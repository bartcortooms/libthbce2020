from samples import pick

ZONES = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']
GROUP = {'DH': 850, 'Groupe_is_climatise': 0, 'Usage_number': 1, 'SREF_gr': 100, 'SREF_zn': 100, 'Seuil_haut': 1250}


def building(*groups, zone='H1b', alt=100):
    """groups: what differs from one ordinary house of 100 m²."""
    rows = [{**GROUP, **g} for g in groups]
    return {**{name: [str(row[name]) for row in rows] for name in GROUP}, 'zone_climatique': zone, 'Alt': str(alt)}


def house(zone='H1b', alt=100, **given):
    return building(given, zone=zone, alt=alt)


def draw(rng):
    groups = []
    for _ in range(rng.randint(1, 4)):
        area = rng.randint(20, 200)
        groups.append({
            'DH': pick(rng, 0, 2200), 'Groupe_is_climatise': rng.choice([0, 0, 0, 1]), 'Usage_number': rng.choice([1, 2, rng.randint(3, 28)]),
            'SREF_gr': area, 'SREF_zn': area + rng.choice([0, rng.randint(10, 300)]), 'Seuil_haut': rng.choice([1250, 1250, rng.randint(900, 2600)])})
    return building(*groups, zone=rng.choice(ZONES), alt=rng.choice([rng.randint(0, 400), rng.randint(0, 1800)]))


# Cases chosen for a reason. The name says which.
NAMED = {
    'house-with-850-degree-hours': house(),
    'flat-with-850-degree-hours': house(Usage_number=2),
    'office-with-850-degree-hours': house(Usage_number=3),
    'primary-school-with-850-degree-hours': house(Usage_number=4),
    'secondary-school-is-not-a-primary-school': house(Usage_number=5),
    'no-degree-hours-at-all': house(DH=0),
    'below-the-low-threshold': house(DH=200),
    'exactly-at-the-low-threshold': house(DH=350),
    'exactly-at-the-high-threshold': house(DH=1250),
    'above-the-high-threshold': house(DH=2000),
    'a-group-with-a-higher-high-threshold': house(DH=2000, Seuil_haut=1850),
    'both-thresholds-equal': house(DH=900, Seuil_haut=350),
    'a-cooled-house-gets-nothing': house(Groupe_is_climatise=1),
    'exactly-400-metres': house(alt=400),
    'just-above-400-metres': house(alt=401),
    'exactly-800-metres': house(alt=800),
    'just-above-800-metres': house(alt=801),
    'below-the-sea': house(alt=-2),
    'one-zone-of-two-equal-groups': building({'SREF_gr': 50}, {'SREF_gr': 50}),
    'one-zone-of-a-warm-and-a-cool-group': building({'SREF_gr': 30, 'DH': 1250}, {'SREF_gr': 70, 'DH': 100}),
    'two-zones-one-cooled': building({'SREF_gr': 60, 'SREF_zn': 60}, {'SREF_gr': 140, 'SREF_zn': 140, 'Usage_number': 3, 'Groupe_is_climatise': 1}),
    **{f'house-in-{zone}-at-{alt}-metres': house(zone=zone, alt=alt) for zone in ZONES for alt in (0, 600, 1000)},
    **{f'use-{use}': house(Usage_number=use) for use in range(6, 29)},
    'refused-no-groups': building(),
    'refused-no-area': house(SREF_gr=0),
    'refused-one-group-without-area': building({}, {'SREF_gr': 0}),
    'refused-no-area-of-the-zone': house(SREF_zn=0),
    'refused-negative-degree-hours': house(DH=-1),
    'refused-thresholds-in-the-wrong-order': house(Seuil_haut=300),
    'refused-half-a-cooling-system': house(Groupe_is_climatise='0.5'),
}
