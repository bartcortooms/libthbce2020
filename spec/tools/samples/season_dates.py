# The first day of spring without heating.
BASE = {
    'j': '95', 'Aut_ch_pro': '0', 'Aut_fr_pro': '0', 'Aut_ch_pro_1': '1', 'Aut_fr_pro_1': '0',
    'j_debut_ch_1': '0', 'j_fin_ch_1': '0', 'j_debut_fr_1': '0', 'j_fin_fr_1': '0',
}


def draw(rng):
    j = rng.choice([1, rng.randint(2, 365), rng.randint(2, 365), rng.randint(2, 365)])

    def bit():
        return rng.choice(['0', '1'])

    def date():
        return str(rng.choice([0, rng.randint(0, j - 1)]))
    return {'j': str(j), 'Aut_ch_pro': bit(), 'Aut_fr_pro': bit(), 'Aut_ch_pro_1': bit(), 'Aut_fr_pro_1': bit(),
            'j_debut_ch_1': date(), 'j_fin_ch_1': date(), 'j_debut_fr_1': date(), 'j_fin_fr_1': date()}


# Cases chosen for a reason. The name says which.
NAMED = {
    'first-stop-in-spring': BASE,
    'restart-in-spring': {**BASE, 'j': '104', 'Aut_ch_pro': '1', 'Aut_ch_pro_1': '0', 'j_fin_ch_1': '95'},
    'second-stop-replaces-the-first': {**BASE, 'j': '121', 'j_debut_ch_1': '104', 'j_fin_ch_1': '95'},
    'start-in-autumn-replaces-the-restart': {**BASE, 'j': '288', 'Aut_ch_pro': '1', 'Aut_ch_pro_1': '0', 'j_debut_ch_1': '104', 'j_fin_ch_1': '121'},
    'cooling-starts': {**BASE, 'j': '165', 'Aut_ch_pro_1': '0', 'Aut_fr_pro': '1', 'j_fin_ch_1': '95'},
    'cooling-ends-as-heating-starts': {**BASE, 'j': '270', 'Aut_ch_pro': '1', 'Aut_ch_pro_1': '0', 'Aut_fr_pro_1': '1', 'j_fin_ch_1': '95', 'j_debut_fr_1': '165'},
    'nothing-changes': {**BASE, 'j': '300', 'Aut_ch_pro': '1', 'j_debut_ch_1': '288', 'j_fin_ch_1': '95', 'j_debut_fr_1': '165', 'j_fin_fr_1': '270'},
    'day-1-with-heating': {**BASE, 'j': '1', 'Aut_ch_pro': '1', 'Aut_ch_pro_1': '0'},
    'refused-day-366': {**BASE, 'j': '366'},
    'refused-a-start-of-heating-found-today': {**BASE, 'j_debut_ch_1': '95'},
    'refused-an-end-of-heating-found-today': {**BASE, 'j_fin_ch_1': '95'},
    'refused-a-start-of-cooling-found-today': {**BASE, 'j_debut_fr_1': '95'},
    'refused-an-end-of-cooling-found-today': {**BASE, 'j_fin_fr_1': '95'},
    'refused-a-date-in-the-future': {**BASE, 'j_fin_ch_1': '200'},
}
