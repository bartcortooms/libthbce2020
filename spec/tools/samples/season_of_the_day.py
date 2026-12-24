from samples import pick

# A spring day in Th-B. Heating has stopped, the rooms are cold.
BASE = {
    'calculation': 'Th-B', 'j': '100', 'i_clim': '1', 'is_confort_adaptatif': '0', 'Nb_h_occ_ref': '130', 'jours_ch': '0',
    'Nb_h_occ_somme_ch': '95', 'MG_dh_ch': '12', 'MG_bch': '0', 'Nb_h_occ_somme_fr': '520', 'MG_dh_fr': '3', 'MG_bfr': '0',
    'Aut_ch_eff_1': '0', 'Aut_ch_pro_1': '0', 'Aut_fr_pro_1': '0', 'Nb_redemarrage_1': '0',
}
HEATED = {**BASE, 'Aut_ch_pro_1': '1', 'Aut_ch_eff_1': '1', 'jours_ch': '7', 'Nb_h_occ_somme_ch': '0', 'MG_dh_ch': '0', 'MG_bch': '5.5'}
AUTUMN = {**BASE, 'j': '280', 'Nb_h_occ_somme_ch': '500', 'MG_dh_ch': '30', 'Nb_h_occ_somme_fr': '0', 'MG_dh_fr': '0', 'MG_bfr': '3.1', 'Aut_fr_pro_1': '1'}
EMPTY = {**BASE, 'Nb_h_occ_ref': '0', 'Nb_h_occ_somme_ch': '0', 'MG_dh_ch': '0', 'Nb_h_occ_somme_fr': '0', 'MG_dh_fr': '0'}
SUMMER = {'calculation': 'Th-D', 'is_confort_adaptatif': '1'}


def draw(rng):
    week = rng.choice(['50', '130', '168', pick(rng, 5, 168, 0)])
    if rng.random() < 0.05:
        week = '0'

    def hours():
        return str(round(float(week) * rng.choice([4, 4, 3, 2, 0.5, 0, rng.uniform(0, 4)])))
    heated = rng.choice(['0', '1'])
    return {
        'calculation': rng.choice(['Th-B', 'Th-C', 'Th-D']),
        'j': str(rng.choice([rng.randint(1, 365), rng.randint(57, 182), rng.randint(57, 182), rng.randint(246, 365), rng.choice([1, 7, 8, 56, 57, 182, 183, 245, 246, 252, 253, 365])])),
        'i_clim': rng.choice(['0', '1', '1', '1']), 'is_confort_adaptatif': rng.choice(['0', '1']),
        'Nb_h_occ_ref': week, 'jours_ch': rng.choice(['7', '7', str(rng.randint(0, 7))]) if heated == '1' else str(rng.randint(0, 6)),
        'Nb_h_occ_somme_ch': hours(), 'MG_dh_ch': rng.choice(['20', '30', '40', '38', '25', pick(rng, 0, 90)]),
        'MG_bch': rng.choice(['2', pick(rng, 0, 4), pick(rng, 0, 25)]),
        'Nb_h_occ_somme_fr': hours(), 'MG_dh_fr': rng.choice(['20', '30', '40', '38', '25', pick(rng, 0, 90)]),
        'MG_bfr': rng.choice(['2', pick(rng, 0, 4), pick(rng, 0, 25)]),
        'Aut_ch_eff_1': '1' if heated == '1' else rng.choice(['0', '0', '1']), 'Aut_ch_pro_1': heated, 'Aut_fr_pro_1': rng.choice(['0', '1']),
        'Nb_redemarrage_1': rng.choice(['0', '0', '1']),
    }


# Cases chosen for a reason. The name says which.
NAMED = {
    'first-day-of-the-year': {**HEATED, 'j': '1'},
    'first-weeks-in-Th-D': {**HEATED, 'j': '20', 'calculation': 'Th-D'},
    'spring-heating-goes-on': HEATED,
    'spring-heating-stops-at-the-threshold': {**HEATED, 'MG_bch': '2'},
    'spring-not-within-a-week-of-the-restart': {**HEATED, 'MG_bch': '1.4', 'jours_ch': '6', 'Nb_redemarrage_1': '1'},
    'spring-stays-off': BASE,
    'spring-restart-at-half-the-threshold': {**BASE, 'MG_dh_ch': '20'},
    'spring-no-second-restart': {**BASE, 'MG_dh_ch': '45', 'Nb_redemarrage_1': '1'},
    'spring-generator-still-on-in-Th-C': {**BASE, 'calculation': 'Th-C', 'MG_dh_ch': '45', 'Aut_ch_eff_1': '1'},
    'comfort-period-stops-heating-in-Th-D': {**HEATED, **SUMMER, 'j': '120'},
    'same-day-outside-the-period': {**HEATED, 'calculation': 'Th-D', 'j': '120'},
    'same-day-in-Th-C': {**HEATED, 'calculation': 'Th-C', 'j': '120', 'is_confort_adaptatif': '1'},
    'cooling-starts-in-spring': {**BASE, 'j': '150', 'MG_dh_fr': '40'},
    'heating-and-cooling-together': {**HEATED, 'j': '120', 'MG_dh_fr': '41'},
    'cooling-starts-earlier-in-an-emptier-month': {**BASE, 'j': '150', 'MG_dh_fr': '31', 'Nb_h_occ_somme_fr': '400'},
    'group-without-cooling': {**BASE, 'j': '200', 'i_clim': '0'},
    'summer': {**BASE, 'j': '200'},
    'summer-in-Th-D': {**BASE, **SUMMER, 'j': '200'},
    'summer-in-Th-D-without-cooling': {**BASE, **SUMMER, 'j': '200', 'i_clim': '0'},
    'first-day-of-the-comfort-period-without-cooling': {**BASE, **SUMMER, 'j': '140', 'i_clim': '0'},
    'comfort-period-after-day-245-without-cooling': {**AUTUMN, **SUMMER, 'j': '250', 'i_clim': '0', 'MG_bfr': '0'},
    'after-the-comfort-period-without-cooling': {**AUTUMN, 'calculation': 'Th-D', 'j': '268', 'i_clim': '0', 'MG_bfr': '0'},
    'autumn-not-cold-enough': AUTUMN,
    'autumn-heating-starts': {**AUTUMN, 'MG_dh_ch': '39'},
    'autumn-cooling-stops': {**AUTUMN, 'MG_bfr': '2'},
    'autumn-cooling-is-over': {**AUTUMN, 'Aut_fr_pro_1': '0', 'MG_bfr': '6'},
    'autumn-heating-stays-on': {**AUTUMN, 'Aut_ch_pro_1': '1', 'Aut_ch_eff_1': '1', 'MG_dh_ch': '0', 'jours_ch': '3'},
    'nobody-ever-there-spring': EMPTY,
    'nobody-ever-there-winter-with-a-sum': {**EMPTY, 'j': '3', 'MG_dh_ch': '45', 'MG_dh_fr': '45'},
    'nobody-ever-there-after-the-restart': {**EMPTY, 'MG_dh_ch': '45', 'Nb_redemarrage_1': '1'},
    'nobody-ever-there-autumn': {**AUTUMN, 'Nb_h_occ_ref': '0', 'Nb_h_occ_somme_ch': '0', 'MG_dh_ch': '19.9'},
    'refused-nobody-ever-there-and-too-cold': {**EMPTY, 'MG_dh_ch': '20'},
    'refused-nobody-ever-there-and-too-warm-on-day-8': {**EMPTY, 'j': '8', 'Aut_ch_pro_1': '1', 'Aut_ch_eff_1': '1', 'MG_dh_fr': '20'},
    'refused-nobody-ever-there-and-too-warm-on-day-182': {**EMPTY, 'j': '182', 'MG_dh_fr': '20'},
    'refused-nobody-ever-there-and-too-warm': {**EMPTY, 'MG_dh_fr': '20'},
    'refused-nobody-ever-there-and-too-cold-in-autumn': {**AUTUMN, 'j': '253', 'Nb_h_occ_ref': '0', 'Nb_h_occ_somme_ch': '0', 'MG_dh_ch': '20'},
    'day-57-restart': {**BASE, 'j': '57', 'MG_dh_ch': '20'},
    'day-182-restart': {**BASE, 'j': '182', 'MG_dh_ch': '20'},
    'day-183-heating-ends': {**HEATED, 'j': '183'},
    'day-252-no-heating-yet': {**AUTUMN, 'j': '252', 'MG_dh_ch': '39'},
    'day-182-no-cooling-yet': {**BASE, 'j': '182'},
    'day-245-cooling-without-a-condition': {**AUTUMN, 'j': '245', 'MG_bfr': '1'},
    'day-365': {**AUTUMN, 'j': '365'},
    'refused-day-366': {**BASE, 'j': '366'},
    'refused-negative-need': {**AUTUMN, 'MG_bfr': '-3'},
}
