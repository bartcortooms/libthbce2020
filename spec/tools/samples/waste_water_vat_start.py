from samples import pick


def draw(rng):
    zone = rng.randint(4, 40) * 100
    came = rng.choice([0, zone, 2 * zone]) if rng.random() < 0.3 else rng.randint(1, 3 * zone)
    mean = float(pick(rng, 8, 34))
    return {'h': str(rng.randint(2, 8760)), 'T_EG_hor': pick(rng, 33, 48), 'V_EG_hor': str(came), 'V_ech': str(zone), 'V_dec': rng.choice(['0', '500', '900', '1500']), 'theta_EGdec_finale_1': pick(rng, 18, 36),
            'theta_EGech_1': str(mean), 'theta_PS_finale_1': str(round(mean - rng.uniform(-1, 8), 1)), 'theta_NS_finale_1': pick(rng, 6, 34),
            'V_NS_1': '0' if rng.random() < 0.6 else pick(rng, 1, 900, 0)}


# Invented numbers: a vat for 20 flats.
HOUR = {'h': '400', 'T_EG_hor': '34', 'V_EG_hor': '300', 'V_ech': '1200', 'V_dec': '900', 'theta_EGdec_finale_1': '31', 'theta_EGech_1': '22', 'theta_PS_finale_1': '14', 'theta_NS_finale_1': '19', 'V_NS_1': '0'}
FIRST = {**HOUR, 'h': '1', 'theta_EGdec_finale_1': '20', 'theta_EGech_1': '20', 'theta_PS_finale_1': '20', 'theta_NS_finale_1': '20'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'an-ordinary-hour': HOUR,
    'the-first-hour': FIRST,
    'the-first-hour-with-waste-water-colder-than-the-air': {**FIRST, 'T_EG_hor': '12', 'V_dec': '0'},
    'layers-set-by-the-new-water': {**HOUR, 'theta_EGech_1': '28', 'V_EG_hor': '400'},
    'new-water-ran-through-an-hour-ago': {**HOUR, 'V_NS_1': '150'},
    'no-waste-water': {**HOUR, 'V_EG_hor': '0'},
    'exactly-one-filling': {**HOUR, 'V_EG_hor': '1200'},
    'between-one-and-two-fillings': {**HOUR, 'V_EG_hor': '1700'},
    'exactly-two-fillings': {**HOUR, 'V_EG_hor': '2400'},
    'more-than-two-fillings': {**HOUR, 'V_EG_hor': '3900'},
    'without-a-settling-zone': {**HOUR, 'V_dec': '0'},
    'without-a-settling-zone-and-without-water': {**HOUR, 'V_dec': '0', 'V_EG_hor': '0'},
    'water-that-left-warmer-than-the-mean': {**HOUR, 'theta_PS_finale_1': '23'},
    'new-water-colder-than-the-mean': {**HOUR, 'theta_EGech_1': '34', 'theta_EGdec_finale_1': '30'},
    'refused-hour-0': {**HOUR, 'h': '0'},
    'refused-a-zone-without-volume': {**HOUR, 'V_ech': '0'},
    'refused-negative-settling-zone': {**HOUR, 'V_dec': '-1'},
    'refused-negative-water': {**HOUR, 'V_EG_hor': '-1'},
    'refused-negative-water-before': {**HOUR, 'V_NS_1': '-1'},
}
