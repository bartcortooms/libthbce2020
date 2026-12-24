from samples import pick

CONVENTIONAL = {'Ratio_ecl_nat_projet': '1', 'P_ecl_projet': '1'}      # for options only


def draw(rng):
    area = pick(rng, 20, 300, 0)
    # The daylight must fall in each part of the curve: below 100 lux, up to 200, up to 2800 and above.
    lux = rng.choice([0, 60, 150, 200, 900, 5000])
    return {
        'A_gr': area, 'Flt1_2': pick(rng, 0, 2 * lux * float(area), 0), 'Flt2_2': pick(rng, 0, 2 * lux * float(area), 0),
        'Flt3_2': pick(rng, 0, lux * float(area), 0), 'I_ecl': '0' if rng.random() < 0.2 else '1',
        **CONVENTIONAL,
    }


ORDINARY = {'A_gr': '100', 'Flt1_2': '12000', 'Flt2_2': '15000', 'Flt3_2': '4000', 'I_ecl': '1', **CONVENTIONAL}
DARK = {**ORDINARY, 'Flt1_2': '0', 'Flt2_2': '0', 'Flt3_2': '0'}

# Cases chosen for a reason. The name says which. The coefficients are 17.2, 255.2 and 297.08, each divided by 423.
# So 4230 lumens of diffuse light on 25.52 m² give exactly 100 lux.
NAMED = {
    'cloudy-day': ORDINARY,
    'evening-without-daylight': DARK,
    'daylight-while-lighting-is-not-allowed': {**ORDINARY, 'I_ecl': '0'},
    'night-while-lighting-is-not-allowed': {**DARK, 'I_ecl': '0'},
    'only-direct-light': {**DARK, 'Flt1_2': '400000'},
    'only-diffuse-light': {**DARK, 'Flt2_2': '25000'},
    'only-light-from-the-ground': {**DARK, 'Flt3_2': '25000'},
    'dusk-below-100-lux': {**DARK, 'Flt2_2': '10000'},
    'between-point-b-and-point-g': {**DARK, 'Flt2_2': '20000'},
    'exactly-100-lux': {**DARK, 'A_gr': '25.52', 'Flt2_2': '4230'},
    'exactly-200-lux': {**DARK, 'A_gr': '25.52', 'Flt2_2': '8460'},
    'exactly-2800-lux': {**DARK, 'A_gr': '25.52', 'Flt2_2': '118440'},
    'bright-day-above-2800-lux': {**ORDINARY, 'Flt1_2': '900000', 'Flt2_2': '500000', 'Flt3_2': '100000'},
    'small-flat': {**ORDINARY, 'A_gr': '18.5'},
    'refused-no-floor': {**ORDINARY, 'A_gr': '0'},
    'refused-negative-light': {**ORDINARY, 'Flt2_2': '-1'},
    'declared-power-of-zero-without-effect': {**ORDINARY, 'P_ecl_projet': '0'},
    'refused-declared-share-of-zero': {**ORDINARY, 'Ratio_ecl_nat_projet': '0'},
    'refused-declared-share-above-one': {**ORDINARY, 'Ratio_ecl_nat_projet': '1.1'},
    'refused-negative-declared-power': {**ORDINARY, 'P_ecl_projet': '-1'},
    'refused-part-of-an-hour': {**ORDINARY, 'I_ecl': '0.5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'Einat_sombre: part_eclairee > 0.7 -> part_eclairee >= 0.7': 'Both lines give 0.25 here.',
    'Einat_sombre: part_eclairee > 0.2 -> part_eclairee >= 0.2': 'Both lines give 0 here.',
    'C2_sombre: Einat_sombre <= Ei_B -> Einat_sombre < Ei_B': 'The two pieces of the curve meet here.',
    'C2_sombre: Einat_sombre <= Ei_G -> Einat_sombre < Ei_G': 'The two pieces of the curve meet here.',
    'C2_sombre: Einat_sombre <= Ei_J -> Einat_sombre < Ei_J': 'The two pieces of the curve meet here.',
    'C2: Einat_2 <= Ei_B -> Einat_2 < Ei_B': 'The two pieces of the curve meet here.',
    'C2: Einat_2 <= Ei_G -> Einat_2 < Ei_G': 'The two pieces of the curve meet here.',
    'C2: Einat_2 <= Ei_J -> Einat_2 < Ei_J': 'The two pieces of the curve meet here.',
    'domain: A_gr > 0 -> A_gr >= 0': 'Refused either way: the daylight is divided by the floor area.',
}
