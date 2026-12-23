from samples import pick

# Table of p. 31, in the order of the page.
COLD = '''01 02 03 05 08 10 14 15 19 21 23 25 27 28 38 39 42 43 45 51 52 54 55 57 58 59 60 61 62 63 67 68 69 70 71 73 74 75 76 77
78 80 87 88 89 90 91 92 93 94 95'''.split()
MIDDLE = '''04 07 09 12 16 17 18 22 24 26 29 31 32 33 35 36 37 40 41 44 46 47 48 49 50 53 56 64 65 72 79 82 81 84 85 86'''.split()
MILD = '06 11 13 2A 2B 30 34 66 83'.split()
ALTITUDES = ['-3', '0', '399', '400', '401', '799', '800', '801', '1200']


def draw(rng):
    """Invented weather. No number comes from a weather file."""
    night = rng.random() < 0.4
    air = pick(rng, -15, 38)
    return {
        'departement': rng.choice(rng.choice([COLD, MIDDLE, MILD])),
        'Alt': rng.choice(ALTITUDES) if rng.random() < 0.4 else pick(rng, 0, 1800, 0).removesuffix('.0'),
        'Te0': air, 'we0': rng.choice(['0', '0.25', '1', '2.25']) if rng.random() < 0.2 else pick(rng, 1, 20),
        'Teau0': pick(rng, 3, 25), 'T_eciel_0': str(round(float(air) - float(pick(rng, 0, 25)), 1)),
        'RdirnDn': '0' if night else pick(rng, 0, 1000, 0).removesuffix('.0'),
        'Rdiff': '0' if night else pick(rng, 1, 500, 0).removesuffix('.0'),
        'Vent': '0' if rng.random() < 0.1 else pick(rng, 0.1, 20),
    }


PLAIN = {
    'departement': '44', 'Alt': '100', 'Te0': '10', 'we0': '6', 'Teau0': '12', 'T_eciel_0': '-2', 'RdirnDn': '300', 'Rdiff': '100',
    'Vent': '5',
}

# Cases chosen for a reason. The name says which.
NAMED = {
    'spring-day-near-the-coast': PLAIN,
    'at-sea-level': {**PLAIN, 'Alt': '0'},
    'at-exactly-400-m': {**PLAIN, 'Alt': '400'},
    'just-above-400-m': {**PLAIN, 'Alt': '400.5'},
    'at-exactly-800-m': {**PLAIN, 'Alt': '800'},
    'just-above-800-m': {**PLAIN, 'Alt': '800.5'},
    'high-in-the-mountains': {**PLAIN, 'departement': '73', 'Alt': '1900', 'Te0': '-3', 'we0': '3'},
    'negative-humidity': {**PLAIN, 'Alt': '900', 'Te0': '-8', 'we0': '1'},
    'lowest-humidity': {**PLAIN, 'Alt': '900', 'Te0': '-15', 'we0': '0'},
    'no-water-left': {**PLAIN, 'Alt': '600', 'Te0': '-5', 'we0': '1.25'},
    'more-vapour-than-the-air-can-hold': {**PLAIN, 'Alt': '1000', 'Te0': '20', 'we0': '14.5'},
    'cold-water-below-zero': {**PLAIN, 'Alt': '1500', 'Teau0': '4'},
    'sky-warmer-than-the-air-at-the-site': {**PLAIN, 'Alt': '900', 'T_eciel_0': '8'},
    'below-sea-level': {**PLAIN, 'departement': '59', 'Alt': '-2'},
    'windless-night': {**PLAIN, 'RdirnDn': '0', 'Rdiff': '0', 'Vent': '0'},
    'beyond-the-limits-of-table-1': {**PLAIN, 'Te0': '51', 'we0': '26'},
    'refused-negative-humidity-in-the-file': {**PLAIN, 'we0': '-0.1'},
    'refused-negative-wind': {**PLAIN, 'Vent': '-1'},
    'refused-negative-direct-sunlight': {**PLAIN, 'RdirnDn': '-1'},
    'refused-negative-diffuse-sunlight': {**PLAIN, 'Rdiff': '-1'},
    'refused-unknown-departement': {**PLAIN, 'departement': '20'},
    # The whole table: an error in one entry shows in no other case.
    **{f'departement-{name}': {**PLAIN, 'departement': name} for name in sorted(COLD + MIDDLE + MILD)},
}
