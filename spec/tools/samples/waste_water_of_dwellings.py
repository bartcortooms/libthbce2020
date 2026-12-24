from samples import pick

WEEKS = {3: 5, 5: 5, 8: 5, 11: 5}


def draw(rng):
    month = rng.randint(1, 12)
    return {'V_uw': pick(rng, 0, 900), 'Nadeq': pick(rng, 0, 80), 'Is_LL_LV': rng.choice(['1', '1', '1', '0']), 'jsem': str(rng.randint(1, 7)), 'h_jour': str(rng.randint(1, 24)),
            'm': str(month), 's': str(rng.randint(1, WEEKS.get(month, 4)))}


# Invented numbers: 20 flats with 40 adults.
DAY = {'V_uw': '320', 'Nadeq': '40', 'Is_LL_LV': '1', 'jsem': '2', 'h_jour': '9', 'm': '3', 's': '5'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'a-weekday-morning': DAY,
    'a-sunday-afternoon': {**DAY, 'jsem': '7', 'h_jour': '15'},
    'a-hotel-without-machines': {**DAY, 'Is_LL_LV': '0', 'Nadeq': '0'},
    'machines-that-drain-elsewhere': {**DAY, 'Is_LL_LV': '0'},
    'no-taps-in-use': {**DAY, 'V_uw': '0'},
    'no-water-at-all': {**DAY, 'V_uw': '0', 'Nadeq': '0'},
    'a-week-of-holiday-in-august': {**DAY, 'm': '8', 's': '2', 'V_uw': '0'},
    'the-week-after-the-holiday': {**DAY, 'm': '8', 's': '3'},
    'the-last-week-of-december': {**DAY, 'm': '12', 's': '4'},
    'the-last-day-of-the-year': {**DAY, 'jsem': '1', 'm': '0', 's': '0'},
    'the-last-hour-of-a-saturday': {**DAY, 'jsem': '6', 'h_jour': '24', 'm': '7', 's': '4'},
    'refused-fifth-week-of-january': {**DAY, 'm': '1'},
    'refused-hour-25': {**DAY, 'h_jour': '25'},
    'refused-day-8': {**DAY, 'jsem': '8'},
    'refused-month-without-week': {**DAY, 's': '0'},
    'refused-week-without-month': {**DAY, 'm': '0'},
    'refused-half-a-yes': {**DAY, 'Is_LL_LV': '0.5'},
    'refused-negative-water': {**DAY, 'V_uw': '-1'},
    'refused-negative-number-of-adults': {**DAY, 'Nadeq': '-1'},
}
