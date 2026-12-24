from samples import pick


def draw(rng):
    exchanger = float(pick(rng, 5, 80, 0))
    asked = float(pick(rng, 0, 1500 * exchanger, 0))
    passed = min(asked, 1000 * exchanger)
    return {'Q_req_ecs': str(asked), 'Q_w_sto_unit': str(passed), 'Q_w_sto_unit_report': '0' if rng.random() < 0.6 else pick(rng, 0, passed, 0),
            'P_ech_ecs': str(exchanger), 'P_circu_ecs': pick(rng, 0, 250, 0), 'Q_sto_fou_ch': pick(rng, 0, 30000, 0), 'phi_pertes': pick(rng, -20, 250), 'Id_pos_gen': rng.choice('01')}


HOUR = {'Q_req_ecs': '9000', 'Q_w_sto_unit': '9000', 'Q_w_sto_unit_report': '0', 'P_ech_ecs': '30', 'P_circu_ecs': '90', 'Q_sto_fou_ch': '6000', 'phi_pertes': '120', 'Id_pos_gen': '1'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'all-is-given': HOUR,
    'a-part-is-missing': {**HOUR, 'Q_w_sto_unit_report': '2500'},
    'nothing-is-given': {**HOUR, 'Q_w_sto_unit_report': '9000'},
    'nothing-is-asked': {**HOUR, 'Q_req_ecs': '0', 'Q_w_sto_unit': '0'},
    'exchanger-too-small': {**HOUR, 'Q_req_ecs': '45000', 'Q_w_sto_unit': '30000'},
    'without-a-pump': {**HOUR, 'P_circu_ecs': '0'},
    'outside-the-heated-volume': {**HOUR, 'Id_pos_gen': '0'},
    'tank-that-is-colder-than-the-room': {**HOUR, 'phi_pertes': '-14'},
    'refused-exchanger-without-power': {**HOUR, 'P_ech_ecs': '0', 'Q_req_ecs': '0', 'Q_w_sto_unit': '0'},
    'refused-negative-pump': {**HOUR, 'P_circu_ecs': '-1'},
    'rest-that-rounding-left-below-nothing': {**HOUR, 'Q_w_sto_unit_report': '-0.000001'},
    'refused-negative-rest': {**HOUR, 'Q_w_sto_unit_report': '-1'},
    'refused-more-missing-than-asked': {**HOUR, 'Q_w_sto_unit_report': '9001'},
    'refused-more-than-was-asked': {**HOUR, 'Q_req_ecs': '8999'},
    'refused-more-than-the-exchanger-can-pass-on': {**HOUR, 'Q_req_ecs': '31000', 'Q_w_sto_unit': '31000'},
    'refused-rooms-that-give-heat': {**HOUR, 'Q_sto_fou_ch': '-1'},
    'refused-half-inside': {**HOUR, 'Id_pos_gen': '0.5'},
}

AT_THE_LIMIT = {
    'domain: P_ech_ecs > 0 -> P_ech_ecs >= 0': 'Refused either way: the time of the pump divides by it.',
}
