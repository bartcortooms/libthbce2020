from samples import pick

NETWORKS = ['low-temperature-water', 'high-temperature-water', 'low-pressure-steam', 'high-pressure-steam']


def draw(rng):
    use = rng.choice(['heating', 'heating', 'hot-water', 'hot-water', 'cooling'])
    power = rng.choice(['8', '10', '27', '64', '125', '1000', pick(rng, 5, 400)])
    left = '1' if use != 'heating' else rng.choice(['1', '0.75', '0.5', pick(rng, 0.05, 1, 2)])
    number = rng.choice(['1', '1', '1', '2', '4', '12'])
    most = round(float(power) * float(number) * float(left) * 1000)
    return {
        'id_fonction': use,
        'Q_req': rng.choice(['0', str(most), pick(rng, 1, most, 0), pick(rng, 1, most, 0), pick(rng, most // 2, 3 * most, 0)]),
        'R_puis_dispo': left,
        'id_ECS_seule': rng.choice(['0', '1']),
        'theta_aval': pick(rng, 6, 12) if use == 'cooling' else pick(rng, 25, 80),
        'theta_amb': rng.choice(['20', '23', pick(rng, -5, 26)]),
        'type_reseau': rng.choice(NETWORKS),
        'isolation_secondaire': rng.choice(['4', '3', '2', '1']),
        'P_Ess': power,
        'R_dim': number,
    }


HEATING = {'id_fonction': 'heating', 'Q_req': '6000', 'R_puis_dispo': '1', 'id_ECS_seule': '0', 'theta_aval': '40', 'theta_amb': '20',
           'type_reseau': 'low-temperature-water', 'isolation_secondaire': '4', 'P_Ess': '8', 'R_dim': '1'}
WATER = {**HEATING, 'id_fonction': 'hot-water', 'Q_req': '2000', 'theta_aval': '55'}
COLD = {**HEATING, 'id_fonction': 'cooling', 'Q_req': '5000', 'theta_aval': '9', 'theta_amb': '26'}
FLATS = {**HEATING, 'type_reseau': 'high-temperature-water', 'isolation_secondaire': '2', 'P_Ess': '125', 'R_dim': '2', 'Q_req': '180000'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'heating-on-a-winter-day': HEATING,
    'heating-of-ten-kilowatts-as-in-the-reading': {**HEATING, 'P_Ess': '10'},
    'heating-that-is-too-weak': {**HEATING, 'Q_req': '9000'},
    'heating-exactly-strong-enough': {**HEATING, 'Q_req': '8000'},
    'heating-without-demand-still-loses-heat': {**HEATING, 'Q_req': '0'},
    'heating-after-hot-water': {**HEATING, 'R_puis_dispo': '0.75'},
    'heating-too-weak-after-hot-water': {**HEATING, 'R_puis_dispo': '0.25'},
    'heating-does-not-see-the-indicator-of-hot-water': {**HEATING, 'R_puis_dispo': '0.75', 'id_ECS_seule': '1'},
    'hot-water-in-the-heating-season': WATER,
    'hot-water-in-summer': {**WATER, 'id_ECS_seule': '1', 'theta_amb': '23'},
    'hot-water-without-demand-in-the-heating-season': {**WATER, 'Q_req': '0'},
    'hot-water-without-demand-in-summer': {**WATER, 'Q_req': '0', 'id_ECS_seule': '1', 'theta_amb': '23'},
    'hot-water-that-takes-the-whole-hour': {**WATER, 'Q_req': '9500'},
    'cooling': COLD,
    'cooling-that-is-too-weak': {**COLD, 'Q_req': '9000'},
    'cooling-without-demand': {**COLD, 'Q_req': '0'},
    'block-of-flats-with-two-substations': FLATS,
    'two-substations-that-are-too-weak': {**FLATS, 'Q_req': '300000'},
    'low-pressure-steam': {**FLATS, 'type_reseau': 'low-pressure-steam', 'isolation_secondaire': '3'},
    'high-pressure-steam': {**FLATS, 'type_reseau': 'high-pressure-steam', 'isolation_secondaire': '1'},
    'air-as-warm-as-the-exchanger': {**HEATING, 'theta_amb': '79'},
    'refused-air-warmer-than-the-exchanger': {**HEATING, 'theta_amb': '80'},
    'refused-negative-demand': {**HEATING, 'Q_req': '-1'},
    'refused-negative-cold': {**COLD, 'Q_req': '-5000'},
    'refused-substation-without-power': {**HEATING, 'P_Ess': '0'},
    'refused-no-time-left': {**HEATING, 'R_puis_dispo': '0'},
    'refused-more-than-an-hour': {**HEATING, 'R_puis_dispo': '1.25'},
    'refused-hot-water-with-part-of-the-hour': {**WATER, 'R_puis_dispo': '0.5'},
    'refused-indicator-that-is-no-indicator': {**WATER, 'id_ECS_seule': '0.5'},
    'refused-no-substation': {**HEATING, 'R_dim': '0'},
    'refused-half-a-substation': {**HEATING, 'R_dim': '1.5'},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: P_Ess > 0 -> P_Ess >= 0': 'Refused either way: the load is divided by it.',
    'domain: R_puis_dispo > 0 -> R_puis_dispo >= 0': 'Refused either way: the load is divided by it.',
}
